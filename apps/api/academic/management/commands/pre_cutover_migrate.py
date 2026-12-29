"""Run the production-safe serialized migration boundary before cutover."""

from __future__ import annotations

from pathlib import Path

from django.core.management import BaseCommand, CommandError

from config.pre_cutover import (
    DeploymentPlan,
    LoggingEvidenceRecorder,
    PreCutoverRunner,
    RunnerPolicy,
)
from config.pre_cutover_adapters import (
    BackupScriptAdapter,
    DjangoMigrationExecutor,
    DjangoMigrationPlanAdapter,
    DjangoSystemHealthAdapter,
    HttpCandidateHealthAdapter,
    PostgresAdvisoryLockAdapter,
    ReadyCutoverGate,
)


class Command(BaseCommand):
    help = "Run serialized production migrations and all pre-cutover safety gates."

    def add_arguments(self, parser):
        parser.add_argument("--deployment-id", required=True)
        parser.add_argument("--candidate-url", required=True)
        parser.add_argument("--database", default="default")
        parser.add_argument("--backup-script", default=None)
        parser.add_argument("--lock-wait", type=float, default=30.0)
        parser.add_argument("--lock-timeout", default="5s")
        parser.add_argument("--statement-timeout", default="15min")

    def handle(self, *args, **options):
        script = options["backup_script"]
        if script is None:
            script = str(Path(__file__).resolve().parents[5] / "infra/scripts/backup-db.sh")
        database = options["database"]
        runner = PreCutoverRunner(
            plan_inspector=DjangoMigrationPlanAdapter(database),
            backup_verifier=BackupScriptAdapter(script),
            deployment_lock=PostgresAdvisoryLockAdapter(database),
            migration_executor=DjangoMigrationExecutor(database),
            system_health=DjangoSystemHealthAdapter(database),
            candidate_health=HttpCandidateHealthAdapter(),
            cutover_gate=ReadyCutoverGate(),
            evidence=LoggingEvidenceRecorder(),
            policy=RunnerPolicy(
                lock_wait_seconds=options["lock_wait"],
                lock_timeout=options["lock_timeout"],
                statement_timeout=options["statement_timeout"],
            ),
        )
        outcome = runner.run_pre_cutover(
            DeploymentPlan(
                deployment_id=options["deployment_id"],
                migration_target=database,
                candidate_url=options["candidate_url"],
            )
        )
        if not outcome.cutover_allowed:
            raise CommandError(f"Pre-cutover migration failed: {outcome.failure_code.value}")
        self.stdout.write(f"CUTOVER_ALLOWED=true deployment={outcome.deployment_id}")
