"""Instructor home read model (UI-11): assigned offerings, grading progress, action feed."""

from __future__ import annotations

import datetime as dt
import re
from collections import defaultdict
from typing import Any

from django.db.models import Count, OuterRef, Q, Subquery
from django.http import Http404
from scoring.services.publications import PublicationService
from wireup import injectable

from .. import scoping
from ..models import (
    AcademicTerm,
    CourseOffering,
    Enrollment,
    Grade,
    GradeBatch,
    ProgramCourse,
    Publication,
    Syllabus,
)

ACTION_SEVERITY = {"stale_publication": 0, "absent": 1, "syllabus_draft": 2, "unreleased": 3}


@injectable
class InstructorDashboardService:
    def __init__(self, publication_service: PublicationService | None = None):
        self.publication_service = publication_service or PublicationService()

    def term_label(self, term: AcademicTerm) -> str:
        """Fall Y -> 'Y–Y+1 Fall'; Spring/Summer Y -> 'Y-1–Y Spring'."""
        span = (
            f"{term.year}–{term.year + 1}"
            if term.season == AcademicTerm.Season.FALL
            else f"{term.year - 1}–{term.year}"
        )
        return f"{span} {term.get_season_display()}"

    def course_label(self, course, section: str) -> str:
        return f"{re.sub(r'^([A-Za-z]+)(\d)', r'\1 \2', course.code)}-{section}"

    def _current_term_id(self, terms: list[AcademicTerm], today: dt.date):
        active = [t for t in terms if t.starts_at <= today <= t.ends_at]
        pool = active or [t for t in terms if t.starts_at <= today] or terms
        return max(pool, key=lambda t: t.starts_at).pk if pool else None

    def _assigned_offerings(self, user):
        """Strict isolation: must have an InstructorAssignment AND pass scope_offerings."""
        qs = CourseOffering.objects.filter(instructor_assignments__user=user)
        return (
            scoping.scope_offerings(user, qs).select_related("program", "course", "term").distinct()
        )

    def build(self, user: Any, *, term_id: str | None = None, today: dt.date | None = None) -> dict:
        today = today or dt.date.today()
        assigned = self._assigned_offerings(user)
        institution_ids = (
            assigned.order_by().values_list("term__institution_id", flat=True).distinct()
        )
        terms = list(
            AcademicTerm.objects.filter(institution_id__in=institution_ids).order_by("-starts_at")
        )
        current_id = self._current_term_id(terms, today)
        if term_id:
            selected = next((t for t in terms if str(t.pk) == str(term_id)), None)
            if selected is None:
                raise Http404("Term not found.")
        else:
            selected = next((t for t in terms if t.pk == current_id), None)

        payload = {
            "terms": [
                {
                    "id": str(t.pk),
                    "label": self.term_label(t),
                    "is_current": t.pk == current_id,
                    "read_only": t.pk != current_id,
                }
                for t in terms
            ],
            "selected_term": str(selected.pk) if selected else None,
            "read_only": bool(selected and selected.pk != current_id),
            "offerings": [],
            "actions": [],
        }
        if selected is None:
            return payload

        offerings = sorted(
            assigned.filter(term_id=selected.pk),
            key=lambda o: (o.course.code, o.section, o.program.code),
        )
        ids = [o.pk for o in offerings]
        if not ids:
            return payload

        # Grade progress: exempt/withdrawn leave the denominator; only MISSING (shown as Absent) blocks.
        grade_rows = {
            r["offering_id"]: r
            for r in Grade.objects.filter(
                offering_id__in=ids, enrollment__eligible_for_outcomes=True
            )
            .exclude(state__in=[Grade.State.EXEMPT, Grade.State.WITHDRAWN])
            .order_by()
            .values("offering_id")
            .annotate(
                total=Count("id"),
                scored=Count("id", filter=Q(state=Grade.State.SCORED)),
                absent=Count("id", filter=Q(state=Grade.State.MISSING)),
                released=Count(
                    "id", filter=Q(batch__released_at__isnull=False) & ~Q(state=Grade.State.MISSING)
                ),
                unreleased=Count(
                    "id", filter=Q(batch__released_at__isnull=True) & ~Q(state=Grade.State.MISSING)
                ),
            )
        }
        enrolled = dict(
            Enrollment.objects.filter(offering_id__in=ids, eligible_for_outcomes=True)
            .order_by()
            .values_list("offering_id")
            .annotate(n=Count("id"))
        )
        unreleased_batches = dict(
            GradeBatch.objects.filter(
                offering_id__in=ids,
                released_at__isnull=True,
                grades__isnull=False,
            )
            .order_by()
            .values_list("offering_id")
            .annotate(batches=Count("id", distinct=True))
        )
        syllabus_states: dict[Any, set] = defaultdict(set)
        for off_id, status in Syllabus.objects.filter(
            offering_id__in=ids, status__in=[Syllabus.Status.DRAFT, Syllabus.Status.APPROVED]
        ).values_list("offering_id", "status"):
            syllabus_states[off_id].add(status)

        newest_version = (
            Publication.objects.filter(
                offering_id=OuterRef("offering_id"), audience=Publication.Audience.FACULTY
            )
            .order_by("-series_version")
            .values("series_version")[:1]
        )
        latest_pub: dict[Any, Publication] = {}
        for pub in Publication.objects.filter(
            offering_id__in=ids,
            audience=Publication.Audience.FACULTY,
            series_version=Subquery(newest_version),
        ).order_by("offering_id", "id"):
            latest_pub.setdefault(pub.offering_id, pub)
        stale = self.publication_service.batch_is_stale(publications=list(latest_pub.values()))

        # Many-to-many: every approved program link of the course, not just the offering's program.
        course_ids = {o.course_id for o in offerings}
        tags_by_course: dict[Any, dict] = defaultdict(dict)
        for link in ProgramCourse.objects.filter(
            course_id__in=course_ids, status=ProgramCourse.Status.APPROVED
        ).select_related("program"):
            tags_by_course[link.course_id][link.program_id] = link.program
        for o in offerings:
            tags_by_course[o.course_id][o.program_id] = o.program

        # One row per course section (sibling program offerings of the same section are merged).
        groups: dict[tuple, list[CourseOffering]] = defaultdict(list)
        for o in offerings:
            groups[(o.course_id, o.section)].append(o)

        rows = []
        for members in groups.values():
            primary = members[0]
            member_ids = [m.pk for m in members]
            totals = {k: 0 for k in ("total", "scored", "released", "unreleased", "absent")}
            for mid in member_ids:
                for k in totals:
                    totals[k] += (grade_rows.get(mid) or {}).get(k, 0)
            statuses = set().union(*(syllabus_states.get(mid, set()) for mid in member_ids))
            rows.append(
                {
                    "id": str(primary.pk),
                    "offering_ids": [str(m) for m in member_ids],
                    "label": self.course_label(primary.course, primary.section),
                    "course_code": primary.course.code,
                    "course_title": primary.course.title,
                    "section": primary.section,
                    "programs": [
                        {"id": str(p.pk), "code": p.code, "title": p.title}
                        for p in sorted(
                            tags_by_course[primary.course_id].values(), key=lambda p: p.code
                        )
                    ],
                    "enrolled": sum(enrolled.get(m, 0) for m in member_ids),
                    "grades": {
                        **totals,
                        "graded_pct": (totals["scored"] * 100 // totals["total"])
                        if totals["total"]
                        else 0,
                    },
                    "syllabus_status": (
                        "approved"
                        if Syllabus.Status.APPROVED in statuses
                        else "draft"
                        if statuses
                        else "none"
                    ),
                    "has_draft": Syllabus.Status.DRAFT in statuses,
                    "unreleased_batches": sum(unreleased_batches.get(m, 0) for m in member_ids),
                    "stale_publication": any(
                        stale.get(latest_pub[m].pk, False) for m in member_ids if m in latest_pub
                    ),
                }
            )
        payload["offerings"] = rows

        if not payload["read_only"]:
            actions = []
            for r in rows:
                base = {"offering_id": r["id"], "offering_label": r["label"]}
                if r["stale_publication"]:
                    actions.append(
                        {**base, "kind": "stale_publication", "count": None, "tab": "publications"}
                    )
                if r["grades"]["absent"]:
                    actions.append(
                        {
                            **base,
                            "kind": "absent",
                            "count": r["grades"]["absent"],
                            "tab": "gradebook",
                        }
                    )
                if r["has_draft"]:
                    actions.append(
                        {**base, "kind": "syllabus_draft", "count": None, "tab": "syllabus"}
                    )
                if r["unreleased_batches"]:
                    actions.append(
                        {
                            **base,
                            "kind": "unreleased",
                            "count": r["unreleased_batches"],
                            "tab": "gradebook",
                        }
                    )
            payload["actions"] = sorted(
                actions, key=lambda a: (ACTION_SEVERITY[a["kind"]], a["offering_label"])
            )
        return payload
