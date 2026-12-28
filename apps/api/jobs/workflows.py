"""Reusable execution framework for durable background jobs.

This module owns the infrastructure procedure shared by asynchronous domain
workflows: claim with a fencing token, execute, normalize failures, retry
transient database errors, and persist one terminal result. Domain modules only
need to implement ``execute`` and describe their safe failure contract.
"""

from __future__ import annotations

import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import timedelta
from random import SystemRandom
from typing import Any
from uuid import uuid4

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import DatabaseError, transaction
from django.utils import timezone

from config.telemetry import traced_span

from .models import Job

logger = logging.getLogger(__name__)
RUNNING_CLAIM_TIMEOUT = timedelta(minutes=45)


@dataclass(frozen=True)
class WorkflowResult:
    """Domain result and optional progress update before finalization."""

    payload: dict[str, Any]
    progress_message: str = ""


class WorkflowFailure(Exception):
    """A safe, terminal domain failure that belongs in durable job state."""

    def __init__(self, code: str, detail: str, payload: dict[str, Any] | None = None):
        super().__init__(detail)
        self.code = code
        self.detail = detail
        self.payload = payload or {"code": code}


def claim_job(job_id: str) -> Job | None:
    """Claim a queued or stale-running job with a fresh fencing token."""
    with transaction.atomic():
        job = Job.objects.select_for_update().select_related("owner").get(pk=job_id)
        if job.status in {Job.Status.SUCCEEDED, Job.Status.FAILED, Job.Status.CANCELLED}:
            return None
        if job.status == Job.Status.RUNNING:
            age = (timezone.now() - job.updated_at).total_seconds()
            if age < RUNNING_CLAIM_TIMEOUT.total_seconds():
                return None
        job.status = Job.Status.RUNNING
        job.execution_token = uuid4()
        job.started_at = job.started_at or timezone.now()
        job.save(update_fields=("status", "execution_token", "started_at", "updated_at"))
        return job


def requeue_job(job: Job) -> None:
    """Release a claim only when the caller still owns its fencing token."""
    Job.objects.filter(
        pk=job.pk, status=Job.Status.RUNNING, execution_token=job.execution_token
    ).update(status=Job.Status.QUEUED, execution_token=None, updated_at=timezone.now())


def retry_countdown(task: Any) -> int:
    """Return bounded jittered backoff shared by Celery job adapters."""
    ceiling = min(2**task.request.retries * 10, 300)
    return SystemRandom().randint(0, ceiling)


def validation_payload(exc: ValidationError) -> dict[str, Any]:
    """Convert Django validation errors into JSON-safe durable job payloads."""
    if hasattr(exc, "message_dict"):
        return {str(key): list(values) for key, values in exc.message_dict.items()}
    return {"errors": [str(message) for message in exc.messages]}


class DurableJobWorkflow(ABC):
    """Template method for the consistent durable-job execution procedure."""

    name: str
    start_message: str

    def run(self, *, task: Any, job_id: str) -> str:
        job = claim_job(job_id)
        if job is None:
            return str(job_id)

        with traced_span(self.name, self.span_attributes(job)):
            job.update_progress(10, self.start_message, execution_token=job.execution_token)
            try:
                result = self.execute(job)
            except WorkflowFailure as exc:
                job.mark_failed(
                    exc.code, exc.detail, exc.payload, execution_token=job.execution_token
                )
            except ValidationError as exc:
                job.mark_failed(
                    "validation_error",
                    "The workflow failed validation.",
                    validation_payload(exc),
                    execution_token=job.execution_token,
                )
            except (ObjectDoesNotExist, KeyError, TypeError, ValueError) as exc:
                job.mark_failed(
                    self.failure_code,
                    self.failure_message,
                    {"error": type(exc).__name__},
                    execution_token=job.execution_token,
                )
            except DatabaseError as exc:
                if task.request.retries >= task.max_retries:
                    job.mark_failed(
                        self.failure_code,
                        self.failure_message,
                        {"error": type(exc).__name__, "retries_exhausted": True},
                        execution_token=job.execution_token,
                    )
                    return str(job.pk)
                requeue_job(job)
                raise task.retry(exc=exc, countdown=retry_countdown(task))
            except Exception as exc:
                logger.exception("Durable workflow %s failed for job %s", self.name, job.pk)
                job.mark_failed(
                    self.failure_code,
                    self.failure_message,
                    {"error": type(exc).__name__},
                    execution_token=job.execution_token,
                )
            else:
                if result.progress_message:
                    job.update_progress(
                        90, result.progress_message, execution_token=job.execution_token
                    )
                job.mark_succeeded(
                    result_payload=result.payload,
                    execution_token=job.execution_token,
                )
        return str(job.pk)

    @property
    @abstractmethod
    def failure_code(self) -> str:
        """Stable terminal error code for unexpected permanent failures."""

    @property
    @abstractmethod
    def failure_message(self) -> str:
        """Safe terminal error message with no private input data."""

    @abstractmethod
    def execute(self, job: Job) -> WorkflowResult:
        """Perform the domain operation using only durable job state."""

    def span_attributes(self, job: Job) -> dict[str, Any]:
        return {"job.id": str(job.pk), "job.trace_id": job.payload.get("trace_id")}
