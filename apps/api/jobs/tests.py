from unittest.mock import Mock

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Job, OutboxMessage
from .services import JobIdempotencyConflict, JobRelay, JobService

pytestmark = pytest.mark.django_db


def test_create_job_is_idempotent_and_dispatches_once():
    user = get_user_model().objects.create_user("job-owner")
    relay = Mock()
    service = JobService(relay=relay)

    job, created = service.create(
        owner=user,
        task_name="reports.export",
        idempotency_key="export-1",
        payload={"format": "pdf"},
    )
    assert created is True
    assert job.status == Job.Status.QUEUED
    assert relay.wake.call_count == 0

    job.refresh_from_db()
    assert relay.wake.call_count == 0
    assert job.celery_task_id == ""
    assert job.outbox.status == OutboxMessage.Status.PENDING

    replay, created = service.create(
        owner=user,
        task_name="reports.export",
        idempotency_key="export-1",
        payload={"format": "pdf"},
    )
    assert created is False
    assert replay.pk == job.pk
    assert relay.wake.call_count == 0


def test_job_service_is_registered_with_wireup():
    from academic.services import academic_service_provider

    service = academic_service_provider.provide(JobService)
    assert isinstance(service, JobService)
    assert isinstance(service.relay, JobRelay)


def test_outbox_relay_marks_delivery_and_assigns_task_id():
    user = get_user_model().objects.create_user("job-owner")
    service = JobService(relay=JobRelay())
    job, _ = service.create(
        owner=user,
        task_name="reports.export",
        idempotency_key="export-1",
        payload={"format": "pdf"},
    )

    result = service.relay_pending_messages(send=lambda message: "celery-123")
    job.refresh_from_db()

    assert result == {"claimed": 1, "sent": 1, "retried": 0, "dead": 0}
    assert job.celery_task_id == "celery-123"
    assert job.outbox.status == OutboxMessage.Status.SENT


def test_outbox_relay_retries_valkey_failure_without_losing_message():
    user = get_user_model().objects.create_user("job-owner")
    service = JobService(relay=JobRelay())
    job, _ = service.create(
        owner=user,
        task_name="reports.export",
        idempotency_key="export-1",
        payload={"format": "pdf"},
    )

    result = service.relay_pending_messages(send=Mock(side_effect=ConnectionError("Valkey down")))
    job.refresh_from_db()

    assert result == {"claimed": 1, "sent": 0, "retried": 1, "dead": 0}
    assert job.status == Job.Status.QUEUED
    assert job.outbox.status == OutboxMessage.Status.PENDING
    assert job.outbox.attempt_count == 1
    assert job.outbox.last_error == "Valkey down"


def test_idempotency_key_cannot_change_request():
    user = get_user_model().objects.create_user("job-owner")
    JobService(relay=Mock()).create(
        owner=user,
        task_name="reports.export",
        idempotency_key="export-1",
        payload={"format": "pdf"},
    )

    with pytest.raises(JobIdempotencyConflict):
        JobService(relay=Mock()).create(
            owner=user,
            task_name="reports.export",
            idempotency_key="export-1",
            payload={"format": "csv"},
        )

    with pytest.raises(JobIdempotencyConflict):
        JobService(relay=Mock()).create(
            owner=user,
            task_name="scoring.run",
            idempotency_key="export-1",
            payload={"format": "pdf"},
        )


def test_trace_metadata_does_not_change_request_identity():
    user = get_user_model().objects.create_user("job-trace-owner")
    service = JobService(relay=Mock())
    first, created = service.create(
        owner=user,
        task_name="scoring.tasks.calculate",
        idempotency_key="scoring-1",
        payload={"program_id": "program-1", "trace_id": "trace-a"},
    )
    replay, replayed = service.create(
        owner=user,
        task_name="scoring.tasks.calculate",
        idempotency_key="scoring-1",
        payload={"program_id": "program-1", "trace_id": "trace-b"},
    )

    assert created is True
    assert replayed is False
    assert replay.pk == first.pk


def test_job_service_captures_active_trace_metadata_without_changing_identity(monkeypatch):
    user = get_user_model().objects.create_user("job-trace-capture-owner")
    monkeypatch.setattr("jobs.services.current_trace_ids", lambda: ("trace-a", "span-a"))

    job, created = JobService(relay=Mock()).create(
        owner=user,
        task_name="reports.tasks.export",
        idempotency_key="export-trace-capture",
        payload={"format": "pdf"},
    )

    assert created is True
    assert job.payload["trace_id"] == "trace-a"
    assert job.payload["span_id"] == "span-a"


def test_job_transitions_store_terminal_error_and_progress():
    user = get_user_model().objects.create_user("job-owner")
    job = Job.objects.create(
        owner=user,
        task_name="scoring.run",
        idempotency_key="run-1",
        request_fingerprint="fingerprint",
    )

    job.mark_running()
    job.update_progress(40, "Calculating")
    job.mark_failed("calculation_failed", "The calculation could not be completed")
    job.refresh_from_db()

    assert job.status == Job.Status.FAILED
    assert job.progress == 40
    assert job.error_code == "calculation_failed"
    assert job.completed_at is not None


def test_job_status_is_owner_scoped_and_does_not_expose_payload():
    owner = get_user_model().objects.create_user("job-owner")
    stranger = get_user_model().objects.create_user("job-stranger")
    job = Job.objects.create(
        owner=owner,
        task_name="reports.export",
        idempotency_key="export-1",
        request_fingerprint="fingerprint",
        payload={"private": "input"},
        status=Job.Status.SUCCEEDED,
        progress=100,
        result_reference="artifact-1",
        completed_at=timezone.now(),
    )

    client = APIClient()
    client.force_authenticate(owner)
    response = client.get(f"/api/v1/jobs/{job.pk}/")
    assert response.status_code == 200
    assert response.data["status"] == "succeeded"
    assert response.data["result_reference"] == "artifact-1"
    assert "payload" not in response.data

    client.force_authenticate(stranger)
    assert client.get(f"/api/v1/jobs/{job.pk}/").status_code == 404
