// The window's tabs, like a browser's: one per workflow, in whatever folder it runs, and this
// folder when nothing of it runs. Each says how its workflow stands (working, waiting for you,
// paused, done) and where it runs. The terminal look draws them in the title bar; the drawn look
// in its top bar, as paper tabs. What finds no room with a name one can read is behind one more tab,
// which opens the list of them.

import { boxPath, seedFrom } from '../../../../core/paint'
import { roomFor, type Flow, type TabInfo } from './controller'
import { INK } from './ink'
import { C, spin } from './termkit'

type Item = { el: HTMLElement; mark: HTMLElement; tab: TabInfo }

export class TabStrip {
  private readonly el: HTMLElement
  private items: Item[] = []
  private key = ''
  /** The list behind the last tab is open. */
  private open = false
  private readonly away = (event: Event) => {
    if (!this.open || (event instanceof KeyboardEvent ? event.key !== 'Escape' : (event.target as Element | null)?.closest?.('.tab.more'))) return
    this.open = false
    if (event instanceof KeyboardEvent) event.stopImmediatePropagation()
  }

  /** `home` puts the caret back on the line one types on. */
  constructor(host: HTMLElement, private readonly flow: Flow, private readonly look: 'cli' | 'drawn', private readonly home: () => void) {
    this.el = document.createElement('div')
    this.el.className = `tabs tabs-${look}`
    // a press here takes the caret away from nobody: what is pressed is made anew a moment later, and the keys would be nobody's
    this.el.addEventListener('mousedown', event => event.preventDefault())
    host.append(this.el)
    window.addEventListener('pointerdown', this.away, true)
    window.addEventListener('keydown', this.away, true)
  }

  destroy() {
    window.removeEventListener('pointerdown', this.away, true)
    window.removeEventListener('keydown', this.away, true)
    this.el.remove()
  }

  /** The open list, for whoever stands on the desktop before it. */
  get list(): Element | null { return this.open ? this.el.querySelector('.tab-list') : null }

  /** Builds the strip when the tabs change; every frame, turns the marks of working tabs. */
  render(t: number) {
    const tabs = this.flow.tabs
    const { shown, rest } = roomFor(tabs, this.el.clientWidth, this.look === 'cli' ? 0 : 2)
    if (!rest.length) this.open = false
    const key = JSON.stringify([shown, rest, this.open])
    if (key !== this.key) {
      this.key = key
      const held = this.el.contains(document.activeElement), down = this.list?.scrollTop ?? 0
      this.build(shown, new Set(tabs.filter(tab => tab.flow !== null).map(tab => tab.folder)).size > 1)
      if (rest.length) this.more(rest)
      // whoever came by the keys goes on from where the list hangs, and it stays where it was scrolled to
      if (held) this.el.querySelector<HTMLElement>('.tab.more > .tt')?.focus()
      this.list?.scrollTo(0, down)
    }
    if (this.look === 'cli') for (const item of this.items) if (item.tab.mark === 'work') item.mark.textContent = spin('claude', t)
  }

  /** One more tab for those that have no room, with the list of them under it: what waits or works is in it by its mark. */
  private more(rest: TabInfo[]) {
    const el = document.createElement('div')
    el.className = `tab more${rest.some(tab => tab.mark === 'wait') ? ' m-wait' : ''}${this.open ? ' open' : ''}`
    if (this.look === 'drawn') el.append(this.paper(null, 99))
    const button = document.createElement('button')
    button.className = 'tt'
    button.textContent = `${rest.length} more`
    button.setAttribute('aria-expanded', String(this.open))
    el.append(button)
    el.addEventListener('click', () => { this.open = !this.open })
    if (this.open) {
      const list = document.createElement('div')
      list.className = 'tab-list'
      for (const tab of rest) {
        const row = document.createElement('button')
        row.className = `m-${tab.mark}`
        const mark = span('mk', this.glyph(tab))
        if (this.look === 'cli') mark.style.color = TAB_COLOURS[tab.mark]
        row.append(mark, span('tt', tab.title))
        row.addEventListener('click', event => {
          event.stopPropagation()
          this.open = false
          this.flow.selectTab(tab.key)
          this.home()
        })
        list.append(row)
      }
      el.append(list)
    }
    this.el.append(el)
  }

  private build(tabs: TabInfo[], folders: boolean) {
    this.el.replaceChildren()
    this.items = []
    tabs.forEach((tab, i) => {
      const el = document.createElement('div')
      el.className = `tab m-${tab.mark}${tab.active ? ' on' : ''}`
      el.title = `${tab.title}\n${tab.workdir}`
      if (this.look === 'drawn') el.append(this.paper(tab, i))
      const mark = span('mk', this.glyph(tab))
      if (this.look === 'cli') mark.style.color = TAB_COLOURS[tab.mark]
      el.append(mark, span('tt', tab.title))
      // the folder only where the tabs' folders differ: the same name on every tab tells nothing
      if (tab.flow !== null && folders) el.append(span('fd', tab.folder))
      if (tab.flow !== null) {
        const close = document.createElement('button')
        close.className = 'x'
        close.textContent = '×'
        close.title = 'Hide this tab: the workflow keeps running (Ctrl+Shift+T brings it back)'
        close.addEventListener('click', event => {
          event.stopPropagation()
          this.flow.closeTab(tab.key)
        })
        el.append(close)
      }
      el.addEventListener('click', () => {
        if (!tab.active) this.flow.selectTab(tab.key)
      })
      // a middle click closes, as in a browser
      el.addEventListener('auxclick', event => {
        if (event.button === 1 && tab.flow !== null) this.flow.closeTab(tab.key)
      })
      this.el.append(el)
      this.items.push({ el, mark, tab })
    })
  }

  private glyph(tab: TabInfo): string {
    if (tab.mark === 'wait') return '◉'
    if (tab.mark === 'pause') return '‖'
    if (tab.mark === 'done') return '✓'
    if (tab.mark === 'fell') return '×'
    if (tab.mark === 'quiet') return '·'
    if (tab.mark === 'idle') return this.look === 'cli' ? '◇' : '○'
    return this.look === 'cli' ? spin('claude', 0) : '●'
  }

  /** The drawn look's tab: a sheet of paper with a hand-drawn edge, its top corners round. */
  private paper(tab: TabInfo | null, i: number): SVGSVGElement {
    seedFrom(`tab-${tab?.key ?? 'more'}-${i}`)
    const fill = tab?.active ? '#faf9f5' : tab?.mark === 'wait' ? '#f3e3bf' : '#ece8de'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', 'paper')
    svg.setAttribute('viewBox', '0 0 200 40')
    svg.setAttribute('preserveAspectRatio', 'none')
    svg.innerHTML = `<path d="${boxPath(1.5, 2, 197, 36, 9, 0.5)}" fill="${fill}" stroke="${INK}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`
    return svg
  }
}

/** The tab keys, as in a browser: Ctrl+Tab and Ctrl+Shift+Tab, Ctrl+1..9, Ctrl+W, Ctrl+Shift+T. Nothing when it was none of them,
 *  else what it did: another tab comes to the front, it is the one in front, or one was closed. */
export function tabKey(event: KeyboardEvent, flow: Flow): '' | 'other' | 'same' | 'closed' {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return ''
  if (event.shiftKey && event.key.toLowerCase() === 't') {
    event.preventDefault()
    flow.reopenTab()
    return 'other'
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    return flow.nextTab(event.shiftKey ? -1 : 1) ? 'other' : 'same'
  }
  if (/^[1-9]$/.test(event.key)) {
    event.preventDefault()
    return flow.tabAt(Number(event.key) - 1) ? 'other' : 'same'
  }
  if (event.key.toLowerCase() === 'w') {
    event.preventDefault()
    const shown = flow.tabs.find(tab => tab.active)
    if (shown?.flow) flow.closeTab(shown.key)
    return 'closed'
  }
  return ''
}

function span(className: string, text: string): HTMLSpanElement {
  const el = document.createElement('span')
  el.className = className
  el.textContent = text
  return el
}

/** The terminal look's colour for a tab's mark. */
export const TAB_COLOURS = { work: C.claude, wait: C.amber, pause: C.amber, done: C.green, fell: C.red, quiet: C.faint, idle: C.dim }
