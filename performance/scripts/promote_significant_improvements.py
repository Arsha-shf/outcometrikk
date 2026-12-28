#!/usr/bin/env python3
"""Promote repeatable latency improvements into the canonical target file."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

SIGNIFICANT_IMPROVEMENT_PCT = 10.0
TARGET_HEADROOM_PCT = 10.0
MIN_ABSOLUTE_IMPROVEMENT_MS = 5.0


def _load(path: Path | None) -> dict[str, Any]:
    if path is None or not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def _latencies(payload: dict[str, Any]) -> dict[str, float]:
    return {
        str(row["name"]): float(row["p95"])
        for row in payload.get("latency", [])
        if isinstance(row, dict)
        and "name" in row
        and isinstance(row.get("p95"), (int, float))
        and float(row["p95"]) > 0
    }


def _k6_latencies(payload: dict[str, Any]) -> dict[str, float]:
    metrics = payload.get("metrics", {})
    if not isinstance(metrics, dict):
        return {}
    return {
        metric_name.removeprefix("sdk_").removesuffix("_ms"): float(values["p(95)"])
        for metric_name, metric in metrics.items()
        if metric_name.startswith("sdk_")
        and metric_name.endswith("_ms")
        and isinstance(metric, dict)
        and isinstance((values := metric.get("values")), dict)
        and isinstance(values.get("p(95)"), (int, float))
        and float(values["p(95)"]) > 0
    }


def find_promotions(
    targets: dict[str, dict[str, Any]],
    current: dict[str, float],
    baseline: dict[str, float],
) -> list[dict[str, Any]]:
    """Return target reductions supported by a significant baseline improvement."""
    promotions: list[dict[str, Any]] = []
    for name, budget in targets.items():
        old_target = budget.get("p95_ms")
        current_p95 = current.get(name)
        baseline_p95 = baseline.get(name)
        if not all(isinstance(value, (int, float)) for value in (old_target, current_p95, baseline_p95)):
            continue
        if old_target <= 0 or current_p95 <= 0 or baseline_p95 <= 0:
            continue

        improvement_ms = baseline_p95 - current_p95
        improvement_pct = improvement_ms / baseline_p95 * 100.0
        target_gap_pct = (old_target - current_p95) / old_target * 100.0
        if (
            improvement_ms < MIN_ABSOLUTE_IMPROVEMENT_MS
            or improvement_pct < SIGNIFICANT_IMPROVEMENT_PCT
            or target_gap_pct < SIGNIFICANT_IMPROVEMENT_PCT
        ):
            continue

        new_target = max(1, math.ceil(current_p95 * (1 + TARGET_HEADROOM_PCT / 100.0)))
        if new_target >= old_target:
            continue

        promotions.append(
            {
                "name": name,
                "old_target_ms": old_target,
                "new_target_ms": new_target,
                "percent": round((old_target - new_target) / old_target * 100.0, 1),
                "baseline_p95_ms": round(baseline_p95, 2),
                "current_p95_ms": round(current_p95, 2),
            }
        )
    return sorted(promotions, key=lambda item: item["name"])


def promote(targets_path: Path, promotions: list[dict[str, Any]]) -> None:
    targets = _load(targets_path)
    for promotion in promotions:
        targets[promotion["name"]]["p95_ms"] = promotion["new_target_ms"]
    targets_path.write_text(json.dumps(targets, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--targets", type=Path, required=True)
    parser.add_argument("--current-db", type=Path)
    parser.add_argument("--baseline-db", type=Path)
    parser.add_argument("--current-k6", type=Path)
    parser.add_argument("--baseline-k6", type=Path)
    parser.add_argument("--only-name")
    parser.add_argument("--report-only", action="store_true")
    args = parser.parse_args()

    targets = _load(args.targets)
    current = _latencies(_load(args.current_db)) | _k6_latencies(_load(args.current_k6))
    baseline = _latencies(_load(args.baseline_db)) | _k6_latencies(_load(args.baseline_k6))
    promotions = find_promotions(targets, current, baseline)
    if args.only_name:
        promotions = [promotion for promotion in promotions if promotion["name"] == args.only_name]
    if promotions and not args.report_only:
        promote(args.targets, promotions)
    print(json.dumps(promotions, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
