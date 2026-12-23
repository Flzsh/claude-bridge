// Small parts of the building look: who is who, words for times, HTML that only changes when it must.
import type { Lane } from '../../../../core/flow'

export const NAME: Record<Lane, string> = { you: 'You', claude: 'Claude', codex: 'Codex', gemini: 'Gemini' }
export const LANES3 = ['claude', 'codex', 'gemini'] as const
export const girl = (lane: Lane) => (lane === 'codex' ? 'gpt' : lane)
export const lane = (maker: string): Lane => (maker === 'gpt' ? 'codex' : (maker as Lane))
/** 'claude+gpt' as words: "Claude, Codex". */
export const makers = (who: string) => who.split('+').map(one => NAME[lane(one)]).join(', ')
/** Lanes as one maker, in standing order. */
export const together = (who: readonly Lane[]) => {
  const set = new Set<string>(who.filter(one => one !== 'you').map(girl))
  return set.size ? ['claude', 'gpt', 'gemini'].filter(one => set.has(one)).join('+') : 'you'
}
export const esc = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const cap = (value: string | null | undefined) => (value ? value[0]!.toUpperCase() + value.slice(1) : '')
export const dots = (who: string) => `<i class="dots">${who.split('+').map(one => `<b class="${one}"></b>`).join('')}</i>`

/** "40 s", "12 min", "3 h 5 min". */
export function span(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s} s`
  const min = Math.floor(s / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
}
/** A day in the town: "14:05" today, else "3 Dec". */
export function day(t: number, now: number): string {
  const at = new Date(t * 1000)
  return at.toDateString() === new Date(now * 1000).toDateString() ? at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : at.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

/** Which picture each floor has: a maker's pictures come round in turn, as on the desktop. */
export const floorPictures = (who: readonly string[]) => {
  const n: Record<string, number> = { you: 1 }
  return who.map(one => {
    const i = n[one] ?? 0
    n[one] = i + 1
    return picture(one, i)
  })
}
export const picture = (who: string, i: number) => `house/${who.replace(/\+/g, '_')}-${i % (who.includes('+') ? 3 : 5)}.webp`

/** Puts HTML in place only when it is new. Styles come as data-s: the page allows no style attributes. */
export function put(el: HTMLElement, html: string): boolean {
  if (kept.get(el) === html) return false
  kept.set(el, html)
  el.innerHTML = html
  for (const one of el.querySelectorAll<HTMLElement>('[data-s]')) one.style.cssText = one.dataset.s!
  return true
}
const kept = new WeakMap<HTMLElement, string>()

export const make = (tag: string, cls: string, host?: HTMLElement): HTMLElement => {
  const el = document.createElement(tag)
  el.className = cls
  host?.append(el)
  return el
}

const icon = (d: string) => `<svg viewBox="0 0 20 20" class="ic" aria-hidden="true"><path d="${d}"/></svg>`
export const ICON = {
  pause: icon('M6.6 4.2c.1 3.9 0 7.8.1 11.6M13.3 4.1c-.1 3.9.1 7.8 0 11.7'),
  play: icon('M6.2 4.1c.1 3.9 0 7.8.1 11.8 3.4-1.8 6.6-3.7 9.6-5.9-3.1-2.2-6.3-4.1-9.7-5.9z'),
  send: icon('M10 16.2C10.1 12 9.9 8 10 4M4.8 9.2C6.7 7.600 8.400 5.900 10 3.900c1.600 2 3.300 3.700 5.300 5.200'),
  close: icon('M5.600 5.500c2.900 3 5.900 6 8.900 8.900M14.500 5.600c-3 2.900-6 5.900-8.900 8.900'),
  up: icon('M4.800 12.300C6.700 10.700 8.400 9 10 7c1.600 2 3.300 3.700 5.300 5.200'),
  down: icon('M4.800 7.600c1.900 1.600 3.600 3.300 5.200 5.300 1.600-2 3.300-3.700 5.300-5.200'),
  plus: icon('M10 4.200c.1 3.900 0 7.700 0 11.600M4.200 10.100c3.900-.1 7.700 0 11.600-.1'),
  tick: icon('M4.300 10.600c1.500 1.400 2.700 2.900 3.800 4.600 2-4 4.500-7.500 7.800-10.500'),
}
