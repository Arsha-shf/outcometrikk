#!/usr/bin/env python3
"""Validate performance experiment.yml files against experiment.schema.json.

Usage:
  uv --directory apps/api run python ../../performance/scripts/validate_experiment.py --all
  uv --directory apps/api run python ../../performance/scripts/validate_experiment.py \
      ../../performance/experiments/TEMPLATE/experiment.yml
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from outcometrik_perf.experiments import (
    find_default_schema_path,
    validate_experiment_file,
)


def _discover_experiments(repo_root: Path) -> list[Path]:
    experiments_dir = repo_root / "performance" / "experiments"
    if not experiments_dir.is_dir():
        return []
    return sorted(experiments_dir.glob("*/experiment.yml"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate Outcometrik performance experiment.yml definitions."
    )
    parser.add_argument(
        "paths",
        nargs="*",
        type=Path,
        help="Path(s) to experiment.yml file(s) to validate.",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Discover and validate all performance/experiments/*/experiment.yml files.",
    )
    parser.add_argument(
        "--schema",
        type=Path,
        default=None,
        help="Optional override path to experiment.schema.json.",
    )
    args = parser.parse_args(argv)

    repo_root = Path(__file__).resolve().parents[2]
    schema_path = args.schema or find_default_schema_path(repo_root)

    targets: list[Path] = list(args.paths)
    if args.all or not targets:
        targets = _discover_experiments(repo_root)

    if not targets:
        print("No experiment.yml files found to validate.", file=sys.stderr)
        return 1

    any_failed = False
    for target in targets:
        result = validate_experiment_file(target, schema_path=schema_path)
        if result.valid:
            print(f"OK   {target}")
        else:
            any_failed = True
            print(f"FAIL {target}", file=sys.stderr)
            for err in result.errors:
                print(f"  - {err}", file=sys.stderr)

    return 1 if any_failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
