"""CSV grade import throughput probe (dry-run, create, update, replay)."""

from __future__ import annotations

import csv
import io
import time
from collections.abc import Callable
from decimal import Decimal
from typing import Any

from academic.models import Assessment, Enrollment, ProgramMembership
from academic.services.grade_import import MAX_CSV_ROWS, GradeImportService, compute_csv_checksum
from django.db import connection
from django.test.utils import CaptureQueriesContext

from observe_perf.context import BenchmarkContext
from observe_perf.probes.base import RunConfig, elapsed_ms


def _build_csv_payload(
    student_ids: list[int],
    numbers: dict[int, str],
    titles: list[str],
    delta: Decimal,
) -> tuple[str, int]:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(["student_identifier", "assessment", "state", "points_earned", "reason"])
    count = 0
    for sid in student_ids:
        for idx, title in enumerate(titles):
            if count >= MAX_CSV_ROWS:
                return buf.getvalue(), count
            writer.writerow(
                [
                    numbers[sid],
                    title,
                    "scored",
                    str(Decimal(50 + (sid + idx) % 40) + delta),
                    "",
                ]
            )
            count += 1
    return buf.getvalue(), count


class CsvImportProbe:
    """Measure dry-run, create, update, and idempotent replay throughput for CSV grade imports."""

    section_key = "import"

    def run(self, ctx: BenchmarkContext, config: RunConfig) -> dict[str, Any]:
        target = ctx.import_target_offering
        coord = ctx.coordinator
        svc = GradeImportService(actor=coord)

        titles = list(
            Assessment.objects.filter(offering=target)
            .order_by("title")
            .values_list("title", flat=True)
        )
        numbers = dict(
            ProgramMembership.objects.filter(program=ctx.program).values_list(
                "user_id", "student_number"
            )
        )
        student_ids = list(
            Enrollment.objects.filter(offering=target, status=Enrollment.Status.ENROLLED)
            .order_by("student_id")
            .values_list("student_id", flat=True)
        )

        csv_a, rows = _build_csv_payload(student_ids, numbers, titles, Decimal("0.00"))
        csv_b, _ = _build_csv_payload(student_ids, numbers, titles, Decimal("1.00"))
        batch_name = "perf-import-batch"
        report: dict[str, Any] = {}

        def timed(label: str, fn: Callable[[], Any]) -> Any:
            connection.queries_log.clear()
            with CaptureQueriesContext(connection) as queries:
                t0 = time.perf_counter()
                result = fn()
                ms = elapsed_ms(t0)
            report[f"{label}_ms"] = round(ms, 1)
            report[f"{label}_rows_per_s"] = round(rows / (ms / 1000.0), 1)
            report[f"{label}_queries"] = len(queries)
            return result

        try:
            timed(
                "dry_run",
                lambda: svc.dry_run(offering=target, csv_text=csv_a, batch_name=batch_name),
            )
            timed(
                "apply_create",
                lambda: svc.apply(
                    actor=coord,
                    offering=target,
                    csv_text=csv_a,
                    idempotency_key="perf-import-a",
                    file_checksum=compute_csv_checksum(csv_a),
                    batch_name=batch_name,
                ),
            )
            timed(
                "apply_update",
                lambda: svc.apply(
                    actor=coord,
                    offering=target,
                    csv_text=csv_b,
                    idempotency_key="perf-import-b",
                    file_checksum=compute_csv_checksum(csv_b),
                    batch_name=batch_name,
                ),
            )
            timed(
                "apply_replay",
                lambda: svc.apply(
                    actor=coord,
                    offering=target,
                    csv_text=csv_b,
                    idempotency_key="perf-import-b",
                    file_checksum=compute_csv_checksum(csv_b),
                    batch_name=batch_name,
                ),
            )
        except Exception as exc:  # noqa: BLE001 - harness records any import failure and continues
            report["error"] = f"{type(exc).__name__}: {exc}"

        report["csv_rows"] = rows
        report["csv_bytes"] = len(csv_a.encode())
        report["batch_released"] = "no (unreleased batch: no input-revision bump)"
        return report
