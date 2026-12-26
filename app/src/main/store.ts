import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, readdir, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import {
  currentStage, logEntry, logItems, PROJECT_DIR, projectGoal, projectSection, projectSize, projectTemplate, type Size, withSize, withStage,
} from '../../../core/console'
import { clip, effortsText, logTail, parseEfforts, toJob } from '../../../core/jobs'
import { refuseLinks } from './flow'
import type {
  AppendLog, ListRuns, Paths, ReadEfforts, ReadProject, ReadRun, SetStage, StartProject, WriteEffort, WriteHandoff,
} from './contracts'

async function readIfPresent(path: string): Promise<string | null> {
  try {
    // a cloned project can bring a link to a device here (/dev/zero), which never ends
    if (!(await stat(path)).isFile()) return null
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function createOnce(path: string, text: string, flag: 'wx' | 'ax'): Promise<boolean> {
  try {
    await writeFile(path, text, { flag })
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false
    throw error
  }
}

async function writeAtomically(path: string, text: string): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, text, { flag: 'wx' })
    await rename(temp, path)
  } finally {
    await rm(temp, { force: true })
  }
}

export const readProject: ReadProject = async workdir => {
  const folder = join(workdir, PROJECT_DIR)
  const [project, log] = await Promise.all([
    readIfPresent(join(folder, 'project.md')),
    readIfPresent(join(folder, 'log.md')),
  ])
  const text = project ?? ''
  return {
    exists: project !== null,
    goal: projectGoal(text),
    stage: currentStage(text),
    size: projectSize(text),
    decisions: projectSection(text, 'Decisions'),
    questions: projectSection(text, 'Open questions'),
    log: logItems(log ?? '', 40),
  }
}

export const startProject: StartProject = async (workdir, goal, date, size = 'large', lead = 'claude') => {
  const folder = join(workdir, PROJECT_DIR)
  await refuseLinks(folder)
  await mkdir(folder, { recursive: true })
  await createOnce(join(folder, 'log.md'), '# Shared log\n', 'ax')
  const created = await createOnce(join(folder, 'project.md'), projectTemplate(goal, date, size, lead), 'wx')
  return created ? 'created' : 'exists'
}

export const setStage: SetStage = async (workdir, stageId) => {
  const file = join(workdir, PROJECT_DIR, 'project.md')
  await refuseLinks(join(workdir, PROJECT_DIR), file)
  await writeAtomically(file, withStage(await readFile(file, 'utf8'), stageId))
}

/** Sets ## Size in project.md (withSize moves a stage the size lacks); throws if there is no project. */
export async function setSize(workdir: string, size: Size): Promise<void> {
  const file = join(workdir, PROJECT_DIR, 'project.md')
  await refuseLinks(join(workdir, PROJECT_DIR), file)
  await writeAtomically(file, withSize(await readFile(file, 'utf8'), size))
}

export const appendLog: AppendLog = async (workdir, who, text, date) => {
  const folder = join(workdir, PROJECT_DIR)
  const file = join(folder, 'log.md')
  await refuseLinks(folder, file)
  await mkdir(folder, { recursive: true })
  await appendFile(file, logEntry(date, who, text))
}

export const readEfforts: ReadEfforts = async paths => parseEfforts(await readIfPresent(paths.settingsFile) ?? '')

const effortWrites = new Map<string, ReturnType<WriteEffort>>()

export const writeEffort: WriteEffort = async (paths, provider, effort) => {
  const file = resolve(paths.settingsFile)
  const previous = effortWrites.get(file)
  const write = (previous?.catch(() => undefined) ?? Promise.resolve()).then(async () => {
    const next = { ...await readEfforts(paths), [provider]: effort }
    await writeAtomically(file, effortsText(next))
    return next
  })
  effortWrites.set(file, write)
  try {
    return await write
  } finally {
    if (effortWrites.get(file) === write) effortWrites.delete(file)
  }
}

async function readJob(folder: string, id: string, nowSeconds: number) {
  const status = await readIfPresent(join(folder, id, 'status.json'))
  // JSON null is valid JSON but cannot be a status object.
  return status === null || status.trim() === 'null' ? null : toJob(id, status, nowSeconds)
}

export const listRuns: ListRuns = async (paths, nowSeconds, limit) => {
  if (limit <= 0) return []
  const entries = await readdir(paths.runsDir, { withFileTypes: true }).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  })
  // Run IDs from the scripts start with a sortable local timestamp.
  const ids = entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort().reverse()
  const jobs = []
  for (const id of ids) {
    const job = await readJob(paths.runsDir, id, nowSeconds)
    if (job) jobs.push(job)
    if (jobs.length >= limit) break
  }
  return jobs
}

/** Whether a process is there; not being allowed to touch it means that it is. */
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Closes the record of every run whose script is gone: it was stopped by force, or went with the chat
 * that ran it, so it could not say so itself. Returns their ids. */
export async function endGoneRuns(paths: Paths, runs: readonly { id: string; state: string }[], nowSeconds: number): Promise<string[]> {
  const gone: string[] = []
  for (const run of runs) if (run.state === 'running') {
    const file = join(paths.runsDir, run.id, 'status.json')
    const read = async () => { try { return JSON.parse(await readIfPresent(file) ?? 'null') as Record<string, unknown> | null } catch { return null } }
    const pid = (await read())?.pid
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0 || alive(pid)) continue
    // it may have ended by itself just now: what it wrote last counts
    const status = await read()
    if (status?.state !== 'running') continue
    await writeAtomically(file, `${JSON.stringify({ ...status, state: 'failed', exit: 130, endedAt: nowSeconds })}\n`)
    gone.push(run.id)
  }
  return gone
}

export const readRun: ReadRun = async (paths, id) => {
  if (!id || id === '.' || id === '..' || /[\\/:]/.test(id)) throw new Error('Invalid run ID')
  const folder = join(paths.runsDir, id)
  const [brief, reply, job] = await Promise.all([
    readIfPresent(join(folder, 'brief.md')),
    readIfPresent(join(folder, 'result.md')),
    readJob(paths.runsDir, id, Math.floor(Date.now() / 1000)),
  ])
  const log = job?.state === 'failed' ? await readIfPresent(join(folder, 'log.txt')) : ''
  return { brief: clip(brief ?? ''), reply: clip(reply ?? ''), logTail: logTail(log ?? '') }
}

export const writeHandoff: WriteHandoff = async (paths, handoff) => {
  const id = `${Date.now()}-${randomUUID()}`
  const file = join(paths.inboxDir, `${id}.json`)
  const { cwd, mode, text } = handoff
  await mkdir(paths.inboxDir, { recursive: true })
  await writeAtomically(file, `${JSON.stringify({ id, cwd, mode, text })}\n`)
  return file
}

/**
 * Takes a hand-off back; false once a session has it. Whoever wants one, a session (hooks/register.tsx, claim) or this app, makes its
 * .taken marker first, and only one of them can: a session that has read it already finds the marker and sends nothing. So the marker stays.
 */
export async function withdrawHandoff(file: string): Promise<boolean> {
  // nothing there any more to take back: a session had it, and it was tidied away
  if (!(await stat(file).then(() => true, () => false))) return false
  if (!(await writeFile(`${file}.taken`, String(Date.now()), { flag: 'wx' }).then(() => true, () => false))) return false
  // from here on it is this app's, also when tidyInbox saw the marker first and has put the file away already
  await unlink(file).catch(() => undefined)
  return true
}

/** Hand-offs that somebody has, and any left an hour, go out of the inbox. A marker stays for the hour in which its hand-off could be
 *  taken: a session that has read it may come to claim it only now. */
export async function tidyInbox(paths: Paths, now = Date.now()) {
  const names = new Set(await readdir(paths.inboxDir).catch(() => [] as string[]))
  const old = (file: string) => stat(file).then(info => info.mtimeMs < now - 60 * 60 * 1000, () => false)
  for (const name of names) {
    const file = join(paths.inboxDir, name)
    const over = name.endsWith('.json') ? names.has(`${name}.taken`) || (await old(file))
      : name.endsWith('.json.taken') && !names.has(name.slice(0, -'.taken'.length)) && (await old(file))
    if (over) await unlink(file).catch(() => undefined)
  }
}
