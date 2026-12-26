// Gemini's menu: a flight case. In its lid stands a small stage with the three on it, in its lower half
// lies the desk of light the show is run from. What is pointed at there is tried out up on the stage.
import type { Girl } from '../../../../core/cast'
import { figure } from './faces'
import { Trial } from './feel'
import { beam, cheer, DIM, glow, GOLD, heart, INK, LIGHT, NAVY, PALE, prism, spark, UI } from './gemini-stage'
import { abs, blend, clamp, cos, exp, Leaves, max, min, mix, path, Pen, PI, rise, say, scaleOf, sheet, sin, smooth, Swing, TAU, wide, wrap, type Sheet } from './ink'
import type { Box, Faces, Item, MenuArt, MenuFeel, Pages, Pen2D, Point } from './world'

const EDGE = 14
const W = 304
const CX = EDGE + W / 2
const RIM = 9
/** The lid: the stage, and its front edge with the names. */
const TOP = 9
const LID = 161
const SX = EDGE + RIM
const SW = W - 2 * RIM
const SY = TOP + RIM
const NAMES = 20
const FRONT = TOP + LID - NAMES
const DEEP = 25
const FEET = FRONT - 7
/** The desk: the fader first, then the fields of light. */
const FADER = TOP + LID + 18
const FIELDS = TOP + LID + 36
const GRID = 126
const GAP = 6
const LAST = 30
const FOOT = FIELDS + GRID + GAP + LAST + 12
const BELOW = 15
const MARK = 88
const HOME: Record<Girl, number> = { claude: -1, gpt: 0, gemini: 1 }
const SPOT: Record<Girl, string> = { claude: '#ffab6e', gpt: '#cbbcff', gemini: '#ff86d2' }
const NAME = `700 12.5px ${UI}`
const SMALL = `650 11.8px ${UI}`
const LARGE = `750 14.5px ${UI}`
const MAIN = `800 18px ${UI}`

const hue = (u: number) => (u < 0.5 ? blend(LIGHT[0], '#a77dff', u * 2) : blend('#a77dff', LIGHT[2], u * 2 - 1))
type Pose = { x: number; y: number; r: number; h: number; a: number }
type Actor = { from: Pose; now: Pose; /** How far she has come up through the floor. */ up: number; land: number }
type Field = { item: Item; box: Box; c: string }

export class Case implements MenuArt {
  private readonly kept = new Leaves()
  private pages!: Pages
  private who: Girl = 'gemini'
  private faces: Faces = {}
  private spots: [Record<string, Box>, Record<string, Box>] = [{}, {}]
  private fields: [Field[], Field[]] = [[], []]
  private to: 0 | 1 = 0
  /** The light that carries the other page over the desk: where it starts, how long it has been on its way. */
  private wave = { at: [CX, FOOT] as Point, ms: 1e9 }
  private readonly hits: { at: Point; id: string; ms: number }[] = []
  private readonly seen = new Map<string, number>()
  private readonly cast = {} as Record<Girl, Actor>
  private readonly scene = new Trial()
  private readonly labels = new Map<string, { now: string; was: string }>()
  private photo: { k: number; inside: Sheet; outside: Sheet } | null = null
  private readonly tall = new Swing(0, 260, 26)
  private calm = 0
  /** Where the fields of the second page begin: with a fourth row of them, in the place of the fader, which rests there anyway. */
  private brim = FIELDS
  private readonly sent = new Set<string>()

  plan(g: Pen2D, pages: Pages, who: Girl, faces: Faces) {
    this.pages = pages
    this.who = who
    this.faces = faces
    const a: Record<string, Box> = {}, b: Record<string, Box> = {}
    for (const item of pages[0]) if (item.kind === 'girl') a[item.id] = [CX + HOME[item.id] * MARK - 43, SY + 4, 86, LID - RIM - 6]
    a.size = [EDGE + 58, FADER - 13, W - 116, 26]
    const x = EDGE + RIM + 1, w = W - 2 * RIM - 2, col = (w - 2 * GAP) / 3
    const lay = (i: 0 | 1, spots: Record<string, Box>) => {
      const list = pages[i].filter(item => item.kind === 'do' || item.kind === 'switch' || item.kind === 'pick'), led = list[0]?.kind === 'do' && list[0].main === true, rows = Math.max(1, Math.ceil((list.length + (led ? 1 : 0)) / 3)), top = rows > 3 ? FIELDS - 31 : FIELDS, h = (GRID + FIELDS - top - (rows - 1) * GAP) / rows, spare = rows * 3 - list.length
      if (i) this.brim = top
      let n = 0
      this.fields[i] = list.map((item, q) => {
        // whoever leads gets the empty places, or else the last one
        const many = q === (led ? 0 : list.length - 1) ? 1 + spare : 1, c = n % 3, r = (n / 3) | 0
        n += many
        const box: Box = [x + c * (col + GAP), top + r * (h + GAP), col * many + GAP * (many - 1), h]
        spots[item.id] = box
        return { item, box, c: hue(clamp((c + (many - 1) / 2) / 2 * 0.7 + (r / max(1, rows - 1)) * 0.3)) }
      })
      const turn = pages[i].find(item => item.kind === 'turn')
      if (turn) { const box: Box = [x, FIELDS + GRID + GAP, w, LAST]; spots[turn.id] = box; this.fields[i].push({ item: turn, box, c: '#a77dff' }) }
    }
    lay(0, a)
    lay(1, b)
    this.spots = [a, b]
    for (const item of pages[1]) if (item.kind === 'pick') { const had = this.labels.get(item.id); if (!had) this.labels.set(item.id, { now: item.value, was: item.value }); else if (had.now !== item.value) this.labels.set(item.id, { now: item.value, was: had.now }) }
    void g
    return { w: W + 2 * EDGE, h: FOOT + BELOW, spots: this.spots }
  }

  draw(g: Pen2D, feel: MenuFeel) {
    const P = new Pen(g, 'gemini'), { t, dt, still, to } = feel, k = scaleOf(g)
    this.notice(feel)
    // the case opens: first its lid is seen from outside, then the stage comes up in it
    const open = still ? 1 : clamp((t - 30) / 250), turn = PI * (1 - smooth(open)) * 0.98
    g.save()
    // it is put down, and springs open
    if (!still && t < 50) g.translate(0, -(1 - (t / 50) ** 2) * 9)
    this.kept.put(g, 'shade', 0, 0, W + 2 * EDGE, FOOT + BELOW, q => { q.shadowColor = 'rgba(20,8,50,.5)'; q.shadowBlur = 11; q.shadowOffsetY = 4; q.fillStyle = NAVY[1]; q.fill(this.base()); })
    this.kept.put(g, 'base', 0, 0, W + 2 * EDGE, FOOT + BELOW, q => this.desk(new Pen(q, 'gemini')))
    this.fader(P, feel, k)
    this.board(P, feel, k)
    if (turn < 0.01) this.stage(P, feel, k)
    else this.lid(g, k, turn)
    // what flies up when something is pressed
    if (!still) this.hits.forEach((hit, i) => { if (['hug', 'stack', 'open'].includes(hit.id) || this.pages[0].some(item => item.kind === 'girl' && item.id === hit.id && item.on)) cheer(g, hit.at[0], hit.at[1], hit.ms, i + 3) })
    g.restore()
    void dt
    void to
    return still ? 0 : t < 1400 || this.wave.ms < 500 || this.hits.length || this.scene.ms < 1200 || this.scene.id ? 60 : 30
  }

  /** Presses, and how long ago; what is pointed at. */
  private notice(feel: MenuFeel) {
    const { t, dt, still } = feel, middle = (id: string): Point => { const s = this.spots[this.to][id] ?? this.spots[0][id] ?? this.spots[1][id]!; return [s[0] + s[2] / 2, s[1] + s[3] / 2] }
    if (feel.to !== this.to) { this.to = feel.to; if (still) this.wave.ms = 1e9 }
    for (const hit of this.hits) hit.ms += dt
    while (this.hits[0] && this.hits[0].ms > 950) this.hits.shift()
    this.wave.ms += dt
    for (const item of this.pages.flat()) {
      const ms = feel.since(item.id), had = this.seen.get(item.id) ?? 1e9
      this.seen.set(item.id, ms)
      if (ms > had || ms > 60 || item.kind === 'size') continue
      const p = feel.pointer, box = this.spots[item.kind === 'turn' ? (item.id === 'more' ? 0 : 1) : this.to][item.id], at: Point = p && box && p[0] > box[0] && p[0] < box[0] + box[2] && p[1] > box[1] && p[1] < box[1] + box[3] ? [p[0], p[1]] : middle(item.id)
      if (had > 60) this.hits.push({ at, id: item.id, ms })
      if (item.kind === 'turn') this.wave = { at, ms: 0 }
      // sent off, she does not peep out again at once
      if (item.kind === 'girl' && !item.on) this.sent.add(item.id)
    }
    if (this.scene.look(feel, this.pages[this.to])) for (const actor of Object.values(this.cast)) actor.from = { ...actor.now }
  }

  // ---------------------------------------------------------------------------------- the stage in the lid
  private stage(P: Pen, feel: MenuFeel, k: number) {
    const { g } = P, { t, dt, still } = feel, out = this.pages[0].filter((item): item is Item & { kind: 'girl' } => item.kind === 'girl'), on = still ? 1 : rise((t - 230) / 260), second = this.to === 1
    this.calm += ((second ? 1 : 0) - this.calm) * (still ? 1 : 1 - exp(-dt / 130))
    const inside = path(p => p.rect(SX, SY, SW, FRONT - SY))
    this.kept.put(g, 'lid', 0, 0, W + 2 * EDGE, TOP + LID + 8, q => this.lidInside(new Pen(q, 'gemini')))
    g.save()
    g.clip(inside)
    this.wall(P, feel, k, on)
    // where everyone goes
    const size = this.pages[0].find(item => item.kind === 'size'), team = Boolean(size && /team/.test(size.name)), tall = still ? feel.size : this.tall.step(feel.size, dt), high = (who: Girl) => (team || who === this.who ? mix(46, 101, clamp(tall, 0, 1.08)) : 66)
    const here = out.filter(item => item.on).map(item => item.id), order: Girl[] = ['claude', 'gpt', 'gemini']
    for (const item of out) {
      const { id } = item, home: Pose = { x: CX + HOME[id] * MARK, y: 0, r: 0, h: high(id), a: 1 }, had = this.cast[id]
      this.cast[id] ??= { from: home, now: { ...home }, up: 0, land: 1e9 }
      const actor = this.cast[id], goal = still ? home : this.goal(id, home, here, this.scene.ms)
      // she jumps to where she is wanted: up, over, down, and gives in a little where she lands
      const far = Math.hypot(goal.x - actor.from.x, goal.y - actor.from.y), late = far < 2 ? 0 : 55 * order.indexOf(id), ms = this.scene.ms - late, D = 210 + min(170, far * 1.4), u = clamp(ms / D), was = actor.now
      actor.now = far < 2 || still ? { ...goal } : { x: mix(actor.from.x, goal.x, u), y: mix(actor.from.y, goal.y, u) + 4 * (13 + far * 0.13) * u * (1 - u), r: mix(actor.from.r, goal.r, smooth(u)), h: mix(actor.from.h, goal.h, smooth(u)), a: goal.a }
      if (!still) actor.now.a = was.a + clamp(goal.a - was.a, -dt / 150, dt / 170)
      if (far >= 2 && u >= 1 && ms - dt < D) actor.land = 0
      actor.land += dt
      // through the floor on a lift, as at a concert
      if (item.on || feel.over(id) < 0.05) this.sent.delete(id)
      const wants = item.on ? 1 : feel.over(id) > 0.4 && this.to === 0 && !this.sent.has(id) ? 0.42 : 0, before = actor.up
      if (t < 300 && !still) actor.up = 0
      else actor.up = still ? wants : actor.up + (wants - actor.up) * (1 - exp(-dt / (wants > actor.up ? 75 : 90)))
      if (before < 0.94 && actor.up >= 0.94) actor.land = 0
    }
    this.floor(P, feel, k, here)
    // from the back to the front: whoever is higher up stands on the others' heads
    for (const id of [...order].sort((a, b) => (this.cast[a]?.now.y ?? 0) - (this.cast[b]?.now.y ?? 0))) if (this.cast[id]) this.girl(P, id, feel)
    this.props(P, feel, k, here)
    // before them: dust in the light, the wings at both sides
    this.kept.put(g, 'wings', 0, 0, W + 2 * EDGE, TOP + LID, q => this.wings(new Pen(q, 'gemini')))
    for (const id of order) P.at(CX + HOME[id] * 80, SY + 3, -this.aim(id), 1, () => this.lamp(P, SPOT[id]))
    if (on < 1) { g.fillStyle = `rgba(14,7,38,${0.9 * (1 - on)})`; g.fillRect(SX, SY, SW, FRONT - SY) }
    g.restore()
    for (const item of out) {
      const x = CX + HOME[item.id] * MARK, lit = feel.on(item.id), o = this.to ? 0 : feel.over(item.id), y = FRONT + 13.8, dim = 1 - this.calm * 0.55, w = wide(g, item.name, NAME)
      g.save()
      g.globalAlpha *= dim
      if (lit > 0.02) { glow(g, k, SPOT[item.id], x, FRONT + 9, 34, 0.28 * lit + 0.25 * o); P.line(path(p => { p.moveTo(x - w / 2 - 2, FRONT + 17.4); p.lineTo(x + w / 2 + 2, FRONT + 17.4) }), 1.5, SPOT[item.id], lit) }
      say(g, item.name, x, y, NAME, blend(blend('#8f82c8', '#ffffff', lit), '#ffffff', o), { a: 'center' })
      if (item.me) { g.fillStyle = GOLD; g.translate(x - w / 2 - 9, FRONT + 9.2); g.fill(spark(4.4, 0.36)) }
      g.restore()
      if (feel.focus === item.id) P.line(path(p => p.roundRect(x - 42, SY + 5, 84, LID - RIM - 9, 5)), 2, GOLD)
    }
  }
  /** Where she is wanted in what is tried out just now. `ms`: since it began. */
  private goal(id: Girl, home: Pose, here: Girl[], ms: number): Pose {
    const { id: scene } = this.scene, me = id === this.who, n = here.indexOf(id), all = here.length, beat = abs(sin(ms / 260 + HOME[id])) , mid = (all - 1) / 2
    if (n < 0) return home
    const inWall = this.pages[0].some(item => item.id === 'wall' && item.name === 'Come out'), wall: Pose = { ...home, x: SX + SW - 16, r: -0.24, y: 6 }
    if (scene === 'wall') return me ? (inWall ? home : { ...wall, r: -0.24 + 0.05 * sin(ms / 240) }) : home
    if (me && inWall && this.to === 0 && scene !== 'hug' && scene !== 'stack') return wall
    // what only she does, she does alone in the middle: the others go down with the lift
    if (scene && ['link', 'stay', 'keys', 'through', 'idle', 'rest', 'quiet'].includes(scene) && !me) return { ...home, a: 0 }
    switch (scene) {
      case null: return { ...home, r: 0.022 * sin(ms / 420 + HOME[id] * 1.7), y: 0 }
      case 'claude': case 'gpt': case 'gemini': return id === scene ? { ...home, y: abs(sin(ms / 175)) * 9, r: 0.05 * sin(ms / 175) } : home
      case 'open': return { ...home, y: max(0, sin(ms / 210 - HOME[id] * 0.9)) * 12 }
      case 'hug': return { ...home, x: CX + (n - mid) * home.h * 0.52, r: (mid - n) * 0.1 + 0.03 * sin(ms / 300), h: home.h * 0.98 }
      case 'stack': { const h = min(home.h, 119 / (1 + 0.79 * (all - 1))), place = me ? 0 : here.filter(one => one !== this.who).indexOf(id) + 1; return { x: CX + sin(ms / 330 - place * 0.5) * place * 2.2, y: place * h * 0.79, r: sin(ms / 330 - place * 0.5) * 0.035 * (place + 1), h, a: 1 } }
      case 'screen': { if (!me) return home; const u = (ms % 1900) / 1900, x = u < 0.3 ? mix(home.x, SX + SW + 50, (u / 0.3) ** 1.4) : u < 0.66 ? mix(SX - 50, home.x, rise((u - 0.34) / 0.32)) : home.x; return { ...home, x, y: u < 0.66 ? abs(sin(u * 34)) * 7 : 0, r: u < 0.66 ? 0.07 : 0 } }
      // ---- the second page: what each switch is for
      case 'link': { const u = (ms % 3000) / 1000, f = (rise((u - 0.35) / 0.25) + rise((u - 1.25) / 0.25)) * (1 - smooth((u - 2.6) / 0.35)); return { ...home, x: CX, y: f * 15, h: min(home.h, 74) } }
      case 'together': { const u = (ms % 3000) / 1000, f = (rise((u - 0.35) / 0.25) + rise((u - 1.25) / 0.25)) * (1 - smooth((u - 2.6) / 0.35)); return { ...home, x: CX + (n - mid) * 62, y: f * 15, h: min(home.h, 74) } }
      case 'stay': { const u = (ms % 3400) / 1000, up = smooth((u - 0.2) / 0.6) * (1 - smooth((u - 2.9) / 0.35)); return { ...home, x: mix(CX - 60, CX + 34, up), y: up * 34 + (u > 1 && u < 2.9 ? sin(u * 3) * 1 : 0), r: 0.1 * sin(u * 7) * up * clamp(1.4 - u), h: min(home.h, 74) } }
      case 'keys': return { ...home, x: CX, y: 8 + max(0, sin(ms / 95)) * 2.2, h: min(home.h, 80) }
      case 'shy': { const u = (ms % 3000) / 1000; return { ...home, a: 1 - smooth((u - 0.4) / 0.3) * (1 - smooth((u - 2.2) / 0.3)) } }
      case 'idle': return { ...home, x: CX + sin(ms / 520) * 34, y: abs(sin(ms / 173)) * 6, r: 0.08 * sin(ms / 346) }
      case 'rest': return { ...home, x: CX - 24 }
      case 'quiet': return { ...home, x: CX - 6 }
      case 'through': return { ...home, x: CX, a: mix(1, 0.4, smooth((((ms % 2600) / 1000) - 0.5) / 0.25) * (1 - smooth((((ms % 2600) / 1000) - 2.1) / 0.3))) }
      default: return { ...home, y: beat * 0 }
    }
  }
  private girl(P: Pen, id: Girl, feel: MenuFeel) {
    const { g } = P, { now, up, land } = this.cast[id], h = now.h, hidden = (1 - up * now.a) * (h + 8)
    if (up * now.a < 0.02) return
    const through = this.scene.id === 'through' && id === this.who, give = feel.still ? 0 : exp(-land / 95) * cos(land / 38) * 0.13, x = now.x, y = FEET - now.y + (through ? 0 : hidden)
    g.save()
    // whoever is not there yet is under the floor
    if (!through && hidden > 0.5) g.clip(path(p => p.rect(0, 0, W + 2 * EDGE, FEET + 2)))
    if (through) g.globalAlpha *= now.a
    g.translate(x, y)
    g.rotate(now.r)
    g.scale(1 + give * 0.7, 1 - give)
    figure(g, this.faces, id, 0, 0, h)
    g.restore()
  }
  private wall(P: Pen, feel: MenuFeel, k: number, on: number) {
    const { g } = P, { t, still } = feel, back = FRONT - DEEP, s = still ? 0 : t, h = back - SY
    // a wall of light: slow waves of her colours
    const f = g.createLinearGradient(SX, 0, SX + SW, 0)
    for (let i = 0; i <= 6; i++) f.addColorStop(i / 6, blend(blend('#1d1149', hue((sin(s / 2600 + i * 0.7) + 1) / 2), 0.34 - this.calm * 0.16), '#150c38', 0.1))
    g.fillStyle = f
    g.fillRect(SX, SY, SW, h + 1)
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 26; i++) { const x = SX + 6 + i * 11, a = (0.10 + 0.13 * (sin(s / 430 + i * 0.5) + 1)) * (1 - this.calm * 0.7) * on, high = h * (0.3 + 0.26 * (sin(s / 610 + i * 0.83) + 1)); const q = g.createLinearGradient(0, back, 0, back - high); q.addColorStop(0, hue(i / 25)); q.addColorStop(1, `${hue(i / 25)}00`); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x, back - high, 6, high) }
    g.restore()
    const show = this.scene.id === 'open' ? smooth((this.scene.ms) / 220) : 0
    if (show > 0.01) { g.save(); g.globalAlpha *= show; glow(g, k, LIGHT[0], CX, SY + 30, 90, 0.6); say(g, 'Bridge', CX, SY + 32, `900 26px ${UI}`, '#ffffff', { a: 'center', ls: 1 }); g.restore() }
    else { g.save(); g.globalAlpha *= 0.5 * on * (1 - this.calm * 0.5); prism(P, CX, SY + 32, 17, 0, s / 1100); g.restore() }
    // the floor: polished, so the wall stands in it once more
    const q = g.createLinearGradient(0, back, 0, FRONT)
    q.addColorStop(0, '#4a2f92')
    q.addColorStop(0.3, '#2a1a62')
    q.addColorStop(1, '#1a0f44')
    g.fillStyle = q
    g.fillRect(SX, back, SW, DEEP)
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 26; i++) { const x = SX + 6 + i * 11, a = (0.05 + 0.06 * (sin(s / 430 + i * 0.5) + 1)) * (1 - this.calm * 0.7) * on; g.globalAlpha = a; g.fillStyle = hue(i / 25); g.beginPath(); g.moveTo(x, back); g.lineTo(x + 6, back); g.lineTo(CX + (x + 6 - CX) * 1.12, FRONT); g.lineTo(CX + (x - CX) * 1.12, FRONT); g.fill() }
    g.restore()
    P.line(path(p => { p.moveTo(SX, back); p.lineTo(SX + SW, back) }), 1, '#9f86ff', 0.6)
  }
  /** Marks, pools of light, and everyone upside down in the polish. */
  private floor(P: Pen, feel: MenuFeel, k: number, here: Girl[]) {
    const { g } = P, dim = 1 - this.calm * 0.35
    for (const id of ['claude', 'gpt', 'gemini'] as const) {
      const actor = this.cast[id]
      if (!actor) continue
      const { now, up } = actor, home = CX + HOME[id] * MARK, lit = here.includes(id) ? up * now.a : 0, o = this.to ? 0 : feel.over(id)
      g.save()
      g.globalAlpha *= 0.75 - lit * 0.55
      P.at(home, FEET, 0, 1, () => { g.scale(1, 0.42); g.strokeStyle = SPOT[id]; g.lineWidth = 1.6; g.stroke(spark(12, 0.4)) })
      g.restore()
      if (lit < 0.03) continue
      beam(g, CX + HOME[id] * 80, SY + 9, this.aim(id), FEET - SY + 24, 0.2, SPOT[id], (0.42 + 0.2 * o) * lit * dim)
      g.save()
      g.globalCompositeOperation = 'lighter'
      g.globalAlpha *= (0.5 + 0.25 * o) * lit * dim
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 32)
      q.addColorStop(0, `${SPOT[id]}cc`)
      q.addColorStop(0.6, `${SPOT[id]}55`)
      q.addColorStop(1, `${SPOT[id]}00`)
      g.translate(now.x, FEET + 0.5)
      g.scale(1, 0.28)
      g.fillStyle = q
      g.fillRect(-32, -32, 64, 64)
      g.restore()
      if (up * now.a > 0.9) { g.save(); g.globalAlpha *= 0.2; g.beginPath(); g.rect(SX, FEET, SW, FRONT - FEET); g.clip(); g.translate(now.x, FEET + now.y * 0.9); g.scale(1, -1); g.rotate(-now.r); figure(g, this.faces, id, 0, 0, now.h); g.restore() }
    }
    void k
  }
  /** Three lamps follow them; the angle one hangs at. */
  private aim(id: Girl) { return Math.atan2((this.cast[id]?.now.x ?? CX) - CX - HOME[id] * 80, FEET - SY - 9) }
  /** Things that belong to what is tried out. */
  private props(P: Pen, feel: MenuFeel, k: number, here: Girl[]) {
    const { g } = P, { id } = this.scene, ms = this.scene.ms, me = this.cast[this.who]?.now
    if (!id || !me || feel.still) return
    const come = clamp(ms / 160), u = (ms % 3000) / 1000, head = FEET - me.y - me.h
    g.save()
    g.globalAlpha *= come
    const slab = (x: number, y: number, w: number, n: number, a: number) => { if (a <= 0.01) return; const X = x + (1 - a) * (n % 2 ? 170 : -170); P.lay(path(p => p.roundRect(X - w / 2, y, w, 14, 2.5)), n % 2 ? '#8fdcff' : '#ff9bd4', { to: n % 2 ? '#5b8cf0' : '#b45fe0', box: [0, y, 0, y + 14], d: 2, w: 1.3 }); for (let i = 0; i < w / 14 - 1; i++) { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(X - w / 2 + 7 + i * 14, y + 5, 7, 4) } }
    switch (id) {
      case 'hug': for (let i = 0; i < 4; i++) { const q = ((ms / 1500 + i / 4) % 1), x = CX + sin(i * 2.4) * 34 + sin(q * 6 + i) * 4; g.save(); g.globalAlpha *= sin(q * PI); g.translate(x, FEET - 50 - q * 52); g.fillStyle = i % 2 ? '#ff86c8' : '#ffd0ea'; heart(g, 4.6); g.restore() } break
      case 'link': case 'together': { const w = id === 'link' ? 66 : 62 * here.length + 12, gone = 1 - smooth((u - 2.6) / 0.35); slab(CX, FEET - 14 * 1 + (1 - gone) * 30, w, 0, rise((u - 0.2) / 0.28)); slab(CX, FEET - 14 * 2 - 1 + (1 - gone) * 30, w, 1, rise((u - 1.1) / 0.28)); break }
      case 'stay': { const q = (ms % 3400) / 1000, hold = q < 1.05; if (q > 0.05 && q < 1.5) this.hand(P, me.x + 6 + (hold ? 0 : (q - 1.05) * 90), head + 12 - (hold ? 0 : (q - 1.05) * 60), hold && q > 0.18, clamp((1.5 - q) / 0.3) * clamp((q - 0.05) / 0.12)); break }
      case 'keys': this.keyboard(P, CX, FEET - 9, ms); break
      case 'quiet': { const q = (ms % 2600) / 1000, a = q < 0.25 ? spring(q / 0.25) : 1 - smooth((q - 1) / 0.25); if (a > 0.02) this.bubble(P, me.x + 26, head + 4, a); if (q > 1.2) for (let i = 0; i < 3; i++) { const e = clamp((q - 1.25 - i * 0.22) / 0.9); if (e > 0 && e < 1) say(g, 'z', me.x + 22 + i * 7 + e * 5, head + 16 - i * 8 - e * 8, `800 ${11 + i * 2.5}px ${UI}`, '#cfe4ff', { alpha: sin(e * PI) }) } break }
      case 'through': { const q = (ms % 2600) / 1000, x = mix(CX + 74, CX + 6, smooth(q / 0.5)), y = mix(FEET - 4, FEET - 40, smooth(q / 0.5)), hit = q - 0.85; if (hit > 0 && hit < 0.6) { P.line(path(p => p.ellipse(x, y, 5 + hit * 44, (5 + hit * 44) * 0.8, 0, 0, TAU)), 2 * (1 - hit / 0.6), '#ffffff', 1 - hit / 0.6) } this.arrow(P, x, y, hit > 0 && hit < 0.12 ? 0.88 : 1); break }
      case 'shy': { const a = smooth((u - 0.3) / 0.35) * (1 - smooth((u - 2.2) / 0.35)); if (a > 0.01) { const w = mix(60, SW + 4, a), h = mix(34, FRONT - SY + 4, a), y = mix(SY + 14, SY - 2, a), box = path(p => p.rect(CX - w / 2, y, w, h)); g.save(); g.globalAlpha *= clamp(a * 3); const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, '#0c1433'); f.addColorStop(0.62, '#3d5fae'); f.addColorStop(1, '#f2a7a0'); g.fillStyle = f; g.fill(box); g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(CX, y + h * 0.5, 13 * mix(0.5, 1, a), 0, TAU); g.fill(); g.fillStyle = '#2a2158'; g.beginPath(); const r = 6 * mix(0.5, 1, a); g.moveTo(CX - r * 0.6, y + h / 2 - r); g.lineTo(CX + r, y + h / 2); g.lineTo(CX - r * 0.6, y + h / 2 + r); g.fill(); g.restore() } break }
      case 'idle': for (let i = 0; i < 3; i++) { const q = ((ms / 1400 + i / 3) % 1), x = me.x + 26 + i * 6 + sin(q * 5 + i) * 5; this.note(P, x, FEET - me.h * 0.62 - q * 40, sin(q * PI), i) } break
      case 'rest': { const a = spring(clamp((ms - 60) / 320)); g.save(); g.clip(path(p => p.rect(SX, SY, SW, FEET + 3 - SY))); this.cup(P, me.x + 50, FEET + 1 + (1 - a) * 54, ms); g.restore(); break }
      default: break
    }
    g.restore()
    void k
  }
  private arrow(P: Pen, x: number, y: number, s: number) { P.at(x, y, 0, s, () => { P.lay(path(p => { p.moveTo(0, 0); p.lineTo(0, 17); p.lineTo(4.4, 13.2); p.lineTo(7.4, 19.4); p.lineTo(10.4, 18); p.lineTo(7.5, 12); p.lineTo(13, 11.6); p.closePath() }), '#ffffff', { d: 1.2, w: 1.5 }) }) }
  /** The pointer as it holds something. */
  private hand(P: Pen, x: number, y: number, shut: boolean, a: number) { P.g.save(); P.g.globalAlpha *= a; P.at(x, y, 0, 1, () => { const f = shut ? 5 : 9; P.lay(path(p => { p.moveTo(-6, 4); p.bezierCurveTo(-9, 0, -7, -2, -4.6, 0); p.lineTo(-4.4, -f); p.bezierCurveTo(-4.4, -f - 3, -0.6, -f - 3, -0.6, -f); p.lineTo(-0.4, -f - 1); p.bezierCurveTo(-0.2, -f - 4, 3.4, -f - 4, 3.4, -f - 0.6); p.bezierCurveTo(3.8, -f - 3, 7, -f - 2.6, 7, -f + 0.6); p.bezierCurveTo(7.6, -f - 1, 10.4, -f - 0.4, 10.2, -f + 2.4); p.lineTo(9.6, 5); p.bezierCurveTo(8.8, 10, 5, 11, 1.6, 10.6); p.bezierCurveTo(-2, 10.2, -3.6, 7.6, -6, 4); p.closePath() }), '#ffffff', { d: 1.6, w: 1.5 }) }); P.g.restore() }
  private bubble(P: Pen, x: number, y: number, a: number) { P.at(x, y, 0, a, () => { P.lay(path(p => { p.moveTo(-11, 9); p.lineTo(-5, 3); p.bezierCurveTo(-13, 0, -13, -17, 6, -17); p.bezierCurveTo(27, -17, 27, 5, 6, 5); p.lineTo(1, 5); p.closePath() }), '#ffffff', { d: 1.6, w: 1.4 }); P.g.fillStyle = '#6a55c8'; for (let i = 0; i < 3; i++) { P.g.beginPath(); P.g.arc(-1 + i * 7, -6, 2, 0, TAU); P.g.fill() } }) }
  private note(P: Pen, x: number, y: number, a: number, i: number) { P.g.save(); P.g.globalAlpha *= a; P.at(x, y, 0.15 * sin(y / 9), 1, () => { const c = hue(i / 2); P.g.fillStyle = c; P.g.beginPath(); P.g.ellipse(-2.4, 6, 3.4, 2.6, -0.4, 0, TAU); P.g.fill(); P.line(path(p => { p.moveTo(0.8, 5); p.lineTo(0.8, -6); p.quadraticCurveTo(5, -4.4, 5, 0) }), 1.7, c) }); P.g.restore() }
  private keyboard(P: Pen, x: number, y: number, ms: number) {
    const { g } = P
    P.lay(path(p => { p.moveTo(x - 38, y - 3); p.lineTo(x + 38, y - 3); p.lineTo(x + 43, y + 13); p.lineTo(x - 43, y + 13); p.closePath() }), '#f3ecff', { to: '#b8a7ec', box: [0, y, 0, y + 13], d: 1.8, w: 1.4 })
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) { const hit = Math.floor(ms / 190) , down = (hit * 7) % 27 === r * 9 + c, z = 1 + r * 0.05, X = x + (c - 4) * 8.2 * z, Y = y + r * 4.9; g.fillStyle = down ? LIGHT[0] : '#6d5bc0'; g.beginPath(); g.roundRect(X - 3.2 * z, Y - 1 + (down ? 0.8 : 0), 6.4 * z, 3.6, 0.9); g.fill() }
    P.at(x + 60, y + 6, 0, 1, () => { P.lay(path(p => p.ellipse(0, 0, 7.6, 6, 0, 0, TAU)), '#ffffff', { to: '#c4b5f0', box: [0, -6, 0, 6], d: 1.6, w: 1.4 }); P.line(path(p => { p.moveTo(0, -5.6); p.lineTo(0, -0.6) }), 1.2); if (Math.floor(ms / 380) % 3 === 0) { g.fillStyle = LIGHT[0]; g.beginPath(); g.ellipse(-3.2, -2.4, 2.4, 2, 0, 0, TAU); g.fill() } })
  }
  private cup(P: Pen, x: number, low: number, ms: number) {
    const { g } = P, top = low - 40, cup = path(p => { p.moveTo(x - 14, top); p.lineTo(x + 14, top); p.lineTo(x + 10.4, low - 2); p.lineTo(x - 10.4, low - 2); p.closePath() })
    P.line(path(p => { p.moveTo(x + 8, top - 15); p.lineTo(x + 4.6, top) }), 6, P.S.out)
    P.line(path(p => { p.moveTo(x + 8, top - 15); p.lineTo(x + 4.6, top) }), 3.8, '#ff8fd0')
    P.lay(cup, '#fff3fb', { to: '#a873d8', box: [0, top, 0, low], d: 1.8, w: 1.4 })
    g.fillStyle = '#3a1d52'
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x - 7.4 + (i % 5) * 3.7 + (i > 4 ? 1.8 : 0), low - 5 - (i > 4 ? 3.3 : 0), 1.9, 0, TAU); g.fill() }
    const u = (ms / 1500) % 1.4
    if (u < 1) { g.beginPath(); g.arc(mix(x + 2, x + 7.6, u), mix(low - 9, top - 12, u), 1.7, 0, TAU); g.fill() }
    P.lay(path(p => p.roundRect(x - 16, top - 4, 32, 5, 2.4)), '#ffffff', { d: 1.2, w: 1.3 })
    g.fillStyle = 'rgba(255,255,255,.9)'
    P.at(x, low - 21, 0, 1, () => g.fill(spark(6, 0.36)))
  }

  // ---------------------------------------------------------------------------------- the case itself
  private shell(m = 0) { const x = EDGE + m, y = TOP + m, r = EDGE + W - m, b = TOP + LID, c = 15 - m * 0.6; return path(p => { p.moveTo(x + c, y); p.lineTo(r - c, y); p.lineTo(r, y + c); p.lineTo(r, b); p.lineTo(x, b); p.lineTo(x, y + c); p.closePath() }) }
  private base(m = 0) { const x = EDGE + m, y = TOP + LID + 3 + m, r = EDGE + W - m, b = FOOT - m, c = 13 - m * 0.6; return path(p => { p.moveTo(x, y); p.lineTo(r, y); p.lineTo(r, b - c); p.lineTo(r - c, b); p.lineTo(x + c, b); p.lineTo(x, b - c); p.closePath() }) }
  private corner(P: Pen, x: number, y: number, sx: number, sy: number) { P.at(x, y, 0, 1, () => { P.g.scale(sx, sy); const c = path(p => { p.moveTo(-1.5, 28); p.lineTo(-1.5, 13.5); p.lineTo(13.5, -1.5); p.lineTo(28, -1.5); p.lineTo(28, 5); p.lineTo(16, 5); p.lineTo(5, 16); p.lineTo(5, 28); p.closePath() }); P.metal(c, 0, 0, 26, 26, { w: 1.3 }); P.metal(path(p => p.arc(22.6, 1.9, 1.5, 0, TAU)), 21, 0, 24, 4, { w: 0.7 }); P.metal(path(p => p.arc(1.9, 22.6, 1.5, 0, TAU)), 0, 21, 4, 24, { w: 0.7 }) }) }
  private lidInside(P: Pen) {
    const { g } = P
    P.lay(this.shell(), NAVY[0], { to: NAVY[1], box: [EDGE, TOP, EDGE + W * 0.4, TOP + LID], d: 3, w: 1.7 })
    P.line(this.shell(4), 2.8, P.S.out)
    P.line(this.shell(4), 1.5, '#e5b050')
    g.fillStyle = INK
    g.fillRect(SX - 1.5, SY - 1.5, SW + 3, LID - RIM + 1)
    // the front edge of the stage
    const f = g.createLinearGradient(0, FRONT, 0, FRONT + NAMES)
    f.addColorStop(0, '#2a1b60')
    f.addColorStop(1, '#170d3a')
    g.fillStyle = f
    g.fillRect(SX, FRONT, SW, NAMES)
    P.line(path(p => { p.moveTo(SX - 1, FRONT); p.lineTo(SX + SW + 1, FRONT) }), 3, INK)
    P.line(path(p => { p.moveTo(SX - 1, FRONT); p.lineTo(SX + SW + 1, FRONT) }), 1.5, '#e5b050')
    this.corner(P, EDGE, TOP, 1, 1)
    this.corner(P, EDGE + W, TOP, -1, 1)
    prism(P, CX, TOP + 4, 11, 0, 0.6)
    // the hinge
    for (const x of [CX - 96, CX, CX + 96]) P.metal(path(p => p.roundRect(x - 15, TOP + LID - 3, 30, 7, 3)), x - 15, TOP + LID - 3, x + 15, TOP + LID + 4, { w: 1.1 })
  }
  /** The lid from outside, as it is before it opens. */
  private outside(P: Pen) {
    P.lay(this.shell(), NAVY[0], { to: NAVY[1], box: [EDGE, TOP, EDGE + W * 0.5, TOP + LID], d: 3, w: 1.7 })
    P.line(this.shell(5), 1.5, '#e5b050')
    this.corner(P, EDGE, TOP, 1, 1)
    this.corner(P, EDGE + W, TOP, -1, 1)
    prism(P, CX, TOP + LID / 2, 40, 0, 0.6)
  }
  private lid(g: Pen2D, k: number, turn: number) {
    if (!this.photo || this.photo.k !== k) {
      const take = (paint: (P: Pen) => void) => { const im = sheet(W + 2 * EDGE, TOP + LID + 8, k), q = im.getContext('2d')!; q.scale(k, k); paint(new Pen(q, 'gemini')); return im }
      this.photo = { k, inside: take(P => { this.lidInside(P); P.g.fillStyle = '#120a30'; P.g.fillRect(SX, SY, SW, FRONT - SY) }), outside: take(P => this.outside(P)) }
    }
    // it stands up round the hinge; its free edge comes nearer on the way
    const front = turn > PI / 2, im = front ? this.photo.outside : this.photo.inside, hy = TOP + LID, h = LID + TOP, n = Math.ceil(h * k), D = 900, long = mix(1, (FOOT - hy + 3) / LID, smooth(turn / PI))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * h, b = ((i + 1) / n) * h, z = (d: number) => D / (D - d * sin(turn)), ya = hy - a * long * cos(turn) * z(a), yb = hy - b * long * cos(turn) * z(b), s = z((a + b) / 2), w = (W + 2 * EDGE) * s, top = min(ya, yb), high = abs(ya - yb) + 0.6
      if (high < 0.61) continue
      g.drawImage(im, 0, (hy - b) * k, im.width, (b - a) * k, CX - w / 2, top, w, high)
    }
  }
  private wings(P: Pen) {
    for (const s of [-1, 1]) {
      const x = s < 0 ? SX : SX + SW - 15
      P.lay(path(p => p.rect(x, SY - 4, 15, FRONT - SY + 8)), s < 0 ? '#3b2a80' : '#33246f', { to: '#1d1248', box: [x, SY, x + 15, SY], d: 0, w: 1.3 })
      P.line(path(p => { p.moveTo(x + 7.5, SY + 20); p.lineTo(x + 7.5, FRONT - 8) }), 3.4, '#1a1040')
      P.line(path(p => { p.moveTo(x + 7.5, SY + 20); p.lineTo(x + 7.5, FRONT - 8) }), 1.8, s < 0 ? LIGHT[0] : LIGHT[2])
    }
    // the frame with the lamps
    const y = SY + 1
    P.line(path(p => { p.moveTo(SX, y); p.lineTo(SX + SW, y); p.moveTo(SX, y + 5.5); p.lineTo(SX + SW, y + 5.5); for (let i = 0; i < 36; i++) { const x = SX + (i * SW) / 36; p.moveTo(x, y + (i % 2 ? 0 : 5.5)); p.lineTo(x + SW / 36, y + (i % 2 ? 5.5 : 0)) } }), 0.9, '#8d7fe0', 0.8)
    for (const i of [-3, -1, 1, 3]) P.at(CX + i * 40, y + 2, i * 0.05, 0.86, () => this.lamp(P, '#fff6da'))
  }
  private lamp(P: Pen, c: string) {
    P.lay(path(p => { p.moveTo(-3.6, 1); p.lineTo(3.6, 1); p.lineTo(5.2, 8.6); p.lineTo(-5.2, 8.6); p.closePath() }), '#8375d6', { d: 1.3, w: 1.1 })
    P.g.fillStyle = blend(c, '#ffffff', 0.55)
    P.g.beginPath()
    P.g.ellipse(0, 8.8, 4.2, 1.4, 0, 0, TAU)
    P.g.fill()
  }
  private desk(P: Pen) {
    const { g } = P
    P.lay(this.base(), NAVY[0], { to: NAVY[1], box: [EDGE, TOP + LID, EDGE + W * 0.4, FOOT], d: 3, w: 1.7 })
    P.line(this.base(3.6), 2.8, P.S.out)
    P.line(this.base(3.6), 1.4, '#e5b050')
    const well = path(p => p.roundRect(EDGE + RIM - 2, FIELDS - 4, W - 2 * RIM + 4, GRID + GAP + LAST + 8, 6))
    g.fillStyle = '#140b32'
    g.fill(well)
    P.line(well, 1.3, P.S.out)
    this.corner(P, EDGE, FOOT, 1, -1)
    this.corner(P, EDGE + W, FOOT, -1, -1)
    // the slot of the fader, and marks that grow
    const [x, , w] = this.spots[0].size!
    P.lay(path(p => p.roundRect(x - 9, FADER - 2.5, w + 18, 5, 2.5)), '#0f0729', { d: 0, w: 1.2 })
  }

  // ------------------------------------------------------------------------------------ how large
  private fader(P: Pen, feel: MenuFeel, k: number) {
    const { g } = P, [x, , w] = this.spots[0].size!, on = 1 - this.calm, v = feel.size, o = this.to ? 0 : feel.over('size'), d = this.to ? 0 : feel.down('size'), n = 31
    g.save()
    g.globalAlpha *= mix(0.32, 1, on)
    for (let i = 0; i < n; i++) { const u = i / (n - 1), X = x + u * w, h = 1.6 + u * 6.6, lit = u <= v + 0.004, c = lit ? hue(u) : '#5a4c9c'; for (const s of [-1, 1]) P.line(path(p => { p.moveTo(X, FADER + s * 4.6); p.lineTo(X, FADER + s * (4.6 + h)) }), 2.6, c, lit ? 1 : 0.7) }
    if (v > 0.02) glow(g, k, hue(v), x + v * w, FADER, 26, 0.4 * on + 0.3 * o)
    figure(g, this.faces, this.who, x - 27, FADER + 9, 17)
    figure(g, this.faces, this.who, x + w + 28, FADER + 14, 28)
    const X = x + v * w, cap = path(p => p.roundRect(X - 6.6, FADER - 12 - o * 0.6 + d * 0.6, 13.2, 24, 3.4))
    P.lay(cap, '#ffffff', { to: '#bfaef0', box: [0, FADER - 12, 0, FADER + 12], d: 2.2, w: feel.focus === 'size' ? 2.4 : 1.5, ink: feel.focus === 'size' ? GOLD : undefined })
    for (const q of [-5, 5]) P.line(path(p => { p.moveTo(X - 3.4, FADER + q); p.lineTo(X + 3.4, FADER + q) }), 1, '#8a78cc')
    P.line(path(p => { p.moveTo(X - 5.4, FADER); p.lineTo(X + 5.4, FADER) }), 2.4, LIGHT[0])
    g.restore()
  }

  // ------------------------------------------------------------------------------- the fields of light
  private board(P: Pen, feel: MenuFeel, k: number) {
    const { g } = P, { still } = feel, { at, ms } = this.wave, far = max(...[[EDGE, FIELDS], [EDGE + W, FIELDS], [EDGE, FOOT], [EDGE + W, FOOT]].map(([x, y]) => Math.hypot(x! - at[0], y! - at[1]))), u = still ? 1 : clamp(ms / 420), r = smooth(u) * (far + 26)
    if (this.brim < FIELDS && this.calm > 0.01) {
      // the desk itself reaches up to them
      const well = path(p => p.roundRect(EDGE + RIM - 2, this.brim - 4, W - 2 * RIM + 4, FIELDS - this.brim + GRID + GAP + LAST + 8, 6))
      g.save()
      g.globalAlpha *= this.calm
      g.fillStyle = '#140b32'
      g.fill(well)
      P.line(well, 1.3, P.S.out)
      g.restore()
    }
    if (u >= 1) this.fields[this.to].forEach((field, n) => this.field(P, field, n, feel, k, true))
    else {
      // the light runs out from where it was pressed, and behind it the fields say something else
      const from = this.to ? 0 : 1, inner = path(p => p.arc(at[0], at[1], r, 0, TAU)), outer = path(p => { p.rect(0, 0, 600, 700); p.arc(at[0], at[1], r, 0, TAU, true) })
      g.save()
      g.clip(outer, 'evenodd')
      this.fields[from].forEach((field, n) => this.field(P, field, n, feel, k, false))
      g.restore()
      g.save()
      g.clip(inner)
      this.fields[this.to].forEach((field, n) => this.field(P, field, n, feel, k, false))
      g.restore()
    }
    // light under the fields: seen where there is a field, not between them
    if (still || (u >= 1 && !this.hits.length)) return
    g.save()
    g.clip(path(p => { for (const { box: [x, y, w, h] } of this.fields[this.to]) p.roundRect(x, y, w, h, 5) }))
    g.globalCompositeOperation = 'lighter'
    const ring = (x: number, y: number, r1: number, w: number, a: number) => { if (a < 0.01) return; const q = g.createRadialGradient(x, y, max(0, r1 - w), x, y, r1 + w * 0.3); q.addColorStop(0, 'rgba(150,90,255,0)'); q.addColorStop(0.6, `rgba(255,98,186,${0.55 * a})`); q.addColorStop(0.86, `rgba(255,236,255,${0.95 * a})`); q.addColorStop(1, 'rgba(120,220,255,0)'); g.fillStyle = q; g.fillRect(0, this.brim - 6, W + 2 * EDGE, FOOT - this.brim + 8) }
    if (u < 1) ring(at[0], at[1], r, 46, 1 - u * u * 0.6)
    for (const hit of this.hits) if (hit.at[1] > (this.to ? this.brim : FIELDS) && hit.id !== 'more' && hit.id !== 'back') { const q = clamp(hit.ms / 620); ring(hit.at[0], hit.at[1], rise(q) * 170, 40, (1 - q) ** 1.4 * 0.8) }
    g.restore()
  }
  /** One field: dark glass with light under its lower edge, or full of light. */
  private field(P: Pen, { item, box: [x, y0, w, h], c }: Field, n: number, feel: MenuFeel, k: number, live: boolean) {
    const { g } = P, { t, still } = feel, o = live ? feel.over(item.id) : 0, d = live ? feel.down(item.id) : 0, main = item.kind === 'do' && item.main === true, off = item.kind === 'do' && item.off === true, on = item.kind === 'switch' ? feel.on(item.id) : main ? 1 : 0, y = y0 + d * 1.2, p = path(q => q.roundRect(x, y, w, h, 5)), come = still ? 1 : clamp((t - 40 - n * 22) / 130)
    g.save()
    g.globalAlpha *= come
    if (on > 0.02) { g.save(); g.globalAlpha *= 0.55 * on; g.shadowColor = c; g.shadowBlur = 10 * k; g.fillStyle = c; g.fill(p); g.restore() }
    const f = g.createLinearGradient(0, y, 0, y + h)
    f.addColorStop(0, blend('#2c2060', '#43318a', o * 0.8))
    f.addColorStop(1, '#1b1144')
    g.fillStyle = f
    g.fill(p)
    g.save()
    g.clip(p)
    if (!off && item.kind !== 'switch') { const q = g.createLinearGradient(0, y + h, 0, y + h * 0.25); q.addColorStop(0, `${c}${item.kind === 'turn' ? '66' : '8c'}`); q.addColorStop(1, `${c}00`); g.fillStyle = q; g.fillRect(x, y, w, h) }
    if (on > 0.01) {
      // switched on, the light spreads from where it was pressed
      const hit = [...this.hits].reverse().find(one => one.id === item.id), [hx, hy] = hit?.at ?? [x + w / 2, y + h / 2], R = Math.hypot(w, h) * 1.05
      g.save()
      if (on < 1) g.clip(path(q => q.arc(hx, hy, max(0.1, R * on), 0, TAU)))
      const l = g.createLinearGradient(x, y, x + w * 0.25, y + h)
      if (main) { const s = still ? 0 : t / 2600; for (let i = 0; i <= 4; i++) l.addColorStop(i / 4, blend(hue((sin(s + i * 0.9) + 1) / 2), '#ffffff', 0.28)) } else { l.addColorStop(0, blend(c, '#ffffff', 0.5)); l.addColorStop(1, blend(c, '#ffffff', 0.08)) }
      g.fillStyle = l
      g.fillRect(x, y, w, h)
      // cut like the star she wears: every facet takes the light a little differently
      if (main) for (const [a, b, e, q] of [[0, 0.34, 0.2, 0.3], [0.34, 0.52, 0.2, 0.12], [0.52, 1, 0.74, 0.24], [0.2, 0.74, 0.52, 0.14]] as const) { g.fillStyle = `rgba(255,255,255,${q})`; g.fill(path(z => { z.moveTo(x + a * w, y); z.lineTo(x + b * w, y); z.lineTo(x + e * w, y + h) })) }
      g.restore()
    }
    if (o > 0.01) {
      const p0 = feel.pointer, hx = p0 ? clamp(p0[0], x, x + w) : x + w / 2, hy = p0 ? clamp(p0[1], y, y + h) : y + h / 2, q = g.createRadialGradient(hx, hy, 0, hx, hy, 70)
      q.addColorStop(0, on > 0.5 ? 'rgba(255,255,255,.75)' : `${c}d0`)
      q.addColorStop(1, on > 0.5 ? 'rgba(255,255,255,0)' : `${c}00`)
      g.globalAlpha *= o
      g.fillStyle = q
      g.fillRect(x, y, w, h)
    }
    g.restore()
    P.line(path(q => { q.moveTo(x + 4, y + 1.6); q.lineTo(x + w - 4, y + 1.6) }), 1.1, '#ffffff', 0.16 + on * 0.6)
    P.line(p, 1.4, INK)
    if (!off) P.line(path(q => { q.moveTo(x + 5, y + h - 1.4); q.lineTo(x + w - 5, y + h - 1.4) }), 1.6, item.kind === 'switch' && on < 0.5 ? '#6656ae' : blend(c, '#ffffff', 0.3 + o * 0.4), 0.95)
    if (live && feel.focus === item.id) P.line(path(q => q.roundRect(x - 1, y - 1, w + 2, h + 2, 6)), 2.4, GOLD)
    // what it says
    const ink = off ? '#7768b0' : on > 0.5 ? '#2a0d4c' : '#ffffff', cx = x + w / 2, cy = y + h / 2
    if (item.kind === 'pick') {
      const { now, was } = this.labels.get(item.id) ?? { now: item.value, was: item.value }, u = still ? 1 : rise(feel.since(item.id) / 260), room = w - 8
      // a long one is written smaller before anything of it is lost
      const put = (s: string, Y: number) => { let px = 13; while (px > 10.5 && wide(g, s, `800 ${px}px ${UI}`) > room) px -= 0.5; const font = `${px < 12 ? 750 : 800} ${px}px ${UI}`; say(g, wrap(g, s, font, room, 1)[0] ?? s, cx, Y, font, blend(c, '#ffffff', 0.45), { a: 'center' }) }
      say(g, item.name, cx, cy - 4, `650 11.3px ${UI}`, PALE, { a: 'center' })
      g.save()
      g.clip(path(q => q.rect(x, cy, w, 17)))
      if (u < 1) put(was, cy + 13 - u * 18)
      put(now, cy + 13 + (1 - u) * 18)
      g.restore()
    } else {
      const font = main ? MAIN : item.kind === 'do' ? LARGE : item.kind === 'turn' ? `700 13.5px ${UI}` : SMALL, step = item.kind === 'do' ? 17 : 14.4, lines = wide(g, item.name, font) > w - 10 ? wrap(g, item.name, font, w - 10, 2) : [item.name]
      lines.forEach((s, i) => { const Y = cy + (main ? 6.4 : 4.6) + (i - (lines.length - 1) / 2) * step; if (on < 0.5) say(g, s, cx, Y + 1, font, 'rgba(8,3,26,.7)', { a: 'center' }); say(g, s, cx, Y, font, ink, { a: 'center' }) })
    }
    g.restore()
    void DIM
  }
}
const spring = (t: number) => { const q = clamp(t) - 1; return 1 + 2.4 * q ** 3 + 1.4 * q * q }
