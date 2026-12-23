// The figures on the desktop: one see-through page over the whole work area.
// It keeps who is out, where they stand and what they play; the engine draws
// each on her own canvas. What really happens comes in as a `cast` (core/cast);
// this page only acts it out. Lengths: drawing units inside the engine, screen
// pixels here; `u` is pixels per unit. Time in the engine: pictures, 1/20 s.

import { GIRLS, type Cue, type Floor, type Girl } from '../../../core/cast'
import { resetText, tokensText, type Context, type Level } from '../../../core/usage'
import { deskOf, isOn, MIDDLE, nearest, picturesOf, ROW, rowMiddle, unitOf, wallAt, type Block, type Desk, type Rect, type Side } from './stage'
import type { DeskPatch, DeskState, OnRoof, Papers, Prefs, Roof } from './share'

type Door = {
  engine(): Promise<string>
  picture(who: Girl): Promise<ArrayBuffer | null>
  state(): Promise<DeskState>
  catchClicks(on: boolean): void
  prefs(patch: DeskPatch): void
  menu(who: Girl): void
  open(): void
  answer(flow: string, gate: string, answer: 'approve' | 'decline'): Promise<unknown>
  rested(): void
  freshUsage(who: Girl): void
  report(what: Record<string, unknown>): void
  onRoof(how: OnRoof): void
  on(channel: string, fn: (payload: never) => void): void
}
declare const desk: Door

const NAME: Record<Girl, string> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini' }
/** What a click can bring while she has nothing to do; everything else she does by herself too. */
const NOT_HERS = /^(rest|hold|fall|land|drag|goes|walled|naps|keys)/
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
/** From her middle to the end of her hair or tail. */
const HALF = 222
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

/** Every name once, in a new order each round, never the same twice running, only what is painted already. */
function bag(names: string[], ok: (name: string) => boolean) {
  let left: string[] = []
  let last = ''
  return () => {
    for (let round = 0; round < 2; round++) {
      if (!left.length) {
        left = [...names].sort(() => Math.random() - 0.5)
        if (left[0] === last && left.length > 1) left.push(left.shift()!)
      }
      const i = left.findIndex(ok)
      if (i >= 0) return (last = left.splice(i, 1)[0]!)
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
  shade = document.createElement('div')
  u: number
  /** The size she is on her way to. */
  goal: number
  /** How far above the ground her own floor is (pixels). */
  up: number
  lift = 0
  idle: () => string | null
  work: () => string | null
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

  constructor(readonly who: Girl, picture: unknown) {
    this.shade.className = 'shade'
    room.append(this.shade, this.canvas)
    this.u = this.goal = unitOf(state.prefs.size[who])
    this.up = state.prefs.at[who].up
    // a soft edge just outside her: a pale figure must hold on a pale desktop
    ;(window as unknown as { RIM: number }).RIM = 1
    this.stage = new Stage(this.canvas)
    this.rig = new Live(who, picture, this.stage)
    this.pet = new Pet(this.rig)
    this.rig.G ??= new Glow(this.rig)
    this.pet.onfloor = () => laidOne(this)
    this.pet.X = (state.prefs.at[who].x * W()) / this.u
    const wall = state.prefs.wall[who]
    if (wall) this.intoWall(wall.side, wall.y * H())
    back.add(this.rig)
    const painted = (name: string) => back.ready[who].has(name)
    const names: string[] = this.pet.names()
    this.idle = bag(names.filter(name => !NOT_HERS.test(name) && !this.pet.acts[name].work), painted)
    this.work = bag(names.filter(name => (this.pet.acts[name].work && !BUILDS.test(name)) || AT_DESK[who].includes(name)), painted)
    this.fit()
  }

  get box() {
    return this.rig.box ?? FIELD
  }
  get x() {
    return this.pet.X * this.u
  }
  /** The ground she stands on, on the screen. */
  get ground() {
    const crew = crewOf(this.who)
    return crew?.roof && roof ? roof.y - roof.rise * sinkOf(crew) : H() - 3 - this.up
  }
  get foot() {
    return this.ground - this.lift + this.pet.H * this.u
  }
  get wall() {
    return this.pet.wall as { side: number; in: number; peek: number; y: number; ask: number } | null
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

  /** The canvas and everything behind it, made for this size. */
  fit() {
    const ratio = devicePixelRatio || 1
    const box = this.box
    this.sharp = this.u
    this.canvas.width = Math.max(2, Math.round(box.w * this.u * ratio))
    this.canvas.height = Math.max(2, Math.round(box.h * this.u * ratio))
    this.rig.size(this.u * ratio * SHARP)
  }

  resize(height: number, now = false) {
    this.goal = unitOf(height)
    if (now) this.setU(this.goal)
  }
  private setU(u: number) {
    const x = this.x
    this.u = u
    this.pet.X = x / u
  }

  intoWall(side: Side, foot: number) {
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
    return isOn(this.who, { x: this.x, y: this.foot }, this.u, { x, y }, P ? { x: P.x + (this.wall ? -this.wall.side * 120 : 0), y: P.y } : undefined)
  }

  // ---- what she plays

  painted(name: string): boolean {
    return Boolean(this.pet.acts[name]?.life) || back.ready[this.who].has(name)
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
  async play(name: string) {
    if ((await this.show(name)) && this.free && !this.wall) this.pet.play(name)
  }
  setDuty(name: string | null) {
    if (this.pet.duty === name) return
    this.pet.duty = name
    if (name) this.pet.play(name)
    else if (this.pet.cur.work || this.pet.acts[this.pet.cur.n].life) this.pet.play('rest', { from: 0 })
  }

  // ---- one step of time

  /** How many pictures a second this moment is worth: a hand on her, or work, is smooth; a nap is not looked at. */
  rate(): number {
    if (this.typing) return this.pet.board.busy ? 90 : 30
    if (this.held || this.pet.air || this.trip || this.u !== this.goal) return 90
    if (this.wall) return this.wall.in < 0.98 || this.wall.ask > 0 ? 60 : 20
    if (this.pet.cur.n === 'naps' && this.pet.cur.age > 60) return 20
    return this.resting && this.pet.since > 40 && this.pet.pl.u <= 0 ? 30 : 60
  }

  /** Gone from here, and down from above onto another place. */
  hop(x: () => number, u: number, k: number) {
    this.trip = null
    this.pet.trip = null
    this.hopping = true
    this.canvas.classList.add('away')
    setTimeout(() => {
      const { pet } = this
      this.hopping = false
      this.canvas.classList.toggle('away', Boolean(roof?.hidden && crewOf(this.who)?.roof))
      if (this.held || this.wall) return
      pet.pl.u = pet.up = pet.sink = 0
      this.u = this.goal = u
      pet.X = x() / u
      this.fit()
      if (still.matches) return
      pet.H = -(260 + 90 * k)
      pet.vH = pet.vX = 0
      pet.air = true
      pet.top = 0
      pet.play('fall')
    }, still.matches ? 0 : 170 + 70 * k)
  }
  hopping = false

  tick(now: number) {
    const dt = Math.min(1.2, Math.max(0.01, (now - this.last) / PIC))
    this.last = now
    const { pet, rig } = this
    if (this.u !== this.goal) {
      const next = Math.abs(this.goal - this.u) < 0.0015 ? this.goal : this.u + (this.goal - this.u) * (1 - Math.exp(-dt * 0.55))
      this.setU(next)
      if (next === this.goal) this.fit()
    }
    if (this.wall) this.beInWall(dt)
    else if (this.trip) this.go(dt)
    else this.drift(dt)
    this.pet.board?.step(dt)
    if (cursor.t && now - cursor.t < 2500 && this.free) {
      const q = this.toHer(cursor.x, cursor.y)
      const near = Math.hypot(q[0] - MIDDLE[this.who], q[1] - 300) < 1100
      pet.look = near && !pet.raw?.see ? q : null
    } else pet.look = null
    const edge = 205
    const crew = crewOf(this.who)
    if (crew?.roof && !pet.air && pet.up > 0) pet.up = 1
    pet.update(dt, this.wall || crew ? undefined : { left: edge, right: W() / this.u - edge })
    // the building pushes her up as it rises out of the ground
    const n = crew?.joined ? crew.who.length : 1
    const on = n > 1 ? (actors.get(baseOf(crew!.who))?.pet.up ?? pet.up) : pet.up
    const place = CREW[n]!
    // (on the roof in the window she stands on its edge already: the floors under her are its own)
    this.lift = this.held || pet.air || this.wall ? 0 : ((crew?.roof ? 0 : FLOOR.h * place.K * ease(on)) + (n > 1 ? place.rise[crew!.who.indexOf(this.who)]! : 0)) * this.u
    pet.draw()
    this.put()
    if (crew?.roof && this.who === baseOf(crew.who)) tellRoof(crew)
  }

  private put() {
    const { pet, rig, stage } = this
    const box = this.box
    const gl = stage.gl
    const ratio = devicePixelRatio || 1
    if (this.canvas.width !== Math.max(2, Math.round(box.w * this.sharp * ratio)) || this.canvas.height !== Math.max(2, Math.round(box.h * this.sharp * ratio))) this.fit()
    stage.on(null)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    stage.pass('screen', (g: any, a: any) => {
      g.uniform1i(a.T, stage.bind(0, rig.main.t))
      g.uniform2f(a.W, box.w, box.h)
    }, { V: [2, 2, -1, -1], over: false })
    const snap = (v: number) => Math.round(v * ratio) / ratio
    const F = rig.F
    const k = (box.w * this.u) / (this.canvas.width)
    this.canvas.style.transform = `translate(${snap(this.x + (box.x0 - F.cx) * this.u)}px,${snap(this.foot + (box.y0 - F.ground) * this.u)}px) scale(${k})`
    const P = pet.P
    const high = Math.max(0, -(pet.H + P.y))
    const shade = this.wall ? 0 : Math.max(0, (P.shade ?? 1) * (0.95 - 0.6 * Math.min(1, high / 700)) * (1 - pet.up))
    const w = 380 * this.u
    this.shade.style.width = `${w}px`
    this.shade.style.height = `${46 * this.u}px`
    this.shade.style.transform = `translate(${this.x + P.x * 0.9 * this.u - w / 2}px,${this.ground - 25 * this.u}px) scale(${1 - 0.45 * Math.min(1, high / 700)})`
    this.shade.style.opacity = String(shade)
    const crew = crewOf(this.who)
    // whoever only stands near a working place stands before its backdrop, not behind it
    const depth = this.held || pet.air ? 6 : !crew ? 5 : crew.joined && this.who === baseOf(crew.who) ? 3 : 4
    if (depth !== this.depth) this.canvas.style.zIndex = this.shade.style.zIndex = String((this.depth = depth))
  }

  /** Off to somewhere: speeds up, slows down, and stops on the spot. */
  private go(dt: number) {
    const pet = this.pet
    const T = pet.trip
    if (!T || !this.trip) return
    const to = this.trip.to / this.u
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
      pet.play('rest', { from: 0 })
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
  private drift(dt: number) {
    const pet = this.pet
    if (!pet.air || pet.held) {
      this.aim = null
      return
    }
    const floats = this.who === 'gpt'
    const h = -pet.H
    if (crewOf(this.who)?.roof) return void (pet.vX = 0)
    const T = Math.max(0.7, floats ? h / 17 : (-pet.vH + Math.sqrt(Math.max(0, pet.vH * pet.vH + 2 * GRAV * h))) / GRAV)
    let x = pet.X + pet.vX * (floats ? Math.min(T, 5) : T)
    const right = W() / this.u - 215
    if (x > right) x = right - (x - right) * 0.35
    if (x < 215) x = 215 + (215 - x) * 0.35
    const goal = freeSpot(this, x)
    const need = (goal - pet.X) / T
    if (Math.abs(goal - x) > 4 || this.aim !== null) {
      this.aim = goal
      pet.vX += (Math.max(-110, Math.min(110, need)) - pet.vX) * (1 - Math.exp(-dt * 1.4))
    }
  }

  /** By herself, now and then. */
  live(now: number) {
    if (!this.resting || !this.free || this.trip || this.wall || crewOf(this.who) || state.prefs.quiet) {
      this.nextOwn = Math.max(this.nextOwn, now + rnd(2500, 6000))
      return
    }
    if (still.matches || now < this.nextOwn || [...actors.values()].filter(one => !one.resting).length > 1) return
    this.nextOwn = now + rnd(9000, 26000)
    const name = this.idle()
    if (name) void this.play(name)
  }

  gone() {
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

/** Where she can stand without standing on somebody or in front of a desk (in her own units). */
function freeSpot(me: Actor, x: number): number {
  const others = [...actors.values()].filter(one => one !== me && !one.held && !one.wall && !crewOf(one.who)).map(one => ({ x: one.trip ? one.trip.to : one.x, half: widthOf(one) * one.u }))
  return nearest(x * me.u, widthOf(me) * me.u, [...others, ...taken()], area()) / me.u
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
let laying: { floor: Floor; until: number; crews: Crew[] } | null = null
let turn = 0
/** Where the owner last put one of them down: a team gathers there. */
let dropped = { x: 0, t: -1e9 }

const crewOf = (who: Girl) => crews.find(one => one.who.includes(who)) ?? null
const same = (a: readonly Girl[], b: readonly Girl[]) => a.length === b.length && a.every((one, i) => one === b[i])
/** The one whose canvas draws what they share: the middle one of three, else the first. */
const baseOf = (who: readonly Girl[]) => who[who.length > 2 ? 1 : 0]!
const makersOf = (who: string): Girl[] => GIRLS.filter(girl => who.split('+').includes(girl))
const membersOf = (crew: Crew) => crew.who.map(who => actors.get(who)).filter((one): one is Actor => Boolean(one))
/** The building as this crew sees it: each at a desk of her own sees her share of a floor as hers. */
const buildingFor = (who: readonly Girl[]): Desk =>
  deskOf(ledger.map(maker => ({ who: !state.prefs.together && who.length === 1 && maker !== 'you' && makersOf(maker).includes(who[0]!) ? who[0]! : maker })))
const placesFor = (who: readonly Girl[]) => who.map(girl => PLACES[girl]![buildingFor(who).site % 4]!)
const quietly = (one: Actor) => one.pet.pl.u <= 0 && one.pet.up <= 0
/** In the middle of something that ends by itself. */
const engaged = (one: Actor) => one.pet.cur.n !== 'rest' && one.pet.cur.n !== one.pet.duty && !one.pet.cur.hold

// ---- on the building in the app's window

let roof: Roof | null = null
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
  if (!crew?.roof || !roof || one.who !== baseOf(crew.who)) return
  laidThere = 1
  roof = { ...roof, y: roof.y - roof.rise }
}
let aside = 0
function roofMoved(next: Roof | null) {
  const before = roof
  roof = next
  if (!next || !before) roofLeft = false
  for (const crew of crews) if (crew.roof && next) {
    const u = next.scale / CREW[crew.who.length]!.K
    crew.x = next.x
    crew.who.forEach((who, k) => {
      const one = actors.get(who)
      if (!one || one.held || one.hopping) return
      const other = Math.abs(one.u - u) > 1e-4
      one.u = one.goal = u
      one.pet.X = (next.x + ROW[crew.who.length]![k]! * u) / u
      if (other) one.fit()
      one.canvas.classList.toggle('away', next.hidden)
    })
  }
  // the building went somewhere else: whoever stands in front of it now steps aside once it rests
  clearTimeout(aside)
  aside = window.setTimeout(arrange, 700)
}
const wantsRoof = (want: Girl[][]) => roof !== null && !roofLeft && want.length === 1 && roof.flow === shownFlow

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
    for (const crew of crews) crew.places = ''
    return
  }
  const now = Date.now() / 1000
  for (const floor of cast.floors) if (!laid.has(floor.id)) {
    laid.add(floor.id)
    queue.push({ t: floor.t, floor })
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
/** Backgrounds, furniture and floor pictures for the desk they are about to use. */
async function prepare(who: Girl[]): Promise<void> {
  const base = baseOf(who)
  const places = placesFor(who)
  const building = buildingFor(who)
  const makers = [who.join('+'), 'you'].map(one => [one, (building.n[one] ?? 0) % picturesOf(one)] as [string, number])
  const need = [...building.tower.slice(-2).map(one => [one.who, one.i] as [string, number]), ...makers]
  const fresh = places.filter(place => !back.open[base + place])
  const floors = need.filter(([w, i]) => !painted.has(`${base} ${w} ${i}`))
  if (fresh.length || floors.length) {
    await new Promise<void>(done => back.ahead(base, fresh, floors, () => done()))
    for (const [w, i] of floors) painted.add(`${base} ${w} ${i}`)
  }
  await back.fetch(base, places)
}

/** The desk is packed up: everybody her own size again. */
function breakUp(crew: Crew) {
  crews = crews.filter(one => one !== crew)
  for (const one of membersOf(crew)) {
    one.pet.duty = null
    if (crew.joined) {
      one.pet.join(null)
      one.fit()
    }
    if (crew.roof && !one.held) one.hop(() => placeFor(state.prefs.at[one.who].x * W(), widthOf(one) * one.goal, taken()), unitOf(state.prefs.size[one.who]), crew.who.indexOf(one.who))
    else one.resize(state.prefs.size[one.who])
  }
  if (crew.roof) tellRoof(null)
}

/** A new desk: everybody walks to her place at it. */
function gather(who: Girl[]) {
  const list = who.map(one => actors.get(one)!)
  const crew: Crew = { who, x: 0, joined: false, places: '', over: 0, enjoy: 0, roof: wantsRoof([who]) }
  if (crew.roof) {
    const u = roof!.scale / CREW[who.length]!.K
    crew.x = roof!.x
    crews.push(crew)
    who.forEach((one, k) => actors.get(one)!.hop(() => (roof?.x ?? crew.x) + ROW[who.length]![k]! * u, u, k))
    tellRoof(crew)
    arrange()
    void prepare(who)
    return
  }
  const height = who.length > 1 ? state.prefs.size.team : state.prefs.size[who[0]!]
  const u = unitOf(height)
  const middle = who.length > 1 ? list.reduce((sum, one) => sum + one.x, 0) / list.length : state.prefs.at[who[0]!].x * W()
  crew.x = placeFor(rowMiddle(performance.now() - dropped.t < 6000 ? dropped.x : middle, who.length, u, area()), halfOf(who.length, u), taken())
  crews.push(crew)
  who.forEach((one, k) => {
    const actor = actors.get(one)!
    actor.resize(height)
    actor.walk(crew.x + ROW[who.length]![k]! * u)
  })
  arrange()
  void prepare(who)
}
const halfOf = (n: number, u: number) => (ROW[n]!.at(-1)! + 262) * u
const blockOf = (crew: Crew) => ({ x: crew.x, half: halfOf(crew.who.length, unitOf(crew.who.length > 1 ? state.prefs.size.team : state.prefs.size[crew.who[0]!])) })
const placeFor = (x: number, half: number, blocks: Block[]) => nearest(x, half, blocks, area())
/** What nobody without work stands in front of: the desks down here, and the building in the app's window when a team is up on it. */
const taken = (): Block[] => {
  const blocks = desksDown().map(blockOf)
  if (roof && !roof.hidden && crews.some(crew => crew.roof)) blocks.push({ x: roof.x, half: 372 * roof.scale })
  return blocks
}

/** Everyone without work stands where the owner put her, or as near as the desks and the others allow. */
function arrange() {
  const blocks = taken()
  for (const one of actors.values()) if (!one.free && !one.wall && !crewOf(one.who)) blocks.push({ x: one.x, half: widthOf(one) * one.goal })
  const idle = [...actors.values()].filter(one => !one.wall && one.free && !crewOf(one.who) && !settle.has(one.who)).sort((a, b) => state.prefs.at[a.who].x - state.prefs.at[b.who].x)
  for (const one of idle) {
    const half = widthOf(one) * one.goal
    const x = placeFor(state.prefs.at[one.who].x * W(), half, blocks)
    blocks.push({ x, half })
    if (Math.abs(x - (one.trip ? one.trip.to : one.x)) > 3) one.walk(x)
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
    ledger.push(floor.who)
    laidThere = 0
    for (const crew of crews) {
      if (!crew.joined) for (const one of membersOf(crew)) one.pet.desk = buildingFor(crew.who)
      else {
        const desk = buildingFor(crew.who)
        for (const one of membersOf(crew)) one.pet.desk = desk
      }
      crew.places = ''
      if (laying.crews.includes(crew)) crew.enjoy = now + 5200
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
      if (crew.roof !== wantsRoof(want) && membersOf(crew).every(one => one.free)) {
        breakUp(crew)
        changed = true
      }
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
    for (const one of old) one.setDuty(null)
    // (on the roof the floors are the window's: only the place around her folds away)
    if (!old.every(crew.roof ? one => one.pet.pl.u <= 0 : quietly)) continue
    breakUp(crew)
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
    if (crew.over || list.some(one => !one.free || one.trip || one.wall)) continue
    if (crew.who.length > 1 && !crew.joined) {
      await prepare(crew.who)
      if (!crews.includes(crew) || list.some(one => !one.free || one.trip)) return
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
      if (!crews.includes(crew)) return
      crew.places = places
      if (!crew.joined) for (const one of list) one.pet.desk = buildingFor(crew.who)
    }
  }
  const settled = (crew: Crew) => !crew.over && crew.places !== '' && (crew.who.length === 1 || crew.joined) && membersOf(crew).every(one => one.free && !one.trip)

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
    if (!list.length || !(await Promise.all(list.map(one => one.show(act)))).every(Boolean)) {
      // nobody is there to lay it, or it is not painted yet: it is simply there
      ledger.push(floor.who)
      for (const crew of crews) crew.places = ''
      return
    }
    laying = { floor, until: performance.now() + 20_000, crews: theirs }
    for (const one of list) one.pet.play(act)
    return
  }

  // ---- a moment: a note arrives, something failed, a step is done
  if (item?.cue) {
    const one = actors.get(item.cue.who)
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

function naps() {
  const sleepy = state.idle > 600
  for (const one of actors.values()) {
    if (one.wall || one.trip || !one.free || crewOf(one.who)) continue
    const asleep = one.pet.cur.n === 'naps'
    if (sleepy && !asleep && (one.resting || one.typing)) {
      one.pet.duty = null
      one.pet.play('naps')
    } else if (!sleepy && asleep) void hello(one)
  }
}

/** The keyboard: the one who types keeps it in front of her whenever nothing else is going on. */
function typist() {
  for (const one of actors.values()) {
    const hers = one.who === state.prefs.keys
    if (!hers && !one.pet.board) continue
    const can = hers && one.free && !one.wall && !one.trip && !crewOf(one.who)
    if (can && !one.pet.board) one.pet.board = new Board(one.who)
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

function under(x: number, y: number): Actor | null {
  return [...actors.values()].filter(one => !one.hopping && !one.canvas.classList.contains('away') && !one.canvas.classList.contains('give') && one.has(x, y)).sort((a, b) => b.depth - a.depth)[0] ?? null
}

let press: { one: Actor; id: number; from: [number, number]; at: [number, number]; grip: [number, number]; timer: number; stuck: Side | null; since: number } | null = null

function grab() {
  if (!press || press.one.held) return
  const { one, from } = press
  if (one.wall) one.pet.wall = null
  one.trip = null
  one.pet.trip = null
  one.held = true
  press.grip = one.toHer(...from)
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
    for (const mate of membersOf(crew)) if (mate !== one && mate.pet.H < 0) {
      mate.pet.air = true
      mate.pet.top = 0
      mate.pet.play('fall')
    }
  }
  one.pet.grab(press.grip[0], press.grip[1])
  pull()
  document.documentElement.style.cursor = 'grabbing'
  hideCard()
}

function pull() {
  if (!press) return
  const { one, at, grip } = press
  const F = one.rig.F
  one.pet.drag(at[0] / one.u - (grip[0] - F.cx), Math.min(0, (at[1] - one.ground) / one.u - (grip[1] - F.ground)))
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
    one.intoWall(side, one.foot)
  }
}

addEventListener('pointerdown', event => {
  if ((event.target as Element).closest?.('.ask')) return
  const one = under(event.clientX, event.clientY)
  if (!one || event.button !== 0) return
  event.preventDefault()
  const from: [number, number] = [event.clientX, event.clientY]
  press = { one, id: event.pointerId, from, at: from, grip: [0, 0], timer: window.setTimeout(grab, 210), stuck: null, since: performance.now() }
  document.documentElement.setPointerCapture(event.pointerId)
})
addEventListener('pointermove', event => {
  cursor = { x: event.clientX, y: event.clientY, t: performance.now() }
  if (!press || press.id !== event.pointerId) return
  if (event.pointerType === 'mouse' && !(event.buttons & 1)) return letGo(event)
  press.at = [event.clientX, event.clientY]
  if (!press.one.held && Math.hypot(press.at[0] - press.from[0], press.at[1] - press.from[1]) > 6) grab()
  if (press.one.held && !press.stuck) pull()
})
function letGo(event: PointerEvent) {
  if (!press || press.id !== event.pointerId) return
  clearTimeout(press.timer)
  const { one, stuck } = press
  press = null
  document.documentElement.style.cursor = ''
  if (!one.held) {
    if (event.type === 'pointerup') poke(one)
    return
  }
  one.held = false
  if (stuck) {
    desk.prefs({ wall: { [one.who]: { side: stuck, y: one.wall!.y / H() } } as Prefs['wall'] })
    return
  }
  if (state.prefs.wall[one.who]) desk.prefs({ wall: { [one.who]: null } as Prefs['wall'] })
  if (state.prefs.stay) {
    // she keeps the height she was let go at
    const up = Math.max(0, H() - 3 - one.foot)
    one.up = up < 14 ? 0 : up
    one.pet.H = 0
  } else if (one.up) {
    one.pet.H -= one.up / one.u
    one.up = 0
  }
  one.pet.release()
  settle.set(one.who, performance.now() + 1500)
}
addEventListener('pointerup', letGo)
addEventListener('pointercancel', letGo)
addEventListener('contextmenu', event => {
  event.preventDefault()
  const one = under(event.clientX, event.clientY)
  if (one) {
    hideCard()
    desk.menu(one.who)
  }
})
let wheelSave = 0
addEventListener('wheel', event => {
  const one = under(event.clientX, event.clientY)
  if (!one || one.held) return
  const crew = crewOf(one.who)
  const key: Girl | 'team' = crew && (crew.roof || crew.who.length > 1) ? 'team' : one.who
  const size = Math.round(Math.min(480, Math.max(72, state.prefs.size[key] * Math.exp(-event.deltaY * 0.0009))))
  if (size === state.prefs.size[key]) return
  state.prefs.size[key] = size
  applySizes()
  clearTimeout(wheelSave)
  wheelSave = window.setTimeout(() => desk.prefs({ size: { [key]: size } as Prefs['size'] }), 400)
}, { passive: true })

/** Where she came to rest is where she lives from now on. */
const settle = new Map<Girl, number>()
function remember(now: number) {
  for (const [who, at] of settle) {
    const one = actors.get(who)
    if (!one) settle.delete(who)
    else if (now > at && one.free) {
      settle.delete(who)
      if (one.wall) continue
      dropped = { x: one.x, t: now }
      state.prefs.at[who] = { x: one.x / W(), up: one.up }
      desk.prefs({ at: { [who]: state.prefs.at[who] } as Prefs['at'] })
    }
  }
}

function applySizes() {
  for (const crew of desksDown()) {
    const n = crew.who.length
    const height = n > 1 ? state.prefs.size.team : state.prefs.size[crew.who[0]!]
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
  const now = performance.now()
  const atWork = crewOf(one.who) !== null
  const pick = atWork ? one.work : one.idle
  let name = pick()
  if (name === one.pet.cur.n) name = pick()
  if (!name) return
  one.busyUntil = now + 1500
  one.nextOwn = now + rnd(9000, 18000)
  void one.play(name)
}

// --------------------------------------------------------------------- the cards

let bubble: { node: HTMLElement; who: Girl; kind: 'hover' | 'ask' | 'rest'; id: string } | null = null
let hover: { who: Girl; since: number } | null = null

const make = (tag: string, cls = '', text = '') => {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text) node.textContent = text
  return node
}

function meter(name: string, level: Level | null, now: number, note?: string): Node[] {
  if (!level) return []
  const bar = make('div', `bar${level.used >= 85 ? ' high' : ''}`)
  const fill = make('i')
  fill.style.width = `${Math.max(level.used > 0 ? 3 : 0, level.used)}%`
  bar.append(fill)
  return [make('b', '', name), bar, make('span', '', [`${Math.round(level.used)}%`, note ?? resetText(level.resets, now)].filter(Boolean).join(' · '))]
}

/** How full her head is; only the count where nobody says how much fits. */
function headroom(context: Context | null): Node[] {
  if (!context) return []
  const count = context.tokens === null ? '' : `${tokensText(context.tokens)}${context.window ? ` of ${tokensText(context.window)}` : ''}`
  if (context.percent !== null) return meter('Context', { used: context.percent, resets: null }, 0, count)
  return [make('b', '', 'Context'), make('i'), make('span', '', count)]
}

function infoCard(one: Actor): HTMLElement {
  const who = one.who
  const now = Date.now() / 1000
  const role = state.cast.roles[who]
  const card = make('div', `card info ${who}`)
  card.append(make('h1', '', NAME[who]))
  const doing = role.line || (one.pet.cur.n === 'naps' ? 'Asleep' : 'Nothing to do')
  const since = role.act ? Math.max(0, now - role.since) : 0
  card.append(make('p', '', doing.charAt(0).toUpperCase() + doing.slice(1) + (since >= 60 ? ` · ${Math.floor(since / 60)} min` : '')))
  if (role.detail && role.detail !== role.line) card.append(make('p', 'detail', role.detail))
  const usage = state.usage[who]
  const rows = usage
    ? [
        ...meter('5 hours', usage.five, now),
        ...meter('Week', usage.week, now),
        ...headroom(usage.context),
      ]
    : []
  if (rows.length) {
    const box = make('div', 'meters')
    box.append(...rows)
    card.append(box)
  } else card.append(make('p', 'detail', 'No usage reading yet'))
  return card
}

function askCard(one: Actor): HTMLElement {
  const ask = state.cast.asks!
  const card = make('div', `card ask ${one.who}`)
  card.append(make('h1', '', 'Your turn'))
  card.append(make('p', '', ask.title.charAt(0).toUpperCase() + ask.title.slice(1)))
  const row = make('div', 'row')
  const button = (label: string, cls: string, act: () => void) => {
    const node = make('button', cls, label) as HTMLButtonElement
    node.addEventListener('click', act)
    row.append(node)
  }
  const answer = (kind: 'approve' | 'decline') => {
    for (const node of row.querySelectorAll('button')) node.disabled = true
    void desk.answer(ask.flow, ask.id, kind)
  }
  button('Yes', 'yes', () => answer('approve'))
  button('Not now', '', () => answer('decline'))
  button('Read', '', () => desk.open())
  card.append(row)
  return card
}

/** Long enough at the computer: whoever is there says so, and shows how it is done. */
const BREAKS: Record<Girl, string> = { claude: 'tea, done properly', gpt: 'time is with her', gemini: 'dances, trips, laughs it off' }
function restCard(one: Actor): HTMLElement {
  const card = make('div', `card ask ${one.who}`)
  card.append(make('h1', '', `${state.tired} minutes`), make('p', '', 'Time for a short break'))
  const row = make('div', 'row')
  const button = make('button', 'yes', 'OK')
  button.addEventListener('click', () => {
    desk.rested()
    hideCard()
  })
  row.append(button)
  card.append(row)
  return card
}

function hideCard() {
  if (!bubble) return
  const { node } = bubble
  bubble = null
  node.classList.remove('on')
  setTimeout(() => node.remove(), 200)
}
function showCard(one: Actor, kind: 'hover' | 'ask' | 'rest', id: string) {
  const old = bubble
  const node = kind === 'ask' ? askCard(one) : kind === 'rest' ? restCard(one) : infoCard(one)
  if (old && old.who === one.who && old.kind === kind) {
    node.classList.add('on')
    old.node.replaceWith(node)
  } else {
    hideCard()
    cards.append(node)
    requestAnimationFrame(() => node.classList.add('on'))
  }
  bubble = { node, who: one.who, kind, id }
  placeCard()
}

function placeCard() {
  if (!bubble) return
  const one = actors.get(bubble.who)
  if (!one) return hideCard()
  const { node } = bubble
  const w = node.offsetWidth
  const h = node.offsetHeight
  const wall = one.wall
  const head = 610 * one.u
  let x: number
  let y: number
  node.classList.toggle('side', Boolean(wall))
  if (wall) {
    const out = 235 * one.u
    x = wall.side < 0 ? out + 8 : W() - out - 8 - w
    y = one.foot - 420 * one.u - h / 2
  } else {
    x = one.x - w / 2
    y = one.foot - head - h - 12
  }
  const cx = Math.min(W() - w - 8, Math.max(8, x))
  const above = y >= 8 || Boolean(wall)
  // no room above her: beside her
  if (!above) {
    const right = one.x + 200 * one.u + 12
    x = right + w < W() - 8 ? right : one.x - 200 * one.u - 12 - w
    y = Math.max(8, one.foot - 480 * one.u)
    node.classList.add('side')
    node.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`
    return
  }
  node.style.setProperty('--tail', `${Math.min(w - 22, Math.max(22, one.x - cx))}px`)
  node.style.transform = `translate(${Math.round(cx)}px,${Math.round(Math.min(H() - h - 8, Math.max(8, y)))}px)`
}

function tendCards(now: number) {
  const ask = state.cast.asks
  const asker = ask && !state.prefs.quiet && state.prefs.link ? (actors.get('claude') ?? [...actors.values()][0]) : undefined
  if (ask && asker?.ready) {
    const id = `${ask.flow}/${ask.id}`
    if (bubble?.kind !== 'ask' || bubble.id !== id) showCard(asker, 'ask', id)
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
  const over = press || now - cursor.t > 60_000 ? null : under(cursor.x, cursor.y)
  const one = over && !over.held && !over.pet.air ? over : null
  if (!one) {
    hover = null
    if (bubble) hideCard()
    return
  }
  if (hover?.who !== one.who) {
    hover = { who: one.who, since: now }
    desk.freshUsage(one.who)
  }
  if (now - hover.since > 380 && (bubble?.who !== one.who || bubble.kind !== 'hover')) showCard(one, 'hover', one.who)
}

// ------------------------------------------------------------------ catching clicks

/** The app's own window under them, while it is the one in use. */
let papers: Papers = []
/** Over the app's window, whoever covers what the pointer goes to turns to a breath and lets it through. */
function makeWay() {
  const at = press ? undefined : papers.find(([l, t, r, b]) => cursor.x > l - 8 && cursor.x < r + 8 && cursor.y > t - 8 && cursor.y < b + 8)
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
  const box = bubble.node.getBoundingClientRect()
  return cursor.x >= box.left && cursor.x <= box.right && cursor.y >= box.top && cursor.y <= box.bottom
}

// ------------------------------------------------------------------------ the loop

let slow = 0
let frames = 0
let framesFrom = performance.now()
let spent = 0
function loop(now: number) {
  if (hiddenPage) return
  let next = now + 200
  for (const one of actors.values()) {
    if (now >= one.due - 1.5) {
      const t0 = performance.now()
      one.tick(now)
      spent += performance.now() - t0
      frames++
      one.due = Math.max(one.due + 1000 / one.rate(), now)
    }
    next = Math.min(next, one.due)
  }
  if (now - slow > 90) {
    slow = now
    wallCheck(now)
    void direct().catch(fail)
    typist()
    for (const one of actors.values()) one.live(now)
    naps()
    remember(now)
    tendCards(now)
  }
  placeCard()
  const ahead = next - performance.now()
  if (ahead > 14) setTimeout(() => requestAnimationFrame(loop), ahead - 9)
  else requestAnimationFrame(loop)
}
const fail = (error: unknown) => desk.report({ error: String((error as Error)?.stack ?? error).slice(0, 900) })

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
    for (const who of state.prefs.out) {
      if (actors.has(who)) continue
      let picture: unknown = null
      try {
        picture = await pictureOf(who)
      } catch {
        desk.report({ missing: who })
        setTimeout(() => void crowd(), 20_000)
        continue
      }
      if (!state.prefs.out.includes(who)) continue
      const one = new Actor(who, picture)
      actors.set(who, one)
      askFor(one)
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
  const names: string[] = one.pet.names().filter((name: string) => !/^(rest|hold|drag)/.test(name) && !one.pet.acts[name].life)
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
  setInterval(() => {
    const keep: Record<string, Set<string>> = {}
    for (const one of actors.values()) {
      const names = [one.pet.cur.n, one.pet.duty, one.pet.old?.n].filter(Boolean)
      keep[one.who] = new Set([...names.flatMap(name => back.needs[one.who][name] ?? []), ...(crewOf(one.who) ? placesFor(crewOf(one.who)!.who) : [])])
    }
    back.tidy(keep)
  }, 1500)
  desk.on('desk-state', take as (payload: never) => void)
  desk.on('desk-cursor', ((at: { x: number; y: number }) => {
    if (!press) cursor = { ...at, t: performance.now() }
    if (state.prefs.keys) actors.get(state.prefs.keys)?.pet.board?.point(Math.min(1, Math.max(0, at.x / W())), Math.min(1, Math.max(0, at.y / H())))
    tendClicks()
  }) as (payload: never) => void)
  desk.on('desk-key', pressed as (payload: never) => void)
  desk.on('desk-roof', roofMoved as (payload: never) => void)
  desk.on('desk-papers', ((all: Papers) => (papers = all)) as (payload: never) => void)
  desk.on('desk-walls', ((all: Side[]) => (walls = all)) as (payload: never) => void)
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
void start().catch(fail)
