import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test, type TestContext } from 'node:test'

import { pluginPaths } from '../src/main/paths'
import {
  appendLog, endGoneRuns, listRuns, readEfforts, readProject, readRun, setSize, setStage,
  startProject, tidyInbox, withdrawHandoff, writeEffort, writeHandoff,
} from '../src/main/store'

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'bridge-store-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return { root, paths: pluginPaths(root) }
}

test('plugin paths are rooted in the supplied folder', async t => {
  const { root, paths } = await fixture(t)
  assert.deepEqual(paths, {
    pluginRoot: root,
    runsDir: join(root, 'runs'),
    settingsFile: join(root, 'settings.json'),
    inboxDir: join(root, 'inbox'),
    briefsDir: join(root, 'app-briefs'),
    scriptsDir: join(root, 'skills', 'codex-bridge'),
  })
})

test('project creation is exclusive, stage is editable, and log entries only append', async t => {
  const { root } = await fixture(t)
  const folder = join(root, '.bridge')
  const project = join(folder, 'project.md')
  const log = join(folder, 'log.md')
  const date = '2026-11-24'
  assert.deepEqual(await readProject(root), {
    exists: false, goal: null, stage: null, size: 'large', decisions: [], questions: [], log: [],
  })
  await assert.rejects(setStage(root, 'build'), { code: 'ENOENT' })

  const originalLog = '# Existing log\n\n## 2026-11-23 · Gemini\n\nKeep this.\n'
  await mkdir(folder)
  await writeFile(log, originalLog)
  assert.equal(await startProject(root, 'Build Bridge', date), 'created')
  const originalProject = await readFile(project, 'utf8')
  assert.equal(await startProject(root, 'Replace Bridge', date), 'exists')
  assert.equal(await readFile(project, 'utf8'), originalProject)
  assert.equal(await readFile(log, 'utf8'), originalLog)

  await appendLog(root, 'You', 'First note.', date)
  const firstLog = await readFile(log, 'utf8')
  await appendLog(root, 'Codex', 'Second note.', date)
  assert.ok(firstLog.startsWith(originalLog))
  assert.ok((await readFile(log, 'utf8')).startsWith(firstLog))
  await setStage(root, 'build')
  const view = await readProject(root)
  assert.equal(view.goal, 'Build Bridge')
  assert.equal(view.stage, 'build')
  assert.deepEqual(view.decisions, [`${date}: project started.`])
  assert.deepEqual(view.questions, [])
  assert.deepEqual(view.log.map(item => [item.who, item.text]), [
    ['Codex', 'Second note.'], ['You', 'First note.'], ['Gemini', 'Keep this.'],
  ])
})

test('what is no file is not read: a cloned project could bring a link to a device that never ends', async t => {
  const { root } = await fixture(t)
  const folder = join(root, '.bridge')
  await mkdir(join(folder, 'log.md'), { recursive: true })
  await writeFile(join(folder, 'project.md'), '# Shared project\n\n## Goal\n\nx\n')
  assert.deepEqual((await readProject(root)).log, [])
  if (!(await stat('/dev/zero').then(info => info.isCharacterDevice(), () => false))) return
  await rm(join(folder, 'log.md'), { recursive: true })
  await symlink('/dev/zero', join(folder, 'log.md'))
  assert.deepEqual((await readProject(root)).log, [])
})

test('nothing is written through a link that came with the project', async t => {
  const { root } = await fixture(t)
  const mine = join(root, 'mine')
  await mkdir(mine)
  await writeFile(join(mine, 'project.md'), '# goal\n')
  await symlink(mine, join(root, '.bridge'), 'junction')
  const link = { message: /is a link; Bridge does not write through links/ }
  await assert.rejects(startProject(root, 'Goal', '2026-11-24'), link)
  await assert.rejects(appendLog(root, 'You', 'A note', '2026-11-24'), link)
  await assert.rejects(setStage(root, 'build'), link)
  await assert.rejects(setSize(root, 'small'), link)
  assert.deepEqual(await readdir(mine), ['project.md'])
  assert.equal(await readFile(join(mine, 'project.md'), 'utf8'), '# goal\n')
})

test('concurrent project starts create one project and initialize the log', async t => {
  const { root } = await fixture(t)
  const outcomes = await Promise.all([
    startProject(root, 'First goal', '2026-11-24'), startProject(root, 'Second goal', '2026-11-24'),
  ])
  assert.deepEqual([...outcomes].sort(), ['created', 'exists'])
  assert.equal((await readProject(root)).goal, outcomes[0] === 'created' ? 'First goal' : 'Second goal')
  assert.equal(await readFile(join(root, '.bridge', 'log.md'), 'utf8'), '# Shared log\n')
})

test('effort writes merge with disk and preserve concurrent picks from the app', async t => {
  const { paths } = await fixture(t)
  assert.deepEqual(await readEfforts(paths), { codex: null, gemini: null, claude: null })
  await writeFile(paths.settingsFile, '{"geminiEffort":"medium"}\n')
  assert.deepEqual(await writeEffort(paths, 'codex', 'xhigh'), { codex: 'xhigh', gemini: 'medium', claude: null })
  await Promise.all([writeEffort(paths, 'codex', null), writeEffort(paths, 'gemini', 'high')])
  assert.deepEqual(await readEfforts(paths), { codex: null, gemini: 'high', claude: null })
  assert.equal(await readFile(paths.settingsFile, 'utf8'), '{"geminiEffort":"high"}\n')
})

test('runs list newest first, skip incomplete status files, and expose failed logs', async t => {
  const { paths } = await fixture(t)
  assert.deepEqual(await listRuns(paths, 100, 2), [])
  const old = '20261124-190000-100'
  const recent = '20261124-190100-101'
  const incomplete = '20261124-190200-102'
  for (const id of [old, recent, incomplete]) await mkdir(join(paths.runsDir, id), { recursive: true })
  const done = join(paths.runsDir, old)
  const failed = join(paths.runsDir, recent)
  await writeFile(join(paths.runsDir, incomplete, 'status.json'), 'null')
  await writeFile(join(done, 'status.json'), JSON.stringify({ startedAt: 20, endedAt: 23, state: 'done', exit: 0 }))
  await writeFile(join(failed, 'status.json'), JSON.stringify({
    provider: 'gemini', startedAt: 80, endedAt: 85, state: 'failed', exit: 1,
  }))
  await writeFile(join(failed, 'brief.md'), '  Request\n')
  await writeFile(join(failed, 'log.txt'), 'early\n1\n2\n3\n4\n5\n6\n7\n\nlast\n')
  await writeFile(join(done, 'result.md'), '  Reply\n')
  await writeFile(join(done, 'log.txt'), 'success output')
  const runs = await listRuns(paths, 100, 2)
  assert.deepEqual(runs.map(job => [job.id, job.provider, job.state, job.seconds]), [
    [recent, 'gemini', 'failed', 5], [old, 'codex', 'done', 3],
  ])
  assert.deepEqual((await listRuns(paths, 100, 1)).map(job => job.id), [recent])
  assert.deepEqual(await readRun(paths, recent), {
    brief: 'Request', reply: '', logTail: '1\n2\n3\n4\n5\n6\n7\nlast',
  })
  assert.deepEqual(await readRun(paths, old), { brief: '', reply: 'Reply', logTail: '' })
})

test('a run whose script is gone is closed; one that works, or ended by itself, is left alone', async t => {
  const { paths } = await fixture(t)
  // the highest process id there can be: nobody has it
  const nobody = 2 ** 31 - 4
  const records = {
    'a-gone': { provider: 'gemini', startedAt: 90, pid: nobody, state: 'running', exit: null, endedAt: null },
    'b-works': { provider: 'codex', startedAt: 90, pid: process.pid, state: 'running', exit: null, endedAt: null },
    'c-old': { provider: 'codex', startedAt: 90, state: 'running', exit: null, endedAt: null },
    'd-done': { provider: 'codex', startedAt: 90, pid: nobody, state: 'done', exit: 0, endedAt: 95 },
  }
  for (const [id, status] of Object.entries(records)) {
    await mkdir(join(paths.runsDir, id), { recursive: true })
    await writeFile(join(paths.runsDir, id, 'status.json'), JSON.stringify(status))
  }
  assert.deepEqual(await endGoneRuns(paths, await listRuns(paths, 100, 9), 100), ['a-gone'])
  assert.deepEqual((await listRuns(paths, 100, 9)).map(job => [job.id, job.state, job.seconds]), [
    ['d-done', 'done', 5], ['c-old', 'running', 10], ['b-works', 'running', 10], ['a-gone', 'failed', 10],
  ])
  assert.deepEqual(await endGoneRuns(paths, await listRuns(paths, 100, 9), 101), [])
})

test('handoffs are published as complete JSON with no temporary files', async t => {
  const { root, paths } = await fixture(t)
  const handoff = { cwd: root, mode: 'fill' as const, text: 'One\nTwo' }
  const [first, second] = await Promise.all([writeHandoff(paths, handoff), writeHandoff(paths, handoff)])
  assert.notEqual(first, second)
  assert.match(basename(first), /^\d+-.+\.json$/)
  assert.deepEqual((await readdir(paths.inboxDir)).sort(), [basename(first), basename(second)].sort())
  assert.deepEqual(JSON.parse(await readFile(first, 'utf8')), {
    id: basename(first, '.json'), ...handoff,
  })
})

test('a handoff can be taken back until a session has it', async t => {
  const { root, paths } = await fixture(t)
  const [first, second] = [await writeHandoff(paths, { cwd: root, mode: 'send', text: 'One' }), await writeHandoff(paths, { cwd: root, mode: 'send', text: 'Two' })]
  assert.equal(await withdrawHandoff(first), true)
  assert.equal(await withdrawHandoff(first), false)
  await writeFile(`${second}.taken`, '')
  assert.equal(await withdrawHandoff(second), false)
  assert.deepEqual((await readdir(paths.inboxDir)).filter(name => name.startsWith(basename(second))).sort(), [basename(second), `${basename(second)}.taken`].sort())
})

test('a handoff is taken back also when the inbox is tidied in the same moment', async t => {
  const { root, paths } = await fixture(t)
  for (let i = 0; i < 40; i++) {
    const file = await writeHandoff(paths, { cwd: root, mode: 'send', text: 'One' })
    const [back] = await Promise.all([withdrawHandoff(file), tidyInbox(paths), tidyInbox(paths), tidyInbox(paths)])
    assert.equal(back, true, `lost at ${i}`)
    assert(!(await readdir(paths.inboxDir)).includes(basename(file)))
  }
})

test('of a session and the app only one has a handoff, also when the session has read it before it was taken back', async t => {
  const { root, paths } = await fixture(t)
  const file = await writeHandoff(paths, { cwd: root, mode: 'send', text: 'One' })
  // as every session claims it (hooks/register.tsx, claim): the marker is made, or somebody has it
  const claim = (path: string) => writeFile(`${path}.taken`, 'x', { flag: 'wx' }).then(() => true, () => false)
  const read = JSON.parse(await readFile(file, 'utf8')) as { text: string }
  assert.equal(await withdrawHandoff(file), true)
  assert.equal(read.text, 'One')
  assert.equal(await claim(file), false, 'the session sends what was taken back')
  // tidied in the same minute it still finds the marker; after the hour nobody takes that handoff any more
  await tidyInbox(paths)
  assert.equal(await claim(file), false)
  await tidyInbox(paths, Date.now() + 61 * 60_000)
  assert.deepEqual(await readdir(paths.inboxDir), [])

  // the same between two sessions: the first has it, the app tidies, the second has read it and comes late
  const other = await writeHandoff(paths, { cwd: root, mode: 'send', text: 'Two' })
  assert.equal(await claim(other), true)
  await tidyInbox(paths)
  assert.deepEqual(await readdir(paths.inboxDir), [`${basename(other)}.taken`])
  assert.equal(await claim(other), false)
  // and it is not taken back any more, though the file is gone
  assert.equal(await withdrawHandoff(other), false)
  // a session had it and nothing of it is left: that is no taking back either
  assert.equal(await withdrawHandoff(join(paths.inboxDir, '1-gone.json')), false)

  // what nobody took is there for an hour
  const waits = await writeHandoff(paths, { cwd: root, mode: 'send', text: 'Three' })
  await tidyInbox(paths, Date.now() + 59 * 60_000)
  assert.ok((await readdir(paths.inboxDir)).includes(basename(waits)))
})
