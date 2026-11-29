// The workflows Bridge knows of, in any folder: which ones are tabs in the Bridge pane, and which
// one a chat's pane shows.

import type { SidebarTab } from '../types'

/** One workflow as Bridge's registry (<plugin>/status/flows/<id>.json) records it. */
export type Registered = { flow: string; workdir: string; title: string; state: 'live' | 'done'; gate: boolean; paused: boolean; t: number; t0: number }

/** A flow's id: letters, digits, dashes, dots and underscores. */
export const FLOW_ID = /^[\w][\w.-]{0,79}$/
/** How long a live workflow stays a tab without a word (its chat may be gone), and a done one. */
const LIVE_S = 6 * 3600
const DONE_S = 20 * 60
const MAX_TABS = 6

/** One registry file's record, or null when it is not a workflow's. */
export function readRecord(text: string): Registered | null {
  let record: Record<string, unknown>
  try {
    record = JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
  if (typeof record !== 'object' || record === null) return null
  if (typeof record.flow !== 'string' || !FLOW_ID.test(record.flow) || typeof record.workdir !== 'string' || typeof record.t !== 'number') return null
  return {
    flow: record.flow,
    workdir: record.workdir,
    title: typeof record.title === 'string' && record.title ? record.title : 'workflow',
    state: record.state === 'done' ? 'done' : 'live',
    gate: record.gate !== null && typeof record.gate === 'object',
    paused: record.paused === true,
    t: record.t,
    t0: typeof record.t0 === 'number' ? record.t0 : record.t,
  }
}

/**
 * The workflow a pane shows and its tabs: the tab picked there, else the one its chat runs, else its
 * folder's newest. There are tabs only when more than one workflow is known.
 */
export function chooseWorkflow(
  records: readonly Registered[],
  ids: { pick?: string | null; chat?: string | null; folder: string | null },
  now: number,
): { flow: string | null; record: Registered | null; tabs: SidebarTab[] | undefined } {
  const live = records.filter(one => (one.state === 'live' ? now - one.t < LIVE_S : now - one.t < DONE_S))
  const known = (flow: string) => flow === ids.folder || live.some(one => one.flow === flow)
  const flow = [ids.pick, ids.chat, ids.folder].find((id): id is string => typeof id === 'string' && known(id)) ?? null
  const record = flow ? (live.find(one => one.flow === flow) ?? null) : null
  const list = [...live].sort((a, b) => b.t - a.t).slice(0, MAX_TABS)
  if (record && !list.includes(record)) list[list.length - 1] = record
  const tabs =
    list.length > 1
      ? list
          .sort((a, b) => a.t0 - b.t0)
          .map((one): SidebarTab => ({
            flow: one.flow,
            title: one.title,
            mark: one.state === 'done' ? 'done' : one.gate ? 'waiting' : one.paused ? 'paused' : 'working',
            active: one.flow === flow,
          }))
      : undefined
  return { flow, record, tabs }
}

/** The workflow a chat's own flow.sh command is about: its id when it names one (a start prints it,
 * BRIDGE_FLOW_ID says it), else the folder whose current workflow it runs; null when neither. */
export function flowOfCommand(command: string, stdout: string): { flow: string } | { dir: string | null } | null {
  if (!/flow\.sh/.test(command)) return null
  const flow = /^FLOW=([\w][\w.-]{0,79})\s*$/m.exec(stdout)?.[1] ?? /BRIDGE_FLOW_ID=["']?([\w][\w.-]{0,79})/.exec(command)?.[1]
  if (flow) return { flow }
  return { dir: /BRIDGE_WORKDIR=["']?([^"'\s;]+)/.exec(command)?.[1] ?? null }
}
