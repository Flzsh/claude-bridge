// The open workflows: small boards that hang from the window's top edge on two strings. One that
// starts to wait for the owner swings; a new one drops in, a closed one comes off its strings. What
// finds no room with a name one can read is behind one more board, which lets down the list of them.
import { roomFor, type TabInfo } from '../flow/controller'
import { cap, esc, ICON, make, put, setAttr } from './bits'
import { EASE, glide, shuffle } from './motion'

/** How a workflow stands, as a window of its building: lit at work, dark when done. */
const MARK: Record<TabInfo['mark'], string> = {
  work: '<path class="glass" d="M2.500 2.800C5.500 2.200 9 2.500 11.700 2.300c.3 3.200.1 6.300.3 9.400-3.100.3-6.200.1-9.300.3-.3-3.100 0-6.200-.2-9.200z"/><path d="M7.100 2.500v9.300M2.500 7.200h9.400"/>',
  wait: '<path class="bang" d="M7 2.200c.2 2.200.1 4 0 6M7 11.200v.3"/>',
  pause: '<path class="bang" d="M4.800 3c.1 2.800 0 5.400 0 8.200M9.300 2.900c0 2.900.1 5.400 0 8.300"/>',
  done: '<path class="bang" d="M2.300 7.600c1.300 1 2.200 2.200 3.100 3.700C7 7.700 9 4.900 11.900 2.600"/>',
  fell: '<path class="bang fell" d="M3.400 3.500c2.100 2.200 4.300 4.600 7.100 7.100M10.600 3.300C8.200 5.600 6 7.900 3.600 10.800"/>',
  quiet: '<path d="M2.500 2.800C5.500 2.200 9 2.500 11.700 2.300c.3 3.200.1 6.300.3 9.400-3.100.3-6.200.1-9.300.3-.3-3.100 0-6.200-.2-9.200zM7.100 2.500v9.300M2.500 7.200h9.400"/>',
  idle: '<path d="M2.500 2.800C5.500 2.200 9 2.500 11.700 2.300c.3 3.200.1 6.300.3 9.400-3.100.3-6.200.1-9.300.3-.3-3.100 0-6.200-.2-9.200z"/>',
}
const SAYS: Record<TabInfo['mark'], string> = { work: 'at work', wait: 'your turn', pause: 'paused', done: 'finished', fell: 'stopped', quiet: 'quiet', idle: '' }

export class Signs {
  private readonly items = new Map<string, { el: HTMLElement; mark: TabInfo['mark'] }>()
  private readonly rest: HTMLElement
  private readonly list: HTMLElement
  private started = false
  /** The list behind the last board is let down. */
  open = false
  private down = false
  constructor(private readonly host: HTMLElement) {
    this.rest = make('div', 'hz-tab rest', host)
    this.list = make('div', 'hz-rest', host)
    this.rest.hidden = this.list.hidden = true
  }

  /** Where the list hangs, while it is down: whoever stands on the desktop makes way for it. */
  get at(): [number, number, number, number] | null {
    if (!this.down) return null
    const { left, top, right, bottom } = this.list.getBoundingClientRect()
    return [left, top, right, bottom].map(Math.round) as [number, number, number, number]
  }

  draw(tabs: readonly TabInfo[]) {
    // one folder with nothing in it needs no board of its own
    const { shown, rest } = roomFor(tabs.length > 1 || tabs.some(tab => tab.flow) ? tabs : [], this.host.clientWidth)
    const moved = shown.length !== this.items.size || shown.some(tab => !this.items.has(tab.key)) || this.rest.hidden !== !rest.length
    const before = moved ? new Map([...this.items.values()].map(({ el }) => [el, el.getBoundingClientRect().left] as const)) : null
    const keep = new Set(shown.map(tab => tab.key))
    for (const [key, { el }] of this.items) if (!keep.has(key)) {
      this.items.delete(key)
      const { offsetLeft, offsetWidth } = el
      const fall = glide(el, [{ transform: 'none', opacity: 1 }, { transform: 'translate3d(6px,20px,0) rotate(7deg)', opacity: 0 }], 170, { easing: EASE.leave })
      if (!fall) { el.remove(); continue }
      el.classList.add('gone')
      el.style.cssText = `left:${offsetLeft}px;width:${offsetWidth}px`
      fall.onfinish = () => el.remove()
    }
    this.more(rest)
    shown.forEach((tab, i) => {
      let item = this.items.get(tab.key)
      const born = !item
      if (!item) {
        item = { el: make('div', 'hz-tab'), mark: tab.mark }
        this.items.set(tab.key, item)
      }
      const { el } = item
      put(el, board(tab))
      el.className = `hz-tab ${tab.mark}${tab.active ? ' on' : ''}`
      const own = el.firstElementChild as HTMLElement
      setAttr(own, 'aria-current', String(tab.active))
      setAttr(own, 'aria-label', said(tab))
      const at = [...this.host.children].filter(one => one !== this.rest && one !== this.list && !one.classList.contains('gone'))[i]
      if (at !== el) this.host.insertBefore(el, at ?? this.rest)
      if (born && this.started) glide(el, [{ transform: 'translate3d(0,-40px,0)' }, { transform: 'none' }], 280, { easing: EASE.spring })
      else if (!born && tab.mark === 'wait' && item.mark !== 'wait') glide(el, [0, 5, -4, 2.6, -1.500, 0].map(turn => ({ transform: `rotate(${turn}deg)`, easing: 'ease-in-out' })), 900)
      item.mark = tab.mark
    })
    if (before && this.started) shuffle([...this.items.values()].map(({ el }) => el), before)
    this.started = true
  }

  /** The board for what found no room, and its list, the newest on top. */
  private more(rest: readonly TabInfo[]) {
    if (!rest.length) this.open = false
    if (this.rest.hidden && rest.length && this.started) glide(this.rest, [{ transform: 'translate3d(0,-40px,0)' }, { transform: 'none' }], 280, { easing: EASE.spring })
    this.rest.hidden = !rest.length
    const waits = rest.some(tab => tab.mark === 'wait')
    this.rest.className = `hz-tab rest${waits ? ' wait' : ''}${this.open ? ' on' : ''}`
    if (rest.length) put(this.rest, `<button class="board" data-do="tab-rest"><svg viewBox="0 0 14 14" aria-hidden="true">${waits ? MARK.wait : '<path class="bang" d="M2.800 5c1.500 1.400 2.900 2.900 4.200 4.600 1.200-1.700 2.600-3.200 4.200-4.500"/>'}</svg><span>${rest.length} more</span></button>`)
    const own = this.rest.firstElementChild as HTMLElement | null
    if (own) { setAttr(own, 'aria-expanded', String(this.open)); setAttr(own, 'aria-label', `${rest.length} more workflows${waits ? ', your turn' : ''}`) }
    this.list.classList.toggle('up', !this.open)
    if (this.open) {
      put(this.list, rest.slice().reverse().map(tab => `<div class="item ${tab.mark}">${board(tab, true)}</div>`).join(''))
      if (!this.down) {
        this.list.hidden = false
        glide(this.list, [{ transform: 'translate3d(0,-14px,0)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, { easing: EASE.spring })
      }
    } else if (this.down) {
      const up = glide(this.list, [{ transform: 'none', opacity: 1 }, { transform: 'translate3d(0,-10px,0)', opacity: 0 }], 110, { easing: EASE.leave })
      const away = () => { if (!this.open) this.list.hidden = true }
      if (up) up.onfinish = away
      else away()
    }
    this.down = this.open
  }
}

const said = (tab: TabInfo) => { const title = cap(tab.title || tab.folder); return SAYS[tab.mark] ? `${title}, ${SAYS[tab.mark]}` : title }
function board(tab: TabInfo, listed = false) {
  const title = cap(tab.title || tab.folder)
  return `<button class="board" data-do="tab-open" data-v="${esc(tab.key)}"${listed ? ` aria-label="${esc(said(tab))}"` : ''}><svg viewBox="0 0 14 14" aria-hidden="true">${MARK[tab.mark]}</svg><span>${esc(title)}</span></button>${tab.flow ? `<button class="x" data-do="tab-close" data-v="${esc(tab.key)}" aria-label="Close ${esc(title)}">${ICON.close}</button>` : ''}`
}
