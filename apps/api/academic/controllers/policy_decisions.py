import uuid

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from ..decorators import controller, get, post, scoped_permission, validate_payload
from ..policy import POLICY_DECISION_CAPABILITY
from ..serializers import PolicyDecisionCreateSerializer, PolicyDecisionSerializer
from ..services import PolicyDecisionConflict, PolicyDecisionService, academic_service_provider
from .base import AcademicPagination


# Scope comes from `?program=` on reads and the `program` body field on writes.
def _program_scope(view, request, **kwargs):
    """Scope is the `program` id from query params (reads) or body (writes); anything else denies."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        raw = request.query_params.get("program")
    else:
        raw = request.data.get("program") if hasattr(request.data, "get") else None
    try:
        return str(uuid.UUID(str(raw)))
    except (ValueError, TypeError, AttributeError):
        return None


_decision_permission = scoped_permission(POLICY_DECISION_CAPABILITY, scope_getter=_program_scope)


@controller("policy-decisions", basename="policy-decision")
class PolicyDecisionController(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Coordinator-facing register of approve/defer decisions on PRD §12 policy questions."""

    serializer_class = PolicyDecisionSerializer
    permission_classes = [IsAuthenticated, _decision_permission]
    pagination_class = AcademicPagination
    http_method_names = ["get", "post", "head", "options"]

    def __init__(self, service: PolicyDecisionService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or academic_service_provider.provide(PolicyDecisionService)

    def get_queryset(self):
        params = self.request.query_params
        return self._call(
            self.service.list_for_program,
            program_id=params.get("program"),
            actor=self.request.user,
            question_key=params.get("question_key", ""),
        )

    @staticmethod
    def _call(fn, **kwargs):
        try:
            return fn(**kwargs)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                exc.message_dict if hasattr(exc, "error_dict") else exc.messages
            ) from exc

    @get()
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @get("questions", url_name="questions")
    def questions(self, request, *args, **kwargs):
        rows = self._call(
            self.service.questions,
            program_id=request.query_params.get("program"),
            actor=request.user,
        )
        for row in rows:
            current = row["current"]
            row["current"] = PolicyDecisionSerializer(current).data if current else None
        return Response(rows)

    @post()
    @validate_payload(PolicyDecisionCreateSerializer)
    def create(self, request, *args, payload=None, **kwargs):
        try:
            decision = self._call(self.service.decide, actor=request.user, **payload)
        except PolicyDecisionConflict as exc:
            return Response(
                {"code": exc.code, "detail": exc.detail},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(PolicyDecisionSerializer(decision).data, status=status.HTTP_201_CREATED)
