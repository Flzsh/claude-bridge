// How things move, in the building look above all: from where they are, in 150 to 320 ms, and never when the
// owner asked for stillness.
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
export const calm = () => still.matches
export const EASE = {
  /** Comes and settles, a hair too far first. */
  spring: 'cubic-bezier(.3,1.5,.5,1)',
  come: 'cubic-bezier(.2,.8,.25,1)',
  settle: 'cubic-bezier(.3,.05,.15,1)',
  leave: 'cubic-bezier(.5,0,.9,.5)',
} as const
/** Plays keyframes on one thing; null when nothing may move. */
export function glide(el: Element, frames: Keyframe[], duration: number, more: KeyframeAnimationOptions = {}): Animation | null {
  if (calm()) return null
  return el.animate(frames, { duration, easing: EASE.come, ...more })
}
/** Things that changed their place in a row slide there from where they were. */
export function shuffle(all: Iterable<HTMLElement>, before: ReadonlyMap<HTMLElement, number>, duration = 200) {
  for (const el of all) {
    const from = before.get(el)
    const now = el.getBoundingClientRect().left
    if (from !== undefined && Math.abs(from - now) > 1) glide(el, [{ transform: `translate3d(${from - now}px,0,0)` }, { transform: 'none' }], duration)
  }
}
