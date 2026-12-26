// Claude's menu: the bookcase that turns round, as in every good library. In front the three portraits,
// a rule for the size and the books needed most; pull "More" and it swings about, and the rest stands behind.
import type { Girl } from '../../../../core/cast'
import { INK, paper, SERIF } from './claude-card'
import { bust, figure } from './faces'
import { Trial } from './feel'
import { abs, blend, clamp, cos, dice, exp, floor, Leaves, max, min, mix, path, Pen, PI, rise, round, say, scaleOf, sheet, sin, smooth, spring, Swing, TAU, wide, type Sheet } from './ink'
import type { Box, Faces, Item, MenuArt, MenuFeel, Pages, Pen2D } from './world'

const GILT = '#f3d79b'
const CLOTH = ['#a84a26', '#5b3a29', '#66723b', '#b9782f', '#37505c', '#7d2f2b', '#8a5a35', '#4a5a34', '#93502f', '#4a4460']
/** The case: how wide, its sides, its foot and its top board. */
const W = 268
const POST = 9
const FOOT = 15
const TOP = 9
/** How deep it is, seen while it turns. */
const DEEP = 50
/** Room round it, for the shadow and for what comes nearer while it turns. */
const EDGE = 16
/** From where one looks at it, in px. */
const FAR = 1500

/** When it has been set down, in ms. */
const SET = 95

type Book = { item: Item; box: Box; cloth: string; n: number }
/** Where one of them is in the paintings: they hang on one wall, and behind it is one long room. */
type Walker = { x: number; y: number; s: number; r: number; z: number; v: number; way: number }

export class Bookcase implements MenuArt {
  private readonly kept = new Leaves()
  private pages!: Pages
  private who: Girl = 'claude'
  private faces: Faces = {}
  private h = 0
  private spots: [Record<string, Box>, Record<string, Box>] = [{}, {}]
  private books: [Book[], Book[]] = [[], []]
  /** Front, back and the end board, painted when it begins to turn. */
  private sides: Sheet[] = []
  private readonly turn = new Swing(0, 175, 19)
  private to: 0 | 1 = 0
  private readonly trial = new Trial()
  private readonly cast = {} as Record<Girl, Walker>
  /** What a label showed before, while it turns to the next. */
  private readonly labels = new Map<string, { now: string; was: string }>()

  plan(_g: Pen2D, pages: Pages, who: Girl, faces: Faces) {
    this.pages = pages
    this.who = who
    this.faces = faces
    const x = EDGE + POST, w = W - 2 * POST, y0 = EDGE + TOP
    this.spots = [{}, {}]
    this.books = [[], []]
    this.sides = []
    const front = pages[0], girls = front.filter(item => item.kind === 'girl'), acts = front.filter(item => item.kind === 'do'), main = acts.filter(item => item.main), rest = acts.filter(item => !item.main), last = [front, pages[1]].map(page => page.filter(item => item.kind === 'turn'))
    const back = pages[1].filter(item => item.kind !== 'turn'), rows = Math.ceil(rest.length / 2)
    // both piles stand on the bottom board; the book that turns it lies at the bottom of either
    const high = max(92 + 42 + 4 + main.length * 38 + rows * 31, 7 + back.length * 29) + 32, ground = y0 + high
    this.h = ground + FOOT - EDGE
    const [a] = this.spots, put = (side: 0 | 1, item: Item, box: Box, under: number, cloth: string) => { this.spots[side][item.id] = box; this.books[side].push({ item, box, n: under, cloth }) }
    let y = ground - 32
    for (const side of [0, 1] as const) for (const item of last[side]!) put(side, item, [x + 5, y, w - 10, 32], 0, CLOTH[5]!)
    rest.forEach((item, n) => { const row = floor(n / 2), lone = n === rest.length - 1 && n % 2 === 0; put(0, item, [x + (n % 2 ? 125 : 2 + (n % 4)), y - (rows - row) * 31, lone ? w - 5 : 122, 31], rows - row, CLOTH[[2, 1, 4, 3][n % 4]!]!) })
    y -= rows * 31
    for (const item of main) { y -= 38; put(0, item, [x + 3, y, w - 7, 38], rows + 1, CLOTH[0]!) }
    a.size = [x + 42, y - 40, w - 86, 30]
    girls.forEach((item, n) => (a[item.id] = [x + 2 + n * 83, y - 46 - 90, 80, 90]))
    const off = [2, 7, 0, 9, 3, 6, 1, 8, 4, 5]
    y = ground - 32 - back.length * 29
    back.forEach((item, n) => put(1, item, [x + 1 + off[n % 10]!, y + n * 29, w - 13 - (off[(n * 3) % 10]! % 5), 29], back.length - n, CLOTH[(n * 3 + 1) % 10]!))
    for (const item of pages[1]) if (item.kind === 'pick') { const had = this.labels.get(item.id); if (!had) this.labels.set(item.id, { now: item.value, was: item.value }); else if (had.now !== item.value) this.labels.set(item.id, { now: item.value, was: had.now }) }
    return { w: W + 2 * EDGE, h: this.h + 2 * EDGE, spots: this.spots }
  }

  draw(g: Pen2D, feel: MenuFeel) {
    const { still, to } = feel
    // pressed, it gets a push; it is heavy, so it swings a little too far and comes back
    if (to !== this.to) { this.to = to; this.turn.v += (to ? 1 : -1) * 6; if (!this.sides.length) this.photograph(g, feel) }
    let a = to * PI
    if (!still) { a = this.turn.step(a, feel.dt); if (abs(a - to * PI) < 0.004 && this.turn.rest) { this.turn.x = a = to * PI; this.turn.v = 0; this.sides = [] } }
    const turning = a !== to * PI
    this.trial.look(feel, turning ? [] : this.pages[to])
    const walking = this.walk(feel)
    g.save()
    g.globalAlpha = still ? 1 : clamp(feel.t / 60)
    // it is set down; what stands in it jumps
    if (!still && feel.t < SET) g.translate(0, -(1 - (feel.t / SET) ** 2) * 14)
    this.ground(g, turning ? abs(cos(a)) * W + abs(sin(a)) * DEEP : W)
    if (turning) { if (!this.sides.length) this.photograph(g, feel); this.round(g, a) }
    else this.side(new Pen(g, 'claude'), to, feel)
    g.restore()
    if (still) return 0
    return feel.t < 900 || turning || walking || this.pages.flat().some(item => feel.since(item.id) < 700) ? 60 : 0
  }
  /** The three in their pictures try out what is pointed at. True while one of them moves. */
  private walk(feel: MenuFeel) {
    const { dt, still } = feel, { id: scene, ms } = this.trial, all = this.pages[0], girls = all.filter((item): item is Item & { kind: 'girl' } => item.kind === 'girl'), at = (id: Girl) => { const b = this.spots[0][id]!; return b[0] + b[2] / 2 }
    const here = girls.filter(item => item.on).map(item => item.id), n = here.length, mid = (n - 1) / 2, meet = here.includes('gpt') ? 'gpt' : here.includes(this.who) ? this.who : here[0], inWall = all.some(item => item.id === 'wall' && item.name === 'Come out')
    let busy = false
    for (const { id } of girls) {
      const me = id === this.who, i = here.indexOf(id), home = { x: at(id), y: -1, s: 57, r: 0, z: 0 }, edge = { ...home, x: home.x + 25, y: 3, r: -0.2 }
      let goal = me && inWall && scene !== 'wall' ? edge : home, led: number | null = null
      if (i >= 0 && meet && n > 1 && scene === 'hug') goal = { x: at(meet) + (i - mid) * (n > 2 ? 14.5 : 24), y: n > 2 ? (i === 1 ? -11 : 9) : 1, s: n > 2 ? 36 : 44, r: (mid - i) * -0.16 + 0.03 * sin(ms / 260), z: abs(i - mid) }
      if (i >= 0 && meet && n > 1 && scene === 'stack') { const place = me ? 0 : here.filter(one => one !== this.who).indexOf(id) + 1; goal = { x: at(meet) + sin(ms / 330 - place * 0.6) * place * 0.9, y: (n > 2 ? 17 : 13) - place * (n > 2 ? 20 : 27), s: n > 2 ? 29 : 40, r: sin(ms / 330 - place * 0.6) * 0.045 * place, z: -place } }
      if (me && scene === 'wall' && !inWall) goal = { ...edge, r: edge.r + 0.04 * sin(ms / 260) }
      if (scene === id) goal = { ...home, y: -1 - abs(sin(ms / 190)) * 3, r: 0.05 * sin(ms / 190) }
      if (scene === 'open') goal = { ...home, r: 0.09 * sin(ms / 230 + i * 0.7) }
      // to the other screen: out of the last picture on the right, and in again from the left
      if (me && scene === 'screen') { const u = (ms % 2700) / 1450, right = EDGE + W + 24, left = EDGE - 24, x = home.x + (right - left) * mix(clamp(u), smooth(u), 0.5); led = u >= 1 ? home.x : x > right ? x - right + left : x; goal = { ...home, z: u < 1 ? 1 : 0 } }
      const one = (this.cast[id] ??= { ...goal, v: 0, way: 0 })
      if (still) { Object.assign(one, goal, { v: 0 }); continue }
      const was = one.x
      if (led === null) { one.v += (clamp((goal.x - one.x) * 10, -330, 330) - one.v) * (1 - exp(-dt / 40)); one.x += (one.v * dt) / 1000 }
      else { one.x = led; one.v = abs(led - was) > 100 ? one.v : ((led - was) / max(1, dt)) * 1000 }
      if (abs(one.x - was) < 100) one.way += abs(one.x - was)
      const f = 1 - exp(-dt / 75)
      one.y += (goal.y - one.y) * f
      one.s += (goal.s - one.s) * f
      one.r += (goal.r - one.r) * f
      one.z = goal.z
      if (abs(one.x - goal.x) < 0.1 && abs(one.v) < 2 && scene === null) { one.x = goal.x; one.v = 0 }
      busy ||= abs(one.x - goal.x) > 0.05 || abs(one.s - goal.s) > 0.1 || abs(one.r - goal.r) > 0.002 || abs(one.y - goal.y) > 0.05
    }
    return busy || (scene !== null && scene !== 'size')
  }
  private photograph(g: Pen2D, feel: MenuFeel) {
    const k = scaleOf(g), h = this.h + 2 * EDGE
    this.sides = [W + 2 * EDGE, W + 2 * EDGE, DEEP].map((w, i) => {
      const leaf = sheet(w, h, k), q = leaf.getContext('2d')!
      q.setTransform(k, 0, 0, k, 0, 0)
      if (i < 2) this.side(new Pen(q, 'claude'), i as 0 | 1, { ...feel, t: 1e6, over: () => 0, down: () => 0, focus: null, since: () => 1e6 })
      else this.end(new Pen(q, 'claude'))
      return leaf
    })
  }
  /** Two faces and the board at its end, turned about its middle by `a`, each as far as it looks our way. */
  private round(g: Pen2D, a: number) {
    const cx = EDGE + W / 2, cy = EDGE + this.h / 2, H = this.h + 2 * EDGE
    const plane = (im: Sheet, w: number, spare: number, out: number, turn: number) => {
      if (cos(turn) < 0.004) return
      const at = (u: number): [number, number] => { const k = FAR / (FAR - (-u * sin(turn) + out * cos(turn) - DEEP / 2)); return [cx + (u * cos(turn) + out * sin(turn)) * k, k] }
      const n = 44, all = w + 2 * spare, s = im.width / all, half = w / 2 + min(spare, 5), step = (2 * half) / n
      let [px, pk] = at(-half)
      for (let i = 0; i < n; i++) {
        const u = -half + i * step, [qx, qk] = at(u + step), k = (pk + qk) / 2
        if (qx - px > 0.03) g.drawImage(im, (u + all / 2) * s, 0, step * s, im.height, px - 0.3, cy - (H / 2) * k, qx - px + 0.6, H * k)
        px = qx
        pk = qk
      }
      // the lamp stands before it on the left: what turns that way is lighter, the other way darker
      const [l] = at(-half), [r] = at(half), light = cos(turn + 0.5) / cos(0.5), q = g.createLinearGradient(l, 0, r, 0), c = light > 1 ? `rgba(255,232,190,${(light - 1) * 0.7})` : `rgba(26,8,0,${clamp((1 - light) * 0.72)})`
      q.addColorStop(0, c)
      q.addColorStop(1, c)
      g.save()
      g.beginPath()
      const [, kl] = at(-half), [, kr] = at(half), up = this.h / 2
      g.moveTo(l, cy - up * kl)
      g.lineTo(r, cy - up * kr)
      g.lineTo(r, cy + up * kr)
      g.lineTo(l, cy + up * kl)
      g.clip()
      g.fillStyle = q
      g.fillRect(l, cy - H, r - l, 2 * H)
      g.restore()
    }
    const [front, back, end] = this.sides as [Sheet, Sheet, Sheet]
    plane(end, DEEP, 0, W / 2, a - PI / 2)
    plane(end, DEEP, 0, W / 2, a + PI / 2)
    plane(front, W, EDGE, DEEP / 2, a)
    plane(back, W, EDGE, DEEP / 2, a + PI)
  }

  private ground(g: Pen2D, w: number) {
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, 'rgba(40,16,4,.5)')
    q.addColorStop(0.7, 'rgba(40,16,4,.28)')
    q.addColorStop(1, 'rgba(40,16,4,0)')
    g.save()
    g.translate(EDGE + W / 2, EDGE + this.h + 1)
    g.scale(w * 0.54, 11)
    g.fillStyle = q
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()
    g.restore()
  }

  // ------------------------------------------------------------------------------ one side of it
  private side(P: Pen, side: 0 | 1, feel: MenuFeel) {
    const g = P.g, h = this.h
    this.kept.put(g, `case ${side} ${h}`, 0, 0, W + 2 * EDGE, h + 2 * EDGE, q => this.frame(q, side))
    // ivy: it grows as the case is set down
    if (!side && !feel.still && feel.t < 1000) this.ivy(P, clamp((feel.t - 40) / 900))
    else if (!side) this.kept.put(g, 'ivy', 0, 0, W + 2 * EDGE, 130, q => this.ivy(new Pen(q, 'claude'), 1))
    for (const book of [...this.books[side]].sort((a, b) => feel.over(a.item.id) - feel.over(b.item.id))) this.book(P, book, feel)
    if (!side) {
      const a = this.spots[0]
      this.rule(P, feel, a.size![1] - 6)
      for (const item of this.pages[0]) if (item.kind === 'girl') this.portrait(P, item, a[item.id]!, feel)
    }
  }
  /** The higher in the pile, the later and the higher it jumps when the case is set down. */
  private jump(feel: MenuFeel, n: number) {
    if (feel.still || feel.t > 700) return 0
    const t = feel.t - SET - n * 7, long = 105 + n * 9, high = 1.6 + n * 0.75, u = t / long, v = (u - 1) / 0.55
    return u < 0 ? 0 : u < 1 ? -high * 4 * u * (1 - u) : v < 1 ? -high * 0.3 * 4 * v * (1 - v) : 0
  }
  /** Dark wood, open in front, with a pierced rail on top. */
  private frame(g: Pen2D, side: 0 | 1) {
    const P = new Pen(g, 'claude'), x = EDGE, y = EDGE, h = this.h, R = dice(side ? 5 : 9)
    const back = path(p => p.rect(x + 4, y + 4, W - 8, h - 10))
    P.lay(back, '#3a2017', { d: 0, w: 0, to: '#2a150e', box: [0, y, 0, y + h] })
    g.save()
    g.clip(back)
    for (let i = 1; i < 6; i++) P.line(path(p => { p.moveTo(x + (W * i) / 6, y); p.lineTo(x + (W * i) / 6, y + h) }), 0.9, '#1d0c06', 0.55)
    const lit = g.createLinearGradient(0, y + TOP, 0, y + TOP + 46)
    lit.addColorStop(0, 'rgba(12,3,0,.62)')
    lit.addColorStop(1, 'rgba(12,3,0,0)')
    g.fillStyle = lit
    g.fillRect(x, y, W, 60)
    for (const [a, b] of [[x + POST, x + POST + 16], [x + W - POST, x + W - POST - 12]] as const) { const s = g.createLinearGradient(a, 0, b, 0); s.addColorStop(0, 'rgba(12,3,0,.5)'); s.addColorStop(1, 'rgba(12,3,0,0)'); g.fillStyle = s; g.fillRect(min(a, b), y, 16, h) }
    g.restore()
    const board = (p: Path2D, lay: Box, up = false) => {
      P.lay(p, '#8d5531', { to: '#6b3a1e', box: up ? [lay[0], 0, lay[0] + lay[2], 0] : [0, lay[1], 0, lay[1] + lay[3]], d: 2.4, w: 1.5, hi: 0.32, shade: '#2a0f04' })
      g.save()
      g.clip(p)
      for (let i = 0; i < (up ? 3 : 5); i++) P.line(path(q => {
        if (up) { const a = lay[0] + R(1, lay[2] - 1); q.moveTo(a, lay[1]); q.bezierCurveTo(a + R(-2, 2), lay[1] + lay[3] * 0.3, a + R(-2, 2), lay[1] + lay[3] * 0.6, a + R(-1, 1), lay[1] + lay[3]) }
        else { const a = lay[1] + R(1, lay[3] - 1); q.moveTo(lay[0], a); q.bezierCurveTo(lay[0] + lay[2] * 0.3, a + R(-2, 2), lay[0] + lay[2] * 0.6, a + R(-2, 2), lay[0] + lay[2], a + R(-1, 1)) }
      }), 0.7, '#3f1d0b', 0.42)
      g.restore()
    }
    const plank = (a: number, b: number, w: number, k: number, r = 1.6): [Path2D, Box] => [path(p => p.roundRect(a, b, w, k, r)), [a, b, w, k]]
    for (const a of [x, x + W - POST]) board(...plank(a, y + 4, POST, h - 9), true)
    board(...plank(x - 4, y, W + 8, TOP + 1))
    board(...plank(x - 4, y + h - FOOT, W + 8, FOOT - 3))
    // the plate it is turned by, and small brass feet
    for (const a of [x + 12, x + W - 26]) P.metal(path(p => p.roundRect(a, y + h - 4, 14, 4.6, 1.5)), a, y + h - 4, a + 14, y + h + 1, { w: 1 })
    P.metal(path(p => p.roundRect(x + W / 2 - 17, y + h - FOOT + 3, 34, 6.4, 2)), x + W / 2 - 17, y + h - FOOT, x + W / 2 + 17, y + h - 4, { w: 0.9 })
  }

  /** Two shoots from the left corner: one under the top board, one down the post. */
  private ivy(P: Pen, grown: number) {
    const x = EDGE + 5, y = EDGE + TOP
    for (const [seed, n, at] of [[3, 11, (u: number) => [x + u * 176, y + 4 + sin(u * 8.5) * 2.6 + u * u * 9]], [8, 6, (u: number) => [x + 1 + sin(u * 7) * 2.4, y + 3 + u * 82]]] as const) {
      const R = dice(seed), far = rise(grown), pt = at as (u: number) => [number, number]
      const stem = path(p => { p.moveTo(...pt(0)); for (let i = 1; i <= 24; i++) p.lineTo(...pt((i / 24) * far)) })
      P.line(stem, 2.6, '#26300f')
      P.line(stem, 1.3, '#76823c')
      for (let i = 0; i < n; i++) {
        const u = (i + 0.7) / n, s = clamp((far - u) / 0.2), [a, b] = pt(u), [c, d] = pt(u + 0.02), way = Math.atan2(d - b, c - a), side = i % 2 ? 1 : -1, k = (R(0.62, 0.8) - u * 0.2) * spring(s, 0.9), turn = seed === 3 ? R(-0.35, 0.35) + (side < 0 ? -0.5 : 0.3) : way - PI / 2 + side * R(0.7, 1.05)
        if (s <= 0) continue
        P.at(a, b, turn, k, () => {
          P.lay(path(p => { p.moveTo(0, 0); p.bezierCurveTo(-3, -1.6, -7.4, -1, -6.6, 3); p.bezierCurveTo(-9, 5, -6.2, 8.4, -3.5, 7.6); p.bezierCurveTo(-2.6, 11, -1, 12.6, 0, 14.6); p.bezierCurveTo(1, 12.6, 2.6, 11, 3.5, 7.6); p.bezierCurveTo(6.2, 8.4, 9, 5, 6.6, 3); p.bezierCurveTo(7.4, -1, 3, -1.6, 0, 0); p.closePath() }), ['#6d8741', '#839a4b', '#557036'][floor(R(0, 2.99))]!, { d: 2.4, w: 1.3, hi: 0.35, ink: '#26300f' })
          P.line(path(p => { p.moveTo(0, 0.6); p.lineTo(0, 11); p.moveTo(0, 3.4); p.lineTo(-4.2, 4); p.moveTo(0, 3.4); p.lineTo(4.2, 4) }), 0.9, '#c3d08a', 0.65)
        })
      }
    }
  }

  /** The board at its end: a framed panel with a daisy carved in it. */
  private end(P: Pen) {
    const g = P.g, y = EDGE, h = this.h, R = dice(3), b = path(p => p.rect(0, y + 4, DEEP, h - 9))
    P.lay(b, '#7d4828', { to: '#5a2f18', box: [0, 0, DEEP, 0], d: 0, w: 1.4 })
    g.save()
    g.clip(b)
    for (let i = 0; i < 9; i++) { const a = R(2, DEEP - 2); P.line(path(p => { p.moveTo(a, y); p.bezierCurveTo(a + R(-3, 3), y + h * 0.3, a + R(-3, 3), y + h * 0.6, a + R(-2, 2), y + h) }), 0.7, '#3f1d0b', 0.42) }
    g.restore()
    const field = path(p => p.roundRect(8, y + 22, DEEP - 16, h - 52, 3))
    P.lay(field, '#5c321b', { d: 0, w: 1.3, ink: '#2a0f04' })
    P.line(path(p => p.roundRect(11, y + 25, DEEP - 22, h - 58, 2)), 0.9, '#a86a3e', 0.7)
    P.daisy(DEEP / 2, y + h / 2 - 3, 11)
    for (const [a, k] of [[y, TOP + 1], [y + h - FOOT, FOOT - 3]] as const) P.lay(path(p => p.rect(0, a, DEEP, k)), '#8d5531', { to: '#6b3a1e', box: [0, a, 0, a + k], d: 2, w: 1.5, hi: 0.3, shade: '#2a0f04' })
  }

  // --------------------------------------------------------------------------------- the things
  private book(P: Pen, { item, box: [x0, y0, w, h], cloth, n }: Book, feel: MenuFeel) {
    const g = P.g, o = feel.over(item.id), d = feel.down(item.id), on = item.kind === 'switch' ? feel.on(item.id) : 1
    const faint = item.kind === 'do' && item.off === true, main = item.kind === 'do' && item.main === true, small = w < 140
    // pointed at it is drawn out towards us; pressed, and when it is switched off, it stands further in
    const pull = o * (1 - d * 0.8) - d * 0.5 - (1 - on) * 0.55 * (1 - o * 0.7) - (faint ? 0.5 : 0), k = 1 + pull * (small ? 0.05 : 0.034), deep = max(0, -pull)
    g.save()
    g.translate(x0 + w / 2, y0 + h / 2 + this.jump(feel, n))
    g.scale(k, k)
    g.translate(-w / 2, -h / 2)
    if (pull > 0.04) { g.save(); g.shadowColor = `rgba(14,3,0,${0.85 * pull})`; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = '#1a0800'; g.fillRect(3, 1, w - 6, h - 2); g.restore() }
    const col = blend(cloth, '#86786a', faint ? 0.6 : 0), key = `${item.id} ${w} ${h} ${cloth}`
    const spine = path(p => { p.moveTo(4, 0); p.lineTo(w - 4, 0); p.quadraticCurveTo(w + 1.5, h / 2, w - 4, h); p.lineTo(4, h); p.quadraticCurveTo(-1.5, h / 2, 4, 0); p.closePath() })
    P.lay(spine, blend(col, '#ffffff', 0.05 + max(0, pull) * 0.12), { d: 3.4, hi: 0.32, w: feel.focus === item.id ? 2.8 : 1.4, ink: feel.focus === item.id ? '#ffd98f' : P.S.out, to: blend(col, '#1a0800', 0.18), box: [0, 0, 0, h] })
    g.save()
    g.clip(spine)
    this.kept.put(g, `cloth ${key}`, 0, 0, w, h, q => this.cloth(q, w, h, round(x0 * 7 + y0 * 13 + 5)))
    const near = small ? 7 : 13
    for (const bx of [near, w - near - 5]) {
      P.lay(path(p => p.rect(bx, -2, 5, h + 4)), blend(col, '#ffffff', 0.13), { d: 2, w: 0.8, hi: 0.4 })
      for (const q of [-3, 7.4]) P.line(path(p => { p.moveTo(bx + q, 1); p.lineTo(bx + q, h - 1) }), 0.9, GILT, 0.4 + on * 0.45)
    }
    // the light runs along the gilt when it is drawn out
    if (o > 0.01 && o < 0.995 && !feel.still) { const q = w * (o * 1.3 - 0.15), f = g.createLinearGradient(q - 26, 0, q + 26, 0); f.addColorStop(0, 'rgba(255,240,200,0)'); f.addColorStop(0.5, 'rgba(255,240,200,.32)'); f.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = f; g.fillRect(q - 26, 0, 52, h) }
    if (deep > 0.02) { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `rgba(18,5,0,${deep * 0.9})`); q.addColorStop(1, `rgba(18,5,0,${deep * 0.5})`); g.fillStyle = q; g.fillRect(-4, -2, w + 8, h + 4) }
    g.restore()
    if (main) {
      for (const q of [4, h - 4]) P.line(path(p => { p.moveTo(25, q); p.lineTo(w - 25, q) }), 0.8, GILT, 0.8)
      P.daisy(w - 39, h / 2, h * 0.3, o * 0.5)
    }
    if (item.kind === 'switch') this.flower(P, w - 34, h / 2, on, feel)
    const f = `600 ${main ? 15.5 : small ? 12.8 : 13.4}px ${SERIF}`, tx = small ? 20 : 30, ty = h / 2 + (main ? 5.2 : 4.6)
    say(g, item.name, tx + 0.4, ty + 0.9, f, 'rgba(26,6,0,.7)')
    say(g, item.name, tx, ty, f, faint ? '#cfbfa4' : blend('#ffeec8', '#e2cfa6', deep * 1.6))
    if (item.kind === 'pick') this.label(P, item, w - 27, h, feel)
    g.restore()
  }
  private cloth(g: Pen2D, w: number, h: number, seed: number) {
    const R = dice(seed), s = g.createLinearGradient(0, 0, 0, h)
    s.addColorStop(0, 'rgba(255,240,210,0)')
    s.addColorStop(0.28, 'rgba(255,240,210,.24)')
    s.addColorStop(0.46, 'rgba(255,240,210,0)')
    g.fillStyle = s
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,236,200' : '30,8,0'},${R(0.03, 0.1)})`; g.fillRect(R(0, w), R(0, h), R(2, 12), R(0.4, 1)) }
  }
  /** On: her daisy is open. Off: it is still a bud. */
  private flower(P: Pen, x: number, y: number, on: number, feel: MenuFeel) {
    const bloom = feel.still ? on : on > 0.02 ? clamp(spring(on, 1.1), 0, 1.12) : 0
    P.line(path(p => { p.moveTo(x - 1, y + 10); p.quadraticCurveTo(x - 0.8, y + 5, x, y + 1) }), 1.7, '#3f4a22')
    if (on > 0.3) return void P.daisy(x, y - 0.5, mix(4.4, 10, bloom), 0.1 + (1 - on) * 1.1, clamp(bloom))
    const k = 1 + on
    P.at(x, y - 1, 0, k, () => {
      P.lay(path(p => { p.moveTo(0, -7.4); p.bezierCurveTo(5, -4, 4.6, 4, 0, 4.6); p.bezierCurveTo(-4.6, 4, -5, -4, 0, -7.4) }), '#e07a45', { d: 2, w: 1.1, hi: 0.4 })
      P.line(path(p => { p.moveTo(-1.2, 1); p.quadraticCurveTo(-1.8, -3, 0, -7) }), 0.7, '#581400', 0.7)
      P.lay(path(p => { p.moveTo(-4.4, 0.4); p.quadraticCurveTo(-2, 2.2, -1.6, -2.4); p.quadraticCurveTo(0, 1.6, 1.6, -2.4); p.quadraticCurveTo(2, 2.2, 4.4, 0.4); p.quadraticCurveTo(4, 6, 0, 6); p.quadraticCurveTo(-4, 6, -4.4, 0.4) }), '#7c8a4a', { d: 1.4, w: 0.9 })
    })
  }
  /** A paper label with the value; at a press the next one comes up from below. */
  private label(P: Pen, item: Item & { kind: 'pick' }, right: number, h: number, feel: MenuFeel) {
    const g = P.g, f = `600 11.8px ${SERIF}`, { now, was } = this.labels.get(item.id) ?? { now: item.value, was: item.value }
    const t = feel.still ? 1 : rise(feel.since(item.id) / 240), w = mix(wide(g, was, f), wide(g, now, f), t) + 14, slip = path(p => p.roundRect(right - w, 4, w, h - 8, 1.5))
    P.lay(slip, '#fbefd2', { d: 1.6, w: 0.8, ink: '#5a3016' })
    g.save()
    g.clip(slip)
    const y = h / 2 + 4.1, step = h - 8
    if (t < 1) say(g, was, right - w / 2, y - t * step, f, INK, { a: 'center' })
    say(g, now, right - w / 2, y + (1 - t) * step, f, INK, { a: 'center' })
    g.restore()
  }
  /** The brass rule with the daisy to slide, on a shelf of its own. */
  private rule(P: Pen, feel: MenuFeel, y: number) {
    const [x, , w] = this.spots[0].size!, g = P.g
    this.kept.put(g, `rule ${w}`, EDGE + POST - 1, y - 2, W - 2 * POST + 2, 46, q => {
      const Q = new Pen(q, 'claude'), b = path(p => p.rect(1, 2, W - 2 * POST, 39)), x0 = x - EDGE - POST + 1
      Q.lay(b, '#a0683d', { to: '#7a4524', box: [0, 2, 0, 41], d: 2.4, w: 1.4, hi: 0.3, shade: '#2a0f04' })
      const R = dice(9)
      q.save()
      q.clip(b)
      for (let i = 0; i < 7; i++) { const a = 4 + i * 5.4; Q.line(path(p => { p.moveTo(0, a); p.bezierCurveTo(80, a + R(-2, 2), 170, a + R(-2, 2), W, a + R(-1, 1)) }), 0.7, '#4c260f', 0.36) }
      q.restore()
      Q.metal(path(p => p.roundRect(x0 - 5, 16, w + 10, 9.6, 2)), 0, 12, 0, 28, { w: 1.1 })
      for (let i = 0; i <= 20; i++) Q.line(path(p => { const a = x0 + (i * w) / 20; p.moveTo(a, 16.6); p.lineTo(a, i % 5 ? 19.6 : 22.2) }), 0.8, '#5a2c0c', 0.9)
    })
    figure(g, this.faces, this.who, EDGE + POST + 20, y + 35, 21)
    figure(g, this.faces, this.who, EDGE + W - POST - 21, y + 38, 35)
    const kx = x + w * feel.size, o = feel.over('size'), d = feel.down('size'), up = y + 9 - o * 1.2 + d * 1.6
    g.save()
    g.shadowColor = 'rgba(30,8,0,.55)'
    g.shadowBlur = 3.4
    g.shadowOffsetY = 2
    g.fillStyle = '#5a2c0c'
    g.fillRect(kx - 5.4, up + 2, 10.8, 16)
    g.restore()
    P.lay(path(p => { p.moveTo(kx - 6.6, up); p.lineTo(kx + 6.6, up); p.lineTo(kx + 6.6, up + 15.6); p.lineTo(kx, up + 23); p.lineTo(kx - 6.6, up + 15.6); p.closePath() }), blend('#fff0cf', '#ffffff', o * 0.6), { d: 2.4, w: feel.focus === 'size' ? 2.6 : 1.4 })
    P.daisy(kx, up + 8.6, 5.4)
  }
  /** Her likeness in an oval frame. Not out on the desktop: the frame hangs with its back to us. */
  private portrait(P: Pen, item: Item & { kind: 'girl' }, [bx, by, w]: Box, feel: MenuFeel) {
    const g = P.g, on = feel.on(item.id), o = feel.over(item.id), d = feel.down(item.id), x = bx + w / 2, y = by + 37 + this.jump(feel, 4)
    const rx = 31, ry = 35.5, rock = feel.still ? 0 : clamp((feel.t - SET) / 30) * sin((feel.t - SET) / 46 + ['claude', 'gemini', 'gpt'].indexOf(item.id)) * 0.075 * Math.exp(-max(0, feel.t - SET) / 170), turn = feel.still ? 1 : abs(Math.cos(on * PI)), shown = on >= 0.5
    g.save()
    g.translate(x, y + ry)
    g.rotate(rock + (feel.still ? 0 : sin(clamp(feel.since(item.id) / 620) * PI * 3) * 0.05 * (1 - clamp(feel.since(item.id) / 620))))
    g.scale(max(0.03, turn) * (1 + o * 0.03 - d * 0.03), 1 + o * 0.03 - d * 0.03)
    g.translate(0, -ry)
    g.save()
    g.shadowColor = 'rgba(12,3,0,.7)'
    g.shadowBlur = 6
    g.shadowOffsetX = 2
    g.shadowOffsetY = 3
    g.fillStyle = '#2a0f04'
    g.beginPath()
    g.ellipse(0, 0, rx - 1, ry - 1, 0, 0, TAU)
    g.fill()
    g.restore()
    const inner = path(p => p.ellipse(0, 0, rx - 4.6, ry - 4.6, 0, 0, TAU))
    P.metal(path(p => p.ellipse(0, 0, rx, ry, 0, 0, TAU)), -22, -30, 22, 30, { w: feel.focus === item.id ? 2.8 : 1.5 })
    if (shown) {
      P.lay(inner, { claude: '#4c5a3e', gpt: '#4f4878', gemini: '#75416a' }[item.id], { d: 0, w: 0 })
      const q = g.createRadialGradient(-7, -10, 2, 0, 0, 35)
      q.addColorStop(0, 'rgba(255,236,196,.36)')
      q.addColorStop(1, 'rgba(20,4,0,.34)')
      g.fillStyle = q
      g.fill(inner)
      // whoever is in this picture just now; the others are behind the wall or in the next one
      g.save()
      g.clip(inner)
      for (const [id, one] of (Object.entries(this.cast) as [Girl, Walker][]).sort((p, q) => p[1].z - q[1].z)) {
        const u = one.x - x, step = min(1, abs(one.v) / 110)
        if (abs(u) > rx + one.s * 0.62 || !this.pages[0].some(other => other.id === id && other.kind === 'girl' && other.on)) continue
        P.at(u, one.y - abs(sin(one.way / 9)) * 2.6 * step + 20, one.r + clamp(one.v / 3600, -0.09, 0.09) + sin(one.way / 9) * 0.05 * step, 1, () => bust(g, this.faces, id, 0, -20, one.s))
      }
      g.restore()
      P.line(inner, 1.2, '#3c0a00')
      // glass
      g.save()
      g.clip(inner)
      g.fillStyle = 'rgba(255,255,255,.16)'
      g.beginPath()
      g.moveTo(-28, -12)
      g.lineTo(6, -36)
      g.lineTo(15, -36)
      g.lineTo(-28, 0)
      g.fill()
      g.restore()
    } else {
      g.save()
      g.clip(inner)
      paper(g, inner, -27, -31, 54, 62, 61)
      g.fillStyle = 'rgba(92,52,20,.34)'
      g.fillRect(-28, -33, 56, 66)
      g.restore()
      P.line(inner, 1.2, '#3c0a00')
      P.line(path(p => { p.moveTo(-17, -10); p.quadraticCurveTo(0, -1, 17, -10) }), 1.1, '#3c1808')
      for (const s of [-1, 1]) P.metal(path(p => p.arc(s * 17, -10, 2.1, 0, TAU)), s * 17 - 2, -12, s * 17 + 2, -8, { w: 0.8 })
    }
    g.restore()
    // the plate under it does not turn
    const nw = max(42, wide(g, item.name, PLATE) + 15), py = by + 73 + this.jump(feel, 4)
    P.metal(path(p => p.roundRect(x - nw / 2, py, nw, 16.4, 2)), x - 22, py - 1, x + 22, py + 17, { w: 1 })
    say(g, item.name, x, py + 12.3, PLATE, '#3c0a00', { a: 'center' })
  }
}
const PLATE = `650 12.6px ${SERIF}`
