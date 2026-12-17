"""Unit tests for BenchmarkSuiteRunner orchestration and Strategy probe composition."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from observe_perf.probes.base import RunConfig
from observe_perf.runner import BenchmarkSuiteRunner


class _FakeListProbe:
    def __init__(self, section_key: str, rows: list[dict[str, Any]]) -> None:
        self.section_key = section_key
        self._rows = rows

    def run(self, ctx: Any, config: RunConfig) -> list[dict[str, Any]]:
        return list(self._rows)


class _FakeDictProbe:
    def __init__(self, section_key: str, payload: dict[str, Any]) -> None:
        self.section_key = section_key
        self._payload = payload

    def run(self, ctx: Any, config: RunConfig) -> dict[str, Any]:
        return dict(self._payload)


def test_runner_composes_probes_merges_lists_and_writes_reports(tmp_path: Path):
    targets_path = tmp_path / "targets.json"
    targets_path.write_text(
        json.dumps({"q_fast": {"p95_ms": 50}, "q_stale": {"p95_ms": 100}}),
        encoding="utf-8",
    )

    baseline_path = tmp_path / "baseline.json"
    baseline_path.write_text(
        json.dumps(
            {
                "latency": [
                    {"name": "q_fast", "n": 20, "p50": 5.0, "p95": 10.0, "max": 12.0, "queries": 1},
                    {
                        "name": "q_stale",
                        "n": 20,
                        "p50": 15.0,
                        "p95": 20.0,
                        "max": 25.0,
                        "queries": 2,
                    },
                ]
            }
        ),
        encoding="utf-8",
    )

    hook_order: list[str] = []
    runner = BenchmarkSuiteRunner(
        probes=[
            _FakeListProbe(
                "latency",
                [{"name": "q_fast", "n": 20, "p50": 5.0, "p95": 11.0, "max": 13.0, "queries": 1}],
            ),
            _FakeDictProbe("scoring", {"iterations": 3}),
            _FakeListProbe(
                "latency",
                [{"name": "q_stale", "n": 20, "p50": 40.0, "p95": 60.0, "max": 70.0, "queries": 4}],
            ),
        ],
        metadata_provider=lambda: {"seed_version": "test"},
        before_hooks=[lambda res: hook_order.append("before")],
        after_hooks=[lambda res: hook_order.append("after")],
    )

    out_dir = tmp_path / "out"
    outcome = runner.execute(
        ctx=None,
        config=RunConfig(iterations=20),
        output_dir=out_dir,
        targets_file=targets_path,
        baseline_file=baseline_path,
        max_regression_pct=20.0,
    )

    assert hook_order == ["before", "after"]
    assert len(outcome.results["latency"]) == 2
    assert outcome.results["scoring"] == {"iterations": 3}
    assert all(v.status == "PASS" for v in outcome.verdicts)
    assert outcome.comparison is not None
    assert outcome.comparison.passed is False
    assert outcome.json_path.exists()
    assert outcome.markdown_path.exists()
    assert "REGRESSION" in outcome.markdown_path.read_text(encoding="utf-8")


def test_runner_raises_on_missing_baseline(tmp_path: Path):
    runner = BenchmarkSuiteRunner(
        probes=[],
        metadata_provider=dict,
    )
    with pytest.raises(FileNotFoundError):
        runner.execute(
            ctx=None,
            config=RunConfig(),
            output_dir=tmp_path / "out",
            baseline_file=tmp_path / "does-not-exist.json",
        )
