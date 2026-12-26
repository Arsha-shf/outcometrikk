"""Read-only helpers shared by the instructor and coordinator dashboard read models."""

from __future__ import annotations

import datetime as dt
import re
from collections import defaultdict
from typing import Any

from django.db.models import Count, Q

from ..models import AcademicTerm, Grade, ProgramCourse

GRADE_KEYS = ("total", "scored", "released", "unreleased", "absent")


def term_label(term: AcademicTerm) -> str:
    """Fall Y -> 'Y–Y+1 Fall'; Spring/Summer Y -> 'Y-1–Y Spring'."""
    span = (
        f"{term.year}–{term.year + 1}"
        if term.season == AcademicTerm.Season.FALL
        else f"{term.year - 1}–{term.year}"
    )
    return f"{span} {term.get_season_display()}"


def course_label(course, section: str) -> str:
    return f"{re.sub(r'^([A-Za-z]+)(\d)', r'\1 \2', course.code)}-{section}"


def current_term_id(terms: list[AcademicTerm], today: dt.date):
    active = [t for t in terms if t.starts_at <= today <= t.ends_at]
    pool = active or [t for t in terms if t.starts_at <= today] or terms
    return max(pool, key=lambda t: t.starts_at).pk if pool else None


def grade_progress(offering_ids: list) -> dict[Any, dict]:
    """Exempt/withdrawn leave the denominator; only MISSING (shown as Absent) blocks."""
    released = Q(batch__released_at__isnull=False) & ~Q(state=Grade.State.MISSING)
    unreleased = Q(batch__released_at__isnull=True) & ~Q(state=Grade.State.MISSING)
    return {
        row["offering_id"]: row
        for row in Grade.objects.filter(
            offering_id__in=offering_ids, enrollment__eligible_for_outcomes=True
        )
        .exclude(state__in=[Grade.State.EXEMPT, Grade.State.WITHDRAWN])
        .order_by()
        .values("offering_id")
        .annotate(
            total=Count("id"),
            scored=Count("id", filter=Q(state=Grade.State.SCORED)),
            absent=Count("id", filter=Q(state=Grade.State.MISSING)),
            released=Count("id", filter=released),
            unreleased=Count("id", filter=unreleased),
        )
    }


def program_tags(
    offerings: list, *, as_of: dt.date | None = None
) -> dict[Any, list[dict]]:
    """Many-to-many: every currently effective approved program link of each course, plus the offering's own."""
    reference_date = as_of or dt.date.today()
    by_course: dict[Any, dict] = defaultdict(dict)
    for link in (
        ProgramCourse.objects.filter(
            course_id__in={o.course_id for o in offerings},
            status=ProgramCourse.Status.APPROVED,
            effective_from__lte=reference_date,
        )
        .exclude(effective_to__lt=reference_date)
        .select_related("program")
    ):
        by_course[link.course_id][link.program_id] = link.program
    for offering in offerings:
        by_course[offering.course_id][offering.program_id] = offering.program
    return {
        course_id: [
            {"id": str(p.pk), "code": p.code, "title": p.title}
            for p in sorted(programs.values(), key=lambda p: p.code)
        ]
        for course_id, programs in by_course.items()
    }
