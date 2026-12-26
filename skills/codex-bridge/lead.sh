#!/usr/bin/env bash
# Run one workflow from start to finish with any of the three as the main AI, no chat needed: the
# main one sizes the task, plans, merges, shares out the build and checks; the others help through
# their own command lines. Every step shows in Bridge, and the reviews wait for the owner there.
# Usage: lead.sh <workdir> <task-file> [--lead claude|codex|gemini] [--size small|medium|large]
# Without --lead: the main AI picked in Bridge (workflow.json). It never commits, pushes or publishes.
#        lead.sh --who     prints HERE=<those that can work on this computer without a chat>
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
command -v node >/dev/null 2>&1 || { echo "node not found. Install Node.js" >&2; exit 2; }
SHELL_PATH="$BASH"
WHO=""; [ "${1:-}" = "--who" ] && WHO=1
[ -n "$WHO" ] || [ $# -ge 2 ] || { sed -n '2,8p' "$0" | sed 's/^# *//' >&2; exit 2; }
if [ -n "$WHO" ]; then WORKDIR="$PWD"; TASK="$PWD"; else WORKDIR="$1"; TASK="$2"; shift 2; fi
if command -v cygpath >/dev/null 2>&1; then
  WORKDIR="$(cygpath -am -- "$WORKDIR")"; TASK="$(cygpath -am -- "$TASK")"; HERE="$(cygpath -am -- "$HERE")"; SHELL_PATH="$(cygpath -am -- "$SHELL_PATH")"
  case "$SHELL_PATH" in *.exe) ;; *) SHELL_PATH="$SHELL_PATH.exe" ;; esac
fi
export BRIDGE_SHELL="$SHELL_PATH"
[ -z "$WHO" ] || exec node "$HERE/lead.mjs" --who
exec node "$HERE/lead.mjs" "$WORKDIR" "$TASK" "$@"
