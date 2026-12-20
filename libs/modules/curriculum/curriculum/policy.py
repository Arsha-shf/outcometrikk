"""Versioned curriculum contribution and policy-decision rules."""

from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from django.core.exceptions import ValidationError

# Course-to-PO contribution weight governance (CUR-03 / PRD §11.2 FR-204, §12)
COURSE_PO_WEIGHT_GOVERNANCE_CAPABILITY = "syllabus.approve"
COURSE_PO_WEIGHT_GOVERNANCE_ROLE = "program_coordinator"
COURSE_PO_WEIGHT_DEFAULT_LEVEL = "offering_syllabus_version"
MIN_COURSE_PO_WEIGHT = 1
MAX_COURSE_PO_WEIGHT = 5
CUMULATIVE_PO_QUANTIZE = Decimal("0.1")

# --- DEC-01: policy decision register (PRD §12) ---------------------------
# Question keys and options come only from PRD §12. Do not add options here
# without a coordinator-approved source; unresolved questions stay unresolved.
QUESTION_WEIGHT_OWNERSHIP = "course_po_weight_ownership"
QUESTION_RETAKE_ATTEMPT = "retake_attempt"
QUESTION_PROVISIONAL_VISIBILITY = "provisional_visibility"
QUESTION_ROUNDING = "rounding_convention"
QUESTION_EXCUSAL_WITHDRAWAL = "excusal_withdrawal"
POLICY_DECISION_CAPABILITY = "policy.decide"


# Relative pytest node id (no leading '/' or '..'), e.g.:
# "libs/modules/scoring/scoring/tests/test_calc03_publications.py::test_publication_immutability_enforced"
# or "libs/modules/curriculum/curriculum/tests/test_foo.py::TestClass::test_method[param]"
def is_valid_linked_test_node_id(node_id: str) -> bool:
    """Validate a repository-relative pytest node id without backtracking regexes."""
    file_path, separator, target = node_id.partition("::")
    if not separator:
        return False

    path_parts = file_path.split("/")
    if not path_parts or any(not part for part in path_parts):
        return False
    filename = path_parts[-1]
    if not filename.endswith(".py"):
        return False
    path_parts[-1] = filename[:-3]
    if any(not _is_path_component(part) for part in path_parts):
        return False

    target_parts = target.split("::")
    if len(target_parts) not in (1, 2):
        return False
    final_target = target_parts[-1]
    if final_target.endswith("]"):
        parameter_start = final_target.rfind("[")
        if parameter_start < 0:
            return False
        parameter = final_target[parameter_start + 1 : -1]
        if not parameter or any(char.isspace() or char == "]" for char in parameter):
            return False
        target_parts[-1] = final_target[:parameter_start]
    elif "[" in final_target or "]" in final_target:
        return False

    return all(_is_identifier(part) for part in target_parts)


def _is_path_component(value: str) -> bool:
    return bool(value) and all(
        char.isascii() and (char.isalnum() or char in "_-") for char in value
    )


def _is_identifier(value: str) -> bool:
    if not value or not (value[0].isascii() and (value[0].isalpha() or value[0] == "_")):
        return False
    return all(char == "_" or char.isalnum() for char in value[1:])


# question -> allowed options. The first option is the PRD §12 default proposal.
POLICY_QUESTION_OPTIONS: dict[str, tuple[str, ...]] = {
    QUESTION_WEIGHT_OWNERSHIP: ("coordinator_per_offering", "coordinator_per_catalog_course"),
    QUESTION_RETAKE_ATTEMPT: ("latest_approved_attempt", "all_attempts"),
    QUESTION_PROVISIONAL_VISIBILITY: ("distinctly_marked", "blocked_until_published"),
    QUESTION_ROUNDING: ("display_one_decimal_round_half_up",),
    QUESTION_EXCUSAL_WITHDRAWAL: ("exempt_removes_weight", "block_publication"),
}


def is_valid_policy_option(question_key: str, option: str) -> bool:
    return option in POLICY_QUESTION_OPTIONS.get(question_key, ())


def is_valid_course_po_weight(weight: object) -> bool:
    """Return True if weight is a strict integer in the range 1..5 inclusive."""
    return (
        isinstance(weight, int)
        and not isinstance(weight, bool)
        and MIN_COURSE_PO_WEIGHT <= weight <= MAX_COURSE_PO_WEIGHT
    )


def compute_cumulative_po_attainment(
    course_attainments: Iterable[tuple[Decimal | float | int, int]],
) -> Decimal | None:
    """Compute cumulative PO attainment across eligible approved course contributions.

    Given eligible approved `(course_po_score, weight)` pairs:
    - Each `weight` must be a strict integer between 1 and 5 inclusive.
    - If there are no eligible contributions, returns `None` (`NOT_ASSESSED`, never 0).
    - Otherwise computes sum(score * weight) / sum(weight) using Decimal arithmetic
      without intermediate rounding, quantized to 0.1 with ROUND_HALF_UP.
      Example: [(85, 5), (90, 3)] -> (85*5 + 90*3) / 8 = 695 / 8 = 86.875 -> Decimal("86.9").
    """
    numerator = Decimal(0)
    denominator = 0

    for score, weight in course_attainments:
        if not is_valid_course_po_weight(weight):
            raise ValidationError(
                {
                    "weight": (
                        f"Course-to-PO contribution weight must be an integer between "
                        f"{MIN_COURSE_PO_WEIGHT} and {MAX_COURSE_PO_WEIGHT}."
                    )
                }
            )
        if isinstance(score, bool) or score is None:
            raise ValidationError({"score": "Course PO score must be a valid numeric value."})
        try:
            score_dec = score if isinstance(score, Decimal) else Decimal(str(score))
        except (InvalidOperation, ValueError, TypeError) as exc:
            raise ValidationError(
                {"score": "Course PO score must be a valid numeric value."}
            ) from exc

        numerator += score_dec * Decimal(weight)
        denominator += weight

    if denominator == 0:
        return None

    raw = numerator / Decimal(denominator)
    return raw.quantize(CUMULATIVE_PO_QUANTIZE, rounding=ROUND_HALF_UP)
