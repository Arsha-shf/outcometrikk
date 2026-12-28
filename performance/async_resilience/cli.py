from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from .gates import GatePolicy, Verdict, evaluate_gates
from .report import aggregate_verdict, render_markdown


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Evaluate async resilience evidence and render a report"
    )
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--recovery-deadline-seconds", type=float, default=300.0)
    parser.add_argument("--minimum-samples", type=int, default=20)
    return parser


def main() -> int:
    args = _parser().parse_args()
    evidence = _read_json(args.evidence)
    manifest = _read_json(args.manifest)
    gates = evaluate_gates(
        evidence,
        GatePolicy(
            recovery_deadline_seconds=args.recovery_deadline_seconds,
            minimum_samples=args.minimum_samples,
        ),
    )
    args.output_dir.mkdir(parents=True, exist_ok=True)
    verdict = aggregate_verdict(gates)
    summary = {
        "verdict": verdict.value,
        "manifest": manifest,
        "evidence": evidence,
        "gates": [gate.as_dict() for gate in gates],
    }
    (args.output_dir / "gates.json").write_text(
        json.dumps(summary, indent=2) + "\n", encoding="utf-8"
    )
    (args.output_dir / "summary.md").write_text(
        render_markdown(manifest, gates), encoding="utf-8"
    )
    print(json.dumps({"verdict": verdict.value, "gates": len(gates)}))
    return 0 if verdict not in {Verdict.FAIL, Verdict.INVALID} else 1


def _read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Invalid JSON evidence file: {path}") from exc
    if not isinstance(value, dict):
        raise SystemExit(f"Expected a JSON object in {path}")
    return value


if __name__ == "__main__":
    raise SystemExit(main())
