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
    GradeBatchSerializer,
    GradeBulkSaveSerializer,
    GradeHistorySerializer,
    GradeImportApplySerializer,
    GradeImportDryRunSerializer,
    GradeSerializer,
    GradeUpdateSerializer,
    GradeWriteSerializer,
)
from gradebook.services import (
    GradeBatchService,
    GradeImportService,
    GradeService,
    GradeVersionConflict,
)


@controller("grades", basename="grade")
class GradeController(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Controller for grades with constructor injection and guard protection."""

    serializer_class = GradeSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination
    http_method_names = ["get", "post", "patch", "head", "options"]

    def __init__(
        self,
        service: GradeService | None = None,
        import_service: GradeImportService | None = None,
        **kwargs,
    ):
        super().__init__(**kwargs)
        self.service = service or GradeService()
        self.import_service = import_service or GradeImportService()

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
            scoped_permission("grades.edit", scope_field="enrollment.offering"),
        ]
    )
    @validate_payload(GradeWriteSerializer)
    def create(self, request, *args, payload=None, **kwargs):
        grade = self.service.create(actor=request.user, **payload)
        return Response(GradeSerializer(grade).data, status=status.HTTP_201_CREATED)

    @post(
        "bulk",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    @validate_payload(GradeBulkSaveSerializer)
    def bulk(self, request, *args, payload=None, **kwargs):
        try:
            result = self.service.bulk_save(actor=request.user, **payload)
        except GradeVersionConflict as exc:
            body = {
                "code": "version_conflict",
                "detail": exc.detail,
            }
            if exc.current_version is not None:
                body["current_version"] = exc.current_version
            if exc.current_input_revision is not None:
                body["current_input_revision"] = exc.current_input_revision
            return Response(body, status=status.HTTP_409_CONFLICT)
        return Response(
            {
                "offering": result["offering"],
                "input_revision": result["input_revision"],
                "idempotency_key": result["idempotency_key"],
                "grades": GradeSerializer(result["grades"], many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    @patch(
        "{id}",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    @validate_payload(GradeUpdateSerializer)
    def partial_update(self, request, *args, payload=None, **kwargs):
        grade = self.get_object()
        try:
            updated = self.service.correct(grade=grade, actor=request.user, **payload)
        except GradeVersionConflict as exc:
            return Response(
                {
                    "code": "version_conflict",
                    "detail": "The grade was changed by someone else.",
                    "current_version": exc.current_version,
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(GradeSerializer(updated).data)

    @get(
        "{id}/history",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    def history(self, request, *args, **kwargs):
        grade = self.get_object()
        rows = self.service.history(grade=grade)
        return Response(GradeHistorySerializer(rows, many=True).data)

    @get(
        "import/template",
        url_name="import-template",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    def import_template(self, request, *args, **kwargs):
        offering = get_object_or_404(CourseOffering, pk=request.query_params.get("offering"))
        payload = self.import_service.template_payload(offering=offering)
        return Response(payload, status=status.HTTP_200_OK)

    @post(
        "import/dry-run",
        url_name="import-dry-run",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    @validate_payload(GradeImportDryRunSerializer)
    def import_dry_run(self, request, *args, payload=None, **kwargs):
        report = self.import_service.dry_run(**payload)
        return Response(report, status=status.HTTP_200_OK)

    @post(
        "import/apply",
        url_name="import-apply",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    @validate_payload(GradeImportApplySerializer)
    def import_apply(self, request, *args, payload=None, **kwargs):
        job_payload = {
            "offering_id": str(payload["offering"].pk),
            "csv_text": payload["csv_text"],
            "idempotency_key": payload["idempotency_key"],
            "file_checksum": payload["file_checksum"],
            "expected_input_revision": payload.get("expected_input_revision"),
            "batch_id": str(payload["batch"].pk) if payload.get("batch") else None,
            "batch_name": payload.get("batch_name", ""),
            "filename": payload.get("filename", ""),
        }
        try:
            job, _ = academic_service_provider.provide(JobService).create(
                owner=request.user,
                task_name="gradebook.tasks.apply_grade_import",
                idempotency_key=(
                    "grade-import:"
                    + hashlib.sha256(
                        f"{job_payload['offering_id']}:{payload['idempotency_key']}".encode()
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

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


@controller("grade-batches", basename="grade-batch")
class GradeBatchController(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Controller for grade batches with constructor injection and guard protection."""

    serializer_class = GradeBatchSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination
    http_method_names = ["get", "post", "head", "options"]

    def __init__(self, service: GradeBatchService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or GradeBatchService()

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
            scoped_permission("grades.edit", scope_field="offering"),
        ]
    )
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @post(
        "{id}/release",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.edit", scope_field="offering"),
        ],
    )
    def release(self, request, *args, **kwargs):
        batch = self.get_object()
        released = self.service.release(batch=batch, actor=request.user)
        return Response(self.get_serializer(released).data)

    def perform_create(self, serializer):
        serializer.instance = self.service.create(**serializer.validated_data)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
