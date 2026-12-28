#!/usr/bin/env bash
# Run the bounded async resilience profile against the isolated load stack.
#
# This script deliberately requires an evidence JSON file. The k6 generator and
# the database/broker collectors are separate concerns; a missing collector must
# produce INVALID evidence rather than a green benchmark with invented zeros.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

SCENARIO="${ASYNC_RESILIENCE_SCENARIO:-spike}"
OUTPUT_DIR="${ASYNC_RESILIENCE_OUTPUT_DIR:-performance/results/async-resilience-$(date -u +%Y%m%dT%H%M%SZ)}"
EVIDENCE_FILE="${ASYNC_RESILIENCE_EVIDENCE_FILE:-$OUTPUT_DIR/evidence.json}"
MANIFEST_FILE="$OUTPUT_DIR/manifest.json"
RUN_ID="$(basename "$OUTPUT_DIR")"
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-outcometrik-async-${RUN_ID}}"
WITH_OBSERVABILITY="${ASYNC_RESILIENCE_WITH_OBSERVABILITY:-true}"
RUN_K6="${ASYNC_RESILIENCE_RUN_K6:-true}"
STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%S%z)"

mkdir -p "$OUTPUT_DIR"

if [ "$RUN_K6" = true ]; then
  args=(--scenario "$SCENARIO" --seed)
  if [ "$WITH_OBSERVABILITY" = true ]; then
    args+=(--with-observability)
  fi
  ./performance/scripts/run-k6-load.sh "${args[@]}"
fi

RECOVERY_STARTED="$(date +%s)"
HEALTH_OK=false
for _ in 1 2 3; do
  if curl -fsS --max-time 5 "${ASYNC_RESILIENCE_BASE_URL:-http://127.0.0.1:${API_HOST_PORT:-8000}}/api/health/status" >/dev/null; then
    HEALTH_OK=true
  else
    HEALTH_OK=false
    break
  fi
  sleep 2
done
if [ "$HEALTH_OK" = true ]; then
  export HEALTH_STABLE_AFTER_RECOVERY=true
  export ASYNC_RECOVERY_TIME_SECONDS="$(( $(date +%s) - RECOVERY_STARTED ))"
else
  export HEALTH_STABLE_AFTER_RECOVERY=false
fi

if docker compose -f infra/compose.yaml -f infra/compose.load.yaml exec -T worker \
    celery -A config inspect ping --timeout=5 >/dev/null 2>&1; then
  export CELERY_CONSUMERS_RECOVERED=true
else
  export CELERY_CONSUMERS_RECOVERED=false
fi

if [ "${ASYNC_RESILIENCE_COLLECT_DJANGO:-true}" = true ]; then
  if ! POSTGRES_HOST="127.0.0.1" POSTGRES_PORT="${PERF_POSTGRES_HOST_PORT:-5433}" \
    POSTGRES_DB="${PERF_POSTGRES_DB:-outcometrik_perf}" \
    POSTGRES_USER="${PERF_POSTGRES_USER:-outcometrik}" \
    POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-}" \
    CELERY_BROKER_URL="${CELERY_BROKER_URL:-redis://127.0.0.1:6379/0}" \
    PYTHONPATH="$REPO_ROOT/performance" \
    uv run --project apps/api python performance/scripts/collect-async-evidence.py \
      --started-at "$STARTED_AT" --output "$EVIDENCE_FILE"; then
    cat > "$EVIDENCE_FILE" <<'EOF'
{"sample_count":0,"pressure_reached":false,"collection_error":"Django evidence collection failed"}
EOF
  fi
fi

if [ ! -f "$EVIDENCE_FILE" ]; then
  cat > "$EVIDENCE_FILE" <<'EOF'
{
  "sample_count": 0,
  "accepted_jobs": 0,
  "peak_queue_depth": 0,
  "pressure_reached": false,
  "correlation_evidence_available": false,
  "reconciliation_executed": false,
  "required_consumers_recovered": false,
  "health_stable_after_recovery": false,
  "trace_coverage": 0,
  "recovery_time_seconds": null,
  "collection_error": "No run-scoped evidence collector produced evidence.json"
}
EOF
fi

python3 - "$MANIFEST_FILE" <<'PY'
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

path = sys.argv[1]
try:
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
except (OSError, subprocess.CalledProcessError):
    sha = "unknown"
manifest = {
    "run_id": os.path.basename(os.path.dirname(path)),
    "git_sha": sha,
    "measured_at": datetime.now(timezone.utc).isoformat(),
    "scenario": os.environ.get("ASYNC_RESILIENCE_SCENARIO", "spike"),
    "dataset_profile": os.environ.get("PERF_PROFILE", "smoke"),
    "workload_profile": os.environ.get("PERF_WORKLOAD_PROFILE", "mixed-peak"),
    "fault_profile": os.environ.get("ASYNC_RESILIENCE_FAULT_PROFILE", "none"),
}
with open(path, "w", encoding="utf-8") as stream:
    json.dump(manifest, stream, indent=2)
    stream.write("\n")
PY

PYTHONPATH="$REPO_ROOT/performance" python3 -m async_resilience.cli \
  --evidence "$EVIDENCE_FILE" \
  --manifest "$MANIFEST_FILE" \
  --output-dir "$OUTPUT_DIR" \
  --recovery-deadline-seconds "${ASYNC_RECOVERY_DEADLINE_SECONDS:-300}" \
  --minimum-samples "${ASYNC_MINIMUM_SAMPLES:-20}"
