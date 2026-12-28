# Guarded PostgreSQL migrations

Run `python manage.py safe_migrate` against a direct PostgreSQL connection.
Transaction-pooling proxies are unsupported because the advisory lock requires
a stable session. The command holds a dedicated session lock while Django plans,
applies, and checks migrations. A competing runner exits unsuccessfully; retry
deployment after the first runner finishes. Default lock and statement timeouts
are 5 seconds and 15 minutes, configurable with `--lock-timeout` and
`--statement-timeout` (positive integer followed by `ms`, `s`, or `min`).

## Production pre-cutover gate

Production blue/green deployments must run the serialized boundary before
traffic is switched to the candidate:

```bash
python manage.py pre_cutover_migrate \
  --deployment-id "$DEPLOYMENT_ID" \
  --candidate-url "$CANDIDATE_HEALTH_URL"
```

The command validates all inputs, inspects the migration plan, creates and
verifies a backup whose prefix is the deployment ID, waits a bounded interval
for the PostgreSQL advisory lock, applies migrations with bounded
`lock_timeout` and `statement_timeout`, runs Django system and candidate health
checks, and emits `CUTOVER_ALLOWED` only after every gate succeeds. Any failed
gate exits non-zero and traffic must remain on the active slot.

The runner never executes rollback SQL. Application rollback may return traffic
to the active slot, but production schema recovery is forward-only and requires
an explicit operator decision. Structured phase evidence includes the
deployment ID, target, phase, outcome, duration, timeout policy, lock identity,
and correlation ID; backup command output and exception details are not exposed
in the operator error.

`--plan-only` prints the pending plan without applying it. `--check` exits
unsuccessfully when migrations remain. The runner never fakes or reverses migrations.
Use additive schema changes compatible with both old and new application versions.
Non-atomic migration failures can leave partially applied DDL; inspect the database
and migration history before retrying. Never automatically reverse schema during
an application rollback.

Current Render, development, and load startup commands run this guard before the
web server starts. This provides serialization and bounded DDL waits; it does not
provide a backup or a zero-downtime deployment guarantee. The AWS blue/green
`deploy-api.sh` is absent from main. When that deployment lands, move migration
execution into its serialized pre-cutover stage, require a successful backup
using `infra/scripts/backup-db.sh` or the managed database snapshot mechanism,
and abort before switching traffic on any failure. Remove startup migration only
when that replacement gate is operational.

CI scans changed migration files with `infra/scripts/lint_migrations.py --base
<commit>`. It rejects known destructive operations, table-rewrite risks, unsafe
locks, and raw SQL/data operations requiring manual design review. This is a
conservative static check, not proof of online safety; dynamic Python and custom
migration operations require review.
Because static analysis cannot know the affected row count, the linter treats
every data backfill as requiring resumability metadata; small backfills should
use an explicit reviewed exception or be moved to a controlled job.

Reviewed exceptions must carry a marker on the operation or its preceding line:

```python
# migration-safety: reviewed reason=expand-and-contract
migrations.RemoveField(model_name="course", name="legacy_code")
```

`CREATE INDEX CONCURRENTLY` is accepted only when the migration declares
`atomic = False`. `RunPython` data backfills additionally require resumability
metadata with a positive batch size and checkpoint column:

```python
# migration-safety: reviewed reason=batched-backfill
# migration-safety: resumable batch_size=1000 checkpoint=id
migrations.RunPython(copy_values)
```

Use staged nullable columns and PostgreSQL NOT VALID/VALIDATE constraints for
large tables. Heavy data backfills belong in resumable, throttled jobs, not web
startup migrations.
