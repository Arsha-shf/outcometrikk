"""Python routine micro-benchmarks using pytest-benchmark.

Run explicitly via:
    pnpm nx run observe-perf:benchmark
Or save / compare baselines:
    ./performance/scripts/run-python-benchmarks.sh --save baseline
    ./performance/scripts/run-python-benchmarks.sh --compare baseline --fail-pct 20
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from academic.services.grade_import import compute_csv_checksum, escape_csv_formula
from access.ids import _uuid7_fallback, uuid7
from calc.kernel import EntryState, ScoreEntry, exempt_entry, grade_entry, weighted_mean
from outcometrik_perf import parse_explain_json, summarize


@pytest.mark.benchmark(group="scoring-kernel")
def test_bench_lo_scoring_cse321_cohort(benchmark):
    """Benchmark LO weighted_mean + canonical_json for 150 students x 6 LOs x 8 assessments."""
    students = range(150)
    los = range(6)
    assessments = [
        (f"A{i}", Decimal("12.5"), Decimal("75.5") + Decimal(i % 20), Decimal(100))
        for i in range(8)
    ]

    def run_cohort():
        total = 0
        for s in students:
            for lo in los:
                entries = [
                    exempt_entry(key, weight, "medical")
                    if (s + lo + idx) % 33 == 0
                    else grade_entry(key, weight, earned, possible)
                    for idx, (key, weight, earned, possible) in enumerate(assessments)
                ]
                res = weighted_mean(entries)
                if res.canonical_json():
                    total += 1
        return total

    count = benchmark(run_cohort)
    assert count == 150 * 6


@pytest.mark.benchmark(group="scoring-kernel")
def test_bench_program_po_rollup(benchmark):
    """Benchmark program-level PO rollup for 150 students x 10 POs x 12 courses."""
    course_entries = [
        ScoreEntry(
            key=f"C{i:02d}",
            weight=Decimal(10),
            state=EntryState.SCORED,
            value=Decimal(70) + Decimal(i % 25),
        )
        for i in range(12)
    ]

    def run_rollup():
        ok = 0
        for _ in range(150):
            for _ in range(10):
                res = weighted_mean(course_entries)
                if res.value is not None:
                    ok += 1
        return ok

    count = benchmark(run_rollup)
    assert count == 150 * 10


@pytest.mark.benchmark(group="csv-import")
def test_bench_csv_checksum_and_formula_escape(benchmark):
    """Benchmark SHA-256 checksum + formula neutralization across 5,000 CSV rows."""
    raw_csv = "\n".join(
        [
            "student_identifier,assessment,state,points_earned,reason",
            *[
                f"S{i:05d},Midterm 1,SCORED,{70 + (i % 30)},{'=cmd' if i % 25 == 0 else 'ok'}"
                for i in range(5000)
            ],
        ]
    )
    cells = [f"=SUM(A{i})" if i % 10 == 0 else f"student-{i}" for i in range(5000)]

    def run_csv_prep():
        digest = compute_csv_checksum(raw_csv)
        escaped = [escape_csv_formula(c) for c in cells]
        return digest, len(escaped)

    digest, count = benchmark(run_csv_prep)
    assert len(digest) == 64
    assert count == 5000


@pytest.mark.benchmark(group="perf-helpers")
def test_bench_perf_summarize_and_explain_parse(benchmark):
    """Benchmark latency summary statistics (10k samples) and Postgres JSON plan parsing."""
    samples = [float((i * 37) % 500) + 0.5 for i in range(10_000)]
    sample_plan = [
        {
            "Planning Time": 0.5,
            "Execution Time": 14.2,
            "Plan": {
                "Node Type": "Nested Loop",
                "Total Cost": 320.5,
                "Actual Rows": 200,
                "Shared Hit Blocks": 120,
                "Shared Read Blocks": 4,
                "Plans": [
                    {"Node Type": "Index Scan", "Relation Name": "academic_publication"},
                    {"Node Type": "Seq Scan", "Relation Name": "academic_outcomescore"},
                ],
            },
        }
    ]

    def run_helpers():
        summary = summarize(samples)
        plan = parse_explain_json(sample_plan)
        return summary["p95"], len(plan.seq_scans)

    p95, seq_count = benchmark(run_helpers)
    assert p95 > 0
    assert seq_count == 1


@pytest.mark.benchmark(group="uuid-pk-generation")
def test_bench_uuid4_generation_10k(benchmark):
    """Benchmark stdlib uuid.uuid4() generation for 10,000 primary keys."""

    def run_uuid4():
        return [uuid.uuid4() for _ in range(10_000)]

    ids = benchmark(run_uuid4)
    assert len(ids) == 10_000


@pytest.mark.benchmark(group="uuid-pk-generation")
def test_bench_uuid7_generation_10k(benchmark):
    """Benchmark monotonic RFC 9562 access.ids.uuid7() generation for 10,000 primary keys."""

    def run_uuid7():
        return [uuid7() for _ in range(10_000)]

    ids = benchmark(run_uuid7)
    assert len(ids) == 10_000
    assert ids[0] < ids[-1]


@pytest.mark.benchmark(group="uuid-pk-generation")
def test_bench_uuid7_fallback_generation_10k(benchmark):
    """Benchmark Python 3.13 fallback _uuid7_fallback() generation for 10,000 primary keys."""

    def run_uuid7_fallback():
        return [_uuid7_fallback() for _ in range(10_000)]

    ids = benchmark(run_uuid7_fallback)
    assert len(ids) == 10_000
    assert ids[0] < ids[-1]
