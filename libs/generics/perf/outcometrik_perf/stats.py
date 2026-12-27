"""Pure statistical and formatting helpers for performance benchmarks."""

from __future__ import annotations

import math
from statistics import fmean, stdev
from typing import Any

SEED_VERSION = "perf-cse321-v1"
MIN_SAMPLES_FOR_P95 = 20


def _percentile_sorted(ordered: list[float], pct: float) -> float:
    return ordered[math.ceil(pct / 100 * len(ordered)) - 1]


def percentile(samples: list[float], pct: float) -> float:
    """Nearest-rank percentile (no interpolation) so reported values are real observations."""
    if not samples:
        raise ValueError("No samples.")
    if not 0 < pct <= 100:
        raise ValueError("pct must be in (0, 100].")
    return _percentile_sorted(sorted(samples), pct)


def summarize(samples: list[float]) -> dict[str, Any]:
    """Compute descriptive latency summary statistics from a non-empty sample list."""
    if not samples:
        raise ValueError("No samples.")
    ordered = sorted(samples)
    n = len(ordered)
    p25 = _percentile_sorted(ordered, 25)
    p75 = _percentile_sorted(ordered, 75)
    return {
        "n": n,
        "min": round(ordered[0], 2),
        "p50": round(_percentile_sorted(ordered, 50), 2),
        "p90": round(_percentile_sorted(ordered, 90), 2),
        "p95": round(_percentile_sorted(ordered, 95), 2),
        "p99": round(_percentile_sorted(ordered, 99), 2),
        "max": round(ordered[-1], 2),
        "mean": round(fmean(ordered), 2),
        "stdev": round(stdev(ordered), 2) if n >= 2 else 0.0,
        "iqr": round(p75 - p25, 2),
        "p95_reliable": n >= MIN_SAMPLES_FOR_P95,
    }


def fmt_bytes(value: float | None) -> str:
    """Format byte counts in IEC units (B, KiB, MiB, GiB)."""
    if value is None:
        return "-"
    size = float(value)
    for unit in ("B", "KiB", "MiB", "GiB"):
        if size < 1024 or unit == "GiB":
            return f"{size:.0f} {unit}" if unit == "B" else f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} GiB"
