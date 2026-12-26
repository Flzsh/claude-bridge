// What is pointed at, held and switched on, each going smoothly from 0 to 1 and back.
import type { Feel, Item, Point } from './world'

/** What is pointed at, for the three to try out; its time counts anew whenever it is something else. */
export class Trial {
  id: string | null = null
  ms = 1e9
  /** True when it has just become something else. */
  look(feel: Feel, items: Item[]): boolean {
    let id: string | null = null
    let best = 0.35
    if (!feel.still) for (const item of items) {
      const o = item.kind === 'size' || item.kind === 'turn' || (item.kind === 'do' && item.off) ? 0 : feel.over(item.id)
      if (o > best) { best = o; id = item.id }
    }
    this.ms += feel.dt
    if (id === this.id) return false
    this.id = id
    this.ms = 0
    return true
  }
}

export class Touch {
  over: string | null = null
  down: string | null = null
  focus: string | null = null
  pointer: Point | null = null
  private readonly at = new Map<string, number>()
  private readonly goal = new Map<string, number>()
  private readonly pressed = new Map<string, number>()
  private readonly from = performance.now()
  private last = 0
  private left: number | null = null

  /** A value that runs to its goal in about `ms`; the first one is simply there. */
  run(key: string, to: number, ms: number, dt: number): number {
    const now = this.at.get(key) ?? to
    const next = now + (to - now) * (1 - Math.exp((-dt * 3) / ms))
    const value = Math.abs(to - next) < 0.002 ? to : next
    this.at.set(key, value)
    this.goal.set(key, to)
    return value
  }
  press(id: string) {
    this.pressed.set(id, performance.now())
  }
  leave() {
    this.left ??= performance.now()
  }
  get gone(): boolean {
    return this.left !== null
  }
  /** Something still runs to its goal. */
  get busy(): boolean {
    for (const [key, to] of this.goal) if (this.at.get(key) !== to) return true
    return false
  }
  feel(now: number, still: boolean, on: (id: string) => boolean): Feel {
    const dt = Math.min(50, Math.max(0, now - (this.last || now)))
    this.last = now
    const soft = (kind: string, id: string, to: boolean, up: number, back: number) => (still ? Number(to) : this.run(`${kind} ${id}`, Number(to), to ? up : back, dt))
    return {
      t: Math.max(0, now - this.from),
      dt,
      out: this.left === null ? null : now - this.left,
      over: id => soft('over', id, this.over === id && !this.gone, 110, 190),
      down: id => soft('down', id, this.down === id && !this.gone, 50, 160),
      on: id => soft('on', id, on(id), 260, 260),
      since: id => now - (this.pressed.get(id) ?? -1e9),
      focus: this.focus,
      pointer: this.pointer,
      still,
    }
  }
}
