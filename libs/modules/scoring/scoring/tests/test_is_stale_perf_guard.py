"""Lightweight performance regression guards for PublicationService.is_stale()."""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from academic.models import (
    AcademicTerm,
    Assessment,
    Course,
    CourseOffering,
    Department,
    Grade,
    Institution,
    Program,
    ProgramCourse,
    ProgramMembership,
    ProgramOutcome,
    ProgramOutcomeSet,
    Publication,
    SyllabusAssessment,
)
from access.models import Role, RoleAssignment, Scope
from curriculum.services import SyllabusService
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from gradebook.services import EnrollmentService, GradeBatchService, GradeService

from scoring.services import CalculationService, PublicationService


@pytest.fixture
def published_world(db):
    user_model = get_user_model()
    coord = user_model.objects.create_user(username="perf_guard_coord", password="pw")
    student = user_model.objects.create_user(username="perf_guard_student", password="pw")

    root = Scope.objects.create(kind=Scope.Kind.INSTITUTION, label="Perf Guard Inst")
    inst = Institution.objects.create(pk=root.pk, code="PGUARD", name="Perf Guard Inst")
    dept = Department.objects.create(institution=inst, code="CSE", name="CS")
    program = Program.objects.create(
        department=dept,
        code="CSE-BS",
        title="BS CS",
        status=Program.Status.ACTIVE,
    )
    term = AcademicTerm.objects.create(
        institution=inst,
        year=2025,
        season="fall",
        starts_at=dt.date(2025, 9, 1),
        ends_at=dt.date(2026, 1, 15),
    )
    course = Course.objects.create(
        home_department=dept,
        code="CSE101",
        title="Intro",
        ects=6,
        credits=3,
    )
    ProgramCourse.objects.create(
        program=program,
        course=course,
        effective_from=dt.date(2025, 1, 1),
        status=ProgramCourse.Status.APPROVED,
    )
    offering = CourseOffering.objects.create(
        program=program,
        course=course,
        term=term,
        section="01",
    )

    po_set = ProgramOutcomeSet.objects.create(
        program=program,
        version=1,
        status=ProgramOutcomeSet.Status.DRAFT,
        effective_date=dt.date(2025, 1, 1),
    )
    po1 = ProgramOutcome.objects.create(
        outcome_set=po_set, code="PO-1", label="Problem Solving", ordering=1
    )
    po_set.status = ProgramOutcomeSet.Status.ACTIVE
    po_set.activated_at = timezone.now()
    po_set.activated_by = coord
    po_set.save(update_fields=["status", "activated_at", "activated_by", "updated_at"])

    RoleAssignment.objects.create(
        user=coord,
        role=Role.objects.get(pk="program-coordinator"),
        scope=Scope.objects.get(pk=program.pk),
    )
    RoleAssignment.objects.create(
        user=student,
        role=Role.objects.get(pk="student"),
        scope=Scope.objects.get(pk=offering.pk),
    )
    ProgramMembership.objects.create(program=program, user=student)

    syl_svc = SyllabusService()
    syl = syl_svc.create(offering=offering)
    lo1 = syl_svc.add_learning_outcome(syllabus=syl, code="LO-1", description="Core", order=1)
    sa1 = syl_svc.add_assessment(
        syllabus=syl,
        code="EXAM-1",
        kind=SyllabusAssessment.Kind.EXAM,
        order=1,
        max_points=Decimal("100.00"),
        is_required=True,
        is_active=True,
    )
    syl = syl_svc.replace_assessment_lo_matrix(
        syllabus=syl,
        expected_revision=syl.mapping_revision,
        mappings=[
            {
                "assessment": sa1.pk,
                "learning_outcome": lo1.pk,
                "weight": Decimal("100.00"),
                "is_active": True,
            }
        ],
    )
    syl = syl_svc.replace_lo_po_matrix(
        syllabus=syl,
        expected_revision=syl.mapping_revision,
        mappings=[
            {
                "learning_outcome": lo1.pk,
                "program_outcome": po1.pk,
                "weight": 5,
                "is_active": True,
            }
        ],
    )
    syl_svc.set_po_contribution(syllabus=syl, program_outcome=po1, weight=5)
    syl_svc.approve(syllabus=syl, actor=coord)

    asmt = Assessment.objects.create(
        offering=offering,
        title="EXAM-1",
        points_possible=Decimal("100.00"),
        status=Assessment.Status.APPROVED,
    )
    enr = EnrollmentService().create(offering=offering, student=student, actor=coord)
    batch = GradeBatchService().create(offering=offering, name="Final")
    grade = GradeService().create(
        enrollment=enr,
        assessment=asmt,
        batch=batch,
        state=Grade.State.SCORED,
        points_earned=Decimal("85.00"),
        actor=coord,
    )
    GradeBatchService().release(batch=batch, actor=coord)

    calc_svc = CalculationService()
    pub_svc = PublicationService(calculation_service=calc_svc)

    off_run, _ = calc_svc.run_offering(offering=offering, actor=coord)
    off_pub, _ = pub_svc.publish(
        actor=coord,
        run=off_run,
        expected_series_version=0,
        expected_input_hash=off_run.input_hash,
        audience=Publication.Audience.FACULTY,
        idempotency_key="perf-guard-off-pub",
        term=term,
    )

    prog_run, _ = calc_svc.run_program(program=program, actor=coord)
    prog_pub, _ = pub_svc.publish(
        actor=coord,
        run=prog_run,
        expected_series_version=0,
        expected_input_hash=prog_run.input_hash,
        audience=Publication.Audience.FACULTY,
        idempotency_key="perf-guard-prog-pub",
        term=term,
    )

    return {
        "coord": coord,
        "grade": grade,
        "pub_svc": pub_svc,
        "off_pub": off_pub,
        "prog_pub": prog_pub,
    }


def test_is_stale_uses_revision_cache_and_avoids_grade_table_scans(published_world):
    """Repeated is_stale() calls must stay O(1) queries without scanning Grade/GradeHistory."""
    pub_svc: PublicationService = published_world["pub_svc"]
    off_pub: Publication = published_world["off_pub"]
    prog_pub: Publication = published_world["prog_pub"]

    # Prime process-local revision-keyed cache once for each scope.
    assert pub_svc.is_stale(publication=off_pub) is False
    assert pub_svc.is_stale(publication=prog_pub) is False

    with CaptureQueriesContext(connection) as off_queries:
        assert pub_svc.is_stale(publication=off_pub) is False
    assert len(off_queries) <= 2, f"Expected <=2 revision queries, got {len(off_queries)}"
    off_sql = "\n".join(q["sql"] for q in off_queries).lower()
    assert "academic_grade" not in off_sql
    assert "academic_gradehistory" not in off_sql

    with CaptureQueriesContext(connection) as prog_queries:
        assert pub_svc.is_stale(publication=prog_pub) is False
    assert len(prog_queries) <= 2, f"Expected <=2 revision queries, got {len(prog_queries)}"
    prog_sql = "\n".join(q["sql"] for q in prog_queries).lower()
    assert "academic_grade" not in prog_sql
    assert "academic_gradehistory" not in prog_sql


def test_is_stale_immediately_invalidates_after_grade_mutation(published_world):
    """Cached staleness checks must observe input_revision bumps immediately with zero stale window."""
    pub_svc: PublicationService = published_world["pub_svc"]
    off_pub: Publication = published_world["off_pub"]
    prog_pub: Publication = published_world["prog_pub"]
    grade: Grade = published_world["grade"]

    assert pub_svc.is_stale(publication=off_pub) is False
    assert pub_svc.is_stale(publication=prog_pub) is False

    GradeService().correct(
        grade=grade,
        expected_version=grade.version,
        state=Grade.State.SCORED,
        points_earned=Decimal("92.00"),
        reason="Regrade verification",
        actor=published_world["coord"],
    )

    assert pub_svc.is_stale(publication=off_pub) is True
    assert pub_svc.is_stale(publication=prog_pub) is True
