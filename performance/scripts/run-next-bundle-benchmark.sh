#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel)"
SNAPSHOT_NAME="${NEXT_BUNDLE_SNAPSHOT:-local-$(date -u +%Y%m%dT%H%M%SZ)}"
RESULTS_DIR="${NEXT_BUNDLE_RESULTS_DIR:-$ROOT_DIR/performance/results}"
BASELINE="${NEXT_BUNDLE_BASELINE:-}"
MAX_INCREASE="${NEXT_BUNDLE_MAX_INCREASE_PERCENT:-}"

if [[ ! "$SNAPSHOT_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ || "$SNAPSHOT_NAME" == *..* ]]; then
  echo "Invalid snapshot name: use only letters, digits, '.', '_' or '-' and do not include '..'." >&2
  exit 1
fi

mkdir -p "$RESULTS_DIR"
EXPORT_PATH="$RESULTS_DIR/nextjs-bundle-${SNAPSHOT_NAME}.jsonl.gz"
REPORT_JSON="$RESULTS_DIR/nextjs-bundle-${SNAPSHOT_NAME}.json"
REPORT_MD="$RESULTS_DIR/nextjs-bundle-${SNAPSHOT_NAME}.md"
ANALYZE_LOG="$(mktemp)"
trap 'rm -f "$ANALYZE_LOG"' EXIT

set +e
(
  cd "$ROOT_DIR/apps/web"
  pnpm exec next analyze --output --snapshot "$SNAPSHOT_NAME" >"$ANALYZE_LOG" 2>&1
  analyze_status=$?
  cat "$ANALYZE_LOG" >&2
  if (( analyze_status == 0 )); then
    pnpm exec next analyze export --snapshot "$SNAPSHOT_NAME"
  fi
  exit "$analyze_status"
) | gzip > "$EXPORT_PATH"
analyze_status=${PIPESTATUS[0]}
set -e

if (( analyze_status != 0 )); then
  if grep -q "binding to a port" "$ANALYZE_LOG" && grep -q "Operation not permitted" "$ANALYZE_LOG"; then
    printf '{"status":"skipped","reason":"Next.js analyzer worker could not bind to a port"}\n' > "$REPORT_JSON"
    cat > "$REPORT_MD" <<EOF
## Next.js Bundle — ⏭️ SKIPPED

The Next.js analyzer was unavailable in this runner because its CSS analysis worker could not bind to a port. The bundle benchmark was skipped; no bundle regression was evaluated.
EOF
    echo "Next.js analyzer unavailable in this runner; bundle benchmark skipped." >&2
    exit 0
  fi
  exit "$analyze_status"
fi

gzip -t "$EXPORT_PATH"

ARGS=(
  --current "$EXPORT_PATH"
  --output-json "$REPORT_JSON"
  --output-markdown "$REPORT_MD"
)
if [[ -n "$BASELINE" ]]; then
  ARGS+=(--baseline "$BASELINE")
fi
if [[ -n "$MAX_INCREASE" ]]; then
  ARGS+=(--max-increase-percent "$MAX_INCREASE")
fi

set +e
python3 "$ROOT_DIR/performance/scripts/compare_next_bundle.py" "${ARGS[@]}"
status=$?
set -e
if (( status != 0 )); then
  if [[ -f "$REPORT_MD" ]]; then
    cat "$REPORT_MD" >&2
  fi
  exit "$status"
fi
printf 'Analyzer export: %s\nReport: %s\n' "$EXPORT_PATH" "$REPORT_MD"
