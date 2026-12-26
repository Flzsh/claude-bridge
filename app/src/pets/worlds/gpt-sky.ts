// What GPT's card and menu are made of: white porcelain and silver as on her dress, and the night sky.
import { abs, blend, clamp, cos, dice, max, min, mix, path, PI, sheet, sin, TAU, type Pen, type Sheet } from './ink'
import type { Pen2D } from './world'

export const DIN = 'Bahnschrift, "DIN Alternate", "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif'
export const DARK = '#372f4e'
export const GREY = '#756c92'
export const PALE = '#efeaff'
export const DIM = '#b1abdc'
export const GOLD = '#ffe2a0'
export const RED = '#c23a3a'
export const EMBER = '#ff9d86'

/** White porcelain: lit from above on the left, lilac in the shade. */
export const PORCELAIN = ['#fffdff', '#d6cbe9'] as const

/** The knot from her hair: five loops, each over the next. */
export function knot(P: Pen, x: number, y: number, r: number, rot = 0) {
  const loop = path(p => p.ellipse(0, -5.4, 4.2, 5.9, 0, 0, TAU)), half = path(p => p.ellipse(0, -5.4, 4.2, 5.9, 0, -PI * 0.42, PI * 0.42)), w = clamp(12 / r, 0.8, 1.5)
  return P.at(x, y, rot, r / 12, () => {
    const draw = (p: Path2D, cap: CanvasLineCap) => { P.g.lineCap = cap; P.line(p, 2.7 + w * 1.7, P.S.out); P.line(p, 2.7, '#e6def2'); P.line(p, 1.3, '#ffffff'); P.g.lineCap = 'round' }
    for (let i = 0; i < 5; i++) P.at(0, 0, (i * TAU) / 5, 1, () => draw(loop, 'round'))
    P.at(0, 0, 0, 1, () => draw(half, 'butt'))
  })
}
/** A cut stone in a silver rim. `lit`: how much light is in it. */
export function jewel(P: Pen, x: number, y: number, h: number, lit: number, o: { w?: number; hue?: string; ink?: string; line?: number } = {}) {
  const g = P.g, w = o.w ?? h * 0.68, hue = o.hue ?? '#8f86ff', rim = path(p => { p.moveTo(x, y - h / 2); p.lineTo(x + w / 2, y); p.lineTo(x, y + h / 2); p.lineTo(x - w / 2, y); p.closePath() })
  if (lit > 0.02) { const q = g.createRadialGradient(x, y, 0, x, y, h * 1.25); q.addColorStop(0, `${hue}b0`); q.addColorStop(0.4, `${hue}44`); q.addColorStop(1, `${hue}00`); g.save(); g.globalAlpha *= lit; g.fillStyle = q; g.fillRect(x - h * 1.3, y - h * 1.3, h * 2.6, h * 2.6); g.restore() }
  P.metal(rim, x - w / 2, y - h / 2, x + w / 2, y + h / 2, { w: o.line ?? 1.2 })
  const k = 0.68, X = (w / 2) * k, Y = (h / 2) * k, face = (a: [number, number], b: [number, number], c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.lineTo(x + a[0], y + a[1]); g.lineTo(x + b[0], y + b[1]); g.closePath(); g.fill() }
  const c = (dark: string, light: string) => blend(dark, light, lit)
  face([0, -Y], [-X, 0], c('#b9b0d8', '#ffffff'))
  face([0, -Y], [X, 0], c('#8b81b4', blend(hue, '#ffffff', 0.55)))
  face([0, Y], [-X, 0], c('#7a70a6', blend(hue, '#ffffff', 0.3)))
  face([0, Y], [X, 0], c('#5d5488', hue))
  if (o.ink) P.line(rim, 2.2, o.ink)
}
/** A silver tassel: a bead, a stone, a cap and its threads. `hang` is the angle of the chain, `end` that of the threads. */
export function tassel(P: Pen, x: number, y: number, hang: number, end: number, k = 1) {
  P.at(x, y, hang, k, () => {
    P.line(path(p => { p.moveTo(0, 0); p.lineTo(0, 5) }), 2, P.S.out)
    P.line(path(p => { p.moveTo(0, 0); p.lineTo(0, 5) }), 0.9, '#f6f2ff')
    jewel(P, 0, 7.6, 7.4, 0, { line: 0.9 })
    P.at(0, 11, end, 1, () => {
      const l = 12, w = 3.4, s = sin(end) * 3
      P.lay(path(p => { p.moveTo(-2, 1); p.lineTo(2, 1); p.quadraticCurveTo(w + 0.4, 5, w - s * 0.4, l); p.lineTo(-w - s * 0.4, l); p.quadraticCurveTo(-w - 0.4, 5, -2, 1); p.closePath() }), '#fbf8ff', { d: 2, w: 1, to: '#cfc4e6', box: [0, 2, 0, l] })
      for (const q of [-0.45, 0.05, 0.5]) P.line(path(p => { p.moveTo(q * 3, 3); p.lineTo(q * w * 1.6 - s * 0.4, l - 0.8) }), 0.55, P.S.out, 0.55)
      P.metal(path(p => p.roundRect(-2.7, -0.8, 5.4, 3, 1)), -3, -1, 3, 3, { w: 0.9 })
    })
  })
}

// ------------------------------------------------------------------------------- the night sky
/** The colour of the sky, darkest above. */
export function night(g: Pen2D, x: number, y: number, w: number, h: number) {
  const q = g.createLinearGradient(0, y, 0, y + h)
  q.addColorStop(0, '#0f1036')
  q.addColorStop(0.5, '#1d1d58')
  q.addColorStop(0.86, '#3a3084')
  q.addColorStop(1, '#6a55a8')
  g.fillStyle = q
  g.fillRect(x, y, w, h)
}
/** All that turns about the pole: the Milky Way in brush strokes, the circles of a chart, small stars. Its middle is the pole. */
export type Heavens = { leaf: Sheet; bright: [r: number, a: number, c: string, m: number][] }
export function heavens(R: number, seed: number, k: number): Heavens {
  const leaf = sheet(2 * R, 2 * R, k), g = leaf.getContext('2d')!, D = dice(seed)
  const bright: Heavens['bright'] = []
  g.setTransform(k, 0, 0, k, R * k, R * k)
  g.lineCap = 'round'
  for (let i = 0; i < 420; i++) {
    const u = D(-1, 1) * R * 1.05, o = D(-1, 1) * D(0.1, 1) * R * 0.19, bow = (u * u) / (R * 3.4), l = D(R * 0.06, R * 0.17)
    g.save()
    g.rotate(-1.15)
    g.translate(u, o + bow - R * 0.12)
    g.rotate(D(-0.12, 0.12) + (u / R) * 0.3)
    g.fillStyle = `rgba(${D() < 0.5 ? '158,142,240' : D() < 0.6 ? '112,120,224' : '214,170,236'},${D(0.022, 0.06)})`
    g.beginPath()
    g.ellipse(0, 0, l, D(R * 0.012, R * 0.036), 0, 0, TAU)
    g.fill()
    g.restore()
  }
  g.strokeStyle = 'rgba(190,184,255,.13)'
  g.lineWidth = 0.7
  for (let r = R * 0.18; r < R; r += R * 0.18) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke() }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.beginPath(); g.moveTo(cos(a) * R * 0.09, sin(a) * R * 0.09); g.lineTo(cos(a) * R, sin(a) * R); g.stroke() }
  for (let i = 0, n = R * R * 0.0125; i < n; i++) {
    const a = D(0, TAU), r = Math.sqrt(D()) * R, m = D(), c = D() < 0.18 ? '#ffdeb0' : D() < 0.3 ? '#bed4ff' : '#ecebff'
    if (m > 0.86) bright.push([r, a, c, m > 0.965 ? 1.5 : 0.9])
    if (m > 0.965) { star(g, cos(a) * r, sin(a) * r, D(0.6, 0.95), 0.9, c); continue }
    g.globalAlpha = D(0.35, 0.95)
    g.fillStyle = c
    g.beginPath()
    g.arc(cos(a) * r, sin(a) * r, 0.3 + m ** 6 * 0.4, 0, TAU)
    g.fill()
    g.globalAlpha = 1
  }
  return { leaf, bright }
}
/** Lays it down, turned by `a` about its pole. `speed` (radians a second): the stars draw out into trails. */
export function turnSky(g: Pen2D, { leaf, bright }: Heavens, x: number, y: number, R: number, a: number, speed = 0) {
  const quick = clamp((abs(speed) - 0.5) / 2.5), n = quick > 0 ? 3 : 1
  g.save()
  g.translate(x, y)
  for (let i = 0; i < n; i++) {
    g.save()
    g.globalAlpha *= i ? 0.3 * quick : 1 - 0.45 * quick
    g.rotate(a - speed * 0.006 * i)
    g.drawImage(leaf, -R, -R, 2 * R, 2 * R)
    g.restore()
  }
  if (quick > 0) {
    g.lineCap = 'round'
    for (const [r, at, c, m] of bright) { const b = a + at, l = speed * 0.034; g.globalAlpha = quick * 0.75; g.strokeStyle = c; g.lineWidth = m; g.beginPath(); g.arc(0, 0, r, b - max(0, l), b - min(0, l)); g.stroke() }
  }
  g.restore()
}
/** A bright star: a small disc, its four rays, a soft light round it. */
export function star(g: Pen2D, x: number, y: number, m: number, lit: number, hue = '#ffe6ae', rays = 1) {
  if (lit <= 0.01) return
  g.save()
  g.globalAlpha *= lit
  const q = g.createRadialGradient(x, y, 0, x, y, m * 4.4)
  q.addColorStop(0, `${hue}c8`)
  q.addColorStop(0.3, `${hue}42`)
  q.addColorStop(1, `${hue}00`)
  g.fillStyle = q
  g.fillRect(x - m * 4.5, y - m * 4.5, m * 9, m * 9)
  g.fillStyle = '#fffaf0'
  for (const [a, l] of [[0, 4.4], [PI / 2, 5.2], [PI / 4, 2.1], [-PI / 4, 2.1]] as const) {
    const L = m * l * rays * (0.55 + 0.45 * lit)
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.beginPath()
    g.moveTo(-L, 0)
    g.quadraticCurveTo(-m * 0.3, -m * 0.12, 0, -m * 0.36)
    g.quadraticCurveTo(m * 0.3, -m * 0.12, L, 0)
    g.quadraticCurveTo(m * 0.3, m * 0.12, 0, m * 0.36)
    g.quadraticCurveTo(-m * 0.3, m * 0.12, -L, 0)
    g.fill()
    g.restore()
  }
  g.beginPath()
  g.arc(x, y, m * 0.92, 0, TAU)
  g.fill()
  g.restore()
}
/** Now and then one falls. */
export function falling(g: Pen2D, t: number, [x, y, w, h]: readonly [number, number, number, number]) {
  const every = 7300, u = ((t + 3900) % every) / 620, n = Math.floor((t + 3900) / every)
  if (u >= 1) return
  const D = dice(91 + n * 7), x0 = x + w * D(0.45, 1), y0 = y + h * D(0, 0.25), l = w * 0.42, a = 2.65 + D(-0.12, 0.12), at = u * l, tail = min(at, 34) * (1 - u * 0.4), hx = x0 + cos(a) * at, hy = y0 + sin(a) * at, q = g.createLinearGradient(hx - cos(a) * tail, hy - sin(a) * tail, hx, hy)
  q.addColorStop(0, 'rgba(210,214,255,0)')
  q.addColorStop(1, `rgba(255,250,236,${sin(PI * u) * 0.95})`)
  g.strokeStyle = q
  g.lineWidth = 1.3
  g.beginPath()
  g.moveTo(hx - cos(a) * tail, hy - sin(a) * tail)
  g.lineTo(hx, hy)
  g.stroke()
}

// ------------------------------------------------------------------------- the sun, the earth, the moon
let ground: Sheet | null = null
/** The earth's face, unrolled; it is as wide as twice what one sees of it. */
function land(): Sheet {
  if (ground) return ground
  ground = sheet(256, 128, 1)
  const g = ground.getContext('2d')!, q = g.createLinearGradient(0, 0, 0, 128)
  q.addColorStop(0, '#5fa8e6')
  q.addColorStop(0.5, '#2f74cf')
  q.addColorStop(1, '#2a57b4')
  g.fillStyle = q
  g.fillRect(0, 0, 256, 128)
  const blob = (x: number, y: number, r: number, s: number, seed: number, c: string) => { const D = dice(seed), pts = Array.from({ length: 11 }, (_, i): [number, number] => { const a = (i / 11) * TAU, l = r * D(0.62, 1.2); return [x + cos(a) * l * s, y + sin(a) * l] }); for (const dx of [-256, 0, 256]) { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b], i) => { const n = pts[(i + 1) % 11]!; if (!i) g.moveTo((a + n[0]) / 2 + dx, (b + n[1]) / 2); else g.quadraticCurveTo(a + dx, b, (a + n[0]) / 2 + dx, (b + n[1]) / 2) }); g.closePath(); g.fill() } }
  for (const [x, y, r, s, n] of [[34, 40, 24, 1.1, 3], [48, 88, 18, 0.8, 11], [118, 34, 26, 1.7, 23], [128, 78, 24, 0.9, 41], [196, 90, 15, 1.4, 57], [214, 38, 13, 1.1, 77]] as const) { blob(x, y, r, s, n, '#69b56b'); blob(x + 3, y + 3, r * 0.5, s, n + 5, '#a9c77a') }
  g.fillStyle = '#f4f9ff'
  g.fillRect(0, 0, 256, 9)
  g.fillRect(0, 117, 256, 11)
  g.globalAlpha = 0.72
  for (const [x, y, r, n] of [[20, 62, 9, 5], [84, 52, 8, 9], [150, 58, 10, 15], [180, 20, 8, 21], [236, 74, 9, 33], [92, 104, 7, 39]] as const) blob(x, y, r, 2.6, n, '#ffffff')
  return ground
}
type Body = 'sun' | 'earth' | 'moon'
export const BODY = ['sun', 'earth', 'moon'] as const
export const GLOW: Record<Body, string> = { sun: '#ffce6e', earth: '#86c8ff', moon: '#dcd6ff' }
/** One of the three. `light`: where the sunlight comes from; `hot` 0 to 1: a red giant, a burning earth, a moon in eclipse. */
export function body(P: Pen, who: Body, x: number, y: number, r: number, t: number, light: number, hot = 0, glow = 1) {
  const g = P.g, disc = path(p => p.arc(x, y, r, 0, TAU)), hue = blend(GLOW[who], '#ff6a4c', hot)
  if (glow > 0) {
    const R = r * (who === 'sun' ? 3.3 : 2.1), q = g.createRadialGradient(x, y, r * 0.8, x, y, R)
    q.addColorStop(0, `${hue}${who === 'sun' ? 'b4' : '70'}`)
    q.addColorStop(0.35, `${hue}38`)
    q.addColorStop(1, `${hue}00`)
    g.save()
    g.globalAlpha *= glow
    g.fillStyle = q
    g.fillRect(x - R, y - R, 2 * R, 2 * R)
    g.restore()
  }
  if (who === 'sun') {
    // its flames: long and short, each breathing in its own time
    g.fillStyle = blend('#ffd77c', '#ff7a4a', hot)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t / 9000, l = r * (i % 2 ? 1.34 : 1.62) * (1 + 0.07 * sin(t / 260 + i * 2.1)), w = 0.2, b = a + 0.1
      g.beginPath()
      g.moveTo(x + cos(a - w) * r * 0.95, y + sin(a - w) * r * 0.95)
      g.quadraticCurveTo(x + cos(a) * r * 1.2, y + sin(a) * r * 1.2, x + cos(b) * l, y + sin(b) * l)
      g.quadraticCurveTo(x + cos(b + 0.04) * r * 1.2, y + sin(b + 0.04) * r * 1.2, x + cos(a + w) * r * 0.95, y + sin(a + w) * r * 0.95)
      g.fill()
    }
    const q = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r)
    q.addColorStop(0, '#fffdf0')
    q.addColorStop(0.45, blend('#ffe08a', '#ffb46a', hot))
    q.addColorStop(1, blend('#f59a2e', '#dd3c1c', hot))
    g.fillStyle = q
    g.fill(disc)
    P.line(disc, max(0.8, r * 0.09), blend('#a2560f', '#7a1606', hot), 0.85)
    return
  }
  g.save()
  g.clip(disc)
  if (who === 'earth') {
    const im = land(), s = ((t / 90) % 256 + 256) % 256
    // it bulges: the middle is seen wide, the rims narrow
    for (let i = 0; i < 14; i++) { const a = -PI / 2 + (i / 14) * PI, b = a + PI / 14, x0 = x + sin(a) * r, x1 = x + sin(b) * r, sx = (s + ((a + PI / 2) / PI) * 128) % 256; g.drawImage(im, min(sx, 246), 0, 9.2, 128, x0 - 0.2, y - r, x1 - x0 + 0.4, 2 * r) }
    if (hot > 0) { g.fillStyle = `rgba(226,62,30,${hot * 0.6})`; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
  } else {
    g.fillStyle = blend('#f3effc', '#d9765a', hot)
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
    for (const [a, b, c] of [[-0.35, -0.2, 0.3], [0.3, 0.28, 0.24], [0.22, -0.46, 0.17], [-0.2, 0.46, 0.2], [0.58, -0.08, 0.13], [-0.66, 0.2, 0.14]] as const) { g.fillStyle = blend('#c3badb', '#a84632', hot); g.beginPath(); g.arc(x + a * r, y + b * r, c * r, 0, TAU); g.fill(); g.fillStyle = blend('#d9d2ea', '#c25e46', hot); g.beginPath(); g.arc(x + a * r + c * r * 0.22, y + b * r + c * r * 0.26, c * r * 0.76, 0, TAU); g.fill() }
  }
  const lx = x + cos(light) * r * 0.62, ly = y + sin(light) * r * 0.62, q = g.createRadialGradient(lx, ly, r * 0.35, lx, ly, r * 1.72)
  q.addColorStop(0, 'rgba(12,10,48,0)')
  q.addColorStop(0.42, 'rgba(12,10,48,.1)')
  q.addColorStop(0.72, 'rgba(12,10,48,.66)')
  q.addColorStop(1, 'rgba(12,10,48,.84)')
  g.fillStyle = q
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
  g.restore()
  P.line(disc, max(0.7, r * 0.08), '#1c1a4a', 0.9)
  g.save()
  g.strokeStyle = who === 'earth' ? 'rgba(190,228,255,.9)' : 'rgba(255,255,255,.8)'
  g.lineWidth = max(0.6, r * 0.09)
  g.beginPath()
  g.arc(x, y, r * 0.93, light - 1, light + 1)
  g.stroke()
  g.restore()
}
/** Lightning from one point to another; it jumps to a new way every `beat` ms. */
export function bolt(g: Pen2D, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], t: number, seed: number, w = 1.1, beat = 70) {
  const D = dice(1 + Math.floor(t / beat) * 131 + seed * 977), n = max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)), nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1
  g.beginPath()
  g.moveTo(x0, y0)
  for (let i = 1; i <= n; i++) { const u = i / n, o = i === n ? 0 : D(-1, 1) * 4.6 * sin(PI * u); g.lineTo(mix(x0, x1, u) + (nx / l) * o, mix(y0, y1, u) + (ny / l) * o) }
  g.save()
  g.strokeStyle = 'rgba(150,170,255,.45)'
  g.lineWidth = w * 3.2
  g.stroke()
  g.strokeStyle = '#ffffff'
  g.lineWidth = w
  g.stroke()
  g.restore()
}
