// The companion: a small thing on the desktop that says what is going on without getting in the
// way. In the look of the building it is a room with its tag (bar.ts); in the terminal look a tile
// with one square per workflow step on its track. With no workflow it is Claude's own status:
// thinking, the tool it is using, or ready. On hover its answers open above it: Approve / Pause / Open.

import { stagesFor, type Size } from '../../../core/console'
import type { Workflow } from '../../../core/workflow'
import { fold, LANE, type Lane, type Step } from '../../../core/flow'
import { Bar } from './bar'
import { fellBeside, gateLeft, leftWords, type FlowPayload, type Theme } from './flow/controller'
import { clamp } from './flow/ink'
import { C, mix, spin, SPIN } from './flow/termkit'

type Claude = { state: 'thinking' | 'tool' | 'idle'; detail: string; since: number; t: number } | null
/** Two or more workflows at once: how many, the cards behind the top one, and where the top one runs. */
type Deck = { count: number; behind: { wait: boolean }[]; folder: string; title: string } | null
export type State = { visible: boolean; busy: boolean; theme: Theme; flow: FlowPayload; runs: { who: string; title: string; since: number }[]; claude: Claude; deck?: Deck; workflow?: Workflow }
type Companion = {
  on(event: 'companion' | 'companion-row', listener: (payload: unknown) => void): () => void
  companionOpen(): Promise<void>
  answerGate(gate: string, answer: string, text?: string, t0?: number): Promise<unknown>
  setPaused(paused: boolean, flow?: string): Promise<unknown>
  deckNext(): Promise<unknown>
}

const bridge = (window as unknown as { bridge: Companion }).bridge
const shell = document.getElementById('shell') as HTMLElement
const canvas = document.getElementById('cli') as HTMLCanvasElement
const drawnHost = document.getElementById('drawn') as HTMLElement
const bar = new Bar(document.getElementById('drawn') as HTMLElement)
/** Room above the tile for the answers. */
const ROW = 30

const MONO = "'Cascadia Mono', 'Cascadia Code', Consolas, monospace"

let state: State | null = null
let open = false
type Hot = { x: number; y: number; w: number; h: number; run: () => void }
let hots: Hot[] = []

const now = () => Date.now() / 1000

/** What the loop and the line say now. */
function situation(at: number) {
  const map = fold(state?.flow.events ?? [], at)
  const steps = [...map.values()]
  const working = steps.filter(s => s.state === 'running' && s.kind !== 'gate' && s.kind !== 'steer').sort((a, b) => b.t0 - a.t0 || LANE[b.lane] - LANE[a.lane])
  const gate = steps.find(s => s.state === 'waiting' && s.kind === 'gate') ?? null
  const done = steps.filter(s => s.t1 !== undefined && s.t1 <= at && s.kind !== 'steer').sort((a, b) => (b.t1 ?? 0) - (a.t1 ?? 0))
  const phase = steps.reduce((p, s) => Math.max(p, typeof s.phase === 'number' ? s.phase : -1), -1)
  const info = state?.flow.flow ?? null
  const live = Boolean(info && info.state !== 'done' && (working.length || gate || (steps.length && at - Math.max(...steps.map(s => s.t1 ?? s.t0)) < 600)))
  const size = (info?.size ?? 'large') as Size
  const phases = stagesFor(['small', 'medium', 'large'].includes(size) ? size : 'large', state?.workflow).map(stage => stage.label)
  return { map, steps, working, gate, done, phase, phases, live }
}
export type Situation = ReturnType<typeof situation>

type Line = { who: Lane | null; main: string; tail: string; tone: 'work' | 'gate' | 'calm'; /** the tail says that one failed while the others go on */ lost?: boolean }

/** One short line: the review waiting, who works on what, or Claude's own status. */
function lineFor(at: number, s: ReturnType<typeof situation>): Line {
  const g = s.gate
  if (g) {
    const left = gateLeft(g, at)
    return { who: 'you', main: cap(g.title ?? 'review the plan'), tail: g.noAuto ? 'your yes' : left === null ? 'paused' : leftWords(left, ''), tone: 'gate' }
  }
  const first = s.working[0]
  if (s.live && first) {
    const [n, of] = first.meter ?? [null, null]
    const lost = state?.flow.paused ? undefined : fellBeside(s.map, first.id)[0]
    if (lost) return { who: first.lane, main: cap(first.title ?? 'working'), tail: `✗ ${lost.lane}`, tone: 'work', lost: true }
    const more = s.working.length > 1 ? ` +${s.working.length - 1}` : ''
    return { who: first.lane, main: cap(first.title ?? 'working'), tail: (n !== null ? (of ? `${n}/${of}` : String(n)) : '') + more, tone: 'work' }
  }
  const run = state?.runs[0]
  if (run) return { who: (['claude', 'codex', 'gemini'].includes(run.who) ? run.who : 'codex') as Lane, main: run.title, tail: '', tone: 'work' }
  // what Claude's chat is doing is not part of a workflow that another AI leads
  const claude = s.live && state?.flow.flow?.lead !== 'claude' ? null : state?.claude
  if (claude && claude.state !== 'idle') return { who: 'claude', main: claude.state === 'thinking' ? 'Thinking' : cap(claude.detail || 'working'), tail: '', tone: 'work' }
  if (s.live && s.done[0]) return { who: s.done[0].lane, main: cap(s.done[0].title ?? 'done'), tail: 'done', tone: 'calm' }
  return { who: 'claude', main: 'Ready', tail: '', tone: 'calm' }
}
const cap = (text: string) => (text ? text[0]!.toUpperCase() + text.slice(1) : text)

/** One circle of the loop: a workflow step, who did or does it, and whether it is done, now or to come. */
type Node = { state: 'done' | 'now' | 'next'; lanes: Lane[] }

/** The loop: one node per step of the workflow; with no workflow, Claude alone going round. */
function loopFor(at: number, s: ReturnType<typeof situation>, line: Line) {
  const g = s.gate
  let left: number | null = null
  if (g && typeof g.until === 'number' && typeof g.wait === 'number') left = clamp((g.until - at) / g.wait)
  if (!s.live || s.phase < 0) return { nodes: [] as Node[], lane: (line.who ?? 'claude') as Lane, busy: line.tone === 'work', left }
  const nodes: Node[] = s.phases.map((_, p) => {
    const mine = s.steps.filter(step => step.phase === p && step.kind !== 'steer')
    // who: the review is yours; otherwise the agents who worked in that step, at most two
    const lanes: Lane[] = mine.some(step => step.kind === 'gate') ? ['you'] : [...new Set(mine.map(step => step.lane))].slice(0, 2)
    return { state: p < s.phase ? 'done' : p === s.phase ? 'now' : 'next', lanes }
  })
  const lane = (g ? 'you' : s.working[0]?.lane ?? nodes[s.phase]?.lanes[0] ?? 'claude') as Lane
  return { nodes, lane, busy: Boolean(s.working.length || g), left }
}

function act(kind: 'approve' | 'pause' | 'open' | 'decline' | 'next', gate: Step | null) {
  if (kind === 'next') void bridge.deckNext()
  else if (kind === 'open') void bridge.companionOpen()
  // names the flow it pauses: a card that changed under the press is left alone
  else if (kind === 'pause') void bridge.setPaused(!(state?.flow.paused ?? false), state?.flow.flow?.id ?? undefined)
  else if (gate) void bridge.answerGate(gate.id, kind, undefined, gate.t0)
}

/** The answers the hover row offers. */
function actionsFor(s: ReturnType<typeof situation>): [string, 'approve' | 'pause' | 'open' | 'decline'][] {
  if (s.gate) return s.gate.noAuto ? [['Yes', 'approve'], ['Not now', 'decline'], ['Open', 'open']] : [['Approve', 'approve'], [state?.flow.paused ? 'Resume' : 'Pause', 'pause'], ['Open', 'open']]
  if (s.live) return [[state?.flow.paused ? 'Resume' : 'Pause', 'pause'], ['Open', 'open']]
  return [['Open', 'open']]
}

// ---------------------------------------------------------------- terminal look: a square tile

/** The terminal look's companion is a square tile: a square track with a small square per step on it. */
const TILE = 108

function drawCli(at: number) {
  const dpr = window.devicePixelRatio || 1
  // always as tall as tile + row: a canvas that changes size is cleared, and flashes
  const h = TILE + ROW
  if (canvas.width !== Math.round(TILE * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(TILE * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = `${TILE}px`
    canvas.style.height = `${h}px`
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, TILE, h)
  hots = []
  const s = situation(at)
  const line = lineFor(at, s)
  const loop = loopFor(at, s, line)
  const top = h - TILE
  const gate = line.tone === 'gate'

  const box = (x: number, y: number, w: number, hh: number) => {
    ctx.beginPath()
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, hh - 1, 6)
    ctx.fillStyle = C.bg
    ctx.fill()
    ctx.strokeStyle = gate ? mix(C.amber, C.bg, 0.35) : C.rule
    ctx.lineWidth = 1
    ctx.stroke()
  }
  // the deck: the cards behind peek above the top one, the nearest last
  const deck = state?.deck ?? null
  if (deck) {
    deck.behind.slice(0, 2).map((card, k) => ({ card, k: k + 1 })).reverse().forEach(({ card, k }) => {
      ctx.beginPath()
      ctx.roundRect(5 * k + 0.5, top - 4 * k + 0.5, TILE - 10 * k - 1, 14, 6)
      ctx.fillStyle = C.bg
      ctx.fill()
      ctx.strokeStyle = card.wait ? mix(C.amber, C.bg, 0.25) : C.rule
      ctx.lineWidth = 1
      ctx.stroke()
    })
  }
  box(0, top, TILE, TILE)

  // the track
  const side = 84, sx = 12, sy = top + 12
  const per = side * 4
  const pointAt = (d: number): [number, number] => {
    const k = ((d % per) + per) % per
    if (k < side) return [sx + k, sy]
    if (k < side * 2) return [sx + side, sy + (k - side)]
    if (k < side * 3) return [sx + side - (k - side * 2), sy + side]
    return [sx, sy + side - (k - side * 3)]
  }
  /** Draws the track from one distance to another, round the corners. */
  const along = (from: number, to: number, color: string, width: number) => {
    if (to <= from) return
    ctx.beginPath()
    ctx.moveTo(...pointAt(from))
    for (let c = Math.ceil(from / side) * side; c < to; c += side) ctx.lineTo(...pointAt(c))
    ctx.lineTo(...pointAt(to))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.lineJoin = 'miter'
    ctx.stroke()
  }
  along(0, per, C.rule, 1)
  const lane = C[loop.lane]
  const square = (x: number, y: number, size: number, lanes: Lane[], dim: boolean) => {
    const half = size / 2
    const colours = lanes.length ? lanes.map(one => (dim ? mix(C[one], C.bg, 0.3) : C[one])) : [C.dim]
    ctx.fillStyle = colours[0]!
    ctx.fillRect(Math.round(x - half), Math.round(y - half), size, size)
    if (colours[1]) { ctx.fillStyle = colours[1]; ctx.fillRect(Math.round(x), Math.round(y - half), Math.ceil(half), size) }
  }
  const nodes = loop.nodes
  const start = side / 2 // the first step sits at the top's middle; the steps go round clockwise
  const placeOf = (i: number) => start + (i * per) / Math.max(1, nodes.length)

  if (!nodes.length) {
    // no workflow: Claude alone, one square going round while it works, resting at the top when ready
    const d = start + (line.tone === 'work' ? (at * 46) % per : 0)
    if (line.tone === 'work') for (let k = 1; k <= 10; k++) along(d - k * 5, d - (k - 1) * 5, mix(lane, C.bg, k / 10), 2)
    square(...pointAt(d), 9, [loop.lane], line.tone !== 'work')
  } else {
    const nowAt = Math.max(0, nodes.findIndex(one => one.state === 'now'))
    const target = placeOf(nowAt)
    // the steps so far, lit: a light runs from the first step to the one now, rests there, and starts again
    const cycle = 2.4, run = 1.3
    const k = Math.min(1, (at % cycle) / run)
    const eased = 1 - Math.pow(1 - k, 3)
    along(start, start + (target - start) * eased, mix(gate ? C.amber : lane, C.bg, 0.35), 2)
    if (k < 1) {
      const head = start + (target - start) * eased
      along(Math.max(start, head - 10), head, gate ? C.amber : C.bright, 2.5)
    }
    nodes.forEach((one, i) => {
      const [x, y] = pointAt(placeOf(i))
      if (one.state === 'done') square(x, y, 8, one.lanes, true)
      else if (one.state === 'next') {
        ctx.fillStyle = C.bg
        ctx.fillRect(x - 4, y - 4, 8, 8)
        ctx.lineWidth = 1
        ctx.strokeStyle = C.faint
        ctx.strokeRect(x - 3.5, y - 3.5, 7, 7)
      } else {
        // the step now: bigger, in its agent's colour, with an outline that beats (and drains at a review)
        square(x, y, 11, one.lanes.length ? one.lanes : [loop.lane], false)
        const beat = 0.5 + 0.5 * Math.sin(at * Math.PI * 2 / 0.9)
        const ring = 17, half = ring / 2
        ctx.lineWidth = 1.5
        if (loop.left !== null) {
          ctx.strokeStyle = mix(C.amber, C.bg, 0.65)
          ctx.strokeRect(Math.round(x - half) + 0.5, Math.round(y - half) + 0.5, ring, ring)
          ctx.strokeStyle = C.amber
          ctx.setLineDash([ring * 4 * loop.left, ring * 4])
          ctx.strokeRect(Math.round(x - half) + 0.5, Math.round(y - half) + 0.5, ring, ring)
          ctx.setLineDash([])
        } else {
          ctx.strokeStyle = mix(C.bright, C.bg, 0.15 + 0.6 * (1 - beat))
          ctx.strokeRect(Math.round(x - half) + 0.5, Math.round(y - half) + 0.5, ring, ring)
        }
      }
    })
  }

  if (deck) {
    const label = `1/${deck.count} ▸`
    ctx.font = `bold 9px ${MONO}`
    const bw = ctx.measureText(label).width + 8, bx = TILE - bw - 2, by = top - 6
    ctx.beginPath()
    ctx.roundRect(bx + 0.5, by + 0.5, bw, 12, 5)
    ctx.fillStyle = C.bar
    ctx.fill()
    ctx.strokeStyle = deck.behind.some(one => one.wait) ? C.amber : C.rule
    ctx.stroke()
    ctx.fillStyle = C.fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, bx + bw / 2 + 0.5, by + 6.5)
    hots.push({ x: bx - 2, y: by - 2, w: bw + 4, h: 16, run: () => act('next', null) })
  }

  // inside the track: who near its top, what in small type below, and which step of how many
  // near its bottom. With no workflow (Claude on its own) there is no count and no step marks
  // on the sides, only one small square going round, so the words get that room: wider lines,
  // and five of them where a workflow has three over its count
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = sx + side / 2
  const alone = !nodes.length
  const room = side - (alone ? 12 : 18)
  const fitText = (text: string) => {
    let out = text
    while (out.length > 1 && ctx.measureText(out).width > room) out = out.slice(0, -2) + '…'
    return out
  }
  const BOLD = `bold 10.5px ${MONO}`, SMALL = `9px ${MONO}`, FOOT = `bold 9.5px ${MONO}`
  ctx.font = BOLD
  ctx.fillStyle = gate ? C.amber : line.tone === 'work' ? lane : C.dim
  const whoY = sy + (alone ? 13 : 17)
  const who = gate ? 'review' : loop.lane
  if (line.tone === 'work') {
    // The star changes shape every frame, and its shapes differ in width: it sits in a slot as
    // wide as its widest shape, and the name beside it stays where it is.
    const slot = Math.max(...SPIN[loop.lane].frames.map(frame => ctx.measureText(frame).width))
    const gap = ctx.measureText(' ').width
    let name = who
    while (name.length > 1 && slot + gap + ctx.measureText(name).width > room) name = name.slice(0, -2) + '…'
    const left = cx - (slot + gap + ctx.measureText(name).width) / 2
    ctx.fillText(spin(loop.lane, at), left + slot / 2, whoY)
    ctx.textAlign = 'left'
    ctx.fillText(name, left + slot + gap, whoY)
    ctx.textAlign = 'center'
  } else ctx.fillText(fitText(who), cx, whoY)

  // which step of how many, with the review's seconds or the step's count beside it when they fit
  const count = s.live && s.phase >= 0 ? `${s.phase + 1}/${s.phases.length}` : ''
  const extra = state?.flow.paused && !gate ? 'paused' : line.tail.trim()
  ctx.font = FOOT
  const both = count && extra ? `${count} ${extra}` : count || extra
  const foot = line.lost ? extra : ctx.measureText(both).width <= room ? both : gate ? extra : count || extra

  ctx.font = SMALL
  const main = line.main.toLowerCase(), phase = s.live && s.phase >= 0 ? (s.phases[s.phase] ?? '').toLowerCase() : ''
  // the word on top says already that it is a review: what is reviewed stands under it
  const step = phase && phase !== who ? phase : gate ? main.replace(/^review\b\s*/, '') : main
  // with several workflows, the folder says whose card this is
  const what = deck ? `${deck.folder.toLowerCase()}: ${step}` : step
  const wrapped: string[] = []
  for (const word of what.split(/\s+/).filter(Boolean)) {
    const last = wrapped[wrapped.length - 1]
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= room) wrapped[wrapped.length - 1] = `${last} ${word}`
    else wrapped.push(word)
  }
  // three lines over the step count, four with no count, five with Claude on its own. More
  // words join the last line, which ends in … where it runs out
  const most = foot ? 3 : alone ? 5 : 4
  const shown = wrapped.slice(0, most)
  if (wrapped.length > most) shown[most - 1] = `${shown[most - 1]} ${wrapped.slice(most).join(' ')}`
  const LEAD = alone ? 10 : 11
  const middle = foot ? sy + 42 : sy + 45
  ctx.fillStyle = C.fg
  shown.forEach((text, i) => ctx.fillText(fitText(text), cx, middle + (i - (shown.length - 1) / 2) * LEAD + 0.5))

  ctx.font = FOOT
  if (foot) {
    ctx.fillStyle = gate || state?.flow.paused ? C.amber : line.lost ? C.red : C.dim
    ctx.fillText(fitText(foot), cx, sy + side - 17)
  }
  hots.push({ x: 0, y: top, w: TILE, h: TILE, run: () => act('open', s.gate) })

  if (open) {
    box(0, 0, TILE, ROW - 4)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = `bold 11px ${MONO}`
    const words2: [string, 'approve' | 'pause' | 'open' | 'decline'][] = s.gate
      ? (s.gate.noAuto ? [['yes', 'approve'], ['no', 'decline'], ['open', 'open']] : [['ok', 'approve'], [state?.flow.paused ? '▶' : '||', 'pause'], ['open', 'open']])
      : s.live ? [[state?.flow.paused ? '▶' : '||', 'pause'], ['open', 'open']] : [['open', 'open']]
    const widths = words2.map(([word]) => ctx.measureText(`[${word}]`).width)
    const total = widths.reduce((a, b) => a + b, 0) + (words2.length - 1) * 5
    let bx = (TILE - total) / 2
    const ry = (ROW - 4) / 2 + 0.5
    words2.forEach(([word, kind], i) => {
      ctx.fillStyle = kind === 'approve' ? C.amber : C.dim
      ctx.fillText(`[${word}]`, bx, ry)
      const gateNow = s.gate
      hots.unshift({ x: bx - 2, y: 0, w: widths[i]! + 4, h: ROW - 4, run: () => act(kind, gateNow) })
      bx += widths[i]! + 5
    })
  }
}

// ---------------------------------------------------------------- wiring

bridge.on('companion', payload => {
  state = payload as State
  shell.classList.toggle('on', state.visible)
  shell.classList.toggle('cli', state.theme === 'cli')
  shell.classList.toggle('drawn', state.theme !== 'cli')
  draw()
})

let timer = 0
let frame = 0
/** The tile moves all the time it is up; the bar is drawn when something changed or a second is counted. */
function draw() {
  clearTimeout(timer)
  cancelAnimationFrame(frame)
  if (!state?.visible) return
  try {
    if (state.theme === 'cli') {
      drawCli(now())
      frame = requestAnimationFrame(draw)
    } else {
      const at = now()
      const s = situation(at)
      timer = window.setTimeout(draw, bar.draw(state, s, at, open, actionsFor(s)) * 1000)
    }
  } catch (error) {
    console.error(error)
    timer = window.setTimeout(draw, 1000)
  }
}

// Hover: the main process watches the pointer and says when the row opens or shuts. The window
// always has room for the row, so opening it resizes nothing (a resize made the bar flash).
bridge.on('companion-row', payload => {
  open = payload === true
  draw()
})

// A press acts at once: a click could fall between two drawings.
canvas.addEventListener('pointerdown', event => {
  const box = canvas.getBoundingClientRect()
  const x = event.clientX - box.left, y = event.clientY - box.top
  hots.find(h => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h)?.run()
})
drawnHost.addEventListener('pointerdown', event => {
  const el = (event.target as HTMLElement).closest<HTMLElement>('[data-act]')
  if (!el?.dataset.act) return
  act(el.dataset.act as 'approve' | 'pause' | 'open' | 'decline' | 'next', situation(now()).gate)
})
