// Where the figures stand on the desktop: pure geometry and choreography,
// shared by the main process (their windows) and the figure's own window.
// Units: a figure is about 600 units tall; `u` is how many screen pixels
// (DIP) one unit takes. `foot` is the point on the screen between her feet.

import type { Floor, Girl } from '../../../core/cast'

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
export const ROW: Record<number, number[]> = { 1: [0], 2: [-214, 214], 3: [-402, 0, 402] }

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
  const half = ((ROW[n] ?? ROW[1]!).at(-1)! + 330) * u
  if (area.width <= half * 2) return area.x + area.width / 2
  return Math.min(area.x + area.width - half, Math.max(area.x + half, x))
}

export type Block = { x: number; half: number }
/** The free place nearest to `x` for someone `half` wide to each side, inside the screen and off everything in `blocks`. */
export function nearest(x: number, half: number, blocks: readonly Block[], area: Rect): number {
  const low = area.x + half
  const high = Math.max(low, area.x + area.width - half)
  const inside = Math.min(high, Math.max(low, x))
  const ok = (at: number) => at >= low && at <= high && blocks.every(one => Math.abs(one.x - at) >= one.half + half - 1)
  if (ok(inside)) return inside
  const places = blocks.flatMap(one => [one.x - one.half - half, one.x + one.half + half]).concat(low, high).filter(ok)
  return places.length ? places.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)) : inside
}

// ---------------------------------------------------------------- the building

/** The engine's record of a building: every floor so far, how many each maker laid, and which place comes next. */
export type Desk = { tower: { who: string; i: number }[]; n: Record<string, number>; site: number }
export const newDesk = (): Desk => ({ tower: [{ who: 'you', i: 0 }], n: { you: 1 }, site: 0 })
/** How many pictures of a floor each maker has: five alone, three together. */
export const picturesOf = (who: string) => (who.includes('+') ? 3 : 5)

export function raise(desk: Desk, who: string): Desk {
  const n = desk.n[who] ?? 0
  return {
    tower: [...desk.tower, { who, i: n % picturesOf(who) }].slice(-40),
    n: { ...desk.n, [who]: n + 1 },
    site: who === 'you' ? desk.site : desk.site + 1,
  }
}

export const deskOf = (floors: readonly Pick<Floor, 'who'>[]): Desk => floors.reduce((desk, floor) => raise(desk, floor.who), newDesk())
