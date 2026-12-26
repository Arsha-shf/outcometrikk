import uuid

from django.core.exceptions import ValidationError
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from ..decorators import controller, get
from ..services.coordinator_dashboard import CoordinatorDashboardService
from ..services.provider import academic_service_provider


def _uuid_param(request, name: str) -> uuid.UUID | None:
    raw = request.query_params.get(name)
    if not raw:
        return None
    try:
        return uuid.UUID(raw)
    except ValueError as exc:
        raise ValidationError({name: f"Invalid UUID for {name}."}) from exc


@controller("coordinator-dashboard", basename="coordinator-dashboard")
class CoordinatorDashboardController(viewsets.GenericViewSet):
    """Program command center read model. Limited to programs the actor coordinates."""

    permission_classes = [IsAuthenticated]

    def __init__(self, service: CoordinatorDashboardService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or academic_service_provider.provide(CoordinatorDashboardService)

    @get()
    def list(self, request, *args, **kwargs):
        data = self.service.build(
            request.user,
            program_id=_uuid_param(request, "program"),
            term_id=_uuid_param(request, "term"),
        )
        return Response(data)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
