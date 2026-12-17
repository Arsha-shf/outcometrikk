#!/usr/bin/env bash
# Seed + measure PostgreSQL query plans, storage, and service latency on a dedicated benchmark DB.
# Usage: POSTGRES_DB=outcometrik_perf performance/scripts/run-db-benchmark.sh [perf_measure args...]
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${POSTGRES_DB:?Set POSTGRES_DB to a dedicated benchmark database (e.g. outcometrik_perf)}"
PERF_DB="$POSTGRES_DB"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi
export POSTGRES_DB="$PERF_DB"

if [ "$POSTGRES_DB" = "outcometrik" ]; then
  echo "Refusing to run against the dev database 'outcometrik'." >&2
  exit 1
fi

REPO_ROOT="$(pwd)"
echo "Benchmark database: $POSTGRES_DB"
SEED_ARGS=(--students "${PERF_STUDENTS:-150}" --scale "${PERF_SCALE:-1}")

uv run --project apps/api python apps/api/manage.py migrate --noinput
PYTHONPATH="$REPO_ROOT/apps/observe-perf:$REPO_ROOT/apps/api${PYTHONPATH:+:$PYTHONPATH}" \
  uv run --project apps/api python -m observe_perf.seed "${SEED_ARGS[@]}" --publish
PYTHONPATH="$REPO_ROOT/apps/observe-perf:$REPO_ROOT/apps/api${PYTHONPATH:+:$PYTHONPATH}" \
  uv run --project apps/api python -m observe_perf.measure "$@"
