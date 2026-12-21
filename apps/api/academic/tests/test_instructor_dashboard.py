import datetime as dt

import pytest
from access.models import Role, RoleAssignment, Scope
from django.contrib.auth import get_user_model
from django.db import connection
from django.http import Http404
from django.utils import timezone

from academic.models import (
    AcademicTerm,
    Assessment,
    Course,
    CourseOffering,
    Department,
    Enrollment,
    Grade,
    GradeBatch,
    Institution,
    InstructorAssignment,
    Program,
    ProgramCourse,
    ProgramMembership,
)
from academic.services.instructor_dashboard import InstructorDashboardService

TODAY = dt.date(2026, 12, 19)


@pytest.fixture
def world(db):
    User = get_user_model()
    me, other = User.objects.create_user("ui11_me"), User.objects.create_user("ui11_other")
    root = Scope.objects.create(kind=Scope.Kind.INSTITUTION, label="UI11 University")
    inst = Institution.objects.create(pk=root.pk, code="UI", name="UI11 University")
    dept = Department.objects.create(institution=inst, code="CS", name="Computer Science")
    fall = AcademicTerm.objects.create(
        institution=inst, year=2026, season="fall", starts_at="2026-09-14", ends_at="2027-01-22"
    )
    spring = AcademicTerm.objects.create(
        institution=inst, year=2026, season="spring", starts_at="2026-02-09", ends_at="2026-06-19"
    )
    progs = [
        Program.objects.create(department=dept, code=c, title=c, status=Program.Status.ACTIVE)
        for c in ("CSE", "SWE")
    ]
    course = Course.objects.create(
        home_department=dept, code="CSE214", title="DSA", ects=6, credits=4
    )
    for p in progs:
        ProgramCourse.objects.create(
            program=p,
            course=course,
            status=ProgramCourse.Status.APPROVED,
            effective_from="2026-01-01",
        )

    def offering(term, user, section="01"):
        off = CourseOffering.objects.create(
            program=progs[0], course=course, term=term, section=section
        )
        InstructorAssignment.objects.create(offering=off, user=user)
        RoleAssignment.objects.create(
            user=user, scope=Scope.objects.get(pk=off.pk), role=Role.objects.get(pk="instructor")
        )
        return off

    mine, past, theirs = offering(fall, me), offering(spring, me), offering(fall, other, "02")
    return {
        "me": me,
        "other": other,
        "mine": mine,
        "past": past,
        "theirs": theirs,
        "fall": fall,
        "spring": spring,
        "progs": progs,
    }


def test_only_assigned_offerings_and_unknown_term_404(world):
    data = InstructorDashboardService().build(world["me"], today=TODAY)
    assert [r["id"] for r in data["offerings"]] == [str(world["mine"].pk)]
    assert str(world["theirs"].pk) not in str(data)
    with pytest.raises(Http404):
        InstructorDashboardService().build(
            world["me"], term_id="00000000-0000-0000-0000-000000000000", today=TODAY
        )


def test_current_vs_historical_terms(world):
    data = InstructorDashboardService().build(world["me"], today=TODAY)
    assert data["selected_term"] == str(world["fall"].pk) and data["read_only"] is False
    assert [t["label"] for t in data["terms"]] == ["2026–2027 Fall", "2025–2026 Spring"]
    hist = InstructorDashboardService().build(world["me"], term_id=str(world["spring"].pk), today=TODAY)
    assert hist["read_only"] is True and hist["actions"] == []
    assert len(hist["offerings"]) == 1
    assert InstructorDashboardService().term_label(world["spring"]) == "2025–2026 Spring"


def test_build_loads_only_offerings_for_selected_term(world):
    service = InstructorDashboardService()
    offering_fetches = []

    def capture_offering_fetch(execute, sql, params, many, context):
        select_clause = sql.lower().split(" from ", 1)[0]
        if (
            sql.lstrip().lower().startswith("select")
            and "academic_courseoffering" in select_clause
        ):
            offering_fetches.append((sql, params))
        return execute(sql, params, many, context)

    with connection.execute_wrapper(capture_offering_fetch):
        data = service.build(
            world["me"], term_id=str(world["spring"].pk), today=TODAY
        )

    # Keep the existing historical-term wire contract while ensuring the model
    # fetch itself is constrained to the selected term.
    assert data["selected_term"] == str(world["spring"].pk)
    assert data["read_only"] is True
    assert [row["id"] for row in data["offerings"]] == [str(world["past"].pk)]
    assert len(offering_fetches) == 1
    assert str(world["spring"].pk) in map(str, offering_fetches[0][1])


def test_program_tags_are_many_to_many(world):
    row = InstructorDashboardService().build(world["me"], today=TODAY)["offerings"][0]
    assert [p["code"] for p in row["programs"]] == ["CSE", "SWE"]
    assert row["label"] == "CSE 214-01"


def test_grade_progress_and_actions(world):
    off, User = world["mine"], get_user_model()
    asmt = Assessment.objects.create(offering=off, title="Mid", points_possible=100)
    released = GradeBatch.objects.create(offering=off, name="r", released_at=timezone.now())
    draft = GradeBatch.objects.create(offering=off, name="u")
    specs = [
        (released, Grade.State.SCORED, 80),
        (released, Grade.State.MISSING, None),
        (draft, Grade.State.SCORED, 70),
        (draft, Grade.State.SCORED, 60),
    ]
    for i, (batch, state, pts) in enumerate(specs):
        s = User.objects.create_user(f"ui11_s{i}")
        ProgramMembership.objects.create(
            program=off.program,
            user=s,
            student_number=f"S{i}",
            status=ProgramMembership.Status.ACTIVE,
        )
        enr = Enrollment.objects.create(offering=off, student=s)
        Grade.objects.create(
            offering=off,
            enrollment=enr,
            assessment=asmt,
            batch=batch,
            state=state,
            points_earned=pts,
            points_possible=100,
        )
    row = InstructorDashboardService().build(world["me"], today=TODAY)
    g = row["offerings"][0]["grades"]
    assert (g["total"], g["released"], g["unreleased"], g["absent"], g["graded_pct"]) == (
        4,
        1,
        2,
        1,
        75,
    )
    assert row["offerings"][0]["unreleased_batches"] == 1
    kinds = [a["kind"] for a in row["actions"]]
    assert "absent" in kinds and "unreleased" in kinds
