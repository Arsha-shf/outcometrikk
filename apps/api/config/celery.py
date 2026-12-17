import os

from celery import Celery
from celery.signals import worker_process_init

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
app = Celery("config")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()


@worker_process_init.connect(weak=False)
def _init_worker_telemetry(**_kwargs) -> None:
    from config.telemetry import configure_pyroscope, configure_telemetry

    configure_telemetry()
    configure_pyroscope()
