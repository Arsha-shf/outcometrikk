# OPS-02 — Audit sensitive changes and rehearse recovery

**Blocked by:** BOOT-01, OPS-01, AUTH-01.
**Status:** Implemented (`#31`, Ref: `#15`).

## Epic and PRD traceability

- **Epic:** EPIC-07 (`#15`).
- **PRD:** PRD §11.6.
- **Out of scope:** No broader permissions, external SIS/LMS, or unapproved policy defaults.

## User story

As an Administrator, I want to inspect an audit trail and restore the demo from backup, so that I can establish accountable changes and recoverability.

## Acceptance criteria

- **Scenario:** Given a sensitive grade, permission or publication change occurs, When an authorized operator reviews the event and restores a synthetic-data backup, Then actor/time/target/action are traceable and the demo dataset returns to a usable state without exposing secrets.

## Contracts and validation

- **Canonical audit registry:** `libs/modules/access/access/audit.py` (`AuditAction`, `CANONICAL_AUDIT_EVENTS`) enumerates all sensitive access, grade, roster, publication, and governance actions.
- **Atomic immutable emission:** Sensitive mutations in `access/services.py`, `access/administration.py`, `academic/services/grades.py`, `academic/services/grade_import.py`, `academic/services/roster_import.py`, `academic/services/publications.py`, `academic/services/policy_decisions.py`, `academic/services/syllabi.py`, `academic/services/outcomes.py`, and `reports/services.py` record append-only `AuditEvent` rows inside `@transaction.atomic` blocks. Failed/rolled-back mutations leave zero orphan events.
- **Metadata & log redaction:** `AuditEvent.save()` automatically runs `sanitize_audit_metadata()`, and `apps/api/config/telemetry.py` (`JsonTraceFormatter` + `SensitiveDataRedactionFilter`) masks secrets, tokens, cookies, and database URLs before emitting logs.
- **Scoped read API:** `GET /api/access/audit/` (`AuditEventsView`) and `GET /api/access/dashboard/` enforce `access.manage` scope isolation with `Cache-Control: no-store`.
- **Synthetic backup & restore tooling:** `infra/scripts/backup-db.sh`, `infra/scripts/restore-db.sh`, and `infra/scripts/rehearse-recovery.sh` use PostgreSQL custom format (`pg_dump -Fc` / `pg_restore`), SHA-256 checksum verification, explicit overwrite confirmation, and post-restore schema/trigger/health verification.
- **Runbook & rehearsal evidence:** See [docs/runbooks/audit-and-recovery.md](../runbooks/audit-and-recovery.md) for the complete event catalogue, step-by-step recovery commands, recorded PostgreSQL 18.6 rehearsal metrics, and production limitations.

## Implementation tasks

- [x] Define auditable event set; redact logs; document synthetic backup/restore rehearsal; record evidence and limitations.
- [x] Add focused automated tests for success, failure, and scope denial (`apps/api/academic/test_ops02_audit_and_recovery.py`).
- [x] Document contract and recovery runbook (`docs/runbooks/audit-and-recovery.md`).
