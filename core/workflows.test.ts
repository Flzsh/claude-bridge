import { describe as group, expect, test } from 'claude-code/testing'

import { chooseWorkflow, flowOfCommand, readRecord, type Registered } from './workflows'

const now = 1_000_000
const flow = (id: string, over: Partial<Registered> = {}): Registered => ({ flow: id, workdir: `C:/p/${id}`, title: `title ${id}`, state: 'live', gate: false, paused: false, t: now - 60, t0: now - 600, chat: '', ...over })

group('workflow records', () => {
  test('a registry file is read as a workflow, and anything else is refused', () => {
    const text = JSON.stringify({ v: 1, flow: 'fm1-ab', workdir: 'C:/x', title: 'add search', t: 5, t0: 1, state: 'live', gate: { id: 'g' }, paused: true })
    expect(readRecord(text)).toEqual({ flow: 'fm1-ab', workdir: 'C:/x', title: 'add search', state: 'live', gate: true, paused: true, t: 5, t0: 1, chat: '' })
    expect(readRecord('{"flow":"a","workdir":"C:/x","t":5,"chat":"c-1"}')!.chat).toBe('c-1')
    expect(readRecord('{"flow":"../x","workdir":"C:/x","t":5}')).toBe(null)
    expect(readRecord('not json')).toBe(null)
    expect(readRecord('{"flow":"a","workdir":"C:/x","t":5}')!.title).toBe('workflow')
  })
})

group('which workflow a pane shows', () => {
  test('this chat\'s own workflow, with no tabs when it is the only one', () => {
    const choice = chooseWorkflow([flow('a', { chat: 'me' })], { me: 'me' }, now)
    expect(choice.flow).toBe('a')
    expect(choice.tabs).toBe(undefined)
    // of several it started, the newest
    expect(chooseWorkflow([flow('old', { chat: 'me', t0: 1 }), flow('new', { chat: 'me' })], { me: 'me' }, now).flow).toBe('new')
  })

  test('another chat\'s workflow is a tab, never what this chat shows', () => {
    const choice = chooseWorkflow([flow('theirs', { chat: 'other' }), flow('before stamps')], { me: 'me' }, now)
    expect(choice.flow).toBe(null)
    expect(choice.record).toBe(null)
    expect(choice.tabs!.map(tab => tab.active)).toEqual([false, false])
    expect(chooseWorkflow([flow('theirs', { chat: 'other' })], { me: 'me' }, now).tabs!.length).toBe(1)
    // a chat with no id owns nothing
    expect(chooseWorkflow([flow('x')], { me: '' }, now).flow).toBe(null)
  })

  test('several: a tab each in order of start, the chat\'s own on top, then the picked one', () => {
    const records = [flow('late', { t0: now - 100, gate: true }), flow('early', { t0: now - 900, paused: true }), flow('mine', { t0: now - 500, t: now - 1 })]
    const chat = chooseWorkflow(records, { chat: 'mine', me: 'me' }, now)
    expect(chat.flow).toBe('mine')
    expect(chat.tabs!.map(tab => [tab.flow, tab.mark, tab.active])).toEqual([
      ['early', 'paused', false],
      ['mine', 'working', true],
      ['late', 'waiting', false],
    ])
    // a click wins over it
    expect(chooseWorkflow(records, { pick: 'early', chat: 'mine', me: 'me' }, now).flow).toBe('early')
    // a picked or chat workflow Bridge no longer knows of falls back
    expect(chooseWorkflow([...records, flow('own', { chat: 'me' })], { pick: 'gone', chat: 'gone', me: 'me' }, now).flow).toBe('own')
  })

  test('a done workflow stays 20 minutes, a live one silent for 6 hours is dropped', () => {
    const records = [flow('done', { state: 'done', t: now - 21 * 60 }), flow('old', { t: now - 7 * 3600 }), flow('a', { chat: 'me' })]
    const choice = chooseWorkflow(records, { me: 'me' }, now)
    expect(choice.tabs).toBe(undefined)
    expect(chooseWorkflow([flow('done', { state: 'done', t: now - 60 }), flow('a', { chat: 'me' })], { me: 'me' }, now).tabs!.map(tab => tab.mark)).toEqual(['done', 'working'])
    // over because its last work failed: a mark of its own, no tick
    expect(chooseWorkflow([flow('done', { state: 'done', fell: true, t: now - 60 }), flow('a', { chat: 'me' })], { me: 'me' }, now).tabs!.map(tab => tab.mark)).toEqual(['fell', 'working'])
  })

  test('at most six tabs, the shown one always among them', () => {
    const records = Array.from({ length: 9 }, (_, i) => flow(`f${i}`, { t: now - i, t0: now - 100 + i }))
    const choice = chooseWorkflow(records, { chat: 'f8', me: 'me' }, now)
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
