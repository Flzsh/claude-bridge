#!/usr/bin/env bash
# Tests for accounts.sh: listing the Codex accounts, saying what each is for, and the pick pyr.sh reads.
# Runs against scratch folders: no real sign-in is read and nothing in the plugin changes.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
failures=0
path() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
export BRIDGE_PLUGIN_ROOT BRIDGE_CODEX_HOME_DIR
BRIDGE_PLUGIN_ROOT="$(path "$temp/plugin")"
BRIDGE_CODEX_HOME_DIR="$(path "$temp/home")"
accounts() { bash "$here/accounts.sh" "$@" 2>&1; }
check() { # name, expected, actual
  if [[ "$3" == "$2" ]]; then echo "ok - $1"; else echo "not ok - $1"; echo "  expected: $2"; echo "  got:      $3"; failures=$((failures + 1)); fi
}

mkdir -p "$temp/plugin" "$temp/home"
for name in "" -business -business-2; do mkdir -p "$temp/home/.codex$name"; done
signin() { node -e 'const b=s=>Buffer.from(JSON.stringify(s)).toString("base64url");process.stdout.write(JSON.stringify({tokens:{id_token:b({})+"."+b({"https://api.openai.com/auth":{chatgpt_plan_type:process.argv[1]}})+".x"}}))' "$1"; }
signin plus > "$temp/home/.codex/auth.json"
signin team > "$temp/home/.codex-business/auth.json"

check "lists the signed-in accounts, with plans, and main by default" \
  $'MODE=fixed\nPICK=main\nACCOUNT=main | Plus | (no description yet)\nACCOUNT=business | Business | (no description yet)' \
  "$(accounts list)"
check "says what an account is for, in one line" $'DESCRIBED=business' "$(accounts describe business "  big   builds  ")"
check "the description shows" 'ACCOUNT=business | Business | big builds' "$(accounts list | grep '^ACCOUNT=business ')"
check "an empty description clears it" $'DESCRIBED=business' "$(accounts describe business "")"
check "no description again" 'ACCOUNT=business | Business | (no description yet)' "$(accounts list | grep '^ACCOUNT=business ')"
check "an account that is not signed in is refused" 'accounts: no account "business-2" is signed in (main, business)' "$(accounts describe business-2 x)"
check "auto falls back on a Business account by default" $'MODE=auto\nFALLBACK=business' "$(accounts auto)"
check "the pick file pyr.sh reads" 'auto business' "$(cat "$temp/plugin/status/codex-account")"
check "auto with its own fallback" $'MODE=auto\nFALLBACK=main' "$(accounts auto main)"
check "a fixed pick" $'PICK=business' "$(accounts pick business)"
check "the fixed pick shows" $'MODE=fixed\nPICK=business' "$(accounts list | head -2)"
check "an account that is not signed in cannot be picked" 'accounts: no account "business-2" is signed in' "$(accounts pick business-2)"

if [ "$failures" -gt 0 ]; then echo "accounts.sh tests failed ($failures)"; exit 1; fi
echo "accounts.sh tests passed"
