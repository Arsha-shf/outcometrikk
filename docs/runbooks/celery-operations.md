# Celery and Valkey operations

The API and worker use the durable `valkey` service as the Celery broker and
result backend. Django's disposable cache uses the separate `valkey-cache`
service. PostgreSQL remains authoritative for business state; Celery results
are short-lived execution metadata only.

## Durable job outbox

Job creation writes the `jobs_job` row and its `jobs_outboxmessage` row in the
same PostgreSQL transaction. The outbox row is the delivery source of truth;
the best-effort relay wake-up is only an optimization and may fail without
losing the job.

Celery Beat runs `jobs.relay_outbox` every five seconds. The relay claims rows
with PostgreSQL row locks, publishes them with the job UUID as the deterministic
Celery task ID, and marks them sent only after publish succeeds. Failed
publishes return to `pending` with exponential backoff. A stale processing
claim is recoverable after five minutes; rows that exceed ten attempts become
`dead` and the job becomes terminally failed for operator recovery.

Delivery is at-least-once: a relay crash after publishing and before marking
the outbox row sent can publish a duplicate. Every consumer must therefore be
idempotent on the durable job ID and must pass only IDs and immutable scalar
payloads to Celery. Do not use the Celery result backend as the job ledger.

## Queue contract

The configured durable queues are `default`, `scoring`, `imports`, `reports`,
and `maintenance`. Celery will not auto-declare unknown queues
(`CELERY_TASK_CREATE_MISSING_QUEUES=false`), so a task must be routed to one of
the declared queues before deployment. This is a Celery topology guard, not a
broker-level rejection of arbitrary Redis list keys.
Task names under `scoring.tasks.*`, `imports.tasks.*`, `reports.tasks.*`, and
`maintenance.tasks.*` are reserved for their matching queues. No domain tasks
are registered by this configuration.

Workers should be specialized with `-Q` when isolation is needed, for example:

```sh
celery -A config worker --loglevel=INFO -Q scoring
```

## Delivery and retry policy

Messages are acknowledged late and are rejected for redelivery when a worker
dies. The default prefetch multiplier is `1`, preventing a worker from hiding a
large batch of long-running jobs. The default soft/hard time limits are 30/35
minutes. The Redis/Valkey visibility timeout is 2 hours, leaving room for the
hard limit plus bounded retry backoff; tasks that need longer execution must
raise the limit and visibility timeout together.

Task implementations must still choose their retryable exceptions, use
idempotency keys, and set bounded retries. The global defaults are five retries
with a 30-second initial delay; they do not turn arbitrary exceptions into
retries.

Tasks and results are JSON-only. Broker keys use the `outcometrik:broker:`
prefix and result keys use `outcometrik:result:`. Results expire after 24 hours.
Do not use `FLUSHDB` or `FLUSHALL` against the broker database.

## Inspection and queue depth

Inspect worker registration, queue subscriptions, and active work with:

```sh
celery -A config inspect stats
celery -A config inspect active_queues
celery -A config inspect active
```

For Redis/Valkey transport queue depth, query the durable broker database. The
broker prefix is applied to queue keys, so inspect the declared queue names
with the prefix configured in `CELERY_BROKER_KEY_PREFIX`:

```sh
valkey-cli -h valkey --scan --pattern 'outcometrik:broker:*'
valkey-cli -h valkey llen 'outcometrik:broker:default'
```

Queue keys only exist while a queue has messages. A missing key means depth
zero, not that the queue is undeclared. Use worker events and logs for task
wait/runtime/retry/terminal-failure telemetry; do not treat the result backend
as a durable job ledger.
