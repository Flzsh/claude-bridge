import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test, type TestContext } from 'node:test'

import { plansText, READY } from '../../core/plans'
import { DEFAULT_WORKFLOW, type Workflow } from '../../core/workflow'
import { onPath } from '../src/main/onpath'
import { Plans } from '../src/main/plans'

const copy = (one: Workflow) => structuredClone(one)
const named = (label: string) => {
  const one = copy(DEFAULT_WORKFLOW)
  one.sizes.small[1]!.label = label
  return one
}

async function fixture(t: TestContext, file?: string) {
  const root = await mkdtemp(join(tmpdir(), 'bridge-own-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'status'))
  if (file !== undefined) await writeFile(join(root, 'workflows.json'), file)
  let current = named('By hand')
  const plans = new Plans({
    root,
    current: () => current,
    put: async one => void (current = one),
    run: () => ({ error: 'none here' }),
    claudeOpen: () => true,
    tellClaude: async () => ({}),
    changed: () => undefined,
  })
  await plans.read()
  return { root, plans, inUse: () => current }
}

test('a workflows file that cannot be read is put aside, not written over', async t => {
  const cut = '{"v":1,"plans":[{"name":"Months of work"'
  const { root, plans } = await fixture(t, cut)
  assert.deepEqual(await plans.save('New'), { name: 'New' })
  const files = await readdir(root)
  const aside = files.filter(one => one.startsWith('workflows-unreadable-'))
  assert.equal(aside.length, 1)
  assert.equal(await readFile(join(root, aside[0]!), 'utf8'), cut)
  assert.match(await readFile(join(root, 'workflows.json'), 'utf8'), /"New"/)
  await plans.save('Another')
  assert.equal((await readdir(root)).filter(one => one.startsWith('workflows-unreadable-')).length, 1)
})

test('with twenty-four saved, steps nobody saved stay in use, and a suggestion stays too', async t => {
  const full = Array.from({ length: 24 }, (_, i) => ({ name: `Own ${i}`, workflow: named(`Do ${i}`) }))
  const { root, plans, inUse } = await fixture(t, plansText(full))
  const before = copy(inUse())
  assert.match((await plans.use(READY[1]!.name)).error ?? '', /twenty-four/)
  assert.deepEqual(inUse(), before)
  await writeFile(join(root, 'status', 'suggested-workflow.json'), JSON.stringify({ who: 'codex', why: 'shorter', t: 1, workflow: named('Shaped') }))
  await plans.read()
  assert.match((await plans.answer(true, 1)).error ?? '', /twenty-four/)
  assert.equal(plans.state().suggestion?.why, 'shorter')
  assert.match((await plans.answer(true, 2)).error ?? '', /another suggestion/)
  assert.deepEqual(await plans.remove('Own 3'), {})
  assert.deepEqual(await plans.answer(true, 1), { kept: 'Mine' })
  assert.equal(inUse().sizes.small[1]!.label, 'Shaped')
})

test('a list that could not be written does not count as saved', async t => {
  const { root, plans } = await fixture(t)
  await rm(root, { recursive: true })
  await writeFile(root, '')
  await assert.rejects(plans.use(READY[1]!.name))
  assert.deepEqual(plans.state().plans, [])
})

test('a tool is looked for on PATH only, never in the folder the app started in', async t => {
  const root = await mkdtemp(join(tmpdir(), 'bridge-path-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = process.platform === 'win32' ? 'agy-test.exe' : 'agy-test'
  for (const dir of ['start', 'bin']) {
    await mkdir(join(root, dir))
    await writeFile(join(root, dir, file), '')
    await chmod(join(root, dir, file), 0o755)
  }
  const back = process.cwd()
  process.chdir(join(root, 'start'))
  try {
    assert.equal(onPath('agy-test', ['.', '', 'start'].join(delimiter)), null)
    assert.equal(onPath('agy-test', ['.', `"${join(root, 'bin')}"`].join(delimiter)), join(root, 'bin', file))
  } finally {
    process.chdir(back)
  }
})
