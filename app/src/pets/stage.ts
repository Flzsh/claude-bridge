// Where the figures stand on the desktop: pure geometry and choreography,
// shared by the main process (their windows) and the figure's own window.
// Units: a figure is about 600 units tall; `u` is how many screen pixels
// (DIP) one unit takes. `foot` is the point on the screen between her feet.

import { artNo, mixOf, type Floor, type Girl } from '../../../core/cast'

export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; width: number; height: number }
export type Side = 'left' | 'right'

/** The middle of each figure in her own drawing, and the ground under her. */
export const MIDDLE: Record<Girl, number> = { claude: 256, gpt: 268, gemini: 252 }
export const GROUND = 640
/** Her size on the screen, head to feet, in pixels. */
export const SMALLEST = 72
export const LARGEST = 480
export const unitOf = (height: number) => Math.min(LARGEST, Math.max(SMALLEST, height)) / 600

/** Where each stands in a row of one, two or three, from its middle (the engine's own CREW places). */
export const ROW: Record<number, number[]> = { 1: [0], 2: [-270, 270], 3: [-500, 0, 500] }
/** How far what they stand on reaches to each side: her own outline, or the floor of a team with its porch. */
export const SPAN: Record<number, number> = { 1: 330, 2: 716, 3: 946 }

/** Is the point on her: her head with the hair, or her body? `move` is how far this pose has carried her. */
export function isOn(girl: Girl, foot: Point, u: number, at: Point, move: Point = { x: 0, y: 0 }): boolean {
  const x = (at.x - foot.x) / u - move.x
  const y = (at.y - foot.y) / u - move.y
  const oval = (cx: number, cy: number, a: number, b: number) => ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1
  return oval(0, -400, girl === 'claude' ? 178 : 190, 196) || oval(0, -150, 158, 166)
}

/** The side walls a figure can hide in: an edge of the screen with no other screen behind it. */
export function wallsOf(area: Rect, y: number, others: readonly Rect[]): Side[] {
  const behind = (x: number) => others.some(o => x >= o.x && x < o.x + o.width && y >= o.y && y < o.y + o.height)
  const out: Side[] = []
  if (!behind(area.x - 4)) out.push('left')
  if (!behind(area.x + area.width + 4)) out.push('right')
  return out
}

/** Near enough to a wall that holding still there means "hide". */
export function wallAt(area: Rect, walls: readonly Side[], x: number, reach = 26): Side | null {
  if (walls.includes('left') && x <= area.x + reach) return 'left'
  if (walls.includes('right') && x >= area.x + area.width - reach) return 'right'
  return null
}

/** Keep a row of `n` with its middle at `x` inside the screen. */
export function rowMiddle(x: number, n: number, u: number, area: Rect): number {
  const half = (SPAN[n] ?? SPAN[1]!) * u
  if (area.width <= half * 2) return area.x + area.width / 2
  return Math.min(area.x + area.width - half, Math.max(area.x + half, x))
}

/** What stands somewhere: `half` is the room it likes to each side, `least` what it makes do with when the screen is full. */
export type Block = { x: number; half: number; least?: number }
/** From all the room they like down to the least. */
const EASE = [1, 0.75, 0.5, 0.25, 0]
const wide = (one: Block, ease: number) => (one.least ?? one.half) + (one.half - (one.least ?? one.half)) * ease

/** Between which two places the middle of something may stand. Wider than the screen it stands in the middle: as much is missing on one side as on the other. */
const reach = (area: Rect, half: number): [number, number] => (area.width < half * 2 ? [area.x + area.width / 2, area.x + area.width / 2] : [area.x + half, area.x + area.width - half])

function find(one: Block, blocks: readonly Block[], area: Rect, ease: number): number | null {
  const half = wide(one, ease)
  const [from, to] = reach(area, half)
  const ok = (at: number) => at >= from && at <= to && blocks.every(other => Math.abs(other.x - at) >= wide(other, ease) + half - 1)
  const here = Math.min(to, Math.max(from, one.x))
  if (ok(here)) return here
  const places = blocks.flatMap(other => [other.x - wide(other, ease) - half, other.x + wide(other, ease) + half]).concat(from, to).filter(ok)
  return places.length ? places.reduce((a, b) => (Math.abs(b - one.x) < Math.abs(a - one.x) ? b : a)) : null
}

/** The free places nearest to where they want to be, for all of them at once: inside the screen, off everything in `blocks` and off each other. Null when there is no room. */
function fits(wants: readonly Block[], blocks: readonly Block[], area: Rect, ease: number): number[] | null {
  const all = [...blocks]
  for (const one of wants) {
    const x = find(one, all, area, ease)
    if (x === null) return null
    all.push({ ...one, x })
  }
  return all.slice(blocks.length).map(one => one.x)
}
const far = (wants: readonly Block[], places: readonly number[]) => places.reduce((sum, x, i) => sum + Math.abs(x - wants[i]!.x), 0)

/**
 * A place for each, with as much room as there is for all; with no room at all each stays where she wants to be.
 * `soft`: what is read and pressed in the app's window, the most important first. Nobody stands in front of it as long as
 * there is room beside it; where there is not enough, the last of it gives way. `stays`: who was put there on purpose does.
 */
export function spread(wants: readonly Block[], blocks: readonly Block[], area: Rect, soft: readonly Block[] = [], stays = false): number[] {
  // a little less room beside a friend is better than a walk past all of them for a little more
  let places: number[] | null = null
  let least = Infinity
  for (const ease of EASE) {
    const way = fits(wants, blocks, area, ease)
    const cost = way ? far(wants, way) + (1 - ease) * 1.5 * wants.reduce((sum, one) => sum + one.half, 0) : Infinity
    if (cost < least) [places, least] = [way, cost]
  }
  places ??= wants.map(one => {
    const [from, to] = reach(area, wide(one, 0))
    return Math.min(to, Math.max(from, one.x))
  })
  const at = places
  if (!soft.length) return at
  const all = wants.map((_, i) => i)
  const cost = (them: readonly Block[], way: readonly number[], ease: number) => far(them, way) + (1 - ease) * 1.5 * them.reduce((sum, one) => sum + one.half, 0)
  const move = all.filter(i => Math.abs(at[i]! - wants[i]!.x) > 3 || (!stays && covers({ ...wants[i]!, x: at[i]! }, soft) >= 0))
  if (!move.length) return at
  // whoever stands well stays; only if that leaves no place for the others does everybody move up
  for (const movers of stays || move.length === all.length ? [move] : [move, all]) {
    const them = movers.map(i => wants[i]!)
    const others = [...blocks, ...soft, ...all.flatMap(i => (movers.includes(i) ? [] : [{ ...wants[i]!, x: at[i]! }]))]
    const ways = EASE.flatMap(ease => { const way = fits(them, others, area, ease); return way ? [{ way, cost: cost(them, way, ease) }] : [] })
    if (!ways.length) continue
    ways.reduce((a, b) => (b.cost < a.cost ? b : a)).way.forEach((x, k) => (at[movers[k]!] = x))
    return at
  }
  if (stays) return at
  // not enough room for all of them: as few as can be stand in front of it, and in front of the last of it first
  let best = { way: at, bad: at.reduce((sum, x, i) => sum + weight(covers({ ...wants[i]!, x }, soft), soft.length), 0), cost: 0 }
  for (const order of orders(all)) for (const ease of EASE) {
    const way: number[] = [], there = [...blocks]
    for (const i of order) {
      let x: number | null = null
      for (let n = soft.length; n >= 0 && x === null; n--) x = find(wants[i]!, [...there, ...soft.slice(0, n)], area, ease)
      if (x === null) break
      way[i] = x
      there.push({ ...wants[i]!, x })
    }
    if (all.some(i => way[i] === undefined)) continue
    const next = { way, bad: way.reduce((sum, x, i) => sum + weight(covers({ ...wants[i]!, x }, soft), soft.length), 0), cost: cost(wants, way, ease) }
    if (next.bad < best.bad || (next.bad === best.bad && best.way !== at && next.cost < best.cost)) best = next
  }
  return best.way
}
/** How bad it is to stand in front of the `n`th of so many: one of them is worse than all that come after it together. */
const weight = (n: number, of: number) => (n < 0 ? 0 : 4 ** (of - n))
const orders = (all: readonly number[]): number[][] => (all.length < 2 ? [[...all]] : all.flatMap(one => orders(all.filter(other => other !== one)).map(rest => [one, ...rest])))
/** Which of these she stands in front of: the first of them, or -1. */
export const covers = (one: Block, all: readonly Block[]) => all.findIndex(other => Math.abs(other.x - one.x) < wide(other, 0) + wide(one, 0) - 1)
/** Where a team sets up: the free place nearest to where it wants to be, or a small step from there when that gives whoever rests a place beside it, off everything in `soft`. */
export function setUp(team: Block, rest: readonly Block[], blocks: readonly Block[], area: Rect, soft: readonly Block[]): number {
  const at = spread([team], blocks, area, soft)[0]!
  const half = wide(team, 0)
  const over = (x: number) => { const n = covers({ ...team, x }, soft); return n < 0 ? Infinity : n }
  const stands = (x: number) => x - half >= area.x && x + half <= area.x + area.width && blocks.every(one => Math.abs(one.x - x) >= wide(one, 0) + half - 1) && over(x) >= over(at)
  const clear = (x: number) => spread(rest, [...blocks, { ...team, x }], area, soft).every((to, i) => soft.every(one => Math.abs(one.x - to) >= wide(one, 0) + wide(rest[i]!, 0) - 1))
  if (soft.length && rest.length) for (let d = 0; d <= half * 0.4; d += 4) for (const x of [at + d, at - d]) if ((d === 0 || stands(x)) && clear(x)) return x
  return at
}
/** Whether one way to set up is better than another: off the words, with more of the others off them too. Where neither is off
 *  them, the one that stands before what matters less (`on`: the first matters most), and of two alike the larger one, tried first. */
export const setsBetter = (one: { off: number; on: number }, best: { off: number; on: number } | null): boolean => !best || one.off > best.off || (!one.off && !best.off && one.on > best.on)
/** The same for one alone, `half` wide to each side. */
export const nearest = (x: number, half: number, blocks: readonly Block[], area: Rect, least = half): number => spread([{ x, half, least }], blocks, area)[0]!

// ---------------------------------------------------------------- what belongs to her: her card, her menu

const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
/** Moved so that all of it is on the screen. */
export const inside = (one: Rect, area: Rect): Rect => ({ ...one, x: Math.max(area.x, Math.min(one.x, area.x + area.width - one.width)), y: Math.max(area.y, Math.min(one.y, area.y + area.height - one.height)) })
/** The part of a figure that nobody wants to lose sight of. */
const faceOf = (one: Rect): Rect => ({ x: one.x + one.width * 0.2, y: one.y + one.height * 0.1, width: one.width * 0.6, height: one.height * 0.42 })
/** Of several places the one that hides least of her and of the others, each counted as a share of that figure and once more as a share of the face; `cost` is what speaks against a place by itself. */
export function leastHiding<T extends { at: Rect; cost: number }>(places: readonly T[], her: Rect, others: readonly Rect[]): T {
  const part = (at: Rect, one: Rect) => shared(at, one) / Math.max(1, one.width * one.height)
  const hides = (at: Rect, one: Rect) => part(at, one) + part(at, faceOf(one))
  const bad = ({ at, cost }: T) => cost + 2 * hides(at, her) + others.reduce((sum, one) => sum + hides(at, one), 0)
  return places.reduce((best, next) => (bad(next) < bad(best) ? next : best))
}
/** A figure as her card sees her: her face, and all of her. */
export type Figure = { face: Rect; body: Rect }
export type CardPlace = { at: Rect; side: -1 | 0 | 1; scale: number; key: string }
const apartBy = (a: Rect, b: Rect) => Math.hypot(Math.max(a.x - b.x - b.width, 0, b.x - a.x - a.width), Math.max(a.y - b.y - b.height, 0, b.y - a.y - a.height))
/**
 * Where her card goes: over her head or to one side of her, as near to her face as it can be without lying on anybody's, and not nearer to somebody else's.
 * A small step aside comes before a smaller card, and a smaller card before a covered face. `was` = the place it has: it leaves that one only for a clearly better one.
 */
export function cardPlace(size: { w: number; h: number; gap: number }, her: Figure, others: readonly Figure[], area: Rect, was: string | null): CardPlace {
  const fit = Math.min(1, area.width / size.w), all = [her, ...others], middle = her.face.x + her.face.width / 2, level = her.face.y + her.face.height / 2
  const covers = (at: Rect, one: Rect) => shared(at, one) / Math.max(1, one.width * one.height)
  const places: (CardPlace & { cost: number })[] = []
  for (const k of [1, 0.87, 0.74]) {
    const scale = fit * k, width = size.w * scale, height = size.h * scale, gap = size.gap * scale
    const add = (key: string, side: -1 | 0 | 1, x: number, y: number, cost: number) => {
      const at = inside({ x, y, width, height }, area), away = apartBy(at, her.face)
      const faces = all.reduce((sum, one, i) => { const c = covers(at, one.face); return sum + (c > 0.02 ? (i ? 1 : 1.3) * (1 + 6 * c) : 0) }, 0)
      const bodies = all.reduce((sum, one, i) => sum + (i ? 0.5 : 0.7) * covers(at, one.body), 0)
      const other = others.some(one => apartBy(at, one.face) < away - 3) ? 0.45 : 0
      places.push({ at, side, scale, key: `${key} ${k}`, cost: cost + faces + bodies + other + (1.1 * away) / her.body.height + (1 - k) * 2.2 - (`${key} ${k}` === was ? 0.22 : 0) })
    }
    for (const top of [her, ...others.filter(one => shared({ ...one.body, y: 0, height: 1 }, { ...her.body, y: 0, height: 1 }) > 0)]) for (const d of [0, -0.22, 0.22, -0.4, 0.4]) add(`over ${all.indexOf(top)} ${d}`, 0, middle - width / 2 + d * width, top.body.y - gap - height, 0.25 * Math.abs(d))
    for (const by of all) for (const [i, y] of [level - height / 2, her.face.y + her.face.height - height, her.body.y - height * 0.4, level].entries()) {
      add(`right ${all.indexOf(by)} ${i}`, 1, by.body.x + by.body.width + 4, y, 0.3 + 0.04 * i)
      add(`left ${all.indexOf(by)} ${i}`, -1, by.body.x - 4 - width, y, 0.33 + 0.04 * i)
    }
  }
  const { cost: _, ...best } = places.reduce((a, b) => (b.cost < a.cost ? b : a))
  return best
}
/** Whose menu it is and who else stands about. */
export type Near = { her: Rect; others: Rect[] }
/** Where a menu opens: at her side, over her or under her, wherever it hides least, and near the hand that asked for it. */
export function menuAt(size: { width: number; height: number }, hand: { x: number; y: number }, near: Near | null, area: Rect): Rect {
  const at = (x: number, y: number) => inside({ x: Math.round(x), y: Math.round(y), ...size }, area)
  const here = at(hand.x - 24, hand.y - size.height + 24)
  if (!near) return here
  const { her, others } = near, foot = her.y + her.height, low = area.y + area.height, middle = her.x + her.width / 2 - size.width / 2
  const far = (one: Rect) => Math.hypot(Math.max(one.x - hand.x, 0, hand.x - one.x - one.width), Math.max(one.y - hand.y, 0, hand.y - one.y - one.height))
  // (whoever leans on her may be the higher of them)
  const top = Math.min(her.y, ...others.filter(one => one.x < her.x + her.width * 0.8 && her.x + her.width * 0.2 < one.x + one.width && one.y + one.height > foot - her.height * 0.3).map(one => one.y))
  const beside = [her.x + her.width, her.x - size.width], places = [...beside.map(x => at(x, foot - size.height)), at(middle, her.y - size.height), at(middle, top - size.height), at(middle, foot), ...beside.map(x => at(x, low)), here]
  return leastHiding(places.map(one => ({ at: one, cost: far(one) / 900 })), her, others).at
}

// ---------------------------------------------------------------- the building

/** The engine's record of a building: every floor so far, how many each maker laid, and which place comes next. */
export type Desk = { tower: { who: string; i: number }[]; n: Record<string, number>; site: number }
const MAKERS = ['you', 'claude', 'gpt', 'gemini', 'claude+gpt', 'claude+gemini', 'gpt+gemini', 'claude+gpt+gemini']
export const newDesk = (flow = ''): Desk => ({ tower: [{ who: 'you', i: 0 }], n: Object.fromEntries(MAKERS.map(who => [who, mixOf(flow)(who)])), site: 0 })
export function raise(desk: Desk, who: string): Desk {
  const n = desk.n[who] ?? 0
  return {
    tower: [...desk.tower, { who, i: artNo(who, n) }].slice(-40),
    n: { ...desk.n, [who]: n + 1 },
    site: who === 'you' ? desk.site : desk.site + 1,
  }
}

export const deskOf = (floors: readonly Pick<Floor, 'who'>[], flow = ''): Desk => floors.reduce((desk, floor) => raise(desk, floor.who), newDesk(flow))
