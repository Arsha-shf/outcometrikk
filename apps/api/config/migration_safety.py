"""Conservative checks for risky operations in newly added Django migrations."""

from __future__ import annotations

import ast
from pathlib import Path

RISKY_CALLS = {
    "DeleteModel",
    "RemoveField",
    "RemoveIndex",
    "RemoveConstraint",
    "AlterField",
    "AddIndex",
    "RunPython",
    "RunSQL",
}
RISKY_SQL = ("DROP TABLE", "DROP COLUMN", "ALTER COLUMN", "CREATE INDEX")


def migration_warnings(path: Path) -> list[str]:
    """Return review warnings for destructive or potentially blocking migration operations."""
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    warnings: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            name = node.func.attr
            if name in RISKY_CALLS:
                warnings.append(f"{path}:{node.lineno}: review potentially destructive {name}")
            if name == "RunSQL":
                sql_values = [
                    argument.value
                    for argument in node.args
                    if isinstance(argument, ast.Constant) and isinstance(argument.value, str)
                ]
                sql_values.extend(
                    keyword.value.value
                    for keyword in node.keywords
                    if keyword.arg in {"sql", "reverse_sql"}
                    and isinstance(keyword.value, ast.Constant)
                    and isinstance(keyword.value.value, str)
                )
                sql = " ".join(sql_values).upper()
                if any(fragment in sql for fragment in RISKY_SQL):
                    warnings.append(f"{path}:{node.lineno}: review potentially unsafe RunSQL")
    return warnings
