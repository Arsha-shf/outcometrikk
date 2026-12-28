from __future__ import annotations

from typing import Any

from catalog.models import CourseOffering
from celery import shared_task
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import DatabaseError
from jobs.workflows import claim_job, requeue_job, retry_countdown, validation_payload

from .services import (
    GradeImportConflict,
    GradeImportService,
    RosterImportConflict,
    RosterImportService,
)


def _run_import(*, job_id: str, kind: str, task: Any) -> str:
    try:
        job = claim_job(job_id)
    except DatabaseError as exc:
        raise task.retry(exc=exc, countdown=retry_countdown(task))
    if job is None:
        return str(job_id)

    payload = job.payload
    job.update_progress(10, "Validating import", execution_token=job.execution_token)
    try:
        offering = CourseOffering.objects.get(pk=payload["offering_id"])
        if kind == "grade":
            batch = None
            if payload.get("batch_id"):
                from .models import GradeBatch

                batch = GradeBatch.objects.get(pk=payload["batch_id"])
            result, _ = GradeImportService(actor=job.owner).apply(
                actor=job.owner,
                offering=offering,
                csv_text=payload["csv_text"],
                idempotency_key=payload["idempotency_key"],
                file_checksum=payload["file_checksum"],
                expected_input_revision=payload.get("expected_input_revision"),
                batch=batch,
                batch_name=payload.get("batch_name", ""),
                filename=payload.get("filename", ""),
            )
        else:
            result = RosterImportService(actor=job.owner).apply(
                actor=job.owner,
                offering=offering,
                csv_text=payload["csv_text"],
                file_checksum=payload["file_checksum"],
                roster_fingerprint=payload["roster_fingerprint"],
                expected_input_revision=payload.get("expected_input_revision"),
                idempotency_key=payload["idempotency_key"],
                filename=payload.get("filename", ""),
            )
    except ValidationError as exc:
        job.mark_failed(
            "validation_error", "The import failed validation.", validation_payload(exc)
        )
    except (DatabaseError, OSError) as exc:
        if task.request.retries < task.max_retries:
            requeue_job(job)
            raise task.retry(exc=exc, countdown=retry_countdown(task))
        job.mark_failed(
            "import_failed",
            "The import could not be completed.",
            execution_token=job.execution_token,
        )
    except (GradeImportConflict, RosterImportConflict) as exc:
        job.mark_failed(
            exc.code,
            exc.detail,
            {"code": exc.code, "detail": exc.detail},
            execution_token=job.execution_token,
        )
    except (KeyError, TypeError, ValueError, ObjectDoesNotExist) as exc:
        job.mark_failed(
            "import_failed",
            "The import could not be completed.",
            {"error": type(exc).__name__},
            execution_token=job.execution_token,
        )
    except Exception as exc:  # noqa: BLE001 - durable jobs must not remain RUNNING
        job.mark_failed(
            "import_failed",
            "The import could not be completed.",
            {"error": type(exc).__name__},
            execution_token=job.execution_token,
        )
    else:
        job.update_progress(90, "Finalizing import", execution_token=job.execution_token)
        job.mark_succeeded(result_payload=result, execution_token=job.execution_token)
    return str(job_id)


@shared_task(
    bind=True,
    name="gradebook.tasks.apply_grade_import",
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
)
def apply_grade_import(self, *, job_id: str, payload: dict) -> str:
    del payload
    return _run_import(job_id=job_id, kind="grade", task=self)


@shared_task(
    bind=True,
    name="gradebook.tasks.apply_roster_import",
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
)
def apply_roster_import(self, *, job_id: str, payload: dict) -> str:
    del payload
    return _run_import(job_id=job_id, kind="roster", task=self)
