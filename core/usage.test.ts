import { describe, expect, test } from 'claude-code/testing'
import { claudeUsage, codexUsage, fresh, geminiUsage, parseUsage, resetText, tokensText } from './usage'

describe('usage', () => {
  test('Claude: both limits and the context', () => {
    const u = claudeUsage({ context: { tokens: 84000, window: 1000000, percent: 8.4 }, rateLimits: [{ kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-12-22T17:00:00Z' }, { kind: 'seven_day', percentUsed: 7 }] }, 100)
    expect(u.five).toEqual({ used: 23.5, resets: 1797958800 })
    expect(u.week).toEqual({ used: 7, resets: null })
    expect(u.context?.percent).toBe(8.4)
    expect(parseUsage(JSON.stringify(u))).toEqual(u)
  })
  test('what is not given stays empty', () => {
    expect(claudeUsage({}, 1)).toEqual({ five: null, week: null, context: null, t: 1 })
    expect(parseUsage('{')).toBe(null)
    expect(codexUsage('nothing here')).toBe(null)
    expect(geminiUsage('not signed in', 1)).toBe(null)
  })
  test('Codex: the last count in the log, limits by their length', () => {
    const line = (used: number) => JSON.stringify({ timestamp: '2026-12-22T10:00:00Z', payload: { type: 'token_count', info: { last_token_usage: { total_tokens: 95000 }, model_context_window: 475000 }, rate_limits: { primary: { used_percent: used, window_minutes: 300, resets_at: 1797165000 }, secondary: { used_percent: 2, window_minutes: 10080, resets_at: 1797666286 } } } })
    const u = codexUsage(`t":1}}\n${line(4)}\n${line(9)}\n{"type":"other"}\n`)
    expect(u?.five).toEqual({ used: 9, resets: 1797165000 })
    expect(u?.week?.used).toBe(2)
    expect(u?.context?.percent).toBe(20)
  })
  test('Gemini: only her own rows, left turned into used', () => {
    const table = 'Gemini Models\tWeekly Limit Remaining\t88%\t2026-12-29T12:40:16Z\nGemini Models\tFive Hour Limit Remaining\t100%\t2026-12-22T17:40:16Z\nClaude and GPT models\tWeekly Limit Remaining\t10%\t\n'
    expect(geminiUsage(table, 5)?.week?.used).toBe(12)
    expect(geminiUsage(JSON.stringify({ response: table }), 5)?.five?.used).toBe(0)
  })
  test('a limit whose time has come starts again', () => {
    const u = { five: { used: 80, resets: 50 }, week: { used: 30, resets: 500 }, context: null, t: 1 }
    expect(fresh(u, 100).five).toEqual({ used: 0, resets: null })
    expect(fresh(u, 100).week?.used).toBe(30)
  })
  test('short words', () => {
    expect(resetText(null, 1)).toBe('')
    expect(/^\d\d:\d\d$/.test(resetText(1000 + 3600, 1000))).toBe(true)
    expect(/^[A-Z][a-z]{2} \d\d:\d\d$/.test(resetText(1000 + 90000, 1000))).toBe(true)
    expect(tokensText(84000)).toBe('84K')
    expect(tokensText(1200000)).toBe('1.2M')
  })
})
