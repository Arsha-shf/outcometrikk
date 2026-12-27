"""Users & access administration: direct grants list, password reset, bulk CSV import."""

import csv
import io
import string

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.db.models.functions import Lower
from django.shortcuts import get_object_or_404
from django.utils.crypto import get_random_string
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .administration import (
    DashboardInput,
    create_account,
    ordering_field,
    selected_scopes,
    sort_fields,
)
from .identity import scope_data, user_data
from .models import (
    AuditEvent,
    DirectCapabilityGrant,
    InstitutionMembership,
    Role,
    RoleAssignment,
    Scope,
)
from .policy import authorization

PAGE_SIZE = 20
IMPORT_COLUMNS = ("username", "email", "first_name", "last_name", "role")
MAX_IMPORT_ROWS = 500
MAX_IMPORT_CHARS = 200_000


def temporary_password(user):
    """A random one-time password that satisfies the configured validators."""
    for _ in range(5):
        candidate = get_random_string(16, string.ascii_letters + string.digits)
        try:
            validate_password(candidate, user)
        except ValidationError:
            continue
        return candidate
    raise RuntimeError("Could not generate a valid temporary password.")


def no_store(response):
    response["Cache-Control"] = "no-store"
    return response


GRANT_SORT_FIELDS = {
    "grantee": ("user__first_name", "user__last_name", "user__username"),
    "capability": ("capability_id",),
    "scope": ("scope__label",),
}


class GrantListInput(DashboardInput):
    ordering = ordering_field(GRANT_SORT_FIELDS)
    kind = serializers.ChoiceField(choices=Scope.Kind.values, required=False)


class GrantListView(APIView):
    """Active direct capability grants in an institution, newest first."""

    def get(self, request):
        serializer = GrantListInput(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        scopes = selected_scopes(request.user, data["scope"])
        grants = DirectCapabilityGrant.objects.filter(scope__in=scopes, revoked_at__isnull=True)
        if data["search"]:
            term = data["search"]
            grants = grants.filter(
                Q(user__username__icontains=term)
                | Q(user__email__icontains=term)
                | Q(user__first_name__icontains=term)
                | Q(user__last_name__icontains=term)
                | Q(scope__label__icontains=term)
                | Q(capability__code__icontains=term)
            )
        if data.get("kind"):
            grants = grants.filter(scope__kind=data["kind"])
        order = sort_fields(data.get("ordering"), GRANT_SORT_FIELDS, ["-created_at"])
        page = data["page"]
        rows = list(
            grants.select_related("user", "scope").order_by(*order, "-id")[
                (page - 1) * PAGE_SIZE : page * PAGE_SIZE
            ]
        )
        granted_by = {
            event.metadata.get("assignment_id"): event.actor.username
            for event in AuditEvent.objects.filter(
                action="capability.granted",
                scope__in=scopes,
                metadata__assignment_id__in=[str(row.pk) for row in rows],
            ).select_related("actor")
        }
        return no_store(
            Response(
                {
                    "scope_id": str(data["scope"].pk),
                    "results": [
                        {
                            "id": str(row.pk),
                            "capability": row.capability_id,
                            "user": user_data(row.user),
                            "scope": scope_data(row.scope),
                            "granted_by": granted_by.get(str(row.pk)),
                            "granted_at": row.created_at,
                        }
                        for row in rows
                    ],
                    "total": grants.count(),
                    "page": page,
                    "page_size": PAGE_SIZE,
                }
            )
        )


class ResetPasswordInput(serializers.Serializer):
    scope = serializers.PrimaryKeyRelatedField(queryset=Scope.objects.all())

    def validate_scope(self, value):
        if value.kind != Scope.Kind.INSTITUTION:
            raise serializers.ValidationError("Select an institution scope.")
        return value


class ResetPasswordView(APIView):
    """Replace a member's password with a one-time temporary one, shown once."""

    @transaction.atomic
    def post(self, request, pk):
        serializer = ResetPasswordInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        institution = serializer.validated_data["scope"]
        scopes = selected_scopes(request.user, institution)
        user = get_object_or_404(get_user_model(), pk=pk, is_active=True)
        member = (
            Q(
                pk__in=InstitutionMembership.objects.filter(institution=institution).values(
                    "user_id"
                )
            )
            | Q(
                pk__in=RoleAssignment.objects.filter(
                    scope__in=scopes, revoked_at__isnull=True
                ).values("user_id")
            )
            | Q(
                pk__in=DirectCapabilityGrant.objects.filter(
                    scope__in=scopes, revoked_at__isnull=True
                ).values("user_id")
            )
        )
        if not get_user_model().objects.filter(member, pk=user.pk).exists():
            raise serializers.ValidationError("This person does not belong to the institution.")
        if user.pk == request.user.pk:
            raise serializers.ValidationError("You cannot reset your own password here.")
        password = temporary_password(user)
        user.set_password(password)
        user.save(update_fields=["password"])
        AuditEvent.objects.create(
            actor=request.user,
            subject=user,
            scope=institution,
            action="account.password_reset",
            metadata={"username": user.username},
        )
        return no_store(Response({"username": user.username, "temporary_password": password}))


class ImportInput(serializers.Serializer):
    scope = serializers.PrimaryKeyRelatedField(queryset=Scope.objects.all())
    csv = serializers.CharField(max_length=MAX_IMPORT_CHARS, trim_whitespace=False)
    dry_run = serializers.BooleanField()


def parse_rows(text):
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    header = [(name or "").strip().lower() for name in reader.fieldnames or []]
    missing = [name for name in IMPORT_COLUMNS if name not in header]
    unknown = [name for name in header if name not in IMPORT_COLUMNS]
    if missing or unknown:
        problems = []
        if missing:
            problems.append(f"missing columns: {', '.join(missing)}")
        if unknown:
            problems.append(f"unknown columns: {', '.join(unknown)}")
        raise serializers.ValidationError({"csv": "; ".join(problems).capitalize() + "."})
    reader.fieldnames = header
    rows = []
    for raw in reader:
        if len(rows) >= MAX_IMPORT_ROWS:
            raise serializers.ValidationError(
                {"csv": f"Import at most {MAX_IMPORT_ROWS} users at a time."}
            )
        rows.append({name: (raw.get(name) or "").strip() for name in IMPORT_COLUMNS})
    if not rows:
        raise serializers.ValidationError({"csv": "The file has no user rows."})
    return rows


def validate_rows(scope, rows):
    """Row-level checks only; nothing is written."""
    user_model = get_user_model()
    username_field = user_model._meta.get_field("username")
    roles = {role.slug: role for role in Role.objects.all()}
    names = {row["username"].lower() for row in rows if row["username"]}
    emails = {row["email"].lower() for row in rows if row["email"]}
    taken = user_model.objects.annotate(lu=Lower("username"), le=Lower("email")).filter(
        Q(lu__in=names) | Q(le__in=emails)
    )
    taken_names = {user.username.lower() for user in taken}
    taken_emails = {user.email.lower() for user in taken if user.email}
    seen_names, seen_emails, results = set(), set(), []
    for index, row in enumerate(rows, start=2):  # line 1 is the header
        errors = []
        username, email = row["username"], row["email"]
        if not username:
            errors.append("Username is required.")
        else:
            try:
                username_field.run_validators(username)
                if len(username) > username_field.max_length:
                    raise ValidationError("too long")
            except ValidationError:
                errors.append("Username contains invalid characters or is too long.")
            if username.lower() in taken_names:
                errors.append("A user with this username already exists.")
            elif username.lower() in seen_names:
                errors.append("Username is repeated in this file.")
        for field_name in ("first_name", "last_name"):
            field = user_model._meta.get_field(field_name)
            value = row[field_name]
            if len(value) > field.max_length:
                errors.append(
                    f"{field_name.replace('_', ' ').capitalize()} must be at most "
                    f"{field.max_length} characters."
                )
        if not email:
            errors.append("Email is required.")
        else:
            try:
                validate_email(email)
            except ValidationError:
                errors.append("Email address is invalid.")
            else:
                if email.lower() in taken_emails:
                    errors.append("A user with this email already exists.")
                elif email.lower() in seen_emails:
                    errors.append("Email is repeated in this file.")
        role = roles.get(row["role"])
        if role is None:
            errors.append("Role is invalid.")
        elif role.scope_kind != scope.kind:
            errors.append(f"Role {role.slug} cannot be assigned to a {scope.kind} scope.")
        seen_names.add(username.lower())
        seen_emails.add(email.lower())
        results.append({"row": index, **row, "errors": errors})
    return results


class AccountImportView(APIView):
    """Bulk-create accounts from CSV. Dry run validates; apply is all-or-nothing."""

    def post(self, request):
        # HTML-style bodies would turn a missing boolean into False, i.e. "apply".
        if "dry_run" not in request.data:
            raise serializers.ValidationError({"dry_run": "This field is required."})
        serializer = ImportInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        scope = data["scope"]
        authorization.require(principal=request.user, capability="access.manage", scope=scope)
        results = validate_rows(scope, parse_rows(data["csv"]))
        invalid = sum(bool(row["errors"]) for row in results)
        summary = {"total": len(results), "valid": len(results) - invalid, "invalid": invalid}
        body = {"dry_run": data["dry_run"], "summary": summary, "rows": results}
        if data["dry_run"]:
            return no_store(Response(body))
        if invalid:
            body["detail"] = "Fix the invalid rows before importing. Nothing was created."
            return no_store(Response(body, status=400))
        try:
            body["credentials"] = self.apply(request.user, scope, results)
        except (IntegrityError, ValidationError):
            return no_store(
                Response(
                    {"detail": "Another change conflicted with this import. Nothing was created."},
                    status=409,
                )
            )
        return no_store(Response(body, status=201))

    @staticmethod
    @transaction.atomic
    def apply(actor, scope, rows):
        roles = {role.slug: role for role in Role.objects.all()}
        credentials = []
        for row in rows:
            candidate = get_user_model()(username=row["username"], email=row["email"])
            password = temporary_password(candidate)
            create_account(
                actor=actor,
                scope=scope,
                role=roles[row["role"]],
                password=password,
                username=row["username"],
                email=row["email"],
                first_name=row["first_name"],
                last_name=row["last_name"],
            )
            credentials.append({"username": row["username"], "temporary_password": password})
        AuditEvent.objects.create(
            actor=actor, scope=scope, action="accounts.imported", metadata={"count": len(rows)}
        )
        return credentials
