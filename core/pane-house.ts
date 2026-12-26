// What the Claude Code pane shows in the app's painted look ("house"): the building as
// it stands, who is on it, and what the board over it says. Pure: the flow's events go
// in, a small plain model comes out (core/pane-scene.ts draws it). The floors and who
// made them come from core/cast.ts, as in the app, so both show the same building.

import { artNo, castOf, girlOf, GIRLS, groups, mixOf, type Cast, type ClaudeNow } from './cast'
import { fell, fold, type FlowEvent, type Lane, lastWork, type Step } from './flow'
import { NAME } from './paint'
import { sidebarView, type FlowHead } from './sidebar'
import { stagesFor } from './console'
import type { Workflow } from './workflow'
import type { HouseFloor, HouseModel, HouseNews, HousePoint, HouseWork } from '../types'

const cap = (text: string) => (text ? text[0]!.toUpperCase() + text.slice(1) : text)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Seconds as the app says them: "40 s", "12 min", "3 h 5 min". */
export function span(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${Math.max(1, s)} s`
  const min = Math.floor(s / 60)
  if (min < 60) return `${min} min`
  return min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`
}
/** The same for a time that runs: under a minute in tens, so the board is not drawn anew each poll. */
const running = (seconds: number) => (seconds < 10 ? '' : seconds < 60 ? `${Math.floor(seconds / 10) * 10} s` : span(seconds))
/** The time left at a review: whole minutes, then in steps, short ones at the end. */
export const leftText = (seconds: number) =>
  seconds > 90 ? `${Math.ceil(seconds / 60)} min` : seconds > 3 ? `${seconds > 30 ? Math.ceil(seconds / 10) * 10 : Math.ceil(seconds / 5) * 5} s` : 'a moment'

/** Which picture each floor has: a maker's pictures come round in turn, from where this building starts, as in the app and on the desktop.
 *  Here what you asked for is the ground floor itself, so it has your front with the blue door. */
export function floorArt(who: readonly string[], flow = ''): string[] {
  const n: Record<string, number> = {}, first = mixOf(flow)
  return who.map((one, at) => {
    const i = n[one] ?? first(one)
    n[one] = i + 1
    return `${one.replace(/\+/g, '_')}-${!at && one === 'you' ? 0 : artNo(one, i)}`
  })
}

const plain = (text: string) => text.replace(/\s+/g, ' ').trim()
const logText = (text: string) => plain(text.split('|')[0] ?? '')
const together = (lanes: readonly Lane[]) => GIRLS.filter(girl => lanes.some(lane => girlOf(lane) === girl)).join('+') || 'claude'

/** How much of a floor stands: what the meter says, else more and more slowly with time. */
function standing(run: readonly Step[], now: number): number {
  const known = run.map(one => one.meter).filter((m): m is [number, number, string] => Boolean(m && m[1]))
  const part = known.length
    ? known.reduce((sum, m) => sum + m[0] / m[1], 0) / known.length
    : 0.06 + 0.8 * (1 - Math.exp(-(now - Math.min(...run.map(one => one.t0))) / 420))
  return Math.round(clamp(part, 0.08, 0.94) * 12)
}

function meterText(step: Step): string {
  const m = step.meter
  return m ? (m[1] !== null ? `${m[0]} of ${m[1]} ${m[2]}` : `${m[0]} ${m[2]}`) : ''
}

const LETTER: Record<string, 'claude' | 'gemini' | 'codex'> = { C: 'claude', G: 'gemini', X: 'codex' }
/** A review's lines as flow.sh writes them: "h" a heading, "#" a point ("what|C G", who proposed it), "?" a choice ("A|the question"). */
function pointsOf(gate: Step): HousePoint[] {
  let count = 0
  return gate.logs.flatMap((log): HousePoint[] => {
    const [first = '', more = ''] = log.text.replace(/^\s*\d{1,2}\s{2,}/, '').split('|').map(plain)
    if (log.mark === 'h') return [{ kind: 'head', mark: '', text: first, who: [] }]
    if (log.mark === '#') return [{ kind: 'point', mark: String(++count), text: first, who: more.split(' ').flatMap(one => LETTER[one] ?? []) }]
    if (log.mark === '?') return [{ kind: 'choice', mark: more ? first : '?', text: more || first, who: [] }]
    return first ? [{ kind: 'line', mark: '', text: first, who: [] }] : []
  })
}

/** What a step came to, in a few lines: its end, then the last things done in it. */
function told(step: Step): string[] {
  if (step.kind === 'gate') return [plain(step.summary ?? ''), ...pointsOf(step).filter(one => one.kind !== 'head').map(one => one.text)].filter(Boolean)
  const logs = step.logs.filter(log => log.mark !== '>' && log.mark !== '✻').map(log => logText(log.text)).filter(Boolean)
  const end = [step.summary, step.words, step.progress].map(one => plain(one ?? '')).find(Boolean)
  return [...(end ? [cap(end)] : []), ...logs.filter(one => one !== end).slice(-4)]
}

export type HouseNow = {
  claude: ClaudeNow | null
  paused: boolean
  at: number
  workflow?: Workflow
  /** With none running: the last one of this chat, whose building still stands. */
  last?: { words: string; events: readonly FlowEvent[] } | null
}
type Size = 'small' | 'medium' | 'large'
const sizeOf = (size: string | null | undefined): Size => (size === 'small' || size === 'medium' ? size : 'large')

/** The floors as they stand, oldest first: what was done, by whom, how long it took. */
function floorsOf(steps: ReadonlyMap<string, Step>, cast: Cast, size: Size, workflow?: Workflow, flow = ''): HouseFloor[] {
  const labels = stagesFor(size, workflow).map(stage => stage.label)
  const art = floorArt(cast.floors.map(floor => floor.who), flow)
  return cast.floors.map((floor, i): HouseFloor => {
    const mine = floor.id.split('+').map(id => steps.get(id)).filter((one): one is Step => one !== undefined)
    const several = mine.length > 1
    const first = Math.min(floor.t, ...mine.map(one => one.t0))
    return {
      id: floor.id, who: floor.who, art: art[i]!,
      title: cap(several ? (labels[mine[0]!.phase ?? -1] ?? floor.title) : floor.title) || 'Step',
      time: floor.who === 'you' ? '' : span(floor.t - first),
      lines: several ? mine.flatMap(one => [`${NAME[one.lane]}: ${plain(one.title ?? '')}`, ...told(one).slice(0, 1)]) : mine.flatMap(told).slice(0, 5),
    }
  })
}

const endOf = (events: readonly FlowEvent[]) => [...events].reverse().find(e => e.kind === 'flow' && e.state === 'done')

/** The pane's model of the flow, or of none. */
export function houseModel(events: readonly FlowEvent[], head: FlowHead | null, { claude, paused, at, workflow, last }: HouseNow): HouseModel {
  const view = sidebarView(events, head, paused, at, workflow)
  const busy = claude !== null && claude.state !== 'idle'
  if (!view || !head) {
    const before = last?.events ?? []
    const steps = fold(before, Number.POSITIVE_INFINITY)
    const cast = castOf({ steps, over: true, paused: false, claude: null, runs: [], now: at })
    return {
      flow: null, title: '', state: 'idle', fell: fell(steps, endOf(before)), count: null, work: [], ask: null, words: '', foot: last?.words ?? '',
      floors: floorsOf(steps, cast, sizeOf(before.find(e => e.kind === 'flow' && e.size)?.size), workflow, before.find(e => e.kind === 'flow')?.id), site: null,
      girls: GIRLS.map(who => ({ who, loop: who === 'claude' && busy ? 'work' : 'rest', up: false })),
    }
  }
  const steps = fold(events, at)
  const over = view.finished
  const lead = events.find(e => e.kind === 'flow' && e.lead)?.lead ?? 'claude'
  const main = girlOf(lead) ?? 'claude'
  const cast = castOf({ steps, flow: head.id, over, paused, claude, runs: [], now: at, lead })
  const floors = floorsOf(steps, cast, sizeOf(head.size), workflow, head.id)

  const all = [...steps.values()]
  const run = all.filter(one => (one.state === 'running') && one.kind !== 'gate' && one.kind !== 'steer').sort((a, b) => a.t0 - b.t0)
  const gate = over ? undefined : all.find(one => one.kind === 'gate' && one.state === 'waiting')
  const ended = all.filter(one => one.t1 !== undefined && one.kind !== 'steer').sort((a, b) => (b.t1 ?? 0) - (a.t1 ?? 0))[0]
  const broke = !over && !gate && !run.length && ended?.state === 'failed' && ended.kind !== 'gate' ? ended : undefined

  const state: HouseModel['state'] = over ? 'done' : gate ? 'wait' : paused ? 'paused' : broke ? 'failed' : 'work'
  const nextArt = (who: string) => floorArt([...cast.floors.map(floor => floor.who), who], head.id).at(-1)!
  // a floor that several make is theirs from its first moment to its last
  const open = groups(steps).find(group => group.some(({ step }) => step.state === 'running'))
  const siteWho = gate ? 'you' : run.length ? together(open ? open.map(one => one.step.lane) : run.map(one => one.lane)) : broke ? together([broke.lane]) : ''
  const site = over || !siteWho ? null : { who: siteWho, art: nextArt(siteWho), part: gate ? 0 : broke ? 4 : standing(run, at) }

  const end = endOf(events)
  const makers = new Set(cast.floors.flatMap(floor => floor.who.split('+')))
  const girls = GIRLS.map((who): HouseModel['girls'][number] => {
    if (over && fell(steps, end)) return fell(steps) && girlOf(lastWork(steps)!.lane) === who ? { who, loop: 'failed', up: true } : { who, loop: 'rest', up: false }
    if (over) return makers.has(who) ? { who, loop: 'done', up: true } : { who, loop: 'rest', up: false }
    if (gate) return cast.asks?.who === who ? { who, loop: 'wait', up: true } : { who, loop: 'rest', up: false }
    if (broke) return girlOf(broke.lane) === who ? { who, loop: 'failed', up: true } : { who, loop: 'rest', up: false }
    if (run.some(one => girlOf(one.lane) === who)) return { who, loop: paused ? 'paused' : 'work', up: true }
    if (!run.length && who === main) return { who, loop: paused ? 'paused' : busy ? 'work' : 'rest', up: true }
    return { who, loop: 'rest', up: false }
  })

  const work = run.map((one): HouseWork => {
    const title = cap(plain(one.title ?? 'working'))
    const now = plain(one.action ?? one.words ?? one.progress ?? '')
    return { who: one.lane, title, since: running(at - one.t0), meter: meterText(one), now: now === title ? '' : cap(now) }
  })
  if (!work.length && !over && !gate && !broke)
    work.push({ who: lead, title: busy ? 'Getting the next step ready' : 'Between two steps', since: '', meter: '', now: busy && claude!.detail ? cap(plain(claude!.detail)) : '' })
  if (broke) work.push({ who: broke.lane, title: cap(plain(broke.title ?? 'a step')), since: '', meter: '', now: '' })

  const t0 = Math.min(...events.map(e => e.t))
  return {
    flow: head.id,
    title: cap(head.title),
    state,
    fell: over && fell(steps, end),
    count: view.phases.length ? [clamp(view.phase + 1, 1, view.phases.length), view.phases.length] : null,
    work,
    ask: gate
      ? {
          id: gate.id, title: cap(plain(gate.title ?? 'Review the plan')), noAuto: gate.noAuto === true, paused,
          summary: plain(gate.summary ?? ''), points: pointsOf(gate),
          left: gate.noAuto || paused || typeof gate.until !== 'number' ? '' : leftText(gate.until - at),
        }
      : null,
    words: over ? cap(plain(end?.summary ?? '')) : broke ? cap(told(broke)[0] ?? '') : '',
    foot: over ? `${floors.length} ${floors.length === 1 ? 'floor' : 'floors'}, ${span((end?.t ?? at) - t0)}` : '',
    floors,
    site,
    girls,
  }
}

// ---------------------------------------------------------------- what has just happened

export type Seat = 'roof' | 'left' | 'mid' | 'right'
/** Where each of the three is: at work on the roof, or on the grass, Claude left of the building,
 * Gemini right of it, GPT where there is room. With nobody at work and a building there, GPT has
 * gone up to look at the view. */
export function seatsOf(m: HouseModel): Seat[] {
  const built = m.floors.length > 0 || m.flow !== null
  const resting = built && m.girls.every(one => !one.up)
  const [claude, gemini] = [m.girls[0]!.up, m.girls[2]!.up]
  return m.girls.map((one, i) =>
    one.up || (resting && i === 1) ? 'roof' : i === 0 ? 'left' : i === 2 ? 'right' : claude ? 'left' : gemini ? 'right' : 'mid')
}

export const NO_NEWS: HouseNews = { laid: null, site: null, moved: [], turned: false }
/** What is new since the last look at the same workflow. What came then stays as it was told, so
 * its picture is not drawn anew and its motion runs once. */
export function newsOf(before: HouseModel, now: HouseModel, told: HouseNews): HouseNews {
  const top = now.floors.at(-1)
  const grew = now.floors.length > before.floors.length
  const was = seatsOf(before), is = seatsOf(now)
  return {
    laid: !top ? null : grew ? { id: top.id, part: Math.round(((before.site?.part ?? 1) / 12) * 100) / 100 } : told.laid?.id === top.id ? told.laid : null,
    site: !now.site ? null : grew || before.site?.art !== now.site.art ? now.site.part : told.site,
    moved: now.girls.flatMap((one, i) => {
      if (is[i] !== was[i]) return [{ who: one.who, loop: one.loop, way: is[i] !== 'roof' ? 'down' as const : grew ? 'in' as const : 'up' as const }]
      if (grew && is[i] === 'roof') return [{ who: one.who, loop: one.loop, way: 'with' as const }]
      return told.moved.filter(old => old.who === one.who && old.loop === one.loop)
    }),
    turned: before.state !== now.state || before.ask?.id !== now.ask?.id || before.work.map(one => one.title).join() !== now.work.map(one => one.title).join() || (told.turned && JSON.stringify(before) === JSON.stringify(now)),
  }
}

/** The model in words, for a reader that cannot see the picture. */
export function houseAlt(m: HouseModel): string {
  if (m.state === 'idle') return ['No workflow is running.', m.foot].filter(Boolean).join(' ')
  const now =
    m.state === 'done' ? `${m.fell ? 'stopped' : 'finished'}, ${m.foot}${m.words ? `: ${m.words}` : ''}`
    : m.ask ? `waiting for you: ${m.ask.title}. ${m.ask.summary}`
    : `${m.state === 'paused' ? 'paused' : m.state === 'failed' ? 'a step failed' : ''} ${m.work.map(one => `${NAME[one.who]} ${one.title}`).join('; ')}`.trim()
  return [`Workflow: ${m.title}`, m.count && m.state !== 'done' ? `step ${m.count[0]} of ${m.count[1]}` : '', now].filter(Boolean).join('. ')
}

