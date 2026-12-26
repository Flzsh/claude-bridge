// The cast: what really happens in a workflow, told as who stands at the desk,
// what she does there, and which floors the building has. Pure: the folded
// flow, Claude's status and the runs go in; the desktop figures play what
// comes out. Nothing here draws.

import type { Job } from '../types'
import { fell, type FlowEvent, type Lane, type Step } from './flow'

export type Girl = 'claude' | 'gpt' | 'gemini'
/** Left to right, the order they always stand in. */
export const GIRLS: readonly Girl[] = ['claude', 'gpt', 'gemini']
export const girlOf = (lane: Lane): Girl | null => (lane === 'codex' ? 'gpt' : lane === 'you' ? null : lane)
export const laneOf = (girl: Girl): Lane => (girl === 'gpt' ? 'codex' : girl)

/** Who made a floor: 'you', one of them, or several joined in standing order ('claude+gpt'). */
export type Maker = string
export type Floor = { id: string; who: Maker; title: string; t: number }
/** A short moment, played once: a step ends, the owner says yes, a note arrives. */
export type Cue = { id: string; who: Girl; act: string; t: number }
export type Role = {
  /** The act she keeps up, or null when she has nothing to do. */
  act: string | null
  /** In plain words: what she is up to. Empty when idle. */
  line: string
  /** The newest single thing she did (a file read, a command), or ''. */
  detail: string
  /** Epoch seconds this began. */
  since: number
}
export type Cast = {
  /** Who is at the desk now, left to right. Two or three work on one floor together. */
  on: Girl[]
  /** Those of them that share the floor in work; the others stand by. */
  roles: Record<Girl, Role>
  cues: Cue[]
  floors: Floor[]
  /** The owner is needed: a question waits. */
  /** The review waiting; `who`: the main AI's girl, who brings it. */
  asks: { who: Girl; flow: string; id: string; title: string; noAuto: boolean; until: number | null } | null
  paused: boolean
}

export type ClaudeNow = { state: 'thinking' | 'tool' | 'idle'; detail: string; since: number }
export type Scene = {
  steps: ReadonlyMap<string, Step>
  /** Which workflow this is; it may have begun without a step yet. Empty: none, only jobs. */
  flow?: string
  /** Where it runs: what tells two questions apart that belong to no workflow. */
  place?: string
  /** The workflow's own state: 'done' ends it. */
  over: boolean
  overAt?: number
  /** What it said of itself as it ended: one that you stopped is nothing to celebrate. */
  end?: Pick<FlowEvent, 'summary'>
  paused: boolean
  pausedAt?: number
  claude: ClaudeNow | null
  runs: readonly Job[]
  now: number
  /** The workflow's main AI; absent: Claude. */
  lead?: Lane
}

/** What the main one does when a review ran out, and when a job is lost. */
const LEFT: Record<Girl, string> = { claude: 'nobody answered', gpt: 'goes on', gemini: 'nobody answered' }
const LOST: Record<Girl, string> = { claude: 'a job is lost', gpt: 'out of energy', gemini: 'no signal' }

/** Each act has a few of its kind, so an hour of building is not one picture. */
const WORK: Record<Girl, Record<string, string[]>> = {
  claude: {
    size: ['sizes the task'], read: ['reads everything'], plan: ['writes the plan'], merge: ['merges two plans'],
    brief: ['sends the brief'], check: ['checks it closely'], paint: ['paints the screens'], watch: ['keeps watch'],
    build: ['paints the screens', 'writes the plan'], think: ['reads everything', 'writes the plan', 'sizes the task'],
  },
  gpt: {
    read: ['reads the brief', 'maps the files'], plan: ['maps the files', 'thinks hard'], build: ['builds it'], test: ['runs the tests'],
    fix: ['untangles a bug', 'tries again'], check: ['compares a change'], think: ['thinks hard'], long: ['a long job'],
  },
  gemini: {
    read: ['scrolls the files'], plan: ['makes her own plan'], search: ['looks it up twice'], check: ['compares two looks', 'tries every button'],
    words: ['writes the copy', 'sings the words'], look: ['takes the pictures', 'compares two looks'], think: ['looks it up twice', 'scrolls the files'],
    build: ['tries every button', 'writes the copy'],
  },
}

/** What kind of work the words speak of; the newest action counts before the step's title. */
const SIGNS: [string, RegExp][] = [
  ['test', /\b(test|spec|vitest|jest|pytest|typecheck|tsc|lint|validate)\w*/i],
  ['fix', /\b(fix|bug|debug|repair|retry|again)\w*/i],
  ['size', /\bsiz(e|ing)\b/i],
  ['merge', /\bmerg\w*/i],
  ['brief', /\b(brief|hand(ing)? (it )?(off|over)|deleg)\w*/i],
  ['plan', /\b(plan|outline|design the|decid)\w*/i],
  ['words', /\b(copy|wording|words|text|proofread|spelling)\b/i],
  ['look', /\b(screenshot|picture|visual|look at|looks)\b/i],
  ['check', /\b(review|check|diff|compare|verif|inspect)\w*/i],
  ['search', /\b(search|web|research|look(ing)? up|docs?)\b/i],
  ['paint', /\b(ui|css|style|paint|draw|screen|page|window|frontend|component)s?\b/i],
  ['build', /\b(build|edit|write|wrote|apply_patch|patch|creat|implement|add|chang|updat)\w*/i],
  ['read', /\b(read|open|list|glob|grep|cat|ls|rg|explor|scan|map)\w*/i],
]
const PHASE: (string | null)[] = [null, 'plan', 'merge', null, 'build', 'check', 'check']
/** Work that goes on for long gets its own picture. */
const LONG = 600
/** Every so often she changes to another picture of the same kind. */
const TURN = 75

export function actFor(girl: Girl, step: Pick<Step, 'title' | 'progress' | 'words' | 'action' | 'phase' | 't0'>, now: number): string {
  const own = WORK[girl]
  let kind: string | null = null
  for (const text of [step.action, step.title, step.words, step.progress]) {
    if (!text) continue
    kind = SIGNS.find(([name, sign]) => own[name] && sign.test(text))?.[0] ?? null
    if (kind) break
  }
  kind ??= (step.phase !== undefined ? PHASE[step.phase] : null) ?? 'think'
  let acts = own[kind] ?? own.think!
  const age = Math.max(0, now - step.t0)
  if (age > LONG && own.long) acts = [...own.long, ...acts]
  return acts[Math.floor(age / TURN) % acts.length]!
}

type Work = { step: Step; girl: Girl }
const ended = (step: Step) => step.state === 'done' || step.state === 'failed'

/**
 * The steps that make one floor together: work of different hands, in the same
 * phase, that overlapped in time. A member who is ready early waits for the rest.
 */
export function groups(steps: ReadonlyMap<string, Step>): Work[][] {
  const work: Work[] = []
  for (const step of steps.values()) {
    const girl = girlOf(step.lane)
    if (girl && step.kind !== 'gate' && step.kind !== 'steer' && step.state) work.push({ step, girl })
  }
  work.sort((a, b) => a.step.t0 - b.step.t0)
  const out: Work[][] = []
  for (const one of work) {
    const mates = out.find(group => group.some(o =>
      o.step.phase === one.step.phase && o.step.t0 < (one.step.t1 ?? Infinity) && one.step.t0 < (o.step.t1 ?? Infinity)))
    if (mates) mates.push(one)
    else out.push([one])
  }
  return out
}

const join = (who: Iterable<Girl>): Maker => {
  const set = new Set(who)
  return GIRLS.filter(girl => set.has(girl)).join('+')
}

const NOTE: Record<Girl, string> = { claude: 'your note arrives', gpt: 'your note bends its path', gemini: 'your comment pops in' }
/** What GPT charges herself with at the start of a job: the sun, the earth or the moon for Sol, Terra and Luna, all the stars for Astra. */
const POWER: [RegExp, string][] = [[/\bsol\b/i, 'holds the sun'], [/\bterra\b/i, 'holds the earth'], [/\bluna\b/i, 'holds the moon'], [/\bastra\b/i, 'every star at once']]
const HAND: Record<Girl, string> = { claude: 'a step is done', gpt: 'hands it back', gemini: 'hands it over' }

/** Every building has a mix of its own: which picture of hers each maker starts with, by the name of its workflow. The same in
 *  the window, in the pane and on the desktop. Your own front with the blue door is the ground floor, so answers start past it. */
export function mixOf(flow: string): (who: string) => number {
  return who => {
    if (!flow) return who === 'you' ? 1 : 0
    let h = 2166136261
    for (const c of `${who}/${flow}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
    h = (h ^ (h >>> 13)) >>> 0
    return who === 'you' ? 1 + (h % 4) : h % 15
  }
}

/** Which drawing a maker's floor number i has: five of her own in turn, three of two or three together. Your front with the
 *  blue door is number 0 and only the ground floor; your answers go round the other four. */
export const artNo = (who: string, i: number) => (who.includes('+') ? i % 3 : who === 'you' ? 1 + ((i - 1) % 4) : i % 5)

export function castOf({ steps, flow, place, over, overAt, end, paused, pausedAt, claude, runs, now, lead }: Scene): Cast {
  const idle = (): Role => ({ act: null, line: '', detail: '', since: 0 })
  const roles: Record<Girl, Role> = { claude: idle(), gpt: idle(), gemini: idle() }
  const cues: Cue[] = []
  const floors: Floor[] = []
  const on = new Set<Girl>()
  let asks: Cast['asks'] = null
  const cue = (id: string, who: Girl, act: string, t: number) => cues.push({ id: `${id}:${act}`, who, act, t })
  const took = new Set<Girl>()
  const head = girlOf(lead ?? 'claude') ?? 'claude'

  // ---- the owner's own floors: what was asked, and every review answered
  for (const step of steps.values()) {
    if (step.kind === 'gate') {
      if (step.state === 'waiting') {
        if (!over) asks = { who: head, flow: flow || (place ?? ''), id: step.id, title: step.title ?? '', noAuto: Boolean(step.noAuto), until: step.until ?? null }
      } else if (step.state && ended(step)) {
        const t = step.t1 ?? step.tState
        if (step.answer === 'decline') cue(step.id, head, 'you say no', t)
        else if (step.auto) cue(step.id, head, LEFT[head], t)
        else {
          cue(step.id, head, 'you say yes', t)
          floors.push({ id: step.id, who: 'you', title: step.title ?? '', t })
        }
      }
    } else if (step.kind === 'steer') {
      const to = step.to ? girlOf(step.to) : head
      if (to) cue(step.id, to, NOTE[to], step.t0)
    } else if (step.lane === 'you' && step.state === 'done') {
      floors.push({ id: step.id, who: 'you', title: step.title ?? '', t: step.t1 ?? step.t0 })
    }
  }

  // ---- their work
  for (const group of groups(steps)) {
    const open = group.some(({ step }) => !ended(step)) && !over
    for (const { step, girl } of group) {
      took.add(girl)
      if (step.state === 'failed') cue(step.id, girl, 'it failed', step.t1 ?? step.tState)
      if (!open) continue
      on.add(girl)
      const role = roles[girl]
      if (!ended(step)) {
        if (role.act && role.since >= step.t0) continue
        roles[girl] = { act: actFor(girl, step, now), line: step.progress || step.title || '', detail: step.action ?? '', since: step.t0 }
      } else if (step.state === 'done') {
        if (group.some(o => o.girl === girl && !ended(o.step))) continue
        cue(step.id, girl, HAND[girl], step.t1 ?? step.tState)
        if (!role.act) roles[girl] = { act: null, line: step.title ?? '', detail: '', since: step.t1 ?? step.tState }
      }
    }
    if (!open) {
      const made = group.filter(({ step }) => step.state === 'done')
      if (made.length) floors.push({ id: group.map(o => o.step.id).join('+'), who: join(made.map(o => o.girl)), title: made.at(-1)!.step.title ?? '', t: Math.max(...group.map(o => o.step.t1 ?? o.step.tState)) })
    }
  }

  // ---- work outside a workflow: a single run, or Claude busy in the chat
  // (a question asked after the workflow finished is shown beside it, and she works on it all the same)
  const staged = new Set([...steps.values()].filter(step => !over || ended(step)).map(step => step.run).filter(Boolean))
  for (const job of runs) {
    const power = job.provider === 'codex' && job.state === 'running' ? POWER.find(([sign]) => sign.test(job.model)) : undefined
    if (power) cue(job.id, 'gpt', power[1], now - job.seconds)
    if (staged.has(job.id)) continue
    const girl: Girl = job.provider === 'codex' ? 'gpt' : job.provider
    const began = now - job.seconds - (job.endedAgo ?? 0)
    if (job.state === 'running') {
      on.add(girl)
      if (!roles[girl].act) roles[girl] = { act: actFor(girl, { title: job.title, t0: began }, now), line: job.title, detail: '', since: began }
    } else if (job.endedAgo !== null) {
      const t = now - job.endedAgo
      // beside a workflow she is seen at work, but its building holds its own floors only
      if (job.state === 'done' && !steps.size && !flow) floors.push({ id: job.id, who: girl, title: job.title, t })
      else if (job.state === 'failed') cue(job.id, girl, 'it failed', t)
      else cue(job.id, head, LOST[head], t)
    }
  }
  if (claude && claude.state !== 'idle' && !roles.claude.act && !on.has('claude')) {
    const helped = on.size > 0
    roles.claude = {
      act: helped ? 'keeps watch' : actFor('claude', { action: claude.detail, t0: claude.since }, now),
      line: claude.detail || (claude.state === 'thinking' ? 'thinking' : 'working'), detail: '', since: claude.since,
    }
    if (!helped) on.add('claude')
  }

  // ---- the owner is needed, or has stopped everything
  if (asks) {
    on.add(head)
    roles[head] = { act: 'waits for you', line: asks.title, detail: '', since: steps.get(asks.id)?.t0 ?? now }
  }
  if (paused) {
    for (const girl of on) roles[girl] = { ...roles[girl], act: 'paused', since: pausedAt ?? roles[girl].since }
  }
  // what ended because its last work failed, or because you stopped it, is nothing to celebrate
  if (over && !fell(steps, end)) {
    for (const girl of took) cue(`over-${overAt ?? 0}`, girl, 'all done', overAt ?? now)
  }
  floors.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))
  cues.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))
  return { on: GIRLS.filter(girl => on.has(girl)), roles, cues, floors, asks, paused }
}
