// The steps as they will run on this computer.
import type { Lane } from '../../../../core/flow'
import type { Lead, Step } from '../../../../core/workflow'

/** The part of an AI that is not set up here goes to one that is, as lead.mjs (fitSteps) shares it out. `able`: who can work
 * here; null: nobody has looked yet. */
export function fitted(parts: readonly Step[], lead: Lead, able: readonly Lead[] | null | undefined): readonly Step[] {
  if (!able?.includes(lead)) return parts
  const here = (one: Lane) => one === 'you' || able.includes(one)
  return parts.map(part => {
    const who = part.who.filter(here)
    if (part.kind !== 'build') return { ...part, who: who.length || part.kind === 'ask' ? who : [lead] }
    // Gemini cannot edit files
    const can = who.filter(one => one !== 'gemini')
    const other = ([lead, 'codex', 'claude'] as const).filter(one => one !== 'gemini' && here(one)).slice(0, 1)
    return { ...part, who: can.length ? can : other.length ? other : part.who }
  })
}
