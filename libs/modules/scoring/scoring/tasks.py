"""Celery adapters for durable scoring workflows."""

from celery import shared_task

from .workflows import CALCULATION_WORKFLOW, PUBLICATION_WORKFLOW


@shared_task(
    bind=True,
    name="scoring.tasks.calculate",
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
)
def calculate_scoring(self, *, job_id: str, payload: dict) -> str:
    """Run the calculation workflow from PostgreSQL-backed job state."""
    del payload
    return CALCULATION_WORKFLOW.run(task=self, job_id=job_id)


@shared_task(
    bind=True,
    name="scoring.tasks.publish",
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
)
def publish_scoring(self, *, job_id: str, payload: dict) -> str:
    """Run the publication workflow from PostgreSQL-backed job state."""
    del payload
    return PUBLICATION_WORKFLOW.run(task=self, job_id=job_id)
