# Audit Trail, Redaction & Synthetic Recovery Runbook (OPS-02)

**Traceability:** OPS-02 (`#31`), Epic `#15` (EPIC-07), PRD §11.6.  
**Audience:** Administrators and operators verifying accountability and synthetic-data recoverability.

---

## 1. Canonical Auditable Event Catalogue

All sensitive mutations across Outcometrik emit an append-only `AuditEvent` (`libs/modules/access/access/models.py`) inside the same `@transaction.atomic` block as the domain mutation, ensuring failed or rolled-back operations never leave orphan audit records.

The canonical action registry is defined in `libs/modules/access/access/audit.py` (`AuditAction` / `CANONICAL_AUDIT_EVENTS`):

| Action | Category | Trigger | Scope Kind | Recorded Metadata Fields (Non-PII Identifiers/Counts) |
| :--- | :--- | :--- | :--- | :--- |
| `role.assigned` | `access` | `access.services.assign`, `CoordinatorAccountsView`, `bootstrap_access` | `institution\|program\|offering` | `assignment_id`, `role`, `capability` |
| `role.revoked` | `access` | `access.services.revoke` | `institution\|program\|offering` | `assignment_id` |
| `capability.granted` | `access` | `access.services.assign` | `institution\|program\|offering` | `assignment_id`, `role`, `capability` |
| `capability.revoked` | `access` | `access.services.revoke` | `institution\|program\|offering` | `assignment_id` |
| `account.created` | `access` | `access.administration.create_account`, `CoordinatorAccountsView` | `institution\|program\|offering` | `username`, `pending` |
| `account.activated` | `access` | `ActivateAccountView` | `institution\|program\|offering` | `username` |
| `grades.updated` | `grades` | `GradeService.create`, `GradeService.correct`, `GradeService.bulk_save` | `offering` | `operation`, `offering_id`, `grade_id`, `assessment_id`, `batch_id`, `enrollment_id`, `version`, `old_state`, `new_state`, `released`, `created_count`, `updated_count`, `unchanged_count`, `resulting_input_revision` |
| `grades.released` | `grades` | `GradeBatchService.release` | `offering` | `batch_id`, `offering_id`, `program_id`, `grade_count` |
| `grades.csv_imported` | `grades` | `GradeImportService.apply` | `offering` | `offering_id`, `program_id`, `batch_id`, `file_checksum`, `sanitized_filename`, `total_rows`, `created_count`, `updated_count`, `unchanged_count`, `resulting_input_revision` |
| `grades.exported` | `grades` | `access.services.sensitive_export` | `institution\|program\|offering` | `count` |
| `roster.csv_imported` | `roster` | `RosterImportService.apply` | `offering` | `offering_id`, `program_id`, `file_checksum`, `sanitized_filename`, `total_rows`, `enrolled_count`, `duplicate_count`, `invalid_count`, `resulting_input_revision` |
| `outcomes.published` | `publication` | `PublicationService.publish` | `program\|offering` | `publication_id`, `run_id`, `program_id`, `offering_id`, `term_id`, `audience`, `series_version`, `po_set_version`, `input_hash`, `idempotency_key` |
| `policy.decided` | `governance` | `PolicyDecisionService.decide` | `program` | `decision_id`, `program_id`, `question_key`, `revision`, `status`, `selected_option`, `effective_version`, `linked_tests` |
| `syllabus.approved` | `governance` | `SyllabusService.approve` | `offering` | `syllabus_id`, `offering_id`, `program_id`, `version`, `po_set_version` |
| `po_set.activated` | `governance` | `ProgramOutcomeSetService.activate` | `program` | `po_set_id`, `program_id`, `version`, `effective_date` |
| `reports.exported` | `publication` | `ReportExportService.export` | `program\|offering` | `publication_id`, `run_id`, `format`, `kind`, `rows`, `evidence`, `bytes` |

### Immutability & Scoped Read Access
- **Immutability (Defense-in-Depth):**
  1. ORM level: `AuditEvent.save()` rejects updates to existing rows, `AuditEvent.delete()` raises `ValidationError`, and `AppendOnlyQuerySet` blocks `.update()`, `.delete()`, and `.bulk_update()`.
  2. Database level: migration `access/migrations/0003_audit_immutable.py` installs the `access_audit_immutable` trigger (`BEFORE UPDATE OR DELETE ON access_auditevent`) on PostgreSQL (and equivalent `UPDATE`/`DELETE` triggers on SQLite), blocking raw SQL tampering.
- **Scoped Read Authorization:**
  - `GET /api/access/audit/` (`AuditEventsView`) and `GET /api/access/dashboard/` (`DashboardView`) require authentication and `access.manage` capability.
  - Operators in Institution A can only query scopes within Institution A's hierarchy; requesting Institution B's scope returns `403 Forbidden`. Unprivileged roles (instructors, students) and unauthenticated callers receive `403 Forbidden`.
  - Responses include `Cache-Control: no-store`.

---

## 2. Metadata & Log Redaction Rules

Implemented in `libs/modules/access/access/audit.py` and wired into `AuditEvent.save()` and `apps/api/config/telemetry.py`:

- **Sensitive keys masked to `[REDACTED]`:** any metadata key or extra log attribute containing `password`, `passwd`, `pwd`, `secret`, `token`, `authorization`, `cookie`, `csrf`, `session`, `api_key`, `apikey`, `access_key`, `private_key`, `secret_key`, `signing_key`, `encryption_key`, `credential`, `bearer`, `pgpassword`, or `database_url` (case-insensitive, hyphen/space normalized). Benign identifiers (`idempotency_key`, `question_key`, `file_checksum`) are preserved.
- **Inline text redaction (`redact_sensitive_text`):** masks `Bearer`/`Basic` tokens, embedded URL credentials (`postgresql://user:pass@host`), and `key=value` secret pairs in string metadata values, structured JSON log messages (`JsonTraceFormatter`), and formatted exception tracebacks.
- **Logging filter (`SensitiveDataRedactionFilter`):** attached to root logging handlers when telemetry JSON logging is enabled.
- **No raw student PII in grade audit metadata:** grade mutations store UUIDs (`grade_id`, `enrollment_id`, `assessment_id`, `batch_id`), states, versions, and counts — never student full names, emails, or raw numeric scores.

---

## 3. Synthetic Backup, Restore & Recovery Rehearsal Runbook

All scripts live in `infra/scripts/` and are non-interactive, credential-safe (never print `PGPASSWORD`/`POSTGRES_PASSWORD`), and write dump artifacts to gitignored `infra/backups/`.

### 3.1 Create a Synthetic Backup (`backup-db.sh`)
```bash
# Supply credentials via PGPASSWORD, POSTGRES_PASSWORD, or ~/.pgpass
./infra/scripts/backup-db.sh \
  --db outcometrik \
  --host localhost \
  --port 5432 \
  --user outcometrik
```
- Uses `pg_dump --format=custom --no-owner --no-privileges` (`.dump`).
- Generates a companion `<file>.sha256` checksum file.
- Outputs `BACKUP_STATUS=ok`, file path, byte size, SHA-256 checksum, and duration.

### 3.2 Restore & Verify Integrity (`restore-db.sh`)
```bash
./infra/scripts/restore-db.sh \
  --dump infra/backups/<filename>.dump \
  --target-db outcometrik_recovery_test \
  --confirm-overwrite \
  --host localhost \
  --port 5432 \
  --user outcometrik
```
- **Safety guards:** refuses to run without explicit `--target-db` and `--confirm-overwrite`, refuses protected database names (`production`, `prod`), and verifies the `.sha256` checksum before calling `pg_restore --clean --if-exists --exit-on-error`.
- **Post-restore verification:**
  1. Queries row counts across all 11 core tables.
  2. Verifies `pg_trigger` entry `access_audit_immutable` is present and enabled (`tgenabled IN ('O', 'A')`).
  3. Runs `python manage.py migrate --check` and `python manage.py check` against the restored database.
  4. Optionally probes `--health-url` (e.g. `http://127.0.0.1:8000/api/health/status`) for HTTP `200`.

### 3.3 Full Automated Recovery Rehearsal (`rehearse-recovery.sh`)
Run against a local/Docker PostgreSQL instance:
```bash
./infra/scripts/rehearse-recovery.sh \
  --target-db outcometrik_recovery_test \
  --host localhost \
  --port 5432 \
  --user outcometrik
```
Or run completely self-contained using an ephemeral local PostgreSQL cluster (requires `initdb`/`pg_ctl` on `PATH`):
```bash
./infra/scripts/rehearse-recovery.sh --ephemeral-pg
```
The rehearsal executes:
1. Recreates isolated `outcometrik_recovery_test`, runs `migrate --noinput` and `seed_demo` (with an ephemeral generated synthetic password).
2. Captures pre-backup table counts and a deterministic SHA-256 digest of all `access_auditevent` rows.
3. Runs `backup-db.sh`.
4. Simulates catastrophic data loss (`DROP DATABASE` + `CREATE DATABASE`).
5. Runs `restore-db.sh --confirm-overwrite`.
6. Asserts 100% parity on all table counts and the `AuditEvent` SHA-256 digest.
7. Actively tests the `access_audit_immutable` trigger by attempting an `UPDATE` and asserting PostgreSQL rejects it.
8. Probes `/api/health/status` via Django's test client against the restored database and asserts HTTP `200 {"status": "ok"}`.

---

## 4. Recorded Rehearsal Evidence

Executed on **2026-12-17T17:06:21Z** via `./infra/scripts/rehearse-recovery.sh --ephemeral-pg`:

| Metric / Invariant | Recorded Result |
| :--- | :--- |
| **PostgreSQL Version** | `18.6` |
| **Target Database** | `outcometrik_recovery_test` (isolated ephemeral cluster) |
| **Backup Format & Size** | Custom format (`pg_dump -Fc`), `494,319` bytes (~483 KB) |
| **Backup SHA-256** | `831ff3d8f7ba3df4e5ef8b5473ba8c93f855ce6de5d70b7478462f9249502328` |
| **Backup Duration** | `130 ms` |
| **Restore Duration** | `214 ms` |
| **Audit Digest SHA-256 (Pre = Post)** | `2853ad057758f1a381c3f07e5bd117b3f28557b5f4be3805e37529e9f688e91c` (**100% match**) |
| **Audit Immutability Trigger** | Present (`access_audit_immutable`) & active `UPDATE` test blocked |
| **Django Migrations & System Check** | `migrate --check` and `check` passed |
| **Application Health Endpoint** | `GET /api/health/status` -> `200 {"status": "ok"}` |
| **Secrets Leaked to Output** | None (`0` credentials printed; synthetic seed password unset immediately) |

**Verified Table Counts (Pre-Backup == Post-Restore):**

| Table | Row Count |
| :--- | ---: |
| `auth_user` | 48 |
| `access_scope` | 10 |
| `access_roleassignment` | 231 |
| `access_directcapabilitygrant` | 3 |
| `access_auditevent` | 421 |
| `academic_institution` | 1 |
| `academic_program` | 2 |
| `academic_courseoffering` | 7 |
| `academic_enrollment` | 221 |
| `academic_grade` | 396 |
| `academic_publication` | 6 |

---

## 5. Honest Limitations & Production Roadmap

This rehearsal validates **synthetic-data logical backup and restore** for development, demo, and pilot readiness (PRD §11.6). It is **not** a complete production disaster-recovery architecture. Production deployment additionally requires:

1. **Point-in-Time Recovery (PITR) & WAL Archiving:** Logical `pg_dump` captures a point-in-time snapshot only (RPO equals backup interval). Production requires continuous WAL archiving (e.g. `pgBackRest`, `WAL-G`, or managed RDS/Cloud SQL automated PITR).
2. **Off-Site Encrypted Storage & Key Management:** Local `infra/backups/` files are unencrypted on the host filesystem. Production backups must be encrypted at rest (AES-256 / KMS), replicated off-site to an immutable object store (S3 Object Lock / WORM), and governed by retention policies.
3. **Zero-Downtime / Multi-Node Failover:** This rehearsal targets a single PostgreSQL node with brief downtime during drop/recreate. Production HA requires streaming replicas and tested failover procedures.
4. **External Log Aggregation & SIEM Forwarding:** Redaction is enforced at the application/formatter layer (`JsonTraceFormatter` + `SensitiveDataRedactionFilter`), but production deployments should also ship audit events and redacted structured logs to an external write-once log sink.
