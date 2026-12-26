// Claude's card: the book she carries, opened over her head. On the left page what she is up to,
// on the right a pressed fern with a frond for each reading. A question comes as a letter with a
// seal, a break as a cup of tea.
import { blend, clamp, cos, deckle, dice, even, floor, Leaves, max, min, mix, path, Pen, PI, rise, round, say, scaleOf, sheet, short, sin, smooth, Swing, TAU, turnOver, Way, wide, wrap, type Sheet } from './ink'
import type { Box, Card, CardArt, CardFeel, Pen2D, Row } from './world'

export const INK = '#42200f'
export const SOFT = '#8a6246'
export const RUST = '#b9502a'
export const RED = '#a5321c'
/** Her books are set in Literata; Chinese in the face of printed books. */
export const SERIF = 'Literata, "Songti SC", "Noto Serif SC", SimSun, Georgia, serif'
const LEATHER = '#4d2a22'
const GILT = '#e0ad5c'

/** Old laid paper: fibres, a little foxing, darker where it has been handled. */
export function paper(g: Pen2D, p: Path2D, x: number, y: number, w: number, h: number, seed = 7) {
  const R = dice(seed)
  g.save()
  g.clip(p)
  const f = g.createLinearGradient(x, y, x + w * 0.35, y + h)
  f.addColorStop(0, '#fdf3dc')
  f.addColorStop(1, '#f3e2bf')
  g.fillStyle = f
  g.fillRect(x - 9, y - 9, w + 18, h + 18)
  g.strokeStyle = 'rgba(140,96,44,.055)'
  g.lineWidth = 0.6
  g.beginPath()
  for (let i = 1.5; i < h + 6; i += 2.6) { g.moveTo(x - 4, y + i); g.lineTo(x + w + 4, y + i + 0.5) }
  g.stroke()
  for (let i = 0; i < 70; i++) {
    const a = x + R(0, w), b = y + R(0, h), l = R(2, 7), q = R(0, TAU)
    g.strokeStyle = `rgba(120,78,34,${R(0.05, 0.15)})`
    g.lineWidth = R(0.3, 0.6)
    g.beginPath()
    g.moveTo(a, b)
    g.quadraticCurveTo(a + cos(q) * l, b + sin(q) * l, a + cos(q + 0.7) * l * 1.6, b + sin(q + 0.7) * l * 1.6)
    g.stroke()
  }
  for (let i = 0; i < 7; i++) {
    const a = x + (R() < 0.5 ? R(0, w * 0.18) : R(w * 0.8, w)), b = y + R(0, h), r = R(1.4, 5), q = g.createRadialGradient(a, b, 0, a, b, r)
    q.addColorStop(0, 'rgba(158,98,40,.16)')
    q.addColorStop(1, 'rgba(158,98,40,0)')
    g.fillStyle = q
    g.fillRect(a - r, b - r, 2 * r, 2 * r)
  }
  g.strokeStyle = 'rgba(150,92,36,.09)'
  g.lineWidth = 11
  g.stroke(p)
  g.lineWidth = 5
  g.stroke(p)
  g.restore()
}

// ------------------------------------------------------------------------------- the pressed fern
const GREEN = ['#93ad63', '#5d7c3c', '#2f3f1a'] as const
const DRY = ['#dba552', '#a8562c', '#5f2a10'] as const
/** One small leaf of a frond, a little toothed. */
const leaflet = (l: number, w: number) => path(p => {
  const n = 7, half = (s: number, i: number): [number, number] => { const t = i / n; return [l * t, s * w * sin(PI * t ** 0.72) * (i % 2 ? 1.08 : 0.86) + 0.1 * l * t * t] }
  p.moveTo(0, 0)
  for (let i = 1; i <= n; i++) p.lineTo(...half(-1, i))
  for (let i = n - 1; i > 0; i--) p.lineTo(...half(1, i))
  p.closePath()
})
type Growth = { dry?: number; seed?: number; wind?: number; pencil?: boolean }
/** A frond that has grown `v` of its way, still rolled up at the tip while there is room to grow. */
function frond(P: Pen, way: Way, v: number, { dry = 0, seed = 3, wind = 0, pencil = false }: Growth = {}) {
  const g = P.g, R = dice(seed), L = way.length, grown = L * v
  const col = GREEN.map((c, i) => blend(c, DRY[i]!, dry))
  const at = (s: number): [number, number, number] => { const [x, y, a] = way.at(s / L), sway = wind * (s / L) ** 2; return [x - sin(a) * sway, y + cos(a) * sway, a] }
  if (!pencil) {
    // the way it still has to go
    g.save()
    g.fillStyle = 'rgba(138,98,70,.62)'
    for (let s = grown + 9; s < L - 1; s += 4.4) { const [x, y] = at(s); g.beginPath(); g.arc(x, y, 0.62, 0, TAU); g.fill() }
    g.restore()
  }
  // it stands on a bare stem; the leaves begin where there is room for them
  const step = 3.4, n = floor(grown / step), bare = min(L * 0.2, grown * 0.34)
  for (const side of [-1, 1]) for (let i = 1; i <= n; i++) {
    const s = min(grown, (i - (side > 0 ? 0.5 : 0)) * step), young = clamp((grown - s + 2) / 26, 0.12, 1), old = clamp((s - bare) / 18), l = 10.2 * young * old ** 0.7 * (1 - 0.42 * (s / L)) * R(0.93, 1.07)
    if (l < 1) continue
    const [x, y, a] = at(s)
    P.at(x, y, a + side * (1.2 - 0.4 * (s / max(grown, 30)) + R(-0.06, 0.06)), 1, () => {
      const p = leaflet(l, 1.75 * (0.5 + 0.5 * young))
      if (pencil) return void P.line(p, 0.5, '#7c5f48', 0.5)
      g.fillStyle = blend(col[0]!, col[1]!, side > 0 ? 0.66 : 0.14)
      g.fill(p)
      P.line(p, 0.55, col[2]!, 0.95)
      if (l > 5) P.line(path(q => { q.moveTo(1, 0); q.lineTo(l * 0.82, 0.06 * l) }), 0.4, col[2]!, 0.5)
    })
  }
  // the stem, and the crook its tip is still rolled into
  const pts: [number, number][] = []
  for (let i = 0; i <= 26; i++) { const [x, y] = at((grown * i) / 26); pts.push([x, y]) }
  const curl = v >= 0.995 ? 0 : clamp(grown / 18, 0.5, 1)
  if (curl) {
    const [ex, ey, a] = at(grown), r0 = 4.3 * curl
    for (let i = 1; i <= 36; i++) { const q = (i / 36) * TAU * 1.6, r = r0 * (1 - (i / 36) * 0.88), t = a - PI / 2 + q; pts.push([ex - cos(a - PI / 2) * r0 + cos(t) * r, ey - sin(a - PI / 2) * r0 + sin(t) * r]) }
  }
  if (pencil) return void P.line(path(p => pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)))), 0.7, '#7c5f48', 0.6)
  P.brush(pts, t => mix(2.7, 1.1, t), col[2]!)
  P.brush(pts, t => mix(1.3, 0.45, t), blend(col[0]!, '#ffffff', 0.1))
}
/** What the fronds grow from. */
function root(P: Pen, x: number, y: number, pencil = false) {
  const R = dice(17), c = pencil ? '#7c5f48' : '#5b3318'
  for (let i = 0; i < 8; i++) { const a = 0.35 + (i / 7) * 2.5, l = R(5, 9.5); P.brush([[x, y], [x + cos(a) * l * 0.5 + R(-1, 1), y + sin(a) * l * 0.5], [x + cos(a + 0.2) * l, y + sin(a + 0.2) * l]], t => mix(1.1, 0.3, t), pencil ? 'rgba(124,95,72,.5)' : c) }
  const knot = path(p => { p.moveTo(x - 6, y); p.bezierCurveTo(x - 5, y - 4.6, x + 4, y - 5, x + 6.5, y - 1.2); p.bezierCurveTo(x + 7, y + 2.6, x - 5, y + 4, x - 6, y) })
  if (pencil) P.line(knot, 0.6, c, 0.6)
  else P.lay(knot, '#8a5a34', { d: 1.8, w: 0.9, hi: 0.3 })
}
/** The strip of gummed paper that holds it to the page. */
const strip = (P: Pen, x: number, y: number, rot: number, l = 15) => P.at(x, y, rot, 1, () => {
  const p = path(q => { q.moveTo(-l / 2, -2.3); q.lineTo(l / 2, -2.5); q.lineTo(l / 2 - 0.5, 2.3); q.lineTo(-l / 2 + 0.4, 2.5); q.closePath() })
  P.g.save()
  P.g.shadowColor = 'rgba(70,34,8,.4)'
  P.g.shadowBlur = 1.6
  P.g.shadowOffsetY = 0.8
  P.lay(p, '#f7ebcd', { d: 0, w: 0.45, ink: 'rgba(120,84,44,.6)' })
  P.g.restore()
})

// ----------------------------------------------------------------------------------- the ornaments
/** The first letter of the page, cut in wood. */
function initial(P: Pen, x: number, y: number, s: number, ch: string) {
  const g = P.g, box = path(p => p.rect(x, y, s, s))
  P.lay(box, RUST, { d: 0, w: 1.3, ink: INK })
  g.save()
  g.clip(box)
  const vine = (a: number, b: number, k: number, r: number) => P.at(x + a * s, y + b * s, r, (k * s) / 41, () => {
    P.line(path(p => { p.moveTo(-14, 10); p.bezierCurveTo(-10, -6, 6, -10, 7, 0); p.bezierCurveTo(7, 7, -3, 6, -2, 0) }), 1.5, '#ffdfae', 0.75)
    for (const [u, v, q] of [[-11, 1, -1.9], [-4, -6, -0.7], [4, -7, 0.4]] as const) P.at(u, v, q, 1, () => { g.fillStyle = 'rgba(255,223,174,.75)'; g.beginPath(); g.ellipse(0, -3.4, 1.5, 3.6, 0, 0, TAU); g.fill() })
  })
  vine(0.36, 0.25, 0.72, 0)
  vine(0.7, 0.72, 0.72, PI)
  vine(0.9, 0.2, 0.55, 1.3)
  vine(0.12, 0.82, 0.55, -1.8)
  g.restore()
  P.line(path(p => p.rect(x + 2, y + 2, s - 4, s - 4)), 0.7, '#ffe7c0', 0.8)
  g.save()
  const tall = s * 0.86 * min(1, (s - 5) / wide(g, ch, `700 ${s * 0.86}px ${SERIF}`))
  g.font = `700 ${tall}px ${SERIF}`
  g.textAlign = 'center'
  g.lineJoin = 'round'
  g.strokeStyle = INK
  g.lineWidth = 3
  const by = y + s / 2 + tall * 0.36
  g.strokeText(ch, x + s / 2, by)
  g.fillStyle = '#fff6e2'
  g.fillText(ch, x + s / 2, by)
  g.restore()
}
/** What a printer sets where the text ends early. */
function sprig(P: Pen, x: number, y: number) {
  const g = P.g
  for (const s of [-1, 1]) P.at(x, y, 0, 1, () => {
    g.scale(s, 1)
    P.brush([[5, 0], [13, 3.4], [22, 2.6], [31, -2], [36, -1.2], [35, 1.8]], t => mix(1.7, 0.5, t), RUST)
    for (const [u, v, a, l] of [[13, 3.2, -0.95, 8], [18, 3.2, 0.75, 7], [25, 1.6, -1, 6.5], [30, -1.4, 0.7, 5]] as const) P.at(u, v, a, 1, () => { g.fillStyle = RUST; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -2.7, l, 0); g.quadraticCurveTo(l * 0.5, 2.7, 0, 0); g.fill() })
  })
  P.daisy(x, y, 7.2)
}
/** The gold tassel of her belt, here on the end of the bookmark: beads on a chain, then the threads. */
function tassel(P: Pen, x: number, y: number, a: number, b: number) {
  P.at(x, y, a, 1, () => {
    P.line(path(p => { p.moveTo(0, -4); p.lineTo(0, 8) }), 1.3, '#5a2c0c')
    P.line(path(p => { p.moveTo(0, -4); p.lineTo(0, 8) }), 0.6, '#f0be66')
    for (const [q, r] of [[1.5, 1.5], [4.8, 2.1]] as const) P.metal(path(p => p.arc(0, q, r, 0, TAU)), -r, q - r, r, q + r, { w: 0.8 })
    P.at(0, 8, b, 1, () => {
      const skirt = path(p => { p.moveTo(-1.9, 1.5); p.bezierCurveTo(-2.8, 6, -4, 10, -4.3, 14.6); p.quadraticCurveTo(0, 16.4, 4.3, 14.6); p.bezierCurveTo(4, 10, 2.8, 6, 1.9, 1.5); p.closePath() })
      P.lay(skirt, '#f3cf86', { d: 2, w: 1, hi: 0.5, shade: '#a8642a' })
      for (const q of [-2.4, -0.8, 0.9, 2.5]) P.line(path(p => { p.moveTo(q * 0.5, 3.4); p.quadraticCurveTo(q * 0.8, 8, q * 1.15, 14.4) }), 0.5, '#9a5a24', 0.7)
      P.metal(path(p => p.roundRect(-2.5, -0.6, 5, 3.1, 1)), -2.5, 0, 2.5, 2, { w: 0.8 })
    })
  })
}

// ------------------------------------------------------------------------------------- the book
/** A page, and half of the open book: the page, the leaves under it, the cover round it. */
const PW = 156
const PH = 156
const HW = PW + 10
const HH = PH + 22
/** The page lies this far below the top of its half. */
const T = 6
/** `at`: how far the page lies from the top one of its stack. Its hinge is at x = 0. */
const pageShape = (at = 0) => path(p => {
  const w = PW + at * 1.25, y = T + at * 0.85
  p.moveTo(0, y + 6)
  p.bezierCurveTo(8, y + 1.4, 20, y - 0.2, 34, y + 0.2)
  p.bezierCurveTo(74, y + 1, 112, y + 2.2, w, y + 2.8)
  p.lineTo(w + 0.5, y + PH * 0.4)
  p.lineTo(w, y + PH + 2.2)
  p.bezierCurveTo(112, y + PH + 1.6, 74, y + PH + 0.5, 34, y + PH - 0.3)
  p.bezierCurveTo(20, y + PH - 0.6, 8, y + PH + 1.2, 0, y + PH + 6)
  p.closePath()
})
const coverShape = path(p => {
  p.moveTo(0, 5)
  p.quadraticCurveTo(4, 1.6, 12, 1.6)
  p.lineTo(PW + 3, 3.4)
  p.quadraticCurveTo(PW + 7.4, 3.8, PW + 7.4, 8)
  p.lineTo(PW + 7.4, T + PH + 7)
  p.quadraticCurveTo(PW + 7.2, T + PH + 10.6, PW + 3, T + PH + 10.6)
  p.lineTo(12, T + PH + 8.6)
  p.quadraticCurveTo(4, T + PH + 9, 0, T + PH + 13)
  p.closePath()
})
/** The same thing on the left of the hinge; mirrored as a shape, so that the light still falls from the left. */
const facing = (side: number, p: Path2D) => { if (side > 0) return p; const q = new Path2D(); q.addPath(p, new DOMMatrix([-1, 0, 0, 1, HW, 0])); return q }

function binding(g: Pen2D, side: number) {
  const P = new Pen(g, 'claude'), x = (v: number) => (side > 0 ? v : HW - v)
  P.lay(facing(side, coverShape), LEATHER, { d: 2.6, w: 1.6, hi: 0.3, shade: '#1c0803' })
  // brass on the corners, as far as it shows beside the pages
  for (const top of [true, false]) {
    const cx = x(PW + 6.6), cy = top ? 4.2 : T + PH + 9.8, k = top ? 1 : -1
    P.metal(path(p => { p.moveTo(cx, cy); p.lineTo(cx, cy + k * 15); p.quadraticCurveTo(cx - side * 7, cy + k * 7, cx - side * 15, cy); p.closePath() }), cx - 12, cy, cx + 4, cy + k * 14, { w: 0.9 })
  }
  for (const [at, c] of [[3, '#d9c197'], [2, '#e9d6ae'], [1, '#f1e2be']] as const) P.lay(facing(side, pageShape(at)), c, { d: 0, w: 0.6, ink: 'rgba(96,58,24,.85)' })
}
function page(g: Pen2D, side: number, seed: number) {
  const P = new Pen(g, 'claude'), p = facing(side, pageShape()), x = (v: number) => (side > 0 ? v : HW - v)
  paper(g, p, side > 0 ? 0 : HW - PW, T, PW, PH + 6, seed)
  g.save()
  g.clip(p)
  // it dips into the fold, and catches the light where it is highest
  const f = g.createLinearGradient(x(0), 0, x(74), 0)
  f.addColorStop(0, 'rgba(82,42,14,.6)')
  f.addColorStop(0.1, 'rgba(96,52,18,.30)')
  f.addColorStop(0.26, 'rgba(110,64,24,.07)')
  f.addColorStop(0.32, 'rgba(255,255,246,0)')
  f.addColorStop(0.5, side > 0 ? 'rgba(255,255,246,.34)' : 'rgba(255,255,246,.18)')
  f.addColorStop(1, 'rgba(255,255,246,0)')
  g.fillStyle = f
  g.fillRect(min(x(0), x(74)), 0, 74, HH)
  g.restore()
  P.line(p, 0.9, '#5d3216')
}
/** The cover as it is in her arm: gilt lines, worked corners, the daisy. */
function cover(g: Pen2D) {
  const P = new Pen(g, 'claude'), y0 = 14, y1 = T + PH - 1, x0 = 15, x1 = PW - 3
  P.lay(coverShape, LEATHER, { d: 4, w: 1.7, hi: 0.35, shade: '#1c0803' })
  g.save()
  g.clip(coverShape)
  const f = g.createLinearGradient(0, 0, 11, 0)
  f.addColorStop(0, 'rgba(10,2,0,.5)')
  f.addColorStop(0.7, 'rgba(10,2,0,.05)')
  f.addColorStop(1, 'rgba(10,2,0,.4)')
  g.fillStyle = f
  g.fillRect(0, 0, 11, HH)
  g.restore()
  P.line(path(p => p.rect(x0, y0, x1 - x0, y1 - y0)), 1.3, GILT)
  P.line(path(p => p.rect(x0 + 3.4, y0 + 3.4, x1 - x0 - 6.8, y1 - y0 - 6.8)), 0.7, GILT, 0.8)
  for (const [cx, cy, a] of [[x0, y0, 0], [x1, y0, PI / 2], [x1, y1, PI], [x0, y1, -PI / 2]] as const) P.at(cx, cy, a, 1, () => {
    P.line(path(p => { p.moveTo(5, 25); p.bezierCurveTo(6, 14, 12, 16, 11, 21); p.moveTo(25, 5); p.bezierCurveTo(14, 6, 16, 12, 21, 11); p.moveTo(6, 6); p.bezierCurveTo(12, 6, 16, 10, 13, 13); p.bezierCurveTo(10, 16, 6, 12, 6, 6) }), 1, GILT)
  })
  P.daisy((x0 + x1) / 2, (y0 + y1) / 2 + 1, 27, 0.1)
}

/** From the one root each frond goes its own way: up along the fold, across, along the foot of the page. */
function ways(n: number, i: number, a: [number, number], b: [number, number]): Way {
  const low = n < 2 ? 0.5 : i / (n - 1), rise = a[1] - b[1]
  return new Way(a, [a[0] + mix(-9, 20, low), a[1] - rise * mix(0.5, 0.3, low)], [mix(a[0] + 4, b[0] - 26, low), b[1] + mix(9, 1, low)], b)
}

const LX = HW - PW + 13
const RX = HW - 18
/** Where the numbers of the plate stand. */
const NX = 76

/** Room over the book: on its way round the cover comes nearer and looks larger. */
const UP = 18
/** And beside it, for when it leans. */
const SIDE = 24

class Book implements CardArt {
  private readonly kept = new Leaves()
  private card!: Card
  private lines: { s: string; x: number; y: number }[] = []
  private foot = ''
  private first = ''
  private caps = ''
  private key = ''
  private words = ''
  private plate!: Sheet
  /** The leaf that is turned over now: what was on it, and since when. */
  private over: { left: Sheet; right: Sheet; at: number | null } | null = null
  private left: Sheet | null = null
  private now = 0
  private readonly lean = new Swing(0, 95, 7)
  private readonly chain = new Swing(0, 60, 2.6)
  private readonly thread = new Swing(0, 95, 3.4)
  private speed = 0

  plan(g: Pen2D, card: Card) {
    const words = JSON.stringify([card.name, card.text])
    // something new to do is a new page
    if (this.words && words !== this.words && this.left && this.plate && !this.over && this.now > 420) this.over = { left: this.left, right: Object.assign(document.createElement('canvas'), { width: this.plate.width, height: this.plate.height }), at: null }, this.over.right.getContext('2d')!.drawImage(this.plate, 0, 0)
    this.words = words
    this.card = card
    this.lay(g)
    this.key = JSON.stringify([card.name, card.text, card.detail, card.time])
    return { w: 2 * (HW + SIDE), h: UP + HH + 26, gap: -24, lag: 0.035, spots: {} }
  }
  /** Sets the left page: the initial, the first word in capitals, the rest beside and under it. */
  private lay(g: Pen2D) {
    const { card } = this, w = RX - LX, side = w - 40, text = card.text.trim()
    // (a word on A or I would read as two beside its initial: "A sleep")
    const plain = /^[ai][\p{L}'’]/iu.test(text), x0 = plain ? LX : LX + 40
    this.first = plain ? '' : /^./u.exec(text)?.[0] ?? ''
    let rest = text.slice(this.first.length), cw = 0
    this.caps = /^[\p{Script=Latin}'’]+/u.exec(rest)?.[0].toUpperCase() ?? ''
    if (this.caps) cw = wide(g, this.caps, CAPS) + this.caps.length * 0.6 + 4
    if (cw > side) this.caps = ''
    if (this.caps) rest = rest.slice(this.caps.length)
    else cw = 0
    this.foot = card.detail ? short(g, card.detail, NOTE, w) : ''
    this.lines = wrap(g, rest, BODY, [side + LX + 40 - x0 - cw, plain ? w : side, w], this.foot ? 5 : 6).map((s, i) => ({ s: s.trimStart(), x: i === 0 ? x0 + cw : i === 1 ? x0 : LX, y: T + 42 + i * 17 + (i > 1 && !plain ? 3 : 0) }))
  }

  draw(g: Pen2D, feel: CardFeel) {
    this.now = feel.t
    // where nothing is to move, a new page is there at once
    if (feel.still) this.over = null
    const { still, dt } = feel, cx = HW + SIDE, foot = T + PH + 13
    // it stands on her head: what she does with it, it answers with its weight
    const push = still ? 0 : clamp((feel.move[0] - this.speed) / max(dt, 8), -6, 6)
    this.speed = feel.move[0]
    const lean = still ? 0 : this.lean.step(clamp(-feel.move[0] / 5200, -0.09, 0.09), dt, -push * 0.42) + (feel.side ? sin(feel.t / 900) * 0.012 : 0)
    const hang = still ? 0 : clamp(this.chain.step(clamp(feel.move[0] / 1100, -0.7, 0.7), dt, push * 4), -0.9, 0.9) - lean
    const end = still ? 0 : clamp(this.thread.step(this.chain.x * 0.45, dt, push * 3), -0.8, 0.8)
    const shut = feel.out === null ? 0 : smooth(feel.out / 190), open = still ? 1 : smooth((feel.t - 66) / 264) * (1 - shut)
    const drop = feel.out === null ? (still ? 0 : (1 - rise(feel.t / 170)) * 18) : clamp((feel.out - 150) / 110) ** 2 * 16
    g.save()
    g.globalAlpha = still ? 1 : min(clamp(feel.t / 60), feel.out === null ? 1 : 1 - clamp((feel.out - 188) / 60))
    const pivot = feel.side ? cx : clamp(feel.her, cx - 90, cx + 90)
    g.translate(pivot, foot)
    g.rotate(lean)
    g.translate(-pivot, UP - foot + drop + (feel.side && !still ? sin(feel.t / 620) * 1.6 : 0))
    // closed, its middle is where the fold will be
    const x = cx - (1 - open) * (PW / 2 + 2)
    const right = this.half(g, 1), left = this.half(g, -1)
    this.shadow(g, x, foot, open)
    this.right(g, feel, right)
    if (open > 0) g.drawImage(this.plate, x, 0, HW, HH)
    tassel(new Pen(g, 'claude'), x + 1.5, foot - 3, hang, end)
    const turning = this.over && open === 1 ? this.over : null
    if (turning) turning.at ??= feel.t
    const t = turning ? clamp((feel.t - turning.at!) / 430) : 1
    if (open < 1) this.over = null
    if (open >= 1) {
      g.drawImage(turning && t < 1 ? turning.left : left, x - HW, 0, HW, HH)
      if (turning && t < 1) {
        const page = this.leafBack(g)
        turnOver(g, { front: turning.right, back: page, x, y: 0, w: HW, h: HH, turn: smooth(t) * PI, bend: sin(t * PI) * 0.95, dark: 0.34 })
      }
      if (t >= 1 && turning) this.over = null
    } else turnOver(g, { front: this.kept.take(g, 'cover', HW, HH, cover), back: left, x, y: 0, w: HW, h: HH, turn: open * PI, dark: 0.42 })
    this.fold(g, x, open)
    g.restore()
    this.left = left
    if (still) return 0
    // the plant grows, a leaf turns, the tassel swings; then there is only a breath of air
    return feel.t < 1500 || feel.out !== null || this.over || !this.lean.rest || abs(hang) > 0.02 ? 60 : 24
  }
  /** Half of the open book without what moves on it. */
  private half(g: Pen2D, side: 1 | -1): Sheet {
    return side > 0
      ? this.kept.take(g, 'right', HW, HH, q => { binding(q, 1); page(q, 1, 23) })
      : this.kept.take(g, `left ${this.key}`, HW, HH, q => { binding(q, -1); page(q, -1, 7); this.text(q) })
  }
  /** The leaf alone, without the binding: what the turning page has on its back. */
  private leafBack(g: Pen2D): Sheet {
    return this.kept.take(g, `leaf ${this.key}`, HW, HH, q => { page(q, -1, 7); this.text(q) })
  }
  private shadow(g: Pen2D, x: number, foot: number, open: number) {
    const w = mix(PW * 0.5, PW * 0.86, open), q = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, 'rgba(46,18,4,.42)')
    q.addColorStop(1, 'rgba(46,18,4,0)')
    g.save()
    g.translate(x + (1 - open) * PW * 0.5, foot - 2)
    g.scale(w, 8)
    g.fillStyle = q
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()
    g.restore()
  }
  private fold(g: Pen2D, x: number, open: number) {
    const q = g.createLinearGradient(x - 5, 0, x + 5, 0)
    q.addColorStop(0, 'rgba(58,24,6,0)')
    q.addColorStop(0.5, `rgba(58,24,6,${0.62 * clamp(open * 2 - 1)})`)
    q.addColorStop(1, 'rgba(58,24,6,0)')
    g.fillStyle = q
    g.fillRect(x - 5, T + 5, 10, PH + 1)
  }
  private text(g: Pen2D) {
    const P = new Pen(g, 'claude'), { card } = this
    say(g, card.name, LX, T + 16.5, `italic 500 12.5px ${SERIF}`, RUST)
    if (card.time) say(g, card.time, RX, T + 16.5, `italic 500 11.5px ${SERIF}`, SOFT, { a: 'right' })
    P.line(path(p => { p.moveTo(LX, T + 21.4); p.lineTo(RX, T + 21.8) }), 0.9, INK, 0.75)
    P.line(path(p => { p.moveTo(LX, T + 23.5); p.lineTo(RX, T + 23.9) }), 0.45, INK, 0.7)
    if (this.first) initial(P, LX, T + 30, 35, this.first.toUpperCase())
    if (this.caps) say(g, this.caps, this.first ? LX + 40 : LX, T + 42, CAPS, INK, { ls: 0.6 })
    for (const l of this.lines) say(g, l.s, l.x, l.y, BODY, INK)
    const last = max(this.lines.at(-1)?.y ?? 0, T + 65), end = this.foot ? T + PH - 23 : T + PH - 6
    if (end - last > 34) sprig(P, (LX + RX) / 2, (last + end) / 2 + 2)
    if (this.foot) {
      P.line(path(p => { p.moveTo(LX, T + PH - 21); p.lineTo(LX + 34, T + PH - 21) }), 0.6, INK, 0.7)
      say(g, this.foot, LX, T + PH - 9.5, NOTE, SOFT)
    }
  }
  /** The plate: one plant, a frond for each reading, its label where the frond is going. */
  private right(g: Pen2D, feel: CardFeel, base: Sheet) {
    const k = scaleOf(g), w = Math.ceil(HW * k), h = Math.ceil(HH * k)
    if (!this.plate || this.plate.width !== w || this.plate.height !== h) this.plate = sheet(HW, HH, k)
    const q = this.plate.getContext('2d')!, P = new Pen(q, 'claude'), { rows } = this.card
    q.setTransform(1, 0, 0, 1, 0, 0)
    q.clearRect(0, 0, w, h)
    q.drawImage(base, 0, 0, w, h)
    q.setTransform(k, 0, 0, k, 0, 0)
    if (!rows.length) return this.sketch(P)
    const x0 = 24, y0 = T + PH - 15, pitch = rows.length > 2 ? 45 : 58, first = T + 8 + (PH - 16 - 39 - pitch * (rows.length - 1)) / 2
    rows.forEach((row, i) => {
      const y = first + i * pitch, to: [number, number] = [NX - 5, y + 9]
      if (row.used !== null) {
        const v = clamp(feel.used(row.name) / 100), grow = feel.still ? 1 : rise((feel.t - 170 - i * 80) / 800)
        const way = ways(rows.length, i, [x0, y0], to)
        frond(P, way, v * grow, { dry: smooth((v * 100 - 74) / 14), seed: 5 + i * 11, wind: feel.still ? 0 : sin(feel.t / 1100 + i * 1.7) * 1.1 })
        if (v * grow > 0.66) { const [sx, sy, a] = way.at(0.46); strip(P, sx, sy, a + 1.45) }
      }
      this.label(q, row, y, feel)
    })
    root(P, x0, y0 + 2)
    strip(P, x0 + 2, y0 - 7, 0.16, 17)
  }
  private label(g: Pen2D, row: Row, y: number, feel: CardFeel) {
    if (row.used === null) {
      say(g, row.note, NX, y + 15, `600 17px ${SERIF}`, INK)
      say(g, row.name, NX, y + 28, NAME, INK)
      return
    }
    const v = round(feel.used(row.name)), c = v >= 85 ? RED : INK, w = say(g, `${v}`, NX, y + 15.5, `600 20px ${SERIF}`, c)
    say(g, '%', NX + w + 1.5, y + 15.5, `500 11px ${SERIF}`, v >= 85 ? RED : SOFT)
    say(g, row.name, NX, y + 27.5, NAME, INK)
    if (row.note) say(g, row.note, NX, y + 38.5, NOTE, SOFT)
  }
  /** No reading yet: the plant is only sketched in pencil. */
  private sketch(P: Pen) {
    const x = 58, y = T + 106
    ;([[[112, 36], 0.86], [[126, 74], 0.7], [[34, 46], 0.62]] as const).forEach(([to, v], i) => frond(P, new Way([x, y], [x + (i === 2 ? -4 : 2 + i * 6), mix(y, to[1], 0.7)], [to[0] - (i === 2 ? -16 : 34), to[1] - 2], [to[0], to[1]]), v, { seed: 4 + i * 7, pencil: true }))
    root(P, x, y + 2, true)
    say(P.g, this.card.none, 80, T + PH - 16, `italic 500 11.5px ${SERIF}`, SOFT, { a: 'center' })
  }
}
const BODY = `500 14px ${SERIF}`
const CAPS = `600 11.6px ${SERIF}`
const NAME = `600 12px ${SERIF}`
const NOTE = `italic 500 10.4px ${SERIF}`
const { abs } = Math

// ------------------------------------------------------------------- the letter, and the cup of tea
const SHEET = 268
class Letter implements CardArt {
  private readonly kept = new Leaves()
  private card!: Card
  private lines: string[] = []
  private h = 0
  private spots: Record<string, Box> = {}
  private key = ''
  private readonly lean = new Swing(0, 80, 6)

  plan(g: Pen2D, card: Card) {
    const tea = card.kind === 'rest', L = 26, w = SHEET - (tea ? 100 : 36)
    this.card = card
    this.lines = even(g, card.text, LETTER, tea ? w : [w - 34, w], 3)
    const words = 60 + this.lines.length * 20
    this.h = max(tea ? 112 : 0, words + 46)
    // the seal says yes; whatever else can be said is a line of writing
    this.spots = {}
    const widths = card.words.map(word => wide(g, word.name, WORD) + (word.main && !tea ? 53 : 17)), room = SHEET - 2 * (L - 8) - widths.reduce((a, b) => a + b, 0)
    let x = 6 + L - 8
    card.words.forEach((word, i) => {
      this.spots[word.id] = [x, 6 + this.h - 45, widths[i]!, 36]
      x += widths[i]! + min(26, room / max(1, card.words.length - 1))
    })
    this.key = JSON.stringify([card.name, card.text])
    return { w: SHEET + 14, h: this.h + 20, gap: 2, lag: 0.07, spots: this.spots }
  }
  draw(g: Pen2D, feel: CardFeel) {
    const { card } = this, P = new Pen(g, 'claude'), { still } = feel, tea = card.kind === 'rest'
    // it comes folded in three, and is folded again before it goes
    const open = still ? 1 : rise((feel.t - 40) / 300) * (feel.out === null ? 1 : 1 - smooth(feel.out / 170))
    const lean = still ? 0 : this.lean.step(clamp(-feel.move[0] / 6000, -0.08, 0.08) + sin(feel.t / 1500) * 0.006, feel.dt)
    g.save()
    g.globalAlpha = still ? 1 : min(clamp(feel.t / 70), feel.out === null ? 1 : 1 - clamp((feel.out - 160) / 70))
    g.translate(6 + SHEET / 2, 6 + this.h)
    g.rotate(lean)
    g.translate(-6 - SHEET / 2, -6 - this.h + (still ? 0 : (1 - rise(feel.t / 200)) * 14 - (feel.out === null ? 0 : smooth(feel.out / 240) * 26)))
    const leaf = this.kept.take(g, this.key, SHEET + 12, this.h + 14, q => this.paint(q)), k = scaleOf(g), third = this.h / 3
    // three panels: the upper and the lower one lie over the middle until it opens
    for (const i of [1, 0, 2]) {
      const a = i === 1 ? 1 : max(0.02, sin((open * PI) / 2)), dark = i === 1 ? 0 : (1 - a) * 0.5, y0 = 6 + i * third, h = i === 2 ? third + 8 : third
      const y = i === 0 ? 6 + third - third * a : y0
      g.drawImage(leaf, 0, (y0 - (i ? 0 : 6)) * k, leaf.width, (h + (i ? 0 : 6)) * k, 0, y - (i ? 0 : 6 * a), leaf.width / k, (h + (i ? 0 : 6)) * a)
      if (dark > 0.01) { g.fillStyle = `rgba(60,26,8,${dark})`; g.fillRect(7, y, SHEET - 2, third * a) }
    }
    if (open > 0.6) {
      g.save()
      g.globalAlpha *= clamp((open - 0.6) / 0.3)
      if (tea) this.steam(P, feel)
      for (const word of card.words) this.word(P, word, feel, tea)
      g.restore()
    }
    g.restore()
    if (still) return 0
    return feel.t < 700 || feel.out !== null || !this.lean.rest ? 60 : tea ? 20 : 8
  }
  private paint(g: Pen2D) {
    const P = new Pen(g, 'claude'), { card, h } = this, x = 6, y = 6, L = x + 26, tea = card.kind === 'rest', leaf = deckle(x, y, SHEET, h, 0.7, 19)
    g.save()
    g.shadowColor = 'rgba(52,24,6,.4)'
    g.shadowBlur = 9
    g.shadowOffsetY = 4
    g.fillStyle = '#f3e2bf'
    g.fill(leaf)
    g.restore()
    paper(g, leaf, x, y, SHEET, h, tea ? 41 : 29)
    // where it was folded
    g.save()
    g.clip(leaf)
    for (const t of [1, 2]) {
      const f = g.createLinearGradient(0, y + (h * t) / 3 - 7, 0, y + (h * t) / 3 + 7)
      f.addColorStop(0, 'rgba(110,62,22,0)')
      f.addColorStop(0.48, 'rgba(110,62,22,.17)')
      f.addColorStop(0.52, 'rgba(255,255,250,.6)')
      f.addColorStop(1, 'rgba(255,255,250,0)')
      g.fillStyle = f
      g.fillRect(x, y + (h * t) / 3 - 7, SHEET, 14)
    }
    g.restore()
    P.line(leaf, 0.9, '#5d3216')
    say(g, card.name, L, y + 25, `italic 600 16px ${SERIF}`, RUST)
    this.lines.forEach((s, i) => say(g, s, L, y + 50 + i * 20, LETTER, INK))
    if (tea) this.cup(P, x + SHEET - 44, y + h - 26)
    else {
      // a pressed daisy for a letterhead
      P.brush([[x + SHEET - 30, y + 44], [x + SHEET - 33, y + 33], [x + SHEET - 31, y + 24]], t => mix(1.6, 1, t), '#5d7c3c')
      for (const [q, a, l] of [[38, 2.5, 9], [34, 0.5, 8]] as const) P.at(x + SHEET - 32, y + q, a, 1, () => { g.fillStyle = '#7d9650'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -3, l, 0); g.quadraticCurveTo(l * 0.5, 3, 0, 0); g.fill() })
      P.daisy(x + SHEET - 30, y + 20, 10.5, 0.2)
    }
  }
  /** Yes is a seal in wax, pressed with her daisy; the others are written, with a line under them that is drawn when you point. */
  private word(P: Pen, { id, name, main }: Card['words'][number], feel: CardFeel, tea: boolean) {
    const g = P.g, [x, y, w, h] = this.spots[id]!, o = feel.over(id), d = feel.down(id), focus = feel.focus === id, cy = y + h / 2
    if (main && !tea) {
      const since = feel.since(id), hit = since < 260 ? sin(clamp(since / 260) * PI) : 0, r = 15.5 + o * 0.9 - d * 1.2 + hit * 1.6, sx = x + 20
      const R = dice(77), wax = path(p => { for (let i = 0; i <= 26; i++) { const a = (i / 26) * TAU, q = r * (1 + (i === 26 ? 0 : 0.055 * sin(a * 3 + 1) + 0.03 * sin(a * 7) + R(-0.012, 0.012))); p[i ? 'lineTo' : 'moveTo'](sx + cos(a) * q, cy + sin(a) * q * 0.97) } p.closePath() })
      g.save()
      g.shadowColor = 'rgba(60,20,4,.45)'
      g.shadowBlur = 4 - d * 2.5
      g.shadowOffsetY = 2.4 - d * 1.6
      g.fillStyle = '#a83a1c'
      g.fill(wax)
      g.restore()
      P.lay(wax, blend('#c4491f', '#e0683a', o * 0.5), { d: 3.4, w: 1.4, hi: 0.55, shade: '#5c1206', ink: '#4a0f04' })
      const dent = path(p => p.arc(sx, cy, r * 0.68, 0, TAU))
      P.lay(dent, blend('#b43f1a', '#cf5529', o * 0.5), { d: 0, w: 0.9, ink: 'rgba(74,15,4,.8)' })
      for (let i = 0; i < 12; i++) P.at(sx, cy, (i / 12) * TAU, r / 15.5, () => { g.fillStyle = 'rgba(255,196,160,.5)'; g.beginPath(); g.ellipse(0.4, -6.1, 1.35, 3, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(92,18,6,.62)'; g.beginPath(); g.ellipse(-0.1, -6.3, 1.25, 2.9, 0, 0, TAU); g.fill() })
      g.fillStyle = 'rgba(255,196,160,.55)'
      g.beginPath()
      g.arc(sx, cy, r * 0.13, 0, TAU)
      g.fill()
      say(g, name, x + 44, cy + 5.5, WORD, blend('#8f2f14', '#c4491f', o))
      return this.under(P, x + 44, cy + 10, w - 52, max(o, focus ? 1 : 0), focus)
    }
    say(g, name, x + 8, cy + 5.5, WORD, blend(INK, RUST, o))
    this.under(P, x + 8, cy + 10, w - 16, max(o, focus ? 1 : 0), focus, true)
  }
  /** A stroke under a word: a hint of it always, the whole of it when it is pointed at. */
  private under(P: Pen, x: number, y: number, w: number, on: number, focus: boolean, hint = false) {
    const line = (l: number): [number, number][] => Array.from({ length: 14 }, (_, i) => [x + (l * i) / 13, y + sin(i * 0.55) * 0.7 - (i / 13) * 0.8])
    if (hint) P.brush(line(w), t => mix(0.9, 0.6, t), 'rgba(66,32,15,.36)')
    if (on > 0.02) P.brush(line(w * on), t => (focus ? 2.4 : 1.9) * sin(PI * (0.12 + t * 0.8)), RUST)
  }
  private cup(P: Pen, x: number, y: number) {
    P.lay(path(p => p.ellipse(x, y + 6, 33, 6.4, 0, 0, TAU)), '#f6e7c8', { d: 2.4, w: 1.4 })
    P.line(path(p => p.ellipse(x, y + 5.4, 21, 3.4, 0, 0, TAU)), 0.8, '#a8703c', 0.7)
    P.line(path(p => { p.moveTo(x + 19, y - 17); p.bezierCurveTo(x + 32, y - 21, x + 33, y - 3, x + 15, y - 4) }), 4.6, '#3c0a00')
    P.line(path(p => { p.moveTo(x + 19, y - 17); p.bezierCurveTo(x + 32, y - 21, x + 33, y - 3, x + 15, y - 4) }), 2.2, '#f6e7c8')
    const cup = path(p => { p.moveTo(x - 21, y - 24); p.bezierCurveTo(x - 21, y - 6, x - 13, y + 4, x - 8, y + 5); p.lineTo(x + 8, y + 5); p.bezierCurveTo(x + 13, y + 4, x + 21, y - 6, x + 21, y - 24); p.closePath() })
    P.lay(cup, '#fdf1d8', { d: 4, w: 1.5 })
    P.g.save()
    P.g.clip(cup)
    P.line(path(p => { p.moveTo(x - 22, y - 15); p.quadraticCurveTo(x, y - 9.5, x + 22, y - 15) }), 1.5, GILT)
    P.daisy(x - 1, y - 4.6, 5.4, 0.2)
    P.g.restore()
    P.lay(path(p => p.ellipse(x, y - 24, 21, 5, 0, 0, TAU)), '#fff6e2', { d: 0, w: 1.4 })
    P.lay(path(p => p.ellipse(x, y - 23.4, 17.6, 3.5, 0, 0, TAU)), '#b4662c', { d: 0, w: 0.8, to: '#7c3c16', box: [x - 16, 0, x + 16, 0] })
    P.g.fillStyle = 'rgba(255,226,170,.6)'
    P.g.beginPath()
    P.g.ellipse(x - 7, y - 24, 5, 0.9, 0.08, 0, TAU)
    P.g.fill()
  }
  private steam(P: Pen, feel: CardFeel) {
    const x = 6 + SHEET - 44, y = 6 + this.h - 53
    for (const i of [0, 1, 2]) {
      const u = feel.still ? 0.45 : (feel.t / 2600 + i / 3) % 1, x0 = x - 8 + i * 8, l = 17
      const pts = Array.from({ length: 14 }, (_, n): [number, number] => { const v = n / 13; return [x0 + sin(v * 5 + i * 2 + u * TAU) * (1.2 + v * 2.6), y - u * 14 - v * l] })
      P.g.save()
      P.g.globalAlpha *= sin(u * PI) * 0.62
      P.brush(pts, t => 2.6 * sin(PI * t), '#c08a58')
      P.g.restore()
    }
  }
}
const LETTER = `500 15px ${SERIF}`
const WORD = `600 15px ${SERIF}`

/** The book, unless there is something to say to it. */
export const card = (): CardArt => {
  let now: CardArt | null = null
  const kinds = { info: () => new Book(), ask: () => new Letter(), rest: () => new Letter() }
  let kind: Card['kind'] | '' = ''
  return {
    plan(g, one) { if (!now || one.kind !== kind) { now = kinds[one.kind](); kind = one.kind } return now.plan(g, one) },
    draw: (g, feel) => now!.draw(g, feel),
  }
}
