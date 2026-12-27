"""Django models owned by the academic curriculum bounded context."""

from access.ids import uuid7
from access.models import AppendOnlyQuerySet
from catalog.models import CourseOffering, Program
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import ProtectedError

from . import policy


class TimestampedModel(models.Model):
    """UUID and timestamp base shared by curriculum records."""

    id = models.UUIDField(primary_key=True, default=uuid7, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True

    def delete(self, *args, **kwargs):
        raise ProtectedError(f"{type(self).__name__} records are archived, never deleted.", {self})


class DraftOnlyModel(TimestampedModel):
    """Rows owned by a syllabus version: writable only while that version is a draft."""

    class Meta:
        abstract = True

    def _assert_draft(self):
        status = (
            Syllabus.objects.filter(pk=self.syllabus_id).values_list("status", flat=True).first()
        )
        if status != Syllabus.Status.DRAFT:
            raise ValidationError("This syllabus version is locked; create a revision instead.")

    def save(self, *args, **kwargs):
        self._assert_draft()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        self._assert_draft()
        # Draft-only unused rows may be removed (CUR-01). This deliberately skips the
        # TimestampedModel "never deleted" guard; locked versions were rejected above.
        return models.Model.delete(self, *args, **kwargs)


class Syllabus(TimestampedModel):
    """A versioned syllabus configuration for one offering.

    Approval freezes a version; further changes are made by creating a new
    revision. The PO-set version is scoped to the offering program.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        RETIRED = "retired", "Retired"

    offering = models.ForeignKey(CourseOffering, on_delete=models.PROTECT, related_name="syllabi")
    version = models.PositiveIntegerField(editable=False)
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.DRAFT, editable=False
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="approved_syllabi",
        editable=False,
    )
    approved_at = models.DateTimeField(null=True, blank=True, editable=False)
    po_set_version = models.PositiveIntegerField(null=True, blank=True, editable=False)
    mapping_revision = models.PositiveIntegerField(default=1, editable=False)

    class Meta:
        db_table = "academic_syllabus"
        constraints = [
            models.UniqueConstraint(
                fields=["offering", "version"], name="uniq_syllabus_offering_version"
            ),
            models.UniqueConstraint(
                fields=["offering"],
                condition=models.Q(status="draft"),
                name="uniq_draft_syllabus_per_offering",
            ),
            models.UniqueConstraint(
                fields=["offering"],
                condition=models.Q(status="approved"),
                name="uniq_official_syllabus_per_offering",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="draft", approved_by__isnull=True, approved_at__isnull=True)
                    | models.Q(
                        status="approved",
                        approved_by__isnull=False,
                        approved_at__isnull=False,
                        po_set_version__isnull=False,
                    )
                    | models.Q(status="retired")
                ),
                name="syllabus_status_matches_approval_metadata",
            ),
        ]
        indexes = [
            models.Index(
                fields=["status", "po_set_version", "offering"],
                name="syl_status_poset_off_idx",
            ),
        ]

    def delete(self, *args, **kwargs):
        if self.status != self.Status.DRAFT:
            raise ValidationError("Only an unused draft syllabus can be deleted.")
        return super().delete(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.offering_id}:v{self.version}"


class LearningOutcome(DraftOnlyModel):
    """A course-level learning outcome that belongs to one syllabus version."""

    syllabus = models.ForeignKey(
        Syllabus, on_delete=models.PROTECT, related_name="learning_outcomes"
    )
    code = models.CharField(max_length=32)
    title = models.CharField(max_length=255, blank=True)
    description = models.TextField()
    order = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "academic_learningoutcome"
        constraints = [
            models.UniqueConstraint(fields=["syllabus", "code"], name="uniq_lo_syllabus_code"),
            models.UniqueConstraint(fields=["syllabus", "order"], name="uniq_lo_syllabus_order"),
        ]

    def __str__(self) -> str:
        return f"{self.syllabus_id}:{self.code}"


class SyllabusAssessment(DraftOnlyModel):
    """A measurable course component with a positive maximum score."""

    class Kind(models.TextChoices):
        EXAM = "exam", "Exam"
        HOMEWORK = "homework", "Homework"
        PROJECT = "project", "Project"
        QUIZ = "quiz", "Quiz"
        LAB = "lab", "Lab"
        OTHER = "other", "Other"

    syllabus = models.ForeignKey(Syllabus, on_delete=models.PROTECT, related_name="assessments")
    code = models.CharField(max_length=32)
    kind = models.CharField(max_length=16, choices=Kind.choices)
    name = models.CharField(max_length=255, blank=True)
    due_date = models.DateField(null=True, blank=True)
    is_released = models.BooleanField(default=False)
    order = models.PositiveSmallIntegerField()
    is_required = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    max_points = models.DecimalField(max_digits=7, decimal_places=2)

    class Meta:
        db_table = "academic_syllabusassessment"
        constraints = [
            models.UniqueConstraint(
                fields=["syllabus", "code"], name="uniq_assessment_syllabus_code"
            ),
            models.UniqueConstraint(
                fields=["syllabus", "order"], name="uniq_assessment_syllabus_order"
            ),
            models.CheckConstraint(
                condition=models.Q(max_points__gt=0),
                name="assessment_positive_max_points",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.syllabus_id}:{self.code}"


class ProgramOutcomeSet(TimestampedModel):
    """Versioned set of program outcomes. Immutable once active."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"

    program = models.ForeignKey(Program, on_delete=models.PROTECT, related_name="outcome_sets")
    version = models.PositiveIntegerField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    effective_date = models.DateField(null=True, blank=True)
    source_reference = models.CharField(max_length=512)
    activated_at = models.DateTimeField(null=True, blank=True, editable=False)
    activated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        editable=False,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "academic_programoutcomeset"
        ordering = ["program", "version"]
        constraints = [
            models.UniqueConstraint(fields=["program", "version"], name="uniq_po_set_version"),
            models.CheckConstraint(
                condition=models.Q(version__gte=1), name="po_set_version_positive"
            ),
            models.UniqueConstraint(
                fields=["program", "effective_date"],
                condition=models.Q(status="active"),
                name="uniq_po_set_active_effective_date",
            ),
            models.CheckConstraint(
                condition=models.Q(status="draft")
                | (
                    models.Q(effective_date__isnull=False)
                    & models.Q(activated_at__isnull=False)
                    & models.Q(activated_by__isnull=False)
                ),
                name="po_set_active_requires_audit",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.program_id}:v{self.version}"

    @property
    def active(self) -> bool:
        return self.status == self.Status.ACTIVE

    def save(self, *args, **kwargs):
        if not self._state.adding:
            stored = type(self).objects.filter(pk=self.pk).values_list("status", flat=True).first()
            if stored == self.Status.ACTIVE:
                raise ValidationError("An active outcome set is immutable. Create a new version.")
        super().save(*args, **kwargs)


class ProgramOutcome(TimestampedModel):
    outcome_set = models.ForeignKey(
        ProgramOutcomeSet, on_delete=models.PROTECT, related_name="outcomes"
    )
    code = models.CharField(max_length=16)
    label = models.CharField(max_length=255)
    description = models.TextField()
    source_url = models.CharField(max_length=512)
    ordering = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "academic_programoutcome"
        ordering = ["outcome_set", "ordering"]
        constraints = [
            models.UniqueConstraint(fields=["outcome_set", "code"], name="uniq_po_set_code"),
            models.UniqueConstraint(
                fields=["outcome_set", "ordering"], name="uniq_po_set_ordering"
            ),
            models.CheckConstraint(
                condition=models.Q(ordering__gte=1), name="po_ordering_positive"
            ),
        ]

    def __str__(self) -> str:
        return self.code

    @property
    def order(self) -> int:
        return self.ordering

    @order.setter
    def order(self, value: int):
        self.ordering = value

    @property
    def source_reference(self) -> str:
        return self.source_url

    @source_reference.setter
    def source_reference(self, value: str):
        self.source_url = value

    @property
    def po_set(self):
        return self.outcome_set

    @po_set.setter
    def po_set(self, value):
        self.outcome_set = value

    def save(self, *args, **kwargs):
        if self.outcome_set.status == ProgramOutcomeSet.Status.ACTIVE:
            raise ValidationError("Outcomes of an active set are immutable.")
        super().save(*args, **kwargs)


class CoursePOContribution(DraftOnlyModel):
    """Course-to-PO contribution weight (integer 1-5) for one syllabus version and bound PO."""

    syllabus = models.ForeignKey(
        Syllabus, on_delete=models.PROTECT, related_name="po_contributions"
    )
    program_outcome = models.ForeignKey(
        ProgramOutcome, on_delete=models.PROTECT, related_name="course_contributions"
    )
    weight = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "academic_coursepocontribution"
        ordering = ["program_outcome__ordering", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["syllabus", "program_outcome"],
                name="uniq_syllabus_po_contribution",
            ),
            models.CheckConstraint(
                condition=models.Q(weight__gte=1, weight__lte=5),
                name="course_po_contribution_weight_1_to_5",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.syllabus_id}:{self.program_outcome_id}={self.weight}"


class AssessmentLOMapping(DraftOnlyModel):
    """Relative weight mapping from a syllabus assessment to a learning outcome."""

    syllabus = models.ForeignKey(
        Syllabus, on_delete=models.PROTECT, related_name="assessment_lo_mappings"
    )
    assessment = models.ForeignKey(
        SyllabusAssessment, on_delete=models.PROTECT, related_name="lo_mappings"
    )
    learning_outcome = models.ForeignKey(
        LearningOutcome, on_delete=models.PROTECT, related_name="assessment_mappings"
    )
    weight = models.DecimalField(max_digits=7, decimal_places=2)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "academic_assessmentlomapping"
        ordering = ["assessment__order", "learning_outcome__order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["syllabus", "assessment", "learning_outcome"],
                name="uniq_syllabus_assessment_lo_mapping",
            ),
            models.CheckConstraint(
                condition=models.Q(weight__gte=0),
                name="assessment_lo_weight_nonnegative",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.syllabus_id}:{self.assessment_id}->{self.learning_outcome_id}={self.weight}"


class LOPOMapping(DraftOnlyModel):
    """Integer 1..5 weight mapping from a syllabus learning outcome to a bound program outcome."""

    syllabus = models.ForeignKey(Syllabus, on_delete=models.PROTECT, related_name="lo_po_mappings")
    learning_outcome = models.ForeignKey(
        LearningOutcome, on_delete=models.PROTECT, related_name="po_mappings"
    )
    program_outcome = models.ForeignKey(
        ProgramOutcome, on_delete=models.PROTECT, related_name="lo_mappings"
    )
    weight = models.PositiveSmallIntegerField()
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "academic_lopomapping"
        ordering = ["learning_outcome__order", "program_outcome__ordering", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["syllabus", "learning_outcome", "program_outcome"],
                name="uniq_syllabus_lo_po_mapping",
            ),
            models.CheckConstraint(
                condition=models.Q(weight__gte=0, weight__lte=5)
                & (
                    models.Q(is_active=False)
                    | models.Q(is_active=True, weight__gte=1, weight__lte=5)
                ),
                name="lo_po_weight_valid_range",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.syllabus_id}:{self.learning_outcome_id}->{self.program_outcome_id}={self.weight}"


class PolicyDecision(TimestampedModel):
    """Append-only record of a coordinator's decision on one PRD §12 policy question.

    A question with no row is still an open proposal. Changing a decision creates
    a new revision that supersedes the old one; rows are never edited.
    """

    class Question(models.TextChoices):
        WEIGHT_OWNERSHIP = policy.QUESTION_WEIGHT_OWNERSHIP, "Course→PO weight ownership"
        RETAKE_ATTEMPT = policy.QUESTION_RETAKE_ATTEMPT, "Retake attempt"
        PROVISIONAL_VISIBILITY = (
            policy.QUESTION_PROVISIONAL_VISIBILITY,
            "Provisional result visibility",
        )
        ROUNDING = policy.QUESTION_ROUNDING, "Rounding convention"
        EXCUSAL_WITHDRAWAL = policy.QUESTION_EXCUSAL_WITHDRAWAL, "Excusals and withdrawals"

    class Status(models.TextChoices):
        APPROVED = "approved", "Approved"
        DEFERRED = "deferred", "Deferred"

    program = models.ForeignKey(Program, on_delete=models.PROTECT, related_name="policy_decisions")
    question_key = models.CharField(max_length=48, choices=Question.choices)
    revision = models.PositiveIntegerField()
    status = models.CharField(max_length=16, choices=Status.choices)
    selected_option = models.CharField(max_length=64, blank=True)
    # Policy version the decision takes effect under (e.g. "calc-policy-v1"). Blank if deferred.
    effective_version = models.CharField(max_length=64, blank=True)
    rationale = models.TextField(blank=True)
    # Test node ids proving the decision. Required when approved (enforced in clean()).
    linked_tests = models.JSONField(default=list, blank=True)
    supersedes = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="successors"
    )
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="policy_decisions"
    )
    decided_at = models.DateTimeField(auto_now_add=True)

    objects = AppendOnlyQuerySet.as_manager()

    class Meta:
        db_table = "academic_policydecision"
        ordering = ["program_id", "question_key", "-revision"]
        constraints = [
            models.UniqueConstraint(
                fields=["program", "question_key", "revision"],
                name="uniq_policy_decision_revision",
            ),
            models.CheckConstraint(
                condition=models.Q(revision__gte=1),
                name="policy_decision_revision_positive",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="approved")
                    & ~models.Q(selected_option="")
                    & ~models.Q(effective_version="")
                )
                | models.Q(status="deferred", selected_option="", effective_version=""),
                name="policy_decision_status_matches_fields",
            ),
            models.CheckConstraint(
                condition=models.Q(revision=1, supersedes__isnull=True)
                | models.Q(revision__gt=1, supersedes__isnull=False),
                name="policy_decision_supersedes_matches_revision",
            ),
        ]

    def clean(self) -> None:
        super().clean()
        if self.status == self.Status.APPROVED:
            if not policy.is_valid_policy_option(self.question_key, self.selected_option):
                raise ValidationError(
                    {"selected_option": "Not an allowed option for this question."}
                )
            if not isinstance(self.linked_tests, list) or not self.linked_tests:
                raise ValidationError(
                    {"linked_tests": "An approved decision must link at least one test."}
                )
            if not all(isinstance(t, str) and t.strip() for t in self.linked_tests):
                raise ValidationError({"linked_tests": "Linked tests must be non-blank strings."})
        elif self.status == self.Status.DEFERRED:
            errors = {}
            if self.selected_option:
                errors["selected_option"] = "A deferred decision must not select an option."
            if self.effective_version:
                errors["effective_version"] = "A deferred decision has no effective version."
            if self.linked_tests:
                errors["linked_tests"] = "A deferred decision must not link tests."
            if errors:
                raise ValidationError(errors)

        if self.revision == 1 and self.supersedes_id is not None:
            raise ValidationError({"supersedes": "Revision 1 cannot supersede another decision."})
        if self.revision is not None and self.revision > 1:
            if self.supersedes is None:
                raise ValidationError(
                    {"supersedes": "Revisions above 1 must supersede the previous revision."}
                )
            if (
                self.supersedes.program_id != self.program_id
                or self.supersedes.question_key != self.question_key
                or self.supersedes.revision != self.revision - 1
            ):
                raise ValidationError(
                    {"supersedes": "Supersedes must reference the immediately preceding revision."}
                )

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValidationError("Policy decisions are immutable.")
        return super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.program_id}:{self.question_key}:r{self.revision}={self.status}"
