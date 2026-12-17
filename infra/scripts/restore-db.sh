#!/usr/bin/env bash
# Outcometrik synthetic/demo PostgreSQL restore & integrity verification script (OPS-02).
# Refuses to clobber a database without explicit --target-db and --confirm-overwrite,
# verifies SHA-256 checksum before restoring, and validates schema/trigger/app integrity.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

DUMP_FILE=""
CHECKSUM_FILE=""
TARGET_DB=""
CONFIRM_OVERWRITE="false"
SKIP_CHECKSUM="false"
SKIP_DJANGO_CHECK="false"
HEALTH_URL=""
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_USER="${POSTGRES_USER:-outcometrik}"

usage() {
  cat <<'EOF'
Usage: restore-db.sh --dump PATH --target-db NAME --confirm-overwrite [OPTIONS]

Verify a backup's SHA-256 checksum, restore it into the target PostgreSQL database
using pg_restore, and run post-restore integrity checks.

Required:
  --dump PATH          Path to PostgreSQL custom-format .dump file
  --target-db NAME     Explicit target PostgreSQL database name to restore into
  --confirm-overwrite  Required safety flag acknowledging target DB objects will be replaced

Options:
  --checksum-file PATH Path to .sha256 file (default: <dump>.sha256)
  --skip-checksum      Skip SHA-256 verification (not recommended)
  --skip-django-check  Skip Django migrate --check / system check
  --health-url URL     Optional HTTP health endpoint to probe after restore (e.g. http://127.0.0.1:8000/api/health/status)
  --host HOST          PostgreSQL host or socket dir (default: $POSTGRES_HOST or localhost)
  --port PORT          PostgreSQL port (default: $POSTGRES_PORT or 5432)
  --user USER          PostgreSQL user (default: $POSTGRES_USER or outcometrik)
  -h, --help           Show this help message and exit

Authentication:
  Supply credentials via PGPASSWORD, POSTGRES_PASSWORD, or ~/.pgpass.
  Credentials are never printed to stdout or stderr.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dump)
      DUMP_FILE="${2:?--dump requires a value}"
      shift 2
      ;;
    --checksum-file)
      CHECKSUM_FILE="${2:?--checksum-file requires a value}"
      shift 2
      ;;
    --target-db)
      TARGET_DB="${2:?--target-db requires a value}"
      shift 2
      ;;
    --confirm-overwrite)
      CONFIRM_OVERWRITE="true"
      shift
      ;;
    --skip-checksum)
      SKIP_CHECKSUM="true"
      shift
      ;;
    --skip-django-check)
      SKIP_DJANGO_CHECK="true"
      shift
      ;;
    --health-url)
      HEALTH_URL="${2:?--health-url requires a value}"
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

if [[ -z "${DUMP_FILE}" ]]; then
  echo "ERROR: --dump PATH is required." >&2
  usage >&2
  exit 2
fi

if [[ ! -f "${DUMP_FILE}" ]]; then
  echo "ERROR: Dump file not found: ${DUMP_FILE}" >&2
  exit 1
fi

if [[ -z "${TARGET_DB}" ]]; then
  echo "ERROR: Refusing to restore without explicit --target-db NAME." >&2
  exit 2
fi

if [[ "${CONFIRM_OVERWRITE}" != "true" ]]; then
  echo "ERROR: Refusing to clobber '${TARGET_DB}' without --confirm-overwrite." >&2
  exit 2
fi

if [[ "${TARGET_DB}" == "production" || "${TARGET_DB}" == "prod" ]]; then
  echo "ERROR: Refusing to restore synthetic backup into protected database name '${TARGET_DB}'." >&2
  exit 2
fi

for cmd in pg_restore psql sha256sum; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "ERROR: Required command '${cmd}' is not installed." >&2
    exit 1
  fi
done

if [[ "${SKIP_CHECKSUM}" != "true" ]]; then
  if [[ -z "${CHECKSUM_FILE}" ]]; then
    CHECKSUM_FILE="${DUMP_FILE}.sha256"
  fi
  if [[ ! -f "${CHECKSUM_FILE}" ]]; then
    echo "ERROR: Checksum file not found: ${CHECKSUM_FILE}" >&2
    exit 1
  fi
  (
    cd "$(dirname "${DUMP_FILE}")"
    sha256sum --check "$(basename "${CHECKSUM_FILE}")" >/dev/null
  )
  echo "CHECKSUM_VERIFIED=ok"
fi

if [[ -z "${PGPASSWORD:-}" && -n "${POSTGRES_PASSWORD:-}" ]]; then
  export PGPASSWORD="${POSTGRES_PASSWORD}"
fi

START_MS="$(date +%s%3N)"

pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --username="${DB_USER}" \
  --dbname="${TARGET_DB}" \
  "${DUMP_FILE}"

END_MS="$(date +%s%3N)"
DURATION_MS=$((END_MS - START_MS))

# Post-restore integrity check 1: verify core tables exist and gather counts.
psql \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --username="${DB_USER}" \
  --dbname="${TARGET_DB}" \
  --tuples-only \
  --no-align \
  --set=ON_ERROR_STOP=1 <<'SQL'
SELECT 'TABLE_COUNT_' || tbl || '=' || cnt
FROM (
  SELECT 'auth_user' AS tbl, COUNT(*) AS cnt FROM auth_user
  UNION ALL SELECT 'access_scope', COUNT(*) FROM access_scope
  UNION ALL SELECT 'access_roleassignment', COUNT(*) FROM access_roleassignment
  UNION ALL SELECT 'access_directcapabilitygrant', COUNT(*) FROM access_directcapabilitygrant
  UNION ALL SELECT 'access_auditevent', COUNT(*) FROM access_auditevent
  UNION ALL SELECT 'academic_institution', COUNT(*) FROM academic_institution
  UNION ALL SELECT 'academic_program', COUNT(*) FROM academic_program
  UNION ALL SELECT 'academic_courseoffering', COUNT(*) FROM academic_courseoffering
  UNION ALL SELECT 'academic_enrollment', COUNT(*) FROM academic_enrollment
  UNION ALL SELECT 'academic_grade', COUNT(*) FROM academic_grade
  UNION ALL SELECT 'academic_publication', COUNT(*) FROM academic_publication
) AS counts
ORDER BY tbl;
SQL

# Post-restore integrity check 2: verify AuditEvent immutability trigger is present and enabled.
TRIGGER_STATE="$(
  psql \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USER}" \
    --dbname="${TARGET_DB}" \
    --tuples-only \
    --no-align \
    --set=ON_ERROR_STOP=1 \
    -c "SELECT tgenabled FROM pg_trigger WHERE tgname = 'access_audit_immutable' AND NOT tgisinternal;"
)"

if [[ "${TRIGGER_STATE}" != "O" && "${TRIGGER_STATE}" != "A" ]]; then
  echo "ERROR: AuditEvent immutability trigger 'access_audit_immutable' is missing or disabled (state='${TRIGGER_STATE}')." >&2
  exit 1
fi
echo "AUDIT_IMMUTABILITY_TRIGGER=intact"

# Post-restore integrity check 3: verify Django migrations & system check against restored DB.
if [[ "${SKIP_DJANGO_CHECK}" != "true" && -f "${REPO_ROOT}/apps/api/manage.py" ]]; then
  (
    cd "${REPO_ROOT}/apps/api"
    export POSTGRES_DB="${TARGET_DB}"
    export POSTGRES_HOST="${DB_HOST}"
    export POSTGRES_PORT="${DB_PORT}"
    export POSTGRES_USER="${DB_USER}"
    export POSTGRES_PASSWORD="${PGPASSWORD:-}"
    export DJANGO_DB_ENGINE="django.db.backends.postgresql"
    export DJANGO_DEBUG="true"
    if command -v uv >/dev/null 2>&1; then
      uv run python manage.py migrate --check >/dev/null
      uv run python manage.py check >/dev/null
    else
      python manage.py migrate --check >/dev/null
      python manage.py check >/dev/null
    fi
  )
  echo "DJANGO_MIGRATIONS_AND_CHECK=ok"
fi

# Optional HTTP health probe when a live API server URL is provided.
if [[ -n "${HEALTH_URL}" ]]; then
  if ! command -v curl >/dev/null 2>&1; then
    echo "ERROR: curl is required for --health-url check." >&2
    exit 1
  fi
  HTTP_STATUS="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' "${HEALTH_URL}")"
  if [[ "${HTTP_STATUS}" != "200" ]]; then
    echo "ERROR: Health endpoint returned HTTP ${HTTP_STATUS} (expected 200)." >&2
    exit 1
  fi
  echo "HEALTH_ENDPOINT=ok"
fi

echo "RESTORE_STATUS=ok"
echo "RESTORE_TARGET_DB=${TARGET_DB}"
echo "RESTORE_DURATION_MS=${DURATION_MS}"
