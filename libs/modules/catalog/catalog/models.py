"""Django models owned by the academic catalog bounded context."""

from access.ids import uuid7
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import ProtectedError


class TimestampedModel(models.Model):
    """UUID and timestamp base shared by catalog records."""

    id = models.UUIDField(primary_key=True, default=uuid7, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True

    def delete(self, *args, **kwargs):
        raise ProtectedError(f"{type(self).__name__} records are archived, never deleted.", {self})


class Institution(TimestampedModel):
    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=255)

    class Meta:
        db_table = "academic_institution"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from .access_scopes import sync_scope

        sync_scope(self)

    def __str__(self) -> str:
        return self.code


class Department(TimestampedModel):
    institution = models.ForeignKey(
        Institution, on_delete=models.PROTECT, related_name="departments"
    )
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)

    class Meta:
        db_table = "academic_department"
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "code"], name="uniq_department_institution_code"
            )
        ]

    def __str__(self) -> str:
        return self.code


class Program(TimestampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        ARCHIVED = "archived", "Archived"

    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="programs")
    code = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    # Bumped whenever an eligible offering/enrollment changes calculation inputs.
    input_revision = models.PositiveIntegerField(default=0, editable=False)

    class Meta:
        db_table = "academic_program"
        constraints = [
            models.UniqueConstraint(
                fields=["department", "code"], name="uniq_program_department_code"
            )
        ]

    def __str__(self) -> str:
        return self.code

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from .access_scopes import sync_scope

        sync_scope(self)


class AcademicTerm(TimestampedModel):
    class Season(models.TextChoices):
        FALL = "fall", "Fall"
        SPRING = "spring", "Spring"
        SUMMER = "summer", "Summer"

    institution = models.ForeignKey(Institution, on_delete=models.PROTECT, related_name="terms")
    year = models.PositiveSmallIntegerField()
    season = models.CharField(max_length=16, choices=Season.choices)
    starts_at = models.DateField()
    ends_at = models.DateField()

    class Meta:
        db_table = "academic_academicterm"
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "year", "season"],
                name="uniq_term_institution_year_season",
            ),
            models.CheckConstraint(
                condition=models.Q(ends_at__gt=models.F("starts_at")),
                name="term_ends_after_start",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.year}-{self.season}"


class Course(TimestampedModel):
    """Catalog identity of a course. Separate from any term-specific offering."""

    home_department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="courses"
    )
    code = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    ects = models.PositiveSmallIntegerField()
    credits = models.PositiveSmallIntegerField()
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "academic_course"
        constraints = [
            models.UniqueConstraint(
                fields=["home_department", "code"], name="uniq_course_department_code"
            )
        ]

    def __str__(self) -> str:
        return self.code


class ProgramCourse(TimestampedModel):
    """Link that lets a course contribute to a program, even if another department owns it."""

    class Status(models.TextChoices):
        PROPOSED = "proposed", "Proposed"
        APPROVED = "approved", "Approved"
        INACTIVE = "inactive", "Inactive"

    program = models.ForeignKey(Program, on_delete=models.PROTECT, related_name="program_courses")
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="program_courses")
    effective_from = models.DateField()
    effective_to = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PROPOSED)

    class Meta:
        db_table = "academic_programcourse"
        constraints = [
            models.UniqueConstraint(fields=["program", "course"], name="uniq_program_course_link"),
            models.CheckConstraint(
                condition=models.Q(effective_to__isnull=True)
                | models.Q(effective_to__gte=models.F("effective_from")),
                name="program_course_valid_window",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.program_id}:{self.course_id}"


class CourseOffering(TimestampedModel):
    """A course run: one program + one course + one term + one section."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        ARCHIVED = "archived", "Archived"

    program = models.ForeignKey(Program, on_delete=models.PROTECT, related_name="offerings")
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="offerings")
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name="offerings")
    section = models.CharField(max_length=16)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    input_revision = models.PositiveIntegerField(default=0, editable=False)

    class Meta:
        db_table = "academic_courseoffering"
        constraints = [
            models.UniqueConstraint(
                fields=["program", "course", "term", "section"],
                name="uniq_offering_program_course_term_section",
            )
        ]

    def __str__(self) -> str:
        return f"{self.course_id}-{self.section}"

    def validate_association(self) -> None:
        """An offering needs an active program and an approved program-course link."""
        if self.program.status != Program.Status.ACTIVE:
            raise ValidationError("The program is not active.")
        if self.term.institution_id != self.program.department.institution_id:
            raise ValidationError("The term belongs to a different institution than the program.")
        link = ProgramCourse.objects.filter(
            program_id=self.program_id, course_id=self.course_id
        ).first()
        if link is None:
            raise ValidationError("This course is not associated with this program.")
        if link.status != ProgramCourse.Status.APPROVED:
            raise ValidationError("The program-course association is not approved.")

    def clean(self) -> None:
        super().clean()
        if self._state.adding:
            self.validate_association()

    def save(self, *args, **kwargs):
        # Django does not call clean() on save(); enforce the rule for every new offering.
        if self._state.adding:
            self.validate_association()
        super().save(*args, **kwargs)
        from .access_scopes import sync_scope

        sync_scope(self)


class ProgramMembership(TimestampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"
        GRADUATED = "graduated", "Graduated"

    program = models.ForeignKey(Program, on_delete=models.PROTECT, related_name="memberships")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="program_memberships"
    )
    student_number = models.CharField(max_length=32)
    admitted_term = models.ForeignKey(
        AcademicTerm, null=True, blank=True, on_delete=models.PROTECT, related_name="admissions"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        db_table = "academic_programmembership"
        constraints = [
            models.UniqueConstraint(
                fields=["program", "user"], name="uniq_membership_program_user"
            ),
            models.UniqueConstraint(
                fields=["program", "student_number"], name="uniq_membership_program_student_number"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.program_id}:{self.student_number}"


class InstructorAssignment(TimestampedModel):
    class Role(models.TextChoices):
        INSTRUCTOR = "instructor", "Instructor"
        ASSISTANT = "assistant", "Assistant"

    offering = models.ForeignKey(
        CourseOffering, on_delete=models.PROTECT, related_name="instructor_assignments"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="instructor_assignments"
    )
    assignment_role = models.CharField(max_length=16, choices=Role.choices, default=Role.INSTRUCTOR)

    class Meta:
        db_table = "academic_instructorassignment"
        constraints = [
            models.UniqueConstraint(
                fields=["offering", "user"], name="uniq_instructor_offering_user"
            )
        ]

    def __str__(self) -> str:
        return f"{self.offering_id}:{self.user_id}"
