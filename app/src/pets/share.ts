// What the main process and the figures' window say to each other.
import type { Cast, Girl } from '../../../core/cast'
import type { Usage } from '../../../core/usage'
import type { Side } from './stage'

export type Prefs = {
  /** The figures are on the desktop at all. */
  on: boolean
  out: Girl[]
  /** Head to feet, in pixels; `team` when several share a floor. */
  size: Record<Girl | 'team', number>
  /** Where each stands: the middle, as a part of the screen's width (0 to 1), and how far above the ground. */
  at: Record<Girl, { x: number; up: number }>
  wall: Record<Girl, { side: Side; y: number } | null>
  /** Work together on one floor; off: each alone. */
  together: boolean
  /** Follow the real work; off: just company. */
  link: boolean
  /** She stays in the air where she is dropped. */
  stay: boolean
  /** No bubbles, no acts of their own. */
  quiet: boolean
  /** Clicks go through them. */
  through: boolean
  /** Out of the way while an app fills the screen. */
  shy: boolean
  /** The keyboard: the one who presses the keys you press; null: off. */
  keys: Girl | null
  /** What each does for as long as nothing happens: the name of one of her endless acts, or '' for a bit of everything. */
  idle: Record<Girl, string>
  /** Minutes of work before she suggests a break; 0 never. */
  rest: number
  /** Which screen they live on, counted from 0. */
  screen: number
}

/** The acts without an end, and what the menu calls them. */
export const ENDLESS: Record<Girl, { act: string; name: string }[]> = {
  claude: [{ act: 'strolls through her library', name: 'Library walk' }, { act: 'on the butterfly swing', name: 'Swing' }],
  gpt: [{ act: 'fishes for stars', name: 'Star fishing' }, { act: 'keeps the planets turning', name: 'Planets' }],
  gemini: [{ act: 'skips rope', name: 'Skipping rope' }, { act: 'hoops of light', name: 'Hoops' }],
}
/** What the menu can ask of them all. */
export type Together = 'hug' | 'stack' | 'apart'

export const PREFS: Prefs = {
  on: true,
  out: ['claude', 'gpt', 'gemini'],
  size: { claude: 190, gpt: 190, gemini: 190, team: 190 },
  at: { claude: { x: 0.62, up: 0 }, gpt: { x: 0.76, up: 0 }, gemini: { x: 0.9, up: 0 } },
  wall: { claude: null, gpt: null, gemini: null },
  together: true,
  link: true,
  stay: false,
  quiet: false,
  through: false,
  shy: true,
  keys: null,
  idle: { claude: '', gpt: '', gemini: '' },
  rest: 0,
  screen: 0,
}

/** Which keys are pressed, and whether an app fills the screen, is told by a small program that exists for Windows
 * only (native/watch.cs): elsewhere what needs it is not offered. */
export const WATCHED = typeof navigator === 'object' && /^win/i.test(navigator.platform ?? '')

export type DeskState = {
  prefs: Prefs
  cast: Cast
  usage: Record<Girl, Usage | null>
  /** The workflow the cast plays: its floors belong to it. */
  flow: string
  /** Seconds since the owner last touched the computer. */
  idle: number
  /** Minutes at the computer without a break, once they are as many as the owner chose; else 0. */
  tired: number
}
export type DeskPatch = { [K in keyof Prefs]?: Prefs[K] extends object ? Partial<Prefs[K]> | Prefs[K] : Prefs[K] }

/** The top of the building in the app's window, where a team may stand while it is looked at: its
 * middle and upper edge, how large a floor is drawn there, and how much higher one more floor makes it. */
/** `left`: the window is there, but nobody looks at it any more. They go home from it. */
export type Roof = { x: number; y: number; scale: number; rise: number; flow: string; hidden: boolean; left?: boolean }
/** Where the app's window has something to press or read (left, top, right, bottom), the most important first: nobody stands in front of it. */
export type Papers = [number, number, number, number][]
/** Told back to the window: how many floors are laid, and how far down the building has sunk for the next. */
export type OnRoof = { on: boolean; flow: string; laid: number; sink: number }

const GIRLS: readonly Girl[] = ['claude', 'gpt', 'gemini']
const clamp = (value: unknown, low: number, high: number, usual: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : usual)

/** Any saved or sent settings, made whole: a wrong value falls back to what it was. */
export function mendPrefs(value: unknown, base: Prefs = PREFS): Prefs {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, any>
  const flag = (key: keyof Prefs) => (typeof raw[key] === 'boolean' ? raw[key] : base[key]) as boolean
  const each = <T>(make: (girl: Girl) => T) => Object.fromEntries(GIRLS.map(girl => [girl, make(girl)])) as Record<Girl, T>
  const size = { ...each(girl => Math.round(clamp(raw.size?.[girl], 72, 480, base.size[girl]))), team: Math.round(clamp(raw.size?.team, 72, 480, base.size.team)) }
  return {
    on: flag('on'),
    out: Array.isArray(raw.out) ? GIRLS.filter(girl => raw.out.includes(girl)) : base.out,
    size,
    at: each(girl => ({ x: clamp(raw.at?.[girl]?.x, 0, 1, base.at[girl].x), up: clamp(raw.at?.[girl]?.up, 0, 4000, base.at[girl].up) })),
    wall: each(girl => {
      const one = raw.wall && girl in raw.wall ? raw.wall[girl] : base.wall[girl]
      return one && (one.side === 'left' || one.side === 'right') ? { side: one.side, y: clamp(one.y, 0, 1, 1) } : null
    }),
    together: flag('together'),
    link: flag('link'),
    stay: flag('stay'),
    quiet: flag('quiet'),
    through: flag('through'),
    shy: flag('shy'),
    idle: each(girl => (raw.idle?.[girl] === '' || ENDLESS[girl].some(one => one.act === raw.idle?.[girl]) ? raw.idle[girl] : base.idle[girl])),
    keys: raw.keys === null || GIRLS.includes(raw.keys) ? raw.keys : base.keys,
    rest: Math.round(clamp(raw.rest, 0, 240, base.rest)),
    screen: Math.round(clamp(raw.screen, 0, 12, base.screen)),
  }
}
