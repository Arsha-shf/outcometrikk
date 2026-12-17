"""Scoring recalculation probe with phase-level timing and evidence payload sizing."""

from __future__ import annotations

import time
from decimal import Decimal
from typing import Any
from unittest import mock

from academic.models import Grade
from academic.services import calculations as calc_module
from academic.services.calculations import CalculationService
from django.db import connection
from django.test.utils import CaptureQueriesContext
from outcometrik_perf import summarize

from observe_perf.context import BenchmarkContext
from observe_perf.probes.base import RunConfig, elapsed_ms
from observe_perf.telemetry import capture_run_payload


class ScoringProbe:
    """Measure real offering recalculations including manifest capture, compute, and persistence."""

    section_key = "scoring"

    def run(self, ctx: BenchmarkContext, config: RunConfig) -> dict[str, Any]:
        calc = ctx.calculation_service
        latest = ctx.latest_offering
        coord = ctx.coordinator

        rows = list(
            Grade.objects.filter(offering=latest, state=Grade.State.SCORED)
            .order_by("id")
            .values_list("pk", "points_earned")[: config.scoring_iterations]
        )
        timings: dict[str, list[float]] = {"manifest": [], "compute": []}
        real_manifest = CalculationService.build_manifest_and_hash
        real_compute = calc_module._compute_from_manifest

        def timed_manifest(service_self: Any, *args: Any, **kwargs: Any) -> Any:
            t0 = time.perf_counter()
            try:
                return real_manifest(service_self, *args, **kwargs)
            finally:
                timings["manifest"].append(elapsed_ms(t0))

        def timed_compute(manifest: Any) -> Any:
            t0 = time.perf_counter()
            try:
                return real_compute(manifest)
            finally:
                timings["compute"].append(elapsed_ms(t0))

        totals: list[float] = []
        persist: list[float] = []
        created_flags: list[bool] = []
        query_counts: list[int] = []
        last_run = None
        last_manifest_ms = 0.0
        last_compute_ms = 0.0

        with (
            mock.patch.object(CalculationService, "build_manifest_and_hash", timed_manifest),
            mock.patch.object(calc_module, "_compute_from_manifest", timed_compute),
        ):
            for pk, old in rows:
                Grade.objects.filter(pk=pk).update(points_earned=old - Decimal("0.01"))
                timings["manifest"].clear()
                timings["compute"].clear()
                connection.queries_log.clear()
                with CaptureQueriesContext(connection) as queries:
                    t0 = time.perf_counter()
                    run, created = calc.run_offering(offering=latest, actor=coord)
                    total = elapsed_ms(t0)
                totals.append(total)
                created_flags.append(created)
                query_counts.append(len(queries))
                last_manifest_ms = sum(timings["manifest"])
                last_compute_ms = sum(timings["compute"])
                persist.append(max(total - last_manifest_ms - last_compute_ms, 0.0))
                last_run = run

        if not totals:
            return {"error": "no scored grades to mutate"}

        info: dict[str, Any] = {
            "offering": f"CSE321-01 {latest.term}",
            "iterations": len(totals),
            "real_recalculations": sum(created_flags),
            "total_ms": summarize(totals),
            "manifest_capture_ms (last iter)": round(last_manifest_ms, 2),
            "compute_ms (last iter)": round(last_compute_ms, 2),
            "persist_and_run_insert_ms (derived: total - manifest - compute)": summarize(persist),
            "queries_per_run": summarize([float(q) for q in query_counts])["p50"],
            "note": "Grades changed via queryset update (no version bump/history): benchmark DB only.",
        }
        if last_run is not None:
            info.update(capture_run_payload(last_run))
        return info
