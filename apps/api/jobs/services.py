from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Callable
from datetime import timedelta
from typing import Any
from uuid import UUID

from django.db import IntegrityError, models, transaction
from django.utils import timezone
from wireup import injectable

from config.telemetry import current_trace_ids

from .models import Job, OutboxMessage

logger = logging.getLogger(__name__)
OUTBOX_CLAIM_TIMEOUT = timedelta(minutes=5)


class JobIdempotencyConflict(ValueError):
    """The same idempotency key was reused for a different request."""


def request_fingerprint(task_name: str, payload: dict[str, Any]) -> str:
    # Trace metadata is observability context, not request identity. A retry or
    # replay may legitimately arrive with a different trace identifier.
    fingerprint_payload = {
        key: value for key, value in payload.items() if key not in {"trace_id", "span_id"}
    }
    encoded = json.dumps(
        {"task_name": task_name, "payload": fingerprint_payload},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
    ).encode()
    return hashlib.sha256(encoded).hexdigest()


@injectable
class JobRelay:
    """Infrastructure service that delivers durable outbox messages to Celery."""

    def relay_pending_messages(
        self, *, limit: int = 100, send: Callable[[OutboxMessage], str] | None = None
    ) -> dict[str, int]:
        """Relay committed outbox rows with retries and stale-claim recovery."""
        sender = send or self._send_to_celery
        now = timezone.now()
        claimed = self._claim_outbox_messages(limit=limit, now=now)
        sent = retried = dead = 0
        for message in claimed:
            try:
                task_id = sender(message)
            except Exception as exc:
                logger.exception("Unable to relay outbox message %s", message.pk)
                if message.attempt_count >= message.max_attempts:
                    self._mark_outbox_dead(message, str(exc))
                    dead += 1
                else:
                    self._reschedule_outbox(message, str(exc), now=now)
                    retried += 1
            else:
                self._mark_outbox_sent(message, task_id)
                sent += 1
        return {"claimed": len(claimed), "sent": sent, "retried": retried, "dead": dead}

    @staticmethod
    def _claim_outbox_messages(*, limit: int, now) -> list[OutboxMessage]:
        stale_before = now - OUTBOX_CLAIM_TIMEOUT
        with transaction.atomic():
            messages = list(
                OutboxMessage.objects.select_for_update(skip_locked=True)
                .filter(
                    models.Q(status=OutboxMessage.Status.PENDING, available_at__lte=now)
                    | (
                        models.Q(status=OutboxMessage.Status.PROCESSING)
                        & models.Q(locked_at__lt=stale_before)
                    )
                )
                .order_by("created_at")[:limit]
            )
            for message in messages:
                message.status = OutboxMessage.Status.PROCESSING
                message.attempt_count += 1
                message.locked_at = now
                message.save(update_fields=("status", "attempt_count", "locked_at", "updated_at"))
        return messages

    @staticmethod
    def _send_to_celery(message: OutboxMessage) -> str:
        from config.celery import app

        result = app.send_task(
            message.task_name,
            kwargs={"job_id": str(message.job_id), "payload": message.payload},
            task_id=str(message.job_id),
        )
        return result.id

    @staticmethod
    def _mark_outbox_sent(message: OutboxMessage, task_id: str) -> None:
        now = timezone.now()
        with transaction.atomic():
            updated = OutboxMessage.objects.filter(
                pk=message.pk, status=OutboxMessage.Status.PROCESSING
            ).update(
                status=OutboxMessage.Status.SENT,
                sent_at=now,
                locked_at=None,
                last_error="",
                updated_at=now,
            )
            if updated:
                Job.objects.filter(pk=message.job_id, status=Job.Status.QUEUED).update(
                    celery_task_id=task_id[:255], updated_at=now
                )

    @staticmethod
    def _reschedule_outbox(message: OutboxMessage, error: str, *, now) -> None:
        delay = min(300, 2 ** min(message.attempt_count, 8))
        OutboxMessage.objects.filter(pk=message.pk, status=OutboxMessage.Status.PROCESSING).update(
            status=OutboxMessage.Status.PENDING,
            available_at=now + timedelta(seconds=delay),
            locked_at=None,
            last_error=error[:1000],
            updated_at=now,
        )

    @staticmethod
    def _mark_outbox_dead(message: OutboxMessage, error: str) -> None:
        now = timezone.now()
        OutboxMessage.objects.filter(pk=message.pk, status=OutboxMessage.Status.PROCESSING).update(
            status=OutboxMessage.Status.DEAD,
            locked_at=None,
            last_error=error[:1000],
            updated_at=now,
        )
        Job.objects.filter(pk=message.job_id, status=Job.Status.QUEUED).update(
            status=Job.Status.FAILED,
            error_code="delivery_failed",
            error_message="The job could not be delivered to the worker queue.",
            completed_at=now,
            updated_at=now,
        )


@injectable
class JobService:
    """Application service for durable job lifecycle and owner-scoped reads."""

    def __init__(self, relay: JobRelay):
        self.relay = relay

    def create(
        self,
        *,
        owner: Any,
        task_name: str,
        idempotency_key: str,
        payload: dict[str, Any] | None = None,
    ) -> tuple[Job, bool]:
        clean_task_name = task_name.strip()
        clean_key = idempotency_key.strip()
        if not clean_task_name or not clean_key:
            raise ValueError("task_name and idempotency_key are required")
        if len(clean_key) > 128:
            raise ValueError("idempotency_key must be 128 characters or fewer")
        request_payload = dict(payload or {})
        trace_id, span_id = current_trace_ids()
        if trace_id and not request_payload.get("trace_id"):
            request_payload["trace_id"] = trace_id
        if span_id and not request_payload.get("span_id"):
            request_payload["span_id"] = span_id
        fingerprint = request_fingerprint(clean_task_name, request_payload)

        with transaction.atomic():
            try:
                with transaction.atomic():
                    job = Job.objects.create(
                        owner=owner,
                        task_name=clean_task_name,
                        idempotency_key=clean_key,
                        request_fingerprint=fingerprint,
                        payload=request_payload,
                    )
                    OutboxMessage.objects.create(
                        job=job, task_name=clean_task_name, payload=request_payload
                    )
            except IntegrityError:
                job = Job.objects.get(owner=owner, idempotency_key=clean_key)
                created = False
                if job.request_fingerprint != fingerprint:
                    raise JobIdempotencyConflict(
                        "idempotency_key was already used with a different request"
                    ) from None
            else:
                created = True

        return job, created

    def get_for_owner(self, *, job_id: UUID, owner: Any) -> Job | None:
        return Job.objects.filter(pk=job_id, owner=owner).first()

    def relay_pending_messages(
        self, *, limit: int = 100, send: Callable[[OutboxMessage], str] | None = None
    ) -> dict[str, int]:
        return self.relay.relay_pending_messages(limit=limit, send=send)
