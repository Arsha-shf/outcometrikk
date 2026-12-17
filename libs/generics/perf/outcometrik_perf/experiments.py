"""Empirical performance experiment schema loading and validation."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator

DEFAULT_SCHEMA_RELATIVE = Path("performance/experiments/schema/experiment.schema.json")


@dataclass(frozen=True)
class ExperimentValidationResult:
    path: Path
    valid: bool
    errors: tuple[str, ...]


def find_default_schema_path(start: Path | None = None) -> Path:
    """Locate performance/experiments/schema/experiment.schema.json from a starting path."""
    origin = (start or Path(__file__)).resolve()
    for parent in (origin, *origin.parents):
        candidate = parent / DEFAULT_SCHEMA_RELATIVE
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        f"Could not locate {DEFAULT_SCHEMA_RELATIVE} searching upward from {origin}"
    )


def load_experiment_schema(schema_path: Path | None = None) -> dict[str, Any]:
    """Load the JSON Schema for experiment.yml files."""
    resolved = schema_path or find_default_schema_path()
    return json.loads(resolved.read_text(encoding="utf-8"))


def load_experiment_file(path: Path) -> Any:
    """Load a YAML or JSON experiment definition file."""
    raw = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".json":
        return json.loads(raw)
    return yaml.safe_load(raw)


def validate_experiment_data(
    data: Any,
    schema: dict[str, Any] | None = None,
) -> list[str]:
    """Validate parsed experiment metadata against the experiment JSON Schema.

    Returns a sorted list of human-readable validation errors (empty when valid).
    """
    active_schema = schema if schema is not None else load_experiment_schema()
    validator = Draft202012Validator(active_schema)
    errors: list[str] = []
    for err in sorted(
        validator.iter_errors(data), key=lambda e: (list(e.absolute_path), e.message)
    ):
        location = ".".join(str(part) for part in err.absolute_path) or "<root>"
        errors.append(f"{location}: {err.message}")
    return errors


def validate_experiment_file(
    path: Path,
    schema_path: Path | None = None,
) -> ExperimentValidationResult:
    """Load and validate an experiment YAML/JSON file."""
    schema = load_experiment_schema(schema_path)
    try:
        data = load_experiment_file(path)
    except Exception as exc:  # noqa: BLE001
        return ExperimentValidationResult(
            path=path,
            valid=False,
            errors=(f"Failed to parse {path}: {exc}",),
        )

    errors = validate_experiment_data(data, schema=schema)
    return ExperimentValidationResult(
        path=path,
        valid=len(errors) == 0,
        errors=tuple(errors),
    )
