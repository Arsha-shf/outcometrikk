#!/usr/bin/env sh
set -eu

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
dry_run=false

if [ "$#" -gt 1 ]; then
  echo "Usage: $0 [--dry-run]" >&2
  exit 2
fi

if [ "$#" -eq 1 ]; then
  if [ "$1" = "--dry-run" ]; then
    dry_run=true
  else
    echo "Usage: $0 [--dry-run]" >&2
    exit 2
  fi
fi

for tool in pnpm uv; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Required command not found: $tool" >&2
    exit 1
  fi
done

run() {
  if [ "$dry_run" = true ]; then
    printf '+ '
    printf '%s ' "$@"
    printf '\n'
  else
    "$@"
  fi
}

echo "Updating JavaScript dependencies within their declared version ranges..."
run pnpm --dir "$repo_root" update --recursive --include-workspace-root

for project in apps/api libs/modules/calc; do
  echo "Upgrading Python lockfile: $project/uv.lock"
  if [ "$dry_run" = true ]; then
    printf '+ (cd %s && uv lock --upgrade)\n' "$repo_root/$project"
  else
    (cd "$repo_root/$project" && uv lock --upgrade)
  fi
done

cat <<'EOF'

Local package manifests and lockfiles are updated. Docker image tags and GitHub
Actions versions are maintained by Dependabot and arrive as PRs; they are not
updated by pnpm or uv. This script respects the version ranges in package.json
and pyproject.toml; major upgrades need an intentional range change and review.
EOF
