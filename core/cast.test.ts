import { describe, expect, test } from 'claude-code/testing'
import { actFor, castOf, groups, type Scene } from './cast'
import { fold, type FlowEvent } from './flow'

const flow = (...events: FlowEvent[]) => fold(events.sort((a, b) => a.t - b.t), 1e9)
const scene = (steps: ReturnType<typeof flow>, more: Partial<Scene> = {}): Scene => ({ steps, over: false, paused: false, claude: null, runs: [], now: 100, ...more })
const step = (t: number, id: string, lane: FlowEvent['lane'], state: FlowEvent['state'], more: Partial<FlowEvent> = {}): FlowEvent => ({ t, id, lane, state, ...more })
const job = (more: object) => ({ id: 'r1', chat: '', provider: 'codex', origin: 'claude', model: '', effort: '', account: '', title: 'add tests', workdir: '', state: 'running', exit: null, seconds: 10, endedAgo: null, ...more }) as never

describe('cast', () => {
  test('one at work: her act, her words, no floor yet', () => {
    const cast = castOf(scene(flow(step(1, 'a', 'you', 'done', { title: 'asked' }), step(2, 'b', 'codex', 'running', { title: 'building the parser', phase: 4 }))))
    expect(cast.on).toEqual(['gpt'])
    expect(cast.roles.gpt.act).toBe('builds it')
    expect(cast.roles.gpt.line).toBe('building the parser')
    expect(cast.floors.map(f => f.who)).toEqual(['you'])
  })
  test('the newest action decides the picture before the title does', () => {
    expect(actFor('gpt', { title: 'building the parser', action: 'Ran npm test', t0: 90 }, 100)).toBe('runs the tests')
    expect(actFor('gemini', { title: 'reviewing the copy', t0: 90 }, 100)).toBe('writes the copy')
    expect(actFor('claude', { phase: 2, t0: 90 }, 100)).toBe('merges two plans')
  })
  test('two who overlap in one phase lay one floor together, in standing order', () => {
    const cast = castOf(scene(flow(step(1, 'p2', 'gemini', 'running', { phase: 1 }), step(2, 'p1', 'claude', 'running', { phase: 1 }), step(8, 'p2', 'gemini', 'done'), step(9, 'p1', 'claude', 'done'))))
    expect(cast.floors.map(f => f.who)).toEqual(['claude+gemini'])
    expect(cast.on).toEqual([])
  })
  test('one is ready before the other: she stays, hands over, and the floor waits', () => {
    const cast = castOf(scene(flow(step(1, 'c', 'claude', 'running', { phase: 4, title: 'ui' }), step(2, 'x', 'codex', 'running', { phase: 4 }), step(8, 'x', 'codex', 'done'))))
    expect(cast.on).toEqual(['claude', 'gpt'])
    expect(cast.roles.gpt.act).toBe(null)
    expect(cast.cues.map(c => `${c.who} ${c.act}`)).toEqual(['gpt hands it back'])
    expect(cast.floors).toEqual([])
  })
  test('a failed member leaves the floor to the others', () => {
    const cast = castOf(scene(flow(step(1, 'c', 'claude', 'running', { phase: 4 }), step(2, 'x', 'codex', 'running', { phase: 4 }), step(8, 'x', 'codex', 'failed'), step(9, 'c', 'claude', 'done'))))
    expect(cast.floors.map(f => f.who)).toEqual(['claude'])
    expect(cast.cues.some(c => c.who === 'gpt' && c.act === 'it failed')).toBe(true)
  })
  test('one after the other, or in different phases, are floors of their own', () => {
    expect(groups(flow(step(1, 'a', 'claude', 'running', { phase: 4 }), step(5, 'a', 'claude', 'done'), step(6, 'b', 'codex', 'running', { phase: 4 }))).length).toBe(2)
    expect(groups(flow(step(1, 'a', 'claude', 'running', { phase: 4 }), step(2, 'b', 'codex', 'running', { phase: 5 }))).length).toBe(2)
  })
  test('a review waits for the owner, then becomes the owner\'s floor', () => {
    const wait = flow(step(1, 'g', 'you', 'waiting', { kind: 'gate', title: 'review the plan' }))
    const cast = castOf(scene(wait))
    expect(cast.asks?.id).toBe('g')
    expect(castOf({ ...scene(wait), flow: 'other' }).asks?.flow).toBe('other')
    expect(castOf({ ...scene(wait), flow: '', place: '/a' }).asks?.flow).toBe('/a')
    expect(cast.on).toEqual(['claude'])
    expect(cast.roles.claude.act).toBe('waits for you')
    const yes = castOf(scene(flow(step(1, 'g', 'you', 'waiting', { kind: 'gate' }), step(5, 'g', 'you', 'done', { answer: 'approve' }))))
    expect(yes.asks).toBe(null)
    expect(yes.floors.map(f => f.who)).toEqual(['you'])
    expect(yes.cues[0]?.act).toBe('you say yes')
  })
  test('the review comes from the main AI, whichever it is', () => {
    const wait = flow(step(1, 'g', 'you', 'waiting', { kind: 'gate' }))
    for (const [lead, girl] of [['codex', 'gpt'], ['gemini', 'gemini'], [undefined, 'claude']] as const) {
      const cast = castOf({ ...scene(wait), ...(lead ? { lead } : {}) })
      expect(cast.asks?.who).toBe(girl)
      expect(cast.on).toEqual([girl])
      expect(cast.roles[girl].act).toBe('waits for you')
    }
    const left = flow(step(1, 'g', 'you', 'waiting', { kind: 'gate' }), step(5, 'g', 'you', 'done', { auto: true }))
    expect(castOf({ ...scene(left), lead: 'codex' }).cues[0]).toMatchObject({ who: 'gpt', act: 'goes on' })
  })
  test('a running job shows its model\'s own stars, once', () => {
    const job = (model: string) => ({ id: 'j', provider: 'codex', model, title: 'x', state: 'running', seconds: 5, endedAgo: null }) as unknown as Scene['runs'][number]
    const acts = (model: string) => castOf({ ...scene(flow()), runs: [job(model)] }).cues.map(one => one.act)
    const all = ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.2-terra', 'gpt-6.2-luna'].map(acts)
    for (const one of all) expect(one.length).toBe(1)
    expect(new Set(all.flat()).size).toBe(4)
  })
  test('nobody answered: the work goes on, but it is not the owner\'s floor', () => {
    const cast = castOf(scene(flow(step(1, 'g', 'you', 'waiting', { kind: 'gate' }), step(5, 'g', 'you', 'done', { auto: true }))))
    expect(cast.floors).toEqual([])
    expect(cast.cues[0]?.act).toBe('nobody answered')
  })
  test('paused: everyone at the desk stands still', () => {
    const cast = castOf(scene(flow(step(1, 'b', 'codex', 'running')), { paused: true, pausedAt: 50 }))
    expect(cast.roles.gpt.act).toBe('paused')
    expect(cast.roles.gpt.since).toBe(50)
  })
  test('the end: everyone who took part, once', () => {
    const cast = castOf(scene(flow(step(1, 'b', 'codex', 'running'), step(3, 'b', 'codex', 'done'), step(4, 'r', 'gemini', 'running'), step(6, 'r', 'gemini', 'done')), { over: true, overAt: 7 }))
    expect(cast.cues.filter(c => c.act === 'all done').map(c => c.who).sort()).toEqual(['gemini', 'gpt'])
    expect(cast.on).toEqual([])
  })
  test('the end after work that failed: nobody cheers', () => {
    const cast = castOf(scene(flow(step(1, 'b', 'codex', 'running'), step(3, 'b', 'codex', 'done'), step(4, 'r', 'gemini', 'running'), step(6, 'r', 'gemini', 'failed')), { over: true, overAt: 7 }))
    expect(cast.cues.filter(c => c.act === 'all done')).toEqual([])
    // nor when you stopped it, though all went well until then
    const stopped = castOf(scene(flow(step(1, 'b', 'codex', 'running'), step(3, 'b', 'codex', 'done')), { over: true, overAt: 7, end: { summary: 'Stopped by you. What was built so far is still in the folder' } }))
    expect(stopped.cues.filter(c => c.act === 'all done')).toEqual([])
  })
  test('a question asked after the end is work too, until it is answered', () => {
    const done = [step(1, 'b', 'codex', 'running'), step(3, 'b', 'codex', 'done')]
    const asked = step(90, 'q', 'gemini', 'running', { title: 'look at the wording', run: 'r2' })
    const run = job({ id: 'r2', provider: 'gemini', title: 'look at the wording' })
    const cast = castOf(scene(flow(...done, asked), { over: true, overAt: 7, runs: [run] }))
    expect(cast.on).toEqual(['gemini'])
    expect(cast.roles.gemini.act).toBe('writes the copy')
    // a step that nobody closed, with no run behind it, is not work
    expect(castOf(scene(flow(...done, asked), { over: true, overAt: 7 })).on).toEqual([])
    expect(castOf(scene(flow(...done, asked, step(99, 'q', 'gemini', 'done')), { over: true, overAt: 7, runs: [job({ id: 'r2', provider: 'gemini', state: 'done', endedAgo: 1 })] })).on).toEqual([])
  })
  test('a run with no workflow, and Claude busy in the chat', () => {
    const cast = castOf(scene(new Map(), { runs: [job({})], claude: { state: 'thinking', detail: '', since: 95 } }))
    expect(cast.on).toEqual(['gpt'])
    expect(cast.roles.claude.act).toBe('keeps watch')
    expect(castOf(scene(new Map(), { claude: { state: 'tool', detail: 'Read main.ts', since: 95 } })).roles.claude.act).toBe('reads everything')
    expect(castOf(scene(new Map(), { runs: [job({ state: 'done', endedAgo: 5 })] })).floors.map(f => f.who)).toEqual(['gpt'])
  })
  test('a job beside a workflow is work, but no floor of its building', () => {
    const steps = flow(step(90, 'a', 'claude', 'running'), step(95, 'a', 'claude', 'done'))
    const cast = castOf(scene(steps, { runs: [job({ state: 'done', endedAgo: 5 }), job({ id: 'r9' })] }))
    expect(cast.floors.map(f => f.who)).toEqual(['claude'])
    expect(cast.on).toContain('gpt')
    // a workflow that has only just begun has no steps yet: still not theirs
    expect(castOf(scene(new Map(), { flow: 'f1', runs: [job({ state: 'done', endedAgo: 5 })] })).floors).toEqual([])
  })
  test('a run that belongs to a step is not told twice', () => {
    const cast = castOf(scene(flow(step(90, 'b', 'codex', 'running', { run: 'r1' }), step(95, 'b', 'codex', 'done')), { runs: [job({ state: 'done', endedAgo: 5 })] }))
    expect(cast.floors.length).toBe(1)
  })
  test('a note goes to the one it was sent to', () => {
    const cast = castOf(scene(flow({ t: 5, id: 's', kind: 'steer', to: 'gemini', lane: 'you', text: 'softer' })))
    expect(cast.cues.map(c => `${c.who} ${c.act}`)).toEqual(['gemini your comment pops in'])
  })
})
