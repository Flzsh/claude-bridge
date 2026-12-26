// The place itself: a painted sky, the building of the workflow on screen with a tag on every
// floor, or a street of buildings. It moves only when something changed, or while the camera does.
import { isDark, skyAt, type Sky } from '../../../../core/sky'
import { cellWidth } from '../flow/term'
import { dots, esc, floorPictures, make, makers, put, setAttr } from './bits'
import { calm, EASE, glide } from './motion'
import { arriving, filled } from './strokes'

/** One floor of the building: `steps` are what it was made of. */
export type FloorView = { id: string; who: string; title: string; note: string; steps: string[]; /** Only planned yet: the picture it is drawn after. */ plan?: string; /** Everybody in it, by name; else its makers. */ by?: string; /** Somebody's part of it failed. */ hurt?: boolean }
export type SiteView = { who: string; title: string; note: string; steps: string[]; part: number; state: 'work' | 'asks' | 'told' | 'failed'; /** Somebody's part of it failed. */ hurt?: boolean } | null
/** `coming`: the steps still to come, drawn over what stands. `grew`: it is the planned one, begun just now. */
export type Building = { key: string; name: string; floors: FloorView[]; site: SiteView; over: boolean; coming: FloorView[]; grew?: boolean }
/** A building in a street, with its plate. `lot`: a piece of ground nobody has built on. */
export type Plot = { id: string; name: string; note: string; makers: string[]; mark?: 'used' | 'new' | 'open' | 'lot'; figure?: string; /** Its floors' own pictures; else they come round in turn. */ rooms?: string[] }

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const FLOOR = { w: 720, h: 160, padX: 24, padY: 14 }
/** At each end of a street that goes on: room for the sign that says so, and the edge. */
const SIGN = 56, EDGE = 20
/** Where the pictures of the three lie, beside the built page. */
const FIGURE = (who: string) => `../cast/${who}.webp`

export class Scene {
  readonly el: HTMLElement
  private readonly skyEl: HTMLElement
  private readonly clouds: HTMLElement
  private readonly placeEl: HTMLElement
  private readonly tower: HTMLElement
  private readonly signs: HTMLElement
  private readonly site: HTMLElement
  private readonly street: HTMLElement
  private readonly more: [HTMLElement, HTMLElement]
  private sky: Sky | null = null
  private drift = Math.random() * 1100
  /** How far the floor stood that is finished now, 0 to 1. */
  private reached = 0
  private timer = 0
  /** Pixels for one unit of the drawings: the girls' own size on the desktop. */
  scale = 0.4
  width = 800
  height = 780
  private building: Building | null = null
  private pics: string[] = []
  private floorEls = new Map<string, HTMLElement>()
  private signEls = new Map<string, HTMLElement>()
  private seen = new Set<string>()
  private camera = 0
  private back = 0
  private range = ''
  private moving = true
  chosen: string | null = null
  mode: 'building' | 'street' = 'building'
  private plots: Plot[] = []
  /** Someone real stands on the roof: the drawn site gives way to her. */
  manned = false
  /** Someone may come to stand on the roof: there is air for her. */
  private guests = false
  /** How far the building goes down for the floor they are laying, 0 to 1. */
  sink = 0
  /** The place is changing: nobody may stand on a roof that moves by itself. */
  get turning() { return this.walks.length > 0 }
  private walks: Animation[] = []
  private ghost: HTMLElement | null = null

  constructor(host: HTMLElement, private readonly wake: () => void) {
    this.el = make('div', 'hz-scene', host)
    this.skyEl = make('div', 'hz-sky', this.el)
    this.clouds = make('div', 'hz-clouds', this.el)
    this.street = make('div', 'hz-street', this.el)
    this.placeEl = make('div', 'hz-place', this.el)
    this.tower = make('div', 'hz-tower', this.placeEl)
    this.site = make('div', 'hz-site', this.placeEl)
    this.signs = make('div', 'hz-signs', this.placeEl)
    this.street.hidden = true
    // a street longer than the window has a pointing hand at the end that goes on
    this.more = [make('button', 'hz-more left', this.el), make('button', 'hz-more right', this.el)]
    this.more.forEach((el, i) => {
      el.innerHTML = '<svg viewBox="0 0 54 34" aria-hidden="true"><path class="board" d="M3 6.500C14 5 27 5.600 38.500 5L51 17 39 29.200C27 28.600 14 29.600 3.500 28.800 2.700 21 2.500 14 3 6.500z"/><path class="ink" d="M13 17.200c6-.4 11-.4 17-.1M24.500 11.500c1.800 2.200 3.700 4 6 5.600-2.200 1.700-4.200 3.500-5.800 5.700"/></svg>'
      el.setAttribute('aria-label', i ? 'Further right' : 'Further left')
      el.addEventListener('click', event => {
        event.stopPropagation()
        this.turn(i ? this.fits : -this.fits)
      })
    })
    this.street.addEventListener('scroll', () => this.ends(), { passive: true })
    // whoever comes by the keyboard finds the house in view
    this.street.addEventListener('focusin', event => {
      const plot = (event.target as HTMLElement).closest<HTMLElement>('.hz-plot')
      if (plot) this.bring(plot)
    })
    // the clouds drift three pixels a second: ten small moves, not a frame for every tick of the screen
    this.timer = window.setInterval(() => {
      if (document.hidden || !document.hasFocus() || calm()) return
      this.drift = (this.drift + 0.3) % 1100
      this.cloudsAt()
    }, 100)
    this.el.addEventListener('wheel', event => {
      if (this.mode === 'street') {
        // a notch of the wheel is a house, however finely the wheel counts
        this.rolled += event.deltaY + event.deltaX
        const by = Math.trunc(this.rolled / 60)
        this.rolled -= by * 60
        if (by) this.turn(by)
      }
      else this.look(this.back + event.deltaY)
    }, { passive: true })
  }
  destroy() {
    clearInterval(this.timer)
    this.el.remove()
  }
  private cloudsAt() { this.clouds.style.transform = `translate3d(${-this.drift}px,${this.camera * 0.12}px,0)` }

  // ---- how things measure

  get floorW() { return FLOOR.w * this.scale }
  get floorH() { return FLOOR.h * this.scale }
  private get ground() { return this.height - Math.max(64, this.height * 0.11) }
  /** Air over the newest floor: room for whoever works there, else for the flag. */
  private get air() { return this.building?.key === '' ? 100 : this.guests ? 44 + Math.max(110, 830 * this.scale) : 158 }
  /** Beside the building, for the place whoever works brings along. */
  private get side() { return 14 + 236 * this.scale }
  private get signRoom() { return Math.min(236, Math.max(156, this.width - this.floorW - 2 * this.side - 24)) }
  /** The string from a tag to its floor; a tag takes what it can spare for its words. */
  private get cord() { return Math.max(38, this.side - 56) }
  private get signW() { return this.signRoom + this.side - this.cord }
  /** A tag has two lines; where the floors are low, both are the title's. */
  private get signH() { return this.floorH < 46 ? clamp(Math.floor(this.floorH) - 4, 28, 38) : 42 }
  /** The middle of the building, on the page. */
  get middle() {
    const all = this.signRoom + this.floorW + 2 * this.side
    return Math.max(12, (this.width - all) / 2) + this.signRoom + this.side + this.floorW / 2
  }
  /** Where the top floor's upper edge is, on the page. */
  get roof() { return this.ground - (this.count + 1) * this.floorH + this.camera }
  /** How much higher the roof is with one more floor: a tall building goes down instead. */
  get rise() { return this.floorH - (this.farOf(this.count + 1) - this.farOf(this.count)) }
  private get count() { const b = this.building; return b ? b.floors.length || (b.key ? 0 : b.coming.length) : 0 }
  private farOf(floors: number) { return Math.max(0, (floors + 1) * this.floorH - (this.ground - this.air)) }
  private get far() { return this.farOf(this.count) }

  setSink(sink: number) {
    if (sink === this.sink) return
    this.sink = sink
    this.move()
  }
  /** Whether room is kept over the roof for the three. */
  setGuests(guests: boolean) {
    if (guests === this.guests) return
    this.guests = guests
    this.back = Math.min(this.far, this.back)
    this.move()
  }
  private move() {
    this.moving = true
    this.wake()
  }

  fit(width: number, height: number, scale: number) {
    if (width === this.width && height === this.height && scale === this.scale) return
    // a window pulled larger or smaller takes the building with it; only its own moves are eased
    this.width = width
    this.height = height
    this.scale = scale
    this.range = ''
    this.back = Math.min(this.far, this.back)
    this.camera = this.mode === 'street' ? this.camera : this.far - this.back
    this.el.style.setProperty('--w', `${width}px`)
    this.el.style.setProperty('--side', `${this.side}px`)
    this.move()
    requestAnimationFrame(() => this.ends())
  }

  /** Down the building (positive), as far as its foot. */
  look(back: number) {
    this.back = Math.max(0, Math.min(this.far, back))
    this.move()
  }
  /** The chosen floor comes into view. */
  show(id: string) {
    const i = this.building?.floors.findIndex(one => one.id === id) ?? -1
    if (i < 0) return this.look(0)
    const y = this.ground - (i + 1.5) * this.floorH + this.far - this.back
    const top = Math.min(this.air, 200)
    if (y < top) this.look(this.back - (top - y))
    else if (y > this.height - 60) this.look(this.back + (y - this.height + 60))
  }

  // ---- drawing

  /** Once a frame. Returns true while something still moves. */
  render(now: number): boolean {
    const sky = skyAt(new Date(now * 1000).getHours())
    if (sky !== this.sky) {
      this.sky = sky
      this.el.dataset.sky = sky
      document.documentElement.dataset.sky = isDark(sky) ? 'dark' : 'light'
      put(this.skyEl, `<img src="house/sky-${sky}.webp" alt="" draggable="false">`)
      put(this.clouds, `<img src="house/cloud-${sky}.webp" alt="" draggable="false">`.repeat(Math.ceil(innerWidth / 1100) + 1))
    }
    if (!this.moving) return false
    const want = this.mode === 'street' ? this.camera : this.far - this.back
    const gap = want - this.camera
    const still = Math.abs(gap) < 0.3 || calm()
    // as fast on a quick screen as on a slow one
    const ms = Math.min(50, Math.max(1, performance.now() - this.last))
    this.last = performance.now()
    this.camera = still ? want : this.camera + gap * (1 - Math.exp(-ms / 92))
    this.moving = !still
    this.place()
    return this.moving
  }
  private last = 0

  setBuilding(next: Building) {
    const before = this.building
    // the first look at a building finds it standing; what comes later is laid while you watch
    const first = !before || (before.key !== next.key && !next.grew)
    if (before && first) {
      this.seen.clear()
      this.back = 0
    }
    if (first || this.manned) for (const one of next.floors) this.seen.add(one.id)
    this.reached = first ? 0 : before.site?.part ?? 0
    const stay = this.back > 0 && before ? (next.floors.length - before.floors.length) * this.floorH : 0
    this.building = next
    if (first || (this.manned && this.back === 0)) this.camera = this.far
    this.pics = floorPictures(next.floors.map(one => one.who), next.key)
    if (stay > 0) this.back = Math.min(this.far, this.back + stay)
    this.back = Math.min(this.far, this.back)
    this.range = ''
    if (before && first && this.mode === 'building' && !this.turning) this.walk(this.placeEl, [{ opacity: 0, transform: 'translate3d(0,26px,0)' }, { opacity: 1, transform: 'none' }], 240)
    this.move()
  }

  /** Only the site changed (its time, its share): the building stays as it is. */
  refresh(next: Building) {
    this.building = next
    if (this.mode === 'building') this.drawSite()
  }

  private place() {
    this.skyEl.style.transform = `translate3d(0,${Math.min(this.height * 0.2, Math.max(0, this.camera) * 0.12)}px,0)`
    this.cloudsAt()
    const s = this.scale
    const b = this.building
    if (this.mode === 'street' || !b) return
    const x = this.middle - this.floorW / 2
    const y = this.ground + this.camera + (this.floorH - this.rise) * this.sink
    this.tower.style.transform = `translate3d(${x}px,${y}px,0)`
    this.signs.style.transform = `translate3d(${x - this.cord - this.signW}px,${y}px,0)`
    this.site.style.transform = `translate3d(${x}px,${y - (this.count + 2) * this.floorH}px,0)`
    // only the floors in view are there
    const low = Math.max(0, Math.floor((y - this.height) / this.floorH) - 1)
    const top = b.floors.length + (b.site ? 2 : 1)
    const high = Math.min(top + b.coming.length, Math.ceil(y / this.floorH) + 1)
    // what is only planned stays clear of the boards at the window's top
    const clear = Math.floor((y - 46) / this.floorH)
    const range = `${low}-${high}-${this.floorH.toFixed(1)}-${this.signW}-${this.chosen}-${Math.min(high, clear)}`
    if (range === this.range) return
    this.range = range
    const keepFloors = new Set<string>()
    const keepSigns = new Set<string>()
    const small = this.floorH < 46
    const h = this.signH
    for (let i = low; i < high; i++) {
      // the first floor is where the building stands on: yours, before anything was asked
      const floor = i === 0 ? null : i < top ? b.floors[i - 1] : b.coming[i - top]!
      if (floor === undefined || (floor?.plan && i >= clear)) continue
      const id = floor?.id ?? '·'
      keepFloors.add(id)
      let el = this.floorEls.get(id)
      if (!el) {
        el = make('div', `hz-floor${floor?.plan ? ' plan' : ''}`)
        const src = floor ? floor.plan ?? this.pics[i - 1]! : 'house/you-0.webp'
        put(el, floor && !floor.plan && !this.seen.has(id) ? arriving(floor.who, src, this.reached) : `<img src="${src}" alt="" draggable="false">`)
        if (floor) el.dataset.floor = id
        this.seen.add(id)
        this.floorEls.set(id, el)
        this.tower.append(el)
      }
      el.style.width = `${(FLOOR.w + 2 * FLOOR.padX) * s}px`
      el.style.transform = `translate(${-FLOOR.padX * s}px,${-(i + 1) * this.floorH - FLOOR.padY * s}px)`
      if (!floor) continue
      keepSigns.add(id)
      let sign = this.signEls.get(id)
      if (!sign) {
        sign = make('button', 'hz-sign')
        sign.dataset.floor = id
        // the arrow keys go up and down the floors: Tab does not stop at every one of them
        sign.tabIndex = -1
        this.signEls.set(id, sign)
        this.signs.append(sign)
      }
      sign.className = `hz-sign ${floor.who.split('+')[0]}${small ? ' one' : ''}${floor.plan ? ' plan' : ''}${floor.hurt ? ' hurt' : ''}${this.chosen === id ? ' on' : ''}`
      setAttr(sign, 'aria-pressed', String(this.chosen === id))
      put(sign, `${tag(this.signW, h, this.cord, i)}${dots(floor.who)}<span><b>${esc(floor.title)}</b>${small ? '' : `<em>${esc([floor.by ?? makers(floor.who), floor.note].filter(Boolean).join(' · '))}</em>`}</span>`)
      sign.style.cssText = `width:${this.signW}px;height:${h}px;transform:translate(0,${-(i + 0.5) * this.floorH - h / 2}px)`
    }
    for (const [id, el] of this.floorEls) if (!keepFloors.has(id)) { this.away(el); this.floorEls.delete(id) }
    for (const [id, el] of this.signEls) if (!keepSigns.has(id)) { this.away(el); this.signEls.delete(id) }
    this.drawSite()
  }

  /** What was only planned fades; what stood is out of view when it goes. */
  private away(el: HTMLElement) {
    const fade = el.classList.contains('plan') && !this.turning ? glide(el, [{ opacity: 1 }, { opacity: 0 }], 200, { fill: 'forwards' }) : null
    if (fade) fade.onfinish = () => el.remove()
    else el.remove()
  }

  /** On the roof: the floor being made, or a flag when the building is finished. */
  drawSite() {
    const b = this.building
    if (!b) return
    const s = b.site
    this.site.style.width = `${this.floorW}px`
    this.site.style.setProperty('--h', `${this.floorH}px`)
    this.site.classList.toggle('manned', this.manned)
    if (s) {
      const a = s.who.split('+')[0]
      // the very picture this floor will have: pale at first, then in her own strokes
      const src = floorPictures([...b.floors.map(one => one.who), s.who], b.key).at(-1)!
      const box = `width:${(FLOOR.w + 48) * this.scale}px;left:${-FLOOR.padX * this.scale}px;top:${-FLOOR.padY * this.scale}px`
      const small = this.floorH < 46
      const h = this.signH
      put(this.site, `<button class="hz-plan ${a} ${s.state}" data-floor="·now" tabindex="-1" aria-label="${esc(s.title)}"><img class="pale" src="${src}" alt="" draggable="false" data-s="${box}"><img class="full" src="${src}" alt="" draggable="false" data-s="${box};visibility:hidden"></button><button class="hz-sign now ${s.state}${s.hurt ? ' hurt' : ''} ${s.who.includes('+') ? 'all' : a}${small ? ' one' : ''}" data-floor="·now" data-s="width:${this.signW}px;height:${h}px;transform:translate(${-this.cord - this.signW}px,${(this.floorH - h) / 2}px)">${tag(this.signW, h, this.cord, 7)}${dots(s.who)}<span><b>${esc(s.title)}</b>${small ? '' : '<em></em>'}</span></button>`)
      const sign = this.site.lastElementChild as HTMLElement
      sign.classList.toggle('on', this.chosen === null)
      // what changes by the second changes alone: the drawing under it stays
      const note = sign.querySelector('em')
      if (note && note.textContent !== s.note) note.textContent = s.note
      const part = Math.round(s.part * 50) / 50
      const full = this.site.querySelector<HTMLElement>('.full')!
      const key = `${s.who}${part}${box}`
      if (full.dataset.part !== key) {
        full.dataset.part = key
        full.style.cssText = part ? `${box};${filled(s.who, part)}` : `${box};visibility:hidden`
      }
    } else put(this.site, b.over && b.floors.length ? '<svg class="hz-flag" viewBox="0 0 90 120"><path class="pole" d="M20 118C19 80 20 44 19 6"/><path class="cloth" d="M20 10c16-9 28 8 58 0-6 10-7 18-3 29-28 9-40-9-55 0z"/></svg>' : '')
  }

  // ---- a street

  setStreet(plots: Plot[], chosen: string | null) {
    const figures = plots.some(one => one.figure)
    const own = figures ? 34 : 20
    const lot = plots.length === 1 && plots[0]!.mark === 'lot'
    // a town of three houses or fewer stands closer to you, as far as the tallest still has sky above it
    const high = Math.max(1, ...plots.map(one => 1 + one.makers.length))
    const few = figures || lot || plots.length > 3 ? 0 : clamp(Math.min(this.width / (plots.length + 1.1), 0.6 * this.ground * FLOOR.w / FLOOR.h / high), 140, 340)
    const most = lot ? clamp(this.width / 2, 200, 420) : Math.max(few, clamp(this.width / 4, 140, 230))
    // a plate has two lines for its name: with long names fewer houses stand side by side, and wider
    const least = Math.max(0, ...plots.map(one => cellWidth(one.name))) > 22 ? 100 : 72
    // all of them side by side; or as many as have room, whole, with a sign to the others at each end
    const row = this.width - 2 * EDGE - 2 * SIGN
    const each = (this.width - 2 * EDGE) / Math.max(1, plots.length) - own
    const goes = each < least
    this.fits = goes ? Math.max(1, Math.floor(row / (least + own))) : plots.length
    const w = Math.floor(Math.min(most, goes ? row / this.fits - own : each))
    this.pitch = goes ? w + own : 0
    this.street.classList.toggle('goes', goes)
    const s = w / FLOOR.w
    const h = FLOOR.h * s
    const tall = Math.max(4, Math.floor((this.ground - 120) / h))
    const html = plots.map(plot => {
      const floors = 1 + plot.makers.length
      const all = plot.mark === 'lot' ? [] : ['house/you-0.webp', ...(plot.rooms ?? floorPictures(plot.makers, plot.figure ? '' : plot.id))].slice(0, figures ? 5 : tall)
      const body = plot.mark === 'lot' ? LOT : all.map((src, i) => `<img src="${src}" alt="" draggable="false" data-s="width:${(FLOOR.w + 48) * s}px;left:${-FLOOR.padX * s}px;bottom:${i * h - FLOOR.padY * s}px">`).join('')
      return `<button class="hz-plot${plot.mark ? ` ${plot.mark}` : ''}" data-plot="${esc(plot.id)}" data-s="width:${Math.round(w + (figures ? 28 : 14))}px"><span class="stack" data-s="width:${w}px;height:${plot.mark === 'lot' ? w * 0.5 : all.length * h}px">${body}${plot.figure ? `<img class="figure" src="${FIGURE(plot.figure)}" alt="" draggable="false" data-s="bottom:${all.length * h - 5}px;height:${Math.min(290, this.ground - 130 - all.length * h, w * 1.3)}px">` : ''}</span><span class="name"><b>${esc(plot.name)}</b><em>${esc(plot.note)}${floors > tall ? ` · ${floors} floors` : ''}</em></span></button>`
    }).join('')
    const fresh = put(this.street, html)
    const first = this.plots.map(one => one.id).join() !== plots.map(one => one.id).join()
    this.plots = plots
    if (fresh || chosen !== this.picked) {
      this.picked = chosen
      for (const el of this.street.querySelectorAll<HTMLElement>('.hz-plot')) {
        el.classList.toggle('on', el.dataset.plot === chosen)
        el.setAttribute('aria-pressed', String(el.dataset.plot === chosen))
      }
      if (fresh && first) this.toChosen(false)
      this.ends()
    }
  }
  private picked: string | null = null
  /** How many houses are in view at once, and how far apart they stand (0: the whole street is in view). */
  private fits = 1
  private pitch = 0
  private rolled = 0
  private get first() { return this.pitch ? Math.round(this.street.scrollLeft / this.pitch) : 0 }
  /** Along the street by so many houses. */
  private turn(by: number, smooth = true) {
    if (!this.pitch) return
    const to = clamp((this.heading ?? this.first) + by, 0, Math.max(0, this.plots.length - this.fits))
    this.heading = to
    this.street.scrollTo({ left: to * this.pitch, behavior: smooth && !calm() ? 'smooth' : 'auto' })
    clearTimeout(this.arrived)
    this.arrived = window.setTimeout(() => { this.heading = null }, 500)
    this.ends()
  }
  /** Where a movement along the street is going, so the next one counts from there. */
  private heading: number | null = null
  private arrived = 0
  private bring(plot: HTMLElement, smooth = true) {
    const i = [...this.street.querySelectorAll('.hz-plot')].indexOf(plot)
    const { first } = this
    if (this.pitch && i >= 0 && (i < first || i >= first + this.fits)) this.turn(i - (this.heading ?? first) - Math.floor(this.fits / 2), smooth)
  }
  /** The chosen building comes into view. */
  toChosen(smooth = true) {
    const at = this.street.querySelector<HTMLElement>('.hz-plot.on')
    if (at) this.bring(at, smooth)
  }
  /** Houses that are not whole in view are not there: nothing stands half behind the paper. */
  private ends() {
    const { scrollLeft } = this.street
    const on = this.mode === 'street' && this.pitch > 0
    const from = scrollLeft + EDGE + SIGN - 14, to = scrollLeft + this.width - EDGE - SIGN + 14
    let left = false, right = false
    for (const plot of this.street.querySelectorAll<HTMLElement>('.hz-plot')) {
      const before = on && plot.offsetLeft < from, after = on && plot.offsetLeft + plot.offsetWidth > to
      plot.classList.toggle('beyond', before || after)
      left ||= before
      right ||= after
    }
    this.more[0].classList.toggle('on', left)
    this.more[1].classList.toggle('on', right)
  }

  // ---- from one place to another

  private walk(el: HTMLElement, frames: Keyframe[], duration: number, more: KeyframeAnimationOptions = {}, done?: () => void) {
    const move = glide(el, frames, duration, more)
    if (!move) return done?.()
    this.walks.push(move)
    const end = () => {
      move.onfinish = move.oncancel = null
      this.walks = this.walks.filter(one => one !== move)
      done?.()
      // what went out stays out until it is put away
      if (more.fill === 'forwards') move.cancel()
      if (!this.walks.length) this.move()
    }
    move.onfinish = end
    move.oncancel = end
  }
  private out(el: HTMLElement, x: number, done: () => void) {
    this.walk(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: x ? `translate3d(${x}px,0,0)` : 'none' }], 120, { easing: 'cubic-bezier(.4,0,.8,.7)', fill: 'forwards' }, done)
  }
  /** What is on screen, before the page changes: it goes out while the other comes in. */
  leave() {
    for (const one of [...this.walks]) one.cancel()
    this.walks = []
    this.ghost?.remove()
    this.ghost = null
    if (this.mode !== 'street') return
    const ghost = this.street.cloneNode(true) as HTMLElement
    ghost.classList.add('ghost')
    for (const one of ghost.querySelectorAll('button')) one.setAttribute('tabindex', '-1')
    this.street.before(ghost)
    ghost.scrollLeft = this.street.scrollLeft
    this.ghost = ghost
  }
  /** All the street on the page that can be pressed: from the first building in view to the last, roof to plate. */
  get streetAt(): [number, number, number, number] | null {
    if (this.mode !== 'street') return null
    const plots = [...this.street.querySelectorAll<HTMLElement>('.hz-plot:not(.beyond)')]
    if (!plots.length) return null
    const { scrollLeft, offsetTop } = this.street
    const foot = offsetTop + Math.max(...plots.map(one => one.offsetTop + one.offsetHeight))
    return [
      Math.max(0, Math.round(plots[0]!.offsetLeft - scrollLeft)), offsetTop + Math.min(...plots.map(one => one.offsetTop)),
      Math.min(this.width, Math.round(plots.at(-1)!.offsetLeft + plots.at(-1)!.offsetWidth - scrollLeft)), Math.min(this.height, foot + 66),
    ]
  }
  /** The building with its tags on the page: the tags are words down to the last of them, of the building the ground floor may be stood in front of. */
  get siteAt(): [number, number, number, number][] {
    const last = this.mode === 'building' && this.count ? [...this.signs.children].reduce((low, one) => Math.max(low, one.getBoundingClientRect().bottom), 0) : 0
    if (!last) return []
    const left = this.middle - this.floorW / 2, top = Math.max(0, this.roof)
    return ([[left - this.cord - this.signW, top, left - this.cord, Math.min(last, this.height)], [left + 10, top, left + this.floorW - 10, this.ground - this.floorH]] as [number, number, number, number][]).map(one => one.map(Math.round) as [number, number, number, number]).filter(one => one[3] > one[1])
  }
  /** Where a building of the street stands on the page. */
  plotAt(id: string) {
    const stack = this.street.querySelector<HTMLElement>(`[data-plot="${CSS.escape(id)}"] .stack`)
    const at = stack?.getBoundingClientRect()
    return at && { x: at.left + at.width / 2, foot: at.bottom, w: at.width }
  }
  /** Comes to the page's place. `way`: from the left (-1) or the right (1). `from`: the building chosen in the
   * street, which grows to be the one on screen; or, on the way to the town, the building that takes its place there. */
  arrive(mode: 'building' | 'street', way: number, near: 'into' | 'out' | null, from?: { x: number; foot: number; w: number }) {
    const was = this.mode
    const { ghost } = this
    this.ghost = null
    this.mode = mode
    this.el.dataset.mode = mode
    this.range = ''
    this.street.hidden = mode !== 'street'
    const gone = () => { this.placeEl.hidden = this.mode === 'street' }
    const foot = this.ground + this.camera
    if (mode === 'street') {
      this.toChosen(false)
      const to = near === 'out' ? this.street.querySelector<HTMLElement>('.hz-plot.on') : null
      const stack = to?.querySelector<HTMLElement>('.stack')
      const at = stack?.getBoundingClientRect()
      if (was === 'building' && to && stack && at) {
        // the building steps back into its own place in the town, and the others come up around it
        this.tower.style.visibility = 'hidden'
        for (const el of [this.signs, this.site]) for (const one of el.children) this.walk(one as HTMLElement, [{ opacity: 1 }, { opacity: 0 }], 110, { fill: 'forwards' }, () => { gone(); this.tower.style.visibility = '' })
        // the chosen one stands a little larger in the street: it leaves and lands at its true size
        const own = at.width / stack.offsetWidth
        const k = this.floorW / stack.offsetWidth
        this.walk(stack, [{ transform: `translate3d(${this.middle - at.left - at.width / 2}px,${foot - at.bottom}px,0) scale(${k})` }, { transform: `translate3d(0,0,0) scale(${own})` }], 320, { easing: EASE.settle })
        for (const el of this.street.children) if (el !== to) {
          const far = Math.abs((el as HTMLElement).offsetLeft - to.offsetLeft)
          this.walk(el as HTMLElement, [{ opacity: 0, transform: `translate3d(${Math.sign((el as HTMLElement).offsetLeft - to.offsetLeft) * 60}px,0,0)` }, { opacity: 1, transform: 'none' }], 240, { delay: Math.min(80, far / 9), fill: 'backwards' })
        }
        this.walk(to.querySelector<HTMLElement>('.name')!, [{ opacity: 0 }, { opacity: 1 }], 160, { delay: 160, fill: 'backwards' })
      } else {
        if (was === 'building') this.out(this.placeEl, -way * 80, gone)
        else gone()
        this.walk(this.street, [{ opacity: 0, transform: `translate3d(${way * 90}px,0,0)` }, { opacity: 1, transform: 'none' }], 250, { delay: 50, fill: 'backwards' })
      }
    } else {
      this.placeEl.hidden = false
      this.camera = this.far - this.back
      this.moving = true
      this.place()
      if (near === 'into' && from) {
        const x = this.middle, y = this.ground + this.camera
        this.placeEl.style.transformOrigin = `${x}px ${y}px`
        this.walk(this.placeEl, [{ transform: `translate3d(${from.x - x}px,${from.foot - y}px,0) scale(${from.w / this.floorW})` }, { transform: 'none' }], 320, { easing: EASE.settle })
        for (const el of [this.signs, this.site]) for (const one of el.children) this.walk(one as HTMLElement, [{ opacity: 0 }, { opacity: 1 }], 140, { delay: 180, fill: 'backwards' })
        const own = ghost?.querySelector<HTMLElement>('.hz-plot.on .stack')
        if (own) own.style.visibility = 'hidden'
      } else this.walk(this.placeEl, [{ opacity: 0, transform: `translate3d(${way * 90}px,0,0)` }, { opacity: 1, transform: 'none' }], 250, { delay: 50, fill: 'backwards' })
    }
    if (ghost) this.out(ghost, near === 'into' ? 0 : -way * 80, () => ghost.remove())
    this.ends()
    this.move()
  }
}

/** A luggage tag of paper: its shape, its hole, and the string to the floor. Drawn to size, so its line is never stretched. */
function tag(w: number, h: number, side: number, i: number): string {
  const nose = h > 34 ? 13 : 9
  const c = h > 34 ? 11 : 7
  const o = ((i * 7) % 5) / 5 - 0.4
  const sag = 5 + ((i * 3) % 4)
  const hole = w - (h > 34 ? 12 : 9)
  return `<svg class="tag" width="${w + side}" height="${h + 4}" viewBox="0 0 ${w + side} ${h + 4}" aria-hidden="true"><path class="cord" d="M${hole} ${h / 2}C${w + side * 0.35} ${h / 2 + sag} ${w + side * 0.7} ${h / 2 + sag * 0.7} ${w + side} ${h / 2}"/><path class="under" d="M4 3.500H${w - nose}L${w + 1} ${c + 3}V${h - c + 3}L${w - nose} ${h + 2.500}H4z"/><path class="card" d="M3.500 ${(1.6 + o * 0.5).toFixed(1)}C${(w * 0.35).toFixed(0)} ${(0.8 - o * 0.6).toFixed(1)} ${(w * 0.7).toFixed(0)} 1.400 ${w - nose} 1L${w - 1} ${c}V${h - c}L${w - nose} ${h - 1.2}C${(w * 0.6).toFixed(0)} ${(h - 0.7).toFixed(1)} ${(w * 0.3).toFixed(0)} ${(h - 1.5 - o * 0.5).toFixed(1)} 3 ${h - 1}C1.200 ${(h * 0.66).toFixed(1)} 1.800 ${(h * 0.33).toFixed(1)} 1.500 4 1.500 2.600 2 1.800 3.500 1.600z"/><circle class="hole" cx="${hole}" cy="${h / 2}" r="${h > 34 ? 2.8 : 2.2}"/></svg>`
}

/** A lot nobody has built on yet: four pegs and a string. */
const LOT = '<svg class="lot" viewBox="0 0 150 75" aria-hidden="true"><path class="soil" d="M10 66C22 56 34 52 48 51 72 49 98 50 118 53 130 56 138 60 143 66 118 71 92 72 66 71 46 71 26 70 10 66z"/><path class="line" d="M32 36C56 41 96 41 120 37M32 36C27 42 21 47 14 51M120 37C126 42 132 47 138 51M14 51C46 59 104 59 138 51"/><path class="peg" d="M30 26.500c2-1.200 3.500-1.200 5 0L34 55l-2.500 3-1.800-3zM118 27.500c2-1.200 3.500-1.200 5 0L122 55l-2.500 3-1.800-3zM11 40.500c2-1.300 4-1.300 5.800 0L15.800 69l-2.600 3.500L11 69zM135 40.500c2-1.300 4-1.300 5.800 0L139.800 69l-2.600 3.500L135 69z"/></svg>'
