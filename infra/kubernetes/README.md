# Kubernetes deployment contract

This directory is the Kubernetes deployment-owned integration for the API.
Argo CD owns synchronization of these resources and the Argo Rollouts
controller owns blue/green promotion. The manifests require the Argo Rollouts
CRDs/controller to be installed in the cluster before they can be applied.

## Release sequence

1. Update the immutable image tag in `base/kustomization.yaml` and the matching
   `app.kubernetes.io/version` and `release` pod labels.
2. Argo Rollouts creates the new ReplicaSet and points
   `outcometrik-api-preview` at it. The active `outcometrik-api` Service still
   points at the previous ReplicaSet.
3. The pre-promotion AnalysisRun starts a Kubernetes Job using the same image.
   The Job runs `pre_cutover_migrate`, which verifies the migration plan,
   creates a deployment-identified backup under `/var/backups`, acquires the
   PostgreSQL advisory lock, applies bounded migrations, checks system health,
   and checks the preview Service health.
4. A successful AnalysisRun allows the Rollouts controller to update the active
   Service selector. Any failed gate fails the AnalysisRun and leaves traffic on
   the previous ReplicaSet.

The controller is therefore the cutover caller; no shell parsing of
`CUTOVER_ALLOWED` is needed for the Kubernetes path. The existing
`infra/scripts/guarded-cutover.sh` remains a portable contract test/local
adapter, not the production Kubernetes switch.

## Required cluster-owned inputs

The namespace must contain a Secret named `outcometrik-runtime`, populated by
the cluster secret manager (for example External Secrets). It must provide the
Django/database and Celery settings consumed by the image, including both the
`DATABASE_URL` settings contract and the `POSTGRES_DB`, `POSTGRES_HOST`,
`POSTGRES_PASSWORD`, `POSTGRES_PORT`, and `POSTGRES_USER` values required by
`backup-db.sh`.

The `outcometrik-db-backups` PVC must use encrypted, retained storage approved
by the cluster owner. A default storage class is not a production backup
policy. Prefer the institution's managed PostgreSQL snapshot/PITR adapter when
one is available; the current repository adapter records a `pg_dump` identity
and checksum on that PVC.

## Validation and rollback

Render locally with `kubectl kustomize infra/kubernetes/base` and validate the
rendered resources against the cluster's pinned Kubernetes and Argo Rollouts
schemas. Do not apply these resources from a developer workstation; Argo CD is
the deployment owner.

Application rollback is a Rollout rollback or a Git revert to the previous
image. Database rollback is forward-only: never reverse migrations
automatically. Only additive/expand-and-contract migrations are compatible
with reverting the application image. Keep the Docker image's `safe_migrate`
startup command until this Job has been installed, exercised, and accepted by
the cluster owner; the Rollout explicitly runs Gunicorn after that gate is
operational.
