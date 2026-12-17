"""PostgreSQL query plan, storage, and pg_stat_statements inspection helpers."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class PlanSummary:
    """Structured summary extracted from `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`."""

    planning_ms: float | None
    execution_ms: float | None
    total_cost: float | None
    actual_rows: int | None
    shared_hit: int
    shared_read: int
    shared_dirtied: int
    shared_written: int
    temp_read: int
    temp_written: int
    seq_scans: list[str]
    index_scans: list[str]
    raw_plan: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class TableStorageStat:
    """Exact row count and storage breakdown (heap, TOAST, indexes, total) for a table."""

    table: str
    rows: int
    heap_bytes: int
    toast_bytes: int
    index_bytes: int
    total_bytes: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class StatementStat:
    """Normalized SQL performance row from `pg_stat_statements`."""

    query: str
    calls: int
    total_exec_time_ms: float
    mean_exec_time_ms: float
    rows: int
    shared_blks_hit: int
    shared_blks_read: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _walk_plan(
    node: dict[str, Any],
    seq_scans: set[str],
    index_scans: set[str],
) -> None:
    node_type = node.get("Node Type", "")
    relation = node.get("Relation Name")
    if node_type == "Seq Scan" and relation:
        seq_scans.add(str(relation))
    elif "Index" in node_type and relation:
        index_scans.add(str(relation))
    for child in node.get("Plans") or ():
        _walk_plan(child, seq_scans, index_scans)


def parse_explain_json(payload: list[dict[str, Any]] | dict[str, Any]) -> PlanSummary:
    """Parse PostgreSQL `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` output."""
    root = payload[0] if isinstance(payload, list) else payload
    plan = root.get("Plan") or {}
    seq_scans: set[str] = set()
    index_scans: set[str] = set()
    _walk_plan(plan, seq_scans, index_scans)
    return PlanSummary(
        planning_ms=(
            round(float(root["Planning Time"]), 3)
            if root.get("Planning Time") is not None
            else None
        ),
        execution_ms=(
            round(float(root["Execution Time"]), 3)
            if root.get("Execution Time") is not None
            else None
        ),
        total_cost=(
            round(float(plan["Total Cost"]), 2) if plan.get("Total Cost") is not None else None
        ),
        actual_rows=int(plan["Actual Rows"]) if plan.get("Actual Rows") is not None else None,
        shared_hit=int(plan.get("Shared Hit Blocks", 0)),
        shared_read=int(plan.get("Shared Read Blocks", 0)),
        shared_dirtied=int(plan.get("Shared Dirtied Blocks", 0)),
        shared_written=int(plan.get("Shared Written Blocks", 0)),
        temp_read=int(plan.get("Temp Read Blocks", 0)),
        temp_written=int(plan.get("Temp Written Blocks", 0)),
        seq_scans=sorted(seq_scans),
        index_scans=sorted(index_scans),
        raw_plan=root,
    )


def explain_json(
    cursor: Any,
    sql: str,
    params: Any = None,
) -> PlanSummary:
    """Execute `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` on a PostgreSQL cursor."""
    statement = f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql}"
    if params is None:
        cursor.execute(statement)
    else:
        cursor.execute(statement, params)
    row = cursor.fetchone()
    if not row:
        raise RuntimeError("EXPLAIN returned no rows.")
    return parse_explain_json(row[0])


def collect_table_stats(cursor: Any, table_names: list[str]) -> list[TableStorageStat]:
    """Measure exact row counts and heap/TOAST/index/total byte sizes for PostgreSQL tables."""
    stats: list[TableStorageStat] = []
    for table in table_names:
        # Table names come from Django model _meta.db_table; quote defensively.
        quoted = '"' + table.replace('"', '""') + '"'
        cursor.execute(f"SELECT COUNT(*) FROM {quoted}")
        row_count = int(cursor.fetchone()[0])
        cursor.execute(
            """
            SELECT
                pg_relation_size(c.oid) AS heap_bytes,
                COALESCE(pg_total_relation_size(c.reltoastrelid), 0) AS toast_bytes,
                pg_indexes_size(c.oid) AS index_bytes,
                pg_total_relation_size(c.oid) AS total_bytes
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE c.relname = %s AND n.nspname = current_schema()
            """,
            [table],
        )
        size_row = cursor.fetchone()
        if size_row is None:
            heap_bytes = toast_bytes = index_bytes = total_bytes = 0
        else:
            heap_bytes, toast_bytes, index_bytes, total_bytes = (int(x or 0) for x in size_row)
        stats.append(
            TableStorageStat(
                table=table,
                rows=row_count,
                heap_bytes=heap_bytes,
                toast_bytes=toast_bytes,
                index_bytes=index_bytes,
                total_bytes=total_bytes,
            )
        )
    return stats


def pg_cache_hit_ratio(cursor: Any) -> float | None:
    """Return PostgreSQL buffer cache hit ratio for the current database."""
    cursor.execute(
        """
        SELECT blks_hit, blks_read
        FROM pg_stat_database
        WHERE datname = current_database()
        """
    )
    row = cursor.fetchone()
    if not row:
        return None
    hits, reads = int(row[0] or 0), int(row[1] or 0)
    total = hits + reads
    return round(hits / total, 4) if total > 0 else None


def collect_pg_settings(cursor: Any, names: list[str]) -> dict[str, str]:
    """Fetch selected PostgreSQL server settings for experimental reproducibility."""
    cursor.execute(
        "SELECT name, setting || COALESCE(' ' || NULLIF(unit, ''), '') "
        "FROM pg_settings WHERE name = ANY(%s) ORDER BY name",
        [names],
    )
    return {str(name): str(val).strip() for name, val in cursor.fetchall()}


def reset_pg_stat_statements(cursor: Any) -> bool:
    """Reset pg_stat_statements if the extension is installed; return True if reset."""
    try:
        cursor.execute("SELECT pg_stat_statements_reset()")
        return True
    except Exception:  # noqa: BLE001 - extension may not be installed or permitted
        return False


def collect_pg_stat_statements(cursor: Any, limit: int = 20) -> list[StatementStat]:
    """Fetch top normalized queries by total execution time if pg_stat_statements is enabled."""
    try:
        cursor.execute(
            """
            SELECT
                query,
                calls,
                total_exec_time,
                mean_exec_time,
                rows,
                shared_blks_hit,
                shared_blks_read
            FROM pg_stat_statements
            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
            ORDER BY total_exec_time DESC
            LIMIT %s
            """,
            [limit],
        )
    except Exception:  # noqa: BLE001 - extension may not be installed or permitted
        return []
    return [
        StatementStat(
            query=" ".join(str(row[0]).split())[:200],
            calls=int(row[1]),
            total_exec_time_ms=round(float(row[2]), 2),
            mean_exec_time_ms=round(float(row[3]), 2),
            rows=int(row[4]),
            shared_blks_hit=int(row[5]),
            shared_blks_read=int(row[6]),
        )
        for row in cursor.fetchall()
    ]
