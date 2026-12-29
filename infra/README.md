# Infrastructure

Local Docker Compose definitions and infrastructure automation. Database-specific setup is in `db`.

## Kubernetes deployment owner

The Kubernetes deployment integration lives in `infra/kubernetes/base`. Argo CD
owns synchronization, and the Argo Rollouts controller owns the blue/green
cutover. The new ReplicaSet is exposed through `outcometrik-api-preview` while
the active `outcometrik-api` Service remains on the current version.

Argo Rollouts runs the existing `pre_cutover_migrate` command as a
pre-promotion Analysis Job. The Job performs plan, backup, advisory-lock,
bounded migration, system-health, and preview-health gates. Only a successful
AnalysisRun lets the controller switch the active Service selector. Failed
gates leave the current version serving traffic.

The cluster must provide Argo Rollouts, the `outcometrik-runtime` secret through
the cluster secret manager, and encrypted retained storage for the
`outcometrik-db-backups` PVC. See [`infra/kubernetes/README.md`](kubernetes/README.md)
for the release, backup, and rollback contract.

## API deployment inventory

The Kubernetes deployment owner is Argo CD, with Argo Rollouts owning the
`outcometrik-api` blue/green Service selector switch. GitHub Actions remains the
artifact builder and publishes immutable commit-tagged API images to GHCR. The
GitOps release updates the pinned image tag in `infra/kubernetes/base` and Argo
CD reconciles that commit into the cluster.

`infra/render.yaml` and the Render deploy step in `.github/workflows/api.cd.yml`
are the legacy single-service deployment path. Render has no second candidate
service or traffic-switch API, so it cannot satisfy this guarded blue/green
contract. It must not be treated as the owner once the Kubernetes application
is promoted.

## Guarded migration contract seam

`python manage.py pre_cutover_migrate` is the state-machine owner for the
pre-cutover sequence. It verifies the migration plan, creates and verifies a
backup identified by the deployment ID, acquires the PostgreSQL advisory lock,
applies forward-only migrations with bounded lock and statement timeouts, runs
system and candidate health checks, and fails closed on every rejected gate.
The command prints this machine-readable authorization only after every gate
passes:

```text
CUTOVER_ALLOWED=true deployment=<deployment-id>
```

`infra/scripts/guarded-cutover.sh` remains a tested local/portable contract
adapter. A non-Kubernetes caller can pipe the complete command output into that
script and place the traffic-switch command after `--`; it consumes the exact
authorization and refuses to invoke the command for missing, false, or
different-deployment authorization. For Kubernetes, the Rollouts AnalysisRun
consumes the command's exit status directly and the Rollouts controller owns
the Service selector switch.

```sh
set -o pipefail

python manage.py pre_cutover_migrate \
  --deployment-id "$DEPLOYMENT_ID" \
  --candidate-url "$CANDIDATE_URL" \
  | infra/scripts/guarded-cutover.sh \
      --deployment-id "$DEPLOYMENT_ID" -- ./switch-traffic "$CANDIDATE_URL"
```

The Kubernetes replacement uses the preview Service as the candidate URL and a
retained backup PVC as the current backup artifact store. The cluster owner must
replace that PVC with the approved encrypted snapshot/PITR adapter when one is
available. The existing container entrypoint keeps `safe_migrate` for legacy
and local paths; it must remain until the Kubernetes Job has been installed,
exercised, and accepted.

Schema rollback is forward-only: failed or completed migrations are not
automatically reversed. Deployments must use a compatible forward fix and a
verified backup restore runbook when recovery is necessary. The guard blocks
traffic switching on plan, backup, lock, timeout, migration, system health,
candidate health, or authorization failure.
