// The figures' own door to the app (their page and their menu): nothing of the
// main window's calls is reachable from here.
import { contextBridge, ipcRenderer } from 'electron'

const ask = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args)
const tell = (channel: string) => (...args: unknown[]) => ipcRenderer.send(channel, ...args)
const EVENTS = new Set(['desk-state', 'desk-cursor', 'desk-walls', 'desk-asleep', 'desk-key', 'desk-roof', 'desk-papers', 'desk-bar', 'desk-together', 'desk-menu', 'menu-show'])

contextBridge.exposeInMainWorld('desk', {
  engine: ask('desk-engine'),
  picture: ask('desk-picture'),
  state: ask('desk-get'),
  answer: ask('desk-answer'),
  prefs: tell('desk-prefs'),
  menu: tell('desk-menu'),
  open: tell('desk-open'),
  freshUsage: tell('desk-usage'),
  catchClicks: tell('desk-catch'),
  report: tell('desk-report'),
  onRoof: tell('desk-onroof'),
  menuSize: tell('menu-size'),
  menuClose: tell('menu-close'),
  together: tell('menu-together'),
  rested: tell('desk-rested'),
  again: tell('desk-again'),
  quit: tell('desk-quit'),
  on(channel: string, fn: (payload: unknown) => void) {
    if (EVENTS.has(channel)) ipcRenderer.on(channel, (_event, payload) => fn(payload))
  },
})
