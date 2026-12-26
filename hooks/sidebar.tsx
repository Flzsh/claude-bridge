// The Bridge pane: a sidebar in Claude Code that shows the workflow in the
// Bridge app's look. In the painted one ("house") it is a window onto the app's own
// place: the building, who is on it, a board that says what matters now and carries its
// answers (hooks/house.tsx). In the terminal and the drawn look: the whole workflow
// on top, every step in its agent's lane, and below it the step in focus (what
// it is doing, or the review's points and countdown). It answers a review
// (approve, pause, decline, or a change), says what became of a note for the next step,
// starts a workflow when none runs, and lists the Codex and Gemini runs.
//
// Every answer goes through flow.sh, the same writer the app and Claude use.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { HouseNews, SidebarOpen, SidebarState, SidebarTab } from '../types'
import { bashPath, bashWords } from '../core/console'
import { ofFlow, parseFlow, type FlowEvent } from '../core/flow'
import { ago, emptyAlt, emptySvg, lastFlow, onWhite, PANE_THEME, PANE_THEME_WHITE, paneAlt, paneModel, paneSvg, pictureWidth, type EmptyModel, type PaneTheme } from '../core/pane'
import { houseAlt, houseModel, newsOf, NO_NEWS } from '../core/pane-house'
import type { Act } from '../core/pane-scene'
import { NAME } from '../core/paint'
import { skyAt, type Sky } from '../core/sky'
import { parseWorkflow, type Workflow } from '../core/workflow'
import { chooseWorkflow, FLOW_ID, flowOfCommand, readRecord, type Registered } from '../core/workflows'
import { IDLE_H, SIDEBAR_W, sidebarView, type FlowHead, type Look } from '../core/sidebar'
import { findBash, NO_BASH, openConsole } from './console-pane'
import { drawScene, loadArt, paneSize, sceneOf, sheetMakers, sheetTheme } from './house'
import { openApp } from './launch'
import { readText, recentRuns, runsSection, runsSheet } from './runs'
import { currentStatus } from './status'

export const PANE = 'bridge'
const TITLE = 'Bridge'
/** The flow file is not read past this size (flow.sh starts a new one at 2 MB). */
const MAX_FLOW = 8 * 1024 * 1024
/** How long "read your note" stays. */
const READ_SHOWN = 30
/** How long the painted pane says what a press did. */
const NOTICE_SHOWN = 9
const CLOSED: SidebarOpen = { floor: null, floors: false, lines: false }

const NEW_SIDEBAR: SidebarState = {
  look: 'cli',
  svg: '',
  alt: '',
  height: IDLE_H,
  flow: null,
  live: false,
  finished: false,
  paused: false,
  gate: null,
  claude: { busy: false, detail: '' },
  notes: { waiting: 0, readAt: null },
  notice: null,
  sends: 0,
  opened: false,
}
// Change the tag when SidebarState's fields change: it declines what an earlier version stored.
const sidebar = atom({ plugin: 'codex-bridge', key: 'sidebar' } as const, NEW_SIDEBAR, { shape: 'sidebar-3' })

// Set at session start.
let cwd = ''
let root = ''
let bash = 'bash'
// Each folder's flow file as last read: its size and time, and its events.
const flowFiles = new Map<string, { sig: string; events: FlowEvent[] }>()
// Bridge's record of every workflow (<plugin>/status/flows), read every few polls.
let registry: Registered[] = []
let registryAt = 0
// The flow the pane shows and its folder, which its controls act on.
let shown: { flow: string | null; dir: string } = { flow: null, dir: '' }
// This chat's id, which flow.sh stamps on the workflows it starts.
let me = ''
// The picture is made again only when what it shows changes, so its motion is not restarted.
let pictureKey = ''
let picture = { svg: '', alt: '', height: IDLE_H }
let notesBefore = 0
// Whose notes those were: another workflow with fewer has not read any.
let notesOf: string | null = null
// When the last notice was said (epoch seconds).
let noticeAt = 0
// The pane's width in cells, as it last drew: the picture is laid out for it at the next poll.
let paneColumns = 0

export async function startSidebar($: EngineInterface, sessionCwd: string) {
  cwd = sessionCwd
  me = await $.session.id()
  root = $.plugin.root.replace(/[\\/]+$/, '')
  bash = await findBash($, root)
  // Opened beside the chat without taking the keyboard, once a session: a reload of the
  // plugin runs this again, and a pane the person closed stays closed.
  if ((await read($, sidebar)).opened) return
  await update($, sidebar, state => ({ ...state, opened: true }))
  await $.ui.open({ id: PANE, title: TITLE })
}

export async function openSidebar($: EngineInterface) {
  await $.ui.open({ id: PANE, title: TITLE, focus: true })
}

/** The app's look, as it writes it for this pane, and whether it sits on white (for Claude Code
 * in its light theme; the drawn look has its own paper); the terminal look on dark until it has. */
async function readLook($: EngineInterface): Promise<{ look: SidebarState['look']; white: boolean }> {
  try {
    const saved = JSON.parse(await readText($, `${root}/status/look.json`)) as { theme?: string; pane?: string }
    const look = saved.theme === 'house' || saved.theme === 'drawn' ? saved.theme : 'cli'
    return { look, white: look !== 'drawn' && saved.pane === 'white' }
  } catch {
    return { look: 'cli', white: false }
  }
}

/** The colours the pane is drawn in: the look's, or the terminal look's on white. */
export function paneTheme(look: Look, white?: boolean): PaneTheme {
  return look === 'cli' && white ? PANE_THEME_WHITE : PANE_THEME[look]
}

/** The painted pane's sky: by day on white, by night on dark, and as the hour has it. */
export function paneSky(white: boolean, hour: number): Sky {
  const now = skyAt(hour)
  return white ? (now === 'dawn' ? 'dawn' : 'day') : now === 'dusk' ? 'dusk' : 'night'
}

/** The owner's steps (the app's step editor writes them), else the defaults. */
async function readWorkflow($: EngineInterface): Promise<Workflow> {
  try {
    const file = `${root}/workflow.json`
    return parseWorkflow((await $.fs.exists(file)) ? await readText($, file) : null)
  } catch {
    return parseWorkflow(null)
  }
}

/** A folder's flow file's events, read again only when the file changed. */
async function readEvents($: EngineInterface, dir: string): Promise<FlowEvent[]> {
  const file = `${dir}/.bridge/flow.jsonl`
  let sig = ''
  try {
    if (await $.fs.exists(file)) {
      const stat = await $.fs.stat(file)
      sig = stat.size > MAX_FLOW ? 'too-big' : `${stat.size}:${stat.mtimeMs}`
    }
  } catch {
    sig = ''
  }
  const before = flowFiles.get(dir)
  if (before && before.sig === sig) return before.events
  const events = sig && sig !== 'too-big' ? parseFlow(await readText($, file)) : []
  flowFiles.set(dir, { sig, events })
  return events
}

const REGISTRY_MS = 4500

/** Bridge's record of workflows in any folder, read every few seconds. */
async function readRegistry($: EngineInterface, now: number): Promise<Registered[]> {
  if (now * 1000 - registryAt < REGISTRY_MS) return registry
  registryAt = now * 1000
  const dir = `${root}/status/flows`
  const found: Registered[] = []
  try {
    if (await $.fs.exists(dir)) {
      const files = (await $.fs.list(dir)).filter(entry => entry.kind === 'file' && /^[\w.-]{1,85}\.json$/.test(entry.name)).map(entry => entry.name).sort()
      // an id starts with its time: the last ones are the newest
      for (const name of files.slice(-80)) {
        try {
          const record = readRecord(await readText($, `${dir}/${name}`))
          if (record) found.push(record)
        } catch {
          // mid-write: the next read sees it
        }
      }
    }
  } catch {
    // no registry yet
  }
  registry = found
  return registry
}

/** A flow's own control folder, the only one flow.sh reads; null without a flow. */
const controlDir = (dir: string, flow: string | null): string | null =>
  flow && /^[\w.-]{1,80}$/.test(flow) && !flow.startsWith('.') ? `${dir}/.bridge/control/${flow}` : null

/** Notes not yet read: flow.sh marks one .taken when the next step of the one that leads reads it. */
async function waitingNotes($: EngineInterface, workdir: string, flow: string | null): Promise<number> {
  const dir = controlDir(workdir, flow)
  try {
    if (dir && (await $.fs.exists(dir))) return (await $.fs.list(dir)).filter(entry => entry.kind === 'file' && /^steer-.+\.json$/.test(entry.name)).length
  } catch {
    // gone between the look and the list
  }
  return 0
}

const NOTHING: ReturnType<typeof currentStatus> = { state: 'idle', detail: '', since: 0 }

/** Keeps the pane in step with the flow, the app's look and Claude's own state. */
export async function pollSidebar($: EngineInterface) {
  if (!cwd) return
  const now = (await $.clock.now()) / 1000
  const { look, white: onLight } = await readLook($)
  // the drawn picture stands in for the painted one where that cannot be laid out
  const pictureLook: Look = look === 'house' ? 'drawn' : look
  const white = look === 'cli' && onLight
  const records = await readRegistry($, now)
  const choice = await chooseFlow($, records, now)
  const dir = choice.dir
  const all = await readEvents($, sameDir(dir, cwd) ? cwd : dir)
  const id = choice.flow
  const mine = id ? ofFlow(all, id) : []
  shown = { flow: id, dir }
  const start = mine.find(e => e.kind === 'flow' && e.title !== undefined)
  const head: FlowHead | null =
    id && start
      ? {
          id,
          title: start.title ?? 'workflow',
          size: typeof start.size === 'string' ? start.size : null,
          state: mine.some(e => e.kind === 'flow' && e.state === 'done') ? 'done' : null,
        }
      : null
  const control = controlDir(dir, id)
  const paused = control !== null && (await $.fs.exists(`${control}/pause.json`))
  const workflow = await readWorkflow($)
  const view = sidebarView(mine, head, paused, now, workflow)
  // what this chat is doing belongs to the workflow it leads: one that another AI or another chat runs has none of it
  const lead = { who: start?.lead ?? 'claude', here: choice.mine && (start?.lead ?? 'claude') === 'claude' }
  const status = !view || lead.here ? currentStatus() : NOTHING
  const busy = status.state !== 'idle'
  const model = view ? paneModel(mine, head, paused, now, busy, workflow) : null

  // with no workflow: the shape of one, waiting for you, then the last one and the last runs
  const own = model ? null : await ownLast($, records, now)
  const empty: EmptyModel | null = model
    ? null
    : {
        busy,
        last: own?.last ?? null,
        runs: recentRuns().map(job => ({ provider: job.provider, title: job.title, state: job.state, ago: job.endedAgo === null ? 'running' : ago(job.endedAgo) })),
      }

  // the picture is made again only when what it shows, or the pane's width, changes (it moves by itself)
  const width = pictureWidth(paneColumns)
  const key = JSON.stringify([pictureLook, white, width, model ?? empty])
  if (key !== pictureKey) {
    pictureKey = key
    // bare: the pane around it is drawn in the look, its ground and edge
    const drawn = model ? paneSvg(model, pictureLook, now, width, 'bare') : emptySvg(empty!, pictureLook, width, 'bare')
    const svg = white ? onWhite(drawn) : drawn
    picture = {
      svg,
      alt: model ? paneAlt(model) : emptyAlt(empty!),
      height: Number(/height="(\d+)"/.exec(svg)?.[1] ?? IDLE_H),
    }
  }

  const waiting = await waitingNotes($, dir, id)
  const before = await read($, sidebar)
  const readAt = notesOf !== id ? null : waiting < notesBefore ? now : before.notes.readAt !== null && now - before.notes.readAt < READ_SHOWN ? before.notes.readAt : null
  notesBefore = waiting
  notesOf = id

  const house =
    look === 'house'
      ? houseModel(view ? mine : [], view ? head : null, {
          claude: status, paused, at: now, workflow,
          last: own?.last ? { words: `${own.last.title}, ${own.last.finished ? 'finished' : 'stopped'} ${own.last.ago}`, events: own.events } : null,
        })
      : null
  const same = before.house !== null && before.house !== undefined && before.house.flow === house?.flow

  const next: SidebarState = {
    ...before,
    look,
    white: onLight,
    ...picture,
    ...(house
      ? {
          house,
          alt: houseAlt(house),
          sky: paneSky(onLight, new Date(now * 1000).getHours()),
          news: same ? newsOf(before.house!, house, before.news && JSON.stringify(before.news) !== oldNews ? before.news : NO_NEWS) : NO_NEWS,
          open: same ? { ...(before.open ?? CLOSED), ...(before.house!.ask?.id === house.ask?.id ? {} : { lines: false }) } : CLOSED,
          notice: before.notice !== null && now - noticeAt > NOTICE_SHOWN ? null : before.notice,
        }
      : { house: null, news: NO_NEWS }),
    flow: view ? view.id : null,
    tabs: choice.tabs,
    live: Boolean(view && !view.finished),
    finished: Boolean(view?.finished),
    fell: Boolean(view?.fell),
    paused,
    gate: view?.gate ? { id: view.gate.id, title: view.gate.title, noAuto: view.gate.noAuto } : null,
    lead: view ? lead : undefined,
    claude: { busy, detail: status.state === 'tool' ? status.detail : status.state === 'thinking' ? 'thinking' : '' },
    notes: { waiting, readAt },
  }
  // the board unrolls for what the workflow says, not again as a line under it comes or goes
  if (next.news?.turned && before.news?.turned && (next.notice !== before.notice || JSON.stringify(next.notes) !== JSON.stringify(before.notes))) next.news = { ...next.news, turned: false }
  if (JSON.stringify(next) !== JSON.stringify(before)) await update($, sidebar, () => next)
}

async function say($: EngineInterface, notice: string | null) {
  noticeAt = (await $.clock.now()) / 1000
  await update($, sidebar, state => ({ ...state, notice, ...quiet(state) }))
}

/** The board as it hangs: what changes on it now does not unroll it again. */
const quiet = (state: SidebarState): Pick<SidebarState, 'news'> => (state.news ? { news: { ...state.news, turned: false } } : {})

/** Two paths to one folder (Windows paths: case and slashes ignored). */
function sameDir(a: string, b: string): boolean {
  const norm = (path: string) => (/^[A-Za-z]:[\\/]/.test(path) ? path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() : path.replace(/\/+$/, ''))
  return norm(a) === norm(b)
}

/** The last workflow this chat ran, however long ago, for the pane with none running. */
async function ownLast($: EngineInterface, records: readonly Registered[], now: number): Promise<{ last: EmptyModel['last']; events: FlowEvent[] }> {
  const own = records.filter(one => me !== '' && one.chat === me).sort((a, b) => b.t - a.t)[0]
  if (!own) return { last: null, events: [] }
  const all = await readEvents($, own.workdir)
  return { last: lastFlow(all, own.flow, now), events: ofFlow(all, own.flow) }
}

/** The flow the pane shows, its folder, and the tabs (core/workflows.ts). */
async function chooseFlow($: EngineInterface, records: readonly Registered[], now: number): Promise<{ flow: string | null; dir: string; tabs: SidebarTab[] | undefined; mine: boolean }> {
  const { pick, chat } = await read($, sidebar)
  const choice = chooseWorkflow(records, { pick, chat, me }, now)
  const mine = choice.flow !== null && (choice.flow === chat || (me !== '' && choice.record?.chat === me))
  return { flow: choice.flow, dir: choice.record?.workdir || cwd, tabs: choice.tabs, mine }
}

/** A tab picked in the pane: it shows until the chat starts another workflow. */
async function pickTab($: EngineInterface, flow: string) {
  await update($, sidebar, state => ({ ...state, pick: flow }))
  await pollSidebar($)
}

/** This chat's own flow.sh commands name the workflow it runs: the pane shows that one. A flow.sh
 * start prints its id; a later command runs in the folder's current flow, or the one it names. */
export async function noteChatFlow($: EngineInterface, command: string, stdout: string) {
  const about = flowOfCommand(command, stdout)
  if (!about) return
  let flow: string | undefined = 'flow' in about ? about.flow : undefined
  if (!flow && 'dir' in about) {
    try {
      flow = (await readText($, `${about.dir ?? cwd}/.bridge/flow-current`)).trim()
    } catch {
      flow = undefined
    }
  }
  if (!flow || !FLOW_ID.test(flow)) return
  if ((await read($, sidebar)).chat === flow) return
  await update($, sidebar, state => ({ ...state, chat: flow, pick: null }))
}

/** Runs flow.sh in this session's folder, as the app and Claude do. */
/** `flow`: the flow the pane shows, so an answer never lands on one that started meanwhile;
 * its folder is the one the pane shows, which may not be this session's. */
async function flowSh($: EngineInterface, args: string[], flow: string | null = null): Promise<{ ok: boolean; out: string }> {
  const dir = shown.dir || cwd
  if (!bash) return { ok: false, out: NO_BASH }
  try {
    const result = await $.process.run([bash, ...bashWords([bashPath(`${root}/skills/codex-bridge/flow.sh`), ...args])], {
      cwd: dir,
      env: { BRIDGE_WORKDIR: dir, ...(flow ? { BRIDGE_FLOW_ID: flow } : {}) },
      timeoutMs: 20_000,
    })
    return { ok: result.exitCode === 0, out: `${result.stdout}\n${result.stderr}`.trim() }
  } catch (error) {
    return { ok: false, out: error instanceof Error ? error.message : String(error) }
  }
}

/** The one that leads the workflow shown, by name; and where a word to it is said: in this chat, or in the app. */
const leader = (state: SidebarState) => NAME[state.lead?.who ?? 'claude']
const said = (state: SidebarState) => (state.lead?.here === false ? 'app' : 'chat')
/** What became of the notes left for its next step. */
const waits = (state: SidebarState, one: string) => `${state.notes.waiting === 1 ? one : `${state.notes.waiting} notes wait`} for ${leader(state)}'s next step`

async function answer($: EngineInterface, kind: 'approve' | 'decline' | 'steer', text?: string) {
  const state = await read($, sidebar)
  const { gate } = state
  if (!gate) return say($, 'That review is already closed.')
  const run = await flowSh($, ['answer', kind, '--gate', gate.id, ...(text ? ['--text', text] : [])], state.flow)
  if (!run.ok) return say($, `Could not answer: ${run.out.split('\n').at(-1) ?? 'flow.sh failed'}`)
  if (run.out.includes('ANSWER=taken')) return say($, 'Already answered (the time ran out, or the app answered first).')
  const lead = leader(state)
  await say($, kind === 'approve' ? `Approved. ${lead} carries on.` : kind === 'decline' ? `${gate.noAuto ? 'Not now' : 'Declined'}. ${lead} stops and asks you what instead.` : `Sent. ${lead} applies the change and opens a new review.`)
  await pollSidebar($)
}

/** The terminal look on dark or on white, the painted one by night or by day, switched from the pane itself. The choice is kept in
 * look.json beside the app's look; the app reads it back, so its setting shows the same. */
async function toggleWhite($: EngineInterface) {
  const file = `${root}/status/look.json`
  let saved: Record<string, unknown> = {}
  try {
    const parsed: unknown = JSON.parse(await readText($, file))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed as Record<string, unknown>
  } catch {
    // none yet: the terminal look on dark
  }
  const pane = saved.pane === 'white' ? 'dark' : 'white'
  try {
    await $.fs.write(file, JSON.stringify({ ...saved, theme: saved.theme === 'drawn' || saved.theme === 'house' ? saved.theme : 'cli', pane }))
  } catch {
    return say($, 'Could not switch the pane.')
  }
  await pollSidebar($)
}

/** Opens the app. Where it cannot, the chat keeps what to do: a toast is gone before anybody has copied it. */
async function showApp($: EngineInterface, ask?: 'codex'): Promise<boolean> {
  const why = await openApp($, root, cwd, ask)
  if (why) $.ui.log(why)
  return !why
}

/** Codex straight, without Claude between: Bridge opens on its Codex page, the box addressed to
 * Codex. Where the app is not set up, the console beside the chat stands in. */
async function askCodex($: EngineInterface) {
  if (!(await showApp($, 'codex'))) await openConsole($)
}

async function setPause($: EngineInterface) {
  const state = await read($, sidebar)
  const { paused } = state
  const run = await flowSh($, ['answer', paused ? 'resume' : 'pause'], state.flow)
  await say($, run.ok ? (paused ? 'Resumed.' : `Paused. ${leader(state)} waits at its next step.`) : `Could not change the pause: ${run.out.split('\n').at(-1) ?? 'flow.sh failed'}`)
  await pollSidebar($)
}

/** A workflow is started in the chat: the words that start one are put into its box, to be finished there. */
async function beginWorkflow($: EngineInterface) {
  const { text } = await $.prompt.read()
  if (text.trim().endsWith(BEGIN.trim())) return
  await $.prompt.fill({ text: text && !/\s$/.test(text) ? ` ${BEGIN}` : BEGIN, mode: 'append' })
}
const BEGIN = 'Start a Bridge workflow: '

async function setOpen($: EngineInterface, change: (open: SidebarOpen) => Partial<SidebarOpen>) {
  await update($, sidebar, state => ({ ...state, open: { ...(state.open ?? CLOSED), ...change(state.open ?? CLOSED) }, ...quiet(state) }))
}

/** What a press in the painted pane does. */
function pressed($: EngineInterface, act: Act, id: string): Promise<unknown> {
  switch (act) {
    case 'approve': return answer($, 'approve')
    case 'decline': return answer($, 'decline')
    case 'pause': return setPause($)
    case 'new': return beginWorkflow($)
    case 'tab': return pickTab($, id)
    case 'floor': return setOpen($, open => ({ floor: open.floor === id ? null : id }))
    case 'floors': return setOpen($, open => ({ floors: !open.floors, floor: null }))
    case 'lines': return setOpen($, open => ({ lines: !open.lines }))
    case 'app': return showApp($)
    case 'codex': return askCodex($)
    case 'light': return toggleWhite($)
  }
}

// How the painted pane was last drawn (its size, sky, and what is open in it) and the floor whose
// story was open; the news that was over when either changed.
let drawnAs = ''
let floorOpen: string | null = null
let oldNews = ''
let stoodNews = ''
/** News is shown once. A pane laid out anew (made wider, by night, all its floors shown) has nothing
 * in it arrive again; one whose floor is pressed draws only its building anew, which then just stands. */
function newsAt(news: HouseNews, layout: string, floor: string | null): HouseNews {
  const key = JSON.stringify(news)
  if (drawnAs && layout !== drawnAs) oldNews = key
  if (floor !== floorOpen) stoodNews = key
  drawnAs = layout
  floorOpen = floor
  return key === oldNews ? NO_NEWS : key === stoodNews ? { ...news, stands: true } : news
}

export function registerSidebar(on: On) {
  on('ui.message', { component: 'Pane', requestId: PANE, element: 'motion' }, async ($, e, next) => {
    const still = (e.data as { still?: unknown } | null)?.still === true
    if (((await read($, sidebar)).still ?? false) !== still) await update($, sidebar, state => ({ ...state, still }))
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Button, Markdown, Text } = table
    const st = await read($, sidebar)
    // the next poll lays the picture out for this width: a seat that draws it, at its full size
    // (not the terminal, nor the small form of a minimized pane)
    if (e.surface !== 'terminal' && e.props.placement !== 'widget') paneColumns = e.props.bodyColumns

    // the app's painted look: its place itself, edge to edge
    if (e.surface === 'desktop' && e.props.placement !== 'widget' && st.look === 'house' && st.house && st.sky) {
      const art = await loadArt($, root, st.house, st.sky, st.still ?? false)
      if (art) {
        const { Client, Svg } = $.ui.resolve(e)
        const note = st.notes.waiting > 0 ? waits(st, '1 note waits') : st.notes.readAt !== null ? `${leader(st)} read your note` : ''
        const size = paneSize(e.props.bodyColumns, e.props.scroll.bodyRows)
        const scene = sceneOf(st.house, {
          ...size,
          sky: st.sky,
          art,
          tabs: st.tabs ?? [],
          notice: st.notice ?? note,
          noticeTone: st.notice ? 'plain' : st.notes.waiting > 0 ? 'wait' : 'good',
          floor: st.open?.floor ?? null,
          allFloors: st.open?.floors ?? false,
          allLines: st.open?.lines ?? false,
          news: newsAt(st.news ?? NO_NEWS, JSON.stringify([size, st.sky, st.open?.floors, st.open?.lines]), st.open?.floor ?? null),
          still: st.still ?? false,
        })
        return (
          <Box flexDirection="column">
            {drawScene({ Box, Button, Svg }, scene, (act, id) => pressed($, act, id))}
            {await runsSheet($, { Box, Button, Markdown, Text }, sheetTheme(st.sky), sheetMakers(st.sky))}
            <Client key="motion" module="./motion.tsx" width={0} height={0} />
          </Box>
        )
      }
    }

    // the terminal draws no Svg: there the picture's words stand in for it
    const look: Look = st.look === 'house' ? 'drawn' : st.look
    const drawsPicture = e.surface !== 'terminal' && 'Svg' in table && Boolean(st.svg)
    // In its interactive frame: the desktop runs a picture's motion only there (as a plain image
    // it stands still). The frame takes its size outright (else it is 150 px tall), and it is
    // laid out no wider than the pane (pictureWidth), since a frame narrowed to fit keeps its
    // height and leaves blank bands around the drawing. Centred, the pane's ground beside it.
    const size = (attr: string, fallback: number) => Math.round(Number(new RegExp(`^<svg[^>]*\\s${attr}="(\\d+(?:\\.\\d+)?)"`).exec(st.svg)?.[1] ?? fallback))
    const pictureEl =
      drawsPicture && 'Svg' in table ? (
        <Box flexDirection="column" alignItems="center">
          <table.Svg key={`picture-${look}${st.white ? '-white' : ''}`} source={st.svg} alt={st.alt} width={size('width', SIDEBAR_W)} height={size('height', st.height)} isInteractive />
        </Box>
      ) : (
        <Text color={st.gate ? 'warning' : undefined}>{st.alt || 'No workflow.'}</Text>
      )

    // No text boxes: the pane sits beside the chat, and what you would type here (a workflow
    // to start, a note to steer, a change to a review) is said there.

    // Where the picture draws, the whole pane is in the look: one card filling the pane, its
    // ground and edge the look's, the picture bare on it, and around it the controls in the
    // look's colours (words, and buttons drawn as coloured words). The app keeps a thin margin
    // of its own around the card: what a plugin draws is clipped to the pane's inner box.
    if (drawsPicture) {
      const th = paneTheme(look, st.white)
      const style = { mono: th.mono, italic: th.italic }
      const say = (text: string) => (th.mono ? text.toLowerCase() : text)
      const words = (text: string, colour: string = th.dim, wrap: 'wrap' | 'truncate-end' = 'wrap') => (
        <Text color={colour} size="footnote" wrap={wrap} {...style}>
          {text}
        </Text>
      )
      const press = (key: string, _name: string, text: string, colour: string, onPress: () => unknown, strong = true) => (
        <Button key={key} label={text} plain dimColor={strong ? undefined : true} onPress={async () => onPress()}>
          <Text color={colour} weight={strong ? 'semibold' : undefined} {...style}>
            {text}
          </Text>
        </Button>
      )
      const pause = (key: string) =>
        press(key, st.paused ? 'Resume' : 'Pause', `${st.paused ? '▶' : '‖'} ${say(st.paused ? 'Resume' : 'Pause')}`, th.warn, () => setPause($))

      let parts = null
      if (st.gate) {
        const noAuto = st.gate.noAuto
        parts = (
          <Box flexDirection="column" gap="xs">
            {words(noAuto ? 'This one waits for your yes.' : st.paused ? 'Paused: it waits for you.' : `With no answer it carries on when the time runs out. Ask for changes in the ${said(st)}.`)}
            <Box flexDirection="row" gap="xs" flexWrap="wrap">
              {press('gate-approve', noAuto ? 'Yes' : 'Approve', `✓ ${say(noAuto ? 'Yes' : 'Approve')}`, th.ok, () => answer($, 'approve'))}
              {noAuto ? null : pause('gate-pause')}
              {press('gate-decline', noAuto ? 'Not now' : 'Decline', `✗ ${say(noAuto ? 'Not now' : 'Decline')}`, th.bad, () => answer($, 'decline'))}
            </Box>
          </Box>
        )
      } else if (st.live) {
        parts = (
          <Box flexDirection="column" gap="xs">
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="xs">
              {words(st.paused ? `Paused: ${leader(st)} waits at its next step.` : `Running. To steer it, tell ${leader(st)} in the ${said(st)}.`)}
              {pause('flow-pause')}
            </Box>
            {st.notes.waiting > 0 ? words(`◐ ${waits(st, 'Your note waits')}`, th.warn) : null}
            {st.notes.waiting === 0 && st.notes.readAt !== null ? words(`✓ ${leader(st)} read your note`, th.ok) : null}
          </Box>
        )
      }

      return (
        <Box
          flexDirection="column"
          backgroundColor={th.ground}
          borderStyle="round"
          borderColor={st.gate ? th.waitingEdge : th.edge}
          padding={0}
          minHeight={e.props.scroll.bodyRows}
        >
          {st.tabs && st.tabs.length > 0 ? (
            <Box flexDirection="row" gap="xs" flexWrap="wrap" paddingX="lg" paddingTop="sm">
              {st.tabs.map(tab => {
                const mark = tab.mark === 'waiting' ? '◇' : tab.mark === 'paused' ? '‖' : tab.mark === 'done' ? '✓' : tab.mark === 'fell' ? '×' : '✻'
                const name = tab.title.length > 16 ? `${tab.title.slice(0, 15)}…` : tab.title
                return press(`tab-${tab.flow}`, name, `${tab.active ? '▸ ' : ''}${mark} ${say(name)}`, tab.active ? th.accent : tab.mark === 'waiting' ? th.warn : th.dim, () => pickTab($, tab.flow), tab.active)
              })}
            </Box>
          ) : null}
          {pictureEl}
          <Box flexDirection="column" gap="xs" paddingX="lg" paddingBottom="md">
            {st.claude?.busy && st.claude.detail ? words(`Claude now: ${st.claude.detail}`, th.dim, 'truncate-end') : null}
            {parts}
            {st.notice ? words(st.notice) : null}
            <Box flexDirection="row" gap="xs" flexWrap="wrap" justifyContent="flex-end">
              {look === 'cli' ? press('pane-white', 'Pane colour', st.white ? '◑ dark' : '◐ white', th.dim, () => toggleWhite($), false) : null}
              {press('open-app', 'Open app', say('App ↗'), th.dim, () => showApp($), false)}
              {press('ask-codex', 'Ask Codex', say('Codex ↗'), th.ok, () => askCodex($), false)}
            </Box>
            {await runsSection($, { Box, Button, Markdown, Text }, th)}
          </Box>
        </Box>
      )
    }

    // what Claude does right now, in words (the picture moves; this names it)
    const claudeNow = st.claude?.busy && st.claude.detail ? <Text dimColor wrap="truncate-end">{`Claude now: ${st.claude.detail}`}</Text> : null

    let controls
    if (st.gate) {
      controls = (
        <Box flexDirection="column" marginTop={1}>
          <Text weight="semibold" color="warning">{`Your turn: ${st.gate.title}`}</Text>
          <Text dimColor>
            {st.gate.noAuto
              ? 'This one waits for your yes.'
              : st.paused
                ? 'Paused: it waits for you.'
                : `Approve, pause or decline here, or ask for a change in the ${said(st)}. With no answer it carries on by itself when the time runs out.`}
          </Text>
          <Box flexDirection="row" marginTop={1}>
            <Button key="gate-approve" label={st.gate.noAuto ? 'Yes' : 'Approve'} onPress={() => answer($, 'approve')} />
            {!st.gate.noAuto && <Button key="gate-pause" label={st.paused ? 'Resume' : 'Pause'} onPress={() => setPause($)} />}
            <Button key="gate-decline" label={st.gate.noAuto ? 'Not now' : 'Decline'} onPress={() => answer($, 'decline')} />
          </Box>
        </Box>
      )
    } else if (st.live) {
      controls = (
        <Box flexDirection="column" marginTop={1}>
          <Box flexDirection="row" justifyContent="space-between">
            <Text dimColor>{st.paused ? `Paused: ${leader(st)} waits at its next step.` : `Running. To steer it, tell ${leader(st)} in the ${said(st)}.`}</Text>
            <Button key="flow-pause" label={st.paused ? 'Resume' : 'Pause'} onPress={() => setPause($)} />
          </Box>
          {st.notes.waiting > 0 && <Text color="suggestion">{`◐ ${waits(st, 'Your note waits')}`}</Text>}
          {st.notes.waiting === 0 && st.notes.readAt !== null && <Text color="success">{`✓ ${leader(st)} read your note`}</Text>}
        </Box>
      )
    } else {
      controls = (
        <Box flexDirection="column" marginTop={1}>
          <Text weight="semibold">{st.finished ? (st.fell ? 'The workflow stopped before it was finished.' : 'The workflow finished.') : 'No workflow is running here.'}</Text>
          <Text dimColor>
            Start one in the chat: say what it should do. Claude sizes it, plans it (with a second plan from Gemini for big work), builds with Codex, and stops at a review for you. Each step shows here and in the Bridge app.
          </Text>
        </Box>
      )
    }

    const tabsEl = st.tabs && st.tabs.length > 0 ? (
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        {st.tabs.map(tab => {
          const mark = tab.mark === 'waiting' ? '◇' : tab.mark === 'paused' ? '‖' : tab.mark === 'done' ? '✓' : tab.mark === 'fell' ? '×' : '✻'
          const name = tab.title.length > 16 ? `${tab.title.slice(0, 15)}…` : tab.title
          return <Button key={`tab-${tab.flow}`} label={`${tab.active ? '▸ ' : ''}${mark} ${name}`} plain dimColor={tab.active ? undefined : true} onPress={() => pickTab($, tab.flow)} />
        })}
      </Box>
    ) : null

    return (
      <Box flexDirection="column">
        {tabsEl}
        {pictureEl}
        {claudeNow}
        {controls}
        {st.notice && <Text dimColor>{st.notice}</Text>}
        <Box flexDirection="row" gap="sm" marginTop={1}>
          <Button key="open-app" label="Open app" onPress={() => showApp($)} />
          <Button key="open-console" label="Console" onPress={() => openConsole($)} />
        </Box>
        {await runsSection($, { Box, Button, Markdown, Text })}
      </Box>
    )
  })
}
