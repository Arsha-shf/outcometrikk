"""Static safety checks for PostgreSQL Django migrations.

The linter is deliberately conservative. A migration author can document a
reviewed exception next to the operation with ``# migration-safety: reviewed``.
Data backfills additionally need ``# migration-safety: resumable`` together
with ``batch_size=<positive integer>`` and ``checkpoint=<column>`` metadata.
Those markers are review evidence, not a replacement for the deployment gate.
"""

from __future__ import annotations

import ast
import re
import tokenize
from dataclasses import dataclass
from io import StringIO
from pathlib import Path

REVIEW_MARKER = "migration-safety: reviewed"
RESUMABLE_METADATA = re.compile(
    r"migration-safety:\s*resumable\b.*\bbatch_size=(?P<batch_size>\d+)\b"
    r".*\bcheckpoint=(?P<checkpoint>[A-Za-z_][A-Za-z0-9_]*)\b",
    re.IGNORECASE,
)

DESTRUCTIVE_CALLS = {
    "DeleteModel",
    "RemoveField",
    "RemoveIndex",
    "RemoveConstraint",
}
REVIEWED_CALLS = DESTRUCTIVE_CALLS | {"AddIndex", "AlterField"}
SQL_REVIEW_FRAGMENTS = (
    "DROP TABLE",
    "DROP COLUMN",
    "DROP CONSTRAINT",
    "DROP INDEX",
    "ALTER TABLE",
    "ALTER COLUMN",
    "LOCK TABLE",
    "CREATE INDEX",
)
SQL_BACKFILL_FRAGMENTS = ("UPDATE ", "INSERT INTO ", "DELETE FROM ")


@dataclass(frozen=True, slots=True)
class MigrationSource:
    path: Path
    lines: tuple[str, ...]
    tree: ast.Module
    comment_lines: frozenset[tuple[int, str]]

    @classmethod
    def read(cls, path: Path) -> MigrationSource:
        source = path.read_text(encoding="utf-8")
        comments = frozenset(
            (token.start[0], token.string.lower())
            for token in tokenize.generate_tokens(StringIO(source).readline)
            if token.type == tokenize.COMMENT
        )
        return cls(
            path, tuple(source.splitlines()), ast.parse(source, filename=str(path)), comments
        )

    def has_review_marker(self, lineno: int) -> bool:
        """Allow a marker on the operation or its contiguous comment block."""
        if any(
            line_number == lineno and REVIEW_MARKER in comment
            for line_number, comment in self.comment_lines
        ):
            return True
        index = lineno - 1
        while index >= 1 and self.lines[index - 1].strip().startswith("#"):
            if any(
                line_number == index and REVIEW_MARKER in comment
                for line_number, comment in self.comment_lines
            ):
                return True
            index -= 1
        return False

    def has_resumable_backfill_metadata(self, lineno: int) -> bool:
        comment_block = [
            comment for line_number, comment in self.comment_lines if line_number == lineno
        ]
        index = lineno - 1
        while index >= 1 and self.lines[index - 1].strip().startswith("#"):
            comment_block.extend(
                comment for line_number, comment in self.comment_lines if line_number == index
            )
            index -= 1
        return any(
            (match := RESUMABLE_METADATA.search(comment))
            and int(match.group("batch_size")) > 0
            and bool(match.group("checkpoint"))
            for comment in comment_block
        )

    def migration_is_non_atomic(self) -> bool:
        for node in self.tree.body:
            if not isinstance(node, ast.ClassDef) or node.name != "Migration":
                continue
            for statement in node.body:
                if not isinstance(statement, ast.Assign):
                    continue
                if not any(
                    isinstance(target, ast.Name) and target.id == "atomic"
                    for target in statement.targets
                ):
                    continue
                if isinstance(statement.value, ast.Constant) and statement.value.value is False:
                    return True
        return False


def _constant_sql(node: ast.Call) -> str:
    values = [
        argument.value
        for argument in node.args
        if isinstance(argument, ast.Constant) and isinstance(argument.value, str)
    ]
    values.extend(
        keyword.value.value
        for keyword in node.keywords
        if keyword.arg in {"sql", "reverse_sql"}
        and isinstance(keyword.value, ast.Constant)
        and isinstance(keyword.value.value, str)
    )
    return re.sub(r"\s+", " ", " ".join(values)).strip().upper()


def _has_dynamic_sql(node: ast.Call) -> bool:
    sql_arguments = [argument for argument in node.args[:2]] + [
        keyword.value for keyword in node.keywords if keyword.arg in {"sql", "reverse_sql"}
    ]
    return any(
        not isinstance(argument, ast.Constant) or not isinstance(argument.value, str)
        for argument in sql_arguments
    )


def _is_not_null_alter(node: ast.Call) -> bool:
    return _field_is_non_nullable(_field_argument(node))


def _field_argument(node: ast.Call) -> ast.expr | None:
    field = next((keyword.value for keyword in node.keywords if keyword.arg == "field"), None)
    if field is not None:
        return field
    return node.args[2] if len(node.args) > 2 else None


def _field_is_non_nullable(field: ast.expr | None) -> bool:
    if not isinstance(field, ast.Call):
        return False
    null_keyword = next((keyword for keyword in field.keywords if keyword.arg == "null"), None)
    return null_keyword is None or (
        isinstance(null_keyword.value, ast.Constant) and null_keyword.value.value is False
    )


def _is_table_rewrite_add(node: ast.Call) -> bool:
    return _field_is_non_nullable(_field_argument(node))


def migration_warnings(path: Path) -> list[str]:
    """Return actionable warnings for unsafe or insufficiently documented operations."""
    migration = MigrationSource.read(path)
    warnings: list[tuple[int, str]] = []

    for node in ast.walk(migration.tree):
        if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
            continue

        operation = node.func.attr
        reviewed = migration.has_review_marker(node.lineno)

        if operation in REVIEWED_CALLS and not reviewed:
            reason = (
                "unsafe NOT NULL change"
                if operation == "AlterField" and _is_not_null_alter(node)
                else "destructive"
                if operation in DESTRUCTIVE_CALLS
                else "potentially blocking"
            )
            warnings.append(
                (
                    node.lineno,
                    f"{path}:{node.lineno}: review marker required for {reason} {operation}",
                )
            )

        if operation == "AddField" and _is_table_rewrite_add(node) and not reviewed:
            warnings.append(
                (
                    node.lineno,
                    f"{path}:{node.lineno}: review marker required for table-rewrite-risk AddField",
                )
            )

        if operation == "RunPython":
            if not reviewed:
                warnings.append(
                    (
                        node.lineno,
                        f"{path}:{node.lineno}: review marker required for data backfill RunPython",
                    )
                )
            if not migration.has_resumable_backfill_metadata(node.lineno):
                warnings.append(
                    (
                        node.lineno,
                        (
                            f"{path}:{node.lineno}: resumable backfill metadata required "
                            "(batch_size and checkpoint)"
                        ),
                    )
                )

        if operation != "RunSQL":
            continue

        sql = _constant_sql(node)
        if _has_dynamic_sql(node) and not reviewed:
            warnings.append(
                (
                    node.lineno,
                    f"{path}:{node.lineno}: review marker required for dynamic RunSQL",
                )
            )
        if "CREATE INDEX CONCURRENTLY" in sql:
            if not migration.migration_is_non_atomic():
                warnings.append(
                    (
                        node.lineno,
                        f"{path}:{node.lineno}: CREATE INDEX CONCURRENTLY requires Migration.atomic = False",
                    )
                )
            unsafe_sql = tuple(
                fragment for fragment in SQL_REVIEW_FRAGMENTS if fragment != "CREATE INDEX"
            )
        else:
            unsafe_sql = SQL_REVIEW_FRAGMENTS

        if any(fragment in sql for fragment in unsafe_sql) and not reviewed:
            warnings.append(
                (
                    node.lineno,
                    f"{path}:{node.lineno}: review marker required for unsafe RunSQL operation",
                )
            )

        if any(fragment in sql for fragment in SQL_BACKFILL_FRAGMENTS):
            if not reviewed:
                warnings.append(
                    (
                        node.lineno,
                        f"{path}:{node.lineno}: review marker required for SQL data backfill",
                    )
                )
            if not migration.has_resumable_backfill_metadata(node.lineno):
                warnings.append(
                    (
                        node.lineno,
                        (
                            f"{path}:{node.lineno}: resumable backfill metadata required "
                            "(batch_size and checkpoint)"
                        ),
                    )
                )

    return [warning for _, warning in sorted(warnings, key=lambda item: item[0])]
