from celery import shared_task

from academic.services import academic_service_provider

from .services import JobService


@shared_task(name="jobs.relay_outbox", ignore_result=True)
def relay_outbox() -> None:
    academic_service_provider.provide(JobService).relay_pending_messages()
