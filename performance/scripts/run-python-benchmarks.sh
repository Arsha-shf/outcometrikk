#!/usr/bin/env bash
# Run Python routine micro-benchmarks with pytest-benchmark and optional baseline save/comparison.
# Usage:
#   performance/scripts/run-python-benchmarks.sh
#   performance/scripts/run-python-benchmarks.sh --save baseline
#   performance/scripts/run-python-benchmarks.sh --compare baseline --fail-pct 20
set -euo pipefail
cd "$(dirname "$0")/../.."

STORAGE="file://$(pwd)/performance/results/.benchmarks"
JSON_OUT="$(pwd)/performance/results/python-benchmarks.json"
SAVE_NAME=""
COMPARE_NAME=""
FAIL_PCT="20"
NO_FAIL="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --save)
      SAVE_NAME="${2:?--save requires a baseline name}"
      shift 2
      ;;
    --compare)
      COMPARE_NAME="${2:?--compare requires a baseline name}"
      shift 2
      ;;
    --fail-pct)
      FAIL_PCT="${2:?--fail-pct requires a percentage}"
      shift 2
      ;;
    --no-fail)
      NO_FAIL="true"
      shift
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

mkdir -p performance/results

ARGS=(
  -c apps/api/pyproject.toml
  --rootdir=apps/api
  -o addopts=""
  apps/observe-perf/observe_perf/test_benchmarks.py
  -m benchmark
  --benchmark-only
  --benchmark-storage="$STORAGE"
  --benchmark-json="$JSON_OUT"
  --benchmark-columns=min,mean,median,stddev,iqr,ops
)

if [ -n "$SAVE_NAME" ]; then
  ARGS+=(--benchmark-save="$SAVE_NAME")
fi

if [ -n "$COMPARE_NAME" ]; then
  if [[ "$COMPARE_NAME" =~ ^[0-9]+$ || "$COMPARE_NAME" == *"*"* ]]; then
    COMPARE_PATTERN="$COMPARE_NAME"
  else
    COMPARE_PATTERN="*_${COMPARE_NAME}"
  fi
  ARGS+=(--benchmark-compare="$COMPARE_PATTERN")
  if [ "$NO_FAIL" != "true" ]; then
    ARGS+=(--benchmark-compare-fail="mean:${FAIL_PCT}%")
  fi
fi

PYTHONPATH="$(pwd)/apps/observe-perf:$(pwd)/apps/api${PYTHONPATH:+:$PYTHONPATH}" \
  uv run --project apps/api pytest "${ARGS[@]}"
