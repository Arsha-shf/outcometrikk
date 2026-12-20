"""Read-only contracts exposed by the gradebook bounded context."""

from dataclasses import dataclass
from typing import Protocol
from uuid import UUID

from catalog import OfferingSnapshot


@dataclass(frozen=True, slots=True)
class EligibleEnrollmentSnapshot:
    id: UUID
    student_id: UUID
    status: str
    attempt_number: int


class GradebookSelectors(Protocol):
    """Gradebook queries consumed by scoring and reporting workflows."""

    def eligible_enrollments_for_offering(
        self, offering: OfferingSnapshot
    ) -> tuple[EligibleEnrollmentSnapshot, ...]: ...
