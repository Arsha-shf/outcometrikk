"""Pluggable benchmark probes (Strategy pattern)."""

from observe_perf.probes.base import BenchmarkProbe, RunConfig, elapsed_ms
from observe_perf.probes.contention import ContentionProbe
from observe_perf.probes.csv_import import CsvImportProbe
from observe_perf.probes.query_latency import (
    QueryLatencyProbe,
    QueryPlanProbe,
    bench_spec_concurrent,
    bench_spec_serial,
    capture_query_plan,
)
from observe_perf.probes.scoring import ScoringProbe

__all__ = [
    "BenchmarkProbe",
    "ContentionProbe",
    "CsvImportProbe",
    "QueryLatencyProbe",
    "QueryPlanProbe",
    "RunConfig",
    "ScoringProbe",
    "bench_spec_concurrent",
    "bench_spec_serial",
    "capture_query_plan",
    "elapsed_ms",
]
