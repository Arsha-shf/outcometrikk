#!/usr/bin/env bash
# Apply reproducible Toxiproxy network fault profiles against postgres_perf, valkey_perf, and valkey_cache_perf.
#
# Usage:
#   ./performance/scripts/toxiproxy-profiles.sh <profile>
#
# Profiles:
#   db-latency-50ms      Add 50ms downstream latency to postgres_perf
#   db-latency-200ms     Add 200ms downstream latency to postgres_perf
#   db-jitter            Add 40ms +/- 30ms jitter to postgres_perf
#   db-bandwidth-limit   Limit postgres_perf downstream bandwidth to 256 KB/s
#   valkey-latency-50ms        Add 50ms downstream latency to valkey_perf (broker)
#   valkey-timeout             Simulate Valkey broker timeout (5000ms) on valkey_perf
#   valkey-cache-latency-50ms  Add 50ms downstream latency to valkey_cache_perf (cache)
#   valkey-cache-timeout       Simulate Valkey cache timeout (5000ms) on valkey_cache_perf
#   status               Print current proxies and active toxics
#   reset                Remove all toxics and re-enable all proxies
set -euo pipefail

TOXIPROXY_URL="${TOXIPROXY_URL:-http://127.0.0.1:${TOXIPROXY_API_PORT:-8474}}"

usage() {
  cat <<'EOF'
Usage: ./performance/scripts/toxiproxy-profiles.sh <profile>

Profiles:
  db-latency-50ms      Add 50ms downstream latency to postgres_perf
  db-latency-200ms     Add 200ms downstream latency to postgres_perf
  db-jitter            Add 40ms +/- 30ms jitter to postgres_perf
  db-bandwidth-limit   Limit postgres_perf downstream bandwidth to 256 KB/s
  valkey-latency-50ms        Add 50ms downstream latency to valkey_perf (broker)
  valkey-timeout             Simulate Valkey broker timeout (5000ms) on valkey_perf
  valkey-cache-latency-50ms  Add 50ms downstream latency to valkey_cache_perf (cache)
  valkey-cache-timeout       Simulate Valkey cache timeout (5000ms) on valkey_cache_perf
  status               Print current proxies and active toxics
  reset                Remove all toxics and re-enable all proxies

Environment:
  TOXIPROXY_URL        Override Toxiproxy HTTP API URL (default: http://127.0.0.1:8474)
EOF
}

if [ $# -lt 1 ] || [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
  usage
  exit 0
fi

PROFILE="$1"

if ! command -v curl >/dev/null 2>&1; then
  echo "curl is required to control Toxiproxy." >&2
  exit 127
fi

api_post() {
  local path="$1"
  local body="$2"
  curl -fsS -X POST "${TOXIPROXY_URL}${path}" \
    -H "Content-Type: application/json" \
    -d "$body" >/dev/null
}

reset_all() {
  curl -fsS -X POST "${TOXIPROXY_URL}/reset" >/dev/null
  echo "Toxiproxy reset: all toxics removed and proxies enabled."
}

case "$PROFILE" in
  status)
    if command -v jq >/dev/null 2>&1; then
      curl -fsS "${TOXIPROXY_URL}/proxies" | jq .
    else
      curl -fsS "${TOXIPROXY_URL}/proxies"
      echo
    fi
    ;;
  reset)
    reset_all
    ;;
  db-latency-50ms)
    reset_all
    api_post "/proxies/postgres_perf/toxics" \
      '{"name":"db_latency_50ms","type":"latency","stream":"downstream","toxicity":1.0,"attributes":{"latency":50,"jitter":0}}'
    echo "Applied profile: db-latency-50ms (50ms downstream on postgres_perf)"
    ;;
  db-latency-200ms)
    reset_all
    api_post "/proxies/postgres_perf/toxics" \
      '{"name":"db_latency_200ms","type":"latency","stream":"downstream","toxicity":1.0,"attributes":{"latency":200,"jitter":0}}'
    echo "Applied profile: db-latency-200ms (200ms downstream on postgres_perf)"
    ;;
  db-jitter)
    reset_all
    api_post "/proxies/postgres_perf/toxics" \
      '{"name":"db_jitter","type":"latency","stream":"downstream","toxicity":1.0,"attributes":{"latency":40,"jitter":30}}'
    echo "Applied profile: db-jitter (40ms +/- 30ms downstream on postgres_perf)"
    ;;
  db-bandwidth-limit)
    reset_all
    api_post "/proxies/postgres_perf/toxics" \
      '{"name":"db_bw_256kbps","type":"bandwidth","stream":"downstream","toxicity":1.0,"attributes":{"rate":256}}'
    echo "Applied profile: db-bandwidth-limit (256 KB/s downstream on postgres_perf)"
    ;;
  valkey-latency-50ms|redis-latency-50ms)
    reset_all
    api_post "/proxies/valkey_perf/toxics" \
      '{"name":"valkey_latency_50ms","type":"latency","stream":"downstream","toxicity":1.0,"attributes":{"latency":50,"jitter":0}}'
    echo "Applied profile: valkey-latency-50ms (50ms downstream on valkey_perf)"
    ;;
  valkey-timeout|redis-timeout)
    reset_all
    api_post "/proxies/valkey_perf/toxics" \
      '{"name":"valkey_timeout","type":"timeout","stream":"downstream","toxicity":1.0,"attributes":{"timeout":5000}}'
    echo "Applied profile: valkey-timeout (5000ms timeout on valkey_perf)"
    ;;
  valkey-cache-latency-50ms)
    reset_all
    api_post "/proxies/valkey_cache_perf/toxics" \
      '{"name":"valkey_cache_latency_50ms","type":"latency","stream":"downstream","toxicity":1.0,"attributes":{"latency":50,"jitter":0}}'
    echo "Applied profile: valkey-cache-latency-50ms (50ms downstream on valkey_cache_perf)"
    ;;
  valkey-cache-timeout)
    reset_all
    api_post "/proxies/valkey_cache_perf/toxics" \
      '{"name":"valkey_cache_timeout","type":"timeout","stream":"downstream","toxicity":1.0,"attributes":{"timeout":5000}}'
    echo "Applied profile: valkey-cache-timeout (5000ms timeout on valkey_cache_perf)"
    ;;
  *)
    echo "Unknown profile: ${PROFILE}" >&2
    usage >&2
    exit 2
    ;;
esac
