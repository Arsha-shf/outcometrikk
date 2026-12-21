from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from ..decorators import controller, get
from ..services.provider import academic_service_provider
from ..services.instructor_dashboard import InstructorDashboardService


@controller("instructor-offerings", basename="instructor-offering")
class InstructorOfferingDashboardController(viewsets.GenericViewSet):
    """Assigned offerings with grading progress and action feed. Always scoped to request.user."""

    permission_classes = [IsAuthenticated]

    def __init__(self, service: InstructorDashboardService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or academic_service_provider.provide(InstructorDashboardService)

    @get()
    def list(self, request, *args, **kwargs):
        data = self.service.build(request.user, term_id=request.query_params.get("term"))
        return Response(data)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
