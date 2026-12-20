"""Provider contracts used by scoring workflows to capture their inputs."""

from typing import Protocol
from uuid import UUID

from catalog import CatalogSelectors
from curriculum import CurriculumSelectors
from gradebook import GradebookSelectors


class ScoringSelectors(Protocol):
    """Composition contract for scoring's cross-context read dependencies."""

    @property
    def catalog(self) -> CatalogSelectors: ...

    @property
    def curriculum(self) -> CurriculumSelectors: ...

    @property
    def gradebook(self) -> GradebookSelectors: ...

    def offering_ids_for_program(self, program_id: UUID) -> tuple[UUID, ...]: ...
