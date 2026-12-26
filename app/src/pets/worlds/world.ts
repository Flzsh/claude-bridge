// What a card and a menu have to hold, whoever's they are. How they look and move is each
// girl's own (claude.ts, gpt.ts, gemini.ts); what can be read, pressed and set is the same.
import type { Girl } from '../../../../core/cast'

export type Pen2D = CanvasRenderingContext2D
export type Box = [x: number, y: number, w: number, h: number]
export type Point = [x: number, y: number]
/** The size of the whole drawing in px, with its shadow and whatever sticks out, and where the things to press are. */
export type Plan = { w: number; h: number; spots: Record<string, Box> }
/** The pictures of the three, where they could be had. */
export type Faces = Partial<Record<Girl, CanvasImageSource & { width: number; height: number }>>

// ------------------------------------------------------------------------- the card over her head
/** How full one thing is: `used` 0 to 100, or null where only the words in `note` are known. */
export type Row = { name: string; used: number | null; note: string }
/** Something to press on a card. */
export type Word = { id: string; name: string; main?: boolean }
export type Card = {
  /** What she is up to; a question that waits for the owner; time for a break. */
  kind: 'info' | 'ask' | 'rest'
  /** Her name, "Your turn", "50 minutes". */
  name: string
  /** What she does, what is asked. Any length, any language. */
  text: string
  detail: string
  /** "4 min", or nothing. */
  time: string
  /** Three at most. */
  rows: Row[]
  /** Stands where the readings would, as long as there are none. */
  none: string
  words: Word[]
}
export interface CardArt {
  /** Asked again whenever what the card says has changed. `gap`: how far above her head it ends;
      `lag`: how many seconds it stays behind when she is carried off (0.12; less for what stands on her head). */
  plan(g: Pen2D, card: Card): Plan & { gap?: number; lag?: number }
  /** One picture, on a clean sheet. Gives back how many pictures a second it still wants; 0: nothing moves any more. */
  draw(g: Pen2D, feel: CardFeel): number
}

// ---------------------------------------------------------------------------- the right-click menu
export type Item =
  /** One of the three: out on the desktop or not; `me`: the one whose menu it is. */
  | { kind: 'girl'; id: Girl; name: string; on: boolean; me: boolean }
  /** How large she is (feel.size, 0 to 1). Its spot is the way of the knob's middle: from its left edge to its right one. */
  | { kind: 'size'; id: 'size'; name: string }
  | { kind: 'do'; id: string; name: string; main?: boolean; /** Nothing to do now (one of them alone cannot hug): seen, not to be pressed. */ off?: boolean }
  | { kind: 'switch'; id: string; name: string; on: boolean }
  /** Goes on to the next value at every press. */
  | { kind: 'pick'; id: string; name: string; value: string }
  | { kind: 'turn'; id: 'more' | 'back'; name: string }
/** Two pages: what is needed often, and the rest. Which items are there changes (one of them out, two screens…). */
export type Pages = [Item[], Item[]]
export interface MenuArt {
  /** Both pages at once, in one size: the window does not change while a page turns. */
  plan(g: Pen2D, pages: Pages, who: Girl, faces: Faces): { w: number; h: number; spots: [Record<string, Box>, Record<string, Box>] }
  draw(g: Pen2D, feel: MenuFeel): number
}

// ---------------------------------------------------------------- what the drawing is told each time
export type Feel = {
  /** Milliseconds since it came, and since the last picture (never more than 50). */
  t: number
  dt: number
  /** Milliseconds since it was sent away, or null while it stays. */
  out: number | null
  /** 0 to 1 and back, smoothly: the pointer is on it, it is held down, it is switched on. */
  over(id: string): number
  down(id: string): number
  on(id: string): number
  /** Milliseconds since it was last pressed. */
  since(id: string): number
  /** What the keyboard stands on: it has to be seen. */
  focus: string | null
  pointer: Point | null
  /** The owner wants no movement: draw everything as it is in the end, and give back 0. */
  still: boolean
}
export type CardFeel = Feel & {
  /** Where she is: her middle in the card's own px, and whether the card is over her (0), right (1) or left (-1) of her. */
  her: number
  side: -1 | 0 | 1
  /** How fast the card is carried along, px a second. */
  move: Point
  /** What is used of a row at this moment: it runs to a new reading instead of jumping. */
  used(name: string): number
}
export type MenuFeel = Feel & { /** The page asked for; `page` runs after it, for whoever has no movement of its own. */ to: 0 | 1;
  /** 0 the first page, 1 the second, and everything between while it turns. */
  page: number
  size: number
}

export type World = { fonts: string[]; card(): CardArt; menu(): MenuArt }
export const GONE = 260
