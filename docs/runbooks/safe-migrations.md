# Guarded PostgreSQL migrations

Run `python manage.py safe_migrate` against a direct PostgreSQL connection.
Transaction-pooling proxies are unsupported because the advisory lock requires
a stable session. The command holds a dedicated session lock while Django plans,
applies, and checks migrations. A competing runner exits unsuccessfully; retry
deployment after the first runner finishes. Default lock and statement timeouts
are 5 seconds and 15 minutes, configurable with `--lock-timeout` and
`--statement-timeout` (positive integer followed by `ms`, `s`, or `min`).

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
<commit>`. It rejects known destructive operations and raw SQL/data operations
requiring manual design review. This is a conservative static check, not proof of
online safety; dynamic Python and custom migration operations require review.
Use concurrent index operations with `atomic = False`, staged nullable columns,
and PostgreSQL NOT VALID/VALIDATE constraints for large tables. Heavy data backfills
belong in resumable, throttled jobs, not web startup migrations.
