#!/usr/bin/env bash
# The Codex accounts Bridge can run jobs on, and what each is for (accounts.mjs).
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null || { echo "accounts.sh needs Node.js" >&2; exit 2; }
if command -v cygpath >/dev/null 2>&1; then exec node "$(cygpath -m "$here/accounts.mjs")" "$@"; fi
exec node "$here/accounts.mjs" "$@"
