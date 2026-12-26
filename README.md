<p align="center">
  <img src="app/assets/icon.svg" width="88" alt="The Bridge logo: a terminal prompt whose arrow is three squares, for Claude, Gemini and Codex">
</p>

<h1 align="center">Bridge</h1>

<p align="center"><b>Claude leads, Codex builds, Gemini double-checks, and you watch all three at work.</b><br>
Or let Codex or Gemini lead: any of the three can be the main one.<br>
A Claude Code plugin and a desktop app, on the subscriptions you already have.</p>

<p align="center">
  <img alt="Version 0.8.0" src="https://img.shields.io/badge/version-0.8.0-d97757?style=flat-square">
  <img alt="A Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-151413?style=flat-square">
  <img alt="Code: MIT license" src="https://img.shields.io/badge/code-MIT-5f6f45?style=flat-square">
  <img alt="Characters: CC BY-NC-SA 4.0" src="https://img.shields.io/badge/characters-CC%20BY--NC--SA%204.0-7a5fc0?style=flat-square">
</p>

<p align="center">
  <img src="docs/images/bridge-building.jpg" width="820" alt="The Bridge app: a workflow as a building with a floor for each finished step, Claude and GPT at work on its roof, Gemini waiting beside it">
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
    <td width="43%"><img src="docs/images/cards-menus.jpg" alt="The card and the menu of each character: a book and a bookcase for Claude, the night sky for GPT, a stage for Gemini"></td>
    <td><img src="docs/images/pane.webp" alt="The Bridge pane beside the chat in Claude Code by day, at dusk and at night: a step at work, a review that waits for you, a finished workflow"></td>
  </tr>
  <tr>
    <td align="center"><sub>Each has a card and a menu of her own</sub></td>
    <td align="center"><sub>The pane beside the chat</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/images/bridge-drawn.png" alt="The Bridge app in its hand-drawn look: lanes for You, Claude, Gemini and Codex, and the steps joined by lines"></td>
    <td><img src="docs/images/bridge-terminal.png" alt="The Bridge app in its terminal look, showing a workflow's steps by lane"></td>
  </tr>
  <tr>
    <td align="center"><sub>The hand-drawn look</sub></td>
    <td align="center"><sub>The terminal look</sub></td>
  </tr>
</table>

<details>
<summary><b>What's new</b></summary>

- **0.8.0** You can play with the three: stroke, tickle, press or throw them, stack them, let them hug. Each has her card and her menu in her own world, and her own ways of laying a floor, so no two buildings look alike. Every animation was gone through again: hands that hold, things that weigh something. Any of the three can be the main AI, also with no chat open. The pane beside the chat and the companion bar show the same town as the app. A Gemini request that goes silent is started again, the app closes cleanly with the characters out, and they take less memory. A project you did not write yourself can no longer answer a review, and a Gemini job can only read: update if you use 0.7.0.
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

### The main AI

Claude, Codex or Gemini: pick it in Bridge under **Team › Main AI**, or on the start card. The main one sizes the task, plans, merges the plans, shares out the build, does the last check and brings you the reviews; the other two help through their command lines, and the default steps rearrange themselves around it.

- **From Bridge**: type what you want in the box. With Codex or Gemini as the main one no Claude Code chat is needed; with Claude it goes to your open chat, or to Claude Code's own command line when that is signed in (run `claude` in a terminal once; the desktop app's sign-in does not count for it).
- **From a terminal**: `skills/codex-bridge/lead.sh <folder> <task-file> --lead codex`. `lead.sh --who` prints who can work on this computer.
- **From a Codex or Gemini chat**: tell it to read `skills/codex-bridge/LEAD.md` in the plugin folder and work that way. It asks you once to let the scripts run outside its sandbox.

Gemini can lead but not build: Bridge lets it read files, never change them, so Codex or Claude builds for it. An AI that is not signed in is left out, and its part goes to one that is.

These are the default steps, called **Everyday**. On Bridge's **Workflows** page you can:

- **use a ready-made one**: Everyday, Quick, Careful, Codex builds, Looks first or Claude alone;
- **make your own**: change any step, save the result under a name, and swap back whenever you like (steps you never saved are kept as "Mine");
- **let an AI shape it**: say how you like to work, and Claude, Codex or Gemini suggests the steps. The changed ones are marked, and nothing changes until you take it.

(In the two older looks the steps are under **Settings › Steps**.) Click a step to set who does it, how much Codex builds, how many review rounds, and whether you review after it (a review that carries on after the wait, or one that needs your yes); add, move or remove steps. "Ask" stays first and "Check & ship" last, the main AI always plans, merges and checks, and Gemini never builds (it only reads). Your steps are saved in `workflow.json` in the plugin folder; the app, the companion and the Claude Code pane show them, and Claude follows them (`flow.sh steps <size>` prints them).

## What's inside

The plugin has six parts:

- **A skill** that tells Claude what to hand off (edits, tests, code reading, reviews), what to keep (hard problems, design taste, anything that publishes or touches secrets), how to brief Codex, and to check every result before showing it to you.
- **A job script** (`skills/codex-bridge/pyr.sh`) that runs one Codex job and gives Claude only Codex's final answer, not the long log.
- **A Gemini script** (`skills/codex-bridge/agy.sh`) that runs one Gemini job through Antigravity CLI. Gemini answers in text only: every job gets rules that let it read files and forbid editing them and running commands, whatever mode Antigravity is set to. A folder that brings hooks, tool servers or plugins of its own for Gemini waits for your yes in Antigravity first, since those would start without a question.
- **A conductor** (`skills/codex-bridge/lead.sh`, with `claude.sh` for Claude's own command line) that walks a whole workflow with any of the three as the main AI.
- **The Bridge pane** beside the chat (`/codex` opens it), drawn in the app's look: the building in its town, terminal or hand-drawn. It shows the whole workflow on top, every step in its lane, and the step in focus below (what it is doing, or the review's points and countdown). Approve, pause or decline a review there; anything you want to say (a workflow to start, a note to steer, a change to a review) goes in the chat beside it. With no workflow it shows how one goes, the last workflow and the recent Codex and Gemini runs; click a run for its brief and reply. **Ask Codex ↗** opens Bridge on its Codex page with the box addressed to Codex, to ask it straight without Claude in between. It is laid out for the pane's width, wide or narrow. With several workflows running (in any folder or chat) it has a tab for each: it follows the one your chat runs, and a click shows another, until your chat starts a new one. Its buttons act on the workflow shown. In the terminal look it sits on dark or on white (for Claude Code's light theme): set "Claude pane" in Bridge's settings.
- **The Bridge app** (below), with the console as a fallback inside Claude Code for terminal and SSH use.

## The Bridge app

The command center for the three agents. Start in your Claude Code chat, or right in Bridge; either way it shows the workflow live:

- **The flow**: lanes for You, Claude, Gemini and Codex, a box per step going down the page, lines between the steps that follow each other. Whatever is working right now is highlighted and shows what it is doing and how far it has got. Click a step to open it.
- **The review**: when a plan is ready, Bridge tells you (a notice, and the companion bar) and waits 30 seconds. Approve, pause, steer (type what to change) or decline; with no answer it carries on with the plan. Anything that pushes or publishes waits for a real yes.
- **The tabs**: one per workflow, in whatever folder or Claude Code session it runs, in the order they started. Each says whether its workflow is working, waiting for you, paused or done, and where it runs. What finds no room with its name is behind the last one, which opens the list. Ctrl+Tab and Ctrl+1..9 switch, Ctrl+W hides a tab (the workflow keeps running; it comes back when it needs you), Ctrl+Shift+T brings the last one back. Each workflow keeps its own pause, answers and notes, so two in one folder stay apart.
- **The steer box** at the bottom: plain text goes to the main AI (picked up at its next step while it works, or as a new task when it is idle); start with `@codex`, `@gemini` or `@claude` to ask that agent directly, and its run appears in its lane.
- **The side pane**: the selected step (progress, brief, result), a page per agent, and the settings (folder, look, the Claude Code pane on dark or white, companion, Codex model and effort, whether Codex may edit files).
- **Three looks**: Building (the usual one), a hand-drawn one and a terminal program. Switch with Ctrl+T or in the settings. The Building look has a page each for the workflow as a building, all your workflows as a town, the ready-made and own workflows, the team (what each has used, and the model, effort and account where there is a choice) and the settings.
- **The companion bar**: a small bar that floats over other windows, with Approve and Pause right in it. Turn it on in the settings: always (close Bridge's window and the bar stays), or only while work runs. Right-click it to open Bridge again or quit. Hover it for the name of the step and its buttons. With several workflows it is a deck: the one that needs you is on top, the others peek behind it, and the count on its corner brings the next one up. Its buttons answer the card on top; click the card to open its tab. Since 0.7.0 it starts off, because the characters on the desktop show the same.
- **The review queue**: when reviews that carry on by themselves wait in several workflows at once, only the one on top counts down; the others wait their turn and get their full 30 seconds when it comes, so nothing is approved while you can't see it.

### The three on your desktop

One, two or all three of Claude, GPT and Gemini, over your other windows. They follow the real workflow, or are simply company when nothing runs.

- **At work**, whoever is running stands at a desk and does what the step is: reads, plans, builds, tests, reviews, waits for you. Two or three on the same step work on one floor together. When it is done they lay it, on top of the last one's or yours. There are 32 floor designs (five each for Claude, GPT, Gemini and you, twelve for floors made together) and nineteen ways of laying one: Claude writes, prints or weaves hers, GPT grows it from crystals or a star map, Gemini sprays it or pulls the curtain from it.
- **Hover** for her card: what she is doing, her usage (5 hours, week, and when they reset) and how full her context is, in her own world: an open book for Claude, the night sky for GPT, a concert screen for Gemini.
- **Click** and she does something: about twenty-five everyday acts each, and about twenty working ones, never the same twice in a row.
- **Stroke her hair, tickle her, press her, throw her.** She flies, lands and has an opinion.
- **Drag** her anywhere; hair, sleeves and tail swing with the move. Hold her against the left or right edge of the screen and she hides in the wall with only a part showing; pull her out again.
- **Stack and hug**: put one on another's head, or pick it in the menu, for two or for all three.
- **Mouse wheel** over her for her size, or set each one's and the team's in the menu.
- **Right-click** for her menu: who is out, size, open Bridge, hug, stack, step aside. Under **More**: follow the real work, build together or each alone, stay where dropped, keyboard and mouse, quiet, clicks go through, hide in full screen (Windows), what she does in her free time, a break reminder, and Quit Bridge.
- **Keyboard and mouse** (off at first, Windows only): one of them presses the keys you press and follows your mouse. The keys show on her board, **passwords too**, so turn it off before you share your screen. Keys are only shown, never saved or sent.
- When a review waits for you, she asks, and you can answer right there. They fall asleep after ten minutes without you.

They are drawn live on the graphics chip. On a laptop with Intel graphics, all three took 4 to 5 % of the processor (up to 9 % just after they come out) and one alone 1 to 3 %. The whole app then took about 800 MB of memory with all three, 430 MB with one and 215 MB with none.

Claude writes the flow with `skills/codex-bridge/flow.sh` (the skill says when); Codex and Gemini runs join it by themselves. Everything is in `.bridge/flow.jsonl` in your project, one line per event, plus `.bridge/control/` for your answers. These hold what the agents searched for and ran, so Bridge keeps them out of your commits (a `.bridge/.gitignore`, unless you have one there).

Open it with **Open app** on the pane or `/bridge`. On Windows it also adds itself to the Start menu the first time it opens: search for **Bridge** to open it like any app, or pin it to the taskbar from there. Opened that way after a plugin update, it builds itself again first. How to set it up once is under [Install](#install). The app runs from the plugin folder; there is no installer (the Start menu entry points there).

**Only the three on your desktop?** They need neither Claude Code nor any other AI program, only [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.12 or newer:

```bash
git clone https://github.com/Flzsh/claude-bridge
cd claude-bridge/app
npm ci
node launch.js
```

In PowerShell write `npm.cmd ci`. Close the window and they stay. On Windows, Bridge is in the Start menu from then on.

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

## Which computers

Made and tested on one Windows 11 laptop. The other rows come from reading the documentation of Electron, Node.js and Claude Code; nobody has tried them yet. If you do, please open an issue and say what you saw.

| | Plugin, scripts and pane | The Bridge app | The three on your desktop |
|---|---|---|---|
| Windows 11 (64-bit) | tested | tested | tested |
| Windows 10 (64-bit) | should work | should work | should work |
| macOS 13 or newer | should work | should work | should work, without "Keyboard and mouse" and "Hide in full screen" |
| Linux with X11 | should work | should work | as on macOS; they need a compositor, so they stay in until you let them out |
| Linux with Wayland | should work | should work | left out, and the companion bar too: there a program may not place its own windows |

The three are drawn on the graphics chip with WebGL 2. Where that is missing, the app says so and works without them.

## Requirements

- **Claude Code** 2.1.292 or newer, in a terminal or in its desktop app.
- **Node.js** 22.12 or newer, with `node` and `npm` on the PATH: for the app, the workflows, the console and Gemini.
- **The Codex CLI**, signed in with your ChatGPT account: `npm install -g @openai/codex`, then `codex login`. On Windows, if the Codex desktop app is installed, Bridge uses the CLI that comes with it, which is often newer than an old npm install.
- **bash.** On Windows that is [Git for Windows](https://git-scm.com/download/win). Claude Code works without it today, so check that you have it. macOS and most Linux systems bring bash along.
- For Gemini, if you want it: [Antigravity CLI](https://antigravity.google/download), signed in once by running `agy` (a personal Google account; Google AI Pro raises its limits). Gemini CLI no longer serves personal accounts.

## Install

1. At the prompt of a Claude Code terminal session: `/plugin install codex-bridge --marketplace Flzsh/claude-bridge`, or in a shell: `claude plugin install codex-bridge --marketplace Flzsh/claude-bridge`. If it asks, add the marketplace and pick the user scope. Claude's desktop app on the same computer then has it too. If you only have the desktop app, [install the `claude` command](https://code.claude.com/docs/en/setup) first: updates need it as well.
2. Start a new session and type `/bridge`. The first time it answers with one line that sets the app up. Run that line in a terminal (on Windows in PowerShell) and type `/bridge` again. This start takes a few minutes: it fetches Electron, about 160 MB.
3. Bridge does not update itself. When you want the newest version: quit Bridge, run `claude plugin update codex-bridge@codex-bridge` in a shell, then do step 2 once more, because every version stands in a folder of its own. Your settings and workflows come along.

If the app does not open, `/bridge` says why. Two reasons it cannot mend itself:

- **Linux, a line about the sandbox** (Ubuntu 23.10 and newer): in `node_modules/electron/dist` of the app's folder run `sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox`, again after every update.
- **Windows with Smart App Control on**: it may refuse Electron, which npm delivers without a signature, and it makes no exceptions for single programs. The plugin, the scripts and the pane work without the app.

To remove Bridge: `claude plugin uninstall codex-bridge`, then delete **Bridge** from the Start menu (Windows) and the folder `bridge-app` in `%APPDATA%`, `~/Library/Application Support` or `~/.config`.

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

If your `~/.codex/config.toml` sends Codex through a program on this computer (`openai_base_url`) and that isn't running, a job ends at once and says so. Set `CODEX_BRIDGE_BASE_URL` to `https://chatgpt.com/backend-api/codex` to send this plugin's jobs straight to ChatGPT; your config file is left alone.

For Gemini, set these in the same `env` block if needed: `AGY_BIN` points at a specific `agy` executable; `AGY_MODEL` and `AGY_EFFORT` override Antigravity's defaults by passing `--model` and `--effort`.

## How a job runs

1. Claude writes a short brief: a title line, the goal, the files involved, what not to touch, the checks to run, and the reply format.
2. `pyr.sh <workdir> <brief-file> [read-only|workspace-write]` runs `codex exec` in that folder with that sandbox. It never uses full access.
3. The run is saved in the plugin's `runs/` folder (brief, log, reply, status), which is what the pane, the app and the console read.
4. Claude reads the reply, checks the diff and runs the checks itself. If the work is wrong it sends one correction, then finishes the job itself.

Bridge has no server and sends nothing anywhere itself: the only traffic is Codex's, Antigravity's and Claude Code's own (if a character's picture is missing from the app folder, it is fetched from CrossPet's page on GitHub). What it saves stays on your computer: `runs/`, `status/` (what Claude is doing and in which folder, how much of each plan is used, the model lists) and your settings.

## License and credits

The code, and all art without the three characters in it, is [MIT](LICENSE). The app's reading font is [Literata](https://github.com/googlefonts/literata), under the [SIL Open Font License 1.1](https://openfontlicense.org).

**The three characters are not.** Their pictures come from [CrossPet](https://github.com/lokicorvus/crosspet) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): credit them, no commercial use, share changes under the same license. GPT's design is by **ZipZipPipe** (Bilibili); Claude's and Gemini's are popular community designs. Only the three pictures were taken; every movement, scene, prop, floor and line of code was made for Bridge. The pictures and their full credits are in [`app/cast`](app/cast/LICENSE.md). The four pictures of them on this page carry the same license.

This is a fan project, made for fun and not for sale. It is not made, approved or sponsored by Anthropic, OpenAI or Google; their product names are their trademarks.
