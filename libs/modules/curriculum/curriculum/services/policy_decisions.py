"""Append-only policy decision register (DEC-01).

Records approve/defer decisions on the PRD §12 proposals. It never changes
calculation behavior and never supplies a default: a question with no row is
reported as `proposed`.
"""

from __future__ import annotations

import uuid
from typing import Any

from access.models import AuditEvent, Scope
from access.policy import authorization
from catalog.models import Program
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import connection, transaction
from wireup import injectable

from .. import policy
from ..models import PolicyDecision


class PolicyDecisionConflict(Exception):
    """Raised when a decision is based on a stale revision of its question."""

    def __init__(self, code: str, detail: str):
        super().__init__(detail)
        self.code = code
        self.detail = detail


@injectable
class PolicyDecisionService:
    model = PolicyDecision

    def __init__(self, *, actor: Any = None):
        self.actor = actor

    def _authorize(self, actor: Any, program_id: Any):
        effective_actor = actor if actor is not None else self.actor
        if effective_actor is None or not getattr(effective_actor, "is_authenticated", False):
            raise PermissionDenied("Authentication is required.")
        try:
            program_id = uuid.UUID(str(program_id))
        except (ValueError, TypeError, AttributeError):
            raise ValidationError({"program": "A valid program id is required."}) from None
        scope = Scope.objects.filter(pk=program_id).first()
        if scope is None:
            raise PermissionDenied("This action is not permitted in this scope.")
        authorization.require(
            principal=effective_actor, capability=policy.POLICY_DECISION_CAPABILITY, scope=scope
        )
        if not Program.objects.filter(pk=program_id).exists():
            raise ValidationError({"program": "Program not found."})
        return effective_actor

    def list_for_program(self, *, program_id: Any, actor: Any = None, question_key: str = ""):
        self._authorize(actor, program_id)
        qs = PolicyDecision.objects.filter(program_id=program_id)
        if question_key:
            qs = qs.filter(question_key=question_key)
        return qs.order_by("question_key", "-revision")

    def questions(self, *, program_id: Any, actor: Any = None) -> list[dict[str, Any]]:
        """One row per PRD §12 question. Unresolved ones are explicit: state='proposed'."""
        self._authorize(actor, program_id)
        qs = PolicyDecision.objects.filter(program_id=program_id).order_by(
            "question_key", "-revision"
        )
        if connection.vendor == "postgresql":
            latest = {decision.question_key: decision for decision in qs.distinct("question_key")}
        else:
            latest = {}
            for decision in qs:
                latest.setdefault(decision.question_key, decision)

        rows = []
        for question in PolicyDecision.Question:
            options = policy.POLICY_QUESTION_OPTIONS[question.value]
            current = latest.get(question.value)
            rows.append(
                {
                    "question_key": question.value,
                    "label": question.label,
                    "options": list(options),
                    "default_proposal": options[0],
                    "state": current.status if current is not None else "proposed",
                    "current_revision": current.revision if current is not None else 0,
                    "current": current,
                }
            )
        return rows

    @transaction.atomic
    def decide(
        self,
        *,
        actor: Any,
        program: Program,
        question_key: str,
        status: str,
        expected_revision: int,
        selected_option: str = "",
        effective_version: str = "",
        rationale: str = "",
        linked_tests: list[str] | None = None,
    ) -> PolicyDecision:
        effective_actor = self._authorize(actor, program.pk)

        if question_key not in PolicyDecision.Question.values:
            raise ValidationError({"question_key": "Unknown policy question."})
        if status not in PolicyDecision.Status.values:
            raise ValidationError({"status": "Status must be 'approved' or 'deferred'."})
        if expected_revision < 0:
            raise ValidationError({"expected_revision": "Expected revision must be non-negative."})

        selected_option = (selected_option or "").strip()
        effective_version = (effective_version or "").strip()
        rationale = (rationale or "").strip()
        if linked_tests is not None and not isinstance(linked_tests, list):
            raise ValidationError({"linked_tests": "Linked tests must be a list of test node ids."})
        tests: list[str] = []
        for raw in linked_tests or []:
            if not isinstance(raw, str) or not raw.strip():
                raise ValidationError({"linked_tests": "Linked tests must be non-blank strings."})
            cleaned = raw.strip()
            if cleaned not in tests:
                tests.append(cleaned)

        if status == PolicyDecision.Status.DEFERRED:
            errors = {}
            if selected_option:
                errors["selected_option"] = "A deferred decision must not select an option."
            if effective_version:
                errors["effective_version"] = "A deferred decision has no effective version."
            if tests:
                errors["linked_tests"] = "A deferred decision must not link tests."
            if errors:
                raise ValidationError(errors)

        if status == PolicyDecision.Status.APPROVED:
            errors = {}
            if not policy.is_valid_policy_option(question_key, selected_option):
                errors["selected_option"] = "Not an allowed option for this question."
            if not effective_version:
                errors["effective_version"] = "An approved decision needs an effective version."
            if not tests:
                errors["linked_tests"] = "An approved decision must link at least one test."
            else:
                malformed = [t for t in tests if not policy.is_valid_linked_test_node_id(t)]
                if malformed:
                    errors["linked_tests"] = (
                        "Use repository-relative pytest node ids like "
                        "'libs/modules/curriculum/curriculum/tests/test_x.py::test_name'. "
                        f"Invalid: {malformed}"
                    )
            if errors:
                raise ValidationError(errors)

        # Serialize writers per program, then compare against the current revision.
        Program.objects.select_for_update().get(pk=program.pk)
        latest = (
            PolicyDecision.objects.filter(program_id=program.pk, question_key=question_key)
            .order_by("-revision")
            .first()
        )
        current_revision = latest.revision if latest is not None else 0
        if current_revision != expected_revision:
            raise PolicyDecisionConflict(
                "revision_conflict",
                f"Expected revision {expected_revision}, but current revision is {current_revision}.",
            )

        decision = PolicyDecision(
            program_id=program.pk,
            question_key=question_key,
            revision=current_revision + 1,
            status=status,
            selected_option=selected_option,
            effective_version=effective_version,
            rationale=rationale,
            linked_tests=tests,
            supersedes=latest,
            decided_by=effective_actor,
        )
        decision.full_clean()
        decision.save()

        AuditEvent.objects.create(
            actor=effective_actor,
            scope=Scope.objects.get(pk=program.pk),
            action="policy.decided",
            metadata={
                "decision_id": str(decision.pk),
                "program_id": str(program.pk),
                "question_key": question_key,
                "revision": decision.revision,
                "status": status,
                "selected_option": selected_option,
                "effective_version": effective_version,
                "linked_tests": tests,
            },
        )
        return decision
