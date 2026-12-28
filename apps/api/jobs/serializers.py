from rest_framework import serializers

from .models import Job


class JobStatusSerializer(serializers.ModelSerializer):
    error = serializers.SerializerMethodField()
    result = serializers.JSONField(source="result_payload", read_only=True)

    class Meta:
        model = Job
        fields = (
            "id",
            "task_name",
            "status",
            "progress",
            "progress_message",
            "created_at",
            "updated_at",
            "started_at",
            "completed_at",
            "error",
            "result_reference",
            "result",
        )

    def get_error(self, job: Job) -> dict[str, str] | None:
        if not job.error_code:
            return None
        return {"code": job.error_code, "message": job.error_message}
