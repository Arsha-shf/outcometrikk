"""Query workload specifications encapsulated as Command objects."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from academic import scoping, selectors
from academic.models import CourseOffering, Enrollment, Grade, OutcomeScore

from observe_perf.context import BenchmarkContext


@dataclass(frozen=True)
class QuerySpec:
    """Command object describing one measurable query/service workload."""

    name: str
    family: str
    state: str
    filters: str
    run: Callable[[], Any]
    plan: Callable[[], Any] | None = None
    concurrent: bool = False


def build_query_specs(ctx: BenchmarkContext, export_service_cls: Any) -> list[QuerySpec]:
    """Build the ordered catalog of read/analytics/export query specifications."""
    coord = ctx.coordinator
    student = ctx.student
    latest = ctx.latest_offering
    program = ctx.program
    pub_svc = ctx.publication_service
    stu_svc = ctx.student_publication_service

    def gradebook():
        return (
            Grade.objects.filter(offering=latest)
            .select_related("enrollment__student", "assessment", "batch")
            .order_by("enrollment_id", "assessment_id")
        )

    def offering_qs(user):
        return scoping.scope_offerings(
            user, CourseOffering.objects.select_related("course", "term")
        )[:25]

    def enrollment_qs(user):
        return scoping.scope_enrollments(user, Enrollment.objects.all()).order_by("id")[:50]

    def cohort_scores():
        return (
            ctx.faculty_offering_pub.run.scores.filter(level=OutcomeScore.Level.COURSE_PO)
            .select_related("offering", "program_outcome")
            .order_by("outcome_code", "id")
        )

    def make_export(user, pub, fmt: str, scope: str) -> Callable[[], Any]:
        kwargs = {"program_id": program.pk} if scope == "cohort" else {}
        return lambda: export_service_cls(actor=user).export(
            publication_id=pub.pk, format=fmt, scope=scope, **kwargs
        )

    return [
        QuerySpec(
            "crud_offerings_staff",
            "scoped_crud",
            "draft",
            "coordinator, page=25",
            lambda: list(offering_qs(coord)),
            lambda: offering_qs(coord),
        ),
        QuerySpec(
            "crud_offerings_student",
            "scoped_crud",
            "draft",
            "student, page=25",
            lambda: list(offering_qs(student)),
            lambda: offering_qs(student),
        ),
        QuerySpec(
            "crud_enrollments_student",
            "scoped_crud",
            "draft",
            "student, page=50",
            lambda: list(enrollment_qs(student)),
            lambda: enrollment_qs(student),
        ),
        QuerySpec(
            "crud_roster_offering",
            "scoped_crud",
            "draft",
            "eligible roster, one offering",
            lambda: list(selectors.eligible_roster(latest)),
            lambda: selectors.eligible_roster(latest),
        ),
        QuerySpec(
            "gradebook_full",
            "gradebook",
            "draft",
            "one offering, all grades",
            lambda: list(gradebook()),
            gradebook,
            concurrent=True,
        ),
        QuerySpec(
            "gradebook_page_200",
            "gradebook",
            "draft",
            "one offering, page=200",
            lambda: list(gradebook()[:200]),
            lambda: gradebook()[:200],
        ),
        QuerySpec(
            "evidence_student_drilldown",
            "evidence",
            "published",
            "student audience, own scores",
            lambda: list(stu_svc.list_scores(publication=ctx.student_offering_pub, actor=student)),
            lambda: stu_svc.list_scores(publication=ctx.student_offering_pub, actor=student),
        ),
        QuerySpec(
            "evidence_staff_drilldown",
            "evidence",
            "published",
            "faculty audience, one student",
            lambda: list(
                pub_svc.list_scores(publication=ctx.faculty_offering_pub, student_id=student.pk)
            ),
            lambda: pub_svc.list_scores(
                publication=ctx.faculty_offering_pub, student_id=student.pk
            ),
        ),
        QuerySpec(
            "publication_list_staff",
            "publication",
            "published",
            "coordinator, page=25",
            lambda: list(pub_svc.get_queryset(actor=coord)[:25]),
            lambda: pub_svc.get_queryset(actor=coord)[:25],
            concurrent=True,
        ),
        QuerySpec(
            "publication_list_student",
            "publication",
            "published",
            "student, page=25",
            lambda: list(stu_svc.get_queryset(actor=student)[:25]),
            lambda: stu_svc.get_queryset(actor=student)[:25],
            concurrent=True,
        ),
        QuerySpec(
            "publication_is_stale_offering",
            "publication",
            "published",
            "offering publication",
            lambda: pub_svc.is_stale(publication=ctx.faculty_offering_pub),
            None,
            concurrent=True,
        ),
        QuerySpec(
            "publication_is_stale_program",
            "publication",
            "published",
            "program publication",
            lambda: pub_svc.is_stale(publication=ctx.faculty_program_pub),
        ),
        QuerySpec(
            "analytics_cohort_offering",
            "analytics",
            "published",
            "offering publication",
            lambda: ctx.analytics_service.cohort_summary(publication=ctx.faculty_offering_pub),
            cohort_scores,
            concurrent=True,
        ),
        QuerySpec(
            "analytics_cohort_program",
            "analytics",
            "published",
            "program publication",
            lambda: ctx.analytics_service.cohort_summary(publication=ctx.faculty_program_pub),
        ),
        QuerySpec(
            "analytics_trends",
            "analytics",
            "published",
            f"{len(ctx.trend_publications)} term publications",
            lambda: ctx.analytics_service.compare_trends(publications=list(ctx.trend_publications)),
        ),
        QuerySpec(
            "export_cohort_csv",
            "export",
            "published",
            "cohort, csv",
            make_export(coord, ctx.faculty_offering_pub, "csv", "cohort"),
        ),
        QuerySpec(
            "export_cohort_pdf",
            "export",
            "published",
            "cohort, pdf",
            make_export(coord, ctx.faculty_offering_pub, "pdf", "cohort"),
        ),
        QuerySpec(
            "export_student_csv",
            "export",
            "published",
            "student, csv",
            make_export(student, ctx.student_offering_pub, "csv", "student"),
        ),
        QuerySpec(
            "export_student_pdf",
            "export",
            "published",
            "student, pdf",
            make_export(student, ctx.student_offering_pub, "pdf", "student"),
        ),
    ]


def build_stale_publication_spec(ctx: BenchmarkContext) -> QuerySpec:
    """Build the post-mutation stale publication check specification."""
    return QuerySpec(
        "publication_is_stale_after_input_change",
        "publication",
        "published (stale)",
        "offering publication, 1 changed grade",
        lambda: ctx.publication_service.is_stale(publication=ctx.faculty_offering_pub),
    )
