"""Unit tests for performance/scripts/render_ci_summary.py."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from render_ci_summary import (
    DEFAULT_MARKER,
    aggregate_performance_summary,
    main,
)


def _write_json(path: Path, payload: dict[str, Any]) -> Path:
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return path


def _sample_python_json(mean_s: float = 0.002) -> dict[str, Any]:
    return {
        "benchmarks": [
            {
                "name": "test_score_kernel",
                "stats": {
                    "mean": mean_s,
                    "median": mean_s * 0.95,
                    "min": mean_s * 0.8,
                    "max": mean_s * 1.4,
                },
            }
        ]
    }


def _sample_db_json(
    *,
    p95: float = 120.0,
    target_p95: float = 800.0,
    verdict_status: str = "PASS",
    with_comparison: bool = True,
    regressed: bool = False,
    delta_pct: float = 5.0,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "latency": [
            {
                "name": "gradebook_full",
                "p50": 80.0,
                "p95": p95,
                "p99": p95 + 10.0,
                "max": p95 + 20.0,
                "queries": 12,
                "n": 30,
            }
        ],
        "verdicts": [
            {
                "name": "gradebook_full",
                "p95_ms": p95,
                "target_p95_ms": target_p95,
                "queries": 12,
                "max_queries": 20,
                "status": verdict_status,
                "reason": "within budget" if verdict_status == "PASS" else "p95 exceeded",
            }
        ],
    }
    if with_comparison:
        payload["comparison"] = {
            "passed": not regressed,
            "verdicts": [],
            "comparisons": [
                {
                    "name": "gradebook_full",
                    "baseline_p95_ms": 114.0,
                    "current_p95_ms": p95,
                    "delta_pct": delta_pct,
                    "baseline_queries": 12,
                    "current_queries": 12,
                    "regressed": regressed,
                }
            ],
        }
    return payload


def _sample_k6_json(
    *,
    error_rate: float = 0.0,
    check_rate: float = 1.0,
    dropped: int = 0,
    threshold_ok: bool = True,
) -> dict[str, Any]:
    return {
        "metrics": {
            "iterations": {"type": "counter", "values": {"count": 2, "rate": 0.5}},
            "dropped_iterations": {
                "type": "counter",
                "values": {"count": dropped, "rate": 0},
            },
            "http_req_duration": {
                "type": "trend",
                "values": {"med": 45.0, "p(95)": 140.0, "max": 210.0},
            },
            "http_req_failed": {
                "type": "rate",
                "values": {"rate": error_rate},
                "thresholds": {"rate<0.01": {"ok": error_rate < 0.01}},
            },
            "checks": {
                "type": "rate",
                "values": {"rate": check_rate},
                "thresholds": {"rate>0.99": {"ok": check_rate > 0.99}},
            },
            "sdk_gradebook_full_ms": {
                "type": "trend",
                "values": {"med": 60.0, "p(95)": 180.0},
                "thresholds": {"p(95)<800": {"ok": threshold_ok}},
            },
        }
    }


def test_all_pass_with_baseline(tmp_path: Path) -> None:
    py_base = _write_json(tmp_path / "py-base.json", _sample_python_json(0.002))
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json(0.0021))
    db_curr = _write_json(tmp_path / "db.json", _sample_db_json())
    k6_curr = _write_json(tmp_path / "k6.json", _sample_k6_json())

    report = aggregate_performance_summary(
        python_json=py_curr,
        python_baseline_json=py_base,
        db_json=db_curr,
        k6_json=k6_curr,
        commit_sha="abcdef1234567890",
        trigger="pull_request",
    )

    assert report.overall_status == "PASS"
    assert not report.has_failures
    assert report.has_baseline
    assert report.markdown.startswith(DEFAULT_MARKER)
    assert "✅ PASS" in report.markdown
    assert "+5.0%" in report.markdown
    assert "12 / 20" in report.markdown
    assert "`sdk_gradebook_full_ms`" in report.markdown


def test_highlights_improvements_across_available_baselines(tmp_path: Path) -> None:
    python_baseline = _sample_python_json(0.002)
    python_current = _sample_python_json(0.001)
    db_current = _sample_db_json(p95=90.0, delta_pct=-20.0)
    k6_baseline = json.loads(json.dumps(_sample_k6_json()))
    k6_baseline["metrics"]["http_req_duration"]["values"]["p(95)"] = 300.0
    k6_baseline["metrics"]["sdk_gradebook_full_ms"]["values"]["p(95)"] = 240.0
    nextjs = {
        "comparison": {
            "baseline_bytes_matched_routes": 1_000_000,
            "current_bytes_matched_routes": 900_000,
            "delta_bytes": -100_000,
            "delta_percent": -10.0,
            "matched_routes": 2,
            "route_deltas": [
                {"route": "/student/reports", "delta_bytes": -80_000},
                {"route": "/coordinator/analytics", "delta_bytes": -20_000},
            ],
        }
    }

    report = aggregate_performance_summary(
        python_json=_write_json(tmp_path / "python-current.json", python_current),
        python_baseline_json=_write_json(tmp_path / "python-baseline.json", python_baseline),
        db_json=_write_json(tmp_path / "db-current.json", db_current),
        k6_json=_write_json(tmp_path / "k6-current.json", _sample_k6_json()),
        k6_baseline_json=_write_json(tmp_path / "k6-baseline.json", k6_baseline),
        nextjs_json=_write_json(tmp_path / "nextjs.json", nextjs),
    )

    assert "### Improvements vs Available Baselines" in report.markdown
    assert "**Python:** `test_score_kernel` mean improved" in report.markdown
    assert "**Database:** `gradebook_full` p95 improved" in report.markdown
    assert "**k6:** `http_req_duration` p95 improved" in report.markdown
    assert (
        "**Next.js:** Route-attributed client JavaScript decreased 100,000 bytes" in report.markdown
    )
    assert "`/student/reports` 80,000 bytes" in report.markdown


def test_missing_baseline_does_not_false_fail(tmp_path: Path) -> None:
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json(0.002))
    db_curr = _write_json(tmp_path / "db.json", _sample_db_json(with_comparison=False))
    k6_curr = _write_json(tmp_path / "k6.json", _sample_k6_json())

    report = aggregate_performance_summary(
        python_json=py_curr,
        python_baseline_json=tmp_path / "missing-base.json",
        db_json=db_curr,
        k6_json=k6_curr,
    )

    assert report.overall_status == "PASS"
    assert not report.has_failures
    assert not report.has_baseline
    assert "no `main` baseline available" in report.markdown
    assert "NO BASELINE" in report.markdown


def test_regression_and_threshold_failures(tmp_path: Path) -> None:
    py_base = _write_json(tmp_path / "py-base.json", _sample_python_json(0.002))
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json(0.003))  # +50%
    db_curr = _write_json(
        tmp_path / "db.json",
        _sample_db_json(p95=950.0, verdict_status="MISS", regressed=True, delta_pct=45.0),
    )
    k6_curr = _write_json(
        tmp_path / "k6.json",
        _sample_k6_json(error_rate=0.05, dropped=3, threshold_ok=False),
    )

    report = aggregate_performance_summary(
        python_json=py_curr,
        python_baseline_json=py_base,
        db_json=db_curr,
        k6_json=k6_curr,
        max_regression_pct=20.0,
    )

    assert report.overall_status == "FAIL"
    assert report.has_failures
    assert all(s.status == "FAIL" for s in report.suites)
    assert "❌ REGRESSION" in report.markdown
    assert "3 dropped iterations" in report.markdown
    assert "5.00%" in report.markdown


def test_partial_missing_k6_input(tmp_path: Path) -> None:
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json())
    db_curr = _write_json(tmp_path / "db.json", _sample_db_json(with_comparison=False))

    report = aggregate_performance_summary(
        python_json=py_curr,
        db_json=db_curr,
        k6_json=tmp_path / "nonexistent-k6.json",
        k6_status="skipped",
    )

    assert report.overall_status == "PARTIAL"
    assert not report.has_failures
    assert "⏭️ SKIPPED" in report.markdown
    assert "k6 smoke load test was skipped" in report.markdown


def test_advisory_vs_strict_target_miss(tmp_path: Path) -> None:
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json())
    db_curr = _write_json(
        tmp_path / "db.json",
        _sample_db_json(p95=950.0, verdict_status="MISS", with_comparison=False),
    )
    k6_curr = _write_json(tmp_path / "k6.json", _sample_k6_json())

    advisory = aggregate_performance_summary(
        python_json=py_curr,
        db_json=db_curr,
        k6_json=k6_curr,
        fail_on_target_miss=False,
    )
    assert advisory.overall_status == "WARN"
    assert not advisory.has_failures

    strict = aggregate_performance_summary(
        python_json=py_curr,
        db_json=db_curr,
        k6_json=k6_curr,
        fail_on_target_miss=True,
    )
    assert strict.overall_status == "FAIL"
    assert strict.has_failures


def test_strict_target_gate_ignores_miss_already_present_in_main_baseline(tmp_path: Path) -> None:
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json())
    db_curr = _write_json(
        tmp_path / "db-current.json",
        _sample_db_json(p95=950.0, verdict_status="MISS", with_comparison=False),
    )
    db_base = _write_json(
        tmp_path / "db-baseline.json",
        _sample_db_json(p95=900.0, verdict_status="MISS", with_comparison=False),
    )

    report = aggregate_performance_summary(
        python_json=py_curr,
        db_json=db_curr,
        db_baseline_json=db_base,
        k6_status="skipped",
        fail_on_target_miss=True,
    )

    assert report.overall_status == "PARTIAL"
    assert not report.has_failures
    assert "BASELINE MISS" in report.markdown


def test_strict_gate_rejects_missing_targets_and_k6_regressions(tmp_path: Path) -> None:
    py_curr = _write_json(tmp_path / "py-curr.json", _sample_python_json())
    db_curr = _write_json(tmp_path / "db.json", _sample_db_json(with_comparison=False))
    k6_baseline = _sample_k6_json()
    k6_current = _sample_k6_json()
    k6_baseline["metrics"]["iterations"]["values"]["count"] = 10
    k6_current["metrics"]["iterations"]["values"]["count"] = 10
    k6_current["metrics"]["sdk_gradebook_full_ms"]["values"]["p(95)"] = 240.0
    k6_current["metrics"]["sdk_unknown_ms"] = {
        "type": "trend",
        "values": {"med": 10.0, "p(95)": 20.0},
    }

    report = aggregate_performance_summary(
        python_json=py_curr,
        db_json=db_curr,
        k6_json=_write_json(tmp_path / "k6-current.json", k6_current),
        k6_baseline_json=_write_json(tmp_path / "k6-baseline.json", k6_baseline),
        fail_on_target_miss=True,
    )

    assert report.overall_status == "FAIL"
    assert "regressed" in report.markdown
    assert "without a target" in report.markdown


def test_k6_smoke_sample_does_not_create_latency_regression(tmp_path: Path) -> None:
    baseline = _sample_k6_json()
    current = _sample_k6_json()
    baseline["metrics"]["sdk_gradebook_full_ms"]["values"].update({"p(95)": 100.0, "count": 2})
    current["metrics"]["sdk_gradebook_full_ms"]["values"].update({"p(95)": 250.0, "count": 2})

    report = aggregate_performance_summary(
        k6_json=_write_json(tmp_path / "k6-current.json", current),
        k6_baseline_json=_write_json(tmp_path / "k6-baseline.json", baseline),
        fail_on_target_miss=True,
    )

    assert "regressed" not in report.markdown


def test_k6_advisory_latency_miss_does_not_fail_smoke_gate(tmp_path: Path) -> None:
    current = _sample_k6_json()
    current["metrics"]["sdk_gradebook_full_ms"]["values"]["p(95)"] = 900.0
    del current["metrics"]["sdk_gradebook_full_ms"]["thresholds"]
    targets = _write_json(tmp_path / "targets.json", {"gradebook_full": {"p95_ms": 800}})

    report = aggregate_performance_summary(
        python_json=_write_json(tmp_path / "python-current.json", _sample_python_json()),
        db_json=_write_json(tmp_path / "db-current.json", _sample_db_json(with_comparison=False)),
        k6_json=_write_json(tmp_path / "k6-current.json", current),
        targets_file=targets,
        fail_on_target_miss=True,
    )

    assert report.overall_status == "WARN"
    assert not report.has_failures
    assert "MISS" in report.markdown


def test_cli_writes_markdown_and_step_summary(tmp_path: Path) -> None:
    py_curr = _write_json(tmp_path / "py.json", _sample_python_json())
    db_curr = _write_json(tmp_path / "db.json", _sample_db_json(with_comparison=False))
    k6_curr = _write_json(tmp_path / "k6.json", _sample_k6_json())
    out_md = tmp_path / "ci-summary.md"
    step_summary = tmp_path / "step-summary.md"

    rc = main(
        [
            "--python-json",
            str(py_curr),
            "--db-json",
            str(db_curr),
            "--k6-json",
            str(k6_curr),
            "--output-markdown",
            str(out_md),
            "--github-step-summary",
            str(step_summary),
            "--fail-on-error",
        ]
    )

    assert rc == 0
    assert out_md.exists()
    assert step_summary.exists()
    assert DEFAULT_MARKER in out_md.read_text(encoding="utf-8")
    assert DEFAULT_MARKER in step_summary.read_text(encoding="utf-8")


def test_python_summary_normalizes_runner_cpu_variance(tmp_path: Path):
    """A uniformly slower CI VM (1.6x on stdlib uuid4) must not trigger false regressions."""
    baseline = {
        "benchmarks": [
            {"name": "test_bench_uuid4_generation_10k", "stats": {"mean": 0.008, "median": 0.008}},
            {"name": "test_bench_program_po_rollup", "stats": {"mean": 0.014, "median": 0.014}},
            {
                "name": "test_bench_perf_summarize_and_explain_parse",
                "stats": {"mean": 0.0036, "median": 0.0036},
            },
        ]
    }
    # Simulate a 1.6x slower runner where po_rollup is unchanged and summarize is 2x faster.
    current = {
        "benchmarks": [
            {
                "name": "test_bench_uuid4_generation_10k",
                "stats": {"mean": 0.0128, "median": 0.0128},
            },
            {"name": "test_bench_program_po_rollup", "stats": {"mean": 0.0224, "median": 0.0224}},
            {
                "name": "test_bench_perf_summarize_and_explain_parse",
                "stats": {"mean": 0.00288, "median": 0.00288},
            },
        ]
    }

    report = aggregate_performance_summary(
        python_json=_write_json(tmp_path / "py-current.json", current),
        python_baseline_json=_write_json(tmp_path / "py-baseline.json", baseline),
    )
    assert report.suites[0].status == "PASS"
    assert "CPU-normalized via `test_bench_uuid4_generation_10k`" in report.markdown
    assert "1.60×" in report.markdown
    assert "REGRESSION" not in report.markdown


def test_python_summary_still_catches_real_regression_after_cpu_normalization(tmp_path: Path):
    """A genuine +40% code regression must still fail even after CPU normalization."""
    baseline = {
        "benchmarks": [
            {"name": "test_bench_uuid4_generation_10k", "stats": {"mean": 0.008, "median": 0.008}},
            {"name": "test_bench_program_po_rollup", "stats": {"mean": 0.014, "median": 0.014}},
        ]
    }
    # Runner is 1.5x slower (uuid4: 0.012), but po_rollup is 2.1x slower (0.0294 -> +40% real regression).
    current = {
        "benchmarks": [
            {"name": "test_bench_uuid4_generation_10k", "stats": {"mean": 0.012, "median": 0.012}},
            {"name": "test_bench_program_po_rollup", "stats": {"mean": 0.0294, "median": 0.0294}},
        ]
    }

    report = aggregate_performance_summary(
        python_json=_write_json(tmp_path / "py-current.json", current),
        python_baseline_json=_write_json(tmp_path / "py-baseline.json", baseline),
    )
    assert report.overall_status == "FAIL"
    assert "REGRESSION" in report.markdown
