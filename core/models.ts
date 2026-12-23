// What <plugin>/status/models.json says each account can run (written by skills/codex-bridge/models.mjs
// from the tools' own lists), as the choices the app and the console show. No version is typed by hand.

import { modelName } from './jobs'

export type Offered = { name: string; version: string; family: string; efforts: string[] }
export type Models = { codex: Record<string, Offered[]>; gemini: Offered[]; at: number }

/** The Codex family a job runs on when nobody chose: good value, and the newest version of it. */
export const DEFAULT_CODEX = 'sol'
/** Shown before any list was read. */
const FAMILIES = ['sol', 'astra']
/** Exact names typed into Bridge before it read the lists: each was its family's newest then. */
const TYPED: Record<string, string> = { 'gpt-6.2-sol': 'sol', 'gpt-6.2-astra': 'astra', 'gpt-6.1-sol': 'sol' }

const isName = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,60}$/.test(value)

function offered(value: unknown): Offered[] {
  const models = (value as { models?: unknown } | null)?.models
  if (!Array.isArray(models)) return []
  return models.flatMap(one =>
    one && isName(one.name)
      ? [{ name: one.name, version: String(one.version ?? ''), family: String(one.family ?? ''), efforts: Array.isArray(one.efforts) ? one.efforts.filter(isName) : [] }]
      : [],
  )
}

/** Reads the file's text; empty lists when it is missing or broken. */
export function parseModels(text: string | null): Models {
  const none: Models = { codex: {}, gemini: [], at: 0 }
  if (!text) return none
  try {
    const all = JSON.parse(text) as { codex?: Record<string, { at?: unknown }>; gemini?: { at?: unknown } | null }
    const codex = Object.fromEntries(Object.entries(all.codex ?? {}).map(([name, one]) => [name, offered(one)]))
    const times = [...Object.values(all.codex ?? {}), all.gemini].map(one => Number(one?.at)).filter(Number.isFinite)
    return { codex, gemini: offered(all.gemini), at: times.length ? Math.min(...times) : 0 }
  } catch {
    return none
  }
}

/** The newest version of a family on an account, or null. */
export function newest(models: readonly Offered[], family: string): Offered | null {
  const value = (one: Offered) => one.version.split('.').reduce((sum, part, i) => sum + Number(part) / 1000 ** i, 0)
  return models.filter(one => one.family === family && one.version).reduce<Offered | null>((best, one) => (!best || value(one) > value(best) ? one : best), null)
}

/**
 * What can be picked for Codex: the families first ("sol", always its newest version), then exact
 * names. `account` is the one jobs run on; without it (Claude picks per job) all accounts count.
 */
export function codexChoices(models: Models, account: string | null, current?: string): string[] {
  const own = account ? models.codex[account] : undefined
  const list = own?.length ? own : Object.values(models.codex).flat()
  const families = [...new Set(list.filter(one => one.family && one.version).map(one => one.family))].filter(family => /^[a-z]+$/.test(family))
  // the two everyone knows first, then the maker's own order
  const first = FAMILIES.filter(family => !families.length || families.includes(family))
  const choices = [...first, ...families.filter(family => !first.includes(family)), ...new Set(list.map(one => one.name))]
  return current && !choices.includes(current) ? [...choices, current] : choices
}

/** A choice as a person reads it: "Newest Astra (6.3)", "Sol 6.2". */
export function choiceName(models: Models, account: string | null, choice: string): string {
  const own = account ? models.codex[account] : undefined
  const now = newest(own?.length ? own : Object.values(models.codex).flat(), choice)
  return now ? `${modelName(choice)} (${now.version})` : modelName(choice)
}

/** A model picked in an older Bridge, when the names were typed by hand, as the family it stood for. */
export const fromTyped = (model: string): string => TYPED[model] ?? model
