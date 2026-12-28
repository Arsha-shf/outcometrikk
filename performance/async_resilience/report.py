from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from .gates import GateEvidence, Verdict


def aggregate_verdict(gates: Iterable[GateEvidence]) -> Verdict:
    verdicts = [gate.verdict for gate in gates]
    if any(value is Verdict.INVALID for value in verdicts):
        return Verdict.INVALID
    if any(value is Verdict.FAIL for value in verdicts):
        return Verdict.FAIL
    if any(value is Verdict.INSUFFICIENT_DATA for value in verdicts):
        return Verdict.INSUFFICIENT_DATA
    if not verdicts or all(value is Verdict.SKIPPED for value in verdicts):
        return Verdict.SKIPPED
    return Verdict.PASS


def render_markdown(manifest: dict[str, Any], gates: list[GateEvidence]) -> str:
    verdict = aggregate_verdict(gates).value
    lines = [
        "# Async resilience benchmark",
        "",
        f"**Overall verdict:** `{verdict}`",
        f"**Run ID:** `{manifest.get('run_id', 'unknown')}`",
        f"**Git SHA:** `{manifest.get('git_sha', 'unknown')}`",
        "",
        "| Gate | Verdict | Observed | Expected | Reason |",
        "|---|---|---:|---:|---|",
    ]
    lines.extend(
        f"| `{gate.name}` | `{gate.verdict.value}` | `{gate.observed}` | `{gate.operator} {gate.expected}` | {gate.reason} |"
        for gate in gates
    )
    return "\n".join(lines) + "\n"
