#!/usr/bin/env bash
# Capture CPU flamegraphs or speedscope profiles with py-spy against a running
# Gunicorn worker PID or an observe-perf / Python command.
#
# Usage:
#   ./performance/scripts/profile-cpu.sh --pid <PID> [--duration 30] [--rate 100] [--format flamegraph|speedscope] [--name label]
#   ./performance/scripts/profile-cpu.sh [--rate 100] [--format flamegraph|speedscope] [--name label] -- <command...>
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

PID=""
DURATION="30"
RATE="100"
FORMAT="flamegraph"
NAME="cpu-profile"
OUTPUT_DIR="performance/results/profiles"
SUBPROCESSES=false
CMD=()

usage() {
  cat <<'EOF'
Usage: ./performance/scripts/profile-cpu.sh [options] [-- <command...>]

Modes (pick one):
  --pid <PID>              Attach to a running Python/Gunicorn worker process
  -- <command...>          Launch and profile a command (e.g., observe-perf benchmark)

Options:
  --duration <seconds>     Recording duration in --pid mode (default: 30)
  --rate <hz>              Sampling rate in Hz (default: 100)
  --format <type>          Output format: flamegraph | speedscope (default: flamegraph)
  --name <label>           Output filename prefix (default: cpu-profile)
  --output-dir <dir>       Output directory (default: performance/results/profiles)
  --subprocesses           Profile child processes as well
  -h, --help               Show this help message

Examples:
  ./performance/scripts/profile-cpu.sh --pid "$(pgrep -f 'gunicorn.*config.wsgi' | head -n1)" --duration 30 --name gunicorn-load
  ./performance/scripts/profile-cpu.sh --name scoring-bench -- uv --directory apps/api run pytest -m benchmark -k scoring
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --pid)
      [ $# -ge 2 ] || { echo "Missing value for --pid" >&2; exit 2; }
      PID="$2"
      shift 2
      ;;
    --duration)
      [ $# -ge 2 ] || { echo "Missing value for --duration" >&2; exit 2; }
      DURATION="$2"
      shift 2
      ;;
    --rate)
      [ $# -ge 2 ] || { echo "Missing value for --rate" >&2; exit 2; }
      RATE="$2"
      shift 2
      ;;
    --format)
      [ $# -ge 2 ] || { echo "Missing value for --format" >&2; exit 2; }
      FORMAT="$2"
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
    --subprocesses)
      SUBPROCESSES=true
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

case "$FORMAT" in
  flamegraph) EXT="svg" ;;
  speedscope) EXT="speedscope.json" ;;
  *)
    echo "Invalid --format '$FORMAT'. Expected 'flamegraph' or 'speedscope'." >&2
    exit 2
    ;;
esac

if [ -n "$PID" ] && [ ${#CMD[@]} -gt 0 ]; then
  echo "Specify either --pid or -- <command...>, not both." >&2
  exit 2
fi

if [ -z "$PID" ] && [ ${#CMD[@]} -eq 0 ]; then
  echo "You must specify either --pid <PID> or -- <command...>." >&2
  usage >&2
  exit 2
fi

if ! command -v py-spy >/dev/null 2>&1; then
  echo "py-spy not found on PATH. Install with: uv tool install py-spy" >&2
  exit 127
fi

mkdir -p "$OUTPUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${OUTPUT_DIR}/${NAME}-${STAMP}.${EXT}"

ARGS=(record -o "$OUT_FILE" --format "$FORMAT" --rate "$RATE")
if [ "$SUBPROCESSES" = true ]; then
  ARGS+=(--subprocesses)
fi

if [ -n "$PID" ]; then
  echo "Recording py-spy CPU profile for PID ${PID} (${DURATION}s @ ${RATE}Hz) -> ${OUT_FILE}"
  py-spy "${ARGS[@]}" --pid "$PID" --duration "$DURATION"
else
  echo "Recording py-spy CPU profile for command (${RATE}Hz) -> ${OUT_FILE}"
  py-spy "${ARGS[@]}" -- "${CMD[@]}"
fi

echo "CPU profile written to ${OUT_FILE}"
