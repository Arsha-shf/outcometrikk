from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied as APIPermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from .identity import manageable_scopes
from .models import AuditEvent, Capability, DirectCapabilityGrant, Role, RoleAssignment, Scope
from .policy import authorization
from .services import assign, revoke


class AssignmentInput(serializers.Serializer):
    user = serializers.PrimaryKeyRelatedField(queryset=get_user_model().objects.all())
    scope = serializers.PrimaryKeyRelatedField(queryset=Scope.objects.all())
    role = serializers.PrimaryKeyRelatedField(queryset=Role.objects.all(), required=False)
    capability = serializers.PrimaryKeyRelatedField(
        queryset=Capability.objects.all(), required=False
    )
    capabilities = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=Capability.objects.all()),
        required=False,
        allow_empty=False,
    )

    def validate(self, attrs):
        choices = sum(key in attrs for key in ("role", "capability", "capabilities"))
        if choices != 1:
            raise serializers.ValidationError(
                "Supply exactly one role, capability, or capabilities list."
            )
        capabilities = attrs.get("capabilities")
        if capabilities and len({item.pk for item in capabilities}) != len(capabilities):
            raise serializers.ValidationError({"capabilities": "Options must be unique."})
        return attrs


class AssignmentsView(APIView):
    @transaction.atomic
    def post(self, request):
        serializer = AssignmentInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        capabilities = data.pop("capabilities", None)
        try:
            if capabilities is not None:
                assignments = [
                    assign(actor=request.user, capability=capability, **data)
                    for capability in capabilities
                ]
                return Response(
                    {"ids": [str(assignment.pk) for assignment in assignments]}, status=201
                )
            assignment = assign(actor=request.user, **data)
        except PermissionDenied as exc:
            raise APIPermissionDenied("This action is not permitted.") from exc
        except ValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return Response({"id": str(assignment.pk)}, status=201)


class RevokeView(APIView):
    def delete(self, request, kind, pk):
        model = {"roles": RoleAssignment, "grants": DirectCapabilityGrant}[kind]
        # Hide assignments outside scopes the actor can administer.
        queryset = model.objects.filter(authorization.scope_filter(request.user, "access.manage"))
        assignment = get_object_or_404(queryset, pk=pk)
        try:
            revoke(actor=request.user, assignment=assignment)
        except PermissionDenied as exc:
            raise APIPermissionDenied("This action is not permitted.") from exc
        except ValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return Response(status=204)


class AuditEventsQueryInput(serializers.Serializer):
    scope = serializers.PrimaryKeyRelatedField(queryset=Scope.objects.all(), required=False)
    action = serializers.CharField(required=False, allow_blank=True, max_length=100)
    page = serializers.IntegerField(required=False, default=1, min_value=1)
    page_size = serializers.IntegerField(required=False, default=50, min_value=1, max_value=100)


class AuditEventsView(APIView):
    """Scoped, read-only audit trail listing for authorized access managers."""

    def get(self, request):
        serializer = AuditEventsQueryInput(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        allowed_scopes = manageable_scopes(request.user)
        target_scope = data.get("scope")
        if target_scope is not None:
            try:
                authorization.require(
                    principal=request.user, capability="access.manage", scope=target_scope
                )
            except PermissionDenied as exc:
                raise APIPermissionDenied("This action is not permitted in this scope.") from exc
            scopes = allowed_scopes.filter(
                Q(pk=target_scope.pk)
                | Q(parent_id=target_scope.pk)
                | Q(parent__parent_id=target_scope.pk)
            )
        else:
            if not allowed_scopes.exists():
                raise APIPermissionDenied("This action is not permitted in this scope.")
            scopes = allowed_scopes

        queryset = (
            AuditEvent.objects.filter(scope__in=scopes)
            .select_related("actor", "subject")
            .order_by("-occurred_at", "-id")
        )
        action = (data.get("action") or "").strip()
        if action:
            queryset = queryset.filter(action=action)

        total = queryset.count()
        page = data["page"]
        page_size = data["page_size"]
        events = list(queryset[(page - 1) * page_size : page * page_size])
        response = Response(
            {
                "total": total,
                "page": page,
                "page_size": page_size,
                "results": [
                    {
                        "id": str(event.pk),
                        "occurred_at": event.occurred_at,
                        "actor": event.actor.username,
                        "subject": event.subject.username if event.subject else None,
                        "scope_id": str(event.scope_id),
                        "action": event.action,
                        "metadata": event.metadata,
                    }
                    for event in events
                ],
            }
        )
        response["Cache-Control"] = "no-store"
        return response
