import hashlib

from academic.services import academic_service_provider
from access.http import (
    DefaultApiPagination,
    controller,
    get,
    patch,
    post,
    scoped_permission,
    validate_payload,
)
from catalog.models import CourseOffering
from django.shortcuts import get_object_or_404
from jobs.services import JobIdempotencyConflict, JobService
from rest_framework import mixins, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from gradebook.serializers import (
    EnrollmentSerializer,
    EnrollmentStatusUpdateSerializer,
    RosterImportApplySerializer,
    RosterImportPreviewSerializer,
)
from gradebook.services import EnrollmentService, RosterImportService


@controller("enrollments", basename="enrollment")
class EnrollmentController(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Controller for enrollments with constructor injection and guard protection."""

    serializer_class = EnrollmentSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination

    def __init__(
        self,
        service: EnrollmentService | None = None,
        import_service: RosterImportService | None = None,
        **kwargs,
    ):
        super().__init__(**kwargs)
        self.service = service or EnrollmentService()
        self.import_service = import_service or RosterImportService()

    def get_queryset(self):
        filters = dict(self.request.query_params.items())
        return self.service.get_queryset(actor=self.request.user, **filters)

    @get()
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @get("{id}")
    def retrieve(self, request, *args, **kwargs):
        return super().retrieve(request, *args, **kwargs)

    @post(
        permission_classes=[
            IsAuthenticated,
            scoped_permission("offering.manage", scope_field="offering"),
        ]
    )
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @patch(
        "{id}",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    @validate_payload(EnrollmentStatusUpdateSerializer)
    def partial_update(self, request, *args, payload=None, **kwargs):
        enrollment = self.get_object()
        updated = self.service.update_status(
            enrollment=enrollment,
            status=payload["status"],
            reason=payload.get("reason", ""),
            actor=request.user,
        )
        return Response(self.get_serializer(updated).data)

    @get(
        "import/template",
        url_name="import-template",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("offering.manage", scope_field="offering"),
        ],
    )
    def import_template(self, request, *args, **kwargs):
        offering = get_object_or_404(CourseOffering, pk=request.query_params.get("offering"))
        return Response(self.import_service.template_payload(offering=offering))

    @post(
        "import/preview",
        url_name="import-preview",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("offering.manage", scope_field="offering"),
        ],
    )
    @validate_payload(RosterImportPreviewSerializer)
    def import_preview(self, request, *args, payload=None, **kwargs):
        return Response(self.import_service.preview(**payload))

    @post(
        "import/apply",
        url_name="import-apply",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("offering.manage", scope_field="offering"),
        ],
    )
    @validate_payload(RosterImportApplySerializer)
    def import_apply(self, request, *args, payload=None, **kwargs):
        checksum = payload["file_checksum"]
        idempotency_key = payload.get("idempotency_key") or (
            f"roster-import:{payload['offering'].pk}:{checksum}"
        )
        job_payload = {
            "offering_id": str(payload["offering"].pk),
            "csv_text": payload["csv_text"],
            "file_checksum": checksum,
            "roster_fingerprint": payload["roster_fingerprint"],
            "expected_input_revision": payload.get("expected_input_revision"),
            "idempotency_key": idempotency_key,
            "filename": payload.get("filename", ""),
        }
        try:
            job, _ = academic_service_provider.provide(JobService).create(
                owner=request.user,
                task_name="gradebook.tasks.apply_roster_import",
                idempotency_key=(
                    "roster-import:"
                    + hashlib.sha256(
                        f"{job_payload['offering_id']}:{idempotency_key}".encode()
                    ).hexdigest()
                ),
                payload=job_payload,
            )
        except JobIdempotencyConflict:
            return Response(
                {
                    "code": "idempotency_conflict",
                    "detail": "A conflicting request already exists for this operation.",
                },
                status=409,
            )
        response = Response(
            {
                "job_id": str(job.pk),
                "status": job.status,
                "poll_url": f"/api/v1/jobs/{job.pk}/",
            },
            status=status.HTTP_202_ACCEPTED,
        )
        response["Location"] = f"/api/v1/jobs/{job.pk}/"
        return response

    def perform_create(self, serializer):
        serializer.instance = self.service.create(
            actor=self.request.user,
            **serializer.validated_data,
        )

    def perform_update(self, serializer):
        serializer.instance = self.service.update(
            instance=serializer.instance,
            **serializer.validated_data,
        )

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
