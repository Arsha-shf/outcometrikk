"""Read-only contracts exposed by the curriculum bounded context."""

from dataclasses import dataclass
from typing import Protocol
from uuid import UUID

from catalog import OfferingSnapshot


@dataclass(frozen=True, slots=True)
class LearningOutcomeSnapshot:
    id: UUID
    code: str
    title: str
    sequence: int


class CurriculumSelectors(Protocol):
    """Curriculum queries keyed by the catalog's stable offering contract."""

    def outcomes_for_offering(
        self, offering: OfferingSnapshot
    ) -> tuple[LearningOutcomeSnapshot, ...]: ...
