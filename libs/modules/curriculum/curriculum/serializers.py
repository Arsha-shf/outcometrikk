"""HTTP serializers for the academic curriculum bounded context."""

from catalog.models import (
    CourseOffering,
    Program,
)
from rest_framework import serializers

from curriculum.models import (
    AssessmentLOMapping,
    CoursePOContribution,
    LearningOutcome,
    LOPOMapping,
    PolicyDecision,
    ProgramOutcome,
    ProgramOutcomeSet,
    Syllabus,
    SyllabusAssessment,
)

from . import policy


class StrictWeightIntegerField(serializers.Field):
    """Integer field that rejects booleans, floats, decimals, and fractional strings."""

    def to_representation(self, value):
        return int(value)

    def to_internal_value(self, data):
        if isinstance(data, bool):
            raise serializers.ValidationError("A valid integer between 1 and 5 is required.")
        if isinstance(data, int):
            val = data
        elif isinstance(data, str):
            stripped = data.strip()
            if not stripped or not (
                stripped.isdigit() or (stripped.startswith("-") and stripped[1:].isdigit())
            ):
                raise serializers.ValidationError("A valid integer between 1 and 5 is required.")
            val = int(stripped)
        else:
            raise serializers.ValidationError("A valid integer between 1 and 5 is required.")

        if not policy.is_valid_course_po_weight(val):
            raise serializers.ValidationError(
                f"Course-to-PO contribution weight must be an integer between "
                f"{policy.MIN_COURSE_PO_WEIGHT} and {policy.MAX_COURSE_PO_WEIGHT}."
            )
        return val


class LearningOutcomeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LearningOutcome
        fields = ["id", "code", "title", "description", "order", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class SyllabusAssessmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SyllabusAssessment
        fields = [
            "id",
            "code",
            "name",
            "due_date",
            "is_released",
            "kind",
            "order",
            "is_required",
            "is_active",
            "max_points",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_max_points(self, value):
        if value <= 0:
            raise serializers.ValidationError("Maximum points must be greater than zero.")
        return value


class CoursePOContributionSerializer(serializers.ModelSerializer):
    program_outcome_code = serializers.CharField(source="program_outcome.code", read_only=True)
    weight = StrictWeightIntegerField()
    governance_role = serializers.SerializerMethodField()
    governance_level = serializers.SerializerMethodField()

    class Meta:
        model = CoursePOContribution
        fields = [
            "id",
            "syllabus",
            "program_outcome",
            "program_outcome_code",
            "weight",
            "governance_role",
            "governance_level",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "syllabus",
            "program_outcome_code",
            "governance_role",
            "governance_level",
            "created_at",
            "updated_at",
        ]

    def get_governance_role(self, obj) -> str:
        return policy.COURSE_PO_WEIGHT_GOVERNANCE_ROLE

    def get_governance_level(self, obj) -> str:
        return policy.COURSE_PO_WEIGHT_DEFAULT_LEVEL


class AssessmentLOMappingSerializer(serializers.ModelSerializer):
    class Meta:
        model = AssessmentLOMapping
        fields = [
            "id",
            "syllabus",
            "assessment",
            "learning_outcome",
            "weight",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "syllabus", "created_at", "updated_at"]


class AssessmentLOMappingEntrySerializer(serializers.Serializer):
    assessment = serializers.PrimaryKeyRelatedField(queryset=SyllabusAssessment.objects.all())
    learning_outcome = serializers.PrimaryKeyRelatedField(queryset=LearningOutcome.objects.all())
    weight = serializers.DecimalField(max_digits=7, decimal_places=2)
    is_active = serializers.BooleanField(required=False, default=True)


class AssessmentLOMatrixReplaceSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    mappings = AssessmentLOMappingEntrySerializer(many=True)


class LOPOMappingSerializer(serializers.ModelSerializer):
    class Meta:
        model = LOPOMapping
        fields = [
            "id",
            "syllabus",
            "learning_outcome",
            "program_outcome",
            "weight",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "syllabus", "created_at", "updated_at"]


class LOPOMappingEntrySerializer(serializers.Serializer):
    learning_outcome = serializers.PrimaryKeyRelatedField(queryset=LearningOutcome.objects.all())
    program_outcome = serializers.PrimaryKeyRelatedField(
        queryset=ProgramOutcome.objects.select_related("outcome_set").all()
    )
    weight = serializers.JSONField()
    is_active = serializers.BooleanField(required=False, default=True)

    def validate_weight(self, value):
        if not isinstance(value, int) or isinstance(value, bool):
            raise serializers.ValidationError("Weight must be an integer between 0 and 5.")
        if value < 0 or value > 5:
            raise serializers.ValidationError("Weight must be an integer between 0 and 5.")
        return value


class LOPOMatrixReplaceSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    mappings = LOPOMappingEntrySerializer(many=True)


class SyllabusSerializer(serializers.ModelSerializer):
    """A syllabus version with its draft-editable children."""

    learning_outcomes = LearningOutcomeSerializer(many=True, read_only=True)
    assessments = SyllabusAssessmentSerializer(many=True, read_only=True)

    po_contributions = CoursePOContributionSerializer(many=True, read_only=True)

    assessment_lo_mappings = AssessmentLOMappingSerializer(many=True, read_only=True)
    lo_po_mappings = LOPOMappingSerializer(many=True, read_only=True)

    class Meta:
        model = Syllabus
        fields = [
            "id",
            "offering",
            "version",
            "status",
            "approved_by",
            "approved_at",
            "po_set_version",
            "mapping_revision",
            "learning_outcomes",
            "assessments",
            "po_contributions",
            "assessment_lo_mappings",
            "lo_po_mappings",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "version",
            "status",
            "approved_by",
            "approved_at",
            "mapping_revision",
            "created_at",
            "updated_at",
        ]


class SyllabusCreateSerializer(serializers.Serializer):
    offering = serializers.PrimaryKeyRelatedField(queryset=CourseOffering.objects.all())
    po_set_version = serializers.IntegerField(required=False, allow_null=True, min_value=1)


class ProgramOutcomeSerializer(serializers.ModelSerializer):
    ordering = serializers.IntegerField(required=False)
    order = serializers.IntegerField(source="ordering", required=False)
    source_url = serializers.CharField(required=False, allow_blank=True)
    source_reference = serializers.CharField(source="source_url", required=False, allow_blank=True)

    class Meta:
        model = ProgramOutcome
        fields = [
            "id",
            "outcome_set",
            "code",
            "label",
            "description",
            "source_url",
            "source_reference",
            "ordering",
            "order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        validators = []

    def validate(self, attrs):
        if not self.partial:
            if "ordering" not in attrs:
                raise serializers.ValidationError({"ordering": "This field is required."})
            if "source_url" not in attrs or not attrs["source_url"].strip():
                raise serializers.ValidationError({"source_url": "This field is required."})
        return attrs


class ProgramOutcomeSetSerializer(serializers.ModelSerializer):
    outcomes = ProgramOutcomeSerializer(many=True, read_only=True)
    active = serializers.BooleanField(read_only=True)

    class Meta:
        model = ProgramOutcomeSet
        fields = [
            "id",
            "program",
            "version",
            "status",
            "active",
            "effective_date",
            "source_reference",
            "activated_at",
            "activated_by",
            "outcomes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "version",
            "status",
            "active",
            "activated_at",
            "activated_by",
            "outcomes",
            "created_at",
            "updated_at",
        ]


class ProgramOutcomeSetActivateSerializer(serializers.Serializer):
    effective_date = serializers.DateField(required=False)


class PolicyDecisionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PolicyDecision
        fields = [
            "id",
            "program",
            "question_key",
            "revision",
            "status",
            "selected_option",
            "effective_version",
            "rationale",
            "linked_tests",
            "supersedes",
            "decided_by",
            "decided_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class PolicyDecisionCreateSerializer(serializers.Serializer):
    program = serializers.PrimaryKeyRelatedField(queryset=Program.objects.all())
    question_key = serializers.ChoiceField(choices=PolicyDecision.Question.choices)
    status = serializers.ChoiceField(choices=PolicyDecision.Status.choices)
    expected_revision = serializers.IntegerField(min_value=0)
    selected_option = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    effective_version = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    rationale = serializers.CharField(required=False, allow_blank=True, default="")
    linked_tests = serializers.ListField(
        child=serializers.CharField(max_length=255),
        required=False,
        allow_empty=True,
        default=list,
    )
