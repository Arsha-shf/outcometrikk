#!/usr/bin/env python3
"""Aggregate Python, DB query-plan, and k6 smoke results into a CI Markdown summary.

Reads JSON outputs from ``performance/results/``, evaluates threshold and regression
status across all three suites, and renders a compact GitHub-flavored Markdown report
with an idempotent HTML marker for PR comment updates and ``$GITHUB_STEP_SUMMARY``.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

DEFAULT_MARKER = "<!-- outcometrik-perf-summary -->"
PYTHON_CALIBRATION_BENCHMARK = "test_bench_uuid4_generation_10k"


def _python_cpu_scale(
    current: dict[str, Any] | None,
    baseline: dict[str, Any] | None,
) -> float:
    """Compute runner CPU scale factor using the stdlib uuid4 calibration benchmark.

    Returns ``current_ref / baseline_ref`` when both runs contain the calibration
    benchmark with positive means, otherwise ``1.0`` (no scaling).
    """

    def _ref_mean(payload: dict[str, Any] | None) -> float | None:
        for entry in (payload or {}).get("benchmarks", []):
            if not isinstance(entry, dict):
                continue
            name = str(entry.get("name") or entry.get("fullname") or "")
            if name == PYTHON_CALIBRATION_BENCHMARK:
                mean_s = (entry.get("stats") or {}).get("mean")
                if isinstance(mean_s, (int, float)) and mean_s > 0:
                    return float(mean_s)
        return None

    cur_ref = _ref_mean(current)
    base_ref = _ref_mean(baseline)
    if cur_ref is None or base_ref is None:
        return 1.0
    return cur_ref / base_ref


DEFAULT_MAX_REGRESSION_PCT = 20.0
MIN_K6_REGRESSION_SAMPLES = 10


@dataclass(frozen=True)
class SuiteSummary:
    """High-level status of one performance suite."""

    name: str
    status: str  # "PASS" | "FAIL" | "WARN" | "SKIPPED" | "MISSING"
    details: str


@dataclass(frozen=True)
class AggregatedReport:
    """Rendered CI summary along with structured pass/fail metadata."""

    overall_status: str  # "PASS" | "FAIL" | "WARN" | "PARTIAL"
    has_failures: bool
    has_baseline: bool
    suites: list[SuiteSummary] = field(default_factory=list)
    markdown: str = ""


def _load_json(path: Path | None) -> dict[str, Any] | None:
    if path is None or not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


def _badge(status: str) -> str:
    return {
        "PASS": "✅ PASS",
        "OK": "✅ OK",
        "FAIL": "❌ FAIL",
        "REGRESSION": "❌ REGRESSION",
        "MISS": "⚠️ MISS",
        "BASELINE_MISS": "ℹ️ BASELINE MISS",
        "WARN": "⚠️ WARN",
        "ERROR": "❌ ERROR",
        "PARTIAL": "⚠️ PARTIAL",
        "SKIPPED": "⏭️ SKIPPED",
        "MISSING": "➖ MISSING",
        "NO_BASELINE": "ℹ️ NO BASELINE",
        "NO_TARGET": "➖ NO TARGET",
    }.get(status, status)


def _fmt_ms(value: float | None) -> str:
    if value is None:
        return "-"
    val = float(value)
    if val < 1.0:
        return f"{val:.3f}"
    if val < 10.0:
        return f"{val:.2f}"
    return f"{val:.1f}"


def _fmt_delta(delta_pct: float | None) -> str:
    if delta_pct is None:
        return "-"
    return f"{delta_pct:+.1f}%"


def _fmt_pct(rate: float | None) -> str:
    if rate is None:
        return "-"
    return f"{rate * 100.0:.2f}%"


def _fmt_bytes(value: float) -> str:
    return f"{int(value):,} bytes"


def _collect_improvements(
    *,
    python_data: dict[str, Any] | None,
    python_baseline: dict[str, Any] | None,
    db_data: dict[str, Any] | None,
    k6_data: dict[str, Any] | None,
    k6_baseline: dict[str, Any] | None,
    nextjs_data: dict[str, Any] | None,
) -> tuple[list[str], bool]:
    """Summarize measurable wins against matching baseline metrics."""
    improvements: list[tuple[str, float, str]] = []
    has_baseline = False

    cpu_scale = _python_cpu_scale(python_data, python_baseline)
    python_baselines = {
        str(entry.get("name") or entry.get("fullname") or ""): (entry.get("stats") or {}).get(
            "mean"
        )
        for entry in (python_baseline or {}).get("benchmarks", [])
        if isinstance(entry, dict)
    }
    for entry in (python_data or {}).get("benchmarks", []):
        if not isinstance(entry, dict):
            continue
        name = str(entry.get("name") or entry.get("fullname") or "")
        before = python_baselines.get(name)
        after = (entry.get("stats") or {}).get("mean")
        if (
            not isinstance(before, (int, float))
            or not isinstance(after, (int, float))
            or before <= 0
        ):
            continue
        has_baseline = True
        if name == PYTHON_CALIBRATION_BENCHMARK:
            continue
        adjusted_before = before * cpu_scale
        if after < adjusted_before:
            saved_pct = (adjusted_before - after) / adjusted_before * 100.0
            improvements.append(
                (
                    "Python",
                    saved_pct,
                    f"`{name}` mean improved {_fmt_ms((adjusted_before - after) * 1000.0)} ms ({saved_pct:.1f}%; {_fmt_ms(adjusted_before * 1000.0)} → {_fmt_ms(after * 1000.0)} ms).",
                )
            )

    raw_db_comparison = (db_data or {}).get("comparison")
    db_comparison = raw_db_comparison if isinstance(raw_db_comparison, dict) else {}
    db_rows = db_comparison.get("comparisons") or []
    for row in db_rows:
        if not isinstance(row, dict):
            continue
        before = row.get("baseline_p95_ms")
        after = row.get("current_p95_ms")
        name = str(row.get("name") or "unknown")
        if (
            not isinstance(before, (int, float))
            or not isinstance(after, (int, float))
            or before <= 0
        ):
            continue
        has_baseline = True
        if after < before:
            saved_pct = (before - after) / before * 100.0
            improvements.append(
                (
                    "Database",
                    saved_pct,
                    f"`{name}` p95 improved {_fmt_ms(before - after)} ms ({saved_pct:.1f}%; {_fmt_ms(before)} → {_fmt_ms(after)} ms).",
                )
            )

    current_metrics = (k6_data or {}).get("metrics") or {}
    baseline_metrics = (k6_baseline or {}).get("metrics") or {}
    if not isinstance(current_metrics, dict):
        current_metrics = {}
    if not isinstance(baseline_metrics, dict):
        baseline_metrics = {}
    for name, current in current_metrics.items():
        previous = baseline_metrics.get(name)
        current_values = current.get("values") if isinstance(current, dict) else None
        previous_values = previous.get("values") if isinstance(previous, dict) else None
        before = (previous_values or {}).get("p(95)")
        after = (current_values or {}).get("p(95)")
        if (
            not isinstance(before, (int, float))
            or not isinstance(after, (int, float))
            or before <= 0
        ):
            continue
        has_baseline = True
        if after < before:
            saved_pct = (before - after) / before * 100.0
            improvements.append(
                (
                    "k6",
                    saved_pct,
                    f"`{name}` p95 improved {_fmt_ms(before - after)} ms ({saved_pct:.1f}%; {_fmt_ms(before)} → {_fmt_ms(after)} ms).",
                )
            )

    nextjs_comparison = (nextjs_data or {}).get("comparison")
    if isinstance(nextjs_comparison, dict):
        before = nextjs_comparison.get("baseline_bytes_matched_routes")
        after = nextjs_comparison.get("current_bytes_matched_routes")
        has_baseline = has_baseline or (
            isinstance(before, (int, float)) and before > 0 and isinstance(after, (int, float))
        )
        delta = nextjs_comparison.get("delta_bytes")
        delta_pct = nextjs_comparison.get("delta_percent")
        if isinstance(delta, (int, float)) and delta < 0 and isinstance(delta_pct, (int, float)):
            route_deltas = nextjs_comparison.get("route_deltas", [])
            if not isinstance(route_deltas, list):
                route_deltas = []
            route_wins = sorted(
                (
                    route
                    for route in route_deltas
                    if isinstance(route, dict) and route.get("delta_bytes", 0) < 0
                ),
                key=lambda route: route["delta_bytes"],
            )[:3]
            routes = (
                "; largest route wins: "
                + ", ".join(
                    f"`{route['route']}` {_fmt_bytes(abs(route['delta_bytes']))}"
                    for route in route_wins
                )
                if route_wins
                else ""
            )
            improvements.append(
                (
                    "Next.js",
                    abs(delta_pct),
                    f"Route-attributed client JavaScript decreased {_fmt_bytes(abs(delta))} ({abs(delta_pct):.2f}%) across {nextjs_comparison.get('matched_routes', 0)} matched routes{routes}.",
                )
            )

    improvements.sort(key=lambda item: item[1], reverse=True)
    return [f"- **{suite}:** {detail}" for suite, _, detail in improvements[:10]], has_baseline


def _evaluate_python_suite(
    current: dict[str, Any] | None,
    baseline: dict[str, Any] | None,
    *,
    max_regression_pct: float,
    job_status: str | None = None,
) -> tuple[SuiteSummary, list[str], bool]:
    """Build Markdown lines and summary for pytest-benchmark JSON."""
    if current is None:
        if job_status == "skipped":
            return (
                SuiteSummary("Python Micro-Benchmarks", "SKIPPED", "Job skipped"),
                ["_Python micro-benchmarks were skipped._"],
                False,
            )
        if job_status == "failure":
            return (
                SuiteSummary("Python Micro-Benchmarks", "FAIL", "Job failed before writing JSON"),
                ["_Python micro-benchmarks job failed before producing JSON output._"],
                False,
            )
        return (
            SuiteSummary("Python Micro-Benchmarks", "MISSING", "No benchmark JSON found"),
            ["_No Python micro-benchmark results found._"],
            False,
        )

    benchmarks = current.get("benchmarks") or []
    if not isinstance(benchmarks, list) or not benchmarks:
        return (
            SuiteSummary("Python Micro-Benchmarks", "WARN", "0 benchmarks recorded"),
            ["_Benchmark JSON contained no benchmark entries._"],
            False,
        )

    baseline_by_name: dict[str, float] = {}
    if baseline and isinstance(baseline.get("benchmarks"), list):
        for entry in baseline["benchmarks"]:
            name = str(entry.get("name") or entry.get("fullname") or "")
            mean_s = (entry.get("stats") or {}).get("mean")
            if name and isinstance(mean_s, (int, float)) and mean_s > 0:
                baseline_by_name[name] = float(mean_s) * 1000.0

    has_baseline = bool(baseline_by_name)
    cpu_scale = _python_cpu_scale(current, baseline) if has_baseline else 1.0
    calibrated = (
        has_baseline
        and PYTHON_CALIBRATION_BENCHMARK in baseline_by_name
        and any(
            str(e.get("name") or e.get("fullname") or "") == PYTHON_CALIBRATION_BENCHMARK
            for e in benchmarks
            if isinstance(e, dict)
        )
    )
    regressions = 0
    lines: list[str] = []
    if calibrated and abs(cpu_scale - 1.0) >= 0.05:
        lines.extend(
            [
                f"_CPU-normalized via `{PYTHON_CALIBRATION_BENCHMARK}` (runner scale: {cpu_scale:.2f}× vs baseline)._",
                "",
            ]
        )
    lines.extend(
        [
            "| Benchmark | Mean (ms) | Median (ms) | Baseline Mean (ms) | Delta | Status |",
            "|---|---:|---:|---:|---:|---|",
        ]
    )

    for entry in benchmarks:
        name = str(entry.get("name") or entry.get("fullname") or "unknown")
        stats = entry.get("stats") or {}
        mean_ms = (
            float(stats["mean"]) * 1000.0 if isinstance(stats.get("mean"), (int, float)) else None
        )
        median_ms = (
            float(stats["median"]) * 1000.0
            if isinstance(stats.get("median"), (int, float))
            else None
        )
        base_ms = baseline_by_name.get(name)
        delta_pct: float | None = None
        row_status = "NO_BASELINE"

        if base_ms is not None and mean_ms is not None and base_ms > 0:
            adjusted_base_ms = base_ms * cpu_scale
            delta_pct = round(((mean_ms - adjusted_base_ms) / adjusted_base_ms) * 100.0, 1)
            if name == PYTHON_CALIBRATION_BENCHMARK:
                delta_pct = 0.0
                row_status = "OK"
            elif delta_pct > max_regression_pct:
                row_status = "REGRESSION"
                regressions += 1
            else:
                row_status = "OK"

        lines.append(
            f"| `{name}` | {_fmt_ms(mean_ms)} | {_fmt_ms(median_ms)} | "
            f"{_fmt_ms(base_ms)} | {_fmt_delta(delta_pct)} | {_badge(row_status)} |"
        )

    if regressions > 0 or job_status == "failure":
        detail = (
            f"{regressions}/{len(benchmarks)} regressed (>{max_regression_pct:g}%)"
            if regressions > 0
            else f"{len(benchmarks)} benchmarks (job failed)"
        )
        suite = SuiteSummary("Python Micro-Benchmarks", "FAIL", detail)
    elif not has_baseline:
        suite = SuiteSummary(
            "Python Micro-Benchmarks",
            "PASS",
            f"{len(benchmarks)} benchmarks recorded (no baseline)",
        )
    else:
        suite = SuiteSummary(
            "Python Micro-Benchmarks",
            "PASS",
            f"{len(benchmarks)} benchmarks within {max_regression_pct:g}% of baseline",
        )

    return suite, lines, has_baseline


def _evaluate_db_suite(
    db_data: dict[str, Any] | None,
    targets: dict[str, dict[str, Any]],
    *,
    fail_on_target_miss: bool,
    db_baseline: dict[str, Any] | None = None,
    job_status: str | None = None,
) -> tuple[SuiteSummary, list[str], bool]:
    """Build Markdown lines and summary for DB query-plan & budget JSON."""
    if db_data is None:
        if job_status == "skipped":
            return (
                SuiteSummary("DB Query Plans & Budgets", "SKIPPED", "Job skipped"),
                ["_DB query-plan benchmarks were skipped._"],
                False,
            )
        if job_status == "failure":
            return (
                SuiteSummary("DB Query Plans & Budgets", "FAIL", "Job failed before writing JSON"),
                ["_DB query-plan benchmark job failed before producing JSON output._"],
                False,
            )
        return (
            SuiteSummary("DB Query Plans & Budgets", "MISSING", "No DB benchmark JSON found"),
            ["_No DB query-plan results found._"],
            False,
        )

    latency_rows = db_data.get("latency") or []
    verdicts_raw = db_data.get("verdicts") or []
    verdicts_by_name = {
        str(v["name"]): v for v in verdicts_raw if isinstance(v, dict) and "name" in v
    }

    comparison = db_data.get("comparison") if isinstance(db_data.get("comparison"), dict) else None
    comp_entries = (comparison or {}).get("comparisons") or []
    comp_by_key = {
        (str(c["name"]), int(c.get("concurrency", 1) or 1)): c
        for c in comp_entries
        if isinstance(c, dict) and "name" in c
    }
    has_baseline = bool(comp_by_key)
    baseline_rows = {
        (str(row.get("name")), int(row.get("concurrency", 1) or 1)): row
        for row in (db_baseline or {}).get("latency", [])
        if isinstance(row, dict) and "name" in row
    }

    if not latency_rows:
        return (
            SuiteSummary("DB Query Plans & Budgets", "WARN", "0 workloads recorded"),
            ["_DB benchmark JSON contained no latency entries._"],
            has_baseline,
        )

    regressions = 0
    misses = 0
    no_targets = 0
    errors = 0

    lines: list[str] = [
        "| Workload | p50 (ms) | p95 (ms) | Target p95 | Delta vs Baseline | Queries | Status |",
        "|---|---:|---:|---:|---:|---:|---|",
    ]

    for idx, row in enumerate(latency_rows):
        name = str(row.get("name", "unknown"))
        conc = int(row.get("concurrency", 1) or 1)
        display_name = f"{name} (c={conc})" if conc > 1 else name
        budget = targets.get(name) or {}
        v = (
            verdicts_raw[idx]
            if len(verdicts_raw) == len(latency_rows) and isinstance(verdicts_raw[idx], dict)
            else verdicts_by_name.get(name)
        )
        c = comp_by_key.get((name, conc))

        if "error" in row:
            errors += 1
            lines.append(
                f"| `{display_name}` | - | - | {_fmt_ms(budget.get('p95_ms'))} | - | - | {_badge('ERROR')} |"
            )
            continue

        p50 = row.get("p50")
        p95 = row.get("p95")
        queries = row.get("queries")
        target_p95 = (v or {}).get("target_p95_ms", budget.get("p95_ms"))
        max_queries = (v or {}).get("max_queries", budget.get("max_queries"))

        if queries is not None and max_queries is not None:
            queries_str = f"{queries} / {max_queries}"
        elif queries is not None:
            queries_str = str(queries)
        else:
            queries_str = "-"

        delta_pct = c.get("delta_pct") if c else None
        regressed = bool(c.get("regressed")) if c else False

        verdict_status = (v or {}).get("status")
        if verdict_status is None:
            p95_exceeded = (
                target_p95 is not None and p95 is not None and float(p95) > float(target_p95)
            )
            queries_exceeded = (
                max_queries is not None and queries is not None and int(queries) > int(max_queries)
            )
            if p95_exceeded or queries_exceeded:
                verdict_status = "MISS"
            elif target_p95 is not None or max_queries is not None:
                verdict_status = "PASS"
            else:
                verdict_status = "NO_TARGET"

        baseline_row = baseline_rows.get((name, conc))
        if verdict_status == "MISS" and isinstance(baseline_row, dict):
            baseline_p95 = baseline_row.get("p95")
            baseline_queries = baseline_row.get("queries")
            baseline_miss = (
                target_p95 is not None
                and baseline_p95 is not None
                and float(baseline_p95) > float(target_p95)
            ) or (
                max_queries is not None
                and baseline_queries is not None
                and int(baseline_queries) > int(max_queries)
            )
            if baseline_miss:
                verdict_status = "BASELINE_MISS"

        if regressed:
            regressions += 1
            row_status = "REGRESSION"
        elif verdict_status == "ERROR":
            errors += 1
            row_status = "ERROR"
        elif verdict_status == "MISS":
            misses += 1
            row_status = "MISS"
        elif verdict_status == "BASELINE_MISS":
            row_status = "BASELINE_MISS"
        elif verdict_status == "NO_TARGET":
            no_targets += 1
            row_status = "NO_TARGET"
        else:
            row_status = verdict_status

        lines.append(
            f"| `{display_name}` | {_fmt_ms(p50)} | {_fmt_ms(p95)} | {_fmt_ms(target_p95)} | "
            f"{_fmt_delta(delta_pct)} | {queries_str} | {_badge(row_status)} |"
        )

    if (
        errors > 0
        or regressions > 0
        or (fail_on_target_miss and misses > 0)
        or (fail_on_target_miss and no_targets > 0)
        or job_status == "failure"
    ):
        parts = []
        if regressions:
            parts.append(f"{regressions} regressed")
        if errors:
            parts.append(f"{errors} errors")
        if misses:
            parts.append(f"{misses} target miss(es)")
        if no_targets:
            parts.append(f"{no_targets} workload(s) without a target")
        if not parts:
            parts.append("job failed")
        suite = SuiteSummary("DB Query Plans & Budgets", "FAIL", ", ".join(parts))
    elif misses > 0:
        suite = SuiteSummary(
            "DB Query Plans & Budgets",
            "WARN",
            f"{misses}/{len(latency_rows)} target miss(es) (advisory)",
        )
    elif no_targets > 0:
        suite = SuiteSummary(
            "DB Query Plans & Budgets",
            "WARN",
            f"{no_targets}/{len(latency_rows)} workload(s) without a target (advisory)",
        )
    else:
        baseline_note = "compared to main" if has_baseline else "no baseline"
        suite = SuiteSummary(
            "DB Query Plans & Budgets",
            "PASS",
            f"{len(latency_rows)} workloads within budget ({baseline_note})",
        )

    return suite, lines, has_baseline


def _evaluate_k6_suite(
    k6_data: dict[str, Any] | None,
    targets: dict[str, dict[str, Any]],
    *,
    fail_on_target_miss: bool = False,
    k6_baseline: dict[str, Any] | None = None,
    max_regression_pct: float = DEFAULT_MAX_REGRESSION_PCT,
    job_status: str | None = None,
) -> tuple[SuiteSummary, list[str]]:
    """Build Markdown lines and summary for k6 handleSummary JSON."""
    if k6_data is None:
        if job_status == "skipped":
            return (
                SuiteSummary("k6 Smoke Load Test", "SKIPPED", "Disabled or skipped"),
                ["_k6 smoke load test was skipped._"],
            )
        if job_status == "failure":
            return (
                SuiteSummary(
                    "k6 Smoke Load Test",
                    "FAIL",
                    "Job failed before writing summary JSON",
                ),
                ["_k6 smoke load test failed before producing summary JSON._"],
            )
        return (
            SuiteSummary("k6 Smoke Load Test", "MISSING", "No k6 summary JSON found"),
            ["_No k6 smoke summary results found._"],
        )

    metrics = k6_data.get("metrics") or {}
    if not isinstance(metrics, dict) or not metrics:
        return (
            SuiteSummary("k6 Smoke Load Test", "WARN", "No metrics in k6 JSON"),
            ["_k6 summary JSON contained no metrics._"],
        )

    http_failed = (metrics.get("http_req_failed") or {}).get("values") or {}
    checks = (metrics.get("checks") or {}).get("values") or {}
    dropped = (metrics.get("dropped_iterations") or {}).get("values") or {}
    http_dur = (metrics.get("http_req_duration") or {}).get("values") or {}
    iterations = (metrics.get("iterations") or {}).get("values") or {}

    error_rate = http_failed.get("rate")
    check_rate = checks.get("rate")
    dropped_count = int(dropped.get("count", 0) or 0)
    iter_count = int(iterations.get("count", 0) or 0)

    lines: list[str] = [
        (
            f"- **Iterations**: `{iter_count}` | **Dropped Iterations**: `{dropped_count}` | "
            f"**HTTP Error Rate**: `{_fmt_pct(error_rate)}` | "
            f"**Checks Pass Rate**: `{_fmt_pct(check_rate)}`"
        ),
        (
            f"- **HTTP Duration**: p50 `{_fmt_ms(http_dur.get('med'))} ms`, "
            f"p95 `{_fmt_ms(http_dur.get('p(95)'))} ms`, max `{_fmt_ms(http_dur.get('max'))} ms`"
        ),
        "",
        "| Metric | p50 / Rate | p95 | Threshold | Status |",
        "|---|---:|---:|---|---|",
    ]

    total_thresholds = 0
    failed_thresholds = 0
    advisory_misses = 0
    no_targets = 0
    regressions = 0
    baseline_metrics = (k6_baseline or {}).get("metrics") if k6_baseline else {}
    if not isinstance(baseline_metrics, dict):
        baseline_metrics = {}
    baseline_iterations = baseline_metrics.get("iterations")
    baseline_iteration_values = (
        baseline_iterations.get("values") if isinstance(baseline_iterations, dict) else None
    )
    baseline_iter_count = (
        baseline_iteration_values.get("count")
        if isinstance(baseline_iteration_values, dict)
        else None
    )

    for metric_name in sorted(metrics.keys()):
        metric = metrics[metric_name]
        if not isinstance(metric, dict):
            continue
        thresholds = metric.get("thresholds")
        values = metric.get("values") or {}
        metric_type = metric.get("type", "")
        if metric_type == "rate":
            col1 = _fmt_pct(values.get("rate"))
            col2 = "-"
        elif metric_type == "counter":
            col1 = str(values.get("count", "-"))
            col2 = "-"
        else:
            col1 = (
                f"{_fmt_ms(values.get('med'))} ms"
                if "med" in values
                else _fmt_ms(values.get("avg"))
            )
            col2 = f"{_fmt_ms(values.get('p(95)'))} ms" if "p(95)" in values else "-"

        if isinstance(thresholds, dict) and thresholds:
            for expr, result in thresholds.items():
                total_thresholds += 1
                ok = bool(result.get("ok")) if isinstance(result, dict) else bool(result)
                if not ok:
                    failed_thresholds += 1
                lines.append(
                    f"| `{metric_name}` | {col1} | {col2} | `{expr}` | {_badge('PASS' if ok else 'FAIL')} |"
                )
        elif metric_name.startswith("sdk_") and metric_name.endswith("_ms"):
            target_key = metric_name.removeprefix("sdk_").removesuffix("_ms")
            target_p95 = (targets.get(target_key) or {}).get("p95_ms")
            p95_val = values.get("p(95)")
            if target_p95 is not None and p95_val is not None:
                expr = f"p(95)<{target_p95:g} (advisory)"
                within = float(p95_val) <= float(target_p95)
                if not within:
                    baseline_metric = baseline_metrics.get(metric_name)
                    baseline_values = (
                        baseline_metric.get("values") if isinstance(baseline_metric, dict) else None
                    )
                    baseline_p95 = (
                        baseline_values.get("p(95)") if isinstance(baseline_values, dict) else None
                    )
                    if isinstance(baseline_p95, (int, float)) and float(baseline_p95) > float(
                        target_p95
                    ):
                        row_status = "BASELINE_MISS"
                    else:
                        advisory_misses += 1
                        # SDK latency targets are advisory for the smoke profile.
                        # The profile intentionally uses a very small sample, so a
                        # single slow request must not fail CI. Explicit k6
                        # thresholds and baseline deltas remain hard gates.
                        row_status = "MISS"
                else:
                    row_status = "PASS"
                lines.append(
                    f"| `{metric_name}` | {col1} | {col2} | `{expr}` | {_badge(row_status)} |"
                )
            else:
                no_targets += 1
                lines.append(f"| `{metric_name}` | {col1} | {col2} | - | {_badge('NO_TARGET')} |")

    for metric_name, metric in metrics.items():
        current_values = metric.get("values") if isinstance(metric, dict) else None
        baseline_metric = baseline_metrics.get(metric_name)
        baseline_values = (
            baseline_metric.get("values") if isinstance(baseline_metric, dict) else None
        )
        current_p95 = current_values.get("p(95)") if isinstance(current_values, dict) else None
        baseline_p95 = baseline_values.get("p(95)") if isinstance(baseline_values, dict) else None
        if not isinstance(current_p95, (int, float)) or not isinstance(baseline_p95, (int, float)):
            continue
        current_count = iter_count
        baseline_count = baseline_iter_count
        if (
            isinstance(current_count, (int, float))
            and isinstance(baseline_count, (int, float))
            and min(current_count, baseline_count) < MIN_K6_REGRESSION_SAMPLES
        ):
            continue
        delta_ms = float(current_p95) - float(baseline_p95)
        delta_pct = (delta_ms / float(baseline_p95) * 100.0) if baseline_p95 > 0 else 0.0
        if delta_pct > max_regression_pct and delta_ms >= 5.0:
            regressions += 1

    if total_thresholds == 0 and advisory_misses == 0 and no_targets == 0:
        lines.append("| _No thresholds configured_ | - | - | - | ➖ |")

    if (
        failed_thresholds > 0
        or regressions > 0
        or dropped_count > 0
        or (fail_on_target_miss and no_targets > 0)
        or job_status == "failure"
    ):
        reasons = []
        if failed_thresholds > 0:
            reasons.append(f"{failed_thresholds}/{total_thresholds} thresholds failed")
        if regressions > 0:
            reasons.append(f"{regressions} k6 metric(s) regressed (>{max_regression_pct:g}%)")
        if dropped_count > 0:
            reasons.append(f"{dropped_count} dropped iterations")
        if fail_on_target_miss and no_targets > 0:
            reasons.append(f"{no_targets} k6 metric(s) without a target")
        if not reasons:
            reasons.append("job failed")
        suite = SuiteSummary("k6 Smoke Load Test", "FAIL", ", ".join(reasons))
    elif advisory_misses > 0 or no_targets > 0:
        suite = SuiteSummary(
            "k6 Smoke Load Test",
            "WARN",
            f"{total_thresholds}/{total_thresholds} thresholds passed, {advisory_misses} latency target miss(es), {no_targets} missing target(s) (advisory)",
        )
    else:
        suite = SuiteSummary(
            "k6 Smoke Load Test",
            "PASS",
            f"{total_thresholds}/{total_thresholds} thresholds passed, {_fmt_pct(error_rate)} errors",
        )

    return suite, lines


def aggregate_performance_summary(
    *,
    python_json: Path | None = None,
    python_baseline_json: Path | None = None,
    db_json: Path | None = None,
    db_baseline_json: Path | None = None,
    k6_json: Path | None = None,
    k6_baseline_json: Path | None = None,
    nextjs_json: Path | None = None,
    targets_file: Path | None = None,
    max_regression_pct: float = DEFAULT_MAX_REGRESSION_PCT,
    fail_on_target_miss: bool = False,
    commit_sha: str = "",
    trigger: str = "",
    marker: str = DEFAULT_MARKER,
    python_status: str | None = None,
    db_status: str | None = None,
    k6_status: str | None = None,
) -> AggregatedReport:
    """Load available JSON outputs and render a unified Markdown report."""
    targets = _load_json(targets_file) or {}
    targets_clean = {k: v for k, v in targets.items() if isinstance(v, dict)}

    py_data = _load_json(python_json)
    py_base = _load_json(python_baseline_json)
    db_data = _load_json(db_json)
    db_baseline_data = _load_json(db_baseline_json)
    k6_data = _load_json(k6_json)
    k6_baseline_data = _load_json(k6_baseline_json)
    nextjs_data = _load_json(nextjs_json)

    py_suite, py_lines, py_has_baseline = _evaluate_python_suite(
        py_data,
        py_base,
        max_regression_pct=max_regression_pct,
        job_status=python_status,
    )
    db_suite, db_lines, db_has_baseline = _evaluate_db_suite(
        db_data,
        targets_clean,
        fail_on_target_miss=fail_on_target_miss,
        db_baseline=db_baseline_data,
        job_status=db_status,
    )
    k6_suite, k6_lines = _evaluate_k6_suite(
        k6_data,
        targets_clean,
        fail_on_target_miss=fail_on_target_miss,
        k6_baseline=k6_baseline_data,
        max_regression_pct=max_regression_pct,
        job_status=k6_status,
    )

    suites = [py_suite, db_suite, k6_suite]
    improvement_lines, improvement_has_baseline = _collect_improvements(
        python_data=py_data,
        python_baseline=py_base,
        db_data=db_data,
        k6_data=k6_data,
        k6_baseline=k6_baseline_data,
        nextjs_data=nextjs_data,
    )
    has_baseline = py_has_baseline or db_has_baseline or improvement_has_baseline
    has_failures = any(s.status == "FAIL" for s in suites)
    has_warnings = any(s.status == "WARN" for s in suites)
    has_missing = any(s.status in {"MISSING", "SKIPPED"} for s in suites)

    if has_failures:
        overall_status = "FAIL"
    elif has_warnings:
        overall_status = "WARN"
    elif has_missing:
        overall_status = "PARTIAL"
    else:
        overall_status = "PASS"

    short_sha = commit_sha[:7] if commit_sha else "local"
    baseline_label = "compared against `main`" if has_baseline else "no `main` baseline available"

    out: list[str] = [
        marker,
        f"## Performance CI Summary — {_badge(overall_status)}",
        "",
        f"- **Commit**: `{short_sha}` | **Trigger**: `{trigger or 'local'}` | **Baseline**: {baseline_label}",
        "",
        "| Suite | Status | Details |",
        "|---|---|---|",
    ]
    for suite in suites:
        out.append(f"| {suite.name} | {_badge(suite.status)} | {suite.details} |")

    out.extend(["", "### Improvements vs Available Baselines", ""])
    if improvement_lines:
        out.extend(improvement_lines)
    elif has_baseline:
        out.append("_No measured metrics improved against the available baselines in this run._")
    else:
        out.append("_No matching baselines were available for improvement comparisons._")

    out.extend(["", "### 1. Python Micro-Benchmarks", "", *py_lines])
    out.extend(["", "### 2. DB Query Plans & Budgets", "", *db_lines])
    out.extend(["", "### 3. k6 Smoke Load Test", "", *k6_lines])
    out.append("")

    return AggregatedReport(
        overall_status=overall_status,
        has_failures=has_failures,
        has_baseline=has_baseline,
        suites=suites,
        markdown="\n".join(out),
    )


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Render a unified CI Markdown summary from performance JSON artifacts."
    )
    parser.add_argument("--python-json", type=Path, default=None)
    parser.add_argument("--python-baseline-json", type=Path, default=None)
    parser.add_argument("--db-json", type=Path, default=None)
    parser.add_argument("--db-baseline-json", type=Path, default=None)
    parser.add_argument("--k6-json", type=Path, default=None)
    parser.add_argument("--k6-baseline-json", type=Path, default=None)
    parser.add_argument("--nextjs-json", type=Path, default=None)
    parser.add_argument(
        "--targets-file",
        type=Path,
        default=Path("performance/thresholds/targets.json"),
    )
    parser.add_argument("--max-regression-pct", type=float, default=DEFAULT_MAX_REGRESSION_PCT)
    parser.add_argument("--fail-on-target-miss", action="store_true")
    parser.add_argument("--commit-sha", default=os.environ.get("GITHUB_SHA", ""))
    parser.add_argument("--trigger", default=os.environ.get("GITHUB_EVENT_NAME", ""))
    parser.add_argument("--marker", default=DEFAULT_MARKER)
    parser.add_argument("--python-status", default=None)
    parser.add_argument("--db-status", default=None)
    parser.add_argument("--k6-status", default=None)
    parser.add_argument("--output-markdown", type=Path, default=None)
    parser.add_argument(
        "--github-step-summary",
        type=Path,
        default=Path(os.environ["GITHUB_STEP_SUMMARY"])
        if os.environ.get("GITHUB_STEP_SUMMARY")
        else None,
    )
    parser.add_argument(
        "--fail-on-error",
        action="store_true",
        help="Exit non-zero if any suite failed.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = _parse_args(argv)
    report = aggregate_performance_summary(
        python_json=args.python_json,
        python_baseline_json=args.python_baseline_json,
        db_json=args.db_json,
        db_baseline_json=args.db_baseline_json,
        k6_json=args.k6_json,
        k6_baseline_json=args.k6_baseline_json,
        nextjs_json=args.nextjs_json,
        targets_file=args.targets_file,
        max_regression_pct=args.max_regression_pct,
        fail_on_target_miss=args.fail_on_target_miss,
        commit_sha=args.commit_sha,
        trigger=args.trigger,
        marker=args.marker,
        python_status=args.python_status,
        db_status=args.db_status,
        k6_status=args.k6_status,
    )

    if args.output_markdown is not None:
        args.output_markdown.parent.mkdir(parents=True, exist_ok=True)
        args.output_markdown.write_text(report.markdown, encoding="utf-8")

    if args.github_step_summary is not None:
        args.github_step_summary.parent.mkdir(parents=True, exist_ok=True)
        with args.github_step_summary.open("a", encoding="utf-8") as fh:
            fh.write(report.markdown)
            if not report.markdown.endswith("\n"):
                fh.write("\n")

    sys.stdout.write(report.markdown)
    if args.fail_on_error and report.has_failures:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
