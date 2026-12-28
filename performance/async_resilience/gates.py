from __future__ import annotations

from dataclasses import asdict, dataclass
from enum import StrEnum
from typing import Any


class Verdict(StrEnum):
    PASS = "PASS"
    FAIL = "FAIL"
    INVALID = "INVALID"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    SKIPPED = "SKIPPED"


@dataclass(frozen=True, slots=True)
class GateEvidence:
    name: str
    verdict: Verdict
    observed: Any
    expected: Any
    unit: str
    operator: str
    sample_count: int
    reason: str

    def as_dict(self) -> dict[str, Any]:
        return {**asdict(self), "verdict": self.verdict.value}


@dataclass(frozen=True, slots=True)
class GatePolicy:
    recovery_deadline_seconds: float = 300.0
    minimum_pressure_jobs: int = 1
    minimum_pressure_queue_depth: int = 1
    minimum_trace_coverage: float = 1.0
    minimum_samples: int = 20


HARD_ZERO_FIELDS = (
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
MISSING = object()


def _zero_gate(name: str, value: Any, sample_count: int) -> GateEvidence:
    if value is MISSING:
        return GateEvidence(
            name,
            Verdict.INVALID,
            None,
            0,
            "count",
            "==",
            sample_count,
            "required correctness evidence is missing",
        )
    numeric = value if isinstance(value, (int, float)) else None
    verdict = Verdict.PASS if numeric == 0 else Verdict.FAIL
    return GateEvidence(
        name=name,
        verdict=verdict,
        observed=value,
        expected=0,
        unit="count",
        operator="==",
        sample_count=sample_count,
        reason="hard correctness invariant",
    )


def evaluate_gates(
    evidence: dict[str, Any], policy: GatePolicy | None = None
) -> list[GateEvidence]:
    """Evaluate hard correctness, evidence-integrity, pressure, and recovery gates.

    The input is deliberately a plain JSON-shaped mapping so CI can collect evidence
    from different adapters without importing Django or Celery into the gate runner.
    """

    policy = policy or GatePolicy()
    sample_count = int(evidence.get("sample_count", 0) or 0)
    gates = [
        _zero_gate(field, evidence.get(field, MISSING), sample_count)
        for field in HARD_ZERO_FIELDS
    ]

    gates.extend(
        [
            _boolean_gate(
                "correlation_evidence",
                evidence.get("correlation_evidence_available"),
                True,
                sample_count,
                "required cross-component evidence is available",
            ),
            _boolean_gate(
                "reconciliation_executed",
                evidence.get("reconciliation_executed"),
                True,
                sample_count,
                "PostgreSQL reconciliation is the correctness authority",
            ),
            _boolean_gate(
                "required_consumers_recovered",
                evidence.get("required_consumers_recovered"),
                True,
                sample_count,
                "all required queue consumers recovered",
            ),
            _boolean_gate(
                "health_stable_after_recovery",
                evidence.get("health_stable_after_recovery"),
                True,
                sample_count,
                "recovery requires sustained health, not one successful probe",
            ),
            _numeric_gate(
                "trace_coverage",
                evidence.get("trace_coverage"),
                policy.minimum_trace_coverage,
                ">=",
                sample_count,
                "bounded resilience runs require complete correlation coverage",
            ),
            _numeric_gate(
                "recovery_time_seconds",
                evidence.get("recovery_time_seconds"),
                policy.recovery_deadline_seconds,
                "<=",
                sample_count,
                "configured recovery deadline",
            ),
        ]
    )

    if evidence.get("pressure_reached") is not True:
        gates.append(
            GateEvidence(
                "pressure_coverage",
                Verdict.INVALID,
                False,
                True,
                "boolean",
                "==",
                sample_count,
                "run did not reach its configured pressure criterion",
            )
        )
    else:
        gates.append(
            _numeric_gate(
                "peak_queue_depth",
                evidence.get("peak_queue_depth"),
                policy.minimum_pressure_queue_depth,
                ">=",
                sample_count,
                "minimum observable queue pressure",
            )
        )
        gates.append(
            _numeric_gate(
                "accepted_jobs",
                evidence.get("accepted_jobs"),
                policy.minimum_pressure_jobs,
                ">=",
                sample_count,
                "minimum accepted async workload",
            )
        )

    if sample_count < policy.minimum_samples:
        gates.append(
            GateEvidence(
                "sample_size",
                Verdict.INSUFFICIENT_DATA,
                sample_count,
                policy.minimum_samples,
                "observations",
                ">=",
                sample_count,
                "percentile regression gates require a comparable sample",
            )
        )
    else:
        gates.append(
            GateEvidence(
                "sample_size",
                Verdict.PASS,
                sample_count,
                policy.minimum_samples,
                "observations",
                ">=",
                sample_count,
                "minimum sample size met",
            )
        )
    return gates


def _boolean_gate(
    name: str, observed: Any, expected: bool, samples: int, reason: str
) -> GateEvidence:
    return GateEvidence(
        name,
        Verdict.PASS if observed is expected else Verdict.FAIL,
        observed,
        expected,
        "boolean",
        "==",
        samples,
        reason,
    )


def _numeric_gate(
    name: str, observed: Any, expected: float, operator: str, samples: int, reason: str
) -> GateEvidence:
    if not isinstance(observed, (int, float)):
        return GateEvidence(
            name,
            Verdict.INVALID,
            observed,
            expected,
            "number",
            operator,
            samples,
            "missing numeric evidence",
        )
    passed = observed >= expected if operator == ">=" else observed <= expected
    return GateEvidence(
        name,
        Verdict.PASS if passed else Verdict.FAIL,
        observed,
        expected,
        "number",
        operator,
        samples,
        reason,
    )
