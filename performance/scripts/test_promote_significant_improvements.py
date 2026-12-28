"""Tests for automatic performance-target promotion."""

from __future__ import annotations

from promote_significant_improvements import find_promotions, promote


def test_promotes_only_significant_latency_improvements(tmp_path):
    targets_path = tmp_path / "targets.json"
    targets_path.write_text(
        '{"fast": {"p95_ms": 100}, "noise": {"p95_ms": 100}}\n', encoding="utf-8"
    )

    promotions = find_promotions(
        {"fast": {"p95_ms": 100}, "noise": {"p95_ms": 100}},
        {"fast": 70.0, "noise": 95.0},
        {"fast": 100.0, "noise": 96.0},
    )

    assert [promotion["name"] for promotion in promotions] == ["fast"]
    assert promotions[0]["new_target_ms"] == 77
    assert promotions[0]["percent"] == 23.0

    promote(targets_path, promotions)
    assert '"p95_ms": 77' in targets_path.read_text(encoding="utf-8")


def test_does_not_promote_when_current_run_lacks_headroom():
    promotions = find_promotions(
        {"workload": {"p95_ms": 100}},
        {"workload": 92.0},
        {"workload": 120.0},
    )

    assert promotions == []
