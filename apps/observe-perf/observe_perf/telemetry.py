"""PostgreSQL runtime telemetry, lock sampling, storage, and environment metadata."""

from __future__ import annotations

import datetime as dt
import os
import platform
import subprocess
import threading
from pathlib import Path
from typing import Any

from academic.models import (
    Assessment,
    AssessmentLOMapping,
    CalculationRun,
    CourseOffering,
    CoursePOContribution,
    Enrollment,
    Grade,
    GradeBatch,
    GradeHistory,
    GradeImportRecord,
    LearningOutcome,
    LOPOMapping,
    OutcomeScore,
    ProgramMembership,
    ProgramOutcome,
    Publication,
    Syllabus,
    SyllabusAssessment,
)
from access.models import AuditEvent, RoleAssignment, Scope
from django.conf import settings
from django.db import connection, connections
from outcometrik_perf import SEED_VERSION, collect_pg_settings, collect_table_stats

from observe_perf.context import BenchmarkContext

STATS_MODELS = (
    Scope,
    RoleAssignment,
    AuditEvent,
    ProgramMembership,
    CourseOffering,
    Enrollment,
    Assessment,
    GradeBatch,
    Grade,
    GradeHistory,
    GradeImportRecord,
    Syllabus,
    LearningOutcome,
    SyllabusAssessment,
    AssessmentLOMapping,
    LOPOMapping,
    CoursePOContribution,
    ProgramOutcome,
    CalculationRun,
    OutcomeScore,
    Publication,
)

PG_SETTINGS_KEYS = [
    "shared_buffers",
    "work_mem",
    "effective_cache_size",
    "max_connections",
    "random_page_cost",
    "synchronous_commit",
]


class PgLockSampler(threading.Thread):
    """Background daemon polling pg_locks and pg_stat_activity during concurrent runs."""

    def __init__(self, interval_seconds: float = 0.05) -> None:
        super().__init__(daemon=True)
        self.interval_seconds = interval_seconds
        self._stop_event = threading.Event()
        self.samples = 0
        self.samples_waiting = 0
        self.max_waiting = 0
        self.max_backends = 0

    def run(self) -> None:
        try:
            with connection.cursor() as cur:
                while not self._stop_event.is_set():
                    cur.execute(
                        "SELECT "
                        "(SELECT count(*) FROM pg_locks WHERE NOT granted), "
                        "(SELECT count(*) FROM pg_stat_activity WHERE datname = current_database())"
                    )
                    waiting, backends = cur.fetchone()
                    self.samples += 1
                    self.samples_waiting += int(waiting > 0)
                    self.max_waiting = max(self.max_waiting, int(waiting))
                    self.max_backends = max(self.max_backends, int(backends))
                    self._stop_event.wait(self.interval_seconds)
        finally:
            connections.close_all()

    def stop(self) -> dict[str, int]:
        self._stop_event.set()
        self.join(timeout=5)
        return {
            "lock_samples": self.samples,
            "samples_with_waiting_locks": self.samples_waiting,
            "max_waiting_locks": self.max_waiting,
            "max_backends_seen": self.max_backends,
        }


def capture_db_stats() -> dict[str, int]:
    """Capture pg_stat_database counters for the current database."""
    with connection.cursor() as cur:
        cur.execute(
            "SELECT xact_commit, xact_rollback, blks_read, blks_hit, deadlocks, "
            "temp_files, temp_bytes "
            "FROM pg_stat_database WHERE datname = current_database()"
        )
        keys = (
            "commits",
            "rollbacks",
            "blks_read",
            "blks_hit",
            "deadlocks",
            "temp_files",
            "temp_bytes",
        )
        return dict(zip(keys, cur.fetchone(), strict=True))


def diff_db_stats(before: dict[str, int], after: dict[str, int]) -> dict[str, Any]:
    """Compute counter deltas and cache hit ratio between two pg_stat_database snapshots."""
    delta: dict[str, Any] = {f"db_{k}": after[k] - before[k] for k in before}
    total = delta["db_blks_hit"] + delta["db_blks_read"]
    delta["db_cache_hit_ratio"] = round(delta["db_blks_hit"] / total, 4) if total else None
    return delta


def collect_model_table_stats() -> list[dict[str, Any]]:
    """Collect exact row counts and heap/TOAST/index/total sizes for all benchmark tables."""
    with connection.cursor() as cur:
        return [
            stat.to_dict()
            for stat in collect_table_stats(cur, [m._meta.db_table for m in STATS_MODELS])
        ]


def capture_run_payload(run: CalculationRun) -> dict[str, Any]:
    """Measure stored evidence and manifest JSON byte sizes for a calculation run."""
    score_table = OutcomeScore._meta.db_table
    run_table = CalculationRun._meta.db_table
    with connection.cursor() as cur:
        cur.execute(
            f"SELECT count(*), COALESCE(sum(pg_column_size(evidence)), 0), "
            f"COALESCE(max(pg_column_size(evidence)), 0) FROM {score_table} WHERE run_id = %s",
            [run.pk],
        )
        rows, ev_total, ev_max = cur.fetchone()
        cur.execute(
            f"SELECT pg_column_size(manifest), octet_length(manifest::text) "
            f"FROM {run_table} WHERE id = %s",
            [run.pk],
        )
        stored, raw = cur.fetchone()
    return {
        "outcome_score_rows": rows,
        "evidence_bytes_total (stored)": ev_total,
        "evidence_bytes_max_row (stored)": ev_max,
        "manifest_bytes (stored/raw JSON)": f"{stored} / {raw}",
    }


def collect_payload_sizes(ctx: BenchmarkContext) -> dict[str, Any]:
    """Collect student drill-down and published run payload sizes."""
    score_table = OutcomeScore._meta.db_table
    out: dict[str, Any] = {}
    with connection.cursor() as cur:
        cur.execute(
            f"SELECT count(*), COALESCE(sum(pg_column_size(evidence)), 0) FROM {score_table} "
            "WHERE run_id = %s AND student_id = %s",
            [ctx.student_offering_pub.run_id, ctx.student.pk],
        )
        out["student drill-down rows / evidence bytes"] = " / ".join(map(str, cur.fetchone()))
    out["offering run (published)"] = capture_run_payload(ctx.faculty_offering_pub.run)
    out["program run (published)"] = capture_run_payload(ctx.faculty_program_pub.run)
    return out


def collect_environment_metadata(
    *,
    out_dir: Path,
    machine_note: str,
    iterations: int,
    warmup: int,
    concurrency: int,
) -> dict[str, Any]:
    """Collect machine, Git, PostgreSQL version, and PG setting metadata."""
    with connection.cursor() as cur:
        cur.execute("SHOW server_version")
        pg_version = cur.fetchone()[0]
        pg_cfg = collect_pg_settings(cur, PG_SETTINGS_KEYS)
    try:
        sha = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        sha = "unknown"

    seed_meta = out_dir / "seed-meta.json"
    return {
        "measured_at": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
        "seed_version": SEED_VERSION,
        "seed_meta": seed_meta.read_text(encoding="utf-8").replace("\n", " ")
        if seed_meta.exists()
        else "missing",
        "git_commit": sha or "unknown",
        "postgres": pg_version,
        "postgres_host": settings.DATABASES["default"].get("HOST") or "local socket",
        "client_machine": f"{platform.platform()}, {os.cpu_count()} CPUs",
        "machine_note": machine_note or "NOT DOCUMENTED: pass --machine-note",
        "iterations": iterations,
        "warmup": warmup,
        "concurrency": concurrency,
        "pg_settings": pg_cfg,
    }
