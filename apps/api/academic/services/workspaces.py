from typing import Any

from access.identity import user_data
from access.models import RoleAssignment
from access.policy import AuthorizationService
from catalog.services import CatalogWorkspaceService
from django.core.exceptions import PermissionDenied
from wireup import injectable

from .. import scoping
from ..models import Enrollment


@injectable
class WorkspaceService:
    def __init__(
        self,
        auth_service: AuthorizationService | None = None,
        *,
        actor: Any = None,
        catalog_service: CatalogWorkspaceService | None = None,
    ):
        self.auth_service = auth_service or AuthorizationService()
        self.actor = actor
        self.catalog_service = catalog_service or CatalogWorkspaceService(
            auth_service=self.auth_service, actor=actor
        )

    def instructor_offerings(self, actor: Any = None):
        effective_actor = actor if actor is not None else self.actor
        return self.catalog_service.instructor_offerings(actor=effective_actor)

    def instructor_roster(self, offering, actor: Any = None):
        effective_actor = actor if actor is not None else self.actor
        return scoping.scope_enrollments(
            effective_actor, Enrollment.objects.filter(offering=offering).select_related("student")
        ).order_by("student__last_name", "student__first_name", "student__username")

    def student_enrollments(self, actor: Any = None):
        effective_actor = actor if actor is not None else self.actor
        assignments = RoleAssignment.objects.filter(
            user=effective_actor, role_id="student", revoked_at__isnull=True
        ).values_list("scope_id", flat=True)
        if not assignments.exists():
            raise PermissionDenied("Student access is required.")
        return (
            Enrollment.objects.filter(student=effective_actor, offering_id__in=assignments)
            .select_related("offering__course", "offering__term", "offering__program")
            .order_by("offering__term__year", "offering__term__season", "offering__course__code")
        )

    def coordinator_programs(self, actor: Any = None):
        effective_actor = actor if actor is not None else self.actor
        return self.catalog_service.coordinator_programs(actor=effective_actor)

    def coordinator_offerings(self, programs, actor: Any = None):
        return self.catalog_service.coordinator_offerings(programs, actor=actor)

    def coordinator_memberships(self, programs, actor: Any = None):
        return self.catalog_service.coordinator_memberships(programs, actor=actor)

    @staticmethod
    def membership_user_data(membership):
        return {
            **user_data(membership.user),
            "program_id": str(membership.program_id),
            "student_number": membership.student_number,
            "membership_status": membership.status,
        }
