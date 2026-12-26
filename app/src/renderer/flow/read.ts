// Where a page has something to read or to press. The figures on the desktop stand in front of the
// app's window: they keep off these places, off the first of them before all others (pets/desk.ts).
import type { Papers } from '../../pets/share'
import type { Flow } from './controller'

export type Spot = Papers[number]
/** Where it is on the page, or nothing while it is not there. */
export function spotOf(el: Element | null | undefined): Spot | null {
  const at = el?.getBoundingClientRect()
  return at && at.width > 0 && at.height > 0 ? [at.left, at.top, at.right, at.bottom].map(Math.round) as Spot : null
}
/** One place around all of them, cut off where `within` ends. */
export function around(all: readonly (Spot | null)[], within: Spot | null = null): Spot | null {
  const own = all.filter(one => one !== null)
  if (!own.length) return null
  const [l, t, r, b] = [Math.min(...own.map(one => one[0])), Math.min(...own.map(one => one[1])), Math.max(...own.map(one => one[2])), Math.max(...own.map(one => one[3]))]
  const at: Spot = within ? [Math.max(l, within[0]), Math.max(t, within[1]), Math.min(r, within[2]), Math.min(b, within[3])] : [l, t, r, b]
  return at[2] > at[0] && at[3] > at[1] ? at : null
}

/** For a look without a building to stand on: looked at now and then, and told only when it is not what it was. */
export class Read {
  private told = ''
  private next = 0
  constructor(private readonly flow: Flow, private readonly find: () => (Spot | null)[]) {}
  tell(now = performance.now()) {
    if (now < this.next) return
    this.next = now + 400
    const papers = this.find().filter(one => one !== null)
    const text = JSON.stringify(papers)
    if (text === this.told) return
    this.told = text
    void this.flow.api.roof(null, papers).catch(() => undefined)
  }
  end() { void this.flow.api.roof(null, null).catch(() => undefined) }
}
