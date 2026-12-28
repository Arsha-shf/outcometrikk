"""Domain workflows for durable scoring jobs.

The shared job lifecycle lives in ``jobs.workflows``. These classes only define
scoring authorization, domain operations, and result projections.
"""

from __future__ import annotations

from typing import Any

from access.models import Scope
from access.policy import AuthorizationService
from catalog.models import AcademicTerm, CourseOffering, Program
from django.core.exceptions import PermissionDenied, ValidationError
from jobs.models import Job
from jobs.workflows import DurableJobWorkflow, WorkflowFailure, WorkflowResult

from .models import CalculationRun
from .services import CalculationService, PublicationConflict, PublicationService


class CalculationWorkflow(DurableJobWorkflow):
    name = "scoring.calculate"
    start_message = "Capturing calculation inputs"

    @property
    def failure_code(self) -> str:
        return "calculation_failed"

    @property
    def failure_message(self) -> str:
        return "The calculation could not be completed."

    def execute(self, job: Job) -> WorkflowResult:
        payload = job.payload
        scope_kind = payload["scope_kind"]
        scope = Scope.objects.get(pk=payload["authorization_scope_id"])
        AuthorizationService().require(
            principal=job.owner,
            capability=payload["authorization_capability"],
            scope=scope,
        )
        if scope_kind == CalculationRun.ScopeKind.OFFERING:
            offering = CourseOffering.objects.select_related("program").get(
                pk=payload["offering_id"]
            )
            run, created = CalculationService().run_offering(offering=offering, actor=job.owner)
        elif scope_kind == CalculationRun.ScopeKind.PROGRAM:
            program = Program.objects.get(pk=payload["program_id"])
            run, created = CalculationService().run_program(program=program, actor=job.owner)
        else:
            raise ValidationError({"scope_kind": "Unknown scoring scope."})
        return WorkflowResult(
            payload={"run_id": str(run.pk), "created": created},
            progress_message="Persisting scores",
        )

    def span_attributes(self, job: Job) -> dict[str, Any]:
        return {
            **super().span_attributes(job),
            "scoring.scope_kind": job.payload.get("scope_kind"),
        }


class PublicationWorkflow(DurableJobWorkflow):
    name = "scoring.publish"
    start_message = "Validating publication"

    @property
    def failure_code(self) -> str:
        return "publication_failed"

    @property
    def failure_message(self) -> str:
        return "The publication could not be completed."

    def execute(self, job: Job) -> WorkflowResult:
        data = job.payload
        run = CalculationRun.objects.select_related("program", "offering").get(pk=data["run_id"])
        scope = Scope.objects.get(pk=run.program_id)
        try:
            AuthorizationService().require(
                principal=job.owner, capability="outcomes.publish", scope=scope
            )
            publication, replayed = PublicationService().publish(
                actor=job.owner,
                run=run,
                expected_series_version=int(data["expected_series_version"]),
                expected_input_hash=str(data["expected_input_hash"]),
                audience=str(data["audience"]),
                idempotency_key=str(data["idempotency_key"]),
                term=(
                    AcademicTerm.objects.filter(pk=data.get("term_id")).first()
                    if data.get("term_id")
                    else None
                ),
            )
        except PermissionDenied as exc:
            raise WorkflowFailure(
                "permission_denied", "The publication is no longer authorized."
            ) from exc
        except PublicationConflict as exc:
            raise WorkflowFailure(exc.code, exc.detail, {"code": exc.code}) from exc
        return WorkflowResult(payload={"publication_id": str(publication.pk), "replayed": replayed})

    def span_attributes(self, job: Job) -> dict[str, Any]:
        return {
            **super().span_attributes(job),
            "scoring.run_id": job.payload.get("run_id"),
        }


CALCULATION_WORKFLOW = CalculationWorkflow()
PUBLICATION_WORKFLOW = PublicationWorkflow()
