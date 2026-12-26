// GPT's menu: a window of her observatory. What can be done stands in the sky as constellations; for the
// rest the whole sky turns half round its pole, so that one sinks in the west while the other comes up.
import type { Girl } from '../../../../core/cast'
import { bust, figure } from './faces'
import { Trial } from './feel'
import { body, bolt, DARK, DIM, DIN, falling, GOLD, heavens, jewel, knot, night, PORCELAIN, star, tassel, turnSky, type Heavens } from './gpt-sky'
import { abs, clamp, cos, exp, floor, hypot, Leaves, max, min, mix, path, Pen, PI, rise, say, scaleOf, sin, smooth, Swing, TAU, wide } from './ink'
import type { Box, Faces, Item, MenuArt, MenuFeel, Pages, Pen2D } from './world'

const EDGE = 13
/** The frame, its thickness, how high its arch rises. */
const W = 278
const RIM = 11
const ARCH = 50
const CX = EDGE + W / 2
const TOP = EDGE + 6
const FOOT = 41
const BELOW = 19
const NAME = `600 14px ${DIN}`
const BIG = `600 16.5px ${DIN}`
const VALUE = `600 12.5px ${DIN}`

type Star = { item: Item; x: number; y: number }
/** One of the three as a planet: her angle at the pole, how far from it, how large, how far she leans. */
type Orbit = { a: Swing; q: Swing; k: Swing; r: Swing; z: number; name: number }

export class Observatory implements MenuArt {
  private readonly kept = new Leaves()
  private pages!: Pages
  private who: Girl = 'gpt'
  private faces: Faces = {}
  /** Where the sky ends: the pole lies in the middle of this line. */
  private hor = 0
  private spots: [Record<string, Box>, Record<string, Box>] = [{}, {}]
  private stars: [Star[], Star[]] = [[], []]
  private sky: { k: number; r: number; all: Heavens } | null = null
  private readonly turn = new Swing(0, 150, 17.5)
  private readonly trial = new Trial()
  private readonly orbits = {} as Record<Girl, Orbit>
  /** How far they have come together, and into one line. */
  private met = 0
  private lined = 0
  private to: 0 | 1 = 0
  private readonly aim = { x: new Swing(CX, 520, 34), y: new Swing(200, 520, 34), r: new Swing(11, 420, 26), shown: 0 }
  private readonly chain = new Swing(0, 74, 2.8)
  private readonly labels = new Map<string, { now: string; was: string }>()

  plan(_g: Pen2D, pages: Pages, who: Girl, faces: Faces) {
    this.pages = pages
    this.who = who
    this.faces = faces
    const x = EDGE + RIM, w = W - 2 * RIM, y0 = TOP + RIM, first = pages[0], list = (i: 0 | 1) => pages[i].filter(item => item.kind !== 'girl' && item.kind !== 'size' && item.kind !== 'turn'), one = list(0), two = list(1)
    const rows = one.map(item => ('main' in item && item.main ? 33 : 27.5)), high = max(143 + rows.reduce((a, b) => a + b, 0) + 5, 30 + two.length * 28.6 + 5)
    this.hor = y0 + high
    this.spots = [{}, {}]
    this.stars = [[], []]
    const [a, b] = this.spots
    first.filter(item => item.kind === 'girl').forEach((item, n) => (a[item.id] = [CX - 34 + (n - 1) * 84, y0 + (n === 1 ? 9 : 22), 68, 80]))
    a.size = [x + 42, y0 + 113, w - 88, 28]
    let y = this.hor - 5 - rows.reduce((q, r) => q + r, 0)
    one.forEach((item, n) => { a[item.id] = [x + 4, y, w - 8, rows[n]!]; this.stars[0].push({ item, x: x + [30, 50, 27, 46, 24, 40][n % 6]!, y: y + rows[n]! / 2 }); y += rows[n]! })
    const step = (high - 35) / two.length
    two.forEach((item, n) => { const yy = y0 + 30 + n * step; b[item.id] = [x + 4, yy, w - 8, step]; this.stars[1].push({ item, x: x + 36 + 15 * cos(n * 0.86 - 0.3), y: yy + step / 2 }) })
    for (const i of [0, 1] as const) for (const item of pages[i]) if (item.kind === 'turn') this.spots[i][item.id] = [EDGE + 8, this.hor + 5, W - 16, FOOT - 9]
    for (const item of two) if (item.kind === 'pick') { const had = this.labels.get(item.id); if (!had) this.labels.set(item.id, { now: item.value, was: item.value }); else if (had.now !== item.value) this.labels.set(item.id, { now: item.value, was: had.now }) }
    return { w: W + 2 * EDGE, h: this.hor + FOOT + BELOW, spots: this.spots }
  }

  draw(g: Pen2D, feel: MenuFeel) {
    const P = new Pen(g, 'gpt'), { t, dt, still, to } = feel, k = scaleOf(g), R = Math.ceil(Math.hypot(W / 2, this.hor - TOP))
    if (!this.sky || this.sky.k !== k || this.sky.r !== R) this.sky = { k, r: R, all: heavens(R, 23, k) }
    if (to !== this.to) { this.to = to; this.turn.v += (to ? 1 : -1) * 5; this.chain.v += (to ? 1 : -1) * 5 }
    let a = to * PI
    if (!still) { a = this.turn.step(a, dt); if (abs(a - to * PI) < 0.004 && this.turn.rest) { this.turn.x = a = to * PI; this.turn.v = 0 } }
    this.trial.look(feel, abs(a - to * PI) < 0.2 ? this.pages[to] : [])
    const moving = this.planets(feel)
    const come = still ? 1 : rise(t / 520), hang = still ? 0 : clamp(this.chain.step(0, dt), -0.8, 0.8)
    g.save()
    g.globalAlpha = still ? 1 : clamp(t / 80)
    g.translate(0, still ? 0 : (1 - rise(t / 190)) * 9)
    this.kept.put(g, `shade ${this.hor}`, 0, 0, W + 2 * EDGE, this.hor + FOOT + BELOW, q => { q.shadowColor = 'rgba(28,20,60,.45)'; q.shadowBlur = 10; q.shadowOffsetY = 4; q.fillStyle = '#d6cbe9'; q.fill(this.window(1)); q.fillRect(EDGE + 5, this.hor, W - 10, FOOT - 6) })
    g.save()
    g.clip(this.window(RIM - 1))
    night(g, EDGE, TOP, W, this.hor - TOP)
    turnSky(g, this.sky.all, CX, this.hor, R, still ? 0.3 : 0.3 + t / 120000 + a - (1 - come) * 0.5, still ? 0 : this.turn.v - (t < 300 ? (1 - t / 300) * 3 : 0))
    if (!still) falling(g, t, [EDGE + 30, TOP + 20, W - 60, this.hor - TOP - 90])
    for (const i of [0, 1] as const) {
      const b = a - i * PI
      if (abs(b) > PI * 0.93) continue
      g.save()
      g.translate(CX, this.hor)
      g.rotate(b - (1 - come) * 0.22)
      g.translate(-CX, -this.hor)
      this.page(P, i, feel, abs(b) < 0.5)
      g.restore()
    }
    this.sight(P, feel, abs(a - to * PI) < 0.2)
    g.restore()
    this.kept.put(g, `frame ${this.hor}`, 0, 0, W + 2 * EDGE, this.hor + FOOT + BELOW, q => this.frame(new Pen(q, 'gpt')))
    for (const item of this.pages[to]) if (item.kind === 'turn') this.gate(P, item, feel)
    for (const s of [-1, 1]) tassel(P, CX + s * (W / 2 - 9), this.hor + FOOT - 5, hang * (s < 0 ? 1 : 0.9), hang * 0.5, 0.78)
    g.restore()
    if (still) return 0
    return t < 900 || a !== to * PI || !this.chain.rest || this.aim.shown > 0.01 || moving || this.pages.flat().some(item => feel.since(item.id) < 700) ? 60 : 24
  }
  /** The opening of the frame, `m` px inside its edge. */
  private window(m: number) {
    const w = W / 2 - m, b = ARCH - m * 0.4
    return path(p => { p.moveTo(CX - w, this.hor + 1); p.lineTo(CX - w, TOP + m + b); p.ellipse(CX, TOP + m + b, w, b, 0, PI, TAU); p.lineTo(CX + w, this.hor + 1); p.closePath() })
  }

  // ------------------------------------------------------------------------------ one half of the sky
  private page(P: Pen, i: 0 | 1, feel: MenuFeel, near: boolean) {
    const { g } = P, S = this.stars[i], here = near && feel.to === i, on = (item: Item) => (item.kind === 'switch' ? feel.on(item.id) : item.kind === 'do' && item.off ? 0 : 1)
    this.kept.put(g, `figure ${i} ${S.length} ${this.hor}`, 0, 0, W + 2 * EDGE, this.hor + 10, q => (i ? this.dragon(new Pen(q, 'gpt')) : this.chart(new Pen(q, 'gpt'))))
    // the line of the constellation: bright where both its stars burn
    for (let n = 1; n < S.length; n++) {
      const A = S[n - 1]!, B = S[n]!, lit = min(on(A.item), on(B.item)), l = Math.hypot(B.x - A.x, B.y - A.y) || 1, cut = 7 / l, seg = path(p => { p.moveTo(mix(A.x, B.x, cut), mix(A.y, B.y, cut)); p.lineTo(mix(B.x, A.x, cut), mix(B.y, A.y, cut)) })
      g.save()
      g.setLineDash([0.1, 4])
      P.line(seg, 1.2, '#a7a1e6', 0.85 * (1 - lit))
      g.restore()
      P.line(seg, 3.4, GOLD, 0.2 * lit)
      P.line(seg, 1.15, GOLD, 0.92 * lit)
    }
    S.forEach((s, n) => this.item(P, s, n, on(s.item), feel, here))
    if (i) return
    const girls = this.pages[0].filter((item): item is Item & { kind: 'girl' } => item.kind === 'girl')
    for (const item of girls) this.berth(P, item, feel)
    if (this.lined > 0.02) { const y = TOP + RIM; P.line(path(p => { p.moveTo(CX, y + 8 + (1 - this.lined) * 50); p.lineTo(CX, y + 114 - (1 - this.lined) * 50) }), 1.3, GOLD, this.lined * 0.9) }
    if (this.met > 0.02) { const y = TOP + RIM + 40, f = g.createRadialGradient(CX, y, 8, CX, y, 96); f.addColorStop(0, 'rgba(255,240,205,.95)'); f.addColorStop(0.45, 'rgba(196,176,255,.42)'); f.addColorStop(1, 'rgba(150,140,255,0)'); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= this.met * (0.8 + 0.2 * sin(feel.t / 260)); g.fillStyle = f; g.fillRect(CX - 100, y - 100, 200, 200); g.restore() }
    for (const item of [...girls].sort((p, q) => this.orbits[p.id].z - this.orbits[q.id].z)) this.porthole(P, item, feel, here)
    if (this.met > 0.3) for (let q = 0; q < 6; q++) { const u = ((feel.t / 1500 + q / 6) % 1), b = q * 2.4; star(g, CX + cos(b) * (58 + u * 26), TOP + RIM + 40 + sin(b) * (30 + u * 16), 2.2 + 1.6 * sin(u * PI), sin(u * PI) * this.met, '#fff3d2') }
    this.rail(P, feel, here)
  }
  private item(P: Pen, { item, x, y }: Star, n: number, on: number, feel: MenuFeel, here: boolean) {
    const { g } = P, { t, still } = feel, o = here ? feel.over(item.id) : 0, d = here ? feel.down(item.id) : 0, main = item.kind === 'do' && item.main === true, since = feel.since(item.id), font = main ? BIG : NAME
    const m = (main ? 3.5 : 2.4) * (1 + o * 0.3 - d * 0.25) * (still ? 1 : 0.94 + 0.08 * sin(t / 380 + n * 1.9)), born = still ? 1 : clamp((t - 60 - n * 26) / 150)
    // not lit: a small dark world that waits for its fire
    if (on < 1) { g.save(); g.globalAlpha *= (1 - on) * born; g.fillStyle = '#1a1950'; g.beginPath(); g.arc(x, y, 3.3, 0, TAU); g.fill(); P.line(path(p => p.arc(x, y, 3.3, 0, TAU)), 1.1, '#9a94d8'); g.restore() }
    star(g, x, y, m, on * born, main ? '#ffd98a' : '#ffe6ae', 1 + o * 0.25)
    if (item.kind === 'switch' && since < 560 && !still) {
      // it catches fire, or goes out
      const u = since / 560
      if (item.on) { P.line(path(p => p.arc(x, y, 4 + rise(u) * 26, 0, TAU)), 2.4 * (1 - u), '#ffe6ae', 1 - u); for (let i = 0; i < 7; i++) { const a = i * 0.9 + n, r = 5 + rise(u) * (15 + (i % 3) * 5); star(g, x + cos(a) * r, y + sin(a) * r, 0.9 * (1 - u), 1 - u) } }
      else P.line(path(p => p.arc(x, y, 3 + (1 - rise(u)) * 14, 0, TAU)), 1.4 * (1 - u), '#a7a1e6', 1 - u)
    }
    const tx = x + (main ? 21 : 18), w = wide(g, item.name, font), off = item.kind === 'do' && item.off === true, c = off ? '#8b85bd' : on > 0.5 || o > 0.4 ? '#ffffff' : DIM
    say(g, item.name, tx, y + (main ? 6.4 : 5.4), font, 'rgba(8,6,36,.85)')
    say(g, item.name, tx, y + (main ? 5.8 : 4.8), font, c)
    if (o > 0.02) P.line(path(p => { p.moveTo(tx, y + (main ? 11.5 : 10)); p.lineTo(tx + w * rise(o), y + (main ? 11.5 : 10)) }), 1.2, GOLD, 0.95)
    if (here && feel.focus === item.id) P.line(path(p => p.roundRect(tx - 5, y - 11.5, w + 10, 23, 3)), 1.7, GOLD)
    if (item.kind === 'pick') this.value(P, item, EDGE + W - RIM - 11, y, feel)
  }
  /** Engraved in porcelain, and it rolls on to the next. */
  private value(P: Pen, item: Item & { kind: 'pick' }, right: number, y: number, feel: MenuFeel) {
    const { g } = P, { now, was } = this.labels.get(item.id) ?? { now: item.value, was: item.value }, t = feel.still ? 1 : rise(feel.since(item.id) / 260), w = mix(wide(g, was, VALUE), wide(g, now, VALUE), t) + 16, h = 20, plate = path(p => { p.moveTo(right - w, y); p.lineTo(right - w + 5, y - h / 2); p.lineTo(right - 5, y - h / 2); p.lineTo(right, y); p.lineTo(right - 5, y + h / 2); p.lineTo(right - w + 5, y + h / 2); p.closePath() })
    P.lay(plate, '#ffffff', { to: '#dfd6ee', box: [0, y - h / 2, 0, y + h / 2], d: 1.8, w: 1.1 })
    g.save()
    g.clip(plate)
    if (t < 1) say(g, was, right - w / 2, y + 4.4 - t * h, VALUE, DARK, { a: 'center' })
    say(g, now, right - w / 2, y + 4.4 + (1 - t) * h, VALUE, DARK, { a: 'center' })
    g.restore()
  }
  /** The sight of the telescope: it glides to whatever is pointed at. */
  private sight(P: Pen, feel: MenuFeel, ready: boolean) {
    const { aim } = this, { still } = feel, all = this.pages[feel.to]
    let best = 0, goal: [number, number, number] | null = null
    for (const item of all) {
      const o = feel.over(item.id), spot = this.spots[feel.to][item.id]
      if (o <= best || !spot || item.kind === 'turn') continue
      const s = this.stars[feel.to].find(one => one.item.id === item.id)
      best = o
      const orbit = item.kind === 'girl' ? this.orbits[item.id] : null
      goal = orbit ? [...this.where(orbit), 36 * orbit.k.x] : item.kind === 'size' ? [spot[0] + spot[2] * feel.size, spot[1] + 13, 15] : [s!.x, s!.y, item.kind === 'do' && item.main ? 14 : 11.5]
    }
    if (!ready) best = 0
    if (goal && aim.shown < 0.02) { aim.x.x = goal[0]; aim.y.x = goal[1]; aim.r.x = goal[2] * 1.7; aim.x.v = aim.y.v = aim.r.v = 0 }
    aim.shown = best
    if (!goal || best < 0.02) return
    const x = still ? goal[0] : aim.x.step(goal[0], feel.dt), y = still ? goal[1] : aim.y.step(goal[1], feel.dt), r = still ? goal[2] : aim.r.step(goal[2], feel.dt), turned = still ? 0 : (aim.y.v + aim.x.v) / 900
    P.g.save()
    P.g.globalAlpha *= best
    P.at(x, y, turned, 1, () => {
      P.line(path(p => p.arc(0, 0, r, 0, TAU)), 1.2, GOLD)
      for (let i = 0; i < 4; i++) P.at(0, 0, (i * PI) / 2, 1, () => P.line(path(p => { p.moveTo(r - 3.4, 0); p.lineTo(r + 4.6, 0) }), 1.2, GOLD))
      for (let i = 0; i < 36; i++) if (i % 9) P.at(0, 0, (i / 36) * TAU, 1, () => P.line(path(p => { p.moveTo(r, 0); p.lineTo(r + 1.8, 0) }), 0.6, GOLD, 0.7))
    })
    P.g.restore()
  }
  private where(orbit: Orbit): [number, number] { return [CX + sin(orbit.a.x) * orbit.q.x, this.hor - cos(orbit.a.x) * orbit.q.x] }
  /** The three move as planets do, on circles round the pole, and try out what is pointed at: they meet in
   *  one place, stand in one line, set at the edge of the window and rise at the other. True while they move. */
  private planets(feel: MenuFeel) {
    const { dt, still } = feel, { id: scene, ms } = this.trial, all = this.pages[0], girls = all.filter((item): item is Item & { kind: 'girl' } => item.kind === 'girl'), here = girls.filter(item => item.on).map(item => item.id), n = here.length, mid = (n - 1) / 2, y0 = TOP + RIM, inWall = all.some(item => item.id === 'wall' && item.name === 'Come out')
    let busy = false
    for (const { id } of girls) {
      const spot = this.spots[0][id]!, x = spot[0] + 34 - CX, y = this.hor - spot[1] - 31, me = id === this.who, i = here.indexOf(id), home = { a: Math.atan2(x, y), q: hypot(x, y), k: 1, r: 0, z: 0 }, edge = { ...home, a: Math.asin((W / 2 - RIM - 4) / home.q), r: -0.22, z: 1 }
      let goal = me && inWall && scene !== 'wall' ? edge : home, led = false
      if (i >= 0 && n > 1 && scene === 'hug') { const q = this.hor - y0 - 42; goal = { a: ((i - mid) * (n > 2 ? 46 : 50)) / q, q, k: 1, r: (mid - i) * -0.17 + 0.03 * sin(ms / 280), z: -abs(i - mid) } }
      if (i >= 0 && n > 1 && scene === 'stack') { const place = me ? 0 : here.filter(one => one !== this.who).indexOf(id) + 1; goal = { a: 0, q: this.hor - y0 - (n > 2 ? 94 - place * 33.4 : 84 - place * 47), k: n > 2 ? 0.56 : 0.79, r: 0.05 * sin(ms / 300 - place), z: place } }
      if (me && scene === 'wall' && !inWall) goal = { ...edge, r: edge.r + 0.04 * sin(ms / 280) }
      if (scene === id) goal = { ...home, r: 0.08 * sin(ms / 190) }
      if (scene === 'open') goal = { ...home, r: 0.1 * sin(ms / 240 + i * 0.7) }
      const one = (this.orbits[id] ??= { a: new Swing(goal.a, 130, 20), q: new Swing(goal.q, 130, 20), k: new Swing(1, 130, 20), r: new Swing(goal.r, 190, 20), z: 0, name: 1 })
      // to the other screen: she sets on the right and rises on the left
      if (me && scene === 'screen') { const u = (ms % 2700) / 1500, far = Math.asin((W / 2 + 30) / home.q); led = u < 1; const a = home.a + 2 * far * mix(clamp(u), smooth(u), 0.5); goal = { ...home, a: led ? (a > far ? a - 2 * far : a) : home.a, z: led ? 1 : 0 } }
      const named = scene === 'hug' || scene === 'stack' || (me && scene === 'screen') ? 0 : 1
      one.z = goal.z
      if (still || led) { one.a.x = goal.a; one.a.v = 0 } else one.a.step(goal.a, dt)
      if (still) { one.q.x = goal.q; one.k.x = goal.k; one.r.x = goal.r; one.name = 1 } else { one.q.step(goal.q, dt); one.k.step(goal.k, dt); one.r.step(goal.r, dt); one.name += (named - one.name) * (1 - exp(-dt / 80)) }
      busy ||= !still && (led || !one.a.rest || !one.q.rest || !one.k.rest || !one.r.rest || abs(one.a.x - goal.a) > 0.001 || abs(one.name - named) > 0.01)
    }
    const near = (now: number, to: boolean) => (still ? 0 : now + (Number(to && n > 1) - now) * (1 - exp(-dt / 150)))
    this.met = near(this.met, scene === 'hug')
    this.lined = near(this.lined, scene === 'stack')
    return busy || (scene !== null && scene !== 'size') || this.met > 0.01 || this.lined > 0.01
  }
  /** Her name, and a dotted ring where she belongs while she is somewhere else. */
  private berth(P: Pen, item: Item & { kind: 'girl' }, feel: MenuFeel) {
    const { g } = P, [bx, by] = this.spots[0][item.id]!, x = bx + 34, y = by + 31, one = this.orbits[item.id], [X, Y] = this.where(one), away = clamp((hypot(X - x, Y - y) - 14) / 26)
    if (away > 0.01) { g.save(); g.setLineDash([0.1, 5]); P.line(path(p => p.arc(x, y, 27, 0, TAU)), 1.3, '#cfc9ff', 0.6 * away); g.restore() }
    if (one.name < 0.02) return
    say(g, item.name, x, y + 46.6, `600 13px ${DIN}`, 'rgba(8,6,36,.85)', { a: 'center', alpha: one.name })
    say(g, item.name, x, y + 46, `600 13px ${DIN}`, feel.on(item.id) > 0.5 ? '#ffffff' : DIM, { a: 'center', alpha: one.name })
  }
  /** One of the three, seen through a porthole. While she is away the moon stands before her: an eclipse. */
  private porthole(P: Pen, item: Item & { kind: 'girl' }, feel: MenuFeel, here: boolean) {
    const one = this.orbits[item.id], [X, Y] = this.where(one)
    P.at(X, Y, 0, one.k.x, () => this.disc(P, item, feel, here, one.r.x))
  }
  private disc(P: Pen, item: Item & { kind: 'girl' }, feel: MenuFeel, here: boolean, lean: number) {
    const { g } = P, { t, still } = feel, x = 0, y = 0, d = here ? feel.down(item.id) : 0, r = 30 - d * 1.2, on = feel.on(item.id), i = path(p => p.arc(x, y, r - 4, 0, TAU)), sky = { claude: ['#6a3f66', '#e08a5c'], gpt: ['#4c49a0', '#a99be0'], gemini: ['#3f3aa0', '#c86fd0'] }[item.id] as [string, string]
    const f = g.createLinearGradient(x, y - r, x, y + r)
    f.addColorStop(0, sky[0])
    f.addColorStop(1, sky[1])
    g.fillStyle = f
    g.fill(i)
    g.save()
    g.clip(i)
    P.at(0, 20, lean, 1, () => bust(g, this.faces, item.id, 0, -20, 2 * r - 5))
    g.restore()
    if (on < 1) {
      g.save()
      g.clip(i)
      g.fillStyle = `rgba(14,12,46,${0.92 * smooth((1 - on) * 1.6)})`
      g.fillRect(x - r, y - r, 2 * r, 2 * r)
      const q = g.createRadialGradient(x, y, r * 0.52, x, y, r)
      q.addColorStop(0, 'rgba(255,236,200,0)')
      q.addColorStop(0.08, 'rgba(255,244,222,.98)')
      q.addColorStop(0.24, 'rgba(255,214,150,.5)')
      q.addColorStop(1, 'rgba(255,190,120,0)')
      g.globalAlpha *= smooth((0.5 - on) * 2)
      g.fillStyle = q
      g.fillRect(x - r, y - r, 2 * r, 2 * r)
      g.restore()
      g.save()
      g.clip(i)
      const mx = x + on * r * 2.1
      g.fillStyle = '#100f34'
      g.beginPath()
      g.arc(mx, y - on * 6, r * 0.6, 0, TAU)
      g.fill()
      g.restore()
    }
    P.lay(path(p => { p.arc(x, y, r, 0, TAU); p.closePath(); p.arc(x, y, r - 5, 0, TAU, true) }), PORCELAIN[0], { to: PORCELAIN[1], box: [x - 20, y - 26, x + 20, y + 26], d: 1.6, w: here && feel.focus === item.id ? 0 : 1.2 })
    P.line(path(p => p.arc(x, y, r - 5, 0, TAU)), 1, P.S.out)
    if (here && feel.focus === item.id) P.line(path(p => p.arc(x, y, r + 1, 0, TAU)), 2.6, GOLD)
    for (let q = 0; q < 24; q++) { const a = (q / 24) * TAU, l = q % 6 ? 1.8 : 3.4; P.line(path(p => { p.moveTo(x + cos(a) * (r - 4.4), y + sin(a) * (r - 4.4)); p.lineTo(x + cos(a) * (r - 4.4 + l), y + sin(a) * (r - 4.4 + l)) }), q % 6 ? 0.6 : 1, '#5b5278') }
    // whose menu it is: a small moon goes round her
    if (item.me) { const a = still ? -0.7 : t / 1500 - 0.7, X = x + cos(a) * (r + 5), Y = y + sin(a) * (r + 5) * 0.96; P.line(path(p => p.ellipse(x, y, r + 5, (r + 5) * 0.96, 0, 0, TAU)), 0.7, '#cfc9ff', 0.55); body(P, 'moon', X, Y, 3.7, t, a + PI, 0, 0.8) }
  }
  /** How large: the moon goes along a rail, from the thin crescent to the full disc. */
  private rail(P: Pen, feel: MenuFeel, here: boolean) {
    const { g } = P, [x, yy, w] = this.spots[0].size!, y = yy + 13, v = feel.size, o = here ? feel.over('size') : 0, d = here ? feel.down('size') : 0
    figure(g, this.faces, this.who, x - 20, y + 11, 21)
    figure(g, this.faces, this.who, x + w + 25, y + 14, 33)
    P.line(path(p => { p.moveTo(x - 4, y); p.lineTo(x + w + 4, y) }), 4.4, '#0f1036', 0.8)
    P.line(path(p => { p.moveTo(x - 4, y); p.lineTo(x + w + 4, y) }), 2.2, '#efeaff')
    for (let i = 0; i <= 20; i++) { const q = x + (i * w) / 20; P.line(path(p => { p.moveTo(q, y + 3); p.lineTo(q, y + (i % 5 ? 5.6 : 8)) }), 0.8, '#d9d3ff', 0.8) }
    const kx = x + w * v, r = 6.6 + v * 3 + o * 0.9 - d * 0.5, disc = path(p => p.arc(kx, y, r, 0, TAU))
    body(P, 'moon', kx, y, r, 0, 0, 0, 1 + o)
    g.save()
    g.clip(disc)
    const q = kx + r * mix(0.55, 2.3, v)
    g.fillStyle = 'rgba(22,20,70,.8)'
    g.beginPath()
    g.arc(q, y, r * 1.12, 0, TAU)
    if (v < 0.985) g.fill()
    g.restore()
    P.line(disc, here && feel.focus === 'size' ? 2.4 : 1.1, here && feel.focus === 'size' ? GOLD : '#efeaff')
  }

  // --------------------------------------------------------------------------------- what stands still
  private gate(P: Pen, item: Item, feel: MenuFeel) {
    const { g } = P, [x, y, w, h] = this.spots[feel.to][item.id]!, o = feel.over(item.id), d = feel.down(item.id), cy = y + h / 2 + 0.5, tw = wide(g, item.name, NAME), jx = CX - (tw + 24) / 2 + 7
    if (o > 0.05 && !feel.still) { g.save(); g.globalAlpha *= o; bolt(g, [x + 24, cy + 2], [jx - 5, cy], feel.t, 2, 0.9); bolt(g, [x + w - 24, cy - 2], [CX + (tw + 24) / 2 + 6, cy], feel.t + 30, 6, 0.9); g.restore() }
    jewel(P, jx, cy, 19 * (1 + o * 0.1 - d * 0.12), clamp(0.2 + o * 0.8), { hue: '#7f8dff' })
    if (feel.focus === item.id) P.line(path(p => p.roundRect(jx - 15, cy - 13, tw + 46, 26, 3)), 1.8, '#5a48d8')
    say(g, item.name, jx + 15, cy + 5, NAME, o > 0.4 ? '#4b3fd0' : DARK)
  }
  private frame(P: Pen) {
    const { g } = P, y = this.hor, outer = this.window(0), inner = this.window(RIM), ring = new Path2D()
    ring.addPath(outer)
    ring.addPath(inner)
    g.save()
    // the opening is left out of whatever is painted
    const hole = new Path2D()
    hole.rect(0, 0, W + 2 * EDGE, y + 60)
    hole.addPath(inner)
    g.clip(hole, 'evenodd')
    P.lay(outer, PORCELAIN[0], { to: PORCELAIN[1], box: [EDGE, TOP, EDGE + W, y], d: 3, w: 1.4 })
    g.restore()
    P.line(inner, 1.3, P.S.out)
    // degrees down both sides and over the arch
    for (const s of [-1, 1]) for (let i = 0; i < floor((y - TOP - ARCH - 8) / 5); i++) { const yy = y - 8 - i * 5, l = i % 5 ? 2.6 : 5.6; P.line(path(p => { p.moveTo(CX + s * (W / 2 - RIM + 1.4), yy); p.lineTo(CX + s * (W / 2 - RIM + 1.4 + l), yy) }), i % 5 ? 0.6 : 1, '#5b5278', i % 5 ? 0.75 : 1) }
    for (let i = 1; i < 60; i++) { const a = PI + (PI * i) / 60, q = abs(i / 60 - 0.5); if (q < 0.07) continue; const l = i % 5 ? 2.4 : 5, A = W / 2 - RIM + 1.4, B = ARCH - RIM * 0.4 + 1.4, cy = TOP + RIM + ARCH - RIM * 0.4; P.line(path(p => { p.moveTo(CX + cos(a) * A, cy + sin(a) * B); p.lineTo(CX + cos(a) * (A + l), cy + sin(a) * (B + l)) }), i % 5 ? 0.6 : 1, '#5b5278', i % 5 ? 0.75 : 1) }
    for (const s of [-1, 1]) jewel(P, CX + s * 21, TOP + 6, 10, 0.25, { line: 1 })
    knot(P, CX, TOP + 5, 12.5)
    // the foot, with scales at both ends
    const b = path(p => { p.moveTo(EDGE + 2, y + 5); p.lineTo(EDGE + W - 2, y + 5); p.lineTo(EDGE + W + 1, y + FOOT - 5); p.lineTo(EDGE - 1, y + FOOT - 5); p.closePath() })
    P.lay(b, '#fdfbff', { to: '#e4dcf1', box: [0, y, 0, y + FOOT], d: 3, w: 1.4 })
    g.save()
    g.clip(b)
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const X = CX + s * (W / 2 - i * 7), Y = y + 6 + j * 8 + (i % 2) * 4; P.line(path(p => { p.moveTo(X, Y - 4.4); p.quadraticCurveTo(X - s * 6.6, Y - 2.6, X - s * 7, Y); p.quadraticCurveTo(X - s * 6.6, Y + 2.6, X, Y + 4.4) }), 0.8, '#9d92c4', 0.55 - i * 0.09) }
    g.restore()
    for (const [X, Y, w, k] of [[EDGE - 5, y - 1, W + 10, 7], [EDGE - 5, y + FOOT - 7, W + 10, 6]] as const) P.lay(path(p => p.roundRect(X, Y, w, k, 2)), '#ffffff', { to: '#cfc4e4', box: [0, Y, 0, Y + k], d: 1.6, w: 1.3 })
  }
  /** Behind the first: circles and lines of the chart, thicker than the ones that turn far away. */
  private chart(P: Pen) {
    const S = this.stars[0]
    if (!S.length) return
    const x = CX + 70, y = this.hor - 66
    for (const r of [26, 44, 62]) P.line(path(p => p.arc(x, y, r, 0, TAU)), 0.8, '#a7a1e6', 0.16)
  }
  /** Behind the second: the dragon among the stars, as the old atlases engraved it. She is one herself. */
  private dragon(P: Pen) {
    const { g } = P, S = this.stars[1]
    if (S.length < 4) return
    const at = (u: number): [number, number] => { const f = clamp(u) * (S.length - 1), i = min(S.length - 2, floor(f)), t = f - i, q = (n: number) => S[clamp(n, 0, S.length - 1)]!, m = (k: 'x' | 'y') => { const a = q(i - 1)[k], b = q(i)[k], c = q(i + 1)[k], d = q(i + 2)[k]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) }; return [m('x'), m('y')] }
    const n = 90, L: [number, number][] = [], M: [number, number][] = [], thick = (u: number) => 13.5 * Math.pow(sin(PI * clamp(0.2 + u * 0.77)), 0.75) + 0.6
    for (let i = 0; i <= n; i++) { const u = i / n, [x, y] = at(u), [ax, ay] = at(u - 0.008), [bx, by] = at(u + 0.008), l = Math.hypot(bx - ax, by - ay) || 1, w = thick(u); L.push([x - ((by - ay) / l) * w, y + ((bx - ax) / l) * w]); M.push([x + ((by - ay) / l) * w, y - ((bx - ax) / l) * w]) }
    const c = '#b9b3ee', line = (p: [number, number][]) => path(q => p.forEach((e, i) => (i ? q.lineTo(...e) : q.moveTo(...e))))
    const skin = path(q => { [...L, ...[...M].reverse()].forEach((e, i) => (i ? q.lineTo(...e) : q.moveTo(...e))); q.closePath() })
    g.save()
    g.fillStyle = 'rgba(150,140,232,.13)'
    g.fill(skin)
    P.line(line(L), 1, c, 0.42)
    P.line(line(M), 1, c, 0.42)
    // scales across, spines down its back
    for (let i = 3; i < n - 6; i += 2) { const a = L[i]!, b = M[i]!, e = [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5) + 3.4] as const; P.line(path(p => { p.moveTo(...a); p.quadraticCurveTo(e[0], e[1], ...b) }), 0.6, c, 0.24) }
    for (let i = 4; i < n - 8; i += 4) { const a = M[i]!, b = M[i + 3]!, o = L[i + 1]!, l = Math.hypot(a[0] - o[0], a[1] - o[1]) || 1, h = 5.4 * (1 - i / n) + 1.6, tip = [(a[0] + b[0]) / 2 + ((a[0] - o[0]) / l) * h, (a[1] + b[1]) / 2 + ((a[1] - o[1]) / l) * h + 2] as const; P.line(path(p => { p.moveTo(...a); p.lineTo(tip[0], tip[1]); p.lineTo(...b) }), 0.8, c, 0.4) }
    // its head, looking back over its shoulder, with her horns
    const [hx, hy] = at(0)
    P.at(hx + 9, hy - 13, -0.1, 1.42, () => {
      const head = path(p => { p.moveTo(-14, 12); p.bezierCurveTo(-17, 2, -11, -7, -1, -8); p.bezierCurveTo(6, -8.6, 12, -5, 21, -4); p.bezierCurveTo(26, -3.4, 27.4, 0.4, 24, 2.4); p.bezierCurveTo(18, 5, 13, 4.4, 9, 6); p.bezierCurveTo(12, 7.6, 17, 7.6, 21, 6.6); p.bezierCurveTo(17, 11, 8, 12.4, 4, 11.4); p.bezierCurveTo(2, 14, 1, 16, 0, 19) })
      g.save()
      g.fillStyle = '#2b2870'
      g.fill(head)
      g.restore()
      g.fill(head)
      P.line(head, 0.9, c, 0.75)
      for (const [a, b] of [[-3, 0], [3, 2]] as const) P.line(path(p => { p.moveTo(a - 3, -7); p.bezierCurveTo(a - 9, -13 + b, a - 16, -14 + b, a - 22, -11 + b); p.bezierCurveTo(a - 15, -10 + b, a - 9, -8, a + 2, -7.6) }), 1, c, 0.55)
      star(g, 8, -2.4, 0.75, 1, '#ffd98a')
      P.line(path(p => { p.moveTo(22.6, -1.6); p.lineTo(23.4, -1) }), 1.3, c, 0.7)
      P.line(path(p => { p.moveTo(23, 1.4); p.bezierCurveTo(30, 3, 33, -2, 39, 1) }), 0.8, c, 0.5)
    })
    g.restore()
  }
}
