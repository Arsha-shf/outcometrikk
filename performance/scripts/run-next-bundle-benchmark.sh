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

(
  cd "$ROOT_DIR/apps/web"
  pnpm exec next analyze --output --snapshot "$SNAPSHOT_NAME" >&2
  pnpm exec next analyze export --snapshot "$SNAPSHOT_NAME"
) | gzip > "$EXPORT_PATH"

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
