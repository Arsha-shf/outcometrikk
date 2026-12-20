"""Gradebook visibility rules derived from shared access contracts."""

from access.models import RoleAssignment, Scope
from access.policy import authorization
from django.db.models import Q

ENROLLMENT_STAFF_CAPABILITIES = (
    "grades.view",
    "grades.edit",
    "grades.release",
    "offering.manage",
)


def offering_scope_ids(user, capability):
    """Return offering scopes inherited or granted for one capability."""
    inherited, exact = authorization.scope_ids(user, capability)
    if not inherited and not exact:
        return set()
    return set(
        Scope.objects.filter(
            authorization.scope_filter_from_ids(inherited, exact, prefix=""),
            kind=Scope.Kind.OFFERING,
        ).values_list("pk", flat=True)
    )


def editable_offering_ids(*, actor, candidate_ids):
    """Filter candidate offerings to those where the actor can edit grades."""
    candidates = list(candidate_ids)
    if not candidates:
        return set()
    inherited, exact = authorization.scope_ids(actor, "grades.edit")
    if not inherited and not exact:
        return set()
    return set(
        Scope.objects.filter(
            pk__in=candidates,
        )
        .filter(authorization.scope_filter_from_ids(inherited, exact, prefix=""))
        .values_list("pk", flat=True)
    )


def scope_enrollments(user, queryset):
    """Scope staff roster reads and student reads to each student's own row."""
    inherited, exact = authorization.scope_ids_for_capabilities(user, ENROLLMENT_STAFF_CAPABILITIES)
    staff_scope_ids = set()
    if inherited or exact:
        staff_scope_ids = set(
            Scope.objects.filter(
                authorization.scope_filter_from_ids(inherited, exact, prefix=""),
                kind=Scope.Kind.OFFERING,
            ).values_list("pk", flat=True)
        )
    student_scope_ids = set(
        RoleAssignment.objects.filter(
            user=user, role_id="student", revoked_at__isnull=True
        ).values_list("scope_id", flat=True)
    )
    if not staff_scope_ids and not student_scope_ids:
        return queryset.none()
    if not student_scope_ids:
        return queryset.filter(offering_id__in=staff_scope_ids)
    if not staff_scope_ids:
        return queryset.filter(student=user, offering_id__in=student_scope_ids)
    return queryset.filter(
        Q(offering_id__in=staff_scope_ids) | Q(student=user, offering_id__in=student_scope_ids)
    )
