// The companion in the look of the building: one room of it, small enough for a corner of the
// screen, with its tag on a string. The room is that of whoever is at work and gets painted as far
// as the step stands; the tag says what is made; the row of bricks is the workflow, lit as far as it
// has come. On hover the answers stand up on the tag's upper edge as blocks.
import { castOf } from '../../../core/cast'
import type { Lane } from '../../../core/flow'
import { cap, esc, floorPictures, girl, make, makers, part, picture, put, setAttr, span, together } from './house/bits'
import { calm, EASE, glide } from './house/motion'
import { filled } from './house/strokes'
import { clock, fellBeside } from './flow/controller'
import type { Situation, State } from './companion'

/** The bar, and the room in it. The window (main.ts) lets the pointer through beside these. */
const W = 252, H = 46, ROOM = 70, TAG = W - ROOM - 8
/** A floor of the pictures (720 by 160 with its margin), as high as the bar. */
const K = H / 160
const LOOK = { w: 768 * K, x: (ROOM - 768 * K) / 2, y: -14 * K }
/** What of a floor is in view, in shares of its width: the paint goes from one edge to the other. */
const FROM = (384 - ROOM / K / 2 - 24) / 720, TO = (384 + ROOM / K / 2 - 24) / 720

type View = {
  /** Whose room it is ('claude+gpt'), its picture, and how far it is painted; null: it stands. */
  who: string; src: string; share: number | null
  /** Somebody is in it: the light is on. */
  lit: boolean
  tone: '' | 'asks' | 'failed'
  title: string; note: string; left: string
  /** The note says that one of them failed while the others go on. */
  lost?: boolean
  /** What is left of a review's time, 0 to 1. */
  fuse: number | null
}

/** A file goes by its own name: there is no room for the way to it. */
const short = (text: string) => text.replace(/(?:[\w.@~-]+[\\/]){1,}([\w.@-]+)/g, '$1')

function look(state: State, s: Situation, at: number): View {
  const { flow } = state
  const over = flow.flow?.state === 'done'
  const floors = castOf({ steps: s.map, over, paused: flow.paused, claude: null, runs: [], now: at }).floors.map(one => one.who)
  const id = flow.flow?.id ?? ''
  const room = (who: string) => floorPictures([...floors, who], id).at(-1)!
  const g = s.gate
  if (g) {
    const seconds = g.noAuto || typeof g.until !== 'number' || typeof g.wait !== 'number' ? null : Math.max(0, Math.ceil(g.until - at))
    return { who: 'you', src: room('you'), share: null, lit: true, tone: 'asks', title: cap(g.title ?? 'review the plan'), note: g.noAuto ? 'Your yes is needed' : seconds === null || flow.paused ? 'Your turn · held' : 'Your turn', left: seconds === null || flow.paused ? '' : seconds < 100 ? String(seconds) : clock(seconds), fuse: seconds === null || flow.paused ? null : (g.until! - at) / g.wait! }
  }
  const work = s.working
  const first = work[0]
  if (s.live && first) {
    const who = together(work.map(one => one.lane))
    const [n, of] = first.meter ?? [null, null]
    const count = n === null ? '' : of ? `${n}/${of}` : String(n)
    const names = who.split('+').length > 2 ? 'All three' : makers(who)
    const lost = flow.paused ? undefined : fellBeside(s.map, first.id)[0]
    return { who, src: room(who), share: part(work, at), lit: !flow.paused, tone: '', title: cap(short(first.title ?? 'working')), note: flow.paused ? 'Paused' : lost ? `${makers(girl(lost.lane))} failed` : `${names}${count ? ` ${count}` : ''}`, lost: Boolean(lost), left: '', fuse: null }
  }
  const run = state.runs[0]
  if (run) {
    const lane = (['claude', 'codex', 'gemini'].includes(run.who) ? run.who : 'codex') as Lane
    return { who: girl(lane), src: picture(girl(lane), 0), share: null, lit: true, tone: '', title: cap(run.title), note: `${makers(girl(lane))} · ${span(at - run.since)}`, left: '', fuse: null }
  }
  // what Claude's chat is doing is not part of a workflow that another AI leads
  const claude = s.live && flow.flow!.lead !== 'claude' ? null : state.claude
  if (claude && claude.state !== 'idle') return { who: 'claude', src: picture('claude', 0), share: null, lit: true, tone: '', title: claude.state === 'thinking' ? 'Thinking' : cap(short(claude.detail || 'working')), note: `Claude · ${span(at - claude.since)}`, left: '', fuse: null }
  const last = s.live ? s.done[0] : undefined
  if (last) {
    const who = girl(last.lane)
    const failed = last.state === 'failed'
    const own = floorPictures(floors, id)
    return { who, src: (failed ? undefined : own[floors.lastIndexOf(floors.at(-1) ?? '')]) ?? room(who), share: null, lit: !failed, tone: failed ? 'failed' : '', title: cap(last.title ?? 'done'), note: flow.paused ? 'Paused' : failed ? `Failed · ${makers(who)}` : makers(who), left: '', fuse: null }
  }
  return { who: 'claude', src: picture('claude', 0), share: null, lit: false, tone: '', title: 'Ready', note: '', left: '', fuse: null }
}

/** The tag: paper with a hole, on its string to the room. The same as on the floors in the window. */
const CORD = `M${TAG - 9.5} 22.8C${TAG - 1} 27.5 ${TAG + 4} 26.5 ${TAG + 9} 22`
const PAPER = `<svg width="${W}" height="${H + 5}" viewBox="0 0 ${W} ${H + 5}" aria-hidden="true"><path class="halo" d="${CORD}"/><path class="under" d="M4 6.5H${TAG - 12}L${TAG + 1} 17V34L${TAG - 12} 46.5H4z"/><path class="card" d="M4.5 3.4C52 2 118 4 ${TAG - 14} 2.7L${TAG - 1} 13.5 ${TAG - 0.4} 31.5 ${TAG - 13.5} 42.6C116 43.7 50 42 3.6 43.2 2.3 30 3.3 16 4.5 3.4z"/><path class="hole" d="M${TAG - 12} 20.2c2.3-1 4.6.5 4.5 2.7-.1 2.3-2.5 3.4-4.4 2.4-2-1-2-4-.1-5.1z"/><path class="cord" d="${CORD}"/></svg>`

export class Bar {
  private readonly el: HTMLElement
  private readonly behind: HTMLElement
  private readonly tag: HTMLElement
  private readonly paper: HTMLElement
  private readonly words: HTMLElement
  private readonly left: HTMLElement
  private readonly fuse: HTMLElement
  private readonly room: HTMLElement
  private readonly next: HTMLElement
  private readonly row: HTMLElement
  private src = ''
  private said = ''
  private tone = ''
  private fused = false

  constructor(host: HTMLElement) {
    this.behind = make('div', 'behind', host)
    // the blocks stand behind the tag's edge and come up over it
    this.row = make('div', 'row', host)
    this.el = make('div', 'bar', host)
    this.el.dataset.act = 'open'
    this.room = make('div', 'room', this.el)
    this.tag = make('div', 'tag', this.el)
    this.paper = make('div', 'sheet', this.tag)
    this.paper.innerHTML = PAPER
    this.words = make('div', 'words', this.tag)
    this.left = make('b', 'left', this.tag)
    this.fuse = make('i', 'fuse', this.tag)
    this.next = make('div', 'next', host)
    this.next.dataset.act = 'next'
  }

  /** Draws what is new; returns how long nothing will change by itself, in seconds. */
  draw(state: State, s: Situation, at: number, open: boolean, actions: readonly (readonly [string, string])[]): number {
    const v = look(state, s, at)
    const maker = v.who.split('+')[0]!
    this.el.className = `bar ${maker} ${v.tone}${v.lit ? '' : ' dark'}${v.left ? ' timed' : ''}`
    this.drawRoom(v)

    const steps = s.live && s.phase >= 0 ? s.phases : []
    const { deck } = state
    // several at once: whose folder this is; the pointer on it: which step; else who is at it
    const label = v.lost ? v.note : v.tone || !v.lit ? (deck && v.tone !== 'failed' ? deck.folder : v.note) : deck ? deck.folder : (open && steps[s.phase]) || v.note
    const bricks = steps.length && v.tone !== 'asks' ? `<span class="path">${steps.map((_, i) => `<i class="${i < s.phase ? 'done' : i === s.phase ? 'now' : ''}"></i>`).join('')}</span>` : ''
    const html = `<b>${esc(v.title)}</b>${label || bricks ? `<em><span${v.lost ? ' class="lost"' : ''}>${esc(label)}</span>${bricks}</em>` : ''}`
    const told = v.title + v.who + v.tone
    if (put(this.words, html) && this.said && this.said !== told) glide(this.words, [{ opacity: 0, transform: 'translate3d(0,7px,0)' }, { opacity: 1, transform: 'none' }], 200)
    this.said = told
    // the owner is asked: the tag swings on its string
    if (v.tone === 'asks' && this.tone !== 'asks' && this.src) glide(this.tag, [0, 3.2, -2.4, 1.5, -0.8, 0].map(turn => ({ transform: `rotate(${turn}deg)`, easing: 'ease-in-out' })), 800)
    this.tone = v.tone
    if (this.left.textContent !== v.left) this.left.textContent = v.left
    // a new line is there at its length; after that it runs with the seconds
    this.fuse.style.transitionDuration = this.fused && v.fuse !== null ? '' : '0s'
    this.fused = v.fuse !== null
    this.fuse.style.transform = `scaleX(${Math.max(0, Math.min(1, v.fuse ?? 0)).toFixed(4)})`

    // the other workflows stand behind this one, higher by a roof each
    put(this.behind, deck ? deck.behind.slice(0, 2).map((one, i) => `<i class="back b${i}${one.wait ? ' wait' : ''}"></i>`).reverse().join('') : '')
    put(this.next, deck ? `1/${deck.count}<svg viewBox="0 0 10 16" aria-hidden="true"><path d="M2.500 2.500C4.200 4.500 5.900 6.300 7.800 8 6 9.700 4.200 11.600 2.700 13.600"/></svg>` : '')
    this.next.classList.toggle('on', Boolean(deck))

    put(this.row, actions.map(([word, kind], i) => `<button class="btn${i === 0 && kind === 'approve' ? ' yes' : ''}" data-act="${kind}" tabindex="-1">${esc(word)}</button>`).join(''))
    this.row.classList.toggle('open', open)
    setAttr(this.el, 'aria-label', [v.title, v.note, steps.length ? `step ${s.phase + 1} of ${steps.length}` : ''].filter(Boolean).join(', '))
    return v.left ? Math.max(0.02, (((s.gate?.until ?? at) - at) % 1) + 0.005) : s.working.length || state.runs.length || (state.claude && state.claude.state !== 'idle') ? 1 : 20
  }

  /** Another room: the building goes down by a floor, and the new one comes with it. */
  private drawRoom(v: View) {
    const box = `width:${LOOK.w.toFixed(1)}px;left:${LOOK.x.toFixed(1)}px;top:${LOOK.y.toFixed(1)}px`
    if (v.src !== this.src) {
      const old = this.room.querySelector<HTMLElement>('.floor:last-child')
      for (const one of this.room.querySelectorAll('.floor')) if (one !== old) one.remove()
      const el = make('div', 'floor', this.room)
      put(el, `<img class="pale" src="${v.src}" alt="" draggable="false" data-s="${box}"><img class="full" src="${v.src}" alt="" draggable="false" data-s="${box}">`)
      if (old) {
        const down = calm() ? null : glide(old, [{ transform: 'none' }, { transform: `translate3d(0,${H}px,0)` }], 320, { easing: EASE.settle, fill: 'forwards' })
        if (down) down.onfinish = () => old.remove()
        else old.remove()
        glide(el, [{ transform: `translate3d(0,${-H}px,0)` }, { transform: 'none' }], 320, { easing: EASE.settle })
      }
      this.src = v.src
    }
    const full = this.room.querySelector<HTMLElement>('.floor:last-child .full')!
    const share = v.share === null ? null : Math.round(v.share * 40) / 40
    const key = `${v.src}${v.who}${share}`
    if (full.dataset.part !== key) {
      full.dataset.part = key
      full.style.cssText = share === null ? box : `${box};${filled(maker(v.who), FROM + share * (TO - FROM))}`
    }
  }
}
/** Several in one room paint it in one go: there is no space for each to have a part. */
const maker = (who: string) => who.split('+')[0]!
