import datetime as dt
import uuid

import pytest
from access.models import RoleAssignment
from django.core.exceptions import PermissionDenied
from django.core.management import call_command
from django.http import Http404
from rest_framework.test import APIClient

from academic.models import CourseOffering, Program, ProgramCourse
from academic.services.coordinator_dashboard import CoordinatorDashboardService
from academic.services.offering_metrics import program_tags
from academic.services.provider import academic_service_provider

pytestmark = pytest.mark.django_db

URL = "/api/v1/coordinator-dashboard/"
# Inside the seeded 2026-2027 Fall term, so the test does not depend on the wall clock.
TODAY = dt.date(2026, 11, 2)


@pytest.fixture
def seeded(settings, django_user_model):
    settings.DEBUG = True
    call_command("seed_demo", password="Orbit!Saffron42Quartz", verbosity=0)
    return django_user_model.objects.get(username="emre.karahan@acibadem.edu.tr")


@pytest.fixture
def cse(seeded):
    return Program.objects.get(code="CSE")


def test_command_center_payload_for_seeded_program(seeded, cse):
    data = CoordinatorDashboardService().build(seeded, program_id=cse.pk, today=TODAY)

    assert [p["code"] for p in data["programs"]] == ["CSE", "SWE"]
    assert data["threshold"] == 60.0
    assert len(data["outcomes"]) == 11
    for outcome in data["outcomes"]:
        if outcome["mean"] is None:
            assert outcome["below_target"] is False
    shared = next(o for o in data["offerings"] if o["label"] == "CSE 214-01")
    assert [p["code"] for p in shared["programs"]] == ["CSE", "SWE"]
    kinds = {a["kind"] for a in data["actions"]}
    assert {"syllabus_approval", "absent"} <= kinds


def test_offerings_never_leak_from_another_program(seeded, cse):
    data = CoordinatorDashboardService().build(seeded, program_id=cse.pk, today=TODAY)
    ids = {o["id"] for o in data["offerings"]}
    assert ids
    assert not CourseOffering.objects.filter(pk__in=ids).exclude(program=cse).exists()


def test_unknown_program_is_not_found(seeded):
    with pytest.raises(Http404):
        CoordinatorDashboardService().build(seeded, program_id=uuid.uuid4(), today=TODAY)


def test_cross_coordinator_bola_is_not_found(seeded, cse, django_user_model):
    swe = Program.objects.get(code="SWE")
    other_coordinator = django_user_model.objects.create_user(
        username="swe.only@acibadem.edu.tr",
        email="swe.only@acibadem.edu.tr",
        password="Orbit!Saffron42Quartz",
    )
    RoleAssignment.objects.create(
        user=other_coordinator,
        scope_id=swe.pk,
        role_id="program-coordinator",
    )

    client = APIClient()
    client.force_authenticate(other_coordinator)
    assert client.get(URL, {"program": str(swe.pk)}).status_code == 200
    assert client.get(URL, {"program": str(cse.pk)}).status_code == 404


def test_non_coordinator_is_denied(seeded, django_user_model):
    student = django_user_model.objects.get(username="deniz.aydin@live.acibadem.edu.tr")
    with pytest.raises(PermissionDenied):
        CoordinatorDashboardService().build(student, today=TODAY)

    client = APIClient()
    client.force_authenticate(student)
    assert client.get(URL).status_code == 403


def test_endpoint_is_not_cached_and_rejects_bad_ids(seeded):
    client = APIClient()
    client.force_authenticate(seeded)
    response = client.get(URL)
    assert response.status_code == 200
    assert response["Cache-Control"] == "no-store"
    assert client.get(URL, {"program": "nope"}).status_code == 400
    assert client.get(URL, {"term": "nope"}).status_code == 400
    assert client.get(URL, {"term": str(uuid.uuid4())}).status_code == 404


def test_program_tags_excludes_expired_links(seeded, cse):
    swe = Program.objects.get(code="SWE")
    offering = (
        CourseOffering.objects.select_related("program", "course")
        .filter(program=cse, course__code="CSE214")
        .first()
    )
    assert offering is not None
    ProgramCourse.objects.filter(course=offering.course, program=swe).update(
        effective_from=dt.date(2019, 1, 1), effective_to=dt.date(2020, 1, 1)
    )
    tags = program_tags([offering], as_of=TODAY)
    assert [p["code"] for p in tags[offering.course_id]] == ["CSE"]


def test_coordinator_dashboard_service_resolves_via_di():
    service = academic_service_provider.provide(CoordinatorDashboardService)
    assert isinstance(service, CoordinatorDashboardService)
