from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from ..decorators import controller, get
from ..services.instructor_dashboard import build_instructor_dashboard


@controller("instructor-offerings", basename="instructor-offering")
class InstructorOfferingDashboardController(viewsets.GenericViewSet):
    """Assigned offerings with grading progress and action feed. Always scoped to request.user."""

    permission_classes = [IsAuthenticated]

    @get()
    def list(self, request, *args, **kwargs):
        data = build_instructor_dashboard(request.user, term_id=request.query_params.get("term"))
        return Response(data)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
