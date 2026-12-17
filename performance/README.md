# Outcometrik Performance Engineering Workspace

Reproducible benchmarking, query-plan analysis, and regression detection tooling.

> **Policy:** Raw benchmark outputs live in `performance/results/` and are **gitignored**.
> Never commit raw result dumps to `docs/`. Publish measured before/after summaries in
> `perf(<module>): ...` pull requests (and via the CI performance workflow).

## 1. Python Routine Micro-Benchmarks (`pytest-benchmark`)

Benchmarks pure hot-path Python routines (Decimal scoring kernel, CSV sanitization/checksums,
statistics and plan parsing) without database overhead:

```bash
# Run all Python micro-benchmarks
pnpm nx run observe-perf:benchmark

# Save a named baseline (stored in performance/results/.benchmarks/)
./performance/scripts/run-python-benchmarks.sh --save baseline

# Compare current branch against baseline and fail on >20% mean regression
./performance/scripts/run-python-benchmarks.sh --compare baseline --fail-pct 20
```

## 2. PostgreSQL Query-Plan, Storage & Service Benchmarks

Seeds a deterministic CSE321-scale dataset into a **dedicated, empty** PostgreSQL database
(refuses to run against the dev database `outcometrik`), captures `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`,
exact row counts, heap/TOAST/index sizes, `pg_stat_statements` (when enabled), scoring duration
with evidence persistence, CSV import throughput, and lock contention:

```bash
# 1. Create a dedicated benchmark database once
createdb -h localhost -U outcometrik outcometrik_perf

# 2. Seed + run measurements (writes JSON + Markdown to performance/results/)
POSTGRES_DB=outcometrik_perf ./performance/scripts/run-db-benchmark.sh \
  --machine-note "local dev / PG 16"

# 3. Compare against a saved baseline and gate on regressions
POSTGRES_DB=outcometrik_perf ./performance/scripts/run-db-benchmark.sh \
  --baseline performance/results/baseline-db.json \
  --fail-on-regression
```

## 3. Threshold Configuration

Provisional budgets live in `performance/thresholds/targets.json`. Pass `--fail-on-target-miss`
to `perf_measure` to enforce them in local runs or CI.

## Directory Layout

- `apps/observe-perf/` (`observe-perf`): standalone performance observation & benchmarking Nx app depending on `apps/api` and `libs/generics/perf` (`observe_perf.seed`, `observe_perf.measure`, `observe_perf.test_benchmarks`).
- `libs/generics/perf/` (`outcometrik-perf`): shared Python library for stats, Postgres JSON `EXPLAIN`,
  table/index/TOAST storage, `pg_stat_statements`, threshold evaluation, baseline diffing, and Markdown rendering.
- `performance/thresholds/targets.json`: provisional latency (`p95_ms`) and query-count (`max_queries`) budgets.
- `performance/scripts/`: reproducible local & CI runner scripts.
- `performance/results/`: gitignored output directory for JSON/Markdown reports and `pytest-benchmark` baselines.
