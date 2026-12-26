// The Bridge window: the live flow of You, Claude, Gemini and Codex, in the
// look the owner picked (CLI or drawn). While something moves it draws every
// animation frame from the clock and the flow's events; the main process sends the events and
// carries out the owner's answers.

import { CliView } from './flow/cli'
import { Flow, type BridgeApi, type Theme } from './flow/controller'
import { DrawnView } from './flow/drawn'
import { HouseView } from './house/view'

const bridge = (window as unknown as { bridge: BridgeApi }).bridge
const root = document.getElementById('app') as HTMLElement
const flow = new Flow(bridge)
// for the development capture (BRIDGE_SHOT_DIR): it opens screens the way a click would
;(window as unknown as { __bridgeFlow: Flow }).__bridgeFlow = flow

/** A look draws every frame, or says for how many ms nothing will move. */
type View = { render(): number | void; destroy(): void }
let view: View | null = null
let theme: Theme | null = null

function show(next: Theme) {
  if (next === theme && view) return
  view?.destroy()
  theme = next
  stirred = performance.now()
  document.documentElement.dataset.theme = next
  view = next === 'house' ? new HouseView(root, flow, wake) : next === 'cli' ? new CliView(root, flow) : new DrawnView(root, flow)
}

// The window buttons are on the right, and room is left for them there. On macOS, on some Linux desktops and on a
// Windows that reads from right to left they are on the left: the browser says how far they go, and the tabs begin there.
type Overlay = EventTarget & { getTitlebarAreaRect(): DOMRect }
const buttons = (navigator as unknown as { windowControlsOverlay?: Overlay }).windowControlsOverlay
function makeRoom() {
  const left = Math.ceil(buttons?.getTitlebarAreaRect().x ?? 0)
  document.documentElement.classList.toggle('buttons-left', left > 0)
  document.documentElement.style.setProperty('--buttons', `${left}px`)
}
buttons?.addEventListener('geometrychange', makeRoom)
makeRoom()

/** Everything in Drawn and Terminal that follows on an event, a press or the pointer has come to its end by then, in ms. */
const SETTLED = 2500
let stirred = 0
/** Something happened: these two looks draw every frame again until it is seen through. */
function stir() {
  stirred = performance.now()
  wake()
}
for (const kind of ['pointermove', 'pointerdown', 'pointerup', 'click', 'wheel', 'keydown', 'input', 'change', 'focus', 'blur', 'resize']) {
  window.addEventListener(kind, () => { if (theme !== 'house') stir() }, { capture: true, passive: true })
}

let failures = 0
let frame = 0
let rest: ReturnType<typeof setTimeout> | undefined
/** Something changed: the next frame is drawn. */
function wake() {
  if (frame) return
  clearTimeout(rest)
  frame = requestAnimationFrame(loop)
}
function loop() {
  frame = 0
  let still = 0
  try {
    const want = flow.settings?.theme ?? 'house'
    if (want !== theme) show(want)
    still = view?.render() || 0
    if (theme !== 'house' && performance.now() - stirred < SETTLED) still = 0
    failures = 0
  } catch (error) {
    // One bad frame must not stop the window; a run of them is reported once.
    if (++failures === 30) console.error(error)
  }
  if (frame) return
  if (still > 0) rest = setTimeout(wake, still)
  else frame = requestAnimationFrame(loop)
}

// the figures on the desktop open the window: on the page where the work and its questions are
bridge.on('building', () => {
  if (view instanceof HouseView) view.go('building')
  wake()
})
void flow.start().then(() => {
  flow.onChange(stir)
  show(flow.settings?.theme ?? 'house')
  wake()
})
