"""Canonical auditable event registry, metadata sanitization, and log redaction (OPS-02)."""

from __future__ import annotations

import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Any

REDACTED_VALUE = "[REDACTED]"


class AuditAction(StrEnum):
    """Canonical sensitive auditable actions across Outcometrik."""

    # Access & permissions
    ROLE_ASSIGNED = "role.assigned"
    ROLE_REVOKED = "role.revoked"
    CAPABILITY_GRANTED = "capability.granted"
    CAPABILITY_REVOKED = "capability.revoked"
    ACCOUNT_CREATED = "account.created"
    ACCOUNT_ACTIVATED = "account.activated"

    # Grades & roster
    GRADES_UPDATED = "grades.updated"
    GRADES_RELEASED = "grades.released"
    GRADES_CSV_IMPORTED = "grades.csv_imported"
    GRADES_EXPORTED = "grades.exported"
    ROSTER_CSV_IMPORTED = "roster.csv_imported"

    # Publications & governance
    OUTCOMES_PUBLISHED = "outcomes.published"
    POLICY_DECIDED = "policy.decided"
    SYLLABUS_APPROVED = "syllabus.approved"
    PO_SET_ACTIVATED = "po_set.activated"
    REPORTS_EXPORTED = "reports.exported"


@dataclass(frozen=True)
class AuditEventSpec:
    """Metadata specification for a canonical auditable action."""

    action: AuditAction
    category: str
    scope_kind: str
    description: str
    metadata_fields: tuple[str, ...]


CANONICAL_AUDIT_EVENTS: dict[str, AuditEventSpec] = {
    AuditAction.ROLE_ASSIGNED.value: AuditEventSpec(
        action=AuditAction.ROLE_ASSIGNED,
        category="access",
        scope_kind="institution|program|offering",
        description="Scoped role assigned to a user.",
        metadata_fields=("assignment_id", "role", "capability"),
    ),
    AuditAction.ROLE_REVOKED.value: AuditEventSpec(
        action=AuditAction.ROLE_REVOKED,
        category="access",
        scope_kind="institution|program|offering",
        description="Scoped role revoked from a user.",
        metadata_fields=("assignment_id",),
    ),
    AuditAction.CAPABILITY_GRANTED.value: AuditEventSpec(
        action=AuditAction.CAPABILITY_GRANTED,
        category="access",
        scope_kind="institution|program|offering",
        description="Direct capability granted to a user in a scope.",
        metadata_fields=("assignment_id", "role", "capability"),
    ),
    AuditAction.CAPABILITY_REVOKED.value: AuditEventSpec(
        action=AuditAction.CAPABILITY_REVOKED,
        category="access",
        scope_kind="institution|program|offering",
        description="Direct capability revoked from a user.",
        metadata_fields=("assignment_id",),
    ),
    AuditAction.ACCOUNT_CREATED.value: AuditEventSpec(
        action=AuditAction.ACCOUNT_CREATED,
        category="access",
        scope_kind="institution|program|offering",
        description="User account created within a managed scope.",
        metadata_fields=("username", "pending"),
    ),
    AuditAction.ACCOUNT_ACTIVATED.value: AuditEventSpec(
        action=AuditAction.ACCOUNT_ACTIVATED,
        category="access",
        scope_kind="institution|program|offering",
        description="Pending user account activated by an administrator.",
        metadata_fields=("username",),
    ),
    AuditAction.GRADES_UPDATED.value: AuditEventSpec(
        action=AuditAction.GRADES_UPDATED,
        category="grades",
        scope_kind="offering",
        description="Manual grade create, correction, or bulk gradebook save.",
        metadata_fields=(
            "operation",
            "offering_id",
            "grade_id",
            "assessment_id",
            "batch_id",
            "enrollment_id",
            "version",
            "old_state",
            "new_state",
            "released",
            "created_count",
            "updated_count",
            "unchanged_count",
            "resulting_input_revision",
        ),
    ),
    AuditAction.GRADES_RELEASED.value: AuditEventSpec(
        action=AuditAction.GRADES_RELEASED,
        category="grades",
        scope_kind="offering",
        description="Grade batch released to students and calculation inputs.",
        metadata_fields=("batch_id", "offering_id", "program_id", "grade_count"),
    ),
    AuditAction.GRADES_CSV_IMPORTED.value: AuditEventSpec(
        action=AuditAction.GRADES_CSV_IMPORTED,
        category="grades",
        scope_kind="offering",
        description="Atomic CSV grade import applied to an offering.",
        metadata_fields=(
            "offering_id",
            "program_id",
            "batch_id",
            "file_checksum",
            "sanitized_filename",
            "total_rows",
            "created_count",
            "updated_count",
            "unchanged_count",
            "resulting_input_revision",
        ),
    ),
    AuditAction.GRADES_EXPORTED.value: AuditEventSpec(
        action=AuditAction.GRADES_EXPORTED,
        category="grades",
        scope_kind="institution|program|offering",
        description="Scope-bound sensitive grade export serialized.",
        metadata_fields=("count",),
    ),
    AuditAction.ROSTER_CSV_IMPORTED.value: AuditEventSpec(
        action=AuditAction.ROSTER_CSV_IMPORTED,
        category="roster",
        scope_kind="offering",
        description="Atomic CSV roster import applied to an offering.",
        metadata_fields=(
            "offering_id",
            "program_id",
            "file_checksum",
            "sanitized_filename",
            "total_rows",
            "enrolled_count",
            "duplicate_count",
            "invalid_count",
            "resulting_input_revision",
        ),
    ),
    AuditAction.OUTCOMES_PUBLISHED.value: AuditEventSpec(
        action=AuditAction.OUTCOMES_PUBLISHED,
        category="publication",
        scope_kind="program|offering",
        description="Immutable outcome calculation snapshot published.",
        metadata_fields=(
            "publication_id",
            "run_id",
            "program_id",
            "offering_id",
            "term_id",
            "audience",
            "series_version",
            "po_set_version",
            "input_hash",
            "idempotency_key",
        ),
    ),
    AuditAction.POLICY_DECIDED.value: AuditEventSpec(
        action=AuditAction.POLICY_DECIDED,
        category="governance",
        scope_kind="program",
        description="Append-only policy decision recorded for a program.",
        metadata_fields=(
            "decision_id",
            "program_id",
            "question_key",
            "revision",
            "status",
            "selected_option",
            "effective_version",
            "linked_tests",
        ),
    ),
    AuditAction.SYLLABUS_APPROVED.value: AuditEventSpec(
        action=AuditAction.SYLLABUS_APPROVED,
        category="governance",
        scope_kind="offering",
        description="Course offering syllabus version approved and made official.",
        metadata_fields=("syllabus_id", "offering_id", "program_id", "version", "po_set_version"),
    ),
    AuditAction.PO_SET_ACTIVATED.value: AuditEventSpec(
        action=AuditAction.PO_SET_ACTIVATED,
        category="governance",
        scope_kind="program",
        description="Versioned Program Outcome Set activated for a program.",
        metadata_fields=("po_set_id", "program_id", "version", "effective_date"),
    ),
    AuditAction.REPORTS_EXPORTED.value: AuditEventSpec(
        action=AuditAction.REPORTS_EXPORTED,
        category="publication",
        scope_kind="program|offering",
        description="Authorized student or cohort outcome report exported.",
        metadata_fields=("publication_id", "run_id", "format", "kind", "rows", "evidence", "bytes"),
    ),
}

# Normalized key substrings that MUST NEVER be persisted in audit metadata or logs.
# Deliberately excludes bare "key" so benign identifiers like idempotency_key / question_key
# remain intact.
_SENSITIVE_KEY_TOKENS: tuple[str, ...] = (
    "password",
    "passwd",
    "pwd",
    "secret",
    "token",
    "authorization",
    "cookie",
    "csrf",
    "session",
    "api_key",
    "apikey",
    "access_key",
    "private_key",
    "secret_key",
    "signing_key",
    "encryption_key",
    "credential",
    "bearer",
    "pgpassword",
    "database_url",
)

_BEARER_OR_BASIC_RE = re.compile(r"(?i)\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}")
_URL_CREDENTIALS_RE = re.compile(
    r"(?i)\b((?:postgres(?:ql)?|redis|rediss|amqp|amqps|https?)://)([^/\s@:]*:[^/\s@]+)@"
)
_KV_SECRET_RE = re.compile(
    r"(?i)\b("
    r"password|passwd|pwd|pgpassword|secret|django_secret_key|client_secret|"
    r"token|csrftoken|csrf_token|access_token|refresh_token|sessionid|session_id|"
    r"api_key|apikey|access_key|private_key|authorization|cookie|set-cookie"
    r")(\s*[:=]\s*)(?:\"[^\"]*\"|'[^']*'|[^\s,;]+)"
)


def is_sensitive_key(key: str) -> bool:
    """Return True when a metadata or log field name looks like a secret or credential."""
    normalized = str(key).strip().lower().replace("-", "_").replace(" ", "_")
    return any(token in normalized for token in _SENSITIVE_KEY_TOKENS)


def redact_sensitive_text(text: str) -> str:
    """Mask inline credentials, tokens, cookies, and database URL passwords in text."""
    if not text:
        return text
    redacted = _URL_CREDENTIALS_RE.sub(rf"\1{REDACTED_VALUE}@", text)
    redacted = _BEARER_OR_BASIC_RE.sub(rf"\1 {REDACTED_VALUE}", redacted)
    redacted = _KV_SECRET_RE.sub(rf"\1\2{REDACTED_VALUE}", redacted)
    return redacted


def _sanitize_value(value: Any) -> Any:
    if isinstance(value, Mapping):
        return sanitize_audit_metadata(value)
    if isinstance(value, list):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, tuple):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, str):
        return redact_sensitive_text(value)
    return value


def sanitize_audit_metadata(metadata: Mapping[str, Any] | None) -> dict[str, Any]:
    """Return a deep-sanitized copy of audit metadata with sensitive keys and tokens masked."""
    if metadata is None:
        return {}
    if not isinstance(metadata, Mapping):
        return {}
    sanitized: dict[str, Any] = {}
    for raw_key, value in metadata.items():
        key = str(raw_key)
        if is_sensitive_key(key):
            sanitized[key] = REDACTED_VALUE
        else:
            sanitized[key] = _sanitize_value(value)
    return sanitized


class SensitiveDataRedactionFilter(logging.Filter):
    """Logging filter that redacts secrets from log messages, args, and extra attributes."""

    _STANDARD_ATTRS = frozenset(logging.LogRecord("", 0, "", 0, "", (), None).__dict__.keys()) | {
        "message",
        "asctime",
    }

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            rendered = record.getMessage()
        except (TypeError, ValueError):
            rendered = str(record.msg)
        redacted = redact_sensitive_text(rendered)
        if redacted != rendered:
            record.msg = redacted
            record.args = ()
        for attr in list(record.__dict__.keys()):
            if attr in self._STANDARD_ATTRS:
                continue
            if is_sensitive_key(attr):
                setattr(record, attr, REDACTED_VALUE)
            else:
                val = getattr(record, attr)
                if isinstance(val, str):
                    setattr(record, attr, redact_sensitive_text(val))
                elif isinstance(val, Mapping):
                    setattr(record, attr, sanitize_audit_metadata(val))
        return True


def record_audit_event(
    *,
    actor: Any,
    scope: Any,
    action: AuditAction | str,
    metadata: Mapping[str, Any] | None = None,
    subject: Any = None,
):
    """Create an immutable, metadata-sanitized AuditEvent inside the active transaction."""
    from .models import AuditEvent

    action_value = action.value if isinstance(action, AuditAction) else str(action)
    return AuditEvent.objects.create(
        actor=actor,
        subject=subject,
        scope=scope,
        action=action_value,
        metadata=sanitize_audit_metadata(metadata),
    )
