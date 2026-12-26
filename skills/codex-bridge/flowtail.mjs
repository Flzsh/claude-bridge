// Follow a single Codex, Claude Code or Antigravity log while its runner is alive. The runner creates a
// stop marker after closing the log, so the last complete line can be read.
import { appendFileSync, closeSync, existsSync, openSync, readSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { setTimeout } from 'node:timers/promises'
import { bare, opens, patched, prepares, say, sayTool, told } from './say.mjs'

const [logPath, workdir, id] = process.argv.slice(2)
const flow = process.env.BRIDGE_FLOW_ID || undefined
const eventsPath = join(workdir, '.bridge', 'flow.jsonl')
const stop = join(dirname(logPath), 'flowtail.stop')
const interval = 500
const runner = Number(process.env.BRIDGE_RUNNER_PID) || 0
const pending = []
const buffer = Buffer.alloc(64 * 1024)
const decoder = new StringDecoder('utf8')
let offset = 0
let partial = ''
let nextLine = ''
// A script of several lines was started: further down it may turn out to write a file.
let script = 0
// It began with settings: the first line below that does something says what it is.
let looking = false
let lastEvent = -Infinity
let offline = false

const clip = (text, length) => [...text].slice(0, length).join('')

function queue(mark, text) {
  if (!text) return
  // A burst is sampled instead of replayed long after the work happened.
  if (pending.length === 3) pending.shift()
  pending.push([mark, text])
}

/** Claude Code writes one JSON event per line; true when this was one. */
function readEvent(raw) {
  if (!raw.startsWith('{"')) return false
  let event
  try { event = JSON.parse(raw) } catch { return false }
  // Antigravity's, as agyrun.mjs notes them
  if (event?.event === 'tool') {
    if (event.state === 'ACTIVE') queue('●', sayTool(event.name, event.input))
    else if (event.state === 'ERROR') queue('⎿', 'refused or failed')
    return true
  }
  if (typeof event?.type !== 'string') return false
  for (const part of Array.isArray(event.message?.content) ? event.message.content : []) {
    if (event.type === 'assistant' && part.type === 'tool_use') queue('●', sayTool(part.name, part.input))
    else if (event.type === 'assistant' && part.type === 'text') queue('✻', clip(told(part.text), 120))
    else if (event.type === 'user' && part.type === 'tool_result' && part.is_error) queue('⎿', 'refused or failed')
  }
  return true
}

function readLine(raw) {
  if (readEvent(raw)) return
  if (script > 0) script--
  const line = raw.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').trim()
  // Codex waits as long as it takes, and says it again and again
  const waits = /^ERROR: Reconnecting\W+waiting for network/.test(line)
  if (waits && !offline) queue('⎿', 'waiting for the network')
  if (line) offline = waits
  const previous = nextLine
  nextLine = ''
  if (line === 'exec' || line === 'codex') {
    nextLine = line
    script = 0
    looking = false
  }
  else if (line && previous === 'exec') {
    queue('●', say(line))
    script = opens(bare(line)) ? 400 : 0
    looking = script > 0 && prepares(bare(line))
  } else if (script > 0 && patched(line)) {
    script = 0
    if (pending.at(-1)?.[1] === 'Run a script') pending.pop()
    queue('●', patched(line))
  } else if (looking && line && !/^(?:succeeded|exited \d+) in\s/.test(line)) {
    // a quote closed and another opened at the end of the line before
    const next = line.replace(/^["']+(?=\$)/, '')
    if (prepares(next)) return
    looking = false
    if (pending.at(-1)?.[1] === 'Run a script') pending.pop()
    queue('●', say(next))
  } else if (line && previous === 'codex') queue('✻', clip(told(line), 120))
  else if (/^succeeded in\s/.test(line)) queue('⎿', 'ok')
  else {
    const exit = /^exited (\d+) in\s/.exec(line)
    if (exit) queue('⎿', `exit ${exit[1]}`)
  }
}

function readNewBytes() {
  let file
  try { file = openSync(logPath, 'r') } catch (error) {
    if (error.code === 'ENOENT') return
    throw error
  }
  try {
    let count
    do {
      count = readSync(file, buffer, 0, buffer.length, offset)
      offset += count
      const lines = (partial + decoder.write(buffer.subarray(0, count))).split('\n')
      partial = lines.pop() ?? ''
      for (const line of lines) readLine(line)
    } while (count === buffer.length)
  } finally {
    closeSync(file)
  }
}

function writePending() {
  if (pending.length === 0 || Date.now() - lastEvent < interval) return
  const now = Date.now()
  const event = { t: now / 1000, flow, id, log: pending.shift() }
  appendFileSync(eventsPath, `${JSON.stringify(event)}\n`)
  lastEvent = now
}

/** A runner that was ended by force leaves no stop marker: then the reader ends by itself. */
function runnerIsGone() {
  if (!runner) return false
  try { process.kill(runner, 0); return false } catch (error) { return error.code === 'ESRCH' }
}

for (let round = 1; !existsSync(stop); round++) {
  readNewBytes()
  writePending()
  if (round % 20 === 0 && runnerIsGone()) break
  await setTimeout(100)
}
readNewBytes()
const lastLine = partial + decoder.end()
if (lastLine) readLine(lastLine)
while (pending.length) {
  const delay = interval - (Date.now() - lastEvent)
  if (delay > 0) await setTimeout(delay)
  writePending()
}
