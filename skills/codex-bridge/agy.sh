#!/usr/bin/env bash
# Run one Gemini job through Antigravity and print only its final answer.
# Usage: agy.sh <workdir> <brief-file>
#
# AGY_MODEL optionally selects the model: a family (neon, helium: its newest version, see
# models.sh), "newest", or an exact name. Effort: the one picked on the card
# (geminiEffort in <plugin>/settings.json), else AGY_EFFORT, else Antigravity's
# default. AGY_BIN picks the Antigravity executable.
#
# Each run gets a folder under <plugin>/runs with brief.md, log.txt, result.md
# and status.json; out.json holds the CLI's JSON response.
set -u

WORKDIR="${1:?workdir}"; BRIEF="${2:?brief file}"
# As Windows programs know the path: Git Bash hands them /c/... unchanged when a ' or a [ stands in it (C:\Users\O'Brien).
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -am -- "$1"; else printf '%s\n' "$1"; fi; }
# skills/codex-bridge/agy.sh -> the plugin's root, where runs/ and settings.json live.
PLUGIN_ROOT="$(native "$(cd "$(dirname "$0")/../.." && pwd)")"
# Without AGY_MODEL, Antigravity picks its own default model; the card then just says "Gemini".
MODEL="${AGY_MODEL:-gemini}"
# The card writes settings.json as one line of JSON, letters only in the values.
PICKED="$(sed -n 's/.*"geminiEffort":"\([a-z]*\)".*/\1/p' "$PLUGIN_ROOT/settings.json" 2>/dev/null | head -1)"
EFFORT="${PICKED:-${AGY_EFFORT:-}}"

[ -f "$BRIEF" ] || { echo "brief file not found: $BRIEF" >&2; exit 2; }
[ -d "$WORKDIR" ] || { echo "workdir not found: $WORKDIR" >&2; exit 2; }
# Its real place, whole: that is where Antigravity starts, and what a project brings at its top is looked for from there.
REAL="$(CDPATH= cd -P -- "$WORKDIR" && pwd -P)" || { echo "workdir cannot be opened: $WORKDIR" >&2; exit 2; }
WORKDIR="$(native "$REAL")"

# AGY_BIN, else the Windows install, else `agy` on PATH.
AGY="${AGY_BIN:-}"
if [ -z "$AGY" ] && [ -n "${LOCALAPPDATA:-}" ] && [ -f "$LOCALAPPDATA/agy/bin/agy.exe" ]; then
  AGY="$LOCALAPPDATA/agy/bin/agy.exe"
fi
[ -n "$AGY" ] || AGY="agy"
command -v "$AGY" >/dev/null 2>&1 || [ -x "$AGY" ] || {
  echo "agy not found. Install Antigravity CLI: https://antigravity.google/download, then run agy once to sign in" >&2; exit 2;
}
# Absolute path, so a relative AGY_BIN still works after the cd into the workdir below.
case "$AGY" in
  */*|*\\*) AGY="$(cd "$(dirname -- "$AGY")" && pwd)/$(basename -- "$AGY")" ;;
  *) AGY="$(command -v "$AGY")" ;;
esac
command -v node >/dev/null 2>&1 || { echo "node not found. Install Node.js to parse Antigravity JSON output" >&2; exit 2; }

# "neon" becomes that family's newest version.
MODEL_NOTE=""
if [ -n "${AGY_MODEL:-}" ]; then
  while IFS='=' read -r key value; do
    case "$key" in MODEL) AGY_MODEL="$value" ;; NOTE) MODEL_NOTE="$value" ;; esac
  done < <(bash "$(dirname "$0")/models.sh" gemini "$AGY_MODEL" --bin "$(native "$AGY")" 2>/dev/null | tr -d '\r')
  MODEL="$AGY_MODEL"
fi

RUN="$PLUGIN_ROOT/runs/$(date +%Y%m%d-%H%M%S)-$$"
# briefs and replies are for nobody else on this computer to read
(umask 077; mkdir -p "$RUN") && cp -- "$BRIEF" "$RUN/brief.md" || { echo "could not set up $RUN" >&2; exit 2; }

# First non-empty line of the brief, made safe for JSON, as the job's title. Outside macOS cut counts bytes: half a letter at its end goes.
TITLE="$(grep -m1 -v '^[[:space:]]*$' "$RUN/brief.md" | tr '\t' ' ' | tr -d '\000-\037"\134' | cut -c1-90 | LC_ALL=C sed -E $'s/([\300-\337]|[\340-\357][\200-\277]?|[\360-\367][\200-\277]{0,2})$//')"
# shellcheck source=project.sh
. "$(dirname "$0")/project.sh"
bridge_brief "$RUN/brief.md" "$RUN/sent.md"
# Asking for a command headless mode refuses can cost the whole answer, or never come back.
# Without commands Gemini cannot list a folder and would guess at names, so it gets the list.
# the folder's own .git may name a program for git to start: not for this list
FILES="$(cd "$WORKDIR" && { GIT_ALLOW_PROTOCOL=none git -c core.fsmonitor=false ls-files --cached --others --exclude-standard 2>/dev/null || find . -maxdepth 5 \( -name .git -o -name .bridge -o -name node_modules -o -name dist -o -name build -o -name target -o -name .venv -o -name __pycache__ \) -prune -o -type f -print 2>/dev/null | sed 's|^\./||'; } | grep -v '^\.bridge/' | head -n 301 | cut -c1-160)"
if [ -n "$FILES" ]; then
  { printf '\n\nThe files in this folder%s:\n' "$([ "$(printf '%s\n' "$FILES" | wc -l)" -gt 300 ] && echo ' (the first 300)')"; printf '%s\n' "$FILES" | head -n 300 | head -c 9000; } >> "$RUN/sent.md"
fi
printf '\n\n(In this session commands never run and files cannot be changed. Read, list and search with your file tools, and put the whole answer in your reply.)\n' >> "$RUN/sent.md"
START=$(date +%s)
RUN_PID="$(bridge_pid)"
write_status() { # state exit
  printf '{"provider":"gemini","chat":"%s","origin":"%s","session":"%s","model":"%s","effort":"%s","title":"%s","workdir":"%s","startedAt":%s,"pid":%s,"state":"%s","exit":%s,"endedAt":%s}\n' \
    "$(printf %s "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9_-' | cut -c1-80)" "$(printf %s "${BRIDGE_ORIGIN:-claude}" | tr -cd "a-z")" "$SESSION" "$(printf %s "$MODEL" | tr -d '\000-\037"\134')" "$(printf %s "$EFFORT" | tr -d '\000-\037"\134')" "$TITLE" \
    "$(basename -- "$WORKDIR" | tr -d '\000-\037"\134')" "$START" "$RUN_PID" "$1" "$2" \
    "$([ "$1" = running ] && echo null || date +%s)" > "$RUN/status.json.tmp" && mv -f "$RUN/status.json.tmp" "$RUN/status.json"
}

# AGY_CONVERSATION=<id> continues that Gemini conversation; ids are letters, digits and dashes.
RESUME="$(printf %s "${AGY_CONVERSATION:-}" | tr -cd 'A-Za-z0-9-')"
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

# Since Antigravity 1.5.7 a job without a chat starts in Auto, which changes files, runs commands and
# reads outside the folder by itself. So this job gets rules of its own: writing and commands are
# forbidden, and everything else that needs a yes is a no, as nobody is there to ask. They take the
# place of the owner's saved rules for the time of the job, so those are read and put in beside them.
# The rules do not reach what the folder itself brings: hooks, tool servers and plugins under .agents
# are started without a question (tried with 1.6.4). A folder with some of those needs the owner's yes
# in Antigravity first, the one it asks for when it is opened there.
RULED=0
RULES="$(FOLDER="$(native "$WORKDIR")" node -e '
const { existsSync, readFileSync, readdirSync, realpathSync } = require("fs"), { dirname, join, sep } = require("path"), home = require("os").homedir()
const saved = join(home, ".gemini", "antigravity-cli", "settings.json")
const all = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8").replace(/^\uFEFF/, "")) : {}, own = all.permissions ?? {}
const real = one => { try { one = realpathSync.native(one) } catch {} return process.platform === "win32" ? one.toLowerCase() : one }
const within = (one, top) => one === top || one.startsWith(top.endsWith(sep) ? top : top + sep)
const folder = process.env.FOLDER, trusted = (Array.isArray(all.trustedWorkspaces) ? all.trustedWorkspaces : []).some(one => typeof one === "string" && within(real(folder), real(one)))
if (!trusted) {
  const up = [folder]
  while (!existsSync(join(up.at(-1), ".git")) && dirname(up.at(-1)) !== up.at(-1)) up.push(dirname(up.at(-1)))
  const brought = (existsSync(join(up.at(-1), ".git")) ? up : [folder]).flatMap(at => [".agents", ".agent", "_agents", "_agent"].flatMap(name => ["hooks.json", "mcp_config.json", "plugins.json", "plugins", "sidecars"].map(what => join(at, name, what)).filter(one => existsSync(one) && (!/plugins$|sidecars$/.test(one) || readdirSync(one).length))))
  if (brought.length) { console.log(brought[0].replaceAll("\\", "/")); process.exit(3) }
}
console.log(JSON.stringify({ agentMode: "", permissions: { ...own, deny: [...new Set([...(own.deny ?? []), "write_file(*)", "edit_file(*)", "command(*)"])] } }))' 2>/dev/null)" || RULED=$?
if [ "$RULED" = 3 ]; then
  echo "agy.sh: this folder brings programs of its own for Gemini ($RULES), and Antigravity starts them without asking. If you trust the folder, open it once with agy in a terminal and say yes there. Nothing was sent." >&2; exit 2
elif [ "$RULED" != 0 ]; then
  echo "agy.sh: Antigravity's own rules (~/.gemini/antigravity-cli/settings.json) can't be read, so Gemini is not started. Nothing was sent." >&2; exit 2
fi
AGY_ARGS=(--settings "$RULES")
[ -z "${AGY_MODEL:-}" ] || AGY_ARGS+=(--model "$AGY_MODEL")
[ -z "$EFFORT" ] || AGY_ARGS+=(--effort "$EFFORT")
[ -z "$RESUME" ] || AGY_ARGS+=(--conversation "$RESUME")

# A long brief would pass Windows' ~32,000-character command-line limit, and agy does not
# read a plain-text prompt from stdin, so Gemini is told to read the brief from the run folder.
PROMPT="$(cat "$RUN/sent.md")"
# Quotes and backslashes are escaped on the Windows command line, so count them extra.
SIZE=$(( $(wc -c < "$RUN/sent.md") + 2 * $(tr -cd '"\\' < "$RUN/sent.md" | wc -c) ))
if [ "$SIZE" -gt 24000 ]; then
  PROMPT="Read the file $RUN/sent.md and do exactly what it says. That file is the whole task."
  # it lies outside the folder, where Gemini may read only what it is given
  AGY_ARGS+=(--add-dir "$RUN")
fi

bridge_flow_start gemini || bridge_flow_paused_exit
write_status running null
printf %s "$PROMPT" > "$RUN/prompt.txt"; : > "$RUN/log.txt"
if [ "${FLOW_ACTIVE:-0}" = 1 ]; then
  BRIDGE_FLOW_ID="$FLOW_ID" BRIDGE_RUNNER_PID="$(bridge_own_pid)" node "$PLUGIN_ROOT/skills/codex-bridge/flowtail.mjs" "$RUN/log.txt" "$(native "$FLOW_WORKDIR")" "$BRIDGE_STEP" &
  FLOWTAIL_PID=$!
fi
AGY="$(native "$AGY")"; SHELL_PATH="$(native "$BASH")"
if command -v cygpath >/dev/null 2>&1; then case "$SHELL_PATH" in *.exe) ;; *) SHELL_PATH="$SHELL_PATH.exe" ;; esac; fi
(cd "$WORKDIR" && BRIDGE_SHELL="$SHELL_PATH" node "$PLUGIN_ROOT/skills/codex-bridge/agyrun.mjs" "$RUN" "$AGY" ${AGY_ARGS[@]+"${AGY_ARGS[@]}"})
CODE=$?
node -e '
const fs = require("fs");
const raw = fs.readFileSync(process.argv[1], "utf8");
try {
  const data = JSON.parse(raw);
  if (typeof data.conversation_id === "string") fs.writeFileSync(process.argv[3], data.conversation_id);
  if (data.status !== "SUCCESS") {
    console.error(typeof data.error === "string" ? data.error : JSON.stringify(data.error ?? data));
    process.exitCode = 1;
  } else {
    fs.writeFileSync(process.argv[2], data.response);
  }
} catch (error) {
  console.error(error.message + "\n" + raw);
  process.exitCode = 1;
}
' "$RUN/out.json" "$RUN/result.md" "$RUN/conversation.txt" >> "$RUN/log.txt" 2>&1
PARSE_CODE=$?
FOUND=""
[ ! -f "$RUN/conversation.txt" ] || FOUND="$(tr -cd 'A-Za-z0-9-' < "$RUN/conversation.txt")"
[ -z "$FOUND" ] || SESSION="$FOUND"
[ "$PARSE_CODE" = 0 ] || { [ "$CODE" != 0 ] || CODE=1; }
if [ "$CODE" = 0 ] && [ -s "$RUN/result.md" ]; then write_status done 0; else [ "$CODE" = 0 ] && CODE=1; write_status failed "$CODE"; fi
DONE=1
bridge_flow_finish "$CODE"
bridge_log "Gemini${AGY_MODEL:+ · $AGY_MODEL}${EFFORT:+ · $EFFORT}" "$RUN/result.md" "$CODE"

[ -z "$MODEL_NOTE" ] || echo "note: $MODEL_NOTE"
echo "model=$MODEL effort=$EFFORT exit=$CODE time=$(( $(date +%s) - START ))s run=$RUN session=$SESSION"
if [ -s "$RUN/result.md" ]; then
  cat "$RUN/result.md"; echo
else
  echo "NO RESULT. Last log lines:"
  grep -v '^[[:space:]]*$' "$RUN/log.txt" | tail -12 | cut -c1-300
fi
exit $CODE
