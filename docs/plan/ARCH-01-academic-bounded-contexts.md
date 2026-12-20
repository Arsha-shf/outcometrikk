# ARCH-01 — Academic bounded-context migration plan

## Goal and invariants

Move the academic Django domain into reusable Nx libraries beneath `libs/modules/` while
keeping one Django process and one default PostgreSQL database. Every existing `/api/v1/`
route, permission, serializer and frontend contract remains stable. Existing `academic_*`
tables remain the physical schema; model ownership moves with state-only migration
operations (`SeparateDatabaseAndState`) and does not create data-copy migrations.

## Context ownership

| Module | Owns | Depends on |
| --- | --- | --- |
| `catalog` | Institution, department, program, term, course, program-course, offering, program membership, instructor assignment, workspace/catalog operations | `access` contracts only |
| `curriculum` | Syllabus, learning outcome, syllabus assessment, program outcome sets/outcomes, course-PO contributions, assessment-LO and LO-PO mappings, curriculum policy decisions | `catalog` public selectors |
| `gradebook` | Enrollment, enrollment status event, gradebook assessment, grade batch, grade, grade history, grade import record | `catalog` public selectors |
| `scoring` | Calculation runs, outcome scores, publications, scoring staleness and cohort analytics | Public `catalog`, `curriculum`, and `gradebook` interfaces |

Dependency direction is `catalog -> curriculum/gradebook -> scoring` (arrows point from
consumer to provider). `curriculum` and `gradebook` may both depend on `catalog`; neither
may import the other. `scoring` is the composition boundary for calculations spanning the
other contexts. Shared auth/identity capabilities remain owned by `access`. There is no
shared `academic` domain module after the migration; compatibility imports at the API
boundary may remain temporarily and must delegate to public module exports.

## Migration sequence

1. Add the context contracts and Nx/Python package scaffolding, then establish public
   selector/service interfaces for existing cross-context reads.
2. Move catalog models and services. Preserve their physical table names explicitly and
   transfer Django migration state with `SeparateDatabaseAndState` only.
3. Move curriculum models, services, serializers, controllers and tests. Depend on catalog
   through public interfaces and preserve route registration at the API composition layer.
4. Move gradebook models, services, serializers, controllers and tests with the same
   state-only table handoff.
5. Move scoring models/services and cohort analytics after its provider interfaces are
   stable. Keep reports and route composition at the existing application boundary.
6. Remove compatibility shims only after import searches, migration checks and API E2E
   prove that no consumer still uses them.

Each move must preserve model fields, constraints, indexes, ordering, `db_table`, and
`related_name` behavior. For every context transfer, the old app migration removes model
state without database operations, and the new app migration adds equivalent state while
retaining the existing table name. Cross-app foreign keys update migration state to the
new app label without issuing physical FK/table changes. The default database alias remains
the only configured database and all operations retain standard transaction semantics.

## Compatibility and validation gates

- Keep URL composition and public wire serializers at the existing API boundary until a
  context has moved completely; route paths and permission behavior must not change.
- Keep old import paths as thin compatibility exports during each migration slice. New
  module code may import only another module's documented public API.
- Add model/table ownership checks and query-backed compatibility tests before each
  migration handoff. Run the owning module tests and API contract tests after each slice.
- Before completion, run the full backend unit/integration suite, lint/format checks,
  `makemigrations --check`, and API E2E suite. Verify all Django connections use only
  `default` and that no migration proposes table create/drop/rename operations for moved
  tables.

## Current rollout state

The catalog, curriculum, gradebook, and scoring domain modules own their models, services,
selectors, validators, serializers, and context controllers. Context-owned tests live under each
module's `tests/` directory. API composition, cross-context workflows, seed behavior, and route
registration remain in `apps/api/academic`; API integration tests live in its `tests/` directory.
Moved models retain their `academic_*` tables through state-only migration handoffs on the single
`default` database.

Closeout checks include the backend suite, Ruff, Django checks, migration and lockfile checks,
Docker build, and any configured API E2E target. PostgreSQL and Docker availability must be
reported with command evidence when unavailable; API route and wire contracts remain covered by
the API integration suite.
