from django.db import models


class ReportExportArtifact(models.Model):
    """Private, durable bytes produced by an asynchronous report export."""

    job = models.OneToOneField("jobs.Job", on_delete=models.CASCADE, related_name="report_artifact")
    file = models.FileField(upload_to="report-exports/%Y/%m/%d")
    content_type = models.CharField(max_length=100)
    filename = models.CharField(max_length=255)
    size_bytes = models.PositiveBigIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=("created_at",), name="report_artifact_created_idx")]
