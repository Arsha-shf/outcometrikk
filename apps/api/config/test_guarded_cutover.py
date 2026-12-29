from __future__ import annotations

import subprocess
from pathlib import Path

SCRIPT = Path(__file__).parents[3] / "infra/scripts/guarded-cutover.sh"


def run_guard(status: str, deployment_id: str = "deploy-185") -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [str(SCRIPT), "--deployment-id", deployment_id, "--", "printf", "cutover-called"],
        input=status,
        capture_output=True,
        text=True,
        check=False,
    )


def test_guarded_cutover_consumes_matching_authorization():
    result = run_guard("CUTOVER_ALLOWED=true deployment=deploy-185\n")

    assert result.returncode == 0
    assert result.stdout == "cutover-called"


def test_guarded_cutover_rejects_missing_authorization():
    result = run_guard("CUTOVER_ALLOWED=false deployment=deploy-185\n")

    assert result.returncode == 1
    assert result.stdout == ""
    assert "authorization was not granted" in result.stderr


def test_guarded_cutover_rejects_authorization_for_another_deployment():
    result = run_guard("CUTOVER_ALLOWED=true deployment=deploy-184\n")

    assert result.returncode == 1
    assert result.stdout == ""
