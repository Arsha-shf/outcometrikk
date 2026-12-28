"""Threshold evaluation and baseline regression detection helpers."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from outcometrik_perf.stats import MIN_SAMPLES_FOR_P95


@dataclass(frozen=True)
class TargetVerdict:
    """Result of comparing one measured workload against its configured budgets."""

    name: str
    p95_ms: float | None
    target_p95_ms: float | None
    queries: int | None
    max_queries: int | None
    status: str  # "PASS" | "MISS" | "NO_TARGET" | "ERROR"
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ComparisonEntry:
    """Baseline vs current comparison for a single workload."""

    name: str
    concurrency: int
    baseline_p95_ms: float | None
    current_p95_ms: float | None
    delta_pct: float | None
    baseline_queries: int | None
    current_queries: int | None
    latency_regression_eligible: bool
    regressed: bool

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class RegressionReport:
    """Aggregated threshold and baseline comparison verdicts."""

    verdicts: list[TargetVerdict]
    comparisons: list[ComparisonEntry]
    passed: bool

    def to_dict(self) -> dict[str, Any]:
        return {
            "verdicts": [v.to_dict() for v in self.verdicts],
            "comparisons": [c.to_dict() for c in self.comparisons],
            "passed": self.passed,
        }


def load_targets(path: str | Path) -> dict[str, dict[str, Any]]:
    """Load threshold targets from a JSON file."""
    target_path = Path(path)
    if not target_path.exists():
        return {}
    data = json.loads(target_path.read_text(encoding="utf-8"))
    return {k: v for k, v in data.items() if isinstance(v, dict)}


def verdict(p95_ms: float | None, target_ms: float | None) -> str:
    """Return a concise human-readable verdict string for a single latency metric."""
    if target_ms is None:
        return "no target recorded"
    if p95_ms is None:
        return "not measured"
    return "PASS" if p95_ms <= target_ms else f"MISS (target {target_ms:g} ms)"


def evaluate_targets(
    results: dict[str, Any],
    targets: dict[str, dict[str, Any]],
) -> list[TargetVerdict]:
    """Evaluate all latency rows in a measurement payload against configured targets."""
    verdicts: list[TargetVerdict] = []
    for row in results.get("latency", []):
        name = str(row["name"])
        budget = targets.get(name) or {}
        target_p95 = budget.get("p95_ms")
        max_queries = budget.get("max_queries")
        if "error" in row:
            verdicts.append(
                TargetVerdict(
                    name=name,
                    p95_ms=None,
                    target_p95_ms=target_p95,
                    queries=None,
                    max_queries=max_queries,
                    status="ERROR",
                    reason=str(row["error"]),
                )
            )
            continue

        p95_val = row.get("p95")
        queries_val = row.get("queries")
        failures: list[str] = []
        has_any_target = target_p95 is not None or max_queries is not None

        if target_p95 is not None and p95_val is not None and p95_val > target_p95:
            failures.append(f"p95 {p95_val}ms > {target_p95}ms")
        if max_queries is not None and queries_val is not None and queries_val > max_queries:
            failures.append(f"queries {queries_val} > {max_queries}")

        if not has_any_target:
            status = "NO_TARGET"
            reason = "no target configured"
        elif failures:
            status = "MISS"
            reason = "; ".join(failures)
        else:
            status = "PASS"
            reason = "within budget"

        verdicts.append(
            TargetVerdict(
                name=name,
                p95_ms=p95_val,
                target_p95_ms=target_p95,
                queries=queries_val,
                max_queries=max_queries,
                status=status,
                reason=reason,
            )
        )
    return verdicts


def compare_runs(
    baseline: dict[str, Any],
    current: dict[str, Any],
    *,
    max_regression_pct: float = 20.0,
    min_delta_ms: float = 5.0,
    targets: dict[str, dict[str, Any]] | None = None,
) -> RegressionReport:
    """Compare current measurement results against a baseline run to detect regressions.

    Latency regressions are only actionable when both p95 measurements have a
    reliable sample size, the baseline was within its absolute p95 budget, and
    the current run misses that budget. Small benchmark samples can move a
    nearest-rank p95 by one observation, which is useful diagnostic data but
    not a trustworthy release gate. Query-count regressions remain enforced
    independently.
    """
    baseline_by_key = {
        _row_key(row): row for row in baseline.get("latency", []) if "error" not in row
    }
    comparisons: list[ComparisonEntry] = []
    any_regressed = False

    for row in current.get("latency", []):
        name = str(row["name"])
        key = _row_key(row)
        if "error" in row or key not in baseline_by_key:
            continue
        base_row = baseline_by_key[key]
        base_p95 = base_row.get("p95")
        curr_p95 = row.get("p95")
        base_q = base_row.get("queries")
        curr_q = row.get("queries")

        delta_pct: float | None = None
        latency_regressed = False
        base_p95_reliable = _p95_is_reliable(base_row)
        current_p95_reliable = _p95_is_reliable(row)
        latency_regression_eligible = base_p95_reliable and current_p95_reliable
        if base_p95 and curr_p95 is not None and base_p95 > 0:
            delta_ms = curr_p95 - base_p95
            delta_pct = round((delta_ms / base_p95) * 100.0, 1)
            target = (targets or {}).get(name, {}).get("p95_ms")
            baseline_within_budget = target is None or base_p95 <= target
            exceeds_absolute_budget = target is None or curr_p95 > target
            if (
                latency_regression_eligible
                and baseline_within_budget
                and exceeds_absolute_budget
                and delta_pct > max_regression_pct
                and delta_ms >= min_delta_ms
            ):
                latency_regressed = True

        query_regressed = base_q is not None and curr_q is not None and curr_q > base_q
        regressed = latency_regressed or query_regressed
        if regressed:
            any_regressed = True

        comparisons.append(
            ComparisonEntry(
                name=name,
                concurrency=key[1],
                baseline_p95_ms=base_p95,
                current_p95_ms=curr_p95,
                delta_pct=delta_pct,
                baseline_queries=base_q,
                current_queries=curr_q,
                latency_regression_eligible=latency_regression_eligible,
                regressed=regressed,
            )
        )

    return RegressionReport(
        verdicts=[],
        comparisons=comparisons,
        passed=not any_regressed,
    )


def _p95_is_reliable(row: dict[str, Any]) -> bool:
    """Return whether a latency row is eligible for p95 regression gating."""
    sample_count = row.get("n")
    return (
        isinstance(sample_count, (int, float))
        and not isinstance(sample_count, bool)
        and sample_count >= MIN_SAMPLES_FOR_P95
        and row.get("p95_reliable", True) is not False
    )


def _row_key(row: dict[str, Any]) -> tuple[str, int]:
    """Identify a workload without conflating serial and concurrent measurements."""
    return (str(row["name"]), int(row.get("concurrency", 1) or 1))
