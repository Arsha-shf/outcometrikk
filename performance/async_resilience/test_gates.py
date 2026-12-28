from __future__ import annotations

from .gates import GatePolicy, Verdict, evaluate_gates
from .reconciliation import reconcile_run
from .report import aggregate_verdict


def _valid_evidence() -> dict:
    return {
        field: 0
        for field in (
            "lost_accepted_jobs",
            "duplicate_business_effects",
            "duplicate_artifacts",
            "missing_audit_records",
            "orphaned_outbox_messages",
            "permanently_stuck_jobs",
            "incorrect_results",
            "inconsistent_publications",
            "unauthorized_artifact_access",
            "invalid_state_transitions",
            "unexpected_http_5xx",
        )
    } | {
        "sample_count": 20,
        "accepted_jobs": 4,
        "peak_queue_depth": 2,
        "pressure_reached": True,
        "correlation_evidence_available": True,
        "reconciliation_executed": True,
        "required_consumers_recovered": True,
        "health_stable_after_recovery": True,
        "trace_coverage": 1.0,
        "recovery_time_seconds": 10,
    }


def test_hard_correctness_violation_fails_even_when_latency_is_good():
    evidence = _valid_evidence() | {"duplicate_artifacts": 1}
    gates = evaluate_gates(evidence)
    assert aggregate_verdict(gates) is Verdict.FAIL
    assert (
        next(g for g in gates if g.name == "duplicate_artifacts").verdict
        is Verdict.FAIL
    )


def test_missing_pressure_invalidates_run_instead_of_passing():
    evidence = _valid_evidence() | {"pressure_reached": False}
    gates = evaluate_gates(evidence)
    assert aggregate_verdict(gates) is Verdict.INVALID


def test_small_sample_is_insufficient_data():
    gates = evaluate_gates(
        _valid_evidence() | {"sample_count": 3}, GatePolicy(minimum_samples=20)
    )
    assert aggregate_verdict(gates) is Verdict.INSUFFICIENT_DATA


def test_reconciliation_reports_missing_lifecycle_evidence():
    result = reconcile_run(
        accepted=[{"job_id": "a"}, {"job_id": "b"}],
        jobs=[{"job_id": "a", "status": "succeeded"}],
        outbox=[{"job_id": "a"}],
        executions=[{"job_id": "a"}],
    )
    assert result["lost_accepted_jobs"] == 1
    assert result["missing_outbox"] == ["b"]
    assert result["missing_execution_evidence"] == ["b"]


def test_reconciliation_counts_duplicate_execution_as_business_risk():
    result = reconcile_run(
        accepted=[{"job_id": "a", "artifact_count": 1}],
        jobs=[{"job_id": "a", "status": "succeeded"}],
        outbox=[{"job_id": "a"}],
        executions=[{"job_id": "a"}, {"job_id": "a"}],
    )
    assert result["duplicate_business_effects"] == 1
