#!/usr/bin/env bash
# Consume the pre-cutover authorization contract before invoking a cutover.
#
# The caller must pipe the complete stdout of pre_cutover_migrate into this
# script.  No cutover command is started unless the command emitted the exact
# authorization for the requested deployment identity.

set -euo pipefail

usage() {
  echo "Usage: guarded-cutover.sh --deployment-id ID -- COMMAND [ARG ...]" >&2
}

if [[ $# -lt 4 || "$1" != "--deployment-id" || "$3" != "--" ]]; then
  usage
  exit 2
fi

DEPLOYMENT_ID="$2"
shift 3

if [[ -z "${DEPLOYMENT_ID}" || "$#" -eq 0 ]]; then
  usage
  exit 2
fi

EXPECTED="CUTOVER_ALLOWED=true deployment=${DEPLOYMENT_ID}"
AUTHORIZATION="$(cat)"

if ! grep -Fqx "${EXPECTED}" <<<"${AUTHORIZATION}"; then
  echo "ERROR: cutover authorization was not granted for the requested deployment." >&2
  exit 1
fi

exec "$@"
