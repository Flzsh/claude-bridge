// The controls of the paper: a form filled in with a pen. A choice is ringed, a yes is ticked, the
// thing to look at is underlined, and what does something is a block that goes down under the finger.
// Every function gives HTML; what a click means is in data-do (view.ts).
import { esc } from './bits'
import { calm } from './motion'

export const act = (what: string, value = '', more = '') => `data-do="${what}"${value === '' ? '' : ` data-v="${esc(value)}"`}${more}`
type Options = readonly (readonly [string, string])[]

const pen = (cls: string, box: string, d: string) => `<svg class="${cls}" viewBox="${box}" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${d}"/></svg>`
/** Two rounds of the pen, never quite the same: longer words get the calmer one. */
const RING = [
  'M61 3.200C38 .8 9 3.500 3.200 16.500-.8 29.500 24 37.600 52 37.300 80 37 98.500 30 97.200 17.600 96 5.500 70 1.600 40 4.800',
  'M54 2.600C28 1.800 4.500 6 2.600 18.500 1 32 30 38 56 37 84 36 99 27.500 97 15.500 95 4.500 66 1.800 34 5.600',
]
const ring = (word: string) => pen('pen', '0 0 100 40', RING[word.length % 2]!)
const line = pen('mark', '0 0 100 6', 'M1.500 3.600C24 1.600 61 2.200 98.500 2.900')
export const TICK = '<svg class="tickmark" viewBox="0 0 24 24" aria-hidden="true"><path class="square" d="M4.200 6.300C9 5.500 14 5.800 18.600 5.600c.5 4.300.2 8.700.4 13.200-4.800.3-9.700 0-14.500.3-.4-4.300-.1-8.500-.3-12.800z"/><path class="stroke" pathLength="1" d="M6.800 11.800c1.700 1.500 3 3.200 4.200 5.200C13.400 11.500 16.700 6.600 21.300 2.600"/></svg>'

/** Before the name of whoever failed. */
const CROSS = '<svg class="cross" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.400 3.500c2.100 2.200 4.300 4.600 7.100 7.100M10.600 3.300C8.200 5.600 6 7.900 3.600 10.800"/></svg>'

const group = (cls: string, mark: (word: string) => string) => (what: string, value: string, options: Options, name = '', away: (key: string) => boolean = () => false, how: (key: string) => 'fell' | 'new' | '' = () => '') =>
  `<div class="${cls}" role="radiogroup" data-group="${what}"${name ? ` aria-label="${esc(name)}"` : ''}>${options.map(([key, word]) => `<button role="radio" ${act(what, key)} class="${key === value ? 'on' : ''}${away(key) ? ' away' : ''}${how(key) ? ` ${how(key)}` : ''}"${how(key) ? ` aria-label="${esc(word)}, ${how(key) === 'fell' ? 'failed' : 'changed'}"` : ''} aria-checked="${key === value}">${how(key) === 'fell' ? CROSS : ''}<span>${esc(word)}${key === value ? mark(word) : ''}</span></button>`).join('')}</div>`
/** One of a few: the chosen one is ringed. `away`: it can be chosen, but is not there yet. */
export const choice = group('ring', ring)
/** Which page of a thing is looked at: it is underlined. */
export const pages = group('words', () => line)
/** On or off: a box with a tick. */
export const tick = (what: string, on: boolean, word: string, value = '') => `<button ${act(what, value)} class="tick${on ? ' on' : ''}" role="switch" aria-checked="${on}">${TICK}<span>${esc(word)}</span></button>`
export const row = (label: string, body: string) => `<div class="row"><label>${esc(label)}</label>${body}</div>`
export const pick = (what: string, value: string, options: Options, name = '') => `<span class="select"><select data-pick="${what}" aria-label="${esc(name)}">${options.map(([key, word]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(word)}</option>`).join('')}</select></span>`
/** The one thing to do here (yes), or another. */
export const block = (word: string, attrs: string, yes = false, more = '') => `<button class="btn${yes ? ' yes' : ''}${more ? ` ${more}` : ''}" ${attrs}>${word}</button>`
/** Goes somewhere else: the name of what is there. */
export const way = (word: string, attrs: string) => `<button class="way" ${attrs}><span>${esc(word)}</span><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M2.500 2.500C4.200 4.500 5.900 6.300 7.800 8 6 9.700 4.200 11.600 2.700 13.600"/></svg></button>`
export const stamp = (word: string, cls = '') => `<span class="stamp ${cls}">${esc(word)}</span>`

const chosen = new WeakMap<HTMLElement, Map<string, string>>()
/** After new HTML: what was changed by hand is drawn by the pen; everything else just stands there. `fresh`: another
 * page, where nothing was changed. */
export function inked(host: HTMLElement, fresh: boolean) {
  const before = chosen.get(host)
  const now = new Map<string, string>()
  const draw = (path: Element | null | undefined, ms: number) => {
    if (!path || calm()) return
    path.animate([{ strokeDasharray: '0 1.2' }, { strokeDasharray: '1.2 0' }], { duration: ms, easing: 'cubic-bezier(.4,.1,.3,1)' })
  }
  host.querySelectorAll<HTMLElement>('[data-group]').forEach((el, i) => {
    const key = `${el.dataset.group}${i}`
    const on = el.querySelector<HTMLElement>('.on')
    const value = on?.dataset.v ?? ''
    now.set(key, value)
    if (!fresh && before?.has(key) && before.get(key) !== value) draw(on?.querySelector('path'), el.classList.contains('ring') ? 260 : 170)
  })
  host.querySelectorAll<HTMLElement>('.tick').forEach(el => {
    const key = `${el.dataset.do}:${el.dataset.v ?? ''}`
    const value = String(el.classList.contains('on'))
    now.set(key, value)
    if (!fresh && before?.has(key) && before.get(key) !== value && value === 'true') draw(el.querySelector('.stroke'), 180)
  })
  chosen.set(host, now)
}
