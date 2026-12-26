// The workflows by name (core/plans.ts): the owner's own in <plugin>/workflows.json, a suggestion
// waiting for a yes in <plugin>/status/suggested-workflow.json, and the AI run that shapes one.
import { randomBytes } from 'node:crypto'
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { cleanName, freeName, holdsPlans, keepCurrent, parsePlans, parseShape, parseSuggestion, plansText, ready, sameWorkflow, shapePrompt, type Plan, type Suggestion } from '../../../core/plans'
import { leadOf, normalizeWorkflow, withLead, type Workflow } from '../../../core/workflow'
import type { RunHandle } from './contracts'

export type PlansState = { plans: Plan[]; suggestion: Suggestion | null; shaping: { who: 'claude' | 'codex' | 'gemini'; since: number } | null }

export type PlansHost = {
  root: string
  /** The steps in use, and how to put others in their place. */
  current: () => Workflow
  put: (workflow: Workflow) => Promise<void>
  /** Starts one of them on a prompt: read-only, a conversation of its own, outside any flow. */
  run: (who: 'claude' | 'codex' | 'gemini', prompt: string) => RunHandle | { error: string }
  /** Hands Claude a prompt in the folder on screen. */
  tellClaude: (prompt: string) => Promise<{ error?: string }>
  /** Whether a Claude Code chat is open there; without one Claude answers through its command line. */
  claudeOpen: () => boolean
  changed: () => void
}

const MOST = 256 * 1024

export class Plans {
  private plans: Plan[] = []
  private suggestion: Suggestion | null = null
  private shaping: PlansState['shaping'] = null
  private handle: RunHandle | null = null
  private writes: Promise<unknown> = Promise.resolve()
  /** The file is there but can't be read as a list: it is put aside before a new one is written. */
  private broken = false
  private readonly file: string
  private readonly suggested: string
  constructor(private readonly host: PlansHost) {
    this.file = join(host.root, 'workflows.json')
    this.suggested = join(host.root, 'status', 'suggested-workflow.json')
  }

  state(): PlansState {
    return { plans: this.plans, suggestion: this.suggestion, shaping: this.shaping }
  }

  /** Reads both files; true when something changed. */
  async read(): Promise<boolean> {
    const before = JSON.stringify([this.plans, this.suggestion])
    const text = await plain(this.file)
    this.plans = parsePlans(text)
    this.broken = text === null ? (await lstat(this.file).catch(() => null)) !== null : !holdsPlans(text)
    const next = parseSuggestion(await plain(this.suggested))
    this.suggestion = next && !sameWorkflow(next.workflow, this.host.current()) ? next : null
    // Claude was asked and has answered, or nobody did for a while
    if (this.shaping?.who === 'claude' && ((next && next.t > this.shaping.since) || Date.now() / 1000 - this.shaping.since > 900)) this.shaping = null
    return JSON.stringify([this.plans, this.suggestion]) !== before
  }

  /** Puts a workflow in use; hand-made steps nobody saved are saved first. */
  async use(name: unknown): Promise<{ error?: string; kept?: string }> {
    const plan = [...ready(leadOf(this.host.current())), ...this.plans].find(one => one.name === name)
    if (!plan) return { error: 'that workflow is gone' }
    return this.swap(plan.workflow)
  }
  private async swap(workflow: Workflow): Promise<{ error?: string; kept?: string }> {
    const next = keepCurrent(this.host.current(), this.plans)
    if (!next) return { error: 'your steps are not saved, and twenty-four are saved already: delete one first' }
    const kept = next.length > this.plans.length ? next[next.length - 1]!.name : undefined
    if (kept) await this.write(next)
    // who is the main one stays as the owner set it, whatever workflow comes
    await this.host.put(withLead(workflow, leadOf(this.host.current())))
    this.host.changed()
    return kept ? { kept } : {}
  }

  /** Saves the steps in use under a name, or `steps`, a copy that was not in use; the same name again replaces it. */
  async save(value: unknown, steps?: unknown): Promise<{ error?: string; name?: string }> {
    const wanted = cleanName(value)
    if (!wanted) return { error: 'give it a name' }
    const at = this.plans.findIndex(one => one.name.toLowerCase() === wanted.toLowerCase())
    const name = at >= 0 ? this.plans[at]!.name : freeName(wanted, this.plans)
    const plan: Plan = { name, workflow: steps === undefined ? this.host.current() : normalizeWorkflow(steps) }
    if (at < 0 && this.plans.length >= 24) return { error: 'twenty-four are saved already' }
    await this.write(at >= 0 ? this.plans.map((one, i) => (i === at ? plan : one)) : [...this.plans, plan])
    this.host.changed()
    return { name }
  }

  async remove(name: unknown): Promise<{ error?: string }> {
    if (!this.plans.some(one => one.name === name)) return { error: 'that workflow is gone' }
    await this.write(this.plans.filter(one => one.name !== name))
    this.host.changed()
    return {}
  }

  /** Asks an AI for a workflow that fits the owner's words. Its answer waits for a yes. */
  async shape(who: unknown, wish: unknown): Promise<{ error?: string }> {
    if (who !== 'claude' && who !== 'codex' && who !== 'gemini') return { error: 'unknown AI' }
    if (typeof wish !== 'string' || !wish.trim()) return { error: 'say what you want from it' }
    if (this.shaping) return { error: `${this.shaping.who} is on it already` }
    const prompt = shapePrompt(wish, this.host.current())
    this.shaping = { who, since: Date.now() / 1000 }
    if (who === 'claude' && this.host.claudeOpen()) {
      const sent = await this.host.tellClaude(`${prompt}\nWrite that JSON to a file in your scratchpad and run \`flow.sh suggest <file> --who claude\` (codex-bridge skill). I take or leave it in Bridge; change nothing else.`)
      if (sent.error) this.shaping = null
      this.host.changed()
      return sent
    }
    const started = this.host.run(who, prompt)
    if ('error' in started) {
      this.shaping = null
      return started
    }
    this.handle = started
    this.host.changed()
    void started.done.then(async result => {
      const mine = this.handle === started
      if (!mine) return
      this.handle = null
      this.shaping = null
      const shape = result.ok ? parseShape(result.reply) : null
      if (shape) await this.leave({ who, why: shape.why, workflow: shape.workflow, t: Date.now() / 1000 })
      this.host.changed()
      if (!shape && !result.stopped) this.failed?.(result.ok ? `${who} answered without a workflow: ask again` : `${who} could not answer: ${(result.stderr.trim().split('\n').pop() ?? '').slice(0, 120) || 'no reply'}`)
    })
    return {}
  }
  /** Hears why nothing came of it. */
  failed: ((why: string) => void) | null = null

  stop() {
    this.shaping = null
    const handle = this.handle
    this.handle = null
    void handle?.stop()
    this.host.changed()
  }

  /** The owner's answer to a suggestion. */
  async answer(take: unknown, t: unknown): Promise<{ error?: string; kept?: string }> {
    const one = this.suggestion
    if (!one) return { error: 'that suggestion is gone' }
    if (one.t !== t) return { error: 'another suggestion has come in: look at it first' }
    const result = take === true ? await this.swap(one.workflow) : {}
    if ('error' in result && result.error) return result
    this.suggestion = null
    await rm(this.suggested, { force: true }).catch(() => undefined)
    this.host.changed()
    return result
  }

  private async leave(one: Suggestion) {
    await move(this.suggested, JSON.stringify(one))
    await this.read()
  }

  private write(plans: Plan[]): Promise<void> {
    const before = this.plans
    this.plans = plans.map(one => ({ name: one.name, workflow: normalizeWorkflow(one.workflow) }))
    const text = plansText(this.plans)
    const done = this.writes.then(async () => {
      if (this.broken) await rename(this.file, this.file.replace(/\.json$/, `-unreadable-${Date.now()}.json`))
      this.broken = false
      await move(this.file, text)
    })
    // what is not on the disk is not saved
    this.writes = done.catch(() => void (this.plans = before))
    return done
  }
}

/** A plain file's text, never through a link and never a huge one. */
async function plain(file: string): Promise<string | null> {
  const info = await lstat(file).catch(() => null)
  return info?.isFile() && info.size <= MOST ? await readFile(file, 'utf8').catch(() => null) : null
}

async function move(file: string, text: string) {
  if ((await lstat(file).catch(() => null))?.isSymbolicLink()) throw new Error('Bridge does not write through links')
  await mkdir(dirname(file), { recursive: true })
  const temp = `${file}.tmp-${randomBytes(6).toString('hex')}`
  await writeFile(temp, text, { encoding: 'utf8', flag: 'wx' })
  try {
    await rename(temp, file)
  } catch (error) {
    await rm(temp, { force: true })
    throw error
  }
}
