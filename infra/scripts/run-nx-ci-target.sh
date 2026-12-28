#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:?usage: run-nx-ci-target.sh <target> <parallelism>}"
PARALLEL="${2:?usage: run-nx-ci-target.sh <target> <parallelism>}"
BASE="${NX_BASE:-}"
HEAD="${NX_HEAD:-HEAD}"

if [[ -z "$BASE" ]] || ! git cat-file -e "${BASE}^{commit}" 2>/dev/null; then
  echo "Nx comparison base is unavailable; running all $TARGET targets."
  pnpm nx run-many -t "$TARGET" --parallel="$PARALLEL"
  exit
fi

if git diff --name-only "$BASE" "$HEAD" | rg -q '^(\.github/|nx\.json$|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig\.base\.json$|infra/|apps/[^/]+/project\.json$|libs/.+/project\.json$)'; then
  echo "CI, workspace, infrastructure, or Nx project configuration changed; running all $TARGET targets."
  pnpm nx run-many -t "$TARGET" --parallel="$PARALLEL"
  exit
fi

echo "Running $TARGET for projects affected between $BASE and $HEAD."
pnpm nx affected -t "$TARGET" --base="$BASE" --head="$HEAD" --parallel="$PARALLEL"
