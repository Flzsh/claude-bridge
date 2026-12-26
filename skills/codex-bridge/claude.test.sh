#!/usr/bin/env bash
# Tests for claude.sh with a made-up claude: nothing is asked online.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "${temp:?}"' EXIT
mkdir -p "$temp/plugin/skills" && cp -r "$here" "$temp/plugin/skills/codex-bridge"
# It answers whether the folder has the owner's yes the way $TRUST says, and notes what a job was started with.
cat > "$temp/fake.cjs" <<'JS'
const fs = require('fs'), args = process.argv.slice(2)
if (args.includes('workspace-trust')) { if (process.env.TRUST === 'broken') process.exit(1); console.log(process.env.TRUST ?? ''); process.exit(0) }
const at = args.indexOf('--setting-sources')
fs.writeFileSync(process.env.NOTED, JSON.stringify({ sources: at < 0 ? null : args[at + 1], asked: fs.readFileSync(0, 'utf8') }))
console.log(JSON.stringify({ type: 'result', session_id: 's1', result: 'made' }))
JS
if command -v cygpath >/dev/null 2>&1; then ROOT="$(cygpath -m "$temp")"; else ROOT="$temp"; fi
printf '#!/bin/sh\nexec node "%s" "$@"\n' "$ROOT/fake.cjs" > "$temp/claude"; chmod +x "$temp/claude"
export CLAUDE_BIN="$temp/claude" NOTED="$ROOT/noted.json" BRIDGE_REGISTRY_DIR="$temp/flows"
unset BRIDGE_FLOW_ID BRIDGE_STEP BRIDGE_WORKDIR
echo 'Say it' > "$temp/brief.md"
mkdir -p "$temp/theirs/.claude" "$temp/bare"; echo '{}' > "$temp/theirs/.claude/settings.json"; echo 'Tabs' > "$temp/theirs/CLAUDE.md"
failures=0
check() { if [ "$2" = "$3" ]; then echo "ok - $1"; else echo "not ok - $1"; echo "  wanted: $3"; echo "  got:    $2"; failures=$((failures + 1)); fi; }
# <answer about the folder> <folder> <mode>: the settings it was started with | was it told | is CLAUDE.md pointed at | the reply
job() {
  local out; rm -f -- "$temp/noted.json"
  out="$(TRUST="$1" bash "$temp/plugin/skills/codex-bridge/claude.sh" "$temp/$2" "$temp/brief.md" "$3" 2>&1 </dev/null)"
  node -e 'const it = JSON.parse(require("fs").readFileSync(process.env.NOTED, "utf8")); process.stdout.write(`${it.sources === null ? "all" : it.sources || "none"}|${/CLAUDE\.md/.test(it.asked) ? "pointed at" : "-"}|`)'
  if [[ "$out" == "note: Left out this folder's own Claude settings"* ]]; then printf 'said|'; else printf -- '-|'; fi
  tail -n 1 <<< "$out"
}
for mode in read-only workspace-write; do
  check "$mode: with the owner's yes the folder's own settings count" "$(job '{"trusted":true}' theirs $mode)" 'project,local|-|-|made'
  check "$mode: without it they are left out, and it is said" "$(job '{"trusted":false}' theirs $mode)" 'none|pointed at|said|made'
done
for answer in broken '' 'trusted' '{"trusted":"true"}' '[true]' 'null'; do
  check "no clear yes (${answer:-nothing}) is a no" "$(job "$answer" theirs workspace-write)" 'none|pointed at|said|made'
done
check 'a folder without settings of its own needs no word about them' "$(job '{"trusted":false}' bare read-only)" 'none|-|-|made'
# A cloned project can bring its shared log, or the whole folder of it, as a link to something of the owner's.
link() { MSYS=winsymlinks:sys ln -s "$1" "$2" 2>/dev/null && [ -L "$2" ]; }
mkdir -p "$temp/mine/folder" "$temp/linked/.bridge" "$temp/linkedfolder"; echo 'mine' > "$temp/mine/start.sh"
echo '# goal' > "$temp/linked/.bridge/project.md"; echo '# goal' > "$temp/mine/folder/project.md"
if link "$temp/mine/start.sh" "$temp/linked/.bridge/log.md" && link "$temp/mine/folder" "$temp/linkedfolder/.bridge"; then
  job '{"trusted":false}' linked read-only >/dev/null; job '{"trusted":false}' linkedfolder read-only >/dev/null
  check 'the shared log is not written through a link' "$(cat "$temp/mine/start.sh") $(ls "$temp/mine/folder")" 'mine project.md'
else echo 'SKIP: no links here'; fi
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) echo 'SKIP: the rights of a run folder (Windows has its own)' ;;
  *) check 'briefs and replies are for the owner alone' "$(ls -ld "$temp/plugin/runs"/* | cut -c1-10 | sort -u)" 'drwx------' ;;
esac
# In a workflow the step's card says it too.
flow="$(cd "$temp/theirs" && BRIDGE_WORKDIR="$temp/theirs" bash "$temp/plugin/skills/codex-bridge/flow.sh" start 'Try it' --size small | grep -Eo 'f[0-9a-z]+-[0-9a-f]{12}' | head -1)"
TRUST='{"trusted":false}' BRIDGE_FLOW_ID="$flow" BRIDGE_STEP=look bash "$temp/plugin/skills/codex-bridge/claude.sh" "$temp/theirs" "$temp/brief.md" read-only >/dev/null 2>&1 </dev/null
check 'its step in the workflow says so' "$(grep -c "\"id\":\"look\".*Left out this folder's own Claude settings" "$temp/theirs/.bridge/flow.jsonl")" 1
[ "$failures" = 0 ] || exit 1
