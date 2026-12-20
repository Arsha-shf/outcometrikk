"""Curriculum visibility rules derived from shared access contracts."""

from access.models import RoleAssignment, Scope
from access.policy import authorization
from django.db.models import Q

from .models import Syllabus


def scope_syllabi(user, queryset):
    """Expose staff drafts and only approved syllabi to enrolled students."""
    staff_scope_ids = set()
    student_scope_ids = set()
    if user is not None and getattr(user, "is_authenticated", False):
        inherited, exact = authorization.scope_ids(user, "syllabus.draft")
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

    approved = Syllabus.Status.APPROVED
    if not student_scope_ids:
        return queryset.filter(offering_id__in=staff_scope_ids).distinct()
    if not staff_scope_ids:
        return queryset.filter(offering_id__in=student_scope_ids, status=approved).distinct()
    return queryset.filter(
        Q(offering_id__in=staff_scope_ids) | Q(offering_id__in=student_scope_ids, status=approved)
    ).distinct()
