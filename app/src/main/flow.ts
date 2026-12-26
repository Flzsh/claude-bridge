// The flow, on the main side: reads <project>/.bridge/flow.jsonl, and writes
// the owner's answers in .bridge/control/<flow>/, the only place flow.sh takes them from (a file
// that came with a project from somebody else lies beside it, and is never the owner's word):
// - a gate's answer is gate-<id>.json, created exclusively,
//   so the first answer wins (a click, or flow.sh carrying on at the end of the wait);
// - pause is pause.json, present while paused;
// - a steer for Claude mid-workflow is steer-<time>-<rand>.json,
//   which Claude's next `flow.sh step` or `check` prints and marks taken.
// Every answer is also appended to flow.jsonl, so the view shows it.

import { randomBytes } from 'node:crypto'
import { appendFile, lstat, mkdir, open, readFile, realpath, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { fell, fold, ofFlow, parseFlow, type FlowEvent } from '../../../core/flow'
import type { Lead } from '../../../core/workflow'

/** `lead`: the main AI of that workflow; Claude when it names none. */
export type FlowInfo = { id: string; title: string; size: string | null; t: number; state: string | null; lead: Lead }
/** `conducted`: lead.mjs runs it, with no chat behind it; 'gone' when that ended without closing it. */
export type FlowPayload = { flow: FlowInfo | null; events: FlowEvent[]; paused: boolean; flows: FlowInfo[]; conducted?: 'now' | 'gone' }

const MAX_READ = 4 * 1024 * 1024

const bridgeDir = (workdir: string) => join(workdir, '.bridge')

/** A link planted in a cloned project must not redirect the app's writes outside it. (The project's own folder may be one: that is where the owner keeps it.) */
export async function refuseLinks(...paths: string[]) {
  for (const path of paths) {
    const info = await lstat(path).catch(() => null)
    if (info?.isSymbolicLink()) throw new Error(`${path} is a link; Bridge does not write through links`)
  }
}
const controlDir = (workdir: string, flow: string) => join(workdir, '.bridge', 'control', safeId(flow))
export const flowFile = (workdir: string) => join(workdir, '.bridge', 'flow.jsonl')

/** A gate or step id from the file: letters, digits, dot, dash, underscore. */
export function safeId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w.-]{1,80}$/.test(value) || value.startsWith('.')) throw new Error('Bad id')
  return value
}

/** Every event in the file (the last 4 MB when it is larger). */
export async function readFlow(workdir: string): Promise<FlowEvent[]> {
  const file = flowFile(workdir)
  let size = 0
  try {
    const info = await stat(file)
    // a cloned project can bring a link to a device here (/dev/zero), which never ends
    if (!info.isFile()) return []
    size = info.size
  } catch {
    return []
  }
  if (size <= MAX_READ) return parseFlow(await readFile(file, 'utf8'))
  const handle = await open(file, 'r')
  try {
    const buffer = Buffer.alloc(MAX_READ)
    await handle.read(buffer, 0, MAX_READ, size - MAX_READ)
    const text = buffer.toString('utf8')
    // The first line is probably cut: drop it.
    return parseFlow(text.slice(text.indexOf('\n') + 1))
  } finally {
    await handle.close()
  }
}

/** The flows in the file, oldest first, from their start events. */
export function listFlows(events: FlowEvent[]): FlowInfo[] {
  const flows = new Map<string, FlowInfo>()
  for (const e of events) {
    if (e.kind !== 'flow' || !e.flow) continue
    const known = flows.get(e.flow)
    if (!known) flows.set(e.flow, { id: e.flow, title: e.title ?? 'workflow', size: typeof e.size === 'string' ? e.size : null, t: e.t, state: e.state ?? null, lead: e.lead ?? 'claude' })
    else {
      if (e.state) known.state = e.state
      // sized once it runs
      if (e.size) known.size = e.size
    }
  }
  return [...flows.values()]
}

export async function isPaused(workdir: string, flow?: string | null): Promise<boolean> {
  if (flow == null) return false
  try {
    await stat(join(controlDir(workdir, flow), 'pause.json'))
    return true
  } catch {
    return false
  }
}

/** Beside the records of every workflow (status/flows): those whose record was swept away since, each with the folder it was begun in (older versions wrote the id alone). */
export const pastFile = (registry: string) => `${resolve(registry)}-past.txt`

/** Where this computer began the workflow; '' when that is not known, null when it did not. */
async function begunIn(registry: string, flow: string): Promise<string | null> {
  try { safeId(flow) } catch { return null }
  const file = join(registry, `${flow}.json`)
  if (await lstat(file).then(info => info.isFile(), () => false)) {
    const record: unknown = await readFile(file, 'utf8').then(JSON.parse).catch(() => null)
    const workdir = (record as { workdir?: unknown } | null)?.workdir
    return typeof workdir === 'string' ? workdir : ''
  }
  const line = (await readFile(pastFile(registry), 'utf8').catch(() => '')).split('\n').findLast(one => one.split('\t')[0] === flow)
  return line === undefined ? null : line.split('\t')[1] ?? ''
}

const placeOf = async (dir: string) => {
  const real = await realpath(dir).catch(() => resolve(dir))
  return process.platform === 'win32' || process.platform === 'darwin' ? real.toLowerCase() : real
}

/** Whether the workflow is this folder's own: a project from somebody else can bring one along, and so does a copy of a project whose workflow
 * runs on in the first. Where the first folder has it no more, the project was moved or renamed to here. (flow.cjs, isHere: the same rule.) */
async function begunHere(registry: string, flow: string, workdir: string): Promise<boolean> {
  const from = await begunIn(registry, flow)
  if (from === null) return false
  if (!from || resolve(from) === resolve(workdir) || (await placeOf(from)) === (await placeOf(workdir))) return true
  return !(await stat(controlDir(from, flow)).then(() => true, () => false))
}

/** Somebody else's workflow as it is shown: what was made, without reviews, answers and notes, for none of them is the owner's; what was left open is cut off.
 * Its last 300 steps: thousands, which no workflow has, would hold the app up at every look at the folder. */
function madeElsewhere(events: FlowEvent[]): FlowEvent[] {
  const yours = new Set(events.filter(e => e.id && (e.lane === 'you' || e.kind === 'gate')).map(e => e.id))
  const theirs = events.filter(e => e.lane !== 'you' && !(e.id && yours.has(e.id)) && !e.gate && !e.answer)
  const last = new Set([...new Set(theirs.map(e => e.id))].slice(-300))
  const made = theirs.filter(e => !e.id || last.has(e.id))
  const t = made.at(-1)?.t ?? 0
  const open = [...fold(made, Infinity).values()].filter(step => step.state === 'running' || step.state === 'waiting')
  return [...made, ...open.map(step => ({ t, flow: step.flow, id: step.id, state: 'failed' as const, summary: 'cut off' }))]
}

/** Steps of no workflow: a question to one AI, and its answer. A review always belongs to one, and nobody could answer it here. */
function onTheirOwn(all: FlowEvent[]): FlowEvent[] {
  const own = all.filter(e => !e.flow)
  const reviews = new Set(own.filter(e => e.kind === 'gate').map(e => e.id))
  return own.filter(e => e.kind !== 'gate' && e.kind !== 'flow' && !(e.id && reviews.has(e.id)) && !e.gate && !e.answer)
}

/** What the window draws: one flow's events (the newest unless another was picked). With `registry`, one that was not begun here is over. */
export async function flowPayload(workdir: string | null, shown: string | null, registry?: string): Promise<FlowPayload> {
  if (!workdir) return { flow: null, events: [], paused: false, flows: [] }
  const all = await readFlow(workdir)
  const flows = listFlows(all)
  const flow = flows.find(one => one.id === shown) ?? flows[flows.length - 1] ?? null
  if (!flow) return { flow, events: onTheirOwn(all), paused: false, flows }
  const events = ofFlow(all, flow.id)
  const ours = !registry || (await begunHere(registry, flow.id, workdir))
  if (ours && flow.state !== 'done') {
    const conducted = await conductor(workdir, flow.id)
    return { flow, events, paused: await isPaused(workdir, flow.id), flows, ...(conducted ? { conducted } : {}) }
  }
  // what was asked on its own once it was over, and before the next one began: its answer is looked for here
  const end = events.findLast(e => e.kind === 'flow' && e.state === 'done')?.t ?? events.at(-1)?.t ?? 0
  const next = flows[flows.indexOf(flow) + 1]?.t ?? Infinity
  const asked = onTheirOwn(all).filter(e => e.t > end && e.t < next)
  const both = (made: FlowEvent[]) => (asked.length ? [...made, ...asked].sort((a, b) => a.t - b.t) : made)
  if (ours) return { flow, events: both(events), paused: await isPaused(workdir, flow.id), flows }
  return { flow: { ...flow, state: 'done' }, events: both(madeElsewhere(events)), paused: false, flows }
}

/** Whether lead.mjs runs this workflow: it leaves its process id beside the flow while it does. */
async function conductor(workdir: string, flow: string): Promise<'now' | 'gone' | undefined> {
  const text = await readFile(join(controlDir(workdir, flow), 'lead.json'), 'utf8').catch(() => null)
  if (text === null) return undefined
  try {
    const { pid } = JSON.parse(text) as { pid?: unknown }
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return undefined
    process.kill(pid, 0)
    return 'now'
  } catch (error) {
    return error instanceof SyntaxError ? undefined : (error as NodeJS.ErrnoException).code === 'EPERM' ? 'now' : 'gone'
  }
}

/** Asks lead.mjs to stop: it ends what runs and closes the workflow itself. */
export async function stopConductor(workdir: string, flow: string) {
  const file = await controlFile(workdir, flow, 'stop.json')
  await writeFile(file, JSON.stringify({ by: 'you', t: Date.now() / 1000 }), { flag: 'wx' }).catch(error => { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error })
}

/** Whether the program that ran this workflow is gone without having closed it. */
export const isGone = async (workdir: string, flow: string) => (await conductor(workdir, flow)) === 'gone'

/** lead.mjs ended without a word (the computer was restarted): what it left open is closed, also in
 * the list of all workflows (`registry`, status/flows), where a review of it would wait for good. */
export function closeGone(workdir: string, flow: string, events: FlowEvent[], registry?: string): Promise<void> {
  // asked for twice at once (the folder on screen is in the list too, maybe by another name), it is closed
  // once: on Windows both would be told that they took the mark away
  const going = closing.get(flow) ?? close(workdir, flow, events, registry).finally(() => closing.delete(flow))
  closing.set(flow, going)
  return going
}
const closing = new Map<string, Promise<void>>()
async function close(workdir: string, flow: string, events: FlowEvent[], registry?: string) {
  if (!(await unlink(await controlFile(workdir, flow, 'lead.json')).then(() => true, () => false))) return
  const t = Date.now() / 1000
  const open = [...fold(events, t).values()].filter(step => step.state === 'running' || step.state === 'waiting')
  const cut = open.map(step => ({ t, flow, id: step.id, state: 'failed' as const, summary: 'cut off' }))
  for (const event of cut) await append(workdir, event)
  await append(workdir, { flow, kind: 'flow', state: 'done', summary: 'Cut off: the program that ran it is gone. What was built so far is still in the folder' })
  if (!registry) return
  const entry = join(registry, `${safeId(flow)}.json`)
  try {
    if (!(await lstat(entry)).isFile()) return
    const known = JSON.parse(await readFile(entry, 'utf8')) as Record<string, unknown>
    if (known.v !== 1 || known.state !== 'live') return
    const next = `${entry}.tmp-${process.pid}`
    // cut off in the middle of its work, it did not finish: no tab ticks it
    const how = fell(fold([...events, ...cut], Infinity)) ? { fell: true } : {}
    await writeFile(next, JSON.stringify({ ...known, state: 'done', gate: null, paused: false, t: Date.now() / 1000, ...how }))
    await rename(next, entry)
  } catch {
    // it is not in the list
  }
}

/** A run that was stopped by force could not close its step: that is done for it. */
export async function closeStepOf(workdir: string, run: string) {
  const all = await readFlow(workdir)
  const own = all.findLast(event => event.run === run)
  if (!own) return
  // a question on its own is in no workflow
  const { flow } = own
  for (const step of fold(all.filter(event => event.flow === flow), Date.now() / 1000).values()) {
    if (step.run === run && step.state === 'running') await append(workdir, { flow, id: step.id, state: 'failed', summary: 'stopped' })
  }
}

async function append(workdir: string, event: Record<string, unknown>) {
  await refuseLinks(bridgeDir(workdir), flowFile(workdir))
  await mkdir(bridgeDir(workdir), { recursive: true })
  await appendFile(flowFile(workdir), JSON.stringify({ t: Date.now() / 1000, ...event }) + '\n', 'utf8')
}

async function controlFile(workdir: string, flow: string, name: string) {
  const dir = controlDir(workdir, flow)
  const file = join(dir, name)
  await refuseLinks(bridgeDir(workdir), join(bridgeDir(workdir), 'control'), dir, file, flowFile(workdir))
  await mkdir(dir, { recursive: true })
  return file
}

/** The gate's answer, if nobody answered first. */
export async function answerGate(workdir: string, flow: string, gate: string, answer: 'approve' | 'decline' | 'steer', text?: string): Promise<{ ok?: boolean; taken?: boolean }> {
  const id = safeId(gate)
  const file = await controlFile(workdir, flow, `gate-${id}.json`)
  const body = JSON.stringify({ answer, text: text ?? null, by: 'you', t: Date.now() / 1000 })
  try {
    await writeFile(file, body, { flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return { taken: true }
    throw error
  }
  await append(workdir, { flow, answer, gate: id, ...(text ? { text: text.slice(0, 2000) } : {}), by: 'you' })
  return { ok: true }
}

export async function setPaused(workdir: string, paused: boolean, flow: string) {
  const file = await controlFile(workdir, flow, 'pause.json')
  // wx: an existing pause (or anything planted under that name) is left as it is
  if (paused) {
    const held = await readFile(file, 'utf8').then(text => (JSON.parse(text) as { by?: unknown }).by === 'queue', () => false)
    // a queue hold becomes your pause, so the queue never lifts it
    if (held) await writeFile(file, JSON.stringify({ by: 'you', t: Date.now() / 1000 }))
    else await writeFile(file, JSON.stringify({ by: 'you', t: Date.now() / 1000 }), { flag: 'wx' }).catch(error => { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error })
  }
  else await rm(file, { force: true })
  await append(workdir, { flow, answer: paused ? 'pause' : 'resume', by: 'you' })
}

/**
 * The review queue: when timed reviews wait in several workflows at once, only the one in front
 * of the owner counts down; the others are held by a pause marked as the queue's, and let go when
 * their turn comes (flow.sh then starts their countdown afresh) or their review closes. A pause
 * the owner made is never touched.
 */
export async function queuePause(workdir: string, flow: string, hold: boolean) {
  if (!hold && !(await lstat(join(controlDir(workdir, flow), 'pause.json')).then(() => true, () => false))) return
  const file = await controlFile(workdir, flow, 'pause.json')
  const current = await readFile(file, 'utf8').then(
    text => JSON.parse(text) as { by?: unknown },
    () => null,
  )
  if (hold) {
    if (current === null) await writeFile(file, JSON.stringify({ by: 'queue', t: Date.now() / 1000 }), { flag: 'wx' }).catch(error => { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error })
  } else if (current?.by === 'queue') await rm(file, { force: true })
}

/** Is its main AI in the middle of this flow (so a steer waits for its next step, not a new prompt)? */
export function isLive(payload: FlowPayload, now = Date.now() / 1000): boolean {
  if (!payload.flow || payload.flow.state === 'done') return false
  const steps = fold(payload.events, now)
  for (const s of steps.values()) if (s.state === 'running' || s.state === 'waiting') return true
  const last = payload.events[payload.events.length - 1]
  return Boolean(last && now - last.t < 10 * 60)
}

/** A steer for the main AI mid-workflow: left for its next flow.sh call, and drawn in the flow now. Returns the note's file. */
export async function steerLead(workdir: string, flow: string, lead: Lead, text: string): Promise<string> {
  const name = `steer-${Date.now()}-${randomBytes(4).toString('hex')}.json`
  const file = await controlFile(workdir, flow, name)
  await writeFile(file, JSON.stringify({ text, by: 'you', t: Date.now() / 1000 }), { flag: 'wx' })
  await steerStep(workdir, flow, lead, text)
  return file
}

/** The you-lane note that shows a steer, pointing at whoever it went to. */
export async function steerStep(workdir: string, flow: string | null, to: 'claude' | 'codex' | 'gemini', text: string) {
  const id = `steer-${Date.now().toString(36)}${randomBytes(2).toString('hex')}`
  await append(workdir, { ...(flow ? { flow } : {}), id, lane: 'you', kind: 'steer', state: 'done', to, title: `steered ${to}`, summary: text.slice(0, 500) })
  return id
}
