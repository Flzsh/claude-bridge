// The figures on the desktop: one see-through page over the whole work area.
// It keeps who is out, where they stand and what they play; the engine draws
// each on her own canvas. What really happens comes in as a `cast` (core/cast);
// this page only acts it out. Lengths: drawing units inside the engine, screen
// pixels here; `u` is pixels per unit. Time in the engine: pictures, 1/20 s.

import { artNo, GIRLS, type Cue, type Floor, type Girl } from '../../../core/cast'
import { resetText, tokensText, type Context, type Level } from '../../../core/usage'
import { boundOf, meets, onWay, planLeap, reachOf, type Leap, type Spot } from './leap'
import { cardPlace, covers, deskOf, isOn, MIDDLE, ROW, rowMiddle, setsBetter, setUp, SPAN, spread, unitOf, wallAt, type Block, type Desk, type Figure, type Rect, type Side } from './stage'
import { CardView, fonts } from './card'
import type { DeskPatch, DeskState, OnRoof, Papers, Prefs, Roof, Together } from './share'
import type { Card, Row } from './worlds/world'

type Door = {
  engine(): Promise<string>
  picture(who: Girl): Promise<ArrayBuffer | null>
  state(): Promise<DeskState>
  catchClicks(on: boolean): void
  prefs(patch: DeskPatch): void
  menu(who: Girl, near: { her: Rect; others: Rect[] }): void
  open(): void
  answer(flow: string, gate: string, answer: 'approve' | 'decline'): Promise<unknown>
  rested(): void
  again(): void
  freshUsage(who: Girl): void
  report(what: Record<string, unknown>): void
  onRoof(how: OnRoof): void
  on(channel: string, fn: (payload: never) => void): void
}
declare const desk: Door

const NAME: Record<Girl, string> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini' }
/** What a click can bring while she has nothing to do; everything else she does by herself too. */
const NOT_HERS = /^(rest|hold|fall|land|drag|goes|leaps|walled|naps|keys|holds her tight$|sits on her head$|carries her$|gets off$)/
/** Working acts that change the building are only played when the building really changes. */
const BUILDS = /^(lays a floor|you say yes)$/
/** Everyday acts that are work all the same: a click while she is busy may pick them too, so there are always over twenty. */
const AT_DESK: Record<Girl, string[]> = {
  claude: ['types a page', 'signed and sealed', 'two plans, one page'],
  gpt: ['fixes it with one key', 'one wrong sign'],
  gemini: ['types to the beat', 'checks it twice'],
}
const PIC = 50
const SHARP = 1.5
/** From her middle to the end of her hair or tail, and how close to that she can stand to somebody when the screen is full. */
const HALF = 290
const TIGHT = 222
/** So far from the edge of the screen she stands at least, in her own units. */
const EDGE = 205
const room = document.getElementById('room')!
const cards = document.getElementById('cards')!
const still = matchMedia('(prefers-reduced-motion: reduce)')
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms))
const ease = (u: number) => u * u * (3 - 2 * u)
const W = () => innerWidth
const H = () => innerHeight
const area = (): Rect => ({ x: 0, y: 0, width: W(), height: H() })

let state: DeskState
let back: any
let cursor = { x: -1e4, y: -1e4, t: 0 }
let walls: Side[] = ['left', 'right']
let hiddenPage = false
const actors = new Map<Girl, Actor>()

/** The acts that take her far from her place, and how far to the left and to the right, in her own units. */
const ROAMS: Partial<Record<string, [left: number, right: number]>> = {
  'late for the last chapter': [0, 165], 'strolls through her library': [0, 105], 'hides a smile': [0, 90],
  'nothing is lost': [234, 10], 'flies a lap for joy': [190, 192], 'keeps her balance': [119, 55], 'the dragon hiccups': [164, 15], 'once around the room': [60, 376], 'time is with her': [181, 5],
  'gives it five stars': [19, 180], 'the dot got away': [19, 180], 'rolls through': [125, 124], 'you are live': [18, 106],
}
/** Every name once, in a new order each round, never the same twice running, only what is painted already. */
function bag(names: string[], ok: (name: string) => boolean, soon: (left: string[]) => string | undefined) {
  let left: string[] = []
  let last = ''
  let missed = 0
  return (waits = false) => {
    for (let round = 0; round < 2; round++) {
      if (!left.length) {
        left = [...names]
        for (let i = left.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[left[i], left[j]] = [left[j]!, left[i]!]
        }
        if (left[0] === last && left.length > 1) left.push(left.shift()!)
      }
      const i = left.findIndex(ok)
      if (i >= 0) return (last = left.splice(i, 1)[0]!)
      // the others are still being painted: nothing comes twice because of that. A hand waits for the next of them; she herself rests a little longer
      const next = soon(left)
      if (next && waits) return (last = left.splice(left.indexOf(next), 1)[0]!)
      if (next && ++missed % 4) return null
      left = []
    }
    return null
  }
}

// ------------------------------------------------------------------ one figure

class Actor {
  pet: EnginePet
  rig: EngineRig
  stage: any
  canvas = document.createElement('canvas')
  /** Her arm once more, for when it lies around somebody who stands in front of her. */
  arm: HTMLCanvasElement | null = null
  /** Beside others: what is behind her and she herself on glasses of their own (engine/glass.js). */
  glass: InstanceType<typeof Glasses>
  shade = document.createElement('div')
  private seen = 0
  u: number
  /** The size she is on her way to. */
  goal: number
  /** How far above the ground her own floor is (pixels). */
  up: number
  lift = 0
  idle: (waits?: boolean) => string | null
  work: (waits?: boolean) => string | null
  endless: (waits?: boolean) => string | null
  /** Since when nothing has been asked of her. */
  alone = performance.now()
  /** Drawn sharp for this size; anything else is stretched until she keeps it. */
  sharp = 0
  held = false
  wallHold = 0
  trip: { to: number } | null = null
  nextOwn = performance.now() + rnd(2500, 7000)
  last = performance.now()
  due = 0
  depth = -1
  ready = false
  busyUntil = 0
  /** asleep: how often she was poked and when, when she wakes by herself, and until when she surely stays awake */
  taps = 0
  tapAt = -1e9
  riseAt = 0
  upUntil = 0

  constructor(readonly who: Girl, picture: unknown) {
    this.shade.className = 'shade'
    room.append(this.shade, this.canvas)
    this.u = this.goal = unitOf(state.prefs.size[who])
    this.up = state.prefs.at[who].up
    // a soft edge just outside her: a pale figure must hold on a pale desktop
    ;(window as unknown as { RIM: number }).RIM = 1
    this.stage = new Stage(this.canvas)
    this.canvas.addEventListener('webglcontextlost', () => {
      if (actors.get(this.who) === this) desk.again()
    })
    this.rig = new Live(who, picture, this.stage)
    this.pet = new Pet(this.rig)
    this.rig.G ??= new Glow(this.rig)
    // a desk that is packed up stays packed up, and a place that is not painted yet is not waited for
    this.pet.shut = (place: string) => !crewOf(this.who) || !this.rig.G.sc[place]?.art
    this.glass = new Glasses(this.rig)
    this.pet.onfloor = () => laidOne(this)
    // are her hands on a second glass, over the friend she lies on?
    this.pet.laid = () => pals.arms(this).length > 0
    this.pet.X = (state.prefs.at[who].x * W()) / this.u
    const wall = state.prefs.wall[who]
    if (wall) this.intoWall(wall.side, wall.y * H())
    back.add(this.rig)
    const painted = (name: string) => back.ready[who].has(name) && !broken.has(`${who} ${name}`) && this.staysHere(name)
    const soon = (left: string[]): string | undefined => back.soon(who, left.filter(name => !broken.has(`${who} ${name}`) && this.staysHere(name)))
    const names: string[] = this.pet.names()
    this.idle = bag(names.filter(name => !NOT_HERS.test(name) && !this.pet.acts[name].work && !this.pet.acts[name].endless), painted, soon)
    this.endless = bag(names.filter(name => this.pet.acts[name].endless), painted, soon)
    this.work = bag(names.filter(name => (this.pet.acts[name].work && !BUILDS.test(name)) || AT_DESK[who].includes(name)), painted, soon)
    this.cut(this.u)
  }

  get box() {
    return this.rig.box ?? FIELD
  }
  get x() {
    return this.pet.X * this.u
  }
  /** The ground under her feet, on the screen: the floor, or a friend's head. */
  get ground(): number {
    return pals?.ground(this) ?? this.floor
  }
  get floor() {
    const crew = crewOf(this.who)
    return roof && (this.aloft || this.perch) ? roof.y + this.jolt - (crew?.roof ? roof.rise * sinkOf(crew) : 0) : H() - 3 - this.up
  }
  /** She came down on the building in the app's window: its roof is her ground until it is gone from under her. */
  perch = false
  /** She stands on it to work there. */
  aloft = false
  /** A floor that nobody laid is simply there: it lifts whoever stands on it, and this is how much of it she has still to rise. */
  jolt = 0
  /** The one in the middle of three stands a little further back. */
  private rise = 0
  /** Where her feet were in the last picture: a roof that is gone cannot be asked any more. */
  stood = 0
  private stands() {
    const { pet } = this
    if (this.aloft && !roof && !this.held) return this.falls(this.leap?.way ? this.leap.at.y : this.stood)
    // (while they work up there it is theirs; whoever has a friend on her head or in her arms comes down with her)
    const may = deck() && !this.held && !this.wall && !this.hopping && !this.withFriend && !crewOf(this.who) && !crews.some(one => one.roof) && pals.goal(this) === null
    const on = Boolean(may) && overRoof(this) && (this.perch || (pet.air && this.foot <= roof!.y + 4))
    if (on === this.perch) return
    const foot = this.perch ? this.stood : this.foot
    this.perch = on
    const high = (foot - this.foot) / this.u
    pet.H += high
    if (on) pet.top = Math.max(0, pet.top + high)
    else if (!pet.air && !this.held && !this.wall && !this.hopping && pet.H < -4) {
      // it moved away, sank or closed under her: she falls from there
      this.trip = null
      pet.trip = null
      pet.air = true
      pet.top = -pet.H
      pet.play('fall')
      settle.set(this.who, performance.now() + 1500)
    }
  }
  get foot() {
    return this.ground - this.lift + this.pet.H * this.u
  }
  get wall() {
    return this.pet.wall as { side: number; in: number; peek: number; y: number; ask: number } | null
  }
  /** On a friend's head, under one, or in her arms. */
  get withFriend(): boolean {
    return pals.busy(this) || pals.waits(this)
  }
  /** At something that has no end of its own. */
  get dreaming(): boolean {
    return Boolean(this.pet.cur.endless)
  }
  get resting() {
    return this.pet.cur.n === 'rest'
  }
  get typing() {
    return this.pet.cur.n === 'keys'
  }
  get free() {
    return !this.held && !this.pet.held && !this.pet.air && !this.hopping
  }

  /** The canvas and everything behind it is made anew, in the picture in which it is drawn next: a new canvas is an empty one. */
  fit(u = this.u) {
    this.wants = u
    this.due = 0
  }
  private wants = 0
  private cut(u: number) {
    const ratio = devicePixelRatio || 1
    const box = this.box
    this.wants = 0
    this.sharp = u
    this.canvas.width = Math.max(2, Math.round(box.w * u * ratio))
    this.canvas.height = Math.max(2, Math.round(box.h * u * ratio))
    this.rig.size(u * ratio * SHARP)
  }

  resize(height: number, now = false) {
    this.goal = unitOf(height)
    if (now) this.setU(this.goal)
  }
  private setU(u: number) {
    const x = this.x
    this.u = u
    this.pet.X = x / u
    this.pet.light = Math.max(1, 0.25 / u)
  }

  intoWall(side: Side, foot: number) {
    pals.leave(this)
    // whatever carried her until now ends here: a leap, a throw, her umbrella, her place on the building
    this.leap = null
    this.pet.hop = this.pet.fly = this.pet.rush = null
    if (this.pet.brolly) {
      this.pet.brolly = null
      this.pet.pivot(null)
    }
    this.aloft = this.perch = false
    this.jolt = 0
    this.goal = unitOf(state.prefs.size[this.who])
    this.pet.wall = { side: side === 'left' ? -1 : 1, in: 0, peek: 0, y: Math.min(this.ground, Math.max(this.u * 600, foot)), ask: 0 }
    this.pet.held = null
    this.pet.air = false
    this.pet.vX = this.pet.vH = 0
    this.pet.duty = null
    this.pet.play('walled')
  }
  outOfWall() {
    this.pet.wall = null
    this.pet.play('rest', { from: 0 })
  }

  /** One of her pictures' own points for a point on the screen. */
  toHer(x: number, y: number): [number, number] {
    const F = this.rig.F
    return [x / this.u - this.pet.X + F.cx, (y - this.foot) / this.u + F.ground]
  }
  has(x: number, y: number): boolean {
    const P = this.pet.P
    if (isOn(this.who, { x: this.x, y: this.foot }, this.u, { x, y }, P ? { x: P.x + (this.wall ? -this.wall.side * 120 : 0), y: P.y } : undefined)) return true
    // the end of her tail or of a lock is hers too, where it is drawn
    if (this.wall || Math.abs(x - this.x) > 420 * this.u || y < this.foot - 480 * this.u || y > this.foot + 12) return false
    return Boolean(this.pet.tip(...this.toHer(x, y), Math.max(8, 3 / this.u)))
  }

  // ---- what she plays

  painted(name: string): boolean {
    return Boolean(this.pet.acts[name]?.life && !this.pet.acts[name].endless) || back.ready[this.who].has(name)
  }
  /** Wanted now: painted next, whatever else is in the row. */
  private asked = new Set<string>()
  private hurry(name: string) {
    if (this.asked.has(name)) return
    this.asked.add(name)
    back.ask([[this.who, name]])
  }
  async show(name: string, places: string[] = []): Promise<boolean> {
    if (!this.painted(name)) {
      this.hurry(name)
      return false
    }
    await back.fetch(this.who, [...(back.needs[this.who][name] ?? []), ...places])
    return actors.get(this.who) === this
  }
  /** What a tap waits for while it is still being painted. */
  wished: string | null = null
  private wishes = 0
  /** `most`: so many ms it may wait for the painter. It is forgotten as soon as anything else happens to her. */
  async play(name: string, most = 0) {
    const nth = ++this.wishes, { pet } = this, was = pet.cur.n, duty = pet.duty, crew = crewOf(this.who), card = bubble
    this.wished = null
    for (const t = performance.now(); most && !this.painted(name); ) {
      this.wished = name
      this.hurry(name)
      await wait(16)
      if (nth !== this.wishes) return
      if (performance.now() - t < most && this.free && !this.wall && !this.trip && !this.withFriend && !pet.patted && !pet.dz && !menuOpen && bubble === card && pet.duty === duty && crewOf(this.who) === crew && (pet.cur.n === was || this.resting)) continue
      this.wished = null
      return
    }
    this.wished = null
    if ((await this.show(name)) && this.free && !this.wall && !this.withFriend) this.pet.play(name)
  }
  setDuty(name: string | null) {
    if (this.pet.duty === name || this.withFriend) return
    this.pet.duty = name
    if (name) this.pet.play(name)
    else if (this.pet.cur.work || this.pet.acts[this.pet.cur.n].life) this.pet.play('rest', { from: 0 })
  }

  // ---- one step of time

  /** How many pictures a second this moment is worth: a hand on her, or work, is smooth; a nap is not looked at. */
  rate(): number {
    if (this.typing) return this.pet.board.busy ? 90 : this.pet.stirred ? 60 : 30
    if (this.held || this.pet.air || this.trip || this.leap || this.u !== this.goal) return 90
    if (this.pet.stirred) return 60
    if (this.wall) return this.wall.in < 0.98 || this.wall.ask > 0 ? 60 : 20
    if (this.withFriend) return 60
    if (this.dreaming && this.pet.since > 40) return 40
    if (this.pet.cur.n === 'naps' && this.pet.cur.age > 60) return 20
    return this.resting && this.pet.since > 40 && this.pet.pl.u <= 0 ? 30 : 60
  }

  /** One leap over the screen, onto the building in the app's window or down from it. */
  home = 0
  leap: {
    up: boolean
    to: () => Spot | null
    /** How large she is where she goes. */
    u: number
    wait: number
    /** Since when she gathers herself, and then the way through the air. */
    ready: number
    way: Leap | null
    t: number
    at: Spot
    goal: Spot
    landed: boolean
    /** Only a bound along the floor, to come near enough for the leap itself. */
    bound: boolean
  } | null = null
  get hopping() {
    return this.leap !== null
  }
  hop(up: boolean, u: number, to: () => Spot | null, unseen = !up && Boolean(roof?.hidden)) {
    const { pet } = this
    if (this.held || this.wall) return
    const foot = this.foot
    this.trip = pet.trip = null
    pet.pl.u = pet.up = pet.sink = 0
    this.lift = 0
    if (still.matches || unseen) {
      // (nobody saw her up there: she is simply back)
      this.aloft = up
      this.u = this.goal = u
      pet.X = (to()?.x ?? this.x) / u
      this.fit()
      this.canvas.classList.toggle('away', Boolean(up && roof?.hidden))
      return
    }
    pet.H = (foot - this.ground) / this.u
    // what she had in her hands goes first
    const busy = pet.cur.n !== 'rest'
    if (busy) pet.play('rest', { from: 0 })
    this.leap = { up, to, u, wait: busy ? 9 : 2, ready: -1, way: null, t: 0, at: { x: this.x, y: foot }, goal: { x: this.x, y: foot }, landed: false, bound: false }
    pet.hop = { g: 0, s: 0, dir: 1, vx: 0, vy: 0, t: 0, land: -1 }
    this.due = 0
  }
  /** One step of it: nearer first if it is too far, a look, a crouch, the way through the air, and down. */
  private leaps(dt: number) {
    const L = this.leap!
    const { pet } = this
    if (L.landed) {
      if (pet.hop.land > (L.bound ? 3 : 9)) {
        if (!L.bound) return this.arrives()
        // on at once with the next one
        Object.assign(L, { landed: false, bound: false, ready: -1, way: null, t: 0 })
        pet.hop = { g: 0, s: 0, dir: pet.hop.dir, vx: 0, vy: 0, t: 0, land: -1 }
      } else return
    }
    const to = L.to()
    if (!to) return L.way ? this.falls(L.at.y) : this.stays()
    if (!L.way) {
      if (this.trip) return this.go(dt)
      const far = to.x - this.x
      const reach = reachOf(this.u, L.u)
      if (L.ready < 0) {
        const more = L.up ? Math.abs(far) - reach : 0
        if (more > 0 && more < 330 * this.u) return this.walk(to.x - Math.sign(far) * reach * 0.94)
        L.wait -= dt
        if (L.wait > 0) return
        L.at = { x: this.x, y: this.foot }
        L.bound = more > 0
        // (down there she walks the rest)
        L.goal = L.bound ? { x: this.x + Math.sign(far) * Math.min(more + reach * 0.06, boundOf(this.u)), y: this.ground } : { x: this.x + Math.max(-reach, Math.min(reach, far)), y: to.y }
        if (!mayLeap(this, planLeap(this.who === 'gpt', L.at, L.goal, [this.u, L.bound ? this.u : L.u]), L.goal)) return
        L.ready = 0
        pet.hop.dir = Math.sign(far) || 1
        pet.play('leaps')
        // as sharp as the larger of the two sizes needs it
        if (L.u > this.u && !L.bound) this.fit(L.u)
      }
      L.ready += dt
      const g = Math.min(1, L.ready / 4.6)
      pet.hop.g = g * g * (3 - 2 * g)
      if (L.ready < CROUCH) return
      L.at = { x: this.x, y: this.foot }
      if (!L.bound) L.goal = { x: this.x + Math.max(-reach, Math.min(reach, far)), y: to.y }
      L.way = planLeap(this.who === 'gpt', L.at, L.goal, [this.u, L.bound ? this.u : L.u])
      this.aloft = false
      pet.fly = null
      pet.air = true
      pet.top = 0
    }
    // where she goes may move meanwhile: her way bends with it, the more the nearer she is
    const { way } = L
    L.t += dt
    const s = Math.min(1, L.t / way.T)
    const near = 1 - Math.exp(-dt * (0.45 + 8 * s ** 6))
    const reach = reachOf(...way.u)
    if (!L.bound) {
      const x = way.from.x + Math.max(-reach, Math.min(reach, to.x - way.from.x))
      if (s > 0.75 && Math.hypot(x - L.goal.x, to.y - L.goal.y) > 260 * L.u) return this.falls(L.at.y)
      L.goal = s < 1 ? { x: L.goal.x + (x - L.goal.x) * near, y: L.goal.y + (to.y - L.goal.y) * near } : { x, y: to.y }
    }
    const next = onWay(way, L.goal, L.t)
    if (L.up && !L.bound && !this.aloft && s > 0.4 && Math.max(L.at.y, next.y) < to.y) this.aloft = true
    this.setU(next.u)
    this.goal = next.u
    // the engine moves her, so that her hair and her skirt feel how fast she is
    pet.H = (L.at.y - this.ground) / this.u
    pet.vX = (next.x - L.at.x) / this.u / dt
    pet.vH = (next.y - L.at.y) / this.u / dt
    L.at = { x: next.x, y: next.y }
    Object.assign(pet.hop, { t: L.t, s, vx: pet.vX, vy: pet.vH })
    if (s < 1) return
    L.landed = true
    pet.hop.end = true
    if (L.bound) return
    this.goal = L.u
    if (this.sharp !== L.u) this.fit(L.u)
  }
  /** Down again, and off to her place. */
  private arrives() {
    this.leap = null
    this.pet.hop = null
    if (this.pet.cur.n === 'leaps') this.pet.play('rest', { from: 0 })
    const crew = crewOf(this.who)
    if (!this.aloft || !roof || !crew) return arrange()
    // the window may be another size by now
    const n = crew.who.length
    this.goal = roof.scale / CREW[n]!.K
    this.walk(roof.x + ROW[n]![crew.who.indexOf(this.who)]! * this.goal)
  }
  /** From the building back to where she lives. */
  comesDown(unseen?: boolean) {
    this.goesHome()
    this.hop(false, unitOf(state.prefs.size[this.who]), this.below, unseen)
  }
  private goesHome() {
    const u = unitOf(state.prefs.size[this.who])
    this.home = placeFor(state.prefs.at[this.who].x * W(), widthOf(this) * u, taken(), leastOf(this) * u)
  }
  private below = (): Spot => ({ x: this.home, y: H() - 3 - this.up })
  /** She does not leap after all. */
  stays() {
    this.leap = null
    this.pet.hop = null
    if (this.pet.cur.n === 'leaps') this.pet.play('rest', { from: 0 })
    this.goal = unitOf(state.prefs.size[this.who])
  }
  /** There is nothing under her any more, or not where she thought: down she goes from there, as fast as she is. */
  falls(foot: number) {
    const { pet } = this
    this.leap = null
    pet.hop = pet.trip = this.trip = null
    this.aloft = false
    this.lift = 0
    pet.H = Math.min(0, (foot - this.ground) / this.u)
    pet.fly = null
    pet.air = true
    pet.top = -pet.H
    this.goal = unitOf(state.prefs.size[this.who])
    if (this.who !== 'gpt' || pet.H > -220 || still.matches) return pet.play('fall')
    // she has wings: from there she glides home
    this.goesHome()
    const u = this.goal
    const reach = reachOf(this.u, u)
    const at = { x: this.x, y: foot }
    const goal = { x: at.x + Math.max(-reach, Math.min(reach, this.home - at.x)), y: this.below().y }
    this.leap = { up: false, to: this.below, u, wait: 0, ready: CROUCH, way: planLeap(true, at, goal, [this.u, u]), t: 0, at, goal, landed: false, bound: false }
    pet.hop = { g: 0, s: 0, dir: Math.sign(goal.x - at.x) || 1, vx: 0, vy: 0, t: 0.01, land: -1 }
    if (u > this.u) this.fit(u)
    pet.play('leaps')
  }
  toes = false

  tick(now: number) {
    const dt = Math.min(1.2, Math.max(0.01, (now - this.last) / PIC))
    this.last = now
    const { pet, rig } = this
    if (this.u !== this.goal && !this.leap) {
      // (falling from the building she takes as long for it as she falls)
      const next = Math.abs(this.goal - this.u) < 0.0015 ? this.goal : this.u + (this.goal - this.u) * (1 - Math.exp(-dt * (this.pet.air && !this.held ? 0.2 : 0.55)))
      // how high she is does not change with how large she is
      if (this.pet.air && !this.held) this.pet.H *= this.u / next
      this.setU(next)
      if (next === this.goal) this.fit()
    }
    pet.mild = still.matches
    this.jolt = Math.abs(this.jolt) < 0.4 || still.matches ? 0 : this.jolt * Math.exp(-dt * 0.8)
    this.stands()
    // out of sight with the building only as long as she is on it
    if (!this.aloft && this.canvas.classList.contains('away')) this.canvas.classList.remove('away')
    if (this.leap) this.leaps(dt)
    else if (this.wall) this.beInWall(dt)
    else if (this.trip) this.go(dt)
    else this.drift(dt)
    this.pet.board?.step(dt)
    // somebody is flying through the air: that is where everybody looks
    const flier = this.free ? [...actors.values()].find(one => one !== this && (one.pet.fly || one.leap?.way) && one.pet.air) : undefined
    const goal = this.leap && !this.leap.landed && (this.leap.ready >= 0 || this.leap.wait < 5) && this.leap.t < (this.leap.way?.T ?? 1) * 0.8 ? this.leap.to() : null
    // whoever is about to leap looks where she is going
    if (goal) pet.look = this.toHer(goal.x, goal.y - 200 * this.u)
    else if (flier) pet.look = pet.raw?.see ? null : this.toHer(flier.x, flier.foot - 310 * flier.u)
    else if (cursor.t && now - cursor.t < 2500 && this.free) {
      const q = this.toHer(cursor.x, cursor.y)
      const near = Math.hypot(q[0] - MIDDLE[this.who], q[1] - 300) < 1100
      pet.look = near && !pet.raw?.see ? q : null
    } else pet.look = null
    const crew = crewOf(this.who)
    if (crew?.roof && !pet.air && pet.up > 0) pet.up = 1
    pals.ride(this, dt)
    this.wind(dt)
    pet.update(dt, this.wall || crew || this.leap ? undefined : { left: EDGE, right: W() / this.u - EDGE, roof: 612 - this.floor / this.u })
    // the building pushes her up as it rises out of the ground
    const n = crew && (crew.joined || (crew.roof && this.aloft)) ? crew.who.length : 1
    const on = n > 1 ? (actors.get(baseOf(crew!.who))?.pet.up ?? pet.up) : pet.up
    const place = CREW[n]!
    // (on the roof in the window she stands on its edge already: the floors under her are its own)
    const rise = n > 1 ? place.rise[crew!.who.indexOf(this.who)]! : 0
    this.rise = this.leap ? rise : this.rise + (rise - this.rise) * (1 - Math.exp(-dt * 0.4))
    this.lift = this.held || pet.air || this.wall || (this.leap && !this.leap.landed) ? 0 : ((crew?.roof ? 0 : FLOOR.h * place.K * ease(on)) + this.rise) * this.u
    this.space(dt)
    this.glass.split(this.beside())
    this.reach()
    if (this.wants) this.cut(this.wants)
    pet.draw()
    this.put()
    // how fast she goes over the screen, in pixels
    if (dt > 0.05) this.pace = [(this.x - this.was[0]) / dt, (this.foot - this.was[1]) / dt]
    this.was = [this.x, this.foot]
    this.stood = this.foot
    if (crew?.roof && this.who === baseOf(crew.who)) tellRoof(crew)
  }

  pace: [number, number] = [0, 0]
  private was: [number, number] = [0, 0]
  /** Somebody who flies or is carried past her takes the air along: it goes through her hair and her skirt, the more the nearer and the faster it is. */
  private wind(dt: number) {
    const { pet } = this
    const at: [number, number] = (pet.blow ??= [0, 0])
    let x = 0
    let y = 0
    if (!still.matches && !this.held && !pet.air) for (const one of actors.values()) {
      if (one === this || one.wall || one.withFriend || !(one.held || one.pet.air)) continue
      const [vx, vy] = one.pace
      const fast = Math.hypot(vx, vy)
      if (fast < 14) continue
      const far = Math.hypot(one.x - this.x, one.foot - 300 * one.u - (this.foot - 300 * this.u)) / (620 * Math.max(one.u, this.u))
      const k = (0.55 * Math.exp(-far * far) * Math.min(1, (fast - 14) / 20) * Math.min(1.4, one.u / this.u)) / this.u
      x += vx * k
      y += vy * k
    }
    // it comes quickly and dies away slowly
    const near = (to: number, from: number) => from + (Math.max(-75, Math.min(75, to)) - from) * (1 - Math.exp(-dt * (Math.abs(to) > Math.abs(from) ? 0.9 : 0.28)))
    at[0] = near(x, at[0])
    at[1] = near(y * 0.5, at[1])
  }

  /** Somebody stands so near that a thing of one could lie on the other. */
  private beside(): boolean {
    if (this.wall || this.hopping || pals.mixed(this)) return false
    for (const one of actors.values()) if (one !== this && !one.hopping && Math.abs(one.x - this.x) < 1000 * Math.max(one.u, this.u)) return true
    return false
  }

  /** The room her things have to each side before they lie in somebody's hair, in her own units. It grows and shrinks gently, and so they come in. */
  private space(dt: number) {
    const { pet } = this
    const free: [number, number] = pet.wide ?? [900, 900]
    const want = [...free]
    for (const one of actors.values()) {
      if (one === this || one.trip || one.held || one.wall || one.hopping || one.pet.air) continue
      const at = (one.x - this.x) / this.u
      if (Math.abs(at) < 150) continue
      const i = at < 0 ? 0 : 1
      want[i] = Math.min(want[i]!, Math.abs(at) - (ASIDE * one.u) / this.u)
    }
    const near = 1 - Math.exp(-dt * 0.25)
    pet.room = (pet.room ?? free).map((v: number, i: number) => v + (want[i]! - v) * near)
  }

  /** Her head and hands lie on a friend: those go on a glass above both. */
  private reach() {
    if (!pals.arms(this).length) {
      this.arm?.remove()
      this.arm = null
      return
    }
    if (!this.arm) {
      this.arm = document.createElement('canvas')
      this.arm.className = 'on arm'
      this.arm.classList.toggle('give', this.canvas.classList.contains('give'))
      room.append(this.arm)
    }
    const { arm, canvas } = this
    if (arm.width !== canvas.width || arm.height !== canvas.height) Object.assign(arm, { width: canvas.width, height: canvas.height })
    const g = arm.getContext('2d')!
    g.clearRect(0, 0, arm.width, arm.height)
    this.pet.onTop()
    this.show2()
    g.drawImage(canvas, 0, 0)
  }

  /** What the engine drew, onto her canvas. */
  private show2() {
    const box = this.box
    const ratio = devicePixelRatio || 1
    if (this.canvas.width !== Math.max(2, Math.round(box.w * this.sharp * ratio)) || this.canvas.height !== Math.max(2, Math.round(box.h * this.sharp * ratio))) this.cut(this.sharp)
    this.glass.show()
  }

  private put() {
    this.show2()
    const { pet, rig } = this
    const box = this.box
    const ratio = devicePixelRatio || 1
    const snap = (v: number) => Math.round(v * ratio) / ratio
    const F = rig.F
    const k = (box.w * this.u) / (this.canvas.width)
    this.canvas.style.transform = `translate(${snap(this.x + (box.x0 - F.cx) * this.u)}px,${snap(this.foot + (box.y0 - F.ground) * this.u)}px) scale(${k})`
    if (this.arm) this.arm.style.transform = this.canvas.style.transform
    const P = pet.P
    const high = Math.max(0, -(pet.H + P.y))
    // over the screen it stays behind on the one ground, and comes to meet her on the other
    const L = this.leap && !this.leap.landed ? this.leap : null
    const s = L ? L.t / (L.way?.T ?? 1e9) : 0
    const below = L?.way ? (s < 0.5 ? L.way.from.y : L.goal.y) : L ? this.foot : this.ground
    const there = L ? (s < 0.5 ? 1 - s / 0.3 : (s - 0.72) / 0.28) : 1
    const shade = this.wall || pals.on.has(this) || there <= 0 ? 0 : Math.min(1, there) * Math.max(0, (P.shade ?? 1) * (0.95 - 0.6 * Math.min(1, (L ? 0 : high) / 700)) * (1 - pet.up))
    const w = 380 * this.u
    this.shade.style.width = `${w}px`
    this.shade.style.height = `${46 * this.u}px`
    this.shade.style.transform = `translate(${this.x + P.x * 0.9 * this.u - w / 2}px,${below - 25 * this.u}px) scale(${1 - 0.45 * Math.min(1, L ? 1 - there : high / 700)})`
    // her shadow never comes before she does
    if (this.seen < 3) this.seen++
    this.shade.style.opacity = this.seen < 3 ? '0' : String(shade)
    this.glass.two.forEach((one, i) => {
      if (!one) return
      if (!one.isConnected) room.append(one)
      if (one.className !== this.canvas.className) one.className = this.canvas.className
      one.style.visibility = this.glass.used[i] ? '' : 'hidden'
      one.style.transform = this.canvas.style.transform
    })
    this.rank()
    this.order()
  }
  /** Her place in the order of all, the higher the more in front. */
  rank() {
    const { pet } = this
    const crew = crewOf(this.who)
    // one order for everybody: all backdrops, then everybody, then all they work with
    // (friends have an order of their own: who sits higher, who holds whom from the front; whoever is held is above all)
    const base = crew?.joined && this.who === baseOf(crew.who)
    this.depth = crew && !pals.mixed(this) && !this.held && !pet.air && !(crew.roof && !crew.joined) ? (base ? 20 : 30) : pals.z(this)
  }
  /** Before whom and behind whom she is. Set for all of them in the same picture: one who is drawn less often must not keep her old place for another picture or two. */
  order() {
    const crew = crewOf(this.who)
    const base = crew?.joined && this.who === baseOf(crew.who)
    const { two, top } = this.glass
    this.lay(this.canvas, top > 1 ? (this.depth < 50 && !this.passed() ? 45 : this.depth + 1) : this.depth)
    this.lay(this.shade, pals.mixed(this) ? 49 : 6)
    two.forEach((one, i) => one && this.lay(one, i ? this.depth : base ? 4 : 5))
    if (this.arm) this.lay(this.arm, pals.zTop(this))
  }

  /** Somebody in front of her walks past, or stands right before her: then that one hides her hands and what is in them too. (Beside a friend they lie on the friend's hair.) */
  private passed(): boolean {
    const crew = crewOf(this.who)
    for (const one of actors.values()) {
      if (one === this || one.depth <= this.depth || one.hopping || (crew?.joined && crewOf(one.who) === crew)) continue
      const far = Math.abs(one.x - this.x) / ((one.u + this.u) / 2)
      if (far < 290 || (far < 640 && (one.trip || this.trip))) return true
    }
    return false
  }

  private lay(one: HTMLElement, z: number) {
    if (one.style.zIndex !== String(z)) one.style.zIndex = String(z)
  }

  /** Off to somewhere: speeds up, slows down, and stops on the spot. */
  private go(dt: number) {
    const pet = this.pet
    const T = pet.trip
    if (!T || !this.trip) return
    // (past the edge she never comes: a walk there ends at it)
    const to = crewOf(this.who) ? this.trip.to / this.u : Math.max(EDGE, Math.min(W() / this.u - EDGE, this.trip.to / this.u))
    const left = to - pet.X
    const top = 26
    const want = Math.sign(left) * Math.min(top, Math.abs(left) * 0.17 + 0.8)
    T.v += (want - T.v) * (1 - Math.exp(-dt * 0.4))
    const step = Math.abs(T.v * dt) >= Math.abs(left) ? left : T.v * dt
    pet.X += step
    T.d += Math.abs(step)
    if (Math.abs(to - pet.X) < 0.8) {
      pet.X = to
      this.trip = null
      pet.trip = null
      pet.play(pet.duty && this.withFriend ? pet.duty : 'rest', { from: 0 })
    }
  }
  walk(to: number) {
    if (Math.abs(to - this.x) < 3) {
      this.pet.X = to / this.u
      return
    }
    if (still.matches) {
      this.pet.X = to / this.u
      return
    }
    if (!this.trip) this.pet.trip = { d: 0, v: 0 }
    const moving = this.pet.cur.n === 'goes'
    this.trip = { to }
    if (!moving) this.pet.play('goes')
  }

  private beInWall(dt: number) {
    const w = this.wall!
    const F = 1 - Math.exp(-dt * 0.32)
    const near = this.has(cursor.x, cursor.y) && performance.now() - cursor.t < 60_000
    w.ask = Math.max(0, w.ask - dt)
    w.in += (1 - w.in) * F
    w.peek += ((near || w.ask > 0 || bubble?.who === this.who ? 1 : 0) - w.peek) * (1 - Math.exp(-dt * 0.22))
    const deep = 132 - 66 * w.peek
    const to = w.side < 0 ? -deep : W() / this.u + deep
    this.pet.X += (to - this.pet.X) * F
    this.pet.H += ((w.y - this.ground) / this.u - this.pet.H) * F
  }

  /** In the air she drifts to a free place, the more the nearer the ground is. */
  private aim: number | null = null
  /** On her way to a place of somebody else's choice (the page with the moon). */
  steered = false
  private drift(dt: number) {
    const pet = this.pet
    if (!pet.air || pet.held) {
      this.aim = null
      return
    }
    const floats = this.who === 'gpt'
    if (this.steered) return
    // over the building: she comes down on it, or flies on over its edge
    if (this.perch) return void (this.aim = null)
    const right = W() / this.u - 215
    let T: number
    let x: number
    if (pet.fly) {
      // thrown: her way is worked out as she will really fly it, and a friend's head is a place to come down on
      const space = { left: 205, right: right + 10 }
      if (!pet.fly.seen) {
        pet.fly.seen = true
        pet.fly.goal = undefined
        pals.heads(this, [...actors.values()], (low: number) => pet.path(space, low))
        if (!pet.fly.bumped) pet.aims(pet.path(space)?.t)
      }
      const way = pet.path(space)
      if (!way || way.wall) return
      T = Math.max(0.7, way.t)
      x = Math.max(215, Math.min(right, way.x))
    } else {
      const h = -pet.H
      T = Math.max(0.7, floats ? h / 17 : (-pet.vH + Math.sqrt(Math.max(0, pet.vH * pet.vH + 2 * GRAV * h))) / GRAV)
      x = pet.X + pet.vX * (floats ? Math.min(T, 5) : T)
      if (x > right) x = right - (x - right) * 0.35
      if (x < 215) x = 215 + (215 - x) * 0.35
    }
    const friend: number | null = pals.goal(this)
    let goal = friend ?? pet.fly?.goal ?? freeSpot(this, x)
    if (pet.fly && friend === null) {
      // thrown is thrown: a little to the side is all she can do; else she comes down where she comes down, and steps aside afterwards
      if (pet.fly.goal === undefined) pet.fly.goal = Math.abs(goal - x) > 130 ? null : goal
      if (pet.fly.goal === null) return void (this.aim = null)
      goal = pet.fly.goal
    }
    const need = (goal - pet.X) / T
    if (Math.abs(goal - x) > 4 || this.aim !== null) {
      this.aim = goal
      pet.vX += (Math.max(-110, Math.min(110, need)) - pet.vX) * (1 - Math.exp(-dt * 1.4))
    }
  }

  /** No act takes her past the edge of the screen: such a one waits until she stands elsewhere. */
  private staysHere(name: string) {
    const way = ROAMS[name]
    return !way || (this.x - (leastOf(this) + way[0]) * this.u >= 0 && this.x + (leastOf(this) + way[1]) * this.u <= W())
  }

  /** By herself, now and then. */
  live(now: number) {
    // she came down on somebody's toes: as soon as she stands again, they make room for each other
    if (this.toes && this.resting && this.free && !this.pet.dz && !this.trip && !settle.has(this.who)) {
      this.toes = false
      arrange()
    }
    if (this.wall || this.trip || !this.free || crewOf(this.who) || this.typing || this.withFriend) this.alone = now
    if (this.dreaming && this.endOf(now)) this.pet.play('rest', { from: 0 })
    if (!this.resting || !this.free || this.trip || this.wall || crewOf(this.who) || state.prefs.quiet || this.withFriend || called.has(this.who)) {
      this.nextOwn = Math.max(this.nextOwn, now + rnd(2500, 6000))
      return
    }
    const always = state.prefs.idle[this.who]
    if (still.matches || now < this.nextOwn || (!always && [...actors.values()].filter(one => !one.resting && !one.dreaming).length > 1)) return
    this.nextOwn = now + (always ? rnd(2000, 4000) : rnd(9000, 26000))
    // after a quiet minute she begins something that goes on and on; or always, if that is what the owner chose for her
    if (always || now - this.alone > 60_000) {
      const name = always || (Math.random() < 0.24 ? this.endless() : null)
      if (name && this.painted(name)) {
        this.until = always ? Infinity : now + rnd(50_000, 130_000)
        this.clicked = false
        return void this.play(name)
      }
      if (always) return this.hurry(always)
    }
    if (now - this.alone > 45_000 && Math.random() < 0.12 && visit(this)) return
    const name = this.idle()
    if (name) void this.play(name)
  }

  /** When she has had enough of it; what the owner chose goes on for good. */
  private until = Infinity
  private endOf(now: number) {
    const always = state.prefs.idle[this.who]
    return state.prefs.quiet || (always ? this.pet.cur.n !== always && now > this.until : now > this.until)
  }
  /** Begun by a click: until the next click, or a few minutes. */
  clicked = false
  dream(now: number) {
    this.until = now + 180_000
    this.clicked = true
  }

  gone() {
    pals.leave(this)
    this.arm?.remove()
    for (const one of this.glass.two) one?.remove()
    actors.delete(this.who)
    back.gone(this.who)
    this.canvas.classList.remove('on')
    setTimeout(() => {
      this.stage.gl.getExtension('WEBGL_lose_context')?.loseContext()
      this.canvas.remove()
      this.shade.remove()
    }, 500)
  }
}

/** With the keyboard in front of her she needs more room. */
const widthOf = (one: Actor) => (one.who === state.prefs.keys ? 345 : HALF)
const leastOf = (one: Actor) => (one.who === state.prefs.keys ? 345 : TIGHT)

/** Where she can stand without standing on somebody or in front of a desk (in her own units). */
function freeSpot(me: Actor, x: number): number {
  const others = [...actors.values()].filter(one => one !== me && !one.held && !one.wall && !one.perch && !crewOf(one.who) && !pals.on.has(one)).map(one => ({ x: one.trip ? one.trip.to : one.x, half: widthOf(one) * one.u, least: leastOf(one) * one.u }))
  return placeFor(x * me.u, widthOf(me) * me.u, [...others, ...taken()], leastOf(me) * me.u) / me.u
}

// ------------------------------------------------------------------------- friends

/** What GPT charges herself with: the sun, the earth, the moon or all the stars, as her model is called. */
const POWER = /^(holds the (sun|earth|moon)|every star at once)$/

/** Who sits on whose head and who holds whom; the engine knows how, this page only says who can. */
let pals: any = null
const makePals = () => {
  pals = new Pals((one: Actor) => actors.get(one.who) === one && !one.wall && !one.hopping && !one.perch && !crewOf(one.who) && one.pet.cur.n !== 'keys')
}
const atLeisure = (one: Actor) => one.free && !one.wall && !one.trip && !crewOf(one.who) && !one.typing && !settle.has(one.who)

/** Everybody who is free, or about to be. */
function callable(): Actor[] {
  const busy = new Set(wanted().flat())
  return [...actors.values()].filter(one => !one.wall && !busy.has(one.who))
}
/** Asked for in the menu: they all come to the middle one. */
function together(how: Together) {
  const list = callable()
  // asked for what they already do: they let go
  if (list.length > 1 && list.every(one => (how === 'hug' ? pals.row(one) : how === 'stack' && (pals.on.has(one) || pals.above(one))))) how = 'apart'
  for (const one of list) pals.leave(one)
  callOff()
  visits = []
  if (how === 'apart') setTimeout(arrange, 700)
  else void meet(callable, how)
}
let meeting = 0
/** Whoever is on her way to the others: nobody sends her anywhere else until they are together. */
const called = new Set<Girl>()
function callOff() {
  meeting++
  called.clear()
}
/** Waits for what they do and not for the clock: on a slow screen they walk slower too. */
async function till(done: () => boolean, mine: number, most = 25_000) {
  for (const from = performance.now(); mine === meeting && performance.now() - from < most; await wait(50)) if (done()) return true
  return mine === meeting && done()
}
/** Over to a place beside the others. false: work came first, or she was taken away. */
async function come(one: Actor, where: () => number, mine: number) {
  // (as near as the edge of the screen lets her)
  const to = () => Math.max(EDGE * one.u, Math.min(W() - EDGE * one.u, where()))
  const away = () => Boolean(crewOf(one.who) || one.wall || actors.get(one.who) !== one)
  for (let k = 0; k < 4; k++) {
    if (!(await till(() => atLeisure(one) || away(), mine)) || away()) return false
    if (k && Math.abs(one.x - to()) < 30 * one.u) return true
    one.walk(to())
    await till(() => !one.trip || away(), mine)
  }
  return false
}
async function meet(who: Actor[] | (() => Actor[]), how: 'hug' | 'stack', until = Infinity) {
  const mine = ++meeting
  called.clear()
  // one of them may not have come onto the screen yet
  if (typeof who === 'function') await till(() => state.prefs.out.every(one => actors.get(one)?.ready), mine, 15_000)
  if (mine !== meeting) return
  const list = typeof who === 'function' ? who() : who
  for (const one of list) called.add(one.who)
  await till(() => list.every(atLeisure), mine)
  const row = list.filter(atLeisure).sort((a, b) => a.x - b.x)
  // on each other: the tallest is underneath
  if (how === 'stack' && row.some(one => one.goal > row[0]!.goal * 1.15 || one.goal < row[0]!.goal * 0.87)) row.sort((a, b) => b.goal - a.goal)
  const base = row[row.length > 2 && !(how === 'stack' && row[0]!.goal > row[1]!.goal * 1.0001) ? 1 : 0]
  let top = base
  const side = new Map(row.map(one => [one, base && one.x < base.x ? -1 : 1]))
  if (base && row.length > 1) {
    // she who waits for them stands where there is room for them beside her
    const need = (to: number) => Math.max(EDGE * base.u, ...row.filter(one => one !== base && side.get(one) === to).map(one => (how === 'hug' ? pals.wide(one, base) : 400 * base.u) + EDGE * one.u))
    const from = need(-1), till = W() - need(1), x = from > till ? (from + till) / 2 : Math.max(from, Math.min(till, base.x))
    if (Math.abs(x - base.x) > 3 && !(await come(base, () => x, mine))) return
  }
  for (const one of row.length > 1 ? row : []) {
    if (one === base || !base || !top) continue
    if (how === 'hug') {
      const to = side.get(one)!
      const next = (): Actor => (pals.row(base) ? (to < 0 ? pals.row(base).m[0] : pals.row(base).m.at(-1)) : base)
      // of three the middle one is held from the start: nobody changes places when the last one comes
      const mid = row.length > 2 ? base : null
      const far = () => pals.wide(one, next()) // (beside her with open arms; the embrace itself brings them together)
      if (!(await come(one, () => next().x + to * far(), mine))) continue
      if (atLeisure(base)) pals.hug(one, next(), to, mid)
    } else {
      // a jump onto the head of whoever is up there already
      const under: Actor = top
      // no room for one more head below the edge of the screen: she stays beside them
      if (pals.peak(one, under) < area().y - 40 * one.u) continue
      for (let k = 0; k < 2 && !pals.on.has(one); k++) {
        if (!(await come(one, () => base.x + side.get(one)! * 400 * base.u, mine)) || !atLeisure(base)) break
        pals.jump(one, under)
        await till(() => pals.on.has(one) || !(pals.leap.has(one) || pals.want.has(one)), mine, 12_000)
      }
      if (pals.on.has(one)) top = one
    }
  }
  if (mine === meeting) {
    called.clear()
    if (list.some(one => !one.withFriend)) arrange()
  }
  if (until !== Infinity) visits.push({ who: list, end: performance.now() + until })
}
/** Who visits whom of her own accord, and until when. It comes to its end whatever else happens meanwhile: a hand that moves somebody does not keep them together for good. */
let visits: { who: Actor[]; end: number }[] = []
function visitsEnd(now: number) {
  for (const one of [...visits]) {
    const them = one.who.filter(who => actors.get(who.who) === who && who.withFriend)
    if (them.length < 2) visits = visits.filter(other => other !== one)
    else if (now > one.end && them.every(who => !who.held)) {
      visits = visits.filter(other => other !== one)
      for (const who of them) pals.leave(who)
      setTimeout(arrange, 700)
    }
  }
}
/** By herself, once in a while: over to whoever stands nearest, for a hug. */
function visit(one: Actor) {
  const other = [...actors.values()].filter(mate => mate !== one && atLeisure(mate) && mate.resting && !pals.busy(mate) && !mate.up && !one.up).sort((a, b) => Math.abs(a.x - one.x) - Math.abs(b.x - one.x))[0]
  if (!other) return false
  void meet([one, other], Math.random() < 0.3 ? 'stack' : 'hug', rnd(14_000, 26_000))
  return true
}

// -------------------------------------------------------- the desks and the building

/** Those who work on one floor side by side; one alone is a crew of one. */
type Crew = {
  who: Girl[]
  /** The middle of their floor, in pixels. */
  x: number
  joined: boolean
  /** The backgrounds that are up, or '' while they are fetched. */
  places: string
  /** Since when their work is over (0: it is not), and until when they stay on a floor they just finished. */
  over: number
  enjoy: number
  /** They stand on the building in the app's window. */
  roof: boolean
  /** How tall they are at it: as they were set, or less where the words in the app's window leave no more room beside them. */
  tall: number
  /** They pack up here, to go up there or down again. */
  leaving?: boolean
}
let crews: Crew[] = []
const desksDown = () => crews.filter(one => !one.roof)
/** Every floor of this workflow so far, by who made it. */
let ledger: string[] = []
let laid = new Set<string>()
let told = new Set<string>()
let shownFlow: string | null = null
type Item = { t: number; floor?: Floor; cue?: Cue; since?: number }
let queue: Item[] = []
let laying: { floor: Floor; until: number; crews: Crew[]; old?: boolean } | null = null
let turn = 0
/** Where the owner last put one of them down: a team gathers there. */
let dropped = { x: 0, t: -1e9 }

const crewOf = (who: Girl) => crews.find(one => one.who.includes(who)) ?? null
const same = (a: readonly Girl[], b: readonly Girl[]) => a.length === b.length && a.every((one, i) => one === b[i])
/** The one whose canvas draws what they share: the middle one of three, else the first. */
const baseOf = (who: readonly Girl[]) => who[who.length > 2 ? 1 : 0]!
const makersOf = (who: string): Girl[] => GIRLS.filter(girl => who.split('+').includes(girl))
/** Still at it, and nobody of them was switched off meanwhile. */
const whole = (crew: Crew) => crews.includes(crew) && crew.who.every(who => actors.has(who))
const membersOf = (crew: Crew) => crew.who.map(who => actors.get(who)).filter((one): one is Actor => Boolean(one))
/** The building as this crew sees it: each at a desk of her own sees her share of a floor as hers. */
const buildingFor = (who: readonly Girl[]): Desk =>
  deskOf(ledger.map(maker => ({ who: !state.prefs.together && who.length === 1 && maker !== 'you' && makersOf(maker).includes(who[0]!) ? who[0]! : maker })), shownFlow ?? '')
/** Where they work now, or (`on` = 1) on the floor after this one. */
const placesFor = (who: readonly Girl[], on = 0) => who.map(girl => PLACES[girl]![(buildingFor(who).site + on) % 4]!)
const quietly = (one: Actor) => one.pet.pl.u <= 0 && one.pet.up <= 0
/** In the middle of something that ends by itself. */
const engaged = (one: Actor) => one.pet.cur.n !== 'rest' && one.pet.cur.n !== one.pet.duty && !one.pet.cur.hold

// ---- on the building in the app's window

let roof: Roof | null = null
/** How far from its middle there is something to stand on, in the units its floors are drawn in. */
const ROOF = 350
/** The building, if somebody may go onto it now. */
const deck = () => (roof && !roof.hidden && !roof.left ? roof : null)
const overRoof = (one: Actor) => roof !== null && Math.abs(one.x - roof.x) < ROOF * roof.scale
/** One of them was taken off the roof by hand: they stay down until the window is looked at anew. */
let roofLeft = false
let onRoof = ''
/** How far the building has sunk for the floor being laid, 0 to 1. */
const sinkOf = (crew: Crew) => {
  const base = actors.get(baseOf(crew.who))
  return base ? Math.min(1, Math.max(0, base.pet.sink / (FLOOR.h * CREW[crew.who.length]!.K))) : 0
}
let laidThere = 0
function tellRoof(crew: Crew | null) {
  const now: OnRoof = { on: crew !== null, flow: shownFlow ?? '', laid: ledger.length + laidThere, sink: crew ? Math.round(sinkOf(crew) * 200) / 200 : 0 }
  const text = JSON.stringify(now)
  if (text === onRoof) return
  onRoof = text
  desk.onRoof(now)
}
/** The new floor lies: the roof is one higher from this very picture on. */
function laidOne(one: Actor) {
  const crew = crewOf(one.who)
  if (!crew?.roof || !roof || one.who !== baseOf(crew.who) || laying?.old) return
  laidThere = 1
  roof = { ...roof, y: roof.y - roof.rise }
}
// ---- up there and down again

/** So long she gathers herself, in twentieths of a second. */
const CROUCH = 6
/** When the last one of them set out. */
let leapt = -1e9
/** Who goes first: on the way up whoever has to get past the places of the others, on the way down whoever stands in the others' way. */
function rankOf(one: Actor): number {
  const { leap } = one
  const to = leap?.to()
  if (!leap || !to) return 0
  const past = [...actors.values()].filter(mate => mate !== one && mate.leap?.up === leap.up).filter(mate => {
    const x = leap.up ? (mate.leap!.to()?.x ?? mate.x) : mate.x
    return (x - one.x) * (x - to.x) < 0
  }).length
  return (leap.up ? -past : past) * 1e5 + Math.abs(to.x - one.x)
}
/** A quarter of a second after the last one, and never through anybody who is in the air. */
function mayLeap(one: Actor, way: Leap, goal: Spot): boolean {
  if (performance.now() - leapt < 250) return false
  const mine = rankOf(one)
  for (const mate of actors.values()) {
    const L = mate.leap
    if (mate === one || !L || L.landed) continue
    if (L.ready < 0) {
      if (L.up === one.leap!.up && !mate.trip && rankOf(mate) < mine) return false
    } else if (meets(way, goal, L.way ?? planLeap(mate.who === 'gpt', L.at, L.goal, [mate.u, L.u]), L.goal, L.way ? L.t + CROUCH : L.ready)) return false
  }
  leapt = performance.now()
  return true
}

let aside = 0
function roofMoved(next: Roof | null) {
  const before = roof
  roof = next
  if (!next || !before || (before.left && !next.left)) roofLeft = false
  // it is gone from under them, and what stood on it with it: each falls from where she is
  if (!next) for (const crew of crews.filter(one => one.roof)) {
    const list = membersOf(crew)
    const feet = list.map(one => (one.leap?.way ? one.leap.at.y : one.stood))
    const high = list.map(one => one.aloft || Boolean(one.leap?.way))
    for (const one of list) one.aloft = false
    breakUp(crew)
    list.forEach((one, k) => high[k] && !one.held && (still.matches || before?.hidden ? one.comesDown(before?.hidden) : one.falls(feet[k]!)))
    if (laying?.crews.includes(crew)) laying = { ...laying, until: 0 }
  }
  // nobody looks at it any more: whoever stands there without work goes home too
  if (next?.left && !before?.left) for (const one of actors.values()) if (one.perch && one.free) {
    one.perch = false
    one.aloft = true
    one.comesDown()
  }
  // whoever stands on it goes with it
  const grew = next && before && next.x === before.x && next.scale === before.scale && Math.abs(Math.abs(next.y - before.y) - before.rise) < 2 ? before.y - next.y : 0
  if (next && before) for (const one of actors.values()) if (one.perch || (one.aloft && !crewOf(one.who) && !one.leap?.way)) {
    one.jolt += grew
    const to = next.x + ((one.x - before.x) * next.scale) / before.scale
    if (one.trip) one.trip.to += to - one.x
    one.pet.X = to / one.u
  }
  for (const crew of crews) if (crew.roof && next) {
    const u = next.scale / CREW[crew.who.length]!.K
    crew.x = next.x
    crew.who.forEach((who, k) => {
      const one = actors.get(who)
      if (!one || one.held || !one.aloft || one.leap) return
      one.jolt += grew
      one.canvas.classList.toggle('away', next.hidden)
      const to = next.x + ROW[crew.who.length]![k]! * u
      // still walking to her place up there, and growing as big as the floors are drawn: she goes on with both
      if (one.trip) {
        if (before) one.pet.X = (next.x + ((one.x - before.x) * next.scale) / before.scale) / one.u
        one.trip.to = to
        one.goal = u
        return
      }
      const other = Math.abs(one.u - u) > 1e-4
      one.u = one.goal = u
      one.pet.X = to / u
      if (other) one.fit()
    })
  }
  // the building went somewhere else: whoever stands in front of it now steps aside once it rests
  clearTimeout(aside)
  aside = window.setTimeout(arrange, 700)
}
/** (nobody goes up where the building is scrolled out of sight; whoever is there already stays) */
const wantsRoof = (want: Girl[][]) => roof !== null && !roof.left && !roofLeft && want.length === 1 && roof.flow === shownFlow && (!roof.hidden || crews.some(crew => crew.roof && membersOf(crew).every(one => one.aloft)))

/** What is new in the real work: floors to lay and moments to play, in the order they happened. */
function takeNews() {
  const { cast, flow } = state
  if (shownFlow !== flow) {
    // another workflow: its building stands as it is; only what happens from now on is acted out
    shownFlow = flow
    laid = new Set(cast.floors.map(one => one.id))
    told = new Set(cast.cues.map(one => one.id))
    ledger = cast.floors.map(one => one.who)
    queue = []
    laidThere = 0
    // a floor still going up belongs to the building before
    if (laying) laying.old = true
    for (const crew of crews) crew.places = ''
    return
  }
  const now = Date.now() / 1000
  for (const floor of cast.floors) if (!laid.has(floor.id)) {
    laid.add(floor.id)
    // what was asked for is there before anyone begins
    if (floor.who === 'you' && !ledger.length && !queue.some(one => one.floor)) {
      ledger.push(floor.who)
      for (const crew of crews) crew.places = ''
    } else queue.push({ t: floor.t, floor })
  }
  for (const cue of cast.cues) if (!told.has(cue.id)) {
    told.add(cue.id)
    // the owner's yes is a floor of its own
    if (cue.act !== 'you say yes' && now - cue.t < 90) queue.push({ t: cue.t, cue })
  }
  queue.sort((a, b) => a.t - b.t)
  // far behind (the computer slept): the building catches up quietly
  while (queue.filter(one => one.floor).length > 2) ledger.push(queue.splice(queue.findIndex(one => one.floor), 1)[0]!.floor!.who)
}

/** Who should be at a desk now, each list a desk of its own. */
function wanted(): Girl[][] {
  if (!state.prefs.link) return []
  const free = GIRLS.filter(who => actors.get(who)?.ready && !actors.get(who)!.wall)
  const at = free.filter(who => state.cast.on.includes(who))
  const floor = laying?.floor ?? queue.find(one => one.floor)?.floor
  let list = at
  if (floor?.who === 'you') list = at.length ? at : free.slice(0, 1)
  else if (floor) {
    const makers = makersOf(floor.who).filter(who => free.includes(who))
    if (makers.length) list = state.prefs.together ? makers : GIRLS.filter(who => at.includes(who) || makers.includes(who))
  }
  return state.prefs.together ? (list.length ? [list] : []) : list.map(who => [who])
}

const painted = new Set<string>()
/** Backgrounds, furniture and floor pictures for the desk they are about to use, and all that the next floors are made with. */
async function prepare(who: Girl[]): Promise<void> {
  const base = baseOf(who)
  const places = placesFor(who)
  const building = buildingFor(who)
  const makers = [who.join('+'), 'you'].map(one => [one, artNo(one, building.n[one] ?? 0)] as [string, number])
  const need = [...building.tower.slice(-2).map(one => [one.who, one.i] as [string, number]), ...makers]
  // the next floor's too: it unfolds the moment they have landed
  const fresh = [...places, ...placesFor(who, 1)].filter(place => !back.open[base + place])
  const floors = need.filter(([w, i]) => !painted.has(`${base} ${w} ${i}`))
  await Promise.all(who.map(girl => {
    const pet = actors.get(girl)?.pet
    // the one in the middle draws the floor for all of them, the others only what they hold
    const plan = !pet ? [] : makers.flatMap(([w, i]) => w !== 'you' ? planOf(pet, girl, building).filter(one => girl === base || one[0] === girl).map(one => [one, { who: w, i }]) : girl === base ? [[planOf(pet, w, building)[0], { who: w, i }]] : [])
    return new Promise<void>(done => girl === base ? back.ahead(base, fresh, floors, () => done(), plan) : back.ahead(girl, [], [], () => done(), plan))
  }))
  if (actors.has(base)) for (const [w, i] of floors) painted.add(`${base} ${w} ${i}`)
  await back.fetch(base, places)
}

/** The desk is packed up: everybody her own size again. Whoever is needed up there again at once (`next`) stays on the roof. */
function breakUp(crew: Crew, next: readonly Girl[] = []) {
  crews = crews.filter(one => one !== crew)
  for (const one of membersOf(crew)) {
    one.pet.duty = null
    if (crew.joined) {
      one.pet.join(null)
      one.fit()
    }
    if (crew.roof && one.aloft && !one.held && !one.leap && !roof?.hidden && next.includes(one.who)) {
      one.aloft = false
      one.perch = true
    } else if (crew.roof && one.aloft && !one.held && !one.leap) {
      one.comesDown()
    } else {
      if (one.leap) one.leap.way ? one.falls(one.leap.at.y) : one.stays()
      one.aloft = false
      one.resize(state.prefs.size[one.who])
    }
  }
  if (crew.roof) tellRoof(null)
}
/** Onto her place on the building. */
function goUp(crew: Crew, one: Actor) {
  const n = crew.who.length
  const k = crew.who.indexOf(one.who)
  const u = () => (roof?.scale ?? 0.4) / CREW[n]!.K
  one.hop(true, u(), () => (roof && !roof.hidden ? { x: roof.x + ROW[n]![k]! * u(), y: roof.y - roof.rise * sinkOf(crew) - CREW[n]!.rise[k]! * u() } : null))
}

/** A new desk: everybody walks to her place at it. */
function gather(who: Girl[]) {
  const list = who.map(one => actors.get(one)!)
  // called away from a hug or a stack: it is over for all of them, so nobody is left in front of the work
  if (list.some(one => one.withFriend)) for (const one of actors.values()) if (one.withFriend) pals.leave(one)
  const crew: Crew = { who, x: 0, joined: false, places: '', over: 0, enjoy: 0, roof: wantsRoof([who]), tall: tallOf(who) }
  if (crew.roof) {
    const u = roof!.scale / CREW[who.length]!.K
    crew.x = roof!.x
    crews.push(crew)
    who.forEach((one, k) => {
      const actor = actors.get(one)!
      // whoever stands up there already only has to take her place
      if (!actor.perch || !actor.free) return goUp(crew, actor)
      actor.perch = false
      actor.aloft = true
      actor.goal = u
      actor.walk(roof!.x + ROW[who.length]![k]! * u)
    })
    tellRoof(crew)
    arrange()
    void prepare(who)
    return
  }
  const middle = who.length > 1 ? list.reduce((sum, one) => sum + one.x, 0) / list.length : state.prefs.at[who[0]!].x * W()
  Object.assign(crew, placeTeam(who, performance.now() - dropped.t < 6000 ? dropped.x : middle))
  const height = crew.tall, u = unitOf(height)
  crews.push(crew)
  who.forEach((one, k) => {
    const actor = actors.get(one)!
    actor.resize(height)
    actor.walk(crew.x + ROW[who.length]![k]! * u)
  })
  arrange()
  void prepare(who)
}
/** From the middle of their floor to the end of everything around it: a backdrop alone is wider than its floor, one they share is not. */
const halfOf = (n: number, u: number) => (n > 1 ? SPAN[n]! + 30 : 590) * u
const leastFor = (n: number, u: number) => (n > 1 ? SPAN[n]! : 262) * u
const blockOf = (crew: Crew): Block => {
  const n = crew.who.length
  const u = unitOf(crew.tall)
  return { x: crew.x, half: halfOf(n, u), least: leastFor(n, u) }
}
const tallOf = (who: readonly Girl[]) => (who.length > 1 ? state.prefs.size.team : state.prefs.size[who[0]!])
/** Before words nothing of it may lie, its backdrop neither. */
const allOf = (x: number, n: number, tall: number): Block => ({ x, half: halfOf(n, unitOf(tall)), least: (n > 1 ? SPAN[n]! : 590) * unitOf(tall) })
const SMALLER = [1, 0.9, 0.8, 0.7, 0.62, 0.55]
/** Where they set up, and how tall they are there: beside what is read in the app's window, smaller where there is only little room beside it, so that whoever rests finds a place off it as well. */
function placeTeam(who: readonly Girl[], want: number, but?: Crew): { x: number; tall: number; on: number } {
  const n = who.length, read = readHere(1060)
  const rest = [...actors.values()].filter(one => !who.includes(one.who) && !crewOf(one.who) && !one.wall).map(roomOf)
  // the largest at which they are off the words themselves, and with them as many of the others as can be
  let best: { x: number; tall: number; on: number; off: number } | null = null
  for (const k of read.length ? SMALLER : [1]) {
    const tall = tallOf(who) * k, u = unitOf(tall)
    const team = { ...allOf(rowMiddle(want, n, u, area()), n, tall), ...(read.length ? {} : { least: leastFor(n, u) }) }
    const x = setUp(team, rest, taken(but), area(), read)
    const on = covers({ ...team, x }, read)
    const off = on < 0 ? 1 + spread(rest, [...taken(but), { ...team, x }], area(), read).filter((to, i) => covers({ ...rest[i]!, x: to }, read) < 0).length : 0
    if (setsBetter({ off, on }, best)) best = { x, tall, on, off }
    if (best!.off > rest.length) break
  }
  return best!
}
const placeFor = (x: number, half: number, blocks: Block[], least = half) => spread([{ x, half, least }], blocks, area(), readHere(), state.prefs.stay)[0]!
/** What nobody without work stands in front of: the desks down here, and the building in the app's window when a team is up on it. */
const taken = (but?: Crew): Block[] => {
  const blocks = desksDown().filter(one => one !== but).map(blockOf)
  if (bar && bar[3] > H() - 660 * unitOf(state.prefs.size.team)) blocks.push({ x: (bar[0] + bar[2]) / 2, half: (bar[2] - bar[0]) / 2 })
  const up = crews.find(crew => crew.roof)
  if (roof && !roof.hidden && up) blocks.push({ x: roof.x, half: (up.who.length > 1 ? 540 : 450) * roof.scale, least: (up.who.length > 1 ? 510 : 372) * roof.scale })
  return blocks
}

/** What there is to press and read in the app's window, as low as they stand (at a desk it is higher); the first matters most. */
const readHere = (up = 660): Block[] => {
  const head = H() - up * unitOf(Math.max(state.prefs.size.team, ...state.prefs.out.map(who => state.prefs.size[who])))
  return papers.filter(([, top, , bottom]) => bottom > head && top < H()).map(([left, , right]) => ({ x: (left + right) / 2, half: (right - left) / 2 }))
}
/** Since when the window shows what it shows now; and whether somebody stands elsewhere because of it. */
let readAt = 0
let strayed = false
let lookedAt = 0
/** Something to read or to press has come to lie behind somebody: she steps aside, and goes home once it has been gone for a while. Who was put there to stay does. */
function makeRoom(now: number) {
  if (now - lookedAt < 500 || now - readAt < 600) return
  lookedAt = now
  const read = state.prefs.stay ? [] : readHere()
  const before = (one: Actor) => covers({ x: one.x, half: widthOf(one) * one.u, least: leastOf(one) * one.u }, read) >= 0
  if (read.length) {
    // (a hug of their own accord is over then)
    for (const one of visits) if (one.end > now && one.who.some(before)) one.end = now
    if (!resting().some(one => !one.trip && before(one))) return
  } else if (!strayed || now - readAt < 12_000) return
  strayed = read.length > 0
  arrange()
}
/** A desk in front of it is packed up and set up beside it, where there is room for that; now and then, not again and again. */
let movedAt = -1e9
function inTheWay(crew: Crew, now: number) {
  if (crew.roof || now - readAt < 900 || (!crew.leaving && now - movedAt < 20_000)) return false
  const here = covers(allOf(crew.x, crew.who.length, crew.tall), readHere(1060))
  if (here < 0) return false
  const to = placeTeam(crew.who, crew.x, crew)
  if (to.on >= 0 && (to.on <= here || Math.abs(to.x - crew.x) < 40)) return false
  movedAt = now
  return true
}

/** Everyone without work, from left to right, and where each likes to be. */
const resting = () => [...actors.values()].filter(one => !one.wall && one.free && !one.perch && !crewOf(one.who) && !settle.has(one.who) && !one.withFriend && !called.has(one.who)).sort((a, b) => state.prefs.at[a.who].x - state.prefs.at[b.who].x)
const roomOf = (one: Actor): Block => {
  const u = one.leap?.u ?? one.goal
  return { x: state.prefs.at[one.who].x * W(), half: widthOf(one) * u, least: leastOf(one) * u }
}

/** Everyone without work stands where the owner put her, or as near as the desks and the others allow. */
function arrange() {
  const blocks = taken()
  // (the one in your hand is in nobody's way: they would walk off just as she is brought to them)
  const down = [...actors.values()].filter(one => one.leap && !one.leap.up && !one.leap.landed)
  for (const one of actors.values()) if (!one.free && !one.held && !one.wall && !crewOf(one.who) && !down.includes(one)) blocks.push({ x: one.x, half: widthOf(one) * one.goal, least: leastOf(one) * one.goal })
  for (const one of actors.values()) if (one.withFriend && !pals.on.has(one)) blocks.push({ x: one.x, half: widthOf(one) * one.goal, least: leastOf(one) * one.goal })
  // (whoever is on her way down has her place among them already)
  const idle = [...resting(), ...down].sort((a, b) => state.prefs.at[a.who].x - state.prefs.at[b.who].x)
  const homes = idle.map(roomOf), read = readHere()
  const places = spread(homes, blocks, area(), read, state.prefs.stay)
  // whoever is kept from her place by the window goes there once it is gone, also when she never stood before it
  if (!state.prefs.stay && homes.some(one => covers(one, read) >= 0)) strayed = true
  idle.forEach((one, i) => {
    if (one.leap) one.home = places[i]!
    else if (Math.abs(places[i]! - (one.trip ? one.trip.to : one.x)) > 3) one.walk(places[i]!)
  })
  // two on the building stand beside each other there
  const up = [...actors.values()].filter(one => one.perch && one.free && !settle.has(one.who)).sort((a, b) => a.x - b.x)
  if (up.length < 2 || !roof) return
  const wide = up.reduce((sum, one) => sum + 2 * TIGHT * one.u, 0)
  let x = Math.max(roof.x - ROOF * roof.scale, Math.min(up.reduce((sum, one) => sum + one.x, 0) / up.length - wide / 2, roof.x + ROOF * roof.scale - wide))
  for (const one of up) {
    const to = Math.max(roof.x - ROOF * roof.scale, Math.min(roof.x + ROOF * roof.scale, x + TIGHT * one.u))
    x += 2 * TIGHT * one.u
    if (Math.abs(to - one.x) > 3) one.walk(to)
  }
}

let working = false
async function direct() {
  if (working || hiddenPage) return
  working = true
  try {
    await directOnce()
  } finally {
    working = false
  }
}

async function directOnce() {
  const now = performance.now()

  if (laying) {
    const { floor, until } = laying
    if (now < until && laying.crews.some(crew => crews.includes(crew) && membersOf(crew).some(one => one.pet.cur.n === 'lays a floor' || one.pet.cur.n === 'you say yes'))) return
    if (!laying.old) ledger.push(floor.who)
    laidThere = 0
    for (const crew of crews) {
      // each has a record of her own: every one of them counts the next floor herself
      for (const one of membersOf(crew)) one.pet.desk = buildingFor(crew.who)
      crew.places = ''
      if (laying.crews.includes(crew) && !laying.old) crew.enjoy = now + 5200
    }
    laying = null
    return
  }

  // ---- desks that are not needed any more
  const want = wanted()
  let changed = false
  for (const crew of [...crews]) {
    if (want.some(who => same(who, crew.who))) {
      crew.over = 0
      // the window is looked at, or no longer: up there, or down again
      const list = membersOf(crew)
      crew.leaving = crew.roof !== wantsRoof(want) || inTheWay(crew, now)
      if (crew.leaving && list.every(one => one.free)) {
        // what they work with is folded away first
        for (const one of list) {
          one.pet.stays = false
          one.setDuty(null)
        }
        if (list.every(crew.roof ? one => one.pet.pl.u <= 0 : quietly)) {
          breakUp(crew)
          changed = true
        }
      } else if (crew.roof && deck()) for (const one of list) if (!one.aloft && one.free && !one.wall && !one.trip) goUp(crew, one)
      continue
    }
    // nobody looks at the window any more: down at once
    if (crew.roof && !roof) crew.enjoy = 0
    crew.over ||= now
    // there is room for one team on the roof: the next is waiting for it
    const replaced = want.some(who => who.some(one => crew.who.includes(one))) || (crew.roof && want.length > 0)
    if (crew.roof && replaced) crew.enjoy = Math.min(crew.enjoy, crew.over + 1500)
    // somebody is only a moment ready before the next begins, and a finished floor is stood on for a moment
    if (now < crew.enjoy || (!replaced && now - crew.over < 1400)) continue
    const old = membersOf(crew)
    for (const one of old) {
      one.pet.stays = false
      one.setDuty(null)
    }
    // (on the roof the floors are the window's: only the place around her folds away)
    if (!old.every(crew.roof ? one => one.pet.pl.u <= 0 : quietly) || old.some(one => one.leap && one.leap.ready >= 0)) continue
    breakUp(crew, wantsRoof(want) ? want.flat() : [])
    changed = true
  }
  // ---- and new ones
  for (const who of want) {
    if (crews.some(crew => crew.who.some(one => who.includes(one)))) continue
    if (who.some(one => settle.has(one) || !actors.get(one)!.free)) continue
    if (wantsRoof(want) && crews.some(crew => crew.roof)) continue
    gather(who)
    changed = false
  }
  if (changed) arrange()

  // ---- everybody there? Then up goes the building
  for (const crew of crews) {
    const list = membersOf(crew)
    if (crew.over || crew.leaving || list.some(one => !one.free || one.trip || one.wall || (crew.roof && !one.aloft))) continue
    if (crew.who.length > 1 && !crew.joined) {
      await prepare(crew.who)
      if (!whole(crew) || list.some(one => !one.free || one.trip)) return
      turn++
      const desk = buildingFor(crew.who)
      for (const one of list) {
        one.setDuty(null)
        one.pet.join({ who: crew.who, desk, turn })
        one.fit()
      }
      crew.joined = true
    }
    if (!crew.places) {
      const places = placesFor(crew.who).join('|')
      await prepare(crew.who)
      if (!whole(crew)) return
      crew.places = places
      if (!crew.joined) for (const one of list) one.pet.desk = buildingFor(crew.who)
    }
  }
  const settled = (crew: Crew) => !crew.over && !crew.leaving && crew.places !== '' && (crew.who.length === 1 || crew.joined) && membersOf(crew).every(one => one.free && !one.trip && (!crew.roof || one.aloft))

  // a team's floor and scenery stay as long as it works: the one in the middle carries them for the others
  for (const crew of crews) if (crew.who.length > 1 && settled(crew)) for (const one of membersOf(crew)) one.pet.stays = true

  // ---- a floor is finished: lay it
  const item = queue[0]
  if (item?.floor) {
    const { floor } = item
    const makers = makersOf(floor.who)
    const mine = (who: readonly Girl[]) => floor.who === 'you' || who.some(one => makers.includes(one))
    const theirs = crews.filter(crew => mine(crew.who))
    if (want.some(mine) && !(theirs.length && theirs.every(settled) && want.filter(mine).every(who => crews.some(crew => same(crew.who, who))))) return
    const act = floor.who === 'you' ? 'you say yes' : 'lays a floor'
    const list = theirs.flatMap(membersOf)
    // just started: her first pictures are still being painted
    if (list.length && !list.every(one => one.painted(act)) && now - (item.since ??= now) < 9000) {
      for (const one of list) void one.show(act)
      return
    }
    queue.shift()
    const flow = shownFlow
    if (!list.length || !(await Promise.all(list.map(one => one.show(act)))).every(Boolean)) {
      // nobody is there to lay it, or it is not painted yet: it is simply there (unless it belongs to another building by now)
      if (shownFlow !== flow) return
      ledger.push(floor.who)
      for (const crew of crews) crew.places = ''
      return
    }
    if (floor.who !== 'you') await Promise.all(theirs.map(crew => back.fetch(baseOf(crew.who), placesFor(crew.who, 1))))
    // meanwhile another workflow is shown: that floor belongs to the building before. Or they were called away from it: it is simply there
    if (shownFlow !== flow) return
    if (!theirs.every(whole)) {
      ledger.push(floor.who)
      for (const crew of crews) crew.places = ''
      return
    }
    laying = { floor, until: performance.now() + 20_000, crews: theirs }
    for (const one of list) one.pet.play(act)
    return
  }

  // ---- a moment: a note arrives, something failed, a step is done
  const seen = item?.cue && actors.get(item.cue.who)
  // its first pictures are still being painted: she gets on with her work until they are there
  const early = item?.cue && seen && !seen.wall && !seen.painted(item.cue.act) && now - (item.since ??= now) < 15_000
  if (early) void seen.show(item.cue!.act)
  else if (item?.cue) {
    const one = seen
    const crew = crewOf(item.cue.who)
    if (one && !one.wall && (one.trip || !one.free || engaged(one) || (crew && !settled(crew)))) return
    queue.shift()
    if (one?.wall) one.wall.ask = 70
    else if (one) {
      if (!crew) {
        one.pet.desk = buildingFor([one.who])
        await prepare([one.who])
      }
      // the end of a whole workflow is a reason to jump: sometimes one way, sometimes the other
      await one.play(item.cue.act === 'all done' && Math.random() < 0.5 ? CHEER[one.who] : item.cue.act)
    }
    return
  }

  // ---- and everyone at her own work
  for (const crew of crews) {
    if (!settled(crew)) continue
    for (const one of membersOf(crew)) {
      const own = state.cast.roles[one.who].act ?? (crew.who.length > 1 ? waiting(one) : null)
      // her second self would stand on a mate's toes: that one is for when she has the place to herself
      const act = own === 'looks it up twice' && crew.who.length > 1 ? 'scrolls the files' : own
      if (act && one.pet.duty !== act && now > one.busyUntil && !engaged(one) && (await one.show(act)) && one.free && crews.includes(crew)) one.setDuty(act)
      else if (!act && one.pet.duty) one.setDuty(null)
    }
  }
}

const CHEER = { claude: 'jumps for joy', gpt: 'flies a lap for joy', gemini: 'cheers for you' }

/** Ready before the others: she watches them, or does something small of her own. */
const waiting = (one: Actor): string => (one.who === 'claude' ? 'keeps watch' : one.who === 'gpt' ? 'thinks hard' : 'scrolls the files')

// ------------------------------------------------------------- when nobody is there

/** Back from a long time away: each wakes up as she does. */
const WAKES: Record<Girl, string> = { claude: 'good posture', gpt: 'right on time', gemini: 'five minutes, tops' }
async function hello(one: Actor) {
  one.pet.play('rest', { from: 0 })
  if (!state.prefs.quiet && !still.matches) await one.play(WAKES[one.who])
}

/** A hand on somebody who sleeps. Once: she stirs, looks out of half an eye and sleeps on. Again, and she is awake; Gemini wants a third time. */
function stir(one: Actor) {
  const now = performance.now()
  hideCard()
  one.taps = now - one.tapAt < 3200 ? one.taps + 1 : 1
  one.tapAt = now
  one.riseAt = now + 20_000
  one.due = 0
  if (one.taps < (one.who === 'gemini' ? 3 : 2)) return one.pet.rouse(one.taps)
  one.upUntil = now + 300_000
  void hello(one)
}
function naps() {
  const sleepy = state.idle > 600
  const now = performance.now()
  let nth = 0
  for (const one of actors.values()) {
    if (one.wall || one.trip || !one.free || crewOf(one.who) || one.withFriend) continue
    const asleep = one.pet.cur.n === 'naps'
    // whoever comes back finds them asleep: they wake one after the other, and not under a hand that strokes them
    if (asleep && one.pet.patted) one.riseAt = Math.max(one.riseAt, now + 6000)
    if (sleepy || !asleep) {
      if (now > one.tapAt + 20_000) one.riseAt = 0
    } else {
      nth++
      one.riseAt ||= now + nth * rnd(3500, 5500)
    }
    if (sleepy && !asleep && now > one.upUntil && (one.resting || one.typing || (one.dreaming && !state.prefs.idle[one.who]))) {
      one.pet.duty = null
      one.pet.play('naps')
    } else if (!sleepy && asleep && (now > one.riseAt || state.prefs.quiet)) {
      one.riseAt = 0
      void hello(one)
    }
  }
}

/** The keyboard: the one who types keeps it in front of her whenever nothing else is going on. */
function typist() {
  for (const one of actors.values()) {
    const hers = one.who === state.prefs.keys
    if (!hers && !one.pet.board) continue
    const can = hers && one.free && !one.wall && !one.trip && !crewOf(one.who) && !one.withFriend && !called.has(one.who)
    if (can && !one.pet.board) one.pet.board = new Board(one.who)
    // what she does for good, because it was chosen for her, gives way to the keyboard; what a click began goes on
    if (can && one.dreaming && !one.clicked) one.pet.play('rest', { from: 0 })
    if (can && one.pet.duty !== 'keys' && one.resting) one.setDuty('keys')
    else if (!can && one.pet.duty === 'keys') {
      if (one.free) one.setDuty(null)
      else one.pet.duty = null
    }
    if (!hers && !one.typing && one.pet.old?.n !== 'keys') one.pet.board = null
  }
}
function pressed({ key, down }: { key: number; down: boolean }) {
  const one = state.prefs.keys && actors.get(state.prefs.keys)
  if (!one || !one.pet.board) return
  one.pet.board.key(key, down)
  one.due = 0
}

// ---------------------------------------------------------------------- the hand

/** Which of two you see at this place: a head lying on a friend is in front of her, the body below it behind; of two who hold each other the one whose dress, arm or head is there. */
const front = (one: Actor, x: number, y: number): number => pals.shows(one, x, y) ?? one.depth

function under(x: number, y: number): Actor | null {
  return [...actors.values()].filter(one => !one.canvas.classList.contains('away') && !one.canvas.classList.contains('give') && one.has(x, y)).sort((a, b) => front(b, x, y) - front(a, x, y))[0] ?? null
}

/** The pointer is a finger to whoever is near it: her hair gives way, and a stroke on the head pleases her. */
function felt() {
  for (const one of actors.values()) {
    const [x, y] = one.toHer(cursor.x, cursor.y)
    const near = (!press || press.pat) && !state.prefs.through && !one.hopping && Math.abs(x - one.rig.F.cx) < 460 && y > -240 && y < 780
    if (near) one.pet.finger(x, y)
    else one.pet.finger()
    if (one.pet.patted) one.nextOwn = Math.max(one.nextOwn, performance.now() + 6000)
  }
}

let press: { one: Actor; id: number; from: [number, number]; at: [number, number]; grip: [number, number]; timer: number; stuck: Side | null; since: number; pat: boolean; run: number } | null = null

function grab() {
  if (!press || press.one.held) return
  const { one, from } = press
  if (one.wall) one.pet.wall = null
  one.trip = null
  one.pet.trip = null
  const foot = one.foot
  one.leap = null
  one.held = true
  press.grip = one.toHer(...from)
  if (one.aloft && !crewOf(one.who)) {
    one.aloft = false
    one.pet.H = (foot - one.ground) / one.u
    one.goal = unitOf(state.prefs.size[one.who])
  }
  if (one.pet.cur.n === 'naps') {
    one.pet.rouse('up')
    one.upUntil = performance.now() + 300_000
  }
  // off the building in her hand: what they stood on becomes height, and the others drop to the ground
  const crew = crewOf(one.who)
  if (crew) {
    const feet = membersOf(crew).map(mate => mate.foot)
    if (crew.roof) {
      roofLeft = true
      crew.roof = false
      tellRoof(null)
    }
    breakUp(crew)
    membersOf(crew).forEach((mate, k) => {
      mate.pet.H = Math.min(0, (feet[k]! - mate.ground) / mate.u)
      mate.lift = 0
    })
    if (laying?.crews.includes(crew)) laying = { ...laying, until: 0 }
    for (const [k, mate] of membersOf(crew).entries()) if (mate !== one && mate.pet.H < 0) {
      mate.falls(feet[k]!)
      mate.pet.top = 0
    }
  }
  pals.take(one, press.grip[0], press.grip[1])
  callOff()
  pull()
  document.documentElement.style.cursor = 'grabbing'
  hideCard()
}

function pull() {
  if (!press) return
  const { one, at, grip } = press
  const F = one.rig.F
  one.pet.drag(at[0] / one.u - (grip[0] - F.cx), Math.min(0, (at[1] - one.floor) / one.u - (grip[1] - F.ground)))
}

function wallCheck(now: number) {
  if (!press?.one.held) return
  const { one, at } = press
  const side = wallAt(area(), walls, at[0], 24)
  if (press.stuck) {
    const from = press.stuck === 'left' ? at[0] : W() - at[0]
    if (from > 90) {
      press.stuck = null
      one.pet.wall = null
      one.pet.grab(press.grip[0], press.grip[1])
      pull()
    }
    return
  }
  if (!side || Math.hypot(at[0] - press.from[0], at[1] - press.from[1]) > 5) {
    press.from = [...at]
    press.since = now
    return
  }
  // held still at the wall: she goes stiff, and in
  if (now - press.since > 420) {
    press.stuck = side
    one.intoWall(side, one.foot + (one.pet.held?.up ?? 0) * one.u)
  }
}

addEventListener('pointerdown', event => {
  if ((event.target as Element).closest?.('.ask')) return
  const one = under(event.clientX, event.clientY)
  if (!one || event.button !== 0) return
  event.preventDefault()
  const from: [number, number] = [event.clientX, event.clientY]
  // a finger that goes to and fro on her head strokes her; one that rests there, or goes up or away, picks her up
  const pat = event.pointerType !== 'mouse' && !state.prefs.through && one.free && one.pet.likes(...one.toHer(...from))
  press = { one, id: event.pointerId, from, at: from, grip: [0, 0], timer: window.setTimeout(() => (press?.pat && press.run > 5) || grab(), 210), stuck: null, since: performance.now(), pat, run: 0 }
  document.documentElement.setPointerCapture(event.pointerId)
  // she feels it at once, wherever it leads
  if (!one.wall && !state.prefs.through) one.pet.prod(...one.toHer(...from), one.u)
  one.due = 0
  touched = { who: one.who, t: performance.now() }
})
addEventListener('pointermove', event => {
  moved(event.clientX, event.clientY)
  cursor = { x: event.clientX, y: event.clientY, t: performance.now() }
  felt()
  if (!press || press.id !== event.pointerId) return
  if (event.pointerType === 'mouse' && !(event.buttons & 1)) return letGo(event)
  const run = Math.abs(event.clientX - press.at[0])
  press.at = [event.clientX, event.clientY]
  if (press.pat && !press.one.held) {
    press.run += run
    const off = Math.abs(press.at[1] - press.from[1])
    if ((off < 12 || off < press.run * 0.6) && press.one.pet.likes(...press.one.toHer(...press.at), 40)) return
    press.pat = false
    if (press.run > 14) press.from = press.at
    if (press.from === press.at) return grab(), pull()
  }
  if (!press.one.held && Math.hypot(press.at[0] - press.from[0], press.at[1] - press.from[1]) > 6) grab()
  if (press.one.held && !press.stuck) pull()
})
function letGo(event: PointerEvent) {
  if (!press || press.id !== event.pointerId) return
  clearTimeout(press.timer)
  const { one, stuck } = press
  const stroked = press.pat && press.run > 14
  press = null
  one.pet.prod()
  one.due = 0
  touched = { who: one.who, t: performance.now() }
  if (event.pointerType !== 'mouse') for (const mate of actors.values()) mate.pet.finger()
  document.documentElement.style.cursor = ''
  if (!one.held) {
    if (event.type === 'pointerup' && !stroked) one.pet.cur.n === 'naps' ? stir(one) : poke(one)
    return
  }
  one.held = false
  if (stuck) {
    desk.prefs({ wall: { [one.who]: { side: stuck, y: one.wall!.y / H() } } as Prefs['wall'] })
    return
  }
  if (state.prefs.wall[one.who]) desk.prefs({ wall: { [one.who]: null } as Prefs['wall'] })
  // still in each other's arms: they come down together
  if (pals.letGo(one)) return void settle.set(one.who, performance.now() + 1500)
  // over a friend's head, or close beside her: that is where she goes. Flung past a friend she flies on
  const speed = Math.hypot(one.pet.vX, one.pet.vH)
  if (speed < 170 && pals.drop(one, [...actors.values()])) {
    one.up = 0
    one.pet.release(true)
    settle.set(one.who, performance.now() + 1500)
    return
  }
  // whoever was taken off the building at work and is put back over it goes on up there
  if (roofLeft && deck() && overRoof(one) && one.foot < roof!.y + 40 && wanted().some(who => who.includes(one.who))) roofLeft = false
  if (state.prefs.stay && !(deck() && overRoof(one) && one.foot <= roof!.y)) {
    // she keeps the height she was let go at
    const up = Math.max(0, H() - 3 - one.foot)
    one.up = up < 14 ? 0 : up
    one.pet.H = 0
  } else if (one.up) {
    one.pet.H -= one.up / one.u
    one.up = 0
  }
  const quiet = speed < 14
  one.pet.release(still.matches)
  // nobody keeps lying on a head that flies through the air (let go quietly they come down together)
  if (one.pet.fly && speed > 45) pals.flung(one)
  // held against the building with her feet just under the edge of its roof: a little jump, and she is up
  const low = deck() && overRoof(one) && !crews.some(crew => crew.roof) && !one.withFriend ? (one.foot - roof!.y) / one.u : 0
  if (low > 0 && low < 190 && quiet) {
    one.pet.fly = null
    one.pet.vX = 0
    one.pet.vH = -Math.sqrt(2 * GRAV * (low + 40))
  }
  settle.set(one.who, performance.now() + 1500)
}
addEventListener('pointerup', letGo)
addEventListener('pointercancel', letGo)
addEventListener('contextmenu', event => {
  event.preventDefault()
  const one = under(event.clientX, event.clientY)
  if (!one) return
  if (bubble?.kind === 'hover') hideCard()
  hover = null
  // it opens beside her or over her head: not over her, not over the others, not over a question
  desk.menu(one.who, { her: body(one), others: [...actors.values()].filter(mate => mate !== one).map(body).concat(bubble?.at ?? []) })
})
addEventListener('wheel', event => {
  const one = under(event.clientX, event.clientY)
  if (!one || one.held) return
  const crew = crewOf(one.who)
  const key: Girl | 'team' = crew && (crew.roof || crew.who.length > 1) ? 'team' : one.who
  const size = Math.round(Math.min(480, Math.max(72, state.prefs.size[key] * Math.exp(-event.deltaY * 0.0009))))
  if (size === state.prefs.size[key]) return
  state.prefs.size[key] = size
  applySizes()
  desk.prefs({ size: { [key]: size } as Prefs['size'] })
}, { passive: true })

/** Where she came to rest is where she lives from now on. */
const settle = new Map<Girl, number>()
function remember(now: number) {
  for (const [who, at] of settle) {
    const one = actors.get(who)
    if (!one) settle.delete(who)
    else if (now > at && one.free && !one.pet.dz) {
      settle.delete(who)
      if (one.wall || pals.on.has(one)) continue
      dropped = { x: one.x, t: now }
      state.prefs.at[who] = { x: one.x / W(), up: one.up }
      desk.prefs({ at: { [who]: state.prefs.at[who] } as Prefs['at'] })
      one.toes = Math.abs(freeSpot(one, one.pet.X) - one.pet.X) * one.u > 12
    }
  }
}

function applySizes() {
  for (const crew of desksDown()) {
    const n = crew.who.length
    const height = (crew.tall = tallOf(crew.who))
    const u = unitOf(height)
    crew.x = rowMiddle(crew.x, n, u, area())
    crew.who.forEach((who, k) => {
      const one = actors.get(who)
      if (!one || one.held) return
      const to = crew.x + ROW[n]![k]! * u
      if (crew.joined) {
        // they share one floor: all at once, or it would come apart
        one.u = one.goal = u
        one.pet.X = to / u
        one.fit()
      } else {
        one.resize(height)
        one.walk(to)
      }
    })
  }
  for (const one of actors.values()) if (!crewOf(one.who)) one.resize(state.prefs.size[one.who])
  arrange()
}

function poke(one: Actor) {
  if (one.wall) {
    one.wall.ask = 45
    return
  }
  if (one.trip || !one.free) return
  hideCard()
  if (pals.poke(one)) return
  const now = performance.now()
  const atWork = crewOf(one.who) !== null
  const pick = atWork ? one.work : one.idle
  // now and then a click starts something without an end; the next click ends it
  let name = one.wished ?? (!atWork && !one.dreaming && Math.random() < 0.12 ? (one.endless() ?? pick(true)) : pick(true))
  if (name === one.pet.cur.n) name = pick(true)
  // GPT at work: now and then she shows which model is behind her
  const power = atWork && one.who === 'gpt' && Math.random() < 0.3 && state.cast.cues.find(cue => POWER.test(cue.act))
  if (power && one.painted(power.act)) name = power.act
  if (!name) return
  if (one.pet.acts[name].endless) one.dream(performance.now())
  one.busyUntil = now + 1500
  one.nextOwn = now + rnd(9000, 18000)
  void one.play(name, 2000)
}

// --------------------------------------------------------------------- the cards

type Kind = 'hover' | 'ask' | 'rest'
let bubble: { view: CardView; who: Girl; kind: Kind; id: string; spot: string | null; at: Rect | null } | null = null
/** The question that waits, and since when. */
let asked = { id: '', since: 0 }
/** Her menu is open: nothing else opens by itself. */
let menuOpen = false
let hover: { who: Girl; since: number } | null = null
/** Whom your hand pressed, dropped or threw last, until the pointer has left her. */
let touched: { who: Girl; t: number } | null = null
/** When the pointer last went anywhere. */
let wentAt = 0
function moved(x: number, y: number) {
  if (Math.abs(x - cursor.x) + Math.abs(y - cursor.y) > 2) wentAt = performance.now()
}
/** She has just been pressed or let go: what comes of it is to be seen first, and to be read about afterwards. */
function answering(one: Actor, now: number): boolean {
  if (touched?.who !== one.who) return false
  const done = one.resting || one.pet.cur.n === one.pet.duty
  return Boolean(one.pet.dz) || now - touched.t < 1100 || (!done && now - touched.t < 15_000)
}
/** The one on its way out: it leaves from where it was. */
const leaving = new Set<CardView>()

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
function rowsOf(who: Girl, now: number): Row[] {
  const usage = state.usage[who]
  if (!usage) return []
  const level = (name: string, one: Level | null): Row[] => (one ? [{ name, used: one.used, note: resetText(one.resets, now) }] : [])
  const context = ({ percent, tokens, window }: Context): Row => ({ name: 'Context', used: percent, note: tokens === null ? '' : `${tokensText(tokens)}${window ? ` of ${tokensText(window)}` : ''}` })
  return [...level('5 hours', usage.five), ...level('Week', usage.week), ...(usage.context ? [context(usage.context)] : [])]
}
/** "4 min", "2 h 7 min"; nothing for less than a minute. */
const lasting = (seconds: number) => { const min = Math.floor(seconds / 60), h = Math.floor(min / 60); return [h ? `${h} h` : '', min % 60 ? `${min % 60} min` : ''].filter(Boolean).join(' ') }
/** What the card over her head says at this moment. */
function cardOf(one: Actor, kind: Kind): Card {
  if (kind === 'ask') return { kind, name: 'Your turn', text: upper(state.cast.asks?.title ?? ''), detail: '', time: '', rows: [], none: '', words: [{ id: 'yes', name: state.cast.asks?.noAuto ? 'Yes' : 'Approve', main: true }, { id: 'no', name: state.cast.asks?.noAuto ? 'Not now' : 'Decline' }, { id: 'read', name: 'Read' }] }
  if (kind === 'rest') return { kind, name: `${state.tired} minutes`, text: 'Time for a short break', detail: '', time: '', rows: [], none: '', words: [{ id: 'ok', name: 'OK', main: true }] }
  const now = Date.now() / 1000
  const role = state.cast.roles[one.who]
  const since = role.act ? Math.max(0, now - role.since) : 0
  const rows = rowsOf(one.who, now)
  return {
    kind: 'info',
    name: NAME[one.who],
    text: upper(role.line || (one.pet.cur.n === 'naps' ? 'Asleep' : 'Nothing to do')),
    detail: role.detail !== role.line ? role.detail : '',
    time: lasting(since),
    rows,
    none: '',
    words: [],
  }
}
/** Long enough at the computer: whoever is there says so, and shows how it is done. */
const BREAKS: Record<Girl, string> = { claude: 'tea, done properly', gpt: 'time is with her', gemini: 'dances, trips, laughs it off' }

type Asked = NonNullable<DeskState['cast']['asks']>
/** `ask` is the question this card shows. Another one may have come meanwhile: that one gets a card of its own, not this answer. */
function pressCard(id: string, ask: Asked | null) {
  const now = state.cast.asks
  if ((id === 'yes' || id === 'no') && (!ask || now?.flow !== ask.flow || now.id !== ask.id)) return hideCard()
  if (id === 'yes' && ask) void desk.answer(ask.flow, ask.id, 'approve')
  if (id === 'no' && ask) void desk.answer(ask.flow, ask.id, 'decline')
  if (id === 'read') desk.open()
  if (id === 'ok') {
    desk.rested()
    hideCard()
  }
}
function hideCard() {
  if (!bubble) return
  const { view } = bubble
  bubble = null
  leaving.add(view)
  view.leave()
}
function showCard(one: Actor, kind: Kind, id: string) {
  // another question is another card: the old one's buttons are used up
  if (bubble && bubble.who === one.who && bubble.kind === kind && (kind === 'hover' || bubble.id === id)) {
    bubble.id = id
    bubble.view.change(cardOf(one, kind))
    return
  }
  hideCard()
  const ask = kind === 'ask' ? state.cast.asks : null
  const view = new CardView(one.who, cardOf(one, kind), word => pressCard(word, ask))
  view.node.classList.toggle('ask', kind !== 'hover')
  cards.append(view.node)
  bubble = { view, who: one.who, kind, id, spot: null, at: null }
  placeCard()
}
/** Moves the cards along with whoever they belong to; gives back when one wants its next picture. */
function tendMotion(now: number): number {
  let next = Infinity
  placeCard()
  for (const view of bubble ? [...leaving, bubble.view] : leaving) {
    if (!view.node.isConnected) leaving.delete(view)
    else next = Math.min(next, view.tick(now))
  }
  return next
}

const on = (one: Rect, p: { x: number; y: number }) => p.x >= one.x && p.x <= one.x + one.width && p.y >= one.y && p.y <= one.y + one.height
/** The room a figure takes: her hair and her skirt, not the last tip of a wing. */
function body(one: Actor): Rect {
  // (on tiptoe in a hug, or in the middle of a jump, her head is higher than when she stands)
  const { u, wall, rig: { B, F } } = one, y = Math.min(one.foot - 590 * u, B ? one.foot + (B.root(B.head0(...F.face))[1] - 300 - F.ground) * u : Infinity), height = one.foot - y
  return wall ? { x: wall.side < 0 ? 0 : W() - 235 * u, y, width: 235 * u, height } : { x: one.x - 255 * u, y, width: 510 * u, height }
}
function placeCard() {
  if (!bubble) return
  const one = actors.get(bubble.who)
  if (!one) return hideCard()
  const { view } = bubble
  const { w, h, gap } = view
  // the pointer is on its buttons: it stays there, whatever she does meanwhile
  if (bubble.kind !== 'hover' && bubble.at && on(bubble.at, cursor)) return
  const place = cardPlace({ w, h, gap }, figure(one), [...actors.values()].filter(mate => mate !== one && !mate.leap?.way).map(figure), area(), bubble.spot)
  const { at, side, scale } = place
  bubble.spot = place.key
  bubble.at = at
  const face = figure(one).face
  view.to(at.x, at.y, side, side ? (side > 0 ? 0 : w * scale) : Math.max(0, Math.min(w * scale, face.x + face.width / 2 - at.x)), scale)
}
/** Where her face is on the screen, and all of her, as her card has to know it. */
function figure(one: Actor): Figure {
  const { rig, u, wall } = one, F = rig.F, whole = body(one)
  const [x, y] = rig.B ? rig.B.root(rig.B.head0(...F.face)) : F.face
  const at = { x: one.x + (x - F.cx) * u, y: one.foot + (y - F.ground) * u }
  // (as wide as her hair at the sides may be touched; lying down or held aslant the box is only roughly right)
  const top = Math.min(at.y - 270 * u, whole.y + 40 * u)
  const box = wall ? whole : { x: one.x - 205 * u, y: top, width: 410 * u, height: Math.max(1, one.foot - top) }
  return { face: { x: at.x - 96 * u, y: at.y - 74 * u, width: 192 * u, height: 148 * u }, body: box }
}

function tendCards(now: number) {
  // while the app's own window is in use the question is asked there: once is enough
  const ask = papers.length ? null : state.cast.asks
  const asker = ask && !state.prefs.quiet && state.prefs.link ? (actors.get(ask.who) ?? [...actors.values()][0]) : undefined
  if (ask && asker?.ready) {
    const id = `${ask.flow}/${ask.id}`
    if (bubble?.kind === 'ask' && bubble.id === id && !asker.held && !asker.pet.air) return
    // she comes to a stand first: a question that walks along with her cannot be pressed
    if (asked.id !== id) asked = { id, since: now }
    // and in your hand or in the air it is out of the way for as long as that lasts
    if (asker.held || asker.pet.air || asker.pet.dz || ((asker.trip || asker.hopping) && now - asked.since < 4000)) {
      if (bubble) hideCard()
      return
    }
    showCard(asker, 'ask', id)
    return
  }
  const host = state.tired && !state.prefs.quiet ? [...actors.values()].find(one => one.ready && !one.wall && !crewOf(one.who)) ?? [...actors.values()].find(one => one.ready) : undefined
  if (host) {
    if (bubble?.kind !== 'rest' || bubble.id !== String(state.tired)) {
      showCard(host, 'rest', String(state.tired))
      if (!still.matches && !crewOf(host.who)) void host.play(BREAKS[host.who])
    }
    return
  }
  if (bubble && bubble.kind !== 'hover') hideCard()
  if (menuOpen) return
  const over = press || now - cursor.t > 60_000 ? null : under(cursor.x, cursor.y)
  // under a stroking hand she is not to be read
  const one = over && !over.held && !over.pet.air && !over.pet.patted ? over : null
  if (!one) {
    hover = null
    if (!press && touched && over?.who !== touched.who && now - touched.t > 1100) touched = null
    if (bubble) hideCard()
    return
  }
  if (hover?.who !== one.who) {
    hover = { who: one.who, since: now }
    desk.freshUsage(one.who)
  }
  // the card waits for a hand that rests, and until she has answered it
  if (!bubble && (one.pet.rubbed || answering(one, now))) hover.since = now
  if (bubble ? bubble.who === one.who || now - hover.since > 380 : now - hover.since > 380 && now - wentAt > 160) showCard(one, 'hover', one.who)
}

// ------------------------------------------------------------------ catching clicks

/** The app's own window under them, while it is the one in use. */
let papers: Papers = []
/** The companion bar, while it shows. */
let bar: Papers[number] | null = null
/** Over the app's window or its bar, whoever covers what the pointer goes to turns to a breath and lets it through. */
function makeWay() {
  const at = press ? undefined : [...papers, ...(bar ? [bar] : [])].find(([l, t, r, b]) => cursor.x > l - 8 && cursor.x < r + 8 && cursor.y > t - 8 && cursor.y < b + 8)
  const covers = (one: Actor) => {
    if (!at || one.held) return false
    const crew = crewOf(one.who)
    if (crew?.roof) return false
    const half = (crew ? 380 : 175) * one.u
    return one.x + half > at[0] && one.x - half < at[2] && one.foot - 660 * one.u < at[3] && (crew ? innerHeight : one.foot) > at[1]
  }
  for (const one of actors.values()) {
    const crew = crewOf(one.who)
    const give = crew ? crew.who.some(who => { const mate = actors.get(who); return mate !== undefined && covers(mate) }) : covers(one)
    one.canvas.classList.toggle('give', give)
    one.arm?.classList.toggle('give', give)
    one.shade.classList.toggle('give', give)
  }
}

let catching = false
function tendClicks() {
  makeWay()
  const over = Boolean(press) || (!state.prefs.through && Boolean(under(cursor.x, cursor.y))) || overAsk()
  if (over !== catching) desk.catchClicks((catching = over))
}
function overAsk() {
  if (!bubble || bubble.kind === 'hover') return false
  const box = bubble.view.node.getBoundingClientRect()
  return cursor.x >= box.left && cursor.x <= box.right && cursor.y >= box.top && cursor.y <= box.bottom
}

// ------------------------------------------------------------------------ the loop

let slow = 0
let palsAt = performance.now()
let frames = 0
let framesFrom = performance.now()
let spent = 0
function loop(now: number) {
  if (hiddenPage) return
  let next = now + 200
  try {
    next = step(now)
  } catch (error) {
    fail(error)
  }
  const ahead = next - performance.now()
  if (ahead > 14) setTimeout(() => requestAnimationFrame(loop), ahead - 9)
  else requestAnimationFrame(loop)
}
/** What has thrown once: she leaves it alone from then on. */
const broken = new Set<string>()
/** An act of hers has a fault. She alone goes back to resting, and the others never notice. */
function stumble(one: Actor, error: unknown) {
  const { pet } = one
  broken.add(`${one.who} ${pet.cur.n}`)
  fail(error, `${one.who}: ${pet.cur.n}`)
  // if resting is what fails, she tries again now and then and not in every picture
  one.due = performance.now() + (pet.cur.n === 'rest' ? 2000 : 0)
  pet.bits = []
  pet.fly = pet.brolly = pet.hop = null
  one.leap = null
  if (pet.cur.n === pet.duty) pet.duty = null
  try {
    pet.play('rest', { from: 0 })
  } catch {}
  pet.old = null
}
/** Who holds whom has a fault: they are on their own again, each from the height she is at. */
function scatter(error: unknown) {
  fail(error, 'friends')
  const at = [...actors.values()].map(one => [one, one.foot] as const)
  makePals()
  for (const [one, foot] of at) {
    if (!one.pet.pal) continue
    one.pet.pal = null
    one.pet.duty = null
    one.pet.H = Math.min(0, (foot - one.ground) / one.u)
    one.pet.air = one.held || one.pet.H < 0
    if (!one.held) one.pet.play(one.pet.air ? 'fall' : 'rest')
  }
}
function step(now: number): number {
  let next = now + 200
  // friends move as one: whoever is underneath first, all in the same picture
  const cast = [...actors.values()]
  const near = (one: Actor) => one.held || pals.mixed(one)
  if (cast.some(near)) {
    const late = cast.some(one => near(one) && now >= one.due - 1.5)
    if (late) for (const one of cast) if (near(one)) one.due = Math.min(one.due, now)
    cast.sort((a, b) => pals.under(a) - pals.under(b))
    if (late) try {
      pals.tick(Math.min(1.2, Math.max(0.01, (now - palsAt) / PIC)), [0, W()], cast)
    } catch (error) {
      scatter(error)
    }
    if (late) palsAt = now
  } else palsAt = now
  try {
    pals.sort(cast)
  } catch (error) {
    scatter(error)
  }
  for (const one of cast) if (one.ready) one.rank()
  for (const one of cast) if (one.ready) one.order()
  for (const one of cast) {
    if (now >= one.due - 1.5) {
      const t0 = performance.now()
      try {
        one.tick(now)
        if (one.pet.fly) pals.clash(one, cast)
        one.due = Math.max(one.due + 1000 / one.rate(), now)
      } catch (error) {
        one.due = now + 16
        stumble(one, error)
      }
      spent += performance.now() - t0
      frames++
    }
    next = Math.min(next, one.due)
  }
  if (now - slow > 90) {
    slow = now
    wallCheck(now)
    void direct().catch(fail)
    typist()
    for (const one of actors.values()) one.live(now)
    makeRoom(now)
    naps()
    visitsEnd(now)
    remember(now)
    tendCards(now)
  }
  return Math.min(next, tendMotion(now))
}
/** Told once each: the same fault sixty times a second helps nobody. */
const reported = new Set<string>()
function fail(error: unknown, where = '') {
  const text = `${where ? `${where}: ` : ''}${String((error as Error)?.stack ?? error)}`.slice(0, 900)
  if (reported.has(text) || reported.size > 50) return
  reported.add(text)
  desk.report({ error: text })
}

// --------------------------------------------------------------- who is out

let coming = false
async function crowd() {
  if (coming) return
  coming = true
  try {
    for (const one of [...actors.values()]) if (!state.prefs.out.includes(one.who)) {
      const crew = crewOf(one.who)
      if (crew) breakUp(crew)
      one.gone()
    }
    // all of them are cut out in the painter's thread, while the first already comes in
    const cuts = new Map(state.prefs.out.filter(who => !actors.has(who)).map(who => [who, back.cut(who, pictureOf(who))] as const))
    for (const cut of cuts.values()) cut.catch(() => {})
    for (const who of state.prefs.out) {
      if (actors.has(who)) continue
      let picture: unknown = null
      try {
        picture = await (cuts.get(who) ?? back.cut(who, pictureOf(who)))
      } catch {
        desk.report({ missing: who })
        setTimeout(() => void crowd(), 20_000)
        continue
      }
      if (!state.prefs.out.includes(who)) continue
      let one: Actor
      try {
        one = new Actor(who, picture)
      } catch (error) {
        desk.report({ stage: String(error).slice(0, 200) })
        return desk.again()
      }
      actors.set(who, one)
      askFor(one)
      for (const _ of limbs(one.rig)) await wait(8)
      await wait(30)
      requestAnimationFrame(() => one.canvas.classList.add('on'))
      void one.stage.warm(() => wait(8)).then(() => {
        one.ready = true
        arrange()
      })
    }
  } finally {
    coming = false
  }
}

/** Her picture: a copy the app was given, else from where it is published. */
async function pictureOf(who: Girl): Promise<unknown> {
  const own = await desk.picture(who)
  if (!own) return load(who)
  const bitmap = await createImageBitmap(new Blob([own]))
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.drawImage(bitmap, 0, 0)
  return { w: canvas.width, h: canvas.height, d: g.getImageData(0, 0, canvas.width, canvas.height).data }
}

/** Everything she can do, painted out of sight: falling and landing first, then the rest in turn. */
function askFor(one: Actor) {
  // (her small movements need no paint, but what goes on and on does)
  const names: string[] = one.pet.names().filter((name: string) => !/^(rest|hold|drag)/.test(name) && (!one.pet.acts[name].life || one.pet.acts[name].endless))
  const first = names.filter(name => /^(fall|land|lays a floor$|you say yes$)/.test(name))
  const work = names.filter(name => one.pet.acts[name].work)
  const other = names.filter(name => !first.includes(name) && !work.includes(name))
  const order = [...first]
  for (let i = 0; i < Math.max(work.length, other.length); i++) order.push(...(state.cast.on.length ? [work[i], other[i]] : [other[i], work[i]]).filter((name): name is string => Boolean(name)))
  back.ask(order.map(name => [one.who, name]))
}

function take(next: DeskState) {
  const before = state?.prefs
  state = next
  takeNews()
  if (before) {
    const p = next.prefs
    if (GIRLS.some(who => p.size[who] !== before.size[who]) || p.size.team !== before.size.team) applySizes()
    else if (p.keys !== before.keys) arrange()
    for (const who of GIRLS) {
      const one = actors.get(who)
      if (!one || one.held) continue
      // chosen in the menu: she begins it now
      if (p.idle[who] !== before.idle[who]) {
        one.nextOwn = 0
        if (one.dreaming) one.pet.play('rest', { from: 0 })
      }
      const wall = p.wall[who]
      if (wall && !one.wall) {
        const crew = crewOf(who)
        if (crew) breakUp(crew)
        one.trip = null
        one.intoWall(wall.side, wall.y * H())
      } else if (!wall && one.wall && before.wall[who]) {
        one.outOfWall()
        one.pet.H = 0
        one.walk(p.at[who].x * W())
      }
      if (before.stay && !p.stay && one.up) {
        one.pet.H = -one.up / one.u
        one.up = 0
        one.pet.air = true
        one.pet.top = 200
        one.pet.play('fall')
      }
    }
  }
  naps()
  void crowd()
}
async function start() {
  const [source, first] = await Promise.all([desk.engine(), desk.state()])
  ;(window as unknown as { GPU: number }).GPU = 1
  const script = document.createElement('script')
  script.src = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
  await new Promise((done, bad) => {
    script.onload = done
    script.onerror = () => bad(new Error('the engine did not load'))
    document.head.append(script)
  })
  back = new Backstage(source)
  makePals()
  setInterval(() => {
    const keep: Record<string, Set<string>> = {}
    for (const one of actors.values()) {
      const names = [one.pet.cur.n, one.pet.duty, one.pet.old?.n].filter(Boolean)
      const crew = crewOf(one.who)
      // where they work, and while a floor is laid also the place it opens onto, however long she takes
      const places = crew ? [...placesFor(crew.who), ...(laying ? placesFor(crew.who, 1) : [])] : []
      keep[one.who] = new Set([...names.flatMap(name => back.needs[one.who][name] ?? []), ...places])
    }
    back.tidy(keep)
  }, 1500)
  desk.on('desk-state', take as (payload: never) => void)
  desk.on('desk-cursor', ((at: { x: number; y: number }) => {
    if (!press) {
      moved(at.x, at.y)
      cursor = { ...at, t: performance.now() }
      felt()
    }
    if (state.prefs.keys) actors.get(state.prefs.keys)?.pet.board?.point(Math.min(1, Math.max(0, at.x / W())), Math.min(1, Math.max(0, at.y / H())))
    tendClicks()
  }) as (payload: never) => void)
  desk.on('desk-key', pressed as (payload: never) => void)
  desk.on('desk-roof', roofMoved as (payload: never) => void)
  desk.on('desk-together', together as (payload: never) => void)
  desk.on('desk-menu', ((on: boolean) => {
    menuOpen = on
    hover = null
    if (on && bubble?.kind === 'hover') hideCard()
  }) as (payload: never) => void)
  desk.on('desk-asleep', ((on: boolean) => {
    if (on === hiddenPage) return
    hiddenPage = on
    if (!on) {
      for (const one of actors.values()) one.last = one.due = performance.now()
      requestAnimationFrame(loop)
    }
  }) as (payload: never) => void)
  let width = W()
  addEventListener('resize', () => {
    for (const one of actors.values()) {
      one.pet.X *= W() / width
      if (one.trip) one.trip.to *= W() / width
      one.fit()
    }
    width = W()
    applySizes()
  })
  void fonts()
  state = first
  take(first)
  requestAnimationFrame(loop)
  ;(window as unknown as { DESK: unknown }).DESK = {
    actors,
    get crews() { return crews },
    get back() { return back },
    get queue() { return queue },
    get building() { return ledger },
    get laying() { return laying },
    get roof() { return roof },
    get papers() { return papers },
    get pals() { return pals },
    together,
    meet,
    get state() { return state },
    get bubble() { return bubble },
    count() {
      const now = performance.now()
      const out = { fps: Math.round((frames * 1000) / (now - framesFrom)), ms: +(spent / Math.max(1, frames)).toFixed(2) }
      frames = spent = 0
      framesFrom = now
      return out
    },
  }
}
// told as soon as the page shows, and only again when they change: heard from the first moment on
desk.on('desk-papers', ((all: Papers) => { papers = all; readAt = performance.now() }) as (payload: never) => void)
desk.on('desk-bar', ((at: Papers[number] | null) => {
  bar = at
  if (back && actors.size) arrange()
}) as (payload: never) => void)
desk.on('desk-walls', ((all: Side[]) => (walls = all)) as (payload: never) => void)
void start().catch(fail)
