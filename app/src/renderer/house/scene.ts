// The place itself: a painted sky, the building of the workflow on screen with a sign on every
// floor, or a street of buildings. It moves only when something changed, or while the camera does.
import { isDark, skyAt, type Sky } from '../../../../core/sky'
import { dots, esc, floorPictures, make, makers, put } from './bits'

/** One floor of the building: `steps` are what it was made of. */
export type FloorView = { id: string; who: string; title: string; note: string; steps: string[] }
export type SiteView = { who: string; title: string; note: string; steps: string[]; part: number; asks: boolean } | null
export type Building = { key: string; name: string; floors: FloorView[]; site: SiteView; over: boolean }
/** A building in a street, with its sign. */
export type Plot = { id: string; name: string; note: string; makers: string[]; mark?: 'on' | 'new' | 'open' }

const FLOOR = { w: 720, h: 160, padX: 24, padY: 14 }

/** The part of a floor that stands, its edge stepped like a wall being laid. */
function bricks(part: number): string {
  const rows = 5
  const wide = 1 / 12
  const edge = (row: number) => {
    const at = part + (rows / 2 - row) * 0.02 + (row % 2 ? wide / 2 : 0)
    return Math.max(0, Math.min(100, Math.round(at / wide) * wide * 100 + (row % 2 ? wide * 50 : 0)))
  }
  const points = ['0% 100%']
  for (let row = 0; row < rows; row++) points.push(`${edge(row).toFixed(1)}% ${100 - row * 20}%`, `${edge(row).toFixed(1)}% ${80 - row * 20}%`)
  return `polygon(${points.join(',')},0% 0%)`
}

export class Scene {
  readonly el: HTMLElement
  private readonly skyEl: HTMLElement
  private readonly clouds: HTMLElement
  private readonly tower: HTMLElement
  private readonly signs: HTMLElement
  private readonly site: HTMLElement
  private readonly street: HTMLElement
  private sky: Sky | null = null
  private drift = Math.random() * 1100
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
  /** How far the building goes down for the floor they are laying, 0 to 1. */
  sink = 0

  constructor(host: HTMLElement) {
    this.el = make('div', 'hz-scene', host)
    this.skyEl = make('div', 'hz-sky', this.el)
    this.clouds = make('div', 'hz-clouds', this.el)
    this.street = make('div', 'hz-street', this.el)
    const place = make('div', 'hz-place', this.el)
    this.tower = make('div', 'hz-tower', place)
    this.site = make('div', 'hz-site', place)
    this.signs = make('div', 'hz-signs', place)
    // the clouds drift three pixels a second: ten small moves, not a frame for every tick of the screen
    this.timer = window.setInterval(() => {
      if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      this.drift = (this.drift + 0.3) % 1100
      this.clouds.style.transform = `translate3d(${-this.drift}px,${this.camera * 0.12}px,0)`
    }, 100)
    this.el.addEventListener('wheel', event => {
      if (this.mode === 'street') this.street.scrollLeft += event.deltaY + event.deltaX
      else this.look(this.back + event.deltaY)
    }, { passive: true })
  }
  destroy() {
    clearInterval(this.timer)
    this.el.remove()
  }

  // ---- how things measure

  get floorW() { return FLOOR.w * this.scale }
  get floorH() { return FLOOR.h * this.scale }
  private get ground() { return this.height - Math.max(92, this.height * 0.135) }
  /** Air over the newest floor: room for whoever works there. */
  private get air() { return 44 + Math.max(110, 830 * this.scale) }
  /** Beside the building, for the place whoever works brings along. */
  private get side() { return 14 + 236 * this.scale }
  private get signW() { return Math.min(236, Math.max(148, this.width - this.floorW - 2 * this.side - 24)) }
  /** The middle of the building, on the page. */
  get middle() {
    const all = this.signW + this.floorW + 2 * this.side
    return Math.max(12, (this.width - all) / 2) + this.signW + this.side + this.floorW / 2
  }
  /** Where the top floor's upper edge is, on the page. */
  get roof() { return this.ground - (this.count + 1) * this.floorH + this.camera }
  /** How much higher the roof is with one more floor: a tall building goes down instead. */
  get rise() { return this.floorH - (this.farOf(this.count + 1) - this.farOf(this.count)) }
  private get count() { return this.building?.floors.length ?? 0 }
  private farOf(floors: number) { return Math.max(0, (floors + 1) * this.floorH - (this.ground - this.air)) }
  private get far() { return this.farOf(this.count) }

  setSink(sink: number) {
    if (sink === this.sink) return
    this.sink = sink
    this.moving = true
  }

  fit(width: number, height: number, scale: number) {
    if (width === this.width && height === this.height && scale === this.scale) return
    this.width = width
    this.height = height
    this.scale = scale
    this.range = ''
    this.moving = true
    this.el.style.setProperty('--w', `${width}px`)
    this.el.style.setProperty('--side', `${this.side}px`)
  }

  /** Down the building (positive), as far as its foot. */
  look(back: number) {
    this.back = Math.max(0, Math.min(this.far, back))
    this.moving = true
  }
  /** The chosen floor comes into view. */
  show(id: string) {
    const i = this.building?.floors.findIndex(one => one.id === id) ?? -1
    if (i < 0) return this.look(0)
    const y = this.ground - (i + 1.5) * this.floorH + this.far - this.back
    if (y < this.air - 10) this.look(this.back - (this.air - 10 - y))
    else if (y > this.height - 130) this.look(this.back + (y - this.height + 130))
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
    const want = this.mode === 'street' ? 0 : this.far - this.back
    const gap = want - this.camera
    const still = Math.abs(gap) < 0.3 || matchMedia('(prefers-reduced-motion: reduce)').matches
    this.camera = still ? want : this.camera + gap * 0.16
    this.moving = !still
    this.place()
    return this.moving
  }

  setBuilding(next: Building) {
    const before = this.building
    if (before && before.key !== next.key) {
      this.seen.clear()
      this.back = 0
      this.camera = -1
    }
    // the first look at a building finds it standing; what comes later is laid while you watch
    const first = !before || before.key !== next.key
    if (first || this.manned) for (const one of next.floors) this.seen.add(one.id)
    const stay = this.back > 0 && before ? (next.floors.length - before.floors.length) * this.floorH : 0
    this.building = next
    if (first || (this.manned && this.back === 0)) this.camera = this.far
    this.pics = floorPictures(next.floors.map(one => one.who))
    if (stay > 0) this.back = Math.min(this.far, this.back + stay)
    this.back = Math.min(this.far, this.back)
    this.range = ''
    this.moving = true
  }

  /** Only the site changed (its time, its share): the building stays as it is. */
  refresh(next: Building) {
    this.building = next
    if (this.mode === 'building') this.drawSite()
  }

  private place() {
    const street = this.mode === 'street'
    this.skyEl.style.transform = `translate3d(0,${Math.min(this.height * 0.2, Math.max(0, this.camera) * 0.12)}px,0)`
    const s = this.scale
    const b = this.building
    if (street || !b) return
    const x = this.middle - this.floorW / 2
    const y = this.ground + this.camera + (this.floorH - this.rise) * this.sink
    this.tower.style.transform = `translate3d(${x}px,${y}px,0)`
    this.signs.style.transform = `translate3d(${x - this.side - this.signW}px,${y}px,0)`
    this.site.style.transform = `translate3d(${x}px,${y - (this.count + 2) * this.floorH}px,0)`
    // only the floors in view are there
    const low = Math.max(0, Math.floor((y - this.height) / this.floorH) - 1)
    const high = Math.min(b.floors.length + 1, Math.ceil(y / this.floorH) + 1)
    const range = `${low}-${high}-${this.floorH.toFixed(1)}-${this.signW}-${this.chosen}`
    if (range === this.range) return
    this.range = range
    const keepFloors = new Set<string>()
    const keepSigns = new Set<string>()
    for (let i = low; i < high; i++) {
      // the first floor is where the building stands on: yours, before anything was asked
      const floor = i === 0 ? null : b.floors[i - 1]!
      const id = floor?.id ?? '·'
      keepFloors.add(id)
      let el = this.floorEls.get(id)
      if (!el) {
        el = make('div', 'hz-floor')
        put(el, `<img src="${floor ? this.pics[i - 1] : 'house/you-0.webp'}" alt="" draggable="false">`)
        if (floor) el.dataset.floor = id
        if (floor && !this.seen.has(id)) {
          el.classList.add(`lay${(i * 7) % 3}`)
          this.seen.add(id)
        }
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
        this.signEls.set(id, sign)
        this.signs.append(sign)
      }
      const small = this.floorH < 44
      sign.className = `hz-sign ${floor.who.split('+')[0]}${small ? ' one' : ''}${this.chosen === id ? ' on' : ''}`
      sign.setAttribute('aria-pressed', String(this.chosen === id))
      put(sign, `${dots(floor.who)}<span><b>${esc(floor.title)}</b>${small ? '' : `<em>${esc(makers(floor.who))} · ${esc(floor.note)}</em>`}</span>`)
      const h = small ? 26 : 42
      sign.style.cssText = `width:${this.signW}px;height:${h}px;transform:translate(0,${-(i + 0.5) * this.floorH - h / 2}px)`
    }
    for (const [id, el] of this.floorEls) if (!keepFloors.has(id)) { el.remove(); this.floorEls.delete(id) }
    for (const [id, el] of this.signEls) if (!keepSigns.has(id)) { el.remove(); this.signEls.delete(id) }
    this.drawSite()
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
      // the very picture this floor will have: pale at first, then brick by brick
      const src = floorPictures([...b.floors.map(one => one.who), s.who]).at(-1)!
      const box = `width:${(FLOOR.w + 48) * this.scale}px;left:${-FLOOR.padX * this.scale}px;top:${-FLOOR.padY * this.scale}px`
      put(this.site, `<button class="hz-plan ${a}${s.asks ? ' asks' : ''}" data-floor="·now" aria-label="${esc(s.title)}"><img class="pale" src="${src}" alt="" draggable="false" data-s="${box}">${s.part ? `<img src="${src}" alt="" draggable="false" data-s="${box};clip-path:${bricks(s.part)}">` : ''}</button><button class="hz-sign now ${s.who.includes('+') ? 'all' : a}${this.chosen === null ? ' on' : ''}" data-floor="·now">${dots(s.who)}<span><b>${esc(s.title)}</b>${this.floorH < 44 ? '' : `<em>${esc(s.note)}</em>`}</span></button>`)
      const sign = this.site.lastElementChild as HTMLElement
      const h = this.floorH < 44 ? 26 : 42
      sign.classList.toggle('one', h < 42)
      sign.style.cssText = `width:${this.signW}px;height:${h}px;transform:translate(${-this.side - this.signW}px,${(this.floorH - h) / 2}px)`
    } else put(this.site, b.over && b.floors.length ? '<svg class="hz-flag" viewBox="0 0 90 120"><path class="pole" d="M20 118C19 80 20 44 19 6"/><path class="cloth" d="M20 10c16-9 28 8 58 0-6 10-7 18-3 29-28 9-40-9-55 0z"/></svg>' : '')
  }

  // ---- a street

  setStreet(plots: Plot[], chosen: string | null) {
    const w = Math.min(156, Math.max(94, (this.width - 52) / Math.max(1, plots.length) - 22))
    const s = w / FLOOR.w
    const h = FLOOR.h * s
    const most = Math.max(4, Math.floor((this.ground - 120) / h))
    this.street.style.setProperty('--foot', `${this.height - this.ground}px`)
    const fresh = put(this.street, plots.map(plot => {
      const floors = ['you', ...plot.makers]
      const pics = floorPictures(plot.makers)
      const all = ['house/you-0.webp', ...pics].slice(0, most)
      return `<button class="hz-plot${plot.id === chosen ? ' on' : ''}${plot.mark ? ` ${plot.mark}` : ''}" data-plot="${esc(plot.id)}" data-s="width:${Math.round(w + 16)}px" aria-pressed="${plot.id === chosen}"><span class="stack" data-s="width:${w}px;height:${all.length * h}px">${all.map((src, i) => `<img src="${src}" alt="" draggable="false" data-s="width:${(FLOOR.w + 48) * s}px;left:${-FLOOR.padX * s}px;bottom:${i * h - FLOOR.padY * s}px">`).join('')}</span><span class="name"><b>${esc(plot.name)}</b><em>${esc(plot.note)}${floors.length > most ? ` · ${floors.length} floors` : ''}</em></span></button>`
    }).join(''))
    const first = this.plots.map(one => one.id).join() !== plots.map(one => one.id).join()
    this.plots = plots
    const at = fresh && first ? this.street.querySelector<HTMLElement>('.hz-plot.on') : null
    if (at) this.street.scrollLeft = at.offsetLeft + at.offsetWidth / 2 - this.width / 2
  }

  setMode(mode: 'building' | 'street') {
    if (this.mode === mode) return
    this.mode = mode
    this.el.dataset.mode = mode
    this.moving = true
    this.range = ''
  }
}
