import { describe, expect, test } from 'claude-code/testing'

import type { FlowEvent } from './flow'
import { floorArt, houseAlt, houseModel, leftText, newsOf, NO_NEWS, seatsOf, span } from './pane-house'
import { clip, houseScene, measure, wrap, type SceneView } from './pane-scene'

const T = 1_800_000_000
const HEAD = { id: 'f', title: 'make the quiz page shorter', size: 'large', state: null }
const flow = (list: (Partial<FlowEvent> & { t: number })[]): FlowEvent[] =>
  [{ t: T, flow: 'f', kind: 'flow' as const, title: HEAD.title, size: 'large' as const }, ...list.map(e => ({ flow: 'f', ...e, t: T + e.t }))]
const step = (id: string, lane: FlowEvent['lane'], phase: number, title: string, t0: number, t1?: number, more: Partial<FlowEvent> = {}) => [
  { t: t0, id, lane, phase, kind: 'step' as const, state: 'running' as const, title, ...more },
  ...(t1 === undefined ? [] : [{ t: t1, id, state: 'done' as const }]),
]
const ask = step('a', 'you', 0, 'make the quiz page', 0, 1)
const plans = [...step('p1', 'claude', 1, 'plan the page', 2, 200), ...step('p2', 'gemini', 1, 'a second plan', 4, 160)]
const gate = { t: 262, id: 'g', lane: 'you' as const, phase: 3, kind: 'gate' as const, state: 'waiting' as const, title: 'build it this way?', wait: 180, until: T + 442, summary: 'One page, ten questions.' }
const now = (at: number, more = {}) => ({ claude: null, paused: false, at: T + at, ...more })
const view = (more: Partial<SceneView> = {}): SceneView => ({
  width: 320, height: 660, sky: 'day', art: new Proxy({}, { get: () => 'data:image/avif;base64,AAAA' }) as Record<string, string>, tabs: [], notice: '', noticeTone: 'plain',
  floor: null, allFloors: false, allLines: false, news: NO_NEWS, still: false, ...more,
})
const keys = (list: readonly { key: string }[]) => list.map(one => one.key)

describe('what the painted pane shows', () => {
  test('a step at work: its floor in the making, whoever makes it on the roof', () => {
    const m = houseModel(flow([...ask, ...plans, ...step('b', 'codex', 4, 'build the cards', 300, undefined, { meter: [3, 8, 'files'] })]), HEAD, now(1000))
    expect(m.state).toBe('work')
    expect(m.floors.map(floor => [floor.who, floor.title, floor.time])).toEqual([['you', 'Make the quiz page', ''], ['claude+gemini', 'Two plans', '3 min']])
    expect(m.site).toEqual({ who: 'gpt', art: floorArt(['gpt'], HEAD.id)[0]!, part: 5 })
    expect(m.work).toEqual([{ who: 'codex', title: 'Build the cards', since: '11 min', meter: '3 of 8 files', now: '' }])
    expect(m.girls.filter(one => one.up).map(one => [one.who, one.loop])).toEqual([['gpt', 'work']])
    expect(m.count).toEqual([5, 7])
  })
  test('nothing in it changes with a second more', () => {
    const events = flow([...ask, ...plans, ...step('b', 'codex', 4, 'build the cards', 300)])
    expect(JSON.stringify(houseModel(events, HEAD, now(1000)))).toBe(JSON.stringify(houseModel(events, HEAD, now(1001.5))))
  })
  test('two at once share the floor', () => {
    const m = houseModel(flow([...ask, ...step('p1', 'claude', 1, 'plan the page', 2), ...step('p2', 'gemini', 1, 'a second plan', 4)]), HEAD, now(90))
    expect(m.site?.who).toBe('claude+gemini')
    expect(m.girls.map(one => [one.who, one.up])).toEqual([['claude', true], ['gpt', false], ['gemini', true]])
  })
  test('a review: the question, its points and choices, the time left', () => {
    const events = flow([...ask, ...plans, gate, { t: 262.1, id: 'g', log: ['#', 'cards, not a list|G'] }, { t: 262.2, id: 'g', log: ['?', 'A|at once, or at the end?'] }])
    const m = houseModel(events, HEAD, now(300))
    expect(m.state).toBe('wait')
    expect(m.ask).toEqual({ id: 'g', title: 'Build it this way?', noAuto: false, paused: false, summary: 'One page, ten questions.', points: [{ kind: 'point', mark: '1', text: 'cards, not a list', who: ['gemini'] }, { kind: 'choice', mark: 'A', text: 'at once, or at the end?', who: [] }], left: '3 min' })
    expect(m.girls[0]).toEqual({ who: 'claude', loop: 'wait', up: true })
    expect(houseAlt(m)).toContain('waiting for you: Build it this way?')
    expect(houseModel(events, HEAD, now(300, { paused: true })).ask).toMatchObject({ paused: true, left: '' })
  })
  test('a step that failed, with nothing after it, is said', () => {
    const m = houseModel(flow([...ask, ...step('b', 'codex', 4, 'build the cards', 300), { t: 400, id: 'b', state: 'failed' }]), HEAD, now(420))
    expect(m.state).toBe('failed')
    expect(m.girls[1]).toEqual({ who: 'gpt', loop: 'failed', up: true })
  })
  test('over because its last work failed: nobody cheers, no flag, and it is not called finished', () => {
    const events = flow([...ask, ...plans, ...step('b', 'codex', 4, 'build the cards', 300), { t: 400, id: 'b', state: 'failed' }, { t: 401, kind: 'flow', state: 'done', summary: 'Codex is at its limit' }])
    const m = houseModel(events, { ...HEAD, state: 'done' }, now(410))
    expect([m.state, m.fell]).toEqual(['done', true])
    expect(m.girls).toEqual([{ who: 'claude', loop: 'rest', up: false }, { who: 'gpt', loop: 'failed', up: true }, { who: 'gemini', loop: 'rest', up: false }])
    expect(houseScene(m, view()).layers.some(one => one.key === 'flag')).toBe(false)
    expect(houseAlt(m)).not.toContain('finished')
    // taken up again and done after all, it is finished
    const well = houseModel([...events.slice(0, -1), ...flow([...step('b2', 'codex', 4, 'build the cards', 402, 440), { t: 450, kind: 'flow', state: 'done' }]).slice(1)], { ...HEAD, state: 'done' }, now(460))
    expect(well.fell).toBe(false)
    expect(well.girls.map(one => one.loop)).toEqual(['done', 'done', 'done'])
    // the three fill the roof: the flag flies where there is room for it
    expect(houseScene(well, view()).layers.some(one => one.key === 'flag')).toBe(false)
    const two = houseModel(flow([...ask, ...step('b', 'claude', 4, 'build the cards', 300, 400), { t: 450, kind: 'flow', state: 'done' }]), { ...HEAD, state: 'done' }, now(460))
    expect(two.girls.filter(one => one.up).length).toBeLessThan(3)
    expect(houseScene(two, view()).layers.some(one => one.key === 'flag')).toBe(true)
  })
  test('done, then with none running: the last building still stands', () => {
    const events = [...flow([...ask, ...plans]), { t: T + 300, flow: 'f', kind: 'flow' as const, state: 'done' as const, summary: 'it is shorter' }]
    const done = houseModel(events, { ...HEAD, state: 'done' }, now(310))
    expect([done.state, done.words, done.foot]).toEqual(['done', 'It is shorter', '2 floors, 5 min'])
    const idle = houseModel([], null, now(9000, { last: { words: 'Quiz, finished 2h ago', events } }))
    expect([idle.state, idle.foot, idle.floors.length]).toEqual(['idle', 'Quiz, finished 2h ago', 2])
  })
  test('what is new is told once: a floor laid, who goes up and who comes down, the board that turns', () => {
    const build = step('b', 'codex', 4, 'build the cards', 300, undefined, { meter: [3, 8, 'files'] })
    const before = houseModel(flow([...ask, ...plans, ...build]), HEAD, now(1000))
    const events = flow([...ask, ...plans, ...build, { t: 1001, id: 'b', state: 'done' }, ...step('c', 'claude', 4, 'paint the page', 1002)])
    const after = houseModel(events, HEAD, now(1003))
    expect([seatsOf(before), seatsOf(after)]).toEqual([['left', 'roof', 'right'], ['roof', 'left', 'right']])
    const news = newsOf(before, after, NO_NEWS)
    expect(news).toEqual({ laid: { id: 'b', part: 0.42 }, site: 1, moved: [{ who: 'claude', loop: 'work', way: 'in' }, { who: 'gpt', loop: 'rest', way: 'down' }], turned: true })
    // later looks at the same floor tell the same, so no picture is drawn anew
    expect(newsOf(after, houseModel(events, HEAD, now(1300)), news)).toEqual({ ...news, turned: false })
    // the floor in the making comes once, not again at each part of it
    const shown = (part: number) => houseScene({ ...after, site: { ...after.site!, part } }, view({ news })).layers.find(one => one.key === 'site')!.source.includes('@keyframes')
    expect([shown(1), shown(2)]).toEqual([true, false])
    const asks = houseModel(flow([...ask, ...plans, gate]), HEAD, now(300))
    expect(newsOf(houseModel(flow([...ask, ...plans]), HEAD, now(250)), asks, NO_NEWS).turned).toBe(true)
    expect(newsOf(asks, { ...asks, ask: { ...asks.ask!, left: '2 min' } }, { ...NO_NEWS, turned: true }).turned).toBe(false)
  })
  test('words for time, and each floor the picture the app gives it', () => {
    expect([span(40), span(720), span(3 * 3600 + 300), span(7200)]).toEqual(['40 s', '12 min', '3 h 5 min', '2 h'])
    expect([leftText(170), leftText(44), leftText(22), leftText(3)]).toEqual(['3 min', '50 s', '25 s', 'a moment'])
    const [ground, ...answers] = floorArt(Array(9).fill('you'), 'f-1')
    expect(ground).toBe('you-0')
    expect(answers).not.toContain('you-0')
    expect(new Set(answers).size).toBe(4)
    expect(floorArt(['you', 'claude', 'claude+gpt', 'claude', 'you', 'claude+gpt'])).toEqual(['you-0', 'claude-0', 'claude_gpt-0', 'claude-1', 'you-2', 'claude_gpt-1'])
  })

  test('has a mix of its own in every building, and the blue door only on the ground', () => {
    const makers = ['you', 'claude', 'gpt', 'claude', 'gpt', 'gemini', 'claude+gpt+gemini']
    const towns = Array.from({ length: 40 }, (_, i) => floorArt(makers, `f-${i}`))
    expect(towns[7]).toEqual(floorArt(makers, 'f-7'))
    expect(new Set(towns.map(String)).size).toBeGreaterThan(36)
    for (const town of towns) {
      expect(town[0]).toBe('you-0')
      expect(town.slice(1)).not.toContain('you-0')
      expect(town[1]).not.toBe(town[3])
      expect(town[2]).not.toBe(town[4])
      for (const name of town) expect(name).toMatch(/^[a-z_]+-[0-4]$/)
    }
  })
})

describe('the painted pane, drawn', () => {
  const many = Array.from({ length: 12 }, (_, i) => step(`s${i}`, (['claude', 'codex', 'gemini'] as const)[i % 3], 4, `step ${i}`, 300 + i * 100, i < 11 ? 380 + i * 100 : undefined)).flat()
  const models = {
    idle: houseModel([], null, now(0)),
    work: houseModel(flow([...ask, ...plans, ...many]), HEAD, now(1500)),
    review: houseModel(flow([...ask, ...plans, gate]), HEAD, now(300)),
    long: houseModel(flow(step('b', 'gemini', 4, '把所有的设置窗口重新做一遍'.repeat(8), 0)), HEAD, now(900)),
    done: houseModel([...flow([...ask, ...plans]), { t: T + 300, flow: 'f', kind: 'flow' as const, state: 'done' as const }], { ...HEAD, state: 'done' }, now(310)),
  }
  test('at every width: nothing wider than the pane, no two things to press on one spot, no picture too large', () => {
    for (const [name, model] of Object.entries(models))
      for (const width of [216, 240, 320, 420, 640, 720])
        for (const height of [500, 700, 900]) {
          const tabs = [1, 2, 3, 4].map(i => ({ flow: `w${i}`, title: `Workflow number ${i} with a long name`, mark: 'working' as const, active: i === 1 }))
          const scene = houseScene(model, view({ width, height, tabs }))
          for (const one of [...scene.layers, ...scene.presses]) {
            expect([name, width, one.key, one.x >= -9 && one.x + one.w <= width + 9 && one.y + one.h <= scene.h + 9]).toEqual([name, width, one.key, true])
            expect(one.source.length).toBeLessThan(131072)
          }
          scene.presses.forEach((a, i) => scene.presses.slice(i + 1).forEach(b => {
            const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
            expect([name, width, height, a.key, b.key, apart]).toEqual([name, width, height, a.key, b.key, true])
            // the controls are laid in rows: two rows never share a height
            expect([a.key, b.key, a.y === b.y || a.y + a.h <= b.y || b.y + b.h <= a.y]).toEqual([a.key, b.key, true])
          }))
        }
  })
  test('the answers of a review, and what a floor and the sign under it open', () => {
    expect(keys(houseScene(models.review, view()).presses)).toEqual(expect.arrayContaining(['gate-approve', 'gate-pause', 'gate-decline', 'open-app', 'ask-codex', 'pane-white']))
    const work = houseScene(models.work, view())
    expect(work.presses.find(one => one.key === 'all-floors')?.label).toMatch(/^\d+ more floors$/)
    const all = houseScene(models.work, view({ allFloors: true }))
    expect(keys(all.presses).filter(key => key.startsWith('floor-'))).toHaveLength(models.work.floors.length)
    expect(keys(houseScene(models.work, view({ floor: models.work.floors.at(-1)!.id })).presses)).toContain('floor-story')
  })
  test('a long review is cut at a whole point, and its open choices are always there', () => {
    const points = Array.from({ length: 14 }, (_, i) => ({ t: 262.1, id: 'g', log: ['#', `point ${i} that needs some more words than fit on a line|C`] as [string, string] }))
    const m = houseModel(flow([...ask, ...plans, gate, ...points, { t: 262.2, id: 'g', log: ['?', 'A|at once, or at the end?'] }]), HEAD, now(300))
    const board = (more = {}) => houseScene(m, view(more)).layers.find(one => one.key === 'board')!.source
    expect([board().includes('point 0'), board().includes('point 13'), board().includes('at once')]).toEqual([true, false, true])
    expect(board({ allLines: true })).toContain('point 13')
    expect(houseScene(m, view()).presses.find(one => one.key === 'all-lines')?.label).toBe('All of it')
  })
  test('forty floors with drawings as large as ours: in pieces that meet, none too large', () => {
    const steps = Array.from({ length: 40 }, (_, i) => step(`t${i}`, (['claude', 'codex', 'gemini'] as const)[i % 3], 4, `step ${i}`, 300 + i * 100, 380 + i * 100)).flat()
    const model = houseModel(flow([...ask, ...steps]), HEAD, now(5000))
    const art = new Proxy({}, { get: () => `data:image/avif;base64,${'A'.repeat(6500)}` }) as Record<string, string>
    const scene = houseScene(model, view({ allFloors: true, art }))
    const tower = scene.layers.filter(one => one.key.startsWith('tower'))
    expect(model.floors.length).toBeGreaterThan(36)
    expect(scene.layers.every(one => one.source.length < 131072)).toBe(true)
    expect(tower.map(one => one.source.split('<image').length - 1).reduce((a, one) => a + one, 0)).toBe(model.floors.length)
    tower.slice(1).forEach((one, i) => expect(Math.abs(one.y - (tower[i]!.y + tower[i]!.h))).toBeLessThan(0.01))
  })
  test('one thing that changes leaves the others as they are, so no loop is cut', () => {
    const before = houseScene(models.work, view())
    const after = houseScene({ ...models.work, site: { ...models.work.site!, part: 9 } }, view())
    expect(before.layers.filter((one, i) => one.source !== after.layers[i]!.source).map(one => one.key)).toEqual(['site'])
  })
  test('a floor just laid arrives; where motion is not wanted nothing moves', () => {
    const id = models.work.floors.at(-1)!.id
    const laid = houseScene(models.work, view({ news: { ...NO_NEWS, laid: { id, part: 0.5 } } }))
    expect(laid.layers.find(one => one.key === 'tower')!.source).toContain('@keyframes sink')
    const still = houseScene(models.work, view({ news: { laid: { id, part: 0.5 }, site: 1, moved: [{ who: 'gpt', loop: 'work', way: 'up' }], turned: true }, still: true }))
    expect([...still.layers, ...still.presses].filter(one => /@keyframes|<animate/.test(one.source))).toEqual([])
  })
  test('text is cut and broken to its room, Chinese too', () => {
    for (const text of ['Rebuild the whole settings window with every account', '重新制作所有问题卡片，并保留旧地址，确保手机上也能正常显示', 'averyveryverylongwordthatneverends'.repeat(3)]) {
      expect(measure(clip(text, 120, 14), 14)).toBeLessThanOrEqual(120)
      for (const line of wrap(text, 150, 21, 'head', 2)) expect(measure(line, 21, 'head')).toBeLessThanOrEqual(150)
    }
    expect(clip('Short', 120, 14)).toBe('Short')
  })
})
