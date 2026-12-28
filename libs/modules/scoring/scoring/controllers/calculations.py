from academic.services import academic_service_provider
from access.http import (
    DefaultApiPagination,
    controller,
    get,
    post,
    scoped_permission,
    validate_payload,
)
from jobs.services import JobIdempotencyConflict, JobService
from rest_framework import mixins, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from scoring.models import CalculationRun
from scoring.serializers import (
    CalculationRunSerializer,
    OfferingCalculationRunCreateSerializer,
    OutcomeScoreSerializer,
    ProgramCalculationRunCreateSerializer,
)
from scoring.services import CALC_POLICY_VERSION, ENGINE_VERSION, CalculationService


@controller("calculation-runs", basename="calculation-run")
class CalculationRunController(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """HTTP surface for offering and cumulative program outcome calculation runs."""

    serializer_class = CalculationRunSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination
    http_method_names = ["get", "post", "head", "options"]

    def __init__(self, service: CalculationService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or CalculationService()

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
        "offering",
        url_name="run-offering",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.view", scope_field="offering"),
        ],
    )
    @validate_payload(OfferingCalculationRunCreateSerializer)
    def run_offering(self, request, *args, payload=None, **kwargs):
        run, created = self.service.run_offering(offering=payload["offering"], actor=request.user)
        return Response(
            CalculationRunSerializer(run).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    @post(
        "program",
        url_name="run-program",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("outcomes.view", scope_field="program"),
        ],
    )
    @validate_payload(ProgramCalculationRunCreateSerializer)
    def run_program(self, request, *args, payload=None, **kwargs):
        run, created = self.service.run_program(program=payload["program"], actor=request.user)
        return Response(
            CalculationRunSerializer(run).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def _queue_calculation(self, *, request, scope_kind: str, target) -> Response:
        target_id = str(target.pk)
        revision = target.input_revision
        target_field = "offering_id" if scope_kind == "offering" else "program_id"
        key = request.headers.get("Idempotency-Key", "").strip() or (
            f"scoring:{scope_kind}:{target_id}:revision:{revision}:"
            f"engine:{ENGINE_VERSION}:policy:{CALC_POLICY_VERSION}"
        )
        payload = {
            "scope_kind": scope_kind,
            target_field: target_id,
            "input_revision": revision,
            "trace_id": request.headers.get("X-Trace-ID", "")[:128],
            "authorization_capability": (
                "grades.view" if scope_kind == "offering" else "outcomes.view"
            ),
            "authorization_scope_id": target_id,
        }
        try:
            job, _ = academic_service_provider.provide(JobService).create(
                owner=request.user,
                task_name="scoring.tasks.calculate",
                idempotency_key=key,
                payload=payload,
            )
        except JobIdempotencyConflict as _exc:
            return Response(
                {
                    "code": "idempotency_conflict",
                    "detail": "A job with this idempotency key already exists.",
                },
                status=409,
            )
        response = Response(
            {
                "job_id": str(job.pk),
                "status": job.status,
                "poll_url": f"/api/v1/jobs/{job.pk}/",
                "workflow": "scoring",
            },
            status=status.HTTP_202_ACCEPTED,
        )
        response["Location"] = f"/api/v1/jobs/{job.pk}/"
        return response

    @post(
        "offering/async",
        url_name="run-offering-async",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("grades.view", scope_field="offering"),
        ],
    )
    @validate_payload(OfferingCalculationRunCreateSerializer)
    def run_offering_async(self, request, *args, payload=None, **kwargs):
        return self._queue_calculation(
            request=request,
            scope_kind=CalculationRun.ScopeKind.OFFERING,
            target=payload["offering"],
        )

    @post(
        "program/async",
        url_name="run-program-async",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("outcomes.view", scope_field="program"),
        ],
    )
    @validate_payload(ProgramCalculationRunCreateSerializer)
    def run_program_async(self, request, *args, payload=None, **kwargs):
        return self._queue_calculation(
            request=request,
            scope_kind=CalculationRun.ScopeKind.PROGRAM,
            target=payload["program"],
        )

    @get("{id}/scores", url_name="scores")
    def scores(self, request, *args, **kwargs):
        run = self.get_object()
        filters = dict(request.query_params.items())
        rows = self.service.list_scores(run=run, **filters)
        return Response(OutcomeScoreSerializer(rows, many=True).data)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
