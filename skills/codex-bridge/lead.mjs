// One workflow, conducted: it walks the owner's steps (workflow.json), asks each AI through its own
// command line (pyr.sh, agy.sh, claude.sh), and shows every step with flow.sh. The main AI decides
// (size, plan, merge, who builds what, the last check); this file only carries the words between
// them, waits at the reviews and passes on what the owner says. Nothing is committed or sent.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, join, relative, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { bashWords } from './words.mjs'

// Windows looks for a program first in the folder it is started in: one that lies in the project
// under the name of git must never be the one that runs.
process.env.NoDefaultCurrentDirectoryInExePath = '1'
const HERE = dirname(fileURLToPath(import.meta.url))
const WINDOWS = process.platform === 'win32'
const LEADS = ['claude', 'codex', 'gemini']
const SIZES = ['small', 'medium', 'large']
const NAME = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini' }
const LETTER = { claude: 'C', codex: 'X', gemini: 'G' }
const SCRIPT = { claude: 'claude.sh', codex: 'pyr.sh', gemini: 'agy.sh' }
const RESUME = { claude: 'CLAUDE_BRIDGE_RESUME', codex: 'CODEX_BRIDGE_RESUME', gemini: 'AGY_CONVERSATION' }
/** One answer may take this long; after it the run is ended. */
const TURN_MS = Number(process.env.BRIDGE_LEAD_TURN_MINUTES || 45) * 60_000

/** Not rmSync: Node.js 23.0 to 24.13.0 on Windows leaves the file and says nothing when its path has a letter outside ASCII (nodejs/node#61067). */
function remove(file) {
  try { unlinkSync(file) } catch { /* not there */ }
}

/** Ended by force, a script cannot say so itself: the record of a run whose script is gone is closed. */
function closeGoneRuns() {
  const runs = join(HERE, '..', '..', 'runs')
  let names = []
  try { names = readdirSync(runs).sort().reverse().slice(0, 20) } catch { return }
  for (const name of names) {
    const file = join(runs, name, 'status.json')
    try {
      const { pid, state } = JSON.parse(readFileSync(file, 'utf8'))
      if (state !== 'running' || !Number.isInteger(pid) || pid <= 0) continue
      try { process.kill(pid, 0); continue } catch (error) { if (error.code === 'EPERM') continue }
      // it may have ended by itself just now: what it wrote last counts
      const status = JSON.parse(readFileSync(file, 'utf8'))
      if (status.state !== 'running') continue
      writeFileSync(`${file}.tmp`, JSON.stringify({ ...status, state: 'failed', exit: 130, endedAt: Math.floor(Date.now() / 1000) }) + '\n')
      renameSync(`${file}.tmp`, file)
    } catch { /* another program is at it, or it is unreadable */ }
  }
}

// ------------------------------------------------------------ reading answers

/** The first JSON object in an answer that has one of these keys, or null. */
export function readJson(reply, keys) {
  const text = reply.slice(0, 200_000)
  let tries = 200
  for (let from = text.indexOf('{'); from >= 0 && tries-- > 0; from = text.indexOf('{', from + 1)) {
    let depth = 0
    let inside = false
    for (let i = from; i < text.length; i++) {
      const c = text[i]
      if (inside) {
        if (c === '\\') i++
        else if (c === '"') inside = false
      } else if (c === '"') inside = true
      else if (c === '{') depth++
      else if (c === '}' && --depth === 0) {
        try {
          const value = JSON.parse(text.slice(from, i + 1))
          if (value && typeof value === 'object' && keys.some(key => Object.hasOwn(value, key))) return value
        } catch {
          // not this one
        }
        break
      }
    }
  }
  return null
}

const flat = value => (typeof value === 'string' ? value : typeof value?.text === 'string' ? value.text : typeof value?.what === 'string' ? value.what : '').replace(/\s+/g, ' ').trim()
export const short = (text, length) => {
  const letters = [...text.replace(/\s+/g, ' ').trim()]
  return letters.length <= length ? letters.join('') : `${letters.slice(0, length - 1).join('').trimEnd()}…`
}
const listOf = (value, most) => (Array.isArray(value) ? value : []).map(flat).filter(Boolean).slice(0, most)
const firstLine = text => text.split(/\r?\n/).map(line => line.replace(/^[#>*\-\s]+/, '').trim()).find(line => line && !/^[`{[]/.test(line)) ?? ''

/** A plan as points and open choices; an answer without JSON is read line by line. */
export function readPlan(reply, by) {
  const data = readJson(reply, ['points'])
  const points = data && Array.isArray(data.points)
    ? data.points.map(one => ({ text: flat(one), from: (Array.isArray(one?.from) ? one.from : [by]).map(word => String(word).toLowerCase()).filter(word => LEADS.includes(word)) })).filter(one => one.text)
    : reply.split(/\r?\n/).filter(line => /^\s*(?:[-*•]|\d{1,2}[.)])\s+/.test(line)).map(line => ({ text: line.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, '').replace(/\*\*/g, '').trim(), from: [by] }))
  const plan = points.slice(0, 14).map(one => ({ text: one.text, from: one.from.length ? one.from : [by] }))
  return { points: plan.length ? plan : [{ text: short(reply, 400) || 'Do what was asked', from: [by] }], choices: listOf(data?.choices, 4) }
}

/** What a reviewer found; words without JSON count as one finding unless they say it is fine. */
export function readFindings(reply) {
  const data = readJson(reply, ['findings'])
  if (data) {
    return (Array.isArray(data.findings) ? data.findings : []).map(one => ({ where: short(typeof one?.where === 'string' ? one.where : '', 120), what: flat(one) })).filter(one => one.what).slice(0, 20)
  }
  return /\b(?:no (?:findings|issues|problems|bugs)|looks good|nothing to (?:fix|report))\b/i.test(reply) || !reply.trim() ? [] : [{ where: '', what: reply.trim().slice(0, 4000) }]
}

/** The status line of a runner, and the answer after it. */
export function readRun(stdout) {
  const lines = stdout.replace(/\r\n/g, '\n').split('\n')
  while (lines[0]?.startsWith('note: ')) lines.shift()
  const status = lines[0]?.startsWith('model=') ? lines.shift() : ''
  const field = key => new RegExp(`(?:^| )${key}=(\\S*)`).exec(status)?.[1] ?? ''
  return { exit: Number(field('exit') || 1), session: field('session'), run: field('run'), reply: lines.join('\n').trim() }
}

/** What flow.sh printed at a review: its answer, and the owner's words whole, whatever stands in them. */
export function readGate(stdout) {
  const text = stdout.replace(/\r\n/g, '\n')
  const at = text.search(/^TEXT=/m)
  return { answer: /^GATE=(\w+)/m.exec(at < 0 ? text : text.slice(0, at))?.[1] ?? '', text: at < 0 ? '' : text.slice(at + 5).trim() }
}

/** The steps as they can run here: an AI that is not signed in gives its part to one that is. */
export function fitSteps(steps, lead, here) {
  const missed = new Set()
  const out = steps.map(step => {
    const who = step.who.filter(one => one === 'you' || here.includes(one) || (missed.add(one), false))
    if (step.kind === 'build') {
      const can = who.filter(one => one === 'claude' || one === 'codex')
      return { ...step, who: can.length ? can : [lead, 'codex', 'claude'].filter(one => one !== 'gemini' && here.includes(one)).slice(0, 1) }
    }
    return { ...step, who: who.length || step.kind === 'ask' ? who : [lead] }
  })
  return { steps: out, missed: [...missed] }
}

// -------------------------------------------------------------- the conductor

/** The owner's notes in what flow.sh printed. */
const notesIn = stdout => stdout.replace(/\r\n/g, '\n').split(/^(?=STEER=|PAUSED=)/m).filter(one => one.startsWith('STEER=')).map(one => one.slice(6).trim()).filter(Boolean)

class Stopped extends Error {}
class TurnFailed extends Error {}

export class Conductor {
  constructor({ workdir, goal, lead, size, shell }) {
    Object.assign(this, { workdir, goal, lead, size, shell })
    this.flow = ''
    this.sessions = {}
    this.said = []
    this.last = []
    this.count = 0
    this.children = new Set()
    this.stopping = false
    this.plan = null
    this.reports = []
    this.builder = null
    this.base = null
    this.builtSince = 0
  }

  // ---- running things

  /** A script of this folder through the shell. */
  sh(script, args, { env = {}, limit = 0 } = {}) {
    return new Promise(resolve => {
      const child = spawn(this.shell, bashWords([join(HERE, script).replace(/\\/g, '/'), ...args]), {
        cwd: this.workdir, env: { ...process.env, BRIDGE_WORKDIR: this.workdir, BRIDGE_FLOW_ID: this.flow, ...env },
        windowsHide: true, detached: !WINDOWS, stdio: ['ignore', 'pipe', 'pipe'],
      })
      let stdout = ''
      let stderr = ''
      let late = false
      // what finds a runner again is its brief's own name; flow.sh starts nothing that could get away
      const entry = { child, key: script === 'flow.sh' ? '' : args[1] ?? '' }
      this.children.add(entry)
      const timer = limit ? setInterval(() => { late = true; void this.kill(entry) }, limit) : null
      child.stdout.setEncoding('utf8').on('data', text => { stdout += text })
      child.stderr.setEncoding('utf8').on('data', text => { stderr = (stderr + text).slice(-8000) })
      const end = code => {
        if (timer) clearInterval(timer)
        this.children.delete(entry)
        resolve({ code, stdout, stderr, late })
      }
      child.once('error', error => { stderr += String(error); end(127) })
      child.once('close', end)
    })
  }

  /** Ends a run with everything it started. */
  async kill(entry) {
    const { child, key } = entry
    if (!WINDOWS) {
      const send = signal => { try { process.kill(-child.pid, signal) } catch { /* gone */ } }
      send('SIGTERM')
      for (let i = 0; i < 50 && this.children.has(entry); i++) await sleep(100)
      if (this.children.has(entry)) send('SIGKILL')
      return
    }
    // Git Bash can put a program outside the Windows tree of its script: its group still has it.
    const members = key ? await new Promise(resolve => execFile(this.shell, bashWords(['-c', `
processes=$(ps -a) || exit
want=$(cygpath -u -- "$1")
while read -r pid ppid group winpid rest; do
  [[ $pid =~ ^[0-9]+$ && $pid == "$group" ]] || continue
  mapfile -d '' -t args 2>/dev/null < "/proc/$pid/cmdline" || continue
  for word in "\${args[@]}"; do [[ $word == "$1" || $word == "$want" ]] && { while read -r m p g w rest; do [[ $g == "$group" ]] && echo "$w"; done <<< "$processes"; break; }; done
done <<< "$processes"`, 'bridge-stop', key]), { windowsHide: true, timeout: 10_000 }, (error, out) => resolve(String(out ?? '').match(/\d+/g) ?? []))) : []
    const pids = [...new Set([String(child.pid), ...members])]
    await new Promise(resolve => execFile(join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'taskkill.exe'), [...pids.flatMap(pid => ['/PID', pid]), '/T', '/F'], { windowsHide: true }, () => resolve()))
    closeGoneRuns()
  }

  async show(...args) {
    const { code, stdout, stderr } = await this.sh('flow.sh', args, { env: { BRIDGE_FLOW_SKIP_CHECK: '1', BRIDGE_FLOW_LEAVE_STEERS: '1' } })
    if (code !== 0) console.error(`lead: flow.sh ${args[0]}: ${stderr.trim()}`)
    return stdout
  }

  /** Between two turns: waits out a pause, takes what the owner said, stops when asked to. */
  async attend() {
    for (;;) {
      this.halt()
      const { stdout } = await this.watched(this.sh('flow.sh', ['check']))
      this.halt()
      this.said.push(...notesIn(stdout))
      if (!/^PAUSED=still/m.test(stdout)) return
    }
  }

  /** A note left while a review is open is a change to what is reviewed: it answers it. */
  async noteAnswers(gate) {
    let names = []
    try { names = readdirSync(dirname(this.control('x'))) } catch { return }
    if (!names.some(name => /^steer-.*\.json$/.test(name))) return
    const notes = notesIn((await this.sh('flow.sh', ['check'])).stdout)
    if (notes.length) await this.sh('flow.sh', ['answer', 'steer', '--gate', gate, '--text', notes.join('\n')])
  }

  control(name) {
    return join(this.workdir, '.bridge', 'control', this.flow, name)
  }

  halt() {
    if (this.stopping || (this.flow && existsSync(this.control('stop.json')))) throw new Stopped()
  }

  /** Something that takes a while, ended early when the owner stops the workflow. `look` runs now and then meanwhile. */
  async watched(work, look) {
    const over = new AbortController()
    const guard = (async () => {
      for (;;) {
        await sleep(700, undefined, { signal: over.signal }).catch(() => undefined)
        if (over.signal.aborted) return
        if (this.stopping || existsSync(this.control('stop.json'))) {
          this.stopping = true
          await Promise.all([...this.children].map(one => this.kill(one)))
          return
        }
        await look?.()
      }
    })()
    try {
      return await work
    } finally {
      over.abort()
      await guard
    }
  }

  // ---- one answer from one AI

  words(who, role, task) {
    const others = LEADS.filter(one => one !== who).map(one => NAME[one]).join(' and ')
    return `You are ${NAME[who]}, working with ${others} on a task for one person. ${role} They follow the steps in a window and are asked there when something is theirs to decide, so don't ask them here. Do only what this message asks of you: start no other AI, and commit, push, publish or send nothing.

The task, in the person's own words:
"""
${this.goal}
"""
${this.said.length ? `\nWhat they added since, newest last (it outranks the plan where the two differ):\n${this.said.map(one => `- ${one}`).join('\n')}\n` : ''}
${task}
`
  }

  async turn(who, { title, done, role, task, phase, write = false, talk = false, summary, after = this.last }) {
    await this.attend()
    const id = `${who}-${++this.count}`
    const file = join(tmpdir(), `bridge-${this.flow}-${randomBytes(4).toString('hex')}.md`).replace(/\\/g, '/')
    writeFileSync(file, `${title[0].toUpperCase()}${title.slice(1)}\n\n${this.words(who, role, task)}`, { flag: 'wx', mode: 0o600 })
    try {
      const session = talk ? this.sessions[who] ?? '' : ''
      const result = await this.watched(this.sh(SCRIPT[who], [this.workdir, file, write ? 'workspace-write' : 'read-only'], {
        limit: TURN_MS,
        env: { BRIDGE_FLOW: 'on', BRIDGE_STEP: id, BRIDGE_STEP_TITLE: title, BRIDGE_AFTER: after.join(','), BRIDGE_PHASE: String(phase), [RESUME[who]]: session },
      }))
      this.halt()
      const run = readRun(result.stdout)
      if (result.late) {
        // ended by force, it could not close its step itself
        await this.show('step', id, who, 'failed', title, '--summary', 'took too long')
        throw new TurnFailed(`${NAME[who]} took longer than ${Math.round(TURN_MS / 60_000)} minutes`)
      }
      if (result.code !== 0 || run.exit !== 0 || !run.reply) {
        const why = /^Hint: (.+)$/m.exec(result.stdout)?.[1] ?? (run.reply.split('\n').filter(line => line && !line.startsWith('NO RESULT')).at(-1) || result.stderr.trim().split('\n').at(-1) || 'no answer')
        throw new TurnFailed(`${NAME[who]} could not answer: ${short(why, 260)}`)
      }
      if (talk && run.session) this.sessions[who] = run.session
      await this.show('step', id, who, 'done', done ?? title, '--summary', short(summary?.(run.reply) || firstLine(run.reply), 200))
      return { id, reply: run.reply }
    } finally {
      remove(file)
    }
  }

  /** The main AI's own turn: one conversation from the first to the last. */
  own(options) {
    return this.turn(this.lead, { talk: true, role: 'You are the main one: you decide how the work goes and answer for the result.', ...options })
  }

  // ---- the steps

  async sizing() {
    const { id, reply } = await this.own({
      title: 'sizing the work', done: 'sized the work', phase: 0,
      task: `First decide how much work this is. Look at the folder as far as you need to judge it; change nothing.
- small: a fix, a question, one or two files, no choice about the design, quick to check
- medium: a bounded change across a few files, some risk, a clear goal
- large: a new area or a redesign, many files, unclear wishes, or something that will be published
When unsure between two, take the smaller.

Answer with one JSON object and nothing else:
{"size": "small", "question": false, "why": "one short plain sentence, said to the person"}
"question" is true only when they want an answer and no file has to change. Then add "answer": what they want to know, in plain words, as short as the question allows, the answer itself first.`,
      summary: text => { const data = readJson(text, ['size']); return data ? `${data.size}${data.why ? ` · ${flat(data.why)}` : ''}` : '' },
    })
    const data = readJson(reply, ['size']) ?? {}
    this.last = [id]
    return { size: SIZES.includes(data.size) ? data.size : 'medium', question: data.question === true, answer: data.question === true && typeof data.answer === 'string' ? data.answer.trim() : '' }
  }

  planText(plan = this.plan) {
    return plan ? `The plan:\n${plan.points.map((one, i) => `${i + 1}. ${one.text}`).join('\n')}${plan.choices.length ? `\n\nOpen choices (unless the person said otherwise, take what you think best and say what you took):\n${plan.choices.map(one => `- ${one}`).join('\n')}` : ''}` : ''
  }

  async planning(step, phase, mergeFollows) {
    const after = this.last
    const ask = who => ({
      title: 'writing a plan', done: 'wrote a plan', phase, after,
      task: `Write your plan for it. Read what you need in the folder; change nothing.${step.who.length > 1 ? ' Others write theirs at the same time, and nobody has seen another\'s.' : ''}
At most 10 points, each one line: what changes, where, and how one can tell it works. Leave out what goes without saying. Name a choice only if it is really the person's to make.

Answer with one JSON object and nothing else:
{"points": ["…"], "choices": ["…"]}`,
      summary: text => { const plan = readPlan(text, who); return `${plan.points.length} points${plan.choices.length ? ` · ${plan.choices.length} choices` : ''}` },
    })
    const plans = await this.together(step.who, who => (who === this.lead ? this.own(ask(who)) : this.turn(who, { role: `${NAME[this.lead]} leads.`, ...ask(who) })), who => who === this.lead)
    const read = plans.map(({ who, reply }) => ({ who, plan: readPlan(reply, who) }))
    this.last = plans.map(one => one.id)
    if (read.length > 1 && !mergeFollows) return this.merging(read, phase)
    this.plans = read
    this.plan = read.find(one => one.who === this.lead)?.plan ?? read[0]?.plan ?? null
  }

  async merging(plans, phase, change = '') {
    const { id, reply } = await this.own({
      title: change ? 'changing the plan' : 'merging the plans', done: change ? 'changed the plan' : 'merged the plans', phase,
      task: `${change ? `The person read the plan and wants this changed:\n"""\n${change}\n"""\n\n${this.planText()}\n\nChange the plan so it does what they want, and leave the rest of it as it is.` : `Here are the plans, each written alone:

${plans.map(({ who, plan }) => `${NAME[who]}:\n${plan.points.map(one => `- ${one.text}`).join('\n')}${plan.choices.length ? `\nChoices: ${plan.choices.join(' / ')}` : ''}`).join('\n\n')}

Go through them item by item and make one plan: keep what is right, whoever wrote it, and leave out what is not. Your own has no advantage.`}
At most 12 points, one line each, in the order they are done. "from" names whose idea it was.

Answer with one JSON object and nothing else:
{"points": [{"text": "…", "from": ["claude", "gemini"]}], "choices": ["…"]}`,
      summary: text => { const plan = readPlan(text, this.lead); return `${plan.points.length} points${plan.choices.length ? ` · ${plan.choices.length} choices` : ''}` },
    })
    this.last = [id]
    this.plan = readPlan(reply, this.lead)
  }

  /** The owner's review. True to go on; a wish for a change comes back as words. */
  async review(title, phase, { yes, lines = [], summary = '', doneTitle }) {
    const had = this.said.length
    await this.attend()
    // said while the last answer was being written: it changes what would be shown now, so it comes first
    const late = this.said.splice(had)
    if (late.length) return { change: late.join('\n') }
    const id = `you-${++this.count}`
    for (const [mark, text] of lines) await this.show('say', id, mark, short(text, 600))
    const args = ['gate', id, title, '--phase', String(phase), '--after', this.last.join(','), ...(summary ? ['--summary', summary] : []), ...(yes ? ['--no-auto'] : []), ...(doneTitle ? ['--done-title', doneTitle] : [])]
    const look = () => this.noteAnswers(id)
    let { stdout } = await this.watched(this.sh('flow.sh', args), look)
    while (readGate(stdout).answer === 'waiting') {
      this.halt()
      stdout = (await this.watched(this.sh('flow.sh', ['wait', id]), look)).stdout
    }
    this.halt()
    this.last = [id]
    const { answer, text } = readGate(stdout)
    if (answer === 'steer') return { change: text || 'Change it' }
    if (answer === 'approve' || answer === 'auto') return { go: true }
    if (answer === 'decline') return { go: false }
    throw new TurnFailed('the review could not be shown')
  }

  planLines() {
    const { points, choices } = this.plan ?? { points: [], choices: [] }
    return [...points.map(one => ['#', `${one.text.replace(/\|/g, '/')}|${one.from.map(who => LETTER[who]).join(' ')}`]), ...choices.map((one, i) => ['?', `${String.fromCharCode(65 + i)}|${one}`])]
  }

  /** A review in the middle: of the plan while nothing is built, of the build after. */
  async deciding(phase, yes) {
    for (;;) {
      const built = this.reports.length > 0
      const files = built ? this.changed() : []
      const answer = await this.review(built ? 'review the build' : 'review the plan', phase, {
        yes, lines: built ? [['h', firstLine(this.reports.at(-1).text) || 'Built'], ...files.slice(0, 10).map(one => ['…', one])] : this.planLines(),
        summary: built ? `${files.length} files changed` : `${this.plan?.points.length ?? 0} points${this.plan?.choices.length ? ` · ${this.plan.choices.length} choices` : ''}`,
      })
      if (!answer.change) return answer.go
      if (built) {
        this.said.push(answer.change)
        await this.mend(`The person looked at what was built and wants this changed:\n"""\n${answer.change}\n"""`, phase, 'making the change', 'made the change')
      } else {
        await this.merging([], phase, answer.change)
        this.said.push(answer.change)
      }
    }
  }

  async building(step, phase) {
    this.markBase()
    const [first] = step.who
    if (!first) throw new TurnFailed('Nobody here can edit files: sign in to Codex or Claude Code')
    let parts = [{ who: this.lead !== 'gemini' && step.who.includes(this.lead) ? this.lead : first, brief: '' }]
    if (step.who.length > 1) parts = await this.sharing(step, phase)
    for (const part of parts) {
      const one = await this.build(part, phase, step.who)
      this.reports.push({ who: one.who, text: one.reply })
      this.builder = one.who
      this.last = [one.id]
    }
  }

  async sharing(step, phase) {
    const rule = step.codex === 'all'
      ? 'Codex takes the parts behind the scenes, Claude what a person sees'
      : this.lead === 'codex' ? 'Codex builds, and Claude takes one bounded block, best something a person sees' : 'Codex takes one bounded block with clear checks, Claude the rest'
    const { id, reply } = await this.own({
      title: 'sharing out the build', done: 'shared out the build', phase,
      task: `${this.planText()}

Share the build between Claude and Codex. ${rule}. They work one after the other in this folder, and the second sees what the first left. Neither knows this conversation, so each brief says what to build, which files it may touch, and how to check it. If sharing would cost more than it brings, give all of it to one and leave "second" null.

Answer with one JSON object and nothing else:
{"first": {"who": "codex", "brief": "…"}, "second": {"who": "claude", "brief": "…"}}`,
      summary: text => { const data = readJson(text, ['first']); return [data?.first, data?.second].filter(one => one?.who).map(one => NAME[one.who] ?? '').join(', then ') },
    })
    this.last = [id]
    const data = readJson(reply, ['first'])
    const parts = [data?.first, data?.second].filter(one => one && step.who.includes(one.who)).map(one => ({ who: one.who, brief: typeof one.brief === 'string' ? one.brief : '' }))
    if (parts.length === 2 && parts[0].who === parts[1].who) parts.pop()
    return parts.length ? parts : [{ who: step.who[0], brief: '' }]
  }

  async build({ who, brief }, phase, builders) {
    const before = this.reports.at(-1)
    const task = `${this.planText()}
${brief ? `\nYour part of it:\n${brief}\n` : ''}${before ? `\n${NAME[before.who]} has just built the first part, in this folder. What it reports:\n"""\n${before.text.slice(0, 6000)}\n"""\n` : ''}
Build it now in this folder. Keep to what was asked and to the style of what is there. Then check it: run its tests, or try it, as far as you can here.

Answer in at most 12 lines. The first line is one plain sentence for the person on what now works. Then the files you changed, what you checked and how it went, and anything unfinished or uncertain.`
    const options = { title: 'building', done: 'built it', phase, write: true, task }
    try {
      return { who, ...(await (who === this.lead ? this.own(options) : this.turn(who, { role: `${NAME[this.lead]} leads; you build.`, ...options }))) }
    } catch (error) {
      // only one the owner gave this step to, or the main one: whom they left out stays out
      const other = ['codex', 'claude'].find(one => one !== who && this.here.includes(one) && (builders.includes(one) || one === this.lead))
      if (!(error instanceof TurnFailed) || !other) throw error
      // its place is taken by the other one who can edit files
      console.error(`lead: ${error.message}; ${NAME[other]} takes it`)
      const options2 = { ...options, title: `building in place of ${NAME[who]}` }
      return { who: other, ...(await (other === this.lead ? this.own(options2) : this.turn(other, { role: `${NAME[this.lead]} leads; you build.`, ...options2 }))) }
    }
  }

  /** Changes to what is built, by whoever may edit: the main one if it can, else who built last. */
  async mend(words, phase, title, done) {
    const who = this.lead !== 'gemini' ? this.lead : this.builder ?? ['codex', 'claude'].find(one => this.here.includes(one))
    if (!who) throw new TurnFailed('Nobody here can edit files: sign in to Codex or Claude Code')
    const options = {
      title, done, phase, write: true,
      task: `${words}

Work on what is in this folder. Then check it again as far as you can here.

Answer in at most 12 lines: first one plain sentence for the person on what changed, then what you left as it was and why.`,
    }
    const { id, reply } = await (who === this.lead ? this.own(options) : this.turn(who, { role: `${NAME[this.lead]} leads; you build.`, ...options }))
    this.reports.push({ who, text: reply })
    this.last = [id]
    await this.readDiff()
  }

  async checking(step, phase) {
    for (let round = 1; round <= (step.rounds ?? 1); round++) {
      const files = this.changed()
      const diff = this.diff()
      const after = this.last
      const ask = {
        title: round === 1 ? 'reviewing the build' : 'reviewing it again', done: 'reviewed it', phase, after,
        task: `${this.planText()}

What was built, as the builder tells it:
"""
${this.reports.map(one => `${NAME[one.who]}: ${one.text}`).join('\n\n').slice(-8000)}
"""
${files.length ? `\nFiles changed: ${files.slice(0, 60).join(', ')}\n` : ''}${diff ? `\nThe changes (they may include some that were there before):\n\`\`\`diff\n${diff}\n\`\`\`\n` : ''}
Review it. Read the files themselves; change nothing. Look for what is wrong, what was asked and is missing, and where a person using it would stumble. Report only what you can point at; a matter of taste is not a finding.

Answer with one JSON object and nothing else:
{"findings": [{"where": "file:line", "what": "what is wrong, and what happens because of it"}]}
An empty list means it is right.`,
        summary: text => { const found = readFindings(text); return found.length ? `${found.length} ${found.length === 1 ? 'finding' : 'findings'}: ${found[0].what}` : 'nothing to fix' },
      }
      const reviews = await this.together(step.who, who => (who === this.lead ? this.own(ask) : this.turn(who, { role: `${NAME[this.lead]} leads; you review.`, ...ask })), () => false)
      if (!reviews.length) {
        // nobody who was asked could answer: the main one reads it, so nothing passes unread
        if (step.who.includes(this.lead)) throw new TurnFailed('Nobody could review the build')
        reviews.push({ who: this.lead, ...(await this.own(ask)) })
      }
      this.last = reviews.map(one => one.id)
      const found = reviews.flatMap(({ who, reply }) => readFindings(reply).map(one => ({ who, ...one })))
      if (!found.length) return
      await this.mend(`The reviews are in. These are opinions to judge, not orders:
${found.map(one => `- ${NAME[one.who]}${one.where ? `, ${one.where}` : ''}: ${one.what}`).join('\n')}

Look at each one in the files. Fix what is right; leave what is not, and say why.`, phase, 'fixing what the review found', 'fixed what the review found')
    }
  }

  async shipping(phase) {
    let tries = 0
    for (;;) {
      const { id, reply } = await this.own({
        title: 'checking the result', done: 'checked the result', phase, write: this.lead !== 'gemini',
        task: `The last check is yours. Go by the files, not by what anyone reported: does this do what the person asked? Run its tests or try it as far as you can here. Change nothing now.

What was reported:
"""
${this.reports.slice(-3).map(one => `${NAME[one.who]}: ${one.text}`).join('\n\n').slice(-5000)}
"""
${this.lead === 'gemini' && this.diff() ? `\nThe changes:\n\`\`\`diff\n${this.diff()}\n\`\`\`\n` : ''}
Answer with one JSON object and nothing else:
{"works": true, "summary": "one plain sentence for the person: what they have now", "left": ["what is missing, unproven or worth knowing"]}
Say "works": false only if something that was asked for is missing or broken.`,
        summary: text => flat(readJson(text, ['works', 'summary'])?.summary),
      })
      this.last = [id]
      const data = readJson(reply, ['works', 'summary']) ?? {}
      const summary = flat(data.summary) || firstLine(reply) || 'The work is done'
      const left = listOf(data.left, 6)
      if (data.works === false && tries++ < 1) {
        await this.mend(`Your check found that it does not do yet what was asked:\n${[summary, ...left].map(one => `- ${one}`).join('\n')}\n\nPut that right.`, phase, 'putting it right', 'put it right')
        continue
      }
      const files = this.changed()
      const answer = await this.review('look at the result', phase, {
        yes: true, doneTitle: 'took the result',
        lines: [['h', summary], ...left.map(one => ['?', `·|${one}`]), ...files.slice(0, 10).map(one => ['…', one])],
        summary: `${files.length} ${files.length === 1 ? 'file' : 'files'} changed`,
      })
      if (answer.go) return { summary }
      if (answer.change === undefined) return { summary: 'You said no. What was built is still in the folder', refused: true }
      this.said.push(answer.change)
      tries = 1
      await this.mend(`The person looked at the result and wants this changed:\n"""\n${answer.change}\n"""`, phase, 'making the change', 'made the change')
    }
  }

  /** Several AIs at once. One that fails is left out, unless the work needs it. */
  async together(who, ask, needed) {
    const answers = await Promise.all(who.map(async one => {
      try {
        return { who: one, ...(await ask(one)) }
      } catch (error) {
        if (!(error instanceof TurnFailed)) return { error }
        if (needed(one)) return { error }
        console.error(`lead: ${error.message}`)
        return null
      }
    }))
    const bad = answers.find(one => one?.error)
    if (bad) throw bad.error
    return answers.filter(Boolean)
  }

  // ---- what changed in the folder

  /** What git says; '' when it has nothing to say (it ends with 1), null when it could not say all of it: too slow, too much, or no git. */
  git(...args) {
    // it only looks: what is missing is not fetched
    const env = { ...process.env, GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1' }
    return new Promise(resolve => execFile('git', args, { cwd: this.workdir, env, windowsHide: true, timeout: 20_000, maxBuffer: 8 * 1024 * 1024 }, (error, out) => resolve(!error ? String(out) : error.code === 1 && !error.killed ? '' : null)))
  }
  markBase() {
    if (this.builtSince) return
    this.builtSince = Date.now() - 1000
  }
  /** Files written since the build began, newest first. */
  changed() {
    if (!this.builtSince) return []
    const out = []
    let seen = 0
    const walk = (dir, depth) => {
      if (depth > 8) return
      let entries = []
      try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
      for (const entry of entries) {
        if (seen++ > 20_000) return
        if (entry.isSymbolicLink() || /^(?:\.git|\.bridge|node_modules|\.venv|__pycache__|dist|build|target)$/.test(entry.name)) continue
        const file = join(dir, entry.name)
        if (entry.isDirectory()) walk(file, depth + 1)
        else {
          try {
            const { mtimeMs } = statSync(file)
            if (mtimeMs >= this.builtSince) out.push({ file: relative(this.workdir, file).replace(/\\/g, '/'), mtimeMs })
          } catch { /* just gone */ }
        }
      }
    }
    walk(this.workdir, 0)
    return out.sort((a, b) => b.mtimeMs - a.mtimeMs).map(one => one.file)
  }
  diff() {
    return this.diffText ?? ''
  }
  /** Git takes orders from the folder's own .git, and an unpacked archive from somebody else brings one along: whatever could start a program there is off. */
  async readDiff() {
    this.diffText = ''
    if (!this.builtSince) return
    const off = ['core.fsmonitor=false', 'core.hooksPath=/dev/null']
    // the filters the folder names itself, also for this worktree or in a file it includes; the owner's own (git-lfs) stay on
    const filters = await this.git('config', '--show-scope', '--includes', '--name-only', '--get-regexp', '^filter\\.')
    // not told all of them (a git older than 2.26 does not know the question): then the reviewers have the files alone
    if (filters === null) return
    for (const line of filters.split('\n')) {
      const name = /^(?:local|worktree)\t(.+)$/s.exec(line)?.[1]
      if (name) off.push(`${name}=${name.endsWith('.required') ? 'false' : ''}`)
    }
    // nor can a name be switched off that has a = in it, or that is no proper text
    if (off.some(one => one.split('=').length > 2 || one.includes('\ufffd'))) return
    const text = await this.git(...off.flatMap(one => ['-c', one]), 'diff', '--no-color', '--no-ext-diff', '--no-textconv', 'HEAD')
    this.diffText = text && text.trim() ? (text.length > 40_000 ? `${text.slice(0, 40_000)}\n(cut here)` : text) : ''
  }

  // ---- from the first to the last

  async run() {
    const title = short(this.goal.split(/\r?\n/).find(line => line.trim()) ?? 'a task', 70)
    const started = await this.sh('flow.sh', ['start', title, '--lead', this.lead, ...(this.size ? ['--size', this.size] : [])], { env: { BRIDGE_FLOW_ID: undefined } })
    this.flow = /^FLOW=(\S+)/m.exec(started.stdout)?.[1] ?? ''
    if (!this.flow) throw new Error(`could not start the flow: ${started.stderr.trim()}`)
    console.log(`FLOW=${this.flow}\nLEAD=${this.lead}`)
    mkdirSync(dirname(this.control('lead.json')), { recursive: true })
    writeFileSync(this.control('lead.json'), JSON.stringify({ pid: process.pid, lead: this.lead, t: Date.now() / 1000 }))
    const ends = async summary => {
      await this.show('end', '--summary', short(summary, 300))
      console.log(summary)
    }
    let phase = 0
    try {
      await this.show('step', 'ask', 'you', 'done', 'asked', '--summary', short(this.goal, 400), '--phase', '0')
      this.last = ['ask']
      this.here = await whoIsHere(this.shell)
      if (!this.here.includes(this.lead)) throw new TurnFailed(SIGN_IN[this.lead])
      const sized = this.size ? { size: this.size, question: false } : await this.sizing()
      if (!this.size) await this.show('size', sized.size)
      if (sized.question) {
        let { id, reply } = { id: `${this.lead}-${this.count + 1}`, reply: sized.answer }
        if (reply) await this.show('step', id, this.lead, 'done', 'answered', '--summary', short(firstLine(reply), 200), '--after', this.last.join(','), '--phase', '1')
        else ({ id, reply } = await this.own({ title: 'answering', done: 'answered', phase: 1, task: 'Answer the person. Read what you need in the folder; change nothing. Plain words, as short as the question allows, the answer itself in the first line.' }))
        // the answer is read right there, not only under Result
        const lines = reply.split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 14)
        for (const [i, line] of lines.entries()) await this.show('say', id, i ? '…' : 'h', short(line, 600))
        return await ends(firstLine(reply) || 'Answered')
      }
      const own = await this.sh('flow.sh', ['steps', sized.size, '--lead', this.lead, '--json'])
      const { steps, missed } = fitSteps(JSON.parse(own.stdout).steps, this.lead, this.here)
      if (missed.length) console.error(`lead: not signed in here: ${missed.map(one => NAME[one]).join(', ')}`)
      for (phase = 1; phase < steps.length; phase++) {
        const step = steps[phase]
        await this.readDiff()
        if (step.kind === 'plan') await this.planning(step, phase, steps[phase + 1]?.kind === 'merge')
        else if (step.kind === 'merge') { if ((this.plans?.length ?? 0) > 1) await this.merging(this.plans, phase) }
        else if (step.kind === 'build') await this.building(step, phase)
        else if (step.kind === 'review') { if (this.reports.length) await this.checking(step, phase) }
        const gate = step.kind === 'decide' ? step.gate ?? 'timed' : step.kind === 'ship' ? 'none' : step.gate ?? 'none'
        if (gate !== 'none' && !(await this.deciding(phase, gate === 'yes'))) return await ends(this.reports.length ? 'You said no. What was built is still in the folder' : 'You said no, so nothing was built')
        if (step.kind === 'ship') {
          await this.readDiff()
          return await ends((await this.shipping(phase)).summary)
        }
      }
      await ends('Done')
    } catch (error) {
      if (error instanceof Stopped) {
        await this.closeOpen()
        return await ends('Stopped by you. What was built so far is still in the folder')
      }
      await this.show('step', `stopped-${++this.count}`, this.lead, 'failed', 'could not go on', '--summary', short(error.message, 300), '--after', this.last.join(','), '--phase', String(phase))
      await ends(short(error.message, 300))
      process.exitCode = 1
    } finally {
      remove(this.control('lead.json'))
      remove(this.control('stop.json'))
    }
  }

  /** Steps cut off by a stop are closed, so nothing seems to go on. */
  async closeOpen() {
    const open = new Map()
    for (const line of readFileSync(join(this.workdir, '.bridge', 'flow.jsonl'), 'utf8').split('\n')) {
      try {
        const event = JSON.parse(line)
        if (event.flow !== this.flow || !event.id) continue
        const known = open.get(event.id) ?? {}
        open.set(event.id, { lane: event.lane ?? known.lane, title: event.title ?? known.title, state: event.state ?? known.state, kind: event.kind ?? known.kind })
      } catch { /* a line being written */ }
    }
    for (const [id, one] of open) if ((one.state === 'running' || one.state === 'waiting') && one.lane) await this.show('step', id, one.lane, 'failed', one.title ?? 'stopped', '--summary', 'stopped by you')
  }
}

// ------------------------------------------------------------------ who is here

export const SIGN_IN = {
  claude: 'Claude Code\'s command line is not signed in on this computer: run claude in a terminal once and sign in',
  codex: 'Codex is not signed in on this computer: run codex login in a terminal once',
  gemini: 'Antigravity (Gemini) is not on this computer: install it and run agy once to sign in',
}

const onPath = name => (process.env.PATH ?? '').split(delimiter).some(dir => dir && (WINDOWS ? ['.exe', '.cmd', ''] : ['']).some(end => existsSync(join(dir, name + end))))

/** The AIs that can work on this computer without a chat of their own. */
export async function whoIsHere(shell) {
  const home = homedir()
  const codex = Boolean(process.env.CODEX_BIN) || readdirSync(home).some(name => (name === '.codex' || name.startsWith('.codex-')) && existsSync(join(home, name, 'auth.json')))
  const gemini = Boolean(process.env.AGY_BIN) || onPath('agy') || (process.env.LOCALAPPDATA ? existsSync(join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe')) : false)
  const claude = await new Promise(resolve => execFile(shell, bashWords([join(HERE, 'claude.sh').replace(/\\/g, '/'), '--check']), { windowsHide: true, timeout: 20_000 }, (error, out) => resolve(/^CLAUDE=ready/m.test(String(out ?? '')))))
  return LEADS.filter(one => ({ claude, codex, gemini })[one])
}

async function main() {
  if (process.argv[2] === '--who') return void console.log(`HERE=${(await whoIsHere(process.env.BRIDGE_SHELL || 'bash')).join(',')}`)
  const [folder, file, ...rest] = process.argv.slice(2)
  // whole, whatever was typed: the scripts run inside it and are given it once more
  const workdir = resolve(folder ?? '.').replace(/\\/g, WINDOWS ? '/' : '\\')
  const options = {}
  for (let i = 0; i < rest.length; i += 2) options[rest[i]] = rest[i + 1]
  const shell = process.env.BRIDGE_SHELL || 'bash'
  if (!statSync(workdir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`folder not found: ${workdir}`)
  const goal = readFileSync(file, 'utf8').trim()
  if (!goal) throw new Error('the task file is empty')
  if (options['--lead'] && !LEADS.includes(options['--lead'])) throw new Error('--lead must be claude, codex or gemini')
  if (options['--size'] && !SIZES.includes(options['--size'])) throw new Error('--size must be small, medium or large')
  const picked = await new Promise(resolve => execFile(shell, bashWords([join(HERE, 'flow.sh').replace(/\\/g, '/'), 'steps', 'small', '--json']), { windowsHide: true }, (error, out) => { try { resolve(JSON.parse(String(out)).lead) } catch { resolve('claude') } }))
  const conductor = new Conductor({ workdir, goal, shell, lead: options['--lead'] ?? picked, size: options['--size'] })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { conductor.stopping = true })
  await conductor.run()
}

// Run, not imported by its test. By their real places: the folder may have been reached through a link (a linked ~/.claude).
if (process.argv[1] && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))) {
  main().catch(error => {
    console.error(`lead: ${error.message}`)
    process.exitCode = 1
  })
}
