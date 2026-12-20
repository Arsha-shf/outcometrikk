"""Versioned eligibility rules owned by the gradebook context."""

POLICY_VERSION = "proposed-v1"

ELIGIBILITY_BY_STATUS: dict[str, bool] = {
    "enrolled": True,
    "completed": True,
    "withdrawn": False,
    "incomplete": False,
}


def is_eligible(status: str) -> bool:
    return ELIGIBILITY_BY_STATUS[status]
