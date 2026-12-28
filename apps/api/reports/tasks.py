from __future__ import annotations

from uuid import UUID

from celery import shared_task
from django.core.exceptions import PermissionDenied
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import DatabaseError, transaction
from django.utils import timezone

from jobs.models import Job

from .models import ReportExportArtifact
from .services import ExportNotFound, ExportTooLarge, ReportExportService, ReportGenerationError

# Must exceed CELERY_TASK_TIME_LIMIT (35 minutes) so an active worker cannot be
# reclaimed while rendering. The outbox/worker redelivery path can recover a
# worker that disappeared after this lease expires.
RUNNING_CLAIM_TIMEOUT_SECONDS = 45 * 60


@shared_task(
    bind=True,
    name="reports.tasks.export",
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
)
def export_report(self, *, job_id: str, payload: dict) -> str:
    """Render one export once, keeping PostgreSQL job state authoritative."""
    del payload  # The persisted job payload is the source of truth, not task arguments.
    with transaction.atomic():
        job = Job.objects.select_for_update().select_related("owner").get(pk=job_id)
        artifact = ReportExportArtifact.objects.filter(job_id=job.pk).first()
        if artifact is not None and job.status == Job.Status.SUCCEEDED:
            return str(job.pk)
        if job.status not in {Job.Status.QUEUED, Job.Status.RUNNING}:
            return str(job.pk)
        if job.status == Job.Status.RUNNING:
            age = (timezone.now() - job.updated_at).total_seconds()
            if age < RUNNING_CLAIM_TIMEOUT_SECONDS:
                return str(job.pk)
        job.status = Job.Status.RUNNING
        job.started_at = job.started_at or timezone.now()
        job.save(update_fields=("status", "started_at", "updated_at"))
    payload = job.payload

    stored_name = None
    try:
        service = ReportExportService(actor=job.owner)
        rendered = service.export(
            publication_id=UUID(str(payload["publication_id"])),
            format=str(payload["format"]),
            scope=str(payload["scope"]),
            program_id=(UUID(str(payload["program_id"])) if payload.get("program_id") else None),
            audit=False,
            enforce_limit=False,
        )
        authorized = service.authorize(
            publication_id=UUID(str(payload["publication_id"])),
            scope=str(payload["scope"]),
            program_id=(UUID(str(payload["program_id"])) if payload.get("program_id") else None),
            enforce_limit=False,
        )
        with transaction.atomic():
            locked_job = Job.objects.select_for_update().get(pk=job.pk)
            artifact = ReportExportArtifact.objects.filter(job_id=job.pk).first()
            if artifact is None:
                artifact = ReportExportArtifact(
                    job=job,
                    content_type=rendered.content_type,
                    filename=rendered.filename,
                    size_bytes=len(rendered.content),
                )
                artifact.file.save(rendered.filename, ContentFile(rendered.content), save=False)
                stored_name = artifact.file.name
                artifact.save()
            service.record_audit(
                report=authorized.report,
                scopes=authorized.scopes,
                format=str(payload["format"]),
                scope=str(payload["scope"]),
                rows=authorized.rows,
                include_evidence=authorized.include_evidence,
                content_bytes=rendered.content,
                job_id=job.pk,
            )
            locked_job.mark_succeeded(f"reports/exports/{job.pk}/download")
    except (PermissionDenied, ExportNotFound, ExportTooLarge) as exc:
        job.mark_failed(type(exc).__name__.lower(), "The export is no longer available.")
    except (ReportGenerationError, DatabaseError, OSError) as exc:
        if stored_name and not ReportExportArtifact.objects.filter(file=stored_name).exists():
            default_storage.delete(stored_name)
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc)
        job.mark_failed("export_failed", "The report could not be generated.")
    return str(job.pk)
