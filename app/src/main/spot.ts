// Where Bridge's window opens: as it was left, or in the middle of the screen; always whole on it.
export type Box = { x: number; y: number; width: number; height: number }

const USUAL = { width: 1180, height: 780 }
export const LEAST = { width: 860, height: 560 }

const whole = (box: unknown): box is Box => typeof box === 'object' && box !== null && ['x', 'y', 'width', 'height'].every(key => Number.isFinite((box as Record<string, unknown>)[key]))

/** `areas`: what is free on each screen, the main one first. A spot on a screen that is gone does not count. */
export function spotOf(left: unknown, areas: readonly Box[]): Box {
  const main = areas[0] ?? { x: 0, y: 0, ...USUAL }
  if (whole(left)) {
    // enough of its upper edge must be on a screen to take hold of it
    const seen = (a: Box) => Math.min(left.x + left.width, a.x + a.width) - Math.max(left.x, a.x) >= 160 && left.y >= a.y - 8 && left.y < a.y + a.height - 40
    const area = areas.find(seen)
    if (area) {
      const width = Math.round(Math.min(area.width, Math.max(LEAST.width, left.width)))
      const height = Math.round(Math.min(area.height, Math.max(LEAST.height, left.height)))
      return { x: Math.round(Math.min(area.x + area.width - width, Math.max(area.x, left.x))), y: Math.round(Math.min(area.y + area.height - height, Math.max(area.y, left.y))), width, height }
    }
  }
  // on a small screen a little of the desktop stays free round it, for whoever stands there
  const width = Math.min(USUAL.width, main.width - 24), height = Math.min(USUAL.height, main.height - 24)
  return { x: Math.round(main.x + (main.width - width) / 2), y: Math.round(main.y + (main.height - height) / 2), width, height }
}

/** Where the companion bar goes: its lower right corner where that was left, whole on the screen nearest to it; the first time in the corner of the main one. */
export function barOf(left: { x: number; y: number } | null, { width, height }: { width: number; height: number }, areas: readonly Box[]): Box {
  let area = areas[0] ?? { x: 0, y: 0, ...USUAL }
  if (!left) return { x: area.x + area.width - 16 - width, y: area.y + area.height - 12 - height, width, height }
  const x = left.x - width / 2, y = left.y - height / 2
  const away = (a: Box) => Math.hypot(Math.max(a.x - x, 0, x - a.x - a.width), Math.max(a.y - y, 0, y - a.y - a.height))
  for (const one of areas) if (away(one) < away(area)) area = one
  const right = Math.min(Math.max(left.x, area.x + width), area.x + area.width)
  const bottom = Math.min(Math.max(left.y, area.y + height), area.y + area.height)
  return { x: right - width, y: bottom - height, width, height }
}
