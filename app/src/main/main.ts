// The Bridge app's main process: one window, the folder it works in, the
// conversations, and the IPC the window uses. Files and processes are only
// touched here; the window reaches them through preload.ts.

import { execFile, spawn } from 'node:child_process'
import { app, BrowserWindow, dialog, ipcMain, Menu, Notification, screen, shell } from 'electron'
import { randomBytes } from 'node:crypto'
import { existsSync, statSync, watch, type FSWatcher } from 'node:fs'
import { lstat, mkdir, open, readdir, readFile, realpath, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'

import type { Job, Provider } from '../../../types'
import { choiceName, codexChoices, DEFAULT_CODEX, fromTyped, type Models, parseModels } from '../../../core/models'
import { bashPath, bashWords, shortTitle, SIZES, type Size, STAGES } from '../../../core/console'
import { castOf } from '../../../core/cast'
import { fold } from '../../../core/flow'
import { isDark, skyAt } from '../../../core/sky'
import type { DeskPatch, Papers, Roof } from '../pets/share'
import { DEFAULT_WORKFLOW, type Lead, leadOf, LEADS, normalizeWorkflow, parseWorkflow, withLead, type Workflow as Steps } from '../../../core/workflow'
import { EFFORTS, providerName } from '../../../core/jobs'
import { buildIfStale } from '../../stale.cjs'
import { findBash } from './bash'
import { electronOf, successor } from './copies'
import { answerGate, closeGone, closeStepOf, flowPayload, isGone, isLive, queuePause, safeId, setPaused, steerLead, steerStep, stopConductor, type FlowPayload } from './flow'
import type { Mode, Paths, RunHandle, RunResult, Threads } from './contracts'
import { pluginPaths } from './paths'
import { Pets } from './pets'
import { Plans, type PlansState } from './plans'
import { deckOrder, readRegistry, sweepRegistry, tabOrder, type Workflow } from './registry'
import { startRun, stopTree } from './runner'
import {
  appendLog,
  endGoneRuns,
  listRuns,
  readEfforts,
  readProject,
  readRun,
  setSize,
  setStage,
  startProject,
  tidyInbox,
  writeEffort,
  withdrawHandoff,
  writeHandoff,
} from './store'
import { finish, newThreads, reserve, reset } from './threads'
import { barOf, LEAST, spotOf, type Box } from './spot'
import { deskNote, onWayland } from './system'

// Windows looks for a program first in the folder it is started in: one that lies in a stranger's
// project under the name of git must never be the one that runs, here or in anything started from here.
process.env.NoDefaultCurrentDirectoryInExePath = '1'

// dist/main.cjs -> app/dist -> app -> the plugin's folder.
const PLUGIN_ROOT = resolve(__dirname, '..', '..')
// The app's logo: the terminal prompt, its > drawn as the workflow (app/assets).
const APP_DIR = join(__dirname, '..')
const ICON = join(APP_DIR, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon-256.png')
const paths: Paths = pluginPaths(PLUGIN_ROOT)
/** There the figures and the companion bar are left out, and the window says so. */
const WAYLAND = onWayland(process.platform, app.commandLine.getSwitchValue('ozone-platform'), process.env.XDG_SESSION_TYPE)
// A page loads before its window shows, and Windows gave such a page only what every other program left over: with
// the computer busy (the AIs at work, a build) the figures came seconds late, and a right click seemed to do nothing.
app.commandLine.appendSwitch('disable-renderer-backgrounding')
const SWEEP_MS = 2000
const KEEP_ENTRIES = 300

/** One line of a console transcript, as the window draws it. */
export type Line =
  | { id: number; kind: 'you'; provider: Provider; text: string; at: number }
  | {
      id: number
      kind: 'reply'
      provider: Provider
      text: string
      at: number
      ok: boolean
      stopped: boolean
      model: string
      effort: string
      seconds: number | null
    }
  | { id: number; kind: 'note'; provider: Provider; text: string; at: number }

/** A Line before it has an id; Omit spread over each kind of line. */
type NewLine = Line extends infer One ? (One extends Line ? Omit<One, 'id'> : never) : never

type Theme = 'house' | 'cli' | 'drawn'
/** The terminal look is dark; the other two are paper. */
const isTheme = (value: unknown): value is Theme => value === 'house' || value === 'cli' || value === 'drawn'

type Config = {
  workdir: string | null
  recent: string[]
  pinned: boolean
  /** Per folder: the conversation each provider continues. */
  sessions: Record<string, Record<Provider, string | null>>
  /** Per folder: each provider's transcript. */
  lines: Record<string, Record<Provider, Line[]>>
  codexModel: string
  mode: Mode
  /** The companion bar: off (the default: the three on the desktop say the same), always on (it stays
   * when the window closes), or shown while anything runs ('auto'). */
  companion: 'auto' | 'always' | 'off'
  /** Where the companion bar was left (its window's top-left), or null for the default corner. */
  companionAt: { x: number; y: number } | null
  /** Where and how large the window was left; null: the usual place (spot.ts). */
  spot: (Box & { max?: boolean }) | null
  /** The look: the building, a terminal program, or drawn by hand. */
  theme: Theme
  /** Which looks there were when this was saved: the building came with 2 and is shown once to everyone. */
  looks: number
  /** The flow shown, or null for the newest. */
  shownFlow: string | null
  /** The figures on the desktop (pets/share.ts); null: as they come. */
  pets: unknown
}

const DEFAULT_CONFIG: Config = {
  workdir: null,
  recent: [],
  pinned: false,
  sessions: {},
  lines: {},
  codexModel: DEFAULT_CODEX,
  mode: 'read-only',
  companion: 'off',
  companionAt: null,
  spot: null,
  theme: 'house',
  looks: 2,
  shownFlow: null,
  pets: null,
}

let config: Config = { ...DEFAULT_CONFIG }
let window: BrowserWindow | null = null
let bash: string | null = null
let bashError = ''
let threads: Threads = newThreads()
const running = new Map<Provider, { handle: RunHandle; startedAt: number; title: string }>()
/** The newest runs as the last sweep read them (Claude's and the app's). */
let latestRuns: Job[] = []
let latestProject: Awaited<ReturnType<typeof readProject>> | null = null
let watchers: FSWatcher[] = []
let lastRunsText = ''
let lastProjectText = ''
/** The flow the window shows (the newest, or one the owner opened from the list). */
let latestFlow: FlowPayload = { flow: null, events: [], paused: false, flows: [] }
/** The newest flow: what notices, the companion, steers and answers go by, whichever one is shown. */
let liveFlow: FlowPayload = latestFlow
let lastFlowText = ''
/** Gates already announced, so each review notifies once. */
const announced = new Set<string>()

const configFile = () => join(app.getPath('userData'), 'bridge.json')

async function loadConfig() {
  try {
    config = { ...DEFAULT_CONFIG, looks: 1, ...(JSON.parse(await readFile(configFile(), 'utf8')) as Partial<Config>) }
    if (!isTheme(config.theme) || config.looks < 2) config.theme = 'house'
    if (config.looks < 2) {
      // the names were typed by hand then; the three at the bottom of the screen say what the bar said
      config.codexModel = fromTyped(config.codexModel)
      config.companion = 'off'
    }
    config.looks = 2
    if (!['auto', 'always', 'off'].includes(config.companion)) config.companion = 'off'
  } catch {
    config = { ...DEFAULT_CONFIG }
  }
}

let saving: Promise<void> = Promise.resolve()
function saveConfig() {
  saving = saving.then(async () => {
    await mkdir(app.getPath('userData'), { recursive: true })
    // whole or not at all: a crash half-way must not cost the person their settings
    const next = `${configFile()}.new`
    await writeFile(next, JSON.stringify(config))
    // where the swap is refused (a scanner holds the file), the plain way is better than nothing
    await rename(next, configFile()).catch(() => writeFile(configFile(), JSON.stringify(config)))
  }).catch(() => undefined)
}

const now = () => Math.floor(Date.now() / 1000)

/** Local time as the shared log writes it: 2026-11-24 18:40. */
function stamp(date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`
}

function send(channel: string, payload?: unknown) {
  window?.webContents.send(channel, payload)
}

// ------------------------------------------------------------- the folder

function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

async function setWorkdir(path: string | null): Promise<{ error?: string }> {
  if (path && !isFolder(path)) return { error: 'That folder is gone' }
  // Already here (picked again): nothing to reset, and a running prompt keeps its slot.
  if (path === config.workdir && path !== null && lastProjectText !== '') {
    send('state', await snapshot())
    return {}
  }
  // A reply belongs to the folder its prompt was asked in: no switching mid-run.
  if (running.size && path !== config.workdir) return { error: 'Stop or finish the running prompt first' }
  config.workdir = path
  realDir = null
  if (path) config.recent = [path, ...config.recent.filter(one => one !== path)].slice(0, 8)
  threads = newThreads()
  if (path) {
    const saved = config.sessions[path]
    if (saved) threads = { codex: { ...threads.codex, session: saved.codex }, gemini: { ...threads.gemini, session: saved.gemini }, claude: { ...threads.claude, session: saved.claude ?? null } }
  }
  saveConfig()
  rewatch()
  lastProjectText = ''
  await sweep()
  send('state', await snapshot())
  return {}
}

function linesOf(provider: Provider): Line[] {
  const dir = config.workdir ?? ''
  return config.lines[dir]?.[provider] ?? []
}

/** Adds a line to `dir`'s transcript (the folder the prompt was asked in). */
function addLine(dir: string, provider: Provider, line: NewLine) {
  const all = (config.lines[dir] ??= { codex: [], gemini: [], claude: [] })
  const list = all[provider] ?? []
  const id = (list.at(-1)?.id ?? 0) + 1
  all[provider] = [...list, { ...line, id } as Line].slice(-KEEP_ENTRIES)
  saveConfig()
  if (dir === config.workdir) send('lines', { provider, lines: all[provider] })
}

function rememberSessions(dir: string | null) {
  if (!dir) return
  config.sessions[dir] = { codex: threads.codex.session, gemini: threads.gemini.session, claude: threads.claude.session }
  saveConfig()
}

/** What each account can run, as skills/codex-bridge/models.mjs last read it. */
let models: Models = parseModels(null)
let modelsAsked = 0
const MODELS_FILE = join(PLUGIN_ROOT, 'status', 'models.json')

/** Reads the lists again when they are older than six hours (at most one try in half an hour). */
async function freshModels() {
  models = parseModels(await readFile(MODELS_FILE, 'utf8').catch(() => null))
  const now = Date.now()
  if (now - models.at < 6 * 3600_000 || now - modelsAsked < 1800_000) return
  modelsAsked = now
  const child = spawn(process.execPath, [join(PLUGIN_ROOT, 'skills', 'codex-bridge', 'models.mjs'), 'list'], { windowsHide: true, stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  child.on('error', () => undefined)
  child.on('close', () => {
    void (async () => {
      models = parseModels(await readFile(MODELS_FILE, 'utf8').catch(() => null))
      send('state', await snapshot())
    })()
  })
}

async function snapshot() {
  // The efforts are read first; everything about the folder is taken together after,
  // with no wait in between, so a label and a transcript always belong to one folder.
  const efforts = await readEfforts(paths)
  const pick = await readCodexPick()
  const account = pick.name === 'auto' ? null : pick.name
  const choices = codexChoices(models, account, config.codexModel)
  return {
    workdir: config.workdir,
    recent: config.recent,
    pinned: config.pinned,
    codexModel: config.codexModel,
    codexAccounts: await readCodexAccounts(),
    codexAccount: pick.name,
    codexFallback: pick.fallback,
    mode: config.mode,
    efforts,
    companion: config.companion,
    theme: config.theme,
    pane: paneGround,
    models: choices,
    modelNames: Object.fromEntries(choices.map(one => [one, choiceName(models, account, one)])),
    effortChoices: { codex: [...EFFORTS.codex], gemini: [...EFFORTS.gemini], claude: [...EFFORTS.claude] },
    bashError,
    delivery,
    claudeHere,
    claudeBusy,
    able,
    workflow,
    ...plans.state(),
    pets: pets ? { prefs: pets.settings, usage: pets.counts } : null,
    desk: !WAYLAND,
    deskNote: petsNote(),
    threads: {
      codex: { continuing: Boolean(threads.codex.session), running: running.get('codex')?.startedAt ?? null },
      gemini: { continuing: Boolean(threads.gemini.session), running: running.get('gemini')?.startedAt ?? null },
      claude: { continuing: Boolean(threads.claude.session), running: running.get('claude')?.startedAt ?? null },
    },
    lines: { codex: linesOf('codex'), gemini: linesOf('gemini') },
  }
}

// ------------------------------------------------------- watching the files

let sweepTimer: NodeJS.Timeout | null = null
let pending: NodeJS.Timeout | null = null

function soon() {
  if (pending) clearTimeout(pending)
  pending = setTimeout(() => void sweep(), 150)
}

function rewatch() {
  for (const one of watchers) one.close()
  watchers = []
  const add = (path: string) => {
    if (!existsSync(path)) return
    try {
      const watcher = watch(path, { recursive: true }, soon)
      // A watch can fail later (a folder removed); the sweep carries on alone.
      watcher.on('error', () => watcher.close())
      watchers.push(watcher)
    } catch {
      // The 2 s sweep still catches changes where a watch cannot start.
    }
  }
  add(paths.runsDir)
  // Claude's status changes many times a turn: watched so the companion follows within a moment.
  add(join(PLUGIN_ROOT, 'status'))
  if (config.workdir) add(join(config.workdir, '.bridge'))
}

async function sweep() {
  void freshModels()
  void tidyInbox(paths)
  try {
    let runs = await listRuns(paths, now(), 40)
    const gone = await endGoneRuns(paths, runs, now()).catch(() => [])
    if (gone.length) {
      runs = await listRuns(paths, now(), 40)
      const folders = new Set([...registry.map(one => one.workdir), ...(config.workdir ? [config.workdir] : [])])
      for (const folder of folders) for (const run of gone) await closeStepOf(folder, run).catch(() => undefined)
    }
    latestRuns = runs
    const runsText = JSON.stringify(runs)
    if (runsText !== lastRunsText) {
      lastRunsText = runsText
      send('runs', runs)
    }
    const dir = config.workdir
    if (dir) {
      const project = await readProject(dir)
      latestProject = project
      // The folder changed while it was read: this result is stale.
      if (dir !== config.workdir) return
      const projectText = JSON.stringify(project)
      if (projectText !== lastProjectText) {
        const hadProject = lastProjectText !== '' && JSON.parse(lastProjectText).exists
        lastProjectText = projectText
        send('project', project)
        if (!hadProject && project.exists) rewatch()
      }
      await sweepFlow(dir)
    } else if (lastFlowText !== 'none') {
      lastFlowText = 'none'
      latestFlow = { flow: null, events: [], paused: false, flows: [] }
      liveFlow = latestFlow
      send('flow', latestFlow)
    }
  } catch {
    // A file mid-write: the next sweep reads it.
  }
  await readWorkflows().catch(() => undefined)
  // the pane's ground, switched in the Claude Code pane
  if (await readPaneGround()) send('state', await snapshot())
  // the owner's steps, edited here or by hand
  const steps = await readWorkflowFile().catch(() => false)
  if ((await plans.read().catch(() => false)) || steps) {
    send('state', await snapshot())
    lastCompanion = ''
  }
  latestClaude = await readClaudeStatus(config.workdir)
  await followForPets().catch(() => undefined)
  pets?.look()
  if (petsNote() !== notedOnce) {
    notedOnce = petsNote()
    send('state', await snapshot())
  }
  await checkDelivery()
  const here = latestClaude?.here === true
  // this folder's Claude at work: the window shows it working between steps
  const busy = here && latestClaude !== null && latestClaude.state !== 'idle'
  if (here !== claudeHere || busy !== claudeBusy) {
    claudeHere = here
    claudeBusy = busy
    send('state', await snapshot())
  }
  void updateCompanion()
}

// ------------------------------------------------- the owner's steps for each size

/** The owner's steps (the step editor writes them); without the file, the defaults. */
const WORKFLOW_FILE = join(PLUGIN_ROOT, 'workflow.json')
let workflow: Steps = DEFAULT_WORKFLOW

/** Reads the owner's steps (never through a link); true when they changed. A file edited by hand
 * that breaks the rules is repaired and written back, so Claude's flow.sh reads the same steps. */
async function readWorkflowFile(): Promise<boolean> {
  const info = await lstat(WORKFLOW_FILE).catch(() => null)
  const text = info && info.isFile() ? await readFile(WORKFLOW_FILE, 'utf8').catch(() => null) : null
  const next = parseWorkflow(text)
  let raw: unknown = undefined
  try {
    raw = text === null ? undefined : JSON.parse(text)
  } catch {
    // not JSON: left as it is (flow.sh and the app both use the defaults)
  }
  const changed = JSON.stringify(next) !== JSON.stringify(workflow)
  if (raw !== undefined && JSON.stringify(raw) !== JSON.stringify(next)) await saveWorkflowFile(next).catch(() => undefined)
  workflow = next
  return changed
}

let workflowWrites: Promise<unknown> = Promise.resolve()

/** The workflows by name, and the AI that shapes one. */
const plans = new Plans({
  root: PLUGIN_ROOT,
  current: () => workflow,
  put: async next => {
    await saveWorkflowFile(next)
    lastCompanion = ''
  },
  run: (who, prompt) => {
    if (!bash) return { error: bashError || 'No bash found' }
    return startRun(
      { provider: who, prompt, workdir: config.workdir ?? PLUGIN_ROOT, model: config.codexModel, effort: 'medium', mode: 'read-only', session: null, env: { BRIDGE_PROJECT: 'off', BRIDGE_FLOW: 'off', BRIDGE_ORIGIN: 'app' } },
      { paths, bash },
    )
  },
  claudeOpen: () => claudeHere || !able?.includes('claude'),
  tellClaude: async prompt => {
    if (!config.workdir) return { error: 'Pick a folder first' }
    if (!claudeHere) return { error: 'Open Claude Code in this folder first' }
    const file = await writeHandoff(paths, { cwd: config.workdir, mode: 'send', text: prompt })
    // a task that still waits keeps its place: what the window tells of it is about that one
    const waits = delivery?.route === 'claude-start' && delivery.state !== 'read' && now() - delivery.at < 600
    if (!waits) await track('claude-start', file)
    return {}
  },
  changed: () => void snapshot().then(state => send('state', state)),
})
plans.failed = why => send('notice', why)

/** Saves the owner's steps, checked against the rules, in one move (never through a link); one
 * save at a time, each to a fresh temp file made only if nothing is there. */
function saveWorkflowFile(value: unknown): Promise<void> {
  const write = workflowWrites.then(async () => {
    if ((await lstat(WORKFLOW_FILE).catch(() => null))?.isSymbolicLink()) throw new Error('workflow.json is a link; Bridge does not write through links')
    const next = normalizeWorkflow(value)
    const temp = `${WORKFLOW_FILE}.tmp-${randomBytes(6).toString('hex')}`
    await writeFile(temp, JSON.stringify(next, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })
    try {
      await rename(temp, WORKFLOW_FILE)
    } catch (error) {
      await rm(temp, { force: true })
      throw error
    }
    workflow = next
  })
  workflowWrites = write.catch(() => undefined)
  return write
}

// ------------------------------------------------- every workflow, in every folder

/** flow.sh keeps one small file per workflow here, in whatever folder it runs. */
const REGISTRY = join(PLUGIN_ROOT, 'status', 'flows')
let registry: Workflow[] = []
let registrySwept = 0
/** Tabs the owner closed (by flow id); one comes back when it waits for an answer. */
const closedTabs = new Set<string>()
/** The order they were closed in, for Ctrl+Shift+T. */
const closedOrder: string[] = []
/** The card the owner brought to the top of the companion's deck; null: the most urgent. */
let deckPinned: string | null = null
/** What the companion shows and answers: the deck's top card, else this folder's newest flow. */
let companionFlow: { workdir: string | null; payload: FlowPayload } = { workdir: null, payload: { flow: null, events: [], paused: false, flows: [] } }
let lastTabsText = ''
/** Reviews in other folders already announced. */
const announcedElsewhere = new Set<string>()
const foldCase = process.platform === 'win32' || process.platform === 'darwin'
const samePath = (a: string, b: string) => (foldCase ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b))
/** Where the folder on screen really is: it may have been picked through a link, and the registry goes by real places. */
let realDir: string | null = null
const onScreen = (dir: string) => [config.workdir, realDir].some(one => one !== null && samePath(one, dir))

type TabMark = 'work' | 'wait' | 'pause' | 'done' | 'fell' | 'quiet' | 'idle'
type TabInfo = { key: string; flow: string | null; workdir: string; title: string; folder: string; mark: TabMark; active: boolean }

/** The window's tabs: every workflow by when it started, and this folder when nothing of it runs. */
function tabsNow(): TabInfo[] {
  const dir = config.workdir
  const shown = latestFlow.flow?.id ?? null
  const mark = (w: Workflow): TabMark => (w.gate ? 'wait' : w.paused ? 'pause' : w.state === 'done' ? (w.fell ? 'fell' : 'done') : w.quiet ? 'quiet' : 'work')
  const tabs: TabInfo[] = tabOrder(registry, closedTabs).map(w => ({
    key: w.flow,
    flow: w.flow,
    workdir: w.workdir,
    title: w.title,
    folder: basename(w.workdir),
    mark: mark(w),
    active: onScreen(w.workdir) && w.flow === shown,
  }))
  if (dir && !tabs.some(tab => tab.active)) {
    const shownElsewhere = latestFlow.flow && !closedTabs.has(latestFlow.flow.id) && !registry.some(w => w.flow === latestFlow.flow?.id)
    tabs.push({ key: `dir:${dir}`, flow: null, workdir: dir, title: shownElsewhere ? latestFlow.flow!.title : basename(dir), folder: basename(dir), mark: 'idle', active: true })
  }
  return tabs
}

function sendTabs() {
  const tabs = tabsNow()
  const text = JSON.stringify(tabs)
  if (text === lastTabsText) return
  lastTabsText = text
  send('tabs', tabs)
}

let workflowsRun: Promise<void> | null = null
let workflowsAgain = false
/** One read of the registry at a time: one asked for meanwhile runs once after it. */
async function readWorkflows(): Promise<void> {
  if (workflowsRun) {
    workflowsAgain = true
    return workflowsRun
  }
  workflowsRun = (async () => {
    do {
      workflowsAgain = false
      await readWorkflowsOnce()
    } while (workflowsAgain)
  })().finally(() => {
    workflowsRun = null
  })
  return workflowsRun
}

/** Flows the app has seen in their own folder's log: only those get the queue's pause. */
const verifiedFlows = new Set<string>()
/** Reviews seen waiting: a new one sends the deck back to its own order. */
const seenGates = new Set<string>()

/** Reads the registry; the deck's top card is read from its own folder for the companion. */
async function readWorkflowsOnce() {
  const at = Date.now() / 1000
  const dir = config.workdir
  const real = dir && (await realpath(dir).catch(() => null))
  if (dir === config.workdir) realDir = real
  registry = await readRegistry(REGISTRY, at)
  for (const w of registry) {
    // one without a chat whose program is gone (the computer was restarted) is closed, whatever folder it is in
    if (w.state !== 'live' || !(await isGone(w.workdir, w.flow).catch(() => false))) continue
    const { flow, events } = await flowPayload(w.workdir, w.flow)
    if (flow?.id === w.flow) await closeGone(w.workdir, w.flow, events, REGISTRY).catch(() => undefined)
  }
  if (at - registrySwept > 600) {
    registrySwept = at
    void sweepRegistry(REGISTRY, at).catch(() => 0)
  }
  // a review that just opened brings the deck back to its own order (most urgent first)
  for (const w of registry) {
    if (!w.gate) continue
    const key = `${w.flow}|${w.gate.id}`
    if (seenGates.has(key)) continue
    seenGates.add(key)
    deckPinned = null
  }
  const deck = deckOrder(registry, deckPinned)
  const top = deck[0]
  // the review queue: of the timed reviews waiting, only the top card's counts down; a hold is
  // let go when its turn comes or its review closes
  for (const w of registry) {
    const hold = w.state === 'live' && w.gate !== null && !w.gate.noAuto && w.flow !== top?.flow
    if (hold && !verifiedFlows.has(w.flow)) {
      // only into a folder whose log has this flow (the registry could name any folder)
      if ((await flowPayload(w.workdir, w.flow).catch(() => null))?.flow?.id !== w.flow) continue
      verifiedFlows.add(w.flow)
    }
    await queuePause(w.workdir, w.flow, hold).catch(() => undefined)
  }
  if (top && !(onScreen(top.workdir) && top.flow === liveFlow.flow?.id)) {
    const payload = await flowPayload(top.workdir, top.flow)
    // a flow no longer in its folder's log (the log was started afresh) is not shown in its place
    companionFlow = payload.flow?.id === top.flow ? { workdir: top.workdir, payload } : { workdir: config.workdir, payload: liveFlow }
  } else companionFlow = { workdir: config.workdir, payload: liveFlow }
  // a review waiting in another folder is announced too (this folder's are announced as they open)
  for (const w of registry) {
    if (!w.gate || onScreen(w.workdir)) continue
    const key = `${w.flow}|${w.gate.id}`
    if (announcedElsewhere.has(key)) continue
    announcedElsewhere.add(key)
    announceGate(`${w.gate.title} · ${basename(w.workdir)}`, w.title, w.gate.noAuto)
  }
  sendTabs()
}

/** Points the window at a tab: its folder (as picking a folder does) and its flow. */
async function selectTab(key: string): Promise<{ error?: string }> {
  const tab = tabsNow().find(one => one.key === key)
  if (!tab) return { error: 'that workflow is gone' }
  if (!onScreen(tab.workdir)) {
    const result = await setWorkdir(tab.workdir)
    if (result.error) return result
  }
  config.shownFlow = tab.flow === null ? null : safeId(tab.flow)
  saveConfig()
  lastFlowText = ''
  await sweep()
  return {}
}

/** The companion's deck: how many, and the cards behind the top one. */
function deckInfo() {
  const deck = deckOrder(registry, deckPinned)
  const top = deck[0]
  if (!top || deck.length < 2) return null
  return { count: deck.length, behind: deck.slice(1, 3).map(w => ({ wait: w.gate !== null })), folder: basename(top.workdir), title: top.title }
}

// ----------------------------------------------------------- Claude's status

/** Claude's own status, written by the plugin (<plugin>/status/<folder>.json): thinking, a tool, or idle. */
type ClaudeStatus = { state: 'thinking' | 'tool' | 'idle'; detail: string; since: number; t: number; here?: boolean }
let latestClaude: ClaudeStatus | null = null

/** This folder's session if there is one, else the session that changed last; a busy status left for 15 minutes counts as idle. */
async function readClaudeStatus(workdir: string | null): Promise<ClaudeStatus | null> {
  const dir = join(PLUGIN_ROOT, 'status')
  let names: string[] = []
  try {
    names = (await readdir(dir)).filter(name => name.endsWith('.json'))
  } catch {
    return null
  }
  let best: (ClaudeStatus & { cwd: string }) | null = null
  for (const name of names) {
    try {
      const one = JSON.parse(await readFile(join(dir, name), 'utf8')) as ClaudeStatus & { cwd: string }
      if (typeof one.t !== 'number' || !['thinking', 'tool', 'idle'].includes(one.state)) continue
      const mine = workdir !== null && typeof one.cwd === 'string' && samePath(one.cwd, workdir)
      const bestMine = best !== null && workdir !== null && samePath(best.cwd, workdir)
      if (!best || (mine && !bestMine) || (mine === bestMine && one.t > best.t)) best = one
    } catch {
      // half-written: the next sweep reads it
    }
  }
  if (!best) return null
  const stale = best.state !== 'idle' && Date.now() / 1000 - best.t > 15 * 60
  // the plugin writes its status again every 30 s while the session is open
  const here = workdir !== null && samePath(best.cwd, workdir) && Date.now() / 1000 - best.t < 75
  return { state: stale ? 'idle' : best.state, detail: typeof best.detail === 'string' ? best.detail.slice(0, 120) : '', since: best.since, t: best.t, here }
}

// ------------------------------------------------------------------ flow

/** Reads the flow and sends it on when it changed; a review that just opened is announced. */
async function sweepFlow(dir: string) {
  const shown = config.shownFlow
  const live = await flowPayload(dir, null, REGISTRY)
  const payload = shown && shown !== live.flow?.id ? await flowPayload(dir, shown, REGISTRY) : live
  // The folder or the shown flow changed while this was read: it is stale.
  if (dir !== config.workdir || shown !== config.shownFlow) return
  liveFlow = live
  // the program that ran it is gone (the computer was restarted): it is closed, and the next sweep shows that
  if (live.conducted === 'gone' && live.flow) await closeGone(dir, live.flow.id, live.events, REGISTRY).catch(() => undefined)
  const text = JSON.stringify(payload)
  if (text !== lastFlowText) {
    const hadBridgeDir = lastFlowText !== '' && lastFlowText !== 'none'
    lastFlowText = text
    latestFlow = payload
    send('flow', payload)
    if (!hadBridgeDir) rewatch()
  }
  for (const s of fold(live.events, Date.now() / 1000).values()) {
    const key = `${dir}|${s.id}|${s.t0}`
    if (s.kind !== 'gate' || s.state !== 'waiting' || announced.has(key)) continue
    announced.add(key)
    announceGate(s.title ?? 'review the plan', s.summary ?? '', Boolean(s.noAuto))
  }
}

/** The review a click means: still waiting, in the live flow, and the very one that was on screen. */
function openGate(gate: string, t0: unknown, events = liveFlow.events) {
  const step = fold(events, Date.now() / 1000).get(gate)
  if (!step || step.kind !== 'gate' || step.state !== 'waiting') return null
  if (typeof t0 === 'number' && Math.abs(step.t0 - t0) > 0.01) return null
  return step
}

/** A review is waiting: say so outside the window too (the companion shows it on its own). */
function announceGate(title: string, summary: string, noAuto: boolean) {
  if (window && !window.isFocused()) window.flashFrame(true)
  if (Notification.isSupported() && !(window?.isFocused() ?? false)) {
    const note = new Notification({
      title: `Bridge · ${title.charAt(0).toUpperCase()}${title.slice(1)}`,
      body: [summary, noAuto ? 'Waits for your answer.' : 'Carries on by itself in 30 s.'].filter(Boolean).join(' · '),
      silent: false,
    })
    note.on('click', () => openMain())
    note.show()
  }
  void updateCompanion()
}

/** The look: the window's own colours follow it. */
/** The Claude Code pane's ground in the terminal look, dark or white. It lives in look.json, where
 * the pane's own switch and this app's setting both change it; true when it changed. */
let paneGround: 'dark' | 'white' = 'dark'
async function readPaneGround(): Promise<boolean> {
  let next: 'dark' | 'white' = 'dark'
  try {
    next = (JSON.parse(await readFile(join(PLUGIN_ROOT, 'status', 'look.json'), 'utf8')) as { pane?: unknown }).pane === 'white' ? 'white' : 'dark'
  } catch {
    // none yet, or mid-write: dark until it reads
  }
  const changed = next !== paneGround
  paneGround = next
  return changed
}

/** Tells the Claude Code pane which look to draw in, and on which ground: <plugin>/status/look.json. */
async function writeLook(reread = true) {
  try {
    if (reread) await readPaneGround()
    await mkdir(join(PLUGIN_ROOT, 'status'), { recursive: true })
    await writeFile(join(PLUGIN_ROOT, 'status', 'look.json'), JSON.stringify({ theme: config.theme, pane: paneGround }))
  } catch {
    // the pane keeps its last look
  }
}

/** The companion bar and the Claude Code pane have two looks: with the building, they are drawn. */
const sideLook = () => (config.theme === 'cli' ? 'cli' : 'drawn')

function applyTheme() {
  // the companion's shape follows the look: a square tile, or a pill
  if (companion) companion.setBounds(companionHome(companionSize().height))
  if (!SHOT_DIR) void writeLook()
  if (!window) return
  window.setBackgroundColor(ground())
  try {
    window.setTitleBarOverlay(titleColours())
  } catch {
    // Not every platform has an overlay to recolour.
  }
}

/**
 * The steer box. `@codex …` / `@gemini …` go straight to that agent as a run
 * of their own in the flow; plain text goes to Claude: left for its next step
 * while it works through a flow, or as a new prompt when it is idle.
 */
async function steer(raw: string): Promise<{ ok?: boolean; error?: string; route?: string; id?: string }> {
  const dir = config.workdir
  if (!dir) return { error: 'Pick a folder first' }
  const body = raw.trim()
  if (!body) return { error: 'Nothing to send' }
  // the flow on screen (a tab may show an older one of this folder)
  const flowId = latestFlow.flow && latestFlow.flow.state !== 'done' ? latestFlow.flow.id : null
  const at = body.match(/^@(codex|gemini|claude)\b\s*/i)
  if (at) {
    const who = (at[1] ?? '').toLowerCase() as Provider
    const ask = body.slice(at[0].length).trim()
    if (!ask) return { error: `Say what to ask ${providerName(who)}` }
    const step = `app-${who}-${Date.now().toString(36)}`
    const result = await runPrompt(who, ask, {
      BRIDGE_STEP: step,
      BRIDGE_STEP_TITLE: shortTitle(ask, 48),
      BRIDGE_WORKDIR: dir,
      BRIDGE_FLOW: 'on',
      ...(flowId ? { BRIDGE_FLOW_ID: flowId } : {}),
    })
    if ('error' in result && result.error) return { error: result.error }
    // the note appears only for a run that really started (a busy agent refuses)
    if (flowId) await steerStep(dir, flowId, who, ask)
    await sweep()
    return { ok: true, route: who }
  }
  if (flowId && isLive(liveFlow)) {
    const who = latestFlow.flow?.lead ?? 'claude'
    await track('claude-next-step', await steerLead(dir, flowId, who, body), who)
    await sweep()
    return { ok: true, route: 'claude-next-step' }
  }
  // With no workflow running, the box starts one. Claude's chat in this folder gets it as a prompt;
  // with another main AI, or no chat open, lead.sh conducts it.
  const lead = leadOf(workflow)
  if (lead !== 'claude' || !claudeHere) {
    if (!able) await readAble()
    if (able?.includes(lead)) return conduct(dir, lead, body)
    if (lead !== 'claude') return { error: NOT_HERE[lead] }
  }
  const file = await writeHandoff(paths, { cwd: dir, mode: 'send', text: startWords(body) })
  await track('claude-start', file)
  return { ok: true, route: 'claude-start', id: basename(file, '.json') }
}

const NOT_HERE: Record<Lead, string> = {
  claude: 'Open Claude Code in this folder, or sign in to its command line: run claude in a terminal once',
  codex: 'Codex is not signed in here: run codex login in a terminal once',
  gemini: 'Gemini is not set up here: install Antigravity and run agy once',
}

/** The AIs that can work without a chat of their own (lead.mjs --who); null until it was asked. */
let able: Lead[] | null = null
let ableAt = 0
async function readAble() {
  const shell = bash
  if (!shell) return
  ableAt = Date.now()
  const out = await new Promise<string>(resolve => {
    execFile(shell, bashWords([bashPath(join(paths.scriptsDir, 'lead.sh')), '--who']), { windowsHide: true, timeout: 25_000 }, (error, stdout) => resolve(error ? '' : String(stdout)))
  })
  const line = /^HERE=([a-z,]*)/m.exec(out)
  if (!line) return
  const next = LEADS.filter(one => line[1]!.split(',').includes(one))
  if (JSON.stringify(next) === JSON.stringify(able)) return
  able = next
  send('state', await snapshot())
}

/** Starts a workflow with no chat behind it: lead.sh runs it on its own, also after Bridge is closed. */
async function conduct(dir: string, lead: Lead, goal: string): Promise<{ ok?: boolean; error?: string; route?: string }> {
  if (!bash) return { error: bashError || 'No bash found' }
  if (conducting) return { error: 'One is just being started' }
  conducting = true
  const task = join(paths.briefsDir, `lead-${Date.now()}-${randomBytes(4).toString('hex')}.md`)
  const log = join(PLUGIN_ROOT, 'status', 'lead.log')
  try {
    await mkdir(paths.briefsDir, { recursive: true })
    await mkdir(join(PLUGIN_ROOT, 'status'), { recursive: true })
    await writeFile(task, goal, { flag: 'wx' })
    const out = await open(log, 'w')
    const names = [join(paths.scriptsDir, 'lead.sh'), dir, task].map(one => (process.platform === 'win32' ? bashPath(one) : one))
    const child = spawn(bash, bashWords([...names, '--lead', lead]), {
      windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', out.fd, out.fd],
      env: { ...process.env, BRIDGE_ORIGIN: 'app', CODEX_BRIDGE_MODEL: config.codexModel },
    })
    child.unref()
    // it has read the task once its flow is there; one that ends before that says why
    const started = await new Promise<string | null>(resolve => {
      const end = (why: string | null) => { clearInterval(timer); clearTimeout(late); resolve(why) }
      const timer = setInterval(() => void readFile(log, 'utf8').then(text => { if (/^FLOW=/m.test(text)) end(null) }, () => undefined), 150)
      const late = setTimeout(() => {
        // with all it started: a moment later it would begin after all, and work beside the one that is asked for next
        if (child.pid) void stopTree(child.pid, child.spawnfile, join(paths.scriptsDir, 'lead.sh'), task).catch(() => undefined)
        end('It did not start in 20 seconds')
      }, 20_000)
      child.once('error', error => end(error.message))
      child.once('exit', () => void readFile(log, 'utf8').catch(() => '').then(text => end(/^FLOW=/m.test(text) ? null : (text.trim().split('\n').pop() ?? '').replace(/^lead: /, '') || 'It ended before it began')))
      child.once('exit', () => void sweep())
    }).finally(() => out.close().catch(() => undefined))
    await rm(task, { force: true })
    if (started) return { error: started }
    delivery = null
    await sweep()
    return { ok: true, route: `lead-${lead}` }
  } finally {
    conducting = false
  }
}
let conducting = false

/** What Claude is sent when the box starts a workflow. */
const startWords = (goal: string) =>
  `Run this as a Bridge workflow: write the live flow with flow.sh (codex-bridge skill) so I can follow each step and answer the reviews in Bridge.\n\n${goal}`

// ------------------------------------------------------- did it arrive?

/**
 * The last message the box sent Claude, and what became of it: waiting, read
 * (Claude's session took the hand-off, or its next step read the note), or
 * nobody (no Claude Code session in the folder took a start within 20 s).
 */
type Delivery = { route: 'claude-start' | 'claude-next-step'; who: Lead; file: string; at: number; state: 'waiting' | 'read' | 'nobody' }
let delivery: Delivery | null = null

/** Starts watching a message; the window hears of it now, so it can say when its state changes. */
async function track(route: Delivery['route'], file: string, who: Lead = 'claude') {
  delivery = { route, who, file, at: now(), state: 'waiting' }
  send('state', await snapshot())
}

/** A hand-off is gone or marked .taken once a session took it; a note is renamed .taken once Claude read it. */
async function checkDelivery() {
  const d = delivery
  if (!d || d.state === 'read') return
  const gone = !existsSync(d.file) || existsSync(`${d.file}.taken`)
  const next = gone ? 'read' : d.route === 'claude-start' && now() - d.at > 20 ? 'nobody' : d.state
  if (next !== d.state && delivery === d) {
    delivery = { ...d, state: next }
    send('state', await snapshot())
  }
}

/** The task that still waits for a Claude Code session is taken back: it would start beside the one that is asked for instead. */
async function takeBack(id: unknown): Promise<boolean> {
  // by its own name, whatever was sent since; and never a way to another file
  if (typeof id !== 'string' || !/^\d+-[\da-f-]{36}$/.test(id)) return false
  const file = join(paths.inboxDir, `${id}.json`)
  // (the marker is this app's from here on: nobody is told that a session has read it)
  const told = delivery?.file === file ? delivery : null
  if (told) delivery = null
  if (!(await withdrawHandoff(file))) {
    delivery ??= told
    return false
  }
  send('state', await snapshot())
  return true
}

/** Whether a Claude Code session with the plugin is open in this folder (its status file keeps fresh). */
let claudeHere = false
let claudeBusy = false

// ------------------------------------------------------------------ runs

async function runPrompt(provider: Provider, prompt: string, env?: Record<string, string>) {
  const workdir = config.workdir
  if (!workdir) return { error: 'Pick a folder first' }
  if (!bash) return { error: bashError || 'No bash found' }
  const id = `${provider}-${Date.now()}`
  const reserved = reserve(threads, provider, id)
  if (!reserved) return { error: `${providerName(provider)} is still working` }
  threads = reserved
  const generation = threads[provider].generation
  addLine(workdir, provider, { kind: 'you', provider, text: prompt, at: now() })

  const handle = startRun(
    { provider, prompt, workdir, model: config.codexModel, mode: config.mode, session: threads[provider].session, ...(env ? { env } : {}) },
    { paths, bash },
  )
  running.set(provider, { handle, startedAt: now(), title: shortTitle(prompt, 56) })
  void updateCompanion()
  send('state', await snapshot())

  void handle.done.then(async (result: RunResult) => {
    running.delete(provider)
    void updateCompanion()
    threads = finish(threads, provider, id, generation, result.session)
    rememberSessions(workdir)
    addLine(workdir, provider, {
      kind: 'reply',
      provider,
      text: result.reply || (result.stopped ? 'Stopped.' : result.stderr.trim() || 'No reply.'),
      at: now(),
      ok: result.ok,
      stopped: result.stopped,
      model: result.model,
      effort: result.effort,
      seconds: result.seconds,
    })
    send('state', await snapshot())
    if (window && !window.isFocused() && Notification.isSupported()) {
      new Notification({
        title: `${providerName(provider)} ${result.ok ? 'replied' : result.stopped ? 'stopped' : 'failed'}`,
        body: (result.reply || result.stderr).slice(0, 140),
        silent: true,
      }).show()
    }
  })
  return { ok: true }
}

// ------------------------------------------------------------------- IPC

/**
 * One IPC call. Only this app's own window may call, and every argument is
 * checked here at run time (the window's types are not trusted).
 */
/** True while a call from the companion starts (read it before the first await). */
let callFromCompanion = false

function handle<T extends unknown[]>(channel: string, fn: (...args: T) => unknown, fromCompanion = false) {
  ipcMain.handle(channel, (event, ...args) => {
    const isCompanion = fromCompanion && companion !== null && event.sender === companion.webContents
    if (!isCompanion && (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame)) {
      throw new Error('Not from the Bridge window')
    }
    callFromCompanion = isCompanion
    try {
      return fn(...(args as T))
    } finally {
      callFromCompanion = false
    }
  })
}

/** Where an answer goes: the companion's top card when it comes from the companion, else this folder's newest flow. */
function answerTarget(): { workdir: string | null; payload: FlowPayload } {
  // the window: the flow its tab shows; the companion: its top card
  return callFromCompanion ? companionFlow : { workdir: config.workdir, payload: latestFlow }
}

const PROVIDERS: readonly string[] = ['codex', 'gemini', 'claude']

/** A run id is a folder name under runs/, never a path. */
function runId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w.-]+$/.test(value) || value.startsWith('.')) throw new Error('Bad run id')
  return value
}

function provider(value: unknown): Provider {
  if (typeof value !== 'string' || !PROVIDERS.includes(value)) throw new Error('Unknown provider')
  return value as Provider
}

function text(value: unknown, limit = 200_000): string {
  if (typeof value !== 'string') throw new Error('Expected text')
  return value.slice(0, limit)
}

const townKnown = new Map<string, { id: string; title: string; t: number; done: boolean; makers: string[] }>()

function wireIpc() {
  handle('state', () => snapshot())
  handle('flow', () => latestFlow)
  const gateCall = async (gate: unknown, answer: unknown, note: unknown, t0: unknown) => {
    const target = answerTarget()
    const dir = target.workdir
    if (!dir) return { error: 'Pick a folder first' }
    if (answer !== 'approve' && answer !== 'decline' && answer !== 'steer') throw new Error('Unknown answer')
    const step = openGate(safeId(gate), t0, target.payload.events)
    if (!step || !target.payload.flow) return { error: 'that review is already closed' }
    if (answer === 'steer' && step.noAuto) return { error: 'this one needs a yes or a not now' }
    const result = await answerGate(dir, target.payload.flow.id, step.id, answer, typeof note === 'string' ? note.slice(0, 4000) : undefined)
    await sweep()
    return result
  }
  handle('answerGate', gateCall, true)
  const pauseCall = async (on: unknown, flow?: unknown) => {
    const target = answerTarget()
    const dir = target.workdir
    if (!dir) return { error: 'Pick a folder first' }
    if (typeof flow === 'string' && flow !== (target.payload.flow?.id ?? '')) return { error: 'that workflow changed: try again' }
    if (!target.payload.flow) return { error: 'no workflow runs here' }
    await setPaused(dir, on === true, target.payload.flow.id)
    await sweep()
    return { ok: true }
  }
  handle('setPaused', pauseCall, true)
  handle('steer', async (body: unknown) => steer(text(body, 20_000)))
  handle('setTheme', async (theme: unknown) => {
    config.theme = isTheme(theme) ? theme : 'house'
    saveConfig()
    applyTheme()
    lastCompanion = ''
    void updateCompanion()
    send('state', await snapshot())
  })
  // the step editor: every change saved at once, checked against the rules
  handle('setWorkflow', async (value: unknown) => {
    try {
      await saveWorkflowFile(value)
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
    send('state', await snapshot())
    lastCompanion = ''
    void updateCompanion()
    return {}
  })
  // who is the main one: the steps in use change hands with it
  handle('setLead', async (value: unknown) => {
    const lead = LEADS.find(one => one === value)
    if (!lead) throw new Error('Unknown AI')
    try {
      await saveWorkflowFile(withLead(workflow, lead))
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
    send('state', await snapshot())
    lastCompanion = ''
    void updateCompanion()
    void readAble()
    return {}
  })
  handle('stopLead', async (flow: unknown) => {
    const id = latestFlow.flow?.id
    // the one that was on screen when it was pressed, and no other
    if (config.workdir && id && id === flow && latestFlow.conducted === 'now') await stopConductor(config.workdir, id)
    await sweep()
  })
  const plansHere = (): PlansState => plans.state()
  handle('plans', plansHere)
  // the town: every workflow of this folder as the floors it got
  handle('town', async () => {
    const dir = config.workdir
    if (!dir) return []
    const out: { id: string; title: string; t: number; done: boolean; makers: string[] }[] = []
    for (const info of latestFlow.flows.slice(-24)) {
      const known = townKnown.get(`${dir}|${info.id}`)
      if (known) {
        out.push(known)
        continue
      }
      const payload = await flowPayload(dir, info.id, REGISTRY).catch(() => null)
      if (!payload) continue
      const over = info.state === 'done'
      const floors = castOf({ steps: fold(payload.events, Date.now() / 1000), over, paused: false, claude: null, runs: [], now: Date.now() / 1000 }).floors
      const one = { id: info.id, title: info.title, t: info.t, done: over, makers: floors.map(floor => floor.who) }
      if (over) townKnown.set(`${dir}|${info.id}`, one)
      out.push(one)
    }
    return out
  })
  handle('usePlan', (name: unknown) => plans.use(name))
  handle('savePlan', (name: unknown, steps: unknown) => plans.save(name, steps))
  handle('removePlan', (name: unknown) => plans.remove(name))
  handle('shape', (who: unknown, wish: unknown) => plans.shape(who, wish))
  handle('shapeStop', () => plans.stop())
  handle('shapeAnswer', (take: unknown, t: unknown) => plans.answer(take, t))
  handle('roof', (at: unknown, papers: unknown) => {
    papersAt = Array.isArray(papers) ? (papers.filter(one => Array.isArray(one) && one.length === 4 && one.every(Number.isFinite)).slice(0, 12) as Papers) : null
    const spot = at as Roof | null
    roofAt = spot && [spot.x, spot.y, spot.scale, spot.rise].every(one => typeof one === 'number' && Number.isFinite(one)) && spot.scale > 0.1 && spot.scale < 1.2
      ? { x: spot.x, y: spot.y, scale: spot.scale, rise: spot.rise, flow: String(spot.flow), hidden: spot.hidden === true }
      : null
    placeRoof()
  })
  handle('petsSet', (change: unknown) => {
    if (change && typeof change === 'object' && !WAYLAND) pets?.patch(change as DeskPatch)
  })
  handle('resetWorkflow', async () => {
    if ((await lstat(WORKFLOW_FILE).catch(() => null))?.isSymbolicLink()) return { error: 'workflow.json is a link; Bridge leaves it alone' }
    // the steps go back, the main AI stays
    const lead = leadOf(workflow)
    if (lead === 'claude') {
      await (workflowWrites = workflowWrites.then(() => rm(WORKFLOW_FILE, { force: true })).catch(() => undefined))
      workflow = DEFAULT_WORKFLOW
    } else await saveWorkflowFile(withLead(DEFAULT_WORKFLOW, lead))
    send('state', await snapshot())
    lastCompanion = ''
    void updateCompanion()
    return {}
  })
  handle('tabs', () => tabsNow())
  handle('selectTab', async (key: unknown) => selectTab(text(key, 2000)))
  handle('closeTab', async (key: unknown) => {
    const tabs = tabsNow()
    const at = tabs.findIndex(one => one.key === key)
    const tab = tabs[at]
    if (!tab || tab.flow === null) return {}
    closedTabs.add(tab.flow)
    closedOrder.push(tab.flow)
    if (tab.active) {
      const next = tabs[at + 1] ?? tabs[at - 1]
      if (next) await selectTab(next.key)
    }
    sendTabs()
    return {}
  })
  // the tab closed last comes back and is shown (one whose workflow is gone is skipped)
  handle('reopenTab', async () => {
    while (closedOrder.length) {
      const flow = closedOrder.pop()!
      if (!closedTabs.delete(flow) || !registry.some(w => w.flow === flow)) continue
      return selectTab(flow)
    }
    return {}
  })
  // the companion: the next card of the deck to the top
  handle('deckNext', async () => {
    const deck = deckOrder(registry, deckPinned)
    if (deck.length < 2) return
    const order = deckOrder(registry, null)
    const at = order.findIndex(w => w.flow === deck[0]!.flow)
    deckPinned = order[(at + 1) % order.length]!.flow
    await readWorkflows()
    lastCompanion = ''
    void updateCompanion()
  }, true)
  handle('showFlow', async (id: unknown) => {
    config.shownFlow = id === null ? null : safeId(id)
    saveConfig()
    lastFlowText = ''
    await sweep()
  })
  handle('pickFolder', async () => {
    if (!window) return null
    const picked = await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
    const path = picked.canceled ? null : (picked.filePaths[0] ?? null)
    if (!path) return null
    const result = await setWorkdir(path)
    return result.error ? { error: result.error } : path
  })
  // Only a folder from the recent list; any other goes through the picker.
  handle('setWorkdir', async (path: unknown) => {
    if (typeof path !== 'string' || !config.recent.includes(path)) return { error: 'Not a recent folder' }
    return setWorkdir(path)
  })
  handle('send', async (who: unknown, prompt: unknown) => runPrompt(provider(who), text(prompt)))
  handle('stop', async (who: unknown) => {
    await running.get(provider(who))?.handle.stop()
  })
  handle('newThread', async (who: unknown) => {
    const one = provider(who)
    threads = reset(threads, one)
    rememberSessions(config.workdir)
    addLine(config.workdir ?? '', one, { kind: 'note', provider: one, text: 'New conversation', at: now() })
    send('state', await snapshot())
  })
  handle('clear', async (who: unknown) => {
    const one = provider(who)
    const dir = config.workdir ?? ''
    if (config.lines[dir]) config.lines[dir][one] = []
    saveConfig()
    send('lines', { provider: one, lines: [] })
  })
  handle('setEffort', async (who: unknown, effort: unknown) => {
    const one = provider(who)
    const level = effort === null ? null : text(effort, 20)
    if (level !== null && !(EFFORTS[one] as readonly string[]).includes(level)) throw new Error('Unknown effort')
    const efforts = await writeEffort(paths, one, level)
    send('state', await snapshot())
    return efforts
  })
  handle('setModel', async (model: unknown) => {
    if (typeof model !== 'string' || !(await snapshot()).models.includes(model)) throw new Error('Unknown model')
    config.codexModel = model
    saveConfig()
    send('state', await snapshot())
  })
  // the Codex account jobs run on: round the signed-in ones, then auto (Claude decides per job)
  handle('codexAccountNext', async () => {
    const accounts = await readCodexAccounts()
    if (!accounts.length) return
    const names = [...accounts.map(one => one.name), ...(accounts.length > 1 ? ['auto'] : [])]
    const pick = await readCodexPick()
    const at = names.indexOf(pick.name)
    const next = names[(at + 1) % names.length]!
    // auto falls back on the account just left, else a Business one, else main
    const fallback = accounts.some(one => one.name === pick.name) ? pick.name : (accounts.find(one => one.plan === 'team' || one.plan === 'business')?.name ?? 'main')
    await mkdir(join(PLUGIN_ROOT, 'status'), { recursive: true })
    const temp = `${CODEX_ACCOUNT_FILE}.tmp-${randomBytes(6).toString('hex')}`
    await writeFile(temp, (next === 'auto' ? `auto ${fallback}` : next) + '\n', { encoding: 'utf8', flag: 'wx' })
    await rename(temp, CODEX_ACCOUNT_FILE)
    send('state', await snapshot())
  })
  handle('setMode', async (mode: unknown) => {
    config.mode = mode === 'workspace-write' ? 'workspace-write' : 'read-only'
    saveConfig()
    send('state', await snapshot())
  })
  handle('project', async () => (config.workdir ? readProject(config.workdir) : null))
  handle('startProject', async (goal: unknown) => {
    const dir = config.workdir
    if (!dir) return 'no-folder'
    const name = text(goal, 300).trim()
    if (!name) return 'no-goal'
    const result = await startProject(dir, name, stamp().slice(0, 10), undefined, leadOf(workflow))
    if (result === 'created') await appendLog(dir, 'You', `Started the project: ${name}`, stamp())
    await sweep()
    return result
  })
  handle('setStage', async (stageId: unknown) => {
    const dir = config.workdir
    if (!dir || typeof stageId !== 'string' || !STAGES.some(stage => stage.id === stageId)) return
    await setStage(dir, stageId)
    await sweep()
  })
  handle('setSize', async (size: unknown) => {
    const dir = config.workdir
    if (!dir || typeof size !== 'string' || !(SIZES as readonly string[]).includes(size)) return
    await setSize(dir, size as Size)
    await sweep()
  })
  handle('addNote', async (note: unknown) => {
    const dir = config.workdir
    const body = text(note, 20_000).trim()
    if (!dir || !body) return
    await appendLog(dir, 'You', body, stamp())
    await sweep()
  })
  handle('runs', async () => listRuns(paths, now(), 40))
  // A run id is a folder name under runs/: never a path.
  handle('run', async (id: unknown) => readRun(paths, runId(id)))
  // The whole reply (the view shows a clipped one), for Copy and the hand-offs.
  handle('runReply', async (id: unknown) => readFile(join(paths.runsDir, runId(id), 'result.md'), 'utf8').catch(() => ''))
  handle('handoff', async (mode: unknown, body: unknown) => {
    if (!config.workdir) return { error: 'Pick a folder first' }
    await writeHandoff(paths, { cwd: config.workdir, mode: mode === 'send' ? 'send' : 'fill', text: text(body) })
    return { ok: true }
  })
  handle('takeBack', takeBack)
  handle('pin', async () => {
    config.pinned = !config.pinned
    window?.setAlwaysOnTop(config.pinned)
    saveConfig()
    send('state', await snapshot())
  })
  // the Claude Code pane's ground, dark or white (the terminal look; the drawn one is paper)
  handle('paneToggle', async () => {
    await readPaneGround()
    paneGround = paneGround === 'white' ? 'dark' : 'white'
    await writeLook(false)
    send('state', await snapshot())
  })
  handle('companionSet', async (value: unknown) => {
    if (value !== 'always' && value !== 'auto' && value !== 'off') throw new Error('Unknown setting')
    await setCompanion(value)
  })
  handle('companionToggle', async () => {
    // round the three: always on, shows while work runs, off
    await setCompanion(config.companion === 'always' ? 'auto' : config.companion === 'auto' ? 'off' : 'always')
  })
  // the window opens on the companion's top card
  handle('companionOpen', async () => {
    const top = deckOrder(registry, deckPinned)[0]
    if (top && !(onScreen(top.workdir) && top.flow === latestFlow.flow?.id)) await selectTab(top.flow)
    openMain()
  }, true)
  handle('openFolder', async () => {
    if (config.workdir) await shell.openPath(config.workdir)
  })
}

// ------------------------------------------------------------- companion
// A small strip that floats over other windows while Codex or Gemini works,
// whoever started the job, and fades about ten seconds after all is quiet.

let companion: BrowserWindow | null = null
let idleSince: number | null = null
let previewUntil = 0
let lastCompanion = ''

// The companion's window, per look: the terminal look is a square tile (108 px), the drawn look a
// pill (252 x 46). Each window adds 8 px round it for the shadow, and keeps 30 px above for the
// row that opens on hover: the window never changes size on hover (that made the bar flash).
const LINGER_MS = 10_000
const ROW_ROOM = 30
function companionSize() {
  const bar = config.theme === 'cli' ? { width: 124, height: 124 } : { width: 268, height: 62 }
  return { width: bar.width, height: bar.height + ROW_ROOM }
}

/** What is free on each screen, the main one first. */
function areas() {
  const main = screen.getPrimaryDisplay()
  return [main, ...screen.getAllDisplays().filter(one => one.id !== main.id)].map(one => one.workArea)
}

/** Where the companion sits: where it was left (by its bottom-right corner, so a size change keeps it in its corner), kept on screen. */
const companionHome = (height: number) => barOf(config.companionAt, { width: companionSize().width, height }, areas())

/** Whoever is out on the desktop keeps clear of the bar. */
function placeBar() {
  const at = companion && !companion.isDestroyed() && companion.isVisible() ? companion.getBounds() : null
  pets?.bar(at && [at.x + 8, at.y + ROW_ROOM + 8, at.x + at.width - 8, at.y + at.height - 8])
}

function createCompanion() {
  companion = new BrowserWindow({
    ...companionHome(companionSize().height),
    icon: ICON,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    title: 'Bridge companion',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })
  companion.setAlwaysOnTop(true, COMPANION_LEVEL)
  // the room kept above the bar lets clicks through until the pointer is on the bar (watchRow)
  companion.setIgnoreMouseEvents(true)
  barHover = false
  watchRow()
  // a right click on the bar: open the window, or quit (with the window closed, the bar is all there is)
  companion.webContents.on('context-menu', () => {
    Menu.buildFromTemplate([
      { label: 'Open Bridge', click: () => openMain() },
      { type: 'separator' },
      { label: 'Always', type: 'radio', checked: config.companion === 'always', click: () => void setCompanion('always') },
      { label: 'At work', type: 'radio', checked: config.companion === 'auto', click: () => void setCompanion('auto') },
      { label: 'Off', type: 'radio', checked: config.companion === 'off', click: () => void setCompanion('off') },
      { type: 'separator' },
      { label: 'Quit Bridge', click: () => app.quit() },
    ]).popup({ window: companion ?? undefined })
  })
  companion.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  companion.webContents.on('will-navigate', event => event.preventDefault())
  // Where it was dragged to: remembered by its bottom-right corner, so hovering (which grows it upward) never shifts it.
  companion.on('moved', () => {
    if (!companion) return
    const bounds = companion.getBounds()
    config.companionAt = { x: bounds.x + bounds.width, y: bounds.y + bounds.height }
    saveConfig()
  })
  companion.on('closed', () => {
    companion = null
    placeBar()
  })
  for (const name of ['show', 'hide', 'moved', 'resize'] as const) companion.on(name as 'show', placeBar)
  void companion.loadFile(join(__dirname, 'companion.html'))
  companion.webContents.once('did-finish-load', () => {
    lastCompanion = ''
    void updateCompanion()
  })
}

// The hover row. The main process watches the pointer (about 15 times a second while the bar is up)
// rather than the page: a window that lets clicks through hears of a "mouse leave" right after each
// move on Windows, which opened and shut the row at once. On the bar (or on the open row) the
// window takes clicks; anywhere else, clicks go through to what is underneath.
let barHover = false
let rowOpen = false
let rowCloseAt = 0
let rowTimer: NodeJS.Timeout | null = null
const ROW_LINGER_MS = 350

/** The capture holds the row open: no pointer is over the bar while it photographs it. */
let rowHeld = false

function setRow(open: boolean) {
  if (rowOpen === open) return
  rowOpen = open
  companion?.webContents.send('companion-row', open)
}

function watchRow() {
  if (rowTimer) return
  rowTimer = setInterval(() => {
    if (!companion || companion.isDestroyed() || !companion.isVisible()) {
      if (rowOpen) setRow(false)
      return
    }
    const p = screen.getCursorScreenPoint()
    const b = companion.getBounds()
    const barW = b.width - 16, barH = b.height - ROW_ROOM - 16
    const bottom = b.y + b.height - 8
    const over = p.x >= b.x + 8 && p.x < b.x + 8 + barW && p.y >= bottom - barH - (rowOpen ? ROW_ROOM : 0) && p.y < bottom
    if (over !== barHover) {
      barHover = over
      companion.setIgnoreMouseEvents(!over)
    }
    if (over) {
      rowCloseAt = 0
      setRow(true)
    } else if (rowOpen && !rowHeld) {
      if (!rowCloseAt) rowCloseAt = Date.now() + ROW_LINGER_MS
      else if (Date.now() >= rowCloseAt) {
        rowCloseAt = 0
        setRow(false)
      }
    }
  }, 66)
}

/** "Ask Codex" from the Claude Code pane (--ask codex): the window opens on that agent's page,
 * its box addressed to it. Held until the window's page has loaded. */
let pendingAsk: 'codex' | 'gemini' | null = null
function askFromArgs(argv: string[]): 'codex' | 'gemini' | null {
  // one word (--ask=codex): a second launch hands its arguments over with switches and values apart
  const one = argv.find(arg => arg.startsWith('--ask='))
  const at = argv.indexOf('--ask')
  const who = one ? one.slice(6) : at === -1 ? null : argv[at + 1]
  return who === 'codex' || who === 'gemini' ? who : null
}
function askAgent(who: 'codex' | 'gemini') {
  if (window && !window.webContents.isLoading()) send('ask', who)
  else pendingAsk = who
  openMain()
}

/** The companion's setting, from the settings, the window's bar or the companion's own menu. */
async function setCompanion(mode: Config['companion']) {
  config.companion = mode
  saveConfig()
  // Turned on while nothing runs: show it for a few seconds so you see where it is.
  previewUntil = mode === 'auto' ? Date.now() + 5000 : 0
  // no longer always on with the window closed: the window comes back, so Bridge is never left unseen
  if (mode !== 'always' && !window && !pets?.out) openMain()
  await updateCompanion()
  send('state', await snapshot())
}

/** Codex sign-ins Bridge can run jobs on: Codex's own (~/.codex, "main") and each ~/.codex-<name>
 * folder signed in with CODEX_HOME=~/.codex-<name> codex login, each with its plan (plus, team...).
 * pyr.sh reads the pick from <plugin>/status/codex-account. Only the plan's name is read from a
 * sign-in; its tokens never leave the file. */
type CodexAccount = { name: string; plan: string }
const CODEX_ACCOUNT_FILE = join(PLUGIN_ROOT, 'status', 'codex-account')

async function codexPlan(file: string): Promise<string | null> {
  let auth: { tokens?: { id_token?: unknown } }
  try {
    auth = JSON.parse(await readFile(file, 'utf8')) as typeof auth
  } catch {
    return null
  }
  try {
    const token = auth.tokens?.id_token
    if (typeof token !== 'string') return ''
    const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, { chatgpt_plan_type?: unknown } | undefined>
    const plan = claims['https://api.openai.com/auth']?.chatgpt_plan_type
    return typeof plan === 'string' ? plan.replace(/[^a-z0-9-]/g, '').slice(0, 20) : ''
  } catch {
    return ''
  }
}

async function readCodexAccounts(): Promise<CodexAccount[]> {
  const home = homedir()
  let entries: string[] = []
  try {
    entries = await readdir(home)
  } catch {
    return []
  }
  const accounts: CodexAccount[] = []
  for (const entry of entries) {
    const match = /^\.codex(?:-([a-z0-9-]{1,40}))?$/.exec(entry)
    if (!match) continue
    const plan = await codexPlan(join(home, entry, 'auth.json'))
    if (plan !== null) accounts.push({ name: match[1] ?? 'main', plan })
  }
  return accounts.sort((a, b) => (a.name === 'main' ? -1 : b.name === 'main' ? 1 : a.name.localeCompare(b.name)))
}

/** What is picked: an account, or "auto" with the account used where none fits ("main" when none is picked). */
async function readCodexPick(): Promise<{ name: string; fallback: string }> {
  const clean = (text: string | undefined) => (text ?? '').replace(/[^a-z0-9-]/g, '').slice(0, 40)
  try {
    const [name, fallback] = (await readFile(CODEX_ACCOUNT_FILE, 'utf8')).trim().split(/\s+/)
    return { name: clean(name) || 'main', fallback: clean(fallback) || 'main' }
  } catch {
    return { name: 'main', fallback: 'main' }
  }
}

async function readCodexAccount(): Promise<string> {
  return (await readCodexPick()).name
}

/** The window, brought up; made again where it was closed while the companion stayed. */
function openMain() {
  if (!window) {
    createWindow()
    return
  }
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

/** Opened from the figures: a question of theirs may wait in another workflow than the one on screen, so that one comes to the front first. */
async function openBuilding(asks: string | null) {
  try {
    if (asks !== null && asks !== latestFlow.flow?.id && tabsNow().some(tab => tab.key === asks)) await selectTab(asks)
  } finally {
    openMain()
    send('building', null)
  }
}

/** What the bar needs: the flow (it folds it itself), the look, and Claude's own runs when there is no flow. */
function companionState() {
  const now = Date.now() / 1000
  const shown = companionFlow.workdir === null && config.workdir !== null ? liveFlow : companionFlow.payload
  const steps = [...fold(shown.events, now).values()]
  const flowBusy = steps.some(step => step.state === 'running' && step.kind !== 'gate' && step.kind !== 'steer')
  const gate = steps.some(step => step.state === 'waiting' && step.kind === 'gate')
  const runs: { who: string; title: string; since: number }[] = []
  for (const [provider, run] of running) runs.push({ who: provider, title: run.title, since: run.startedAt })
  for (const job of latestRuns) {
    if (job.state === 'running' && job.origin !== 'app') runs.push({ who: job.provider, title: job.title, since: now - job.seconds })
  }
  const claude = latestClaude
  const claudeBusy = claude !== null && claude.state !== 'idle'
  // a workflow elsewhere that waits for you, or moved in the last two minutes
  const elsewhere = deckOrder(registry, null).some(w => w.gate !== null || now - w.t < 120)
  return {
    busy: flowBusy || gate || runs.length > 0 || claudeBusy || elsewhere,
    theme: sideLook(),
    flow: shown,
    runs,
    claude,
    deck: deckInfo(),
    workflow,
  }
}

// ------------------------------------------------------ the figures on the desktop

let pets: Pets | null = null
/** The workflow they play: it changes only when the one they are at is over or quiet, or another waits for you. */
let petsFlow: { workdir: string | null; payload: FlowPayload } | null = null
const PETS_STAY = 180

async function followForPets() {
  const top = companionFlow.workdir === null && config.workdir !== null ? { workdir: config.workdir, payload: liveFlow } : companionFlow
  const mine = petsFlow?.payload.flow?.id
  if (mine && mine !== top.payload.flow?.id && petsFlow?.workdir) {
    const at = Date.now() / 1000
    const still = registry.find(w => w.flow === mine)
    const waits = registry.some(w => w.gate !== null && w.flow === top.payload.flow?.id)
    if (still && still.state === 'live' && at - still.t < PETS_STAY && !waits) {
      petsFlow = { workdir: petsFlow.workdir, payload: await flowPayload(petsFlow.workdir, mine) }
      return
    }
  }
  petsFlow = top
}

function petsScene() {
  const at = Date.now() / 1000
  const flow = petsFlow?.payload ?? liveFlow
  const steps = fold(flow.events, at)
  const over = flow.flow?.state === 'done'
  return {
    flow: flow.flow?.id ?? '',
    scene: { steps, flow: flow.flow?.id ?? '', place: petsFlow?.workdir ?? '', over, end: flow.events.findLast(e => e.kind === 'flow' && e.state === 'done'), paused: flow.paused, claude: latestClaude, runs: latestRuns, now: at, ...(flow.flow ? { lead: flow.flow.lead } : {}) },
  }
}

/** What is in their way on this computer, in words for the window. */
let notedOnce = ''
function petsNote() {
  const last = pets?.reports.at(-1)?.stage
  return deskNote({ platform: process.platform, wayland: WAYLAND, on: Boolean(pets?.out), failed: pets?.out && !pets.desk && typeof last === 'string' ? last : '' })
}

function startPets() {
  pets = new Pets({
    appDir: APP_DIR,
    distDir: __dirname,
    icon: ICON,
    statusDir: join(PLUGIN_ROOT, 'status'),
    runsDir: paths.runsDir,
    prefs: () => (WAYLAND ? { ...(config.pets as object | null), on: false } : config.pets ?? (process.platform === 'linux' ? { on: false } : null)),
    save: prefs => {
      config.pets = prefs
      saveConfig()
    },
    scene: petsScene,
    answer: async (flow, gate, answer) => {
      const target = petsFlow
      if (!target?.workdir) return { error: 'no folder' }
      // another workflow may have come to the front since the question was drawn
      if ((target.payload.flow?.id || target.workdir) !== flow) return { error: 'that review is not the one in front now' }
      const step = openGate(safeId(gate), undefined, target.payload.events)
      if (!step || !target.payload.flow) return { error: 'that review is already closed' }
      const result = await answerGate(target.workdir, target.payload.flow.id, step.id, answer)
      await sweep()
      return result
    },
    openMain: () => openMain(),
    openBuilding: asks => void openBuilding(asks),
    changed: () => void snapshot().then(state => send('state', state)),
    onRoof: how => send('roof', how),
  })
  // what the three have used is shown in the window all the same
  if (WAYLAND) for (const who of ['claude', 'gpt', 'gemini'] as const) pets.usage.look(who)
  else pets.start()
  placeBar()
}

// The building in the window is a place to stand: whoever works steps onto its roof while the window
// is looked at, and goes home a moment after it is not.
let roofAt: Roof | null = null
/** Null: a look that doesn't say; then its whole window counts. */
let papersAt: Papers | null = null
let roofUp = false
let roofLeft = false
let roofOff: NodeJS.Timeout | null = null
function placeRoof() {
  const used = window !== null && window.isVisible() && !window.isMinimized() && (window.isFocused() || config.pinned)
  const from = used ? window!.getContentBounds() : null
  pets?.papers(from ? (papersAt ?? [[0, 0, from.width, from.height]]).map(([l, t, r, b]) => [from.x + l, from.y + t, from.x + r, from.y + b]) : [])
  const there = window !== null && window.isVisible() && !window.isMinimized() && roofAt !== null
  const looked = there && (window!.isFocused() || config.pinned || Boolean(pets?.choosing))
  if (looked) {
    if (roofOff) clearTimeout(roofOff)
    roofOff = null
  }
  if (looked || (there && roofUp)) {
    const at = window!.getContentBounds()
    if (looked) roofLeft = false
    pets?.roof({ ...roofAt!, x: at.x + roofAt!.x, y: at.y + roofAt!.y, ...(roofLeft ? { left: true } : {}) })
    roofUp = true
    // a moment after nobody looks at it they go home; until they are down the roof is still under them
    if (!looked) roofOff ??= setTimeout(() => {
      roofOff = null
      if (roofLeft) roofUp = roofLeft = false
      else roofLeft = true
      placeRoof()
    }, roofLeft ? 9000 : 1500)
    return
  }
  if (roofOff) clearTimeout(roofOff)
  roofOff = null
  roofUp = roofLeft = false
  pets?.roof(null)
}

/** Above other windows. A see-through window asked for the 'floating' level never gets it on
 * Windows (Electron 45: an ordinary window in that corner covered the bar), so the bar takes the
 * 'screen-saver' level, set again when it shows and whenever Windows has dropped it. */
const COMPANION_LEVEL = 'screen-saver' as const
function keepCompanionOnTop() {
  if (companion?.isVisible() && !companion.isAlwaysOnTop()) companion.setAlwaysOnTop(true, COMPANION_LEVEL)
}
setInterval(keepCompanionOnTop, 4000)
// the sky behind the window buttons changes with the hour: their colour goes along
setInterval(() => {
  if (!window || window.isDestroyed() || config.theme !== 'house') return
  try {
    window.setTitleBarOverlay(titleColours())
  } catch {}
}, 60_000)

/** Shows, updates or fades the bar: while anything runs or waits for you, and a little after. */
async function updateCompanion() {
  if (!companion) return
  const state = companionState()
  const nowMs = Date.now()
  if (state.busy) idleSince = null
  else if (idleSince === null) idleSince = nowMs
  const lingering = idleSince !== null && nowMs - idleSince < LINGER_MS
  // always on: up whatever runs, so every workflow and agent can be followed without the Claude app
  const visible = config.companion === 'always' || (config.companion === 'auto' && (state.busy || (lingering && lastCompanion !== '') || nowMs < previewUntil))

  const text = JSON.stringify({ ...state, visible })
  if (text === lastCompanion) return
  lastCompanion = text
  if (visible && !companion.isVisible()) {
    const height = companionSize().height
    companion.setBounds(companionHome(height))
    companion.showInactive()
    keepCompanionOnTop()
  }
  companion.webContents.send('companion', { ...state, visible })
  if (!visible && companion.isVisible()) {
    setTimeout(() => {
      if (companion && lastCompanion && (JSON.parse(lastCompanion) as { visible?: boolean }).visible === false) companion.hide()
    }, 300)
  }
}

// ---------------------------------------------------------------- window

/** The folder to open: --workdir64=… (base64url, safe for any letters; one word, as Electron puts every switch before every value for a Bridge that is open already) first, then --workdir. */
function workdirFromArgs(argv: string[]): string | null {
  const encoded = argv.find(one => one.startsWith('--workdir64='))?.slice('--workdir64='.length)
  if (encoded) {
    try {
      const path = Buffer.from(encoded, 'base64url').toString('utf8')
      if (isFolder(path)) return resolve(path)
    } catch {
      // fall back to the plain one
    }
  }
  const at = argv.indexOf('--workdir')
  const path = at === -1 ? null : (argv[at + 1] ?? null)
  return path && isFolder(path) ? resolve(path) : null
}

/** The three window buttons, in the look's own colours. */
function titleColours() {
  if (config.theme === 'cli') return { color: '#1f1d1a', symbolColor: '#8b857a', height: 34 }
  if (config.theme === 'house') return { color: '#00000000', symbolColor: isDark(skyAt(new Date().getHours())) ? '#fff4e2' : '#4a382a', height: 44 }
  return { color: '#FAF9F5', symbolColor: '#5E5A54', height: 34 }
}

/** What the window shows until its page is painted: the sky of this hour, so nothing white flashes up. */
const SKIES = { dawn: '#b9b4dc', day: '#8fc3e4', dusk: '#4a478f', night: '#12163f' }
const ground = () => (config.theme === 'cli' ? '#151413' : config.theme === 'house' ? SKIES[skyAt(new Date().getHours())] : '#FAF9F5')

let spotting: NodeJS.Timeout | undefined
/** Remembers where the window is, once it rests there. */
function keepSpot() {
  clearTimeout(spotting)
  spotting = setTimeout(noteSpot, 700)
}
function noteSpot() {
  clearTimeout(spotting)
  if (!window || window.isDestroyed() || window.isMinimized() || window.isFullScreen() || !window.isVisible()) return
  const spot = { ...window.getNormalBounds(), max: window.isMaximized() }
  if (JSON.stringify(spot) === JSON.stringify(config.spot)) return
  config.spot = spot
  saveConfig()
}

function createWindow() {
  const spot = spotOf(config.spot, areas())
  window = new BrowserWindow({
    icon: ICON,
    ...spot,
    minWidth: Math.min(LEAST.width, spot.width),
    minHeight: Math.min(LEAST.height, spot.height),
    title: 'Bridge',
    backgroundColor: ground(),
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: titleColours(),
    alwaysOnTop: config.pinned,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      // Capture mode photographs the window while the companion sits on top: keep it painting.
      backgroundThrottling: !SHOT_DIR,
    },
  })
  window.once('ready-to-show', () => {
    if (config.spot?.max) window?.maximize()
    window?.show()
  })
  // Nothing outside the app's own page opens inside it.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.webContents.on('did-finish-load', () => {
    if (pendingAsk) send('ask', pendingAsk)
    pendingAsk = null
  })
  void window.loadFile(join(__dirname, 'index.html'))
  // one that was signed in meanwhile in a terminal is found when the window comes back
  window.on('focus', () => { if (Date.now() - ableAt > 60_000) void readAble() })
  for (const name of ['focus', 'blur', 'move', 'resize', 'minimize', 'restore', 'show', 'hide'] as const) window.on(name as 'focus', placeRoof)
  if (!SHOT_DIR) for (const name of ['move', 'resize', 'maximize', 'unmaximize'] as const) window.on(name as 'focus', keepSpot)
  if (!SHOT_DIR) window.on('close', noteSpot)
  window.on('closed', () => {
    window = null
    roofAt = papersAt = null
    placeRoof()
    // with the companion always on, Bridge stays: the bar keeps following the work, and a click on
    // it (or Bridge in the Start menu) opens the window again; a right click quits
    if (SHOT_DIR || (!pets?.out && (config.companion !== 'always' || !companion))) app.quit()
    else void updateCompanion()
  })
}

// Development only: BRIDGE_SHOT_DIR=<folder> opens the app with a throwaway
// profile, photographs each screen into that folder, sends one prompt from the
// BRIDGE_SHOT_PROMPT variable (if set) to Gemini, photographs the reply, and quits.
const SHOT_DIR = process.env.BRIDGE_SHOT_DIR
// A fresh profile per capture, unless BRIDGE_SHOT_PROFILE names one to reuse.
if (SHOT_DIR) app.setPath('userData', process.env.BRIDGE_SHOT_PROFILE || join(SHOT_DIR, `profile-${Date.now()}`))

async function shoot() {
  if (!SHOT_DIR || !window) return
  const web = window.webContents
  const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
  const snap = async (name: string) => writeFile(join(SHOT_DIR, `${name}.png`), (await web.capturePage()).toPNG())
  const snapCompanion = async (name: string) => {
    if (!companion) return
    await writeFile(join(SHOT_DIR, `${name}.png`), (await companion.webContents.capturePage()).toPNG())
  }
  const look = async (theme: 'cli' | 'drawn') => {
    config.theme = theme
    applyTheme()
    lastCompanion = ''
    void updateCompanion()
    send('state', await snapshot())
    await wait(1600)
  }
  /** Frames per second over two seconds of the live page, and the slowest frame. */
  const fps = () => web.executeJavaScript(`new Promise(done => { const times = []; let last = performance.now(); const start = last; const tick = now => { times.push(now - last); last = now; if (now - start < 2000) requestAnimationFrame(tick); else { times.sort((a, b) => a - b); done({ fps: Math.round(times.length / ((now - start) / 1000)), slowestMs: Math.round(times[times.length - 1]), p95Ms: Math.round(times[Math.floor(times.length * 0.95)]) }) } }; requestAnimationFrame(tick) })`)
  const report: Record<string, unknown> = {}
  previewUntil = Date.now() + 120_000
  // BRIDGE_SHOT_E2E: wait for a review to open in the flow, then answer it with a real click on the drawn look's Approve.
  // Only in a test project made for it (it holds .bridge/e2e-fixture), and only a timed review.
  if (process.env.BRIDGE_SHOT_E2E && config.workdir && existsSync(join(config.workdir, '.bridge', 'e2e-fixture'))) {
    await look('drawn')
    let gate: ReturnType<typeof openGate> = null
    for (let i = 0; i < 240 && !gate; i++) {
      gate = [...fold(liveFlow.events, Date.now() / 1000).values()].find(step => step.kind === 'gate' && step.state === 'waiting' && !step.noAuto) ?? null
      if (!gate) await wait(500)
    }
    await wait(1500)
    await snap('e2e-1-review')
    if (gate) {
      const selector = JSON.stringify(`.d-card[data-id="${gate.id}"] .d-btn[data-answer="approve"]:not(:disabled)`)
      report.clicked = await web.executeJavaScript(`(() => { const b = document.querySelector(${selector}); if (!b) return false; b.click(); return true })()`)
      await wait(1500)
      // the click must have become the review's answer, written by the app
      // in the flow's own control folder
      const own = join(config.workdir, '.bridge', 'control', liveFlow.flow?.id ?? '', `gate-${gate.id}.json`)
      const answer = await readFile(own, 'utf8').catch(() => '')
      report.answered = answer.includes('"by":"you"') && answer.includes('"approve"')
    }
    await wait(2500)
    await snap('e2e-2-after')
    await look('cli')
    await snap('e2e-3-cli')
  }
  for (const theme of ['cli', 'drawn'] as const) {
    await look(theme)
    await snap(`${theme}-flow`)
    // the step editor, open over the window, with a step of medium chosen
    await web.executeJavaScript("window.__bridgeFlow && window.__bridgeFlow.openSteps()").catch(() => undefined)
    await wait(500)
    await web.executeJavaScript("(() => { const b = document.querySelector('.st-chip[data-size=medium][data-i=\"2\"]'); if (b) b.click() })()").catch(() => undefined)
    await wait(500)
    await snap(`${theme}-steps`)
    await web.executeJavaScript("window.__bridgeFlow && window.__bridgeFlow.closeSteps()").catch(() => undefined)
    report[theme] = await fps()
    // three moments of the companion's motion, to check the step it shows by animation
    await snapCompanion(`${theme}-companion`)
    await wait(450)
    await snapCompanion(`${theme}-companion-b`)
    await wait(450)
    await snapCompanion(`${theme}-companion-c`)
    if (companion) {
      // the row as the pointer on the bar opens it, then shut again
      rowHeld = true
      setRow(true)
      await wait(700)
      await snapCompanion(`${theme}-companion-open`)
      rowHeld = false
      setRow(false)
      await wait(600)
    }
  }
  const errors = await web.executeJavaScript(`window.__errors || []`).catch(() => [])
  await writeFile(join(SHOT_DIR, 'report.json'), JSON.stringify({ ...report, errors }, null, 2))
  app.quit()
}

/** Bridge in the Start menu, found and opened like any app (and pinned to the taskbar from
 * there), kept pointing at this copy of the app. */
function ensureStartMenu() {
  if (process.platform !== 'win32' || SHOT_DIR) return
  const link = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Bridge.lnk')
  const want = { target: process.execPath, args: `"${APP_DIR}"`, cwd: APP_DIR, icon: ICON, iconIndex: 0, appUserModelId: 'Bridge', description: 'Bridge: Claude, Codex and Gemini at work' }
  try {
    if (existsSync(link)) {
      const have = shell.readShortcutLink(link)
      if (have.target === want.target && have.args === want.args && have.icon === want.icon) return
    }
    shell.writeShortcutLink(link, existsSync(link) ? 'replace' : 'create', want)
  } catch {
    // Bridge still opens with /bridge
  }
}

/** Opened from the Start menu (launch.js builds first and says so with --built): a build older than
 * its sources (a plugin update) is built again, and Bridge opens on the new one. */
function rebuiltForStart(): boolean {
  if (SHOT_DIR || process.argv.includes('--built')) return false
  const result = buildIfStale(APP_DIR, { node: process.execPath, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, quiet: true })
  // not before Electron is ready: until then it is only a line in the terminal on Linux (electronjs.org/docs/latest/api/dialog)
  if (result === 'failed' || result === 'refused') void app.whenReady().then(() => dialog.showErrorBox('Bridge', 'Bridge could not be built after an update. Open it once with /bridge in Claude Code to see why.'))
  return result === 'built'
}

/** What Electron itself was told as Bridge was started (--ozone-platform=x11), without Bridge's own words. */
const ownSwitches = () => process.argv.slice(2).filter((arg, i, all) => !/^--(workdir|workdir64=.*|ask(=.*)?|built)$/.test(arg) && !/^--(workdir|ask)$/.test(all[i - 1] ?? ''))

// Opened from the Start menu after an update: that still points to the version before, which hears nothing of
// the sessions that run now. The version in use opens in its place, once it is set up.
const next = SHOT_DIR ? null : successor(PLUGIN_ROOT)
const nextElectron = next && electronOf(next)

if (next && nextElectron) {
  app.relaunch({ execPath: nextElectron, args: [join(next, 'app'), ...process.argv.slice(2).filter(arg => arg !== '--built')] })
  app.exit(0)
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else if (rebuiltForStart()) {
  app.releaseSingleInstanceLock()
  app.relaunch({ args: [...process.argv.slice(1), '--built'] })
  app.exit(0)
} else if (!existsSync(join(__dirname, 'index.html'))) {
  // the build stopped half-way, as rebuiltForStart says, and had cleared away the one before: there is no page to show
  void app.whenReady().then(() => app.exit(1))
} else {
  app.on('second-instance', (_event, argv) => {
    const dir = workdirFromArgs(argv)
    const who = askFromArgs(argv)
    // updated while it was open: the version in use opens in its place, unless a run of its own is going on
    const newer = running.size ? null : successor(PLUGIN_ROOT)
    const program = newer && electronOf(newer)
    if (newer && program) {
      app.relaunch({ execPath: program, args: [join(newer, 'app'), ...ownSwitches(), ...(dir ? [`--workdir64=${Buffer.from(dir, 'utf8').toString('base64url')}`] : []), ...(who ? [`--ask=${who}`] : [])] })
      return app.quit()
    }
    if (dir && dir !== config.workdir) void setWorkdir(dir)
    if (who) askAgent(who)
    else openMain()
  })

  // its own name in the taskbar, so Windows shows the app's logo and not Electron's
  if (process.platform === 'win32') app.setAppUserModelId('Bridge')
  // no default menu: its Ctrl+W closed the window, and Ctrl+W closes a tab here. On macOS copy, paste and
  // quit come from the menu, so there it is a small one, without "close" and "reload".
  Menu.setApplicationMenu(process.platform !== 'darwin' ? null : Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'window', label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }] },
  ]))
  // after a reset of the graphics chip Chromium would refuse the figures' canvas
  app.disableDomainBlockingFor3DAPIs()
  // no page here needs the camera, the microphone or the like, and Electron says yes to whatever a page asks for
  app.on('session-created', made => made.setPermissionRequestHandler((_page, _what, answer) => answer(false)))
  void app.whenReady().then(async () => {
    await loadConfig()
    if (!SHOT_DIR) void writeLook()
    const found = findBash({
      env: process.env,
      platform: process.platform,
      exists: path => existsSync(path),
      which: command => {
        for (const dir of (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':')) {
          for (const ext of process.platform === 'win32' ? ['.exe', '.cmd', ''] : ['']) {
            const candidate = join(dir, command + ext)
            if (dir && existsSync(candidate)) return candidate
          }
        }
        return null
      },
    })
    if ('path' in found) bash = found.path
    else bashError = found.error
    wireIpc()
    void readAble()
    pendingAsk = askFromArgs(process.argv)
    const fromArgs = workdirFromArgs(process.argv)
    await setWorkdir(fromArgs ?? config.workdir)
    createWindow()
    if (!WAYLAND) createCompanion()
    // the screen it was on is unplugged, or a screen is another size now: the bar stays where it can be seen
    for (const change of ['display-removed', 'display-metrics-changed'] as const) screen.on(change as 'display-removed', () => companion?.setBounds(companionHome(companionSize().height)))
    if (!SHOT_DIR) startPets()
    ensureStartMenu()
    if (next) void dialog.showMessageBox({ type: 'info', title: 'Bridge', message: 'Bridge was updated', detail: 'Type /bridge in a new Claude Code session to set up the new version. This is still the one before.' })
    // macOS: Bridge's picture in the Dock in place of Electron's, and a click there opens the window again
    app.dock?.setIcon(ICON)
    app.on('activate', () => { if (!window || window.isMinimized()) openMain() })
    sweepTimer = setInterval(() => void sweep(), SWEEP_MS)
    if (SHOT_DIR) window?.once('ready-to-show', () => void shoot())
  })

  app.on('window-all-closed', () => app.quit())

  // Every way out (closing the window, Cmd+Q, app.quit) comes through here once:
  // stop every run's whole process tree first, giving up after 8 s, then quit.
  let isLeaving = false
  app.on('before-quit', event => {
    if (isLeaving) return
    isLeaving = true
    if (!SHOT_DIR) noteSpot()
    if (sweepTimer) clearInterval(sweepTimer)
    pets?.stop()
    for (const one of watchers) one.close()
    event.preventDefault()
    const release = Promise.all([saving, ...registry.map(w => queuePause(w.workdir, w.flow, false).catch(() => undefined))])
    if (!running.size) {
      void Promise.race([release, new Promise(done => setTimeout(done, 3000))]).then(() => app.quit())
      return
    }
    const stops = [...running.values()].map(({ handle: run }) => run.stop().catch(() => undefined))
    void Promise.race([Promise.all([...stops, release]), new Promise(done => setTimeout(done, 8000))]).then(() => app.quit())
  })
}
