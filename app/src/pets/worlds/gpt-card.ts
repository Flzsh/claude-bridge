// GPT's card: a small observatory. Under its dome the sun, the earth and the moon go from the left
// horizon to the right one, each as far as its measure is used; what she does stands in the sky.
import { clamp, cos, even, Leaves, max, min, path, Pen, PI, rise, round, say, scaleOf, short, sin, smooth, spring, Swing, TAU, wide } from './ink'
import { body, BODY, bolt, DARK, DIN, EMBER, falling, GLOW, GREY, heavens, knot, night, PORCELAIN, RED, star, tassel, turnSky, type Heavens } from './gpt-sky'
import type { Box, Card, CardArt, CardFeel, Pen2D } from './world'

/** The dome: its middle, the horizon, and how wide and high it is outside. */
const CX = 167
const HOR = 151
const OUT = [153, 138] as const
const RING = 11
const W = 2 * CX
/** The three ways, from the outermost: half their width, their height. */
const WAYS = [[127, 111.5], [109, 94], [91, 76.5]] as const
const SIZE = { sun: 8.6, earth: 7.6, moon: 6.8 }
/** The foot it stands on. */
const FOOT = 7
/** Room under it for the tassels. */
const BELOW = 27
const SAY = `500 14px ${DIN}`
const LESS = `500 13px ${DIN}`
const ASK = `500 15px ${DIN}`
const NOTE = `400 11.5px ${DIN}`
const WORD = `600 14.5px ${DIN}`

/** The point on a way: 0 the left horizon, 1 the right one. */
const on = ([a, b]: readonly [number, number], u: number): [number, number] => [CX - a * cos(PI * u), HOR - b * sin(PI * u)]
const half = (a: number, b: number) => path(p => { p.ellipse(CX, HOR, a, b, 0, PI, TAU); p.closePath() })

class Dome implements CardArt {
  private readonly kept = new Leaves()
  private card!: Card
  private lines: { s: string; y: number }[] = []
  private foot = 0
  /** Where each reading stands: every one is as wide as what it says, and the space between them is the same. */
  private cols: number[] = []
  private apart = 0
  private detail = ''
  private font = SAY
  private spots: Record<string, Box> = {}
  private sky: { k: number; all: Heavens } | null = null
  private key = ''
  /** New words come up over the horizon; the old ones have set. */
  private was: { key: string; lines: { s: string; y: number }[]; at: number } | null = null
  private read = 0
  private readonly lean = new Swing(0, 90, 7)
  private readonly slide = new Swing(0, 70, 5.4)
  private readonly chain = new Swing(0, 74, 2.4)
  private readonly thread = new Swing(0, 120, 3.2)

  plan(g: Pen2D, card: Card) {
    this.card = card
    const info = card.kind === 'info', tea = card.kind === 'rest', [a, b] = info ? [83, 68] : [132, 120], step = info ? 17 : 19, most = tea ? 2 : 3
    // as many lines as it needs, each as wide as the dome leaves it
    let lines: string[] = [], ys: number[] = []
    for (let n = 1; n <= most; n++) {
      const mid = info ? 26 : tea ? 58 : 73
      this.font = info ? (n > 2 ? LESS : SAY) : ASK
      ys = Array.from({ length: n }, (_, i) => mid + ((n - 1) / 2 - i) * step - (info ? 2 : 5))
      lines = even(g, card.text, this.font, ys.map(y => 2 * a * Math.sqrt(max(0.05, 1 - ((y + 10) / b) ** 2))), n)
      if (!lines.at(-1)?.endsWith('…') || card.text.endsWith('…')) break
    }
    const next = lines.map((s, i) => ({ s, y: HOR - ys[i]! })), key = `${card.kind} ${card.text}`
    if (this.lines.length && this.key !== key) this.was = { key: this.key, lines: this.lines, at: this.read }
    this.lines = next
    this.key = key
    this.detail = card.detail ? short(g, card.detail, NOTE, 244) : ''
    this.foot = info ? (card.rows.length ? 59 : card.none ? 33 : this.detail ? 14 : 17) + (this.detail ? 16 : 0) : 17
    this.spots = {}
    const broad = card.rows.map(row => (row.used === null ? max(wide(g, row.note, `600 15px ${DIN}`), wide(g, row.name, `600 12px ${DIN}`)) : 17 + max(wide(g, `${round(row.used)}`, `600 19px ${DIN}`) + 12, wide(g, row.name, `600 11.5px ${DIN}`), wide(g, row.note, `400 11px ${DIN}`)))), all = broad.reduce((q, w) => q + w, 0)
    this.apart = min(30, (258 - all) / max(1, broad.length - 1))
    this.cols = broad.map((_, i) => CX - (all + this.apart * (broad.length - 1)) / 2 + broad.slice(0, i).reduce((q, w) => q + w + this.apart, 0))
    const widths = card.words.map(word => wide(g, word.name, WORD) + 40), gap = min(16, (252 - widths.reduce((q, w) => q + w, 0)) / max(1, card.words.length - 1))
    let x = CX - (widths.reduce((q, w) => q + w, 0) + gap * (widths.length - 1)) / 2
    card.words.forEach((word, i) => { this.spots[word.id] = [x, HOR - 41, widths[i]!, 36]; x += widths[i]! + gap })
    return { w: W, h: HOR + this.foot + BELOW, gap: 3 - BELOW, lag: 0.06, spots: this.spots }
  }

  draw(g: Pen2D, feel: CardFeel) {
    const { card } = this, P = new Pen(g, 'gpt'), { t, dt, still } = feel, k = scaleOf(g)
    this.read = t
    if (!this.sky || this.sky.k !== k) this.sky = { k, all: heavens(158, 7, k) }
    const away = feel.out === null ? 0 : feel.out, open = still ? 1 : smooth(t / 270) * (1 - smooth(away / 200)), push = still ? 0 : feel.move[0]
    const lean = still ? 0 : this.lean.step(clamp(-push / 7000, -0.07, 0.07), dt)
    const back = still ? 0 : this.slide.step(clamp(push / 2600, -0.3, 0.3), dt)
    const hang = still ? 0 : clamp(this.chain.step(clamp(push / 1000, -0.7, 0.7), dt), -0.95, 0.95) - lean, end = still ? 0 : clamp(this.thread.step(this.chain.x * 0.4, dt), -0.7, 0.7)
    g.save()
    g.globalAlpha = still ? 1 : min(clamp(t / 70), 1 - clamp((away - 170) / 80))
    const low = HOR + this.foot
    g.translate(CX, low)
    g.rotate(lean)
    g.translate(-CX, -low + (still ? 0 : (1 - rise(t / 170)) * 10))
    this.kept.put(g, `shade ${this.foot}`, 0, 0, W, low + BELOW, q => { q.shadowColor = 'rgba(28,20,60,.42)'; q.shadowBlur = 10; q.shadowOffsetY = 4; q.fillStyle = '#d6cbe9'; q.fill(path(p => p.roundRect(CX - 148, HOR, 296, this.foot - 3, 4))) })
    if (open > 0.002) {
      g.save()
      // it opens from the left, as the shutter of an observatory slides round
      if (open < 1) g.clip(path(p => { p.moveTo(CX, HOR + 1); p.arc(CX, HOR + 1, 420, PI, PI + PI * open); p.closePath() }))
      this.vault(P, feel, back)
      this.kept.put(g, `ring ${card.name} ${card.time}`, 0, 0, W, HOR + 4, q => this.ring(new Pen(q, 'gpt')))
      g.restore()
      if (open < 1) this.arm(P, PI + PI * open)
    }
    this.kept.put(g, `foot ${JSON.stringify([card.rows, card.none, this.detail, card.kind])}`, 0, 0, W, low + BELOW, q => this.base(new Pen(q, 'gpt')))
    if (card.kind === 'info') card.rows.forEach((row, i) => { if (row.used !== null) body(P, BODY[i % 3]!, this.cols[i]! + 6, HOR + FOOT + 13, 5.6, t, -2.5, smooth((row.used - 82) / 6), 0) })
    for (const s of [-1, 1]) tassel(P, CX + s * 143, low - 4, hang * (s < 0 ? 1 : 0.92), end)
    g.restore()
    if (still) return 0
    const moving = t < 1500 || away || !this.lean.rest || !this.slide.rest || !this.chain.rest || (this.was && t - this.was.at < 460)
    return moving ? 60 : card.words.some(word => feel.over(word.id) > 0) ? 30 : 20
  }
  /** The arm that draws the dome open and shut: its edge is never a bare cut. */
  private arm(P: Pen, a: number) {
    const long = 1 / Math.hypot(cos(a) / (OUT[0] + 2), sin(a) / (OUT[1] + 2))
    P.at(CX, HOR + 1, a, 1, () => {
      P.lay(path(p => { p.moveTo(0, -5.5); p.lineTo(long - 5, -3.2); p.lineTo(long, 0); p.lineTo(long - 5, 3.2); p.lineTo(0, 5.5); p.closePath() }), PORCELAIN[0], { to: PORCELAIN[1], box: [0, -5, 0, 5], d: 1.8, w: 1.3 })
      for (let x = 26; x < long - 14; x += 13) P.line(path(p => { p.moveTo(x, -2); p.lineTo(x, 2) }), 0.7, '#5b5278', 0.7)
    })
    P.at(CX + long * cos(a), HOR + 1 + long * sin(a), a, 1, () => star(P.g, 0, 0, 2.4, 1))
  }

  /** The sky, the ways across it, and who is under way. */
  private vault(P: Pen, feel: CardFeel, back: number) {
    const { g } = P, { card } = this, { t, still } = feel, info = card.kind === 'info', inside = half(OUT[0] - RING + 1, OUT[1] - RING + 1)
    g.save()
    g.clip(inside)
    night(g, CX - OUT[0], HOR - OUT[1], 2 * OUT[0], OUT[1])
    turnSky(g, this.sky!.all, CX, HOR, 158, still ? 0.4 : 0.4 + t / 90000 + back * 0.5 + (1 - rise(t / 900)) * -0.7)
    if (!still) falling(g, t, [CX - 120, HOR - 116, 240, 90])
    this.kept.put(g, `ways ${info} ${card.rows.length}`, 0, 0, W, HOR, q => {
      // it is quiet where the words stand
      const [a, b] = info ? [98, 82] : [136, 118], c = q.createRadialGradient(0, 0, 0.2, 0, 0, 1)
      c.addColorStop(0, 'rgba(22,20,70,.86)')
      c.addColorStop(0.72, 'rgba(22,20,70,.66)')
      c.addColorStop(1, 'rgba(22,20,70,0)')
      q.save()
      q.translate(CX, HOR - 4)
      q.scale(a, b)
      q.fillStyle = c
      q.fillRect(-1, -1, 2, 1.1)
      q.restore()
      if (!info) return
      const Q = new Pen(q, 'gpt')
      WAYS.forEach((way, i) => {
        if (card.rows.length && i >= card.rows.length) return
        q.save()
        q.setLineDash([0.1, 4.4])
        Q.line(path(p => p.ellipse(CX, HOR, way[0], way[1], 0, PI, TAU)), 1.3, '#a7a1e6', 0.85)
        q.restore()
      })
    })
    if (info) this.travellers(P, feel, back)
    else if (card.kind === 'rest') this.crescent(P, feel, back)
    else for (const [x, y, m] of [[CX - 118, HOR - 62, 1.5], [CX + 114, HOR - 72, 1.7], [CX - 74, HOR - 104, 1.3], [CX + 70, HOR - 107, 1.4]] as const) star(g, x, y, m * (still ? 1 : 0.9 + 0.12 * sin(t / 420 + x)), 0.95)
    // the words: at a change the old ones set and the new ones rise
    const font = this.font, gone = this.was && !still ? clamp((t - this.was.at) / 420) : 1
    const write = (lines: { s: string; y: number }[], dy: number, a: number) => { if (a > 0) { g.save(); g.globalAlpha *= a; for (const { s, y } of lines) { say(g, s, CX, y + dy + 0.8, font, 'rgba(8,6,36,.8)', { a: 'center' }); say(g, s, CX, y + dy, font, '#ffffff', { a: 'center' }) } g.restore() } }
    if (gone < 1) write(this.was!.lines, smooth(gone * 1.8) * 46, 1 - clamp(gone * 1.9))
    else this.was = null
    write(this.lines, (1 - rise((gone - 0.35) / 0.65)) * 40, clamp((gone - 0.35) * 2.6))
    this.choices(P, feel)
    g.restore()
  }
  private travellers(P: Pen, feel: CardFeel, back: number) {
    const { g } = P, { t, still } = feel, at = this.card.rows.map((row, i) => {
      if (row.used === null || i > 2) return null
      const run = still ? 1 : rise((t - 130 - i * 70) / 860)
      return clamp((feel.used(row.name) / 100) * run - (back * (1 - i * 0.2)) / PI, 0, 1)
    })
    const sun = at[0] === null || at[0] === undefined ? [CX - 90, HOR - 200] : on(WAYS[0], at[0])
    at.forEach((u, i) => {
      if (u === null) return
      const way = WAYS[i]!, hot = smooth((feel.used(this.card.rows[i]!.name) - 82) / 6), c = hot > 0.5 ? EMBER : GLOW[BODY[i]!]
      // the light it leaves behind it
      const n = max(2, Math.ceil(u * 26))
      for (const [w, a] of [[4.6, 0.2], [1.7, 0.95]] as const) for (let j = 0; j < n; j++) {
        const u0 = (u * j) / n, u1 = (u * (j + 1)) / n
        g.strokeStyle = c
        g.globalAlpha = a * (0.12 + 0.88 * ((j + 1) / n) ** 1.6)
        g.lineWidth = w * (0.5 + (0.5 * (j + 1)) / n)
        g.lineCap = 'butt'
        g.beginPath()
        g.ellipse(CX, HOR, way[0], way[1], 0, PI + PI * u0 - (j ? 0.002 : 0), PI + PI * u1)
        g.stroke()
      }
      g.globalAlpha = 1
      g.lineCap = 'round'
    })
    for (const i of [2, 1, 0]) {
      const u = at[i]
      if (u === null || u === undefined) continue
      const [x, y] = on(WAYS[i]!, u), who = BODY[i]!, hot = smooth((feel.used(this.card.rows[i]!.name) - 82) / 6)
      body(P, who, x, y, SIZE[who] * (1 + hot * 0.16) * (still ? 1 : spring(clamp((t - 110 - i * 70) / 300))), t, Math.atan2(sun[1]! - y, sun[0]! - x), hot)
    }
  }
  /** For a break: a moon on a silver thread, and it swings. */
  private crescent(P: Pen, feel: CardFeel, back: number) {
    const { g } = P, a = feel.still ? 0 : back * 1.6 + sin(feel.t / 900) * 0.05, l = 37
    P.at(CX, HOR - OUT[1] + RING, a, 1, () => {
      P.line(path(p => { p.moveTo(0, 0); p.lineTo(0, l - 16) }), 0.9, '#e6e0ff', 0.9)
      const q = g.createRadialGradient(0, l, 4, 0, l, 44)
      q.addColorStop(0, 'rgba(255,240,206,.5)')
      q.addColorStop(1, 'rgba(255,240,206,0)')
      g.fillStyle = q
      g.fillRect(-46, l - 46, 92, 92)
      P.lay(path(p => { p.arc(0, l, 16, -PI * 0.5 - 0.2, PI * 0.78); p.bezierCurveTo(-0.8, l + 8.4, 4.2, l - 7.6, -3.2, l - 15.7); p.closePath() }), '#fff4d6', { d: 3.4, w: 1.3, to: '#f3d79c', box: [-12, l - 18, 14, l + 18], shade: '#b98f5c' })
    })
    for (const [x, y, m] of [[CX - 72, HOR - 74, 1.8], [CX + 66, HOR - 80, 2], [CX + 98, HOR - 40, 1.4], [CX - 104, HOR - 38, 1.5]] as const) star(g, x, y, m * (feel.still ? 1 : 0.88 + 0.14 * sin(feel.t / 520 + x)), 0.95)
  }

  // ------------------------------------------------------------------------- what it is built of
  private ring(P: Pen) {
    const { g } = P, { card } = this, whole = path(p => { p.ellipse(CX, HOR, OUT[0], OUT[1], 0, PI, TAU); p.lineTo(CX + OUT[0] - RING, HOR); p.ellipse(CX, HOR, OUT[0] - RING, OUT[1] - RING, 0, TAU, PI, true); p.closePath() })
    P.lay(whole, PORCELAIN[0], { to: PORCELAIN[1], box: [CX - 90, HOR - 120, CX + 120, HOR], d: 3, w: 1.4 })
    // a hundred parts, every tenth longer
    for (let i = 1; i < 100; i++) {
      const u = i / 100, c = cos(PI * u), s = sin(PI * u), l = i % 10 ? (i % 5 ? 2.4 : 3.8) : 5.8, a0 = OUT[0] - RING + 1.4, b0 = OUT[1] - RING + 1.4
      if (abs2(u) < 0.13) continue
      P.line(path(p => { p.moveTo(CX - a0 * c, HOR - b0 * s); p.lineTo(CX - (a0 + l) * c, HOR - (b0 + l) * s) }), i % 10 ? 0.55 : 1, '#5b5278', i % 10 ? 0.75 : 1)
    }
    // the plate at its crown
    const name = `600 13px ${DIN}`, time = `400 11.5px ${DIN}`, nw = wide(g, card.name, name), tw = card.time ? wide(g, card.time, time) + 7 : 0, w = nw + tw + 26, y = HOR - OUT[1] - 5
    P.lay(path(p => { p.moveTo(CX - w / 2, y + 10); p.lineTo(CX - w / 2 + 7, y); p.lineTo(CX + w / 2 - 7, y); p.lineTo(CX + w / 2, y + 10); p.lineTo(CX + w / 2 - 7, y + 20); p.lineTo(CX - w / 2 + 7, y + 20); p.closePath() }), '#ffffff', { to: '#e2d9f0', box: [0, y, 0, y + 20], d: 2.4, w: 1.3 })
    say(g, card.name, CX - (nw + tw) / 2, y + 14.6, name, DARK)
    if (card.time) say(g, card.time, CX - (nw + tw) / 2 + nw + 7, y + 14.4, time, GREY)
  }
  private base(P: Pen) {
    const { g } = P, { card } = this, h = this.foot, y = HOR, body0 = path(p => { p.moveTo(CX - 147, y + 5); p.lineTo(CX + 147, y + 5); p.lineTo(CX + 150, y + h - 5); p.lineTo(CX - 150, y + h - 5); p.closePath() })
    P.lay(body0, '#fdfbff', { to: '#e4dcf1', box: [0, y, 0, y + h], d: 3, w: 1.4 })
    // scales run in from both ends
    g.save()
    g.clip(body0)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) { const x = CX + s * (149 - i * 7), yy = y + 6 + j * 8 + (i % 2) * 4; P.line(path(p => { p.moveTo(x, yy - 4.4); p.quadraticCurveTo(x - s * 6.6, yy - 2.6, x - s * 7, yy); p.quadraticCurveTo(x - s * 6.6, yy + 2.6, x, yy + 4.4) }), 0.8, '#9d92c4', 0.5 - i * 0.11) }
    g.restore()
    for (const [x, yy, w, k] of [[CX - 154, y - 1, 308, 7], [CX - 154, y + h - 7, 308, 6]] as const) P.lay(path(p => p.roundRect(x, yy, w, k, 2)), '#ffffff', { to: '#cfc4e4', box: [0, yy, 0, yy + k], d: 1.6, w: 1.3 })
    for (const s of [-1, 1]) knot(P, CX + s * 143, y + h - 3.5, 8.4, s * 0.3)
    if (card.kind !== 'info') return
    if (!card.rows.length) say(g, card.none, CX, y + 21, `500 13px ${DIN}`, GREY, { a: 'center' })
    card.rows.forEach((row, i) => {
      const x = this.cols[i]!, top = y + FOOT
      if (i) { P.line(path(p => { p.moveTo(x - this.apart / 2, top + 5); p.lineTo(x - this.apart / 2, top + 35) }), 0.8, '#a79cca', 0.8) }
      const big = `600 19px ${DIN}`, hot = (row.used ?? 0) >= 85, X = x + 17
      if (row.used === null) { say(g, row.note, x, top + 17, `600 15px ${DIN}`, DARK); say(g, row.name, x, top + 31, `600 12px ${DIN}`, GREY) }
      else {
        const nw = say(g, `${round(row.used)}`, X, top + 19, big, hot ? RED : DARK)
        say(g, '%', X + nw + 2, top + 19, `500 12px ${DIN}`, hot ? RED : GREY)
        say(g, row.name, X, top + 30.5, `600 11.5px ${DIN}`, DARK)
        if (row.note) say(g, row.note, X, top + 41, `400 11px ${DIN}`, GREY)
      }
    })
    if (this.detail) {
      const yy = y + h - 20
      P.line(path(p => { p.moveTo(CX - 128, yy - 1); p.lineTo(CX + 128, yy - 1) }), 0.7, '#a79cca', 0.7)
      say(g, this.detail, CX, yy + 10, NOTE, GREY, { a: 'center' })
    }
  }
  /** What can be said to it: stars low over the horizon, on one line. Pointed at, one is charged and flares up. */
  private choices(P: Pen, feel: CardFeel) {
    const { g } = P, { words } = this.card, { t, still } = feel, y = HOR - 23, X = words.map(word => this.spots[word.id]![0] + 15)
    if (!words.length) return
    const come = still ? 1 : rise((t - 190) / 260)
    // from star to star, and never through a word
    const from = [CX - 132, ...words.map((word, i) => X[i]! + 23 + wide(g, word.name, WORD))], to = [...X.map(x => x - 9), CX + 132], end = CX - 132 + 264 * come
    P.line(path(p => from.forEach((x, i) => { const x1 = min(to[i]!, end); if (x1 > x) { p.moveTo(x, y); p.lineTo(x1, y) } })), 0.9, '#a7a1e6', 0.5)
    words.forEach((word, i) => {
      const x = X[i]!, [bx, , w] = this.spots[word.id]!, o = feel.over(word.id), d = feel.down(word.id), focus = feel.focus === word.id, since = feel.since(word.id), a = still ? 1 : clamp((t - 170 - i * 60) / 160), hue = word.main ? '#ffdc94' : '#c4beff'
      g.save()
      g.globalAlpha *= a
      if (o > 0.05 && !still) { g.save(); g.globalAlpha *= o * 0.9; bolt(g, [x - 15, y - 33], [x, y], t, i + 1, 1.1); bolt(g, [x, y], [x - 5, y + 23], t + 35, i + 5, 0.9); g.restore() }
      star(g, x, y, (word.main ? 3.1 : 2.2) * (1 + o * 0.42 - d * 0.3) * (still ? 1 : 0.95 + 0.06 * sin(t / 300 + i * 2)), 1, hue, 1 + o * 0.3)
      if (since < 420 && !still) { const u = since / 420; P.line(path(p => p.arc(x, y, 5 + rise(u) * 34, 0, TAU)), 2.6 * (1 - u), hue, 1 - u) }
      const c = o > 0.02 || word.main ? '#ffffff' : '#ddd8ff'
      say(g, word.name, bx + 29, y + 5.6, WORD, 'rgba(8,6,36,.85)')
      say(g, word.name, bx + 29, y + 5, WORD, c)
      const l = wide(g, word.name, WORD)
      if (o > 0.02 || focus) P.line(path(p => { p.moveTo(bx + 29, y + 10.5); p.lineTo(bx + 29 + l * (focus ? 1 : o), y + 10.5) }), focus ? 2 : 1.3, hue)
      g.restore()
    })
  }
}
/** How far from the middle, 0 to 1. */
const abs2 = (u: number) => Math.abs(u - 0.5)

export const card = (): CardArt => new Dome()
