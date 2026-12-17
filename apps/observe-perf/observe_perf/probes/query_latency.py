"""Query latency (serial & concurrent) and EXPLAIN JSON plan probes."""

from __future__ import annotations

import json
import time
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from django.db import connection, connections
from django.test.utils import CaptureQueriesContext
from outcometrik_perf import parse_explain_json, summarize

from observe_perf.probes.base import RunConfig, elapsed_ms
from observe_perf.specs import QuerySpec
from observe_perf.telemetry import PgLockSampler


def bench_spec_serial(spec: QuerySpec, *, iterations: int, warmup: int) -> dict[str, Any]:
    """Measure single-threaded latency, query count, and warm-cache percentiles for one spec."""
    entry: dict[str, Any] = {
        "name": spec.name,
        "family": spec.family,
        "state": spec.state,
        "filters": spec.filters,
        "concurrency": 1,
        "cache": f"warm: {warmup} warmup calls; first_ms is the first call in this process",
    }
    try:
        connection.queries_log.clear()
        with CaptureQueriesContext(connection) as queries:
            t0 = time.perf_counter()
            spec.run()
            first = elapsed_ms(t0)
    except Exception as exc:  # noqa: BLE001 - harness records any spec failure and continues
        entry["error"] = f"{type(exc).__name__}: {exc}"
        return entry

    entry.update(queries=len(queries), first_ms=round(first, 2))
    for _ in range(warmup):
        spec.run()
    samples = []
    for _ in range(iterations):
        t0 = time.perf_counter()
        spec.run()
        samples.append(elapsed_ms(t0))
    entry.update(summarize(samples))
    return entry


def bench_spec_concurrent(spec: QuerySpec, *, workers: int, iterations: int) -> dict[str, Any]:
    """Measure multi-worker latency, throughput, and PG lock contention for one spec."""

    def worker() -> list[float]:
        out: list[float] = []
        try:
            for _ in range(iterations):
                t0 = time.perf_counter()
                spec.run()
                out.append(elapsed_ms(t0))
        finally:
            connections.close_all()
        return out

    sampler = PgLockSampler()
    sampler.start()
    t0 = time.perf_counter()
    try:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            samples = [
                s
                for future in [pool.submit(worker) for _ in range(workers)]
                for s in future.result()
            ]
    except Exception as exc:  # noqa: BLE001 - harness records any spec failure and continues
        sampler.stop()
        return {
            "name": spec.name,
            "state": spec.state,
            "filters": spec.filters,
            "concurrency": workers,
            "error": f"{type(exc).__name__}: {exc}",
        }

    wall = elapsed_ms(t0)
    stats = sampler.stop()
    return {
        "name": spec.name,
        "family": spec.family,
        "state": spec.state,
        "filters": spec.filters,
        "concurrency": workers,
        "throughput_per_s": round(len(samples) / (wall / 1000.0), 1),
        "max_waiting_locks": stats["max_waiting_locks"],
        "max_backends_seen": stats["max_backends_seen"],
        **summarize(samples),
    }


def capture_query_plan(spec: QuerySpec) -> dict[str, Any]:
    """Capture structured PostgreSQL EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) for a spec."""
    entry: dict[str, Any] = {"name": spec.name, "state": spec.state}
    if spec.plan is None:
        return entry
    try:
        raw_json = spec.plan().explain(format="json", analyze=True, buffers=True)
        parsed = parse_explain_json(json.loads(raw_json))
    except Exception as exc:  # noqa: BLE001 - harness records any plan failure and continues
        entry["error"] = f"{type(exc).__name__}: {exc}"
        return entry

    plan_dict = parsed.to_dict()
    plan_dict.pop("raw_plan", None)
    entry.update(plan_dict)
    return entry


class QueryLatencyProbe:
    """Probe executing serial and concurrent latency runs across all QuerySpecs."""

    section_key = "latency"

    def __init__(self, specs: Sequence[QuerySpec]) -> None:
        self._specs = list(specs)

    def run(self, ctx: Any, config: RunConfig) -> list[dict[str, Any]]:
        rows = [
            bench_spec_serial(spec, iterations=config.iterations, warmup=config.warmup)
            for spec in self._specs
        ]
        if config.concurrency > 1:
            for spec in self._specs:
                if spec.concurrent:
                    rows.append(
                        bench_spec_concurrent(
                            spec, workers=config.concurrency, iterations=config.iterations
                        )
                    )
        return rows


class QueryPlanProbe:
    """Probe capturing PostgreSQL EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) plans."""

    section_key = "plans"

    def __init__(self, specs: Sequence[QuerySpec]) -> None:
        self._specs = [spec for spec in specs if spec.plan is not None]

    def run(self, ctx: Any, config: RunConfig) -> list[dict[str, Any]]:
        return [capture_query_plan(spec) for spec in self._specs]
