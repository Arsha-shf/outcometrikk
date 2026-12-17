# DEC-01 — Resolve scoring and publication policy decisions

**Blocked by:** CALC-01, CUR-03, CALC-03.
**Estimate:** To be estimated by the team.
**Owner/reviewer:** Unassigned; decide at planning based on capacity and skills.

## Epic and PRD traceability

- **Epic:** EPIC-05.
- **PRD:** PRD §12.
- **Out of scope:** No broader permissions, external SIS/LMS, or unapproved policy defaults.

## User story

As a Program coordinator, I want to confirm proposed attempt, weight ownership, release and rounding policies, so that I can ensure calculations and publication follow approved institutional rules.

## Acceptance criteria

- **Scenario:** Given policy choices remain proposals, When the coordinator approves or defers each question, Then the decision and effective version are recorded and linked to tests before affected production workflows depend on it.

## Contracts and validation

Honor API/domain ownership, scoped authorization, explicit null/error states, and current revisions. Validate input at the boundary and reauthorize writes server-side.

## Design

A per-program, append-only register of decisions (`PolicyDecision`). A question with no row is still a proposal and is reported as `proposed`. A decision is never edited: revisiting a question creates a new revision that supersedes the previous one. The register records decisions only. It does not change calculation or publication behavior.

- **Capability:** `policy.decide`, granted to administrator and program-coordinator, checked per program scope on every read and write (HTTP permission class and service).
- **Audit:** every decision writes an `AuditEvent` with action `policy.decided`.

### API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/policy-decisions/?program=<id>[&question_key=<key>]` | Paginated decision history |
| GET | `/api/v1/policy-decisions/questions/?program=<id>` | All five questions with state `proposed`, `approved` or `deferred` |
| POST | `/api/v1/policy-decisions/` | Record an approval or deferral |

POST body: `program`, `question_key`, `status` (`approved` or `deferred`), `expected_revision`, and for approvals `selected_option`, `effective_version`, `linked_tests` (pytest node ids); `rationale` is optional.

Errors: 400 invalid input (deferred decisions must not carry an option, version or tests); 403 no `policy.decide` in the program scope, malformed or missing `program`; 409 `revision_conflict` when `expected_revision` is not the current revision.

## Decision register

Options are taken only from PRD §12; the first option is the PRD default proposal. Nothing is approved until the coordinator records it.

| Question key | Options | Status | Owner | Decided on | Effective version | Linked tests |
| --- | --- | --- | --- | --- | --- | --- |
| `course_po_weight_ownership` | `coordinator_per_offering`, `coordinator_per_catalog_course` | Proposed | — | — | — | — |
| `retake_attempt` | `latest_approved_attempt`, `all_attempts` | Proposed | — | — | — | — |
| `provisional_visibility` | `distinctly_marked`, `blocked_until_published` | Proposed | — | — | — | — |
| `rounding_convention` | `display_one_decimal_round_half_up` | Proposed | — | — | — | — |
| `excusal_withdrawal` | `exempt_removes_weight`, `block_publication` | Proposed | — | — | — | — |

Update this table (and write an ADR per approved decision) whenever a decision is recorded.

## Notes for implementers

- Current code already follows the default proposal for retakes, excusals, weight ownership and student visibility. Approving a non-default option does not change code by itself: it requires a follow-up implementation ticket.
- Rounding: calculations store scores at 6 decimals (`ROUND_HALF_EVEN`); the PRD convention concerns one-decimal display and export only. The rounding option is therefore named `display_one_decimal_round_half_up`.
- `linked_tests` are validated for format only. `python manage.py check_policy_tests` verifies that approved decisions link existing tests and should run in CI, not in a production image.

## Implementation tasks

- [ ] Record decision owner/date/effective version; define test updates; keep unresolved options explicit; do not invent policy.
- [ ] Add focused automated tests for success, failure, and scope denial.
- [ ] Document contract and update dependent stories.

## Follow-ups (not in this ticket)

- Gate affected workflows (calculation, publication, export) on an approved decision, if the team wants one.
- One implementation ticket per approved non-default option.
- Run `check_policy_tests` in CI.