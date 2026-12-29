from __future__ import annotations

from dataclasses import dataclass, field

from config.pre_cutover import (
    DeploymentPlan,
    FailureCode,
    GateResult,
    Phase,
    PreCutoverRunner,
)


@dataclass
class Fakes:
    backup_ok: bool = True
    plan_ok: bool = True
    migration_ok: bool = True
    system_ok: bool = True
    candidate_ok: bool = True
    cutover_ok: bool = True
    lock_ok: bool = True
    calls: list[str] = field(default_factory=list)
    phases: list[Phase] = field(default_factory=list)

    def gate(self, name, ok):
        def operation(plan):
            self.calls.append(name)
            return GateResult(ok)

        return Gate(operation)

    def runner(self):
        return PreCutoverRunner(
            plan_inspector=self.gate("plan", self.plan_ok),
            backup_verifier=self.gate("backup", self.backup_ok),
            deployment_lock=self,
            migration_executor=self,
            system_health=self.gate("system", self.system_ok),
            candidate_health=self.gate("candidate", self.candidate_ok),
            cutover_gate=self.gate("cutover", self.cutover_ok),
            evidence=self,
        )

    def acquire(self, key, timeout_seconds):
        self.calls.append("lock")
        return self.lock_ok

    def release(self, key):
        self.calls.append("unlock")

    def apply(self, plan, policy):
        self.calls.append("migrate")
        return GateResult(self.migration_ok)

    def record(self, evidence):
        self.phases.append(evidence.phase)


class Gate:
    def __init__(self, operation):
        self.operation = operation

    def inspect(self, plan):
        return self.operation(plan)

    def verify(self, plan):
        return self.operation(plan)

    def check(self, plan):
        return self.operation(plan)

    def allow(self, plan):
        return self.operation(plan)


def test_success_runs_every_gate_and_allows_cutover():
    fakes = Fakes()
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome == outcome.__class__("deploy-185", Phase.CUTOVER_READY, True)
    assert fakes.calls == [
        "plan",
        "backup",
        "lock",
        "migrate",
        "system",
        "candidate",
        "cutover",
        "unlock",
    ]


def test_backup_failure_aborts_before_lock_or_migration():
    fakes = Fakes(backup_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.BACKUP_FAILED
    assert fakes.calls == ["plan", "backup"]
    assert "migrate" not in fakes.calls


def test_plan_failure_aborts_before_backup():
    fakes = Fakes(plan_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.PLAN_REJECTED
    assert fakes.calls == ["plan"]


def test_lock_contention_aborts_before_migration():
    fakes = Fakes(lock_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.LOCK_TIMEOUT
    assert fakes.calls == ["plan", "backup", "lock"]


def test_migration_failure_never_runs_health_or_cutover():
    fakes = Fakes(migration_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.MIGRATION_FAILED
    assert fakes.calls == ["plan", "backup", "lock", "migrate", "unlock"]


def test_system_health_failure_never_runs_candidate_health_or_cutover():
    fakes = Fakes(system_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.SYSTEM_UNHEALTHY
    assert fakes.calls == ["plan", "backup", "lock", "migrate", "system", "unlock"]


def test_candidate_health_failure_never_allows_cutover():
    fakes = Fakes(candidate_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.CANDIDATE_UNHEALTHY
    assert "cutover" not in fakes.calls
    assert fakes.calls[-1] == "unlock"


def test_cutover_failure_never_allows_switching():
    fakes = Fakes(cutover_ok=False)
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert outcome.failure_code is FailureCode.CUTOVER_NOT_READY
    assert fakes.calls[-2:] == ["cutover", "unlock"]


def test_invalid_configuration_aborts_before_any_external_effect():
    fakes = Fakes()
    outcome = fakes.runner().run_pre_cutover(DeploymentPlan("bad id"))

    assert outcome.failure_code is FailureCode.INVALID_CONFIGURATION
    assert fakes.calls == []
    assert fakes.phases == [Phase.PREFLIGHT, Phase.ABORTED]


def test_no_schema_rollback_is_attempted_after_failure():
    fakes = Fakes(migration_ok=False)
    fakes.runner().run_pre_cutover(DeploymentPlan("deploy-185"))

    assert "rollback" not in fakes.calls
