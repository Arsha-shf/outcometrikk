"""Read-only contracts exposed by the catalog bounded context."""

from dataclasses import dataclass
from typing import Protocol
from uuid import UUID


@dataclass(frozen=True, slots=True)
class ProgramSnapshot:
    id: UUID
    department_id: UUID
    code: str
    status: str
    input_revision: int


@dataclass(frozen=True, slots=True)
class OfferingSnapshot:
    id: UUID
    program_id: UUID
    course_id: UUID
    term_id: UUID
    section: str
    status: str
    input_revision: int


class CatalogSelectors(Protocol):
    """Queries other contexts may request without importing catalog models."""

    def get_program(self, program_id: UUID) -> ProgramSnapshot | None: ...

    def get_offering(self, offering_id: UUID) -> OfferingSnapshot | None: ...


class DjangoCatalogSelectors:
    """Django-backed implementation of the catalog's read-only public contract."""

    @staticmethod
    def get_program(program_id: UUID) -> ProgramSnapshot | None:
        from .models import Program

        program = Program.objects.filter(pk=program_id).first()
        if program is None:
            return None
        return ProgramSnapshot(
            id=program.pk,
            department_id=program.department_id,
            code=program.code,
            status=program.status,
            input_revision=program.input_revision,
        )

    @staticmethod
    def get_offering(offering_id: UUID) -> OfferingSnapshot | None:
        from .models import CourseOffering

        offering = CourseOffering.objects.filter(pk=offering_id).first()
        if offering is None:
            return None
        return OfferingSnapshot(
            id=offering.pk,
            program_id=offering.program_id,
            course_id=offering.course_id,
            term_id=offering.term_id,
            section=offering.section,
            status=offering.status,
            input_revision=offering.input_revision,
        )
