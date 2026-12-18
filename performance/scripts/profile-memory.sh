#!/usr/bin/env bash
# Capture memory allocation profiles (flamegraph HTML + summary stats) with Memray
# for memory-heavy Outcometrik flows (CSV import, scoring, export) or custom commands.
#
# Usage:
#   ./performance/scripts/profile-memory.sh --flow <csv-import|scoring|export> [--name label]
#   ./performance/scripts/profile-memory.sh [--name label] [--native] -- <command...>
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

FLOW=""
NAME=""
OUTPUT_DIR="performance/results/profiles"
NATIVE=false
CMD=()

usage() {
  cat <<'EOF'
Usage: ./performance/scripts/profile-memory.sh [options] [-- <command...>]

Modes (pick one):
  --flow <name>            Run a built-in memory-heavy benchmark flow:
                             csv-import | scoring | export
  -- <command...>          Run an arbitrary Python command under Memray

Options:
  --name <label>           Output filename prefix (default: memray-<flow|custom>)
  --output-dir <dir>       Output directory (default: performance/results/profiles)
  --native                 Include native C/C++ extension stack frames
  -h, --help               Show this help message

Examples:
  ./performance/scripts/profile-memory.sh --flow scoring
  ./performance/scripts/profile-memory.sh --flow csv-import --name csv-import-v2
  ./performance/scripts/profile-memory.sh --name custom-probe -- -m observe_perf.measure --probes scoring
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --flow)
      [ $# -ge 2 ] || { echo "Missing value for --flow" >&2; exit 2; }
      FLOW="$2"
      shift 2
      ;;
    --name)
      [ $# -ge 2 ] || { echo "Missing value for --name" >&2; exit 2; }
      NAME="$2"
      shift 2
      ;;
    --output-dir)
      [ $# -ge 2 ] || { echo "Missing value for --output-dir" >&2; exit 2; }
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --native)
      NATIVE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      CMD=("$@")
      break
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [ -n "$FLOW" ] && [ ${#CMD[@]} -gt 0 ]; then
  echo "Specify either --flow or -- <command...>, not both." >&2
  exit 2
fi

if [ -z "$FLOW" ] && [ ${#CMD[@]} -eq 0 ]; then
  echo "You must specify either --flow <csv-import|scoring|export> or -- <command...>." >&2
  usage >&2
  exit 2
fi

if ! command -v memray >/dev/null 2>&1; then
  echo "memray not found on PATH. Install with: uv tool install memray" >&2
  exit 127
fi

if [ -n "$FLOW" ]; then
  case "$FLOW" in
    csv-import)
      CMD=(-m pytest -m benchmark -k "csv" apps/observe-perf/observe_perf/test_benchmarks.py)
      ;;
    scoring)
      CMD=(-m pytest -m benchmark -k "scoring or kernel" apps/observe-perf/observe_perf/test_benchmarks.py)
      ;;
    export)
      CMD=(-m pytest -k "export" apps/api/reports/)
      ;;
    *)
      echo "Unknown --flow '$FLOW'. Expected one of: csv-import, scoring, export." >&2
      exit 2
      ;;
  esac
  NAME="${NAME:-memray-${FLOW}}"
else
  NAME="${NAME:-memray-custom}"
fi

mkdir -p "$OUTPUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE_PATH="${OUTPUT_DIR}/${NAME}-${STAMP}"
BIN_FILE="${BASE_PATH}.bin"
FLAMEGRAPH_FILE="${BASE_PATH}-flamegraph.html"
STATS_FILE="${BASE_PATH}-stats.txt"

RUN_ARGS=(run --force -o "$BIN_FILE")
if [ "$NATIVE" = true ]; then
  RUN_ARGS+=(--native)
fi

echo "Running Memray memory profile -> ${BIN_FILE}"
memray "${RUN_ARGS[@]}" "${CMD[@]}"

echo "Generating Memray flamegraph -> ${FLAMEGRAPH_FILE}"
memray flamegraph --force -o "$FLAMEGRAPH_FILE" "$BIN_FILE"

echo "Generating Memray stats summary -> ${STATS_FILE}"
memray stats "$BIN_FILE" > "$STATS_FILE"

echo "Memray artifacts written:"
echo "  Binary:     ${BIN_FILE}"
echo "  Flamegraph: ${FLAMEGRAPH_FILE}"
echo "  Stats:      ${STATS_FILE}"
