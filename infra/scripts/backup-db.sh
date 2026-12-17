#!/usr/bin/env bash
# Outcometrik synthetic/demo PostgreSQL backup script (OPS-02).
# Creates a PostgreSQL custom-format (.dump) backup and SHA-256 checksum
# without printing credentials to stdout or stderr.

set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

DB_NAME="${POSTGRES_DB:-outcometrik}"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_USER="${POSTGRES_USER:-outcometrik}"
OUTPUT_DIR="${BACKUP_OUTPUT_DIR:-${REPO_ROOT}/infra/backups}"
OUTPUT_FILE=""
PREFIX="outcometrik"

usage() {
  cat <<'EOF'
Usage: backup-db.sh [OPTIONS]

Dump a synthetic/demo PostgreSQL database in custom format (pg_dump -Fc)
and write an accompanying .sha256 checksum file.

Options:
  --db NAME           Target PostgreSQL database name (default: $POSTGRES_DB or outcometrik)
  --host HOST         PostgreSQL host or socket dir (default: $POSTGRES_HOST or localhost)
  --port PORT         PostgreSQL port (default: $POSTGRES_PORT or 5432)
  --user USER         PostgreSQL user (default: $POSTGRES_USER or outcometrik)
  --output-dir DIR    Directory for backup artifacts (default: infra/backups)
  --output-file PATH  Explicit output .dump file path (overrides --output-dir/--prefix)
  --prefix NAME       Filename prefix (default: outcometrik)
  -h, --help          Show this help message and exit

Authentication:
  Supply credentials via PGPASSWORD, POSTGRES_PASSWORD, or ~/.pgpass.
  Credentials are never printed to stdout or stderr.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --db)
      DB_NAME="${2:?--db requires a value}"
      shift 2
      ;;
    --host)
      DB_HOST="${2:?--host requires a value}"
      shift 2
      ;;
    --port)
      DB_PORT="${2:?--port requires a value}"
      shift 2
      ;;
    --user)
      DB_USER="${2:?--user requires a value}"
      shift 2
      ;;
    --output-dir)
      OUTPUT_DIR="${2:?--output-dir requires a value}"
      shift 2
      ;;
    --output-file)
      OUTPUT_FILE="${2:?--output-file requires a value}"
      shift 2
      ;;
    --prefix)
      PREFIX="${2:?--prefix requires a value}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

for cmd in pg_dump sha256sum; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "ERROR: Required command '${cmd}' is not installed." >&2
    exit 1
  fi
done

if [[ -z "${OUTPUT_FILE}" ]]; then
  mkdir -p "${OUTPUT_DIR}"
  TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  OUTPUT_FILE="${OUTPUT_DIR}/${PREFIX}_${DB_NAME}_${TIMESTAMP}.dump"
else
  mkdir -p "$(dirname "${OUTPUT_FILE}")"
fi

CHECKSUM_FILE="${OUTPUT_FILE}.sha256"

# Forward POSTGRES_PASSWORD to libpq without ever echoing it.
if [[ -z "${PGPASSWORD:-}" && -n "${POSTGRES_PASSWORD:-}" ]]; then
  export PGPASSWORD="${POSTGRES_PASSWORD}"
fi

START_MS="$(date +%s%3N)"

pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --username="${DB_USER}" \
  --dbname="${DB_NAME}" \
  --file="${OUTPUT_FILE}"

END_MS="$(date +%s%3N)"
DURATION_MS=$((END_MS - START_MS))

(
  cd "$(dirname "${OUTPUT_FILE}")"
  sha256sum "$(basename "${OUTPUT_FILE}")" > "$(basename "${CHECKSUM_FILE}")"
)

DUMP_BYTES="$(wc -c < "${OUTPUT_FILE}" | tr -d '[:space:]')"
DUMP_SHA256="$(awk '{print $1}' "${CHECKSUM_FILE}")"

echo "BACKUP_STATUS=ok"
echo "BACKUP_DB=${DB_NAME}"
echo "BACKUP_FILE=${OUTPUT_FILE}"
echo "BACKUP_CHECKSUM_FILE=${CHECKSUM_FILE}"
echo "BACKUP_SHA256=${DUMP_SHA256}"
echo "BACKUP_BYTES=${DUMP_BYTES}"
echo "BACKUP_DURATION_MS=${DURATION_MS}"
