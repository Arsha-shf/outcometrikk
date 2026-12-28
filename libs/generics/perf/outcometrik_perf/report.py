"""Markdown report rendering for PR summaries and local performance runs."""

from __future__ import annotations

from typing import Any

from outcometrik_perf.regression import RegressionReport, evaluate_targets
from outcometrik_perf.stats import fmt_bytes


def render_markdown(
    results: dict[str, Any],
    targets: dict[str, dict[str, Any]],
    comparison: RegressionReport | None = None,
) -> str:
    """Render benchmark measurements as GitHub-flavored Markdown."""
    meta = results.get("meta") or {}
    out: list[str] = ["# Outcometrik Performance Benchmark Summary", ""]
    out += ["## Environment", "", "| Item | Value |", "|---|---|"]
    for key, value in meta.items():
        if key != "pg_settings":
            out.append(f"| {key} | `{value}` |")
    for name, value in (meta.get("pg_settings") or {}).items():
        out.append(f"| pg:{name} | `{value}` |")

    verdicts_by_name = {v.name: v for v in evaluate_targets(results, targets)}

    out += ["", "## Query Latency & Budget Verdicts (ms)", ""]
    out.append(
        "| Workload | State | Filters | Conc. | n | p50 | p95 | p99 | max | queries | verdict |"
    )
    out.append("|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|")
    for row in results.get("latency", []):
        name = str(row["name"])
        if "error" in row:
            out.append(
                f"| {name} | {row.get('state', '-')} | {row.get('filters', '-')} | - | - | - | - | - | - | - | ERROR: {row['error']} |"
            )
            continue
        v = verdicts_by_name.get(name)
        verdict_text = f"{v.status} ({v.reason})" if v else "no target"
        note = "" if row.get("p95_reliable", True) else " *(n<20)*"
        out.append(
            f"| {name} | {row.get('state', '-')} | {row.get('filters', '-')} | "
            f"{row.get('concurrency', 1)} | {row['n']} | {row['p50']} | {row['p95']} | "
            f"{row.get('p99', '-')} | {row['max']} | {row.get('queries', '-')} | "
            f"{verdict_text}{note} |"
        )

    if comparison and comparison.comparisons:
        out += ["", "## Baseline Regression Comparison", ""]
        out.append(
            "| Workload | Baseline p95 (ms) | Current p95 (ms) | Delta | Baseline queries | Current queries | Status |"
        )
        out.append("|---|---:|---:|---:|---:|---:|---|")
        for c in comparison.comparisons:
            display_name = f"{c.name} (c={c.concurrency})" if c.concurrency > 1 else c.name
            delta_str = f"{c.delta_pct:+.1f}%" if c.delta_pct is not None else "-"
            if c.regressed:
                status_str = "REGRESSION"
            elif c.latency_regression_eligible:
                status_str = "OK"
            else:
                status_str = "OK (p95 n<20; not gated)"
            out.append(
                f"| {display_name} | {c.baseline_p95_ms} | {c.current_p95_ms} | {delta_str} | "
                f"{c.baseline_queries} | {c.current_queries} | {status_str} |"
            )

    for label, key in (("After seed", "tables_before"), ("After benchmark", "tables_after")):
        rows = results.get(key) or []
        if not rows:
            continue
        out += ["", f"## Row Counts and Storage ({label})", ""]
        out.append("| Table | Rows (exact) | Heap | TOAST | Indexes | Total |")
        out.append("|---|---:|---:|---:|---:|---:|")
        for t in rows:
            out.append(
                f"| `{t['table']}` | {t['rows']:,} | {fmt_bytes(t['heap_bytes'])} | "
                f"{fmt_bytes(t['toast_bytes'])} | {fmt_bytes(t['index_bytes'])} | "
                f"{fmt_bytes(t['total_bytes'])} |"
            )

    for title, key in (
        ("Scoring (with evidence persistence)", "scoring"),
        ("CSV import throughput", "import"),
        ("Concurrency, lock waits and connections", "contention"),
        ("Evidence and manifest payload", "payload"),
    ):
        section = results.get(key)
        if section:
            out += ["", f"## {title}", ""]
            for k, val in section.items():
                out.append(f"- **{k}**: `{val}`")

    pg_stats = results.get("pg_stat_statements") or []
    if pg_stats:
        out += ["", "## Top SQL (`pg_stat_statements`)", ""]
        out.append("| Calls | Total (ms) | Mean (ms) | Rows | Hit | Read | Query |")
        out.append("|---:|---:|---:|---:|---:|---:|---|")
        for s in pg_stats[:15]:
            q = str(s["query"]).replace("|", "\\|")
            out.append(
                f"| {s['calls']} | {s['total_exec_time_ms']} | {s['mean_exec_time_ms']} | "
                f"{s['rows']} | {s['shared_blks_hit']} | {s['shared_blks_read']} | `{q}` |"
            )

    plans = results.get("plans") or []
    if plans:
        out += ["", "## Query Plans (`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`)", ""]
        out.append(
            "| Workload | State | Planning (ms) | Execution (ms) | Shared Hit | Shared Read | Seq Scans | Index Scans |"
        )
        out.append("|---|---|---:|---:|---:|---:|---|---|")
        for plan in plans:
            if "error" in plan:
                out.append(
                    f"| {plan['name']} | {plan.get('state', '-')} | - | - | - | - | ERROR: {plan['error']} | - |"
                )
                continue
            out.append(
                f"| {plan['name']} | {plan.get('state', '-')} | {plan.get('planning_ms', '-')} | "
                f"{plan.get('execution_ms', '-')} | {plan.get('shared_hit', '-')} | "
                f"{plan.get('shared_read', '-')} | {', '.join(plan.get('seq_scans') or ()) or 'none'} | "
                f"{', '.join(plan.get('index_scans') or ()) or 'none'} |"
            )

    return "\n".join(out) + "\n"
