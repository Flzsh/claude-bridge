// The right-click menu of a figure: who is out, how large, how they behave.
import { GIRLS, type Girl } from '../../../core/cast'
import { mark } from './marks'
import type { DeskPatch, DeskState, Prefs } from './share'

type Door = { prefs(patch: DeskPatch): void; open(): void; menuSize(w: number, h: number): void; menuClose(): void; on(channel: string, fn: (payload: never) => void): void }
declare const desk: Door

const NAME: Record<Girl, string> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini' }
const root = document.getElementById('menu')!
/** Minutes at the computer before she says so. */
const BREAKS = [0, 25, 50, 90]
let who: Girl = 'claude'
let prefs: Prefs
let team = false
let screens = 1

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text) node.textContent = text
  return node
}
const person = (cls: string) => `<svg class="${cls}" viewBox="0 0 12 20" fill="#fff" stroke="#43342a" stroke-width="1.500" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="4.400" r="3.400"/><path d="M6 8.200c-2.600 0-4 2.200-4.800 10.800h9.600C10 10.400 8.600 8.200 6 8.200z"/></svg>`

function draw() {
  root.className = who
  root.textContent = ''

  const cast = el('div', 'cast')
  for (const girl of GIRLS) {
    const out = prefs.out.includes(girl)
    const button = el('button', `${girl}${out ? ' out' : ''}${girl === who && out ? ' me' : ''}`)
    button.innerHTML = mark(girl)
    button.append(NAME[girl])
    button.setAttribute('aria-pressed', String(out))
    button.addEventListener('click', () => {
      const next = out ? prefs.out.filter(one => one !== girl) : GIRLS.filter(one => one === girl || prefs.out.includes(one))
      set({ out: next })
      if (!next.length) desk.menuClose()
    })
    cast.append(button)
  }
  root.append(cast)

  const key: Girl | 'team' = team ? 'team' : who
  const size = el('div', 'size')
  size.innerHTML = person('small')
  const range = el('input')
  range.type = 'range'
  range.min = '72'
  range.max = '480'
  range.value = String(prefs.size[key])
  range.setAttribute('aria-label', `Size of ${team ? 'the team' : NAME[who]}`)
  const paint = () => range.style.setProperty('--at', `${((Number(range.value) - 72) / 408) * 100}%`)
  range.addEventListener('input', () => {
    paint()
    prefs.size[key] = Number(range.value)
    desk.prefs({ size: { [key]: Number(range.value) } as Prefs['size'] })
  })
  paint()
  size.append(range)
  size.insertAdjacentHTML('beforeend', person('big'))
  root.append(size)

  const line = (label: string, on: boolean, turn: () => void) => {
    const row = el('button', `row${on ? ' on' : ''}`, label)
    row.setAttribute('role', 'switch')
    row.setAttribute('aria-checked', String(on))
    row.append(el('span', 'sw'))
    row.addEventListener('click', turn)
    root.append(row)
  }
  const toggle = (label: string, name: { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs]) => line(label, prefs[name], () => set({ [name]: !prefs[name] }))
  toggle('Follow the real work', 'link')
  if (prefs.out.length > 1) toggle('Build together', 'together')
  toggle('Stay where I drop them', 'stay')
  // one of them types at a time: turned on here, it is the one whose menu this is
  line('Keyboard and mouse', prefs.keys === who, () => set({ keys: prefs.keys === who ? null : who }))
  toggle('Quiet', 'quiet')
  toggle('Clicks go through', 'through')
  toggle('Hide in full screen', 'shy')
  const rest = el('button', 'row', 'Break reminder')
  rest.append(el('span', 'value', prefs.rest ? `${prefs.rest} min` : 'Off'))
  rest.addEventListener('click', () => set({ rest: BREAKS[(BREAKS.indexOf(prefs.rest) + 1) % BREAKS.length]! }))
  root.append(rest)

  const acts = el('div', 'acts')
  const act = (label: string, cls: string, run: () => void) => {
    const button = el('button', cls, label)
    button.addEventListener('click', run)
    acts.append(button)
  }
  act('Open Bridge', 'main', () => desk.open())
  const tucked = prefs.wall[who]
  act(tucked ? 'Come out' : 'Into the wall', '', () => {
    set({ wall: { [who]: tucked ? null : { side: prefs.at[who].x < 0.5 ? 'left' : 'right', y: 1 } } as Prefs['wall'] })
    desk.menuClose()
  })
  if (screens > 1) act('Other screen', '', () => set({ screen: (prefs.screen + 1) % screens }))
  root.append(acts)
}

function set(change: DeskPatch) {
  desk.prefs(change)
  prefs = { ...prefs, ...change, size: prefs.size, at: prefs.at, wall: { ...prefs.wall, ...(change.wall ?? {}) } } as Prefs
  const focus = [...root.querySelectorAll('button, input')].indexOf(document.activeElement!)
  draw()
  ;(root.querySelectorAll('button, input')[focus] as HTMLElement | undefined)?.focus({ preventScroll: true })
}

desk.on('menu-show', ((what: { who: Girl; state: DeskState; screens: number }) => {
  who = what.who
  prefs = structuredClone(what.state.prefs)
  screens = what.screens
  const working = what.state.cast.on.filter(one => prefs.out.includes(one) && !prefs.wall[one])
  team = prefs.together && working.length > 1 && working.includes(who)
  draw()
  const box = root.getBoundingClientRect()
  desk.menuSize(box.width + 16, box.height + 16)
}) as (payload: never) => void)
addEventListener('keydown', event => {
  if (event.key === 'Escape') desk.menuClose()
})
