// The painted pane, drawn: one place, in layers that lie on one another. Each layer is
// a still picture of its own (its motion plays inside it), so what does not change is
// not drawn again and its loop is not cut: the sky, the building, the floor in the
// making, each of the three, the board. On top lie the controls, which are drawn things
// too: signs, tags, the floors themselves. Pure: strings and numbers, no page.

import type { Girl } from './cast'
import { esc, NAME } from './paint'
import { isDark, type Sky } from './sky'
import { seatsOf } from './pane-house'
import type { HouseFloor, HouseLoop, HouseModel, HouseNews, SidebarTab } from '../types'

// ---------------------------------------------------------------- what comes out

export type Layer = { key: string; source: string; alt: string; x: number; y: number; w: number; h: number }
export type Act = 'approve' | 'pause' | 'decline' | 'new' | 'tab' | 'floor' | 'floors' | 'lines' | 'app' | 'codex' | 'light'
/** `hover`: what shows beneath it, of the same size, while the pointer is on it. */
export type Press = Layer & { label: string; act: Act; id: string; hover: string }
export type Scene = { w: number; h: number; layers: Layer[]; presses: Press[] }

/** Pictures by name, as data addresses. One that is missing is left out of the scene. */
export type Art = Readonly<Record<string, string>>
/** What the person opened, and what has just happened. */
export type SceneView = {
  width: number
  height: number
  sky: Sky
  art: Art
  tabs: readonly SidebarTab[]
  /** Said once: what a press did, or what became of a note. */
  notice: string
  noticeTone: 'plain' | 'good' | 'wait'
  /** The floor whose story is open. */
  floor: string | null
  allFloors: boolean
  allLines: boolean
  /** What has just happened comes before the person's eyes: the floor is laid, those who go up go up, the board unrolls. */
  news: HouseNews
  /** Motion is not wanted. */
  still: boolean
}

// ---------------------------------------------------------------- the hand and the type

const INK = '#43342a', SOFT = '#75624f', PAPER = '#fffaf0', CLAY = '#bc5428', GOOD = '#3f7a3a', BAD = '#a3301b', WAIT = '#96590a'
const OF: Record<string, string> = { claude: '#b04c22', codex: '#6352ad', gemini: '#4353cf', you: '#7c5730' }
type Face = 'text' | 'semi' | 'bold' | 'head'
const FAMILY: Record<Face, string> = {
  text: `font-family="'Segoe UI','Microsoft YaHei UI',sans-serif"`,
  semi: `font-family="'Segoe UI','Microsoft YaHei UI',sans-serif" font-weight="600"`,
  bold: `font-family="'Segoe UI','Microsoft YaHei UI',sans-serif" font-weight="700"`,
  head: `font-family="Georgia,'Microsoft YaHei UI',serif" font-weight="700"`,
}
// hundredths of the size, for the characters 32 to 126, measured from the fonts themselves
const WIDTHS: Record<Face, number[]> = {
  text: [27, 28, 39, 59, 54, 82, 80, 23, 30, 30, 42, 68, 22, 40, 22, 39, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 22, 22, 68, 68, 68, 45, 96, 64, 57, 62, 70, 51, 49, 69, 71, 27, 36, 58, 47, 90, 75, 75, 56, 75, 60, 53, 52, 69, 62, 93, 59, 55, 57, 30, 38, 30, 68, 42, 27, 51, 59, 46, 59, 52, 31, 59, 57, 24, 24, 50, 24, 86, 57, 59, 59, 59, 35, 42, 34, 57, 48, 72, 46, 48, 45, 30, 24, 30, 68],
  semi: [28, 30, 44, 59, 56, 84, 72, 26, 33, 33, 43, 69, 24, 40, 24, 41, 56, 40, 56, 56, 58, 56, 56, 54, 56, 56, 24, 24, 69, 69, 69, 44, 96, 67, 60, 62, 72, 52, 50, 70, 74, 29, 40, 61, 49, 92, 77, 76, 58, 76, 62, 54, 55, 70, 64, 97, 62, 58, 59, 33, 40, 33, 69, 42, 29, 52, 60, 47, 60, 53, 34, 60, 58, 26, 26, 52, 26, 89, 58, 60, 60, 60, 37, 43, 36, 58, 51, 76, 50, 51, 46, 33, 28, 33, 69],
  bold: [28, 33, 49, 59, 58, 87, 85, 29, 37, 37, 46, 71, 27, 40, 27, 44, 58, 58, 58, 58, 58, 58, 58, 58, 58, 58, 27, 27, 71, 71, 71, 44, 95, 70, 64, 62, 74, 53, 52, 71, 77, 32, 44, 65, 51, 96, 79, 76, 61, 76, 65, 56, 59, 72, 67, 100, 66, 61, 61, 37, 44, 37, 71, 42, 31, 54, 62, 48, 62, 54, 38, 62, 60, 28, 28, 56, 28, 92, 60, 61, 62, 62, 40, 44, 39, 60, 54, 80, 55, 54, 48, 37, 33, 37, 71],
  head: [25, 38, 51, 70, 64, 88, 80, 27, 45, 45, 48, 70, 33, 38, 33, 47, 70, 49, 63, 62, 65, 60, 65, 55, 68, 65, 37, 37, 70, 70, 70, 55, 97, 76, 76, 72, 83, 72, 67, 81, 91, 45, 60, 82, 69, 102, 84, 82, 70, 82, 80, 65, 68, 83, 76, 113, 81, 73, 69, 45, 47, 45, 70, 70, 50, 60, 65, 53, 66, 57, 39, 58, 68, 35, 35, 63, 34, 102, 69, 64, 66, 65, 52, 51, 40, 68, 57, 86, 59, 56, 52, 50, 39, 50, 70],
}
const wide = (c: string) => /[ᄀ-ᅟ⺀-鿿가-힯豈-﫿︰-﹏＀-｠￠-￦]|\p{Extended_Pictographic}/u.test(c)
const charWidth = (c: string, face: Face) => (wide(c) ? 100 : (WIDTHS[face][c.charCodeAt(0) - 32] ?? 62))
export const measure = (text: string, size: number, face: Face = 'text') => ([...text].reduce((sum, c) => sum + charWidth(c, face), 0) * size) / 100

/** The text, or as much of it as fits, with a mark that there is more. */
export function clip(text: string, max: number, size: number, face: Face = 'text'): string {
  if (measure(text, size, face) <= max) return text
  const chars = [...text]
  let w = measure('…', size, face), i = 0
  while (i < chars.length && w + measure(chars[i]!, size, face) <= max) w += measure(chars[i++]!, size, face)
  // back to the last whole word, where that costs little
  const cut = chars.slice(0, i).join('')
  const word = cut.lastIndexOf(' ')
  return `${(i < chars.length && chars[i] !== ' ' && word > cut.length * 0.66 ? cut.slice(0, word) : cut).replace(/[\s,;:.–，。、；：-]+$/, '')}…`
}

/** Lines no wider than `max`. A word longer than a line is broken, and so is Chinese, between any two signs. */
export function wrap(text: string, max: number, size: number, face: Face = 'text', most = Number.POSITIVE_INFINITY): string[] {
  const parts = text.match(/[^\s⺀-鿿　-〿＀-￯]+[，。、；：！？）」』]*|[⺀-鿿　-〿＀-￯][，。、；：！？）」』]*|\s+/gu) ?? []
  const out: string[] = []
  let line = ''
  for (const raw of parts) {
    const part = /^\s+$/.test(raw) ? ' ' : raw
    if (measure((line + part).trimEnd(), size, face) <= max) { line += part; continue }
    if (line.trim()) out.push(line.trim())
    line = part.trimStart()
    while (measure(line, size, face) > max) {
      const chars = [...line]
      let i = 1
      while (i < chars.length && measure(chars.slice(0, i + 1).join(''), size, face) <= max) i++
      out.push(chars.slice(0, i).join(''))
      line = chars.slice(i).join('')
    }
  }
  if (line.trim()) out.push(line.trim())
  if (out.length <= most) return out
  const last = out.slice(most - 1).join(' ')
  return [...out.slice(0, most - 1), clip(last, max, size, face)]
}

const n = (v: number) => String(Math.round(v * 10) / 10)
const chance = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const doc = (w: number, h: number, inner: string, box = `0 0 ${n(w)} ${n(h)}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="${box}">${inner}</svg>`
export const CLEAR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'
const words = (x: number, y: number, text: string, size: number, face: Face, fill: string, more = '') =>
  text ? `<text x="${n(x)}" y="${n(y)}" font-size="${size}" ${FAMILY[face]} fill="${fill}" ${more}>${esc(text)}</text>` : ''

/** A box as a hand draws it: nearly straight, no two corners alike, closed. */
function box(x: number, y: number, w: number, h: number, r: number, seed: number, wob = 0.8): string {
  const j = (k: number) => (chance(seed + k, 31) - 0.5) * 2 * wob
  const c = (k: number) => Math.min(r * (0.75 + 0.6 * chance(seed + k, 32)), w / 3, h / 2.2)
  const x1 = x + w, y1 = y + h
  const [a, b, d, e] = [c(1), c(2), c(3), c(4)] as [number, number, number, number]
  return `M${n(x + a)} ${n(y + j(5) * 0.5)}Q${n(x + w * 0.5)} ${n(y + j(6))} ${n(x1 - b)} ${n(y + j(7) * 0.5)}Q${n(x1 + j(8) * 0.3)} ${n(y)} ${n(x1)} ${n(y + b)}Q${n(x1 + j(9))} ${n(y + h * 0.5)} ${n(x1 + j(10) * 0.4)} ${n(y1 - d)}Q${n(x1)} ${n(y1)} ${n(x1 - d)} ${n(y1)}Q${n(x + w * 0.45)} ${n(y1 + j(11))} ${n(x + e)} ${n(y1 + j(12) * 0.5)}Q${n(x)} ${n(y1)} ${n(x)} ${n(y1 - e)}Q${n(x + j(13))} ${n(y + h * 0.5)} ${n(x + j(14) * 0.4)} ${n(y + a)}Q${n(x)} ${n(y)} ${n(x + a)} ${n(y + j(5) * 0.5)}Z`
}
const seedOf = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7)

/** A sheet of paper with its ink edge and the shade it throws. */
function sheet(x: number, y: number, w: number, h: number, seed: string, { fill = PAPER, edge = INK, line = 1.6, shade = 4, r = 5 }: { fill?: string; edge?: string; line?: number; shade?: number; r?: number } = {}): string {
  const d = box(x, y, w, h, r, seedOf(seed))
  return `${shade ? `<path d="${d}" transform="translate(1 ${shade})" fill="#1c1430" opacity=".26"/>` : ''}<path d="${d}" fill="${fill}" stroke="${edge}" stroke-width="${line}" stroke-linejoin="round"/>`
}

// ---------------------------------------------------------------- the sky

/** The picture's own size, and how far down in it the houses stand. */
const SKY = { w: 616, h: 672, ground: 0.818 }
const GRASS: Record<Sky, [light: string, deep: string]> = { dawn: ['#b9c49b', '#7f8c66'], day: ['#a9d48a', '#5f9a4b'], dusk: ['#6d7a7a', '#3f4c50'], night: ['#36566f', '#1b3149'] }
const TOP: Record<Sky, string> = { dawn: '#ccbed9', day: '#b8d7e3', dusk: '#6a5a99', night: '#282e60' }

/** The painting ends as painting does: in the strokes of the brush, never in a frame. */
function brushEdge(w: number, h: number): string {
  const along = Math.max(3, Math.round(w / 110))
  let d = `M12 ${n(5 + 3 * chance(1, 1))}`
  for (let i = 1; i <= along; i++) d += `Q${n(12 + ((i - 0.5) * (w - 24)) / along)} ${n(1 + 5 * chance(i, 2))} ${n(12 + (i * (w - 24)) / along)} ${n(2 + 5 * chance(i, 3))}`
  // each stroke ends where the brush was lifted: a few bristles further, a few less far
  const side = (right: boolean) => {
    const s = right ? 0 : 50
    const pts: [number, number][] = []
    for (let y = 9, i = 0; y < h - 9; i++) {
      const tall = Math.min(h - 9 - y, 12 + 34 * chance(i, s + 4) ** 1.5)
      const lift = 1.5 + 11 * chance(i, s + 6) ** 1.8
      const lean = 5 * (chance(i, s + 7) - 0.5)
      pts.push([lift + 5, y + 0.6])
      const bristles = Math.max(2, Math.round(tall / 7))
      for (let k = 0; k < bristles; k++) pts.push([Math.max(0.5, lift + lean * (k / bristles - 0.5) + 2.6 * chance(i * 9 + k, s + 8)), y + (tall * (k + 0.5)) / bristles])
      y += tall
    }
    const at = pts.map(([x, y]): [number, number] => [right ? w - x : x, y])
    if (!right) at.reverse()
    let out = `L${n(at[0]![0])} ${n(at[0]![1])}`
    for (let i = 1; i < at.length - 1; i++) out += `Q${n(at[i]![0])} ${n(at[i]![1])} ${n((at[i]![0] + at[i + 1]![0]) / 2)} ${n((at[i]![1] + at[i + 1]![1]) / 2)}`
    return out
  }
  d += side(true) + `L${n(w - 12)} ${n(h - 5)}`
  for (let i = along; i >= 1; i--) d += `Q${n(12 + ((i - 0.5) * (w - 24)) / along)} ${n(h - 7 * chance(i, 9))} ${n(12 + ((i - 1) * (w - 24)) / along)} ${n(h - 2 - 5 * chance(i, 10))}`
  return `${d}${side(false)}Z`
}

/** Sun or moon in each picture: its middle and how far it reaches. */
const LIGHT: Record<Sky, [x: number, y: number, r: number]> = { dawn: [226, 462, 44], day: [385, 77, 34], dusk: [388, 466, 46], night: [404, 110, 36] }

/** `board`: what hangs before the sky, from where to where down. */
function skyLayer(w: number, h: number, ground: number, sky: Sky, art: Art, board: [number, number]): Layer {
  const [lx, ly, lr] = LIGHT[sky], low = SKY.h * SKY.ground, high = ly > SKY.h / 2
  let s = Math.max(ground / low, (h - ground) / (SKY.h - low), w / SKY.w)
  // the sun or the moon is never seen in a scrap: it is whole over the hills, or right behind the board, or above the picture
  if (!high && (ground - (low - ly + lr) * s < board[0] || ground - (low - ly - lr) * s > board[1])) s = Math.max(s, ground / (low - ly - lr))
  const iw = SKY.w * s, ih = SKY.h * s
  const x0 = Math.min(0, Math.max(w - iw, Math.max(24 - (lx - lr) * s, Math.min(w - 24 - (lx + lr) * s, (w - iw) / 2))))
  const inner =
    `<clipPath id="e"><path d="${brushEdge(w, h)}"/></clipPath><g clip-path="url(#e)"><rect width="${w}" height="${n(ground)}" fill="${TOP[sky]}"/><rect y="${n(ground)}" width="${w}" height="${n(h - ground)}" fill="${GRASS[sky][0]}"/>` +
    (art[`sky-${sky}`] ? `<image href="${art[`sky-${sky}`]}" x="${n(x0)}" y="${n(ground - ih * SKY.ground)}" width="${n(iw)}" height="${n(ih)}" preserveAspectRatio="none"/>` : '') + '</g>'
  return { key: 'sky', source: doc(w, h, inner), alt: '', x: 0, y: 0, w, h }
}

// ---------------------------------------------------------------- the building

/** A floor's picture: 720 by 160 with a margin of 24 and 14. */
const FLOOR = { w: 720, h: 160, px: 24, py: 14 }
const EASE = 'cubic-bezier(.3,.7,.25,1)'
const SETTLE = 'cubic-bezier(.3,1.35,.5,1)'

/** Blades of grass along a line, dark at the foot. */
function grass(x0: number, x1: number, y: number, sky: Sky, seed: number): string {
  const [light, deep] = GRASS[sky]
  let a = '', b = ''
  for (let x = x0, i = 0; x < x1; i++) {
    const tall = 4 + 8 * chance(i, seed)
    const lean = 5 * (chance(i, seed + 1) - 0.5)
    const blade = `M${n(x - 1.4)} ${n(y + 4)}Q${n(x + lean * 0.2)} ${n(y - tall * 0.5)} ${n(x + lean)} ${n(y - tall)}Q${n(x + lean * 0.2 + 1.6)} ${n(y - tall * 0.4)} ${n(x + 1.4)} ${n(y + 4)}Z`
    if (i % 3 === 0) b += blade
    else a += blade
    x += 2.2 + 4.5 * chance(i, seed + 2)
  }
  return `<path d="${b}" fill="${light}"/><path d="${a}" fill="${deep}"/>`
}

/** The strokes a floor is made in: each of them has her own hand. In the picture's own measure. */
const HAND: Record<string, (x0: number, x1: number) => string> = {
  // a broad brush, its hairs running on
  claude(x0, x1) {
    let out = ''
    for (let k = 0; k < 6; k++) {
      const y = 12 + k * 32
      const end = Math.max(x0, x1 + (chance(k, 1) - 0.62) * 62)
      out += `<path d="M${n(x0 - 20)} ${y}L${n(end)} ${n(y + 5 * (chance(k, 3) - 0.5))}" stroke-width="40"/>`
      for (let j = 0; j < 3; j++) out += `<path d="M${n(end)} ${n(y - 12 + j * 11)}l${n(20 + 50 * chance(k * 5 + j, 4))} ${n(3 * (chance(k, j) - 0.5))}" stroke-width="${n(4 + 5 * chance(j, k + 7))}"/>`
    }
    return out
  },
  // a wave, sparks ahead of it
  gpt(x0, x1) {
    let d = `M${n(x0 - 26)} -10`
    for (let y = -10; y <= 198; y += 13) d += `L${n(Math.max(x0, x1 - 14 + 34 * Math.sin((y / 188) * Math.PI) + 5 * Math.sin(y * 0.09)))} ${y}`
    let out = `<path d="${d}L${n(x0 - 26)} 198Z" fill="#fff" stroke="none"/>`
    for (let i = 0; i < 9; i++) {
      const y = 188 * chance(i, 5), x = x1 + 24 + 70 * chance(i, 6), r = 5 + 8 * chance(i, 7)
      out += `<path d="M${n(x)} ${n(y - r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + r)}Q${n(x)} ${n(y)} ${n(x - r)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - r)}Z" fill="#fff" stroke="none"/>`
    }
    return out
  },
  // a ribbon, back and forth
  gemini: (x0, x1) => ribbon(x0, x1, 21, 17, 27),
  // a pencil
  you: (x0, x1) => ribbon(x0, x1, 12, 6, 12),
}
function ribbon(x0: number, x1: number, step: number, slant: number, width: number): string {
  let d = ''
  let x = Math.max(x0 - 18, x1 - 96)
  const from = x
  d = `M${n(x)} 194`
  for (let up = true; x < x1; up = !up) d += `L${n((x += step) + (up ? slant : -slant))} ${up ? -6 : 194}`
  return `<rect x="${n(x0 - 26)}" y="-10" width="${n(Math.max(0, from - x0 + 30))}" height="208" fill="#fff" stroke="none"/><path d="${d}" stroke-width="${width}"/>`
}
/** What of a floor stands, as a mask: in a team each fills her own part. */
function standingMask(who: string, part: number): string {
  const all = who.split('+')
  const one = FLOOR.w / all.length
  return `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="768" height="188"><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${all.map((her, i) => (HAND[her] ?? HAND.claude!)(FLOOR.px + i * one, FLOOR.px + (i + part) * one)).join('')}</g></mask>`
}

type Built = { x: number; w: number; cell: number; beam: number; wall: number; roof: number; ground: number }
/** A floor's picture so that its walls fill x..x+w, y..y+h. */
const wallImage = (href: string, x: number, y: number, w: number, h: number, more = '') => {
  const kx = w / FLOOR.w, ky = h / FLOOR.h
  return `<image href="${href}" x="${n(x - FLOOR.px * kx)}" y="${n(y - FLOOR.py * ky)}" width="${n(768 * kx)}" height="${n(188 * ky)}" preserveAspectRatio="none" ${more}/>`
}

/** The beam over a floor: what was done on it, and how long it took. */
function beam(floor: HouseFloor, x: number, y: number, w: number, h: number, picked: boolean): string {
  const size = h >= 20 ? 13 : 12
  const time = floor.time && w > 215 ? floor.time : ''
  const tw = time ? measure(time, size - 1) + 10 : 0
  return `<path d="M${n(x - 3)} ${n(y + 0.8)}H${n(x + w + 3)}V${n(y + h)}H${n(x - 3)}Z" fill="${picked ? '#ffe3a1' : '#f7ecd8'}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M${n(x - 2)} ${n(y + h - 1.8)}H${n(x + w + 2)}" stroke="#d9c5a2" stroke-width="2"/>` +
    words(x + 7, y + h / 2 + size * 0.34, clip(floor.title, w - 14 - tw, size, 'semi'), size, 'semi', INK) +
    (time ? words(x + w - 7, y + h / 2 + size * 0.34, time, size - 1, 'text', SOFT, 'text-anchor="end"') : '')
}

/** A picture in the pane holds 131,072 letters, and every floor brings a drawing of its own: a tall
 * building is drawn in pieces of this many floors. */
const PIECE = 12

/** The floors that stand. When one has just been laid the rest of it comes in, its beam drops on,
 * and a building that has no more room above goes down by a floor: `goes` is the one that goes
 * under the grass, there till it has gone. */
function towerLayers(stood: readonly HouseFloor[], b: Built, sky: Sky, view: SceneView, goes: HouseFloor | null): Layer[] {
  const floors = goes ? [...stood, goes] : stood
  const out: Layer[] = []
  for (let from = 0; !from || from < floors.length; from += PIECE) out.push(towerPiece(floors, from, b, sky, view, goes !== null))
  return out
}

function towerPiece(floors: readonly HouseFloor[], from: number, b: Built, sky: Sky, view: SceneView, sinks: boolean): Layer {
  const pad = 12
  const last = from + PIECE >= floors.length
  const top = b.roof + from * b.cell - (from ? 0 : 26) - (sinks ? b.cell : 0)
  const x = b.x - pad, w = b.w + pad * 2, h = (last ? b.ground + 14 : b.roof + (from + PIECE) * b.cell) - top
  const laid = view.still || view.news.stands ? null : view.news.laid
  let inner = ''
  for (const [k, floor] of floors.slice(from, from + PIECE).entries()) {
    const i = from + k
    const y = b.roof + i * b.cell
    const href = view.art[`floor-${floor.art}`]
    const isNew = i === 0 && laid?.id === floor.id
    const wall = href ? wallImage(href, b.x, y + b.beam, b.w, b.wall, isNew ? 'class="in"' : '') : `<rect x="${n(b.x)}" y="${n(y + b.beam)}" width="${n(b.w)}" height="${n(b.wall)}" fill="#e9d9bd"/>`
    const over = beam(floor, b.x, y, b.w, b.beam, view.floor === floor.id)
    inner += wall + (isNew ? `<g class="beam">${over}</g>` : over)
  }
  const style = laid && floors[0]?.id === laid.id && (!from || sinks)
    ? `<style>.in{animation:in .32s ${EASE} both}.beam{animation:beam .3s ${SETTLE} .24s both}@keyframes in{from{clip-path:inset(0 ${n((1 - laid.part) * 100)}% 0 0)}to{clip-path:inset(0)}}@keyframes beam{from{transform:translateY(-22px);opacity:0}40%{opacity:1}to{transform:none}}${sinks ? `.all{animation:sink .36s ${SETTLE} .2s both}@keyframes sink{from{transform:translateY(${n(-b.cell)}px)}to{transform:none}}` : ''}</style>`
    : ''
  const [, deep] = GRASS[sky]
  const source = doc(w, h,
    `${style}<clipPath id="g"><rect x="${n(x)}" y="${n(top - b.cell)}" width="${n(w)}" height="${n(b.ground - top + b.cell + 1)}"/></clipPath>` +
    (last ? `<path d="M${n(b.x - 9)} ${n(b.ground + 2)}Q${n(b.x + b.w / 2)} ${n(b.ground - 5)} ${n(b.x + b.w + 9)} ${n(b.ground + 2)}Q${n(b.x + b.w / 2)} ${n(b.ground + 13)} ${n(b.x - 9)} ${n(b.ground + 2)}Z" fill="${deep}" opacity=".55"/>` : '') +
    `<g clip-path="url(#g)"><g class="all">${inner}</g></g>${last && floors.length ? grass(b.x - 7, b.x + b.w + 7, b.ground + 1, sky, 21) : ''}`,
    `${n(x)} ${n(top)} ${n(w)} ${n(h)}`)
  return { key: from ? `tower-${from / PIECE + 1}` : 'tower', source, alt: '', x, y: top, w, h }
}

/** The floor in the making: pale where it is to come, whole as far as it stands. */
function siteLayer(site: NonNullable<HouseModel['site']>, b: Built, view: SceneView): Layer | null {
  const href = view.art[`floor-${site.art}`]
  if (!href) return null
  const kx = b.w / FLOOR.w, ky = b.wall / FLOOR.h
  const w = 768 * kx, h = 188 * ky
  const dark = isDark(view.sky)
  const arrives = !view.still && view.news.site === site.part ? `<style>.s{animation:s .3s ${EASE} ${view.news.laid ? '.42' : '.1'}s both}@keyframes s{from{opacity:0}}</style>` : ''
  const inner =
    `${arrives}${site.part ? standingMask(site.who, site.part / 12) : ''}<g class="s"><image id="p" href="${href}" width="768" height="188" opacity="${dark ? 0.3 : 0.38}"/>` +
    `<rect x="${FLOOR.px}" y="${FLOOR.py}" width="${FLOOR.w}" height="${FLOOR.h}" fill="none" stroke="${dark ? '#e8dcff' : INK}" stroke-width="${n(1.5 / kx)}" stroke-dasharray="${n(7 / kx)} ${n(6 / kx)}" opacity=".6"/>` +
    `${site.part ? `<g mask="url(#m)"><image href="${href}" width="768" height="188"/></g>` : ''}</g>`
  return { key: 'site', source: `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 768 188" preserveAspectRatio="none">${inner}</svg>`, alt: '', x: b.x - FLOOR.px * kx, y: b.roof - b.wall - FLOOR.py * ky, w, h }
}

/** A flag on a roof that is done. With two beside it the wind blows it away from them (`left`). */
function flagLayer(x: number, roof: number, tall: number, still: boolean, raised: boolean, left: boolean): Layer {
  const h = Math.round(tall * 0.8), w = Math.round(h * 0.72)
  const cloth = (a: number, c: number, e: number) => `M12 8C24 ${3 + a} 34 ${13 + a} 60 ${6 + c}C55 ${17 + c} 56 ${24 + c} 60 ${33 + e}C36 ${40 + c} 26 ${29 + a} 12 35Z`
  const shapes = [cloth(0, 0, 0), cloth(4, -4, -2), cloth(-3, 3, 3), cloth(0, 0, 0)]
  const wave = still ? '' : `<animate attributeName="d" values="${shapes.join(';')}" dur="2.8s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.34;.68;1" keySplines=".4 0 .6 1;.4 0 .6 1;.4 0 .6 1"/>`
  // it is run up the pole when the building is done
  const hoist = raised && !still ? `<style>.k{animation:k .26s ${EASE} .4s both}@keyframes k{from{transform:translateY(34px);opacity:0}}.c{animation:c .5s ${SETTLE} .6s both}@keyframes c{from{transform:translateY(58px) scaleY(.3);opacity:0}30%{opacity:1}to{transform:none}}</style>` : ''
  const source = doc(w, h + 3, `${hoist}<g${left ? ' transform="translate(72 0) scale(-1 1)"' : ''}><g class="k" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round"><path d="M11 98C10 66 11 36 10 5" stroke="${INK}" stroke-width="6"/><path d="M11 97C10 66 11 36 10 6" stroke="#c79a63" stroke-width="3"/><g class="c"><path d="${shapes[0]}" fill="#e39a2d" stroke-width="2.4">${wave}</path></g></g></g>`, '0 0 72 103')
  return { key: 'flag', source, alt: '', x: Math.round(left ? x - (w * 50) / 72 : x), y: Math.round(roof - h), w, h: h + 3 }
}

// ---------------------------------------------------------------- the three

/** Where each picture lies about her feet, in hundredths of her height: [x, y, w, h]. */
const BOX: Record<string, [number, number, number, number]> = {
  'claude-work': [-52.0, -109.9, 108.3, 111.4], 'claude-wait': [-44.3, -110.4, 98.4, 111.9], 'claude-rest': [-43.8, -109.9, 97.9, 109.8],
  'claude-done': [-54.6, -131.7, 108.8, 133.1], 'claude-failed': [-82.6, -145.1, 167.3, 146.6], 'claude-paused': [-75.4, -113, 153.3, 114.5],
  'claude-still': [-75.4, -113, 152.8, 114.5], 'claude-failed-still': [-81.6, -145.1, 166.3, 146.6],
  'gpt-work': [-48.4, -114.6, 100.0, 116.0], 'gpt-rest': [-47.9, -114.1, 97.4, 111.4], 'gpt-done': [-55.1, -157.6, 105.2, 159],
  'gpt-failed': [-61.9, -114.1, 109.3, 116.0], 'gpt-paused': [-45.3, -157.6, 129.5, 159],
  'gpt-still': [-45.3, -157.6, 129.5, 159], 'gpt-failed-still': [-53.1, -114.1, 100, 115.5],
  'gemini-work': [-44.1, -110.4, 97.9, 112.4], 'gemini-wait': [-36.9, -112, 97.4, 114], 'gemini-rest': [-43.6, -109.9, 95.8, 109.8],
  'gemini-done': [-87.1, -149.3, 176.6, 151.3], 'gemini-failed': [-92.8, -147.7, 191.7, 152.3], 'gemini-paused': [-44.1, -111, 97.4, 112.9],
  'gemini-still': [-42, -108.4, 94.8, 110.3], 'gemini-failed-still': [-92.8, -146.7, 191.7, 151.3],
}
/** The picture for what she does. GPT's way of waiting is to stand by. */
export function loopName(who: Girl, loop: HouseLoop, still: boolean): string {
  // where nothing may move, everybody holds still, in one picture
  if (still) return loop === 'failed' ? `${who}-failed-still` : `${who}-still`
  return who === 'gpt' && loop === 'wait' ? 'gpt-rest' : `${who}-${loop}`
}
/** Every picture a model needs. */
export function artOf(m: HouseModel, sky: Sky, still: boolean): string[] {
  return [...new Set([`sky-${sky}`, ...m.floors.map(floor => `floor-${floor.art}`), ...(m.site ? [`floor-${m.site.art}`] : []), ...m.girls.map(one => loopName(one.who, one.loop, still))])]
}

/** How she comes to stand where she stands now: up onto the floor just laid (`rise` px higher than
 * before), or down from it onto the grass; `new`: somebody else stood there. */
type Entrance = { way: 'up'; rise: number; new: boolean } | { way: 'down' }

function girlLayer(who: Girl, loop: HouseLoop, x: number, foot: number, tall: number, W: number, view: SceneView, comes: Entrance | null, up: boolean): Layer | null {
  const name = loopName(who, loop, view.still)
  const href = view.art[name]
  if (!href) return null
  const [bx, by, bw, bh] = BOX[name] ?? BOX[`${who}-rest`]!
  const k = tall / 100
  const rise = comes?.way === 'up' ? comes.rise : 0
  const drop = Math.round(tall * 0.7)
  // room above for the jump and below for where it starts, and never past the painting's edge
  const lift = comes ? (comes.way === 'up' ? 16 : drop) : 0
  const under = Math.max(4, (by + bh) * k)
  const x0 = Math.max(4, x + bx * k), x1 = Math.min(W - 4, x + (bx + bw) * k)
  const y0 = foot + by * k - lift, h = -by * k + lift + under + rise
  const shade = `<path d="M${n(x - 17 * k)} ${n(foot)}Q${n(x)} ${n(foot - 4.5 * k)} ${n(x + 19 * k)} ${n(foot)}Q${n(x)} ${n(foot + 4.5 * k)} ${n(x - 17 * k)} ${n(foot)}Z" fill="${up ? '#1c1430' : GRASS[view.sky][1]}" opacity="${up ? 0.3 : 0.75}"/>`
  const at = `transform-origin:${n(x)}px ${n(foot)}px`
  // she gathers herself, jumps, and lands softly; a single picture still breathes; one who is held stands still
  const style =
    comes?.way === 'up'
      ? `<style>.h{${at};animation:h .62s both${comes.new ? ',i .1s both' : ''}}.f{animation:f .62s both}@keyframes i{from{opacity:0}}@keyframes h{0%,16%{transform:translateY(${n(rise)}px)}30%{transform:translateY(${n(rise)}px) scale(1.05,.92)}66%{transform:translateY(-14px) scale(.98,1.03)}84%{transform:translateY(0) scale(1.04,.95)}100%{transform:none}}@keyframes f{0%,62%{opacity:0}}</style>`
      : comes ? `<style>.h{${at};animation:h .46s both}.f{animation:f .46s both}@keyframes h{0%{transform:translateY(${-drop}px) scale(.97,1.03);opacity:0}25%{opacity:1}58%{transform:none;animation-timing-function:ease-out}74%{transform:scale(1.06,.93)}100%{transform:none}}@keyframes f{0%,30%{opacity:0}}</style>`
      : !view.still && loop === 'failed' ? `<style>.h{${at};animation:h 2.6s ease-in-out infinite alternate}@keyframes h{to{transform:scale(1.004,.982)}}</style>`
      : ''
  const source = doc(x1 - x0, h, `${style}<g class="f">${shade}</g><g class="h"><image href="${href}" x="${n(x + bx * k)}" y="${n(foot + by * k)}" width="${n(bw * k)}" height="${n(bh * k)}"/></g>`, `${n(x0)} ${n(y0)} ${n(x1 - x0)} ${n(h)}`)
  return { key: `girl-${who}`, source, alt: '', x: x0, y: y0, w: x1 - x0, h }
}

// ---------------------------------------------------------------- signs

type Sign = { key: string; label: string; /** What stands on it, if that is shorter. */ says?: string; act: Act; id?: string; tone?: 'first' | 'plain' | 'wood' }
/** The room around a thing to press, where the pointer's ring is drawn. */
const RIM = 4
/** The ring around what the pointer is on. */
const ring = (w: number, h: number, r: number, seed: string) =>
  doc(w + RIM * 2, h + RIM * 2, `<path d="${box(1.6, 1.6, w + RIM * 2 - 3.2, h + RIM * 2 - 5.2, r + 3, seedOf(seed), 0.6)}" fill="#ffd873" stroke="${INK}" stroke-width="1.4"/>`)

/** A sign to press: painted clay for the first answer, wood in the meadow, else paper. */
function signLayer(sign: Sign, x: number, y: number, w: number, h: number, late = false, type = h >= 38 ? 16 : h >= 30 ? 14 : 13): Press {
  const first = sign.tone === 'first', wood = sign.tone === 'wood'
  const size = type
  const source = doc(w + RIM * 2, h + 5 + RIM * 2,
    (late ? `<style>.l{animation:l .18s ${EASE} .2s both}@keyframes l{from{opacity:0;transform:translateY(-5px)}}</style>` : '') + '<g class="l">' +
    sheet(1.2, 1.2, w - 3.4, h - 1.6, sign.key, { fill: first ? CLAY : wood ? '#e8c792' : PAPER, edge: first ? '#5d2410' : INK, shade: 3, r: wood ? 3 : 6 }) +
    (wood ? `<path d="M5 ${n(h * 0.3)}Q${n(w * 0.4)} ${n(h * 0.24)} ${n(w * 0.7)} ${n(h * 0.3)}M${n(w * 0.3)} ${n(h * 0.78)}Q${n(w * 0.6)} ${n(h * 0.72)} ${n(w - 8)} ${n(h * 0.78)}" stroke="#cfa669" stroke-width="1.3" fill="none" stroke-linecap="round"/>` : '') +
    (first ? `<path d="M7 ${n(h - 4)}Q${n(w / 2)} ${n(h - 2.6)} ${n(w - 9)} ${n(h - 4)}" stroke="#8f3b18" stroke-width="2" fill="none" stroke-linecap="round"/>` : '') +
    words(w / 2 - 0.5, h / 2 + size * 0.35, sign.says ?? sign.label, size, first ? 'bold' : 'semi', first ? '#fff' : INK, 'text-anchor="middle"') + '</g>',
    `${-RIM} ${-RIM} ${w + RIM * 2} ${h + 5 + RIM * 2}`)
  return { key: sign.key, label: sign.label, act: sign.act, id: sign.id ?? '', source, hover: ring(w - 1, h + 5, wood ? 3 : 6, sign.key), alt: sign.label, x: x - RIM, y: y - RIM, w: w + RIM * 2, h: h + 5 + RIM * 2 }
}
const signWidth = (label: string, size: number, pad: number) => Math.ceil(measure(label, size, 'bold') + pad * 2)

// ---------------------------------------------------------------- the board

type Board = { w: number; h: number; inner: string; presses: Press[]; alt: string }

/** The board over the building says the one thing that matters now, and carries its answers. */
function board(m: HouseModel, w: number, room: number, view: SceneView): Board {
  const pad = w < 260 ? 14 : 18
  const iw = w - pad * 2
  const late = view.news.turned && !view.still
  const small = w < 280
  let y = 16
  let inner = ''
  const said: string[] = []
  const presses: Press[] = []
  const line = (text: string, size: number, face: Face, fill: string, lead: number, x = pad, more = '') => {
    if (!text) return
    y += lead
    inner += words(x, y, text, size, face, fill, more)
    said.push(text)
  }
  const block = (text: string, size: number, face: Face, fill: string, lead: number, most: number) => {
    for (const one of wrap(text, iw, size, face, most)) line(one, size, face, fill, lead)
  }
  const signs = (list: Sign[], h: number) => {
    y += 13
    const gap = 8
    const size = h >= 38 ? 16 : 14
    const need = list.map(one => signWidth(one.label, size, 14))
    const all = need.reduce((a, b) => a + b, gap * (list.length - 1))
    const row = (some: Sign[], widths: number[]) => {
      let x = pad
      some.forEach((one, i) => { presses.push(signLayer(one, x, y, widths[i]!, h, late)); x += widths[i]! + gap })
      y += h + 5
    }
    if (all <= iw && list.length > 1) {
      // the first takes what room is left, up to half
      const first = Math.min(need[0]! + (iw - all), Math.max(need[0]!, iw * 0.5))
      const rest = (iw - first - gap * (list.length - 1)) / (list.length - 1)
      const even = need.slice(1).every(one => one <= rest)
      row(list, [first, ...need.slice(1).map(one => (even ? Math.min(rest, 116) : one))])
    } else if (list.length > 1) {
      row(list.slice(0, 1), [iw])
      y += 9
      row(list.slice(1), list.slice(1).map(() => (iw - gap * (list.length - 2)) / (list.length - 1)))
    } else row(list, [Math.min(iw, Math.max(need[0]!, list[0]!.tone === 'first' ? 170 : 0))])
  }
  const topLine = (text: string, face: Face, fill: string, size = 13) => {
    const count = m.count && m.state !== 'done' ? `${m.count[0]} of ${m.count[1]}` : ''
    const cw = count ? measure(count, 13, 'bold') + 12 : 0
    y += 13
    inner += words(pad, y, clip(text, iw - cw, size, face), size, face, fill) + (count ? words(w - pad, y, count, 13, 'bold', INK, 'text-anchor="end"') : '')
    said.push(text, ...(count ? [`step ${count}`] : []))
  }
  const head = small ? 19 : 21
  const makers = (one: HouseModel['work'][number], limit: number) => {
    const name = NAME[one.who]
    const nw = measure(name, 14, 'bold')
    // where it is too long the unit goes first ("3 of 8 files"), then the count
    const all = [[one.since, one.meter], [one.since, one.meter.split(' ').slice(0, 3).join(' ')], [one.since || one.meter]].map(some => some.filter(Boolean).join(' · '))
    const rest = all.find(some => measure(some, 14) <= limit - nw - 7) ?? all.at(-1)!
    y += 21
    inner += words(pad, y, name, 14, 'bold', OF[one.who] ?? INK) + words(pad + nw + 7, y, clip(rest, limit - nw - 7, 14), 14, 'text', SOFT)
    said.push([name, rest].filter(Boolean).join(' '))
  }

  if (m.state === 'idle') {
    y += 4
    block('What should we build?', small ? 20 : 23, 'head', INK, small ? 24 : 27, 2)
    line(clip(m.foot, iw, 13), 13, 'text', SOFT, 22)
    signs([{ key: 'new-workflow', label: 'New workflow', act: 'new', tone: 'first' }], 40)
  } else if (m.state === 'done') {
    if (m.fell) topLine('It stopped', 'bold', BAD, 14)
    else topLine('Finished', 'bold', GOOD, 14)
    block(m.title, head + 1, 'head', INK, head + 6, 2)
    if (m.words) { y += 3; block(m.words, 14, 'text', INK, 19, 4) }
    line(clip(m.foot, iw, 13), 13, 'text', SOFT, 22)
    signs([{ key: 'new-workflow', label: 'New workflow', act: 'new' }], 34)
  } else if (m.ask) {
    const ask = m.ask
    topLine('Your turn', 'bold', WAIT, 14)
    block(ask.title, small ? 20 : 24, 'head', INK, small ? 25 : 30, 3)
    if (ask.summary) { y += 3; block(ask.summary, 14, 'text', INK, 19, 3) }
    const time = ask.noAuto ? 'Waits for your yes' : ask.paused ? 'Paused, it waits for you' : ask.left ? `Goes on by itself in ${ask.left}` : ''
    line(clip(time, iw, 14, 'semi'), 14, 'semi', WAIT, 24)
    signs([
      { key: 'gate-approve', label: ask.noAuto ? 'Yes' : 'Approve', act: 'approve', tone: 'first' },
      ...(ask.noAuto ? [] : [{ key: 'gate-pause', label: ask.paused ? 'Resume' : 'Pause', act: 'pause' as const }]),
      { key: 'gate-decline', label: ask.noAuto ? 'Not now' : 'Decline', act: 'decline' },
    ], 42)
    // under the answers what it is about, as much as there is room for; the rest at a press
    const lines: { text: string; mark: string; face: Face; ink: string; x: number; lead: number }[] = []
    const choices: typeof lines = []
    for (const one of ask.points) {
      const x = one.kind === 'head' || one.kind === 'line' ? 0 : 23
      const face: Face = one.kind === 'head' ? 'bold' : 'text'
      const ink = one.kind === 'choice' ? WAIT : one.who.length === 1 ? OF[one.who[0]!]! : INK
      wrap(one.text, iw - x, 14, face).forEach((text, i) => (one.kind === 'choice' ? choices : lines).push({ text, mark: i ? '' : one.mark, face, ink, x, lead: i ? 18 : one.kind === 'head' ? 25 : 21 }))
    }
    if (ask.points.length) y += 6
    const fits = Math.max(5, Math.floor((room - y - 30) / 20) - choices.length)
    let cut = !view.allLines && lines.length > fits + 1 ? fits : lines.length
    // a point is shown whole or not at all, and no heading alone
    while (cut > 0 && cut < lines.length && (lines[cut]!.lead === 18 || lines[cut - 1]?.face === 'bold')) cut--
    // what is still open to choose is always there
    for (const one of [...lines.slice(0, cut), ...choices]) {
      y += one.lead
      inner += words(pad, y, one.mark, 14, 'bold', one.ink) + words(pad + one.x, y, one.text, 14, one.face, INK)
    }
    said.push(...ask.points.map(one => [one.mark, one.text].filter(Boolean).join(' ')))
    if (cut < lines.length || view.allLines) {
      const label = view.allLines ? 'Less' : 'All of it'
      const lw = Math.ceil(measure(label, 14, 'semi') + 6)
      const source = doc(lw, 22, `${words(2, 16, label, 14, 'semi', CLAY)}<path d="M2 19.5Q${n(lw / 2)} 21 ${n(lw - 3)} 19.2" stroke="${CLAY}" stroke-width="1.2" fill="none"/>`)
      presses.push({ key: 'all-lines', label, act: 'lines', id: '', source, hover: doc(lw, 22, `<path d="M0 3H${n(lw)}V20H0Z" fill="#ffe9b0"/>`), alt: label, x: pad - 2, y: y + 7, w: lw, h: 22 })
      y += 28
    }
  } else {
    const paused = m.state === 'paused', failed = m.state === 'failed'
    topLine(m.title, 'semi', SOFT)
    if (paused) line('Paused', 14, 'bold', WAIT, 22)
    if (failed) line('It did not work', 14, 'bold', BAD, 22)
    const list = m.work.slice(0, 3)
    const label = paused ? 'Resume' : 'Pause'
    const pw = signWidth(label, 14, 12)
    let titleEnd = 0
    list.forEach((one, i) => {
      if (i) y += 7
      const size = list.length > 1 ? head - 3 : head
      block(one.title, size, 'head', INK, size + 6, list.length > 1 ? 1 : 3)
      titleEnd = y
      makers(one, iw)
    })
    // the sign to stop it hangs at the lower right: beside the last lines where they leave it room, else below
    const last = list.at(-1)!
    const crowded = measure(`${NAME[last.who]}  ${[last.since, last.meter].filter(Boolean).join(' · ')}`, 14, 'semi') > iw - pw - 6
    if (m.work.length > 3) line(`and ${m.work.length - 3} more`, 13, 'text', SOFT, 19)
    if (list.length === 1 && last.now && !paused) line(clip(last.now, iw - pw - 8, 13), 13, 'text', SOFT, 19)
    else if (crowded && !paused) y += 19
    if (failed && m.words) { y += 2; block(m.words, 14, 'text', INK, 19, 3) }
    if (paused) signs([{ key: 'flow-pause', label, act: 'pause', tone: 'first' }], 38)
    else {
      // it hangs at the lower right, beside the last lines
      const py = failed && m.words ? y + 9 : Math.max(titleEnd + 11, y - (crowded ? 12 : 24))
      presses.push(signLayer({ key: 'flow-pause', label, act: 'pause' }, w - pad - pw + 4, py, pw, 30, late))
      y = Math.max(y, py + 32)
    }
  }
  if (view.notice) {
    y += 6
    inner += `<path d="M${pad} ${n(y)}H${n(w - pad)}" stroke="#dccbb4" stroke-width="1.2"/>`
    const tone = view.noticeTone === 'good' ? GOOD : view.noticeTone === 'wait' ? WAIT : INK
    for (const one of wrap(view.notice, iw, 13, 'semi', 2)) line(one, 13, 'semi', tone, 18)
  }
  const h = Math.round(y + 17)
  return { w, h, inner, presses, alt: said.filter(Boolean).join('. ') }
}

/** The paper it is written on, hung up between two rods. */
function banner({ w, h, inner }: Board, x: number, y: number, asks: boolean, unrolls: boolean): string {
  const style = unrolls ? `<style>.p{animation:p .3s ${EASE} both}.r{animation:r .3s ${EASE} both}@keyframes p{from{clip-path:inset(0 -9px ${n(h - 54)}px -9px)}to{clip-path:inset(0 -9px 0 -9px)}}@keyframes r{from{transform:translateY(${n(54 - h)}px)}}</style>` : ''
  const paper = box(x + 3, y + 2, w - 6, h - 4, 1, 5, 1)
  const rod = (at: number) =>
    `<path d="M${n(x - 3)} ${n(at)}Q${n(x + w / 2)} ${n(at - 1)} ${n(x + w + 3)} ${n(at)}" stroke="${INK}" stroke-width="8.4"/><path d="M${n(x - 3)} ${n(at)}Q${n(x + w / 2)} ${n(at - 1)} ${n(x + w + 3)} ${n(at)}" stroke="${asks ? '#e39a2d' : '#b98652'}" stroke-width="5.4"/><path d="M${n(x)} ${n(at - 1.4)}H${n(x + w - 4)}" stroke="#fff" stroke-width="1.1" opacity=".38"/>`
  const ropes = [x + w * 0.14, x + w * 0.86].map(at => `<path d="M${n(at)} -4V${n(y)}" stroke="${INK}" stroke-width="3.6"/><path d="M${n(at)} -4V${n(y)}" stroke="#d2ad7b" stroke-width="1.9" stroke-dasharray="3.2 1.4"/><path d="M${n(at - 3.4)} ${n(y - 1)}h6.8" stroke="${INK}" stroke-width="11.4" stroke-linecap="butt"/><path d="M${n(at - 2.2)} ${n(y - 1)}h4.4" stroke="#d2ad7b" stroke-width="8.6" stroke-linecap="butt"/>`).join('')
  return doc(w + 18, y + h + 14,
    `${style}<g class="p"><path d="${paper}" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M${n(x + 6)} ${n(y + 7.5)}H${n(x + w - 6)}" stroke="#e7d8bd" stroke-width="5"/><g transform="translate(${n(x)} ${n(y)})">${inner}</g></g>` +
    `<g fill="none" stroke-linecap="round">${rod(y + 1)}<g class="r">${rod(y + h - 1)}</g>${ropes}</g>`,
    `${n(x - 9)} 0 ${n(w + 18)} ${n(y + h + 14)}`)
}

// ---------------------------------------------------------------- the workflows to choose from

const TAG = 27
/** A tag for each workflow on the line at the top; the one that is open hangs lower and is white. */
function tagRow(tabs: readonly SidebarTab[], w: number): { presses: Press[]; h: number } {
  const presses: Press[] = []
  const gap = 8, x0 = 12, x1 = w - 12
  // two or three on a line; the short names give what they do not need to the long ones
  const per = w < 300 ? 2 : 3
  const natural = (tab: SidebarTab) => measure(tab.title, 12, tab.active ? 'bold' : 'semi') + 33
  let x = x0, y = 11, cap = 0
  tabs.forEach((tab, i) => {
    if (i % per === 0) {
      const line = tabs.slice(i, i + per)
      const room = x1 - x0 - gap * (line.length - 1)
      const widths = line.map(natural).sort((a, b) => a - b)
      let left = room
      cap = widths.reduce((most, one, k) => {
        const share = left / (widths.length - k)
        left -= Math.min(one, share)
        return one > share ? Math.min(most, share) : most
      }, 230)
      if (i) { x = x0; y += TAG + 12 }
    }
    const face: Face = tab.active ? 'bold' : 'semi'
    const name = clip(tab.title, cap - 32, 12, face)
    const tw = Math.floor(Math.min(cap, measure(name, 12, face) + 33))
    const mark =
      tab.mark === 'waiting' ? `<path d="M15 8.5V15" stroke="${WAIT}" stroke-width="2.6"/><path d="M15 19.3v.2" stroke="${WAIT}" stroke-width="3"/>`
      : tab.mark === 'paused' ? `<path d="M12.4 9.5V18.5M17 9.5V18.5" stroke="${WAIT}" stroke-width="2.4"/>`
      : tab.mark === 'done' ? `<path d="M10.4 14.4L13.6 18L19 10" stroke="${GOOD}" stroke-width="2.4"/>`
      : tab.mark === 'fell' ? `<path d="M11 10.2L18.4 17.8M18.200 10L11.200 18" stroke="${BAD}" stroke-width="2.4"/>`
      : `<path d="M11 18.6L17.4 11.6M16.2 9.4L19.4 12.2" stroke="${CLAY}" stroke-width="2.4"/>`
    const source = doc(tw + RIM * 2, TAG + 4 + RIM * 2,
      sheet(1.2, 1.2, tw - 3, TAG - 2, tab.flow, { fill: tab.active ? '#fffdf6' : tab.mark === 'waiting' ? '#ffe3a1' : '#e6d6bb', line: tab.active ? 1.8 : 1.2, shade: 2.5, r: 5 }) +
      `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${mark}</g>${words(25, 18, name, 12, face, tab.active ? INK : '#57442f')}`,
      `${-RIM} ${-RIM} ${tw + RIM * 2} ${TAG + 4 + RIM * 2}`)
    presses.push({ key: `tab-${tab.flow}`, label: tab.title, act: 'tab', id: tab.flow, source, hover: ring(tw - 1, TAG + 4, 5, tab.flow), alt: tab.title, x: x - RIM, y: y - RIM, w: tw + RIM * 2, h: TAG + 4 + RIM * 2 })
    x += tw + gap
  })
  return { presses, h: y + TAG + 4 }
}

// ---------------------------------------------------------------- the story of a floor

function story(floor: HouseFloor, w: number, still: boolean): { h: number; source: string; alt: string } {
  const pad = 14, iw = w - pad * 2
  let y = 10
  let inner = ''
  for (const one of wrap(floor.title, iw, 16, 'head', 3)) inner += words(pad, (y += 21), one, 16, 'head', INK)
  const lanes = floor.who.split('+').map(one => (one === 'gpt' ? 'codex' : one) as 'you' | 'claude' | 'codex' | 'gemini')
  let x = pad
  y += 21
  for (const lane of lanes) {
    inner += words(x, y, NAME[lane], 13, 'bold', OF[lane] ?? INK)
    x += measure(NAME[lane], 13, 'bold') + 8
  }
  inner += words(x, y, floor.time, 13, 'text', SOFT)
  for (const text of floor.lines.slice(0, 5)) {
    y += 3
    for (const one of wrap(text, iw, 13, 'text', 3)) inner += words(pad, (y += 18), one, 13, 'text', INK)
  }
  const h = Math.round(y + 14)
  return { h, source: doc(w, h + 6, `${still ? '' : `<style>.u{transform-origin:50% 0;animation:u .2s ${SETTLE} both}@keyframes u{from{opacity:0;transform:translateY(-8px) scaleY(.8)}}</style>`}<g class="u">${sheet(1.5, 1.5, w - 5, h - 1, `story-${floor.id}`, { shade: 5 })}${inner}</g>`), alt: [floor.title, lanes.map(lane => NAME[lane]).join(' and '), floor.time, ...floor.lines].filter(Boolean).join('. ') }
}

// ---------------------------------------------------------------- all of it

export function houseScene(m: HouseModel, view: SceneView): Scene {
  const W = Math.round(view.width)
  const cx = W / 2
  const { sky } = view
  const layers: Layer[] = []
  const presses: Press[] = []

  // ---- the top: tags, then the board under them
  const tags = view.tabs.length ? tagRow(view.tabs, W) : null
  if (tags) presses.push(...tags.presses)
  const boardY = tags ? tags.h + 12 : 22
  const bw = Math.min(W - 26, 430)
  const bx = Math.round((W - bw) / 2)
  const sheetOf = board(m, bw, view.height - boardY - 250, view)
  const boardEnd = boardY + sheetOf.h

  // ---- how much of the building there is room for
  const tall = Math.round(Math.min(118, Math.max(84, W * 0.27)))
  const width = Math.round(Math.min(400, Math.max(172, W * 0.74)))
  const beamH = width >= 240 ? 21 : 19
  const wall = Math.round((width * FLOOR.h) / FLOOR.w)
  const cell = wall + beamH
  const meadow = m.state === 'idle' && !m.floors.length ? 132 : 118
  const built = m.floors.length > 0 || m.flow !== null
  const flies = (m.state === 'done' || m.state === 'idle') && !m.fell && m.floors.length > 0
  const above = Math.max(tall * 1.22, m.site ? wall + 14 : 0) + 8
  const least = Math.min(m.floors.length, 2)
  const free = view.height - boardEnd - above - meadow
  const show = view.allFloors ? m.floors.length : Math.min(m.floors.length, Math.max(least, Math.floor(free / cell)))
  const H = Math.round(Math.max(view.height, boardEnd + above + meadow + show * cell))
  const ground = H - meadow
  const hidden = m.floors.length - show
  const b: Built = { x: Math.round(cx - width / 2), w: width, cell, beam: beamH, wall, roof: ground - show * cell, ground }
  const stood = m.floors.slice(hidden).reverse()
  const fresh = !view.still && view.news.laid !== null && m.floors.at(-1)?.id === view.news.laid.id
  const sinks = fresh && hidden > 0

  layers.push(skyLayer(W, H, ground, sky, view.art, [boardY, boardEnd]))
  if (built) layers.push(...towerLayers(stood, b, sky, view, sinks ? m.floors[hidden - 1]! : null))
  const seats = seatsOf(m)
  // with all three up there the roof is full: only the foot of its pole would show behind her
  const crowd = seats.filter(seat => seat === 'roof').length
  if (flies && crowd < 3) layers.push(flagLayer(b.x + 14, b.roof, tall, view.still, view.news.turned, crowd === 2))
  if (m.site) {
    const site = siteLayer(m.site, b, view)
    if (site) layers.push(site)
  }

  // ---- the three: at work on the roof, the others on the grass beside the building
  const comes = (who: Girl, loop: HouseLoop): Entrance | null => {
    const way = view.still ? undefined : view.news.moved.find(one => one.who === who && one.loop === loop)?.way
    return !way ? null : way === 'down' ? { way } : { way: 'up', rise: way !== 'up' && sinks ? 0 : cell, new: way !== 'with' }
  }
  const up = m.girls.filter((_, i) => seats[i] === 'roof')
  const gapX = Math.min(width / Math.max(1, up.length), tall * 1.12)
  up.forEach((one, i) => {
    const x = up.length === 1 ? cx + width * 0.17 : cx + (i - (up.length - 1) / 2) * gapX
    const her = girlLayer(one.who, one.loop, x, b.roof + 2, tall, W, view, comes(one.who, one.loop), true)
    if (her) layers.push(her)
  })
  const edge = tall * 0.53
  const apart = Math.min(W * 0.31, tall * 1.45)
  const spots = built
    ? { left: Math.max(edge, b.x - tall * 0.2), right: Math.min(W - edge, b.x + width + tall * 0.2), mid: cx - width * 0.16 }
    : { left: cx - apart, mid: cx, right: cx + apart }
  const foot = ground + (built ? 46 : 36)
  m.girls.forEach((one, i) => {
    const seat = seats[i]!
    if (seat === 'roof') return
    const size = built ? tall * 0.94 : Math.min(tall * 1.3, W - apart * 2 - 10)
    const her = girlLayer(one.who, one.loop, spots[seat], foot + (seat === 'mid' ? (built ? 10 : 8) : 0), size, W, view, comes(one.who, one.loop), false)
    if (her) layers.push(her)
  })

  // ---- the board: a paper banner between two rods, on two ropes from above
  layers.push({ key: 'board', alt: sheetOf.alt, x: bx - 9, y: 0, w: bw + 18, h: boardEnd + 14, source: banner(sheetOf, bx, boardY, m.ask !== null, view.news.turned && !view.still) })
  for (const one of sheetOf.presses) presses.push({ ...one, x: one.x + bx, y: one.y + boardY })

  // ---- the floors open their story at a press
  const picked = view.floor ? stood.findIndex(floor => floor.id === view.floor) : -1
  let covers: [number, number] | null = null
  if (picked >= 0) {
    const w = Math.min(W - 20, Math.max(width + 24, 250))
    const slip = story(stood[picked]!, w, view.still)
    const y0 = b.roof + picked * cell
    const below = y0 + cell + 5
    const y = Math.round(below + slip.h <= H - 56 ? below : Math.max(boardEnd + 6, y0 - slip.h - 9))
    covers = [y, y + slip.h + 6]
    presses.push({ key: 'floor-story', label: slip.alt, act: 'floor', id: stood[picked]!.id, source: slip.source, hover: '', alt: slip.alt, x: Math.round((W - w) / 2), y, w, h: slip.h + 6 })
  }
  const overFloor = doc(width + 6, cell, `<path d="${box(1.5, 1.5, width + 3, cell - 3, 3, 3, 0.4)}" fill="none" stroke="${INK}" stroke-width="4.4"/><path d="${box(1.5, 1.5, width + 3, cell - 3, 3, 3, 0.4)}" fill="none" stroke="#ffcf5c" stroke-width="2.2"/>`)
  stood.forEach((floor, i) => {
    const y = b.roof + i * cell
    if (covers && y < covers[1] && y + cell > covers[0]) return
    const label = [floor.title, floor.who.split('+').map(one => (one === 'gpt' ? 'Codex' : one[0]!.toUpperCase() + one.slice(1))).join(' and '), floor.time].filter(Boolean).join(', ')
    presses.push({ key: `floor-${floor.id}`, label, act: 'floor', id: floor.id, source: CLEAR, hover: overFloor, alt: '', x: b.x - 3, y, w: width + 6, h: cell })
  })

  // ---- the meadow's signs
  const row = H - 47
  const posts: string[] = []
  const plant = (sign: Sign, x: number, y: number, w: number, h: number, type = 13) => {
    posts.push(`<path d="M${n(x + w / 2)} ${n(y + 4)}V${n(y + h + 11)}" stroke="${INK}" stroke-width="6.4" stroke-linecap="round"/><path d="M${n(x + w / 2)} ${n(y + 4)}V${n(y + h + 10)}" stroke="#a87b4c" stroke-width="3.6" stroke-linecap="round"/>${grass(x + w / 2 - 9, x + w / 2 + 9, y + h + 10, sky, Math.round(x))}`)
    presses.push(signLayer({ ...sign, tone: 'wood' }, x, y, w, h, false, type))
  }
  if ((hidden > 0 || (view.allFloors && m.floors.length > least)) && !(covers && covers[1] > ground)) {
    const label = hidden > 0 ? `${hidden} more ${hidden === 1 ? 'floor' : 'floors'}` : 'Fewer floors'
    // in a narrow pane it is as short as the room between the girls
    const says = W < 300 ? label.replace(/ floors?$/, '') : label
    const w = signWidth(says, 13, 11)
    plant({ key: 'all-floors', label, says, act: 'floors' }, Math.round(cx - w / 2), ground + 9, w, 27)
  }
  const list: Sign[] = [
    { key: 'open-app', label: 'Open app', act: 'app' },
    { key: 'ask-codex', label: 'Ask Codex', act: 'codex' },
    { key: 'pane-white', label: isDark(sky) ? 'Day' : 'Night', act: 'light' },
  ]
  const type = W < 240 ? 12 : 13
  const inside = Math.max(4, Math.min(13, (W - 20 - 20 - list.reduce((sum, one) => sum + measure(one.label, type, 'bold'), 0)) / 6))
  const widths = list.map(one => signWidth(one.label, type, inside))
  const gap = Math.max(9, Math.min(26, (W - 20 - widths.reduce((a, c) => a + c, 0)) / 2))
  let x = cx - (widths.reduce((a, c) => a + c, 0) + gap * 2) / 2
  list.forEach((one, i) => { plant(one, Math.round(x), row, widths[i]!, 27, type); x += widths[i]! + gap })
  const py = Math.min(row, ground + 4)
  layers.push({ key: 'posts', source: doc(W, H - py, posts.join(''), `0 ${py} ${W} ${H - py}`), alt: '', x: 0, y: py, w: W, h: H - py })

  return { w: W, h: H, layers, presses }
}
