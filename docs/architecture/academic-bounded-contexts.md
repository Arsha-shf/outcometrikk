# Academic Django bounded contexts

The academic API is being split into Django libraries under `libs/modules/`. The `academic`
app remains the HTTP composition boundary and temporary compatibility import surface.

## Ownership and dependencies

| Context | Intended ownership | Allowed module dependencies |
| --- | --- | --- |
| `catalog` | Institution, department, program, term, course, program-course, offering, program membership, instructor assignment, workspace/catalog operations | `access` |
| `curriculum` | Syllabus, learning outcome, syllabus assessment, program outcomes, contributions, mappings, curriculum policy decisions | `catalog` public API |
| `gradebook` | Enrollment, status events, assessments, batches, grades, histories, grade imports | `catalog` public API |
| `scoring` | Calculation runs, outcome scores, publication, staleness, cohort analytics | Public APIs from `catalog`, `curriculum`, and `gradebook` |

`curriculum` and `gradebook` have no dependency on each other. `scoring` composes reads
from each provider. HTTP routes, permissions, and wire serializers remain composed by
`apps/api/academic` while migrations are in progress.

The context packages exchange immutable snapshots and selector protocols rather than
importing another context's Django models in their public contracts. Model foreign keys
point to the owning context app, while services and controllers still live under the API
compatibility boundary. GoF patterns are not required here: Python protocols provide the
small consumer-owned interfaces without adding runtime indirection.

## Database and compatibility invariants

- Django uses only the `default` database; these contexts do not configure databases.
- Preserve every existing `academic_*` table name and model behavior.
- Model-state transfers must use `SeparateDatabaseAndState`; do not copy data or rename
  tables.
- Keep `/api/v1/` paths, permissions, serializer fields, and frontend SDK contracts stable.
- Keep compatibility imports at the API boundary only, and migrate consumers toward the
  context public APIs before removing the old paths.

## Migration status

The catalog, curriculum, gradebook, and scoring models now live in their owning Django
libraries. Their migration handoffs use `SeparateDatabaseAndState` with no database
operations, and each concrete model pins its original `academic_*` table name. Public
imports through `academic.models` remain as temporary compatibility exports. Policy logic
is split between gradebook eligibility and curriculum contribution/decision rules, with
`academic.policy` re-exporting both.

Catalog structure and program services plus catalog-owned visibility queries now live in
`libs/modules/catalog`; catalog API controllers and Wireup registration consume the module
services directly. The API controller tests now import those services from `catalog.services`.
Catalog offering, instructor-assignment, revision, selector, and catalog-only workspace
services now live in `libs/modules/catalog`. Catalog-owned controllers and callers consume its
public services and selector APIs; the obsolete offering and revision shims were removed after
their callers moved. Mixed workspace orchestration remains in the API because it reads both
catalog and gradebook data. Curriculum, gradebook, and scoring service layers, serializers,
context controllers, and context test moves remain unfinished. Routes and wire contracts remain
composed by `apps/api/academic`.
