// The figures on the desktop, seen from the app: one see-through window over the
// work area that lets every click through until the pointer is on one of them,
// their menu, their place in the tray, their settings, and the real work and
// usage they are told of.

import { app, BrowserWindow, ipcMain, Menu, nativeImage, powerMonitor, screen, Tray, type Display } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { castOf, GIRLS, type Cast, type Girl, type Scene } from '../../../core/cast'
import { fresh } from '../../../core/usage'
import { mendPrefs, type DeskPatch, type DeskState, type OnRoof, type Papers, type Prefs, type Roof } from '../pets/share'
import { wallsOf, type Rect, type Side } from '../pets/stage'
import { UsageReader } from './usage'
import { Watcher } from './watcher'

export type PetsHost = {
  appDir: string
  distDir: string
  icon: string
  statusDir: string
  runsDir: string
  prefs(): unknown
  save(prefs: Prefs): void
  /** What happens now, and which workflow it is. */
  scene(): { scene: Scene; flow: string }
  answer(flow: string, gate: string, answer: 'approve' | 'decline'): Promise<unknown>
  openMain(): void
  /** The settings changed: the window shows them too. */
  changed(): void
  /** Somebody stands on the building in the window, and lays its floors. */
  onRoof(how: OnRoof): void
  /** Tests only: the page fills this area instead of a screen, and the real pointer is left out. */
  area?: Rect
}

const NAME: Record<Girl, string> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini' }
const LEVEL = 'screen-saver' as const
const QUIET_CAST: Cast = { on: [], roles: { claude: { act: null, line: '', detail: '', since: 0 }, gpt: { act: null, line: '', detail: '', since: 0 }, gemini: { act: null, line: '', detail: '', since: 0 } }, cues: [], floors: [], asks: null, paused: false }

export class Pets {
  prefs: Prefs
  readonly usage: UsageReader
  desk: BrowserWindow | null = null
  menu: BrowserWindow | null = null
  private tray: Tray | null = null
  private watcher: Watcher
  private engine: Promise<string> | null = null
  private sent = ''
  private cursor = { x: NaN, y: NaN }
  private timer: NodeJS.Timeout | null = null
  private catching = false
  private full = false
  private asleep = false
  private menuFor: Girl = 'claude'
  private menuShut: NodeJS.Timeout | null = null
  private saving: NodeJS.Timeout | null = null
  readonly reports: Record<string, unknown>[] = []

  constructor(private readonly host: PetsHost) {
    this.prefs = mendPrefs(host.prefs())
    this.usage = new UsageReader({ statusDir: host.statusDir, runsDir: host.runsDir }, () => this.push())
    this.watcher = new Watcher(host.appDir, {
      full: at => {
        const own = this.display().bounds
        const here = at !== null && (() => {
          const spot = process.platform === 'win32' ? screen.screenToDipPoint({ x: Math.round((at.x + at.right) / 2), y: Math.round((at.y + at.bottom) / 2) }) : { x: at.x, y: at.y }
          return spot.x >= own.x && spot.x < own.x + own.width && spot.y >= own.y && spot.y < own.y + own.height
        })()
        this.full = here
        this.rest()
      },
      key: (key, down) => this.desk?.webContents.send('desk-key', { key, down }),
    })
    this.wire()
  }

  start() {
    this.makeTray()
    this.watcher.start()
    // started behind the lock screen: nobody can see them yet
    if (powerMonitor.getSystemIdleState(60) === 'locked') this.sleep(true)
    this.follow()
    this.keys()
    this.clock = setInterval(() => this.tick(), 20_000)
    powerMonitor.on('lock-screen', () => this.sleep(true))
    powerMonitor.on('unlock-screen', () => this.sleep(false))
    powerMonitor.on('suspend', () => this.sleep(true))
    powerMonitor.on('resume', () => this.sleep(powerMonitor.getSystemIdleState(60) === 'locked'))
    const fit = () => this.fit()
    screen.on('display-added', fit)
    screen.on('display-removed', fit)
    screen.on('display-metrics-changed', fit)
    for (const who of GIRLS) this.usage.look(who)
  }

  stop() {
    if (this.timer) clearTimeout(this.timer)
    if (this.clock) clearInterval(this.clock)
    // a setting changed a moment ago is kept too
    if (this.saving) {
      clearTimeout(this.saving)
      this.saving = null
      this.host.save(this.prefs)
    }
    this.watcher.stop()
    this.tray?.destroy()
    this.tray = null
    this.desk?.destroy()
    this.menu?.destroy()
  }

  /** Whether anyone is out: the app stays while the window is closed. */
  get out() {
    return this.prefs.on && this.prefs.out.length > 0
  }

  // ---- settings

  get settings() {
    return this.prefs
  }
  /** Their menu is up and has the keyboard. */
  get choosing() {
    return this.menu?.isFocused() ?? false
  }
  /** What each AI has used, as the hover card shows it. */
  get counts() {
    return this.state().usage
  }

  patch(change: DeskPatch) {
    const next = mendPrefs(
      {
        ...this.prefs,
        ...change,
        size: { ...this.prefs.size, ...change.size },
        at: { ...this.prefs.at, ...change.at },
        wall: { ...this.prefs.wall, ...change.wall },
      },
      this.prefs,
    )
    if (JSON.stringify(next) === JSON.stringify(this.prefs)) return
    const place = next.screen !== this.prefs.screen
    if (next.rest !== this.prefs.rest) this.since = Date.now()
    this.prefs = next
    this.keys()
    if (place) this.fit()
    if (this.saving) clearTimeout(this.saving)
    this.saving = setTimeout(() => {
      this.saving = null
      this.host.save(this.prefs)
    }, 250)
    this.follow()
    this.push()
    this.host.changed()
  }

  // ---- the window over the work area

  private display(): Display {
    const all = screen.getAllDisplays()
    return all[this.prefs.screen] ?? screen.getPrimaryDisplay()
  }

  private follow() {
    if (this.out && !this.desk) this.make()
    else if (!this.out && this.desk) {
      this.desk.destroy()
      this.desk = null
      this.sent = ''
      this.host.onRoof({ on: false, flow: '', laid: 0, sink: 0 })
    }
    this.trayMenu()
  }

  private make() {
    const area = this.host.area ?? this.display().workArea
    const desk = (this.desk = new BrowserWindow({
      ...area,
      icon: this.host.icon,
      title: 'Bridge on the desktop',
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: join(this.host.distDir, 'door.cjs'),
        // kept in memory only: nothing the page loads is written to the disk
        partition: 'bridge-desk',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    }))
    desk.setAlwaysOnTop(true, LEVEL)
    desk.setIgnoreMouseEvents(true)
    this.catching = false
    desk.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    desk.webContents.on('will-navigate', event => event.preventDefault())
    desk.webContents.on('render-process-gone', (_event, details) => {
      this.report({ gone: details.reason })
      this.host.onRoof({ on: false, flow: '', laid: 0, sink: 0 })
      if (this.desk !== desk) return
      desk.destroy()
      this.desk = null
      this.sent = ''
      // the graphics driver gave up on her: she comes back by herself, a few times at most
      if (this.falls++ < 3) setTimeout(() => this.follow(), 4000)
    })
    void desk.loadFile(join(this.host.distDir, 'desk.html'))
    desk.once('ready-to-show', () => {
      if (this.desk !== desk) return
      if (this.asleep) desk.webContents.send('desk-asleep', true)
      else desk.showInactive()
      desk.webContents.send('desk-walls', this.walls())
      if (this.roofSent) desk.webContents.send('desk-roof', JSON.parse(this.roofSent))
      if (this.papersSent !== '[]') desk.webContents.send('desk-papers', JSON.parse(this.papersSent))
      this.watch()
    })
  }
  private falls = 0

  private walls(): Side[] {
    const own = this.display()
    const others: Rect[] = screen.getAllDisplays().filter(one => one.id !== own.id).map(one => one.bounds)
    return wallsOf(own.bounds, own.workArea.y + own.workArea.height / 2, others)
  }

  private fit() {
    if (!this.desk) return
    this.desk.setBounds(this.host.area ?? this.display().workArea)
    this.desk.webContents.send('desk-walls', this.walls())
  }

  /** The building in the app's window can be stood on, here on the screen; null: nobody looks at it. */
  roof(at: Roof | null) {
    const area = this.host.area ?? this.display().workArea
    const here = at && this.prefs.link && at.x > area.x && at.x < area.x + area.width && at.y > area.y && at.y < area.y + area.height + 200
    const next = here ? JSON.stringify({ ...at, x: at.x - area.x, y: at.y - area.y }) : ''
    if (next === this.roofSent) return
    this.roofSent = next
    this.desk?.webContents.send('desk-roof', next ? JSON.parse(next) : null)
  }
  private roofSent = ''
  /** What can be pressed in the app's window while it is in use, on the screen. */
  papers(all: Papers) {
    const area = this.host.area ?? this.display().workArea
    const next = JSON.stringify(all.map(([l, t, r, b]) => [l - area.x, t - area.y, r - area.x, b - area.y]))
    if (next === this.papersSent) return
    this.papersSent = next
    this.desk?.webContents.send('desk-papers', JSON.parse(next))
  }
  private papersSent = '[]'

  private sleep(on: boolean) {
    this.locked = on
    this.rest()
  }
  private locked = false

  /** Out of the way, and no work at all, while an app fills the screen or nobody can see her. */
  private rest() {
    const asleep = this.locked || (this.full && this.prefs.shy)
    if (asleep === this.asleep) return
    this.asleep = asleep
    this.keys()
    if (!this.desk) return
    this.desk.webContents.send('desk-asleep', asleep)
    if (asleep) this.desk.hide()
    else {
      this.desk.showInactive()
      this.desk.setAlwaysOnTop(true, LEVEL)
    }
  }

  /** Keys are only looked at while somebody is there to press them too. */
  private keys() {
    const who = this.prefs.keys
    this.watcher.setKeys(who !== null && !this.asleep && this.prefs.on && this.prefs.out.includes(who))
  }

  // ---- a break now and then

  private clock: NodeJS.Timeout | null = null
  /** Since when the owner has been at the computer: three minutes away count as a break. */
  private since = Date.now()
  private tick() {
    if (this.locked || powerMonitor.getSystemIdleTime() > 180) this.since = Date.now()
    this.push()
  }
  private tired() {
    const minutes = Math.floor((Date.now() - this.since) / 60_000)
    // told in steps of the chosen length, so the page hears of it once
    return this.prefs.rest && minutes >= this.prefs.rest ? this.prefs.rest * Math.floor(minutes / this.prefs.rest) : 0
  }

  /** The pointer, watched from here: a page that lets clicks through never hears of it. */
  private watch() {
    if (this.timer) clearTimeout(this.timer)
    const look = () => {
      let next = 120
      if (this.desk && !this.asleep && !this.host.area) {
        const p = screen.getCursorScreenPoint()
        const moved = p.x !== this.cursor.x || p.y !== this.cursor.y
        const b = this.desk.getBounds()
        if (moved) {
          this.cursor = p
          this.desk.webContents.send('desk-cursor', { x: p.x - b.x, y: p.y - b.y })
          this.moved = Date.now()
        }
        next = this.catching || Date.now() - this.moved < 1500 ? 24 : 60
        if (!this.desk.isAlwaysOnTop()) this.desk.setAlwaysOnTop(true, LEVEL)
      }
      this.timer = setTimeout(look, next)
    }
    look()
  }
  private moved = 0

  // ---- what they are told

  private state(): DeskState {
    const { scene, flow } = this.prefs.link ? this.host.scene() : { scene: null, flow: '' }
    const now = Date.now() / 1000
    const usage = this.usage.now
    const idle = powerMonitor.getSystemIdleTime()
    return {
      prefs: this.prefs,
      cast: scene ? castOf(scene) : QUIET_CAST,
      usage: { claude: usage.claude && fresh(usage.claude, now), gpt: usage.gpt && fresh(usage.gpt, now), gemini: usage.gemini && fresh(usage.gemini, now) },
      flow,
      // only what matters is told: here, away for a minute, away for long
      idle: idle > 600 ? 601 : idle > 60 ? 61 : 0,
      tired: this.tired(),
    }
  }

  /** Called at every look at the files: the page hears of it only when something changed. */
  push() {
    if (!this.desk && !this.menu) return
    const state = this.state()
    const text = JSON.stringify(state)
    if (text === this.sent) return
    this.sent = text
    this.desk?.webContents.send('desk-state', state)
    this.menu?.webContents.send('desk-state', state)
  }

  look() {
    void this.usage.claude().catch(() => undefined)
    this.push()
  }

  private report(what: Record<string, unknown>) {
    this.reports.push({ at: Date.now(), ...what })
    if (this.reports.length > 50) this.reports.shift()
  }

  // ---- the menu

  private showMenu(who: Girl) {
    this.menuFor = who
    if (this.menuShut) clearTimeout(this.menuShut)
    if (!this.menu) {
      const menu = (this.menu = new BrowserWindow({
        width: 260,
        height: 420,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        hasShadow: false,
        show: false,
        icon: this.host.icon,
        title: 'Bridge',
        webPreferences: { preload: join(this.host.distDir, 'door.cjs'), partition: 'bridge-desk', contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
      }))
      menu.setAlwaysOnTop(true, LEVEL)
      menu.on('blur', () => this.hideMenu())
      menu.on('closed', () => {
        if (this.menu === menu) this.menu = null
      })
      menu.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      menu.webContents.on('will-navigate', event => event.preventDefault())
      void menu.loadFile(join(this.host.distDir, 'menu.html'))
      menu.webContents.once('did-finish-load', () => this.openMenu())
      return
    }
    this.openMenu()
  }
  private openMenu() {
    this.menu?.webContents.send('menu-show', { who: this.menuFor, state: this.state(), screens: screen.getAllDisplays().length })
  }
  private hideMenu() {
    if (!this.menu?.isVisible()) return
    this.menu.hide()
    // given back when it has not been needed for a while
    if (this.menuShut) clearTimeout(this.menuShut)
    this.menuShut = setTimeout(() => this.menu?.destroy(), 60_000)
  }

  private wire() {
    const mine = (sender: Electron.WebContents) => sender === this.desk?.webContents || sender === this.menu?.webContents
    const ask = (channel: string, fn: (...args: unknown[]) => unknown) =>
      ipcMain.handle(channel, (event, ...args) => {
        if (!mine(event.sender)) throw new Error('Not from the desktop')
        return fn(...args)
      })
    const hear = (channel: string, fn: (...args: unknown[]) => void) =>
      ipcMain.on(channel, (event, ...args) => {
        if (mine(event.sender)) fn(...args)
      })
    const girl = (value: unknown): Girl | null => (GIRLS.includes(value as Girl) ? (value as Girl) : null)
    ask('desk-engine', () => (this.engine ??= readFile(join(this.host.distDir, 'engine.js'), 'utf8')))
    ask('desk-picture', async value => {
      const who = girl(value)
      if (!who) return null
      // a copy the owner put with the app; without one the page loads the published picture
      const file = await readFile(join(this.host.appDir, 'cast', `${who}.webp`)).catch(() => null)
      return file ? file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) : null
    })
    ask('desk-get', () => this.state())
    ask('desk-answer', (flow, gate, answer) => {
      if (typeof flow !== 'string' || typeof gate !== 'string' || (answer !== 'approve' && answer !== 'decline')) throw new Error('Unknown answer')
      return this.host.answer(flow, gate, answer)
    })
    hear('desk-prefs', change => {
      if (change && typeof change === 'object') this.patch(change as DeskPatch)
    })
    hear('desk-menu', value => {
      const who = girl(value)
      if (who) this.showMenu(who)
    })
    hear('desk-open', () => {
      this.hideMenu()
      this.host.openMain()
    })
    hear('desk-usage', value => {
      const who = girl(value)
      if (who) this.usage.look(who)
    })
    hear('desk-catch', on => {
      if (!this.desk) return
      this.catching = on === true
      this.desk.setIgnoreMouseEvents(!this.catching)
    })
    hear('desk-onroof', how => {
      const { on, flow, laid, sink } = (how ?? {}) as Partial<OnRoof>
      if (typeof on === 'boolean' && typeof flow === 'string' && Number.isFinite(laid) && Number.isFinite(sink)) this.host.onRoof({ on, flow, laid: laid!, sink: sink! })
    })
    hear('desk-report', what => {
      if (what && typeof what === 'object') this.report(what as Record<string, unknown>)
    })
    hear('menu-size', (width, height) => {
      if (!this.menu || typeof width !== 'number' || typeof height !== 'number') return
      const p = screen.getCursorScreenPoint()
      const area = screen.getDisplayNearestPoint(p).workArea
      const w = Math.min(600, Math.ceil(width))
      const h = Math.min(area.height, Math.ceil(height))
      const x = Math.min(Math.max(area.x, p.x - 24), area.x + area.width - w)
      const y = p.y - h + 24 >= area.y ? Math.min(p.y - h + 24, area.y + area.height - h) : Math.min(p.y - 12, area.y + area.height - h)
      this.menu.setBounds({ x: Math.round(x), y: Math.round(Math.max(area.y, y)), width: w, height: h })
      this.menu.show()
      this.menu.focus()
    })
    hear('menu-close', () => this.hideMenu())
    hear('desk-rested', () => {
      this.since = Date.now()
      this.push()
    })
    hear('desk-quit', () => app.quit())
  }

  // ---- the tray: there when everyone is hidden, or lets clicks through

  private makeTray() {
    const image = nativeImage.createFromPath(this.host.icon)
    this.tray = new Tray(image.isEmpty() ? image : image.resize({ width: 16, height: 16 }))
    this.tray.setToolTip('Bridge')
    this.tray.on('click', () => this.host.openMain())
    this.trayMenu()
  }
  private trayMenu() {
    if (!this.tray) return
    const p = this.prefs
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open Bridge', click: () => this.host.openMain() },
        { type: 'separator' },
        { label: 'On the desktop', type: 'checkbox', checked: p.on, click: () => this.patch({ on: !p.on, ...(!p.on && !p.out.length ? { out: [...GIRLS] } : {}) }) },
        ...GIRLS.map(who => ({ label: NAME[who], type: 'checkbox' as const, enabled: p.on, checked: p.out.includes(who), click: () => this.patch({ out: p.out.includes(who) ? p.out.filter(one => one !== who) : [...p.out, who] }) })),
        { type: 'separator' },
        { label: 'Clicks go through', type: 'checkbox', enabled: p.on, checked: p.through, click: () => this.patch({ through: !p.through }) },
        { label: 'Quiet', type: 'checkbox', enabled: p.on, checked: p.quiet, click: () => this.patch({ quiet: !p.quiet }) },
        { type: 'separator' },
        { label: 'Quit Bridge', click: () => app.quit() },
      ]),
    )
  }
}
