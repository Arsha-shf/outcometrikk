#!/usr/bin/env bash
# End-to-end automated synthetic backup & restore recovery rehearsal (OPS-02).
# Seeds synthetic demo data into an isolated database (outcometrik_recovery_test),
# captures pre-backup counts & audit digest, runs backup-db.sh, simulates data loss
# (drop & recreate DB), runs restore-db.sh, and asserts 100% invariant parity + app health.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

TARGET_DB="outcometrik_recovery_test"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_USER="${POSTGRES_USER:-outcometrik}"
BACKUP_DIR="${BACKUP_OUTPUT_DIR:-${REPO_ROOT}/infra/backups}"
EPHEMERAL_PG="false"
KEEP_DB="false"
KEEP_BACKUP="false"

EPHEMERAL_PGDATA=""
EPHEMERAL_SOCK=""
DUMP_FILE=""

usage() {
  cat <<'EOF'
Usage: rehearse-recovery.sh [OPTIONS]

Run a full, automated synthetic-data backup & restore recovery rehearsal against
an isolated PostgreSQL database (default: outcometrik_recovery_test).

Options:
  --target-db NAME    Isolated rehearsal database name (default: outcometrik_recovery_test)
  --host HOST         PostgreSQL host or socket dir (default: $POSTGRES_HOST or localhost)
  --port PORT         PostgreSQL port (default: $POSTGRES_PORT or 5432)
  --user USER         PostgreSQL user (default: $POSTGRES_USER or outcometrik)
  --backup-dir DIR    Directory for temporary dump files (default: infra/backups)
  --ephemeral-pg      Spin up a temporary local PostgreSQL cluster via initdb/pg_ctl
  --keep-db           Do not drop the isolated rehearsal DB after completion
  --keep-backup       Do not remove the rehearsal .dump/.sha256 files after completion
  -h, --help          Show this help message and exit

Authentication:
  Supply credentials via PGPASSWORD, POSTGRES_PASSWORD, or ~/.pgpass (not needed with --ephemeral-pg).
  Credentials and synthetic seed passwords are never printed to stdout or stderr.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-db)
      TARGET_DB="${2:?--target-db requires a value}"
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
    --backup-dir)
      BACKUP_DIR="${2:?--backup-dir requires a value}"
      shift 2
      ;;
    --ephemeral-pg)
      EPHEMERAL_PG="true"
      shift
      ;;
    --keep-db)
      KEEP_DB="true"
      shift
      ;;
    --keep-backup)
      KEEP_BACKUP="true"
      shift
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

if [[ "${TARGET_DB}" == "outcometrik" || "${TARGET_DB}" == "production" || "${TARGET_DB}" == "prod" || "${TARGET_DB}" == "postgres" ]]; then
  echo "ERROR: Refusing to run destructive rehearsal against '${TARGET_DB}'. Use an isolated database name." >&2
  exit 2
fi

cleanup() {
  local exit_code=$?
  if [[ "${KEEP_BACKUP}" != "true" && -n "${DUMP_FILE}" ]]; then
    rm -f "${DUMP_FILE}" "${DUMP_FILE}.sha256"
  fi
  if [[ "${EPHEMERAL_PG}" == "true" && -n "${EPHEMERAL_PGDATA}" ]]; then
    if [[ -f "${EPHEMERAL_PGDATA}/postmaster.pid" ]]; then
      pg_ctl -D "${EPHEMERAL_PGDATA}" -m immediate stop >/dev/null 2>&1 || true
    fi
    rm -rf "${EPHEMERAL_PGDATA}" "${EPHEMERAL_SOCK}"
  elif [[ "${KEEP_DB}" != "true" && -n "${TARGET_DB}" ]]; then
    psql --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" --dbname="postgres" \
      -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TARGET_DB}' AND pid <> pg_backend_pid();" \
      >/dev/null 2>&1 || true
    dropdb --if-exists --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" "${TARGET_DB}" >/dev/null 2>&1 || true
  fi
  exit "${exit_code}"
}
trap cleanup EXIT

if [[ "${EPHEMERAL_PG}" == "true" ]]; then
  for cmd in initdb pg_ctl createdb dropdb psql pg_dump pg_restore sha256sum; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "ERROR: Required command '${cmd}' is not installed." >&2
      exit 1
    fi
  done
  EPHEMERAL_PGDATA="$(mktemp -d /tmp/outcometrik-pgdata.XXXXXX)"
  EPHEMERAL_SOCK="$(mktemp -d /tmp/outcometrik-pgsock.XXXXXX)"
  DB_USER="$(id -un)"
  DB_HOST="127.0.0.1"
  DB_PORT="$(( 55000 + (RANDOM % 5000) ))"
  unset PGPASSWORD POSTGRES_PASSWORD || true

  initdb --pgdata="${EPHEMERAL_PGDATA}" --username="${DB_USER}" --auth=trust --encoding=UTF8 --no-locale >/dev/null 2>&1
  pg_ctl -D "${EPHEMERAL_PGDATA}" \
    -o "-k ${EPHEMERAL_SOCK} -p ${DB_PORT} -h 127.0.0.1" \
    -l "${EPHEMERAL_PGDATA}/postgres.log" \
    start >/dev/null
else
  for cmd in createdb dropdb psql pg_dump pg_restore sha256sum; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "ERROR: Required command '${cmd}' is not installed." >&2
      exit 1
    fi
  done
  if [[ -z "${PGPASSWORD:-}" && -n "${POSTGRES_PASSWORD:-}" ]]; then
    export PGPASSWORD="${POSTGRES_PASSWORD}"
  fi
fi

PG_VERSION="$(psql --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" --dbname="postgres" --tuples-only --no-align -c "SHOW server_version;")"

recreate_db() {
  psql --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" --dbname="postgres" \
    --set=ON_ERROR_STOP=1 >/dev/null <<SQL
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = '${TARGET_DB}' AND pid <> pg_backend_pid();
SQL
  dropdb --if-exists --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" "${TARGET_DB}"
  createdb --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" "${TARGET_DB}"
}

capture_invariants() {
  psql \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USER}" \
    --dbname="${TARGET_DB}" \
    --tuples-only \
    --no-align \
    --set=ON_ERROR_STOP=1 <<'SQL'
SELECT tbl || '=' || cnt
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
}

capture_audit_digest() {
  psql \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USER}" \
    --dbname="${TARGET_DB}" \
    --tuples-only \
    --no-align \
    --set=ON_ERROR_STOP=1 \
    -c "SELECT id || '|' || to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') || '|' || actor_id || '|' || scope_id || '|' || action FROM access_auditevent ORDER BY id;" \
    | sha256sum | awk '{print $1}'
}

run_django() {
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
      uv run python "$@"
    else
      python "$@"
    fi
  )
}

echo "=== OPS-02 Synthetic Backup & Restore Rehearsal ==="
echo "REHEARSAL_DATE_UTC=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "POSTGRES_VERSION=${PG_VERSION}"
echo "TARGET_DB=${TARGET_DB}"

# Step 1: Create fresh isolated DB, migrate, and seed synthetic demo dataset.
recreate_db
run_django manage.py migrate --noinput >/dev/null
SYNTHETIC_SEED_PW="Rehearsal-$(date +%s)-$$-Synthetic!"
DEMO_SEED_PASSWORD="${SYNTHETIC_SEED_PW}" run_django manage.py seed_demo >/dev/null
unset SYNTHETIC_SEED_PW

# Step 2: Capture pre-backup counts and audit digest.
PRE_COUNTS="$(capture_invariants)"
PRE_AUDIT_DIGEST="$(capture_audit_digest)"

# Step 3: Execute backup-db.sh.
BACKUP_OUTPUT="$(
  "${SCRIPT_DIR}/backup-db.sh" \
    --db "${TARGET_DB}" \
    --host "${DB_HOST}" \
    --port "${DB_PORT}" \
    --user "${DB_USER}" \
    --output-dir "${BACKUP_DIR}" \
    --prefix "rehearsal"
)"
DUMP_FILE="$(echo "${BACKUP_OUTPUT}" | awk -F= '/^BACKUP_FILE=/{print $2}')"
BACKUP_BYTES="$(echo "${BACKUP_OUTPUT}" | awk -F= '/^BACKUP_BYTES=/{print $2}')"
BACKUP_SHA256="$(echo "${BACKUP_OUTPUT}" | awk -F= '/^BACKUP_SHA256=/{print $2}')"
BACKUP_DURATION_MS="$(echo "${BACKUP_OUTPUT}" | awk -F= '/^BACKUP_DURATION_MS=/{print $2}')"

# Step 4: Simulate catastrophic data loss (drop & recreate target DB).
recreate_db

# Step 5: Restore using restore-db.sh with explicit confirmation and integrity checks.
RESTORE_OUTPUT="$(
  "${SCRIPT_DIR}/restore-db.sh" \
    --dump "${DUMP_FILE}" \
    --target-db "${TARGET_DB}" \
    --confirm-overwrite \
    --host "${DB_HOST}" \
    --port "${DB_PORT}" \
    --user "${DB_USER}"
)"
RESTORE_DURATION_MS="$(echo "${RESTORE_OUTPUT}" | awk -F= '/^RESTORE_DURATION_MS=/{print $2}')"

# Step 6: Capture post-restore counts and audit digest, then assert 100% parity.
POST_COUNTS="$(capture_invariants)"
POST_AUDIT_DIGEST="$(capture_audit_digest)"

if [[ "${PRE_COUNTS}" != "${POST_COUNTS}" ]]; then
  echo "ERROR: Pre-backup and post-restore table counts do not match!" >&2
  diff -u <(echo "${PRE_COUNTS}") <(echo "${POST_COUNTS}") >&2 || true
  exit 1
fi

if [[ "${PRE_AUDIT_DIGEST}" != "${POST_AUDIT_DIGEST}" ]]; then
  echo "ERROR: Pre-backup and post-restore AuditEvent digests do not match!" >&2
  exit 1
fi

# Step 7: Actively test AuditEvent immutability trigger on restored DB (must reject UPDATE).
if psql --host="${DB_HOST}" --port="${DB_PORT}" --username="${DB_USER}" --dbname="${TARGET_DB}" \
  --set=ON_ERROR_STOP=1 \
  -c "UPDATE access_auditevent SET action = 'tampered' WHERE id = (SELECT id FROM access_auditevent LIMIT 1);" \
  >/dev/null 2>&1; then
  echo "ERROR: AuditEvent immutability trigger failed to block UPDATE after restore!" >&2
  exit 1
fi

# Step 8: Verify Django /api/health/status returns HTTP 200 {"status": "ok"} against restored DB.
HEALTH_CHECK_RESULT="$(
  run_django -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()
from django.test import Client
resp = Client().get('/api/health/status')
assert resp.status_code == 200 and resp.json() == {'status': 'ok'}, f'Unexpected health response: {resp.status_code} {resp.content}'
print('ok')
"
)"
if [[ "${HEALTH_CHECK_RESULT}" != "ok" ]]; then
  echo "ERROR: Application health check failed after restore." >&2
  exit 1
fi

echo "BACKUP_BYTES=${BACKUP_BYTES}"
echo "BACKUP_SHA256=${BACKUP_SHA256}"
echo "BACKUP_DURATION_MS=${BACKUP_DURATION_MS}"
echo "RESTORE_DURATION_MS=${RESTORE_DURATION_MS}"
echo "AUDIT_DIGEST_SHA256=${POST_AUDIT_DIGEST}"
echo "AUDIT_DIGEST_MATCH=100%"
echo "AUDIT_IMMUTABILITY_ACTIVE_TEST=blocked_update_ok"
echo "APP_HEALTH_STATUS=200_ok"
echo "--- VERIFIED_TABLE_COUNTS ---"
echo "${POST_COUNTS}"
echo "REHEARSAL_STATUS=PASS"
