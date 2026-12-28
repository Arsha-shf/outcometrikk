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

## 3. SDK-Backed Grafana k6 Load Testing & Stage 1 Observability

TypeScript k6 scenarios live in `performance/k6/` and call Outcometrik's real `@outcometrik/access`,
`@outcometrik/academic`, and `@outcometrik/reports` API SDKs via a `k6/http` transport adapter
installed on `@outcometrik/api` (`setTransport`). No endpoint URLs are duplicated in scenarios,
and latency budgets are wired directly from `performance/thresholds/targets.json`.

### Prerequisites

Export non-empty credentials in your shell (or `.env`, gitignored) before booting the isolated
load stack:

```bash
export DJANGO_SECRET_KEY="$(openssl rand -hex 32)"
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
export PERF_USER_PASSWORD="$(openssl rand -hex 16)"
export GRAFANA_ADMIN_PASSWORD="$(openssl rand -hex 16)"
```

### Running Scenarios

```bash
# 1. Smoke test (boots Gunicorn + isolated db-perf + Prometheus/Grafana, seeds outcometrik_perf)
./performance/scripts/run-k6-load.sh --scenario smoke --seed --with-observability

# 2. Sustained load test (reuses seeded db-perf)
./performance/scripts/run-k6-load.sh --scenario load --with-observability

# 3. Stress test (stepped VU ramp to find saturation / knee-of-curve)
./performance/scripts/run-k6-load.sh --scenario stress --with-observability

# 4. Spike test (sudden grade-release / publication rush and recovery)
./performance/scripts/run-k6-load.sh --scenario spike --with-observability

# 5. Soak test (configurable duration via SOAK_DURATION, default 5m)
SOAK_DURATION=15m ./performance/scripts/run-k6-load.sh --scenario soak --with-observability
```

Summary JSON files are written to `performance/results/k6-<scenario>-<timestamp>.json` (gitignored).
Exit code is non-zero whenever any k6 threshold or check fails.

### Opening Grafana Dashboards & Prometheus

When `--with-observability` is enabled:

- **Grafana**: `http://localhost:3001` (user `admin`, password `$GRAFANA_ADMIN_PASSWORD`)
  - **Outcometrik — k6 Load Testing Overview** (`outcometrik-k6-overview`): RPS, p50/p95/p99 latency, error rate, VUs, per-endpoint p95 breakdown, and SDK workflow budgets.
  - **Outcometrik — PostgreSQL Health & pg_stat_statements** (`outcometrik-postgres-health`): active connections, cache hit ratio, transactions/sec, locks/deadlocks, tuple I/O, and top `pg_stat_statements` queries.
- **Prometheus**: `http://localhost:9090` (remote-write receiver enabled for k6 + scraping `postgres-exporter:9187`).

### Inspecting `pg_stat_statements` Directly

```bash
docker compose -f infra/compose.yaml -f infra/compose.load.yaml exec db-perf \
  psql -U "${PERF_POSTGRES_USER:-outcometrik}" -d "${PERF_POSTGRES_DB:-outcometrik_perf}" -c "
    SELECT calls,
           round(total_exec_time::numeric, 2) AS total_ms,
           round(mean_exec_time::numeric, 2)  AS mean_ms,
           rows,
           left(regexp_replace(query, '\s+', ' ', 'g'), 100) AS query
    FROM pg_stat_statements
    ORDER BY total_exec_time DESC
    LIMIT 20;
  "
```

To reset `pg_stat_statements` between runs:

```bash
docker compose -f infra/compose.yaml -f infra/compose.load.yaml exec db-perf \
  psql -U "${PERF_POSTGRES_USER:-outcometrik}" -d "${PERF_POSTGRES_DB:-outcometrik_perf}" \
  -c "SELECT pg_stat_statements_reset();"
```

## 4. Stage 2–4: Full Observability, OpenTelemetry & Continuous Profiling

The default Stage 1 observability stack (`Prometheus` + `postgres_exporter` + `Grafana`) stays lightweight.
Enable Stages 2–4 selectively via Docker Compose profiles on `infra/observability/compose.observability.yaml`:

| Profile              | Services                                     | Purpose                                                 |
| -------------------- | -------------------------------------------- | ------------------------------------------------------- |
| _(default)_          | `prometheus`, `postgres-exporter`, `grafana` | Stage 1 load & PostgreSQL metrics                       |
| `infra`              | `node-exporter`, `cadvisor`                  | Stage 2 host & per-container CPU/memory/throttling/I/O  |
| `tracing`            | `otel-collector`, `tempo`, `loki`            | Stage 3 OTLP traces, correlated JSON logs, span metrics |
| `profiling`          | `pyroscope`                                  | Stage 4 continuous CPU/memory profiling backend         |
| `observability-full` | All of the above                             | Full Stages 1–4 stack                                   |

### Enabling OpenTelemetry & Pyroscope (Opt-In)

Both `OTEL_ENABLED` and `PYROSCOPE_ENABLED` default to `false` so dev, unit tests, and standard
deployments incur zero startup errors or overhead.

```bash
# Boot full observability stack + Gunicorn load stack with OTel & Pyroscope enabled
OTEL_ENABLED=true PYROSCOPE_ENABLED=true \
  docker compose -f infra/compose.yaml -f infra/compose.load.yaml \
  -f infra/observability/compose.observability.yaml \
  --profile observability-full up -d --build
```

- **Custom spans emitted**: `access.authorize` (`AuthorizationService.allows`), `calc.run` (`CalculationService`), `academic.publish` (`PublicationService`), `reports.export` (`ReportExportService`), alongside Django HTTP, `psycopg`, and Celery auto-instrumentation.
- **Correlated logs**: when `OTEL_ENABLED=true`, logs are emitted as structured JSON with `trace_id` and `span_id`, linked directly between **Grafana Tempo** and **Grafana Loki**.
- **Infrastructure dashboard**: open **Outcometrik — Host & Container Infrastructure** (`outcometrik-infra-overview`) in Grafana (`http://localhost:3001`) to correlate container CPU/RSS/throttling with API RPS and DB query latency.

### Ad-Hoc CPU & Memory Profiling (`py-spy` & `Memray`)

Artifacts are written to `performance/results/profiles/` (gitignored):

```bash
# CPU flamegraph against a running Gunicorn worker (30s @ 100Hz)
./performance/scripts/profile-cpu.sh \
  --pid "$(pgrep -f 'gunicorn.*config.wsgi' | head -n1)" \
  --duration 30 --format flamegraph --name gunicorn-load

# CPU speedscope profile for an observe-perf benchmark command
./performance/scripts/profile-cpu.sh --format speedscope --name scoring-bench -- \
  uv --directory apps/api run pytest -m benchmark -k scoring

# Memory allocation flamegraph + stats for built-in heavy flows (csv-import | scoring | export)
./performance/scripts/profile-memory.sh --flow scoring
./performance/scripts/profile-memory.sh --flow csv-import
./performance/scripts/profile-memory.sh --flow export
```

## 5. Stage 5: Empirical Experiments & Network Fault Simulation (Toxiproxy)

### Structuring & Validating an Experiment

Copy the template under `performance/experiments/` and validate it against `performance/experiments/schema/experiment.schema.json`:

```bash
cp -r performance/experiments/TEMPLATE performance/experiments/exp-001-my-hypothesis
# Edit performance/experiments/exp-001-my-hypothesis/experiment.yml
uv --directory apps/api run python ../../performance/scripts/validate_experiment.py --all
```

### Statistical Comparison Notebook (`compare_runs.ipynb`)

Install the isolated analysis dependencies (separate from `apps/api`) and run the starter notebook
against two JSON result files in `performance/results/`:

```bash
uv --directory apps/observe-perf sync --extra analysis
CONTROL_RESULT_PATH=performance/results/control.json \
TREATMENT_RESULT_PATH=performance/results/treatment.json \
  uv --directory apps/observe-perf run jupyter lab ../../performance/experiments/notebooks/compare_runs.ipynb
```

The notebook computes descriptive stats, Welch's t-test, Mann-Whitney U, bootstrap 95% CIs,
Cohen's d, Cliff's delta, and distribution/boxplot/ECDF charts. Always clear cell outputs before
committing and store exported charts in `performance/experiments/<exp-id>/outputs/` (gitignored).

### Network Fault Simulation (Toxiproxy)

The opt-in chaos overlay (`infra/observability/compose.chaos.yaml`) inserts Toxiproxy between
`api`/`worker` and `db-perf`/`valkey`/`valkey-cache` without affecting default dev or load Compose files:

```bash
# Boot load stack with Toxiproxy proxy layer
docker compose -f infra/compose.yaml -f infra/compose.load.yaml \
  -f infra/observability/compose.chaos.yaml up -d

# Inject reproducible fault profiles during a k6 run
./performance/scripts/toxiproxy-profiles.sh db-latency-50ms
./performance/scripts/toxiproxy-profiles.sh db-jitter
./performance/scripts/toxiproxy-profiles.sh valkey-cache-timeout

# Inspect active toxics or restore clean network behavior
./performance/scripts/toxiproxy-profiles.sh status
./performance/scripts/toxiproxy-profiles.sh reset
```

## 6. Threshold Configuration and Baseline Promotion

Canonical workload budgets live in `performance/thresholds/targets.json`; every measured DB
workload and `sdk_*` k6 latency metric must have a p95 target. CI enforces target coverage and
target misses on pull requests, scheduled runs, and relevant pushes to `main`.

The performance workflow runs after every relevant merge to `main`. When Python, PostgreSQL,
and k6 checks all pass, it publishes the run as `perf-baseline-main`; subsequent pull requests
compare against that latest successful standard. A failed, regressed, or target-missing run
cannot replace the baseline.

Target enforcement is baseline-aware: a miss that already exists in the latest successful
`main` baseline is reported as `BASELINE MISS` but does not fail a pull request. A newly
introduced miss, missing target, regression, or reliability failure still fails the summary.
This prevents legacy budgets from creating permanent false-positive PR failures while keeping
new regressions blocking.

Baseline p95 regression gating also requires both the baseline and current workload to have at
least 20 observations and `p95_reliable: true`. Smaller samples remain visible in the report,
but their percentile delta is marked `not gated` because a single timing observation can create
a large, non-actionable percentage change. Query-count regressions remain enforced independently.

For same-repository PRs that affect the database and k6 workloads, the summary job can promote a materially better p95 target
automatically. A metric must improve against its baseline by at least 10% and 5 ms, and the
current result must be at least 10% below its existing target. The new target keeps 10% headroom
above the measured p95, then the action creates one atomic
`chore(perf): promote measured metric standards [skip ci]` commit. Promotion is independent of
PR title/labels (those only control whether a comment is posted), restricted to same-repository
PRs, and the skip marker prevents recursive workflow runs. Frontend-only and threshold-only changes cannot promote targets. Failed or noisy runs leave
`targets.json` unchanged.

## 7. Next.js Bundle Benchmark

The whole-app Next.js analyzer job captures route-attributed compressed JavaScript and compares
matching routes with the most recent scheduled or manually refreshed `main` snapshot. It runs as
an independent job in `.github/workflows/performance.yml` when a PR changes `apps/web/`, `libs/ui/`,
or `performance/` (and during scheduled/manual performance runs).

Run locally from the repository root:

```bash
# Capture and report the current whole-app snapshot
./performance/scripts/run-next-bundle-benchmark.sh

# Compare against an earlier analyzer export and fail on a >5% aggregate increase
NEXT_BUNDLE_BASELINE=performance/results/nextjs-bundle-baseline.jsonl.gz \
NEXT_BUNDLE_MAX_INCREASE_PERCENT=5 \
  ./performance/scripts/run-next-bundle-benchmark.sh
```

The runner saves the Next analyzer export, JSON comparison, and Markdown report under
`performance/results/`. The CI job retains run-specific reports for 30 days and the refreshed main
baseline for 90 days. The 5% CI gate applies to the route-attributed aggregate across routes present
in both snapshots; added and removed routes are reported separately.

The metric includes only exact `[client-fs]` JavaScript chunk attribution. It is build evidence, not
observed network transfer, request timing, Cloudflare Worker startup, or Core Web Vitals. CSS, fonts,
runtime files, and unsupported outputs are excluded and their coverage is listed in the report.

## 8. CI Performance Workflow (`.github/workflows/performance.yml`)

GitHub Actions automates regression detection, budget checks, artifact archiving, and Markdown
reporting across four focused jobs on `ubuntu-24.04`: `python-benchmarks`, `db-query-plans`,
`k6-smoke`, and `nextjs-bundle`, followed by a `summary` job powered by
`performance/scripts/render_ci_summary.py` and the Next.js bundle report.

The workflow keeps orchestration in this file and runs the trigger gate, benchmark suites, summary,
and PR comment publishing through local composite actions under `.github/actions/`.
The consolidated report includes a dedicated improvement section for faster Python benchmarks,
lower database and k6 p95 latency, and reduced Next.js route-attributed JavaScript when matching
baselines are available, alongside threshold and regression status.

### Triggers

- **Pull Requests (`pull_request`)**: runs automatically when either:
  - The PR title matches `^perf(\([^)]+\))?:` or the PR has the `performance` label, **or**
  - Changed files touch hot paths: `apps/api/**`, `apps/web/**`, `apps/observe-perf/**`, `libs/generics/perf/**`,
    `libs/modules/access/**`, `libs/ui/**`, `performance/**`, `infra/compose.load.yaml`, or
    `.github/workflows/performance.yml`.
- **Weekly Baseline Refresh (`schedule`)**: runs every Monday at `03:00 UTC` on `main` and
  publishes the `perf-baseline-main` artifact for subsequent PR comparisons.
- **Manual Run (`workflow_dispatch`)**: supports boolean inputs:
  - `run_k6_smoke` (default `true`): toggle the isolated Gunicorn + PG 16 k6 smoke job.
  - `fail_on_regression` (default `true`): fail when Python (>20% mean) or DB (>20% p95 / query
    count increase) regresses against the latest `perf-baseline-main` artifact. If no `main`
    baseline exists yet, CI records current measurements without false-failing.
  - `fail_on_target_miss` (default `false`): fail when any DB workload exceeds its provisional
    `p95_ms` or `max_queries` budget in `performance/thresholds/targets.json`.

The Next.js bundle job runs on those same PR triggers and compares with its own main artifact. It
fails when matched-route aggregate compressed JavaScript attribution grows by more than 5%; if no
main snapshot exists, the current run establishes one without a regression check.

### PR Summary Comments & Job Summaries

- Every run writes a compact Markdown report (suite status badges, Python mean/median deltas,
  DB p50/p95/query-count budgets, k6 error rate / dropped iterations / threshold table, and the
  whole-app Next.js bundle comparison) to
  `$GITHUB_STEP_SUMMARY`.
- On same-repo PRs titled `perf(<module>): ...` (or labeled `performance`), the `summary` job
  posts or updates a single comment in-place using the hidden marker
  `<!-- outcometrik-perf-summary -->` (never spamming duplicate comments). Fork PRs skip comment
  writes gracefully.

### Downloading & Inspecting Artifacts

- Every workflow run uploads `perf-results-<run_id>` (retained for 30 days, even on failure)
  containing `python-benchmarks.json`, `db-benchmark-results.json`, `db-benchmark-results.md`,
  `k6-smoke-summary.json`, `nextjs-bundle.jsonl.gz`, `nextjs-bundle.json`, `nextjs-bundle.md`, and
  `ci-summary.md`.
- Scheduled/manual `main` runs also publish `perf-baseline-main` (retained for 90 days) when
  Python and DB suites succeed.
- Scheduled/manual `main` runs publish `perf-nextjs-baseline` (retained for 90 days) when the
  Next.js analysis succeeds.
- Inspect locally via GitHub CLI:

```bash
gh run download <run_id> -n perf-results-<run_id> -D performance/results/ci-<run_id>
```

## Directory Layout

- `apps/observe-perf/` (`observe-perf`): standalone performance observation & benchmarking Nx app depending on `apps/api` and `libs/generics/perf` (`observe_perf.seed`, `observe_perf.measure`, `observe_perf.test_benchmarks`, plus isolated `[analysis]` extra for Jupyter/Pandas/SciPy).
- `libs/generics/perf/` (`outcometrik-perf`): shared Python library for stats, Postgres JSON `EXPLAIN`,
  table/index/TOAST storage, `pg_stat_statements`, threshold evaluation, baseline diffing, experiment schema validation, and Markdown rendering.
- `performance/k6/` (`@outcometrik/k6-load`): TypeScript k6 adapter for `@outcometrik/api`, esbuild bundler, and 5 SDK-backed load scenarios (`smoke`, `load`, `stress`, `spike`, `soak`).
- `infra/compose.load.yaml`: production-equivalent Gunicorn + isolated `db-perf` (`outcometrik_perf` + `pg_stat_statements`) Compose overlay.
- `infra/observability/`: Stages 1–4 observability stack (`compose.observability.yaml` with `infra`, `tracing`, `profiling`, `observability-full` profiles) + Stage 5 opt-in Toxiproxy overlay (`compose.chaos.yaml`).
- `performance/experiments/`: `schema/experiment.schema.json`, `TEMPLATE/experiment.yml`, and `notebooks/compare_runs.ipynb`.
- `performance/thresholds/targets.json`: provisional latency (`p95_ms`) and query-count (`max_queries`) budgets.
- `performance/scripts/`: reproducible local & CI runner, summary, profiling, experiment validation, and chaos scripts (`run-k6-load.sh`, `run-db-benchmark.sh`, `run-python-benchmarks.sh`, `render_ci_summary.py`, `profile-cpu.sh`, `profile-memory.sh`, `validate_experiment.py`, `toxiproxy-profiles.sh`).
- `performance/results/`: gitignored output directory for JSON/Markdown reports, profiles, and `pytest-benchmark` baselines.

## 9. Async Resilience, Recovery & Correctness Gates (PERF-10.12)

The async resilience profile exercises the isolated stack (Gunicorn, PostgreSQL,
two Valkey instances, Celery workers, and the transactional outbox relay) and keeps
correctness separate from latency. A run without run-scoped evidence is `INVALID`,
not a passing zero-workload benchmark.

```bash
export DJANGO_SECRET_KEY="$(openssl rand -hex 32)"
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
export PERF_USER_PASSWORD="$(openssl rand -hex 16)"
export GRAFANA_ADMIN_PASSWORD="$(openssl rand -hex 16)"
./performance/scripts/run-async-resilience.sh
```

The runner reuses the SDK-backed k6 scenarios and the existing load Compose overlay.
The collector must write `evidence.json` in `ASYNC_RESILIENCE_OUTPUT_DIR` before
the gate step. The adapter-neutral contract includes job counts, queue-pressure
evidence, recovery state, correlation coverage, and hard correctness counters.

```mermaid
sequenceDiagram
    participant K as k6 / SDK
    participant A as Gunicorn API
    participant P as PostgreSQL
    participant O as Outbox relay
    participant V as Valkey broker
    participant W as Celery worker
    K->>A: Submit async business operation
    A->>P: Commit Job + OutboxMessage
    O->>P: Claim pending message
    O->>V: Publish task
    V->>W: Deliver task
    W->>P: Persist domain effects + terminal Job state
    K->>A: Poll owner-scoped Job status
    A->>P: Reconcile durable completion
```

`gates.json` is machine-readable and `summary.md` is the human-readable report.
The aggregate verdict is `PASS`, `FAIL`, `INVALID`, `INSUFFICIENT_DATA`, or `SKIPPED`.
Hard correctness and recovery failures fail the profile even when latency thresholds
pass. The default CI profile is schedule/manual because it starts real containers.

The current implementation does not claim capacity, recovery objectives, or measured
throughput. Those values require a collector-backed run with real async submissions,
observable queue pressure, and PostgreSQL reconciliation. The collector's timestamp
scope assumes the isolated Compose project is not receiving unrelated async traffic.
