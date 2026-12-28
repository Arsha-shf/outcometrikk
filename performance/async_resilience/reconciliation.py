from __future__ import annotations

from collections import Counter
from typing import Any

TERMINAL_STATES = {"succeeded", "failed", "cancelled"}


def reconcile_run(
    accepted: list[dict[str, Any]],
    jobs: list[dict[str, Any]],
    outbox: list[dict[str, Any]],
    executions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Reconcile logical submissions with durable state and execution evidence.

    IDs are intentionally opaque strings. The adapter that queries PostgreSQL can
    provide Django UUIDs as strings without making this verifier Django-specific.
    """

    accepted_ids = {str(row["job_id"]) for row in accepted}
    job_by_id = {str(row["job_id"]): row for row in jobs}
    outbox_by_job = Counter(str(row["job_id"]) for row in outbox)
    executions_by_job = Counter(str(row["job_id"]) for row in executions)

    missing_jobs = sorted(accepted_ids - set(job_by_id))
    missing_outbox = sorted(
        job_id for job_id in accepted_ids if outbox_by_job[job_id] == 0
    )
    missing_execution = sorted(
        job_id for job_id in accepted_ids if executions_by_job[job_id] == 0
    )
    non_terminal = sorted(
        job_id
        for job_id in accepted_ids
        if job_id in job_by_id
        and job_by_id[job_id].get("status") not in TERMINAL_STATES
    )
    duplicate_execution = sorted(
        job_id for job_id, count in executions_by_job.items() if count > 1
    )
    duplicate_artifacts = sorted(
        str(row["job_id"])
        for row in accepted
        if int(row.get("artifact_count", 0) or 0) > 1
    )
    return {
        "accepted_jobs": len(accepted_ids),
        "durable_jobs": len(job_by_id),
        "missing_durable_jobs": missing_jobs,
        "missing_outbox": missing_outbox,
        "missing_execution_evidence": missing_execution,
        "non_terminal_jobs": non_terminal,
        "duplicate_execution_evidence": duplicate_execution,
        "duplicate_artifact_job_ids": duplicate_artifacts,
        "lost_accepted_jobs": len(missing_jobs),
        "orphaned_outbox_messages": sum(
            1 for row in outbox if str(row["job_id"]) not in accepted_ids
        ),
        "permanently_stuck_jobs": len(non_terminal),
        "duplicate_business_effects": sum(
            1 for job_id in duplicate_execution if job_id in accepted_ids
        ),
        "duplicate_artifacts": len(duplicate_artifacts),
        "reconciliation_executed": True,
    }
