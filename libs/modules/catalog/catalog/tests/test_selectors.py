import pytest
from django.utils import timezone

from catalog.models import (
    AcademicTerm,
    Course,
    CourseOffering,
    Department,
    Institution,
    Program,
    ProgramCourse,
)
from catalog.selectors import DjangoCatalogSelectors


@pytest.mark.django_db
def test_catalog_selectors_return_read_only_snapshots():
    institution = Institution.objects.create(code="SEL", name="Selector University")
    department = Department.objects.create(
        institution=institution, code="CS", name="Computer Science"
    )
    program = Program.objects.create(department=department, code="BSC", title="Computer Science")
    course = Course.objects.create(
        home_department=department, code="CS101", title="Intro", ects=6, credits=4
    )
    ProgramCourse.objects.create(
        program=program,
        course=course,
        effective_from=timezone.localdate(),
        status=ProgramCourse.Status.APPROVED,
    )
    term = AcademicTerm.objects.create(
        institution=institution,
        year=2026,
        season=AcademicTerm.Season.FALL,
        starts_at="2026-09-01",
        ends_at="2027-01-15",
    )
    offering = CourseOffering.objects.create(program=program, course=course, term=term, section="A")

    selectors = DjangoCatalogSelectors()

    assert selectors.get_program(program.pk).id == program.pk
    assert selectors.get_program(program.pk).input_revision == program.input_revision
    offering_snapshot = selectors.get_offering(offering.pk)
    assert offering_snapshot.id == offering.pk
    assert offering_snapshot.program_id == program.pk
    assert offering_snapshot.course_id == course.pk
    assert offering_snapshot.term_id == term.pk
    assert selectors.get_program("00000000-0000-0000-0000-000000000000") is None
