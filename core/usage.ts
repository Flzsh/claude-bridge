// What each of the three has used, in one shape: Claude's from the plugin,
// Codex's from its own session log, Gemini's from `agy usage`. Pure parsers;
// a figure nobody gives stays null and is never guessed.

/** A limit that fills up and starts again: used 0 to 100, and when it starts again (epoch seconds). */
export type Level = { used: number; resets: number | null }
/** `percent` is null where only the tokens are known, not how many fit. */
export type Context = { percent: number | null; tokens: number | null; window: number | null }
export type Usage = {
  five: Level | null
  week: Level | null
  /** How full her head is: the conversation she is in, or the last one. */
  context: Context | null
  /** Epoch seconds of the reading. */
  t: number
}

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const pct = (value: number) => Math.min(100, Math.max(0, value))
const when = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  const ms = typeof value === 'string' && value ? Date.parse(value) : NaN
  return Number.isFinite(ms) ? Math.round(ms / 1000) : null
}

/** A limit whose time has passed has started again: nothing of it is used that we know of. */
export function fresh(usage: Usage, now: number): Usage {
  const roll = (level: Level | null) => (level && level.resets !== null && level.resets <= now ? { used: 0, resets: null } : level)
  // a conversation of another day says nothing about how full she is now
  return { ...usage, five: roll(usage.five), week: roll(usage.week), context: now - usage.t > 12 * 3600 ? null : usage.context }
}

/** What the plugin writes when Claude Code measures the session. */
export function claudeUsage(measure: { context?: { tokens?: number; window?: number; percent?: number }; rateLimits?: readonly { kind: string; percentUsed: number; resetsAt?: string }[] }, t: number): Usage {
  const level = (kind: string): Level | null => {
    const one = measure.rateLimits?.find(limit => limit.kind === kind)
    return one ? { used: pct(one.percentUsed), resets: when(one.resetsAt) } : null
  }
  const context = measure.context
  const percent = num(context?.percent)
  return { five: level('five_hour'), week: level('seven_day'), context: percent === null ? null : { percent: pct(percent), tokens: num(context?.tokens), window: num(context?.window) }, t }
}

export function parseUsage(text: string): Usage | null {
  try {
    const raw = JSON.parse(text) as Usage
    if (num(raw.t) === null) return null
    const level = (value: Level | null | undefined): Level | null => (value && num(value.used) !== null ? { used: pct(value.used), resets: num(value.resets) } : null)
    const share = num(raw.context?.percent)
    const tokens = num(raw.context?.tokens)
    const context = share !== null || tokens !== null ? { percent: share === null ? null : pct(share), tokens, window: num(raw.context?.window) } : null
    return { five: level(raw.five), week: level(raw.week), context, t: raw.t }
  } catch {
    return null
  }
}

/** The last token count in a Codex session log (its end is enough). */
export function codexUsage(tail: string): Usage | null {
  const lines = tail.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!
    if (!line.includes('"token_count"')) continue
    try {
      const event = JSON.parse(line) as { timestamp?: string; payload?: { info?: { last_token_usage?: { total_tokens?: number }; model_context_window?: number } | null; rate_limits?: Record<string, { used_percent?: number; window_minutes?: number; resets_at?: number } | null> | null } }
      const limits = [event.payload?.rate_limits?.primary, event.payload?.rate_limits?.secondary].filter(one => one && num(one.used_percent) !== null)
      const pick = (long: boolean): Level | null => {
        const one = limits.find(limit => (limit!.window_minutes ?? 0) > 1440 === long)
        return one ? { used: pct(one.used_percent!), resets: num(one.resets_at) } : null
      }
      const tokens = num(event.payload?.info?.last_token_usage?.total_tokens)
      const window = num(event.payload?.info?.model_context_window)
      return { five: pick(false), week: pick(true), context: tokens !== null && window ? { percent: pct((tokens / window) * 100), tokens, window } : null, t: when(event.timestamp) ?? 0 }
    } catch {
      // cut off at the start of the tail: an earlier line will do
    }
  }
  return null
}

/** `agy usage`, as its plain table: group, limit, what is left, when it starts again. */
export function geminiUsage(text: string, t: number): Usage | null {
  let table = text
  try {
    const raw = JSON.parse(text) as { response?: unknown }
    if (typeof raw.response === 'string') table = raw.response
  } catch {
    // the plain table already
  }
  const level = (name: RegExp): Level | null => {
    for (const row of table.split('\n')) {
      const [group = '', limit = '', left = '', resets = ''] = row.split('\t')
      if (!/gemini/i.test(group) || !name.test(limit)) continue
      const value = parseFloat(left)
      if (Number.isFinite(value)) return { used: pct(100 - value), resets: when(resets.trim()) }
    }
    return null
  }
  const five = level(/five|5/i)
  const week = level(/week/i)
  return five || week ? { five, week, context: null, t } : null
}

const two = (n: number) => String(n).padStart(2, '0')
/** When a limit starts again, short: "14:05" today, "Tue 09:00" later. */
export function resetText(resets: number | null, now: number): string {
  if (resets === null || resets <= now) return ''
  const at = new Date(resets * 1000)
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`
  return resets - now < 20 * 3600 ? time : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]} ${time}`
}
export const tokensText = (n: number | null): string => (n === null ? '' : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n))
