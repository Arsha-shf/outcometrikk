#!/usr/bin/env python3
"""Report risky operations in Django migration files changed from a Git base."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "apps/api"))
from config.migration_safety import migration_warnings


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", required=True, help="Git commit to compare against")
    args = parser.parse_args()
    changed = subprocess.run(
        ["git", "diff", "--name-only", "--diff-filter=AM", f"{args.base}...HEAD"],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.splitlines()
    migrations = [
        Path(path)
        for path in changed
        if "migrations" in Path(path).parts and path.endswith(".py")
    ]
    warnings = [warning for path in migrations for warning in migration_warnings(ROOT / path)]
    if warnings:
        print("Migration safety review required:")
        print("\n".join(warnings))
        return 1
    print(f"Checked {len(migrations)} changed migration(s); no risky operations found.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
