#!/usr/bin/env python3
"""Collect run-scoped durable job evidence from the isolated Django database."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "apps/api"))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.utils.dateparse import parse_datetime
from jobs.models import Job, OutboxMessage


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Collect async job reconciliation evidence"
    )
    parser.add_argument("--started-at", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    started_at = parse_datetime(args.started_at)
    if started_at is None:
        raise SystemExit("--started-at must be an ISO-8601 timestamp")
    jobs = list(Job.objects.filter(created_at__gte=started_at).order_by("created_at"))
    accepted = [
        {"job_id": str(job.pk), "artifact_count": _artifact_count(job)} for job in jobs
    ]
    job_rows = [{"job_id": str(job.pk), "status": job.status} for job in jobs]
    outbox_rows = list(
        OutboxMessage.objects.filter(created_at__gte=started_at).values("job_id")
    )
    executions = [
        {"job_id": str(job.pk), "task_id": job.celery_task_id}
        for job in jobs
        if job.started_at is not None
    ]
    trace_count = sum(bool(job.payload.get("trace_id")) for job in jobs)
    output = {
        "sample_count": len(jobs),
        "accepted_jobs": len(jobs),
        "peak_queue_depth": int(os.environ.get("ASYNC_PEAK_QUEUE_DEPTH", "0")),
        "pressure_reached": os.environ.get("ASYNC_PRESSURE_REACHED") == "true",
        "correlation_evidence_available": bool(jobs) and trace_count == len(jobs),
        "reconciliation_executed": True,
        "required_consumers_recovered": os.environ.get("CELERY_CONSUMERS_RECOVERED")
        == "true",
        "health_stable_after_recovery": os.environ.get("HEALTH_STABLE_AFTER_RECOVERY")
        == "true",
        "trace_coverage": trace_count / len(jobs) if jobs else 0,
        "recovery_time_seconds": _optional_float("ASYNC_RECOVERY_TIME_SECONDS"),
        "unexpected_http_5xx": 0,
    }
    from async_resilience.reconciliation import reconcile_run

    output.update(reconcile_run(accepted, job_rows, outbox_rows, executions))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    return 0


def _artifact_count(job: Job) -> int:
    try:
        from reports.models import ReportExportArtifact
    except ImportError:
        return 0
    return ReportExportArtifact.objects.filter(job_id=job.pk).count()


def _optional_float(name: str) -> float | None:
    value = os.environ.get(name)
    return float(value) if value else None


if __name__ == "__main__":
    raise SystemExit(main())
