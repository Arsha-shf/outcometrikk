import hashlib
import json

from academic.services import academic_service_provider
from access.http import (
    DefaultApiPagination,
    controller,
    get,
    post,
    scoped_permission,
    validate_payload,
)
from curriculum.models import ProgramOutcome
from django.conf import settings
from django.db.models import Q
from jobs.services import JobIdempotencyConflict, JobService
from rest_framework import mixins, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from scoring.models import Publication
from scoring.serializers import (
    OutcomeScoreSerializer,
    PublicationCreateSerializer,
    PublicationSerializer,
)
from scoring.services import PublicationConflict, PublicationService
from scoring.services.published_cache import PublishedProjectionCache
from scoring.services.student_profile import build_student_po_profile


@controller("publications", basename="publication")
class PublicationController(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """HTTP surface for immutable outcome publications, stale detection, and scoped score reads."""

    serializer_class = PublicationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination
    http_method_names = ["get", "post", "head", "options"]

    def __init__(self, service: PublicationService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or PublicationService()
        self.published_cache = PublishedProjectionCache()

    def get_queryset(self):
        filters = dict(self.request.query_params.items())
        return self.service.get_queryset(actor=self.request.user, **filters)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["publication_service"] = self.service
        return context

    def _build_list_serializer_context(self, publications):
        context = self.get_serializer_context()
        if not publications:
            context["stale_map"] = {}
            context["program_outcomes_map"] = {}
            return context

        context["stale_map"] = self.service.batch_is_stale(publications=publications)

        keys = {(pub.program_id, pub.po_set_version) for pub in publications}
        outcomes_map: dict[tuple, list[dict[str, object]]] = {k: [] for k in keys}
        po_filter = Q()
        for program_id, version in keys:
            po_filter |= Q(outcome_set__program_id=program_id, outcome_set__version=version)
        for prog_id, ver, code, label, description, ordering in (
            ProgramOutcome.objects.filter(po_filter)
            .order_by("ordering", "id")
            .values_list(
                "outcome_set__program_id",
                "outcome_set__version",
                "code",
                "label",
                "description",
                "ordering",
            )
        ):
            key = (prog_id, ver)
            if key in outcomes_map:
                outcomes_map[key].append(
                    {
                        "code": code,
                        "label": label,
                        "description": description,
                        "ordering": ordering,
                    }
                )
        context["program_outcomes_map"] = outcomes_map
        return context

    @get()
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(
                page, many=True, context=self._build_list_serializer_context(page)
            )
            return self.get_paginated_response(serializer.data)
        items = list(queryset)
        serializer = self.get_serializer(
            items, many=True, context=self._build_list_serializer_context(items)
        )
        return Response(serializer.data)

    @get("{id}")
    def retrieve(self, request, *args, **kwargs):
        return super().retrieve(request, *args, **kwargs)

    @post(
        permission_classes=[
            IsAuthenticated,
            scoped_permission("outcomes.publish", scope_field="run.program"),
        ]
    )
    @validate_payload(PublicationCreateSerializer)
    def create(self, request, *args, payload=None, **kwargs):
        try:
            publication, replayed = self.service.publish(actor=request.user, **payload)
        except PublicationConflict as exc:
            return Response(
                {"code": exc.code, "detail": exc.detail},
                status=status.HTTP_409_CONFLICT,
            )
        serializer = PublicationSerializer(publication, context=self.get_serializer_context())
        return Response(
            serializer.data,
            status=status.HTTP_200_OK if replayed else status.HTTP_201_CREATED,
        )

    @post(
        "async",
        url_name="create-async",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("outcomes.publish", scope_field="run.program"),
        ],
    )
    @validate_payload(PublicationCreateSerializer)
    def create_async(self, request, *args, payload=None, **kwargs):
        job_payload = {
            "run_id": str(payload["run"].pk),
            "expected_series_version": payload["expected_series_version"],
            "expected_input_hash": payload["expected_input_hash"],
            "audience": payload["audience"],
            "idempotency_key": payload["idempotency_key"],
            "term_id": str(payload["term"].pk) if payload.get("term") else None,
            "trace_id": request.headers.get("X-Trace-ID", "")[:128],
        }
        explicit_key = request.headers.get("Idempotency-Key", "").strip()
        key = explicit_key or (
            "scoring:publication:"
            + hashlib.sha256(json.dumps(job_payload, sort_keys=True).encode()).hexdigest()
        )
        try:
            job, _ = academic_service_provider.provide(JobService).create(
                owner=request.user,
                task_name="scoring.tasks.publish",
                idempotency_key=key,
                payload=job_payload,
            )
        except JobIdempotencyConflict:
            return Response(
                {
                    "code": "idempotency_conflict",
                    "detail": "A request with this idempotency key already exists.",
                },
                status=409,
            )
        response = Response(
            {
                "job_id": str(job.pk),
                "status": job.status,
                "poll_url": f"/api/v1/jobs/{job.pk}/",
                "workflow": "publication",
            },
            status=status.HTTP_202_ACCEPTED,
        )
        response["Location"] = f"/api/v1/jobs/{job.pk}/"
        return response

    @get("{id}/scores", url_name="scores")
    def scores(self, request, *args, **kwargs):
        publication = self.get_object()
        filters = dict(request.query_params.items())
        rows = self.service.list_scores(publication=publication, actor=request.user, **filters)
        return Response(OutcomeScoreSerializer(rows, many=True).data)

    @get("{id}/student-profile", url_name="student_profile")
    def student_profile(self, request, *args, **kwargs):
        """Return the authenticated student's profile projection for a publication."""
        publication = self.get_object()
        if publication.audience != Publication.Audience.STUDENT:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        threshold = getattr(settings, "OUTCOME_ATTAINMENT_THRESHOLD", None)
        cache_key = self.published_cache.key(
            "student-profile",
            publication.pk,
            publication.series_version,
            publication.input_hash,
            request.user.pk,
            publication.po_set_version,
            threshold,
        )

        def compute() -> list[dict]:
            rows = self.service.list_scores(
                publication=publication,
                actor=request.user,
                student=request.user,
            )
            outcomes = ProgramOutcome.objects.filter(
                outcome_set__program_id=publication.program_id,
                outcome_set__version=publication.po_set_version,
            ).order_by("ordering", "id")
            return build_student_po_profile(rows, outcomes, threshold=threshold)

        profile = self.published_cache.get_or_set(
            cache_key,
            compute,
            is_valid=lambda value: (
                isinstance(value, list)
                and all(isinstance(item, dict) and "value" in item for item in value)
            ),
        )
        return Response(
            {
                "items": profile,
                "measured_count": sum(item["value"] is not None for item in profile),
            }
        )

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
