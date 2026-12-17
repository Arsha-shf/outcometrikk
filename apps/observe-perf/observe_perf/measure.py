"""CLI entrypoint for PostgreSQL query-plan, storage, and service-level benchmarks.

Run after `python -m observe_perf.seed --publish` on a dedicated benchmark database.
"""

from __future__ import annotations

import sys
import time
from pathlib import Path
from typing import Any

from observe_perf.bootstrap import setup_django

setup_django()

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection
from outcometrik_perf import collect_pg_stat_statements, reset_pg_stat_statements

from observe_perf.context import load_benchmark_context
from observe_perf.probes import (
    ContentionProbe,
    CsvImportProbe,
    QueryLatencyProbe,
    QueryPlanProbe,
    RunConfig,
    ScoringProbe,
)
from observe_perf.runner import BenchmarkSuiteRunner
from observe_perf.specs import build_query_specs, build_stale_publication_spec
from observe_perf.telemetry import (
    capture_db_stats,
    collect_environment_metadata,
    collect_model_table_stats,
    collect_payload_sizes,
    diff_db_stats,
)


class _PayloadProbe:
    """Thin probe adapter for published evidence/manifest payload sizes."""

    section_key = "payload"

    def run(self, ctx: Any, config: RunConfig) -> dict[str, Any]:
        return collect_payload_sizes(ctx)


class Command(BaseCommand):
    help = "Measure query plans, latency, storage, scoring, and import throughput."

    def add_arguments(self, parser) -> None:
        repo_root = settings.BASE_DIR.parent.parent
        parser.add_argument("--iterations", type=int, default=30)
        parser.add_argument("--warmup", type=int, default=3)
        parser.add_argument("--concurrency", type=int, default=8)
        parser.add_argument("--scoring-iterations", type=int, default=5)
        parser.add_argument("--machine-note", default="", help="Machine/PG deployment description")
        parser.add_argument(
            "--targets-file",
            default=str(repo_root / "performance" / "thresholds" / "targets.json"),
        )
        parser.add_argument(
            "--output-dir",
            default=str(repo_root / "performance" / "results"),
        )
        parser.add_argument(
            "--baseline",
            default="",
            help="Optional path to a baseline results JSON file for regression comparison",
        )
        parser.add_argument("--max-regression-pct", type=float, default=20.0)
        parser.add_argument(
            "--fail-on-regression",
            action="store_true",
            help="Exit non-zero if baseline comparison detects a regression",
        )
        parser.add_argument(
            "--fail-on-target-miss",
            action="store_true",
            help="Exit non-zero if any workload misses its configured target",
        )

    def handle(self, *args: Any, **opts: Any) -> None:
        if connection.vendor != "postgresql":
            raise CommandError("PostgreSQL benchmark measurements require a PostgreSQL database.")
        from reports.services import ReportExportService

        out_dir = Path(opts["output_dir"])
        config = RunConfig(
            iterations=opts["iterations"],
            warmup=opts["warmup"],
            concurrency=opts["concurrency"],
            scoring_iterations=opts["scoring_iterations"],
            machine_note=opts["machine_note"],
        )
        ctx = load_benchmark_context()
        specs = build_query_specs(ctx, ReportExportService)
        stale_spec = build_stale_publication_spec(ctx)

        with connection.cursor() as cur:
            pg_stat_reset = reset_pg_stat_statements(cur)
        db_before = capture_db_stats()

        def record_before(results: dict[str, Any]) -> None:
            results["tables_before"] = collect_model_table_stats()

        def record_after(results: dict[str, Any]) -> None:
            time.sleep(1.5)  # allow pg_stat_database counters to flush
            db_after = capture_db_stats()
            if isinstance(results.get("contention"), dict):
                results["contention"].update(diff_db_stats(db_before, db_after))
            results["tables_after"] = collect_model_table_stats()
            if pg_stat_reset:
                with connection.cursor() as cur:
                    results["pg_stat_statements"] = [
                        s.to_dict() for s in collect_pg_stat_statements(cur, limit=20)
                    ]

        runner = BenchmarkSuiteRunner(
            probes=[
                QueryLatencyProbe(specs),
                QueryPlanProbe(specs),
                _PayloadProbe(),
                ScoringProbe(),
                QueryLatencyProbe([stale_spec]),
                CsvImportProbe(),
                ContentionProbe(),
            ],
            metadata_provider=lambda: collect_environment_metadata(
                out_dir=out_dir,
                machine_note=config.machine_note,
                iterations=config.iterations,
                warmup=config.warmup,
                concurrency=config.concurrency,
            ),
            before_hooks=[record_before],
            after_hooks=[record_after],
        )

        self.stdout.write(f"Measuring {len(specs)} query families...")
        try:
            outcome = runner.execute(
                ctx=ctx,
                config=config,
                output_dir=out_dir,
                targets_file=Path(opts["targets_file"]) if opts["targets_file"] else None,
                baseline_file=Path(opts["baseline"]) if opts["baseline"] else None,
                max_regression_pct=opts["max_regression_pct"],
            )
        except FileNotFoundError as exc:
            raise CommandError(str(exc)) from exc

        self.stdout.write(
            self.style.SUCCESS(f"Wrote {outcome.json_path} and {outcome.markdown_path}")
        )

        if opts["fail_on_target_miss"] and any(
            v.status in {"MISS", "ERROR"} for v in outcome.verdicts
        ):
            misses = [
                f"{v.name}: {v.reason}" for v in outcome.verdicts if v.status in {"MISS", "ERROR"}
            ]
            raise CommandError("Performance target miss: " + "; ".join(misses))

        if opts["fail_on_regression"] and outcome.comparison and not outcome.comparison.passed:
            regressed = [c.name for c in outcome.comparison.comparisons if c.regressed]
            raise CommandError("Performance regression detected in: " + ", ".join(regressed))


def main(argv: list[str] | None = None) -> None:
    args = sys.argv[1:] if argv is None else argv
    Command().run_from_argv(["observe-perf-measure", "measure", *args])


if __name__ == "__main__":
    main()
