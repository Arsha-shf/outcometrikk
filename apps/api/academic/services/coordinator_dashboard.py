"""Coordinator command center read model (UI-08): attainment, action queue, offering readiness."""

from __future__ import annotations

import datetime as dt
from collections import defaultdict
from decimal import Decimal
from typing import Any

from calc.kernel import CTX, DISPLAY_QUANTUM, DISPLAY_ROUNDING
from catalog.services import CatalogWorkspaceService
from curriculum.models import CoursePOContribution, LOPOMapping, ProgramOutcome, ProgramOutcomeSet
from django.conf import settings
from django.db.models import Avg, Count
from django.http import Http404
from scoring.models import CalculationRun, OutcomeScore
from scoring.services import CohortAnalyticsService
from scoring.services.publications import PublicationService
from wireup import injectable

from ..models import (
    AcademicTerm,
    CourseOffering,
    Enrollment,
    InstructorAssignment,
    ProgramCourse,
    Publication,
    Syllabus,
)
from .offering_metrics import (
    GRADE_KEYS,
    course_label,
    current_term_id,
    grade_progress,
    program_tags,
    term_label,
)


def _display(value) -> str | None:
    if value is None:
        return None
    quantized = Decimal(str(value)).quantize(
        DISPLAY_QUANTUM, rounding=DISPLAY_ROUNDING, context=CTX
    )
    return format(quantized, "f")


@injectable
class CoordinatorDashboardService:
    def __init__(
        self,
        catalog_service: CatalogWorkspaceService | None = None,
        analytics_service: CohortAnalyticsService | None = None,
        publication_service: PublicationService | None = None,
    ):
        self.catalog_service = catalog_service or CatalogWorkspaceService()
        self.analytics_service = analytics_service or CohortAnalyticsService()
        self.publication_service = publication_service or PublicationService()

    def build(
        self, user: Any, *, program_id=None, term_id=None, today: dt.date | None = None
    ) -> dict:
        today = today or dt.date.today()
        # Raises PermissionDenied for anyone who coordinates no program.
        programs = sorted(
            self.catalog_service.coordinator_programs(actor=user), key=lambda p: (p.code, p.title)
        )
        program = next((p for p in programs if program_id in (None, p.pk)), None)
        if program is None:
            raise Http404("Program not found.")

        terms = list(
            AcademicTerm.objects.filter(institution_id=program.department.institution_id).order_by(
                "-starts_at"
            )
        )
        current_id = current_term_id(terms, today)
        wanted = term_id or current_id
        term = next((t for t in terms if t.pk == wanted), None)
        if term_id and term is None:
            raise Http404("Term not found.")

        offerings = sorted(
            CourseOffering.objects.filter(program=program, term=term).select_related(
                "program", "course", "term"
            )
            if term
            else [],
            key=lambda o: (o.course.code, o.section),
        )
        ids = [o.pk for o in offerings]
        po_set = (
            ProgramOutcomeSet.objects.filter(
                program=program, status=ProgramOutcomeSet.Status.ACTIVE
            )
            .order_by("-version")
            .first()
        )

        syllabi = self._syllabi(ids)
        mapped, weights = self._mappings(syllabi)
        publications = self._latest_publications(
            user, program, term, ids, include_unterm=bool(term and term.pk == current_id)
        )
        stale = self.publication_service.batch_is_stale(publications=list(publications.values()))
        rows = self._offering_rows(offerings, syllabi, mapped, weights, publications, stale)

        threshold = float(settings.OUTCOME_ATTAINMENT_THRESHOLD)
        program_publication = publications.get(None)
        summary = (
            self.analytics_service.cohort_summary(publication=program_publication)
            if program_publication
            else None
        )
        mapped_codes = set().union(*mapped.values()) if mapped else set()
        outcomes = self._outcomes(po_set, summary, mapped_codes, threshold)

        return {
            "programs": [{"id": str(p.pk), "code": p.code, "title": p.title} for p in programs],
            "selected_program": str(program.pk),
            "terms": [
                {"id": str(t.pk), "label": term_label(t), "is_current": t.pk == current_id}
                for t in terms
            ],
            "selected_term": str(term.pk) if term else None,
            "threshold": threshold,
            "active_po_set_version": po_set.version if po_set else None,
            "publication": {
                "id": summary["publication_id"],
                "po_set_version": summary["po_set_version"],
                "published_at": summary["published_at"],
                "stale": bool(stale.get(program_publication.pk)),
                "sample_size": summary["sample_size"],
                "population_size": summary["population_size"],
                "coverage": summary["coverage"],
            }
            if summary
            else None,
            "outcomes": outcomes,
            "offerings": rows,
            "unoffered_courses": self._unoffered_courses(program, offerings, today),
            "actions": self._actions(rows, outcomes, program_publication, stale),
        }

    def _syllabi(self, offering_ids: list) -> dict[Any, dict]:
        """Newest approved and newest draft syllabus per offering."""
        found: dict[Any, dict] = defaultdict(dict)
        for syllabus in Syllabus.objects.filter(
            offering_id__in=offering_ids,
            status__in=[Syllabus.Status.DRAFT, Syllabus.Status.APPROVED],
        ).order_by("-version"):
            found[syllabus.offering_id].setdefault(syllabus.status, syllabus)
        return found

    def _mappings(self, syllabi: dict) -> tuple[dict, dict]:
        """PO codes mapped by each offering's approved syllabus, and their Course→PO weights."""
        approved = {
            s[Syllabus.Status.APPROVED].pk: offering_id
            for offering_id, s in syllabi.items()
            if Syllabus.Status.APPROVED in s
        }
        mapped: dict[Any, set] = defaultdict(set)
        weights: dict[Any, dict] = defaultdict(dict)
        for syllabus_id, code in LOPOMapping.objects.filter(
            syllabus_id__in=approved, is_active=True
        ).values_list("syllabus_id", "program_outcome__code"):
            mapped[approved[syllabus_id]].add(code)
        for syllabus_id, code, weight in CoursePOContribution.objects.filter(
            syllabus_id__in=approved
        ).values_list("syllabus_id", "program_outcome__code", "weight"):
            weights[approved[syllabus_id]][code] = weight
        return mapped, weights

    def _latest_publications(self, user, program, term, offering_ids, *, include_unterm) -> dict:
        """Latest faculty publication per series, keyed by offering id (None = program series)."""
        if term is None:
            return {}
        visible = self.analytics_service.get_visible_publications(actor=user).filter(
            program=program, audience=Publication.Audience.FACULTY
        )
        latest: dict[Any, Publication] = {}
        for pub in visible.filter(offering_id__in=offering_ids).order_by("-series_version"):
            latest.setdefault(pub.offering_id, pub)
        program_series = visible.filter(offering__isnull=True).order_by("-series_version")
        program_pub = program_series.filter(term=term).first()
        if program_pub is None and include_unterm:
            program_pub = program_series.filter(term__isnull=True).first()
        if program_pub:
            latest[None] = program_pub
        return latest

    def _po_means(self, offering_ids: list) -> dict[Any, list[dict]]:
        """Cohort mean per PO from each offering's newest completed calculation run."""
        runs: dict[Any, Any] = {}
        for offering_id, run_id in (
            CalculationRun.objects.filter(
                offering_id__in=offering_ids,
                scope_kind=CalculationRun.ScopeKind.OFFERING,
                status=CalculationRun.Status.COMPLETED,
            )
            .order_by("-completed_at", "-created_at")
            .values_list("offering_id", "pk")
        ):
            runs.setdefault(offering_id, run_id)
        offering_by_run = {run_id: offering_id for offering_id, run_id in runs.items()}
        means: dict[Any, list[dict]] = defaultdict(list)
        for row in (
            OutcomeScore.objects.filter(
                run_id__in=offering_by_run,
                level=OutcomeScore.Level.COURSE_PO,
                status=OutcomeScore.Status.OK,
            )
            .order_by()
            .values("run_id", "outcome_code")
            .annotate(mean=Avg("value"), n=Count("id"))
        ):
            means[offering_by_run[row["run_id"]]].append(
                {"code": row["outcome_code"], "mean": _display(row["mean"]), "n": row["n"]}
            )
        return means

    def _offering_rows(self, offerings, syllabi, mapped, weights, publications, stale) -> list:
        ids = [o.pk for o in offerings]
        grades = grade_progress(ids)
        enrolled = dict(
            Enrollment.objects.filter(offering_id__in=ids, eligible_for_outcomes=True)
            .order_by()
            .values_list("offering_id")
            .annotate(n=Count("id"))
        )
        instructors: dict[Any, list[str]] = defaultdict(list)
        for assignment in (
            InstructorAssignment.objects.filter(offering_id__in=ids)
            .select_related("user")
            .order_by("user__last_name", "user__first_name")
        ):
            user = assignment.user
            instructors[assignment.offering_id].append(
                f"{user.first_name} {user.last_name}".strip() or user.username
            )
        tags = program_tags(offerings)
        means = self._po_means(ids)

        rows = []
        for offering in offerings:
            key = offering.pk
            found = syllabi.get(key, {})
            draft = found.get(Syllabus.Status.DRAFT)
            publication = publications.get(key)
            progress = grades.get(key) or {}
            codes = mapped.get(key, set()) | set(weights.get(key, {}))
            rows.append(
                {
                    "id": str(key),
                    "course_id": str(offering.course_id),
                    "label": course_label(offering.course, offering.section),
                    "course_title": offering.course.title,
                    "programs": tags[offering.course_id],
                    "instructors": instructors.get(key, []),
                    "enrolled": enrolled.get(key, 0),
                    "grades": {k: progress.get(k, 0) for k in GRADE_KEYS},
                    "syllabus_status": "approved"
                    if Syllabus.Status.APPROVED in found
                    else "draft"
                    if draft
                    else "none",
                    "pending_syllabus_id": str(draft.pk) if draft else None,
                    "mapped_pos": [
                        {"code": code, "weight": weights.get(key, {}).get(code)}
                        for code in sorted(codes, key=lambda c: (len(c), c))
                    ],
                    "po_means": sorted(
                        means.get(key, []), key=lambda m: (len(m["code"]), m["code"])
                    ),
                    "stale_publication": bool(publication and stale.get(publication.pk)),
                }
            )
        return rows

    def _outcomes(self, po_set, summary, mapped_codes, threshold) -> list:
        # Published figures keep their own PO-set version; without a publication use the active set.
        if summary:
            source = summary["outcomes"]
        elif po_set:
            source = [
                {"code": code, "label": label}
                for code, label in ProgramOutcome.objects.filter(outcome_set=po_set)
                .order_by("ordering", "id")
                .values_list("code", "label")
            ]
        else:
            source = []
        outcomes = []
        for item in source:
            mean = item.get("mean")
            outcomes.append(
                {
                    "code": item["code"],
                    "label": item["label"],
                    "mean": mean,
                    "n": item.get("n", 0),
                    "population_size": item.get("population_size", 0),
                    "coverage": item.get("coverage", "0.0000"),
                    "mapped": item["code"] in mapped_codes,
                    "below_target": mean is not None and float(mean) < threshold,
                }
            )
        return outcomes

    def _unoffered_courses(self, program, offerings, today) -> list:
        offered = {o.course_id for o in offerings}
        links = (
            ProgramCourse.objects.filter(
                program=program,
                status=ProgramCourse.Status.APPROVED,
                effective_from__lte=today,
            )
            .exclude(effective_to__lt=today)
            .exclude(course_id__in=offered)
            .select_related("course")
            .order_by("course__code")
        )
        return [
            {"id": str(link.course_id), "code": link.course.code, "title": link.course.title}
            for link in links
        ]

    def _actions(self, rows, outcomes, program_publication, stale) -> list:
        def action(kind, row=None, count=None, syllabus_id=None):
            return {
                "kind": kind,
                "offering_id": row["id"] if row else None,
                "offering_label": row["label"] if row else None,
                "count": count,
                "syllabus_id": syllabus_id,
                "codes": [],
            }

        actions = [
            action("syllabus_approval", r, syllabus_id=r["pending_syllabus_id"])
            for r in rows
            if r["pending_syllabus_id"]
        ]
        if program_publication and stale.get(program_publication.pk):
            actions.append(action("stale_publication"))
        actions += [action("stale_publication", r) for r in rows if r["stale_publication"]]
        actions += [
            action("absent", r, count=r["grades"]["absent"]) for r in rows if r["grades"]["absent"]
        ]
        unmapped = [o["code"] for o in outcomes if not o["mapped"]]
        if rows and unmapped:
            actions.append({**action("unmapped", count=len(unmapped)), "codes": unmapped})
        return actions
