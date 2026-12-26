// The right-click menu of a figure: who is out, how large, how they behave. What it can do is
// here and the same for all three; the drawing is her own (worlds/). Over the drawing lie real
// buttons that cannot be seen, so that keys and screen readers work as anywhere.
import { GIRLS, type Girl } from '../../../core/cast'
import { ENDLESS, WATCHED, type DeskPatch, type DeskState, type Prefs, type Together } from './share'
import { Touch } from './worlds/feel'
import { WORLDS } from './worlds/index'
import type { Faces, Item, MenuArt, MenuFeel, Pages } from './worlds/world'

type Door = { picture(who: Girl): Promise<ArrayBuffer | null>; prefs(patch: DeskPatch): void; open(): void; menuSize(w: number, h: number): void; menuClose(): void; together(how: Together): void; quit(): void; on(channel: string, fn: (payload: never) => void): void }
declare const desk: Door

const NAME: Record<Girl, string> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini' }
/** Minutes at the computer before she says so. */
const BREAKS = [0, 25, 50, 90]
/** Head to feet, in px. */
const SMALL = 72
const LARGE = 480
const root = document.getElementById('menu')!
const canvas = document.createElement('canvas')
const g = canvas.getContext('2d')!
const still = matchMedia('(prefers-reduced-motion: reduce)')
const sheets = [document.createElement('div'), document.createElement('div')] as const

let who: Girl = 'claude'
let prefs: Prefs
let team = false
let screens = 1
/** Shown on a page of its own: no app to open, no work to follow, no other windows. */
let bare = false
let page: 0 | 1 = 0
let turned = 0
let art: MenuArt
let plan: ReturnType<MenuArt['plan']>
let pages: Pages
let touch = new Touch()
let faces: Faces = {}
let running = false

// ------------------------------------------------------------------- what there is to press

function items(): Pages {
  const alone = prefs.out.length < 2
  const loops = ENDLESS[who]
  const first: Item[] = [
    ...GIRLS.map((girl): Item => ({ kind: 'girl', id: girl, name: NAME[girl], on: prefs.out.includes(girl), me: girl === who })),
    { kind: 'size', id: 'size', name: `Size of ${team ? 'the team' : NAME[who]}` },
    ...(bare ? [] : [{ kind: 'do', id: 'open', name: 'Open Bridge', main: true } satisfies Item]),
    { kind: 'do', id: 'hug', name: 'Hug', off: alone },
    { kind: 'do', id: 'stack', name: 'Stack', off: alone },
    { kind: 'do', id: 'wall', name: prefs.wall[who] ? 'Come out' : 'Step aside' },
    ...(screens > 1 ? [{ kind: 'do', id: 'screen', name: 'Other screen' } satisfies Item] : []),
    { kind: 'turn', id: 'more', name: 'More' },
  ]
  const flag = (id: 'link' | 'together' | 'stay' | 'quiet' | 'through' | 'shy', name: string): Item => ({ kind: 'switch', id, name, on: prefs[id] })
  const second: Item[] = [
    ...(bare ? [] : [flag('link', 'Follow the real work')]),
    ...(alone ? [] : [flag('together', 'Build together')]),
    flag('stay', 'Stay where I drop them'),
    // a page of its own hears the keys by itself
    ...(bare || WATCHED ? [{ kind: 'switch', id: 'keys', name: 'Keyboard and mouse', on: prefs.keys === who } satisfies Item] : []),
    flag('quiet', 'Quiet'),
    ...(bare ? [] : [flag('through', 'Clicks go through')]),
    ...(bare || !WATCHED ? [] : [flag('shy', 'Hide in full screen')]),
    { kind: 'pick', id: 'idle', name: 'Free time', value: loops.find(one => one.act === prefs.idle[who])?.name ?? 'Anything' },
    { kind: 'pick', id: 'rest', name: 'Break reminder', value: prefs.rest ? `${prefs.rest} min` : 'Off' },
    ...(bare ? [] : [{ kind: 'do', id: 'quit', name: 'Quit Bridge' } satisfies Item]),
    { kind: 'turn', id: 'back', name: 'Back' },
  ]
  return [first, second]
}

function press(item: Item) {
  touch.press(item.id)
  const all = (how: Together) => { desk.together(how); desk.menuClose() }
  switch (item.id) {
    case 'claude': case 'gpt': case 'gemini': {
      const next = item.kind === 'girl' && item.on ? prefs.out.filter(one => one !== item.id) : GIRLS.filter(one => one === item.id || prefs.out.includes(one))
      set({ out: next })
      if (!next.length) desk.menuClose()
      return
    }
    case 'open': return desk.open()
    case 'quit': return desk.quit()
    case 'hug': return all('hug')
    case 'stack': return all('stack')
    case 'wall':
      set({ wall: { [who]: prefs.wall[who] ? null : { side: prefs.at[who].x < 0.5 ? 'left' : 'right', y: 1 } } as Prefs['wall'] })
      return desk.menuClose()
    case 'screen': return set({ screen: (prefs.screen + 1) % screens })
    case 'more': return turn(1)
    case 'back': return turn(0)
    // one of them types at a time: turned on here, it is the one whose menu this is
    case 'keys': return set({ keys: prefs.keys === who ? null : who })
    // for as long as nothing happens: a bit of everything, or one thing without an end
    case 'idle': return set({ idle: { [who]: ENDLESS[who][ENDLESS[who].findIndex(one => one.act === prefs.idle[who]) + 1]?.act ?? '' } as Prefs['idle'] })
    case 'rest': return set({ rest: BREAKS[(BREAKS.indexOf(prefs.rest) + 1) % BREAKS.length]! })
    default: {
      const key = item.id as 'link' | 'together' | 'stay' | 'quiet' | 'through' | 'shy'
      return set({ [key]: !prefs[key] })
    }
  }
}
function set(change: DeskPatch) {
  desk.prefs(change)
  prefs = { ...prefs, ...change, size: prefs.size, at: prefs.at, wall: { ...prefs.wall, ...(change.wall ?? {}) }, idle: { ...prefs.idle, ...(change.idle ?? {}) } } as Prefs
  layOut()
}
function turn(to: 0 | 1) {
  const byKey = sheets[page].querySelector(':focus-visible')
  page = to
  turned = performance.now()
  touch.over = touch.down = touch.focus = null
  sheets.forEach((sheet, i) => (sheet.hidden = i !== page))
  if (byKey) sheets[page].querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true })
  wake()
}

// ------------------------------------------------------------------------- the real buttons

const sizeKey = (): Girl | 'team' => (team ? 'team' : who)
const sizeAt = () => (prefs.size[sizeKey()] - SMALL) / (LARGE - SMALL)
function layOut() {
  pages = items()
  plan = art.plan(g, pages, who, faces)
  // laid again, the one the keys are on is taken out and put back: it stays the one they are on
  const held = document.activeElement
  sheets.forEach((sheet, i) => {
    const spots = plan.spots[i as 0 | 1]
    const had = new Map([...sheet.children].map(node => [(node as HTMLElement).dataset.id!, node as HTMLElement]))
    sheet.replaceChildren(...pages[i as 0 | 1].map(item => {
      const node = had.get(item.id) ?? control(item, i as 0 | 1)
      const [x, y, w, h] = spots[item.id] ?? [0, 0, 0, 0]
      // the way of the knob's middle; the real one is 16 px wide
      const more = item.kind === 'size' ? 8 : 0
      Object.assign(node.style, { left: `${x - more}px`, top: `${y}px`, width: `${w + more * 2}px`, height: `${h}px` })
      node.setAttribute('aria-label', item.kind === 'pick' ? `${item.name}: ${item.value}` : item.name)
      if (item.kind === 'switch') node.setAttribute('aria-checked', String(item.on))
      if (item.kind === 'girl') node.setAttribute('aria-pressed', String(item.on))
      if (item.kind === 'do') (node as HTMLButtonElement).disabled = Boolean(item.off)
      return node
    }))
  })
  if (held instanceof HTMLElement && held !== document.activeElement && held.isConnected) held.focus({ preventScroll: true })
  wake()
}
function control(item: Item, on: 0 | 1): HTMLElement {
  const node = document.createElement(item.kind === 'size' ? 'input' : 'button')
  node.dataset.id = item.id
  if (item.kind === 'switch') node.setAttribute('role', 'switch')
  const to = (what: () => void) => () => { what(); wake() }
  node.addEventListener('pointerenter', to(() => (touch.over = item.id)))
  node.addEventListener('pointerleave', to(() => { if (touch.over === item.id) touch.over = null; if (item.kind !== 'size') touch.down = null }))
  node.addEventListener('pointerdown', to(() => (touch.down = item.id)))
  node.addEventListener('pointerup', to(() => (touch.down = null)))
  node.addEventListener('focus', to(() => (touch.focus = node.matches(':focus-visible') ? item.id : null)))
  node.addEventListener('blur', to(() => (touch.focus = null)))
  if (node instanceof HTMLInputElement) {
    Object.assign(node, { type: 'range', min: String(SMALL), max: String(LARGE), value: String(prefs.size[sizeKey()]) })
    node.addEventListener('input', to(() => {
      const size = Number(node.value)
      prefs.size[sizeKey()] = size
      sized = performance.now()
      desk.prefs({ size: { [sizeKey()]: size } as Prefs['size'] })
    }))
  } else node.addEventListener('click', () => {
    // while it is out of the way for her size nobody sees it: a press there brings the menu back, and does nothing else
    if (aside > 0.5) { sized = -Infinity; return wake() }
    const now = pages[on].find(one => one.id === item.id)
    if (now) press(now)
  })
  return node
}

// ------------------------------------------------------------------------------ the drawing

function wake() {
  if (running) return
  running = true
  requestAnimationFrame(draw)
}
let due = 0
/** When her size was last changed. */
let sized = -Infinity
/** How far the rest of the menu is out of the way for it, 0 to 1. */
let aside = 0
/** While her size is changed only that row stays: she may grow behind her menu, and must be seen as she does. */
function stepBack(away: number) {
  const row = plan!.spots[0].size
  if (!row) return
  const top = row[1] - 5, low = row[1] + row[3] + 5, soft = 7
  g.save()
  g.globalCompositeOperation = 'destination-out'
  for (const [from, to] of [[top, top - soft], [low, low + soft]] as const) {
    const edge = g.createLinearGradient(0, from, 0, to)
    edge.addColorStop(0, 'rgba(0, 0, 0, 0)')
    edge.addColorStop(1, `rgba(0, 0, 0, ${away})`)
    g.fillStyle = edge
    if (to < from) g.fillRect(0, 0, plan!.w, from)
    else g.fillRect(0, from, plan!.w, plan!.h - from)
  }
  g.restore()
}
function draw(now: number) {
  running = false
  if (!plan) return
  const k = devicePixelRatio
  const w = Math.ceil(plan.w * k)
  const h = Math.ceil(plan.h * k)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
    canvas.style.width = `${w / k}px`
    canvas.style.height = `${h / k}px`
  }
  const on = (id: string) => pages.flat().some(item => item.id === id && 'on' in item && item.on)
  const base = touch.feel(now, still.matches, on)
  const feel: MenuFeel = { ...base, to: page, page: base.still ? page : touch.run('page', page, 420, base.dt), size: base.still ? sizeAt() : touch.run('size', sizeAt(), 60, base.dt) }
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, w, h)
  g.setTransform(k, 0, 0, k, 0, 0)
  const rate = Math.max(art.draw(g, feel), touch.busy && !base.still ? 60 : 0, now - sized < 900 ? 30 : 0)
  const sizing = page === 0 && (touch.down === 'size' || now - sized < 700) ? 1 : 0
  const away = base.still ? sizing : touch.run('away', sizing, 170, base.dt)
  aside = away
  if (away > 0.004) stepBack(away)
  if (!rate) return
  due = now + 1000 / rate
  running = true
  const again = (at: number) => { if (at < due - 5) requestAnimationFrame(again); else draw(at) }
  if (rate >= 50) requestAnimationFrame(again)
  else setTimeout(() => requestAnimationFrame(again), 1000 / rate - 12)
}

/** Their pictures: the copies the app was given, else from where they are published. Without one the menu does without. */
async function pictures(): Promise<Faces> {
  const all = await Promise.all(GIRLS.map(async (girl): Promise<[Girl, Faces[Girl]]> => {
    try {
      const own = await desk.picture(girl)
      if (own) return [girl, await createImageBitmap(new Blob([own]))]
      const image = new Image()
      image.src = `https://raw.githubusercontent.com/lokicorvus/crosspet/main/characters/${girl}/idle.webp`
      await image.decode()
      return [girl, image]
    } catch {
      return [girl, undefined]
    }
  }))
  return Object.fromEntries(all) as Faces
}
const wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms))
const ready = Promise.all([
  pictures().then(found => { faces = found; if (plan) layOut() }),
  ...[...new Set(Object.values(WORLDS).flatMap(world => world.fonts))].map(font => document.fonts.load(font).catch(() => [])),
])

root.append(canvas, ...sheets)
desk.on('menu-show', ((what: { who: Girl; state: DeskState; screens: number; page?: boolean }) => {
  void Promise.race([ready, wait(350)]).then(() => {
    who = what.who
    prefs = structuredClone(what.state.prefs)
    screens = what.screens
    bare = what.page === true
    const working = what.state.cast.on.filter(one => prefs.out.includes(one) && !prefs.wall[one])
    team = prefs.together && working.length > 1 && working.includes(who)
    page = 0
    touch = new Touch()
    sized = -Infinity // (a size changed in the menu before is nothing to this one)
    aside = 0
    art = WORLDS[who].menu()
    sheets.forEach((sheet, i) => { sheet.replaceChildren(); sheet.hidden = i !== 0 })
    layOut()
    desk.menuSize(plan.w, plan.h)
  })
}) as (payload: never) => void)

addEventListener('pointermove', event => { touch.pointer = [event.clientX, event.clientY]; wake() })
document.addEventListener('pointerleave', () => { touch.pointer = null; wake() })
// a press that is taken away, or ends beside what was pressed, is over too
for (const name of ['pointerup', 'pointercancel'] as const) addEventListener(name, () => { if (touch.down) { touch.down = null; wake() } })
// beside the drawing there is nothing: a press there is a press outside
canvas.addEventListener('pointerdown', event => {
  const k = devicePixelRatio
  if (g.getImageData(Math.floor(event.offsetX * k), Math.floor(event.offsetY * k), 1, 1).data[3]! < 90) desk.menuClose()
})
addEventListener('keydown', event => {
  if (event.key === 'Escape') return desk.menuClose()
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  event.preventDefault()
  const all = [...sheets[page].querySelectorAll<HTMLElement>('button:not(:disabled), input')]
  const at = all.indexOf(document.activeElement as HTMLElement)
  all[(at + step + all.length + (at < 0 && step < 0 ? 1 : 0)) % all.length]?.focus({ preventScroll: true })
})
