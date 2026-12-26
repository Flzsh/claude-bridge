// What the person reads where something Bridge needs is missing: the app not set up, no Node.js, no Git Bash.
import type { On } from 'claude-code'
import { expect, mock, test, type Engine } from 'claude-code/testing'

const DIR = 'C:/work'
const T = 1_800_000_000
// /bridge, typed at the prompt
const TYPED = { command: 'bridge', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
// one workflow of this chat, at work
const FILES: Record<string, string> = {
  'status/flows/f1.json': JSON.stringify({ flow: 'f1', workdir: DIR, title: 'x', state: 'live', t: T - 5, t0: T - 60, chat: 'me' }),
  '.bridge/flow.jsonl': [{ t: T - 60, kind: 'flow', title: 'x', size: 'small' }, { t: T - 50, id: 'a', lane: 'claude', phase: 1, state: 'running', title: 'at work' }].map(e => JSON.stringify({ flow: 'f1', ...e })).join('\n'),
}

/** A session on a computer with these programs and settings; `node` is how launch.js ends there. */
async function session($: Engine, on: On, { programs = [] as string[], env = {} as Record<string, string>, node = { value: { exitCode: 0, stdout: 'Bridge opened.', stderr: '' } } as object, more = {} as Record<string, string>, link = '' }) {
  const files: Record<string, string> = { ...FILES, ...more }
  const clock = mock.clock(on, { now: T * 1000 })
  const seen = { runs: [] as string[][], toasts: [] as string[], logs: [] as string[], opened: [] as string[], sent: [] as string[] }
  const path = (p: string) => p.replace(/\\/g, '/')
  const file = (p: string) => Object.keys(files).find(name => path(p).endsWith(name))
  mock.env(on, env)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'me' }))
  on('store.get', () => ({ value: undefined }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('command.register', () => ({ value: { command: 'codex' } }))
  on('ui.open', (_, e) => { seen.opened.push(e.id); return { value: { isPlaced: true } } })
  on('ui.toast', (_, e) => { seen.toasts.push(e.text); return { value: undefined } })
  on('ui.log', (_, e) => { seen.logs.push(e.text); return { value: undefined } })
  const inside = (p: string) => ['status/flows', 'inbox'].filter(dir => path(p).endsWith(dir)).flatMap(dir => Object.keys(files).filter(name => name.startsWith(`${dir}/`)))
  on('fs.exists', (_, e) => ({ value: programs.includes(path(e.path)) || inside(e.path).length > 0 || file(e.path) !== undefined }))
  on('fs.list', (_, e) => ({ value: inside(e.path).map(name => ({ name: name.split('/').at(-1)!, kind: 'file', size: 1 })) as never }))
  on('prompt.submit', (_, e) => { seen.sent.push(e.text); return { text: e.text } })
  on('fs.stat', (_, e) => ({ value: { kind: 'file', size: 1, mtimeMs: 1, isLink: link !== '' && path(e.path).endsWith(link) } as never }))
  on('fs.write', () => ({ value: undefined }))
  on('fs.read', (_, e) => ({ value: files[file(e.path) ?? ''] ?? '' }))
  on('process.run', (_, e) => {
    seen.runs.push([...e.argv])
    // a request is marked as taken by a file beside it
    const mark = path(e.argv.at(-1) ?? '')
    if (mark.endsWith('.taken')) files[`inbox/${mark.split('/').at(-1)}`] = ''
    return e.argv[1]?.endsWith('launch.js') ? (node as never) : ({ value: { exitCode: 0, stdout: '', stderr: '' } } as never)
  })
  await $.session.start({ cwd: DIR, surface: 'terminal', isInteractive: true })
  return { ...seen, clock }
}

test('/bridge: not set up yet, it passes on the line to run and opens the console', async ($, on) => {
  const hint = 'Bridge isn\'t set up yet. Run this once in a terminal, then open Bridge again:  npm ci --prefix "C:/x/app"'
  const { opened, toasts } = await session($, on, { node: { value: { exitCode: 3, stdout: `something else\n${hint}\n`, stderr: '' } } })
  const answer = await $.command.run(TYPED)
  expect(answer.text).toContain(hint)
  expect(answer.text).not.toContain('something else')
  expect(toasts.at(-1)).toBe(hint)
  expect(opened.at(-1)).toBe('bridge-console')
})

test('/bridge: no Node.js on the PATH is said', async ($, on) => {
  const { opened } = await session($, on, { node: { deny: 'spawn node ENOENT' } })
  expect((await $.command.run(TYPED)).text).toMatch(/needs Node\.js/)
  expect(opened.at(-1)).toBe('bridge-console')
})

test('/bridge: open, it says only that', async ($, on) => {
  const { opened, clock, toasts } = await session($, on, {})
  expect((await $.command.run(TYPED)).text).toBe('Bridge app opened.')
  expect(opened.includes('bridge-console')).toBe(false)
  await clock.advance(60_000)
  expect(toasts).toEqual(['Bridge opened'])
})

// The pane's buttons run flow.sh. The plugin's own folder decides whether this is Windows, so elsewhere there is nothing to ask.
const PANE = {
  plugin: 'codex-bridge', component: 'Pane', requestId: 'bridge', surface: 'terminal',
  props: { title: 'Bridge', isFocused: false, bodyColumns: 48, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const places: [string, string[], Record<string, string>, string][] = [
  ['the usual place', ['C:/Program Files/Git/bin/bash.exe'], {}, 'C:/Program Files/Git/bin/bash.exe'],
  ['installed for one person', ['C:/Users/me/AppData/Local/Programs/Git/bin/bash.exe'], { LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' }, 'C:/Users/me/AppData/Local/Programs/Git/bin/bash.exe'],
  ['near the git on PATH', ['D:/Git/cmd/git.exe', 'D:/Git/cmd/../bin/bash.exe', 'D:/Git/bin/bash.exe', 'C:/Windows/System32/bash.exe'], { PATH: 'C:\\Windows\\System32;D:\\Git\\cmd' }, 'D:/Git/cmd/../bin/bash.exe'],
  ['only that of WSL', ['C:/Windows/System32/bash.exe'], { PATH: 'C:\\Windows\\System32' }, ''],
]
for (const [name, programs, env, expected] of places) {
  test(`Git Bash, ${name}`, async ($, on) => {
    const { runs, clock } = await session($, on, { programs, env })
    await clock.advance(6000)
    const ui = await $.ui.mount({ ...PANE })
    await ui.press({ key: 'flow-pause' })
    const used = runs.filter(argv => argv.slice(-2).join(' ') === 'answer pause').map(argv => argv[0])
    if (used[0] !== 'bash') {
      expect(used).toEqual(expected ? [expected] : [])
      expect((await ui.find({ type: 'Text', text: /Git for Windows/ })) !== undefined).toBe(!expected)
    }
    await ui.unmount()
  })
}

test('what the box sent this chat is taken, but not what was left an hour ago with nobody there', async ($, on) => {
  const note = (minutes: number, text: string) => ({ [`inbox/${(T - minutes * 60) * 1000}-x.json`]: JSON.stringify({ cwd: DIR, mode: 'send', text }) })
  const { clock, sent } = await session($, on, { more: { ...note(1, 'just now'), ...note(59, 'a while ago'), ...note(62, 'long over') } })
  await clock.advance(1600)
  expect(sent).toEqual(['just now', 'a while ago'])
})

test('the first session after an update brings along what was set in the version before (bring.mjs), the next does not ask again', async ($, on) => {
  expect((await session($, on, {})).runs[0]?.[1]).toMatch(/\/skills\/codex-bridge\/bring\.mjs$/)
})
test('a version that was started before brings nothing along', async ($, on) => {
  const { runs } = await session($, on, { more: { 'status/brought.txt': '' } })
  expect(runs.some(argv => argv[1]?.endsWith('bring.mjs'))).toBe(false)
})

// A cloned project can bring .bridge, or a file in it, as a link that leads out of the project.
for (const [name, linked, told] of [['', '', 'Added to the shared log.'], ['a linked log', 'log.md', 'Could not write the shared log.'], ['a linked folder', '.bridge', 'Could not write the shared log.']] as const) {
  test(`a note goes into the shared log${name && `, but not through ${name}`}`, async ($, on) => {
    const { runs } = await session($, on, { more: { '.bridge/project.md': '# Shared project\n\n## Goal\n\nx\n' }, link: linked })
    await $.command.run({ ...TYPED, command: 'codex' })
    const ui = await $.ui.mount({ ...PANE, requestId: 'bridge-console' })
    await ui.input({ key: 'console-input-0', text: '/note hello' })
    expect(runs.some(argv => argv.at(-1)?.includes('hello'))).toBe(linked === '')
    expect(await ui.find({ type: 'Text', text: told })).toBeDefined()
    await ui.unmount()
  })
}
