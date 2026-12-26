import { describe, expect, test } from 'claude-code/testing'
import { changedSteps, cleanName, freeName, holdsPlans, keepCurrent, parsePlans, parseShape, parseSuggestion, plansText, READY, ready, sameWorkflow, shapePrompt } from './plans'
import { DEFAULT_WORKFLOW, leadOf, LEADS, normalizeWorkflow, type Workflow } from './workflow'

const copy = (w: Workflow) => JSON.parse(JSON.stringify(w)) as Workflow

describe('ready-made workflows', () => {
  test('each main AI has its own, under names that hold for it', () => {
    for (const lead of LEADS) for (const one of ready(lead)) {
      expect([lead, one.name, leadOf(one.workflow)]).toEqual([lead, one.name, lead])
      expect(normalizeWorkflow(one.workflow)).toEqual(one.workflow)
    }
    expect(ready('codex').map(one => one.name)).toContain('Codex alone')
    expect(ready('codex').map(one => one.name)).toContain('Claude builds')
    expect(ready('gemini').some(one => /alone/.test(one.name))).toBe(false)
  })
  test('each keeps every step as written when it is saved', () => {
    for (const plan of READY) expect([plan.name, normalizeWorkflow(plan.workflow)]).toEqual([plan.name, plan.workflow])
  })
  test('no two are the same, and every name is clean', () => {
    READY.forEach((a, i) => READY.slice(i + 1).forEach(b => expect([a.name, b.name, sameWorkflow(a.workflow, b.workflow)]).toEqual([a.name, b.name, false])))
    for (const plan of READY) expect(cleanName(plan.name)).toBe(plan.name)
  })
})

describe('the owner’s own', () => {
  const mine = copy(DEFAULT_WORKFLOW)
  mine.sizes.medium.splice(1, 1)
  test('hand-made steps are saved before another workflow takes their place', () => {
    const kept = keepCurrent(mine, [])
    expect(kept.length).toBe(1)
    expect(kept[0]!.name).toBe('Mine')
    expect(sameWorkflow(kept[0]!.workflow, mine)).toBe(true)
    expect(keepCurrent(mine, kept)).toEqual(kept)
  })
  test('with twenty-four saved there is no room, and none of them is dropped for it', () => {
    const full = Array.from({ length: 24 }, (_, i) => ({ name: `Own ${i}`, workflow: { ...copy(DEFAULT_WORKFLOW), sizes: { ...copy(DEFAULT_WORKFLOW).sizes, small: copy(DEFAULT_WORKFLOW).sizes.small.map((s, k) => (k ? s : { ...s, label: `Ask ${i}` })) } } }))
    expect(keepCurrent(mine, full)).toBe(null)
    expect(keepCurrent(full[3]!.workflow, full)?.length).toBe(24)
  })
  test('a file that holds no list is told apart from an empty one', () => {
    expect(holdsPlans(plansText([]))).toBe(true)
    for (const text of ['', '{"v":1,"plans":[', 'null', '[]', '{"plans":{}}', '{"plans":[{"name":"Later","workflow":{"v":2,"sizes":{}}}]}']) expect(holdsPlans(text)).toBe(false)
  })
  test('an answer of brackets without an end is given up on quickly', () => {
    const from = performance.now()
    expect(parseShape('{'.repeat(250_000))).toBe(null)
    expect(performance.now() - from < 500).toBe(true)
  })
  test('a ready-made one is not saved again', () => {
    expect(keepCurrent(copy(READY[2]!.workflow), [])).toEqual([])
  })
  test('names stay apart from the ready-made ones and each other', () => {
    expect(freeName('Mine', [{ name: 'mine', workflow: mine }])).toBe('Mine 2')
    expect(freeName('Everyday', [])).toBe('Everyday 2')
    const long = 'Everything twice, and slowly' // 28 letters, as long as a name can be
    const second = freeName(long, [{ name: long, workflow: mine }])
    expect([second, cleanName(second)]).toEqual(['Everything twice, and slow 2', second])
  })
  test('the file survives a round trip and a broken file is just empty', () => {
    const plans = [{ name: 'Mine', workflow: normalizeWorkflow(mine) }]
    expect(parsePlans(plansText(plans))).toEqual(plans)
    for (const text of [null, '', '{', '[]', '{"plans":3}', '{"plans":[null,{"name":""}]}']) expect(parsePlans(text)).toEqual([])
  })
})

describe('shaped by an AI', () => {
  const next = copy(DEFAULT_WORKFLOW)
  next.sizes.large[5]!.gate = 'yes'
  test('the object is found among other words', () => {
    const reply = `Sure {not this}. Here:\n\`\`\`json\n${JSON.stringify({ why: 'You  wanted {braces} to approve\nreviews.', workflow: next })}\n\`\`\`\nDone.`
    const shape = parseShape(reply)!
    expect(shape.why).toBe('You wanted {braces} to approve reviews.')
    expect(sameWorkflow(shape.workflow, next)).toBe(true)
  })
  test('an answer that breaks the rules is mended, one without steps is refused', () => {
    const shape = parseShape(JSON.stringify({ workflow: { sizes: { large: [{ kind: 'build', who: ['gemini'] }, { kind: 'review', who: ['you'] }] } } }))!
    expect(shape.workflow.sizes.large.map(s => s.kind)).toEqual(['ask', 'build', 'review', 'ship'])
    expect(shape.workflow.sizes.large[1]!.who).toEqual(['claude'])
    for (const text of ['', 'no', '{}', '{"workflow":{}}', '{"workflow":{"sizes":{"large":[]}}}', '{"workflow":{"sizes":[1']) expect(parseShape(text)).toBe(null)
  })
  test('a suggestion says who made it', () => {
    expect(parseSuggestion(JSON.stringify({ who: 'gemini', t: 5, why: 'x', workflow: next }))).toMatchObject({ who: 'gemini', t: 5, why: 'x' })
    expect(parseSuggestion(JSON.stringify({ who: 'you', workflow: next }))!.who).toBe('claude')
    expect(parseSuggestion(null)).toBe(null)
  })
  test('only the changed steps are marked', () => {
    expect(changedSteps(DEFAULT_WORKFLOW, next)).toEqual({ small: [], medium: [], large: [5] })
  })
  test('the wish goes in as it was typed, cut at a length', () => {
    expect(shapePrompt('always ask me first', DEFAULT_WORKFLOW)).toContain('always ask me first')
    expect(shapePrompt('x'.repeat(5000), DEFAULT_WORKFLOW).length).toBeLessThan(6000)
  })
})
