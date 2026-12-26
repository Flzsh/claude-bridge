// The building look: one painted place, and one sheet of paper beside it with a tab for each of its
// pages. Four places share the picture: the building of the workflow on screen, the town of every
// workflow here, the street of workflows to choose from, and the three who do the work. It draws only
// what changed and sleeps in between; the flow and the actions are flow/controller.ts.
import { castOf } from '../../../../core/cast'
import type { Size } from '../../../../core/console'
import type { Lane, Step } from '../../../../core/flow'
import { freeName, type Plan } from '../../../../core/plans'
import { type Lead, leadOf, LEADS, normalizeWorkflow, type Step as Part, type StepKind, withLead, type Workflow } from '../../../../core/workflow'
import type { DeskPatch, OnRoof, Papers, Prefs, Roof } from '../../pets/share'
import { ableHere, gateLeft, leftWords, lostWord, stopped, type Flow, type Frame, type GateAnswer, type House, type Settings, type Theme } from '../flow/controller'
import { tabKey } from '../flow/tabs'
import { cap, day, esc, girl, ICON, make, makers, NAME, part, put, roomOf, setAttr, span, together } from './bits'
import { agentCard, allCard, answersTo, askCard, doneCard, fellBeside, folderCard, freshStep, fell, lastWork, nameNow, newCard, openingCard, pathCard, planCard, planOf, plansOf, settingsCard, stampOf, startCard, sentCard, stepCard, townCard, whoCard, type Bench, type Sheet, type Who } from './cards'
import { fitted } from './fit'
import { calm, EASE, glide } from './motion'
import { inked, stamp, way } from './paper'
import { Scene, type FloorView, type Plot, type SiteView } from './scene'
import { Signs } from './signs'

export type Page = 'building' | 'town' | 'workflows' | 'team' | 'settings'
const PAGES: readonly (readonly [Page, string])[] = [['building', 'Building'], ['town', 'Town'], ['workflows', 'Workflows'], ['team', 'Team'], ['settings', 'Settings']]
const orderOf = (page: Page) => PAGES.findIndex(([one]) => one === page)
const inStreet = (page: Page) => page === 'town' || page === 'workflows' || page === 'team'
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
/** How large the building is drawn: with room beside it for the signs and over it for whoever works. In a tall window
 * both the rooms and the number of floors in sight grow. The team's own size makes it smaller or larger, as far as there is room. */
const scaleFor = (team: number, width: number, height: number) => {
  const room = (width - 204) / (720 + 472)
  return clamp((team / 190) * Math.min(room, Math.min(height, Math.sqrt(height * 780)) / 1700), 0.2, Math.max(0.2, Math.min(0.9, room)))
}
const BENCH: Bench = { plan: '·now', size: 'large', at: null, adding: null, naming: false, drop: false, draft: null }
const THREE: readonly Who[] = ['claude', 'gpt', 'gemini']
/** "Claude failed": whose work was lost, in few words; nothing when nobody's was. */
const lostBy = (fallen: readonly Step[]) => (fallen.length ? `${makers(together(fallen.map(one => one.lane)))} failed` : '')

export class HouseView {
  page: Page = 'building'
  /** The page whose place is on screen; another one comes in with a movement. */
  private shown: Page | null = null
  private readonly el: HTMLElement
  private readonly scene: Scene
  private readonly signs: Signs
  private readonly nav: HTMLElement
  private readonly card: HTMLElement
  private readonly paper: HTMLElement
  private readonly head: HTMLElement
  private readonly body: HTMLElement
  private readonly foot: HTMLElement
  private readonly box: HTMLElement
  private readonly after: HTMLElement
  private readonly field: HTMLTextAreaElement
  private readonly toast: HTMLElement
  private readonly off: (() => void)[] = []
  private due = true
  private get dirty() { return this.due }
  private set dirty(due: boolean) {
    this.due = due
    if (due) this.wake()
  }
  private next = 0
  /** The floor chosen by hand; null follows the work. */
  private floor: string | null = null
  private floors: FloorView[] = []
  private bench: Bench = BENCH
  /** The editor's own copy while saves are on their way, so quick edits build on each other. */
  private local: Workflow | null = null
  private saving = 0
  private who: Who | null = null
  private unfolded = false
  private pressed = false
  private town: House[] = []
  private townKey = ''
  /** The workflow chosen in the town, on a board or by its key, until its building is the one on screen. `from`: the one before; without an id it is whichever comes next. */
  private entering: { id?: string | null; from: string | null; at: number } | null = null
  /** The review answered here: its stamp stays a moment, whatever comes next. */
  private answered: { step: Step; at: number; t: number; word: string } | null = null
  /** Who shapes a workflow from words: the main AI, or the one picked for it. */
  private shaperPick: Lead | null = null
  private get shaper(): Lead { return this.shaperPick ?? leadOf(this.flow.settings?.workflow) }
  /** When Stop was pressed once, in ms, and for which workflow: a second press within four seconds stops that one. */
  private stopAsked = { flow: '', at: 0 }
  private get stopSure(): boolean { return this.stopAsked.flow === (this.flow.info?.id ?? '') && Date.now() - this.stopAsked.at < 4000 }
  private wish = ''
  private sheetKey = ''
  private sheetAt: readonly [number, number] = [0, 0]
  private grown: Animation | null = null
  private atEnd = true

  constructor(root: HTMLElement, private readonly flow: Flow, private readonly wake: () => void) {
    this.el = make('div', 'house', root)
    this.scene = new Scene(this.el, wake)
    this.signs = new Signs(make('div', 'hz-tabs', this.el))
    this.card = make('section', 'hz-card', this.el)
    this.nav = make('nav', 'hz-nav', this.card)
    this.nav.innerHTML = PAGES.map(([page, word]) => `<button data-do="page" data-v="${page}"><span>${word}</span></button>`).join('')
    // drawn on the outside, cut off on the inside, so that its soft shadow can be a layer of its own
    this.paper = make('div', 'hz-in', make('div', 'hz-paper', this.card))
    this.head = make('header', 'hz-head', this.paper)
    this.body = make('div', 'hz-body', this.paper)
    this.foot = make('div', 'hz-foot', this.paper)
    this.box = make('div', 'hz-box', this.paper)
    this.box.innerHTML = `<button class="to" data-do="to"></button><textarea rows="1" spellcheck="false" aria-label="Message"></textarea><button class="go" data-do="send" aria-label="Send">${ICON.send}</button>`
    this.after = make('div', 'hz-after', this.paper)
    this.toast = make('div', 'hz-toast', this.el)
    this.toast.setAttribute('role', 'status')
    this.field = this.box.querySelector('textarea')!
    flow.choice = -1
    this.wire()
    this.off.push(flow.api.on('roof', how => { this.onRoof = how as OnRoof; this.dirty = true }))
    this.fit()
    if (flow.stepsOpen) { this.page = 'workflows'; flow.stepsOpen = false }
  }

  destroy() {
    for (const undo of this.off) undo()
    this.flow.choice = -1
    void this.flow.api.roof(null, null).catch(() => undefined)
    this.scene.destroy()
    this.el.remove()
    delete document.documentElement.dataset.sky
  }

  /** Where the figures may stand in this window: the middle of the roof, and how large a floor is there. */
  private get roof(): Roof | null {
    const { scene, flow } = this
    if (scene.mode !== 'building' || scene.turning || !flow.info || flow.info.state === 'done') return null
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
    this.off.push(flow.onBox(() => { this.go('building', true); this.write() }))
    on(window, 'resize', () => this.fit())
    // the page is drawn before its window shows: the caret stands on the empty lines as soon as somebody looks
    on(window, 'focus', () => requestAnimationFrame(() => { if (this.box.classList.contains('big') && document.activeElement === document.body) this.write() }))
    on(this.el, 'click', event => {
      const target = event.target as HTMLElement
      // a press anywhere else puts the list of the boards away
      if (this.signs.open && !target.closest('.hz-rest, .rest')) { this.signs.open = false; this.dirty = true }
      const hit = target.closest<HTMLElement>('[data-do]')
      if (hit) return void this.do(hit.dataset.do!, hit.dataset.v ?? '')
      const floor = target.closest<HTMLElement>('[data-floor]')
      if (floor) return this.pick(floor.dataset.floor!)
      const plot = target.closest<HTMLElement>('[data-plot]')
      if (plot) return this.plot(plot.dataset.plot!)
    })
    // what is being pressed is not drawn anew under the finger: its click would be lost
    on(this.paper, 'pointerdown', () => { this.pressed = true })
    for (const over of ['pointerup', 'pointercancel', 'blur'] as const) on(window, over, () => { if (this.pressed) setTimeout(() => { this.pressed = false; this.dirty = true }) })
    // a middle click closes a tab, as in a browser
    on(this.el, 'auxclick', event => {
      const tab = (event.target as HTMLElement).closest('.hz-tab, .hz-rest .item')?.querySelector<HTMLElement>('.x')
      if (event.button === 1 && tab) flow.closeTab(tab.dataset.v!)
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
      else {
        // whom it is for stands before the line; a name typed in front of it goes there
        const text = this.field.value.replace(/\n/g, ' ')
        const to = this.big ? '' : flow.input.slice(0, flow.input.length - flow.words.length)
        flow.typed(/^@(codex|gemini|claude)\b/i.test(text) ? text : to + text, flow.frame().gate)
        this.show()
      }
      this.dirty = true
    })
    // whoever starts to write into a review has the time for it
    on(this.field, 'pointerdown', () => { if (this.page === 'building') void flow.holdForSteer(flow.frame().gate) })
    // (the line is empty on the other pages, but what was begun for the review is kept)
    on(this.field, 'blur', () => { if (!flow.words.trim()) void flow.release() })
    on(this.field, 'keydown', event => {
      if (event.key === 'Tab' && !(event.ctrlKey || event.metaKey || event.shiftKey)) {
        // through whoever can be told, and then on to the next control
        if (this.toNext()) event.preventDefault()
      } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); this.enter() }
      // nothing left of a question but whom it is for: that goes too
      else if (event.key === 'Backspace' && !this.field.value && flow.input && this.page !== 'workflows') this.clear()
    })
    on(window, 'keydown', event => this.key(event))
    on(this.body, 'scroll', () => this.edges())
  }

  private key(event: KeyboardEvent) {
    const flow = this.flow
    const used = tabKey(event, flow)
    if (used) {
      // a workflow by its key leads where its board leads: to its building
      this.signs.open = false
      if (used === 'other') this.walkTo()
      else if (used === 'same') this.go('building')
      return
    }
    if (event.key === 'Escape' && this.signs.open) { this.signs.open = false; this.dirty = true; return }
    const ctrl = event.ctrlKey || event.metaKey
    const target = event.target as HTMLElement
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName ?? '')
    const own = target === this.field
    if (ctrl && event.key.toLowerCase() === 'p') { event.preventDefault(); void flow.togglePause() }
    else if (ctrl && event.key.toLowerCase() === 't') { event.preventDefault(); void flow.nextTheme() }
    else if (ctrl && event.key === ',') { event.preventDefault(); this.go('settings') }
    else if (event.key === 'Escape') {
      if (typing && !own) target.blur()
      if (this.bench.naming || this.bench.adding !== null || this.bench.at !== null) { this.bench = { ...this.bench, naming: false, adding: null, at: null } }
      else if (own && (this.page === 'workflows' ? this.wish : flow.input)) this.clear()
      else if (this.page === 'team' && this.who) this.who = null
      else if (this.page !== 'building') this.go('building')
      else if (this.floor || flow.pinned) this.now()
      else if (flow.pane !== 'detail') flow.setPane('detail')
      else if (own) this.field.blur()
      this.dirty = true
    } else if (event.key === 'Enter' && target.dataset?.in === 'plan-name') { event.preventDefault(); void this.do('plan-save', '') }
    else if ((!typing || (own && !this.field.value)) && this.page === 'building') {
      const gate = flow.frame().gate
      if (gate && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        const count = answersTo(gate).length
        flow.choice = event.key === 'ArrowRight' ? (flow.choice + 1) % count : (Math.max(0, flow.choice) - 1 + count) % count
        this.field.focus()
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
      // an empty line answers a review with the answer the arrows chose; nothing chosen, nothing happens
      if (frame.gate && flow.choice >= 0 && flow.target() === flow.lead) this.answer(frame.gate, answersTo(frame.gate)[flow.choice]!.answer)
      else this.field.focus()
      return
    }
    const gate = frame.gate
    const review = flow.toReview(gate)
    if (review) this.stamped(gate!, 'steer')
    void flow.send(gate).then(sent => {
      if (review && !sent) this.answered = null
      this.show()
      this.dirty = true
    })
    this.field.value = ''
    this.grow()
  }
  private clear() {
    if (this.page === 'workflows') { this.wish = ''; this.field.value = ''; this.grow() }
    else { this.flow.clear(); this.show() }
  }
  private get big(): boolean { return this.box.classList.contains('big') }
  /** The line holds what is written, and no more: whom it is for stands before it. Only the empty lines of a new building have no such place. */
  private show() {
    if (this.page === 'workflows') return
    const words = this.big ? this.flow.input : this.flow.words
    // (a line break in it goes out as a space)
    if (this.field.value.replace(/\n/g, ' ') === words) return
    this.field.value = words
    this.grow()
  }
  private grow() {
    this.field.style.height = '0'
    const { big } = this
    this.field.style.height = `${clamp(this.field.scrollHeight, big ? 78 : 26, big ? 156 : 104)}px`
  }
  /** The caret into the line, behind what is there; `all`: what is there is marked, so the next key takes its place. */
  private write(all = false) {
    requestAnimationFrame(() => {
      this.show()
      this.field.focus()
      this.field.setSelectionRange(all ? 0 : this.field.value.length, this.field.value.length)
      this.grow()
    })
  }
  /** The next one to tell. False: that was the last, and it is the main AI's turn again. */
  private toNext(): boolean {
    const { flow } = this
    if (this.page === 'workflows') return false
    if (this.big || !flow.input.trim()) return false
    flow.cycleTarget()
    this.dirty = true
    return flow.target() !== flow.lead
  }

  private answer(gate: Step, answer: GateAnswer) {
    this.stamped(gate, answer)
    void this.flow.answer(gate, answer).then(taken => {
      if (!taken) this.answered = null
      this.dirty = true
    })
  }
  private stamped(step: Step, answer: GateAnswer) {
    this.answered = { step, at: Date.now(), t: Date.now() / 1000, word: stampOf(step, answer) }
    setTimeout(() => { this.dirty = true }, 720)
    this.dirty = true
  }

  /** `stays`: whose page it is there is set already. */
  go(page: Page, stays = false) {
    if (this.page === page) return
    // what is half typed stays with its page
    if (this.page === 'workflows') this.wish = this.field.value
    this.page = page
    if (page === 'workflows') this.field.value = this.wish
    else this.show()
    if (!stays) this.flow.pane = 'detail'
    if (page === 'workflows') this.bench = { ...this.bench, plan: this.flow.settings?.suggestion ? '·new' : this.bench.draft ? '·draft' : '·now', at: null, adding: null, naming: false, drop: false }
    this.entering = null
    this.dirty = true
    this.grow()
  }

  /** To the building of another workflow, as soon as it is the one on screen. */
  private walkTo(id?: string | null) {
    this.floor = null
    this.entering = { id, from: this.flow.info?.id ?? null, at: Date.now() / 1000 }
    this.dirty = true
  }
  private get there(): boolean {
    const { entering } = this
    const id = this.flow.info?.id ?? null
    return entering !== null && (entering.id === undefined ? id !== entering.from : id === entering.id)
  }

  /** Back to what happens now. */
  private now() {
    this.floor = null
    this.flow.select(null)
    this.scene.look(0)
  }
  private pick(id: string) {
    if (id === '·now' || id === this.floor) return this.now()
    // a floor that is only planned: its step is where the workflow is laid
    if (id.startsWith('·step')) {
      this.go('workflows')
      this.bench = { ...this.bench, plan: '·now', size: (this.flow.info?.size ?? 'large') as Size, at: parseInt(id.slice(5), 10) }
      return
    }
    const floor = this.floors.find(one => one.id === id)
    if (!floor) return
    this.floor = id
    this.flow.select(null)
    this.flow.select(floor.steps.at(-1)!)
    this.scene.show(id)
  }
  private plot(id: string) {
    if (this.page === 'town') {
      this.floor = null
      if (id === this.flow.info?.id) this.go('building')
      // the free lot is where the next one is built
      else if (id === '·lot') void this.do('build', '')
      else {
        // it is walked into once it is the one on screen
        this.walkTo(id)
        void this.flow.api.showFlow(id)
      }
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
      case 'page':
        if (v !== this.page) return this.go(v as Page)
        // the page itself again: back to its beginning
        if (v === 'building') this.now()
        if (v === 'team') this.who = null
        if (v === 'workflows') this.bench = { ...bench, plan: '·now', at: null, adding: null }
        return
      case 'see': this.go('building'); return this.now()
      case 'build': this.go('building'); return this.write()
      case 'tab-open': {
        const tab = flow.tabs.find(one => one.key === v)
        this.signs.open = false
        if (!tab || tab.active) this.go('building')
        else this.walkTo(tab.flow)
        return flow.selectTab(v)
      }
      case 'tab-rest': this.signs.open = !this.signs.open; return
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
      case 'answer-to': {
        void flow.holdForSteer(flow.frame().gate)
        const to = v === '?' ? '' : `${v}: `
        // what is written already stays; only a letter with nothing behind it makes way for the next
        const had = flow.input.replace(/(^|\s)\w{1,2}: *$/, '').trimEnd()
        if (!to || !` ${had}`.includes(` ${to}`)) flow.input = `${had}${had ? ' ' : ''}${to}`
        return this.write()
      }
      case 'send': return this.enter()
      case 'again':
        await flow.again()
        this.dirty = true
        return this.write(true)
      case 'to':
        if (this.page === 'workflows') this.shaperPick = LEADS[(LEADS.indexOf(this.shaper) + 1) % LEADS.length]!
        else flow.cycleTarget()
        this.field.focus()
        return
      case 'shaper': this.shaperPick = v as Lead; return
      case 'ask': this.go('building'); return flow.askAgent(v as Lead)
      case 'lead':
        // the steps in use change hands, also under a ready-made one's name
        if (await told(api.setLead(v as Lead))) { this.bench = { ...this.bench, plan: '·now', at: null, adding: null }; flow.leads(v as Lead) }
        this.dirty = true
        return
      case 'stop-lead':
        if (!this.stopSure) {
          this.stopAsked = { flow: flow.info?.id ?? '', at: Date.now() }
          setTimeout(() => { this.dirty = true }, 4050)
          this.dirty = true
          return
        }
        this.stopAsked = { flow: '', at: 0 }
        return void api.stopLead(flow.info?.id ?? '')
      case 'size-open': this.go('workflows'); this.bench = { ...this.bench, plan: '·now', size: v as Size }; return
      // ---- workflows
      case 'size': this.bench = { ...bench, size: v as Size, at: null, adding: null }; return
      case 'part': this.bench = { ...bench, at: bench.at === Number(v) ? null : Number(v), adding: null }; return
      case 'add': this.bench = { ...bench, adding: Number(v), at: null }; return
      case 'add-kind': {
        const at = bench.adding!
        this.edit((parts, lead) => parts.splice(at + 1, 0, freshStep(v as StepKind, lead)))
        this.bench = { ...this.bench, adding: null, at: at + 1 }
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
        const count = this.steps(bench.size)
        if (to < 1 || to > count - 2) return
        this.edit(parts => { const [part] = parts.splice(at, 1); if (part) parts.splice(to, 0, part) })
        this.bench = { ...this.bench, at: to }
        return
      }
      case 'drop-part':
        this.edit(parts => parts.splice(bench.at!, 1))
        this.bench = { ...this.bench, at: null }
        return
      case 'plan-use':
        if (await told(api.usePlan(v))) this.bench = { ...this.bench, plan: '·now', at: null }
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
      case 'by-hand': {
        const lead = leadOf(st?.workflow)
        const kept = this.keepDraft()
        if (!kept) return
        const start = (): Part[] => [freshStep('ask', lead), freshStep('build', lead), freshStep('ship', lead)]
        this.bench = { ...bench, plan: '·draft', at: null, adding: null, draft: { name: freeName('Mine', kept), workflow: normalizeWorkflow({ v: 1, ...(lead === 'claude' ? {} : { lead }), sizes: { small: start(), medium: start(), large: start() } }) } }
        return
      }
      case 'draft-drop': this.bench = { ...bench, plan: '·now', at: null, adding: null, draft: null }; return
      case 'draft-use': {
        if (!bench.draft || !st?.workflow) return
        const { name } = bench.draft
        // who the main one is stays as the owner set it
        const workflow = withLead(bench.draft.workflow, leadOf(st.workflow))
        const plans = [...(st.plans ?? [])]
        // hand-made steps nobody saved are kept first, as when a ready-made one is taken
        if (!nameNow(st)) {
          const kept = await api.savePlan(freeName('Mine', plans))
          if (kept.error || !kept.name) return flow.say(kept.error ?? 'that did not work')
          plans.push({ name: kept.name, workflow: st.workflow })
        }
        const put = await api.setWorkflow(workflow)
        if (put?.error) return flow.say(put.error)
        if (!nameNow({ ...st, plans, workflow })) await told(api.savePlan(freeName(name, plans)))
        this.bench = { ...this.bench, plan: '·now', at: null, adding: null, draft: null }
        this.dirty = true
        return
      }
      case 'take': case 'leave':
        await told(api.shapeAnswer(what === 'take', Number(v)))
        this.bench = { ...this.bench, plan: '·now', at: null }
        this.dirty = true
        return
      case 'shape-stop': return void api.shapeStop()
      // ---- the three, the settings
      case 'who-one': this.who = v as Who; return
      case 'who-all': this.who = null; return
      case 'fold': this.unfolded = !this.unfolded; return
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
    if (what === 'effort-claude') void api.setEffort('claude', value || null)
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

  /** Whether the bench holds the steps in use: a change to them counts at once. */
  private get used(): boolean {
    const { plan } = this.bench
    const st = this.flow.settings
    return plan === '·now' || (st !== null && plan !== '·new' && plan !== '·draft' && plan === nameNow(st))
  }
  private get laid(): Workflow | null {
    const st = this.flow.settings
    return this.used ? (this.local ?? st?.workflow ?? null) : st ? planOf(st, this.bench) : null
  }
  private steps(size: Size): number { return this.laid?.sizes[size].length ?? 0 }
  private edit(change: (parts: Part[], lead: Lead) => void) {
    const from = this.laid
    if (!from) return
    const next = structuredClone(from)
    change(next.sizes[this.bench.size], leadOf(next))
    this.dirty = true
    if (!this.used) {
      // one that is not in use stays as it is: the change is made on a copy, which counts once it is used
      const { plan, draft } = this.bench
      const same = plan === '·draft' && draft
      const kept = same ? [] : this.keepDraft()
      if (!kept) return
      this.bench = { ...this.bench, plan: '·draft', draft: { name: same ? draft.name : freeName(plan === '·new' ? 'Mine' : plan, kept), workflow: normalizeWorkflow(next), changed: true } }
      return
    }
    this.local = normalizeWorkflow(next)
    this.bench = { ...this.bench, plan: '·now' }
    const mine = ++this.saving
    void this.flow.saveWorkflow(this.local).finally(() => {
      if (mine === this.saving) this.local = null
      this.dirty = true
    })
  }

  /** Before another copy takes its place, one that was changed and never used is saved: then it is one of the
   * workflows, and none of the work is lost. Gives the workflows there are then; null: there is no room for it. */
  private keepDraft(): Plan[] | null {
    const plans = this.flow.settings?.plans ?? []
    const { draft } = this.bench
    if (!draft?.changed) return plans
    if (plans.length >= 24) { this.flow.say('twenty-four are saved already: use or drop the copy first'); return null }
    const name = freeName(draft.name, plans)
    void this.flow.api.savePlan(name, draft.workflow).then(result => this.flow.say(result.error ?? `kept as ${name}`), () => undefined)
    return [...plans, { name, workflow: draft.workflow }]
  }

  private async shape() {
    const { flow } = this
    if (flow.settings?.shaping) return
    if (!this.field.value.trim()) return this.field.focus()
    const result = await flow.api.shape(this.shaper, this.field.value)
    if (result.error) return flow.say(result.error)
    this.field.value = ''
    this.wish = ''
    this.bench = { ...this.bench, plan: '·add' }
    this.dirty = true
    this.grow()
  }

  // ---------------------------------------------------------------- drawing

  private fit() {
    const w = innerWidth
    const h = innerHeight
    const card = w < 1000 ? 320 : w < 1700 ? 372 : 420
    this.el.style.setProperty('--card', `${card}px`)
    const team = this.flow.settings?.pets?.prefs
    const scale = scaleFor(team?.size.team ?? 190, w - card - 20, h)
    this.scene.fit(w - card - 20, h, scale)
    this.dirty = true
  }

  /** Once a frame while anything moves. Returns how long nothing will, in ms. */
  render(): number {
    const flow = this.flow
    const t = Date.now() / 1000
    if (flow.stepsOpen) { flow.stepsOpen = false; this.go('workflows') }
    if (flow.pane === 'settings') { flow.pane = 'detail'; this.go('settings') }
    const { on, sink } = this.onRoof
    const stands = on && this.onRoof.flow === flow.info?.id
    if (stands !== this.scene.manned) { this.scene.manned = stands; this.dirty = true }
    this.scene.setSink(stands ? sink : 0)
    if (this.dirty || t >= this.next) {
      this.dirty = false
      const frame = flow.frame(t)
      this.next = this.nextAt(frame)
      this.draw(frame)
      const at = this.card.getBoundingClientRect()
      const street = this.scene.streetAt
      const { at: list } = this.signs
      this.papers = [[at.left - 4, at.top, at.right + 4, at.bottom].map(Math.round) as Papers[number], ...(list ? [list] : []), ...(street ? [street] : this.scene.siteAt)]
    }
    const moving = this.scene.render(t)
    const roof = this.roof
    const told = JSON.stringify([roof, this.papers])
    if (told !== this.roofTold) {
      this.roofTold = told
      void flow.api.roof(roof, this.papers).catch(() => undefined)
    }
    return moving || this.dirty ? 0 : Math.max(8, this.next * 1000 - Date.now())
  }

  /** When something on screen changes by itself: the next second of what is counted, else hardly ever. */
  private nextAt(frame: Frame): number {
    const { now, gate } = frame
    const st = this.flow.settings
    const notice = this.flow.notice
    const told = notice && now - notice.at < 4.5 ? notice.at + 4.51 : Infinity
    const left = gate && typeof gate.until === 'number' && !this.flow.paused ? (((gate.until - now) % 1) + 1) % 1 : 1
    const tick = this.entering ? 0.1 : gate ? Math.max(0.02, left + 0.005) : frame.running.length || st?.shaping || this.flow.asked || (st?.delivery && now - st.delivery.at < 600) ? 1 : 20
    return Math.min(told, now + tick)
  }

  private draw(frame: Frame) {
    const flow = this.flow
    const st = flow.settings
    const { now } = frame
    if (this.entering && (this.there || now - this.entering.at > 1)) { if (this.page === 'building') this.entering = null; else this.go('building') }
    this.el.dataset.page = this.page
    if (st?.pets) this.fitTo(st.pets.prefs.size.team)
    this.guests = Boolean(st?.pets?.prefs.on && st.pets.prefs.out.length && flow.info && flow.info.state !== 'done')
    this.scene.setGuests(this.guests)
    // an AI's suggestion has come
    const offer = st?.suggestion ? `${st.suggestion.who}${st.suggestion.t}` : ''
    if (offer !== this.offer) {
      if (offer && this.offer !== null) {
        if (this.page === 'workflows') this.bench = { ...this.bench, plan: '·new', at: null, adding: null }
        else flow.say(`${NAME[st!.suggestion!.who]} suggests a workflow`)
      } else if (!offer && this.bench.plan === '·new') this.bench = { ...this.bench, plan: '·now' }
      this.offer = offer
    }
    flow.hears(frame)
    // one that was answered here calls no more, though whoever asked may not have read it yet
    const told = flow.told(frame.gate)
    this.signs.draw(told ? flow.tabs.map(tab => (tab.active && tab.mark === 'wait' ? { ...tab, mark: 'work' as const } : tab)) : flow.tabs)
    // whoever leaves the page of one of the others finds what he had begun before
    const agent = flow.pane !== 'detail' && flow.pane !== 'settings'
    if (this.agent && !agent) flow.leave()
    if (!agent) flow.refill()
    this.agent = agent
    for (const el of this.nav.children as HTMLCollectionOf<HTMLElement>) {
      const page = el.dataset.v as Page
      el.classList.toggle('on', page === this.page)
      el.classList.toggle('calls', page === 'building' ? Boolean(frame.gate && !told) : page === 'workflows' ? Boolean(st?.suggestion) : false)
      setAttr(el, 'aria-current', page === this.page ? 'page' : 'false')
    }
    this.place(frame)
    this.drawCard(frame)
    // the stamp says it already
    if (this.answered && flow.notice && /^(approved|declined|change sent)$/.test(flow.notice.text)) flow.notice = null
    if (this.page === 'building') flow.hush()
    const say = flow.notice && now - flow.notice.at < 4.5 ? flow.notice.text.replace(/^✓ /, '').replace(/\b(claude|codex|gemini)\b/g, cap) : ''
    if (say) put(this.toast, esc(cap(say)))
    this.toast.classList.toggle('on', Boolean(say))
  }
  /** The page of one of the others is open. */
  private agent = false
  private fitTo(size: number) {
    const scale = scaleFor(size, this.scene.width, this.scene.height)
    if (Math.abs(scale - this.scene.scale) > 0.001) this.fit()
  }

  /** The picture of the page, and the way to it from the one before. */
  private place(frame: Frame) {
    const { scene, page, shown } = this
    const st = this.flow.settings
    const turn = shown !== page
    const id = this.flow.info?.id ?? ''
    const from = turn && shown === 'town' && page === 'building' ? scene.plotAt(id) : undefined
    if (turn) scene.leave()
    this.building(frame)
    this.loadTown()
    if (page === 'town') this.drawTown(frame.now)
    if (page === 'workflows' && st) this.drawStreet(st)
    if (page === 'team' && st) this.drawTeam(st, frame)
    if (!turn) return
    this.shown = page
    const way = shown === null ? 0 : Math.sign(orderOf(page) - orderOf(shown))
    if (shown === null || inStreet(shown) || inStreet(page)) scene.arrive(inStreet(page) ? 'street' : 'building', way, from ? 'into' : shown === 'building' && page === 'town' ? 'out' : null, from)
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
      const lost = lostBy(fellBeside(steps, ids[0]!))
      return { id: floor.id, who: floor.who, title: part ? part.label : cap(floor.title), note: floor.who === 'you' ? day(floor.t, now) : span(floor.t - first), steps: ids, ...(lost ? { by: `${lost} · ${makers(floor.who)}`, hurt: true } : {}) }
    })
    // whoever stands on the roof lays each floor herself: it is there once she has
    if (this.scene.manned && this.floors.length > this.onRoof.laid) this.floors.length = Math.max(0, this.onRoof.laid)
    if (this.floor && !this.floors.some(one => one.id === this.floor)) this.floor = null
    const { gate, running: run } = frame
    const told = flow.told(gate)
    // work that failed and was not taken up again stands there as it was left
    const last = lastWork(steps)
    const site: SiteView = over || !flow.info ? null
      : gate ? { who: 'you', title: cap(gate.title), note: told ? stampOf(gate, told) : gate.noAuto ? 'Your yes is needed' : flow.paused || gateLeft(gate, now) === null ? 'Your turn · held' : `Your turn · ${leftWords(gateLeft(gate, now)!)}`, steps: [gate.id], part: 0, state: told ? 'told' : 'asks' }
      : run.length ? { who: together(run.map(one => one.lane)), title: cap(run[0]!.title), note: [lostBy(fellBeside(steps, run[0]!.id)), flow.paused ? 'Paused' : makers(together(run.map(one => one.lane))), span(now - Math.min(...run.map(one => one.t0)))].filter(Boolean).join(' · '), steps: run.map(one => one.id), part: part(run, now), state: 'work', hurt: fellBeside(steps, run[0]!.id).length > 0 }
      : last?.state === 'failed' ? { who: girl(last.lane), title: cap(last.title), note: `${lostWord(last)} · ${NAME[last.lane]}`, steps: [last.id], part: part([last], last.t1 ?? now), state: stopped(last) ? 'told' : 'failed' }
      : null
    // the steps still to come stand over it as they are planned; where the girls work there is the air for them
    const st = flow.settings
    const plans = st?.workflow ? fitted(withLead(st.workflow, flow.lead).sizes[(flow.info?.size ?? 'large') as Size], flow.lead, ableHere(st, flow.lead)) : []
    const coming = over || (flow.info && this.guests) ? [] : plans.map((one, i): FloorView => {
      const src = roomOf(one.kind, one.who)
      return { id: `·step${i}${src}`, who: together(one.who), title: one.label, note: '', steps: [], plan: src, by: one.who.map(who => NAME[who]).join(', ') }
    }).slice(flow.info ? Math.max(0, frame.phase) + 1 : 0)
    const next = { key: flow.info?.id ?? '', name: flow.info?.title ?? '', floors: this.floors, site, over: over && !fell(steps, flow.end), coming, grew: Boolean(flow.info && this.sceneKey.startsWith('["",') && now - flow.info.t < 60) }
    const chosen = this.floor
    const key = JSON.stringify([next.key, over, next.floors, coming.map(one => one.id), Boolean(site)])
    if (chosen !== this.scene.chosen || key !== this.sceneKey) { this.scene.chosen = chosen; this.sceneKey = key; this.scene.setBuilding(next) }
    else this.scene.refresh(next)
  }
  private sceneKey = ''
  private guests = false
  private offer: string | null = null

  private loadTown() {
    const key = this.flow.flows.map(one => `${one.id}:${one.state}`).join() + (this.flow.info?.id ?? '') + (this.page === 'town' ? this.floors.length : '')
    if (key === this.townKey) return
    this.townKey = key
    void this.flow.api.town().then(town => { this.town = town; this.dirty = true }, () => undefined)
  }
  private drawTown(now: number) {
    const plots: Plot[] = this.town.map(one => ({ id: one.id, name: cap(one.title), note: one.done ? day(one.t, now) : 'At work', makers: one.makers, ...(one.done ? {} : { mark: 'open' as const }) }))
    this.scene.setStreet(plots.length ? plots : [{ id: '·lot', name: 'Free', note: '', makers: [], mark: 'lot' }], this.entering?.id ?? this.flow.info?.id ?? null)
  }

  private drawStreet(st: Settings) {
    const { size, plan, draft } = this.bench
    const use = this.local ?? st.workflow
    if (!use) return
    const named = nameNow({ ...st, workflow: use })
    const rise = (workflow: Workflow) => {
      const parts = workflow.sizes[size].slice(1)
      return { makers: parts.map(one => together(one.who)), rooms: parts.map(one => roomOf(one.kind, one.who)) }
    }
    const plots: Plot[] = [{ id: '·add', name: 'New', note: st.shaping ? `${NAME[st.shaping.who]} draws it up` : '', makers: [], mark: 'lot' }]
    if (st.suggestion) plots.push({ id: '·new', name: 'Suggested', note: NAME[st.suggestion.who], ...rise(withLead(st.suggestion.workflow, leadOf(use))), mark: 'new' })
    if (draft) plots.push({ id: '·draft', name: draft.name, note: `${draft.workflow.sizes[size].length} steps`, ...rise(draft.workflow) })
    if (!named) plots.push({ id: '·now', name: 'Yours', note: 'In use', ...rise(use), mark: 'used' })
    const all = plansOf(st, leadOf(use))
    // the one in use first, so it is always there to see
    for (const one of [...all.filter(one => one.name === named), ...all.filter(one => one.name !== named)]) plots.push({ id: one.name, name: one.name, note: one.name === named ? 'In use' : `${one.workflow.sizes[size].length} steps`, ...rise(one.workflow), ...(one.name === named ? { mark: 'used' as const } : {}) })
    this.scene.setStreet(plots, plan === '·now' ? (named ?? '·now') : plan)
  }

  private drawTeam(st: Settings, frame: Frame) {
    const lead = girl(leadOf(st.workflow))
    this.scene.setStreet(THREE.map(who => {
      const floors = this.floors.filter(one => one.who.split('+').includes(who)).length
      const busy = frame.running.some(one => girl(one.lane) === who)
      return { id: who, name: who === 'gpt' ? 'GPT' : cap(who), note: busy ? 'At work' : who === lead ? 'Main AI' : floors ? (floors === 1 ? 'One floor here' : `${floors} floors here`) : '', makers: Array.from({ length: Math.min(3, Math.max(1, floors)) }, () => who), figure: who }
    }), this.who)
  }

  // ---- the paper

  /** What the paper says now, and where that lies: pages beside each other, steps above each other. */
  private sheet(frame: Frame): [Sheet, number, number] {
    const { flow, page, bench } = this
    const { now } = frame
    const st = flow.settings
    const x = orderOf(page) * 100
    if (!st) return [{ key: '', body: '' }, x, 0]
    if (page === 'settings') return [settingsCard(st), x, 0]
    if (page === 'team') return [this.who ? whoCard(st, this.who, now) : allCard(st, this.unfolded), x + (this.who ? 1 + THREE.indexOf(this.who) : 0), 0]
    if (page === 'town') return [townCard(this.town, now, flow.info?.id ?? null), x, 0]
    if (page === 'workflows') return [bench.plan === '·add' ? newCard(st, this.shaper) : planCard(this.local ? { ...st, workflow: this.local } : st, bench), x + (bench.plan === '·add' ? 0 : 1 + ['small', 'medium', 'large'].indexOf(bench.size)), 0]
    const done = this.answered
    const { gate } = frame
    const own = this.floor !== null || flow.pinned !== null
    const same = done !== null && gate?.id === done.step.id && gate.t0 === done.step.t0
    // the stamp is seen to land; after that the other floors can be looked at while it is not read yet
    if (done && (Date.now() - done.at < 700 || (same && flow.pane === 'detail' && (!own || frame.focusId === gate?.id)))) return [{ ...askCard(flow, done.step, done.t, true), foot: stamp(done.word, 'hit'), field: undefined }, x, -done.step.t0]
    if (!same) this.answered = null
    if (flow.pane === 'claude' || flow.pane === 'codex' || flow.pane === 'gemini') return [agentCard(frame, flow.pane), x + 9, 0]
    if (!st.workdir && !flow.info) return [folderCard(st), x, 0]
    const asked = own ? null : flow.sent(now)
    if (asked) return [sentCard(flow, st, asked, now), x, 0]
    if (!flow.info) return [startCard(flow, st, now), x, 0]
    if (flow.info.state === 'done' && !own) return [doneCard(flow, frame, this.floors), x, -Infinity]
    const step = frame.focusId ? frame.steps.get(frame.focusId) : undefined
    // what was asked for is no news: before anybody works, the paper says who is about to
    if (!step || (!own && step.lane === 'you' && step.kind !== 'gate' && !frame.running.length)) return [openingCard(flow), x, 0]
    if (step.kind === 'gate' && step.state === 'waiting') return [askCard(flow, step, now), x, -step.t0]
    return [stepCard(flow, frame, step, this.mates(step, frame)), x + ['progress', 'brief', 'result'].indexOf(flow.tab), -step.t0]
  }
  /** What is written while a review waits is the answer to it: only its own page has the line, unless it is for somebody else. */
  private lineFor(frame: Frame, sheet: Sheet): Sheet['field'] | null {
    const { flow } = this
    if (this.page === 'building' && frame.gate && !frame.gate.noAuto && !sheet.key.startsWith('ask') && !flow.input.trim() && flow.target() === flow.lead) return null
    return sheet.field ?? null
  }

  /** Over the page: how far the work is, or that it waits for the owner. */
  private headline(frame: Frame, sheet: Sheet): string {
    const { flow } = this
    const { gate } = frame
    if (gate && !flow.told(gate) && !sheet.key.startsWith('ask')) return `<button class="call" data-do="see"><b>Your turn</b><span>${esc(cap(gate.title))}</span><em class="left"></em></button>`
    if (this.page !== 'building') return ''
    const looks = this.floor !== null || flow.pinned !== null || flow.pane !== 'detail'
    const over = flow.info?.state === 'done'
    if (!flow.info) return looks ? `<div class="job"><button class="back" data-do="now">${ICON.back}<span>Back</span></button></div>` : ''
    if (over) return looks ? `<div class="job">${way(fell(frame.steps, flow.end) ? 'Stopped' : 'Finished', 'data-do="now"')}</div>` : ''
    return `<div class="job">${pathCard(flow, frame)}${looks ? way('Now', 'data-do="now"') : ''}<button class="key${flow.paused ? ' on' : ''}" data-do="pause" aria-pressed="${flow.paused}" aria-label="${flow.paused ? 'Resume' : 'Pause'}">${flow.paused ? ICON.play : ICON.pause}</button>${flow.conducted ? `<button class="quiet" data-do="stop-lead">${this.stopSure ? 'Stop it?' : 'Stop'}</button>` : ''}</div>`
  }

  private drawCard(frame: Frame) {
    const [sheet, x, y] = this.sheet(frame)
    const same = sheet.key === this.sheetKey
    const busy = document.activeElement
    const inside = busy instanceof HTMLElement && this.paper.contains(busy) && busy !== this.field ? busy : null
    // a field someone types in, or a list being opened, is not pulled away
    if (same && (this.pressed || (inside && (inside.dataset.in !== undefined || inside.dataset.range || inside.tagName === 'SELECT')))) return this.times(frame)
    const from = this.paper.getBoundingClientRect().height
    const top = this.body.scrollTop
    this.last = top
    const [x0, y0] = this.sheetAt
    const dx = same ? 0 : Math.sign(x - x0)
    const dy = same || dx ? 0 : Math.sign(y - y0) || 0
    const ghost = !same && this.sheetKey && !calm() ? (this.paper.cloneNode(true) as HTMLElement) : null
    const focus = same && inside ? `[data-do="${inside.dataset.do}"]${inside.dataset.v ? `[data-v="${CSS.escape(inside.dataset.v)}"]` : ''}` : ''
    const other = put(this.head, this.headline(frame, sheet))
    let changed = other
    const fresh = put(this.body, sheet.body)
    changed = fresh || changed
    changed = put(this.foot, sheet.foot ?? '') || changed
    const later = put(this.after, sheet.after ?? '')
    const line = this.drawBox(frame, this.lineFor(frame, sheet))
    changed = line || later || changed
    if (fresh || !same) inked(this.body, !same)
    if (later || !same) inked(this.after, !same)
    if (!same) {
      const first = !this.sheetKey
      this.sheetKey = sheet.key
      this.sheetAt = [x, y]
      this.body.scrollTop = 0
      this.atEnd = true
      // the line to write on and what is over the page stay where they are, if both pages have them
      if (!first) for (const el of [...(other ? [this.head] : []), this.body, this.foot, ...(line ? [this.box] : []), this.after]) glide(el, [{ opacity: 0, transform: `translate3d(${dx * 22}px,${dy * 13}px,0)` }, { opacity: 1, transform: 'none' }], 190, { delay: 90, fill: 'backwards' })
      if (ghost) this.leaf(ghost, dx, dy, [other ? '' : '.hz-head', line ? '' : '.hz-box'])
      if (sheet.field === 'big' && !inside && document.hasFocus()) this.write()
    } else if (fresh) this.body.scrollTop = this.atEnd && frame.running.length && this.page === 'building' ? this.body.scrollHeight : top
    if (focus) this.paper.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
    this.times(frame)
    if (changed) this.settle(from)
  }

  /** The page that was there goes out as the other comes in. */
  private leaf(ghost: HTMLElement, dx: number, dy: number, stays: string[]) {
    for (const old of this.paper.querySelectorAll('.ghost')) old.remove()
    ghost.classList.add('ghost')
    ghost.inert = true
    ghost.querySelector('.ghost')?.remove()
    for (const one of stays) if (one) ghost.querySelector<HTMLElement>(one)!.style.visibility = 'hidden'
    this.paper.append(ghost)
    ghost.querySelector('.hz-body')!.scrollTop = this.last
    const gone = glide(ghost, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate3d(${-dx * 16}px,${-dy * 9}px,0)` }], 90, { easing: 'linear', fill: 'forwards' })
    if (gone) gone.onfinish = () => ghost.remove()
  }
  private last = 0
  /** The paper is as long as what is on it, and gets there from the length it had. */
  private settle(from: number) {
    this.grown?.cancel()
    const to = this.paper.getBoundingClientRect().height
    this.edges()
    if (Math.abs(to - from) < 2 || !from || !this.shown) return
    this.grown = glide(this.paper, [{ height: `${from}px` }, { height: `${to}px` }], 220, { easing: EASE.settle })
    if (this.grown) this.grown.onfinish = () => { this.grown = null; this.edges(); this.dirty = true }
  }
  /** Whether there is more to read further down. */
  private edges() {
    const { scrollTop, clientHeight, scrollHeight } = this.body
    this.atEnd = scrollTop + clientHeight > scrollHeight - 24
    this.body.classList.toggle('cut', !this.grown && scrollTop + clientHeight < scrollHeight - 6)
  }

  /** What counts seconds, without touching the rest. */
  private times(frame: Frame) {
    const { flow } = this
    const { now, gate } = frame
    // (not the "Stopped" of a workflow that is over)
    const when = this.body.querySelector('.top .when')
    const tell = (el: Element | null, text: string) => { if (el && el.textContent !== text) el.textContent = text }
    if (this.page === 'workflows' && flow.settings?.shaping) tell(when, span(now - flow.settings.shaping.since))
    const step = frame.focusId ? frame.steps.get(frame.focusId) : undefined
    if (this.page === 'building' && step && step.state !== 'failed') tell(when, step.state === 'running' ? span(now - step.t0) : step.t1 !== undefined ? span(step.t1 - step.t0) : '')
    if (!gate || flow.told(gate)) return
    const left = gateLeft(gate, now)
    const held = flow.paused || left === null
    for (const el of this.paper.querySelectorAll('.left')) tell(el, gate.noAuto ? '' : held ? 'Held' : leftWords(left!))
    this.body.querySelector('.fuse')?.classList.toggle('held', held)
    const burn = this.body.querySelector<HTMLElement>('.burn')
    if (!burn || left === null || typeof gate.wait !== 'number') return
    const share = clamp(left / gate.wait, 0, 1)
    burn.style.transform = `translateX(${(share - 1) * 100}%)`
    ;(burn.firstElementChild as HTMLElement).style.transform = `translateX(${(1 - share) * 100}%)`
    const spark = burn.nextElementSibling as HTMLElement
    spark.style.transform = `translateX(${(share * (burn.parentElement!.clientWidth)).toFixed(1)}px)`
  }

  /** The steps of the same floor, or all at work together now, with what failed beside them. */
  private mates(step: Step, frame: Frame): Step[] {
    const floor = this.floors.find(one => one.steps.includes(step.id))
    if (floor) return floor.steps.map(id => frame.steps.get(id)).filter((one): one is Step => Boolean(one))
    const beside = fellBeside(frame.steps, step.id)
    return frame.running.some(one => one.id === step.id) || beside.includes(step) ? [...frame.running, ...beside].sort((a, b) => 'claude codex gemini'.indexOf(a.lane) - 'claude codex gemini'.indexOf(b.lane)) : [step]
  }

  /** The line to write on. True when it takes another place than before. */
  private drawBox(frame: Frame, field: Sheet['field'] | null): boolean {
    const { flow } = this
    const cls = `hz-box ${field ?? 'off'}`
    const moved = this.box.className !== cls
    if (moved) { this.box.className = cls; this.grow() }
    if (!field) return moved
    this.show()
    const shaping = this.page === 'workflows'
    const to = shaping ? this.shaper : flow.target()
    const button = this.box.querySelector<HTMLElement>('.to')!
    if (button.className !== `to ${girl(to)}`) button.className = `to ${girl(to)}`
    put(button, NAME[to])
    const words = field === 'big' ? ''
      : shaping ? 'Change it in words'
      : to !== flow.lead ? 'Ask something'
      : frame.gate && !frame.gate.noAuto ? 'Change something in it'
      : flow.info?.state === 'done' ? 'What next?' : 'Say something'
    if (this.field.placeholder !== words) this.field.placeholder = words
    this.box.classList.toggle('ready', Boolean(this.field.value.trim()))
    return moved
  }
}
