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
