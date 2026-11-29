import { describe as group, expect, test } from 'claude-code/testing'

import { chooseWorkflow, flowOfCommand, readRecord, type Registered } from './workflows'

const now = 1_000_000
const flow = (id: string, over: Partial<Registered> = {}): Registered => ({ flow: id, workdir: `C:/p/${id}`, title: `title ${id}`, state: 'live', gate: false, paused: false, t: now - 60, t0: now - 600, ...over })

group('workflow records', () => {
  test('a registry file is read as a workflow, and anything else is refused', () => {
    const text = JSON.stringify({ v: 1, flow: 'fm1-ab', workdir: 'C:/x', title: 'add search', t: 5, t0: 1, state: 'live', gate: { id: 'g' }, paused: true })
    expect(readRecord(text)).toEqual({ flow: 'fm1-ab', workdir: 'C:/x', title: 'add search', state: 'live', gate: true, paused: true, t: 5, t0: 1 })
    expect(readRecord('{"flow":"../x","workdir":"C:/x","t":5}')).toBe(null)
    expect(readRecord('not json')).toBe(null)
    expect(readRecord('{"flow":"a","workdir":"C:/x","t":5}')!.title).toBe('workflow')
  })
})

group('which workflow a pane shows', () => {
  test('one workflow: no tabs, and it is the folder\'s', () => {
    const choice = chooseWorkflow([flow('a')], { folder: 'a' }, now)
    expect(choice.flow).toBe('a')
    expect(choice.tabs).toBe(undefined)
  })

  test('several: a tab each in order of start, the chat\'s own on top, then the picked one', () => {
    const records = [flow('late', { t0: now - 100, gate: true }), flow('early', { t0: now - 900, paused: true }), flow('mine', { t0: now - 500, t: now - 1 })]
    const chat = chooseWorkflow(records, { chat: 'mine', folder: 'late' }, now)
    expect(chat.flow).toBe('mine')
    expect(chat.tabs!.map(tab => [tab.flow, tab.mark, tab.active])).toEqual([
      ['early', 'paused', false],
      ['mine', 'working', true],
      ['late', 'waiting', false],
    ])
    // the folder's workflow when this chat ran none; a click wins over both
    expect(chooseWorkflow(records, { folder: 'late' }, now).flow).toBe('late')
    expect(chooseWorkflow(records, { pick: 'early', chat: 'mine', folder: 'late' }, now).flow).toBe('early')
    // a picked or chat workflow Bridge no longer knows of falls back
    expect(chooseWorkflow(records, { pick: 'gone', chat: 'gone', folder: 'late' }, now).flow).toBe('late')
  })

  test('a done workflow stays 20 minutes, a live one silent for 6 hours is dropped', () => {
    const records = [flow('done', { state: 'done', t: now - 21 * 60 }), flow('old', { t: now - 7 * 3600 }), flow('a')]
    const choice = chooseWorkflow(records, { folder: 'a' }, now)
    expect(choice.tabs).toBe(undefined)
    expect(chooseWorkflow([flow('done', { state: 'done', t: now - 60 }), flow('a')], { folder: 'a' }, now).tabs!.map(tab => tab.mark)).toEqual(['done', 'working'])
  })

  test('at most six tabs, the shown one always among them', () => {
    const records = Array.from({ length: 9 }, (_, i) => flow(`f${i}`, { t: now - i, t0: now - 100 + i }))
    const choice = chooseWorkflow(records, { chat: 'f8', folder: 'f0' }, now)
    expect(choice.flow).toBe('f8')
    expect(choice.tabs!.length).toBe(6)
    expect(choice.tabs!.some(tab => tab.flow === 'f8' && tab.active)).toBe(true)
  })
})

group('the workflow a chat\'s command runs', () => {
  test('a start names it, a later command may name it, or it is the folder\'s current one', () => {
    expect(flowOfCommand('bash flow.sh start "x"', 'FLOW=fm1-ab\nother')).toEqual({ flow: 'fm1-ab' })
    expect(flowOfCommand('BRIDGE_FLOW_ID=fm2 bash "/p/flow.sh" step a claude done x', '')).toEqual({ flow: 'fm2' })
    expect(flowOfCommand('BRIDGE_WORKDIR=/c/x bash flow.sh check', '')).toEqual({ dir: '/c/x' })
    expect(flowOfCommand('bash flow.sh step a claude done x', '')).toEqual({ dir: null })
    expect(flowOfCommand('ls', 'FLOW=fm1')).toBe(null)
  })
})
