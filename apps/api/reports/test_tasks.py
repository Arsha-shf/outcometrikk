from uuid import UUID

import pytest
from access.models import AuditEvent
from rest_framework.test import APIClient

from jobs.models import Job

from . import services
from .controllers import ReportExportController
from .models import ReportExportArtifact
from .services import ReportServiceProvider
from .tasks import export_report

pytestmark = pytest.mark.django_db


def _payload(published, world):
    return {
        "publication_id": str(published["publication_id"]),
        "format": "csv",
        "scope": "cohort",
        "program_id": str(world["program_a"].pk),
    }


def test_report_task_writes_private_artifact_and_audits_once(
    world, published, settings, monkeypatch
):
    settings.MEDIA_ROOT = settings.BASE_DIR / "test-media"
    monkeypatch.setattr(services, "AcademicPublicationReader", lambda: published["reader"])
    job = Job.objects.create(
        owner=world["coord_a"],
        task_name="reports.tasks.export",
        idempotency_key="large-export-1",
        request_fingerprint="fingerprint",
        payload=_payload(published, world),
    )

    assert export_report.apply(
        kwargs={"job_id": str(job.pk), "payload": job.payload}, throw=True
    ).result == str(job.pk)
    job.refresh_from_db()
    artifact = ReportExportArtifact.objects.get(job=job)
    assert job.status == Job.Status.SUCCEEDED
    assert artifact.file.name
    assert artifact.size_bytes == artifact.file.size
    assert AuditEvent.objects.filter(action="reports.exported").count() == 1

    export_report.apply(kwargs={"job_id": str(job.pk), "payload": job.payload}, throw=True)
    assert AuditEvent.objects.filter(action="reports.exported").count() == 1
    artifact.file.delete()


def test_download_rechecks_authorization_after_job_completion(
    world, published, settings, monkeypatch
):
    settings.MEDIA_ROOT = settings.BASE_DIR / "test-media"
    monkeypatch.setattr(
        ReportExportController, "service_provider", ReportServiceProvider(published["reader"])
    )
    settings.REPORT_EXPORT_MAX_ROWS = 1
    response = APIClient()
    response.force_authenticate(world["coord_a"])
    queued = response.get(
        "/api/v1/reports/exports/",
        {
            "publication_id": str(published["publication_id"]),
            "format": "csv",
            "scope": "cohort",
            "program_id": str(world["program_a"].pk),
        },
    )
    job = Job.objects.get(pk=UUID(queued.data["job_id"]))
    monkeypatch.setattr(services, "AcademicPublicationReader", lambda: published["reader"])
    export_report.apply(kwargs={"job_id": str(job.pk), "payload": job.payload}, throw=True)
    from access.models import RoleAssignment

    RoleAssignment.objects.filter(user=world["coord_a"]).update(revoked_at=services.timezone.now())
    assert response.get(f"/api/v1/reports/exports/{job.pk}/download/").status_code == 404
    artifact = ReportExportArtifact.objects.filter(job=job).first()
    if artifact:
        artifact.file.delete()
