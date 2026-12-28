"""Django models owned by the academic gradebook bounded context."""

from access.ids import uuid7
from access.models import AppendOnlyQuerySet
from catalog.models import CourseOffering, ProgramMembership
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import ProtectedError

from . import policy


class TimestampedModel(models.Model):
    """UUID and timestamp base shared by gradebook records."""

    id = models.UUIDField(primary_key=True, default=uuid7, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True

    def delete(self, *args, **kwargs):
        raise ProtectedError(f"{type(self).__name__} records are archived, never deleted.", {self})


class Enrollment(TimestampedModel):
    class Status(models.TextChoices):
        ENROLLED = "enrolled", "Enrolled"
        COMPLETED = "completed", "Completed"
        WITHDRAWN = "withdrawn", "Withdrawn"
        INCOMPLETE = "incomplete", "Incomplete"

    offering = models.ForeignKey(
        CourseOffering, on_delete=models.PROTECT, related_name="enrollments"
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="academic_enrollments"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ENROLLED)
    attempt_number = models.PositiveSmallIntegerField(default=1)
    # Recorded result of the eligibility policy, read by downstream calculations.
    eligible_for_outcomes = models.BooleanField(default=False, editable=False)
    eligibility_policy_version = models.CharField(max_length=32, blank=True, editable=False)

    class Meta:
        db_table = "academic_enrollment"
        constraints = [
            models.UniqueConstraint(
                fields=["offering", "student"], name="uniq_enrollment_offering_student"
            ),
            models.CheckConstraint(
                condition=models.Q(attempt_number__gte=1), name="enrollment_attempt_positive"
            ),
        ]
        indexes = [
            models.Index(fields=["offering", "status", "student"], name="enr_roster_idx"),
            models.Index(fields=["student", "status", "offering"], name="enr_student_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.offering_id}:{self.student_id}"

    def validate_roster_rules(self) -> None:
        if self.offering.status != CourseOffering.Status.ACTIVE:
            raise ValidationError("The offering is not active.")
        is_member = ProgramMembership.objects.filter(
            program_id=self.offering.program_id,
            user_id=self.student_id,
            status=ProgramMembership.Status.ACTIVE,
        ).exists()
        if not is_member:
            raise ValidationError("The student is not an active member of the offering's program.")

    def apply_policy(self) -> None:
        self.eligible_for_outcomes = policy.is_eligible(self.status)
        self.eligibility_policy_version = policy.POLICY_VERSION

    def save(self, *args, **kwargs):
        if self._state.adding:
            self.validate_roster_rules()
            self.apply_policy()
        super().save(*args, **kwargs)


class EnrollmentStatusEvent(TimestampedModel):
    """Append-only record of every status/eligibility decision for an enrollment."""

    enrollment = models.ForeignKey(
        Enrollment, on_delete=models.PROTECT, related_name="status_events"
    )
    from_status = models.CharField(max_length=16, blank=True)
    to_status = models.CharField(max_length=16)
    eligible = models.BooleanField()
    policy_version = models.CharField(max_length=32)
    reason = models.CharField(max_length=255, blank=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "academic_enrollmentstatusevent"
        ordering = ["created_at"]


class Assessment(TimestampedModel):
    """STUB. CUR-01 replaces this with the versioned syllabus assessment.

    Grades only depend on: offering, points_possible, approved status.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"

    offering = models.ForeignKey(
        CourseOffering, on_delete=models.PROTECT, related_name="assessments"
    )
    title = models.CharField(max_length=255)
    points_possible = models.DecimalField(max_digits=7, decimal_places=2)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)

    class Meta:
        db_table = "academic_assessment"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(points_possible__gt=0),
                name="assessment_points_possible_positive",
            )
        ]

    def __str__(self) -> str:
        return self.title


class GradeBatch(TimestampedModel):
    """A set of grades released to students together. Unreleased = faculty-only."""

    offering = models.ForeignKey(
        CourseOffering, on_delete=models.PROTECT, related_name="grade_batches"
    )
    name = models.CharField(max_length=120)
    released_at = models.DateTimeField(null=True, blank=True, editable=False)
    released_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        editable=False,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "academic_gradebatch"
        constraints = [
            models.UniqueConstraint(fields=["offering", "name"], name="uniq_grade_batch_name")
        ]

    def __str__(self) -> str:
        return f"{self.offering_id}:{self.name}"


class Grade(TimestampedModel):
    """Current value of one enrollment/assessment measurement. History is in GradeHistory."""

    class State(models.TextChoices):
        SCORED = "scored", "Scored"  # zero is a real scored value
        MISSING = "missing", "Missing"
        EXEMPT = "exempt", "Exempt"
        WITHDRAWN = "withdrawn", "Withdrawn"
        INCOMPLETE = "incomplete", "Incomplete"

    offering = models.ForeignKey(CourseOffering, on_delete=models.PROTECT, related_name="grades")
    enrollment = models.ForeignKey(
        Enrollment,
        on_delete=models.PROTECT,
        related_name="grades",
        db_index=False,
    )
    assessment = models.ForeignKey(Assessment, on_delete=models.PROTECT, related_name="grades")
    batch = models.ForeignKey(GradeBatch, on_delete=models.PROTECT, related_name="grades")
    state = models.CharField(max_length=16, choices=State.choices)
    points_earned = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    # Snapshot of assessment.points_possible at write time.
    points_possible = models.DecimalField(max_digits=7, decimal_places=2)
    # Optimistic-lock counter. Equals the latest GradeHistory.version.
    version = models.PositiveIntegerField(default=1, editable=False)

    class Meta:
        db_table = "academic_grade"
        constraints = [
            models.UniqueConstraint(
                fields=["enrollment", "assessment"], name="uniq_grade_enrollment_assessment"
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(state="scored", points_earned__isnull=False)
                    | (~models.Q(state="scored") & models.Q(points_earned__isnull=True))
                ),
                name="grade_points_match_state",
            ),
            models.CheckConstraint(
                condition=models.Q(points_earned__isnull=True)
                | (
                    models.Q(points_earned__gte=0)
                    & models.Q(points_earned__lte=models.F("points_possible"))
                ),
                name="grade_points_in_range",
            ),
        ]
        indexes = [
            models.Index(fields=["offering", "batch"], name="grade_offering_batch_idx"),
            models.Index(
                fields=["offering", "enrollment", "assessment"],
                name="grade_offering_enr_asmt_idx",
            ),
            models.Index(
                fields=["offering", "created_at", "id"],
                name="grade_offering_created_id_idx",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.enrollment_id}:{self.assessment_id}"


class GradeHistory(TimestampedModel):
    """Append-only. One row per change, including creation (old_state is blank)."""

    grade = models.ForeignKey(Grade, on_delete=models.PROTECT, related_name="history")
    version = models.PositiveIntegerField()
    old_state = models.CharField(max_length=16, blank=True)
    old_points_earned = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    new_state = models.CharField(max_length=16)
    new_points_earned = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    reason = models.CharField(max_length=255, blank=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )

    objects = AppendOnlyQuerySet.as_manager()

    class Meta:
        db_table = "academic_gradehistory"
        ordering = ["version"]
        constraints = [
            models.UniqueConstraint(fields=["grade", "version"], name="uniq_grade_history_version")
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValidationError("Grade history is immutable.")
        return super().save(*args, **kwargs)


class GradeImportRecord(TimestampedModel):
    """Idempotency and audit ledger for applied CSV grade imports."""

    offering = models.ForeignKey(
        CourseOffering, on_delete=models.PROTECT, related_name="grade_imports"
    )
    batch = models.ForeignKey(GradeBatch, on_delete=models.PROTECT, related_name="grade_imports")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    idempotency_key = models.CharField(max_length=128)
    file_checksum = models.CharField(max_length=64)
    sanitized_filename = models.CharField(max_length=255, blank=True)
    total_rows = models.PositiveIntegerField()
    created_count = models.PositiveIntegerField()
    updated_count = models.PositiveIntegerField()
    unchanged_count = models.PositiveIntegerField(default=0)
    resulting_input_revision = models.PositiveIntegerField()
    response_payload = models.JSONField()

    class Meta:
        db_table = "academic_gradeimportrecord"
        constraints = [
            models.UniqueConstraint(
                fields=["offering", "idempotency_key"],
                name="uniq_grade_import_offering_idempotency",
            )
        ]
        ordering = ["-created_at", "id"]

    def __str__(self) -> str:
        return f"{self.offering_id}:{self.idempotency_key}"


class RosterImportRecord(TimestampedModel):
    """Durable idempotency ledger for applied CSV roster imports."""

    offering = models.ForeignKey(
        CourseOffering, on_delete=models.PROTECT, related_name="roster_imports"
    )
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    idempotency_key = models.CharField(max_length=128)
    file_checksum = models.CharField(max_length=64)
    response_payload = models.JSONField(default=dict)

    class Meta:
        db_table = "academic_rosterimportrecord"
        constraints = [
            models.UniqueConstraint(
                fields=["offering", "idempotency_key"],
                name="uniq_roster_import_offering_idempotency",
            )
        ]
        ordering = ["-created_at", "id"]

    def __str__(self) -> str:
        return f"{self.offering_id}:{self.idempotency_key}"
