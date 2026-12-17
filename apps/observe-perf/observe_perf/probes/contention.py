"""Concurrent calculation lock-contention probe."""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from django.db import connections
from outcometrik_perf import summarize

from observe_perf.context import BenchmarkContext
from observe_perf.probes.base import RunConfig, elapsed_ms
from observe_perf.telemetry import PgLockSampler


class ContentionProbe:
    """Measure lock waits and latency under concurrent offering calculation runs."""

    section_key = "contention"

    def run(self, ctx: BenchmarkContext, config: RunConfig) -> dict[str, Any]:
        workers = config.concurrency
        calc = ctx.calculation_service
        latest = ctx.latest_offering
        coord = ctx.coordinator

        def call() -> float:
            try:
                t0 = time.perf_counter()
                calc.run_offering(offering=latest, actor=coord)
                return elapsed_ms(t0)
            finally:
                connections.close_all()

        sampler = PgLockSampler()
        sampler.start()
        t0 = time.perf_counter()
        with ThreadPoolExecutor(max_workers=workers) as pool:
            samples = [
                future.result() for future in [pool.submit(call) for _ in range(workers * 3)]
            ]
        wall = elapsed_ms(t0)
        out: dict[str, Any] = {
            "scenario": f"{workers} workers x3 calls of run_offering, same offering, unchanged inputs",
            "wall_ms": round(wall, 1),
            "latency_ms": summarize(samples),
        }
        out.update(sampler.stop())
        return out
