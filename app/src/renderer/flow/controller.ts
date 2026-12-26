// What both themes share: the flow's events, the app's settings, what is
// selected, and the actions the owner can take. A theme only draws this and
// calls these actions; nothing here knows how it looks.

import { groups } from '../../../../core/cast'
import { fold, focusAt, LANE, type FlowEvent, type Lane, type Step } from '../../../../core/flow'
import type { Plan, Suggestion } from '../../../../core/plans'
import type { Usage } from '../../../../core/usage'
import { type Lead, leadOf, LEADS, type Workflow } from '../../../../core/workflow'
import type { DeskPatch, Papers, Prefs, Roof } from '../../pets/share'

/** How many events have happened by t (events are sorted by time). */
function countBy(events: readonly FlowEvent[], t: number): number {
  let lo = 0, hi = events.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if ((events[mid]?.t ?? Infinity) <= t) lo = mid + 1; else hi = mid }
  return lo
}

export type Theme = 'house' | 'cli' | 'drawn'
export const THEMES: readonly Theme[] = ['house', 'cli', 'drawn']
export const LOOKS: Record<Theme, string> = { house: 'Building', cli: 'Terminal', drawn: 'Drawn' }
/** The look that comes after this one, round and round. */
export const nextLook = (theme: Theme = 'house'): Theme => THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]!
export type Provider = Lead
export type GateAnswer = 'approve' | 'decline' | 'steer'
export type FlowInfo = { id: string; title: string; size: string | null; t: number; state: string | null; lead: Lead }
export type FlowPayload = { flow: FlowInfo | null; events: FlowEvent[]; paused: boolean; flows: FlowInfo[]; conducted?: 'now' | 'gone' }
export type Settings = {
  workdir: string | null
  recent: string[]
  pinned: boolean
  codexModel: string
  /** The Codex sign-ins jobs can run on, and the one picked (its name; "main" is Codex's own). */
  codexAccounts: { name: string; plan: string }[]
  codexAccount: string
  /** Where "auto" falls back. */
  codexFallback: string
  models: string[]
  /** How each is shown: "Newest Astra (6.3)". */
  modelNames?: Record<string, string>
  mode: 'read-only' | 'workspace-write'
  efforts: Record<Provider, string | null>
  effortChoices: Record<Provider, string[]>
  companion: 'auto' | 'always' | 'off'
  theme: Theme
  /** The Claude Code pane's ground in the terminal look. */
  pane: 'dark' | 'white'
  bashError: string
  /** What became of the last message the box sent Claude. */
  delivery: { route: 'claude-start' | 'claude-next-step'; who: Lead; at: number; state: 'waiting' | 'read' | 'nobody' } | null
  /** A Claude Code session with the plugin is open in this folder. */
  claudeHere: boolean
  /** That session is at work (thinking or using a tool). */
  claudeBusy?: boolean
  /** Those that can work without a chat of their own; null until that was looked up. */
  able?: Lead[] | null
  /** The owner's steps for each size (the step editor's), else the defaults. */
  workflow?: Workflow
  /** The owner's own workflows by name, and one an AI suggests. */
  plans?: Plan[]
  suggestion?: Suggestion | null
  /** An AI is shaping one now. */
  shaping?: { who: 'claude' | Provider; since: number } | null
  /** The figures on the desktop, and what each AI has used. */
  pets?: { prefs: Prefs; usage: Record<'claude' | 'gpt' | 'gemini', Usage | null> } | null
  /** The figures and the bar can stand on this computer's desktop, and what is in their way, in words. */
  desk?: boolean
  deskNote?: string
  threads?: Record<Provider, { continuing: boolean; running: number | null }>
}
/** One workflow of this folder in the town: who laid each floor. */
export type House = { id: string; title: string; t: number; done: boolean; makers: string[] }
export type RunDetail = { brief: string; reply: string; logTail: string }

/** A tab: one workflow, in whatever folder it runs, or this folder when nothing of it runs. */
export type TabInfo = {
  key: string
  flow: string | null
  workdir: string
  title: string
  folder: string
  mark: 'work' | 'wait' | 'pause' | 'done' | 'fell' | 'quiet' | 'idle'
  active: boolean
}

/** The window's door to the main process (preload.ts). */
export type BridgeApi = {
  state(): Promise<Settings>
  flow(): Promise<FlowPayload>
  on(event: 'state' | 'flow' | 'tabs' | 'ask' | 'notice' | 'roof' | 'building', listener: (payload: unknown) => void): () => void
  tabs(): Promise<TabInfo[]>
  selectTab(key: string): Promise<{ error?: string }>
  closeTab(key: string): Promise<unknown>
  reopenTab(): Promise<{ error?: string }>
  setWorkflow(workflow: Workflow): Promise<{ error?: string }>
  resetWorkflow(): Promise<unknown>
  /** Who the main AI is; the steps change hands with it. */
  setLead(lead: Lead): Promise<{ error?: string }>
  /** Stops this workflow, the one on screen, where the main AI runs it without a chat. */
  stopLead(flow: string): Promise<unknown>
  town(): Promise<House[]>
  usePlan(name: string): Promise<{ error?: string; kept?: string }>
  /** Saves the steps in use, or `steps`, a copy that was not. */
  savePlan(name: string, steps?: Workflow): Promise<{ error?: string; name?: string }>
  removePlan(name: string): Promise<{ error?: string }>
  shape(who: 'claude' | Provider, wish: string): Promise<{ error?: string }>
  shapeStop(): Promise<unknown>
  shapeAnswer(take: boolean, t: number): Promise<{ error?: string; kept?: string }>
  /** Where the building's top is in this window, for whoever works to stand on; null: nowhere. */
  roof(at: Roof | null, papers: Papers | null): Promise<unknown>
  petsSet(change: DeskPatch): Promise<unknown>
  answerGate(gate: string, answer: GateAnswer, text?: string, t0?: number): Promise<{ ok?: boolean; taken?: boolean; error?: string }>
  setPaused(paused: boolean): Promise<{ ok?: boolean; error?: string }>
  /** `id`: what was handed to Claude Code, by which it can be taken back. */
  steer(text: string): Promise<{ ok?: boolean; error?: string; route?: string; id?: string }>
  /** What was asked for and nobody has taken; false: somebody has. */
  takeBack(id: string): Promise<boolean>
  setTheme(theme: Theme): Promise<void>
  showFlow(id: string | null): Promise<void>
  run(id: string): Promise<RunDetail>
  pickFolder(): Promise<string | null | { error: string }>
  setWorkdir(path: string): Promise<{ error?: string }>
  setEffort(provider: Provider, effort: string | null): Promise<unknown>
  setModel(model: string): Promise<void>
  setMode(mode: string): Promise<void>
  codexAccountNext(): Promise<void>
  pin(): Promise<void>
  companionToggle(): Promise<void>
  companionSet(value: Settings['companion']): Promise<void>
  paneToggle(): Promise<void>
  openFolder(): Promise<void>
  stop(provider: Provider): Promise<void>
}

export type Pane = 'detail' | 'claude' | 'gemini' | 'codex' | 'settings'
export type Tab = 'progress' | 'brief' | 'result'

/** One frame's view of the flow, worked out once and drawn by a theme. */
export type Frame = {
  now: number
  steps: Map<string, Step>
  focusId: string | null
  focusSince: number
  gate: Step | null
  running: Step[]
  phase: number
}

export const now = () => Date.now() / 1000

const called = (lead: Lead) => lead[0]!.toUpperCase() + lead.slice(1)
/** Who a message is for, when it says so itself. */
const AT = /^@(codex|gemini|claude)\b\s*/i

/** What there is to do before one of the others can lead here. */
const SET_UP = { codex: 'Run codex login in a terminal first', gemini: 'Install Antigravity and run agy first' }
/** Who could start here now: in the open chat or on its own. Nobody is ruled out before it was looked. */
export const ableHere = (st: Settings, lead: Lead): readonly Lead[] | null => (!st.able ? null : lead === 'claude' && st.claudeHere && !st.able.includes('claude') ? ['claude', ...st.able] : st.able)
/** Whether the main AI can start here: in the open chat, on its own, or not yet. */
export function leadHere(st: Settings): { ok: boolean; words: string } {
  const lead = leadOf(st.workflow)
  if (lead === 'claude' && st.claudeHere) return { ok: true, words: 'Claude Code is open in this folder' }
  if (!st.able || st.able.includes(lead)) return { ok: true, words: `${called(lead)} is ready` }
  return { ok: false, words: lead === 'claude' ? 'Open Claude Code in this folder first' : SET_UP[lead] }
}

/** The name a folder goes by. */
export const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path

/** A step that did not come to its end: it failed, or you stopped it (then it is nobody's fault). */
export const stopped = (s: Step) => s.state === 'failed' && /^stopped by you\b/i.test(s.summary ?? '')
/** What a step at work says of itself, its counts too, unless the very same count stands beside its bar. */
export const saying = (s: Step): string => {
  if (typeof s.meter?.[0] !== 'number') return s.progress ?? ''
  return s.words || (new RegExp(`(^|\\D)${s.meter[0]}(\\D|$)`).test(s.progress ?? '') ? '' : s.progress ?? '')
}
export const lostWord = (s: Step) => (stopped(s) ? 'Stopped' : 'Failed')

/** What failed in the work of this step's floor while the others went on, and nobody took up again. */
export function fellBeside(steps: ReadonlyMap<string, Step>, id: string): Step[] {
  let known = beside.get(steps)
  if (!known) {
    beside.set(steps, (known = new Map()))
    for (const group of groups(steps)) {
      const all = group.map(one => one.step)
      const lost = all.filter(one => one.state === 'failed' && !stopped(one) && !all.some(later => later.t0 > one.t0 && later.t0 >= (one.t1 ?? one.tState)))
      for (const one of all) known.set(one.id, lost)
    }
  }
  return known.get(id) ?? []
}
/** Worked out once for the steps as they stand (a fold makes them anew): a building asks it for each of its floors, with every letter that is typed. */
const beside = new WeakMap<ReadonlyMap<string, Step>, Map<string, Step[]>>()

/** Which tabs one can read by their names in a row of this width, and which are behind one more that says how many. The one in front
 *  stays, then what waits for you, then what is at work; what is over goes first, the oldest before the newer. */
export function roomFor(tabs: readonly TabInfo[], width: number, gap = 9): { shown: TabInfo[]; rest: TabInfo[] } {
  const fits = (px: number) => Math.max(1, Math.floor((px + gap) / (LEAST + gap)))
  if (tabs.length <= fits(width)) return { shown: [...tabs], rest: [] }
  const order = tabs.map((tab, i) => ({ tab, i })).sort((a, b) => weight(b.tab) - weight(a.tab) || b.i - a.i)
  const keep = new Set(order.slice(0, fits(width - REST - gap)).map(({ tab }) => tab.key))
  return { shown: tabs.filter(tab => keep.has(tab.key)), rest: tabs.filter(tab => !keep.has(tab.key)) }
}
/** What a tab needs for a name one can read, and the one that stands for the rest (house.css, styles.css). */
const LEAST = 150, REST = 88
const weight = (tab: TabInfo) => (tab.active ? 4 : tab.mark === 'wait' ? 3 : tab.mark === 'work' || tab.mark === 'pause' ? 2 : tab.mark === 'quiet' || tab.mark === 'fell' ? 1 : 0)

/** What became of the task that was sent, or whether somebody is there to take one: the same words in every look. */
export function readiness(flow: Flow, st: Settings, now: number): { words: string; kind: 'ok' | 'no' | 'wait' } {
  const d = st.delivery
  if (flow.sending) return { words: `${called(flow.lead)} gets it`, kind: 'wait' }
  if (d?.route === 'claude-start' && leadOf(st.workflow) === 'claude' && now - d.at < 600) {
    if (d.state === 'read') { if (now - d.at < 90) return { words: 'Claude has it and starts', kind: 'wait' } }
    // said at once: nobody can take it before one is open here
    else if (!st.claudeHere) return { words: NOBODY, kind: 'no' }
    else return d.state === 'nobody' ? { words: 'Claude Code has not taken it yet', kind: 'no' } : { words: 'Handed to Claude Code', kind: 'wait' }
  }
  const here = leadHere(st)
  return { words: here.words, kind: here.ok ? 'ok' : 'no' }
}
/** What became of what was asked for here: whether somebody has it. */
export const sentWords = (flow: Flow, st: Settings, now: number): { words: string; kind: 'ok' | 'no' | 'wait' } =>
  st.delivery?.route === 'claude-start' ? readiness(flow, st, now) : { words: `${called(flow.lead)} starts`, kind: 'wait' }
const NOBODY = 'No Claude Code is open in this folder. Open it there, and it starts'

/** What became of a message to the main AI, in a few words. */
export function deliveryWords(d: NonNullable<Settings['delivery']>): string {
  if (d.route === 'claude-next-step') return d.state === 'read' ? `✓ ${d.who} read your note` : `sent: ${d.who} reads it at its next step`
  if (d.state === 'read') return '✓ claude got it and starts the workflow'
  if (d.state === 'nobody') return 'claude code has not taken it yet'
  return 'sent: claude code gets it'
}

export class Flow {
  /** The flow's events, with Claude's working step added while it works between steps. */
  events: FlowEvent[] = []
  /** The flow's events as the file has them. */
  private raw: FlowEvent[] = []
  info: FlowInfo | null = null
  flows: FlowInfo[] = []
  paused = false
  /** The main AI runs this workflow on its own, with no chat behind it. */
  conducted = false
  settings: Settings | null = null
  /** The main AI: this workflow's while one runs, else the one the next will have. */
  get lead(): Lead {
    return this.info && this.info.state !== 'done' ? this.info.lead : leadOf(this.settings?.workflow)
  }
  /** The step the owner picked; null follows whatever is live. */
  pinned: string | null = null
  /** When the last picked step was let go. */
  private let = 0
  hover: string | null = null
  pane: Pane = 'detail'
  tab: Tab = 'progress'
  /** Which answer is highlighted in an open gate's prompt; -1 until the owner moves to one, so a stray Enter answers nothing. */
  choice = -1
  /** The review's countdown was held because the owner started a steer; it resumes when they send or clear it. */
  heldForSteer = false
  /** The review the highlighted answer belongs to; another review starts with nothing highlighted. */
  private choiceGate = ''
  private holdChain: Promise<unknown> = Promise.resolve()
  /** Folds by how many events have happened: the same count gives the same steps, so frames reuse them. */
  private folds = new Map<number, { steps: Map<string, Step>; focus: { id: string | null; since: number } }>()
  private foldsFor: FlowEvent[] = []
  input = ''
  /** A message is on its way to the main process. */
  sending = false
  private readonly answering = new Map<string, GateAnswer>()
  /** What was asked for and in which folder, until somebody starts it (in seconds, as in the log). */
  asked: { text: string; at: number; dir: string | null; id?: string } | null = null
  /** The window's tabs, in order. */
  tabs: TabInfo[] = []
  /** The step editor is open (from the settings). */
  stepsOpen = false
  notice: { text: string; at: number } | null = null
  private runs = new Map<string, RunDetail | 'loading'>()
  private listeners = new Set<() => void>()

  constructor(readonly api: BridgeApi) {}

  async start() {
    this.api.on('state', payload => {
      const before = this.settings?.delivery
      this.settings = payload as Settings
      this.events = this.withClaude()
      const d = this.settings.delivery
      // a message's fate, said once when it changes
      if (d && before && d.at === before.at && d.state !== before.state) this.say(deliveryWords(d))
      this.changed()
    })
    this.api.on('flow', payload => this.takeFlow(payload as FlowPayload))
    this.api.on('ask', payload => this.askAgent(payload === 'gemini' ? 'gemini' : 'codex'))
    this.api.on('notice', payload => this.say(String(payload)))
    this.api.on('tabs', payload => {
      this.tabs = payload as TabInfo[]
      this.changed()
    })
    this.tabs = await this.api.tabs().catch(() => [])
    this.settings = await this.api.state()
    this.takeFlow(await this.api.flow())
  }

  /** Points the window at a tab. */
  selectTab(key: string) {
    void this.api.selectTab(key).then(result => {
      if (result?.error) this.say(result.error)
    })
  }

  closeTab(key: string) {
    void this.api.closeTab(key)
  }

  openSteps() {
    this.stepsOpen = true
    this.changed()
  }

  closeSteps() {
    this.stepsOpen = false
    this.changed()
  }

  /** Saves the owner's steps (main checks them against the rules and sends them back). */
  saveWorkflow(workflow: Workflow): Promise<void> {
    return this.api.setWorkflow(workflow).then(result => {
      if (result?.error) this.say(result.error)
    })
  }

  resetWorkflow() {
    void this.api.resetWorkflow().then(result => {
      const error = (result as { error?: string } | undefined)?.error
      if (error) this.say(error)
    })
  }

  /** The tab closed last, back (Ctrl+Shift+T). */
  reopenTab() {
    void this.api.reopenTab().then(result => {
      if (result?.error) this.say(result.error)
    })
  }

  /** The tab `step` places from the one shown (Ctrl+Tab, Ctrl+Shift+Tab), round the ends. Whether that is another one. */
  nextTab(step: number): boolean {
    const count = this.tabs.length
    if (count < 2) return false
    const at = Math.max(0, this.tabs.findIndex(tab => tab.active))
    this.selectTab(this.tabs[(at + step + count) % count]!.key)
    return true
  }

  /** The tab at a place, 0 first (Ctrl+1..8); Ctrl+9 is the last, as in a browser. */
  tabAt(index: number): boolean {
    const tab = index === 8 ? this.tabs[this.tabs.length - 1] : this.tabs[index]
    if (tab) this.selectTab(tab.key)
    return Boolean(tab && !tab.active)
  }

  onChange(listener: () => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private changed() {
    for (const listener of this.listeners) listener()
  }

  private takeFlow(payload: FlowPayload) {
    const before = this.info?.id
    this.raw = payload.events
    this.info = payload.flow
    this.flows = payload.flows
    this.paused = payload.paused
    this.conducted = payload.conducted === 'now'
    this.events = this.withClaude()
    if (before !== this.info?.id) { this.pinned = null; this.choice = -1 }
    this.changed()
  }

  /**
   * Between steps, while Claude works and nothing else runs, the flow ends in a working step of
   * Claude's own, so the window never stands still while Claude does. It starts at the last
   * event, so its motion does not restart while it lasts; the next real step takes its place.
   */
  private withClaude(): FlowEvent[] {
    const raw = this.raw
    if (!this.settings?.claudeBusy || this.paused || !this.info || this.info.lead !== 'claude' || this.conducted || this.info.state === 'done' || !raw.length) return raw
    const at = now()
    for (const step of fold(raw, at).values()) if (step.state === 'running' || step.state === 'waiting') return raw
    const last = [...raw].reverse().find(e => typeof e.id === 'string' && typeof e.lane === 'string' && e.kind !== 'steer')
    const phase = [...raw].reverse().find(e => typeof e.phase === 'number')?.phase
    const t = (raw[raw.length - 1]?.t ?? at) + 0.001
    const working: FlowEvent = { t, flow: this.info.id, id: '~claude', lane: 'claude', kind: 'step', state: 'running', title: 'working on the next step', ...(last?.id ? { after: [last.id] } : {}), ...(typeof phase === 'number' ? { phase } : {}) }
    return [...raw, working]
  }

  /** The steps as they stand at t, reused while no new event has happened. */
  foldAt(at: number) {
    if (this.foldsFor !== this.events) { this.folds.clear(); this.foldsFor = this.events }
    const k = countBy(this.events, at)
    let hit = this.folds.get(k)
    if (!hit) {
      const steps = fold(this.events, at)
      hit = { steps, focus: focusAt(this.events, steps, at) }
      if (this.folds.size > 12) this.folds.clear()
      this.folds.set(k, hit)
    }
    return hit
  }

  frame(at = now()): Frame {
    const { steps, focus } = this.foldAt(at)
    const pinned = this.pinned && steps.has(this.pinned) ? this.pinned : null
    let gate: Step | null = null
    const running: Step[] = []
    let phase = -1
    for (const s of steps.values()) {
      if (s.state === 'waiting' && s.kind === 'gate') gate = s
      if (s.state === 'running' && s.kind !== 'gate' && s.kind !== 'steer') running.push(s)
      if (typeof s.phase === 'number') phase = Math.max(phase, s.phase)
    }
    running.sort((a, b) => b.t0 - a.t0 || LANE[b.lane] - LANE[a.lane])
    const gateKey = gate ? `${gate.id}@${gate.t0}` : ''
    if (gateKey !== this.choiceGate) {
      this.choiceGate = gateKey
      this.choice = -1
      if (this.heldForSteer) void this.release()
    }
    return { now: at, steps, focusId: pinned ?? focus.id, focusSince: pinned ? 0 : focus.since, gate, running, phase }
  }

  /** Nothing moves by itself: nobody works, no review waits, and no short note is on its way out. */
  still({ running, gate, now }: Frame): boolean {
    return !running.length && !gate && !this.tabs.some(tab => tab.mark === 'work') && !(this.notice && now - this.notice.at < 8)
  }

  // ---------------------------------------------------------------- picking

  select(id: string | null) {
    this.pinned = id && id !== this.pinned ? id : null
    if (!this.pinned) this.let = now()
    this.pane = 'detail'
    this.tab = 'progress'
    this.changed()
  }

  setPane(pane: Pane) {
    this.pane = pane
    this.changed()
  }

  setTab(tab: Tab) {
    this.tab = tab
    this.changed()
  }

  /** A run's brief and reply, fetched once when a step that is a run is opened. */
  runDetail(id: string | undefined): RunDetail | null {
    if (!id) return null
    const known = this.runs.get(id)
    if (known === 'loading') return null
    if (known) return known
    this.runs.set(id, 'loading')
    void this.api.run(id).then(detail => { this.runs.set(id, detail); this.changed() }, () => this.runs.delete(id))
    return null
  }

  /** Forget a run's cached detail (it finished since). */
  refreshRun(id: string) {
    this.runs.delete(id)
  }

  // ---------------------------------------------------------------- acting

  say(text: string) {
    this.notice = { text, at: now() }
    this.changed()
  }

  /** True when the answer is the review's. */
  async answer(gate: Step, answer: GateAnswer, text?: string): Promise<boolean> {
    // one review takes one answer, however often the button is hit before the review closes
    const key = `${gate.id}@${gate.t0}`
    if (this.answering.has(key)) return true
    this.answering.set(key, answer)
    const flow = this.info?.id
    const result = await this.api.answerGate(gate.id, answer, text, gate.t0).catch(() => ({ error: 'that did not get through', taken: false }))
    if (result.error) this.answering.delete(key)
    else if (result.taken) {
      // another answer came first (the companion, the pane, the time): that one is told, and until it is known none
      // (of this workflow: another one may stand in front by now)
      const first = this.raw.findLast(e => e.flow === flow && e.gate === gate.id && e.t >= gate.t0 && (e.answer === 'approve' || e.answer === 'decline' || e.answer === 'steer'))
      if (first) this.answering.set(key, first.answer as GateAnswer)
      else this.answering.delete(key)
    }
    if (result.error) this.say(result.error)
    else if (result.taken) this.say('already answered')
    else this.say(answer === 'approve' ? 'approved' : answer === 'decline' ? 'declined' : 'change sent')
    this.choice = -1
    if (this.heldForSteer) await this.release()
    return !result.error && !result.taken
  }

  /** The answer this review was given here: it waits no more, though whoever asked may not have read it yet. */
  told(gate: Step | null | undefined): GateAnswer | null {
    return (gate && this.answering.get(`${gate.id}@${gate.t0}`)) ?? null
  }

  async togglePause() {
    const pausing = !this.paused
    const result = await this.api.setPaused(pausing)
    if (result.error) this.say(result.error)
    else this.say(pausing ? 'paused: holds at the next step' : 'resumed')
    this.heldForSteer = false
  }

  /** The owner started typing a change for a timed review: hold its countdown so it cannot run out mid-sentence. */
  holdForSteer(gate: Step | null) {
    if (!gate || gate.noAuto || this.paused || this.heldForSteer) return this.holdChain
    this.heldForSteer = true
    // one change at a time, in order: a quick hold-then-release never ends paused
    this.holdChain = this.holdChain.then(() => this.api.setPaused(true)).catch(() => undefined)
    return this.holdChain
  }

  /** The held countdown goes on again (the change was sent, the box cleared, or the review closed). */
  release() {
    if (!this.heldForSteer) return this.holdChain
    this.heldForSteer = false
    this.holdChain = this.holdChain.then(() => this.api.setPaused(false)).catch(() => undefined)
    return this.holdChain
  }

  /** The steer box changed: an emptied box lets a held review go on. */
  typed(text: string, gate: Step | null) {
    this.input = text
    if (this.words.trim()) void this.holdForSteer(gate)
    else void this.release()
  }

  /** Whether what is typed is the answer to this review. A timed one takes plain text as its change, once;
   * one that needs a real yes does not (it goes to the main AI as a note). */
  toReview(gate: Step | null | undefined): boolean {
    return Boolean(gate && !gate.noAuto && !AT.test(this.input.trim()) && !this.answering.has(`${gate.id}@${gate.t0}`))
  }

  /** It did not get through: back into the box, before whatever was typed since. */
  private back(text: string) {
    this.input = this.input.trim() ? `${text} ${this.input}` : text
    this.changed()
  }

  /** The steer box: an open review takes plain text as its change; otherwise main routes it. False: it is back in the box. */
  async send(gate: Step | null): Promise<boolean> {
    const review = this.toReview(gate)
    // a question that was picked and not answered is not part of the answer
    const text = (review ? this.input.trim().replace(/(^|\s)\w{1,2}:$/, '') : this.input).trim()
    if (!text || this.sending) return true
    this.input = ''
    this.changed()
    if (review) {
      const taken = await this.answer(gate!, 'steer', text)
      if (!taken) this.back(text)
      return taken
    }
    this.sending = true
    const result: Awaited<ReturnType<BridgeApi['steer']>> = await this.api.steer(text).catch(() => ({ error: 'that did not get through' }))
    this.sending = false
    this.changed()
    if (result.error) { this.back(text); this.say(result.error); return false }
    void this.release()
    const route = result.route ?? ''
    if (AT.test(text)) this.askedAt = now()
    if (route === 'claude-start' || route.startsWith('lead-')) this.asked = { text: text.replace(AT, '').trim() || text, at: Date.now() / 1000, dir: this.settings?.workdir ?? null, ...(result.id ? { id: result.id } : {}) }
    this.say(
      route === 'claude-next-step'
        ? `sent: ${this.lead} reads it at its next step`
        : route === 'claude-start'
          ? this.settings?.claudeHere ? 'sent: claude starts the workflow' : NOBODY
          : route.startsWith('lead-') ? `${route.slice(5)} starts the workflow` : `asked ${route}`,
    )
    return true
  }

  /** What was asked for here and nobody has begun yet. Nothing once it has begun, or whoever took it did something else with it. */
  sent(now: number): { text: string; at: number } | null {
    const st = this.settings
    const asked = st && this.asked?.dir === st.workdir ? this.asked : null
    if (!asked) return null
    if ((this.info && this.info.t >= asked.at - 1) || now - asked.at > (st!.delivery?.state === 'nobody' ? 600 : 90)) {
      this.asked = null
      return null
    }
    return !this.info || this.info.state === 'done' ? asked : null
  }
  /** The end of the workflow in front, with what was said at the end. */
  get end(): FlowEvent | undefined { return this.info?.state === 'done' ? [...this.events].reverse().find(e => e.kind === 'flow' && e.state === 'done') : undefined }

  /** How it ended is what there is to tell: unless a step was picked, or one of them was asked something since, which is followed as it comes
   *  and stays to be read until a step is picked and let go. */
  isOver({ steps, focusId }: Frame): boolean {
    const { end } = this
    const step = steps.get(focusId ?? '')
    const asked = Boolean(end && step && step.t0 > end.t && (step.state === 'running' || (step.t1 ?? step.t0) > this.let))
    return Boolean(end) && !this.pinned && !asked
  }

  /** The page says already what became of it: it is not said twice. */
  hush() {
    if (this.asked && this.notice && /^(sent:|✓ claude|no claude code|claude code has not|.* starts the workflow$)/i.test(this.notice.text)) this.notice = null
  }

  /** Another main AI was picked: what is at work goes on to its end with its own, so it says for which one this counts. */
  leads(lead: Lead) { if (this.live && this.info!.lead !== lead) this.say(`${lead} leads the next workflow`) }
  /** Picks another main AI; where that could not be kept it says so. */
  async setLead(lead: Lead) {
    const { error } = await this.api.setLead(lead).catch(() => ({ error: 'that did not get through' }))
    if (error) this.say(error)
    else this.leads(lead)
  }

  /** One that fails while the others work on is told once, in every look and on whatever page. */
  hears(frame: Frame) {
    for (const one of frame.running.length ? fellBeside(frame.steps, frame.running[0]!.id) : []) {
      const key = `${this.info?.id}/${one.id}@${one.t0}`
      if (this.fallen.has(key)) continue
      this.fallen.add(key)
      if (frame.now - (one.t1 ?? 0) < 8) this.say(`${one.lane === 'you' ? 'You' : called(one.lane)} failed: ${one.title}`)
    }
  }
  private readonly fallen = new Set<string>()

  /** Something else is to be built: what nobody has taken yet is taken back, and stands in the box again. */
  async again() {
    const { asked } = this
    this.asked = null
    if (asked?.id && (await this.api.takeBack(asked.id).catch(() => false)) && !this.input.trim()) this.input = asked.text
    this.changed()
  }

  /** Who the steer box sends to, from its first word. */
  target(): Lane {
    const at = this.input.match(AT)
    return at ? (at[1]!.toLowerCase() as Lane) : this.lead
  }

  /** What is written, without the name of whom it is for. */
  get words(): string {
    return this.input.replace(AT, '')
  }

  /** What was begun for the next building while the box asks one of the others, and a question while it does not. */
  private get kept() {
    // each folder has its own: what was begun in one is never put into the box of another
    const dir = this.settings?.workdir ?? ''
    if (!this.begun.has(dir)) this.begun.set(dir, { task: '', ask: '' })
    return this.begun.get(dir)!
  }
  private readonly begun = new Map<string, { task: string; ask: string }>()
  private askedAt = 0
  private get live(): boolean {
    return this.info !== null && this.info.state !== 'done'
  }

  /** Nothing runs and the box is empty: what was put aside for a question comes back. Every look calls it as it draws
   *  (a question just sent has a flow of its own in a moment: while that runs, a task would go to it as a note). */
  refill() {
    if (!this.kept.task || this.input.trim() || this.live || this.sending || now() - this.askedAt < 5) return
    this.input = this.kept.task
    this.kept.task = ''
  }

  /** What is written is given up. */
  clear() {
    this.input = ''
    void this.release()
    this.changed()
  }

  /** The page of one of the others is left: a question of no words is none, and while nothing runs one that was begun waits for that page. */
  leave() {
    if (!AT.test(this.input)) return
    const begun = this.words.trim() !== ''
    if (begun && this.live) return
    if (begun) this.kept.ask = this.input
    this.input = ''
  }

  private boxListeners = new Set<() => void>()
  /** The box's text set from outside ("Ask Codex" in the Claude Code pane): each look puts it in
   * its own field. */
  onBox(fn: () => void): () => void {
    this.boxListeners.add(fn)
    return () => this.boxListeners.delete(fn)
  }

  /** An agent's page, the box addressed to it, keeping what is typed. While nothing runs that is a task for the next building
   *  and no question: it is put aside, and is there again after it. */
  askAgent(who: Lead) {
    this.pane = who
    if (!this.live && !AT.test(this.input) && this.input.trim()) { this.kept.task = this.input; this.input = '' }
    if (!this.words.trim()) { this.input = this.kept.ask; this.kept.ask = '' }
    this.input = `@${who} ${this.words}`
    for (const fn of this.boxListeners) fn()
    this.changed()
  }

  /** Tab: the main AI, then the others one by one, keeping what is typed. */
  cycleTarget() {
    const body = this.words
    const others = LEADS.filter(one => one !== this.lead && (one !== 'claude' || this.settings?.able?.includes('claude')))
    const next = others[others.indexOf(this.target() as Lead) + 1]
    this.input = (next ? `@${next} ` : '') + body
    this.changed()
  }

  /** The next look (Ctrl+T). */
  nextTheme() {
    return this.setTheme(nextLook(this.settings?.theme))
  }

  async setTheme(theme: Theme) {
    await this.api.setTheme(theme)
  }
}

/** The options an open gate offers, and what each answers. */
export function gateOptions(gate: Step, paused = false): { word: string; answer: GateAnswer | 'pause' | 'focus' }[] {
  return gate.noAuto
    ? [{ word: 'yes', answer: 'approve' }, { word: 'not now', answer: 'decline' }]
    : [{ word: 'approve', answer: 'approve' }, { word: paused ? 'resume' : 'pause', answer: 'pause' }, { word: 'steer', answer: 'focus' }, { word: 'decline', answer: 'decline' }]
}

/** Seconds left on an open gate, or null when it does not carry on by itself (or is paused). */
export function gateLeft(gate: Step, at: number): number | null {
  if (gate.noAuto || typeof gate.until !== 'number' || typeof gate.wait !== 'number') return null
  return Math.max(0, Math.ceil(gate.until - at))
}

/** The time left as a clock says it: 4:59. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
/** … in seconds while they are few enough to count: 42 s. */
export const leftWords = (seconds: number, gap = ' ') => (seconds < 100 ? `${seconds}${gap}s` : clock(seconds))

const STAMP: Record<string, string> = { approve: 'Approved', decline: 'Declined', steer: 'Sent back', auto: 'Went on' }
/** What is stamped on an answered question. What only waited for a yes is not thrown away by a no. */
export const stampOf = (s: Step, answer = s.answer): string => (!answer ? '' : s.noAuto && answer === 'decline' ? 'Not now' : STAMP[answer] ?? '')

/** A Codex account as the settings show it: its name and plan ("business · Business"). */
export function accountWords(st: { codexAccounts: { name: string; plan: string }[]; codexAccount: string; codexFallback: string }, capital = false): string {
  if (st.codexAccount === 'auto') return `${capital ? 'Auto' : 'auto'} · else ${st.codexFallback}`
  const plans: Record<string, string> = { plus: 'Plus', pro: 'Pro', team: 'Business', business: 'Business', enterprise: 'Enterprise', edu: 'Edu', free: 'Free' }
  const one = st.codexAccounts.find(account => account.name === st.codexAccount)
  if (!one) return st.codexAccount === 'main' ? (capital ? 'Not signed in' : 'not signed in') : `${st.codexAccount} · ${capital ? 'Not signed in' : 'not signed in'}`
  const plan = plans[one.plan] ?? one.plan
  return plan ? `${one.name} · ${plan}` : one.name
}
