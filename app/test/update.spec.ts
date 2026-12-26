// An update of the plugin: Claude Code puts the new version into a folder of its own, beside the one before.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'

import { byItsLog, electronOf, successor } from '../src/main/copies'
import type { Workflow } from '../src/main/registry'

/** The folder of all versions, with these in it. */
function versions(t: TestContext, ...names: string[]) {
  const top = mkdtempSync(join(realpathSync.native(tmpdir()), "José 桌面 O'Brien-"))
  t.after(() => rm(top, { recursive: true, force: true }))
  /** `age`: written so many seconds ago. */
  const put = (file: string, text = '', age = 0) => {
    mkdirSync(dirname(join(top, file)), { recursive: true })
    writeFileSync(join(top, file), text)
    utimesSync(join(top, file), Date.now() / 1000 - age, Date.now() / 1000 - age)
  }
  const read = (file: string) => (existsSync(join(top, file)) ? readFileSync(join(top, file), 'utf8') : null)
  const add = (name: string, version = name) => {
    put(`${name}/.claude-plugin/plugin.json`, JSON.stringify({ name: 'codex-bridge', version }))
    put(`${name}/skills/codex-bridge/bring.mjs`)
    copyFileSync('../skills/codex-bridge/bring.mjs', join(top, name, 'skills', 'codex-bridge', 'bring.mjs'))
  }
  for (const name of names) add(name)
  /** As a session starts with that version; `held`: the file another program has to itself at that moment. */
  const start = (name: string, held?: string) => {
    const before = join(top, 'before.cjs')
    writeFileSync(before, held === undefined ? '' : `const fs = require('node:fs')
      for (const how of ['copyFileSync', 'readFileSync']) {
        const real = fs[how]
        fs[how] = (path, ...rest) => {
          if (require('node:path').resolve(String(path)) === ${JSON.stringify(join(top, held))}) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
          return real(path, ...rest)
        }
      }
      require('node:module').syncBuiltinESMExports()`)
    const run = spawnSync(process.execPath, ['-r', before, join(top, name, 'skills', 'codex-bridge', 'bring.mjs')], { encoding: 'utf8', windowsHide: true })
    if (held === undefined) assert.deepEqual([run.status, run.stdout, run.stderr], [0, '', ''])
  }
  return { top, put, read, add, start }
}

test('what was set in the version before comes along, once, and never over something newer', t => {
  const { top, put, read, add, start } = versions(t, '0.8.0', '0.9.0', '0.10.0')
  put('0.8.0/workflow.json', 'long ago', 9000)
  put('0.9.0/workflow.json', 'mine', 500)
  put('0.9.0/settings.json', 'old', 500)
  put('0.9.0/status/codex-account', 'business', 500)
  put('0.9.0/status/flows/f1.json', 'begun here', 500)
  put('0.9.0/status/usage.json', 'of that moment', 500)
  put('0.9.0/runs/r1/log.txt', 'a job', 500)
  put('0.10.0/settings.json', 'new')
  // another plugin's folder, and one that is no plugin's
  put('other/.claude-plugin/plugin.json', '{"name":"other"}')
  put('other/workflows.json', 'theirs')
  put('none/workflows.json', "nobody's")
  start('0.10.0')
  const has = (version: string, ...names: string[]) => names.map(name => read(`${version}/${name}`))
  assert.deepEqual(has('0.10.0', 'workflow.json', 'settings.json', 'status/codex-account', 'status/flows/f1.json'), ['mine', 'new', 'business', 'begun here'])
  assert.deepEqual(has('0.10.0', 'workflows.json', 'status/usage.json', 'runs/r1/log.txt'), [null, null, null])

  // set back to what Bridge is delivered with: it does not come again, nor with the next version
  unlinkSync(join(top, '0.10.0', 'workflow.json'))
  start('0.10.0')
  add('0.11.0')
  start('0.11.0')
  assert.deepEqual([...has('0.10.0', 'workflow.json'), ...has('0.11.0', 'workflow.json', 'settings.json', 'status/codex-account')], [null, null, 'new', 'business'])
})

test('what could not be read at that moment comes with the next session, and nothing else does', t => {
  for (const own of [null, 'new']) {
    const { top, put, read, start } = versions(t, '0.9.0', '0.10.0')
    put('0.9.0/settings.json', 'mine', 500)
    put('0.9.0/workflow.json', 'my steps', 500)
    put('0.9.0/workflows.json', 'my list', 500)
    const has = () => ['settings.json', 'workflow.json', 'workflows.json'].map(name => read(`0.10.0/${name}`))
    start('0.10.0', '0.9.0/settings.json')
    assert.deepEqual(has(), [null, 'my steps', 'my list'])

    // the person sets the steps back and changes the list, and the file is held once more
    unlinkSync(join(top, '0.10.0', 'workflow.json'))
    put('0.10.0/workflows.json', 'changed')
    start('0.10.0', '0.9.0/settings.json')
    assert.deepEqual(has(), [null, null, 'changed'])

    if (own) put('0.10.0/settings.json', own)
    start('0.10.0')
    assert.deepEqual(has(), [own ?? 'mine', null, 'changed'])
    // and that was all of it
    unlinkSync(join(top, '0.10.0', 'settings.json'))
    start('0.10.0')
    assert.deepEqual(has(), [null, null, 'changed'])
  }
})

test('a version before that cannot be read at that moment is not passed over for an older one', t => {
  const { put, read, start } = versions(t, '0.8.0', '0.9.0', '0.10.0')
  // one that is broken for good stops nothing
  put('0.7.0/.claude-plugin/plugin.json', '{')
  put('0.8.0/settings.json', 'long ago', 9000)
  put('0.9.0/settings.json', 'mine', 500)
  start('0.10.0', '0.9.0/.claude-plugin/plugin.json')
  assert.equal(read('0.10.0/settings.json'), null)
  start('0.10.0')
  assert.equal(read('0.10.0/settings.json'), 'mine')
})

test('a session goes on with the version before: whether its review still waits is told by its log, not by the record that came along', async t => {
  const { top, put } = versions(t)
  const at = (seconds: number) => 1_800_000_000 + seconds
  const known: Omit<Workflow, 'quiet'> = {
    flow: 'f1', workdir: join(top, 'work'), title: 'x', size: null, t0: at(0), t: at(2), state: 'live',
    gate: { id: 'g1', title: 'review the plan', until: at(32), noAuto: false }, paused: false,
  }
  /** As the log has it once these came after the opening of the review. */
  const by = (...since: object[]) => {
    const log = [
      { t: at(0), flow: 'f1', kind: 'flow', title: 'x' },
      { t: at(1), flow: 'f1', id: 'plan', lane: 'claude', state: 'done' },
      { t: at(2), flow: 'f1', id: 'g1', lane: 'you', kind: 'gate', state: 'waiting', until: at(32) },
      ...since,
    ]
    put('work/.bridge/flow.jsonl', log.map(one => JSON.stringify(one)).join('\n'))
    return byItsLog(known.workdir, known)
  }
  // open, also while it is held, and whatever another workflow in that folder does with a review of the same name
  assert.equal(await by(), known)
  assert.equal(await by({ t: at(3), flow: 'f1', id: 'g1', state: 'waiting', paused: true }), known)
  assert.equal(await by({ t: at(3), flow: 'f2', kind: 'flow', title: 'y' }, { t: at(4), flow: 'f2', id: 'g1', state: 'done' }, { t: at(5), flow: 'f2', kind: 'flow', state: 'done' }), known)

  // answered, also when nobody was left to hear it; approved, and on it goes
  assert.deepEqual(await by({ t: at(9), flow: 'f1', answer: 'approve', gate: 'g1', by: 'you' }), { ...known, gate: null, t: at(9) })
  assert.deepEqual(await by({ t: at(9), flow: 'f1', id: 'g1', state: 'done' }, { t: at(10), flow: 'f1', id: 'build', lane: 'codex', state: 'running' }), { ...known, gate: null, t: at(10) })
  // over, and over because its last work failed
  assert.deepEqual(await by({ t: at(11), flow: 'f1', kind: 'flow', state: 'done' }), { ...known, gate: null, t: at(11), state: 'done' })
  assert.deepEqual(await by({ t: at(10), flow: 'f1', id: 'build', lane: 'codex', state: 'failed' }, { t: at(11), flow: 'f1', kind: 'flow', state: 'done' }), { ...known, gate: null, t: at(11), state: 'done', fell: true })
  // the log was begun afresh since: a review that is not in it can neither be shown nor answered
  put('work/.bridge/flow.jsonl')
  assert.deepEqual(await byItsLog(known.workdir, known), { ...known, gate: null })
})

test('a clone keeps to itself: it is updated where it stands', t => {
  const { put, read, add, start } = versions(t, '0.9.0')
  put('0.9.0/workflow.json', 'of the other')
  add('my-bridge', '0.10.0')
  start('my-bridge')
  assert.equal(read('my-bridge/workflow.json'), null)
})

test('the version before finds the one in use, and the Electron that one was set up with', t => {
  const { top, put, add } = versions(t, '0.8.0', '0.9.0')
  const old = join(top, '0.8.0')
  // in use, or the plugin was taken off: nothing took its place
  assert.equal(successor(old), null)
  put('0.8.0/.orphaned_at')
  put('0.9.0/.orphaned_at')
  put('other/.claude-plugin/plugin.json', '{"name":"other"}')
  mkdirSync(join(top, 'none'))
  assert.equal(successor(old), null)
  add('0.10.0')
  const now = join(top, '0.10.0')
  assert.equal(successor(old), now)
  assert.equal(successor(now), null)

  assert.equal(electronOf(now), null)
  put('0.10.0/app/node_modules/electron/path.txt', 'electron.exe')
  // its program was not fetched yet
  assert.equal(electronOf(now), null)
  put('0.10.0/app/node_modules/electron/dist/electron.exe')
  // the app was not built yet
  assert.equal(electronOf(now), null)
  // its build stopped half-way: the one before, which works, stays
  put('0.10.0/app/dist/main.cjs')
  assert.equal(electronOf(now), null)
  put('0.10.0/app/dist/.complete')
  assert.equal(electronOf(now), join(now, 'app', 'node_modules', 'electron', 'dist', 'electron.exe'))
})
