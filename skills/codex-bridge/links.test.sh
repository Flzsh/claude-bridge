#!/usr/bin/env bash
# The scripts reached through a link: a linked ~/.claude, macOS' /tmp and /var, a project folder that is a link.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(cd "$(mktemp -d)" && pwd -P)"
# the links first, by themselves: what they lead to is not theirs to remove
trap 'for one in linked project; do rmdir "$temp/$one" 2>/dev/null || rm -f "$temp/$one"; done; rm -rf "${temp:?}"' EXIT
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -am "$1"; else printf '%s\n' "$1"; fi; }
mkdir -p "$temp/real/skills" "$temp/real project" && cp -r "$here" "$temp/real/skills/codex-bridge"
node -e 'const fs = require("fs"); for (let i = 1; i < process.argv.length; i += 2) fs.symlinkSync(process.argv[i], process.argv[i + 1], "junction")' \
  "$(native "$temp/real")" "$(native "$temp/linked")" "$(native "$temp/real project")" "$(native "$temp/project")" || { echo "SKIP: links are not allowed here"; exit 0; }
b="$temp/linked/skills/codex-bridge"
failures=0
check() { # name, expected, actual
  if [[ "$3" == $2 ]]; then echo "ok - $1"; else echo "not ok - $1"; echo "  expected: $2"; echo "  got:      $3"; failures=$((failures + 1)); fi
}
unset BRIDGE_WORKFLOW_FILE BRIDGE_REGISTRY_DIR BRIDGE_FLOW_ID
export BRIDGE_WORKDIR="$temp/project"
check 'the steps are read' '0 ask | *' "$(bash "$b/flow.sh" steps small 2>&1)"
echo '{"v":1,"sizes":{"small":[{"kind":"ask","label":"Ask","who":["you"]},{"kind":"build","label":"Make it","who":["claude"]},{"kind":"ship","label":"Look","who":["claude","you"]}]}}' > "$temp/real project/idea.json"
check 'a suggestion is taken' 'SUGGESTED=yes' "$(bash "$b/flow.sh" suggest "$temp/project/idea.json" 2>&1)"
check 'a workflow starts in a linked project' 'FLOW=f*' "$(bash "$b/flow.sh" start 'a thing' --size small 2>&1)"
echo 'x' > "$temp/task.md"
check 'the conductor runs, and looks at what it is given' 'lead: --size must be *' "$(bash "$b/lead.sh" "$temp/project" "$temp/task.md" --size none 2>&1)"
check 'a folder that is not there is said' 'lead: folder not found: *' "$(bash "$b/lead.sh" "$temp/nowhere" "$temp/task.md" 2>&1)"
[ "$failures" = 0 ] && echo "links tests passed" || { echo "$failures failed"; exit 1; }
