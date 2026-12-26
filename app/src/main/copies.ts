// Bridge after an update of the plugin. Claude Code keeps every version in a folder of its own and marks the one it no
// longer uses with .orphaned_at (code.claude.com/docs/en/plugins/loading); that one stays on the disk for two weeks more.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { fell, fold, ofFlow } from '../../../core/flow'
import { readFlow } from './flow'
import type { Workflow } from './registry'

const isLeft = (root: string) => existsSync(join(root, '.orphaned_at'))
const nameOf = (root: string): unknown => {
  try {
    return (JSON.parse(readFileSync(join(root, '.claude-plugin', 'plugin.json'), 'utf8')) as { name?: unknown }).name
  } catch {
    return undefined
  }
}

/** The folder of the version that took the place of this one; null while this is the one in use. */
export function successor(root: string): string | null {
  if (!isLeft(root)) return null
  const name = nameOf(root)
  try {
    const folders = readdirSync(dirname(root), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => join(dirname(root), entry.name))
    return folders.find(one => name !== undefined && nameOf(one) === name && !isLeft(one)) ?? null
  } catch {
    return null
  }
}

/** The Electron of a version that was set up and built, so that it can open; null when it was not yet. */
export function electronOf(root: string): string | null {
  const folder = join(root, 'app', 'node_modules', 'electron')
  try {
    // as the package's own index.js finds it
    const program = join(folder, 'dist', readFileSync(join(folder, 'path.txt'), 'utf8'))
    // .complete is written last: a build that stopped half-way has a main.cjs, and no page to show
    return existsSync(program) && existsSync(join(root, 'app', 'dist', '.complete')) ? program : null
  } catch {
    return null
  }
}

/** A workflow whose review is open by its record, as its own log has it. A session that began before the update goes on
 * writing the records of the version before: here its review would wait for good, in front of everybody else's. */
export async function byItsLog(workdir: string, known: Omit<Workflow, 'quiet'>): Promise<Omit<Workflow, 'quiet'>> {
  const { flow, gate, t } = known
  if (!gate) return known
  const events = ofFlow(await readFlow(workdir), flow)
  const steps = fold(events, Infinity)
  const end = events.findLast(e => e.kind === 'flow' && e.state === 'done'), isOver = Boolean(end)
  const isAnswered = events.some(e => e.gate === gate.id && e.answer)
  if (steps.get(gate.id)?.state === 'waiting' && !isAnswered && !isOver) return known
  return { ...known, gate: null, t: Math.max(t, events.at(-1)?.t ?? 0), ...(isOver ? { state: 'done', paused: false, ...(fell(steps, end) ? { fell: true } : {}) } : {}) }
}
