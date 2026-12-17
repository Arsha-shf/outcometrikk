"""OPS-02 automated tests: canonical audit trail, redaction, scope denial, and backup script hygiene."""

from __future__ import annotations

import hashlib
import json
import logging
import subprocess
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from access.audit import (
    CANONICAL_AUDIT_EVENTS,
    REDACTED_VALUE,
    AuditAction,
    SensitiveDataRedactionFilter,
    redact_sensitive_text,
    sanitize_audit_metadata,
)
from access.models import AuditEvent, Capability, Role, RoleAssignment, Scope
from access.services import assign, revoke
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import DatabaseError, connection, transaction
from rest_framework.test import APIClient

from academic.models import (
    AcademicTerm,
    Assessment,
    Course,
    CourseOffering,
    Department,
    Enrollment,
    Grade,
    Institution,
    Program,
    ProgramCourse,
    ProgramMembership,
    ProgramOutcome,
    ProgramOutcomeSet,
    Publication,
    SyllabusAssessment,
)
from academic.services.calculations import CalculationService
from academic.services.grades import GradeBatchService, GradeService, GradeVersionConflict
from academic.services.outcomes import ProgramOutcomeSetService
from academic.services.publications import PublicationService
from academic.services.syllabi import SyllabusService
from config.telemetry import JsonTraceFormatter

User = get_user_model()
REPO_ROOT = Path(__file__).resolve().parents[3]
SCRIPTS_DIR = REPO_ROOT / "infra" / "scripts"


def _build_institution_world(slug_prefix: str):
    """Create an isolated institution -> department -> program -> offering -> student world."""
    inst_scope = Scope.objects.create(kind=Scope.Kind.INSTITUTION, label=f"{slug_prefix}-inst")
    inst = Institution.objects.create(
        pk=inst_scope.pk, name=f"{slug_prefix} University", code=slug_prefix.upper()[:12]
    )
    dept = Department.objects.create(institution=inst, name="Computer Engineering", code="CSE")
    prog = Program.objects.create(
        department=dept,
        title="BSc Computer Engineering",
        code="BSC-CSE",
        status=Program.Status.ACTIVE,
    )
    prog_scope = Scope.objects.get(pk=prog.pk)
    term = AcademicTerm.objects.create(
        institution=inst,
        year=2025,
        season="fall",
        starts_at="2025-09-01",
        ends_at="2026-01-15",
    )
    course = Course.objects.create(
        home_department=dept, code="CSE101", title="Intro CS", ects=6, credits=4
    )
    ProgramCourse.objects.create(
        program=prog,
        course=course,
        effective_from="2025-01-01",
        status=ProgramCourse.Status.APPROVED,
    )
    offering = CourseOffering.objects.create(course=course, program=prog, term=term, section="01")
    off_scope = Scope.objects.get(pk=offering.pk)

    admin = User.objects.create_user(username=f"{slug_prefix}-admin", password="TestPassword123!")
    instructor = User.objects.create_user(
        username=f"{slug_prefix}-instructor", password="TestPassword123!"
    )
    student = User.objects.create_user(
        username=f"{slug_prefix}-student",
        password="TestPassword123!",
        first_name="Sensitive",
        last_name="StudentName",
        email=f"{slug_prefix}.student@example.edu",
    )
    ProgramMembership.objects.create(
        program=prog,
        user=student,
        student_number=f"{slug_prefix[:6]}001",
        admitted_term=term,
        status=ProgramMembership.Status.ACTIVE,
    )

    RoleAssignment.objects.create(user=admin, scope=inst_scope, role_id="administrator")
    RoleAssignment.objects.create(user=instructor, scope=off_scope, role_id="instructor")
    RoleAssignment.objects.create(user=student, scope=off_scope, role_id="student")

    return {
        "inst_scope": inst_scope,
        "prog_scope": prog_scope,
        "off_scope": off_scope,
        "inst": inst,
        "prog": prog,
        "term": term,
        "offering": offering,
        "admin": admin,
        "instructor": instructor,
        "student": student,
    }


def test_canonical_audit_event_registry_covers_all_actions():
    for action in AuditAction:
        assert action.value in CANONICAL_AUDIT_EVENTS
        spec = CANONICAL_AUDIT_EVENTS[action.value]
        assert spec.action == action
        assert spec.category in {"access", "grades", "roster", "publication", "governance"}
        assert len(spec.metadata_fields) > 0


@pytest.mark.django_db
def test_sensitive_mutations_emit_immutable_audit_events():
    world = _build_institution_world("ops02a")
    admin = world["admin"]
    instructor = world["instructor"]
    student = world["student"]
    offering = world["offering"]
    prog = world["prog"]

    # 1. PO-set activation emits po_set.activated
    po_set = ProgramOutcomeSet.objects.create(
        program=prog,
        version=1,
        status=ProgramOutcomeSet.Status.DRAFT,
        source_reference="OPS-02 Test Spec",
    )
    po1 = ProgramOutcome.objects.create(
        outcome_set=po_set,
        code="PO-1",
        label="Engineering Fundamentals",
        description="Apply core engineering fundamentals.",
        source_url="https://example.edu/po-1",
        ordering=1,
    )
    ProgramOutcomeSetService().activate(
        instance=po_set, effective_date=date(2025, 1, 1), actor=admin
    )
    po_event = AuditEvent.objects.get(action=AuditAction.PO_SET_ACTIVATED)
    assert po_event.actor == admin
    assert po_event.scope_id == prog.pk
    assert po_event.occurred_at is not None
    assert po_event.metadata["po_set_id"] == str(po_set.pk)
    assert po_event.metadata["version"] == 1

    # 2. Syllabus approval emits syllabus.approved
    syl_svc = SyllabusService()
    syllabus = syl_svc.create(offering=offering)
    lo1 = syl_svc.add_learning_outcome(
        syllabus=syllabus, code="LO-1", description="Understand algorithms", order=1
    )
    sa_mid = syl_svc.add_assessment(
        syllabus=syllabus,
        code="Midterm",
        kind=SyllabusAssessment.Kind.EXAM,
        order=1,
        max_points=Decimal("100.00"),
        is_required=True,
        is_active=True,
    )
    syllabus = syl_svc.replace_assessment_lo_matrix(
        syllabus=syllabus,
        expected_revision=syllabus.mapping_revision,
        mappings=[
            {
                "assessment": sa_mid.pk,
                "learning_outcome": lo1.pk,
                "weight": Decimal("100.00"),
                "is_active": True,
            }
        ],
    )
    syllabus = syl_svc.replace_lo_po_matrix(
        syllabus=syllabus,
        expected_revision=syllabus.mapping_revision,
        mappings=[
            {
                "learning_outcome": lo1.pk,
                "program_outcome": po1.pk,
                "weight": 4,
                "is_active": True,
            }
        ],
    )
    syl_svc.set_po_contribution(syllabus=syllabus, program_outcome=po1, weight=4)
    syllabus = syl_svc.approve(syllabus=syllabus, actor=admin)
    syl_event = AuditEvent.objects.get(action=AuditAction.SYLLABUS_APPROVED)
    assert syl_event.actor == admin
    assert syl_event.scope_id == offering.pk
    assert syl_event.metadata["syllabus_id"] == str(syllabus.pk)
    assert syl_event.metadata["version"] == 1

    assessment = Assessment.objects.create(
        offering=offering,
        title="Midterm",
        points_possible=Decimal("100.00"),
        status=Assessment.Status.APPROVED,
    )

    # 3. Grade create, grade edit, bulk save, and grade batch release emit grades.updated & grades.released
    enrollment = Enrollment.objects.create(offering=offering, student=student)
    batch = GradeBatchService().create(offering=offering, name="Midterm Batch")
    grade_svc = GradeService()
    grade = grade_svc.create(
        enrollment=enrollment,
        assessment=assessment,
        batch=batch,
        state=Grade.State.SCORED,
        points_earned=Decimal("82.00"),
        actor=instructor,
    )
    create_event = AuditEvent.objects.filter(action=AuditAction.GRADES_UPDATED).latest(
        "occurred_at"
    )
    assert create_event.actor == instructor
    assert create_event.scope_id == offering.pk
    assert create_event.metadata["operation"] == "create"
    assert create_event.metadata["grade_id"] == str(grade.pk)
    # Never store raw student PII (name/email) or raw numeric score in audit metadata.
    serialized_meta = json.dumps(create_event.metadata)
    assert "StudentName" not in serialized_meta
    assert student.email not in serialized_meta

    grade = grade_svc.correct(
        grade=grade,
        expected_version=grade.version,
        state=Grade.State.SCORED,
        points_earned=Decimal("88.00"),
        reason="Regrade rubric adjustment",
        actor=instructor,
    )
    correct_event = AuditEvent.objects.filter(
        action=AuditAction.GRADES_UPDATED, metadata__operation="correct"
    ).get()
    assert correct_event.actor == instructor
    assert correct_event.metadata["version"] == 2
    assert correct_event.metadata["old_state"] == Grade.State.SCORED
    assert correct_event.metadata["new_state"] == Grade.State.SCORED

    grade_svc.bulk_save(
        offering=offering,
        items=[
            {
                "enrollment": enrollment,
                "assessment": assessment,
                "batch": batch,
                "state": Grade.State.SCORED,
                "points_earned": Decimal("90.00"),
                "expected_version": grade.version,
            }
        ],
        idempotency_key="bulk-ops02-1",
        actor=instructor,
    )
    bulk_event = AuditEvent.objects.filter(
        action=AuditAction.GRADES_UPDATED, metadata__operation="bulk_save"
    ).get()
    assert bulk_event.metadata["updated_count"] == 1
    assert bulk_event.metadata["idempotency_key"] == "bulk-ops02-1"

    GradeBatchService().release(batch=batch, actor=instructor)
    release_event = AuditEvent.objects.get(action=AuditAction.GRADES_RELEASED)
    assert release_event.actor == instructor
    assert release_event.scope_id == offering.pk
    assert release_event.metadata["batch_id"] == str(batch.pk)
    assert release_event.metadata["grade_count"] == 1

    # 4. Permission assignment & revocation emit role/capability audit events
    cap = Capability.objects.get(code="grades.export")
    grant = assign(actor=admin, user=instructor, scope=world["off_scope"], capability=cap)
    assert AuditEvent.objects.filter(
        action=AuditAction.CAPABILITY_GRANTED, actor=admin, subject=instructor
    ).exists()
    revoke(actor=admin, assignment=grant)
    assert AuditEvent.objects.filter(
        action=AuditAction.CAPABILITY_REVOKED, actor=admin, subject=instructor
    ).exists()

    # 5. Publication emits outcomes.published
    run, _ = CalculationService().run_offering(offering=offering, actor=admin)
    pub, replayed = PublicationService().publish(
        actor=admin,
        run=run,
        expected_series_version=0,
        expected_input_hash=run.input_hash,
        audience=Publication.Audience.FACULTY,
        idempotency_key="pub-ops02-1",
    )
    assert not replayed
    pub_event = AuditEvent.objects.get(action=AuditAction.OUTCOMES_PUBLISHED)
    assert pub_event.actor == admin
    assert pub_event.metadata["publication_id"] == str(pub.pk)

    # 6. Immutability: ORM update/delete AND raw SQL update/delete are blocked by model + DB trigger.
    with pytest.raises(ValidationError, match="immutable"):
        pub_event.action = "tampered"
        pub_event.save()
    with pytest.raises(ValidationError, match="immutable"):
        pub_event.delete()
    with pytest.raises(ValidationError, match="immutable"):
        AuditEvent.objects.filter(pk=pub_event.pk).update(action="tampered")
    with (
        pytest.raises(DatabaseError, match="immutable"),
        transaction.atomic(),
        connection.cursor() as cursor,
    ):
        cursor.execute(
            "UPDATE access_auditevent SET action = %s WHERE id = %s",
            [
                "tampered",
                pub_event.pk.hex if connection.vendor == "sqlite" else str(pub_event.pk),
            ],
        )


@pytest.mark.django_db
def test_audit_metadata_and_log_redaction_strips_secrets():
    world = _build_institution_world("ops02red")

    # AuditEvent.save() automatically redacts sensitive keys and inline tokens/URLs.
    fake_dsn = "postgresql://" + "demo_user" + ":" + "demo_pass" + "@example.invalid:5432/demo"
    fake_bearer = "Bearer " + "synthetic_demo_token_value"
    event = AuditEvent.objects.create(
        actor=world["admin"],
        scope=world["inst_scope"],
        action=AuditAction.ACCOUNT_CREATED,
        metadata={
            "username": "new.user",
            "idempotency_key": "safe-idem-123",
            "question_key": "q1_absent",
            "password": "synthetic-password-value",
            "api_key": "synthetic-api-key-value",
            "authorization": fake_bearer,
            "cookie": "sessionid=abc123; csrftoken=xyz789",
            "nested": {
                "csrf_token": "csrf-val-999",
                "session_id": "sess-999",
                "dsn_note": f"Connected to {fake_dsn}",
            },
            "items": ["Bearer " + "synthetic_item_token_1234", "safe-item"],
        },
    )
    event.refresh_from_db()
    meta = event.metadata
    assert meta["username"] == "new.user"
    assert meta["idempotency_key"] == "safe-idem-123"
    assert meta["question_key"] == "q1_absent"
    assert meta["password"] == REDACTED_VALUE
    assert meta["api_key"] == REDACTED_VALUE
    assert meta["authorization"] == REDACTED_VALUE
    assert meta["cookie"] == REDACTED_VALUE
    assert meta["nested"]["csrf_token"] == REDACTED_VALUE
    assert meta["nested"]["session_id"] == REDACTED_VALUE
    assert "demo_pass" not in meta["nested"]["dsn_note"]
    assert REDACTED_VALUE in meta["nested"]["dsn_note"]
    assert "synthetic_item_token_1234" not in meta["items"][0]
    assert meta["items"][1] == "safe-item"

    # Helper directly preserves non-sensitive primitives and redacts text patterns.
    sanitized = sanitize_audit_metadata({"pgpassword": "synthetic-pg-value", "count": 5})
    assert sanitized == {"pgpassword": REDACTED_VALUE, "count": 5}
    sample_env = "PGPASSWORD" + "=" + "synthetic_pg"
    sample_auth = "Authorization" + ": " + "Bearer" + " " + "synthetic_tok_1234"
    assert "synthetic_pg" not in redact_sensitive_text(f"{sample_env} {sample_auth}")

    # JsonTraceFormatter + SensitiveDataRedactionFilter redact log messages, extras, and exceptions.
    formatter = JsonTraceFormatter(service_name="outcometrik-test")
    redaction_filter = SensitiveDataRedactionFilter()
    record = logging.LogRecord(
        name="outcometrik.security",
        level=logging.WARNING,
        pathname=__file__,
        lineno=1,
        msg="Failed login with password=%s token=%s url=%s",
        args=("SyntheticPass99", "synthetic_tok_88", fake_dsn),
        exc_info=None,
    )
    record.authorization = fake_bearer
    record.cookie = "sessionid=synthetic-session"
    assert redaction_filter.filter(record) is True
    assert record.authorization == REDACTED_VALUE
    assert record.cookie == REDACTED_VALUE

    formatted = json.loads(formatter.format(record))
    for leak in ("SyntheticPass99", "synthetic_tok_88", "demo_user:demo_pass@"):
        assert leak not in formatted["message"]
    assert REDACTED_VALUE in formatted["message"]


@pytest.mark.django_db
def test_audit_endpoint_enforces_scope_isolation_and_denies_unprivileged_users():
    world_a = _build_institution_world("ops02instA")
    world_b = _build_institution_world("ops02instB")

    AuditEvent.objects.create(
        actor=world_a["admin"],
        scope=world_a["off_scope"],
        action=AuditAction.GRADES_UPDATED,
        metadata={"offering_id": str(world_a["offering"].pk)},
    )
    AuditEvent.objects.create(
        actor=world_b["admin"],
        scope=world_b["off_scope"],
        action=AuditAction.GRADES_UPDATED,
        metadata={"offering_id": str(world_b["offering"].pk)},
    )

    client = APIClient()

    # 1. Unauthenticated request is rejected.
    assert client.get("/api/access/audit/").status_code == 403

    # 2. Unprivileged instructor and student are rejected (403).
    client.force_login(world_a["instructor"])
    assert client.get("/api/access/audit/").status_code == 403
    client.force_login(world_a["student"])
    assert client.get("/api/access/audit/").status_code == 403

    # 3. Institution A operator sees ONLY Institution A's events; Institution B scope returns 403.
    client.force_login(world_a["admin"])
    resp_a = client.get("/api/access/audit/")
    assert resp_a.status_code == 200
    assert resp_a["Cache-Control"] == "no-store"
    scope_ids_a = {row["scope_id"] for row in resp_a.data["results"]}
    assert str(world_a["off_scope"].pk) in scope_ids_a
    assert str(world_b["off_scope"].pk) not in scope_ids_a

    # Explicit cross-institution scope query is denied with 403.
    resp_cross = client.get("/api/access/audit/", {"scope": str(world_b["inst_scope"].pk)})
    assert resp_cross.status_code == 403
    resp_cross_off = client.get("/api/access/audit/", {"scope": str(world_b["off_scope"].pk)})
    assert resp_cross_off.status_code == 403


@pytest.mark.django_db
def test_failed_and_rolled_back_mutations_leave_no_orphan_audit_events():
    world = _build_institution_world("ops02fail")
    instructor = world["instructor"]
    student = world["student"]
    offering = world["offering"]

    assessment = Assessment.objects.create(
        offering=offering,
        title="Exam",
        points_possible=Decimal("100.00"),
        status=Assessment.Status.APPROVED,
    )
    enrollment = Enrollment.objects.create(offering=offering, student=student)
    batch = GradeBatchService().create(offering=offering, name="Released Batch")
    grade = GradeService().create(
        enrollment=enrollment,
        assessment=assessment,
        batch=batch,
        state=Grade.State.SCORED,
        points_earned=Decimal("75.00"),
        actor=instructor,
    )
    GradeBatchService().release(batch=batch, actor=instructor)

    before_count = AuditEvent.objects.count()

    # Post-release correction without reason must fail and emit zero audit events.
    with pytest.raises(ValidationError):
        GradeService().correct(
            grade=grade,
            expected_version=grade.version,
            state=Grade.State.SCORED,
            points_earned=Decimal("80.00"),
            reason="",
            actor=instructor,
        )
    assert AuditEvent.objects.count() == before_count

    # Stale version conflict must fail and emit zero audit events.
    with pytest.raises(GradeVersionConflict):
        GradeService().correct(
            grade=grade,
            expected_version=grade.version + 99,
            state=Grade.State.SCORED,
            points_earned=Decimal("81.00"),
            reason="Valid reason",
            actor=instructor,
        )
    assert AuditEvent.objects.count() == before_count

    # Invalid role assignment (wrong scope kind) must fail and emit zero audit events.
    admin_role = Role.objects.get(slug="administrator")
    with pytest.raises(ValidationError):
        assign(actor=world["admin"], user=instructor, scope=world["off_scope"], role=admin_role)
    assert AuditEvent.objects.count() == before_count


def test_backup_and_restore_scripts_syntax_help_and_safety_guards(tmp_path: Path):
    for script_name in ("backup-db.sh", "restore-db.sh", "rehearse-recovery.sh"):
        script = SCRIPTS_DIR / script_name
        assert script.is_file(), f"Missing script: {script}"

        syntax = subprocess.run(
            ["bash", "-n", str(script)], capture_output=True, text=True, check=False
        )
        assert syntax.returncode == 0, f"bash -n failed for {script_name}: {syntax.stderr}"

        help_res = subprocess.run(
            [str(script), "--help"], capture_output=True, text=True, check=False
        )
        assert help_res.returncode == 0, f"--help failed for {script_name}: {help_res.stderr}"
        assert "Usage:" in help_res.stdout

    # Create a fake dump + mismatched checksum to verify restore-db.sh safety guards.
    dump_file = tmp_path / "synthetic.dump"
    dump_file.write_bytes(b"synthetic-dump-payload")
    checksum_file = tmp_path / "synthetic.dump.sha256"
    wrong_digest = hashlib.sha256(b"different-content").hexdigest()
    checksum_file.write_text(f"{wrong_digest}  {dump_file.name}\n", encoding="utf-8")

    restore_script = str(SCRIPTS_DIR / "restore-db.sh")

    # 1. Refuses without --target-db
    no_target = subprocess.run(
        [restore_script, "--dump", str(dump_file), "--confirm-overwrite"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert no_target.returncode != 0
    assert "--target-db" in no_target.stderr

    # 2. Refuses without --confirm-overwrite
    no_confirm = subprocess.run(
        [restore_script, "--dump", str(dump_file), "--target-db", "outcometrik_recovery_test"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert no_confirm.returncode != 0
    assert "--confirm-overwrite" in no_confirm.stderr

    # 3. Refuses protected DB name 'production'
    prod_guard = subprocess.run(
        [
            restore_script,
            "--dump",
            str(dump_file),
            "--target-db",
            "production",
            "--confirm-overwrite",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert prod_guard.returncode != 0
    assert "protected" in prod_guard.stderr

    # 4. Fails loudly on checksum mismatch before attempting pg_restore
    bad_checksum = subprocess.run(
        [
            restore_script,
            "--dump",
            str(dump_file),
            "--target-db",
            "outcometrik_recovery_test",
            "--confirm-overwrite",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert bad_checksum.returncode != 0
