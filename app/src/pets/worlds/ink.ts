// The figures' own pen, for what is drawn beside them: a card, a menu. The same swelling line,
// the same clean-edged shadow away from the light, the same gold as on their dresses.
import type { Girl } from '../../../../core/cast'
import type { Pen2D } from './world'

export const { PI, sin, cos, abs, min, max, round, floor, ceil, hypot, exp } = Math
export const TAU = PI * 2
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 to 1 with a soft start and end; `rise` starts fast and settles; `spring` goes a little too far first. */
export const smooth = (t: number) => { const q = clamp(t); return q * q * (3 - 2 * q) }
export const rise = (t: number) => 1 - (1 - clamp(t)) ** 3
export const spring = (t: number, over = 1.4) => { const q = clamp(t) - 1; return 1 + (over + 1) * q ** 3 + over * q * q }
/** The same row of chances every time, for the same seed. */
export const dice = (seed: number) => { let s = seed; return (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (b - a) * (s / 2147483647) } }
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const blend = (a: string, b: string, t: number) => { const B = rgb(b); return `#${rgb(a).map((v, i) => round(v + (B[i]! - v) * t).toString(16).padStart(2, '0')).join('')}` }
export const path = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p }

export type Style = { out: string; inn: string; w: number; iw: number; shade: string; cloth: string; main: string; dark: string; met: [string, string, string, string] }
export const STYLE: Record<Girl, Style> = {
  claude: { out: '#3c0a00', inn: '#581400', w: 1.5, iw: 1.1, shade: '#a8452c', cloth: '#fceadf', main: '#e47d50', dark: '#472a21', met: ['#7c3f16', '#c98435', '#f0be66', '#fff1c8'] },
  gpt: { out: '#413e4a', inn: '#59505f', w: 1.3, iw: 1, shade: '#8f82b8', cloth: '#fcf8fd', main: '#d0c6e1', dark: '#6a6373', met: ['#6a6380', '#aaa2c0', '#e0daee', '#ffffff'] },
  gemini: { out: '#2b1442', inn: '#2f1c56', w: 1.4, iw: 1.1, shade: '#4d3490', cloth: '#fbf0f8', main: '#887ed9', dark: '#4d3973', met: ['#8a4a24', '#d2953f', '#f7d078', '#fff5cc'] },
}
type Lay = { d?: number; sh?: number; hi?: number; w?: number; ink?: string; to?: string; box?: [number, number, number, number]; shade?: string }

export class Pen {
  readonly S: Style
  constructor(readonly g: Pen2D, who: Girl) {
    this.S = STYLE[who]
    g.lineJoin = g.lineCap = 'round'
  }
  /** One part of a thing: its colour, the shadow, a lit edge, and the pen line, firmer below. */
  lay(p: Path2D, col: string, { d = 3, sh = 1, hi = 0.6, w = this.S.w, ink = this.S.out, to, box, shade = this.S.shade }: Lay = {}) {
    const { g } = this
    g.save()
    g.clip(p)
    let fill: string | CanvasGradient = col
    if (to && box) { fill = g.createLinearGradient(...box); fill.addColorStop(0, col); fill.addColorStop(1, to) }
    g.fillStyle = fill
    g.fillRect(-2000, -2000, 4000, 4000)
    const cut = (x: number, y: number, c: string, a: number) => {
      const R = new Path2D()
      R.rect(-2000, -2000, 4000, 4000)
      R.addPath(p, new DOMMatrix([1, 0, 0, 1, x, y]))
      g.globalAlpha = a
      g.fillStyle = c
      g.fill(R, 'evenodd')
    }
    if (d) { const c = blend(to ?? col, shade, 0.46); cut(-d * 0.95, -d * 1.4, c, 0.4 * sh); cut(-d * 0.5, -d * 0.8, c, 0.85 * sh); cut(0.9, 1.2, '#ffffff', hi) }
    g.restore()
    if (w) { g.strokeStyle = ink; g.lineWidth = w; g.stroke(p); g.save(); g.translate(0.22, 0.35); g.lineWidth = w * 0.75; g.stroke(p); g.restore() }
    return this
  }
  line(p: Path2D, w = this.S.iw, c = this.S.inn, a = 1) { const g = this.g; g.save(); g.globalAlpha *= a; g.strokeStyle = c; g.lineWidth = w; g.stroke(p); g.restore(); return this }
  metal(p: Path2D, x0: number, y0: number, x1: number, y1: number, o: { met?: Style['met']; w?: number } = {}) {
    const M = o.met ?? this.S.met, g = this.g, q = g.createLinearGradient(x0, y0, x1, y1)
    for (const [t, i] of [[0, 1], [0.22, 3], [0.4, 2], [0.62, 1], [0.8, 0], [1, 2]] as const) q.addColorStop(t, M[i])
    g.fillStyle = q
    g.fill(p)
    if (o.w !== 0) this.line(p, o.w ?? this.S.iw, this.S.out)
    return this
  }
  at(x: number, y: number, rot: number, k: number, f: () => void) { const g = this.g; g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); f(); g.restore(); return this }
  /** A stroke that swells and thins as a pen's does. */
  brush(pts: [number, number][], width: (t: number) => number, c: string) {
    const g = this.g, n = pts.length
    if (n < 2) return this
    const L: [number, number][] = [], R: [number, number][] = []
    pts.forEach((q, i) => { const a = pts[max(0, i - 1)]!, b = pts[min(n - 1, i + 1)]!, l = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = width(i / (n - 1)) / 2, x = (-(b[1] - a[1]) / l) * w, y = ((b[0] - a[0]) / l) * w; L.push([q[0] + x, q[1] + y]); R.push([q[0] - x, q[1] - y]) })
    g.fillStyle = c
    g.beginPath()
    ;[...L, ...R.reverse()].forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
    g.closePath()
    g.fill()
    return this
  }
  /** The daisy from Claude's hair and from the cover of her book. `open` 0: still closed. */
  daisy(x: number, y: number, r: number, rot = 0, open = 1) {
    const petal = (l: number, w: number) => path(p => { p.moveTo(0, -4); p.bezierCurveTo(-w, -8, -w * 1.05, -l * 0.86, 0, -l); p.bezierCurveTo(w * 1.05, -l * 0.86, w, -8, 0, -4) })
    return this.at(x, y, rot, r / 20, () => {
      const l = mix(8, 20, open)
      for (let i = 0; i < 12; i++) this.at(0, 0, ((i * 5) % 12 / 12) * TAU, 1, () => this.lay(petal(l * (i % 2 ? 1 : 0.94), 4.6), i % 2 ? '#ee7f47' : '#e06a35', { d: 2, hi: 0.35, w: clamp(26 / r, 1.2, 2.6), ink: '#581400' }))
      this.lay(path(p => p.arc(0, 0, 5.4, 0, TAU)), '#ffdfa6', { d: 2.2, hi: 0.9, w: clamp(26 / r, 1.2, 2.4), ink: '#581400' })
    })
  }
}

type Say = { a?: CanvasTextAlign; b?: CanvasTextBaseline; ls?: number; alpha?: number }
/** Writes, and gives back how wide it became. */
export function say(g: Pen2D, s: string, x: number, y: number, font: string, c: string, o: Say = {}): number {
  g.save()
  g.font = font
  g.fillStyle = c
  g.textAlign = o.a ?? 'left'
  g.textBaseline = o.b ?? 'alphabetic'
  g.letterSpacing = `${o.ls ?? 0}px`
  g.globalAlpha *= o.alpha ?? 1
  g.fillText(s, x, y)
  const w = g.measureText(s).width
  g.restore()
  return w
}
export const wide = (g: Pen2D, s: string, font: string) => { g.save(); g.font = font; const w = g.measureText(s).width; g.restore(); return w }
/** A word ends at a space, a path also after a slash, Chinese and Japanese after any sign (a comma stays with what is before it). */
const PART = /[（「『【《〈]*[⺀-鿿　-〿가-힯＀-￯][、。，．！？；：）」』】》〉]*|[^\s/\\⺀-鿿　-〿가-힯＀-￯]*[/\\]+|[^\s/\\⺀-鿿　-〿가-힯＀-￯]+[、。，．！？；：）」』】》〉]*\s*|\s+/g
/** Words in at most `lines` lines; `w` is the width of each (a number, or one per line); the last ends in … when it must. */
export function wrap(g: Pen2D, s: string, font: string, w: number | number[], lines = 2): string[] {
  g.save()
  g.font = font
  const room = (i: number) => (typeof w === 'number' ? w : (w[i] ?? w.at(-1)!)), fits = (t: string, i: number) => g.measureText(t.trimEnd()).width <= room(i)
  const out: string[] = []
  let line = ''
  for (let part of s.trim().match(PART) ?? []) {
    if (line && !fits(line + part, out.length)) { out.push(line); line = '' }
    // one word wider than the line (a path, a link) is broken where the line ends
    while (!line && !fits(part, out.length) && part.length > 1) { let n = part.length; while (n > 1 && !fits(part.slice(0, n), out.length)) n--; out.push(part.slice(0, n)); part = part.slice(n) }
    line += part
  }
  if (line.trim()) out.push(line)
  if (out.length > lines) {
    let last = out.slice(lines - 1).join('').trimEnd()
    out.length = lines
    const all = last
    while (last && !fits(`${last}…`, lines - 1)) last = last.slice(0, -1)
    // not in the middle of a word, if a good part of the line is left without it
    const cut = last.lastIndexOf(' ')
    if (cut > last.length * 0.6 && last.length < all.length && all[last.length] !== ' ') last = last.slice(0, cut)
    out[lines - 1] = `${last.trimEnd().replace(/[,;:，、；：]$/, '')}…`
  }
  g.restore()
  return out.map(one => one.trimEnd())
}
/** As `wrap`, but the lines about equally long: no single word is left over for the last one. */
export function even(g: Pen2D, s: string, font: string, w: number | number[], lines = 2): string[] {
  const full = wrap(g, s, font, w, lines)
  if (full.length < 2 || full.at(-1)!.endsWith('…')) return full
  const rooms = typeof w === 'number' ? [w] : w, widest = max(...(s.match(PART) ?? []).map(part => wide(g, part.trimEnd(), font)))
  let best = full
  for (let f = 0.96; f > 0.5 && f * min(...rooms) > widest; f -= 0.04) {
    const next = wrap(g, s, font, rooms.length > 1 ? rooms.map(q => q * f) : rooms[0]! * f, lines + 1)
    if (next.length > full.length) break
    best = next
  }
  return best
}
/** One line of it. A path that is too long loses folders from its front, not the name of the file. */
export function short(g: Pen2D, s: string, font: string, w: number): string {
  let now = s
  while (wide(g, now, font) > w) {
    const next = now.replace(/(^|\s)(?:…[/\\]|[^\s/\\]*[/\\])[^\s/\\]+[/\\]/, '$1…/')
    if (next === now) return wrap(g, now, font, w, 1)[0] ?? ''
    now = next
  }
  return now
}
/** An edge as paper has it when it was never cut. */
export const deckle = (x: number, y: number, w: number, h: number, amp: number, seed: number, step = 5) => path(p => {
  const R = dice(seed)
  const side = (x0: number, y0: number, x1: number, y1: number, first = false) => { const l = hypot(x1 - x0, y1 - y0), n = round(l / step), nx = -(y1 - y0) / l, ny = (x1 - x0) / l; for (let i = first ? 0 : 1; i <= n; i++) { const t = i / n, e = i === 0 || i === n ? 0 : R(-amp, amp); p[first && i === 0 ? 'moveTo' : 'lineTo'](mix(x0, x1, t) + nx * e, mix(y0, y1, t) + ny * e) } }
  side(x, y, x + w, y, true); side(x + w, y, x + w, y + h); side(x + w, y + h, x, y + h); side(x, y + h, x, y)
  p.closePath()
})

export type Sheet = HTMLCanvasElement
/** Parts that do not change are painted once and laid down again for each picture. */
export class Leaves {
  private readonly kept = new Map<string, Sheet>()
  /** The painted part. `key` holds everything it depends on; its own corner is (0, 0). */
  take(g: Pen2D, key: string, w: number, h: number, paint: (g: Pen2D) => void): Sheet {
    const k = scaleOf(g), full = `${key} ${k.toFixed(2)}`
    let leaf = this.kept.get(full)
    if (!leaf) {
      leaf = sheet(w, h, k)
      const q = leaf.getContext('2d')!
      q.scale(k, k)
      paint(q)
      this.kept.set(full, leaf)
      // an old size, an old text: not kept for ever
      if (this.kept.size > 60) this.kept.delete(this.kept.keys().next().value!)
    }
    return leaf
  }
  put(g: Pen2D, key: string, x: number, y: number, w: number, h: number, paint: (g: Pen2D) => void) {
    const leaf = this.take(g, key, w, h, paint), k = scaleOf(g)
    g.drawImage(leaf, x, y, leaf.width / k, leaf.height / k)
  }
}
/** Device pixels for one px of the drawing, whichever way it is turned. */
export const scaleOf = (g: Pen2D) => { const m = g.getTransform(); return clamp(hypot(m.a, m.b), 1, 4) }
export const sheet = (w: number, h: number, k: number): Sheet => Object.assign(document.createElement('canvas'), { width: Math.ceil(w * k), height: Math.ceil(h * k) })

let easel: Sheet | null = null
/** What is painted here can be shaded and faded as one thing: on a sheet of its own first, then laid down. */
export function apart(g: Pen2D, paint: (g: Pen2D) => void) {
  easel ??= document.createElement('canvas')
  if (easel.width < g.canvas.width) easel.width = g.canvas.width
  if (easel.height < g.canvas.height) easel.height = g.canvas.height
  const q = easel.getContext('2d')!
  q.setTransform(1, 0, 0, 1, 0, 0)
  q.clearRect(0, 0, g.canvas.width, g.canvas.height)
  q.setTransform(g.getTransform())
  q.save()
  paint(q)
  q.restore()
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.drawImage(easel, 0, 0, g.canvas.width, g.canvas.height, 0, 0, g.canvas.width, g.canvas.height)
  g.restore()
}
type Turning = { front: Sheet; back: Sheet; x: number; y: number; w: number; h: number; turn: number; bend?: number; depth?: number; dark?: number; ink?: string }
/** Two pictures back to back, swung round an upright edge at x: turn 0 lies flat to the right of it, PI to the left,
    and between them it comes towards the eye. `bend`: how far its free side runs ahead of the hinge, as paper does. */
export function turnOver(g: Pen2D, { front, back, x, y, w, h, turn, bend = 0, depth = 760, dark = 0.4, ink = '30,10,0' }: Turning) {
  apart(g, q => {
    const n = 36, ds = w / n
    let X = 0, Z = 0, px = x, pk = 1
    const tone: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const a = turn + bend * ((i + 0.5) / n - 0.4)
      X += cos(a) * ds
      Z += sin(a) * ds
      const qk = depth / (depth - Z), qx = x + X * qk, k = (pk + qk) / 2, first = qx > px, im = first ? front : back
      const l = min(px, qx), r = max(px, qx)
      if (r - l > 0.04) q.drawImage(im, (first ? i / n : 1 - (i + 1) / n) * im.width, 0, im.width / n, im.height, l - 0.3, y + (h / 2) * (1 - k), r - l + 0.6, h * k)
      tone.push([(l + r) / 2, clamp((1 - abs(cos(a))) * dark)])
      px = qx
      pk = qk
    }
    // what turns away from the light darkens, evenly from one side to the other
    tone.sort((a, b) => a[0] - b[0])
    const x0 = tone[0]![0], x1 = tone.at(-1)![0]
    if (x1 - x0 < 0.5) return
    const f = q.createLinearGradient(x0, 0, x1, 0)
    for (const [at, a] of tone) f.addColorStop(clamp((at - x0) / (x1 - x0)), `rgba(${ink},${a})`)
    q.globalCompositeOperation = 'source-atop'
    q.fillStyle = f
    q.fillRect(x0 - 4, y - h, x1 - x0 + 8, h * 3)
    q.globalCompositeOperation = 'source-over'
  })
}
/** A way through the drawing, by length: `at(0.5)` is the point halfway along it and where it is heading. */
export class Way {
  readonly length: number
  private readonly pts: [number, number, number][] = []
  constructor(a: [number, number], b: [number, number], c: [number, number], d: [number, number]) {
    let l = 0
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, q = 1 - t, x = q ** 3 * a[0] + 3 * q * q * t * b[0] + 3 * q * t * t * c[0] + t ** 3 * d[0], y = q ** 3 * a[1] + 3 * q * q * t * b[1] + 3 * q * t * t * c[1] + t ** 3 * d[1], last = this.pts.at(-1)
      if (last) l += hypot(x - last[0], y - last[1])
      this.pts.push([x, y, l])
    }
    this.length = l
  }
  at(u: number): [x: number, y: number, a: number] {
    const l = clamp(u) * this.length
    let i = 1
    while (i < 60 && this.pts[i]![2] < l) i++
    const a = this.pts[i - 1]!, b = this.pts[i]!, t = (l - a[2]) / (b[2] - a[2] || 1)
    return [mix(a[0], b[0], t), mix(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]
  }
}
/** A weight on a spring: for what swings, sways and settles. */
export class Swing {
  v = 0
  constructor(public x = 0, readonly pull = 120, readonly drag = 9) {}
  step(to: number, ms: number, push = 0) { for (let left = min(ms, 50); left > 0; left -= 4) { const s = min(4, left) / 1000; this.v += ((to - this.x) * this.pull - this.v * this.drag + push) * s; this.x += this.v * s } return this.x }
  get rest() { return abs(this.v) < 0.02 }
}
