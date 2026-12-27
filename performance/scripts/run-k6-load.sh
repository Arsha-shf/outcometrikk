#!/usr/bin/env bash
# Build and run SDK-backed Grafana k6 load-testing scenarios against the
# production-equivalent Gunicorn + isolated PostgreSQL load stack.
#
# Usage:
#   ./performance/scripts/run-k6-load.sh --scenario <smoke|load|stress|spike|soak> \
#     [--seed] [--with-observability] [--base-url http://localhost:8000] [--skip-stack]
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

SCENARIO="smoke"
DO_SEED=false
WITH_OBSERVABILITY=false
SKIP_STACK=false
BASE_URL=""

usage() {
  cat <<'EOF'
Usage: ./performance/scripts/run-k6-load.sh [options]

Options:
  --scenario <name>       Scenario to run: smoke | load | stress | spike | soak (default: smoke)
  --seed                  Seed isolated benchmark DB via observe_perf.seed --publish
  --with-observability    Start Prometheus + Grafana + postgres_exporter and stream k6 metrics
  --base-url <url>        Target API base URL (default: http://localhost:${API_HOST_PORT:-8000})
  --skip-stack            Do not start/check Docker Compose services (target already running)
  -h, --help              Show this help message

Required environment variables (never hardcoded):
  PERF_USER_PASSWORD      Password assigned to seeded benchmark users & used by k6 VUs
  DJANGO_SECRET_KEY       Required unless --skip-stack is set
  POSTGRES_PASSWORD       Required unless --skip-stack is set (or when --seed is set)
  GRAFANA_ADMIN_PASSWORD  Required when --with-observability is set (unless --skip-stack)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --scenario)
      [ $# -ge 2 ] || { echo "Missing value for --scenario" >&2; exit 2; }
      SCENARIO="$2"
      shift 2
      ;;
    --seed)
      DO_SEED=true
      shift
      ;;
    --with-observability)
      WITH_OBSERVABILITY=true
      shift
      ;;
    --base-url)
      [ $# -ge 2 ] || { echo "Missing value for --base-url" >&2; exit 2; }
      BASE_URL="$2"
      shift 2
      ;;
    --skip-stack)
      SKIP_STACK=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

case "$SCENARIO" in
  smoke|load|stress|spike|soak) ;;
  *)
    echo "Invalid --scenario '$SCENARIO'. Expected one of: smoke, load, stress, spike, soak." >&2
    exit 2
    ;;
esac

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

: "${PERF_USER_PASSWORD:?PERF_USER_PASSWORD must be set (no hardcoded credentials)}"
PERF_POSTGRES_DB="${PERF_POSTGRES_DB:-outcometrik_perf}"
PERF_POSTGRES_USER="${PERF_POSTGRES_USER:-outcometrik}"
PERF_POSTGRES_HOST_PORT="${PERF_POSTGRES_HOST_PORT:-5433}"
API_HOST_PORT="${API_HOST_PORT:-8000}"
PROMETHEUS_HOST_PORT="${PROMETHEUS_HOST_PORT:-9090}"
GRAFANA_HOST_PORT="${GRAFANA_HOST_PORT:-3001}"

if [ "$PERF_POSTGRES_DB" = "outcometrik" ]; then
  echo "Refusing to run load tests against the dev database 'outcometrik'." >&2
  exit 1
fi

if [ -z "$BASE_URL" ]; then
  BASE_URL="http://localhost:${API_HOST_PORT}"
fi

COMPOSE_FILES=(-f infra/compose.yaml -f infra/compose.load.yaml)
COMPOSE_SERVICES=(db-perf valkey valkey-cache api)
if [ "$WITH_OBSERVABILITY" = true ]; then
  COMPOSE_FILES+=(-f infra/observability/compose.observability.yaml)
  COMPOSE_SERVICES+=(postgres-exporter prometheus grafana)
fi

if [ "$SKIP_STACK" = false ]; then
  : "${DJANGO_SECRET_KEY:?DJANGO_SECRET_KEY must be set to boot the load stack}"
  : "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set to boot the load stack}"
  if [ "$WITH_OBSERVABILITY" = true ]; then
    : "${GRAFANA_ADMIN_PASSWORD:?GRAFANA_ADMIN_PASSWORD must be set when using --with-observability}"
  fi

  echo "Starting production-equivalent load stack (${COMPOSE_SERVICES[*]})..."
  docker compose "${COMPOSE_FILES[@]}" up -d --build --wait "${COMPOSE_SERVICES[@]}"
fi

if [ "$DO_SEED" = true ]; then
  : "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set when using --seed}"
  echo "Seeding isolated benchmark database '$PERF_POSTGRES_DB' on port $PERF_POSTGRES_HOST_PORT..."
  POSTGRES_HOST="127.0.0.1" \
  POSTGRES_PORT="$PERF_POSTGRES_HOST_PORT" \
  POSTGRES_DB="$PERF_POSTGRES_DB" \
  POSTGRES_USER="$PERF_POSTGRES_USER" \
  POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  PERF_USER_PASSWORD="$PERF_USER_PASSWORD" \
    uv run --project apps/api python apps/api/manage.py migrate --noinput

  POSTGRES_HOST="127.0.0.1" \
  POSTGRES_PORT="$PERF_POSTGRES_HOST_PORT" \
  POSTGRES_DB="$PERF_POSTGRES_DB" \
  POSTGRES_USER="$PERF_POSTGRES_USER" \
  POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  PERF_USER_PASSWORD="$PERF_USER_PASSWORD" \
  PYTHONPATH="$REPO_ROOT/apps/observe-perf:$REPO_ROOT/apps/api${PYTHONPATH:+:$PYTHONPATH}" \
    uv run --project apps/api python -m observe_perf.seed \
      --students "${PERF_STUDENTS:-150}" \
      --scale "${PERF_SCALE:-1}" \
      --user-password-env PERF_USER_PASSWORD \
      --publish
fi

echo "Bundling TypeScript k6 scenarios..."
pnpm --filter @outcometrik/k6-load build

mkdir -p performance/results
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
SUMMARY_REL="${K6_SUMMARY_PATH:-performance/results/k6-${SCENARIO}-${TIMESTAMP}.json}"
BUNDLE_REL="performance/k6/dist/${SCENARIO}.js"

K6_ARGS=(run)
K6_ENV=(
  "BASE_URL=${BASE_URL}"
  "PERF_USER_PASSWORD=${PERF_USER_PASSWORD}"
  "PERF_ENFORCE_LATENCY_TARGETS=${PERF_ENFORCE_LATENCY_TARGETS:-true}"
  "K6_SUMMARY_PATH=${SUMMARY_REL}"
)

if [ "$WITH_OBSERVABILITY" = true ]; then
  PROM_RW_URL="${K6_PROMETHEUS_RW_SERVER_URL:-http://localhost:${PROMETHEUS_HOST_PORT}/api/v1/write}"
  K6_ARGS+=(--out experimental-prometheus-rw)
  K6_ENV+=(
    "K6_PROMETHEUS_RW_SERVER_URL=${PROM_RW_URL}"
    "K6_PROMETHEUS_RW_TREND_AS_NATIVE_HISTOGRAM=false"
    "K6_PROMETHEUS_RW_TREND_STATS=p(50),p(95),p(99),avg,max"
  )
  echo "Streaming live k6 metrics to Prometheus Remote Write: ${PROM_RW_URL}"
  echo "Grafana dashboards: http://localhost:${GRAFANA_HOST_PORT}"
fi

K6_ARGS+=("${BUNDLE_REL}")

echo "Running k6 scenario '${SCENARIO}' against ${BASE_URL}..."
EXIT_CODE=0
if command -v k6 >/dev/null 2>&1; then
  env "${K6_ENV[@]}" k6 "${K6_ARGS[@]}" || EXIT_CODE=$?
else
  echo "Local 'k6' binary not found; falling back to grafana/k6 container..."
  DOCKER_ENV_FLAGS=()
  for kv in "${K6_ENV[@]}"; do
    DOCKER_ENV_FLAGS+=(-e "$kv")
  done
  docker run --rm --network host \
    -u "$(id -u):$(id -g)" \
    -v "$REPO_ROOT:/work" \
    -w /work \
    "${DOCKER_ENV_FLAGS[@]}" \
    grafana/k6:0.55.0 "${K6_ARGS[@]}" || EXIT_CODE=$?
fi

echo "Summary JSON written to ${SUMMARY_REL}"
exit "$EXIT_CODE"
