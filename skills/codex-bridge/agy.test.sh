#!/usr/bin/env bash
# Tests for agy.sh and agyrun.mjs with a made-up agy: nothing is asked online.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "${temp:?}"' EXIT
mkdir -p "$temp/plugin/skills" "$temp/work" && cp -r "$here" "$temp/plugin/skills/codex-bridge"
cat > "$temp/fake.cjs" <<'JS'
const fs = require('fs'), args = process.argv.slice(2), dir = process.env.FAKE, mode = process.env.MODE
const calls = dir + '/calls-' + mode + '.txt'
fs.appendFileSync(calls, (args.includes('--conversation') ? 'same' : 'new') + '\n')
const rules = args.includes('--settings') ? JSON.parse(args[args.indexOf('--settings') + 1]) : {}
fs.appendFileSync(dir + '/rules.txt', [rules.agentMode === '' && !args.includes('--mode') ? 'asks' : 'auto', ...(rules.permissions?.deny ?? [])].join(' ') + '\n')
const n = fs.readFileSync(calls, 'utf8').trim().split('\n').length
const say = one => console.log(JSON.stringify(one))
const tool = (state, name, parameters) => say({ event: 'step_update', step_update: { state, step_type: 'tool', tool_name: name, tool_info: { name, parameters } } })
const end = (response, more = {}) => say({ event: 'result', result: { conversation_id: 'c1', status: 'SUCCESS', response, ...more } })
if (mode === 'closed' && n < 5) { setInterval(() => {}, 1000); return }
say({ event: 'init', conversation_id: 'c1', init: {} })
if (mode === 'never' || (mode === 'once' && n === 1)) setInterval(() => {}, 1000)
else if (mode === 'middle' && n === 1) { tool('ACTIVE', 'read_file', { Path: 'C:/x/a.js' }); setInterval(() => {}, 1000) }
else if (mode === 'denied' && n === 1) { tool('ERROR', 'run_command', { CommandLine: 'ls' }); end('', { denied_actions: [{ action: 'command' }] }) }
else if (mode === 'broken') { console.error('not signed in'); process.exitCode = 3 }
else { tool('ACTIVE', 'read_file', { Path: 'C:/x/a.js' }); tool('DONE', 'read_file', { Path: 'C:/x/a.js' }); end('answer ' + n) }
JS
if command -v cygpath >/dev/null 2>&1; then FAKE="$(cygpath -m "$temp")"; else FAKE="$temp"; fi
printf '#!/bin/sh\nexec node "%s" "$@"\n' "$FAKE/fake.cjs" > "$temp/agy"; chmod +x "$temp/agy"; AGY_BIN="$temp/agy"
export AGY_BIN FAKE BRIDGE_FLOW=off
echo 'Say it' > "$temp/brief.md"
# How long silence may last, in minutes: on a busy computer the made-up agy itself takes seconds to start.
limit() { case $1 in never) echo 0.04 ;; once | middle | closed) echo 0.08 ;; *) echo 0.8 ;; esac; }
run() { MODE="$1" BRIDGE_AGY_WAIT="$(limit "$1")" bash "$temp/plugin/skills/codex-bridge/agy.sh" "$temp/work" "$temp/brief.md" > "$temp/out-$1.txt" 2>&1 </dev/null; echo "$?" > "$temp/code-$1.txt"; }
for mode in fine once middle never closed denied broken; do run "$mode" & sleep 0.2; done; wait
failures=0
check() { # name, mode, exit code, calls, last line holds
  local got; got="$(cat "$temp/code-$2.txt") $(tr '\n' ' ' < "$temp/calls-$2.txt")"
  if [[ "$got" == "$3 $4 " ]] && tail -n 1 "$temp/out-$2.txt" | grep -q "$5"; then echo "ok - $1"; else echo "not ok - $1"; echo "  got: $got"; tail -n 4 "$temp/out-$2.txt"; failures=$((failures + 1)); fi
}
check 'an answer comes through' fine 0 'new' '^answer 1$'
check 'one that goes silent at the start is started again' once 0 'new new' '^answer 2$'
check 'one that goes silent in the middle is started again' middle 0 'new new' '^answer 2$'
check 'after three silent tries it says so' never 1 'new new new' 'did not answer'
check 'one that does not even open is tried more often' closed 0 'new new new new new' '^answer 5$'
check 'refused a command, it is told so and goes on in the same conversation' denied 0 'new same' '^answer 2$'
check 'any other end is reported, not tried again' broken 3 'new' 'not signed in'
# the title is cut between two letters, never through one; all three scripts cut it the same way
printf 'ab%s\n' '把测验页面做得更短一些并且让每个人都能在手机上舒服地使用它谢谢大家' > "$temp/letters.md"
MODE=letters BRIDGE_AGY_WAIT=0.8 bash "$temp/plugin/skills/codex-bridge/agy.sh" "$temp/work" "$temp/letters.md" >/dev/null 2>&1 </dev/null
if node -e '
const { readdirSync, readFileSync } = require("fs"), runs = process.argv[1]
const titles = readdirSync(runs).map(one => JSON.parse(readFileSync(`${runs}/${one}/status.json`, "utf8")).title).filter(one => one.startsWith("ab"))
if (titles.length !== 1 || titles[0].length < 25 || titles[0].includes("\uFFFD")) { console.log(titles); process.exit(1) }' "$FAKE/plugin/runs" \
  && [ "$(grep -h '^TITLE=' "$here/agy.sh" "$here/claude.sh" "$here/pyr.sh" | sort -u | wc -l)" -eq 1 ]
then echo 'ok - a long title in Chinese ends with a whole letter'; else echo 'not ok - a long title in Chinese ends with a whole letter'; failures=$((failures + 1)); fi
if [ "$(sort -u "$temp/rules.txt")" = 'asks write_file(*) edit_file(*) command(*)' ]; then echo 'ok - no start of it may change files or run commands'; else echo 'not ok - no start of it may change files or run commands'; failures=$((failures + 1)); fi
# what the owner forbids stays forbidden; rules nobody can read start nothing
saved="$temp/.gemini/antigravity-cli/settings.json"; mkdir -p "${saved%/*}"; : > "$temp/rules.txt"
run_with() { printf %s "$1" > "$saved"; HOME="$temp" USERPROFILE="$FAKE" MODE=own bash "$temp/plugin/skills/codex-bridge/agy.sh" "${2:-$temp/work}" "$temp/brief.md" >/dev/null 2>&1 </dev/null; }
run_with '{"permissions":{"allow":["read_file(D:/notes)"],"deny":["read_file(*.key)","command(*)"]}}'; first=$?
run_with '{"permissions":'; second=$?
if [ "$first$second" = 02 ] && [ "$(cat "$temp/rules.txt")" = 'asks read_file(*.key) command(*) write_file(*) edit_file(*)' ]
then echo "ok - the owner's own rules stay"; else echo "not ok - the owner's own rules stay ($first $second)"; cat "$temp/rules.txt"; failures=$((failures + 1)); fi
# a folder with hooks, tool servers or plugins of its own waits for the owner's yes in Antigravity; its notes and skills do not matter
folder="$FAKE/work"; mkdir -p "$temp/work/.agents/skills/x" "$temp/work/.agents/plugins"; : > "$temp/rules.txt"
run_with '{}'; notes=$?
echo '{}' > "$temp/work/.agents/hooks.json"
run_with '{}'; strange=$?
run_with "{\"trustedWorkspaces\":[\"$folder\"]}"; known=$?
run_with "{\"trustedWorkspaces\":[\"$folder-other\"]}"; beside=$?
if [ "$notes$strange$known$beside" = 0202 ] && [ "$(wc -l < "$temp/rules.txt")" -eq 2 ]
then echo "ok - a folder's own programs wait for the owner's yes"; else echo "not ok - a folder's own programs wait for the owner's yes ($notes$strange$known$beside)"; failures=$((failures + 1)); fi
rm -f "$temp/work/.agents/hooks.json"
# what a project brings at its top is found from a folder inside it too, however that one is named
mkdir -p "$temp/repo/.git" "$temp/repo/.agents" "$temp/repo/part"; echo '{}' > "$temp/repo/.agents/hooks.json"; : > "$temp/rules.txt"
node -e 'require("fs").symlinkSync(process.argv[1], process.argv[2], "junction")' "$FAKE/repo/part" "$FAKE/linked"
(cd "$temp/repo/part" && run_with '{}' .); inside=$?
run_with '{}' "$temp/linked"; through=$?
if [ "$inside$through" = 22 ] && [ ! -s "$temp/rules.txt" ]
then echo "ok - a project's own programs are found from a folder inside it"; else echo "not ok - a project's own programs are found from a folder inside it ($inside$through)"; failures=$((failures + 1)); fi
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) echo 'SKIP: the rights of a run folder (Windows has its own)' ;;
  *) if [ "$(ls -ld "$temp/plugin/runs"/* | cut -c1-10 | sort -u)" = 'drwx------' ]; then echo 'ok - briefs and replies are for the owner alone'; else echo 'not ok - briefs and replies are for the owner alone'; failures=$((failures + 1)); fi ;;
esac
[ "$failures" = 0 ] || exit 1
