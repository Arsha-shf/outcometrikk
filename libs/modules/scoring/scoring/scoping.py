"""Scoring visibility rules derived from shared access contracts."""

from access.models import RoleAssignment, Scope
from access.policy import authorization
from django.db.models import Exists, OuterRef, Q

from .models import CalculationRun, OutcomeScore, Publication


def _student_offering_ids(user):
    return RoleAssignment.objects.filter(
        user=user, role_id="student", revoked_at__isnull=True
    ).values_list("scope_id", flat=True)


CALCULATION_PROGRAM_CAPABILITIES = (
    "outcomes.view",
    "program.manage",
)

CALCULATION_OFFERING_CAPABILITIES = (
    "grades.view",
    "grades.edit",
    "grades.release",
    "offering.manage",
    "outcomes.view",
)


def scope_calculation_runs(user, qs):
    """Calculation runs are visible only to authorized staff; never exposed to students."""

    if user is None or not getattr(user, "is_authenticated", False):
        return qs.none()

    all_caps = tuple(
        dict.fromkeys(CALCULATION_PROGRAM_CAPABILITIES + CALCULATION_OFFERING_CAPABILITIES)
    )
    inherited_by_cap, exact_by_cap = authorization.scope_ids_by_capability(user, all_caps)

    prog_inherited = set().union(*(inherited_by_cap[c] for c in CALCULATION_PROGRAM_CAPABILITIES))
    prog_exact = set().union(*(exact_by_cap[c] for c in CALCULATION_PROGRAM_CAPABILITIES))
    off_inherited = set().union(*(inherited_by_cap[c] for c in CALCULATION_OFFERING_CAPABILITIES))
    off_exact = set().union(*(exact_by_cap[c] for c in CALCULATION_OFFERING_CAPABILITIES))

    if not (prog_inherited or prog_exact or off_inherited or off_exact):
        return qs.none()

    scope_clause = Q()
    if prog_inherited or prog_exact:
        scope_clause |= Q(kind=Scope.Kind.PROGRAM) & authorization.scope_filter_from_ids(
            prog_inherited, prog_exact, prefix=""
        )
    if off_inherited or off_exact:
        scope_clause |= Q(kind=Scope.Kind.OFFERING) & authorization.scope_filter_from_ids(
            off_inherited, off_exact, prefix=""
        )

    program_ids = set()
    offering_ids = set()
    for scope_id, kind in Scope.objects.filter(scope_clause).values_list("pk", "kind"):
        if kind == Scope.Kind.PROGRAM:
            program_ids.add(scope_id)
        elif kind == Scope.Kind.OFFERING:
            offering_ids.add(scope_id)

    if not program_ids and not offering_ids:
        return qs.none()

    clauses = Q()
    if program_ids:
        clauses |= Q(program_id__in=program_ids)
    if offering_ids:
        clauses |= Q(scope_kind=CalculationRun.ScopeKind.OFFERING, offering_id__in=offering_ids)
    return qs.filter(clauses)


PUBLICATION_PROGRAM_CAPABILITIES = (
    "outcomes.view",
    "outcomes.publish",
    "program.manage",
)

PUBLICATION_OFFERING_CAPABILITIES = (
    "grades.view",
    "grades.edit",
    "grades.release",
    "offering.manage",
    "outcomes.view",
)


def _staff_publication_scope_ids(user) -> tuple[set, set]:
    if user is None or not getattr(user, "is_authenticated", False):
        return set(), set()

    all_caps = tuple(
        dict.fromkeys(PUBLICATION_PROGRAM_CAPABILITIES + PUBLICATION_OFFERING_CAPABILITIES)
    )
    inherited_by_cap, exact_by_cap = authorization.scope_ids_by_capability(user, all_caps)

    prog_inherited = set().union(*(inherited_by_cap[c] for c in PUBLICATION_PROGRAM_CAPABILITIES))
    prog_exact = set().union(*(exact_by_cap[c] for c in PUBLICATION_PROGRAM_CAPABILITIES))
    off_inherited = set().union(*(inherited_by_cap[c] for c in PUBLICATION_OFFERING_CAPABILITIES))
    off_exact = set().union(*(exact_by_cap[c] for c in PUBLICATION_OFFERING_CAPABILITIES))

    if not (prog_inherited or prog_exact or off_inherited or off_exact):
        return set(), set()

    scope_clause = Q()
    if prog_inherited or prog_exact:
        scope_clause |= Q(kind=Scope.Kind.PROGRAM) & authorization.scope_filter_from_ids(
            prog_inherited, prog_exact, prefix=""
        )
    if off_inherited or off_exact:
        scope_clause |= Q(kind=Scope.Kind.OFFERING) & authorization.scope_filter_from_ids(
            off_inherited, off_exact, prefix=""
        )

    program_ids = set()
    offering_ids = set()
    for scope_id, kind in Scope.objects.filter(scope_clause).values_list("pk", "kind"):
        if kind == Scope.Kind.PROGRAM:
            program_ids.add(scope_id)
        elif kind == Scope.Kind.OFFERING:
            offering_ids.add(scope_id)

    return program_ids, offering_ids


def has_staff_publication_access(user, publication) -> bool:
    if user is None or not getattr(user, "is_authenticated", False):
        return False
    program_ids, offering_ids = _staff_publication_scope_ids(user)
    if publication.program_id in program_ids:
        return True
    return publication.offering_id is not None and publication.offering_id in offering_ids


def scope_publications(user, qs):
    """Coordinators/admins/staff see scoped publications; students see only their student-audience publications."""

    if user is None or not getattr(user, "is_authenticated", False):
        return qs.none()

    program_ids, offering_ids = _staff_publication_scope_ids(user)
    student_offering_ids = set(_student_offering_ids(user))

    clauses = Q()
    has_clause = False

    if program_ids:
        clauses |= Q(program_id__in=program_ids)
        has_clause = True
    if offering_ids:
        clauses |= Q(offering_id__in=offering_ids)
        has_clause = True
    if student_offering_ids:
        student_program_ids = set(
            Scope.objects.filter(pk__in=student_offering_ids).values_list("parent_id", flat=True)
        )
        has_student_score = Exists(
            OutcomeScore.objects.filter(run_id=OuterRef("run_id"), student=user)
        )
        scope_match = Q(offering_id__in=student_offering_ids)
        if student_program_ids:
            scope_match |= Q(offering__isnull=True, program_id__in=student_program_ids)
        clauses |= Q(audience=Publication.Audience.STUDENT) & scope_match & has_student_score
        has_clause = True

    if not has_clause:
        return qs.none()

    return qs.filter(clauses)
