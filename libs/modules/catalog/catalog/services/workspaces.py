from typing import Any

from access.models import DirectCapabilityGrant, RoleAssignment, Scope
from access.policy import AuthorizationService
from django.core.exceptions import PermissionDenied
from django.db.models import Count, Q
from wireup import injectable

from ..models import CourseOffering, Program, ProgramMembership

INSTRUCTOR_CAPABILITIES = (
    "grades.view",
    "grades.edit",
    "grades.release",
    "offering.manage",
    "syllabus.draft",
)


@injectable
class CatalogWorkspaceService:
    """Queries catalog records visible in instructor and coordinator workspaces."""

    def __init__(self, auth_service: AuthorizationService | None = None, *, actor: Any = None):
        self.auth_service = auth_service or AuthorizationService()
        self.actor = actor

    def instructor_offerings(self, actor: Any = None):
        effective_actor = actor if actor is not None else self.actor
        if not self._is_active_user(effective_actor):
            raise PermissionDenied("Instructor access is required.")
        assignments = RoleAssignment.objects.filter(
            user=effective_actor, role_id="instructor", revoked_at__isnull=True
        )
        grant_scopes = DirectCapabilityGrant.objects.filter(
            user=effective_actor,
            capability_id__in=INSTRUCTOR_CAPABILITIES,
            revoked_at__isnull=True,
            scope__kind=Scope.Kind.OFFERING,
        ).values_list("scope_id", flat=True)
        scopes = Scope.objects.filter(
            Q(pk__in=assignments.values_list("scope_id", flat=True)) | Q(pk__in=grant_scopes),
            kind=Scope.Kind.OFFERING,
        )
        if not assignments.exists() and not scopes.exists():
            raise PermissionDenied("Instructor access is required.")
        return (
            CourseOffering.objects.filter(pk__in=scopes)
            .select_related("course", "term", "program")
            .order_by("term__year", "term__season", "course__code", "section")
        )

    def coordinator_programs(self, actor: Any = None):
        effective_actor = actor if actor is not None else self.actor
        scopes = Scope.objects.filter(
            self.auth_service.scope_filter(effective_actor, "program.manage", prefix=""),
            kind=Scope.Kind.PROGRAM,
        )
        if not scopes.exists():
            raise PermissionDenied("Program coordinator access is required.")
        return Program.objects.filter(pk__in=scopes).select_related("department")

    @staticmethod
    def coordinator_offerings(programs, actor: Any = None):
        return (
            CourseOffering.objects.filter(program__in=programs)
            .select_related("course", "term")
            .annotate(enrolled_count=Count("enrollments"))
        )

    @staticmethod
    def coordinator_memberships(programs, actor: Any = None):
        return ProgramMembership.objects.filter(program__in=programs).select_related(
            "user", "program"
        )

    @staticmethod
    def student_numbers_by_program(program_ids, user_ids) -> dict[tuple[Any, Any], str]:
        if not program_ids or not user_ids:
            return {}
        memberships = ProgramMembership.objects.filter(
            program_id__in=program_ids,
            user_id__in=user_ids,
        ).values_list("program_id", "user_id", "student_number")
        return {(program_id, user_id): number for program_id, user_id, number in memberships}

    @staticmethod
    def _is_active_user(actor: Any) -> bool:
        return bool(
            actor
            and getattr(actor, "is_authenticated", False)
            and getattr(actor, "is_active", False)
        )
