// The card over her head. What it says and what its buttons do is the same for all three;
// the drawing is her own (worlds/). It is carried along with her and follows like something with a weight.
import type { Girl } from '../../../core/cast'
import { WORLDS } from './worlds/index'
import { Touch } from './worlds/feel'
import { GONE, type Card, type CardArt, type CardFeel, type Pen2D } from './worlds/world'

const still = matchMedia('(prefers-reduced-motion: reduce)')
/** The fonts are in the app's folder; asked for early, they are there before the first card. */
export const fonts = () => Promise.all([...new Set(Object.values(WORLDS).flatMap(world => world.fonts))].map(font => document.fonts.load(font).catch(() => [])))

/** How it is drawn: a file goes by its own name, and a bare hour says what it is the end of. */
const drawn = (card: Card): Card => ({
  ...card,
  text: card.text.replace(/(?:[\w.@~-]+[\\/])+([\w.@-]+\.\w+)/g, '$1'),
  rows: card.rows.map(row => ({ ...row, note: /^(?:[A-Z][a-z]{2} )?\d\d:\d\d$/.test(row.note) ? `until ${row.note}` : row.note })),
})

export class CardView {
  readonly node = document.createElement('div')
  private readonly canvas = document.createElement('canvas')
  private readonly g: Pen2D
  private readonly art: CardArt
  private readonly touch = new Touch()
  private plan!: ReturnType<CardArt['plan']>
  private words = ''
  private buttons = ''
  private due = 0
  private last = performance.now()
  private at: { x: number; y: number; vx: number; vy: number } | null = null
  private goal = { x: 0, y: 0 }
  private her = 0
  private side: -1 | 0 | 1 = 0
  private scale = 1

  constructor(readonly who: Girl, private card: Card, private readonly press: (id: string) => void) {
    this.node.className = `card ${who}`
    this.canvas.setAttribute('role', 'img')
    this.node.append(this.canvas)
    this.g = this.canvas.getContext('2d')!
    this.art = WORLDS[who].card()
    this.change(card)
  }
  get w() { return this.plan.w }
  get h() { return this.plan.h }
  get gap() { return this.plan.gap ?? 12 }
  get gone() { return this.touch.gone }

  /** The screen it was cut for. */
  private ratio = 0
  /** Says something else, or the same with new readings. */
  change(card: Card) {
    const words = JSON.stringify(card)
    if (words === this.words) return
    this.words = words
    this.card = card
    const { g, canvas } = this
    this.plan = this.art.plan(g, drawn(card))
    const k = (this.ratio = devicePixelRatio)
    canvas.width = Math.ceil(this.plan.w * k)
    canvas.height = Math.ceil(this.plan.h * k)
    canvas.style.width = `${canvas.width / k}px`
    canvas.style.height = `${canvas.height / k}px`
    canvas.setAttribute('aria-label', [card.name, card.text, card.detail, card.time, card.none, ...card.rows.map(row => [row.name, row.used === null ? '' : `${Math.round(row.used)}%`, row.note].filter(Boolean).join(' '))].filter(Boolean).join('. '))
    const buttons = JSON.stringify([card.words, this.plan.spots])
    if (buttons !== this.buttons) {
      this.buttons = buttons
      for (const old of this.node.querySelectorAll('button')) old.remove()
      for (const word of card.words) this.node.append(this.button(word.id, word.name))
    }
    this.due = 0
  }
  private button(id: string, name: string) {
    const node = document.createElement('button')
    const [x, y, w, h] = this.plan.spots[id] ?? [0, 0, 0, 0]
    node.setAttribute('aria-label', name)
    Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
    const wake = (what: () => void) => () => { what(); this.due = 0 }
    node.addEventListener('pointerenter', wake(() => (this.touch.over = id)))
    node.addEventListener('pointerleave', wake(() => { if (this.touch.over === id) this.touch.over = null; this.touch.down = null }))
    node.addEventListener('pointerdown', wake(() => (this.touch.down = id)))
    node.addEventListener('pointerup', wake(() => (this.touch.down = null)))
    node.addEventListener('focus', wake(() => (this.touch.focus = node.matches(':focus-visible') ? id : null)))
    node.addEventListener('blur', wake(() => (this.touch.focus = null)))
    node.addEventListener('click', () => {
      if (this.gone) return
      this.touch.press(id)
      this.due = 0
      // read first, answer then: only an answer uses the card up
      if (id !== 'read') for (const one of this.node.querySelectorAll('button')) one.disabled = true
      this.press(id)
    })
    return node
  }

  /** Where it should be, whom it belongs to there, on which side of her that is, and how large. */
  to(x: number, y: number, side: -1 | 0 | 1, her: number, scale = 1) {
    this.goal = { x, y }
    this.side = side
    this.her = her / scale
    this.scale = scale
    this.at ??= { x, y, vx: 0, vy: 0 }
  }
  leave() {
    if (this.gone) return
    this.touch.leave()
    this.due = 0
    for (const one of this.node.querySelectorAll('button')) one.disabled = true
    if (still.matches) this.node.remove()
    else setTimeout(() => this.node.remove(), GONE)
  }

  /** Moves it along and draws it when it is time to; gives back when it wants to be asked again. */
  tick(now: number): number {
    // on a screen with another scale it is cut anew
    if (this.ratio !== devicePixelRatio) {
      this.words = ''
      this.change(this.card)
    }
    const { at, goal } = this
    if (!at) return now + 16
    const dt = Math.min(60, now - this.last)
    this.last = now
    // it follows her as if on a spring that does not swing over
    const lag = this.plan.lag ?? 0.12, pull = 4 / lag ** 2, drag = 4 / lag
    if (still.matches || Math.hypot(goal.x - at.x, goal.y - at.y) > 900) Object.assign(at, goal, { vx: 0, vy: 0 })
    else for (let left = dt; left > 0; left -= 4) {
      const s = Math.min(4, left) / 1000
      at.vx += ((goal.x - at.x) * pull - at.vx * drag) * s
      at.vy += ((goal.y - at.y) * pull - at.vy * drag) * s
      at.x += at.vx * s
      at.y += at.vy * s
    }
    const moving = Math.hypot(at.vx, at.vy) > 1 || Math.hypot(goal.x - at.x, goal.y - at.y) > 0.4
    const k = devicePixelRatio
    this.node.style.transform = `translate(${Math.round(at.x * k) / k}px,${Math.round(at.y * k) / k}px) scale(${this.scale})`
    if (now < this.due - 2) return moving ? now + 12 : this.due
    const { g, canvas, touch, card } = this
    const base = touch.feel(now, still.matches, () => false)
    const feel: CardFeel = { ...base, her: this.her, side: this.side, move: [at.vx, at.vy], used: name => { const to = card.rows.find(row => row.name === name)?.used ?? 0; return base.still ? to : touch.run(`used ${name}`, to, 700, base.dt) } }
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.setTransform(k, 0, 0, k, 0, 0)
    const rate = Math.max(this.art.draw(g, feel), moving ? 60 : 0, touch.busy && !base.still ? 60 : 0)
    this.due = rate ? now + 1000 / rate : Infinity
    return this.due
  }
}
