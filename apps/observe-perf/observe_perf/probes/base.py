"""Strategy interfaces and configuration for benchmark probes."""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(frozen=True)
class RunConfig:
    """Immutable runtime parameters for a benchmark suite execution."""

    iterations: int = 30
    warmup: int = 3
    concurrency: int = 8
    scoring_iterations: int = 5
    machine_note: str = ""


class BenchmarkProbe(Protocol):
    """Strategy interface implemented by every independent measurement probe."""

    section_key: str

    def run(self, ctx: Any, config: RunConfig) -> Any:
        """Execute this probe against the benchmark context and return serializable data."""
        ...


def elapsed_ms(started_at: float) -> float:
    """Return elapsed wall time in milliseconds since a perf_counter timestamp."""
    return (time.perf_counter() - started_at) * 1000.0
