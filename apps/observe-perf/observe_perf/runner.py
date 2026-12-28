"""Benchmark suite orchestrator (Facade + Dependency Inversion over BenchmarkProbe strategies)."""

from __future__ import annotations

import json
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from outcometrik_perf import (
    RegressionReport,
    TargetVerdict,
    compare_runs,
    evaluate_targets,
    load_targets,
    render_markdown,
)

from observe_perf.probes.base import BenchmarkProbe, RunConfig


@dataclass(frozen=True)
class SuiteOutcome:
    """Structured result returned by BenchmarkSuiteRunner."""

    results: dict[str, Any]
    verdicts: list[TargetVerdict]
    comparison: RegressionReport | None
    json_path: Path
    markdown_path: Path


class BenchmarkSuiteRunner:
    """Orchestrates pluggable benchmark probes, target verdicts, baseline diffing, and reporting."""

    def __init__(
        self,
        *,
        probes: Sequence[BenchmarkProbe],
        metadata_provider: Callable[[], dict[str, Any]],
        before_hooks: Sequence[Callable[[dict[str, Any]], None]] = (),
        after_hooks: Sequence[Callable[[dict[str, Any]], None]] = (),
    ) -> None:
        self._probes = list(probes)
        self._metadata_provider = metadata_provider
        self._before_hooks = list(before_hooks)
        self._after_hooks = list(after_hooks)

    def execute(
        self,
        *,
        ctx: Any,
        config: RunConfig,
        output_dir: Path,
        targets_file: Path | None = None,
        baseline_file: Path | None = None,
        max_regression_pct: float = 20.0,
        stem: str = "db-benchmark-results",
    ) -> SuiteOutcome:
        """Run all probes, evaluate budgets/regressions, and write JSON + Markdown artifacts."""
        output_dir.mkdir(parents=True, exist_ok=True)
        targets = load_targets(targets_file) if targets_file else {}

        results: dict[str, Any] = {"meta": self._metadata_provider()}
        for hook in self._before_hooks:
            hook(results)

        for probe in self._probes:
            value = probe.run(ctx, config)
            existing = results.get(probe.section_key)
            if isinstance(existing, list) and isinstance(value, list):
                existing.extend(value)
            else:
                results[probe.section_key] = value

        for hook in self._after_hooks:
            hook(results)

        comparison = self._compare_baseline(results, baseline_file, max_regression_pct, targets)
        if comparison is not None:
            results["comparison"] = comparison.to_dict()

        verdicts = evaluate_targets(results, targets)
        results["verdicts"] = [v.to_dict() for v in verdicts]

        json_path = output_dir / f"{stem}.json"
        markdown_path = output_dir / f"{stem}.md"
        json_path.write_text(json.dumps(results, indent=2, default=str), encoding="utf-8")
        markdown_path.write_text(
            render_markdown(results, targets, comparison=comparison), encoding="utf-8"
        )
        return SuiteOutcome(
            results=results,
            verdicts=verdicts,
            comparison=comparison,
            json_path=json_path,
            markdown_path=markdown_path,
        )

    @staticmethod
    def _compare_baseline(
        results: dict[str, Any],
        baseline_file: Path | None,
        max_regression_pct: float,
        targets: dict[str, dict[str, Any]],
    ) -> RegressionReport | None:
        if baseline_file is None:
            return None
        if not baseline_file.exists():
            raise FileNotFoundError(f"Baseline file not found: {baseline_file}")
        baseline_data = json.loads(baseline_file.read_text(encoding="utf-8"))
        return compare_runs(
            baseline_data,
            results,
            max_regression_pct=max_regression_pct,
            targets=targets,
        )
