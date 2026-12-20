"""HTTP controllers for curriculum-owned routes."""

from .outcomes import ProgramOutcomeController, ProgramOutcomeSetController
from .policy_decisions import PolicyDecisionController
from .syllabi import SyllabusController

__all__ = [
    "PolicyDecisionController",
    "ProgramOutcomeController",
    "ProgramOutcomeSetController",
    "SyllabusController",
]
