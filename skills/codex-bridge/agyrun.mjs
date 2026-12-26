// Runs one Antigravity prompt for agy.sh and sees it through. Antigravity has no time limit of its
// own, and now and then a request of its never comes back: one that has gone silent is started
// again. When it ends without an answer because it asked for something headless mode refuses, it
// is told so once and goes on.
// Usage: node agyrun.mjs <run folder> <agy> [arguments for agy…]
// Reads <run folder>/prompt.txt; writes out.json (the result, as `agy --output-format json` gives
// it) and log.txt (one line per action, which flowtail.mjs shows in Bridge).
import { execFile, spawn } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { bashWords } from './words.mjs'

const [run, agy, ...args] = process.argv.slice(2)
const log = text => appendFileSync(join(run, 'log.txt'), text.endsWith('\n') ? text : text + '\n')
const scale = Number(process.env.BRIDGE_AGY_WAIT) || 1
/** How long it may stay silent, in ms: before it opens (normally 3 s), before its first word, while it uses a tool, while it thinks. Later tries have more patience, so a slow answer still comes through. */
const PATIENCE = { open: 15_000 * scale, start: 60_000 * scale, tool: 60_000 * scale, think: 150_000 * scale }
/** Before it opens nothing is asked yet, so trying again costs nothing; after that it does. */
const TRIES = { before: 5, after: 3 }
const GO_ON = 'That was refused: in this session commands and edits never run, and only files inside this folder (not .git) can be read. Use only your tools for reading, listing and searching files, and give your whole answer now.'

let child = null
function kill(one) {
  if (!one || one.exitCode !== null || one.signalCode !== null) return
  if (process.platform === 'win32') execFile(join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'taskkill.exe'), ['/PID', String(one.pid), '/T', '/F'], { windowsHide: true }, () => undefined)
  else one.kill('SIGKILL')
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { kill(child); process.exit(130) })

/** One start of agy: its result, or how it ended without one. */
function once(prompt, more, patience = { before: 1, after: 1 }) {
  return new Promise(resolve => {
    const words = ['-p', prompt, '--output-format', 'stream-json', ...more]
    // anything but a real program (a .cmd or a script) goes through bash, as agy.sh itself would start it
    const direct = process.platform !== 'win32' || /\.exe$/i.test(agy)
    const options = { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    const one = child = direct ? spawn(agy, words, options) : spawn(process.env.BRIDGE_SHELL || 'bash', bashWords(['-c', 'exec "$0" "$@"', agy, ...words]), options)
    let result = null
    let silent = false
    let opened = false
    let partial = ''
    let errors = ''
    let timer
    const wait = ms => {
      clearTimeout(timer)
      timer = setTimeout(() => { silent = true; kill(one) }, ms * (opened ? patience.after : patience.before))
    }
    wait(PATIENCE.open)
    const read = line => {
      let event
      try { event = JSON.parse(line) } catch { return void (line.trim() && log(line)) }
      opened = true
      const step = event.step_update
      const tool = step?.step_type === 'tool'
      if (event.event === 'result') result = event.result ?? null
      if (tool) log(JSON.stringify({ event: 'tool', state: step.state, name: step.tool_name, input: step.tool_info?.parameters, error: step.tool_info?.error?.message }))
      if (event.event === 'init' || step?.step_type === 'user_input') wait(PATIENCE.start)
      else wait(tool && step.state === 'ACTIVE' ? PATIENCE.tool : PATIENCE.think)
    }
    one.stdout.setEncoding('utf8').on('data', text => {
      const lines = (partial + text).split('\n')
      partial = lines.pop()
      lines.forEach(read)
    })
    one.stderr.setEncoding('utf8').on('data', text => { errors += text; log(text) })
    one.on('error', error => { clearTimeout(timer); resolve({ result: null, silent, opened, code: 1, errors: error.message }) })
    one.on('close', code => {
      // the last line first: reading it sets the timer once more
      if (partial) read(partial)
      clearTimeout(timer)
      resolve({ result, silent: silent && !result, opened, code: code ?? 1, errors })
    })
  })
}

const prompt = readFileSync(join(run, 'prompt.txt'), 'utf8')
let end
const silences = { before: 0, after: 0 }
for (;;) {
  end = await once(prompt, args, { before: 2 ** Math.floor(silences.before / 2), after: 2 ** silences.after })
  if (!end.silent) break
  const when = end.opened ? 'after' : 'before'
  const over = ++silences[when] >= TRIES[when]
  log(over ? `Antigravity went silent ${silences.before + silences.after} times` : 'Antigravity went silent: started again')
  if (over) break
}
for (let i = 0; i < 2 && end.result && !String(end.result.response ?? '').trim() && end.result.denied_actions?.length && end.result.conversation_id; i++) {
  const at = args.indexOf('--conversation')
  const rest = at < 0 ? args : [...args.slice(0, at), ...args.slice(at + 2)]
  const next = await once(GO_ON, [...rest, '--conversation', end.result.conversation_id])
  if (!next.result) break
  end = next
}
const failed = end.silent ? 'Antigravity did not answer. Try again in a minute, or run agy once to see whether it works' : end.errors.trim().split('\n').pop() || `agy ended with ${end.code}`
writeFileSync(join(run, 'out.json'), JSON.stringify(end.result ?? { status: 'ERROR', error: failed }))
process.exitCode = end.result ? 0 : end.code || 1
