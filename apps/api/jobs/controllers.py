from uuid import UUID

from django.http import Http404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from academic.decorators import controller, get
from academic.services import academic_service_provider

from .serializers import JobStatusSerializer
from .services import JobService


@controller("jobs", basename="job")
class JobController(ViewSet):
    """Thin HTTP adapter for owner-scoped durable job status."""

    permission_classes = [IsAuthenticated]

    def __init__(self, service: JobService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or academic_service_provider.provide(JobService)

    @get("{id}")
    def retrieve(self, request, pk=None):
        try:
            job_id = UUID(str(pk))
        except ValueError as exc:
            raise Http404 from exc
        job = self.service.get_for_owner(job_id=job_id, owner=request.user)
        if job is None:
            raise Http404
        response = Response(JobStatusSerializer(job).data)
        response["Cache-Control"] = "no-store"
        return response
