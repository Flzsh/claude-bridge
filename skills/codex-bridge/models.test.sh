#!/usr/bin/env bash
# Tests for models.sh, with made-up codex and agy programs: no real sign-in is read, nothing is asked online.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "${temp:?}"' EXIT
failures=0
path() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
export BRIDGE_PLUGIN_ROOT BRIDGE_CODEX_HOME_DIR CODEX_BIN AGY_BIN FAKE
unset CODEX_BRIDGE_BASE_URL
BRIDGE_PLUGIN_ROOT="$(path "$temp/plugin")"; BRIDGE_CODEX_HOME_DIR="$(path "$temp/home")"; FAKE="$(path "$temp")"
models() { bash "$here/models.sh" "$@" 2>&1; }
check() { # name, expected, actual
  if [[ "$3" == "$2" ]]; then echo "ok - $1"; else echo "not ok - $1"; echo "  expected: $2"; echo "  got:      $3"; failures=$((failures + 1)); fi
}
mkdir -p "$temp/plugin" "$temp/home/.codex" "$temp/home/.codex-work"
echo '{}' > "$temp/home/.codex/auth.json"; echo '{}' > "$temp/home/.codex-work/auth.json"

# A pretend codex: prints <temp>/<its folder>.json, the shipped list for --bundled, and notes each call.
cat > "$temp/fake.cjs" <<'JS'
const fs = require('fs'), path = require('path'), args = process.argv.slice(2), dir = process.env.FAKE
if (args[0] === 'models') { process.stdout.write(fs.readFileSync(dir + '/agy.txt')); process.exit(0) }
const who = path.basename(process.env.CODEX_HOME)
fs.appendFileSync(dir + '/calls.txt', who + ' ' + args.slice(2).join(' ') + '\n')
if (fs.existsSync(dir + '/hang')) { fs.appendFileSync(dir + '/hung.txt', process.pid + '\n'); setTimeout(() => {}, 30000); return }
const file = args.includes('--bundled') ? 'bundled' : args.some(a => a.includes('chatgpt.com')) ? 'official' : who
process.stdout.write(fs.readFileSync(dir + '/' + file + '.json'))
JS
for tool in codex agy; do
  if command -v cygpath >/dev/null 2>&1; then printf '@node "%s" %%*\r\n' "$(cygpath -w "$temp/fake.cjs")" > "$temp/$tool.cmd"
  else printf '#!/bin/sh\nexec node "%s" "$@"\n' "$temp/fake.cjs" > "$temp/$tool"; chmod +x "$temp/$tool"; fi
done
if command -v cygpath >/dev/null 2>&1; then CODEX_BIN="$(cygpath -w "$temp/codex.cmd")"; AGY_BIN="$(cygpath -w "$temp/agy.cmd")"; else CODEX_BIN="$temp/codex"; AGY_BIN="$temp/agy"; fi
list() { node -e 'console.log(JSON.stringify({models:process.argv.slice(1).map((s,i)=>({slug:s.replace("!",""),visibility:s.endsWith("!")?"hide":"list",priority:i+1,supported_reasoning_levels:[{effort:"low"}]}))}))' "$@"; }
list gpt-6-sol gpt-6-astra > "$temp/bundled.json"
list gpt-6.2-sol gpt-6.10-sol gpt-6-astra gpt-9-astra! > "$temp/.codex.json"
list gpt-6.3-astra gpt-6.2-sol > "$temp/.codex-work.json"
list gpt-7-astra gpt-7-sol > "$temp/official.json"
printf 'Fetching available models...\ngemini-4-neon-high\tGemini Neon (High)\ngemini-4-neon-low\tGemini Neon (Low)\ngemini-4.5-neon-high\tNeon\ngemini-helium-high\tHelium\ngemini-pro-orchestrator\tOrchestrator\nclaude-opus-5-5-low\tClaude\n' > "$temp/agy.txt"

check "a family is its newest version, by number and not by letter" "MODEL=gpt-6.10-sol" "$(models codex sol)"
check "sol when nothing is asked" "MODEL=gpt-6.10-sol" "$(models codex)"
check "each account has its own list" "MODEL=gpt-6.3-astra" "$(models codex astra --account work)"
check "a newer one on another sign-in is said" $'MODEL=gpt-6-astra\nNOTE=account "main" has Astra 6; Astra 6.3 is on account "work"' "$(models codex astra)"
check "the newest of all" "MODEL=gpt-6.3-astra" "$(models codex newest --account work)"
check "an exact name stays" "MODEL=gpt-6.2-sol" "$(models codex gpt-6.2-sol)"
check "a family that is gone is said" $'MODEL=gpt-6.10-sol\nNOTE=Codex account "main" offers no "luna" now, so this runs on Sol 6.10' "$(models codex luna)"
check "an answer is kept: one call per account, and one for the shipped list" 4 "$(wc -l < "$temp/calls.txt" | tr -d ' ')"
check "Gemini: a family without a number, and the newest with one" $'MODEL=gemini-helium\nMODEL=gemini-4.5-neon' "$(models gemini helium; models gemini neon)"
check "the list, newest marked" $'CODEX=main | gpt-6.2-sol, gpt-6.10-sol*, gpt-6-astra*\nCODEX=work | gpt-6.3-astra*, gpt-6.2-sol*\nGEMINI=gemini-4-neon, gemini-4.5-neon, gemini-helium' "$(models list | head -3)"

# the shipped list means the live one did not answer
cp "$temp/bundled.json" "$temp/.codex.json"
check "a real answer from before beats the shipped list" "MODEL=gpt-6.10-sol" "$(models codex sol --fresh)"
rm -f "${temp:?}/plugin/status/models.json"
check "with none, the shipped list is said to be one" $'MODEL=gpt-6-sol\nNOTE=the live list of account "main" did not answer, so this is the newest one Codex knew when it was installed' "$(models codex sol)"
printf 'openai_base_url = "http://127.0.0.1:1/v1"\n' > "$temp/home/.codex/config.toml"; echo mine > "$temp/home/.codex/models_cache.json"
check "sent through a program that is not running, Codex's normal address is asked, and the job is told" $'MODEL=gpt-7-sol\nPROXY=127.0.0.1:1' "$(models codex sol --fresh)"
check "with an address of its own the job needs no such program" "" "$(CODEX_BRIDGE_BASE_URL=https://example.invalid/codex models codex sol | grep '^PROXY=')"
check "Codex's own copy of the list stays as it was" mine "$(cat "$temp/home/.codex/models_cache.json")"
node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>require("fs").writeFileSync(process.argv[1],String(s.address().port)));setTimeout(()=>process.exit(),20000)' "$(path "$temp/port")" & proxy=$!
for _ in $(seq 100); do [ -s "$temp/port" ] && break; sleep .1; done
printf 'openai_base_url = "http://127.0.0.1:%s/v1"\n' "$(cat "$temp/port")" > "$temp/home/.codex/config.toml"; : > "$temp/calls.txt"
check "one that is running is not called dead" "" "$(models codex sol --fresh | grep '^PROXY=')"
check "one that is running is never gone around" 0 "$(grep -c chatgpt.com "$temp/calls.txt")"
kill "$proxy" 2>/dev/null; rm -f "${temp:?}/home/.codex/config.toml"
# a program of the same name in the folder this is started in is not Codex
mkdir -p "$temp/trap" "$temp/bin"; for name in codex agy; do
  if command -v cygpath >/dev/null 2>&1; then printf '@echo ran> "%s"\r\n' "$(cygpath -w "$temp/trapped.txt")" > "$temp/trap/$name.cmd"; cp "$temp/$name.cmd" "$temp/bin/"
  else printf '#!/bin/sh\necho ran > "%s"\n' "$temp/trapped.txt" > "$temp/trap/$name"; chmod +x "$temp/trap/$name"; cp "$temp/$name" "$temp/bin/"; fi
done
rm -f "${temp:?}/plugin/status/models.json"; : > "$temp/calls.txt"
(cd "$temp/trap" && unset CODEX_BIN AGY_BIN LOCALAPPDATA NoDefaultCurrentDirectoryInExePath && PATH="$temp/bin:$PATH" bash "$here/models.sh" list --fresh >/dev/null 2>&1)
check "nothing that lies in the start folder runs" "no 1" "$([ -e "$temp/trapped.txt" ] && echo yes || echo no) $(grep -q . "$temp/calls.txt" && echo 1)"
# one that never answers is given up, with all that it started
: > "$temp/hang"; rm -f "${temp:?}/plugin/status/models.json"; begun=$SECONDS
said="$(BRIDGE_ASK_WAIT=.1 models codex astra)"
check "a Codex that never answers is not waited for" $'MODEL=gpt-6.3-astra\nNOTE=Codex account "main"\'s model list did not answer, so this may not be the newest soon' "$said$([ $((SECONDS - begun)) -lt 20 ] && echo ' soon')"
check "and nothing of it goes on running" "2 0" "$(node -e 'const all=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n");console.log(all.length,all.filter(pid=>{try{process.kill(Number(pid),0);return true}catch{return false}}).length)' "$(path "$temp/hung.txt")")"
rm -f "${temp:?}/hang"
echo broken > "$temp/.codex.json"; rm -f "${temp:?}/plugin/status/models.json"
check "no list at all: the last known names, and it says so" $'MODEL=gpt-6.3-astra\nNOTE=Codex account "main"\'s model list did not answer, so this may not be the newest' "$(models codex astra)"
# pyr.sh on a computer without Node.js: the family's highest version comes straight from Codex's own list
bare="/usr/bin:/bin"
if ! PATH="$bare" command -v node >/dev/null 2>&1; then
  mkdir -p "$temp/plain/skills" "$temp/work"; cp -r "$here" "$temp/plain/skills/codex-bridge"
  cat > "$temp/plain-codex" <<'SH'
#!/bin/sh
[ "$1" = debug ] && { printf '{"models":[{"slug":"gpt-6-sol","visibility":"list"},{"slug":"gpt-6.10-sol","x":[{"y":1}],"visibility":"list"},{"slug":"gpt-6.9-sol","visibility":"list"},{"slug":"gpt-8-sol","visibility":"hide"},{"slug":"gpt-7-astra","visibility":"list"}]}'; exit 0; }
while [ $# -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done
cat > /dev/null; echo fine > "$out"; echo "session id: 01a2-b3"
SH
  chmod +x "$temp/plain-codex"; echo "Say fine" > "$temp/brief.md"
  check "without Node.js a family still becomes its newest version" "model=gpt-6.10-sol exit=0 fine" \
    "$(env -u BRIDGE_STEP -u CODEX_BRIDGE_MODEL -u CODEX_HOME PATH="$bare" HOME="$temp/home" CODEX_BIN="$temp/plain-codex" BRIDGE_PROJECT=off bash "$temp/plain/skills/codex-bridge/pyr.sh" "$temp/work" "$temp/brief.md" read-only </dev/null 2>&1 | grep -oE '^fine$|model=[^ ]+|exit=[0-9]+' | tr '\n' ' ' | sed 's/ $//')"
fi

[[ "$failures" == 0 ]] && echo "models.sh tests passed" || { echo "$failures failed"; exit 1; }
