#!/usr/bin/env bash
# Show workflow steps, write events and wait for answers from the desktop or CLI.
set -u

workdir="${BRIDGE_WORKDIR:-$PWD}"
registry="${BRIDGE_REGISTRY_DIR:-}"
script_dir=
workflow_file="${BRIDGE_WORKFLOW_FILE:-}"
program="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/flow.cjs" || exit
if [[ -z "$registry" ]]; then
  plugin_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)" || exit
  registry="$plugin_root/status/flows"
fi
if [[ "${1:-}" == steps || "${1:-}" == suggest ]]; then
  # flow.cjs reads no steps through a link. The plugin's own folder may well be behind one (a linked
  # ~/.claude, macOS' /tmp and /var), and so may a suggestion: these two are named by their real place.
  script_dir="$(cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)" || exit
  if [[ "$1" == suggest && -n "${2:-}" && "$2" != --* && -d "$(dirname -- "$2")" ]]; then
    set -- "$1" "$(cd -P -- "$(dirname -- "$2")" && pwd -P)/$(basename -- "$2")" "${@:3}"
  fi
fi
if command -v cygpath >/dev/null 2>&1; then
  workdir="$(cygpath -am -- "$workdir")" || exit
  registry="$(cygpath -am -- "$registry")" || exit
  program="$(cygpath -am -- "$program")" || exit
  if [[ -n "$script_dir" ]]; then
    script_dir="$(cygpath -am -- "$script_dir")" || exit
    if [[ -n "$workflow_file" ]]; then
      workflow_file="$(cygpath -am -- "$workflow_file")" || exit
    fi
    # suggest <workflow.json>: the one argument that is a path
    if [[ "$1" == suggest && -n "${2:-}" && "$2" != --* ]]; then set -- "$1" "$(cygpath -am -- "$2")" "${@:3}"; fi
  fi
fi

# Convert only filesystem paths. Git Bash must pass event text and run IDs verbatim.
MSYS2_ARG_CONV_EXCL='*' exec node "$program" "$workdir" "$registry" "$script_dir" "$workflow_file" "$@"
