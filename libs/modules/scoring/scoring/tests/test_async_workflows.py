from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest
from access.models import Scope
from django.contrib.auth import get_user_model
from django.db import DatabaseError
from jobs.models import Job

from scoring.tasks import calculate_scoring, publish_scoring
from scoring.workflows import CALCULATION_WORKFLOW

pytestmark = pytest.mark.django_db


def _job(user, *, task_name, payload):
    return Job.objects.create(
        owner=user,
        task_name=task_name,
        idempotency_key=f"{task_name}-1",
        request_fingerprint="fingerprint",
        payload=payload,
    )


def test_calculation_task_claims_once_and_persists_run_reference():
    user = get_user_model().objects.create_user("scoring-worker")
    job = _job(
        user,
        task_name="scoring.tasks.calculate",
        payload={
            "scope_kind": "program",
            "program_id": "program-1",
            "authorization_scope_id": "program-1",
            "authorization_capability": "outcomes.view",
        },
    )
    run = SimpleNamespace(pk="run-1")

    with (
        patch("scoring.workflows.Program.objects.get", return_value=Mock()),
        patch("scoring.workflows.Scope.objects.get", return_value=Mock(spec=Scope)),
        patch("scoring.workflows.AuthorizationService.require") as require,
        patch(
            "scoring.workflows.CalculationService.run_program", return_value=(run, True)
        ) as execute,
    ):
        assert calculate_scoring.apply(kwargs={"job_id": str(job.pk), "payload": {}}).result == str(
            job.pk
        )
        assert calculate_scoring.apply(kwargs={"job_id": str(job.pk), "payload": {}}).result == str(
            job.pk
        )

    job.refresh_from_db()
    assert execute.call_count == 1
    require.assert_called_once()
    assert job.status == Job.Status.SUCCEEDED
    assert job.result_payload == {"run_id": "run-1", "created": True}


def test_publication_task_rechecks_scope_authorization_and_records_publication():
    user = get_user_model().objects.create_user("publication-worker")
    job = _job(
        user,
        task_name="scoring.tasks.publish",
        payload={
            "run_id": "run-1",
            "expected_series_version": 0,
            "expected_input_hash": "a" * 64,
            "audience": "student",
            "idempotency_key": "publication-1",
            "term_id": None,
        },
    )
    run = SimpleNamespace(pk="run-1", offering_id=None, program_id="program-1")
    publication = SimpleNamespace(pk="publication-1")

    with (
        patch("scoring.workflows.CalculationRun.objects.select_related") as query,
        patch("scoring.workflows.Scope.objects.get", return_value=Mock(spec=Scope)) as get_scope,
        patch("scoring.workflows.AuthorizationService.require") as require,
        patch(
            "scoring.workflows.PublicationService.publish", return_value=(publication, False)
        ) as publish,
    ):
        query.return_value.get.return_value = run
        assert publish_scoring.apply(kwargs={"job_id": str(job.pk), "payload": {}}).result == str(
            job.pk
        )

    get_scope.assert_called_once_with(pk="program-1")
    require.assert_called_once()
    publish.assert_called_once()
    job.refresh_from_db()
    assert job.status == Job.Status.SUCCEEDED
    assert job.result_payload == {"publication_id": "publication-1", "replayed": False}


def test_retry_exhaustion_marks_job_failed_instead_of_leaving_it_queued():
    user = get_user_model().objects.create_user("retry-worker")
    job = _job(
        user,
        task_name="scoring.tasks.calculate",
        payload={
            "scope_kind": "program",
            "program_id": "program-1",
            "authorization_scope_id": "program-1",
            "authorization_capability": "outcomes.view",
        },
    )

    class Task:
        max_retries = 3
        request = SimpleNamespace(retries=3)

        def retry(self, **kwargs):
            raise AssertionError("terminal retry must not be requeued")

    with patch.object(CALCULATION_WORKFLOW, "execute", side_effect=DatabaseError("db down")):
        assert CALCULATION_WORKFLOW.run(task=Task(), job_id=str(job.pk)) == str(job.pk)

    job.refresh_from_db()
    assert job.status == Job.Status.FAILED
    assert job.error_code == "calculation_failed"
    assert job.result_payload["retries_exhausted"] is True
