"""Server-owned student PO profile projection for published score snapshots."""

from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from ..models import OutcomeScore

CANONICAL_PO_CODES = tuple(f"PO{index}" for index in range(1, 12))
PROFILE_FORMULA = "Σ (weight × source_score) / Σ (weight)"
STATUS_LABELS = {
    OutcomeScore.Status.OK: "Measured",
    OutcomeScore.Status.NOT_ASSESSED: "Not assessed",
    OutcomeScore.Status.INCOMPLETE: "Incomplete",
    OutcomeScore.Status.UNMAPPED: "Unmapped",
    OutcomeScore.Status.ALL_EXEMPT: "All exempt",
}


def _normalize_po_code(code: str) -> str:
    match = re.fullmatch(r"po[\s_-]*0*(\d+)", code.strip(), flags=re.IGNORECASE)
    return f"PO{int(match.group(1))}" if match else code.strip().upper()


def _display_decimal(raw: str | Decimal | int | None) -> str:
    if raw is None or str(raw).strip() == "":
        return "—"
    try:
        value = Decimal(str(raw)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        return "0.0"
    return format(value, ".1f")


def _as_text(value, fallback: str | None = None) -> str | None:
    if isinstance(value, str) and value:
        return value
    if isinstance(value, (int, float, Decimal)) and not isinstance(value, bool):
        return str(value)
    return fallback


def _exemptions(raw) -> list[dict[str, str]]:
    if not isinstance(raw, list):
        return []
    result = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        label = next(
            (
                _as_text(item.get(key))
                for key in ("assessment_code", "lo_code", "course_code")
                if _as_text(item.get(key))
            ),
            "Item",
        )
        result.append({"label": label, "reason": _as_text(item.get("reason"), "Exempt")})
    return result


def _assessment_contributions(raw) -> list[dict]:
    if not isinstance(raw, list):
        return []
    return [
        {
            "assessment_code": _as_text(item.get("assessment_code"), "Assessment"),
            "weight": _as_text(item.get("weight"), "—"),
            "points_earned": _as_text(item.get("points_earned")),
            "points_possible": _as_text(item.get("points_possible")),
            "normalized_score": _as_text(item.get("normalized_score")),
            "grade_state": _as_text(item.get("grade_state"), "unknown"),
            "grade_version": item.get("grade_version")
            if isinstance(item.get("grade_version"), int)
            else None,
            "batch_released_at": _as_text(item.get("batch_released_at")),
        }
        for item in raw
        if isinstance(item, dict)
    ]


def _build_profile_lo(raw, lo_by_id: dict[str, OutcomeScore]) -> dict:
    lo_id = _as_text(raw.get("learning_outcome_id"))
    linked = lo_by_id.get(lo_id) if lo_id else None
    linked_evidence = (linked.evidence or {}) if linked else {}
    assessments = raw.get("assessment_contributions", linked_evidence.get("contributions", []))
    missing = raw.get("missing", linked_evidence.get("missing", []))
    exemptions = raw.get("exemptions", linked_evidence.get("exemptions", []))
    return {
        "lo_code": _as_text(raw.get("lo_code"), linked.outcome_code if linked else "LO"),
        "learning_outcome_id": lo_id,
        "weight": _as_text(raw.get("weight"), "—"),
        "value": _as_text(
            raw.get("value"), _as_text(raw.get("lo_value"), linked.value if linked else None)
        ),
        "lo_status": _as_text(raw.get("lo_status"), linked.status if linked else None),
        "numerator": _as_text(raw.get("numerator"), linked.numerator if linked else None),
        "denominator": _as_text(raw.get("denominator"), linked.denominator if linked else None),
        "assessment_contributions": _assessment_contributions(assessments),
        "missing": missing
        if isinstance(missing, list) and all(isinstance(value, str) for value in missing)
        else [],
        "exemptions": _exemptions(exemptions),
    }


def _build_contributions(
    score: OutcomeScore, lo_by_id: dict[str, OutcomeScore]
) -> tuple[list[dict], list[dict]]:
    contributions = (score.evidence or {}).get("contributions", [])
    if not isinstance(contributions, list):
        return [], []
    if score.level == OutcomeScore.Level.CUMULATIVE_PO:
        courses = []
        for item in contributions:
            if not isinstance(item, dict):
                continue
            raw_los = item.get("lo_contributions", [])
            courses.append(
                {
                    "course_code": _as_text(item.get("course_code"), "Course"),
                    "offering_id": _as_text(item.get("offering_id"), ""),
                    "term": _as_text(item.get("term"), ""),
                    "syllabus_id": _as_text(item.get("syllabus_id")),
                    "syllabus_version": item.get("syllabus_version")
                    if isinstance(item.get("syllabus_version"), int)
                    else None,
                    "attempt_number": item.get("attempt_number")
                    if isinstance(item.get("attempt_number"), int)
                    else None,
                    "weight": _as_text(item.get("weight"), "—"),
                    "course_po_status": _as_text(item.get("course_po_status"), "OK"),
                    "course_po_value": _as_text(item.get("course_po_value")),
                    "value": _as_text(item.get("value")),
                    "lo_contributions": [
                        _build_profile_lo(lo, lo_by_id) for lo in raw_los if isinstance(lo, dict)
                    ]
                    if isinstance(raw_los, list)
                    else [],
                }
            )
        return courses, []

    learning_outcomes = (
        [_build_profile_lo(item, lo_by_id) for item in contributions if isinstance(item, dict)]
        if score.level == OutcomeScore.Level.COURSE_PO
        else []
    )
    return [], learning_outcomes


def build_student_po_profile(scores, expected_outcomes=(), threshold=None) -> list[dict]:
    """Project frozen score rows into the ordered, display-ready PO profile contract."""
    try:
        threshold = Decimal(str(threshold)) if threshold is not None else None
        if threshold is not None and (
            not threshold.is_finite() or not Decimal(0) <= threshold <= Decimal(100)
        ):
            threshold = None
    except (InvalidOperation, ValueError, TypeError):
        threshold = None
    metadata_by_key: dict[str, dict] = {}
    ordered_keys: list[str] = []
    for index, entry in enumerate(expected_outcomes or ()):
        code = entry.get("code") if isinstance(entry, dict) else getattr(entry, "code", None)
        if not code:
            continue
        key = _normalize_po_code(code)
        if key not in metadata_by_key:
            metadata_by_key[key] = {
                "code": code,
                "label": entry.get("label", "")
                if isinstance(entry, dict)
                else getattr(entry, "label", ""),
                "description": entry.get("description", "")
                if isinstance(entry, dict)
                else getattr(entry, "description", ""),
                "ordering": entry.get("ordering", index + 1)
                if isinstance(entry, dict)
                else getattr(entry, "ordering", index + 1),
            }
            ordered_keys.append(key)

    for index, code in enumerate(CANONICAL_PO_CODES, start=1):
        if code not in metadata_by_key:
            metadata_by_key[code] = {
                "code": code,
                "label": "",
                "description": "",
                "ordering": index,
            }
            ordered_keys.append(code)

    scores = list(scores)
    target_level = (
        OutcomeScore.Level.CUMULATIVE_PO
        if any(row.level == OutcomeScore.Level.CUMULATIVE_PO for row in scores)
        else OutcomeScore.Level.COURSE_PO
    )
    score_by_key = {}
    lo_by_id = {}
    for row in scores:
        if row.level == OutcomeScore.Level.LO and row.learning_outcome_id:
            lo_by_id[str(row.learning_outcome_id)] = row
        if row.level == target_level:
            key = _normalize_po_code(row.outcome_code)
            score_by_key[key] = row
            if key not in metadata_by_key:
                metadata_by_key[key] = {
                    "code": row.outcome_code,
                    "label": "",
                    "description": "",
                    "ordering": len(ordered_keys) + 1,
                }
                ordered_keys.append(key)

    profile = []
    for key in ordered_keys:
        meta = metadata_by_key[key]
        score = score_by_key.get(key)
        if score is None:
            profile.append(
                {
                    "code": key,
                    "label": meta["label"],
                    "description": meta["description"],
                    "status": OutcomeScore.Status.NOT_ASSESSED,
                    "status_label": STATUS_LABELS[OutcomeScore.Status.NOT_ASSESSED],
                    "value": None,
                    "display_value": "—",
                    "coverage_percent": None,
                    "coverage_display": "—",
                    "below_target": False,
                    "target_status": STATUS_LABELS[OutcomeScore.Status.NOT_ASSESSED],
                    "numerator": None,
                    "denominator": None,
                    "formula": PROFILE_FORMULA,
                    "level": None,
                    "courses": [],
                    "learning_outcomes": [],
                    "missing": [],
                    "exemptions": [],
                    "source_revisions": [],
                }
            )
            continue

        measured = score.status == OutcomeScore.Status.OK and score.value is not None
        evidence = score.evidence or {}
        raw_display = evidence.get("display_value")
        display_value = (
            (raw_display.strip() if isinstance(raw_display, str) else "") if measured else "—"
        )
        if measured and not display_value:
            display_value = _display_decimal(score.value)
        try:
            score_value = Decimal(display_value) if measured else None
            if score_value is not None and not score_value.is_finite():
                raise InvalidOperation
        except (InvalidOperation, ValueError, TypeError):
            display_value = _display_decimal(score.value) if measured else "—"
            score_value = Decimal(display_value) if measured else None
        numeric_value = float(score_value) if score_value is not None else None
        below_target = bool(
            score_value is not None and threshold is not None and score_value < threshold
        )
        target_status = (
            ("Below target" if below_target else "At/above target")
            if score_value is not None and threshold is not None
            else STATUS_LABELS.get(score.status, "Not assessed")
        )
        coverage = None
        coverage_display = "—"
        if score.status not in (OutcomeScore.Status.NOT_ASSESSED, OutcomeScore.Status.UNMAPPED):
            try:
                coverage = max(
                    0.0,
                    min(
                        100.0,
                        float(Decimal(str(score.coverage)) * 100).quantize(
                            Decimal("0.1"), rounding=ROUND_HALF_UP
                        ),
                    ),
                )
                coverage_display = f"{coverage:g}%"
            except (InvalidOperation, ValueError, TypeError, OverflowError):
                coverage = None
        courses, learning_outcomes = _build_contributions(score, lo_by_id)
        source_revisions = []
        if evidence.get("kernel_version"):
            source_revisions.append(f"Kernel {evidence['kernel_version']}")
        if evidence.get("policy_version"):
            source_revisions.append(f"Policy {evidence['policy_version']}")
        if evidence.get("syllabus_version") is not None:
            source_revisions.append(f"Syllabus v{evidence['syllabus_version']}")
        profile.append(
            {
                "code": key,
                "label": meta["label"],
                "description": meta["description"],
                "status": score.status,
                "status_label": STATUS_LABELS.get(score.status, "Not assessed"),
                "value": numeric_value,
                "display_value": display_value,
                "coverage_percent": coverage,
                "below_target": below_target,
                "target_status": target_status,
                "coverage_display": coverage_display,
                "numerator": score.numerator,
                "denominator": score.denominator,
                "formula": PROFILE_FORMULA,
                "level": score.level,
                "courses": courses,
                "learning_outcomes": learning_outcomes,
                "missing": evidence.get("missing", [])
                if isinstance(evidence.get("missing", []), list)
                else [],
                "exemptions": _exemptions(evidence.get("exemptions")),
                "source_revisions": source_revisions,
            }
        )
    return profile
