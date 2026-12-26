import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'

import { fell, fold } from '../../core/flow'
import { answerGate, closeGone, closeStepOf, flowFile, flowPayload, isGone, isLive, isPaused, listFlows, pastFile, queuePause, readFlow, safeId, setPaused, steerLead, steerStep } from '../src/main/flow'
import { readRegistry, sweepRegistry } from '../src/main/registry'

async function project(t: TestContext, lines: object[] = []) {
  const dir = await mkdtemp(join(tmpdir(), 'bridge-flow-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await mkdir(join(dir, '.bridge'), { recursive: true })
  if (lines.length) await writeFile(flowFile(dir), lines.map(one => JSON.stringify(one)).join('\n') + '\n')
  return dir
}

const now = () => Date.now() / 1000

test('a workflow whose conductor is gone is told apart and closed', async t => {
  const dir = await project(t, [
    { t: now() - 9, kind: 'flow', flow: 'f1', title: 'x', lead: 'codex' },
    { t: now() - 8, flow: 'f1', id: 'a', lane: 'codex', state: 'done', title: 'wrote a plan' },
    { t: now() - 7, flow: 'f1', id: 'b', lane: 'codex', state: 'running', title: 'building' },
  ])
  assert.equal((await flowPayload(dir, null)).conducted, undefined)
  const control = join(dir, '.bridge', 'control', 'f1')
  await mkdir(control, { recursive: true })
  await writeFile(join(control, 'lead.json'), JSON.stringify({ pid: process.pid, lead: 'codex' }))
  const live = await flowPayload(dir, null)
  assert.equal(live.conducted, 'now')
  assert.equal(live.flow?.lead, 'codex')
  // the highest process id there can be: nobody has it
  await writeFile(join(control, 'lead.json'), JSON.stringify({ pid: 2 ** 31 - 4, lead: 'codex' }))
  const gone = await flowPayload(dir, null)
  assert.equal(gone.conducted, 'gone')
  // in the list of all workflows its review is waiting
  const list = await mkdtemp(join(tmpdir(), 'bridge-list-'))
  t.after(() => rm(list, { recursive: true, force: true }))
  const entry = { v: 1, flow: 'f1', workdir: dir, title: 'x', size: null, t0: now() - 9, t: now() - 7, state: 'live', gate: { id: 'g', title: 'review', until: now() + 9, noAuto: false }, paused: true }
  await writeFile(join(list, 'f1.json'), JSON.stringify(entry))
  assert.equal(await isGone(dir, 'f1'), true)
  await Promise.all([closeGone(dir, 'f1', gone.events, list), closeGone(dir, 'f1', gone.events, list)])
  const [told] = await readRegistry(list, now())
  assert.deepEqual([told?.state, told?.gate, told?.paused, told?.title], ['done', null, false, 'x'])
  // it was cut off in the middle of its work: no tab may tick it
  assert.equal(told?.fell, true)
  const closed = await flowPayload(dir, null)
  assert.equal(closed.flow?.state, 'done')
  assert.equal(closed.conducted, undefined)
  assert.deepEqual(closed.events.filter(one => one.state === 'failed').map(one => one.id), ['b'])
  assert.equal(closed.events.filter(one => one.kind === 'flow' && one.state === 'done').length, 1)
})

test('one cut off while its review waited had done its work: that is no failure, in the list as in the window', async t => {
  const dir = await project(t, [
    { t: now() - 9, kind: 'flow', flow: 'f1', title: 'x' },
    { t: now() - 8, flow: 'f1', id: 'a', lane: 'codex', state: 'done', title: 'built it' },
    { t: now() - 7, flow: 'f1', id: 'g', lane: 'you', kind: 'gate', state: 'waiting', title: 'review' },
  ])
  const control = join(dir, '.bridge', 'control', 'f1')
  await mkdir(control, { recursive: true })
  await writeFile(join(control, 'lead.json'), JSON.stringify({ pid: 2 ** 31 - 4 }))
  const list = join(dir, 'list')
  await mkdir(list)
  await writeFile(join(list, 'f1.json'), JSON.stringify({ v: 1, flow: 'f1', workdir: await realpath(dir), title: 'x', size: null, t0: now() - 9, t: now() - 7, state: 'live', gate: null, paused: false }))
  await closeGone(dir, 'f1', (await flowPayload(dir, null)).events, list)
  const [told] = await readRegistry(list, now())
  assert.deepEqual([told?.state, told?.fell], ['done', undefined])
  assert.equal(fell(fold(await readFlow(dir), Infinity)), false)
})

test('a workflow that came with the folder is over here, without its reviews and answers', async t => {
  const t0 = now() - 9
  const lines = [
    { t: t0, kind: 'flow', flow: 'f1', title: 'theirs', size: 'small' },
    { t: t0 + 1, flow: 'f1', id: 'ask', lane: 'you', phase: 0, state: 'done', title: 'asked' },
    { t: t0 + 2, flow: 'f1', id: 'plan', lane: 'codex', state: 'done', title: 'wrote a plan' },
    { t: t0 + 3, flow: 'f1', id: 'ok', lane: 'you', kind: 'gate', state: 'waiting', title: 'review the plan' },
    { t: t0 + 4, flow: 'f1', id: 'ok', state: 'done', title: 'approved', answer: 'approve' },
    { t: t0 + 5, flow: 'f1', id: 'build', lane: 'claude', state: 'running', title: 'building' },
    { t: t0 + 6, flow: 'f1', id: 'open', lane: 'you', kind: 'gate', state: 'waiting', title: 'may I?', noAuto: true },
    { t: t0 + 7, flow: 'f1', lane: 'you', answer: 'pause' },
  ]
  const dir = await project(t, lines)
  const list = join(dir, 'status', 'flows')
  await mkdir(list, { recursive: true })
  await mkdir(join(dir, '.bridge', 'control', 'f1'), { recursive: true })
  await writeFile(join(dir, '.bridge', 'control', 'f1', 'pause.json'), '{}')
  await writeFile(join(dir, '.bridge', 'control', 'f1', 'lead.json'), JSON.stringify({ pid: process.pid }))
  const theirs = await flowPayload(dir, null, list)
  assert.deepEqual([theirs.flow?.title, theirs.flow?.state, theirs.paused, theirs.conducted], ['theirs', 'done', false, undefined])
  assert.deepEqual(theirs.events.map(one => [one.id, one.state]), [[undefined, undefined], ['plan', 'done'], ['build', 'running'], ['build', 'failed']])
  assert.equal(isLive(theirs), false)
  // one begun here is shown whole: while its record is there, and once that was swept away
  await writeFile(join(list, 'f1.json'), JSON.stringify({ v: 1, flow: 'f1', workdir: dir, title: 'x', size: null, t0, t: t0, state: 'done', gate: null, paused: false }))
  for (const swept of [0, 1]) {
    assert.equal(await sweepRegistry(list, now() + swept * 2 * 24 * 60 * 60), swept)
    const ours = await flowPayload(dir, null, list)
    assert.deepEqual([ours.events.length, ours.paused, ours.conducted, isLive(ours)], [lines.length, true, 'now', true])
  }
  // an id that could name another file is nobody's
  await writeFile(flowFile(dir), JSON.stringify({ t: t0, kind: 'flow', flow: '../flows/f1', title: 'x' }) + '\n')
  assert.equal((await flowPayload(dir, null, list)).flow?.state, 'done')
  // of thousands of steps, which would hold the app up, the last ones are shown
  const many = (flow: string) => [{ t: t0, kind: 'flow', flow, title: 'x' }, ...Array.from({ length: 900 }, (_, i) => ({ t: t0 + i / 1000, flow, id: `s${i}`, lane: 'codex', state: 'done' }))]
  await writeFile(flowFile(dir), [...many('f2'), ...many('f1')].map(one => JSON.stringify(one)).join('\n'))
  const [cut, whole] = [await flowPayload(dir, 'f2', list), await flowPayload(dir, 'f1', list)]
  assert.deepEqual([cut.events.length, cut.events[0]?.title, cut.events[1]?.id, cut.events.at(-1)?.id, whole.events.length], [301, 'x', 's600', 's899', 901])
})

test('a copy of a project does not speak for the workflow of the first; a project that was moved goes on', async t => {
  const root = await realpath(await project(t))
  const [first, copy, moved, list] = ['first', 'copy', 'moved', 'list'].map(name => join(root, name)) as [string, string, string, string]
  await mkdir(join(first, '.bridge', 'control', 'f1'), { recursive: true })
  await mkdir(list)
  const t0 = now() - 9
  const lines = [
    { t: t0, kind: 'flow', flow: 'f1', title: 'x' },
    { t: t0 + 1, flow: 'f1', id: 'a', lane: 'codex', state: 'done' },
    { t: t0 + 2, flow: 'f1', id: 'g', lane: 'you', kind: 'gate', state: 'waiting', title: 'may I?', noAuto: true },
  ]
  await writeFile(flowFile(first), lines.map(one => JSON.stringify(one)).join('\n'))
  await cp(first, copy, { recursive: true })
  const record = { v: 1, flow: 'f1', workdir: first, title: 'x', size: null, t0, t: t0 + 2, state: 'live', gate: null, paused: false }
  await writeFile(join(list, 'f1.json'), JSON.stringify(record))
  const seen = async (dir: string) => { const { flow, events } = await flowPayload(dir, null, list); return [flow?.state ?? null, events.length] }
  assert.deepEqual([await seen(first), await seen(copy)], [[null, 3], ['done', 2]])
  // once its record was swept away, the list beside the records still knows the folder
  assert.equal(await sweepRegistry(list, now() + 9 * 24 * 60 * 60), 1)
  assert.equal(await readFile(pastFile(list), 'utf8'), `f1\t${first}\n`)
  assert.deepEqual([await seen(first), await seen(copy)], [[null, 3], ['done', 2]])
  await rename(first, moved)
  assert.deepEqual(await seen(moved), [null, 3])
  // a line of an older version names no folder
  await mkdir(join(first, '.bridge', 'control', 'f1'), { recursive: true })
  assert.deepEqual(await seen(moved), ['done', 2])
  await writeFile(pastFile(list), 'f0\nf1\n')
  assert.deepEqual(await seen(moved), [null, 3])
  // a record that cannot be read at the moment is one of this computer all the same
  await rm(pastFile(list))
  await writeFile(join(list, 'f1.json'), '{"v":1,')
  assert.deepEqual(await seen(moved), [null, 3])
})

test('steps of no workflow: a question and its answer are shown, a review is nobody’s', async t => {
  const t0 = now() - 90
  const loose = [
    { t: t0, id: 'q', lane: 'codex', state: 'running', title: 'a question', run: 'r1' },
    { t: t0 + 1, id: 'ok', kind: 'gate', lane: 'you', state: 'waiting', title: 'may I?', until: now() + 900 },
    { t: t0 + 2, id: 'ok', state: 'waiting', paused: true },
    { t: t0 + 3, answer: 'pause' },
    { t: t0 + 4, answer: 'approve', gate: 'ok' },
    { t: t0 + 5, id: 'q', state: 'done' },
  ]
  const dir = await project(t, loose)
  for (const list of [undefined, join(dir, 'list')]) {
    const { flow, events } = await flowPayload(dir, null, list)
    assert.deepEqual([flow, events.map(one => [one.id, one.state])], [null, [['q', 'running'], ['q', 'done']]])
  }
})

test('what is asked on its own after a workflow ended is shown beside it, and changes nothing about how it went', async t => {
  const t0 = now() - 90
  const dir = await project(t, [
    { t: t0, id: 'before', lane: 'codex', state: 'done' },
    { t: t0 + 1, kind: 'flow', flow: 'f1', title: 'one' },
    { t: t0 + 2, id: 'meanwhile', lane: 'codex', state: 'done' },
    { t: t0 + 3, flow: 'f1', id: 'a', lane: 'codex', state: 'done' },
    { t: t0 + 4, kind: 'flow', flow: 'f1', state: 'done' },
    { t: t0 + 5, id: 'q1', lane: 'gemini', state: 'failed' },
    { t: t0 + 5.5, kind: 'flow', state: 'done' },
    { t: t0 + 6, flow: 'f1', id: 'late', lane: 'claude', state: 'failed' },
    { t: t0 + 7, kind: 'flow', flow: 'f2', title: 'two' },
    { t: t0 + 8, id: 'q2', lane: 'codex', state: 'done' },
  ])
  const shown = async (flow: string, list?: string) => { const { events } = await flowPayload(dir, flow, list); return [events.map(one => one.id ?? one.kind), fell(fold(events, Infinity))] }
  assert.deepEqual(await shown('f1'), [['flow', 'a', 'flow', 'q1', 'late'], false])
  // one that runs has its own steps alone
  assert.deepEqual(await shown('f2'), [['flow'], false])
  // beside one that came with the folder, an answer is found too
  assert.deepEqual(await shown('f2', join(dir, 'list')), [['flow', 'q2'], false])
})

test('what is no file is not read: a cloned project could bring a link to a device that never ends', async t => {
  const dir = await project(t)
  await mkdir(flowFile(dir))
  assert.deepEqual(await readFlow(dir), [])
  if (!(await stat('/dev/zero').then(info => info.isCharacterDevice(), () => false))) return
  await rm(flowFile(dir), { recursive: true })
  await symlink('/dev/zero', flowFile(dir))
  assert.deepEqual(await readFlow(dir), [])
})

test('a folder without a flow gives an empty payload', async t => {
  const dir = await project(t)
  assert.deepEqual(await flowPayload(dir, null), { flow: null, events: [], paused: false, flows: [] })
  assert.deepEqual(await flowPayload(null, null), { flow: null, events: [], paused: false, flows: [] })
})

test('the newest flow is shown unless another is picked, and bad lines are skipped', async t => {
  const t0 = now() - 100
  const dir = await project(t, [
    { t: t0, kind: 'flow', flow: 'f1', title: 'first', size: 'small' },
    { t: t0 + 1, flow: 'f1', id: 'a', lane: 'claude', state: 'done', title: 'did it' },
    { t: t0 + 2, kind: 'flow', flow: 'f2', title: 'second', size: 'large' },
    { t: t0 + 3, flow: 'f2', id: 'b', lane: 'codex', state: 'running', title: 'building' },
  ])
  await writeFile(flowFile(dir), (await readFile(flowFile(dir), 'utf8')) + 'not json\n{"t":"soon"}\n')
  const newest = await flowPayload(dir, null)
  assert.equal(newest.flow?.id, 'f2')
  assert.equal(newest.flow?.size, 'large')
  assert.deepEqual(newest.events.map(e => e.id ?? e.kind), ['flow', 'b'])
  assert.deepEqual(newest.flows.map(f => f.id), ['f1', 'f2'])
  const picked = await flowPayload(dir, 'f1')
  assert.equal(picked.flow?.title, 'first')
  assert.deepEqual(picked.events.map(e => e.id ?? e.kind), ['flow', 'a'])
  assert.equal((await readFlow(dir)).length, 4)
})

test('a flow that ended is marked done', () => {
  const flows = listFlows([
    { t: 1, kind: 'flow', flow: 'f1', title: 'one' },
    { t: 2, kind: 'flow', flow: 'f1', state: 'done' },
  ])
  assert.equal(flows[0]?.state, 'done')
})

test('the first answer to a gate wins; a later one is told it was taken', async t => {
  const dir = await project(t)
  const control = join(dir, '.bridge', 'control', 'f1')
  assert.deepEqual(await answerGate(dir, 'f1', 'g1', 'approve'), { ok: true })
  assert.deepEqual(await answerGate(dir, 'f1', 'g1', 'decline'), { taken: true })
  const written = JSON.parse(await readFile(join(control, 'gate-g1.json'), 'utf8'))
  assert.equal(written.answer, 'approve')
  // flow.sh carrying on by itself creates the same file first: the click is then too late
  await writeFile(join(control, 'gate-g2.json'), JSON.stringify({ answer: 'approve', auto: true }), { flag: 'wx' })
  assert.deepEqual(await answerGate(dir, 'f1', 'g2', 'steer', 'smaller'), { taken: true })
  assert.deepEqual(await answerGate(dir, 'f2', 'g1', 'decline'), { ok: true })
  const events = await readFlow(dir)
  assert.deepEqual(events.map(e => [e.flow, e.answer, e.gate]), [['f1', 'approve', 'g1'], ['f2', 'decline', 'g1']])
})

test('a steer answer carries its words', async t => {
  const dir = await project(t)
  await answerGate(dir, 'f1', 'g3', 'steer', 'keep it to one file')
  const written = JSON.parse(await readFile(join(dir, '.bridge', 'control', 'f1', 'gate-g3.json'), 'utf8'))
  assert.equal(written.text, 'keep it to one file')
  const [event] = await readFlow(dir)
  assert.equal(event?.answer, 'steer')
  assert.equal(event?.text, 'keep it to one file')
})

test('ids from the window are checked before they become file names', () => {
  assert.equal(safeId('gate-1.a_b'), 'gate-1.a_b')
  for (const bad of ['../x', '.hidden', 'a/b', '', 'x'.repeat(81), 5]) assert.throws(() => safeId(bad))
})

test('pause is a file while it lasts, and both changes are in the flow', async t => {
  const dir = await project(t, [
    { t: 1, kind: 'flow', flow: 'f1' },
    { t: 2, kind: 'flow', flow: 'f2' },
  ])
  const control = join(dir, '.bridge', 'control')
  await setPaused(dir, true, 'f1')
  assert.equal(JSON.parse(await readFile(join(control, 'f1', 'pause.json'), 'utf8')).by, 'you')
  assert.equal(await isPaused(dir, 'f1'), true)
  assert.equal(await isPaused(dir, 'f2'), false)
  assert.equal(await isPaused(dir), false)
  assert.equal((await flowPayload(dir, 'f1')).paused, true)
  assert.equal((await flowPayload(dir, null)).paused, false)
  await setPaused(dir, false, 'f1')
  assert.equal(await isPaused(dir, 'f1'), false)
  // a pause that came with the folder, beside the workflows' own folders, holds none of them
  await writeFile(join(control, 'pause.json'), '{"by":"you"}')
  assert.equal(await isPaused(dir, 'f1'), false)
  assert.equal(await isPaused(dir), false)
  assert.deepEqual((await readFlow(dir)).slice(2).map(e => e.answer), ['pause', 'resume'])
})

test('a steer for Claude waits in the control folder and shows as a you-lane note', async t => {
  const dir = await project(t)
  const control = join(dir, '.bridge', 'control')
  const scoped = await steerLead(dir, 'f1', 'claude', 'use the smaller layout')
  assert.equal(dirname(scoped), join(control, 'f1'))
  assert.equal(JSON.parse(await readFile(scoped, 'utf8')).text, 'use the smaller layout')
  const [note] = await readFlow(dir)
  assert.equal(note?.kind, 'steer')
  assert.equal(note?.lane, 'you')
  assert.equal(note?.to, 'claude')
  assert.equal(note?.summary, 'use the smaller layout')
  const id = await steerStep(dir, 'f1', 'codex', 'check the tests')
  assert.match(id, /^steer-/)
  await stat(flowFile(dir))
})

test('a project folder that is a link itself is one like any other', async t => {
  const dir = await project(t, [{ t: 1, kind: 'flow', flow: 'f1' }])
  const linked = join(await project(t), 'linked')
  try {
    await symlink(dir, linked, 'junction')
  } catch (error) {
    if (!['EACCES', 'EPERM', 'ENOSYS', 'ENOTSUP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    t.skip('directory links are unavailable')
    return
  }
  const list = join(dir, 'list')
  await mkdir(list)
  await writeFile(join(list, 'f1.json'), JSON.stringify({ v: 1, flow: 'f1', workdir: dir, t: 1 }))
  await mkdir(join(dir, '.bridge', 'control', 'f1'), { recursive: true })
  assert.equal((await flowPayload(linked, null, list)).flow?.state, null)
  assert.deepEqual(await answerGate(linked, 'f1', 'g1', 'approve'), { ok: true })
  assert.deepEqual(await answerGate(dir, 'f1', 'g1', 'decline'), { taken: true })
  await setPaused(linked, true, 'f1')
  assert.equal(await isPaused(dir, 'f1'), true)
  // closed by both its names at once, it is closed once
  await writeFile(join(dir, '.bridge', 'control', 'f1', 'lead.json'), JSON.stringify({ pid: 2 ** 31 - 4 }))
  await Promise.all([dir, linked].map(one => closeGone(one, 'f1', [], list)))
  assert.equal((await readFlow(dir)).filter(one => one.state === 'done').length, 1)
})

test('control writes refuse linked folders before making a workflow folder', async t => {
  const dir = await project(t)
  const target = await project(t)
  const control = join(dir, '.bridge', 'control')
  try {
    await symlink(target, control, 'junction')
  } catch (error) {
    if (!['EACCES', 'EPERM', 'ENOSYS', 'ENOTSUP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    t.skip('directory links are unavailable')
    return
  }
  await assert.rejects(steerLead(dir, 'f1', 'claude', 'try elsewhere'), /is a link/)
  const whole = await project(t)
  await rm(join(whole, '.bridge'), { recursive: true })
  await symlink(target, join(whole, '.bridge'), 'junction')
  await assert.rejects(steerLead(whole, 'f1', 'claude', 'try elsewhere'), /is a link/)
  await assert.rejects(steerStep(whole, 'f1', 'claude', 'try elsewhere'), /is a link/)
  assert.deepEqual(await readdir(target), ['.bridge'])
  await rm(control)
  await mkdir(control)
  await symlink(target, join(control, 'f1'), 'junction')
  await assert.rejects(answerGate(dir, 'f1', 'g1', 'approve'), /is a link/)
  await assert.rejects(setPaused(dir, true, 'f1'), /is a link/)
  assert.deepEqual(await readdir(target), ['.bridge'])
})

test('control writes refuse linked files', async t => {
  const dir = await project(t)
  const control = join(dir, '.bridge', 'control', 'f1')
  const target = join(dir, 'target.json')
  await mkdir(control, { recursive: true })
  await writeFile(target, 'unchanged')
  try {
    await symlink(target, join(control, 'gate-g1.json'), 'file')
  } catch (error) {
    if (!['EACCES', 'EPERM', 'ENOSYS', 'ENOTSUP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    t.skip('file links are unavailable')
    return
  }
  await symlink(target, join(control, 'pause.json'), 'file')
  await assert.rejects(answerGate(dir, 'f1', 'g1', 'approve'), /is a link/)
  await assert.rejects(setPaused(dir, false, 'f1'), /is a link/)
  assert.equal(await readFile(target, 'utf8'), 'unchanged')
})

test('a flow is live while something runs or waits, or for ten minutes after its last event', () => {
  const t = now()
  const base = { flow: { id: 'f', title: 'x', size: null, t: t - 1000, state: null, lead: 'claude' as const }, paused: false, flows: [] }
  assert.equal(isLive({ ...base, events: [{ t: t - 900, flow: 'f', id: 'a', lane: 'claude', state: 'running' }] }, t), true)
  assert.equal(isLive({ ...base, events: [{ t: t - 900, flow: 'f', id: 'a', lane: 'claude', state: 'done' }] }, t), false)
  assert.equal(isLive({ ...base, events: [{ t: t - 60, flow: 'f', id: 'a', lane: 'claude', state: 'done' }] }, t), true)
  assert.equal(isLive({ ...base, flow: { ...base.flow, state: 'done' }, events: [{ t: t - 1, flow: 'f', id: 'a', lane: 'claude', state: 'running' }] }, t), false)
})

test('the step of a run that was stopped by force is closed, and only that one', async t => {
  const dir = await project(t, [
    { t: 1, kind: 'flow', flow: 'f1', title: 'x' },
    { t: 2, flow: 'f1', id: 'a', lane: 'gemini', state: 'running', title: 'writing a plan', run: 'r1' },
    { t: 3, flow: 'f1', id: 'b', lane: 'codex', state: 'running', title: 'building', run: 'r2' },
    { t: 4, kind: 'flow', flow: 'f2', title: 'y' },
    { t: 5, flow: 'f2', id: 'a', lane: 'codex', state: 'running', title: 'reviewing', run: 'r3' },
  ])
  await closeStepOf(dir, 'r1')
  await closeStepOf(dir, 'r1')
  await closeStepOf(dir, 'nothing')
  assert.deepEqual((await readFlow(dir)).slice(5).map(one => [one.flow, one.id, one.state]), [['f1', 'a', 'failed']])
  // a question on its own is closed as well
  const alone = await project(t, [{ t: 1, id: 'q', lane: 'codex', state: 'running', run: 'r4' }])
  await closeStepOf(alone, 'r4')
  assert.deepEqual((await readFlow(alone)).slice(1).map(one => [one.flow, one.id, one.state]), [[undefined, 'q', 'failed']])
})

test('the review queue holds a review with a pause of its own, and lets only that one go', async t => {
  const dir = await project(t, [{ t: 1, kind: 'flow', flow: 'f1' }])
  const file = join(dir, '.bridge', 'control', 'f1', 'pause.json')
  await queuePause(dir, 'f1', true)
  assert.equal(JSON.parse(await readFile(file, 'utf8')).by, 'queue')
  assert.equal(await isPaused(dir, 'f1'), true)
  await queuePause(dir, 'f1', false)
  assert.equal(await isPaused(dir, 'f1'), false)
  // a pause the owner made is never touched
  await setPaused(dir, true, 'f1')
  await queuePause(dir, 'f1', false)
  assert.equal(await isPaused(dir, 'f1'), true)
  await queuePause(dir, 'f1', true)
  assert.equal(JSON.parse(await readFile(file, 'utf8')).by, 'you')
})

test('a pause you make takes over a queue hold, and letting go of a hold makes no folder', async t => {
  const dir = await project(t, [{ t: 1, kind: 'flow', flow: 'f1' }, { t: 2, kind: 'flow', flow: 'f2' }])
  const file = join(dir, '.bridge', 'control', 'f1', 'pause.json')
  await queuePause(dir, 'f1', true)
  await setPaused(dir, true, 'f1')
  assert.equal(JSON.parse(await readFile(file, 'utf8')).by, 'you')
  // the queue lets go of its holds only
  await queuePause(dir, 'f1', false)
  assert.equal(await isPaused(dir, 'f1'), true)
  // nothing held in f2: letting go writes nothing there
  await queuePause(dir, 'f2', false)
  assert.equal(await stat(join(dir, '.bridge', 'control', 'f2')).then(() => true, () => false), false)
})
