// One leap over the screen: from the desktop onto the building in the app's window, or down from it. Pixels, y down; time in twentieths of a second.

export type Spot = { x: number; y: number }
export type Leap = {
  /** GPT: she rises on her wings and glides. The two others are in the air as long as gravity leaves them there. */
  flies: boolean
  from: Spot
  /** How large she is where she comes from and where she goes (pixels to a unit of her drawing). */
  u: [number, number]
  /** How long she is in the air, and what pulls her down. */
  T: number
  g: number
}

/** The same gravity as for everything else, in units of her own drawing. */
export const GRAV = 11
/** Nobody hangs in the air for longer than this. */
const LONG = 28
/** So fast she goes sideways at most, in her units. */
const FAST = 150
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
const soft = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** So far to the side one leap can take her. */
export const reachOf = (from: number, to: number) => (FAST * (from + to) * LONG) / 2

/** And one short bound along the floor, to come near enough. */
export const boundOf = (u: number) => FAST * u * 15

export function planLeap(flies: boolean, from: Spot, to: Spot, u: [number, number]): Leap {
  const size = (u[0] + u[1]) / 2
  const far = Math.abs(to.x - from.x)
  if (flies) return { flies, from, u, g: 0, T: clamp(Math.hypot(far, to.y - from.y) / (95 * size), 17, LONG) }
  // a little higher than the higher of the two places, and down on it from above
  let g = GRAV * size
  const top = Math.min(from.y, to.y) - (to.y < from.y ? 90 : 60) * size
  const time = Math.sqrt((2 * (from.y - top)) / g) + Math.sqrt((2 * (to.y - top)) / g)
  // the small ones have further to go for their size: what falls does not fall any slower for being small
  if (time > LONG) g *= (time / LONG) ** 2
  return { flies, from, u, g, T: clamp(Math.max(Math.min(time, LONG), far / (FAST * size)), 8, LONG) }
}

/** Where she is after so long, and how large, if that is where she is going. */
export function onWay(leap: Leap, to: Spot, t: number): Spot & { u: number } {
  const { from, T, g } = leap
  const s = clamp(t / T, 0, 1)
  const u = leap.u[0] + (leap.u[1] - leap.u[0]) * soft(0.08, 0.92, s)
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (!leap.flies) return { x: from.x + dx * s, y: from.y + dy * s - (g * T * T * s * (1 - s)) / 2, u }
  const size = (leap.u[0] + leap.u[1]) / 2
  // up: over the edge with strong strokes, then she lets herself down on it. Down: off the edge with one stroke, and a long glide
  const up = dy < 0
  const over = Math.sin(Math.PI * clamp(up ? (s - 0.2) / 0.8 : s / 0.7, 0, 1)) ** 2 * (up ? 95 : 55) * size
  return { x: from.x + dx * soft(0.02, 0.98, s), y: from.y + dy * (up ? soft(0, 0.74, s) : soft(0.08, 1, s)) - over, u }
}

/** Would two of them fly through each other? `lead`: so much earlier the other one leaps, or has leapt already. */
export function meets(a: Leap, toA: Spot, b: Leap, toB: Spot, lead: number): boolean {
  for (let t = 0; t <= a.T; t++) {
    const p = onWay(a, toA, t)
    const q = onWay(b, toB, t + lead)
    if (Math.abs(p.x - q.x) < 205 * (p.u + q.u) && Math.abs(p.y - q.y) < 330 * (p.u + q.u)) return true
  }
  return false
}
