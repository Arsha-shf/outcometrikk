import hashlib
import json
from uuid import UUID

from django.core.exceptions import PermissionDenied
from django.http import FileResponse, HttpResponse
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound
from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from academic.services import academic_service_provider
from jobs.models import Job
from jobs.services import JobIdempotencyConflict, JobService

from .models import ReportExportArtifact
from .serializers import ExportQuerySerializer
from .services import (
    ExportNotFound,
    ExportTooLarge,
    ReportExportService,
    ReportGenerationError,
    report_service_provider,
)


class ExportTooLargeError(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "This export is too large to download directly."
    default_code = "export_too_large"


class ExportFailedError(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "The report could not be generated. Published results are not affected."
    default_code = "export_failed"


class JSONErrorNegotiation(BaseContentNegotiation):
    """Always negotiate JSON for errors.

    The contract's `format=csv|pdf` query parameter would otherwise be read by DRF as its
    own response-format override and fail with 404 before the view runs. Successful
    responses are plain file responses, so only error bodies are negotiated.
    """

    def select_parser(self, request, parsers):
        return parsers[0] if parsers else None

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type


class ReportExportController(APIView):
    """GET /api/v1/reports/exports/ — thin HTTP adapter; the service owns every decision."""

    permission_classes = [IsAuthenticated]
    service_provider = report_service_provider
    content_negotiation_class = JSONErrorNegotiation

    def get(self, request):
        query = ExportQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        service = self.service_provider.provide(ReportExportService, actor=request.user)
        try:
            export = service.export(**query.validated_data)
        except ExportNotFound as exc:
            raise NotFound from exc
        except ExportTooLarge:
            payload = {key: str(value) for key, value in query.validated_data.items()}
            idempotency_key = request.headers.get("Idempotency-Key", "").strip()
            if not idempotency_key:
                idempotency_key = (
                    "export-"
                    + hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
                )
            try:
                job, _ = academic_service_provider.provide(JobService).create(
                    owner=request.user,
                    task_name="reports.tasks.export",
                    idempotency_key=idempotency_key,
                    payload=payload,
                )
            except JobIdempotencyConflict as conflict:
                raise ExportTooLargeError from conflict
            response = Response(
                {
                    "job_id": str(job.pk),
                    "status": job.status,
                    "poll_url": f"/api/v1/jobs/{job.pk}/",
                    "download_url": f"/api/v1/reports/exports/{job.pk}/download/",
                },
                status=status.HTTP_202_ACCEPTED,
            )
            response["Location"] = f"/api/v1/jobs/{job.pk}/"
            return response
        except ReportGenerationError as exc:
            raise ExportFailedError from exc
        response = HttpResponse(export.content, content_type=export.content_type)
        response["Content-Disposition"] = f'attachment; filename="{export.filename}"'
        return response

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class ReportExportDownloadController(APIView):
    """Serve completed artifacts only after rechecking current report authorization."""

    permission_classes = [IsAuthenticated]
    service_provider = report_service_provider

    def get(self, request, job_id):
        try:
            job = Job.objects.select_related("owner").get(pk=UUID(str(job_id)), owner=request.user)
        except (Job.DoesNotExist, ValueError):
            raise NotFound
        if job.status != Job.Status.SUCCEEDED:
            raise NotFound
        artifact = ReportExportArtifact.objects.filter(job=job).first()
        if artifact is None:
            raise NotFound
        payload = job.payload
        service = self.service_provider.provide(ReportExportService, actor=request.user)
        try:
            service.authorize(
                publication_id=UUID(str(payload["publication_id"])),
                scope=str(payload["scope"]),
                program_id=(
                    UUID(str(payload["program_id"])) if payload.get("program_id") else None
                ),
                enforce_limit=False,
            )
        except (ExportNotFound, PermissionDenied, ExportTooLarge) as exc:
            raise NotFound from exc
        response = FileResponse(artifact.file.open("rb"), content_type=artifact.content_type)
        response["Content-Disposition"] = f'attachment; filename="{artifact.filename}"'
        return response

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response
