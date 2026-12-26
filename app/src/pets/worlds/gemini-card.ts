// Gemini's card: two drones carry a screen in, and it shows her concert, live. What she does stands
// over the hall; every measure is one row of people, and as much of it as is used holds up its lights.
import { abs, clamp, cos, even, floor, Leaves, max, min, mix, path, Pen, PI, rise, round, say, scaleOf, short, sin, smooth, Swing, TAU, wide } from './ink'
import { beam, charm, cheer, DIM, drone, fan, glow, GOLD, HOT, INK, LIGHT, NAVY, PALE, press, prism, spark, stick, UI } from './gemini-stage'
import type { Box, Card, CardArt, CardFeel, Pen2D } from './world'

const W = 344
const CX = W / 2
/** The screen: its outside, and the picture inside its edge. */
const SW = 304
const SX = CX - SW / 2
const TOP = 43
const RIM = 7.5
const IX = SX + RIM
const IW = SW - 2 * RIM
const IY = TOP + RIM
/** Under it, for the stars that hang from it. */
const BELOW = 25
/** The hall: half the width of its far wall. The nearer something is, the farther from the middle. */
const BACK = 116
const NEAR = IW / 2 / BACK
/** One row of people, and the band of light before it. */
const ROOM = 23
const BAND = 15.5
/** Twenty in a row: two along each side, the others at the far wall. x and size. */
const SEATS = Array.from({ length: 20 }, (_, i) => { const z = i < 2 ? [1.185, 1.07][i]! : i > 17 ? [1.07, 1.185][i - 18]! : 1; return { x: z > 1 ? BACK * z * (i < 9 ? -1 : 1) : -BACK + 14.5 * (i - 1.5), z } })
const SAY = `700 15px ${UI}`
const LESS = `650 13.5px ${UI}`
const NOTE = `500 11.5px ${UI}`
const NAME = `700 13.5px ${UI}`
const WORD = `800 14.5px ${UI}`

type Lines = { s: string; y: number }[]
class Live implements CardArt {
  private readonly kept = new Leaves()
  private card!: Card
  private lines: Lines = []
  private font = SAY
  private detail = ''
  /** How high the picture is, and where the first band lies in it. */
  private high = 0
  private first = 0
  private spots: Record<string, Box> = {}
  private key = ''
  private was: { lines: Lines; font: string; at: number } | null = null
  private read = 0
  /** It hangs on lines: when the drones fly off, it stays behind and swings. */
  private readonly sway = new Swing(0, 74, 3.6)
  private readonly chain = new Swing(0, 92, 2.6)
  private readonly end = new Swing(0, 130, 3.4)
  /** How far every arm is up, and where in its swing it is. */
  private readonly up = new Map<string, number[]>()
  private beat = 0
  private readonly wave = [0, 0, 0]

  plan(g: Pen2D, card: Card) {
    this.card = card
    const info = card.kind === 'info', tea = card.kind === 'rest', room = tea ? 176 : 262, most = 3
    let lines: string[] = [], step = 19
    for (let n = 1; n <= most; n++) {
      this.font = n > 2 && info ? LESS : SAY
      step = n > 2 && info ? 17 : 19
      lines = even(g, card.text, this.font, Array.from({ length: n }, (_, i) => (info && i === n - 1 ? room - 26 : room)), n)
      if (!lines.at(-1)?.endsWith('…') || card.text.endsWith('…')) break
    }
    const top = IY + (tea ? 40 : 30), next = lines.map((s, i) => ({ s, y: top + i * step })), key = `${card.kind} ${card.text}`
    if (this.lines.length && this.key !== key) this.was = { lines: this.lines, font: this.font, at: this.read }
    this.lines = next
    this.key = key
    this.detail = card.detail ? short(g, card.detail, NOTE, IW - 28) : ''
    this.spots = {}
    const end = top + (lines.length - 1) * step
    if (info) {
      this.first = end + 13 + ROOM
      this.high = this.first - IY + (max(1, card.rows.length) - 1) * (ROOM + BAND) + BAND + (this.detail ? 17 : 0)
    } else {
      this.high = (tea ? 124 : end - IY + 92)
      const y = IY + this.high - 77, widths = card.words.map(word => clamp(wide(g, word.name, WORD) + 26, 62, 112)), gap = min(26, (IW - 20 - widths.reduce((q, w) => q + w, 0)) / max(1, widths.length))
      let x = (tea ? CX + 46 : CX) - (widths.reduce((q, w) => q + w, 0) + gap * (widths.length - 1)) / 2
      card.words.forEach((word, i) => { this.spots[word.id] = [x, y, widths[i]!, 48]; x += widths[i]! + gap })
    }
    return { w: W, h: IY + this.high + RIM + BELOW, gap: 5 - BELOW, spots: this.spots }
  }

  draw(g: Pen2D, feel: CardFeel) {
    const P = new Pen(g, 'gemini'), { card } = this, { t, dt, still } = feel, k = scaleOf(g), away = feel.out ?? 0, H = this.high + 2 * RIM, v = still ? 0 : feel.move[0]
    this.read = t
    this.beat += still ? 0 : dt
    // the drones come from afar and brake; they leave the same way
    const come = still ? 1 : 1 - (1 - clamp(t / 260)) ** 2, over = still ? 0 : sin(clamp((t - 200) / 420) * PI) * -2.4, far = min(1, 1 - come + (away / 210) ** 2), fly = far * -13 + over, bob = (i: number) => (still ? 0 : sin(t / 620 + i * 2.1) * 1.1)
    const back = still ? 0 : this.sway.step(clamp(-v / 34, -15, 15), dt), hang = still ? 0 : clamp(this.chain.step(clamp(v / 900, -0.7, 0.7), dt, -this.sway.v * 0.16), -1, 1), end = still ? 0 : clamp(this.end.step(hang * 0.4, dt), -0.8, 0.8)
    const lean = clamp(v / 1500, -0.3, 0.3), dy = Math.round(fly * k) / k, tilt = abs(back) < 0.3 ? 0 : back * 0.0011
    g.save()
    g.globalAlpha = still ? 1 : min(clamp(t / 90), 1 - clamp((away - 120) / 130))
    for (const s of [-1, 1]) {
      const near = 1 - far * 0.72, x = CX + s * (106 + far * 22), y = 17 - far * 12 + over + bob(s < 0 ? 0 : 1) * near
      for (const q of [-1, 1]) { const line = path(p => { p.moveTo(x + q * 3, y + 5); p.lineTo(x + q * 13 + back, TOP + 3 + dy + abs(back) * 0.03) }); P.line(line, 2.3, P.S.out); P.line(line, 0.9, '#cfc4ff') }
      P.at(x, y, 0, near, () => drone(P, 0, 0, lean + (still ? 0 : sin(t / 540 + s) * 0.02), t + s * 40, still))
    }
    // it hangs quite still, so that it can be read
    g.translate(CX + (abs(back) < 0.3 ? 0 : back), TOP + dy)
    g.rotate(tilt)
    g.translate(-CX, -TOP)
    for (const s of [-1, 1]) charm(P, CX + s * (SW / 2 - 15), TOP + H - 1, hang * (s < 0 ? 1 : 0.9), end, 7, 6.6, still ? 0 : t / 700 + s)
    this.kept.put(g, `case ${H}`, 0, 0, W, TOP + H + 16, q => this.case(new Pen(q, 'gemini'), H))
    this.picture(P, feel, k)
    this.kept.put(g, `plate ${card.name} ${card.time}`, 0, 0, W, TOP + 20, q => this.plate(new Pen(q, 'gemini')))
    // the lamp that says it is live
    const [lx, ly] = [SX + 27, TOP + 1.5], u = still ? 0.3 : (t % 1500) / 1500, c = card.kind === 'info' ? LIGHT[0] : card.kind === 'ask' ? GOLD : LIGHT[2]
    P.line(path(p => p.arc(lx, ly, 3 + rise(u) * 5, 0, TAU)), 1.2, c, 1 - u)
    glow(g, k, c, lx, ly, 9, 0.5)
    g.fillStyle = c
    g.beginPath()
    g.arc(lx, ly, 3, 0, TAU)
    g.fill()
    prism(P, SX + SW - 9, TOP + 9, 15, 0.2 + hang * 0.12, still ? 0 : t / 900)
    g.restore()
    return still ? 0 : t < 1500 || away || abs(v) > 1 || !this.sway.rest || !this.chain.rest || (this.was && t - this.was.at < 400) ? 60 : 30
  }

  // ------------------------------------------------------------------------------- what stands still
  private outline(m: number, H: number) {
    const x = SX + m, y = TOP + m, r = SX + SW - m, b = TOP + H - m, c = 14 - m * 0.55
    return path(p => { p.moveTo(x + c, y); p.lineTo(r - c, y); p.lineTo(r, y + c); p.lineTo(r, b - c); p.lineTo(r - c, b); p.lineTo(x + c, b); p.lineTo(x, b - c); p.lineTo(x, y + c); p.closePath() })
  }
  private case(P: Pen, H: number) {
    const { g } = P, box = this.outline(0, H)
    g.save()
    g.shadowColor = 'rgba(20,8,50,.5)'
    g.shadowBlur = 11
    g.shadowOffsetY = 5
    g.fillStyle = NAVY[1]
    g.fill(box)
    g.restore()
    P.lay(box, NAVY[0], { to: NAVY[1], box: [SX, TOP, SX + SW * 0.35, TOP + H], d: 3, w: 1.7 })
    // the golden edge she has on everything
    const seam = this.outline(3.6, H)
    P.line(seam, 2.8, P.S.out)
    P.line(seam, 1.5, '#e5b050')
    P.line(path(p => { p.moveTo(CX - 10, TOP + 3.3); p.lineTo(SX + SW - 30, TOP + 3.3) }), 0.9, '#fff3c6')
    P.line(path(p => { p.moveTo(SX + 3.4, TOP + 40); p.lineTo(SX + 3.4, TOP + H - 40) }), 0.8, '#fff3c6', 0.8)
    g.fillStyle = INK
    g.fill(this.outline(RIM - 0.6, H))
  }
  private plate(P: Pen) {
    const { g } = P, { card } = this, x = SX + 14, y = TOP - 9.5, a = wide(g, card.name, NAME), b = card.time ? wide(g, card.time, `500 12px ${UI}`) + 9 : 0, w = 22 + a + b + 13, h = 22, s = 6
    const box = path(p => { p.moveTo(x + s, y); p.lineTo(x + w + s, y); p.lineTo(x + w - s, y + h); p.lineTo(x - s, y + h); p.closePath() })
    P.lay(box, '#7a63dc', { to: '#40318e', box: [0, y, 0, y + h], d: 2, w: 1.5 })
    P.line(path(p => { p.moveTo(x + s + 1, y + 2.4); p.lineTo(x + w + s - 4, y + 2.4) }), 1.2, '#ffe3a0', 0.95)
    P.line(path(p => { p.moveTo(x - s + 4, y + h - 2.3); p.lineTo(x + w - s - 1, y + h - 2.3) }), 1, '#d9a548', 0.9)
    say(g, card.name, x + 22, y + 15.8, NAME, '#ffffff')
    if (b) say(g, card.time, x + 22 + a + 9, y + 15.6, `500 12px ${UI}`, PALE)
  }
  /** The empty hall: far wall, sides, the frame with the lamps under its roof. */
  private hall(g: Pen2D) {
    const P = new Pen(g, 'gemini'), H = this.high, y0 = IY, y1 = IY + H, f = g.createLinearGradient(0, y0, 0, y1)
    f.addColorStop(0, '#110a31')
    f.addColorStop(0.5, '#2c1766')
    f.addColorStop(1, '#4a2180')
    g.fillStyle = f
    g.fillRect(IX, y0, IW, H)
    for (const [x, y, r, c] of [[CX - 96, y0 + H * 0.55, 120, '255,82,186'], [CX + 100, y0 + H * 0.45, 130, '70,150,255']] as const) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},.3)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(IX, y0, IW, H) }
    // the roof runs towards us; a frame for the lamps crosses it
    for (const s of [-1, 1]) { g.fillStyle = 'rgba(12,6,36,.34)'; g.fill(path(p => { p.moveTo(CX + s * IW / 2, y0); p.lineTo(CX + s * BACK, y0 + 14); p.lineTo(CX + s * BACK, y1); p.lineTo(CX + s * IW / 2, y1); p.closePath() })) }
    P.line(path(p => { p.moveTo(IX, y0 + 3.5); p.lineTo(IX + IW, y0 + 3.5); p.moveTo(IX, y0 + 9); p.lineTo(IX + IW, y0 + 9); for (let i = 0; i < 32; i++) { const x = IX + (i * IW) / 32; p.moveTo(x, y0 + (i % 2 ? 3.5 : 9)); p.lineTo(x + IW / 32, y0 + (i % 2 ? 9 : 3.5)) } }), 0.7, '#8d7fe0', 0.42)
  }

  // ------------------------------------------------------------------------------------ the picture
  private picture(P: Pen, feel: CardFeel, k: number) {
    const { g } = P, { card } = this, { t, still, out } = feel, H = this.high, on = still ? 1 : rise((t - 50) / 190) * (1 - clamp((out ?? 0) / 90)), inside = this.outline(RIM, H + 2 * RIM)
    if (on < 0.01) return
    g.save()
    g.clip(inside)
    // it comes on as a screen does: a bright line first, then the whole picture
    if (on < 1) g.clip(path(p => p.rect(IX, IY + (H / 2) * (1 - on), IW, H * on)))
    this.kept.put(g, `hall ${H}`, 0, 0, W, IY + H + 4, q => this.hall(q))
    const lamps = [-122, -66, 0, 66, 122]
    lamps.forEach((x, i) => { const c = LIGHT[(i + 1) % 3]!, a = (still ? 0 : 0.34 * sin(t / 1500 + i * 1.25)) + (x > 0 ? -0.12 : x < 0 ? 0.12 : 0); beam(g, CX + x, IY + 7, a, H * 0.98 + 24, 0.115, c, 0.3); glow(g, k, c, CX + x, IY + 7, 8, 0.8) })
    if (card.kind === 'info') this.rows(P, feel, k)
    else this.near(P, feel, k)
    // it is darker behind the words
    this.kept.put(g, `calm ${this.key} ${this.lines.length}`, 0, 0, W, IY + H, q => {
      const y = (this.lines[0]!.y + this.lines.at(-1)!.y) / 2 - 5, h = (this.lines.length * 19) / 2 + 13, cx = card.kind === 'rest' ? CX + 46 : CX, w = max(...this.lines.map(l => wide(q, l.s, this.font))) / 2 + 26
      q.translate(cx, y)
      q.scale(w, h)
      const c = q.createRadialGradient(0, 0, 0.1, 0, 0, 1)
      c.addColorStop(0, 'rgba(16,8,44,.82)')
      c.addColorStop(0.6, 'rgba(16,8,44,.62)')
      c.addColorStop(1, 'rgba(16,8,44,0)')
      q.fillStyle = c
      q.fillRect(-1, -1, 2, 2)
    })
    this.words(P, feel)
    if (on < 1) { g.fillStyle = `rgba(255,240,255,${0.85 * (1 - on)})`; g.fillRect(IX, IY, IW, H) }
    // light falls across the glass
    g.fillStyle = 'rgba(255,255,255,.05)'
    g.fill(path(p => { p.moveTo(IX + IW * 0.6, IY); p.lineTo(IX + IW * 0.78, IY); p.lineTo(IX + IW * 0.52, IY + H); p.lineTo(IX + IW * 0.34, IY + H); p.closePath() }))
    g.restore()
  }
  /** At a change a bar of light runs across, and behind it stands the new text. */
  private words(P: Pen, { t, still }: CardFeel) {
    const { g } = P, cx = this.card.kind === 'rest' ? CX + 46 : CX, u = this.was && !still ? (t - this.was.at) / 340 : 1
    const write = (lines: Lines, font: string) => { for (const { s, y } of lines) { say(g, s, cx, y + 1.2, font, 'rgba(12,4,36,.85)', { a: 'center' }); say(g, s, cx, y, font, '#ffffff', { a: 'center' }) } }
    if (u >= 1) { this.was = null; write(this.lines, this.font); return }
    const x = mix(IX - 30, IX + IW + 30, smooth(u)), y0 = IY, y1 = IY + this.high, side = (from: number, to: number) => path(p => { p.moveTo(from, y0); p.lineTo(to, y0); p.lineTo(to - 14, y1); p.lineTo(from - 14, y1); p.closePath() })
    g.save()
    g.clip(side(IX - 60, x))
    write(this.lines, this.font)
    g.restore()
    g.save()
    g.clip(side(x, IX + IW + 60))
    write(this.was!.lines, this.was!.font)
    g.restore()
    const f = g.createLinearGradient(x - 26, 0, x + 6, 0)
    f.addColorStop(0, 'rgba(255,120,205,0)')
    f.addColorStop(0.8, 'rgba(255,150,220,.5)')
    f.addColorStop(1, 'rgba(255,255,255,.95)')
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.fillStyle = f
    g.fill(path(p => { p.moveTo(x - 26, y0); p.lineTo(x + 5, y0); p.lineTo(x - 9, y0 + 74); p.lineTo(x - 40, y0 + 74); p.closePath() }))
    g.restore()
  }

  /** A row for every measure: the people, and before them the band with the number. */
  private rows(P: Pen, feel: CardFeel, k: number) {
    const { g } = P, { card } = this, { t, dt, still } = feel, rows = card.rows.length ? card.rows : [null], all = rows.length * (ROOM + BAND)
    // where they would all meet far behind the wall: what lies above it goes up towards us, what lies below goes down
    const eye = this.first - ROOM + all * 0.56, at = (y: number, z: number) => eye + (y - eye) * z
    rows.forEach((row, n) => {
      const y = this.first + n * (ROOM + BAND), used = row?.used ?? null, hot = used !== null && used >= 85, c = hot ? HOT : LIGHT[n % 3]!, now = row && used !== null ? feel.used(row.name) * (still ? 1 : rise((t - 130 - n * 60) / 620)) : 0
      const id = row?.name ?? '', arms = this.up.get(id) ?? SEATS.map(() => 0)
      this.up.set(id, arms)
      this.wave[n] = (this.wave[n] ?? 0) + (still ? 0 : dt / (hot ? 128 : 238))
      const order = [...SEATS.keys()].sort((a, b) => SEATS[a]!.z - SEATS[b]!.z)
      for (const i of order) {
        const { x, z } = SEATS[i]!, goal = clamp(now / 5 - i)
        arms[i] = still ? goal : arms[i]! + (goal - arms[i]!) * (1 - Math.exp(-dt / 65))
        this.one(P, k, CX + x, at(y, z), z, i + n * 7, c, arms[i]!, this.wave[n]! - i * 0.42 + sin(i * 5.1 + n) * 0.35, hot, still)
      }
      this.kept.put(g, `band ${n} ${this.first} ${JSON.stringify(row)} ${card.none} ${c}`, 0, 0, W, IY + this.high, q => this.band(new Pen(q, 'gemini'), y, z => at(y, z), z => at(y + BAND, z), c, row, card.none))
      if (row && used !== null) say(g, `${round(now)}%`, CX - BACK + 41, y + 11.9, `800 13px ${UI}`, blendUp(c), { a: 'right' })
    })
    if (this.detail) this.kept.put(g, `detail ${this.detail} ${this.high}`, 0, 0, W, IY + this.high, q => {
      const y = IY + this.high - 17
      q.fillStyle = 'rgba(16,8,44,.86)'
      q.fillRect(IX, y, IW, 17)
      say(q, this.detail, CX, y + 12, NOTE, DIM, { a: 'center' })
    })
  }
  /** One of them. `r` 0: the stick is down and dark; 1: up, lit, and swinging with the others. */
  private one(P: Pen, k: number, x: number, y: number, z: number, kind: number, c: string, r: number, beat: number, hot: boolean, still: boolean) {
    const { g } = P, lit = r > 0.5 ? 1 : 0, jump = still ? 0 : r * abs(sin(beat)) * (hot ? 2.2 : 0.9), a = r * (still ? 0.16 : sin(beat) * (hot ? 0.5 : 0.36))
    g.save()
    g.translate(x, y - jump * z)
    g.scale(z, z)
    press(g, fan(k, kind, c, lit), k, 0, -8.4)
    if (r < 0.02) { g.restore(); return }
    // from the shoulder up beside the head; not needed, it is down behind the parapet
    const hx = 6.4 + sin(a) * 8.6 * r, hy = mix(9, -3 - cos(a) * 8.4, r)
    P.line(path(p => { p.moveTo(5.4, 1); p.quadraticCurveTo(7.8, mix(4, -5, r), hx, hy) }), 3.3, '#170c36')
    P.line(path(p => { p.moveTo(5.4, 1); p.quadraticCurveTo(7.8, mix(4, -5, r), hx, hy) }), 1.9, lit ? '#8f79d8' : '#4b3d86')
    g.save()
    g.translate(hx, hy)
    g.rotate(a * 1.25)
    g.scale(0.84, 0.84)
    press(g, stick(k, c, lit), k, 0, 0)
    g.restore()
    glow(g, k, c, hx + sin(a * 1.25) * 7, hy - cos(a * 1.25) * 7, 11.5, 0.62 * r)
    g.restore()
  }
  /** The parapet: gold on top, light below, and in the light what can be read. */
  private band(P: Pen, y: number, top: (z: number) => number, low: (z: number) => number, c: string, row: Card['rows'][number] | null, none: string) {
    const { g } = P, body = path(p => { p.moveTo(CX - BACK * NEAR, top(NEAR)); p.lineTo(CX - BACK, y); p.lineTo(CX + BACK, y); p.lineTo(CX + BACK * NEAR, top(NEAR)); p.lineTo(CX + BACK * NEAR, low(NEAR)); p.lineTo(CX + BACK, y + BAND); p.lineTo(CX - BACK, y + BAND); p.lineTo(CX - BACK * NEAR, low(NEAR)); p.closePath() }), rail = path(p => { p.moveTo(CX - BACK * NEAR, top(NEAR)); p.lineTo(CX - BACK, y); p.lineTo(CX + BACK, y); p.lineTo(CX + BACK * NEAR, top(NEAR)) })
    const f = g.createLinearGradient(0, y, 0, y + BAND)
    f.addColorStop(0, '#251654')
    f.addColorStop(1, '#130a30')
    g.fillStyle = f
    g.fill(body)
    g.save()
    g.clip(body)
    // the sides are farther from the light
    for (const s of [-1, 1]) { g.fillStyle = 'rgba(8,3,24,.4)'; g.fill(path(p => { p.moveTo(CX + s * BACK, y - 40); p.lineTo(CX + s * BACK * NEAR, y - 40); p.lineTo(CX + s * BACK * NEAR, y + 60); p.lineTo(CX + s * BACK, y + 60); p.closePath() })) }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = 1.05 + i * 0.066, X = CX + s * BACK * z, a = mix(top(z), low(z), 0.3), b = mix(top(z), low(z), 0.74); P.line(path(p => { p.moveTo(X, a); p.lineTo(X, b) }), 2.2, c, 0.75) }
    g.restore()
    P.line(path(p => { p.moveTo(CX - BACK * NEAR, low(NEAR)); p.lineTo(CX - BACK, y + BAND); p.lineTo(CX + BACK, y + BAND); p.lineTo(CX + BACK * NEAR, low(NEAR)) }), 1.4, INK)
    P.line(rail, 3, INK)
    P.line(rail, 1.6, '#e5b050')
    P.line(path(p => { p.moveTo(CX - BACK, y - 0.5); p.lineTo(CX + BACK, y - 0.5) }), 0.6, '#fff3c6')
    if (!row) { say(g, none, CX, y + 11.8, `600 12.5px ${UI}`, DIM, { a: 'center' }); return }
    say(g, row.name, CX - BACK + (row.used === null ? 8 : 48), y + 11.8, `650 12.5px ${UI}`, '#ffffff')
    say(g, row.note, CX + BACK - 8, y + 11.8, `500 12px ${UI}`, PALE, { a: 'right' })
  }

  // ----------------------------------------------------------------- the first row, near enough to answer
  private near(P: Pen, feel: CardFeel, k: number) {
    const { g } = P, { card } = this, { t, dt, still } = feel, low = IY + this.high, tea = card.kind === 'rest', X = card.words.map(word => this.spots[word.id]![0] + this.spots[word.id]![2] / 2)
    // those behind hold up their lights
    for (let i = 0; i < 13; i++) { const x = IX + 10 + i * 22.4; this.one(P, k, x, low - 1, 1.12, i * 3 + 1, LIGHT[i % 3]!, still ? 1 : rise((t - 120 - i * 30) / 260), (still ? 0 : t / 238) - i * 0.5, false, still) }
    if (tea) this.tea(P, IX + 52, low - 3, feel)
    card.words.forEach((word, i) => {
      const [, y, w] = this.spots[word.id]!, o = feel.over(word.id), d = feel.down(word.id), since = feel.since(word.id), x = X[i]!, come = still ? 1 : rise((t - 120 - i * 55) / 230)
      this.wave[i] = (this.wave[i] ?? 0) + (still ? 0 : dt * mix(1 / 420, 1 / 105, max(o, since < 700 ? 1 : 0)))
      const a = still ? 0 : sin(this.wave[i]! + i * 1.6) * mix(0.045, 0.12, o), lift = (1 - come) * 60 - o * 5 + d * 5 - (since < 700 && !still ? sin(clamp(since / 420) * PI) * 9 : 0)
      const hx = x, hy = low - 27.5 + lift * 0.55
      // she holds it up with both hands
      g.save()
      g.translate(0, (1 - come) * 14)
      g.save()
      g.translate(x, low + 1)
      g.scale(1.45, 1.45)
      press(g, fan(k, [0, 4, 1][i % 3]!, LIGHT[0], 1), k, 0, -8.4)
      g.restore()
      P.at(hx, hy, a, 1, () => this.paper(P, word.name, w, 46, word.main === true, o, feel.focus === word.id, y + 23 - (low - 27.5)))
      for (const s of [-1, 1]) { const arm = path(p => { p.moveTo(x + s * 8.4, low + 1); p.quadraticCurveTo(x + s * 16.5, low - 13, hx + s * 2.6 + sin(a) * -4, hy + (s < 0 ? 0 : 3.6)) }); P.line(arm, 4.9, '#170c36'); P.line(arm, 3, '#8f79d8'); g.fillStyle = '#ffd9d6'; g.beginPath(); g.arc(hx + s * 2, hy + (s < 0 ? 0 : 3.6), 2.7, 0, TAU); g.fill(); g.strokeStyle = '#170c36'; g.lineWidth = 0.9; g.stroke() }
      g.restore()
      if (!still) cheer(g, x, y + 8, since, i + 3, w)
    })
  }
  /** A round paper fan with one thing to say, as they are held up at concerts. */
  private paper(P: Pen, name: string, w: number, h: number, main: boolean, o: number, focus: boolean, cy: number) {
    const { g } = P, a = w / 2, b = h / 2, sheet = path(p => { p.moveTo(0, cy - b); p.bezierCurveTo(a * 0.72, cy - b, a, cy - b * 0.62, a, cy - 1); p.bezierCurveTo(a, cy + b * 0.7, a * 0.5, cy + b, 0, cy + b); p.bezierCurveTo(-a * 0.5, cy + b, -a, cy + b * 0.7, -a, cy - 1); p.bezierCurveTo(-a, cy - b * 0.62, -a * 0.72, cy - b, 0, cy - b); p.closePath() })
    const hold = path(p => p.roundRect(-2.3, cy + b - 3, 4.6, -cy - b + 12, 1.8))
    P.lay(hold, '#ffffff', { to: '#c9b9f2', box: [-3, 0, 3, 0], d: 1.2, w: 1.2 })
    if (o > 0.02 && this.card) { g.save(); g.globalAlpha *= o; g.shadowColor = main ? '#ff62ba' : '#b9a8ff'; g.shadowBlur = 12; g.fillStyle = g.shadowColor; g.fill(sheet); g.restore() }
    P.lay(sheet, main ? '#ff7ac6' : '#ffffff', { to: main ? '#e23d9c' : '#e2d6ff', box: [0, cy - b, 0, cy + b], d: 2.6, w: 1.5, shade: main ? '#8a1f7c' : undefined })
    g.save()
    g.clip(sheet)
    P.line(path(p => { for (let i = -5; i < 6; i++) { p.moveTo(0, cy + b + 6); p.lineTo(i * (a * 0.32), cy - b - 4) } }), 0.7, main ? '#ffc3e6' : '#c3b2f0', 0.55)
    g.restore()
    P.line(path(p => p.ellipse(0, cy, a - 3.4, b - 3.4, 0, 0, TAU)), focus ? 2.4 : 1.2, focus ? '#ffffff' : main ? '#ffe08e' : '#c69bff', focus ? 1 : 0.9)
    if (focus) P.line(sheet, 2.6, GOLD)
    // letters cut out and stuck on, with a white edge
    g.save()
    g.font = WORD
    g.textAlign = 'center'
    g.lineJoin = 'round'
    g.lineWidth = 4.4
    g.strokeStyle = main ? '#5a1160' : '#ffffff'
    g.strokeText(name, 0, cy + 5)
    g.fillStyle = main ? '#ffffff' : '#43279a'
    g.fillText(name, 0, cy + 5)
    g.restore()
  }
  /** Something for the break: taro milk tea. Now and then a pearl goes up the straw. */
  private tea(P: Pen, x: number, low: number, { t, still }: CardFeel) {
    const { g } = P, top = low - 66, cup = path(p => { p.moveTo(x - 22, top); p.lineTo(x + 22, top); p.lineTo(x + 16.5, low - 3); p.quadraticCurveTo(x + 16, low, x + 12, low); p.lineTo(x - 12, low); p.quadraticCurveTo(x - 16, low, x - 16.5, low - 3); p.closePath() }), sx = x + 5, straw = (r: number) => path(p => { p.moveTo(sx + 9, top - 25); p.lineTo(sx - 3, low - 8); void r })
    glow(g, scaleOf(g), '#c79aff', x, low - 34, 52, 0.4)
    P.lay(cup, '#f0ddff', { to: '#b98ae0', box: [0, top, 0, low], d: 2, w: 0 })
    g.save()
    g.clip(cup)
    const f = g.createLinearGradient(0, top + 9, 0, low)
    f.addColorStop(0, '#fff3fb')
    f.addColorStop(0.3, '#e9c4f6')
    f.addColorStop(1, '#a873d8')
    g.fillStyle = f
    g.fillRect(x - 24, top + 8 + (still ? 0 : sin(t / 700) * 0.6), 48, 70)
    P.line(straw(0), 7, '#c04f9a', 0.42)
    for (let i = 0; i < 15; i++) { const px = x - 12 + (i % 6) * 4.8 + (floor(i / 6) % 2) * 2.2, py = low - 4.6 - floor(i / 6) * 4.6; g.fillStyle = '#3a1d52'; g.beginPath(); g.arc(px, py, 2.7, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(px - 0.8, py - 0.9, 0.7, 0, TAU); g.fill() }
    g.restore()
    P.line(cup, 1.6, P.S.out)
    P.line(path(p => { p.moveTo(x - 17.5, top + 14); p.lineTo(x - 13.4, low - 12) }), 2.2, '#ffffff', 0.7)
    // the straw, and what goes up in it
    P.line(path(p => { p.moveTo(sx + 9, top - 25); p.lineTo(sx + 5.4, top) }), 8, P.S.out)
    P.line(path(p => { p.moveTo(sx + 9, top - 25); p.lineTo(sx + 5.4, top) }), 5.6, '#ff8fd0')
    P.line(path(p => { p.moveTo(sx + 7.4, top - 24); p.lineTo(sx + 4, top - 1) }), 1.4, '#ffd9f0')
    if (!still) for (const q of [0, 0.5]) { const u = ((t / 2600 + q) % 1) * 1.5; if (u < 1) { g.fillStyle = '#3a1d52'; g.beginPath(); g.arc(mix(sx - 2, sx + 8.4, u), mix(low - 12, top - 21, u), 2.4, 0, TAU); g.fill() } }
    P.lay(path(p => p.roundRect(x - 24.5, top - 5, 49, 6.6, 3)), '#ffffff', { to: '#cdbcf4', box: [0, top - 5, 0, top + 2], d: 1.6, w: 1.4 })
    P.at(x, low - 34, 0, 1, () => { g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(spark(9, 0.36)); P.line(spark(9, 0.36), 1, '#8a4fc0') })
  }
}
const blendUp = (c: string) => ({ [LIGHT[0]]: '#ff9fd8', [LIGHT[1]]: '#c3b4ff', [LIGHT[2]]: '#8fe9ff', [HOT]: '#ff9a7c' })[c] ?? '#ffffff'

export const card = (): CardArt => new Live()
