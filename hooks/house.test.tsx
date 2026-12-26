// The painted pane in the engine itself: a session in a folder of made-up files, the pane
// mounted as the desktop app mounts it, its controls pressed.
import type { On } from 'claude-code'
import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { FlowEvent } from '../core/flow'

const T = 1_800_000_000
const DIR = 'C:/work'
const PANE = {
  plugin: 'codex-bridge',
  component: 'Pane',
  requestId: 'bridge',
  props: { title: 'Bridge', isFocused: false, bodyColumns: 48, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const flow = (events: (Partial<FlowEvent> & { t: number })[], id = 'f1', title = 'make the quiz page shorter') =>
  [{ t: T - 600, flow: id, kind: 'flow', title, size: 'large' }, ...events.map(e => ({ flow: id, ...e, t: T - 600 + e.t }))].map(e => JSON.stringify(e)).join('\n')
const ASK = [{ t: 0, id: 'a', lane: 'you' as const, phase: 0, state: 'running' as const, title: 'make the quiz page' }, { t: 1, id: 'a', state: 'done' as const }]
const BUILD = [{ t: 20, id: 'b', lane: 'codex' as const, phase: 4, state: 'running' as const, title: 'build the cards', meter: [3, 8, 'files'] as [number, number, string] }]
const GATE = [{ t: 560, id: 'g', lane: 'you' as const, phase: 3, kind: 'gate' as const, state: 'waiting' as const, title: 'build it this way?', wait: 180, until: T + 140, summary: 'One page.' }]
const record = (id: string, title: string, more = {}) => JSON.stringify({ flow: id, workdir: DIR, title, state: 'live', t: T - 5, t0: T - 600, chat: 'me', ...more })

/** A session over `files` (by their end), begun and looked at once. */
async function session($: Engine, on: On, files: Record<string, string>, art = true) {
  const clock = mock.clock(on, { now: T * 1000 })
  const runs: string[][] = []
  const box = { text: '' }
  const path = (p: string) => p.replace(/\\/g, '/')
  const find = (p: string) => Object.keys(files).find(name => path(p).endsWith(name))
  // what lies in a folder: its files, and the folders further in
  const inside = (p: string) => {
    const found = new Map<string, 'file' | 'dir'>()
    for (const name of Object.keys(files)) {
      const parts = name.split('/')
      for (let i = 1; i < parts.length; i++) if (path(p).endsWith(parts.slice(0, i).join('/'))) found.set(parts[i]!, i === parts.length - 1 ? 'file' : 'dir')
    }
    return [...found].map(([name, kind]) => ({ name, kind, size: 1 }))
  }
  let version = 1
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'me' }))
  on('store.get', () => ({ value: undefined }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('env.get', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'codex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('fs.exists', (_, e) => ({ value: find(e.path) !== undefined || inside(e.path).length > 0 || path(e.path).endsWith('Git/bin/bash.exe') }))
  on('fs.list', (_, e) => ({ value: inside(e.path) as never }))
  on('fs.stat', (_, e) => ({ value: { kind: 'file', size: (files[find(e.path) ?? ''] ?? '').length, mtimeMs: version } as never }))
  on('fs.write', (_, e) => { const name = path(e.path); files[find(name) ?? name.split('/').slice(-2).join('/')] = e.text; version++; return { value: undefined } })
  on('fs.read', (_, e) => {
    if (e.path.endsWith('.avif')) { if (!art) throw new Error('gone'); return { value: { base64: 'AAAA' } as never } }
    return { value: files[find(e.path) ?? ''] ?? '' }
  })
  on('process.run', (_, e) => { runs.push([...e.argv]); return { value: { exitCode: 0, stdout: 'ANSWER=ok', stderr: '' } as never } })
  on('prompt.read', () => ({ value: { text: box.text, cursor: 0 } }))
  on('prompt.fill', (_, e) => { box.text += e.text; return { isFilled: true } as never })
  await $.session.start({ cwd: DIR, surface: 'desktop', isInteractive: true })
  await clock.advance(6000)
  return { clock, runs, box, files, touch: () => { version++ } }
}
const house = (more = {}) => ({ 'status/look.json': JSON.stringify({ theme: 'house', pane: 'white', ...more }) })
const running = { ...house(), 'flows/f1.json': record('f1', 'make the quiz page shorter'), '.bridge/flow.jsonl': flow([...ASK, ...BUILD]) }

test('a workflow in the painted look: pictures in layers, their words said once, and what can be pressed', async ($, on) => {
  const { runs } = await session($, on, { ...running })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const pictures = await ui.findAll({ type: 'Svg' })
  expect(pictures.length).toBeGreaterThan(8)
  const said = pictures.map(one => String(one.props.alt)).filter(Boolean)
  expect(said.join(' ')).toContain('Build the cards')
  expect(pictures.some(one => one.props.isInteractive)).toBe(false)
  expect(await ui.findAll({ type: 'Input' })).toEqual([])
  for (const key of ['flow-pause', 'open-app', 'ask-codex', 'pane-white', 'floor-a']) expect([key, (await ui.find({ type: 'Button', key })) !== undefined]).toEqual([key, true])
  await ui.press({ key: 'flow-pause' })
  expect(runs.some(argv => argv.slice(-2).join(' ') === 'answer pause')).toBe(true)
  await ui.press({ key: 'floor-a' })
  expect(await ui.find({ type: 'Button', key: 'floor-story' })).not.toBe(undefined)
  await ui.press({ key: 'floor-story' })
  expect(await ui.find({ type: 'Button', key: 'floor-story' })).toBe(undefined)
  await ui.press({ key: 'ask-codex' })
  expect(runs.some(argv => argv.includes('--ask=codex'))).toBe(true)
  await ui.unmount()
})

test('a step ends: its floor is laid once, and no press, nor day and night, lays it again', async ($, on) => {
  const { clock, files, touch } = await session($, on, { ...running })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sources = async () => (await ui.findAll({ type: 'Svg' })).map(one => String(one.props.source))
  const laying = async () => (await sources()).filter(one => /@keyframes in\{/.test(one)).length
  // whoever goes up or comes down: her picture is a loop, which a press must not cut
  const jumping = async () => (await sources()).filter(one => /@keyframes h\{/.test(one))
  expect([await laying(), (await jumping()).length]).toEqual([0, 0])
  files['.bridge/flow.jsonl'] = flow([...ASK, ...BUILD, { t: 602, id: 'b', state: 'done' }, { t: 603, id: 'c', lane: 'claude', phase: 4, state: 'running', title: 'paint the page' }])
  touch()
  await clock.advance(6000)
  const jumps = await jumping()
  expect([await laying(), jumps.length]).toEqual([1, 2])
  await clock.advance(6000)
  expect([await laying(), await jumping()]).toEqual([1, jumps])
  await ui.press({ key: 'floor-a' })
  expect([await laying(), await jumping()]).toEqual([0, jumps])
  await ui.press({ key: 'floor-story' })
  expect([await laying(), await jumping()]).toEqual([0, jumps])
  await ui.press({ key: 'pane-white' })
  expect([await laying(), (await jumping()).length]).toEqual([0, 0])
  await clock.advance(6000)
  expect([await laying(), (await jumping()).length]).toEqual([0, 0])
  await ui.unmount()
})

test('a review is answered from the board', async ($, on) => {
  const { runs } = await session($, on, { ...running, '.bridge/flow.jsonl': flow([...ASK, ...GATE]) })
  for (const [key, word] of [['gate-approve', 'approve'], ['gate-decline', 'decline']] as const) {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect((await ui.find({ type: 'Button', key }))?.props.label).toBe(word === 'approve' ? 'Approve' : 'Decline')
    await ui.press({ key })
    expect(runs.at(-1)?.slice(-4)).toEqual(['answer', word, '--gate', 'g'])
    await ui.unmount()
  }
})

test('tabs: the chat has one workflow in front, a press brings another', async ($, on) => {
  const events = `${flow([...ASK, ...BUILD])}\n${flow(ASK, 'f2', 'fix the sign in')}`
  await session($, on, { ...running, '.bridge/flow.jsonl': events, 'flows/f2.json': record('f2', 'fix the sign in', { t: T - 90 }) })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const words = async () => (await ui.findAll({ type: 'Svg' })).map(one => String(one.props.alt)).join(' ')
  expect(await words()).toContain('Build the cards')
  await ui.press({ key: 'tab-f2' })
  expect(await words()).toContain('Fix the sign in. ')
  await ui.unmount()
})

test('with none running: a new one is begun in the chat, and what is written there stays', async ($, on) => {
  const { box } = await session($, on, { ...house() })
  box.text = 'hello'
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'new-workflow' })
  await ui.press({ key: 'new-workflow' })
  expect(box.text).toBe('hello Start a Bridge workflow: ')
  await ui.unmount()
})

test('day and night are switched from the meadow, and the look stays the painted one', async ($, on) => {
  const { files } = await session($, on, { ...running })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Button', key: 'pane-white' }))?.props.label).toBe('Night')
  await ui.press({ key: 'pane-white' })
  expect(JSON.parse(files['status/look.json']!)).toEqual({ theme: 'house', pane: 'dark' })
  expect((await ui.find({ type: 'Button', key: 'pane-white' }))?.props.label).toBe('Day')
  await ui.unmount()
})

test('less motion asked for: every picture stands still', async ($, on) => {
  await session($, on, { ...running })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.setMotionReduced(true)
  const all = await ui.findAll({ type: 'Svg' })
  expect(all.length).toBeGreaterThan(8)
  const moving = all.filter(one => /@keyframes|<animate/.test(decodeURIComponent(String(one.props.source))))
  expect(moving.length).toBe(0)
  await ui.unmount()
})

test('a seat that lays no pictures over one another, or none that can be read, has the drawn one; the terminal its words', async ($, on) => {
  await session($, on, { ...running }, false)
  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect([surface, (await ui.findAll({ type: 'Svg' })).length]).toEqual([surface, 1])
    expect(await ui.find({ type: 'Button', key: 'flow-pause' })).not.toBe(undefined)
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^Workflow: / }))?.text).toContain('Build the cards')
  await ui.unmount()
})

test('the runs lie on a sheet under the painting: what each was for, opened its brief and reply', async ($, on) => {
  const status = (more: object) => JSON.stringify({ provider: 'codex', model: 'gpt-6.2-sol', effort: 'high', workdir: DIR, chat: 'me', ...more })
  await session($, on, {
    ...running,
    'runs/20270115-a/status.json': status({ title: 'write the parser', state: 'done', startedAt: T - 900, endedAt: T - 300, exit: 0 }),
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  if (!(await ui.find({ type: 'Button', key: 'toggle-runs' }))) throw new Error('no list of runs')
  await ui.press({ key: 'toggle-runs' })
  expect((await ui.find({ type: 'Text', text: /write the parser/i }))?.text).toBe('write the parser')
  expect((await ui.find({ type: 'Text', text: /ago$/ }))?.text).toContain('10 min, 5 min ago')
  await ui.press({ key: 'hide-finished' })
  expect(await ui.find({ type: 'Button', key: 'toggle-runs' })).toBe(undefined)
  await ui.unmount()
})
