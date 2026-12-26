import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Flow, Frame, Settings, TabInfo } from '../src/renderer/flow/controller'
import type { Step } from '../../core/flow'
import { ready } from '../../core/plans'
import { withLead } from '../../core/workflow'
import { cap, linesIn } from '../src/renderer/flow/ink'
import { cellWidth, fit, wrapCells } from '../src/renderer/flow/term'

// The pages of the window as HTML, from data like the owner's and from data nobody hoped for.
;(globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: false })
const cards = await import('../src/renderer/house/cards')
const { day } = await import('../src/renderer/house/bits')
const { Flow: Controller, leftWords, readiness, saying } = await import('../src/renderer/flow/controller')
const { roomFor } = await import('../src/renderer/flow/controller')

const NOW = 1_800_000_000
const NASTY = '"><img src=x onerror=alert(1)> 给习惯打卡应用加上离线同步 & a very long name that goes on and on'
const workflow = ready('claude')[0]!.workflow
const settings = (more: Partial<Settings> = {}) => ({
  workdir: 'C:\\work\\habit', recent: ['C:\\work\\habit', `C:\\work\\${NASTY}`], theme: 'house', pane: 'white', companion: 'auto', pinned: false, workflow, plans: [{ name: NASTY, workflow }],
  models: ['a', 'b'], codexModel: 'a', efforts: { claude: null, codex: 'high', gemini: null }, effortChoices: { claude: ['high'], codex: ['low', 'high'], gemini: ['high'] }, mode: 'read-only', codexAccounts: [], codexAccount: 'main', able: ['claude', 'codex', 'gemini'],
  pets: { prefs: { on: true, out: ['claude'], size: { team: 190, claude: 190, gpt: 190, gemini: 190 }, together: true, link: true, quiet: false, through: false, shy: true, stay: false, keys: null, rest: 0 },
    usage: { claude: { five: { used: 0, resets: NOW + 60 }, week: { used: 100, resets: NOW + 86400 }, context: { percent: 3, tokens: 5000, window: 200000 } }, gpt: null, gemini: null } },
  ...more,
}) as unknown as Settings
const gate = { id: 'g', lane: 'you', kind: 'gate', title: NASTY, state: 'waiting', t0: NOW - 10, until: NOW + 20, wait: 30, phase: 5, after: [], logs: [{ t: NOW - 9, mark: '#', text: ` 1  ${NASTY}|C G` }, { t: NOW - 9, mark: '?', text: `A|${NASTY}` }] } as unknown as Step
const flow = (more: Record<string, unknown> = {}) => ({ info: { id: 'f', title: NASTY, state: 'running', t: NOW - 600 }, events: [], lead: 'claude', paused: false, input: '', sending: false, choice: -1, tab: 'progress', target: () => 'claude', runDetail: () => null, ...more }) as unknown as Flow
const frame = { now: NOW, steps: new Map([[gate.id, gate]]), running: [], gate, phase: 5 } as unknown as Frame

test('every page says something for any data, and nothing it was given becomes markup', () => {
  const st = settings()
  const bench = { plan: '·now', size: 'large', at: 4, adding: null, naming: true, drop: false, draft: null } as const
  const sheets = {
    folder: cards.folderCard(st), review: cards.askCard(flow(), gate, NOW), opening: cards.openingCard(flow()), done: cards.doneCard(flow(), frame, [{ who: 'claude+gpt' }, { who: 'you' }]),
    town: cards.townCard([{ id: 'x', title: NASTY, t: NOW, done: true, makers: ['claude'] }] as never, NOW, 'x'), empty: cards.townCard([], NOW, null),
    plan: cards.planCard(st, bench), named: cards.planCard(st, { ...bench, plan: NASTY, at: null }), add: cards.newCard(st, 'claude'),
    who: cards.whoCard(st, 'gpt', NOW), full: cards.whoCard(st, 'claude', NOW), team: cards.allCard(st, true), settings: cards.settingsCard(st),
  }
  for (const [name, sheet] of Object.entries(sheets)) {
    const html = `${sheet.body}${sheet.foot ?? ''}${sheet.after ?? ''}`
    assert.ok(html.length > 20, name)
    assert.doesNotMatch(html, /<img src=x|undefined|\[object|NaN/, name)
    // the page's rules allow no style attributes: a size in HTML goes through data-s
    assert.doesNotMatch(html, /\sstyle=/, name)
  }
})

test('what cannot stand on this desktop is not offered, and the reason is said', () => {
  const deskNote = 'The figures need X11.'
  const without = settings({ desk: false, deskNote })
  for (const { body } of [cards.allCard(without, true), cards.settingsCard(without)]) {
    assert.ok(body.includes(deskNote))
    assert.doesNotMatch(body, /On the desktop|Companion bar|Stay on top/)
  }
  assert.doesNotMatch(cards.whoCard(without, 'claude', NOW).body, /On the desktop/)
  // only the figures lack something: everything stays, and the reason stands with it
  const some = settings({ desk: true, deskNote })
  assert.match(cards.allCard(some, true).body, /On the desktop.*The figures need X11\./s)
  assert.match(cards.settingsCard(some).body, /Companion bar/)
  assert.doesNotMatch(cards.settingsCard(some).body, /X11/)
})

test('a review can be answered, in every kind there is', () => {
  const words = (step: Step) => cards.answersTo(step).map(one => one.answer)
  assert.deepEqual(words(gate), ['approve', 'decline'])
  assert.equal(words({ ...gate, noAuto: true } as Step)[0], 'approve')
})

test('one that fails while another works on is told, until somebody takes it up again', () => {
  const step = (id: string, lane: string, state: string, t0: number, t1?: number) => ({ id, lane, state, title: `${lane} works`, t0, t1, tState: t1 ?? t0, phase: 4, after: [], logs: [] }) as unknown as Step
  const steps = (...all: Step[]) => new Map(all.map(one => [one.id, one]))
  const lost = step('b2', 'claude', 'failed', NOW - 50, NOW - 20), busy = step('b1', 'codex', 'running', NOW - 50)
  const ids = (all: Step[]) => all.map(one => one.id)
  assert.deepEqual(ids(cards.fellBeside(steps(busy, lost), 'b1')), ['b2'])
  // also once the other one is done, and seen from the one that failed
  assert.deepEqual(ids(cards.fellBeside(steps({ ...busy, state: 'done', t1: NOW } as Step, lost), 'b2')), ['b2'])
  assert.deepEqual(ids(cards.fellBeside(steps(busy, lost, step('b3', 'claude', 'running', NOW - 10)), 'b1')), [])
  // the work of another step of the workflow is none of its business
  assert.deepEqual(ids(cards.fellBeside(steps(busy, { ...lost, phase: 1 } as Step), 'b1')), [])
  // its name stands beside the other's, with a cross and in words
  const { body } = cards.stepCard(flow(), { ...frame, steps: steps(busy, lost), gate: null, running: [busy] } as unknown as Frame, busy, [lost, busy])
  assert.match(body, /class=" fell" aria-label="Claude, failed"/)
  assert.doesNotMatch(body, /aria-label="Codex, failed"/)
})

test('the boards keep names one can read: what finds no room is behind the last one, nothing is lost', () => {
  const tab = (key: string, mark: TabInfo['mark'], active = false) => ({ key, flow: key, title: key, workdir: 'C:\\w', folder: 'w', active, mark }) as TabInfo
  const day = [tab('a', 'done'), tab('b', 'done'), tab('c', 'wait'), tab('d', 'fell'), ...Array.from({ length: 8 }, (_, i) => tab(`e${i}`, 'done')), tab('f', 'done', true), tab('g', 'work')]
  for (const width of [696, 1016, 1336, 2396]) {
    const { shown, rest } = roomFor(day, width)
    // side by side with the gaps between them, and the board for the rest where there is one
    if (shown.length > 1) assert.ok((width - (rest.length ? 88 + 9 : 0) - (shown.length - 1) * 9) / shown.length >= 150, `${width}`)
    assert.deepEqual([...shown, ...rest].map(one => one.key).sort(), day.map(one => one.key).sort())
    // the one in front, the one that waits and the one at work never go behind; the order stays that of their beginning
    for (const key of ['f', 'c', 'g']) assert.ok(shown.some(one => one.key === key), `${width} ${key}`)
    assert.deepEqual(shown, day.filter(one => shown.includes(one)))
  }
  assert.equal(roomFor(day, 2396).rest.length, 0)
  // what is over longest goes first
  assert.ok(roomFor(day, 1016).rest.some(one => one.key === 'a'))
  assert.ok(roomFor(day, 1016).shown.some(one => one.key === 'e7'))
  // however narrow: the one in front
  assert.deepEqual(roomFor(day, 100).shown.map(one => one.key), ['f'])
})

test('what was asked for stays on the paper until somebody starts, and can be taken back', () => {
  const asked = { text: NASTY.repeat(4), at: NOW - 5 }
  for (const route of ['claude-start', 'lead-codex']) {
    const { body, foot } = cards.sentCard(flow({ settings: settings() }), settings({ delivery: { route, at: NOW - 5 } } as unknown as Partial<Settings>), asked, NOW)
    assert.ok(!body.includes('<img src=x'))
    assert.match(body, /class="here \w+"/)
    assert.match(foot ?? '', /data-do="again"/)
  }
})

test('in every look: what was asked for stays until it is begun, and one that falls beside others is told once', () => {
  const said: string[] = []
  const one = Object.create(Controller.prototype) as Flow
  const set = (more: object) => Object.assign(one, more)
  set({ settings: settings({ workdir: 'C:\\w' }), info: null, asked: { text: 'a page', at: NOW, dir: 'C:\\w' }, fallen: new Set(), say: (text: string) => said.push(text) })
  assert.equal(one.sent(NOW + 5)?.text, 'a page')
  // over, and something new was asked for: it is told, though the finished one is still in front
  set({ info: { id: 'e', t: NOW - 90, state: 'done', lead: 'claude' } })
  assert.equal(one.sent(NOW + 5)?.text, 'a page')
  // of another folder it is not told here
  set({ settings: settings({ workdir: 'C:\\other' }) })
  assert.equal(one.sent(NOW + 5), null)
  set({ settings: settings({ workdir: 'C:\\w' }), info: { id: 'f', t: NOW + 3, state: 'running', lead: 'claude' } })
  assert.equal(one.sent(NOW + 5), null)
  assert.equal(one.asked, null)

  const step = (id: string, lane: string, state: string, t1?: number) => ({ id, lane, state, title: 'the frames', t0: NOW - 50, t1, tState: t1 ?? NOW - 50, phase: 4, after: [], logs: [] }) as unknown as Step
  const busy = step('b1', 'codex', 'running')
  const now = { ...frame, now: NOW, running: [busy], steps: new Map([['b1', busy], ['b2', step('b2', 'claude', 'failed', NOW - 2)]]) } as unknown as Frame
  one.hears(now)
  one.hears(now)
  assert.deepEqual(said, ['Claude failed: the frames'])
})

test('with no Claude Code open in the folder a sent task says so at once, and it can be taken back whole', async () => {
  const sent = (more: Partial<Settings>, state = 'waiting') => readiness(flow(), settings({ delivery: { route: 'claude-start', who: 'claude', at: NOW - 1, state }, ...more } as unknown as Partial<Settings>), NOW)
  for (const state of ['waiting', 'nobody']) {
    assert.equal(sent({ claudeHere: false }, state).kind, 'no')
    assert.match(sent({ claudeHere: false }, state).words, /^No Claude Code is open in this folder/)
  }
  assert.deepEqual(sent({ claudeHere: true }), { words: 'Handed to Claude Code', kind: 'wait' })
  assert.equal(sent({ claudeHere: true }, 'nobody').kind, 'no')
  // another main AI does not wait for Claude Code
  assert.deepEqual(sent({ claudeHere: false, workflow: withLead(workflow, 'codex') }), { words: 'Codex is ready', kind: 'ok' })

  const back: string[] = []
  const again = async (taken: boolean, typed = '') => {
    const controller = Object.create(Controller.prototype) as Flow
    Object.assign(controller, { asked: null, settings: settings(), input: NASTY, api: { steer: async () => ({ ok: true, route: 'claude-start', id: '7-the-task' }), takeBack: async (id: string) => { back.push(id); return !taken } }, say: () => undefined, release: () => undefined, answering: new Map(), changed: () => undefined })
    await controller.send(null)
    assert.deepEqual([controller.input, controller.asked?.text], ['', NASTY])
    controller.input = typed
    await controller.again()
    return controller
  }
  assert.deepEqual([(await again(false)).input, (await again(false)).asked], [NASTY, null])
  // one that somebody has goes on; what is being typed is never written over
  assert.equal((await again(true)).input, '')
  assert.equal((await again(false, 'more')).input, 'more')
  // it is taken back by its own name, whatever else was sent since
  assert.deepEqual([...new Set(back)], ['7-the-task'])
})

test('a task that was begun is not turned into a question: it waits, and both find their own words again', async () => {
  const box = (info: unknown = null) => {
    const controller = Object.create(Controller.prototype) as Flow
    Object.assign(controller, { info, input: '', pane: 'detail', settings: settings(), begun: new Map(), askedAt: 0, sending: false, boxListeners: new Set(), api: { steer: async () => ({ ok: true, route: 'codex' }) }, say: () => undefined, changed: () => undefined, release: () => undefined })
    return controller
  }
  const one = box()
  one.input = 'Make a page for the class trip'
  one.askAgent('codex')
  assert.deepEqual([one.target(), one.words], ['codex', ''])
  one.input = '@codex which file is it'
  // back at the start page: the task; at Codex's page: the question; for another one it goes along
  one.leave(); one.refill()
  assert.equal(one.input, 'Make a page for the class trip')
  one.askAgent('gemini')
  assert.equal(one.input, '@gemini which file is it')
  // it is sent: the task is there again once the question's own flow is over
  await one.send(null)
  one.refill()
  assert.equal(one.input, '')
  Object.assign(one, { askedAt: 0, info: { state: 'running', lead: 'claude' } }); one.refill()
  assert.equal(one.input, '')
  Object.assign(one, { info: { state: 'done', lead: 'claude' } }); one.refill()
  assert.equal(one.input, 'Make a page for the class trip')
  // a question of no words leaves nothing behind
  one.askAgent('codex'); one.leave(); one.refill()
  assert.equal(one.input, 'Make a page for the class trip')
  // while a workflow runs the box is one line for all: what is typed goes along, and stays when the page is left
  const busy = box({ state: 'running', lead: 'claude' })
  busy.input = 'the title is too small'
  busy.askAgent('codex')
  busy.leave()
  assert.equal(busy.input, '@codex the title is too small')
  // each folder has its own: what was begun in one is not put into the box of another, and is there again on the way back
  const two = box()
  const goTo = (workdir: string) => Object.assign(two, { settings: settings({ workdir }) })
  goTo('C:\\one')
  two.input = 'Make a page for the class trip'
  two.askAgent('codex')
  two.input = '@codex which file is it'
  two.leave()
  goTo('C:\\two')
  two.refill()
  assert.equal(two.input, '')
  two.askAgent('gemini')
  assert.equal(two.input, '@gemini ')
  two.leave(); goTo('C:\\one'); two.refill()
  assert.equal(two.input, 'Make a page for the class trip')
  two.askAgent('gemini')
  assert.equal(two.input, '@gemini which file is it')
})

test('the lines of a card are counted to the end, also on one narrower than its own margins', () => {
  const wide = (text: string) => text.length * 7
  assert.deepEqual([linesIn('Paint the frames', 200, 3, 0, wide), linesIn('Paint the frames', 60, 3, 21, wide), linesIn('Paintingtheframes', 60, 9, 0, wide)], [1, 3, 2])
  for (const room of [0, -12]) assert.equal(linesIn('Paint the frames', room, 2, 0, wide), 2)
})

test('a first letter is made large, but not of a command, a file or a name', () => {
  for (const one of ['npm test: 3 of 31 failed', 'src/store.ts is gone', 'store.ts', 'iPhone page', '修复登录页']) assert.equal(cap(one), one)
  for (const [one, is] of [['a habit tracker', 'A habit tracker'], ['make a page', 'Make a page'], ['go on', 'Go on'], ['nodes in a tree', 'Nodes in a tree'], ['', '']] as const) assert.equal(cap(one), is)
})

test('what was done before midnight keeps its time through the night', () => {
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime() / 1000
  assert.equal(day(at(23, 22, 33), at(24, 0, 10)), '22:33')
  assert.equal(day(at(24, 9, 5), at(24, 23, 0)), '09:05')
  assert.doesNotMatch(day(at(23, 12, 0), at(24, 9, 0)), /:/)
})

test('another main AI is told only once it is kept', async () => {
  const said: string[] = []
  const controller = Object.create(Controller.prototype) as Flow
  const pick = async (answer: () => Promise<{ error?: string }>) => { Object.assign(controller, { info: { state: 'running', lead: 'claude' }, api: { setLead: answer }, say: (text: string) => said.push(text) }); await controller.setLead('codex') }
  await pick(async () => ({}))
  await pick(async () => ({ error: 'The steps could not be saved' }))
  await pick(async () => { throw new Error('gone') })
  assert.deepEqual(said, ['codex leads the next workflow', 'The steps could not be saved', 'that did not get through'])
})

test('a question asked after the end is followed; without one the end is told', () => {
  const one = Object.create(Controller.prototype) as Flow
  Object.assign(one, { info: { state: 'done' }, pinned: null, let: 0, events: [{ t: NOW, kind: 'flow', state: 'done', summary: 'The page is there' }] })
  const at = (t0: number) => ({ focusId: 'x', steps: new Map([['x', { id: 'x', t0 } as unknown as Step]]) }) as unknown as Frame
  assert.deepEqual([one.isOver(at(NOW - 60)), one.isOver(at(NOW + 60)), one.isOver({ focusId: null, steps: new Map() } as unknown as Frame)], [true, false, true])
  // its answer stays to be read; once a step was picked and let go the end is told again, but not over a question that still runs
  const asked = (state: string, t1?: number) => ({ focusId: 'x', steps: new Map([['x', { id: 'x', t0: NOW + 60, t1, state } as unknown as Step]]) }) as unknown as Frame
  assert.equal(one.isOver(asked('done', NOW + 90)), false)
  Object.assign(one, { let: NOW + 100 })
  assert.deepEqual([one.isOver(asked('done', NOW + 90)), one.isOver(asked('done', NOW + 120)), one.isOver(asked('running'))], [true, false, false])
  Object.assign(one, { pinned: 'x' })
  assert.equal(one.isOver(at(NOW - 60)), false)
  Object.assign(one, { pinned: null, info: { state: 'live' } })
  assert.equal(one.isOver(at(NOW - 60)), false)
})

test('a look rests only while nothing moves by itself', () => {
  const one = Object.create(Controller.prototype) as Flow
  const at = (more: Partial<Frame>, over: object = {}) => {
    Object.defineProperty(one, 'tabs', { value: [], configurable: true })
    Object.assign(one, { notice: null })
    for (const [key, value] of Object.entries(over)) Object.defineProperty(one, key, { value, configurable: true, writable: true })
    return one.still({ running: [], gate: null, now: NOW, ...more } as unknown as Frame)
  }
  assert.equal(at({}), true)
  assert.deepEqual([
    at({ running: [{}] as unknown as Step[] }), at({ gate: {} as unknown as Step }), at({}, { tabs: [{ mark: 'work' }] }),
    at({}, { notice: { text: 'x', at: NOW - 3 } }),
  ], [false, false, false, false])
  assert.equal(at({}, { tabs: [{ mark: 'done' }], notice: { text: 'x', at: NOW - 9 } }), true)
})

test('what a step says of itself is shown, and a count only once', () => {
  const step = (more: Partial<Step>) => ({ id: 'x', state: 'running', ...more }) as unknown as Step
  assert.deepEqual([
    step({}), step({ progress: 'mixing the colours', words: 'mixing the colours' }), step({ progress: '2 of 5 files' }),
    step({ progress: '3 of 5 files', words: 'reading' }), step({ progress: '18 of 24 tests', meter: [18, 24, 'tests'] }),
    step({ progress: '18 of 24 tests', words: 'running them', meter: [18, 24, 'tests'] }), step({ progress: 'file 118', meter: [18, 24, 'tests'] }),
  ].map(saying), ['', 'mixing the colours', '2 of 5 files', '3 of 5 files', '', 'running them', 'file 118'])
})

test('one review takes one answer', async () => {
  const sent: unknown[][] = []
  let refuse = false
  const controller = Object.create(Controller.prototype) as Flow
  Object.assign(controller, { answering: new Map(), api: { answerGate: async (...args: unknown[]) => { sent.push(args); return refuse ? { error: 'no', taken: false } : { taken: false } } }, say: () => undefined, changed: () => undefined })
  await Promise.all([controller.answer(gate, 'approve'), controller.answer(gate, 'approve'), controller.answer(gate, 'decline')])
  assert.equal(sent.length, 1)
  // from then on it is told as answered, though it still waits for whoever asked to read it
  assert.equal(controller.told(gate), 'approve')
  assert.equal(controller.told({ ...gate, t0: NOW + 1 }), null)
  // one that did not get through can be given again; so can the next review of the same name
  refuse = true
  await controller.answer({ ...gate, t0: NOW }, 'approve')
  await controller.answer({ ...gate, t0: NOW }, 'approve')
  assert.equal(sent.length, 3)
  assert.equal(controller.told({ ...gate, t0: NOW }), null)
  assert.deepEqual([42, 99, 100, 299].map(one => leftWords(one)), ['42 s', '99 s', '1:40', '4:59'])
  // the companion was faster: its answer is told, not the one given too late; one that is not known yet is not made up
  const late = async (raw: object[]) => {
    const other = Object.create(Controller.prototype) as Flow
    Object.assign(other, { answering: new Map(), raw, api: { answerGate: async () => ({ taken: true }) }, say: () => undefined, changed: () => undefined })
    assert.equal(await other.answer(gate, 'decline'), false)
    return other.told(gate)
  }
  assert.equal(await late([{ t: gate.t0 - 90, gate: gate.id, answer: 'steer' }, { t: gate.t0 + 1, gate: gate.id, answer: 'approve' }, { t: gate.t0 + 2, answer: 'pause' }]), 'approve')
  assert.equal(await late([]), null)
})

test('the terminal look counts two cells for a wide character', () => {
  assert.equal(cellWidth('ab…─'), 4)
  assert.equal(cellWidth('修复 ok'), 7)
  assert.equal(fit('修复登录页', 7), '修复登…')
  assert.ok(cellWidth(fit('a修复登录页', 6)) <= 6)
  assert.equal(fit('short', 5), 'short')
  for (const line of wrapCells('给习惯打卡应用加上离线同步 and then some words averyveryverylongword', 10)) assert.ok(cellWidth(line) <= 10, line)
  assert.deepEqual(wrapCells('one two three', 7), ['one two', 'three'])
})

test('every window of the app is shut in: no way to the computer, to other pages or to the net, and nothing it asks for is granted', () => {
  const source = (...file: string[]) => readFileSync(join(import.meta.dirname, '..', 'src', ...file), 'utf8')
  const code = source('main', 'main.ts') + source('main', 'pets.ts')
  const windows = code.match(/webPreferences: \{[^}]*\}/g) ?? []
  assert.equal(windows.length, 4)
  for (const one of windows) for (const rule of ['contextIsolation: true', 'nodeIntegration: false', 'sandbox: true']) assert.ok(one.includes(rule), one)
  assert.equal(code.match(/setWindowOpenHandler\(/g)?.length, windows.length)
  assert.equal(code.match(/on\('will-navigate', event => event\.preventDefault\(\)\)/g)?.length, windows.length)
  assert.deepEqual(code.match(/.*openExternal\(.*/g)?.map(line => line.trim()), ['if (/^https:/.test(url)) void shell.openExternal(url)'])
  assert.match(code, /on\('session-created', made => made\.setPermissionRequestHandler\(\(_page, _what, answer\) => answer\(false\)\)\)/)
  for (const page of [['renderer', 'index.html'], ['renderer', 'companion.html'], ['pets', 'desk.html'], ['pets', 'menu.html']]) assert.match(source(...page), /default-src 'none'/, page[1])
})

test('the style of the building look stays inside it', () => {
  const css = readFileSync(join(import.meta.dirname, '..', 'src', 'renderer', 'house', 'house.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
  for (const [, head = ''] of css.matchAll(/([^{}]+)\{/g)) {
    if (/^\s*@/.test(head)) continue
    for (const one of head.replace(/\([^()]*\)/g, '').split(',')) assert.match(one.trim(), /^(\.house|\.hz-|html\[data-(theme='house'|sky))/, head)
  }
})
