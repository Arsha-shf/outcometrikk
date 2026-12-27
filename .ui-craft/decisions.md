# Design Decisions

<!-- Lazy-loaded — loaded only when a task requires prior rationale or decision reference.
     Append-only log. Never delete entries; mark superseded ones with a note.
     Format: ### YYYY-MM-DD — {title} followed by **Status**: accepted | rejected | tried -->

### 2026-01-01 — Example decision entry

**Status**: accepted

We chose X over Y because Z. The key constraint was [constraint]. Alternatives considered:

- Option A — rejected because [reason]
- Option B — tried but caused [issue]

### 2026-12-27 — One attainment chart system (UI-20)

**Status**: accepted

Every percentage and grade uses the shared charts in `@outcometrik/ui`
(`components/attainment`): fixed 0–100 scale, server-provided target, coverage,
and a table version. Charts draw immediately; no "load chart" buttons. This
supersedes the brief's sparkline hero card: joining PO means with a line implied
a trend that does not exist. Trends compare only snapshots with the same scope,
audience and PO-set version.

<!-- Add new decisions above this comment, newest first. -->

### 2026-12-27 — Outcome Map: card flow and table

**Status**: accepted

A top-down card flow (React Flow) for exploring and a table as the text equivalent. Both share
`graph.ts`, so selection survives switching views. Items are shown by name, with the code only as a
fallback. Gold marks the traced path only. Program outcomes a course does not reach are hidden until
asked for. This replaces the earlier 3D (three.js) view, whose abstract shapes hid what each item was.
