#!/usr/bin/env bash
# Run one Codex job for the codex-bridge skill and print only its final answer.
# Usage: pyr.sh <workdir> <brief-file> [read-only|workspace-write]
#
# Model: CODEX_BRIDGE_MODEL, a family (sol, astra: its newest version on the account, see
# models.sh), "newest", or an exact name; sol when unset. Effort: the one picked on the card
# (codexEffort in <plugin>/settings.json), else CODEX_BRIDGE_EFFORT, else high.
# CODEX_BIN picks the codex executable.
# Account: the one picked in Bridge (<plugin>/status/codex-account), which wins; "auto" there lets
# CODEX_BRIDGE_ACCOUNT choose for the job (Claude's pick), else its fallback. Without a pick,
# CODEX_BRIDGE_ACCOUNT, else main. A name is the <name> of a ~/.codex-<name> sign-in folder (made
# with CODEX_HOME=~/.codex-<name> codex login); "main" or none is Codex's own sign-in.
# CODEX_BRIDGE_BASE_URL optionally overrides openai_base_url for this job.
# CODEX_BRIDGE_RESUME=<session id> continues that Codex conversation instead of
# starting a new one; the status line ends with session=<id> for the next turn.
#
# Each run gets a folder under <plugin>/runs with brief.md, log.txt, result.md
# and status.json; the plugin's Codex card reads status.json to show the job.
set -u

WORKDIR="${1:?workdir}"; BRIEF="${2:?brief file}"; SANDBOX="${3:-workspace-write}"
# As Windows programs know the path: Git Bash hands them /c/... unchanged when a ' or a [ stands in it (C:\Users\O'Brien).
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -am -- "$1"; else printf '%s\n' "$1"; fi; }
# skills/codex-bridge/pyr.sh -> the plugin's root, where runs/ and settings.json live.
PLUGIN_ROOT="$(native "$(cd "$(dirname "$0")/../.." && pwd)")"
# The card writes settings.json as one line of JSON, letters only in the values.
PICKED="$(sed -n 's/.*"codexEffort":"\([a-z]*\)".*/\1/p' "$PLUGIN_ROOT/settings.json" 2>/dev/null | head -1)"
EFFORT="${PICKED:-${CODEX_BRIDGE_EFFORT:-high}}"

# Which Codex sign-in the job runs on. Names are lower-case letters, digits and dashes.
ACCOUNT=""
PICK_MODE=""; PICK_FALLBACK=""
if [ -f "$PLUGIN_ROOT/status/codex-account" ]; then
  read -r PICK_MODE PICK_FALLBACK < <(tr -d '\r' < "$PLUGIN_ROOT/status/codex-account") || true
fi
asked="$(printf %s "${CODEX_BRIDGE_ACCOUNT:-}" | tr -cd 'a-z0-9-' | cut -c1-40)"
case "$PICK_MODE" in
  auto) ACCOUNT="$asked"; [ -n "$ACCOUNT" ] || ACCOUNT="$(printf %s "$PICK_FALLBACK" | tr -cd 'a-z0-9-' | cut -c1-40)" ;;
  '') ACCOUNT="$asked" ;;
  *) ACCOUNT="$(printf %s "$PICK_MODE" | tr -cd 'a-z0-9-' | cut -c1-40)" ;;
esac
if [ -n "$ACCOUNT" ] && [ "$ACCOUNT" != main ]; then
  ACCOUNT_HOME="$HOME/.codex-$ACCOUNT"
  [ -f "$ACCOUNT_HOME/auth.json" ] || {
    echo "Codex account '$ACCOUNT' is not signed in. Sign it in once: CODEX_HOME=~/.codex-$ACCOUNT codex login (or pick another account in Bridge)" >&2; exit 2;
  }
  # Codex on Windows reads a Windows path
  if command -v cygpath >/dev/null 2>&1; then export CODEX_HOME="$(cygpath -w "$ACCOUNT_HOME")"; else export CODEX_HOME="$ACCOUNT_HOME"; fi
else
  ACCOUNT=main
  ACCOUNT_HOME="${CODEX_HOME:-$HOME/.codex}"
fi
ACCOUNT_HOME="$(native "$ACCOUNT_HOME")"
# What the card shows: the account's name, or for Codex's own sign-in its plan (plus, team...).
ACCOUNT_LABEL="$ACCOUNT"
if [ "$ACCOUNT" = main ] && command -v node >/dev/null 2>&1; then
  PLAN="$(node -e 'try { const t = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).tokens.id_token; const p = JSON.parse(Buffer.from(t.split(".")[1], "base64url")); console.log(p["https://api.openai.com/auth"].chatgpt_plan_type || "") } catch {}' "$ACCOUNT_HOME/auth.json" 2>/dev/null | tr -cd 'a-z0-9-' | cut -c1-20)"
  [ -n "$PLAN" ] && ACCOUNT_LABEL="$PLAN"
fi

case "$SANDBOX" in read-only|workspace-write) ;; *) echo "sandbox must be read-only or workspace-write" >&2; exit 2 ;; esac
[ -f "$BRIEF" ] || { echo "brief file not found: $BRIEF" >&2; exit 2; }
[ -d "$WORKDIR" ] || { echo "workdir not found: $WORKDIR" >&2; exit 2; }
WORKDIR="$(native "$WORKDIR")"

# CODEX_BIN, else the Codex desktop app's bundled CLI on Windows (it is often
# newer than an old npm install), else `codex` on PATH.
CX="${CODEX_BIN:-}"
if [ -z "$CX" ] && [ -n "${LOCALAPPDATA:-}" ]; then
  CX="$(ls -t "$LOCALAPPDATA"/OpenAI/Codex/bin/*/codex.exe 2>/dev/null | head -1)"
fi
[ -n "$CX" ] || CX="codex"
command -v "$CX" >/dev/null 2>&1 || [ -x "$CX" ] || {
  echo "codex not found. Install it (npm install -g @openai/codex) and run: codex login" >&2; exit 2;
}
# Absolute path, so a relative CODEX_BIN still works after the cd of a resumed run.
case "$CX" in
  */*|*\\*) CX="$(cd "$(dirname -- "$CX")" && pwd)/$(basename -- "$CX")" ;;
  *) CX="$(command -v "$CX")" ;;
esac

# "sol" or "astra" becomes that family's newest version on this account.
MODEL="$(printf %s "${CODEX_BRIDGE_MODEL:-sol}" | tr -cd 'A-Za-z0-9._/-' | cut -c1-80)"; MODEL_NOTE=""; DEAD_PROXY=""
if command -v node >/dev/null 2>&1; then
  while IFS='=' read -r key value; do
    case "$key" in MODEL) MODEL="$value" ;; NOTE) MODEL_NOTE="$value" ;; PROXY) DEAD_PROXY="$value" ;; esac
  done < <(bash "$(dirname "$0")/models.sh" codex "$MODEL" --account "$ACCOUNT" --home "$ACCOUNT_HOME" --bin "$(native "$CX")" 2>/dev/null | tr -d '\r')
elif [[ "$MODEL" =~ ^[a-z]+$ ]]; then
  # no Node.js: the highest version of the family that Codex's own list offers
  NEWEST="$("$CX" debug models 2>/dev/null </dev/null | tr -d '\r\n' | sed 's/"slug"/\
"slug"/g' | grep -E '"visibility": *"list"' | grep -oE "^\"slug\": *\"gpt-[0-9.]+-$MODEL\"" | grep -oE '[0-9][0-9.]*' | sort -V | tail -1)"
  [ -z "$NEWEST" ] || MODEL="gpt-$NEWEST-$MODEL"
fi
case "$MODEL" in *[-.0-9]*) ;; *) echo "could not turn \"$MODEL\" into a model name; install Node.js, or set CODEX_BRIDGE_MODEL to an exact one" >&2; exit 2 ;; esac

RUN="$PLUGIN_ROOT/runs/$(date +%Y%m%d-%H%M%S)-$$"
# briefs and replies are for nobody else on this computer to read
(umask 077; mkdir -p "$RUN") && cp -- "$BRIEF" "$RUN/brief.md" || { echo "could not set up $RUN" >&2; exit 2; }

# First non-empty line of the brief, made safe for JSON, as the job's title. Outside macOS cut counts bytes: half a letter at its end goes.
TITLE="$(grep -m1 -v '^[[:space:]]*$' "$RUN/brief.md" | tr '\t' ' ' | tr -d '\000-\037"\134' | cut -c1-90 | LC_ALL=C sed -E $'s/([\300-\337]|[\340-\357][\200-\277]?|[\360-\367][\200-\277]{0,2})$//')"
# shellcheck source=project.sh
. "$(dirname "$0")/project.sh"
bridge_brief "$RUN/brief.md" "$RUN/sent.md"
START=$(date +%s)
RUN_PID="$(bridge_pid)"
write_status() { # state exit
  printf '{"provider":"codex","chat":"%s","origin":"%s","session":"%s","model":"%s","effort":"%s","account":"%s","title":"%s","workdir":"%s","startedAt":%s,"pid":%s,"state":"%s","exit":%s,"endedAt":%s}\n' \
    "$(printf %s "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9_-' | cut -c1-80)" "$(printf %s "${BRIDGE_ORIGIN:-claude}" | tr -cd "a-z")" "$SESSION" "$(printf %s "$MODEL" | tr -d '\000-\037"\134')" "$(printf %s "$EFFORT" | tr -d '\000-\037"\134')" "$ACCOUNT_LABEL" "$TITLE" \
    "$(basename -- "$WORKDIR" | tr -d '\000-\037"\134')" "$START" "$RUN_PID" "$1" "$2" \
    "$([ "$1" = running ] && echo null || date +%s)" > "$RUN/status.json.tmp" && mv -f "$RUN/status.json.tmp" "$RUN/status.json"
}

# Session ids are letters, digits and dashes; anything else is dropped.
RESUME="$(printf %s "${CODEX_BRIDGE_RESUME:-}" | tr -cd 'A-Za-z0-9-')"
# A conversation lives in the sign-in folder it started in: one from another account starts afresh.
if [ -n "$RESUME" ] && [ -z "$(find "$ACCOUNT_HOME/sessions" -name "*$RESUME*" 2>/dev/null | head -n 1)" ]; then
  echo "note: that conversation belongs to another Codex account, so this one starts a new conversation on $ACCOUNT_LABEL" >&2
  RESUME=""
fi
SESSION="$RESUME"

DONE=0
finish() {
  if [ "$DONE" != 1 ]; then
    write_status failed 130
    bridge_flow_finish 130
  fi
}
trap finish EXIT
trap 'exit 130' INT TERM HUP

# Keep the override a single argument containing a TOML string literal.
BASE_ARGS=()
if [ -n "${CODEX_BRIDGE_BASE_URL:-}" ]; then
  BASE_URL="$CODEX_BRIDGE_BASE_URL"
  BASE_URL="${BASE_URL//\\/\\\\}"
  BASE_URL="${BASE_URL//\"/\\\"}"
  BASE_URL="${BASE_URL//$'\n'/\\n}"
  BASE_URL="${BASE_URL//$'\r'/\\r}"
  BASE_URL="${BASE_URL//$'\t'/\\t}"
  BASE_ARGS=(-c "openai_base_url=\"$BASE_URL\"")
fi
# Windows: without a Windows sandbox, Codex cannot enforce read-only or workspace-write, so with
# approval "never" it rejects every shell command ("blocked by policy"), even a directory listing.
# The unelevated sandbox (restricted token) needs no admin rights. CODEX_BRIDGE_WINDOWS_SANDBOX
# overrides it (elevated, unelevated, or "off" to leave it to config.toml).
case "$(uname -s 2>/dev/null)" in
  MINGW*|MSYS*|CYGWIN*)
    WSB="${CODEX_BRIDGE_WINDOWS_SANDBOX:-unelevated}"
    case "$WSB" in
      off) ;;
      elevated|unelevated) BASE_ARGS+=(-c "windows.sandbox=\"$WSB\"") ;;
      *) echo "CODEX_BRIDGE_WINDOWS_SANDBOX must be elevated, unelevated or off" >&2; exit 2 ;;
    esac ;;
esac

bridge_flow_start codex || bridge_flow_paused_exit
write_status running null
if [ "${FLOW_ACTIVE:-0}" = 1 ]; then
  BRIDGE_FLOW_ID="$FLOW_ID" BRIDGE_RUNNER_PID="$(bridge_own_pid)" node "$PLUGIN_ROOT/skills/codex-bridge/flowtail.mjs" "$RUN/log.txt" "$(native "$FLOW_WORKDIR")" "$BRIDGE_STEP" &
  FLOWTAIL_PID=$!
fi
if [ -n "$DEAD_PROXY" ]; then
  # Codex itself would wait for that program for ever, without a word.
  FLOW_WHY="Codex goes through a program on this computer ($DEAD_PROXY) that is not running"
  printf '%s.\n' "$FLOW_WHY" > "$RUN/log.txt"; false
elif [ -n "$RESUME" ]; then
  # resume takes no -C/-s: run it from the workdir and pass the sandbox as a setting.
  (cd "$WORKDIR" && "$CX" exec resume "$RESUME" --skip-git-repo-check \
    -m "$MODEL" -c model_reasoning_effort="$EFFORT" -c sandbox_mode="\"$SANDBOX\"" \
    ${BASE_ARGS[@]+"${BASE_ARGS[@]}"} \
    -o "$RUN/result.md" - < "$RUN/sent.md") > "$RUN/log.txt" 2>&1
else
  "$CX" exec --skip-git-repo-check -C "$WORKDIR" -s "$SANDBOX" \
    -m "$MODEL" -c model_reasoning_effort="$EFFORT" \
    ${BASE_ARGS[@]+"${BASE_ARGS[@]}"} \
    -o "$RUN/result.md" - < "$RUN/sent.md" > "$RUN/log.txt" 2>&1
fi
CODE=$?
FOUND="$(sed -n 's/^session id: *\([A-Za-z0-9-]*\).*/\1/p' "$RUN/log.txt" | head -1)"
[ -z "$FOUND" ] || SESSION="$FOUND"
if [ "$CODE" = 0 ] && [ -s "$RUN/result.md" ]; then write_status done 0; else [ "$CODE" = 0 ] && CODE=1; write_status failed "$CODE"; fi
DONE=1
bridge_flow_finish "$CODE"
bridge_log "Codex · $MODEL · $EFFORT · $ACCOUNT_LABEL" "$RUN/result.md" "$CODE"

[ -z "$MODEL_NOTE" ] || echo "note: $MODEL_NOTE"
echo "model=$MODEL effort=$EFFORT account=$ACCOUNT_LABEL exit=$CODE time=$(( $(date +%s) - START ))s run=$RUN session=$SESSION"
if [ -s "$RUN/result.md" ]; then
  cat "$RUN/result.md"; echo
else
  echo "NO RESULT. Last log lines:"
  grep -v '^[[:space:]]*$' "$RUN/log.txt" | tail -12 | cut -c1-300
fi
if [ -n "$DEAD_PROXY" ]; then
  echo "Hint: $FLOW_WHY. Start it, pick another account in Bridge, or send these jobs straight to ChatGPT with CODEX_BRIDGE_BASE_URL=https://chatgpt.com/backend-api/codex"
elif [ "$CODE" != 0 ] && grep -Eiq '426 Upgrade Required|connection refused|ECONNREFUSED|127\.0\.0\.1|localhost:[0-9]+' "$RUN/log.txt"; then
  echo "Hint: Codex may be routed through a local proxy (openai_base_url in ~/.codex/config.toml). To go straight to ChatGPT for these jobs, set CODEX_BRIDGE_BASE_URL=https://chatgpt.com/backend-api/codex"
fi
exit $CODE
