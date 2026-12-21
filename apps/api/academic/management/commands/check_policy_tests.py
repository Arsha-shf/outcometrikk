"""Fail if a current approved policy decision links a test that does not exist.

Run in CI or locally, where the test files are present. Do not run it in a
production image that ships without tests.
"""

import ast
from functools import lru_cache
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from academic.models import PolicyDecision

# <repo>/apps/api and <repo>; node ids may be relative to either.
_API_ROOT = Path(__file__).resolve().parents[3]
_ROOTS = (_API_ROOT.resolve(), _API_ROOT.parents[1].resolve())


@lru_cache(maxsize=1)
def _known_test_paths() -> dict[str, Path]:
    # Walk from trusted roots and compare names; never construct a filesystem
    # path from the database value. This also prevents traversal and symlink
    # escapes without relying on path-string sanitization.
    paths = {}
    for root in _ROOTS:
        for pattern in ("**/tests/*.py", "**/test_*.py", "**/*_tests.py"):
            for candidate in root.glob(pattern):
                if candidate.is_file() and candidate.name.endswith(".py"):
                    paths.setdefault(candidate.relative_to(root).as_posix(), candidate)
    return paths


def _resolve_confined_path(file_part: str) -> Path | None:
    if not isinstance(file_part, str) or not file_part or "\\" in file_part:
        return None
    return _known_test_paths().get(file_part)


@lru_cache(maxsize=128)
def _parse_module(path: Path) -> ast.Module | None:
    try:
        return ast.parse(path.read_text(encoding="utf-8"))
    except (OSError, SyntaxError, UnicodeDecodeError):
        return None


def _test_target_exists(path: Path, target: str) -> bool:
    tree = _parse_module(path)
    if tree is None:
        return False
    parts = target.split("::")
    if len(parts) == 1:
        func_name = parts[0]
        return any(
            isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.name == func_name
            for node in tree.body
        )
    if len(parts) == 2:
        class_name, method_name = parts
        for node in tree.body:
            if isinstance(node, ast.ClassDef) and node.name == class_name:
                return any(
                    isinstance(child, ast.FunctionDef | ast.AsyncFunctionDef)
                    and child.name == method_name
                    for child in node.body
                )
    return False


def _latest_decisions():
    qs = PolicyDecision.objects.order_by("program_id", "question_key", "-revision")
    if connection.vendor == "postgresql":
        return qs.distinct("program_id", "question_key")
    latest: dict[tuple, PolicyDecision] = {}
    for decision in qs:
        latest.setdefault((decision.program_id, decision.question_key), decision)
    return latest.values()


class Command(BaseCommand):
    help = "Verify that every approved policy decision links existing tests."

    def handle(self, *args, **options):
        _parse_module.cache_clear()
        _known_test_paths.cache_clear()
        checked = 0
        missing = []
        for decision in _latest_decisions():
            if decision.status != PolicyDecision.Status.APPROVED:
                continue
            for node_id in decision.linked_tests:
                checked += 1
                file_part, sep, target = node_id.partition("::")
                if not sep:
                    missing.append(f"{decision.program_id} {decision.question_key}: {node_id}")
                    continue
                target = target.split("[", 1)[0]
                path = _resolve_confined_path(file_part)
                if path is None or not _test_target_exists(path, target):
                    missing.append(f"{decision.program_id} {decision.question_key}: {node_id}")

        if missing:
            raise CommandError("Approved decisions link missing tests:\n" + "\n".join(missing))
        self.stdout.write(f"OK: {checked} linked test(s) resolved.")
