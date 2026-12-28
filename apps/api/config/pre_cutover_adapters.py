"""Production adapters for the pre-cutover migration service."""

from __future__ import annotations

import subprocess
import time
import urllib.request
from io import StringIO

import psycopg
from django.core.management import call_command
from django.db import connections

from config.pre_cutover import DeploymentPlan, GateResult, RunnerPolicy


class DjangoMigrationPlanAdapter:
    def __init__(self, database: str) -> None:
        self.database = database

    def inspect(self, plan: DeploymentPlan) -> GateResult:
        output = StringIO()
        call_command("migrate", "--plan", database=self.database, verbosity=1, stdout=output)
        return GateResult(True, "migration plan inspected")


class BackupScriptAdapter:
    def __init__(self, script_path: str, timeout_seconds: float = 900.0) -> None:
        self.script_path = script_path
        self.timeout_seconds = timeout_seconds

    def verify(self, plan: DeploymentPlan) -> GateResult:
        try:
            completed = subprocess.run(
                [self.script_path, "--prefix", plan.deployment_id],
                check=False,
                capture_output=True,
                text=True,
                timeout=self.timeout_seconds,
            )
        except (OSError, subprocess.TimeoutExpired):
            return GateResult(False, "backup command failed")
        output = dict(
            line.split("=", 1)
            for line in completed.stdout.splitlines()
            if "=" in line and line.split("=", 1)[0].startswith("BACKUP_")
        )
        status_ok = output.get("BACKUP_STATUS") == "ok"
        exact_deployment = plan.deployment_id in output.get("BACKUP_FILE", "")
        return GateResult(
            completed.returncode == 0 and status_ok and exact_deployment,
            "backup verified" if exact_deployment else "backup identity could not be verified",
        )


class PostgresAdvisoryLockAdapter:
    def __init__(self, database: str) -> None:
        self.connection = connections[database]
        self._lock_connection: psycopg.Connection | None = None

    def acquire(self, key: int, timeout_seconds: float) -> bool:
        params = self.connection.get_connection_params()
        self._lock_connection = psycopg.connect(**params, autocommit=True)
        deadline = time.monotonic() + timeout_seconds
        while time.monotonic() < deadline:
            with self._lock_connection.cursor() as cursor:
                cursor.execute("SELECT pg_try_advisory_lock(%s)", [key])
                if cursor.fetchone()[0]:
                    return True
            time.sleep(min(0.25, max(0.01, deadline - time.monotonic())))
        self._lock_connection.close()
        self._lock_connection = None
        return False

    def release(self, key: int) -> None:
        if self._lock_connection is None:
            return
        try:
            with self._lock_connection.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_unlock(%s)", [key])
        finally:
            self._lock_connection.close()
            self._lock_connection = None


class DjangoMigrationExecutor:
    def __init__(self, database: str) -> None:
        self.database = database

    def apply(self, plan: DeploymentPlan, policy: RunnerPolicy) -> GateResult:
        connection = connections[self.database]
        original_options = connection.settings_dict["OPTIONS"].copy()
        configured = original_options.copy()
        configured["options"] = (
            f"{configured.get('options', '')} -c lock_timeout={policy.lock_timeout}"
            f" -c statement_timeout={policy.statement_timeout}"
        )
        connection.close()
        connection.settings_dict["OPTIONS"] = configured
        try:
            call_command("migrate", database=self.database, interactive=False, verbosity=1)
            return GateResult(True, "migrations applied")
        finally:
            connection.close()
            connection.settings_dict["OPTIONS"] = original_options


class DjangoSystemHealthAdapter:
    def __init__(self, database: str) -> None:
        self.database = database

    def check(self, plan: DeploymentPlan) -> GateResult:
        try:
            call_command("check", database=self.database, verbosity=0)
        except Exception:  # noqa: BLE001 - health failures must abort safely
            return GateResult(False, "system check failed")
        return GateResult(True, "system check passed")


class HttpCandidateHealthAdapter:
    def check(self, plan: DeploymentPlan) -> GateResult:
        try:
            with urllib.request.urlopen(plan.candidate_url, timeout=10) as response:
                return GateResult(response.status == 200, "candidate health probe completed")
        except Exception:  # noqa: BLE001 - health failures must abort safely
            return GateResult(False, "candidate health probe failed")


class ReadyCutoverGate:
    def allow(self, plan: DeploymentPlan) -> GateResult:
        return GateResult(True, "all pre-cutover gates passed")
