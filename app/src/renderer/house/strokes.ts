// How a floor comes to stand in the window: never in blocks, always in the hand of whoever makes it.
// Claude brushes it in, Codex brings it on a wave with stars ahead of it, Gemini sprays it, you scribble it.

/** The floor pictures' own size: a floor of 720 by 160 with its margin. */
const W = 768
const H = 188
const PAD = 24
const WIDE = 2.3

const chance = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const n = (v: number) => v.toFixed(1)
const line = (d: string, w: number) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`
const box = (x0: number, x1: number) => (x1 > x0 ? `<rect x="${n(x0)}" y="-10" width="${n(x1 - x0)}" height="${H + 20}"/>` : '')
/** Points between top and bottom, back and forth, from x to `to`. */
const zigzag = (x: number, to: number, step: (left: number) => number, slant: number) => {
  let d = `M${n(x)} ${H + 6}`
  for (let up = true; x < to; up = !up) {
    x += step(to - x)
    d += `L${n(x + (up ? slant : -slant))} ${up ? -6 : H + 6}`
  }
  return d
}

/** What covers a floor from x0 to x1. */
const HAND: Record<string, (x0: number, x1: number) => string> = {
  claude(x0, x1) {
    let out = ''
    for (let k = 0; k < 7; k++) {
      const y = 12 + k * 27.4
      const end = Math.max(x0, x1 + (chance(k, 1) - 0.62) * 56)
      out += line(`M${n(x0 - 8)} ${n(y)}Q${n((x0 + end) / 2)} ${n(y + 7 * (chance(k, 2) - 0.5))} ${n(end)} ${n(y + 5 * (chance(k, 3) - 0.5))}`, 34)
      // the hairs of the brush run on a little
      for (let j = 0; j < 4; j++) out += line(`M${n(end)} ${n(y - 11 + j * 7.4)}l${n(16 + 48 * chance(k * 5 + j, 4))} ${n(3 * (chance(k, j) - 0.5))}`, 2.6 + 4.6 * chance(j, k + 7))
    }
    return out
  },
  gpt(x0, x1) {
    const crest = (y: number) => Math.max(x0, x1 - 14 + 34 * Math.sin((y / H) * Math.PI) + 5 * Math.sin(y * 0.09))
    let d = `M${n(x0 - 26)} -10`
    for (let y = -10; y <= H + 10; y += 9) d += `L${n(crest(y))} ${y}`
    let out = `<path d="${d}L${n(x0 - 26)} ${H + 10}Z"/>`
    for (let i = 0; i < 30; i++) {
      const y = H * chance(i, 5)
      const far = chance(i, 6) ** 1.4
      const x = crest(y) + 8 + 96 * far
      const r = (i % 3 ? 2.4 : 9) * (1.15 - 0.6 * far)
      out += i % 3 ? `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>` : `<path d="M${n(x)} ${n(y - r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + r)}Q${n(x)} ${n(y)} ${n(x - r)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - r)}Z"/>`
    }
    return out
  },
  gemini(x0, x1) {
    let out = box(x0 - 26, x1 - 74) + line(zigzag(Math.max(x0 - 18, x1 - 92), x1 - 16, () => 21, 17), 25)
    for (let i = 0; i < 44; i++) out += `<circle cx="${n(Math.max(x0, x1 - 26) + 92 * chance(i, 8) ** 1.7)}" cy="${n(H * chance(i, 9))}" r="${n(1.6 + 3.6 * chance(i, 10))}"/>`
    return out
  },
  you(x0, x1) {
    return box(x0 - 26, x1 - 96) + line(zigzag(Math.max(x0 - 18, x1 - 104), x1, left => 8 + 9 * (1 - Math.min(1, left / 104)), 5), 11)
  },
}
const hand = (who: string) => HAND[who] ?? HAND.claude!

/** A drawing as a mask. */
const mask = (width: number, drawn: string) =>
  `url(data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(width)} ${H}" preserveAspectRatio="none">${drawn}</svg>`).replace(/[()']/g, one => `%${one.charCodeAt(0).toString(16)}`)})`

/** A floor in the making, as far as it stands: in a team each fills her own part. */
export function filled(who: string, part: number): string {
  const all = who.split('+')
  const wide = 720 / all.length
  return `mask-image:${mask(W, all.map((one, i) => hand(one)(PAD + i * wide, PAD + (i + part) * wide)).join(''))};mask-size:100% 100%`
}

/** The same floor done: the same hands bring the rest of it, from as far as it stood. */
export function arriving(who: string, src: string, part: number): string {
  const all = who.split('+')
  const edge = (W * WIDE) / 2
  // where the drawing's edge comes to lie on the floor (0 to 1), as a mask's position
  const at = (x: number) => `${(((WIDE / 2 - x) / (WIDE - 1)) * 100).toFixed(1)}%`
  const parts = all.map((one, i) => {
    const from = i / all.length
    const to = (i + 1) / all.length
    const cut = all.length > 1 ? `clip-path:inset(0 ${n((1 - to) * 100)}% 0 ${n(from * 100)}%);` : ''
    return `<img class="laid" src="${src}" alt="" draggable="false" data-s="${cut}--from:${at(part > 0.02 ? from + part * (to - from) : from - 0.15)};--to:${at(to + 0.15)};mask-image:${mask(W * WIDE, hand(one)(-40, edge))}">`
  })
  // its drawing on paper lies there until it is covered
  return `<i class="draft"></i><img class="draft" src="${src}" alt="" draggable="false">` + (all.length > 1 ? `<img class="last" src="${src}" alt="" draggable="false">` : '') + parts.join('')
}
