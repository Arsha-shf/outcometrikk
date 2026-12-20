#!/usr/bin/env python3
"""Summarize and compare whole-app Next.js analyzer exports."""

from __future__ import annotations

import argparse
import gzip
import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any


def iter_records(path: Path):
    first_record = True
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, start=1):
            if line.strip():
                try:
                    value = json.loads(line)
                except json.JSONDecodeError as error:
                    raise ValueError(f"{path}:{line_number}: invalid JSONL record") from error
                if first_record and value.get("type") != "meta":
                    raise ValueError(f"{path}: missing first-line analyzer metadata")
                first_record = False
                yield value


def summarize(path: Path) -> dict[str, Any]:
    meta = None
    routes: dict[str, dict[str, Any]] = {}
    groups: Counter[str] = Counter()
    group_trigger_coverage: Counter[str] = Counter()
    group_outputs: list[dict[str, Any]] = []
    client_js: set[tuple[str, str]] = set()
    client_js_coverage: Counter[str] = Counter()
    for item in iter_records(path):
        kind = item["type"]
        if kind == "meta":
            if meta is not None:
                raise ValueError(f"{path}: duplicate analyzer metadata")
            meta = item
            if item.get("schema_version") != 1:
                raise ValueError(f"{path}: unsupported analyzer schema {item.get('schema_version')!r}")
        elif kind == "route":
            routes[item["route"]] = item
        elif kind == "group":
            groups[item["kind"]] += 1
            group_trigger_coverage[item["trigger_join"]] += 1
            group_outputs.append(item)
        elif kind == "output":
            filename = item["filename"]
            if filename.startswith("[client-fs]/_next/static/chunks/") and filename.endswith(".js"):
                client_js_coverage[item["coverage"]] += 1
                if item["coverage"] == "exact":
                    client_js.add((item["route"], filename))
    if meta is None:
        raise ValueError(f"{path}: missing analyzer metadata")

    synchronous_client_js: set[tuple[str, str]] = set()
    async_client_js: set[tuple[str, str]] = set()
    for group in group_outputs:
        if group["kind"] not in {"bootstrap", "render_dependent", "async"}:
            continue
        destination = async_client_js if group["kind"] == "async" else synchronous_client_js
        destination.update(
            (group["route"], filename)
            for filename in group["outputs"]
            if (group["route"], filename) in client_js
        )

    route_bytes: Counter[str] = Counter()
    route_chunks: Counter[str] = Counter()
    async_route_bytes: Counter[str] = Counter()
    async_route_chunks: Counter[str] = Counter()
    by_source: dict[str, int] = Counter()
    source_routes: dict[str, set[str]] = defaultdict(set)
    seen_parts: dict[tuple[str, str, str], tuple[int, int]] = {}
    seen_source_outputs: set[tuple[str, str]] = set()
    for part in iter_records(path):
        if part["type"] != "part":
            continue
        key = (part["route"], part["filename"])
        if key not in synchronous_client_js and key not in async_client_js:
            continue
        unique_key = (*key, part["source_path"])
        value = (part["size"], part["compressed_size"])
        prior = seen_parts.get(unique_key)
        if prior is not None:
            if prior != value:
                raise ValueError(f"Conflicting duplicate attribution for {unique_key!r}")
            continue
        seen_parts[unique_key] = value
        if key in synchronous_client_js:
            route_bytes[part["route"]] += part["compressed_size"]
            source_routes[part["source_path"]].add(part["route"])
            source_output = (part["filename"], part["source_path"])
            if source_output not in seen_source_outputs:
                by_source[part["source_path"]] += part["compressed_size"]
                seen_source_outputs.add(source_output)
        else:
            async_route_bytes[part["route"]] += part["compressed_size"]

    for route, filename in synchronous_client_js:
        route_chunks[route] += 1
    for route, filename in async_client_js:
        async_route_chunks[route] += 1

    route_coverage = Counter(
        (route["coverage"]["entries"], route["coverage"]["groups"])
        for route in routes.values()
    )
    route_names = sorted(routes)
    per_route = [route_bytes[name] for name in route_names]

    return {
        "snapshot": meta["snapshot_name"],
        "schema_version": meta["schema_version"],
        "route_count": meta["route_count"],
        "selected_routes": meta["selected_routes"],
        "routes": [
            {
                "route": name,
                "synchronous_client_js_compressed_bytes": route_bytes[name],
                "exact_synchronous_client_js_chunks": route_chunks[name],
                "async_client_js_compressed_bytes": async_route_bytes[name],
                "exact_async_client_js_chunks": async_route_chunks[name],
                "entry_coverage": routes[name]["coverage"]["entries"],
                "group_coverage": routes[name]["coverage"]["groups"],
            }
            for name in route_names
        ],
        "synchronous_client_js_compressed_bytes_route_attributed": sum(route_bytes.values()),
        "synchronous_client_js_compressed_bytes_mean_per_route": round(statistics.mean(per_route)) if per_route else 0,
        "synchronous_client_js_compressed_bytes_median_per_route": round(statistics.median(per_route)) if per_route else 0,
        "synchronous_client_js_compressed_bytes_max_route": max(per_route, default=0),
        "async_client_js_compressed_bytes_route_attributed": sum(async_route_bytes.values()),
        "exact_synchronous_client_js_chunks": len(synchronous_client_js),
        "exact_async_client_js_chunks": len(async_client_js),
        "client_js_coverage": dict(client_js_coverage),
        "route_coverage": {f"entries={entry},groups={group}": count for (entry, group), count in route_coverage.items()},
        "group_kinds": dict(groups),
        "group_trigger_coverage": dict(group_trigger_coverage),
        "top_sources": [
            {"source_path": name, "compressed_bytes": size, "routes": sorted(source_routes[name])}
            for name, size in sorted(by_source.items(), key=lambda item: item[1], reverse=True)[:25]
        ],
    }


def compare(current: dict[str, Any], baseline: dict[str, Any]) -> dict[str, Any]:
    now = {item["route"]: item["synchronous_client_js_compressed_bytes"] for item in current["routes"]}
    before = {item["route"]: item["synchronous_client_js_compressed_bytes"] for item in baseline["routes"]}
    common = sorted(now.keys() & before.keys())
    added = sorted(now.keys() - before.keys())
    removed = sorted(before.keys() - now.keys())
    current_bytes = sum(now[route] for route in common)
    baseline_bytes = sum(before[route] for route in common)
    delta = current_bytes - baseline_bytes
    return {
        "baseline_snapshot": baseline["snapshot"],
        "matched_routes": len(common),
        "added_routes": added,
        "removed_routes": removed,
        "baseline_bytes_matched_routes": baseline_bytes,
        "current_bytes_matched_routes": current_bytes,
        "delta_bytes": delta,
        "delta_percent": round(delta / baseline_bytes * 100, 2) if baseline_bytes else None,
        "route_deltas": [
            {
                "route": route,
                "baseline_bytes": before[route],
                "current_bytes": now[route],
                "delta_bytes": now[route] - before[route],
                "delta_percent": round((now[route] - before[route]) / before[route] * 100, 2)
                if before[route]
                else None,
            }
            for route in common
        ],
    }


def markdown(report: dict[str, Any], max_increase: float | None) -> str:
    current = report["current"]
    lines = [
        "# Next.js Bundle Benchmark",
        "",
        f"- Scope: whole app ({current['selected_routes']} of {current['route_count']} routes).",
        f"- Snapshot: `{current['snapshot']}`.",
        "- Metric: route-attributed `compressed_size` for exact `[client-fs]` JavaScript chunk outputs in `bootstrap` and `render_dependent` groups.",
        "- This is build attribution, not observed browser transfer, request timing, or Cloudflare runtime performance.",
        f"- Route-attributed synchronously reachable client JavaScript: **{current['synchronous_client_js_compressed_bytes_route_attributed']:,} bytes**.",
        f"- Mean / median / max route: {current['synchronous_client_js_compressed_bytes_mean_per_route']:,} / {current['synchronous_client_js_compressed_bytes_median_per_route']:,} / {current['synchronous_client_js_compressed_bytes_max_route']:,} bytes.",
        f"- Async-group JavaScript attribution: {current['async_client_js_compressed_bytes_route_attributed']:,} route-attributed bytes across {current['exact_async_client_js_chunks']} route/chunk pairs.",
        "",
        "## Comparison",
        "",
    ]
    comparison = report.get("comparison")
    if comparison is None:
        lines.append("No baseline export was available; this run records the first baseline.")
    else:
        delta_summary = f"{comparison['delta_bytes']:+,} bytes"
        if comparison["delta_percent"] is not None:
            delta_summary += f"; {comparison['delta_percent']:+.2f}%"
        lines.extend(
            [
                f"- Baseline: `{comparison['baseline_snapshot']}`.",
                f"- Matched routes: {comparison['matched_routes']}; added: {len(comparison['added_routes'])}; removed: {len(comparison['removed_routes'])}.",
                f"- Matched route-attributed JS: {comparison['baseline_bytes_matched_routes']:,} → {comparison['current_bytes_matched_routes']:,} bytes ({delta_summary}).",
            ]
        )
        if comparison["added_routes"]:
            lines.append(f"- Added routes: {', '.join(comparison['added_routes'])}.")
        if comparison["removed_routes"]:
            lines.append(f"- Removed routes: {', '.join(comparison['removed_routes'])}.")
        if max_increase is not None:
            lines.append(f"- Regression gate: {'failed' if report['regression'] else 'passed'} (maximum {max_increase:g}% increase).")

    lines.extend(["", "## Route sizes", "", "| Route | Synchronous client JS (compressed bytes) | Exact JS chunks |", "|---|---:|---:|"])
    current_routes = {item["route"]: item for item in current["routes"]}
    comparison_routes = {item["route"]: item for item in (comparison or {}).get("route_deltas", [])}
    for route in sorted(current_routes, key=lambda name: current_routes[name]["synchronous_client_js_compressed_bytes"], reverse=True):
        item = current_routes[route]
        delta = comparison_routes.get(route)
        size = f"{item['synchronous_client_js_compressed_bytes']:,}"
        if delta is not None:
            size += f" ({delta['delta_bytes']:+,})"
        lines.append(f"| `{route}` | {size} | {item['exact_synchronous_client_js_chunks']} |")

    lines.extend(["", "## Largest attributed client sources", "", "| Source path | Compressed bytes | Routes |", "|---|---:|---:|"])
    for item in current["top_sources"]:
        lines.append(f"| `{item['source_path']}` | {item['compressed_bytes']:,} | {len(item['routes'])} |")

    lines.extend(
        [
            "",
            "## Coverage and interpretation",
            "",
            f"- Client JS output coverage: `{json.dumps(current['client_js_coverage'], sort_keys=True)}`; only exact JavaScript chunk outputs joined to `bootstrap` or `render_dependent` groups contribute to the synchronous metric.",
            f"- Route entry/group coverage: `{json.dumps(current['route_coverage'], sort_keys=True)}`.",
            f"- Build-time groups: `{json.dumps(current['group_kinds'], sort_keys=True)}`; `render_dependent` means synchronously reachable route code, not proof of a request during first paint.",
            f"- Group trigger joins: `{json.dumps(current['group_trigger_coverage'], sort_keys=True)}`.",
            "- Font, CSS, runtime, unsupported outputs, and server output are excluded from the JavaScript metric and remain visible as separate analyzer evidence.",
            "",
        ]
    )
    return "\n".join(lines)


def write_text(path: Path | None, content: str) -> None:
    if path is None:
        print(content)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--current", required=True, type=Path, help="Current gzip JSONL analyzer export")
    parser.add_argument("--baseline", type=Path, help="Optional baseline gzip JSONL analyzer export")
    parser.add_argument("--output-json", type=Path)
    parser.add_argument("--output-markdown", type=Path)
    parser.add_argument("--max-increase-percent", type=float, help="Fail if matched-route aggregate rises above this percent")
    args = parser.parse_args()

    current = summarize(args.current)
    baseline = summarize(args.baseline) if args.baseline else None
    report: dict[str, Any] = {"current": current}
    if baseline is not None:
        report["comparison"] = compare(current, baseline)
    regression = bool(
        args.max_increase_percent is not None
        and report.get("comparison")
        and report["comparison"]["delta_percent"] is not None
        and report["comparison"]["delta_percent"] > args.max_increase_percent
    )
    report["regression"] = regression
    if args.max_increase_percent is not None and baseline is None:
        report["regression"] = False
    json_text = json.dumps(report, indent=2, sort_keys=True) + "\n"
    md_text = markdown(report, args.max_increase_percent)
    write_text(args.output_json, json_text)
    write_text(args.output_markdown, md_text)
    return 1 if regression else 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, json.JSONDecodeError) as error:
        print(f"next bundle report failed: {error}", file=sys.stderr)
        raise SystemExit(2)
