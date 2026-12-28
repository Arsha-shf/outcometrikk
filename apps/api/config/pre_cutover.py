"""Serialized, fail-closed production migration orchestration.

The runner owns phase ordering and safety invariants.  Database, backup, and
health-check implementations are deliberately ports so the sequencing can be
tested without a production database or deployment credentials.
"""

from __future__ import annotations

import hashlib
import logging
import re
import time
from dataclasses import asdict, dataclass, field
from enum import StrEnum
from typing import Protocol
from uuid import UUID, uuid4

logger = logging.getLogger(__name__)

_SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$")


class Phase(StrEnum):
    PREFLIGHT = "preflight"
    PLAN_VERIFIED = "plan_verified"
    BACKUP_VERIFIED = "backup_verified"
    LOCK_ACQUIRED = "lock_acquired"
    MIGRATED = "migrated"
    SYSTEM_HEALTHY = "system_healthy"
    CANDIDATE_HEALTHY = "candidate_healthy"
    CUTOVER_READY = "cutover_ready"
    ABORTED = "aborted"


class FailureCode(StrEnum):
    INVALID_CONFIGURATION = "invalid_configuration"
    PLAN_REJECTED = "migration_plan_rejected"
    BACKUP_FAILED = "backup_failed"
    LOCK_TIMEOUT = "lock_timeout"
    LOCK_LOST = "lock_lost"
    MIGRATION_FAILED = "migration_failed"
    SYSTEM_UNHEALTHY = "system_unhealthy"
    CANDIDATE_UNHEALTHY = "candidate_unhealthy"
    CUTOVER_NOT_READY = "cutover_not_ready"


class RunnerFailure(RuntimeError):
    """Safe, stable failure presented to an operator."""

    def __init__(self, code: FailureCode, phase: Phase):
        self.code = code
        self.phase = phase
        super().__init__(f"pre-cutover migration aborted: {code.value}")


@dataclass(frozen=True, slots=True)
class RunnerPolicy:
    lock_wait_seconds: float = 30.0
    lock_timeout: str = "5s"
    statement_timeout: str = "15min"

    def validate(self) -> None:
        if self.lock_wait_seconds <= 0:
            raise ValueError("lock_wait_seconds must be positive")
        for name, value in (
            ("lock_timeout", self.lock_timeout),
            ("statement_timeout", self.statement_timeout),
        ):
            if not re.fullmatch(r"[1-9][0-9]*(ms|s|min)", value):
                raise ValueError(f"{name} must be a positive duration")


@dataclass(frozen=True, slots=True)
class DeploymentPlan:
    deployment_id: str
    migration_target: str = "default"
    candidate_url: str = ""
    lock_namespace: str = "outcometrik:production:migrations"
    correlation_id: str = field(default_factory=lambda: uuid4().hex)

    def validate(self) -> None:
        for name, value in (
            ("deployment_id", self.deployment_id),
            ("migration_target", self.migration_target),
            ("lock_namespace", self.lock_namespace),
        ):
            if not _SAFE_ID.fullmatch(value):
                raise ValueError(f"invalid {name}")
        if self.candidate_url and not self.candidate_url.startswith(("http://", "https://")):
            raise ValueError("candidate_url must use HTTP(S)")
        try:
            UUID(self.correlation_id)
        except ValueError:
            # Hex correlation IDs are intentionally accepted for lightweight CLI use.
            if not re.fullmatch(r"[0-9a-f]{32}", self.correlation_id):
                raise ValueError("invalid correlation_id") from None

    @property
    def lock_key(self) -> int:
        digest = hashlib.sha256(f"{self.lock_namespace}:{self.migration_target}".encode()).digest()
        return int.from_bytes(digest[:8], "big", signed=True)


@dataclass(frozen=True, slots=True)
class GateResult:
    ok: bool
    detail: str = ""


@dataclass(frozen=True, slots=True)
class PhaseEvidence:
    deployment_id: str
    migration_target: str
    phase: Phase
    outcome: str
    duration_ms: int
    timeout_policy: str
    lock_identity: str
    correlation_id: str


@dataclass(frozen=True, slots=True)
class PreCutoverOutcome:
    deployment_id: str
    phase: Phase
    cutover_allowed: bool
    failure_code: FailureCode | None = None


class MigrationPlanInspector(Protocol):
    def inspect(self, plan: DeploymentPlan) -> GateResult: ...


class BackupVerifier(Protocol):
    def verify(self, plan: DeploymentPlan) -> GateResult: ...


class DeploymentLock(Protocol):
    def acquire(self, key: int, timeout_seconds: float) -> bool: ...

    def release(self, key: int) -> None: ...


class MigrationExecutor(Protocol):
    def apply(self, plan: DeploymentPlan, policy: RunnerPolicy) -> GateResult: ...


class HealthChecker(Protocol):
    def check(self, plan: DeploymentPlan) -> GateResult: ...


class CutoverGate(Protocol):
    def allow(self, plan: DeploymentPlan) -> GateResult: ...


class EvidenceRecorder(Protocol):
    def record(self, evidence: PhaseEvidence) -> None: ...


class PreCutoverRunner:
    """Single owner of the production migration safety state machine."""

    def __init__(
        self,
        *,
        plan_inspector: MigrationPlanInspector,
        backup_verifier: BackupVerifier,
        deployment_lock: DeploymentLock,
        migration_executor: MigrationExecutor,
        system_health: HealthChecker,
        candidate_health: HealthChecker,
        cutover_gate: CutoverGate,
        evidence: EvidenceRecorder,
        policy: RunnerPolicy | None = None,
    ) -> None:
        self.plan_inspector = plan_inspector
        self.backup_verifier = backup_verifier
        self.deployment_lock = deployment_lock
        self.migration_executor = migration_executor
        self.system_health = system_health
        self.candidate_health = candidate_health
        self.cutover_gate = cutover_gate
        self.evidence = evidence
        self.policy = policy or RunnerPolicy()

    def run_pre_cutover(self, plan: DeploymentPlan) -> PreCutoverOutcome:
        try:
            plan.validate()
            self.policy.validate()
        except (ValueError, TypeError):
            self._record(plan, Phase.PREFLIGHT, "failed", 0)
            return self._abort(plan, FailureCode.INVALID_CONFIGURATION)

        self._record(plan, Phase.PREFLIGHT, "succeeded", 0)
        if not self._gate(
            plan, Phase.PLAN_VERIFIED, FailureCode.PLAN_REJECTED, self.plan_inspector.inspect
        ):
            return self._last_abort
        if not self._gate(
            plan, Phase.BACKUP_VERIFIED, FailureCode.BACKUP_FAILED, self.backup_verifier.verify
        ):
            return self._last_abort

        started = time.monotonic()
        try:
            acquired = self.deployment_lock.acquire(plan.lock_key, self.policy.lock_wait_seconds)
        except Exception:  # noqa: BLE001 - lock acquisition fails closed
            acquired = False
        self._record(plan, Phase.LOCK_ACQUIRED, "succeeded" if acquired else "failed", started)
        if not acquired:
            return self._abort(plan, FailureCode.LOCK_TIMEOUT)

        try:
            if not self._gate(
                plan,
                Phase.MIGRATED,
                FailureCode.MIGRATION_FAILED,
                lambda current: self.migration_executor.apply(current, self.policy),
            ):
                return self._last_abort
            if not self._gate(
                plan,
                Phase.SYSTEM_HEALTHY,
                FailureCode.SYSTEM_UNHEALTHY,
                self.system_health.check,
            ):
                return self._last_abort
            if not self._gate(
                plan,
                Phase.CANDIDATE_HEALTHY,
                FailureCode.CANDIDATE_UNHEALTHY,
                self.candidate_health.check,
            ):
                return self._last_abort
            if not self._gate(
                plan, Phase.CUTOVER_READY, FailureCode.CUTOVER_NOT_READY, self.cutover_gate.allow
            ):
                return self._last_abort
            return PreCutoverOutcome(plan.deployment_id, Phase.CUTOVER_READY, True)
        finally:
            try:
                self.deployment_lock.release(plan.lock_key)
            except Exception:  # noqa: BLE001 - cleanup cannot expose raw DB errors
                logger.warning("production_migration_lock_release_failed")

    def _gate(self, plan, phase, failure, operation) -> bool:
        started = time.monotonic()
        try:
            result = operation(plan)
        except Exception:  # noqa: BLE001 - every external gate fails closed
            result = GateResult(False)
        self._record(plan, phase, "succeeded" if result.ok else "failed", started)
        if result.ok:
            return True
        self._last_abort = self._abort(plan, failure)
        return False

    def _abort(self, plan: DeploymentPlan, code: FailureCode) -> PreCutoverOutcome:
        self._record(plan, Phase.ABORTED, code.value, 0)
        return PreCutoverOutcome(plan.deployment_id, Phase.ABORTED, False, code)

    def _record(self, plan: DeploymentPlan, phase: Phase, outcome: str, started) -> None:
        duration = 0 if not started else int((time.monotonic() - started) * 1000)
        evidence = PhaseEvidence(
            deployment_id=plan.deployment_id,
            migration_target=plan.migration_target,
            phase=phase,
            outcome=outcome,
            duration_ms=duration,
            timeout_policy=f"lock={self.policy.lock_wait_seconds}s;ddl={self.policy.lock_timeout}/{self.policy.statement_timeout}",
            lock_identity=f"{plan.lock_namespace}:{plan.migration_target}",
            correlation_id=plan.correlation_id,
        )
        self.evidence.record(evidence)
        logger.info("production_migration_phase", extra={"phase_evidence": asdict(evidence)})


class LoggingEvidenceRecorder:
    """Default recorder; diagnostics stay in structured logs, not operator errors."""

    def record(self, evidence: PhaseEvidence) -> None:
        logger.info("production_migration_evidence", extra={"phase_evidence": asdict(evidence)})
