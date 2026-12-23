#!/usr/bin/env bash
# The models Codex and Gemini offer right now, newest marked (models.mjs).
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null || { echo "models.sh needs Node.js" >&2; exit 2; }
if command -v cygpath >/dev/null 2>&1; then exec node "$(cygpath -m "$here/models.mjs")" "$@"; fi
exec node "$here/models.mjs" "$@"
