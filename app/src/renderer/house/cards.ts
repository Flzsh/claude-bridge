// What the paper card says: a step, a review, an agent's work, a workflow, one of the three, the settings.
// Every function gives HTML; what a click means is in data-do (view.ts).
import type { Size } from '../../../../core/console'
import type { Lane, Step } from '../../../../core/flow'
import { changedSteps, READY, sameWorkflow } from '../../../../core/plans'
import { resetText, tokensText, type Usage } from '../../../../core/usage'
import type { Step as Part, StepKind, Workflow } from '../../../../core/workflow'
import { accountWords, gateLeft, gateOptions, type Flow, type Frame, type Settings } from '../flow/controller'
import { cap, day, dots, esc, girl, ICON, LANES3, NAME, picture, span, together } from './bits'

const act = (what: string, value = '', more = '') => `data-do="${what}"${value === '' ? '' : ` data-v="${esc(value)}"`}${more}`
const seg = (what: string, value: string, options: readonly (readonly [string, string])[]) => `<div class="seg">${options.map(([key, word]) => `<button ${act(what, key)} class="${key === value ? 'on' : ''}" aria-pressed="${key === value}">${esc(word)}</button>`).join('')}</div>`
const flag = (what: string, on: boolean, word: string, value = '') => `<button ${act(what, value)} class="flag${on ? ' on' : ''}" role="switch" aria-checked="${on}"><span>${esc(word)}</span><i></i></button>`
const row = (label: string, body: string) => `<div class="row"><label>${esc(label)}</label>${body}</div>`
const pick = (what: string, value: string, options: readonly (readonly [string, string])[]) => `<select data-pick="${what}">${options.map(([key, word]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(word)}</option>`).join('')}</select>`

// ---------------------------------------------------------------- the work

/** The workflow's steps as a row of dots, the one at work named. */
export function pathCard(flow: Flow, frame: Frame): string {
  const size = (flow.info?.size ?? 'large') as Size
  const parts = flow.settings?.workflow?.sizes[size] ?? []
  if (!flow.info || !parts.length) return ''
  const over = flow.info.state === 'done'
  const at = over ? parts.length : Math.max(0, Math.min(parts.length - 1, frame.phase))
  return `<div class="path">${parts.map((part, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''} ${together(part.who).split('+')[0]}" title="${esc(part.label)}"></i>`).join('')}<span>${over ? 'Finished' : esc(parts[at]!.label)}</span></div>`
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
  if (e.mark === '?') {
    const [letter = '', q = ''] = e.text.split('|')
    return `<p class="open"><b>${esc(letter)}</b><span>${esc(q)}</span></p>`
  }
  return `<p class="came">${text}</p>`
}

export function stepCard(flow: Flow, frame: Frame, s: Step, mates: Step[]): string {
  const t = frame.now
  const gate = s.kind === 'gate'
  const open = gate && s.state === 'waiting'
  const logs = s.logs.filter(e => e.t <= t)
  const run = flow.tab === 'progress' ? null : flow.runDetail(s.run)
  let point = 0
  const body = flow.tab === 'progress'
    ? `<div class="log">${logs.map(e => line(s, e, e.mark === '#' ? ++point : 0)).join('')}${s.state === 'running' ? `<p class="live ${girl(s.lane)}"><i></i><i></i><i></i></p>` : ''}</div>`
    : `<div class="said">${esc(flow.tab === 'brief'
        ? run?.brief || logs.filter(e => e.mark === '>').map(e => e.text).join('\n\n') || (s.run ? 'Loading' : 'No brief')
        : run?.reply || s.summary || (s.run ? 'Loading' : s.state === 'running' ? 'Not done yet' : 'No result'))}</div>`
  const who = mates.length > 1
    ? `<div class="mates">${mates.map(one => `<button ${act('step', one.id)} class="${girl(one.lane)}${one.id === s.id ? ' on' : ''}">${NAME[one.lane]}</button>`).join('')}</div>`
    : `<button class="by ${girl(s.lane)}" ${act('agent', s.lane)}>${dots(girl(s.lane))}${gate ? 'Your turn' : NAME[s.lane]}</button>`
  const sub = cap(s.state === 'running' ? s.words || s.progress || '' : s.summary ?? '')
  const m = s.meter
  const app = flow.settings?.threads
  const mine = s.state === 'running' && s.id.startsWith('app-') && (s.lane === 'codex' || s.lane === 'gemini') && app?.[s.lane]?.running
  return `<div class="top">${who}<span class="when">${s.state === 'failed' ? 'failed' : ''}</span></div>
    <h2>${esc(cap(s.title))}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
    ${m ? `<div class="meter ${girl(s.lane)}"><i><b data-s="width:${m[1] ? Math.round(Math.min(1, m[0] / m[1]) * 100) : 100}%"></b></i><span>${m[1] ? `${m[0]} of ${m[1]}` : m[0]} ${esc(m[2])}</span></div>` : ''}
    ${open ? gateBar(flow, s, t) : ''}
    ${seg('tab', flow.tab, [['progress', gate ? 'Plan' : 'Progress'], ['brief', 'Brief'], ['result', 'Result']])}
    ${body}
    ${mine ? `<div class="foot"><button class="btn" ${act('stop', s.lane)}>Stop</button></div>` : ''}`
}

const ANSWER: Record<string, string> = { approve: 'Approve', yes: 'Yes', 'not now': 'Not now', pause: 'Pause', resume: 'Resume', steer: 'Change', decline: 'Decline' }
function gateBar(flow: Flow, gate: Step, t: number): string {
  const left = gateLeft(gate, t)
  return `<div class="gate"><div class="answers">${gateOptions(gate, flow.paused).map((one, i) => `<button ${act('gate', one.answer)} class="btn${i === 0 ? ' yes' : ''}${flow.choice === i ? ' at' : ''}">${ANSWER[one.word] ?? cap(one.word)}</button>`).join('')}</div>${left !== null && typeof gate.wait === 'number' && !flow.paused ? '<div class="fuse"><i></i><span></span></div>' : ''}</div>`
}

export function agentCard(frame: Frame, lane: Lane): string {
  const mine = [...frame.steps.values()].filter(s => s.lane === lane).sort((a, b) => b.t0 - a.t0)
  return `<div class="top"><span class="by ${girl(lane)}">${dots(girl(lane))}${NAME[lane]}</span></div>
    <div class="list">${mine.map(s => `<button ${act('step', s.id)} class="item ${s.state}"><b>${esc(cap(s.title))}</b><em>${s.state === 'running' ? esc(cap(s.words ?? 'at work')) : `${s.state === 'failed' ? 'Failed' : esc(cap(s.summary ?? ''))}`}</em></button>`).join('') || '<p class="none">Nothing in this workflow yet</p>'}</div>`
}

export function emptyCard(st: Settings | null): string {
  if (!st?.workdir) return `<h2>Pick a folder to start in</h2><div class="foot"><button class="btn yes" ${act('folder')}>Pick a folder</button></div>`
  return `<h2>What should we build?</h2><div class="list">${(['small', 'medium', 'large'] as const).map(size => {
    const parts = st.workflow?.sizes[size] ?? []
    return `<button class="item size" ${act('size-open', size)}><b>${cap(size)}</b><span class="strip">${parts.map(part => `<img src="${picture(together(part.who), 0)}" alt="${esc(part.label)}" draggable="false">`).join('')}</span></button>`
  }).join('')}</div>
  <p class="here ${st.claudeHere ? 'yes' : ''}">${st.claudeHere ? 'Claude Code is open in this folder' : 'Open Claude Code in this folder first'}</p>`
}

// ------------------------------------------------------------ the workflows

export const KIND: Record<StepKind, string> = { ask: 'Ask', plan: 'Plan', merge: 'Merge', decide: 'Decide', build: 'Build', review: 'Review', ship: 'Check & ship' }
export const FREE: Record<StepKind, readonly Lane[]> = { ask: [], decide: [], ship: [], merge: [], plan: ['gemini', 'codex'], build: ['claude', 'codex'], review: ['claude', 'codex', 'gemini'] }
export type Bench = { plan: string; size: Size; at: number | null; adding: number | null; naming: boolean; drop: boolean }

export const planOf = (st: Settings, name: string): Workflow | null =>
  name === '·now' ? (st.workflow ?? null) : name === '·new' ? (st.suggestion?.workflow ?? null) : ([...READY, ...(st.plans ?? [])].find(one => one.name === name)?.workflow ?? null)
/** The name the steps in use go by, or null for hand-made ones nobody saved. */
export const nameNow = (st: Settings) => (st.workflow ? ([...(st.plans ?? []), ...READY].find(one => sameWorkflow(one.workflow, st.workflow!))?.name ?? null) : null)

const partRow = (part: Part, i: number, bench: Bench, edit: boolean, changed: boolean, total: number) => {
  const who = together(part.who)
  const on = edit && bench.at === i
  const more = [part.kind === 'build' && part.who.includes('codex') ? (part.codex === 'all' ? 'every block' : 'one block') : '', part.kind === 'review' && (part.rounds ?? 1) > 1 ? 'two rounds' : '', part.kind !== 'ask' && part.kind !== 'ship' ? (part.gate === 'yes' ? 'needs your yes' : part.gate === 'timed' || (part.kind === 'decide' && !part.gate) ? 'waits 30 s' : '') : ''].filter(Boolean).join(' · ')
  const names = part.who.map(one => NAME[one]).join(', ')
  return `<div class="part${on ? ' on' : ''}${changed ? ' new' : ''}"><button class="line" ${edit ? act('part', String(i)) : 'disabled'}><img src="${picture(who, i)}" alt="" draggable="false"><span><b>${esc(part.label)}</b><em>${esc([names, more].filter(Boolean).join(' · '))}</em></span></button>${on ? partEdit(part, i, total) : ''}</div>`
}

function partEdit(part: Part, i: number, total: number): string {
  const ends = part.kind === 'ask' || part.kind === 'ship'
  const gates = part.kind === 'decide' ? ([['timed', 'Waits 30 s'], ['yes', 'Needs my yes']] as const) : ([['none', 'Goes on'], ['timed', 'Waits 30 s'], ['yes', 'Needs my yes']] as const)
  return `<div class="edit"><input data-in="label" maxlength="24" value="${esc(part.label)}" aria-label="Name of the step">
    ${FREE[part.kind].length ? `<div class="who">${LANES3.map(one => {
      const free = FREE[part.kind].includes(one)
      const has = part.who.includes(one)
      return free || has ? `<button ${act('who', one)} class="${girl(one)}${has ? ' on' : ''}"${free ? '' : ' disabled'} aria-pressed="${has}">${NAME[one]}</button>` : ''
    }).join('')}</div>` : ''}
    ${part.kind === 'build' && part.who.includes('codex') ? seg('codex', part.codex ?? 'one', [['one', 'One block'], ['all', 'Every block']]) : ''}
    ${part.kind === 'review' ? seg('rounds', String(part.rounds ?? 1), [['1', 'One round'], ['2', 'Two rounds']]) : ''}
    ${ends ? '' : seg('gate-set', part.gate ?? (part.kind === 'decide' ? 'timed' : 'none'), gates)}
    ${ends ? '' : `<div class="tools"><button ${act('move', '-1')} aria-label="Earlier"${i <= 1 ? ' disabled' : ''}>${ICON.up}</button><button ${act('move', '1')} aria-label="Later"${i >= total - 2 ? ' disabled' : ''}>${ICON.down}</button><button ${act('drop-part')} class="bad">Remove</button></div>`}</div>`
}

export function planCard(st: Settings, bench: Bench): string {
  const shown = planOf(st, bench.plan)
  if (!shown || !st.workflow) return '<p class="none">That workflow is gone</p>'
  const now = bench.plan === '·now' || (bench.plan !== '·new' && sameWorkflow(shown, st.workflow))
  const fresh = bench.plan === '·new'
  const parts = shown.sizes[bench.size]
  const changed = fresh ? changedSteps(st.workflow, shown) : null
  const own = (st.plans ?? []).some(one => one.name === bench.plan)
  const name = fresh ? 'Suggested' : bench.plan === '·now' ? (nameNow(st) ?? 'Yours') : bench.plan
  const rows = parts.map((part, i) => partRow(part, i, bench, now, changed?.[bench.size].includes(i) ?? false, parts.length) + (now && i < parts.length - 1 && parts.length < 9
    ? bench.adding === i ? `<div class="kinds">${(['plan', 'merge', 'decide', 'build', 'review'] as const).map(kind => `<button ${act('add-kind', kind)}>${KIND[kind]}</button>`).join('')}</div>` : `<button class="add" ${act('add', String(i))} aria-label="Add a step here">${ICON.plus}</button>` : '')).join('')
  const from = changed ? (['small', 'medium', 'large'] as const).filter(size => changed[size].length || shown.sizes[size].length !== st.workflow!.sizes[size].length) : []
  return `<div class="top"><span class="by">${now ? 'In use' : fresh ? `${dots(girl(st.suggestion!.who))}${NAME[st.suggestion!.who]}` : own ? 'Yours' : 'Ready-made'}</span>${own && !fresh ? `<button class="quiet" ${act('plan-drop', bench.plan)}>${bench.drop ? 'Delete it?' : 'Delete'}</button>` : ''}</div>
    <h2>${esc(name)}</h2>${fresh && st.suggestion!.why ? `<p class="sub">${esc(st.suggestion!.why)}</p>` : ''}
    ${seg('size', bench.size, (['small', 'medium', 'large'] as const).map(size => [size, cap(size) + (from.includes(size) ? ' •' : '')] as const))}
    <div class="parts${now ? ' can' : ''}">${rows}</div>
    <div class="foot">${fresh
      ? `<button class="btn yes" ${act('take', String(st.suggestion!.t))}>Take it</button><button class="btn" ${act('leave', String(st.suggestion!.t))}>Leave it</button>`
      : now
        ? bench.naming ? `<input data-in="plan-name" maxlength="28" placeholder="Name" aria-label="Name of the workflow"><button class="btn yes" ${act('plan-save')}>Save</button>` : nameNow(st) ? '' : `<button class="btn yes" ${act('plan-name')}>Save it</button>`
        : `<button class="btn yes" ${act('plan-use', bench.plan)}>Use it</button>`}</div>`
}

// ---------------------------------------------------------------- the three

const level = (word: string, used: number, note: string, who: string) => `<div class="use ${who}${used >= 85 ? ' high' : ''}"><label>${word}</label><i><b data-s="width:${used > 0 ? Math.max(3, Math.round(used)) : 0}%"></b></i><span>${Math.round(used)}%${note ? ` · ${esc(note)}` : ''}</span></div>`
export function usageRows(usage: Usage | null, who: string, now: number): string {
  if (!usage) return '<p class="none">No reading yet</p>'
  const c = usage.context
  const count = c?.tokens ? `${tokensText(c.tokens)}${c.window ? ` of ${tokensText(c.window)}` : ''}` : ''
  return [usage.five ? level('5 hours', usage.five.used, resetText(usage.five.resets, now), who) : '', usage.week ? level('Week', usage.week.used, resetText(usage.week.resets, now), who) : '', c ? (c.percent !== null ? level('Context', c.percent, count, who) : `<div class="use"><label>Context</label><i class="no"></i><span>${count}</span></div>`) : ''].join('') || '<p class="none">No reading yet</p>'
}

const sizer = (key: string, value: number, word: string) => row(word, `<div class="sizer"><button ${act('size-by', `${key}:-1`)} aria-label="Smaller">−</button><input type="range" data-range="${key}" min="72" max="480" step="2" value="${value}" aria-label="${word}"><button ${act('size-by', `${key}:1`)} aria-label="Larger">+</button></div>`)
export type Who = 'claude' | 'gpt' | 'gemini'
export function whoCard(st: Settings, who: Who, now: number): string {
  const p = st.pets?.prefs
  const words = (value: string | null) => cap(value ?? 'default')
  const efforts = (key: 'codex' | 'gemini') => row('Effort', pick(`effort-${key}`, st.efforts[key] ?? '', [['', 'Default'], ...st.effortChoices[key].map(one => [one, words(one)] as const)]))
  return `<div class="top"><span class="by ${who}">${dots(who)}${who === 'gpt' ? 'GPT · Codex' : cap(who)}</span></div>
    <div class="uses">${usageRows(st.pets?.usage[who] ?? null, who, now)}</div>
    ${who === 'gpt' ? row('Model', pick('model', st.codexModel, st.models.map(one => [one, st.modelNames?.[one] ?? one] as const))) + efforts('codex') + row('Edits', seg('mode', st.mode, [['read-only', 'Read only'], ['workspace-write', 'May edit']])) + row('Account', `<button class="btn thin" ${act('account')}>${esc(accountWords(st, true))}</button>`) : ''}
    ${who === 'gemini' ? efforts('gemini') : ''}
    ${p ? `<hr>${flag('out', p.on && p.out.includes(who), 'On the desktop', who)}${sizer(who, p.size[who], 'Size')}` : ''}
    ${who === 'claude' ? '' : `<div class="foot"><button class="btn" ${act('ask', who === 'gpt' ? 'codex' : 'gemini')}>Ask ${who === 'gpt' ? 'Codex' : 'Gemini'}</button></div>`}`
}
export function allCard(st: Settings): string {
  const p = st.pets?.prefs
  if (!p) return '<p class="none">The three are not here</p>'
  return `<h2>All three</h2>${flag('pet', p.on, 'On the desktop', 'on')}${sizer('team', p.size.team, 'Size together')}${flag('pet', p.together, 'Work on one floor', 'together')}${flag('pet', p.link, 'Follow the real work', 'link')}<hr>
    ${flag('pet', p.quiet, 'Quiet', 'quiet')}${flag('pet', p.through, 'Clicks go through', 'through')}${flag('pet', p.shy, 'Hide in full screen', 'shy')}${flag('pet', p.stay, 'Stay where dropped', 'stay')}<hr>
    ${row('Press my keys', pick('keys', p.keys ?? '', [['', 'Nobody'], ['claude', 'Claude'], ['gpt', 'GPT'], ['gemini', 'Gemini']]))}${row('Break after', pick('rest', String(p.rest), [['0', 'Never'], ['25', '25 min'], ['50', '50 min'], ['90', '90 min']]))}`
}

export function settingsCard(st: Settings): string {
  const folder = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path
  return `<h2>Settings</h2>
    ${row('Folder', `<button class="btn thin" ${act('folder')} title="${esc(st.workdir ?? '')}">${esc(st.workdir ? folder(st.workdir) : 'Pick a folder')}</button>`)}
    ${st.recent.filter(one => one !== st.workdir).slice(0, 4).map(one => `<button class="recent" ${act('recent', one)} title="${esc(one)}">${esc(folder(one))}</button>`).join('')}<hr>
    ${row('Look', seg('look', st.theme, [['house', 'Building'], ['drawn', 'Drawn'], ['cli', 'Terminal']]))}
    ${row('Side panel', seg('pane', st.pane, [['dark', 'Dark'], ['white', 'White']]))}
    ${row('Companion bar', seg('companion', st.companion, [['always', 'Always'], ['auto', 'At work'], ['off', 'Off']]))}
    ${flag('pin', st.pinned, 'Stay on top')}
    ${st.bashError ? `<p class="none">${esc(st.bashError)}</p>` : ''}
    <p class="credit">Characters: <a href="https://github.com/lokicorvus/crosspet" target="_blank" rel="noreferrer">CrossPet</a>, GPT designed by ZipZipPipe · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></p>`
}
export const townNote = (t: number, now: number, done: boolean) => (done ? day(t, now) : 'open')
export { span }
