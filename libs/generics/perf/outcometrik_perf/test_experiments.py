"""Unit tests for empirical experiment schema validation."""

from __future__ import annotations

import copy
from pathlib import Path

from outcometrik_perf.experiments import (
    find_default_schema_path,
    load_experiment_file,
    load_experiment_schema,
    validate_experiment_data,
    validate_experiment_file,
)


def _repo_root() -> Path:
    return find_default_schema_path().parents[3]


def test_template_experiment_validates_cleanly():
    template_path = _repo_root() / "performance" / "experiments" / "TEMPLATE" / "experiment.yml"
    result = validate_experiment_file(template_path)
    assert result.valid is True, f"Template failed validation: {result.errors}"
    assert result.errors == ()


def test_missing_required_fields_rejected():
    schema = load_experiment_schema()
    errors = validate_experiment_data({"id": "exp-001-incomplete"}, schema=schema)
    assert len(errors) >= 10
    assert any("hypothesis" in err for err in errors)
    assert any("decision" in err for err in errors)


def test_invalid_id_pattern_and_decision_enum_rejected():
    template_path = _repo_root() / "performance" / "experiments" / "TEMPLATE" / "experiment.yml"
    data = copy.deepcopy(load_experiment_file(template_path))
    data["id"] = "bad_id"
    data["decision"]["outcome"] = "ship_it"
    data["statistical_test"]["alpha"] = 0.9

    errors = validate_experiment_data(data)
    assert any(err.startswith("id:") for err in errors)
    assert any("decision.outcome:" in err for err in errors)
    assert any("statistical_test.alpha:" in err for err in errors)


def test_invalid_yaml_file_returns_parse_error(tmp_path):
    broken = tmp_path / "experiment.yml"
    broken.write_text("id: [unterminated\n", encoding="utf-8")

    result = validate_experiment_file(broken)
    assert result.valid is False
    assert len(result.errors) == 1
    assert "Failed to parse" in result.errors[0]
