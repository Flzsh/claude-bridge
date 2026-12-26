// What each of the three has used, read from where it is written down: Claude's
// by this plugin (status/usage.json), Codex's at the end of its newest session
// log, Gemini's from `agy usage` (asked at most every five minutes, and only
// when somebody looks).

import { agyPath } from './onpath'
import { spawn } from 'node:child_process'
import { open, readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import type { Girl } from '../../../core/cast'
import { codexUsage, geminiUsage, parseUsage, type Usage } from '../../../core/usage'

export type Readings = Record<Girl, Usage | null>
const TAIL = 256 * 1024
const GEMINI_EVERY = 5 * 60_000

async function endOf(file: string, bytes = TAIL): Promise<string> {
  const handle = await open(file, 'r')
  try {
    const { size } = await handle.stat()
    const length = Math.min(size, bytes)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, size - length)
    return buffer.toString('utf8')
  } finally {
    await handle.close()
  }
}

/** The newest Codex session logs over all sign-ins, newest first: the last days' folders only. */
async function codexLogs(home: string): Promise<{ file: string; at: number }[]> {
  const logs: { file: string; at: number }[] = []
  const roots = (await readdir(home).catch(() => [])).filter(name => /^\.codex(-[a-z0-9-]{1,40})?$/.test(name))
  const last = async (dir: string, n: number) => (await readdir(dir).catch(() => [])).filter(name => /^\d+$/.test(name)).sort().slice(-n)
  for (const root of roots) {
    const sessions = join(home, root, 'sessions')
    for (const year of await last(sessions, 1)) for (const month of await last(join(sessions, year), 1)) for (const day of await last(join(sessions, year, month), 2)) {
      const dir = join(sessions, year, month, day)
      for (const name of await readdir(dir).catch(() => [])) {
        if (!name.startsWith('rollout-') || !name.endsWith('.jsonl')) continue
        const at = await stat(join(dir, name)).then(info => info.mtimeMs, () => 0)
        logs.push({ file: join(dir, name), at })
      }
    }
  }
  return logs.sort((a, b) => b.at - a.at).slice(0, 8)
}

/** `agy usage --json`, with no window of its own; null when it is missing, signed out or slow. */
function askGemini(patience: number): Promise<string | null> {
  return new Promise(done => {
    const agy = agyPath()
    if (!agy) return done(null)
    const child = spawn(agy, ['usage', '--json'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    let text = ''
    const stop = setTimeout(() => child.kill(), patience)
    child.stdout.on('data', part => (text += part))
    child.on('error', () => {
      clearTimeout(stop)
      done(null)
    })
    child.on('close', code => {
      clearTimeout(stop)
      done(code === 0 ? text : null)
    })
  })
}

export class UsageReader {
  readonly now: Readings = { claude: null, gpt: null, gemini: null }
  private codex: { logs: { file: string; at: number }[]; at: number; looked: number } = { logs: [], at: 0, looked: 0 }
  private gemini = { asked: 0, asking: false }

  constructor(private readonly paths: { statusDir: string; runsDir: string; home?: string }, private readonly changed: () => void) {}

  async claude() {
    const next = parseUsage(await readFile(join(this.paths.statusDir, 'usage.json'), 'utf8').catch(() => ''))
    if (next && next.t !== this.now.claude?.t) this.put('claude', next)
  }

  async gpt() {
    // which logs are newest is looked up now and then; between, only a newest one that grew is read
    if (Date.now() - this.codex.looked > 20_000) this.codex = { logs: await codexLogs(this.paths.home ?? homedir()), at: this.codex.at, looked: Date.now() }
    const first = this.codex.logs[0]
    if (!first) return
    const time = await stat(first.file).then(info => info.mtimeMs, () => 0)
    if (time === this.codex.at) return
    this.codex.at = time
    // a job that failed at once wrote no count: the one before it did
    for (const { file } of this.codex.logs) {
      const next = codexUsage(await endOf(file).catch(() => ''))
      if (next) return this.put('gpt', next)
    }
  }

  /** The tokens of her last job; how many fit is not said anywhere, so no share is given. */
  private async lastGemini(): Promise<Usage['context']> {
    // the folders are named by their time; only a finished run of hers has out.json with its tokens
    const runs = (await readdir(this.paths.runsDir).catch(() => [])).sort().reverse().slice(0, 60)
    for (const name of runs) {
      try {
        const out = JSON.parse(await readFile(join(this.paths.runsDir, name, 'out.json'), 'utf8')) as { usage?: { total_tokens?: number } }
        const tokens = out.usage?.total_tokens
        if (typeof tokens === 'number' && tokens > 0) return { percent: null, tokens, window: null }
      } catch {
        // another AI's run, or one that did not finish
      }
    }
    return null
  }

  async geminiNow() {
    if (this.gemini.asking || Date.now() - this.gemini.asked < GEMINI_EVERY) return
    this.gemini = { asked: Date.now(), asking: true }
    try {
      // her last job is on this computer; how much of the plan is used has to come from Google, which can take long
      const context = await this.lastGemini(), t = Math.round(Date.now() / 1000)
      if (context) this.put('gemini', { ...(this.now.gemini ?? { five: null, week: null, t }), context })
      // an answer takes about three seconds, but some requests never get one: those are asked again
      let text: string | null = null
      for (const patience of agyPath() ? [10_000, 12_000, 25_000] : []) if ((text = await askGemini(patience))) break
      const next = text ? geminiUsage(text, Math.round(Date.now() / 1000)) : null
      if (next) this.put('gemini', { ...next, context })
    } finally {
      this.gemini.asking = false
    }
  }

  /** Someone looks at her: the newest there is. */
  look(who: Girl) {
    const read = who === 'claude' ? this.claude() : who === 'gpt' ? this.gpt() : this.geminiNow()
    void read.catch(() => undefined)
  }

  private put(who: Girl, usage: Usage) {
    this.now[who] = usage
    this.changed()
  }
}
