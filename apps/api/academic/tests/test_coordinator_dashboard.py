import datetime as dt
import json
import uuid

import pytest
from django.core.exceptions import PermissionDenied
from django.core.management import call_command
from django.http import Http404
from rest_framework.test import APIClient

from academic.models import CourseOffering, Program
from academic.services.coordinator_dashboard import CoordinatorDashboardService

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
    print(json.dumps(data, indent=1, ensure_ascii=False))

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
