from __future__ import annotations

from collections.abc import Callable
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.db import models, transaction
from django.utils import timezone


class Job(models.Model):
    class Status(models.TextChoices):
        QUEUED = "queued", "Queued"
        RUNNING = "running", "Running"
        SUCCEEDED = "succeeded", "Succeeded"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = models.ForeignKey(get_user_model(), on_delete=models.CASCADE, related_name="jobs")
    task_name = models.CharField(max_length=200)
    idempotency_key = models.CharField(max_length=128)
    request_fingerprint = models.CharField(max_length=64)
    payload = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.QUEUED)
    progress = models.PositiveSmallIntegerField(default=0)
    progress_message = models.CharField(max_length=500, blank=True)
    celery_task_id = models.CharField(max_length=255, blank=True)
    execution_token = models.UUIDField(null=True, blank=True, editable=False)
    result_reference = models.CharField(max_length=500, blank=True)
    result_payload = models.JSONField(default=dict, blank=True)
    error_code = models.CharField(max_length=100, blank=True)
    error_message = models.CharField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("owner", "idempotency_key"), name="uniq_job_owner_idempotency"
            ),
            models.CheckConstraint(
                condition=models.Q(progress__lte=100), name="job_progress_lte_100"
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status__in=("queued", "running"))
                    | models.Q(completed_at__isnull=False)
                ),
                name="job_terminal_has_completed_at",
            ),
        ]
        indexes = [
            models.Index(fields=("owner", "created_at"), name="job_owner_created_idx"),
            models.Index(fields=("status", "created_at"), name="job_status_created_idx"),
        ]

    def mark_running(self) -> None:
        def update(job: Job) -> None:
            job._transition(job.Status.RUNNING)
            job.started_at = job.started_at or timezone.now()

        self._save_locked(("status", "started_at", "updated_at"), update)

    def update_progress(self, percent: int, message: str = "", execution_token=None) -> None:
        if not 0 <= percent <= 100:
            raise ValueError("Job progress must be between 0 and 100")

        def update(job: Job) -> None:
            job._assert_execution_token(execution_token)
            if job.status not in {job.Status.QUEUED, job.Status.RUNNING}:
                raise ValueError("Only queued or running jobs can report progress")
            job.progress = percent
            job.progress_message = message[:500]

        self._save_locked(("progress", "progress_message", "updated_at"), update)

    def mark_succeeded(
        self,
        result_reference: str = "",
        result_payload: dict | None = None,
        execution_token=None,
    ) -> None:
        def update(job: Job) -> None:
            job._assert_execution_token(execution_token)
            job._transition(job.Status.SUCCEEDED)
            job.progress = 100
            job.result_reference = result_reference[:500]
            job.result_payload = result_payload or {}
            job.completed_at = timezone.now()

        self._save_locked(
            (
                "status",
                "progress",
                "result_reference",
                "result_payload",
                "completed_at",
                "updated_at",
            ),
            update,
        )

    def mark_failed(
        self,
        code: str,
        message: str,
        result_payload: dict | None = None,
        execution_token=None,
    ) -> None:
        def update(job: Job) -> None:
            job._assert_execution_token(execution_token)
            job._transition(job.Status.FAILED)
            job.error_code = code[:100]
            job.error_message = message[:1000]
            job.result_payload = result_payload or {}
            job.completed_at = timezone.now()

        self._save_locked(
            (
                "status",
                "error_code",
                "error_message",
                "result_payload",
                "completed_at",
                "updated_at",
            ),
            update,
        )

    def mark_cancelled(self, message: str = "") -> None:
        def update(job: Job) -> None:
            job._transition(job.Status.CANCELLED)
            job.error_code = "cancelled"
            job.error_message = message[:1000]
            job.completed_at = timezone.now()

        self._save_locked(
            ("status", "error_code", "error_message", "completed_at", "updated_at"), update
        )

    def set_celery_task_id(self, task_id: str) -> None:
        def update(job: Job) -> None:
            if job.status != job.Status.QUEUED:
                raise ValueError("Celery task ID can only be assigned to a queued job")
            job.celery_task_id = task_id[:255]

        self._save_locked(("celery_task_id", "updated_at"), update)

    def _save_locked(self, update_fields: tuple[str, ...], mutate: Callable[[Job], None]) -> None:
        with transaction.atomic():
            current = type(self).objects.select_for_update().get(pk=self.pk)
            mutate(current)
            current.save(update_fields=update_fields)
        self.__dict__.update(current.__dict__)

    def _transition(self, target: str) -> None:
        allowed = {
            self.Status.QUEUED: {self.Status.RUNNING, self.Status.FAILED, self.Status.CANCELLED},
            self.Status.RUNNING: {self.Status.SUCCEEDED, self.Status.FAILED, self.Status.CANCELLED},
            self.Status.SUCCEEDED: set(),
            self.Status.FAILED: set(),
            self.Status.CANCELLED: set(),
        }
        if target not in allowed[self.status]:
            raise ValueError(f"Cannot transition job from {self.status} to {target}")
        self.status = target

    def _assert_execution_token(self, execution_token) -> None:
        if execution_token is not None and self.execution_token != execution_token:
            raise ValueError("Job execution token is no longer valid")


class OutboxMessage(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        SENT = "sent", "Sent"
        DEAD = "dead", "Dead"

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    job = models.OneToOneField(Job, on_delete=models.CASCADE, related_name="outbox")
    task_name = models.CharField(max_length=200)
    payload = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    attempt_count = models.PositiveIntegerField(default=0)
    max_attempts = models.PositiveIntegerField(default=10)
    available_at = models.DateTimeField(default=timezone.now)
    locked_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    last_error = models.CharField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(
                fields=("status", "available_at", "created_at"), name="outbox_pending_idx"
            ),
            models.Index(fields=("status", "locked_at"), name="outbox_locked_idx"),
        ]
