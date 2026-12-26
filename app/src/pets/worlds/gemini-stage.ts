// What Gemini's things are made of: navy and violet cloth with gold edges, the prism stars she wears,
// light, and the people who come to see her.
import { abs, blend, clamp, cos, min, path, Pen, PI, round, sheet, sin, TAU, type Sheet } from './ink'
import type { Pen2D } from './world'

export const UI = '"Segoe UI Variable Display", "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", Arial, sans-serif'
export const INK = '#1b0f3c'
export const NAVY = ['#5a4cb6', '#2b2162'] as const
export const GOLD = '#f7d078'
export const PALE = '#e4dbff'
export const DIM = '#ab9ee6'
/** The light of the three measures, and the light when one is nearly full. */
export const LIGHT = ['#ff62ba', '#9a86ff', '#4fdcff'] as const
export const HOT = '#ff6a48'

const kept = new Map<string, Sheet>()
/** Small things that are there many times: painted once for each size, middle at (0, 0). */
export function stamp(k: number, key: string, w: number, h: number, paint: (g: Pen2D) => void): Sheet {
  const full = `${key} ${k.toFixed(2)}`
  let leaf = kept.get(full)
  if (!leaf) {
    leaf = sheet(w, h, k)
    const q = leaf.getContext('2d')!
    q.scale(k, k)
    q.translate(w / 2, h / 2)
    paint(q)
    kept.set(full, leaf)
    if (kept.size > 90) kept.delete(kept.keys().next().value!)
  }
  return leaf
}
export const press = (g: Pen2D, leaf: Sheet, k: number, x: number, y: number, z = 1) => g.drawImage(leaf, x - (leaf.width / k / 2) * z, y - (leaf.height / k / 2) * z, (leaf.width / k) * z, (leaf.height / k) * z)

/** Light round a lamp, laid over what is there. */
export function glow(g: Pen2D, k: number, c: string, x: number, y: number, r: number, a = 1) {
  if (a < 0.01) return
  const leaf = stamp(k, `glow ${c}`, 32, 32, q => { const f = q.createRadialGradient(0, 0, 0, 0, 0, 16); f.addColorStop(0, `${c}ff`); f.addColorStop(0.25, `${c}88`); f.addColorStop(0.6, `${c}26`); f.addColorStop(1, `${c}00`); q.fillStyle = f; q.fillRect(-16, -16, 32, 32) })
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha *= clamp(a)
  g.drawImage(leaf, x - r, y - r, 2 * r, 2 * r)
  g.restore()
}
/** A beam of a stage lamp in the haze: from (x, y), heading `a` (0: straight down). */
export function beam(g: Pen2D, x: number, y: number, a: number, l: number, wide: number, c: string, alpha: number) {
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha *= alpha
  g.translate(x, y)
  g.rotate(-a)
  for (const [w, q] of [[1, 0.55], [0.55, 0.75]] as const) {
    const f = g.createLinearGradient(0, 0, 0, l)
    f.addColorStop(0, `${c}ff`)
    f.addColorStop(0.35, `${c}8c`)
    f.addColorStop(1, `${c}00`)
    g.globalAlpha *= q
    g.fillStyle = f
    g.beginPath()
    g.moveTo(-1.6, 0)
    g.lineTo(1.6, 0)
    g.lineTo(l * wide * w, l)
    g.lineTo(-l * wide * w, l)
    g.fill()
  }
  g.restore()
}

const ICE = ['#f4fdff', '#8fe9ff', '#b7a0ff', '#ff9de6', '#fbe9ff', '#7db4ff', '#d9a8ff', '#a2f4ee']
/** The star from her hair: four points in a golden setting, every facet another colour. `turn` moves the light on it. */
export function prism(P: Pen, x: number, y: number, r: number, rot = 0, turn = 0) {
  const tip = (i: number, k = 1): [number, number] => { const a = (i * PI) / 2 - PI / 2, l = (i % 2 ? 16.4 : 20) * k; return [cos(a) * l, sin(a) * l] }
  const dip = (i: number, k = 1): [number, number] => { const a = (i * PI) / 2 - PI / 4; return [cos(a) * 6.2 * k, sin(a) * 6.2 * k] }
  const { g } = P, all = path(p => { for (let i = 0; i < 4; i++) { p[i ? 'lineTo' : 'moveTo'](...tip(i)); p.lineTo(...dip(i)) } p.closePath() }), ink = clamp(24 / r, 1.4, 3.4), gold = clamp(22 / r, 1.5, 2.8)
  P.at(x, y, rot, r / 20, () => {
    P.line(all, gold * 2 + ink, P.S.out)
    P.line(all, gold * 2, '#e9b455')
    P.line(path(p => { p.moveTo(...tip(3)); p.lineTo(...dip(3)); p.lineTo(...tip(0)); p.lineTo(...dip(0)) }), gold * 0.8, '#fff0bd')
    for (let i = 0; i < 4; i++) for (const s of [0, 1]) {
      const n = (((i * 2 + s + turn) % 8) + 8) % 8, a = ICE[Math.floor(n)]!, b = ICE[(Math.floor(n) + 1) % 8]!
      g.fillStyle = blend(a, b, n % 1)
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(...tip(i, 0.98))
      g.lineTo(...dip(s ? i : (i + 3) % 4, 0.98))
      g.fill()
    }
    P.line(path(p => { for (let i = 0; i < 4; i++) { p.moveTo(0, 0); p.lineTo(...tip(i, 0.94)) } }), 0.7, '#ffffff', 0.75)
    P.line(path(p => { for (let i = 0; i < 4; i++) { p.moveTo(0, 0); p.lineTo(...dip(i, 0.94)) } }), 0.5, '#8d6fd0', 0.5)
  })
}
/** The same star small, of light alone: at the tip of a stick, in the air. */
export const spark = (r: number, k = 0.3) => path(p => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - PI / 2, l = i % 2 ? r * k : r; p[i ? 'lineTo' : 'moveTo'](cos(a) * l, sin(a) * l) } p.closePath() })

/** A small star on a chain, as they hang from her skirt. */
export function charm(P: Pen, x: number, y: number, hang: number, end: number, l: number, r: number, turn: number) {
  P.at(x, y, hang, 1, () => {
    P.line(path(p => { p.moveTo(0, 0); p.lineTo(0, l) }), 2.2, P.S.out)
    P.g.save()
    P.g.setLineDash([1.4, 1])
    P.line(path(p => { p.moveTo(0, 0); p.lineTo(0, l) }), 1.1, GOLD)
    P.g.restore()
    P.at(0, l, end, 1, () => prism(P, 0, r, r, 0, turn))
  })
}

/** One of the small machines that carry things for her. `lean`: which way it flies. */
export function drone(P: Pen, x: number, y: number, lean: number, t: number, still: boolean) {
  const { g } = P
  P.at(x, y, lean, 1, () => {
    for (const s of [-1, 1]) {
      const arm = path(p => { p.moveTo(s * 5, 1); p.quadraticCurveTo(s * 11, 0.5, s * 15.5, -3) })
      P.line(arm, 4, P.S.out)
      P.line(arm, 1.9, '#8f80de')
      P.lay(path(p => p.roundRect(s * 15.5 - 2.6, -6.4, 5.2, 6.4, 1.6)), '#f2ecff', { to: '#a899e6', box: [0, -6, 0, 0], d: 1.2, w: 1.1 })
      // the propeller is only seen as what it does to the light
      g.fillStyle = 'rgba(236,230,255,.34)'
      g.beginPath()
      g.ellipse(s * 15.5, -7.6, 11.6, 1.9, 0, 0, TAU)
      g.fill()
      const b = 11.6 * (still ? 0.8 : abs(cos(t * 0.047 + s)))
      P.line(path(p => { p.moveTo(s * 15.5 - b, -7.6); p.lineTo(s * 15.5 + b, -7.6) }), 1.3, '#ffffff', 0.7)
    }
    P.lay(path(p => { p.moveTo(-8.6, 0); p.bezierCurveTo(-8.6, -8, 8.6, -8, 8.6, 0); p.bezierCurveTo(8.6, 6, 4, 7.4, 0, 7.4); p.bezierCurveTo(-4, 7.4, -8.6, 6, -8.6, 0) }), '#ffffff', { to: '#b3a4ec', box: [0, -7, 0, 7], d: 2.2, w: 1.3 })
    P.line(path(p => { p.moveTo(-8.2, 0.4); p.quadraticCurveTo(0, 3.6, 8.2, 0.4) }), 1.2, '#e9b455')
    P.at(0, -2.4, 0, 1, () => { g.fillStyle = '#ff62ba'; g.fill(spark(3.4, 0.34)); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 0.8, 0, TAU); g.fill() })
  })
}

const CLOTH = ['#4b3b96', '#6a3a86', '#3a4796', '#7d3f7c', '#40407f']
/** One of those who came: hair, a face, shoulders. `lit` 0 or 1: with the light of her stick on her. */
export function fan(k: number, kind: number, c: string, lit: 0 | 1): Sheet {
  return stamp(k, `fan ${kind} ${c} ${lit}`, 22, 26, g => {
    const n = kind % 5, hair = ['#3a2a6e', '#5a3560', '#2c2a62', '#6d4a78', '#403a86'][n]!, skin = lit ? '#ffd9d6' : '#a58bc0', cloth = CLOTH[kind % CLOTH.length]!, ink = '#170c36'
    g.translate(0, 9)
    g.lineJoin = g.lineCap = 'round'
    const put = (p: Path2D, col: string, w = 1) => { g.fillStyle = col; g.fill(p); g.strokeStyle = ink; g.lineWidth = w; g.stroke(p) }
    // hair that falls behind the shoulders
    if (n === 3 || n === 0) put(path(p => { p.moveTo(-5.4, -9); p.quadraticCurveTo(-7.4, -2, -6, 2); p.lineTo(6, 2); p.quadraticCurveTo(7.4, -2, 5.4, -9) }), blend(hair, '#170c36', 0.25), 0.8)
    if (n === 1) for (const s of [-1, 1]) put(path(p => p.arc(s * 4.8, -13.2, 2.3, 0, TAU)), hair, 0.8)
    put(path(p => { p.moveTo(-7.2, 4); p.quadraticCurveTo(-7, -2.6, -2.2, -3.2); p.lineTo(2.2, -3.2); p.quadraticCurveTo(7, -2.6, 7.2, 4); p.closePath() }), cloth, 0.9)
    put(path(p => p.ellipse(0, -8, 5.1, 5.2, 0, 0, TAU)), hair, 0.9)
    g.fillStyle = skin
    g.fill(path(p => p.ellipse(0, -7, 4, 3.9, 0, 0, TAU)))
    g.fillStyle = hair
    g.fill(path(p => { p.moveTo(-4.7, -7.4); p.bezierCurveTo(-5, -13.6, 5, -13.6, 4.7, -7.4); p.quadraticCurveTo(3.4, -9.6, 1.6, -9.4); p.quadraticCurveTo(0.6, -8, -0.4, -9.4); p.quadraticCurveTo(-3, -9.6, -4.7, -7.4) }))
    g.fillStyle = '#2a1746'
    for (const s of [-1, 1]) g.fill(path(p => p.ellipse(s * 1.75, -6.5, 0.62, 0.95, 0, 0, TAU)))
    g.fillStyle = lit ? '#ff8fb0' : '#a8719f'
    for (const s of [-1, 1]) g.fill(path(p => p.ellipse(s * 2.7, -5.2, 0.8, 0.45, 0, 0, TAU)))
    g.strokeStyle = '#5b2f56'
    g.lineWidth = 0.55
    g.stroke(path(p => { if (lit) { p.moveTo(-0.9, -5); p.quadraticCurveTo(0, -4, 0.9, -5) } else { p.moveTo(-0.6, -4.7); p.lineTo(0.6, -4.7) } }))
    // ears like hers, on a band; a cap; a bow
    if (n === 0 || n === 4) for (const s of [-1, 1]) put(path(p => { p.moveTo(s * 1.6, -12.6); p.lineTo(s * 4.4, -16); p.lineTo(s * 4.9, -10.8) }), n ? '#ff9ed2' : '#8f83e0', 0.8)
    if (n === 2) { put(path(p => { p.moveTo(-5, -9.6); p.bezierCurveTo(-5, -14.8, 5, -14.8, 5, -9.6); p.closePath() }), '#ff7cc4', 0.9); put(path(p => { p.moveTo(-5.6, -9.4); p.lineTo(6.6, -9.4) }), '#ff7cc4', 1.6) }
    if (n === 3) put(path(p => { p.moveTo(2.4, -12.4); p.lineTo(5.4, -14.8); p.lineTo(5.2, -11); p.lineTo(2.4, -12.4); p.lineTo(-0.2, -14.8); p.lineTo(0, -11); p.closePath() }), '#ffd36e', 0.7)
    // the light of her stick, or the dark of the hall
    g.globalCompositeOperation = 'source-atop'
    const f = g.createLinearGradient(8, -15, -7, 3)
    f.addColorStop(0, lit ? `${c}b8` : 'rgba(24,12,58,.42)')
    f.addColorStop(0.55, lit ? `${c}2e` : 'rgba(24,12,58,.46)')
    f.addColorStop(1, lit ? 'rgba(24,12,58,.34)' : 'rgba(24,12,58,.66)')
    g.fillStyle = f
    g.fillRect(-11, -22, 22, 26)
  })
}
/** Her light stick: a tube with her star at the end. The hand holds it at (0, 0), and it points up. */
export function stick(k: number, c: string, lit: 0 | 1): Sheet {
  return stamp(k, `stick ${c} ${lit}`, 12, 32, g => {
    g.lineCap = 'round'
    const put = (p: Path2D, w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.stroke(p) }
    const tube = path(p => { p.moveTo(0, -1.6); p.lineTo(0, -6.4) }), hold = path(p => { p.moveTo(0, 2); p.lineTo(0, -1) })
    put(tube, 4.2, lit ? blend(c, '#2b1442', 0.45) : '#241a4c')
    put(hold, 3.4, '#241a4c')
    put(hold, 1.7, lit ? '#ffffff' : '#8d80bd')
    put(tube, 2.9, lit ? c : '#6f61a6')
    if (lit) put(tube, 1.3, '#ffffff')
    g.translate(0, -10.6)
    const s = spark(4.5, 0.42)
    g.lineJoin = 'round'
    g.lineWidth = 1.6
    g.strokeStyle = lit ? blend(c, '#2b1442', 0.35) : '#241a4c'
    g.stroke(s)
    g.fillStyle = lit ? '#ffffff' : '#7a6cb0'
    g.fill(s)
    if (lit) { g.globalAlpha = 0.5; g.fillStyle = c; g.fill(spark(4.5, 0.2)); g.globalAlpha = 1 }
  })
}

/** Small stars and hearts that fly up when something is pressed: thrown, slowed by the air, falling. */
export function cheer(g: Pen2D, x: number, y: number, ms: number, seed: number, wide = 60) {
  if (ms < 0 || ms > 900) return
  const u = ms / 1000
  for (let i = 0; i < 16; i++) {
    const r = (sin(seed * 12.9 + i * 78.2) * 43758.5) % 1, q = (sin(seed * 3.7 + i * 41.1) * 24634.6) % 1, a = -PI / 2 + r * 1.15, v = 190 + abs(q) * 130, drag = 3.4, l = (v / drag) * (1 - Math.exp(-drag * u))
    const px = x + cos(a) * l * (wide / 60), py = y + sin(a) * l + 210 * u * u, s = (2.6 + abs(r) * 2.2) * min(1, (900 - ms) / 260)
    g.save()
    g.globalAlpha *= clamp((900 - ms) / 260)
    g.translate(px, py)
    g.rotate(q * 3 + u * 6 * r)
    g.fillStyle = [LIGHT[0], LIGHT[2], '#ffffff', GOLD][i % 4]!
    if (i % 3) g.fill(spark(s, 0.36))
    else heart(g, s * 0.95)
    g.restore()
  }
}
export function heart(g: Pen2D, s: number) {
  g.beginPath()
  g.moveTo(0, s * 0.95)
  g.bezierCurveTo(-s * 1.7, -s * 0.15, -s * 0.95, -s * 1.25, 0, -s * 0.45)
  g.bezierCurveTo(s * 0.95, -s * 1.25, s * 1.7, -s * 0.15, 0, s * 0.95)
  g.fill()
}
