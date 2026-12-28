#!/usr/bin/env bash
set -euo pipefail

BASE="${NX_BASE:-}"
HEAD="${NX_HEAD:-HEAD}"
PROJECTS="web,ui-api,ui-core,ui-access,ui-academic,ui-reports,ui-system"

if [[ -z "$BASE" ]] || ! git cat-file -e "${BASE}^{commit}" 2>/dev/null; then
  echo "Nx comparison base is unavailable; running all frontend coverage targets."
  pnpm nx run-many -t test --projects="$PROJECTS" --parallel=3 --skip-nx-cache -- --coverage
  exit
fi

if git diff --name-only "$BASE" "$HEAD" | rg -q '^(\.github/|nx\.json$|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig\.base\.json$|infra/|apps/[^/]+/project\.json$|libs/.+/project\.json$)'; then
  echo "CI, workspace, infrastructure, or Nx project configuration changed; running all frontend coverage targets."
  pnpm nx run-many -t test --projects="$PROJECTS" --parallel=3 --skip-nx-cache -- --coverage
  exit
fi

echo "Running coverage for affected frontend projects between $BASE and $HEAD."
AFFECTED_PROJECTS="$(pnpm nx show projects --affected --projects="$PROJECTS" --base="$BASE" --head="$HEAD")"
if [[ -z "$AFFECTED_PROJECTS" ]]; then
  echo "No frontend projects are affected; skipping frontend coverage."
  exit 0
fi

pnpm nx run-many -t test --projects="$AFFECTED_PROJECTS" --parallel=3 --skip-nx-cache -- --coverage
