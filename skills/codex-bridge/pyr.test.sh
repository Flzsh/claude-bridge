#!/usr/bin/env bash
# Tests for pyr.sh around a stand-in for Codex: what a job says when Codex goes through a program on this computer that isn't running.
# Runs in scratch folders: no real sign-in, no network, nothing in the plugin changes.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
failures=0
check() { # name, expected, actual
  if [[ "$3" == "$2" ]]; then echo "ok - $1"; else echo "not ok - $1"; echo "  expected: $2"; echo "  got:      $3"; failures=$((failures + 1)); fi
}
path() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
mkdir -p "$temp/plugin/skills/codex-bridge" "$temp/home/.codex" "$temp/work"
for file in "$here"/*.sh "$here"/*.mjs "$here"/*.cjs; do case "$file" in *.test.*) ;; *) cp -- "$file" "$temp/plugin/skills/codex-bridge/" ;; esac; done
echo '{}' > "$temp/home/.codex/auth.json"
printf 'Say hello\n' > "$temp/brief.md"
cat > "$temp/codex" <<'FAKE'
#!/usr/bin/env bash
[ "$1" = exec ] || exit 0
printf '%s\n' "$*" >> "$(dirname "$0")/calls.txt"
while [ $# -gt 0 ]; do [ "$1" = -o ] && printf 'hello\n' > "$2"; shift; done
cat > /dev/null
FAKE
chmod +x "$temp/codex"; : > "$temp/calls.txt"
job() { env -u CODEX_HOME -u CODEX_BRIDGE_ACCOUNT -u CODEX_BRIDGE_RESUME -u CODEX_BRIDGE_BASE_URL -u BRIDGE_FLOW_ID -u BRIDGE_STEP HOME="$temp/home" USERPROFILE="$(path "$temp/home")" CODEX_BIN="$temp/codex" CODEX_BRIDGE_MODEL=gpt-6.3-astra "$@" bash "$temp/plugin/skills/codex-bridge/pyr.sh" "$temp/work" "$temp/brief.md" read-only </dev/null 2>/dev/null; }
state() { sed -n 's/.*"state":"\([a-z]*\)".*/\1/p' "$(ls -t "$temp"/plugin/runs/*/status.json | head -1)"; }

out="$(job)"; check "a job runs and its answer comes back" "0 hello" "$? $(tail -1 <<< "$out")"
printf 'openai_base_url = "http://127.0.0.1:1/v1"\n' > "$temp/home/.codex/config.toml"; : > "$temp/calls.txt"
from=$SECONDS; out="$(job)"; code=$?
check "sent through a program that isn't running, the job ends by itself" "1 soon" "$code $([ $((SECONDS - from)) -lt 30 ] && echo soon)"
check "it says why, and what helps" "Hint: Codex goes through a program on this computer (127.0.0.1:1) that is not running. Start it, pick another account in Bridge, or send these jobs straight to ChatGPT with CODEX_BRIDGE_BASE_URL=https://chatgpt.com/backend-api/codex" "$(grep '^Hint:' <<< "$out")"
check "Codex isn't started for it, and the job counts as failed" "0 failed" "$(grep -c exec "$temp/calls.txt") $(state)"
out="$(job CODEX_BRIDGE_BASE_URL=https://example.invalid/codex)"; check "with an address of its own it runs" "0 hello 1" "$? $(tail -1 <<< "$out") $(grep -c 'openai_base_url="https://example.invalid/codex"' "$temp/calls.txt")"

if [ "$failures" -gt 0 ]; then echo "pyr.sh tests failed ($failures)"; exit 1; fi
echo "pyr.sh tests passed"
