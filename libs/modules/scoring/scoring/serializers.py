"""HTTP serializers for the academic scoring bounded context."""

from catalog.models import (
    AcademicTerm,
    CourseOffering,
    Program,
)
from curriculum.models import (
    ProgramOutcome,
)
from django.conf import settings
from rest_framework import serializers

from scoring.models import (
    CalculationRun,
    OutcomeScore,
    Publication,
)

ROUNDING_POLICY = "ROUND_HALF_UP"


class CalculationRunSerializer(serializers.ModelSerializer):
    class Meta:
        model = CalculationRun
        fields = [
            "id",
            "scope_kind",
            "program",
            "offering",
            "po_set_version",
            "engine_version",
            "policy_version",
            "input_hash",
            "manifest",
            "status",
            "is_complete_for_publication",
            "error_detail",
            "created_by",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class OutcomeScoreSerializer(serializers.ModelSerializer):
    display_value = serializers.SerializerMethodField()

    class Meta:
        model = OutcomeScore
        fields = [
            "id",
            "run",
            "level",
            "student",
            "offering",
            "learning_outcome",
            "program_outcome",
            "outcome_code",
            "value",
            "display_value",
            "numerator",
            "denominator",
            "coverage",
            "status",
            "evidence",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_display_value(self, obj: OutcomeScore) -> str | None:
        return (obj.evidence or {}).get("display_value")


class OfferingCalculationRunCreateSerializer(serializers.Serializer):
    offering = serializers.PrimaryKeyRelatedField(queryset=CourseOffering.objects.all())


class ProgramCalculationRunCreateSerializer(serializers.Serializer):
    program = serializers.PrimaryKeyRelatedField(queryset=Program.objects.all())


class PublicationSerializer(serializers.ModelSerializer):
    stale = serializers.SerializerMethodField()
    scope_kind = serializers.CharField(source="run.scope_kind", read_only=True)
    program_code = serializers.CharField(source="program.code", read_only=True)
    program_title = serializers.CharField(source="program.title", read_only=True)
    offering_label = serializers.SerializerMethodField()
    term_label = serializers.SerializerMethodField()
    program_outcomes = serializers.SerializerMethodField()
    rounding_policy = serializers.SerializerMethodField()
    attainment_threshold = serializers.SerializerMethodField()

    class Meta:
        model = Publication
        fields = [
            "id",
            "program",
            "program_code",
            "program_title",
            "offering",
            "offering_label",
            "term",
            "term_label",
            "run",
            "scope_kind",
            "series_version",
            "po_set_version",
            "audience",
            "input_hash",
            "rounding_policy",
            "attainment_threshold",
            "idempotency_key",
            "published_by",
            "published_at",
            "stale",
            "program_outcomes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_stale(self, obj: Publication) -> bool:
        stale_map = self.context.get("stale_map")
        if stale_map is not None and obj.pk in stale_map:
            return bool(stale_map[obj.pk])
        if "stale" in self.context:
            return bool(self.context["stale"])
        service = self.context.get("publication_service")
        if service is not None:
            return service.is_stale(publication=obj)
        return False

    def get_rounding_policy(self, obj: Publication) -> str:
        return ROUNDING_POLICY

    def get_attainment_threshold(self, obj: Publication) -> float | None:
        value = getattr(settings, "OUTCOME_ATTAINMENT_THRESHOLD", None)
        return None if value is None else float(value)

    def get_offering_label(self, obj: Publication) -> str | None:
        if obj.offering_id is None:
            return None
        return f"{obj.offering.course.code} · {obj.offering.section}"

    def get_term_label(self, obj: Publication) -> str | None:
        if obj.term_id is None:
            return None
        return f"{obj.term.year} {obj.term.season.title()}"

    def get_program_outcomes(self, obj: Publication) -> list[dict[str, object]]:
        outcomes_map = self.context.get("program_outcomes_map")
        if outcomes_map is not None:
            key = (obj.program_id, obj.po_set_version)
            if key in outcomes_map:
                return outcomes_map[key]
        outcomes = ProgramOutcome.objects.filter(
            outcome_set__program_id=obj.program_id,
            outcome_set__version=obj.po_set_version,
        ).order_by("ordering", "id")
        return [
            {
                "code": po.code,
                "label": po.label,
                "description": po.description,
                "ordering": po.ordering,
            }
            for po in outcomes
        ]


class PublicationCreateSerializer(serializers.Serializer):
    run = serializers.PrimaryKeyRelatedField(queryset=CalculationRun.objects.all())
    expected_series_version = serializers.IntegerField(min_value=0)
    expected_input_hash = serializers.CharField(max_length=64)
    audience = serializers.ChoiceField(choices=Publication.Audience.choices)
    idempotency_key = serializers.CharField(max_length=128)
    term = serializers.PrimaryKeyRelatedField(
        queryset=AcademicTerm.objects.all(), required=False, allow_null=True, default=None
    )

    def validate_expected_input_hash(self, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned:
            raise serializers.ValidationError("This field may not be blank.")
        return cleaned

    def validate_idempotency_key(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("This field may not be blank.")
        return cleaned
