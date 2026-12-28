"""HTTP serializers for the academic gradebook bounded context."""

from catalog.models import (
    CourseOffering,
)
from rest_framework import serializers

from gradebook.models import (
    Assessment,
    Enrollment,
    EnrollmentStatusEvent,
    Grade,
    GradeBatch,
    GradeHistory,
)


class EnrollmentStatusEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnrollmentStatusEvent
        fields = [
            "from_status",
            "to_status",
            "eligible",
            "policy_version",
            "reason",
            "changed_by",
            "created_at",
        ]


class EnrollmentSerializer(serializers.ModelSerializer):
    """Roster row. Status, attempt and eligibility are what downstream calculations read."""

    class Meta:
        model = Enrollment
        fields = [
            "id",
            "offering",
            "student",
            "status",
            "attempt_number",
            "eligible_for_outcomes",
            "eligibility_policy_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "eligible_for_outcomes",
            "eligibility_policy_version",
            "created_at",
            "updated_at",
        ]


class EnrollmentStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Enrollment.Status.choices)
    reason = serializers.CharField(max_length=255, allow_blank=True, default="")


class AssessmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Assessment
        fields = ("id", "offering", "title", "points_possible", "status")
        read_only_fields = fields


class GradeSerializer(serializers.ModelSerializer):
    assessment_title = serializers.CharField(source="assessment.title", read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True)

    class Meta:
        model = Grade
        fields = (
            "id",
            "offering",
            "enrollment",
            "assessment",
            "assessment_title",
            "batch",
            "batch_name",
            "state",
            "points_earned",
            "points_possible",
            "version",
            "updated_at",
        )
        read_only_fields = fields


class GradeWriteSerializer(serializers.Serializer):
    enrollment = serializers.PrimaryKeyRelatedField(queryset=Enrollment.objects.all())
    assessment = serializers.PrimaryKeyRelatedField(queryset=Assessment.objects.all())
    batch = serializers.PrimaryKeyRelatedField(queryset=GradeBatch.objects.all())
    state = serializers.ChoiceField(choices=Grade.State.choices)
    points_earned = serializers.DecimalField(
        max_digits=7, decimal_places=2, required=False, allow_null=True
    )
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class GradeUpdateSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=1)
    state = serializers.ChoiceField(choices=Grade.State.choices)
    points_earned = serializers.DecimalField(
        max_digits=7, decimal_places=2, required=False, allow_null=True
    )
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class GradeBulkItemSerializer(serializers.Serializer):
    enrollment = serializers.PrimaryKeyRelatedField(queryset=Enrollment.objects.all())
    assessment = serializers.PrimaryKeyRelatedField(queryset=Assessment.objects.all())
    batch = serializers.PrimaryKeyRelatedField(queryset=GradeBatch.objects.all())
    state = serializers.ChoiceField(choices=Grade.State.choices)
    points_earned = serializers.DecimalField(
        max_digits=7, decimal_places=2, required=False, allow_null=True
    )
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=1, required=False, allow_null=True)


class GradeBulkSaveSerializer(serializers.Serializer):
    offering = serializers.PrimaryKeyRelatedField(queryset=CourseOffering.objects.all())
    expected_input_revision = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    idempotency_key = serializers.CharField(max_length=128)
    items = GradeBulkItemSerializer(many=True, allow_empty=False)

    def validate_idempotency_key(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("This field may not be blank.")
        return cleaned


class GradeHistorySerializer(serializers.ModelSerializer):
    changed_by = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = GradeHistory
        fields = (
            "version",
            "old_state",
            "old_points_earned",
            "new_state",
            "new_points_earned",
            "reason",
            "changed_by",
            "created_at",
        )
        read_only_fields = fields


class GradeBatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = GradeBatch
        fields = ("id", "offering", "name", "released_at", "created_at")
        read_only_fields = ("id", "released_at", "created_at")


class GradeImportDryRunSerializer(serializers.Serializer):
    offering = serializers.PrimaryKeyRelatedField(queryset=CourseOffering.objects.all())
    csv_text = serializers.CharField(allow_blank=True, trim_whitespace=False)
    batch = serializers.PrimaryKeyRelatedField(
        queryset=GradeBatch.objects.all(), required=False, allow_null=True, default=None
    )
    batch_name = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    filename = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class GradeImportApplySerializer(serializers.Serializer):
    offering = serializers.PrimaryKeyRelatedField(queryset=CourseOffering.objects.all())
    csv_text = serializers.CharField(allow_blank=True, trim_whitespace=False)
    idempotency_key = serializers.CharField(max_length=128)
    file_checksum = serializers.CharField(max_length=64)
    expected_input_revision = serializers.IntegerField(
        min_value=0, required=False, allow_null=True, default=None
    )
    batch = serializers.PrimaryKeyRelatedField(
        queryset=GradeBatch.objects.all(), required=False, allow_null=True, default=None
    )
    batch_name = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    filename = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def validate_idempotency_key(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("This field may not be blank.")
        return cleaned

    def validate_file_checksum(self, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned:
            raise serializers.ValidationError("This field may not be blank.")
        return cleaned


class RosterImportPreviewSerializer(serializers.Serializer):
    offering = serializers.PrimaryKeyRelatedField(queryset=CourseOffering.objects.all())
    csv_text = serializers.CharField(allow_blank=True, trim_whitespace=False)
    filename = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class RosterImportApplySerializer(RosterImportPreviewSerializer):
    idempotency_key = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    file_checksum = serializers.CharField(max_length=64)
    roster_fingerprint = serializers.CharField(max_length=64)
    expected_input_revision = serializers.IntegerField(
        min_value=0, required=False, allow_null=True, default=None
    )

    def validate_file_checksum(self, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned:
            raise serializers.ValidationError("This field may not be blank.")
        return cleaned

    def validate_idempotency_key(self, value: str) -> str:
        return value.strip()
