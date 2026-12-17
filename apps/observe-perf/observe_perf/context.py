"""Typed benchmark context value object and loader (Factory)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from academic.models import CourseOffering, Enrollment, Institution, Program, Publication
from academic.services.analytics import CohortAnalyticsService
from academic.services.calculations import CalculationService
from academic.services.publications import PublicationService
from django.contrib.auth import get_user_model
from django.core.management.base import CommandError

User = get_user_model()


@dataclass(frozen=True)
class BenchmarkContext:
    """Immutable domain context loaded from the seeded benchmark database."""

    program: Program
    coordinator: Any
    student: Any
    latest_offering: CourseOffering
    import_target_offering: CourseOffering
    offerings: tuple[CourseOffering, ...]
    faculty_offering_pub: Publication
    student_offering_pub: Publication
    faculty_program_pub: Publication
    trend_publications: tuple[Publication, ...]
    publication_service: PublicationService
    student_publication_service: PublicationService
    analytics_service: CohortAnalyticsService
    calculation_service: CalculationService


def load_benchmark_context() -> BenchmarkContext:
    """Load seeded CSE321 benchmark entities and domain services."""
    try:
        inst = Institution.objects.get(code="PERF")
        program = Program.objects.get(department__institution=inst, code="CSE")
        coordinator = User.objects.get(username="perf.coordinator")
    except Exception as exc:
        raise CommandError(
            "Run `python -m observe_perf.seed --publish` on this database first."
        ) from exc

    offerings = tuple(
        CourseOffering.objects.filter(program=program, course__code="CSE321", section="01")
        .select_related("term", "course")
        .order_by("term__starts_at")
    )
    if not offerings:
        raise CommandError("Seeded CSE321 offerings not found.")

    latest = offerings[-1]
    target = CourseOffering.objects.get(program=program, course__code="CSE321", section="02")
    fac = Publication.Audience.FACULTY
    stu = Publication.Audience.STUDENT

    fac_off = Publication.objects.filter(offering=latest, audience=fac).first()
    stu_off = Publication.objects.filter(offering=latest, audience=stu).first()
    fac_prog = Publication.objects.filter(
        program=program, offering__isnull=True, audience=fac
    ).first()
    if not (fac_off and stu_off and fac_prog):
        raise CommandError("Publications missing: seed with --publish.")

    first_enrollment = (
        Enrollment.objects.filter(offering=latest, eligible_for_outcomes=True)
        .select_related("student")
        .order_by("student_id")
        .first()
    )
    if first_enrollment is None:
        raise CommandError("No eligible student enrollments found in latest offering.")

    pub_svc = PublicationService(actor=coordinator)
    trend_pubs = tuple(
        Publication.objects.filter(
            program=program,
            audience=fac,
            offering__course__code="CSE321",
            offering__section="01",
        )
    )
    return BenchmarkContext(
        program=program,
        coordinator=coordinator,
        student=first_enrollment.student,
        latest_offering=latest,
        import_target_offering=target,
        offerings=offerings,
        faculty_offering_pub=fac_off,
        student_offering_pub=stu_off,
        faculty_program_pub=fac_prog,
        trend_publications=trend_pubs,
        publication_service=pub_svc,
        student_publication_service=PublicationService(actor=first_enrollment.student),
        analytics_service=CohortAnalyticsService(publication_service=pub_svc, actor=coordinator),
        calculation_service=CalculationService(),
    )
