# Project Brief — Outcometrik

<!-- Always-loaded by the ui-craft skill. Keep this concise — it anchors every design decision. -->

## Design Intent

An institutional academic accreditation and outcome-attainment ledger for Acıbadem University Computer Engineering. It should feel authoritative, transparent, and calm — like a modern Swiss-disciplined university record book where every Program Outcome (PO1–PO11) score is immediately legible, traceable to raw grades and weights, and visually honest about missing, exempt, or stale data.

## Audience

Four role-scoped university audiences on desktop (with responsive tablet/mobile support for Students):

- **Administrators**: Manage least-privilege scoped roles, direct capability grants, academic catalog, PO-set versions, and CSV roster imports.
- **Program Coordinators**: Approve syllabi, set 1–5 Course→PO relevance weights, run decimal calculations, publish immutable snapshots, and inspect cohort distributions, coverage, and exports.
- **Instructors**: Configure Assessment×LO and LO×PO mapping matrices in Mapping Studio and manage roster×assessment grades (zero, absent, exempt, withdrawn, CSV dry-run import, post-publication audit corrections).
- **Students**: Inspect their own released PO1–PO11 profile in a clean, focused top-nav portal and trace any score down to courses, LOs, assessments, and raw grades.

## Voice and Tone

Direct, institutional, and evidence-first. Never marketing fluff. Errors name the exact cell, row, or rule that failed and state what unlocks the action. Never use em-dash floods in UI copy; reserve `—` strictly for unassessed/null measurements (`— Not assessed`).

## Shell & Aesthetic Direction

- **Brand direction**: Institutional Navy & Gold (OKLCH hue 254° cool-navy neutrals + Oxford Navy primary accent, with subordinate Academic Gold hue 78° reserved for the brand crest and dark-mode focal emphasis).
- **Theme**: Light-first with intentional Dark mode parity (`color-scheme` + translucent elevation steps).
- **Role-adaptive shell**: Collapsible 240px tinted left sidebar for Admin, Coordinator, and Instructor; clean 56px top-nav portal for Students.
- **Knobs**: `CRAFT_LEVEL: 8`, `VISUAL_DENSITY: 7` (operators) / `5` (student), `DESIGN_VARIANCE: 4`, `MOTION_INTENSITY: 4`.
- **Signature bets**: (1) Hero attainment metric card with 32px inline SVG sparkline; (2) System-wide 3px left-rail active nav indicator with accent/10 wash.

## Constraints

- **PRD §4.4 / §6 Honesty Rules**: Explicit numeric `0.0` (measured zero), `ABSENT` (blocking missing), `EXEMPT` (removed from denominator), `WITHDRAWN`, and `STALE` must be unmistakably distinct using both shape/icon and text — never color alone. Unassessed POs render as `— Not assessed`, never as a zero-height bar.
- **Accessibility**: Full keyboard navigation across matrices and gradebook grids, `focus-visible` rings, accessible data-table equivalents for every chart/matrix, and `prefers-reduced-motion` honored.
- **Stack**: Next.js App Router + Tailwind CSS v4 + `@outcometrik/ui-core` (shadcn primitives) in `libs/ui/modules/<module>/`.

## Learned Constraints

- **2026-11-20**: Locked aesthetic direction to **Institutional Navy & Gold** with **Light-first + Dark mode toggle** and **Role-adaptive shell** (collapsible sidebar for faculty/admin, focused top-nav for students).
- **2026-11-20**: All UI design and implementation must follow the repo's `.gemini/skills/ui-craft` skill (zero uppercase table headers, real SVG icons only, single-hue data ramps, sentence-case UI, hero+support metric hierarchy, Pass 1–10 finish bar).
- **2026-11-20**: No serif display fonts on primary headers — serifs read like a luxury fashion brand instead of an engineering university accreditation ledger. Use `Plus Jakarta Sans` (tight `-0.025em` tracking, weight `600`) for headings & UI, paired with `IBM Plex Mono` for tabular data.
- **2026-11-20**: No generic KPI card strips ("AI slop"). Replace KPI grids with insightful, decision-driving charts (PO attainment vs target threshold, 4-band distributions, completion/blocking progress bars, PO strength/gap visuals).
- **2026-11-20**: Programs (degrees) and Courses have a **many-to-many** relationship, never one-to-many. UI cards, filters, and forms must support multi-program associations.
- **2026-11-20**: No in-app role switcher in the navigation shell; users navigate directly to `/admin`, `/coordinator`, `/instructor`, `/student` routes based on permissions. Dev-only Quick Seeded Persona Switcher lives on `/login` only (hidden in production).
- **2026-11-20**: Keep student status strictly to PRD v2 Eligibility (`Enrolled`, `Exempt`, `Withdrawn`, grade completeness) — no attendance % tracking. Name the instructor grading tab `Gradebook` (not `Gradebook & CSV`).
- **2026-12-27**: One 3D centerpiece is allowed: the Outcome Map (UI-17, reused for students). Every other screen stays flat: no decorative gradients, glows or extra 3D. Type: `text-page-title`, `text-section-title`, `text-sm`, `text-xs`. Page heads use `PageHeader`.
