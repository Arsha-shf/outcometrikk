"""Authorized, audited, read-only report export.

The service never changes publications or results: it reads through a `PublicationReader`,
renders bytes, and writes one append-only audit event.
"""

import logging
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from access.models import AuditEvent, RoleAssignment, Scope
from access.policy import ResourceContext, authorization
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone

from config.telemetry import traced_span

from .csv_export import render_csv
from .domain import Report, count_lines
from .pdf_export import render_pdf
from .readers import AcademicPublicationReader, PublicationReader

logger = logging.getLogger(__name__)

DEFAULT_MAX_ROWS = 5000
CONTENT_TYPES = {"csv": "text/csv; charset=utf-8", "pdf": "application/pdf"}


class ExportNotFound(Exception):
    """Missing, unpublished or out-of-scope. These are deliberately indistinguishable."""


class ExportTooLarge(Exception):
    """The export exceeds the synchronous size bound."""


class ReportGenerationError(Exception):
    """Rendering failed. Nothing was written; publications are unaffected."""


@dataclass(frozen=True)
class RenderedExport:
    content: bytes
    content_type: str
    filename: str


@dataclass(frozen=True)
class AuthorizedReport:
    report: Report
    scopes: list[Scope]
    include_evidence: bool
    rows: int


class ReportExportService:
    def __init__(self, *, actor, reader: PublicationReader | None = None, clock=timezone.now):
        self.actor = actor
        self.reader = reader if reader is not None else AcademicPublicationReader()
        self.clock = clock

    @property
    def max_rows(self) -> int:
        return getattr(settings, "REPORT_EXPORT_MAX_ROWS", DEFAULT_MAX_ROWS)

    def export(
        self,
        *,
        publication_id: UUID,
        format: str,
        scope: str,
        program_id: UUID | None = None,
        audit: bool = True,
        enforce_limit: bool = True,
    ) -> RenderedExport:
        with traced_span(
            "reports.export",
            {
                "reports.publication_id": str(publication_id),
                "reports.format": format,
                "reports.scope": scope,
            },
        ) as span:
            authorized = self.authorize(
                publication_id=publication_id,
                scope=scope,
                program_id=program_id,
                enforce_limit=enforce_limit,
            )
            report = authorized.report
            scopes = authorized.scopes
            include_evidence = authorized.include_evidence
            lines = authorized.rows
            generated_at = self.clock()
            content = self._render(report, format, include_evidence, generated_at)
            if audit:
                self.record_audit(
                    report=report,
                    scopes=scopes,
                    format=format,
                    scope=scope,
                    rows=lines,
                    include_evidence=include_evidence,
                    content_bytes=content,
                )
            if span is not None:
                span.set_attribute("reports.rows", lines)
                span.set_attribute("reports.bytes", len(content))
                span.set_attribute("reports.evidence", include_evidence)
            return RenderedExport(
                content=content,
                content_type=CONTENT_TYPES[format],
                filename=f"outcome-report-{scope}-{str(publication_id)[:8]}.{format}",
            )

    def authorize(
        self,
        *,
        publication_id: UUID,
        scope: str,
        program_id: UUID | None = None,
        enforce_limit: bool = True,
    ) -> AuthorizedReport:
        if scope == "student":
            report, scopes, include_evidence = self._student_report(publication_id)
        elif scope == "cohort":
            report, scopes, include_evidence = self._cohort_report(publication_id, program_id)
        else:
            raise ExportNotFound
        # Defence in depth: whatever the reader returned must be exactly what was asked for.
        if report.kind != scope or report.header.publication_id != publication_id:
            raise ExportNotFound
        rows = count_lines(report, include_evidence=include_evidence)
        if enforce_limit and rows > self.max_rows:
            raise ExportTooLarge
        return AuthorizedReport(report, scopes, include_evidence, rows)

    def record_audit(
        self,
        *,
        report: Report,
        scopes: list[Scope],
        format: str,
        scope: str,
        rows: int,
        include_evidence: bool,
        content_bytes: bytes,
        job_id: UUID | None = None,
    ) -> None:
        metadata = {
            "publication_id": str(report.header.publication_id),
            "run_id": str(report.header.run_id),
            "format": format,
            "kind": scope,
            "rows": rows,
            "evidence": include_evidence,
            "bytes": len(content_bytes),
        }
        if job_id is not None:
            metadata["job_id"] = str(job_id)
        with transaction.atomic():
            query = AuditEvent.objects.filter(actor=self.actor, action="reports.exported")
            if job_id is not None and query.filter(metadata__job_id=str(job_id)).exists():
                return
            AuditEvent.objects.create(
                actor=self.actor,
                scope=scopes[0],
                action="reports.exported",
                # Identifiers and counts only: never names, scores or other report content.
                metadata=metadata,
            )

    def _student_report(self, publication_id):
        is_student = RoleAssignment.objects.filter(
            user=self.actor, role_id="student", revoked_at__isnull=True
        ).exists()
        if not is_student:
            raise PermissionDenied("This action is not permitted in this scope.")
        report = self.reader.student_report(publication_id=publication_id, student=self.actor)
        if report is None:
            raise ExportNotFound
        scopes = list(Scope.objects.filter(pk__in=report.scope_ids).order_by("pk"))
        # The reader returns published data only; owner is always the requesting student.
        published = ResourceContext(owner_id=self.actor.pk, published=True)
        released = ResourceContext(owner_id=self.actor.pk, published=True, released=True)
        allowed = [
            s
            for s in scopes
            if authorization.allows(
                principal=self.actor, capability="outcomes.view", scope=s, resource=published
            )
        ]
        if not allowed:
            raise ExportNotFound
        include_evidence = any(
            authorization.allows(
                principal=self.actor, capability="evidence.view", scope=s, resource=released
            )
            for s in allowed
        )
        return report, allowed, include_evidence

    def _cohort_report(self, publication_id, program_id):
        inherited_by_cap, exact_by_cap = authorization.scope_ids_by_capability(
            self.actor, ("outcomes.view", "evidence.view")
        )
        view_inherited = inherited_by_cap["outcomes.view"]
        view_exact = exact_by_cap["outcomes.view"]
        if not (view_inherited or view_exact):
            # No faculty/coordinator access at all, e.g. a student asking for a cohort report.
            raise PermissionDenied("This action is not permitted in this scope.")
        scope = (
            Scope.objects.filter(pk=program_id)
            .filter(authorization.scope_filter_from_ids(view_inherited, view_exact, prefix=""))
            .first()
        )
        if scope is None:
            raise ExportNotFound
        report = self.reader.cohort_report(publication_id=publication_id, program_id=program_id)
        if report is None or program_id not in report.scope_ids:
            raise ExportNotFound
        ev_inherited = inherited_by_cap["evidence.view"]
        ev_exact = exact_by_cap["evidence.view"]
        include_evidence = bool(ev_inherited or ev_exact) and (
            Scope.objects.filter(pk=scope.pk)
            .filter(authorization.scope_filter_from_ids(ev_inherited, ev_exact, prefix=""))
            .exists()
        )
        return report, [scope], include_evidence

    @staticmethod
    def _render(report: Report, format: str, include_evidence: bool, generated_at: datetime):
        render = render_pdf if format == "pdf" else render_csv
        try:
            return render(report, include_evidence=include_evidence, generated_at=generated_at)
        except Exception as exc:
            # Log the failure type only; the report content is private.
            logger.error("Report rendering failed: %s", type(exc).__name__)
            raise ReportGenerationError from exc


class ReportServiceProvider:
    """Composition root: injects the request actor and the publication reader."""

    def __init__(self, reader: PublicationReader | None = None):
        self.reader = reader

    def provide(self, service_class, *, actor):
        return service_class(actor=actor, reader=self.reader)


report_service_provider = ReportServiceProvider(AcademicPublicationReader())
