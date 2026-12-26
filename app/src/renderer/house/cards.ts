// What the paper says: a step, a review, an agent's work, a workflow, one of the three, the settings.
// Every function gives HTML; what a click means is in data-do (view.ts), how a control looks in paper.ts.
import type { Size } from '../../../../core/console'
import { fell, type Lane, lastWork, type Step } from '../../../../core/flow'
import { changedSteps, ready, sameWorkflow } from '../../../../core/plans'
import { resetText, tokensText, type Usage } from '../../../../core/usage'
import { type Lead, leadOf, type Step as Part, type StepKind, withLead, type Workflow } from '../../../../core/workflow'
import { WATCHED } from '../../pets/share'
import { ableHere, accountWords, fellBeside, folderName, gateLeft, gateOptions, lostWord, readiness, sentWords, stampOf, stopped, type Flow, type Frame, type GateAnswer, type House, type Settings } from '../flow/controller'
import { cellWidth } from '../flow/term'
import { cap, day, dots, esc, girl, ICON, LANES3, NAME, roomOf, span, together } from './bits'
import { act, block, choice, pages, pick, row, stamp, tick, way } from './paper'

/** One page of the paper: what is read, what stands at its foot, and whether there is a line to write on. */
export type Sheet = { key: string; body: string; foot?: string; after?: string; field?: 'line' | 'big' }

// ---------------------------------------------------------------- the work

/** The workflow's steps as a row of windows: lit once done, the one at work wide, and what comes after it. */
export function pathCard(flow: Flow, frame: Frame): string {
  const size = (flow.info?.size ?? 'large') as Size
  const used = flow.settings?.workflow
  if (!flow.info || !used) return ''
  const parts = withLead(used, flow.info.lead).sizes[size]
  const over = flow.info.state === 'done'
  const at = over ? parts.length : Math.max(0, Math.min(parts.length - 1, frame.phase))
  const next = parts[at + 1]
  return `<div class="path">${parts.map((part, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''} ${together(part.who).split('+')[0]}"></i>`).join('')}<span>${over ? (fell(frame.steps, flow.end) ? 'Stopped' : 'Finished') : `<b>${esc(parts[at]!.label)}</b>${next ? `, then ${esc(next.label)}` : ''}`}</span></div>`
}

const line = (s: Step, e: Step['logs'][number], point: number) => {
  const text = esc(e.text)
  if (e.mark === '>') return `<p class="brief">${text}</p>`
  if (e.mark === '●') {
    const [verb = '', ...rest] = e.text.split(' ')
    return `<p class="did ${girl(s.lane)}"><b>${esc(verb)}</b> ${esc(rest.join(' '))}</p>`
  }
  if (e.mark === '✻') return `<p class="mind">${text}</p>`
  if (e.mark === '✓') return `<p class="done">${ICON.tick}<span>${text}</span></p>`
  if (e.mark === 'h') return `<h3>${text}</h3>`
  if (e.mark === '#') {
    const [words = '', from = ''] = e.text.replace(/^\s*\d{1,2}\s{2,}/, '').split('|')
    const who = from.trim().split(/\s+/).filter(Boolean).map(w => (w === 'G' ? 'gemini' : w === 'X' ? 'gpt' : 'claude')).join('+')
    return `<p class="point"><b>${point}</b><span>${esc(words)}</span>${who ? dots(who) : ''}</p>`
  }
  if (e.mark === '?') return question(e.text, false)
  return `<p class="came">${text}</p>`
}
/** What is left to the owner. While the review is open, a press starts the answer in the line below. */
function question(text: string, open: boolean) {
  const at = text.indexOf('|')
  const [letter, q] = at < 0 ? ['', text] : [text.slice(0, at).trim(), text.slice(at + 1)]
  return open ? `<button class="query" ${act('answer-to', letter || '?')}><b>${esc(letter)}</b><span>${esc(q)}</span></button>` : `<p class="query"><b>${esc(letter)}</b><span>${esc(q)}</span></p>`
}

/** What a page is about. A long one is set smaller: it is read, not only seen. */
const head = (text: string | undefined) => { const words = cap(text ?? ''); return `<h2${cellWidth(words) > 56 ? ' class="long"' : ''}>${esc(words)}</h2>` }

const ANSWER: Record<string, string> = { approve: 'Approve', yes: 'Yes', 'not now': 'Not now', decline: 'Decline' }
/** The answers with a block of their own. A change is written on the line under them; the clock is stopped with the pause. */
export const answersTo = (gate: Step) => gateOptions(gate).filter((one): one is { word: string; answer: GateAnswer } => one.answer === 'approve' || one.answer === 'decline')

/** A review that waits: what is left to decide first, then the plan; the answers stay at the foot. */
export function askCard(flow: Flow, s: Step, t: number, told = false): Sheet {
  const logs = s.logs.filter(e => e.t <= t)
  const open = logs.filter(e => e.mark === '?')
  const plan = logs.filter(e => e.mark !== '?')
  let point = 0
  const timed = !s.noAuto && typeof s.wait === 'number'
  return {
    key: `ask${s.id}${s.t0}`,
    field: 'line',
    body: `<div class="turn${told ? ' told' : ''}"><b>${told ? 'Your answer' : 'Your turn'}</b>${timed ? '<span class="left"></span>' : ''}</div>${timed ? '<div class="fuse"><div class="burn"><div><svg viewBox="0 0 320 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5.200C24 3.800 42 6.200 66 5.400 92 4.500 112 3.900 138 5 164 6.100 186 6.300 212 5.200 240 4 264 4.200 288 5.100 300 5.500 310 5.400 320 5"/></svg></div></div><svg class="spark" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 .8C10.700 6 11.500 8 19 10 12 11.600 10.900 13.500 10 19.200 9 13.500 8 11.700 1 10 8.500 8.200 9.200 6 10 .8z"/></svg></div>' : ''}
    ${head(s.title)}${s.summary ? `<p class="sub">${esc(cap(s.summary))}</p>` : ''}
    ${open.length ? `<div class="asked">${open.map(e => question(e.text, true)).join('')}</div>` : ''}
    ${plan.length ? `<div class="log">${plan.map(e => line(s, e, e.mark === '#' ? ++point : 0)).join('')}</div>` : ''}`,
    foot: answersTo(s).map((one, i) => block(ANSWER[one.word] ?? cap(one.word), act('gate', one.answer), i === 0, flow.choice === i ? 'at' : '')).join(''),
  }
}

export function stepCard(flow: Flow, frame: Frame, s: Step, mates: Step[]): Sheet {
  const t = frame.now
  const gate = s.kind === 'gate'
  // what was asked stays where it was while it was open: before the plan
  const all = s.logs.filter(e => e.t <= t)
  const logs = gate ? [...all.filter(e => e.mark === '?'), ...all.filter(e => e.mark !== '?')] : all
  const run = flow.tab === 'progress' ? null : flow.runDetail(s.run)
  let point = 0
  // a job has a brief and a result of its own; anything else is told whole on one page
  const more = Boolean(s.run) || flow.tab !== 'progress'
  const said = (text: string | undefined, wait: boolean) => (text ? `<div class="said">${esc(text)}</div>` : wait ? DOTS(girl(s.lane)) : '<p class="none">Nothing here</p>')
  const body = flow.tab === 'progress'
    ? `<div class="log">${logs.map(e => line(s, e, e.mark === '#' ? ++point : 0)).join('')}${s.state === 'running' ? DOTS(girl(s.lane)) : ''}</div>`
    : flow.tab === 'brief' ? said(run?.brief || logs.filter(e => e.mark === '>').map(e => e.text).join('\n\n'), Boolean(s.run) && !run) : said(run?.reply || s.summary, (Boolean(s.run) && !run) || s.state === 'running')
  const who = mates.length > 1
    ? pages('step', s.id, mates.map(one => [one.id, NAME[one.lane]] as const), '', undefined, id => (mates.some(one => one.id === id && one.state === 'failed') ? 'fell' : ''))
    : s.lane === 'you' ? `<span class="by you">${dots('you')}You</span>` : `<button class="by ${girl(s.lane)}" ${act('agent', s.lane)}>${dots(girl(s.lane))}<span>${NAME[s.lane]}</span></button>`
  const sub = cap(s.state === 'running' ? s.words || s.progress || '' : stopped(s) ? '' : s.summary ?? ''), bad = s.state === 'failed' && !stopped(s)
  const m = s.meter
  const mine = s.state === 'running' && s.id.startsWith('app-') && s.lane !== 'you' && flow.settings?.threads?.[s.lane]?.running
  return {
    key: `step${s.id}${flow.tab}`,
    field: 'line',
    body: `<div class="top">${who}${gate && stampOf(s) ? stamp(stampOf(s), 'small') : `<span class="when${bad ? ' failed' : ''}">${s.state === 'failed' ? lostWord(s) : ''}</span>`}</div>
    ${head(s.title)}${sub ? `<p class="sub${bad ? ' failed' : ''}">${esc(sub)}</p>` : ''}
    ${m && s.state === 'running' ? `<div class="meter ${girl(s.lane)}"><i><b data-s="transform:scaleX(${m[1] ? Math.min(1, m[0] / m[1]).toFixed(3) : 1})"></b></i><span>${m[1] ? `${m[0]} of ${m[1]}` : m[0]} ${esc(m[2])}</span></div>` : ''}
    ${more ? pages('tab', flow.tab, [['progress', gate ? 'Plan' : 'Progress'], ['brief', 'Brief'], ['result', 'Result']]) : ''}
    ${logs.length || s.state === 'running' || more ? body : ''}`,
    foot: mine ? block('Stop', act('stop', s.lane)) : '',
  }
}
const DOTS = (who: string) => `<p class="live ${who}"><i></i><i></i><i></i></p>`

/** Every step of one AI in this workflow. */
export function agentCard(frame: Frame, lane: Lane): Sheet {
  const mine = [...frame.steps.values()].filter(s => s.lane === lane).sort((a, b) => b.t0 - a.t0)
  return {
    key: `agent${lane}`,
    field: 'line',
    body: `<h2 class="${girl(lane)} named">${NAME[lane]}</h2>
    <div class="list">${mine.map(s => `<button ${act('step', s.id)} class="item ${stopped(s) ? 'done' : s.state}"><b>${esc(cap(s.title))}</b><em>${s.state === 'running' ? esc(cap(s.words ?? 'at work')) : `${s.state === 'failed' ? lostWord(s) : esc(cap(s.summary ?? ''))}`}</em></button>`).join('') || '<p class="none">Nothing in this workflow yet</p>'}</div>`,
  }
}

/** Which of the three the others work for. */
const mainOne = (st: Settings) => row('Main AI', choice('lead', leadOf(st.workflow), LANES3.map(one => [one, NAME[one]] as const), 'Main AI', one => !(ableHere(st, one as Lead)?.includes(one as Lead) ?? true)))

/** No folder yet: the only thing there is to do. */
export function folderCard(st: Settings): Sheet {
  return {
    key: 'folder',
    body: `<h2>Where should we build?</h2>${st.recent.length ? `<div class="list">${st.recent.slice(0, 6).map(one => `<button class="item" ${act('recent', one)}><b>${esc(folderName(one))}</b><em>${esc(one)}</em></button>`).join('')}</div>` : ''}`,
    foot: block('Pick a folder', act('folder'), true),
  }
}

/** A new building: what it should be, and the few things that decide how it is built. */
export function startCard(flow: Flow, st: Settings, now: number): Sheet {
  const ready = readiness(flow, st, now)
  const to = flow.target()
  return {
    key: 'start',
    field: 'big',
    body: '<h2>What should we build?</h2>',
    after: `${mainOne(st)}${row('Workflow', way(nameNow(st) ?? 'Yours', act('page', 'workflows')))}${row('Folder', way(folderName(st.workdir ?? ''), act('page', 'settings')))}
    ${block(flow.sending ? 'Sending' : to !== flow.lead ? `Ask ${NAME[to]}` : 'Build it', act('send'), true, `wide${flow.words.trim() && !flow.sending ? '' : ' rests'}`)}
    <p class="here ${ready.kind}"><i></i><span>${esc(ready.words)}</span></p>`,
  }
}

/** It is sent: what was asked for stays on the paper, with what became of it, until somebody starts. */
export function sentCard(flow: Flow, st: Settings, asked: { text: string; at: number }, now: number): Sheet {
  const ready = sentWords(flow, st, now)
  const text = asked.text.length > 160 ? `${asked.text.slice(0, 158).trimEnd()}…` : asked.text
  return {
    key: `sent${asked.at}`,
    body: `${head(text)}<p class="here ${ready.kind}"><i></i><span>${esc(ready.words)}</span></p>`,
    foot: block('Ask for something else', act('again')),
  }
}

/** It was asked for; nobody has begun yet. */
export function openingCard(flow: Flow): Sheet {
  return { key: `open${flow.info?.id}`, field: 'line', body: `${head(flow.info?.title)}<p class="sub">${flow.paused ? 'Paused' : `${NAME[flow.lead]} starts`}</p>${flow.paused ? '' : DOTS(girl(flow.lead))}` }
}

export { fell, fellBeside, lastWork }

/** The building stands. What ended because its last work failed is over, but not finished: no stamp, only the word. */
export function doneCard(flow: Flow, frame: Frame, floors: readonly { who: string }[]): Sheet {
  const { end } = flow
  const from = flow.info?.t ?? end?.t ?? frame.now
  const count = (who: string) => floors.filter(one => one.who.split('+').includes(who)).length
  const hands = LANES3.map(one => [one, count(girl(one))] as const).filter(([, n]) => n)
  const yours = count('you')
  return {
    key: `done${flow.info?.id}`,
    field: 'line',
    body: `<div class="over">${fell(frame.steps, flow.end) ? '<span class="when failed">Stopped</span>' : stamp('Finished')}${head(flow.info?.title)}</div>
    ${end?.summary ? `<p class="sub">${esc(cap(end.summary))}</p>` : ''}
    <dl class="sums"><div><dt>Time</dt><dd>${span((end?.t ?? frame.now) - from)}</dd></div><div><dt>Floors</dt><dd>${floors.length}</dd></div></dl>
    ${hands.length ? `<div class="hands">${hands.map(([one, n]) => `<button class="${girl(one)}" ${act('agent', one)}><span>${NAME[one]}</span> ${n}</button>`).join('')}${yours ? `<b class="you"><span>You</span> ${yours}</b>` : ''}</div>` : ''}`,
  }
}

export function townCard(town: readonly House[], now: number, shown: string | null): Sheet {
  return {
    key: 'town',
    body: town.length ? `<h2>${town.length === 1 ? 'One building' : `${town.length} buildings`}</h2><div class="list">${town.slice().reverse().map(one => `<button class="item${one.id === shown ? ' on' : ''}" data-plot="${esc(one.id)}"><b>${esc(cap(one.title))}</b><em>${one.done ? day(one.t, now) : 'At work'} · ${one.makers.length === 1 ? 'one floor' : `${one.makers.length} floors`}</em></button>`).join('')}</div>` : '<h2>Nothing is built here yet</h2>',
    foot: town.length ? '' : block('Build something', act('build'), true),
  }
}

// ------------------------------------------------------------ the workflows

export const KIND: Record<StepKind, string> = { ask: 'Ask', plan: 'Plan', merge: 'Merge', decide: 'Decide', build: 'Build', review: 'Review', ship: 'Check & ship' }
/** Who may join or leave a step: the main AI always plans, merges and checks; Gemini can't edit files. */
export const free = (kind: StepKind, lead: Lead): readonly Lane[] => (kind === 'plan' ? LANES3.filter(one => one !== lead) : kind === 'build' ? ['claude', 'codex'] : kind === 'review' ? LANES3 : [])
/** A step just laid, with whoever does that kind of work. */
export const freshStep = (kind: StepKind, lead: Lead): Part => ({
  kind, label: KIND[kind],
  who: kind === 'decide' ? ['you'] : kind === 'build' ? [lead === 'gemini' ? 'codex' : lead] : kind === 'review' ? [lead === 'gemini' ? 'claude' : 'gemini'] : [lead],
  ...(kind === 'decide' ? { gate: 'timed' as const } : {}), ...(kind === 'review' ? { rounds: 1 as const } : {}),
})
export type Bench = {
  /** Which workflow lies on the bench: its name, '·now' the one in use, '·new' what an AI suggests, '·draft' one not in use yet, '·add' none yet. */
  plan: string
  size: Size
  at: number | null
  adding: number | null
  naming: boolean
  drop: boolean
  /** A new one, or a change to one that is not in use: nothing counts until it is used. */
  draft: { name: string; workflow: Workflow; changed?: boolean } | null
}

/** Every workflow there is, as it runs with the main AI of now. */
export const plansOf = (st: Settings, lead: Lead) => [...(st.plans ?? []).map(one => ({ ...one, workflow: withLead(one.workflow, lead) })), ...ready(lead)]
export const planOf = (st: Settings, bench: Pick<Bench, 'plan' | 'draft'>): Workflow | null =>
  bench.plan === '·now' ? (st.workflow ?? null) : bench.plan === '·new' ? (st.suggestion ? withLead(st.suggestion.workflow, leadOf(st.workflow)) : null) : bench.plan === '·draft' ? (bench.draft?.workflow ?? null) : (plansOf(st, leadOf(st.workflow)).find(one => one.name === bench.plan)?.workflow ?? null)
/** The name the steps in use go by, or null for hand-made ones nobody saved. */
export const nameNow = (st: Settings) => (st.workflow ? ([...(st.plans ?? []), ...ready(leadOf(st.workflow))].find(one => sameWorkflow(one.workflow, st.workflow!))?.name ?? null) : null)

/** How a build is shared out, where there is something to share. */
const shared = (part: Part, lead: Lead): { who: string; what: string } | null =>
  part.kind !== 'build' || !part.who.includes('codex') ? null
    : lead !== 'codex' ? { who: 'Codex', what: part.codex === 'all' ? 'every part' : 'one part' }
    : part.who.includes('claude') ? { who: 'Claude', what: part.codex === 'all' ? 'the UI' : 'one part' } : null
const partRow = (part: Part, i: number, bench: Bench, edit: boolean, changed: boolean, total: number, lead: Lead, able: readonly Lead[] | null) => {
  const on = edit && bench.at === i
  const share = shared(part, lead)
  const ends = part.kind === 'ask' || part.kind === 'ship'
  // what was asked is the ground floor, here as in the row of buildings
  const room = part.kind === 'ask' ? 'house/you-0.webp' : roomOf(part.kind, part.who)
  const more = [share ? `${share.who} gets ${share.what}` : '', part.kind === 'review' && (part.rounds ?? 1) > 1 ? 'two rounds' : '', !ends ? (part.gate === 'yes' ? 'needs your yes' : part.gate === 'timed' || (part.kind === 'decide' && !part.gate) ? 'waits 30 s' : '') : ''].filter(Boolean).join(' · ')
  // whoever is not there yet stands on a dashed line, as beside "Main AI"
  const names = part.who.map(one => (one === 'you' || !able || able.includes(one) ? NAME[one] : `<u class="away">${NAME[one]}</u>`)).join(', ')
  // a line breaks between two facts, never inside one
  const facts = [names, ...more.split(' · ').map(esc)].filter(Boolean).map((one, n, all) => `<i>${one}${n < all.length - 1 ? ' ·' : ''}</i>`).join(' ')
  return `<div class="part${on ? ' on' : ''}${changed ? ' new' : ''}${edit && !ends ? ' loose' : ''}" data-part="${i}">${on ? `<div class="line"><button ${act('part', String(i))} aria-label="Close" aria-expanded="true">${small(room)}</button><input data-in="label" maxlength="24" value="${esc(part.label)}" aria-label="Name of the step"><button class="ok" ${act('part', String(i))} aria-label="Done">${ICON.tick}</button></div>${partEdit(part, total, i, lead)}` : `<button class="line" ${edit ? act('part', String(i), ' aria-expanded="false"') : 'disabled'}>${small(room)}<span><b>${esc(part.label)}</b><em>${facts}</em></span></button>`}</div>`
}

function partEdit(part: Part, total: number, i: number, lead: Lead): string {
  const may = free(part.kind, lead)
  const ends = part.kind === 'ask' || part.kind === 'ship'
  const gates = part.kind === 'decide' ? ([['timed', 'waits 30 s'], ['yes', 'needs your yes']] as const) : ([['none', 'goes on'], ['timed', 'waits 30 s'], ['yes', 'needs your yes']] as const)
  const share = shared(part, lead)
  return `<div class="edit">${may.length ? `<div class="who">${LANES3.filter(one => may.includes(one) || part.who.includes(one)).map(one => tick('who', part.who.includes(one), NAME[one], one).replace('class="tick', `${may.includes(one) ? '' : 'disabled '}class="${girl(one)} tick`)).join('')}</div>` : ''}
    ${share ? row(`${share.who} gets`, choice('codex', part.codex ?? 'one', [['one', 'one part'], ['all', lead === 'codex' ? 'the UI' : 'every part']])) : ''}
    ${part.kind === 'review' ? row('Rounds', choice('rounds', String(part.rounds ?? 1), [['1', 'one'], ['2', 'two']])) : ''}
    ${ends ? '' : row('Then it', choice('gate-set', part.gate ?? (part.kind === 'decide' ? 'timed' : 'none'), gates))}
    ${ends ? '' : `<div class="tools"><button ${act('move', '-1')} aria-label="Earlier"${i <= 1 ? ' disabled' : ''}>${ICON.up}</button><button ${act('move', '1')} aria-label="Later"${i >= total - 2 ? ' disabled' : ''}>${ICON.down}</button><button ${act('drop-part')} class="quiet">Remove</button></div>`}</div>`
}
/** The middle of a floor, small. */
const small = (src: string) => `<span class="pic"><img src="${src}" alt="" draggable="false"></span>`
const kinds = (lead: Lead) => `<div class="kinds">${(['plan', 'merge', 'decide', 'build', 'review'] as const).map(kind => `<button ${act('add-kind', kind)}>${small(roomOf(kind, freshStep(kind, lead).who))}${KIND[kind]}</button>`).join('')}</div>`

export function planCard(st: Settings, bench: Bench): Sheet {
  const shown = planOf(st, bench)
  if (!shown || !st.workflow) return { key: 'plan', body: '<p class="none">That workflow is gone</p>' }
  const draft = bench.plan === '·draft'
  const fresh = bench.plan === '·new'
  const now = bench.plan === '·now' || (!fresh && !draft && sameWorkflow(shown, st.workflow))
  const parts = shown.sizes[bench.size]
  const changed = fresh ? changedSteps(st.workflow, shown) : null
  const own = (st.plans ?? []).some(one => one.name === bench.plan)
  const name = fresh ? 'Suggested' : draft ? bench.draft!.name : bench.plan === '·now' ? (nameNow(st) ?? 'Yours') : bench.plan
  const full = parts.length >= 9
  // everything but a suggestion can be changed; what is not in use becomes a draft first
  const edit = !fresh
  const rows = parts.map((part, i) => partRow(part, i, bench, edit, changed?.[bench.size].includes(i) ?? false, parts.length, leadOf(shown), ableHere(st, leadOf(shown))) + (edit && !full && i < parts.length - 1
    ? bench.adding === i ? kinds(leadOf(shown)) : i === parts.length - 2 ? `<button class="addone" ${act('add', String(i))}>${ICON.plus}<span>Add a step</span></button>` : `<button class="add" ${act('add', String(i))} aria-label="Add a step here">${ICON.plus}</button>` : '')).join('')
  const from = changed ? (['small', 'medium', 'large'] as const).filter(size => changed[size].length || shown.sizes[size].length !== st.workflow!.sizes[size].length) : []
  const word = now ? 'In use' : fresh ? `${NAME[st.suggestion!.who]} suggests` : draft ? 'Not in use yet' : own ? 'Yours' : 'Ready-made'
  return {
    key: `plan${bench.plan}${bench.size}`,
    ...(now ? { field: 'line' as const } : {}),
    body: `<div class="top"><span class="by ${fresh ? girl(st.suggestion!.who) : now ? 'used' : ''}">${word}</span>${own && !now ? `<button class="quiet" ${act('plan-drop', bench.plan)}>${bench.drop ? 'Delete it?' : 'Delete'}</button>` : now && !nameNow(st) && !bench.naming ? `<button class="quiet plain" ${act('plan-name')}>Save it</button>` : ''}</div>
    <h2>${esc(name)}</h2>${fresh && st.suggestion!.why ? `<p class="sub">${esc(st.suggestion!.why)}</p>` : ''}
    ${bench.naming ? `<div class="naming"><input data-in="plan-name" maxlength="28" placeholder="Name" aria-label="Name of the workflow">${block('Save', act('plan-save'), true)}</div>` : ''}
    ${pages('size', bench.size, (['small', 'medium', 'large'] as const).map(size => [size, cap(size)] as const), 'Size of the task', undefined, size => (from.includes(size as Size) ? 'new' : ''))}
    <div class="parts${edit ? ' can' : ''}">${rows}</div>`,
    foot: fresh ? `${block('Take it', act('take', String(st.suggestion!.t)), true)}${block('Leave it', act('leave', String(st.suggestion!.t)))}` : draft ? `${block('Use it', act('draft-use'), true)}${block('Throw away', act('draft-drop'))}` : now ? '' : block('Use it', act('plan-use', bench.plan), true),
  }
}

/** One that is not there yet: said in words, or laid by hand. */
export function newCard(st: Settings, shaper: Lead): Sheet {
  if (st.shaping) return {
    key: 'shaping',
    body: `<div class="top"><span class="by ${girl(st.shaping.who)}">${dots(girl(st.shaping.who))}${NAME[st.shaping.who]}</span><span class="when"></span></div><h2>Drawing up your workflow</h2>${DOTS(girl(st.shaping.who))}`,
    foot: block('Stop', act('shape-stop')),
  }
  return {
    key: 'add',
    field: 'big',
    body: '<h2>How should your work go?</h2>',
    after: `${row('Ask', choice('shaper', shaper, LANES3.map(one => [one, NAME[one]] as const), 'Who draws it up'))}${block('Draw it up', act('send'), true, 'wide')}<hr>${block('Lay the steps yourself', act('by-hand'), false, 'wide')}`,
  }
}

// ---------------------------------------------------------------- the three

export type Who = 'claude' | 'gpt' | 'gemini'
const GIRLS3: readonly Who[] = ['claude', 'gpt', 'gemini']
const big = (used: number | null | undefined) => (typeof used === 'number' ? `<b class="${used >= 85 ? 'high' : ''}">${Math.round(used)}<small>%</small></b>` : '<b class="no">–</b>')

/** What one of them has used: three numbers, and until when. */
export function usageRows(usage: Usage | null, now: number, who: Who): string {
  if (!usage) return '<p class="none">Usage not known yet</p>'
  const c = usage.context
  const cell = (word: string, used: number | null | undefined, note: string) => `<div>${big(used)}<label>${word}</label><i${(used ?? 0) >= 85 ? ' class="high"' : ''}><u data-s="transform:scaleX(${Math.min(1, Math.max(0, used ?? 0) / 100).toFixed(3)})"></u></i><em>${esc(note)}</em></div>`
  const until = (one: { resets?: number | null } | null | undefined) => (one?.resets && one.resets > now ? `until ${resetText(one.resets, now)}` : '')
  return `<div class="uses ${who}">${cell('5 hours', usage.five?.used, usage.five ? until(usage.five) : '')}${cell('Week', usage.week?.used, usage.week ? until(usage.week) : '')}${cell('Context', c?.percent, c?.tokens ? `${tokensText(c.tokens)}${c.window ? ` of ${tokensText(c.window)}` : ''}` : '')}</div>`
}

const sizer = (key: string, value: number, word: string) => row(word, `<div class="sizer"><button ${act('size-by', `${key}:-1`)} aria-label="Smaller">−</button><input type="range" data-range="${key}" min="72" max="480" step="2" value="${value}" aria-label="${word}"><button ${act('size-by', `${key}:1`)} aria-label="Larger">+</button></div>`)
export function whoCard(st: Settings, who: Who, now: number): Sheet {
  const p = st.desk === false ? undefined : st.pets?.prefs
  const words = (value: string | null) => cap(value ?? 'default')
  const lead = leadOf(st.workflow)
  const alone = Boolean(st.able?.includes('claude'))
  const efforts = (key: Lead) => row('Effort', pick(`effort-${key}`, st.efforts[key] ?? '', [['', 'Default'], ...st.effortChoices[key].map(one => [one, words(one)] as const)], 'Effort'))
  const setup = who === 'gpt' ? row('Model', pick('model', st.codexModel, st.models.map(one => [one, st.modelNames?.[one] ?? one] as const), 'Model')) + efforts('codex') + row('Files', choice('mode', st.mode, [['read-only', 'Reads'], ['workspace-write', 'May edit']], 'Files')) + row('Account', way(accountWords(st, true), act('account')))
    : who === 'gemini' ? efforts('gemini') : alone ? efforts('claude') : ''
  return {
    key: `who${who}`,
    body: `<div class="top"><button class="back" ${act('who-all')}>${ICON.back}<span>Team</span></button></div><h2 class="${who} named">${who === 'gpt' ? 'GPT <i>Codex</i>' : cap(who)}</h2>
    ${usageRows(st.pets?.usage[who] ?? null, now, who)}
    ${setup ? `<hr>${setup}` : ''}
    ${p ? `<hr>${tick('out', p.on && p.out.includes(who), 'On the desktop', who)}${sizer(who, p.size[who], 'Size')}` : ''}`,
    foot: who === 'claude' && (lead === 'claude' || !alone) ? '' : block(`Ask ${who === 'gpt' ? 'Codex' : cap(who)}`, act('ask', who === 'gpt' ? 'codex' : who), true),
  }
}
export function allCard(st: Settings, unfolded: boolean): Sheet {
  const p = st.desk === false ? undefined : st.pets?.prefs
  const u = st.pets?.usage
  return {
    key: 'team',
    body: `<h2>Team</h2>
    ${u ? `<div class="table"><label>Used</label><label>5 hours</label><label>Week</label><label>Context</label>${GIRLS3.map(who => `<button class="${who}" ${act('who-one', who)}>${who === 'gpt' ? 'GPT <i>Codex</i>' : cap(who)}</button><span>${big(u[who]?.five?.used)}</span><span>${big(u[who]?.week?.used)}</span><span>${big(u[who]?.context?.percent)}</span>`).join('')}</div>` : ''}
    ${mainOne(st)}
    ${p ? `<hr><div class="folds">${tick('pet', p.on, 'On the desktop', 'on')}<button class="more${unfolded ? ' on' : ''}" ${act('fold')} aria-expanded="${unfolded}"><span>${unfolded ? 'Less' : 'More'}</span></button></div>
    ${unfolded ? `<div class="fold">${sizer('team', p.size.team, 'Size')}
    <div class="ticks">${tick('pet', p.together, 'Build together', 'together')}${tick('pet', p.link, 'Follow the real work', 'link')}${tick('pet', p.quiet, 'Quiet', 'quiet')}${tick('pet', p.through, 'Clicks go through', 'through')}${WATCHED ? tick('pet', p.shy, 'Hide in full screen', 'shy') : ''}${tick('pet', p.stay, 'Stay where I drop them', 'stay')}</div>
    ${WATCHED ? row('Keyboard and mouse', pick('keys', p.keys ?? '', [['', 'Nobody'], ['claude', 'Claude'], ['gpt', 'GPT'], ['gemini', 'Gemini']], 'Keyboard and mouse')) : ''}${row('Break reminder', pick('rest', String(p.rest), [['0', 'Off'], ['25', '25 min'], ['50', '50 min'], ['90', '90 min']], 'Break reminder'))}</div>` : ''}` : st.deskNote ? '<hr>' : ''}${st.deskNote ? `<p class="none">${esc(st.deskNote)}</p>` : ''}`,
  }
}

export function settingsCard(st: Settings): Sheet {
  const recent = [...new Set([...(st.workdir ? [st.workdir] : []), ...st.recent])].slice(0, 5)
  return {
    key: 'settings',
    body: `<h2>Settings</h2>
    ${row('Look', choice('look', st.theme, [['house', 'Building'], ['drawn', 'Drawn'], ['cli', 'Terminal']], 'Look'))}
    ${row('Pane in Claude', choice('pane', st.pane, [['white', 'Day'], ['dark', 'Night']], 'Pane in Claude'))}
    ${st.desk === false ? `<p class="none">${esc(st.deskNote ?? '')}</p>` : `${row('Companion bar', choice('companion', st.companion, [['always', 'Always'], ['auto', 'At work'], ['off', 'Off']], 'Companion bar'))}
    ${tick('pin', st.pinned, 'Stay on top')}`}<hr>
    <div class="folders"><h3>Folder</h3>${way(recent.length ? 'Another' : 'Pick a folder', act('folder'))}</div>
    ${recent.length ? choice('recent', st.workdir ?? '', recent.map(one => [one, folderName(one)] as const), 'Folder').replace('class="ring', 'class="ring under') : ''}
    ${st.bashError ? `<p class="none">${esc(st.bashError)}</p>` : ''}
    <p class="credit">Characters: <a href="https://github.com/lokicorvus/crosspet" target="_blank" rel="noreferrer">CrossPet</a>, GPT designed by ZipZipPipe, <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></p>`,
  }
}
export { gateLeft, span, stampOf }
