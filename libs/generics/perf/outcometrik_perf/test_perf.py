"""Unit tests for outcometrik_perf helpers."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from outcometrik_perf import (
    compare_runs,
    evaluate_targets,
    fmt_bytes,
    load_targets,
    parse_explain_json,
    percentile,
    render_markdown,
    summarize,
    verdict,
)


def test_percentile_and_summarize():
    samples = [float(i) for i in range(1, 21)]
    assert percentile(samples, 50) == 10.0
    assert percentile(samples, 95) == 19.0
    assert percentile(samples, 100) == 20.0

    summary = summarize(samples)
    assert summary["n"] == 20
    assert summary["min"] == 1.0
    assert summary["p50"] == 10.0
    assert summary["p95"] == 19.0
    assert summary["p99"] == 20.0
    assert summary["max"] == 20.0
    assert summary["p95_reliable"] is True
    assert summary["stdev"] > 0
    assert summary["iqr"] == 10.0

    with pytest.raises(ValueError):
        percentile([], 50)
    with pytest.raises(ValueError):
        percentile([1.0], 0)


def test_summarize_sorts_samples_at_most_once(monkeypatch):
    """Performance guard: summarize() must sort once (O(n log n)), not per percentile."""
    from outcometrik_perf import stats as stats_module

    real_sorted = sorted
    sort_calls = 0

    def counting_sorted(*args, **kwargs):
        nonlocal sort_calls
        sort_calls += 1
        return real_sorted(*args, **kwargs)

    monkeypatch.setattr(stats_module, "sorted", counting_sorted, raising=False)
    samples = [float((i * 37) % 500) for i in range(200)]
    summary = summarize(samples)
    assert summary["n"] == 200
    assert sort_calls == 1, f"Expected exactly 1 sort in summarize(), got {sort_calls}"


def test_fmt_bytes_and_verdict():
    assert fmt_bytes(None) == "-"
    assert fmt_bytes(512) == "512 B"
    assert fmt_bytes(2048) == "2.0 KiB"
    assert fmt_bytes(5 * 1024 * 1024) == "5.0 MiB"

    assert verdict(50.0, 100.0) == "PASS"
    assert "MISS" in verdict(150.0, 100.0)
    assert verdict(50.0, None) == "no target recorded"
    assert verdict(None, 100.0) == "not measured"


def test_parse_explain_json_walks_nested_nodes():
    raw = [
        {
            "Planning Time": 0.412,
            "Execution Time": 12.875,
            "Plan": {
                "Node Type": "Hash Join",
                "Total Cost": 450.25,
                "Actual Rows": 150,
                "Shared Hit Blocks": 42,
                "Shared Read Blocks": 3,
                "Shared Dirtied Blocks": 0,
                "Shared Written Blocks": 0,
                "Temp Read Blocks": 0,
                "Temp Written Blocks": 0,
                "Plans": [
                    {
                        "Node Type": "Seq Scan",
                        "Relation Name": "academic_grade",
                    },
                    {
                        "Node Type": "Index Scan",
                        "Relation Name": "academic_enrollment",
                    },
                ],
            },
        }
    ]
    parsed = parse_explain_json(raw)
    assert parsed.planning_ms == 0.412
    assert parsed.execution_ms == 12.875
    assert parsed.total_cost == 450.25
    assert parsed.actual_rows == 150
    assert parsed.shared_hit == 42
    assert parsed.shared_read == 3
    assert parsed.seq_scans == ["academic_grade"]
    assert parsed.index_scans == ["academic_enrollment"]


def test_evaluate_targets_and_compare_runs(tmp_path: Path):
    targets_file = tmp_path / "targets.json"
    targets_file.write_text(
        json.dumps(
            {
                "fast_query": {"p95_ms": 100, "max_queries": 5},
                "slow_query": {"p95_ms": 50, "max_queries": 2},
                "untargeted": {"p95_ms": None},
            }
        ),
        encoding="utf-8",
    )
    targets = load_targets(targets_file)

    baseline = {
        "meta": {"seed_version": "perf-cse321-v1"},
        "latency": [
            {
                "name": "fast_query",
                "n": 20,
                "p50": 10.0,
                "p95": 20.0,
                "p99": 25.0,
                "max": 26.0,
                "queries": 3,
            },
            {
                "name": "slow_query",
                "n": 20,
                "p50": 30.0,
                "p95": 40.0,
                "p99": 45.0,
                "max": 48.0,
                "queries": 2,
            },
            {
                "name": "untargeted",
                "n": 20,
                "p50": 5.0,
                "p95": 8.0,
                "p99": 9.0,
                "max": 10.0,
                "queries": 1,
            },
        ],
    }
    current = {
        "meta": {"seed_version": "perf-cse321-v1"},
        "latency": [
            {
                "name": "fast_query",
                "n": 20,
                "p50": 11.0,
                "p95": 22.0,
                "p99": 26.0,
                "max": 28.0,
                "queries": 3,
            },
            {
                "name": "slow_query",
                "n": 20,
                "p50": 55.0,
                "p95": 80.0,
                "p99": 90.0,
                "max": 95.0,
                "queries": 4,
            },
            {
                "name": "untargeted",
                "n": 20,
                "p50": 5.0,
                "p95": 8.0,
                "p99": 9.0,
                "max": 10.0,
                "queries": 1,
            },
        ],
    }

    verdicts = {v.name: v for v in evaluate_targets(current, targets)}
    assert verdicts["fast_query"].status == "PASS"
    assert verdicts["slow_query"].status == "MISS"
    assert "p95" in verdicts["slow_query"].reason
    assert "queries" in verdicts["slow_query"].reason
    assert verdicts["untargeted"].status == "NO_TARGET"

    comparison = compare_runs(baseline, current, max_regression_pct=20.0, min_delta_ms=5.0)
    assert comparison.passed is False
    comp_map = {c.name: c for c in comparison.comparisons}
    assert comp_map["fast_query"].regressed is False
    assert comp_map["slow_query"].regressed is True
    assert comp_map["slow_query"].delta_pct == 100.0

    md = render_markdown(current, targets, comparison=comparison)
    assert "# Outcometrik Performance Benchmark Summary" in md
    assert "## Baseline Regression Comparison" in md
    assert "REGRESSION" in md


def test_compare_runs_suppresses_unreliable_p95_regressions():
    baseline = {
        "latency": [
            {
                "name": "small_sample",
                "n": 10,
                "p50": 10.0,
                "p95": 20.0,
                "p99": 20.0,
                "max": 20.0,
                "p95_reliable": False,
                "queries": 1,
            }
        ]
    }
    current = {
        "latency": [
            {
                "name": "small_sample",
                "n": 10,
                "p50": 10.0,
                "p95": 100.0,
                "p99": 100.0,
                "max": 100.0,
                "p95_reliable": False,
                "queries": 1,
            }
        ]
    }

    comparison = compare_runs(baseline, current)

    assert comparison.passed is True
    assert comparison.comparisons[0].delta_pct == 400.0
    assert comparison.comparisons[0].latency_regression_eligible is False
    assert comparison.comparisons[0].regressed is False
    assert "p95 n<20; not gated" in render_markdown(current, {}, comparison=comparison)


def test_compare_runs_does_not_block_when_current_latency_is_within_budget():
    baseline = {
        "latency": [{"name": "stable_query", "n": 80, "p50": 20.0, "p95": 50.0, "queries": 1}]
    }
    current = {
        "latency": [{"name": "stable_query", "n": 80, "p50": 30.0, "p95": 100.0, "queries": 1}]
    }

    comparison = compare_runs(
        baseline,
        current,
        targets={"stable_query": {"p95_ms": 150}},
    )

    assert comparison.passed is True
    assert comparison.comparisons[0].regressed is False


def test_compare_runs_does_not_gate_latency_from_an_already_over_budget_baseline():
    baseline = {
        "latency": [{"name": "known_slow_query", "n": 80, "p50": 700.0, "p95": 900.0, "queries": 1}]
    }
    current = {
        "latency": [
            {"name": "known_slow_query", "n": 80, "p50": 800.0, "p95": 1200.0, "queries": 1}
        ]
    }

    comparison = compare_runs(
        baseline,
        current,
        targets={"known_slow_query": {"p95_ms": 800}},
    )

    assert comparison.passed is True
    assert comparison.comparisons[0].regressed is False


def test_compare_runs_keeps_serial_and_concurrent_rows_separate():
    baseline = {
        "latency": [
            {"name": "workload", "concurrency": 1, "n": 20, "p95": 10.0},
            {"name": "workload", "concurrency": 8, "n": 20, "p95": 100.0},
        ]
    }
    current = {
        "latency": [
            {"name": "workload", "concurrency": 1, "n": 20, "p95": 11.0},
            {"name": "workload", "concurrency": 8, "n": 20, "p95": 130.0},
        ]
    }

    comparison = compare_runs(baseline, current)

    assert [(c.name, c.concurrency, c.delta_pct) for c in comparison.comparisons] == [
        ("workload", 1, 10.0),
        ("workload", 8, 30.0),
    ]
    assert comparison.comparisons[0].regressed is False
    assert comparison.comparisons[1].regressed is True
