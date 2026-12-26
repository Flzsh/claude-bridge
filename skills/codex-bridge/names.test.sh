#!/usr/bin/env bash
# Folders with a ', a [ or letters from elsewhere in their names (C:\Users\O'Brien, "Sam's app"): each script finds its files
# there, with a made-up Codex, Gemini and Claude, started from a shell and from another program. Nothing is asked online.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "${temp:?}"' EXIT
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -am -- "$1"; else printf '%s\n' "$1"; fi; }
plugin="$temp/O'Brien/桌面 [1]/plugin"; work="$temp/Sam's_[new]_测验"
mkdir -p "$plugin/skills" "$work" "$temp/home/.codex" && cp -r "$here" "$plugin/skills/codex-bridge"
cat > "$temp/fake.cjs" <<'JS'
const fs = require('fs'), { basename } = require('path')
const [who, ...args] = process.argv.slice(2), say = one => console.log(JSON.stringify(one))
if (who === 'codex') {
  if (args[0] !== 'exec') process.exit(1)
  console.log('session id: s1\nexec\nbash -lc ls in here')
  fs.writeFileSync(args[args.indexOf('-o') + 1], `codex in ${basename(fs.realpathSync(args[args.indexOf('-C') + 1]))}`)
} else if (who === 'claude') {
  say({ type: 'assistant', session_id: 's1', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'a.js' } }] } })
  say({ type: 'result', session_id: 's1', result: `claude in ${basename(process.cwd())}` })
} else {
  say({ event: 'init', conversation_id: 's1' })
  say({ event: 'step_update', step_update: { state: 'ACTIVE', step_type: 'tool', tool_name: 'read_file', tool_info: { name: 'read_file', parameters: { Path: 'a.js' } } } })
  say({ event: 'result', result: { conversation_id: 's1', status: 'SUCCESS', response: `gemini in ${basename(process.cwd())}` } })
}
JS
for who in claude codex gemini; do printf '#!/bin/sh\nexec node "%s" %s "$@"\n' "$(native "$temp/fake.cjs")" "$who" > "$temp/$who"; chmod +x "$temp/$who"; done
unset BRIDGE_FLOW BRIDGE_FLOW_ID BRIDGE_REGISTRY_DIR BRIDGE_WORKFLOW_FILE
export CLAUDE_BIN="$temp/claude" CODEX_BIN="$temp/codex" AGY_BIN="$temp/gemini" CODEX_BRIDGE_MODEL=gpt-9-sol HOME="$temp/home" CODEX_HOME="$temp/home/.codex" BRIDGE_WORKDIR="$work"
b="$plugin/skills/codex-bridge"
printf 'A task\nwith two lines\n' > "$plugin/Sam's_brief.md"
bash "$b/flow.sh" start 'a thing' --size small >/dev/null 2>&1
failures=0
check() { # name, expected, actual
  if [[ "$3" == $2 ]]; then echo "ok - $1"; else echo "not ok - $1"; echo "  expected: $2"; echo "  got:      $3"; failures=$((failures + 1)); fi
}
steps() { grep -c "$1" "$work/.bridge/flow.jsonl"; }
for one in 'pyr.sh codex' 'agy.sh gemini' 'claude.sh claude'; do
  read -r script who <<< "$one"
  check "$script, from a shell" "$who in Sam's_\[new\]_测验" "$(BRIDGE_STEP="s-$who" bash "$b/$script" "$work" "$plugin/Sam's_brief.md" read-only 2>&1 | tail -n 1)"
  check "$script: its step is closed, with what it did" '1 1' "$(steps "\"id\":\"s-$who\".*\"state\":\"done\".*$who in Sam") $(steps "\"id\":\"s-$who\",\"log\"")"
done

# as the app, the pane and the conductor start them
cat > "$temp/start.mjs" <<'JS'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
const [folder, shell, ...words] = process.argv.slice(2)
const { bashWords } = await import(pathToFileURL(`${folder}/words.mjs`))
const start = more => { const run = spawnSync(shell, bashWords(more), { encoding: 'utf8', windowsHide: true, cwd: folder }); return run.stdout.replace(/\r/g, '') + run.stderr }
if (words.length) console.log(start(words).trim().split('\n').pop())
else for (const more of [["it's"], ['第一行\n第二行'], ['{a,b}'], ['*.mjs'], ['~'], ['@words.mjs'], ['', 'C:/a b/"c"', 'x'], ["O'Brien", "'\\''", 'two words']]) {
  const got = start(['-c', 'for one in "$@"; do printf "<%s>" "$one"; done', 'x', ...more])
  if (got !== more.map(one => `<${one}>`).join('')) console.log(`${JSON.stringify(more)} came as ${JSON.stringify(got)}`)
}
JS
shell="$(native "$BASH")"; [ -f "$shell" ] || shell="$shell.exe"
start() { node "$(native "$temp/start.mjs")" "$(native "$b")" "$shell" "$@" 2>&1 | tail -n 3; }
for one in 'pyr.sh codex' 'agy.sh gemini' 'claude.sh claude'; do
  read -r script who <<< "$one"
  check "$script, from another program" "$who in Sam's_\[new\]_测验" "$(start "$(native "$b/$script")" "$(native "$work")" "$(native "$plugin/Sam's_brief.md")" read-only)"
done
check 'every word arrives as it was' '' "$(start)"
check 'the conductor knows who is here' 'HERE=*gemini*' "$(start "$(native "$b/lead.sh")" --who)"
[ "$failures" = 0 ] && echo "names tests passed" || { echo "$failures failed"; exit 1; }
