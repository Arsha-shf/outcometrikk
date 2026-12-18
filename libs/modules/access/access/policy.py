"""One policy shared by HTTP adapters, selectors and domain services."""

import os
from contextlib import nullcontext
from dataclasses import dataclass

from django.core.exceptions import PermissionDenied
from django.db.models import Q
from wireup import injectable

from .models import DirectCapabilityGrant, RoleAssignment, Scope

_TRUTHY = {"1", "true", "yes", "on"}


def _authorize_span(capability: str, scope, resource):
    if os.getenv("OTEL_ENABLED", "").strip().lower() not in _TRUTHY:
        return nullcontext(None)
    try:
        from opentelemetry import trace
    except ImportError:
        return nullcontext(None)
    tracer = trace.get_tracer("outcometrik.access")
    span_cm = tracer.start_as_current_span("access.authorize")
    return span_cm


CAPABILITIES = (
    "access.manage",
    "accounts.create",
    "program.manage",
    "offering.manage",
    "grades.view",
    "grades.edit",
    "grades.release",
    "outcomes.view",
    "outcomes.publish",
    "evidence.view",
    "faculty.preview",
    "grades.export",
    "syllabus.draft",
    "syllabus.approve",
    "policy.decide",
)


@dataclass(frozen=True)
class ResourceContext:
    # Domain code supplies these facts from stored records, never request payloads.
    owner_id: int | None = None
    released: bool = False
    published: bool = False


@injectable
class AuthorizationService:
    def scope_ids(self, principal, capability):
        if (
            capability not in CAPABILITIES
            or not principal
            or not principal.is_authenticated
            or not principal.is_active
        ):
            return set(), set()
        roles = RoleAssignment.objects.filter(
            user=principal,
            revoked_at__isnull=True,
            role__capabilities__code=capability,
        ).exclude(role_id="student")
        # Only roles inherit to descendants. Direct grants apply to exactly one scope.
        inherited = set(roles.values_list("scope_id", flat=True))
        exact = set(
            DirectCapabilityGrant.objects.filter(
                user=principal,
                revoked_at__isnull=True,
                capability_id=capability,
            ).values_list("scope_id", flat=True)
        )
        return inherited, exact

    def scope_ids_by_capability(self, principal, capabilities):
        """Batch-fetch (inherited_by_cap, exact_by_cap) in 2 queries instead of 2*N."""
        valid = [cap for cap in capabilities if cap in CAPABILITIES]
        inherited_by_cap = {cap: set() for cap in valid}
        exact_by_cap = {cap: set() for cap in valid}
        if not valid or not principal or not principal.is_authenticated or not principal.is_active:
            return inherited_by_cap, exact_by_cap

        role_rows = (
            RoleAssignment.objects.filter(
                user=principal,
                revoked_at__isnull=True,
                role__capabilities__code__in=valid,
            )
            .exclude(role_id="student")
            .values_list("role__capabilities__code", "scope_id")
        )
        for cap, scope_id in role_rows:
            if cap in inherited_by_cap:
                inherited_by_cap[cap].add(scope_id)

        grant_rows = DirectCapabilityGrant.objects.filter(
            user=principal,
            revoked_at__isnull=True,
            capability_id__in=valid,
        ).values_list("capability_id", "scope_id")
        for cap, scope_id in grant_rows:
            if cap in exact_by_cap:
                exact_by_cap[cap].add(scope_id)

        return inherited_by_cap, exact_by_cap

    def scope_ids_for_capabilities(self, principal, capabilities):
        """Return union of (inherited, exact) scope IDs across capabilities in 2 queries."""
        valid = [cap for cap in capabilities if cap in CAPABILITIES]
        if not valid or not principal or not principal.is_authenticated or not principal.is_active:
            return set(), set()
        inherited = set(
            RoleAssignment.objects.filter(
                user=principal,
                revoked_at__isnull=True,
                role__capabilities__code__in=valid,
            )
            .exclude(role_id="student")
            .values_list("scope_id", flat=True)
        )
        exact = set(
            DirectCapabilityGrant.objects.filter(
                user=principal,
                revoked_at__isnull=True,
                capability_id__in=valid,
            ).values_list("scope_id", flat=True)
        )
        return inherited, exact

    @staticmethod
    def scope_filter_from_ids(inherited, exact, prefix="scope"):
        root = f"{prefix}_id" if prefix else "pk"
        if not inherited and not exact:
            return Q(**{f"{root}__in": ()})
        direct = inherited | exact
        if not inherited:
            return Q(**{f"{root}__in": direct})
        parent = f"{prefix}__" if prefix else ""
        return (
            Q(**{f"{root}__in": direct})
            | Q(**{f"{parent}parent_id__in": inherited})
            | Q(**{f"{parent}parent__parent_id__in": inherited})
        )

    def scope_filter(self, principal, capability, prefix="scope"):
        inherited, exact = self.scope_ids(principal, capability)
        return self.scope_filter_from_ids(inherited, exact, prefix=prefix)

    def student_filter(self, principal, capability, prefix="scope"):
        ids = RoleAssignment.objects.filter(
            user=principal,
            role_id="student",
            revoked_at__isnull=True,
            role__capabilities__code=capability,
        ).values_list("scope_id", flat=True)
        return Q(**{f"{prefix}_id__in": ids})

    def allows(self, *, principal, capability, scope, resource=None):
        with _authorize_span(capability, scope, resource) as span:
            decision = self._evaluate_allows(
                principal=principal,
                capability=capability,
                scope=scope,
                resource=resource,
            )
            if span is not None:
                span.set_attribute("access.capability", str(capability))
                if scope is not None:
                    span.set_attribute("access.scope_id", str(scope.pk))
                span.set_attribute("access.has_resource", resource is not None)
                span.set_attribute("access.allowed", decision)
            return decision

    def _evaluate_allows(self, *, principal, capability, scope, resource=None):
        if capability not in CAPABILITIES:
            return False
        if not principal or not principal.is_authenticated or not principal.is_active:
            return False
        if (
            Scope.objects.filter(pk=scope.pk)
            .filter(self.scope_filter(principal, capability, prefix=""))
            .exists()
        ):
            return True
        if resource is None or resource.owner_id != principal.pk:
            return False
        if capability not in {"grades.view", "outcomes.view", "evidence.view"}:
            return False
        if capability in {"grades.view", "evidence.view"} and not resource.released:
            return False
        if capability == "outcomes.view" and not resource.published:
            return False
        return RoleAssignment.objects.filter(
            user=principal,
            scope_id=scope.pk,
            role_id="student",
            revoked_at__isnull=True,
        ).exists()

    def require(self, **kwargs):
        if not self.allows(**kwargs):
            raise PermissionDenied("This action is not permitted in this scope.")


authorization = AuthorizationService()
