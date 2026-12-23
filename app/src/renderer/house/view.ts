// The building look: one painted place and one paper card. Four places share them: the building of
// the workflow on screen, the town of every workflow here, the street of workflows to choose from,
// and the three who do the work. It draws only what changed; the flow and the actions are flow/controller.ts.
import { castOf } from '../../../../core/cast'
import type { Size } from '../../../../core/console'
import type { Lane, Step } from '../../../../core/flow'
import { READY } from '../../../../core/plans'
import { normalizeWorkflow, type Step as Part, type StepKind, type Workflow } from '../../../../core/workflow'
import type { DeskPatch, OnRoof, Papers, Prefs, Roof } from '../../pets/share'
import { gateLeft, gateOptions, type Flow, type Frame, type GateAnswer, type House, type Settings, type Theme } from '../flow/controller'
import { tabKey } from '../flow/tabs'
import { cap, day, esc, girl, ICON, make, makers, NAME, put, span, together } from './bits'
import { agentCard, allCard, emptyCard, KIND, nameNow, pathCard, planCard, settingsCard, stepCard, whoCard, type Bench, type Who } from './cards'
import { Scene, type FloorView, type Plot } from './scene'

export type Page = 'building' | 'town' | 'workflows' | 'team' | 'settings'
const PAGES: readonly (readonly [Page, string])[] = [['building', 'Building'], ['town', 'Town'], ['workflows', 'Workflows'], ['team', 'Team'], ['settings', 'Settings']]
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
/** How large the building is drawn: with the team's own size, as far as the window has room beside the signs. */
const scaleFor = (team: number, width: number) => clamp((team * 1.2) / 600, 0.2, Math.max(0.2, Math.min(0.66, (width - 204) / (720 + 472))))

export class HouseView {
  page: Page = 'building'
  private readonly el: HTMLElement
  private readonly scene: Scene
  private readonly tabs: HTMLElement
  private readonly nav: HTMLElement
  private readonly card: HTMLElement
  private readonly head: HTMLElement
  private readonly body: HTMLElement
  private readonly box: HTMLElement
  private readonly field: HTMLTextAreaElement
  private readonly toast: HTMLElement
  private readonly off: (() => void)[] = []
  private dirty = true
  private next = 0
  /** The floor chosen by hand; null follows the work. */
  private floor: string | null = null
  private floors: FloorView[] = []
  private bench: Bench = { plan: '·now', size: 'large', at: null, adding: null, naming: false, drop: false }
  /** The editor's own copy while saves are on their way, so quick edits build on each other. */
  private local: Workflow | null = null
  private saving = 0
  private who: Who | null = null
  private town: House[] = []
  private townKey = ''
  private chosen: string | null = null
  private shaper: 'claude' | 'codex' | 'gemini' = 'claude'
  private wish = ''
  private bodyKey = ''
  private atEnd = true

  constructor(root: HTMLElement, private readonly flow: Flow) {
    this.el = make('div', 'house', root)
    this.scene = new Scene(this.el)
    const bar = make('div', 'hz-bar', this.el)
    this.tabs = make('div', 'hz-tabs', bar)
    this.nav = make('nav', 'hz-nav', bar)
    this.card = make('section', 'hz-card', this.el)
    this.head = make('header', 'hz-head', this.card)
    this.body = make('div', 'hz-body', this.card)
    this.toast = make('div', 'hz-toast', this.el)
    this.toast.setAttribute('role', 'status')
    this.box = make('div', 'hz-box', this.el)
    this.box.innerHTML = `<button class="to" data-do="to"></button><textarea rows="1" spellcheck="false" aria-label="Message"></textarea><button class="go" data-do="send" aria-label="Send">${ICON.send}</button>`
    this.field = this.box.querySelector('textarea')!
    this.field.value = flow.input
    this.wire()
    this.off.push(flow.api.on('roof', how => { this.onRoof = how as OnRoof; this.dirty = true }))
    this.fit()
    if (flow.stepsOpen) { this.page = 'workflows'; flow.stepsOpen = false }
  }

  destroy() {
    for (const undo of this.off) undo()
    void this.flow.api.roof(null, null).catch(() => undefined)
    this.scene.destroy()
    this.el.remove()
    delete document.documentElement.dataset.sky
  }

  /** Where the figures may stand in this window: the middle of the roof, and how large a floor is there. */
  private get roof(): Roof | null {
    const { scene, flow } = this
    if (scene.mode !== 'building' || !flow.info || flow.info.state === 'done') return null
    const y = scene.roof
    const hidden = y < 60 + 190 * scene.scale || y > scene.height - 70
    return { x: Math.round(scene.middle * 100) / 100, y: Math.round(y * 100) / 100, scale: scene.scale, rise: Math.round(scene.rise * 100) / 100, flow: flow.info.id, hidden }
  }
  private roofTold = ''
  /** What can be pressed here: the figures make way over it. */
  private papers: Papers = []
  private onRoof: OnRoof = { on: false, flow: '', laid: 0, sink: 0 }

  // ---------------------------------------------------------------- input

  private wire() {
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (event: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener)
      this.off.push(() => el.removeEventListener(type, fn as EventListener))
    }
    const flow = this.flow
    this.off.push(flow.onChange(() => { this.dirty = true }))
    this.off.push(flow.onBox(() => {
      this.go('building')
      this.field.value = flow.input
      this.field.focus()
      this.field.setSelectionRange(this.field.value.length, this.field.value.length)
      this.grow()
    }))
    on(window, 'resize', () => this.fit())
    on(this.el, 'click', event => {
      const target = event.target as HTMLElement
      const hit = target.closest<HTMLElement>('[data-do]')
      if (hit) return void this.do(hit.dataset.do!, hit.dataset.v ?? '')
      const floor = target.closest<HTMLElement>('[data-floor]')
      if (floor) return this.pick(floor.dataset.floor!)
      const plot = target.closest<HTMLElement>('[data-plot]')
      if (plot) return this.plot(plot.dataset.plot!)
    })
    on(this.el, 'change', event => {
      const target = event.target as HTMLInputElement | HTMLSelectElement
      if (target.dataset.pick) this.set(target.dataset.pick, target.value)
      if (target.dataset.in === 'label') this.edit(parts => { const part = parts[this.bench.at!]; if (part && target.value.trim()) part.label = target.value.trim() })
    })
    on(this.el, 'input', event => {
      const target = event.target as HTMLInputElement
      if (target.dataset.range) this.size(target.dataset.range, Number(target.value))
    })
    on(this.field, 'input', () => {
      this.grow()
      if (this.page === 'workflows') this.wish = this.field.value
      else flow.typed(this.field.value.replace(/\n/g, ' '), flow.frame().gate)
      this.dirty = true
    })
    on(this.field, 'keydown', event => {
      if (event.key === 'Tab' && !(event.ctrlKey || event.metaKey || event.shiftKey)) { event.preventDefault(); void this.do('to', '') }
      else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); this.enter() }
    })
    on(window, 'keydown', event => this.key(event))
    on(this.body, 'scroll', () => { this.atEnd = this.body.scrollTop + this.body.clientHeight > this.body.scrollHeight - 24 })
  }

  private key(event: KeyboardEvent) {
    const flow = this.flow
    if (tabKey(event, flow)) return
    const ctrl = event.ctrlKey || event.metaKey
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test((event.target as HTMLElement).tagName ?? '')
    const own = event.target === this.field
    if (ctrl && event.key.toLowerCase() === 'p') { event.preventDefault(); void flow.togglePause() }
    else if (ctrl && event.key.toLowerCase() === 't') { event.preventDefault(); void flow.nextTheme() }
    else if (ctrl && event.key === ',') { event.preventDefault(); this.go('settings') }
    else if (event.key === 'Escape') {
      if (typing && !own) (event.target as HTMLElement).blur()
      if (this.bench.naming || this.bench.adding !== null || this.bench.at !== null) { this.bench = { ...this.bench, naming: false, adding: null, at: null } }
      else if (own && this.field.value) this.clear()
      else if (this.page !== 'building') this.go('building')
      else if (this.floor || flow.pinned) this.now()
      else if (flow.pane !== 'detail') flow.setPane('detail')
      this.dirty = true
    } else if (event.key === 'Enter' && (event.target as HTMLElement).dataset?.in === 'plan-name') { event.preventDefault(); void this.do('plan-save', '') }
    else if ((!typing || (own && !this.field.value)) && this.page === 'building') {
      const gate = flow.frame().gate
      if (gate && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        const count = gateOptions(gate, flow.paused).length
        flow.choice = event.key === 'ArrowRight' ? (flow.choice + 1) % count : (Math.max(0, flow.choice) - 1 + count) % count
        this.dirty = true
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const at = this.floor ? this.floors.findIndex(one => one.id === this.floor) : this.floors.length
        const to = at + (event.key === 'ArrowUp' ? 1 : -1)
        if (to >= this.floors.length) this.now()
        else if (to >= 0) this.pick(this.floors[to]!.id)
      }
    }
  }

  private enter() {
    const flow = this.flow
    const frame = flow.frame()
    if (this.page === 'workflows') return void this.shape()
    if (!this.field.value.trim()) {
      // an empty box answers a review with the answer the arrows chose; nothing chosen, nothing happens
      if (frame.gate && flow.choice >= 0) this.answer(frame.gate, gateOptions(frame.gate, flow.paused)[flow.choice]!.answer)
      return
    }
    void flow.send(frame.gate).then(() => { this.field.value = flow.input; this.grow() })
    this.field.value = ''
    this.grow()
  }
  private clear() {
    this.field.value = ''
    if (this.page === 'workflows') this.wish = ''
    else { this.flow.input = ''; void this.flow.release() }
    this.grow()
  }
  private grow() {
    this.field.style.height = '0'
    this.field.style.height = `${Math.min(132, this.field.scrollHeight)}px`
  }

  private answer(gate: Step, answer: GateAnswer | 'pause' | 'focus') {
    if (answer === 'pause') void this.flow.togglePause()
    else if (answer === 'focus') { this.field.focus(); void this.flow.holdForSteer(gate) }
    else void this.flow.answer(gate, answer)
  }

  go(page: Page) {
    if (this.page === page) return
    // what is half typed stays with its page
    if (this.page === 'workflows') this.wish = this.field.value
    this.page = page
    this.field.value = page === 'workflows' ? this.wish : this.flow.input
    this.flow.pane = 'detail'
    if (page === 'workflows') this.bench = { ...this.bench, plan: this.flow.settings?.suggestion ? '·new' : '·now', at: null, adding: null, naming: false, drop: false }
    if (page === 'town') { this.chosen = this.flow.info?.id ?? null; this.townKey = '' }
    this.bodyKey = ''
    this.dirty = true
    this.grow()
  }

  /** Back to what happens now. */
  private now() {
    this.floor = null
    this.flow.select(null)
    this.scene.look(0)
  }
  private pick(id: string) {
    if (id === '·now' || id === this.floor) return this.now()
    const floor = this.floors.find(one => one.id === id)
    if (!floor) return
    this.floor = id
    this.flow.select(null)
    this.flow.select(floor.steps.at(-1)!)
    this.scene.show(id)
  }
  private plot(id: string) {
    if (this.page === 'town') {
      if (id !== this.flow.info?.id) void this.flow.api.showFlow(id)
      this.floor = null
      this.go('building')
    } else if (this.page === 'workflows') this.bench = { ...this.bench, plan: id, at: null, adding: null, naming: false, drop: false }
    else if (this.page === 'team') this.who = this.who === id ? null : (id as Who)
    this.dirty = true
  }

  private async do(what: string, v: string) {
    const { flow } = this
    const { api } = flow
    const st = flow.settings
    const bench = this.bench
    this.dirty = true
    const told = async (done: Promise<{ error?: string; kept?: string } | undefined>) => {
      const result = await done
      if (result?.error) flow.say(result.error)
      else if (result?.kept) flow.say(`your steps are saved as “${result.kept}”`)
      return !result?.error
    }
    switch (what) {
      case 'page': return this.go(v as Page)
      case 'tab-open': return flow.selectTab(v)
      case 'tab-close': return flow.closeTab(v)
      case 'pause': return void flow.togglePause()
      case 'now': return this.now()
      case 'step':
        this.go('building')
        this.floor = this.floors.find(one => one.steps.includes(v))?.id ?? null
        flow.pinned = null
        flow.select(v)
        if (this.floor) this.scene.show(this.floor)
        return
      case 'agent': return v === 'you' ? undefined : flow.setPane(v as Lane as 'claude')
      case 'tab': return flow.setTab(v as typeof flow.tab)
      case 'gate': {
        const gate = flow.frame().gate
        return gate ? this.answer(gate, v as GateAnswer) : undefined
      }
      case 'stop': return void api.stop(v as 'codex')
      case 'send': return this.enter()
      case 'to':
        if (this.page === 'workflows') { const all = ['claude', 'codex', 'gemini'] as const; this.shaper = all[(all.indexOf(this.shaper) + 1) % 3]! }
        else { flow.cycleTarget(); this.field.value = flow.input; this.grow() }
        this.field.focus()
        return
      case 'ask': this.go('building'); return flow.askAgent(v as 'codex')
      case 'size-open': this.go('workflows'); this.bench = { ...this.bench, plan: '·now', size: v as Size }; return
      // ---- workflows
      case 'size': this.bench = { ...bench, size: v as Size, at: null, adding: null }; return
      case 'part': this.bench = { ...bench, at: bench.at === Number(v) ? null : Number(v), adding: null }; return
      case 'add': this.bench = { ...bench, adding: Number(v), at: null }; return
      case 'add-kind': {
        const at = bench.adding!
        this.edit(parts => parts.splice(at + 1, 0, fresh(v as StepKind)))
        this.bench = { ...bench, adding: null, at: at + 1 }
        return
      }
      case 'who': return this.edit(parts => {
        const part = parts[bench.at!]
        if (!part) return
        const lane = v as Lane
        const has = part.who.includes(lane)
        // somebody always does it
        if (has && part.who.length === 1) return
        part.who = (['claude', 'gemini', 'codex'] as const).filter(one => (one === lane ? !has : part.who.includes(one)))
      })
      case 'codex': return this.edit(parts => { const part = parts[bench.at!]; if (part) part.codex = v as 'one' })
      case 'rounds': return this.edit(parts => { const part = parts[bench.at!]; if (part) part.rounds = v === '2' ? 2 : 1 })
      case 'gate-set': return this.edit(parts => { const part = parts[bench.at!]; if (part) part.gate = v as 'yes' })
      case 'move': {
        const at = bench.at!
        const to = at + Number(v)
        const count = this.steps(bench.size).length
        if (to < 1 || to > count - 2) return
        this.edit(parts => { const [part] = parts.splice(at, 1); if (part) parts.splice(to, 0, part) })
        this.bench = { ...bench, at: to }
        return
      }
      case 'drop-part':
        this.edit(parts => parts.splice(bench.at!, 1))
        this.bench = { ...bench, at: null }
        return
      case 'plan-use':
        if (await told(api.usePlan(v))) this.bench = { ...this.bench, at: null }
        this.dirty = true
        return
      case 'plan-name': this.bench = { ...bench, naming: true }; requestAnimationFrame(() => requestAnimationFrame(() => this.body.querySelector<HTMLInputElement>('[data-in="plan-name"]')?.focus())); return
      case 'plan-save': {
        const name = this.body.querySelector<HTMLInputElement>('[data-in="plan-name"]')?.value ?? ''
        const result = await api.savePlan(name)
        if (result.error) return flow.say(result.error)
        this.bench = { ...this.bench, naming: false, plan: result.name ?? '·now' }
        this.dirty = true
        return
      }
      case 'plan-drop':
        // asked once more on the same button
        if (!bench.drop) { this.bench = { ...bench, drop: true }; return }
        if (await told(api.removePlan(v))) this.bench = { ...this.bench, plan: '·now', drop: false }
        this.dirty = true
        return
      case 'take': case 'leave':
        await told(api.shapeAnswer(what === 'take', Number(v)))
        this.bench = { ...this.bench, plan: '·now', at: null }
        this.dirty = true
        return
      case 'shape-stop': return void api.shapeStop()
      // ---- the three, the settings
      case 'account': return void api.codexAccountNext()
      case 'mode': return void api.setMode(v)
      case 'out': {
        const p = st?.pets?.prefs
        if (!p) return
        const girl = v as Who
        const out = !p.on ? [girl] : p.out.includes(girl) ? p.out.filter(one => one !== girl) : [...p.out, girl]
        return void api.petsSet({ on: out.length > 0, out })
      }
      case 'pet': {
        const p = st?.pets?.prefs
        const key = v as 'on' | 'quiet'
        return p ? void api.petsSet({ [key]: !p[key], ...(key === 'on' && !p.on && !p.out.length ? { out: ['claude', 'gpt', 'gemini'] } : {}) } as DeskPatch) : undefined
      }
      case 'size-by': {
        const [key, by] = v.split(':') as [keyof Prefs['size'], string]
        const now = st?.pets?.prefs.size[key]
        return now === undefined ? undefined : this.size(key, now + Number(by) * 10)
      }
      case 'folder': return void api.pickFolder()
      case 'recent': return void api.setWorkdir(v)
      case 'look': return void flow.setTheme(v as Theme)
      case 'pane': return st && st.pane !== v ? void api.paneToggle() : undefined
      case 'companion': return void api.companionSet(v as Settings['companion'])
      case 'pin': return void api.pin()
    }
  }

  private set(what: string, value: string) {
    const { api } = this.flow
    if (what === 'model') void api.setModel(value)
    if (what === 'effort-codex') void api.setEffort('codex', value || null)
    if (what === 'effort-gemini') void api.setEffort('gemini', value || null)
    if (what === 'keys') void api.petsSet({ keys: (value || null) as Prefs['keys'] })
    if (what === 'rest') void api.petsSet({ rest: Number(value) })
  }

  private size(key: string, value: number) {
    const st = this.flow.settings
    if (!st?.pets) return
    const next = clamp(Math.round(value), 72, 480)
    // shown at once; the main process hears it too
    st.pets.prefs.size[key as Who] = next
    void this.flow.api.petsSet({ size: { [key]: next } as unknown as Prefs['size'] })
    this.fit()
  }

  // ---- the steps

  private steps(size: Size): Part[] {
    return (this.local ?? this.flow.settings?.workflow)?.sizes[size] ?? []
  }
  private edit(change: (parts: Part[]) => void) {
    const from = this.local ?? this.flow.settings?.workflow
    if (!from) return
    const next = structuredClone(from)
    change(next.sizes[this.bench.size])
    this.local = normalizeWorkflow(next)
    this.bench = { ...this.bench, plan: '·now' }
    this.dirty = true
    const mine = ++this.saving
    void this.flow.saveWorkflow(this.local).finally(() => {
      if (mine === this.saving) this.local = null
      this.dirty = true
    })
  }

  private async shape() {
    const { flow } = this
    if (flow.settings?.shaping) return
    const result = await flow.api.shape(this.shaper, this.field.value)
    if (result.error) return flow.say(result.error)
    this.field.value = ''
    this.wish = ''
    this.grow()
  }

  // ---------------------------------------------------------------- drawing

  private fit() {
    const w = innerWidth
    const h = innerHeight
    const card = w < 1000 ? 320 : 372
    this.el.style.setProperty('--card', `${card}px`)
    const team = this.flow.settings?.pets?.prefs
    const scale = scaleFor(team?.size.team ?? 190, w - card - 20)
    this.scene.fit(w - card - 20, h, scale)
    this.dirty = true
  }

  render() {
    const flow = this.flow
    const t = Date.now() / 1000
    if (flow.stepsOpen) { flow.stepsOpen = false; this.go('workflows') }
    if (flow.pane === 'settings') { flow.pane = 'detail'; this.go('settings') }
    const { on, sink } = this.onRoof
    const stands = on && this.onRoof.flow === flow.info?.id
    if (stands !== this.scene.manned) { this.scene.manned = stands; this.dirty = true }
    this.scene.setSink(stands ? sink : 0)
    const due = this.dirty || t >= this.next
    if (due) {
      this.dirty = false
      this.next = t + 0.5
      this.draw(flow.frame(t))
      this.papers = ['.hz-card', '.hz-box', '.hz-nav'].flatMap(name => {
        const at = document.querySelector(name)?.getBoundingClientRect()
        return at && at.width ? [[at.left, at.top, at.right, at.bottom].map(Math.round) as Papers[number]] : []
      })
    }
    this.scene.render(t)
    const roof = this.roof
    const told = JSON.stringify([roof, this.papers])
    if (told !== this.roofTold) {
      this.roofTold = told
      void flow.api.roof(roof, this.papers).catch(() => undefined)
    }
  }

  private draw(frame: Frame) {
    const flow = this.flow
    const st = flow.settings
    const { now } = frame
    this.el.dataset.page = this.page
    this.scene.setMode(this.page === 'building' || this.page === 'settings' ? 'building' : 'street')
    if (st?.pets) this.fitTo(st.pets.prefs.size.team)
    // an AI's suggestion has come
    const offer = st?.suggestion ? `${st.suggestion.who}${st.suggestion.t}` : ''
    if (offer !== this.offer) {
      if (offer && this.offer !== null) {
        if (this.page === 'workflows') this.bench = { ...this.bench, plan: '·new', at: null, adding: null }
        else flow.say(`${NAME[st!.suggestion!.who]} suggests a workflow`)
      } else if (!offer && this.bench.plan === '·new') this.bench = { ...this.bench, plan: '·now' }
      this.offer = offer
    }
    // ---- the bar
    put(this.tabs, flow.tabs.length > 1 || flow.tabs.some(tab => tab.flow) ? flow.tabs.map(tab => `<div class="tab ${tab.mark}${tab.active ? ' on' : ''}"><button data-do="tab-open" data-v="${esc(tab.key)}" title="${esc(tab.workdir)}"><i></i><span>${esc(tab.title || tab.folder)}</span></button>${tab.flow ? `<button class="x" data-do="tab-close" data-v="${esc(tab.key)}" aria-label="Close">${ICON.close}</button>` : ''}</div>`).join('') : '')
    put(this.nav, PAGES.map(([page, word]) => `<button data-do="page" data-v="${page}" class="${page === this.page ? 'on' : ''}"${page === this.page ? ' aria-current="page"' : ''}>${word}${page === 'workflows' && st?.suggestion ? '<b></b>' : ''}</button>`).join(''))
    // ---- the place
    this.building(frame)
    if (this.page === 'town') this.drawTown(now)
    if (this.page === 'workflows' && st) this.drawStreet(st)
    if (this.page === 'team' && st) this.scene.setStreet((['claude', 'gpt', 'gemini'] as const).map(who => ({ id: who, name: who === 'gpt' ? 'GPT' : cap(who), note: st.pets?.prefs.on && st.pets.prefs.out.includes(who) ? 'On the desktop' : 'Here', makers: Array.from({ length: this.floors.filter(one => one.who.split('+').includes(who)).length }, () => who) })), this.who)
    // ---- the card
    this.drawCard(frame)
    this.drawBox(frame)
    const say = flow.notice && now - flow.notice.at < 4.5 ? flow.notice.text : ''
    if (say) put(this.toast, esc(cap(say)))
    this.toast.classList.toggle('on', Boolean(say))
  }
  private fitTo(size: number) {
    const scale = scaleFor(size, this.scene.width)
    if (Math.abs(scale - this.scene.scale) > 0.001) this.fit()
  }

  private building(frame: Frame) {
    const { flow } = this
    const { now, steps } = frame
    const over = flow.info?.state === 'done'
    const cast = castOf({ steps, over, paused: flow.paused, claude: null, runs: [], now })
    this.floors = cast.floors.map(floor => {
      const ids = floor.id.split('+')
      const first = Math.min(...ids.map(id => steps.get(id)?.t0 ?? floor.t))
      // a floor of several is called what the workflow calls that step
      const part = ids.length > 1 ? flow.settings?.workflow?.sizes[(flow.info?.size ?? 'large') as Size]?.[steps.get(ids[0]!)?.phase ?? -1] : undefined
      return { id: floor.id, who: floor.who, title: part ? part.label : cap(floor.title), note: floor.who === 'you' ? day(floor.t, now) : span(floor.t - first), steps: ids }
    })
    // whoever stands on the roof lays each floor herself: it is there once she has
    if (this.scene.manned && this.floors.length > this.onRoof.laid) this.floors.length = Math.max(0, this.onRoof.laid)
    if (this.floor && !this.floors.some(one => one.id === this.floor)) this.floor = null
    const gate = frame.gate
    const run = frame.running
    const site = over || !flow.info ? null
      : gate ? { who: 'you', title: cap(gate.title), note: gate.noAuto ? 'Your yes is needed' : flow.paused ? 'Paused' : `Your turn · ${gateLeft(gate, now) ?? ''} s`, steps: [gate.id], part: 0, asks: true }
      : run.length ? { who: together(run.map(one => one.lane)), title: cap(run[0]!.title), note: `${flow.paused ? 'Paused' : makers(together(run.map(one => one.lane)))} · ${span(now - Math.min(...run.map(one => one.t0)))}`, steps: run.map(one => one.id), part: part(run, now), asks: false }
      : null
    const next = { key: flow.info?.id ?? '', name: flow.info?.title ?? '', floors: this.floors, site, over }
    const chosen = this.floor
    if (chosen !== this.scene.chosen) { this.scene.chosen = chosen; this.scene.setBuilding(next) }
    const key = JSON.stringify([next.key, over, this.floors])
    if (key !== this.sceneKey) { this.sceneKey = key; this.scene.setBuilding(next) }
    else this.scene.refresh(next)
  }
  private sceneKey = ''
  private offer: string | null = null

  private drawTown(now: number) {
    const key = this.flow.flows.map(one => `${one.id}:${one.state}`).join() + (this.flow.info?.id ?? '') + this.floors.length
    if (key !== this.townKey) {
      this.townKey = key
      void this.flow.api.town().then(town => { this.town = town; this.dirty = true }, () => undefined)
    }
    this.scene.setStreet(this.town.map(one => ({ id: one.id, name: one.title, note: one.done ? day(one.t, now) : 'At work', makers: one.makers, ...(one.done ? {} : { mark: 'open' as const }) })), this.flow.info?.id ?? null)
  }

  private drawStreet(st: Settings) {
    const { size, plan } = this.bench
    const use = this.local ?? st.workflow
    if (!use) return
    const named = nameNow({ ...st, workflow: use })
    const rise = (workflow: Workflow) => workflow.sizes[size].slice(1).map(one => together(one.who))
    const plots: Plot[] = []
    if (st.suggestion) plots.push({ id: '·new', name: 'Suggested', note: NAME[st.suggestion.who], makers: rise(st.suggestion.workflow), mark: 'new' })
    if (!named) plots.push({ id: '·now', name: 'Yours', note: 'In use', makers: rise(use), mark: 'on' })
    for (const one of [...(st.plans ?? []), ...READY]) plots.push({ id: one.name, name: one.name, note: one.name === named ? 'In use' : `${one.workflow.sizes[size].length} steps`, makers: rise(one.workflow), ...(one.name === named ? { mark: 'on' as const } : {}) })
    this.scene.setStreet(plots, plan === '·now' ? (named ?? '·now') : plan)
  }

  private drawCard(frame: Frame) {
    const { flow } = this
    const st = flow.settings
    const now = frame.now
    const step = frame.focusId ? frame.steps.get(frame.focusId) : undefined
    const own = this.page === 'building'
    put(this.head, own && flow.info ? `<div class="job"><b>${esc(flow.info.title)}</b>${this.floor || flow.pinned || flow.pane !== 'detail' ? '<button class="btn thin" data-do="now">Now</button>' : ''}<button class="round${flow.paused ? ' on' : ''}" data-do="pause" aria-label="${flow.paused ? 'Resume' : 'Pause'}" title="${flow.paused ? 'Resume' : 'Pause'}"${flow.info.state === 'done' ? ' hidden' : ''}>${flow.paused ? ICON.play : ICON.pause}</button></div>${pathCard(flow, frame)}` : '')
    let html = ''
    let key: string = this.page
    if (!st) html = ''
    else if (this.page === 'settings') html = settingsCard(st)
    else if (this.page === 'team') { html = this.who ? whoCard(st, this.who, now) : allCard(st); key += this.who }
    else if (this.page === 'workflows') { html = planCard(this.local ? { ...st, workflow: this.local } : st, this.bench); key += this.bench.plan + this.bench.size }
    else if (this.page === 'town') html = `<h2>${this.town.length === 1 ? 'One building' : `${this.town.length} buildings`}</h2><div class="list">${this.town.slice().reverse().map(one => `<button class="item" data-plot="${esc(one.id)}"><b>${esc(cap(one.title))}</b><em>${one.done ? day(one.t, now) : 'At work'} · ${one.makers.length} floors</em></button>`).join('')}</div>`
    else if (flow.pane === 'claude' || flow.pane === 'codex' || flow.pane === 'gemini') { html = agentCard(frame, flow.pane); key += flow.pane }
    else if (step) { html = stepCard(flow, frame, step, this.mates(step, frame)); key += step.id + flow.tab }
    else html = flow.info ? '<p class="none">The first step opens here</p>' : emptyCard(st)
    const same = key === this.bodyKey
    // a field someone types in, or a list being opened, is not pulled away
    const busy = document.activeElement
    if (same && busy instanceof HTMLElement && this.body.contains(busy) && /^(INPUT|SELECT)$/.test(busy.tagName) && busy.dataset.in !== undefined) return
    if (same && busy instanceof HTMLElement && this.body.contains(busy) && (busy.dataset.range || busy.tagName === 'SELECT')) { this.times(frame, step); return }
    const top = this.body.scrollTop
    const focus = same && busy instanceof HTMLElement && this.body.contains(busy) ? `[data-do="${busy.dataset.do}"]${busy.dataset.v ? `[data-v="${CSS.escape(busy.dataset.v)}"]` : ''}` : ''
    if (put(this.body, html)) {
      if (!same) {
        this.bodyKey = key
        this.body.scrollTop = 0
        this.atEnd = true
        this.body.classList.remove('in')
        void this.body.offsetWidth
        this.body.classList.add('in')
      } else {
        this.body.scrollTop = this.atEnd && step?.state === 'running' ? this.body.scrollHeight : top
        if (focus) this.body.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
      }
    }
    this.times(frame, step)
  }

  /** The parts that count seconds, without touching the rest. */
  private times(frame: Frame, step: Step | undefined) {
    if (this.page !== 'building' || !step) return
    const when = this.body.querySelector('.when')
    if (when && step.state !== 'failed') when.textContent = step.state === 'running' ? span(frame.now - step.t0) : step.t1 !== undefined ? span(step.t1 - step.t0) : ''
    const fuse = this.body.querySelector<HTMLElement>('.fuse')
    const left = fuse && gateLeft(step, frame.now)
    if (fuse && typeof left === 'number' && typeof step.wait === 'number') {
      ;(fuse.firstElementChild as HTMLElement).style.transform = `scaleX(${clamp(left / step.wait, 0, 1)})`
      fuse.lastElementChild!.textContent = `${left} s`
    }
  }

  /** The steps of the same floor, or all at work together now. */
  private mates(step: Step, frame: Frame): Step[] {
    const floor = this.floors.find(one => one.steps.includes(step.id))
    if (floor) return floor.steps.map(id => frame.steps.get(id)).filter((one): one is Step => Boolean(one))
    return frame.running.some(one => one.id === step.id) ? [...frame.running].sort((a, b) => 'claude codex gemini'.indexOf(a.lane) - 'claude codex gemini'.indexOf(b.lane)) : [step]
  }

  private drawBox(frame: Frame) {
    const { flow } = this
    const st = flow.settings
    const shaping = this.page === 'workflows'
    const show = shaping || (this.page === 'building' && Boolean(st?.workdir))
    this.box.classList.toggle('off', !show)
    if (!show) return
    const to = shaping ? this.shaper : flow.target()
    const button = this.box.querySelector<HTMLElement>('.to')!
    button.className = `to ${girl(to)}`
    put(button, `<b class="${girl(to)}"></b>${NAME[to]}`)
    const busy = shaping && st?.shaping
    this.field.placeholder = busy ? `${NAME[st!.shaping!.who]} is shaping it · ${span(frame.now - st!.shaping!.since)}`
      : shaping ? 'How should your work go?'
      : to !== 'claude' ? `Ask ${NAME[to]}`
      : frame.gate && !frame.gate.noAuto ? 'Change something in it'
      : flow.info && flow.info.state !== 'done' ? 'Tell Claude' : 'What should we build?'
    this.field.disabled = Boolean(busy)
    const go = this.box.querySelector<HTMLElement>('.go')!
    go.dataset.do = busy ? 'shape-stop' : 'send'
    go.setAttribute('aria-label', busy ? 'Stop' : 'Send')
    put(go, busy ? ICON.close : ICON.send)
    go.classList.toggle('ready', Boolean(busy) || Boolean(this.field.value.trim()))
  }
}

/** How much of the floor stands: what the meter says, else more and more slowly with time. */
function part(run: readonly Step[], now: number): number {
  const known = run.map(one => one.meter).filter((m): m is [number, number, string] => Boolean(m && m[1]))
  if (known.length) return clamp(known.reduce((sum, m) => sum + m[0] / m[1], 0) / known.length, 0.04, 0.96)
  const age = now - Math.min(...run.map(one => one.t0))
  return 0.06 + 0.8 * (1 - Math.exp(-age / 420))
}
const fresh = (kind: StepKind): Part => ({
  kind, label: KIND[kind],
  who: kind === 'decide' ? ['you'] : kind === 'build' ? ['claude'] : kind === 'review' ? ['gemini'] : ['claude'],
  ...(kind === 'decide' ? { gate: 'timed' as const } : {}), ...(kind === 'review' ? { rounds: 1 as const } : {}),
})
