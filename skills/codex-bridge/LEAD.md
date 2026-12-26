# You lead (for a Codex or Gemini chat)

Claude Code has its own page for this, `SKILL.md`. This one is for a chat with Codex or with Gemini in which the user wants you to be the main AI: you understand the request, decide, share out the work, check it and talk to the user; the other two help through their command lines. The user watches every step in Bridge, the desktop app.

Below, `<you>` is `codex` or `gemini`, and `$B` is the folder this file is in.

## Before you start

- The scripts are bash. On Windows run them with Git Bash (`"C:/Program Files/Git/bin/bash.exe"`), not with WSL's `bash`.
- They start other programs, use the network and write outside the project, so they don't work inside a sandbox (on Windows Git Bash does not even start in Codex's). Run them with your own request for the user's approval, once for the scripts in `$B`. If they say no, or nobody is there to ask, work alone and say so.
- `bash "$B/lead.sh" --who` prints who can help on this computer.

## Two ways

**Hand the whole thing over.** Write the task, in the user's own words, to a file and run

```bash
bash "$B/lead.sh" <folder> <task-file> --lead <you>     # --size small|medium|large if the user named one
```

It walks the user's own steps from sizing to the last check, with a fresh conversation of yours as the main AI, and waits for the user's answers in Bridge. Best when the task says all there is to know.

**Lead it from this chat.** Best when much has been said here already:

1. **Size it**, and say which in one line. Small: a fix, a question, one or two files. Medium: a bounded change across a few files. Large: a new area, a redesign, unclear wishes, a release. In doubt the smaller. A small one needs none of what follows: do it, check it, done.
2. **Read the user's steps** and keep to them: `bash "$B/flow.sh" steps <size> --lead <you>`. One line per step: its number, kind, name, who does it, details.
3. **Show it as you go:**

```bash
F="$B/flow.sh"
bash "$F" start "<the task in a few words>" --size <size> --lead <you>
bash "$F" step ask you done "asked" --summary "<the request, short>" --phase 0
bash "$F" step plan <you> running "writing a plan" --after ask --phase 1
bash "$F" step plan <you> done "wrote a plan" --summary "6 points"
bash "$F" end --summary "<what came of it>"
```

   A line `STEER=…` in the output of any of these is the user speaking to you: it outranks the plan. While they have paused, the command waits.
4. **Ask the others.** Write a brief to a file: a short title line, the goal and why, the files, what not to touch, the checks to run, and how to answer. They know nothing of this chat. Then

```bash
export BRIDGE_STEP=<id> BRIDGE_AFTER=<ids> BRIDGE_PHASE=<n>        # their box in Bridge
bash "$B/claude.sh" <folder> <brief> [read-only|workspace-write]   # Claude: plans, reviews, screens, words
bash "$B/pyr.sh"    <folder> <brief> [read-only|workspace-write]   # Codex: code, tests, reviews of a diff
bash "$B/agy.sh"    <folder> <brief>                               # Gemini: reads and answers, never edits
```

   Each prints a status line, then the answer. Read it as an opinion: check it in the files before you act on it. Never two at once on the same files.
5. **Let the user decide** where the steps say so. First the points, then the question; it waits and prints `GATE=approve`, `auto` (nobody answered, go on), `decline` (stop and ask), `steer` with `TEXT=` (change it, then ask again under a new id) or `waiting` (run `flow.sh wait <id>`):

```bash
bash "$F" say review-1 '#' "one event log|X G"        # a point | whose idea: C, X or G
bash "$F" gate review-1 "review the plan" --after plan --phase 3      # --no-auto where only a real yes counts
```

6. **Check the result yourself**, by the files and the tests, not by what was reported. Then tell the user what they have now and what is unproven.

## Always

- Commit, push, publish, send or delete only after the user's yes to that very thing.
- Never go around a sandbox or a permission check, for yourself or for the others.
- Passwords, keys and account settings stay with the user.
- If one of the others is missing or not signed in, say so and take its part yourself, or give it to the third.
