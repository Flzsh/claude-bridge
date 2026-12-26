// The window's only door to the app: a short list of calls and events.
// No Node, no file paths beyond the ones main chooses to share.

import { contextBridge, ipcRenderer } from 'electron'

type Provider = 'codex' | 'gemini' | 'claude'

const call =
  (channel: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(channel, ...args)

const EVENTS = new Set(['state', 'lines', 'runs', 'project', 'companion', 'companion-row', 'flow', 'tabs', 'ask', 'notice', 'roof', 'building'])

contextBridge.exposeInMainWorld('bridge', {
  state: call('state'),
  flow: call('flow'),
  answerGate: (gate: string, answer: string, text?: string, t0?: number) => ipcRenderer.invoke('answerGate', gate, answer, text, t0),
  setPaused: (paused: boolean, flow?: string) => ipcRenderer.invoke('setPaused', paused, flow),
  steer: (text: string) => ipcRenderer.invoke('steer', text),
  takeBack: (id: string) => ipcRenderer.invoke('takeBack', id),
  setTheme: (theme: string) => ipcRenderer.invoke('setTheme', theme),
  showFlow: (id: string | null) => ipcRenderer.invoke('showFlow', id),
  pickFolder: call('pickFolder'),
  setWorkdir: (path: string) => ipcRenderer.invoke('setWorkdir', path),
  send: (provider: Provider, prompt: string) => ipcRenderer.invoke('send', provider, prompt),
  stop: (provider: Provider) => ipcRenderer.invoke('stop', provider),
  newThread: (provider: Provider) => ipcRenderer.invoke('newThread', provider),
  clear: (provider: Provider) => ipcRenderer.invoke('clear', provider),
  setEffort: (provider: Provider, effort: string | null) => ipcRenderer.invoke('setEffort', provider, effort),
  setModel: (model: string) => ipcRenderer.invoke('setModel', model),
  setMode: (mode: string) => ipcRenderer.invoke('setMode', mode),
  codexAccountNext: call('codexAccountNext'),
  project: call('project'),
  startProject: (goal: string) => ipcRenderer.invoke('startProject', goal),
  setStage: (stage: string) => ipcRenderer.invoke('setStage', stage),
  setSize: (size: string) => ipcRenderer.invoke('setSize', size),
  addNote: (text: string) => ipcRenderer.invoke('addNote', text),
  runs: call('runs'),
  run: (id: string) => ipcRenderer.invoke('run', id),
  runReply: (id: string) => ipcRenderer.invoke('runReply', id),
  handoff: (mode: 'fill' | 'send', text: string) => ipcRenderer.invoke('handoff', mode, text),
  pin: call('pin'),
  companionToggle: call('companionToggle'),
  companionSet: (value: string) => ipcRenderer.invoke('companionSet', value),
  paneToggle: call('paneToggle'),
  companionOpen: call('companionOpen'),
  deckNext: call('deckNext'),
  setLead: (lead: string) => ipcRenderer.invoke('setLead', lead),
  stopLead: (flow: string) => ipcRenderer.invoke('stopLead', flow),
  setWorkflow: (workflow: unknown) => ipcRenderer.invoke('setWorkflow', workflow),
  resetWorkflow: call('resetWorkflow'),
  town: call('town'),
  usePlan: (name: string) => ipcRenderer.invoke('usePlan', name),
  savePlan: (name: string, steps?: unknown) => ipcRenderer.invoke('savePlan', name, steps),
  removePlan: (name: string) => ipcRenderer.invoke('removePlan', name),
  shape: (who: string, wish: string) => ipcRenderer.invoke('shape', who, wish),
  shapeStop: call('shapeStop'),
  shapeAnswer: (take: boolean, t: number) => ipcRenderer.invoke('shapeAnswer', take, t),
  roof: (at: unknown, papers: unknown) => ipcRenderer.invoke('roof', at, papers),
  petsSet: (change: unknown) => ipcRenderer.invoke('petsSet', change),
  tabs: call('tabs'),
  selectTab: (key: string) => ipcRenderer.invoke('selectTab', key),
  closeTab: (key: string) => ipcRenderer.invoke('closeTab', key),
  reopenTab: call('reopenTab'),
  openFolder: call('openFolder'),
  on: (event: string, listener: (payload: unknown) => void) => {
    if (!EVENTS.has(event)) return () => undefined
    const wrapped = (_event: unknown, payload: unknown) => listener(payload)
    ipcRenderer.on(event, wrapped)
    return () => ipcRenderer.removeListener(event, wrapped)
  },
})
