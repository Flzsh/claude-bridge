<p align="center">
  <img src="app/assets/icon.svg" width="88" alt="The Bridge logo: a terminal prompt whose arrow is three squares, for Claude, Gemini and Codex">
</p>

<h1 align="center">Bridge</h1>

<p align="center"><b>Claude leads, Codex builds, Gemini double-checks, and you watch all three at work.</b><br>
A Claude Code plugin and a desktop app, on the subscriptions you already have.</p>

<p align="center">
  <img alt="Version 0.7.0" src="https://img.shields.io/badge/version-0.7.0-d97757?style=flat-square">
  <img alt="A Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-151413?style=flat-square">
  <img alt="Code: MIT license" src="https://img.shields.io/badge/code-MIT-5f6f45?style=flat-square">
  <img alt="Characters: CC BY-NC-SA 4.0" src="https://img.shields.io/badge/characters-CC%20BY--NC--SA%204.0-7a5fc0?style=flat-square">
</p>

<p align="center">
  <img src="docs/images/bridge-building.jpg" width="820" alt="The Bridge app: a workflow as a building with a floor for each finished step, Claude and GPT at work on its roof, Gemini waiting on the desktop">
</p>

Bridge lets Claude hand routine work to OpenAI Codex, so your ChatGPT plan does the token-heavy work and your Claude usage goes further, without lowering quality. It can also ask Gemini (through Google's Antigravity CLI) for an independent second plan and a review of interaction and copy. The three share a project folder, so what one learns the others see.

**On your desktop the three are characters.** Whoever really works stands at a desk, and every finished step becomes a floor of a building, on top of the last one. Turn them off and Bridge works the same without them.

The desktop app, also called **Bridge**, is the command center: every workflow, in any folder or session, runs live in its own tab, lane by lane. You review a plan when it is ready (it carries on by itself after 30 seconds), and steer, pause or decline at any point. A companion bar keeps every workflow in view over your other windows, and the same picture sits in a pane beside the chat in Claude Code.

<table>
  <tr>
    <td width="42%"><img src="docs/images/pets-building.webp" alt="Claude, GPT and Gemini finish a step and lay the next floor of the building together"></td>
    <td><img src="docs/images/bridge-workflows.jpg" alt="The Workflows page: six ready-made workflows as buildings, and the steps of the one in use"></td>
  </tr>
  <tr>
    <td align="center"><sub>A step is done: the three lay its floor</sub></td>
    <td align="center"><sub>Ready-made workflows, or your own</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="36%"><img src="docs/images/bridge-drawn.png" alt="The Bridge app in its hand-drawn look: lanes for You, Claude, Gemini and Codex, and the steps joined by lines"></td>
    <td width="36%"><img src="docs/images/bridge-terminal.png" alt="The Bridge app in its terminal look, showing a workflow's steps by lane"></td>
    <td><img src="docs/images/pane.png" alt="The Bridge pane beside the chat in Claude Code, on dark and on white"></td>
  </tr>
  <tr>
    <td align="center"><sub>The hand-drawn look</sub></td>
    <td align="center"><sub>The terminal look</sub></td>
    <td align="center"><sub>The pane beside the chat</sub></td>
  </tr>
</table>

<details>
<summary><b>What's new</b></summary>

- **0.7.0** Claude, GPT and Gemini on your desktop; the Building look; ready-made workflows, your own, and an AI to shape one; always the newest models, by name; the pane keeps to the chat it sits beside. On its first start after the update Bridge shows the Building look, puts the companion bar away and follows the newest version of the model you had picked; each can be set back in the settings.
- **0.6.5** With more than one Codex account, Claude can pick the account for each job by what the job is for.
- **0.6.4** The pane has a tab for each workflow and follows the one your chat runs; Codex jobs can run on more than one ChatGPT account, picked in Bridge.
- **0.6.3** Ask Codex from the pane opens Bridge on its Codex page; a companion switch you can see; the companion stays above other windows.
- **0.6.2** Bridge in the Start menu; the companion always on; the pane on white; the drawn look's tabs fixed.
- **0.6.0** The steps of each workflow size are yours to edit.
- **0.5.0** Every workflow at once, in tabs, and the companion as a deck.
- **0.4.0** The Bridge pane beside the chat in Claude Code.
- **0.3.0** The shared project and the Bridge app.

</details>

```
Claude (plans, routes, checks the result, writes the frontend)
  ├─> Codex CLI (GPT model on your ChatGPT plan): bounded blocks, diff reviews
  └─> Gemini via Antigravity CLI (optional): second plan, interaction and copy review
```

## The workflow

Claude sizes every task first and tells you which size it picked; you can change it.

- **Small** (a fix, a question, a quick change): Claude alone. Ask, Do, Check.
- **Medium** (a bounded feature across a few files): Claude plans and leads; Codex builds one bounded block or reviews the diff once; Gemini takes a quick look where it helps. Ask, Plan, Build, Review, Check & ship.
- **Large** (a new area, a redesign, unclear requirements, a release): the full flow.
  1. You say what you want.
  2. Claude writes a plan; Gemini writes its own without seeing Claude's.
  3. Claude merges them item by item, marking whose idea was adopted and why the other wasn't. You decide.
  4. Claude defines the interfaces and the acceptance checks, hands self-contained backend tasks to Codex, and writes the UI and other design-sensitive code itself.
  5. Gemini reviews the interaction and copy; Codex reviews the diff, at most two rounds.
  6. Claude runs the checks.

In every size nothing is committed, pushed or published without your yes. Without Antigravity CLI, Gemini's parts are skipped.

These are the default steps, called **Everyday**. On Bridge's **Workflows** page you can:

- **use a ready-made one**: Everyday, Quick, Careful, Codex builds, Looks first or Claude alone;
- **make your own**: change any step, save the result under a name, and swap back whenever you like (steps you never saved are kept as "Mine");
- **let an AI shape it**: say how you like to work, and Claude, Codex or Gemini suggests the steps. The changed ones are marked, and nothing changes until you take it.

(In the two older looks the steps are under **Settings › Steps**.) Click a step to set who does it, how much Codex builds, how many review rounds, and whether you review after it (a review that carries on after the wait, or one that needs your yes); add, move or remove steps. "Ask" stays first and "Check & ship" last, Claude always plans, merges and checks, and Gemini never builds (it can't edit files). Your steps are saved in `workflow.json` in the plugin folder; the app, the companion and the Claude Code pane show them, and Claude follows them (`flow.sh steps <size>` prints them).

## What's inside

The plugin has five parts:

- **A skill** that tells Claude what to hand off (edits, tests, code reading, reviews), what to keep (hard problems, design taste, anything that publishes or touches secrets), how to brief Codex, and to check every result before showing it to you.
- **A job script** (`skills/codex-bridge/pyr.sh`) that runs one Codex job and gives Claude only Codex's final answer, not the long log.
- **A Gemini script** (`skills/codex-bridge/agy.sh`) that runs one Gemini job through Antigravity CLI. Gemini answers in text only: it can read files but cannot edit them or run commands, and the script never bypasses Antigravity's permission checks.
- **The Bridge pane** beside the chat (`/codex` opens it), drawn in the app's look, terminal or hand-drawn. It shows the whole workflow on top, every step in its lane, and the step in focus below (what it is doing, or the review's points and countdown). Approve, pause or decline a review there; anything you want to say (a workflow to start, a note to steer, a change to a review) goes in the chat beside it. With no workflow it shows how one goes, the last workflow and the recent Codex and Gemini runs; click a run for its brief and reply. **Ask Codex ↗** opens Bridge on its Codex page with the box addressed to Codex, to ask it straight without Claude in between. It is laid out for the pane's width, wide or narrow. With several workflows running (in any folder or chat) it has a tab for each: it follows the one your chat runs, and a click shows another, until your chat starts a new one. Its buttons act on the workflow shown. In the terminal look it sits on dark or on white (for Claude Code's light theme): set "Claude pane" in Bridge's settings.
- **The Bridge app** (below), with the console as a fallback inside Claude Code for terminal and SSH use.

## The Bridge app

The command center for the three agents. You start in Claude as always; when Claude runs a workflow, Bridge shows it live:

- **The flow**: lanes for You, Claude, Gemini and Codex, a box per step going down the page, lines between the steps that follow each other. Whatever is working right now is highlighted and shows what it is doing and how far it has got. Click a step to open it.
- **The review**: when a plan is ready, Bridge tells you (a notice, and the companion bar) and waits 30 seconds. Approve, pause, steer (type what to change) or decline; with no answer it carries on with the plan. Anything that pushes or publishes waits for a real yes.
- **The tabs**: one per workflow, in whatever folder or Claude Code session it runs, in the order they started. Each says whether its workflow is working, waiting for you, paused or done, and where it runs. Ctrl+Tab and Ctrl+1..9 switch, Ctrl+W hides a tab (the workflow keeps running; it comes back when it needs you), Ctrl+Shift+T brings the last one back. Each workflow keeps its own pause, answers and notes, so two in one folder stay apart.
- **The steer box** at the bottom: plain text goes to Claude (picked up at its next step while it works, or as a new prompt when it is idle); start with `@codex` or `@gemini` to ask that agent directly, and its run appears in its lane.
- **The side pane**: the selected step (progress, brief, result), a page per agent, and the settings (folder, look, the Claude Code pane on dark or white, companion, Codex model and effort, whether Codex may edit files).
- **Three looks**: Building (the usual one), a hand-drawn one and a terminal program. Switch with Ctrl+T or in the settings. The Building look has a page each for the workflow as a building, all your workflows as a town, the ready-made and own workflows, the team (what each has used, and the model, effort and account where there is a choice) and the settings.
- **The companion bar**: a small bar that floats over other windows, with Approve and Pause right in it. Turn it on in the settings: always (close Bridge's window and the bar stays), or only while work runs. Right-click it to open Bridge again or quit. Hover it for the steps and the latest events. With several workflows it is a deck: the one that needs you is on top, the others peek behind it, and the count on its corner brings the next one up. Its buttons answer the card on top; click the card to open its tab. Since 0.7.0 it starts off, because the characters on the desktop show the same.
- **The review queue**: when reviews that carry on by themselves wait in several workflows at once, only the one on top counts down; the others wait their turn and get their full 30 seconds when it comes, so nothing is approved while you can't see it.

### The three on your desktop

One, two or all three of Claude, GPT and Gemini, over your other windows. They follow the real workflow, or are simply company when nothing runs.

- **At work**, whoever is running stands at a desk and does what the step is: reads, plans, builds, tests, reviews, waits for you. Two or three on the same step work on one floor together. When it is done they lay it, on top of the last one's or yours. There are 32 floor designs: five each for Claude, GPT, Gemini and you, and twelve for floors made together.
- **Hover** for what she is doing, her usage (5 hours, week, and when they reset) and how full her context is.
- **Click** and she does something: more than twenty everyday acts each, and about as many working ones, never the same twice in a row.
- **Drag** her anywhere; hair, sleeves and tail swing with the move. Hold her against the left or right edge of the screen and she hides in the wall with only a part showing; pull her out again.
- **Mouse wheel** over her for her size, or set each one's and the team's in the menu.
- **Right-click** for the menu: who is out, size, build together or each alone, follow the real work, stay where dropped, quiet, clicks go through, hide in full screen (Windows), break reminder.
- **Keyboard and mouse** (off at first, Windows only): one of them presses the keys you press and follows your mouse. The keys show on her board, **passwords too**, so turn it off before you share your screen. Keys are only shown, never saved or sent.
- When a review waits for you, she asks, and you can answer right there. They fall asleep after ten minutes without you.

They are drawn live on the graphics chip. On a laptop with Intel graphics, all three took 2 to 9 % of the processor and about 1.1 GB of memory together, one alone under 1 % and about 500 MB more than none.

Claude writes the flow with `skills/codex-bridge/flow.sh` (the skill says when); Codex and Gemini runs join it by themselves. Everything is in `.bridge/flow.jsonl` in your project, one line per event, plus `.bridge/control/` for your answers. These hold what the agents searched for and ran, so Bridge keeps them out of your commits (a `.bridge/.gitignore`, unless you have one there).

Open it with **Open app** on the pane or `/bridge`. On Windows it also adds itself to the Start menu the first time it opens: search for **Bridge** to open it like any app, or pin it to the taskbar from there. Opened that way after a plugin update, it builds itself again first. Set it up once (it needs Node.js):

```bash
cd <plugin folder>/app
npm ci
```

`/bridge` says where the plugin folder is if the app isn't set up yet. The app runs from the plugin folder; there is no installer (the Start menu entry points there).

## The console

`/bridge console` opens a pane beside the chat that works like a small terminal for Codex and Gemini, for when the app can't open (a terminal or SSH session, or before the app is set up); in the desktop app, Codex and Gemini are asked in Bridge itself. Its top row picks who answers, the Codex model, the effort and whether Codex may edit files. Type a prompt and press Enter; a follow-up continues the same conversation until `/new`.

| Command | Does |
|---|---|
| `/codex`, `/gemini` | switch who answers |
| `/new` | start a fresh conversation |
| `/model <name>` | Codex model: `sol` or `astra` for the newest of that family, or an exact name |
| `/effort <level>` | effort for the current AI, or `default` |
| `/mode read` / `/mode write` | whether Codex may edit files in the folder |
| `/stop` | stop the running prompt |
| `/project`, `/project start <goal>` | show or start the shared project |
| `/note <text>` | add a note to the shared log |
| `/claude [text]` | ask Claude with the last reply attached; alone, put the last reply in your prompt box |
| `/stage <step>` | move the workflow (ask, plan, merge, decide, build, review, ship), or `next` |
| `/size <size>` | how much workflow: `small`, `medium` or `large` |
| `/clear`, `/help` | clear the transcript, list commands |

Every console prompt, in the app or the pane, runs through the job scripts, so it shows in the run list.

## The shared project

So that Claude, Codex and Gemini work from the same facts, a project lives in a `.bridge/` folder in your working folder:

- `project.md`: the goal, who does what (Claude leads, plans, writes the UI and checks; Codex takes self-contained backend tasks and reviews diffs; Gemini writes the second plan and reviews copy; you decide), decisions and open questions.
- `log.md`: what each agent was asked and answered, plus your notes and Claude's handoffs.

Start one from the app's Workflow screen, or `/project start <goal>` in a console. From then on every Codex and Gemini job is told to read both files, and its reply is added to the log; Claude's skill tells it to read them before working and to record decisions. Add `.bridge/` to `.gitignore` if you don't want the project committed either. `BRIDGE_PROJECT=off` leaves a job out.

## Requirements

- Claude Code (terminal or desktop app).
- The Codex CLI, signed in with your ChatGPT account:

  ```bash
  npm install -g @openai/codex
  codex login
  ```

  On Windows, if the Codex desktop app is installed, the script uses the Codex CLI bundled with it, which is often newer than an old npm install.
- `bash`. On Windows that is Git Bash, which Claude Code already uses.
- Optional, for Gemini: [Antigravity CLI](https://antigravity.google/download), signed in once by running `agy` (a personal Google account; Google AI Pro raises its limits), and `node` on PATH to read its replies. Gemini CLI no longer serves personal accounts.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install codex-bridge --marketplace Flzsh/claude-bridge
```

From a shell:

```bash
claude plugin install codex-bridge --marketplace Flzsh/claude-bridge
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `Flzsh/claude-bridge`, then Add plugin.

Answer `y` to add the marketplace and pick the user scope. The band appears in sessions started after the install.

## Choosing the model

By default jobs run on the newest Sol at `high` reasoning effort, which suits a ChatGPT Plus quota. No version is written down anywhere: Bridge asks Codex and Antigravity which models each account offers (`skills/codex-bridge/models.sh list` shows it), so a family name such as `sol`, `astra` or `neon` is always its newest version, and when a newer one is only on another account, the job says so. The skill has a short reference (from Artificial Analysis) that Claude checks before picking another model or effort for a job. To change the defaults, set these in the `env` block of `~/.claude/settings.json`:

```json
{
  "env": {
    "CODEX_BRIDGE_MODEL": "astra",
    "CODEX_BRIDGE_EFFORT": "high"
  }
}
```

`CODEX_BIN` points the script at a specific `codex` executable.

**More than one ChatGPT account or workspace** (say Plus and a Business seat): give each its own Codex sign-in folder, then pick which one jobs run on in Bridge: **Team › GPT › Account** (**Settings › Codex account** in the older looks). Codex's own sign-in (`~/.codex`) is "main"; for another, sign in once with `CODEX_HOME` set to a `~/.codex-<name>` folder and choose that workspace when asked. In PowerShell (`codex.cmd`, since Windows often blocks `codex` there as a script):

```powershell
$env:CODEX_HOME = "$HOME\.codex-business"; codex.cmd login; Remove-Item Env:CODEX_HOME
```

Pick **auto** there and Claude chooses the account for each job by what it is for (`accounts.sh describe <name> "…"`, or just tell Claude), says which and why, and uses the fallback account where none fits. It chooses by the job alone, never by how much an account has left, and a fixed pick always wins.

Each job's line on the Codex card ends with the account it ran on. A conversation stays with the account it started on: after a switch, the next prompt starts a new one. Without Bridge, `CODEX_BRIDGE_ACCOUNT=<name>` picks it for one job.

If your `~/.codex/config.toml` sends Codex through a local proxy (`openai_base_url`) that refuses it, a failed job prints a hint. Set `CODEX_BRIDGE_BASE_URL` to `https://chatgpt.com/backend-api/codex` to send this plugin's jobs straight to ChatGPT; your config file is left alone.

For Gemini, set these in the same `env` block if needed: `AGY_BIN` points at a specific `agy` executable; `AGY_MODEL` and `AGY_EFFORT` override Antigravity's defaults by passing `--model` and `--effort`.

## How a job runs

1. Claude writes a short brief: a title line, the goal, the files involved, what not to touch, the checks to run, and the reply format.
2. `pyr.sh <workdir> <brief-file> [read-only|workspace-write]` runs `codex exec` in that folder with that sandbox. It never uses full access.
3. The run is saved in the plugin's `runs/` folder (brief, log, reply, status), which is what the band, the app and the console read.
4. Claude reads the reply, checks the diff and runs the checks itself. If the work is wrong it sends one correction, then finishes the job itself.

Bridge has no server and sends nothing anywhere itself: the only traffic is Codex's, Antigravity's and Claude Code's own. What it saves stays on your computer: `runs/`, `status/` (what Claude is doing and in which folder, how much of each plan is used, the model lists) and your settings.

## License and credits

The code, and all art without the three characters in it, is [MIT](LICENSE). The app's reading font is [Literata](https://github.com/googlefonts/literata), under the [SIL Open Font License 1.1](https://openfontlicense.org).

**The three characters are not.** Their pictures come from [CrossPet](https://github.com/lokicorvus/crosspet) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): credit them, no commercial use, share changes under the same license. GPT's design is by **ZipZipPipe** (Bilibili); Claude's and Gemini's are popular community designs. Only the three pictures were taken; every movement, scene, prop, floor and line of code was made for Bridge. The pictures and their full credits are in [`app/cast`](app/cast/LICENSE.md). The two pictures of them on this page carry the same license.

This is a fan project, made for fun and not for sale. It is not made, approved or sponsored by Anthropic, OpenAI or Google; their product names are their trademarks.
