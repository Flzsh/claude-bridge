import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { ready } from '../../core/plans'
import { LEADS, type Lead, type Step } from '../../core/workflow'
import { fitted } from '../src/renderer/house/fit'

// What the building promises is what will run: nobody who is not set up on this computer has a floor in it.
const steps: Step[] = [
  { kind: 'ask', label: 'Ask', who: ['you'] },
  { kind: 'plan', label: 'Two plans', who: ['claude', 'gemini'] },
  { kind: 'decide', label: 'Decide', who: ['you'] },
  { kind: 'build', label: 'Build', who: ['claude', 'codex'] },
  { kind: 'review', label: 'Review', who: ['gemini', 'codex'] },
  { kind: 'ship', label: 'Check & ship', who: ['claude', 'you'] },
]
const who = (lead: Lead, able: Lead[] | null, from = steps) => fitted(from, lead, able).map(step => step.who.join('+')).join(' ')

test('one that is missing gives its part to those who are here', () => {
  assert.equal(who('claude', ['claude', 'codex']), 'you claude you claude+codex codex claude+you')
  assert.equal(who('claude', ['claude']), 'you claude you claude claude claude+you')
})
test('Gemini leads but never builds', () => {
  const led: Step[] = steps.map(step => (step.kind === 'build' ? { ...step, who: ['codex'] } : step))
  assert.equal(who('gemini', ['claude', 'gemini'], led), 'you claude+gemini you claude gemini claude+you')
  // nobody here can edit files: the step stays as it was laid
  assert.equal(who('gemini', ['gemini'], led), 'you gemini you codex gemini you')
})
test('with all three, before anybody has looked, and for one that could not start, the steps stay as they were laid', () => {
  for (const [lead, able] of [['claude', ['claude', 'codex', 'gemini']], ['claude', null], ['gemini', ['claude']], ['claude', []]] as [Lead, Lead[] | null][]) assert.equal(who(lead, able), 'you claude+gemini you claude+codex gemini+codex claude+you')
})
test('it is the rule by which the steps are really shared out, for every ready-made workflow', async () => {
  const { fitSteps } = (await import(pathToFileURL(resolve('../skills/codex-bridge/lead.mjs')).href)) as { fitSteps(steps: readonly Step[], lead: Lead, here: readonly Lead[]): { steps: Step[] } }
  let seen = 0
  for (const lead of LEADS) for (let n = 0; n < 8; n++) {
    const able = LEADS.filter((_, i) => n & (1 << i))
    if (!able.includes(lead)) continue
    for (const plan of ready(lead)) for (const [size, laid] of Object.entries(plan.workflow.sizes)) {
      const run = fitSteps(laid, lead, able).steps.map(step => step.who.join('+')), shown = fitted(laid, lead, able).map(step => step.who.join('+'))
      // nobody who may edit files: the script finds nobody, the building keeps what was laid
      assert.deepEqual(shown.map((who, i) => (run[i] ? who : '')), run, `${lead} with ${able.join(', ')}: ${plan.name}, ${size}`)
      seen++
    }
  }
  assert.ok(seen > 100, String(seen))
})
