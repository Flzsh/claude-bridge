import type { Lane, Size, Stage } from './console'

export type StepKind = 'ask' | 'plan' | 'merge' | 'decide' | 'build' | 'review' | 'ship'
export type Step = {
  kind: StepKind
  label: string
  who: Lane[]
  codex?: 'one' | 'all'
  rounds?: 1 | 2
  gate?: 'none' | 'timed' | 'yes'
}
/** The AI that sizes, plans, merges and checks: the main one. */
export type Lead = 'claude' | 'codex' | 'gemini'
export const LEADS: readonly Lead[] = ['claude', 'codex', 'gemini']
/** Without `lead`, Claude is the main one. */
export type Workflow = { v: 1; lead?: Lead; sizes: Record<Size, Step[]> }
export const leadOf = (workflow: Pick<Workflow, 'lead'> | null | undefined): Lead => workflow?.lead ?? 'claude'

export const DEFAULT_WORKFLOW: Workflow = {
  v: 1,
  sizes: {
    small: [
      { kind: 'ask', label: 'Ask', who: ['you'] },
      { kind: 'build', label: 'Do', who: ['claude'] },
      { kind: 'ship', label: 'Check', who: ['claude', 'you'] },
    ],
    medium: [
      { kind: 'ask', label: 'Ask', who: ['you'] },
      { kind: 'plan', label: 'Plan', who: ['claude'] },
      { kind: 'build', label: 'Build', who: ['claude', 'codex'], codex: 'one' },
      { kind: 'review', label: 'Review', who: ['codex', 'gemini'], rounds: 1 },
      { kind: 'ship', label: 'Check & ship', who: ['claude', 'you'] },
    ],
    large: [
      { kind: 'ask', label: 'Ask', who: ['you'] },
      { kind: 'plan', label: 'Two plans', who: ['claude', 'gemini'] },
      { kind: 'merge', label: 'Merge', who: ['claude'] },
      { kind: 'decide', label: 'Decide', who: ['you'], gate: 'timed' },
      { kind: 'build', label: 'Build', who: ['claude', 'codex'], codex: 'all' },
      { kind: 'review', label: 'Review', who: ['gemini', 'codex'], rounds: 2 },
      { kind: 'ship', label: 'Check & ship', who: ['claude', 'you'] },
    ],
  },
}

const LANES: readonly Lane[] = ['you', 'claude', 'gemini', 'codex']
const LABELS: Record<StepKind, string> = {
  ask: 'Ask', plan: 'Plan', merge: 'Merge', decide: 'Decide', build: 'Build', review: 'Review', ship: 'Check & ship',
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

/** Who does a step once `a` and `b` change places. Gemini can't edit files, so a build stays with those who can. */
function exchange(step: Step, a: Lane, b: Lane): Step {
  if (step.kind === 'build' && (a === 'gemini' || b === 'gemini')) return { ...step, who: [...step.who] }
  const who = step.who.map(one => (one === a ? b : one === b ? a : one))
  const { codex, ...rest } = step
  // how much Codex builds is said only where Codex builds
  return { ...rest, who, ...(step.kind === 'build' && who.includes('codex') ? { codex: codex ?? (who.length === 1 ? 'all' : 'one') } : {}) }
}

/** The same workflow with another AI as the main one: it takes the main one's steps, and that one its. */
export function withLead(workflow: Workflow, lead: Lead): Workflow {
  const was = leadOf(workflow)
  if (was === lead) return workflow
  const change = (step: Step): Step => {
    // always by way of Claude, so it ends the same whichever way it went
    const plain = was === 'claude' ? step : exchange(step, was, 'claude')
    return lead === 'claude' ? plain : exchange(plain, 'claude', lead)
  }
  const { small, medium, large } = workflow.sizes
  return { v: 1, ...(lead === 'claude' ? {} : { lead }), sizes: { small: small.map(change), medium: medium.map(change), large: large.map(change) } }
}

function normalizeStep(value: unknown, defaults: Step[], lead: Lead): Step | undefined {
  const raw = record(value)
  const kind = raw?.kind as StepKind
  if (!raw || typeof kind !== 'string' || !Object.hasOwn(LABELS, kind)) return
  const cleanLabel = typeof raw.label === 'string' ? raw.label.replace(/[\r\n\u2028\u2029]+/g, ' ').trim() : ''
  const label = Array.from(cleanLabel).slice(0, 24).join('').trimEnd() ||
    defaults.find(step => step.kind === kind)?.label || LABELS[kind]
  const rawWho = Array.isArray(raw.who) ? raw.who : []
  let who = [...new Set(rawWho.filter((lane): lane is Lane => LANES.includes(lane)))]
  const step: Step = { kind, label, who }
  if (raw.gate === 'timed' || raw.gate === 'yes' || raw.gate === 'none') step.gate = raw.gate

  switch (kind) {
    case 'ask':
    case 'decide':
      who = ['you']
      if (kind === 'decide' && step.gate !== 'yes') step.gate = 'timed'
      break
    case 'ship':
      who = [lead, 'you']
      break
    case 'plan':
    case 'merge':
      if (!who.includes(lead)) who.push(lead)
      break
    case 'build':
      who = who.filter(lane => lane === 'claude' || lane === 'codex')
      if (!who.length) who = [lead === 'gemini' ? 'codex' : lead]
      if (who.includes('codex')) step.codex = raw.codex === 'all' || (raw.codex !== 'one' && who.length === 1 && lead !== 'claude') ? 'all' : 'one'
      break
    case 'review':
      who = who.filter(lane => lane !== 'you')
      step.rounds = raw.rounds === 2 ? 2 : 1
      break
  }
  step.who = who.length ? who : [lead]
  return step
}

function normalizeSize(sizes: Record<string, unknown> | undefined, size: Size, lead: Lead): Step[] {
  const defaults = withLead(DEFAULT_WORKFLOW, lead).sizes[size].map(step => ({ ...step, who: [...step.who] }))
  try {
    const raw = sizes?.[size]
    if (!Array.isArray(raw)) return defaults
    const steps = raw.map(value => normalizeStep(value, defaults, lead)).filter((step): step is Step => step !== undefined)
    if (!steps.length) return defaults
    const first = steps.findIndex(step => step.kind === 'ask')
    const last = steps.findLastIndex(step => step.kind === 'ship')
    const work = steps.filter((step, i) => i !== first && i !== last && step.kind !== 'ask' && step.kind !== 'ship')
    return [steps[first] ?? defaults[0]!, ...work.slice(0, 7), steps[last] ?? defaults.at(-1)!]
  } catch {
    return defaults
  }
}

export function normalizeWorkflow(value: unknown): Workflow {
  let sizes: Record<string, unknown> | undefined
  let lead: Lead = 'claude'
  try {
    const raw = record(value)
    if (raw?.v === 1) {
      sizes = record(raw.sizes)
      if (LEADS.includes(raw.lead as Lead)) lead = raw.lead as Lead
    }
  } catch {
    // Unreadable settings use the defaults.
  }
  return {
    v: 1,
    ...(lead === 'claude' ? {} : { lead }),
    sizes: {
      small: normalizeSize(sizes, 'small', lead),
      medium: normalizeSize(sizes, 'medium', lead),
      large: normalizeSize(sizes, 'large', lead),
    },
  }
}

export function parseWorkflow(text: string | null): Workflow {
  try {
    return normalizeWorkflow(text === null ? null : JSON.parse(text))
  } catch {
    return normalizeWorkflow(null)
  }
}

function names(lanes: readonly Lane[]): string {
  return lanes.map(lane => lane[0]!.toUpperCase() + lane.slice(1)).join(', ')
}

export function stagesOf(workflow: Workflow, size: Size): Stage[] {
  return workflow.sizes[size].map(({ kind, label, who }) => ({ id: kind, label, lanes: who, who: names(who) }))
}

/** How a build is shared out, in a few words; '' where one AI does it alone as the main one. */
export function buildShare(step: Step, lead: Lead): string {
  if (step.kind !== 'build' || !step.who.includes('codex')) return ''
  const claude = step.who.includes('claude')
  if (lead === 'codex' && !claude) return ''
  if (lead === 'codex' && step.codex !== 'all') return 'codex builds, claude one bounded block'
  return step.codex === 'all' ? `codex builds every backend block${claude ? ', claude the UI' : ''}` : 'codex builds one bounded block'
}

export function describeSteps(workflow: Workflow, size: Size): string {
  return workflow.sizes[size].map((step, phase) => {
    const details: string[] = []
    const share = buildShare(step, leadOf(workflow))
    if (share) details.push(share)
    if (step.kind === 'review') details.push(step.rounds === 2 ? '2 review rounds' : '1 review round')
    const gate = step.gate ?? (step.kind === 'decide' ? 'timed' : 'none')
    if (gate === 'timed') details.push('you review after it: carries on after the wait')
    if (gate === 'yes') details.push('you review after it: needs your yes')
    return `${phase} ${step.kind} | ${step.label} | ${names(step.who)} | ${details.join('; ') || '-'}`
  }).join('\n')
}
