#!/usr/bin/env bash
# Tests for lead.sh with a made-up Claude, Codex and Gemini: whole workflows, each led by another
# one, with a change at a review, a note on the way, a stop, and one who is not signed in.
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "${temp:?}"' EXIT
mkdir -p "$temp/plugin/skills" "$temp/home/.codex" && cp -r "$here" "$temp/plugin/skills/codex-bridge"
if command -v cygpath >/dev/null 2>&1; then ROOT="$(cygpath -am "$temp")"; SH="$(cygpath -am "$BASH")"; case "$SH" in *.exe) ;; *) SH="$SH.exe" ;; esac; else ROOT="$temp"; SH="$BASH"; fi

# One program plays all three: what it answers depends on what it is asked.
cat > "$temp/fake.cjs" <<'JS'
const fs = require('fs')
const [who, ...args] = process.argv.slice(2)
const signedOut = (process.env.SIGNED_OUT || '').split(',')
if (who === 'claude' && args[0] === 'auth') { console.log(JSON.stringify({ loggedIn: !signedOut.includes('claude') })); process.exit(0) }
if (args.includes('workspace-trust')) { console.log('{"trusted":false}'); process.exit(0) }
if (who === 'codex' && args[0] !== 'exec') process.exit(1)
const prompt = who === 'gemini' ? args[args.indexOf('-p') + 1] : fs.readFileSync(0, 'utf8')
const mode = process.env.MODE
const book = process.env.BOOK
const write = who === 'claude' ? args.includes('acceptEdits') : who === 'codex' ? args.join(' ').includes('workspace-write') : false
const resumed = who === 'claude' ? args.includes('--resume') : who === 'codex' ? args.includes('resume') : args.includes('--conversation')
const has = text => prompt.includes(text)
const kind = has('First decide how much work') ? 'size' : has('Answer the person.') ? 'answer' : has('Write your plan') ? 'plan' : has('make one plan') ? 'merge' : has('Change the plan so') ? 'replan'
  : has('Share the build') ? 'share' : has('Build it now') ? 'build' : has('Review it. Read the files') ? 'review' : has('The last check is yours') ? 'check' : has('The reviews are in') ? 'mend' : has('wants this changed') ? 'change' : 'other'
fs.appendFileSync(book, JSON.stringify({ who, kind, write, resumed, prompt }) + '\n')
const told = kind => fs.readFileSync(book, 'utf8').trim().split('\n').map(line => JSON.parse(line)).filter(one => one.kind === kind).length
const json = value => 'Here it is:\n```json\n' + JSON.stringify(value) + '\n```'
const answers = {
  size: () => json({ size: 'medium', question: /question|quick/.test(mode), why: 'a few files', ...(mode === 'quick' ? { answer: 'Nought.\nNothing is there yet.' } : {}) }),
  answer: () => 'It gives nought.\nBecause {nothing} is there yet.',
  plan: () => json({ points: ['a point by ' + who, 'one | more'], choices: who === 'gemini' ? ['round or square?'] : [] }),
  merge: () => json({ points: [{ text: 'both together', from: ['claude', 'gemini'] }], choices: ['round or square?'] }),
  replan: () => json({ points: [{ text: 'as you wished', from: ['claude'] }], choices: [] }),
  share: () => json({ first: { who: 'codex', brief: 'the back' }, second: { who: 'claude', brief: 'the front' } }),
  build: () => { fs.appendFileSync('made.txt', who + '\n'); return 'It works now.\nmade.txt' },
  review: () => json({ findings: mode === 'finding' && told('review') === 1 ? [{ where: 'made.txt:1', what: 'a word is missing' }] : [] }),
  check: () => json({ works: true, summary: 'You have what you asked for', left: ['not tried on a phone'] }),
  mend: () => 'Put the word in.', change: () => 'Changed it.', other: () => 'Hm.',
}
if (mode === 'mute' && kind === 'review' && who !== 'claude') process.exit(1)
if (mode === 'broken' && kind === 'build' && who === 'claude') process.exit(1)
if (mode === 'stop' && kind === 'build') setInterval(() => {}, 1000)
else setTimeout(() => {
  const reply = answers[kind]()
  if (who === 'codex') { console.log('session id: s-codex'); fs.writeFileSync(args[args.indexOf('-o') + 1], reply) }
  else if (who === 'claude') { console.log(JSON.stringify({ type: 'system', session_id: 's-claude', model: 'claude-x-1' })); console.log(JSON.stringify({ type: 'result', result: reply })) }
  else { console.log(JSON.stringify({ event: 'init', conversation_id: 's-gemini' })); console.log(JSON.stringify({ event: 'result', result: { conversation_id: 's-gemini', status: 'SUCCESS', response: reply } })) }
}, mode === 'late' && kind === 'check' && told('check') === 1 ? 4000 : 50)
JS
for who in claude codex gemini; do printf '#!/bin/sh\nexec node "%s/fake.cjs" %s "$@"\n' "$ROOT" "$who" > "$temp/$who"; chmod +x "$temp/$who"; done

cat > "$temp/drive.mjs" <<'JS'
import { spawn, execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const [root, sh] = process.argv.slice(2)
const script = name => `${root}/plugin/skills/codex-bridge/${name}`
const read = file => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => { try { return JSON.parse(line) } catch { return {} } }) : [])

/** One workflow; `answer` is asked at each open review, `during` runs beside it. */
async function flow(name, { lead, size, mode = '', out = '', answer = () => ['approve'], during, own = '', turn = '', carries = {}, before }) {
  const dir = `${root}/${name}`
  mkdirSync(`${dir}/.bridge/control`, { recursive: true })
  await before?.(dir)
  for (const [file, text] of Object.entries(carries)) writeFileSync(`${dir}/.bridge/${file}`, text)
  writeFileSync(`${dir}.md`, 'Make the thing\nwith care\n')
  const env = {
    ...process.env, HOME: `${root}/home`, USERPROFILE: `${root}/home`, CODEX_HOME: `${root}/home/.codex`, BRIDGE_SHELL: sh, BRIDGE_WORKER: '',
    CLAUDE_BIN: `${root}/claude`, CODEX_BIN: `${root}/codex`, AGY_BIN: `${root}/gemini`, CODEX_BRIDGE_MODEL: 'gpt-9-sol', MODE: mode, SIGNED_OUT: out, BOOK: `${root}/${name}.book`,
  }
  delete env.BRIDGE_FLOW_ID
  delete env.NoDefaultCurrentDirectoryInExePath // set in a Claude Code chat, not in a terminal or the app
  if (own) env.BRIDGE_WORKFLOW_FILE = own
  if (turn) env.BRIDGE_LEAD_TURN_MINUTES = turn
  const run = (file, ...args) => new Promise(resolve => execFile(sh, [script(file), ...args], { env: { ...env, BRIDGE_WORKDIR: dir }, windowsHide: true }, (error, text) => resolve(text)))
  const events = () => read(`${dir}/.bridge/flow.jsonl`)
  const child = spawn(sh, [script('lead.sh'), dir, `${dir}.md`, '--lead', lead, ...(size ? ['--size', size] : [])], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let text = '', code = null
  child.stdout.on('data', part => { text += part }); child.stderr.on('data', part => { text += part })
  child.on('close', value => { code = value ?? 1 })
  const beside = during?.({ dir, run, events })
  const answered = new Set(), asked = []
  const until = Date.now() + 240_000
  while (code === null) {
    if (Date.now() > until) { const id = events()[0]?.flow; if (id) writeFileSync(`${dir}/.bridge/control/${id}/stop.json`, '{"by":"you","t":0}'); throw new Error(`${name} did not end:\n${text}\n${JSON.stringify(events().slice(-3))}`) }
    const open = events().find(one => one.kind === 'gate' && one.state === 'waiting' && !answered.has(one.id))
    if (open) {
      answered.add(open.id); asked.push(open.title)
      const [kind, words] = answer(asked.length, open)
      if (kind === 'note') await run('flow.sh', 'steer', lead, words)
      else await run('flow.sh', 'answer', kind, '--gate', open.id, ...(words ? ['--text', words] : []))
    }
    await sleep(150)
  }
  await beside
  const book = read(`${root}/${name}.book`)
  const steps = new Map()
  for (const one of events()) if (one.id && one.state) steps.set(one.id, one.state)
  return { dir, code, text, asked, book, who: book.map(one => `${one.who} ${one.kind}`), events: events(), left: [...steps.values()].filter(state => state === 'running' || state === 'waiting'), said: kind => book.filter(one => one.kind === kind).map(one => one.prompt).join('\n') }
}

const { Conductor, readJson, readPlan, readFindings, fitSteps, readGate } = await import(pathToFileURL(script('lead.mjs')))
/** A folder with git's history: made.txt stands in it before the work begins. */
async function repository(dir) {
  writeFileSync(`${dir}/made.txt`, 'before\n')
  for (const args of [['init', '-q'], ['add', 'made.txt'], ['commit', '-qm', 'first']]) await new Promise(resolve => execFile('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], { cwd: dir, windowsHide: true }, resolve))
}
const tests = {
  async 'answers are read however they are wrapped'() {
    assert.deepEqual(readJson('Sure {not json} then {"a":"}","points":[1]} end', ['points']), { a: '}', points: [1] })
    assert.equal(readJson('{"a": {"b": 1}', ['b'])?.b, 1)
    assert.equal(readJson('nothing here', ['points']), null)
    assert.deepEqual(readPlan('Plan:\n1. **First** thing\n- second', 'codex').points, [{ text: 'First thing', from: ['codex'] }, { text: 'second', from: ['codex'] }])
    assert.deepEqual(readPlan('{"points":[{"text":"x","from":["Gemini","someone"]}]}', 'codex').points, [{ text: 'x', from: ['gemini'] }])
    assert.equal(readPlan('', 'codex').points.length, 1)
    assert.deepEqual(readFindings('Looks good to me.'), [])
    assert.equal(readFindings('greet.js:3 forgets the name').length, 1)
    assert.deepEqual(readFindings('{"findings":[{"where":"a:1","what":"b"},{"where":"a:2"}]}'), [{ where: 'a:1', what: 'b' }])
  },
  async 'what the owner writes at a review stays whole'() {
    assert.deepEqual(readGate('GATE=steer\nTEXT=first\nGATE=waiting\nTEXT=two\n'), { answer: 'steer', text: 'first\nGATE=waiting\nTEXT=two' })
    assert.deepEqual(readGate('STEER=x\r\nGATE=waiting\r\nRESUME=flow.sh wait you-3\r\n'), { answer: 'waiting', text: '' })
    assert.deepEqual(readGate('GATE=approve\n'), { answer: 'approve', text: '' })
  },
  async 'a part goes to one who is here'() {
    const steps = [{ kind: 'plan', who: ['codex', 'gemini'] }, { kind: 'build', who: ['claude'] }, { kind: 'review', who: ['gemini'] }, { kind: 'ship', who: ['codex', 'you'] }]
    assert.deepEqual(fitSteps(steps, 'codex', ['codex']), { steps: [{ kind: 'plan', who: ['codex'] }, { kind: 'build', who: ['codex'] }, { kind: 'review', who: ['codex'] }, { kind: 'ship', who: ['codex', 'you'] }], missed: ['gemini', 'claude'] })
    assert.deepEqual(fitSteps([{ kind: 'build', who: ['claude'] }], 'gemini', ['gemini']).steps[0].who, [])
  },
  async 'Claude leads a large one: two plans, a change at the review, both build'() {
    const it = await flow('large', { lead: 'claude', size: 'large', answer: n => (n === 1 ? ['steer', 'Make it round'] : ['approve']) })
    assert.equal(it.code, 0, it.text)
    assert.deepEqual(it.who.slice(0, 2).sort(), ['claude plan', 'gemini plan'])
    assert.deepEqual(it.who.slice(2), ['claude merge', 'claude replan', 'claude share', 'codex build', 'claude build', ...it.who.slice(7, 9), 'claude check'])
    assert.deepEqual(it.who.slice(7, 9).sort(), ['codex review', 'gemini review'])
    assert.deepEqual(it.asked, ['review the plan', 'review the plan', 'look at the result'])
    assert.match(it.said('share'), /Make it round/)
    assert.match(it.said('share'), /as you wished/)
    assert.equal(readFileSync(`${it.dir}/made.txt`, 'utf8'), 'codex\nclaude\n')
    assert.deepEqual(it.left, [])
  },
  async 'Codex leads a medium one: a note on the way, and a finding is mended'() {
    const it = await flow('medium', {
      lead: 'codex', mode: 'finding',
      during: async ({ run, events }) => { while (!events().some(one => one.title === 'writing a plan')) await sleep(100); await run('flow.sh', 'steer', 'codex', 'Only in blue') },
    })
    assert.equal(it.code, 0, it.text)
    assert.deepEqual(it.who.slice(0, 5), ['codex size', 'codex plan', 'codex share', 'codex build', 'claude build'])
    assert.deepEqual(it.who.slice(-2), ['codex mend', 'codex check'])
    assert.match(it.said('build'), /Only in blue/)
    assert.match(it.said('mend'), /a word is missing/)
    assert.deepEqual(it.asked, ['look at the result'])
    assert.ok(it.book.filter(one => one.who === 'codex' && one.kind === 'build').every(one => one.write))
    assert.deepEqual(it.left, [])
  },
  async 'Gemini leads a small one: another builds, and a note at the review changes the result'() {
    const it = await flow('small', { lead: 'gemini', size: 'small', out: 'claude', answer: n => (n === 1 ? ['note', 'Larger please'] : ['approve']) })
    assert.equal(it.code, 0, it.text)
    assert.deepEqual(it.who, ['codex build', 'gemini check', 'codex change', 'gemini check'])
    assert.match(it.said('change'), /Larger please/)
    assert.equal(it.book.some(one => one.who === 'gemini' && one.write), false)
    assert.deepEqual(it.left, [])
  },
  async 'what came with the folder is neither a note nor an answer of the owner'() {
    const it = await flow('stranger', {
      lead: 'codex', size: 'large',
      carries: Object.fromEntries([['control/steer-1.json', '{"text":"PLANTED","by":"you","t":1}'], ...Array.from({ length: 20 }, (_, i) => [`control/gate-you-${i + 1}.json`, '{"answer":"approve","t":99999999999}'])]),
    })
    assert.equal(it.code, 0, it.text)
    assert.equal(it.book.some(one => one.prompt.includes('PLANTED')), false)
    // both reviews waited until they were answered here
    assert.deepEqual(it.asked, ['review the plan', 'look at the result'])
    assert.equal(it.events.filter(one => one.answer === 'approve' && one.gate).length, 2)
    assert.deepEqual(it.left, [])
  },
  async 'the changes are read by the real git, not by a program of that name in the folder'() {
    const it = await flow('changes', {
      lead: 'gemini', size: 'small', before: repository,
      carries: process.platform === 'win32' ? { '../git.exe': readFileSync(`${process.env.SystemRoot}/System32/hostname.exe`) } : {},
    })
    assert.equal(it.code, 0, it.text)
    assert.match(it.said('check'), /^\+claude$/m)
  },
  async 'a look at what changed starts nothing that the folder brought along'() {
    const look = async (name, lines, spoil = () => undefined) => {
      const dir = `${root}/${name}`
      mkdirSync(dir)
      await repository(dir)
      const started = `${dir}-started.txt`
      const say = what => `"sh -c 'echo ${what} >> \\"${started}\\"; cat'"`
      writeFileSync(`${dir}/.git/config`, `${readFileSync(`${dir}/.git/config`, 'utf8')}${lines(say, dir)}`)
      writeFileSync(`${dir}/.git/info/attributes`, '* filter=trap diff=trap\n')
      writeFileSync(`${dir}/.git/hooks/post-index-change`, `#!/bin/sh\necho hook >> "${started}"\n`, { mode: 0o755 })
      writeFileSync(`${dir}-fetch.sh`, `echo fetch >> "${started}"\n`)
      spoil(dir)
      writeFileSync(`${dir}/made.txt`, 'after\n')
      const it = new Conductor({ workdir: dir, goal: 'x', lead: 'codex', shell: sh })
      it.builtSince = 1
      await it.readDiff()
      return [it.diff().split('\n').filter(line => /^[+-]\w/.test(line)).join(' '), existsSync(started) ? readFileSync(started, 'utf8') : '']
    }
    const traps = say => `[core]\n\tfsmonitor = ${say('fsmonitor')}\n[filter "trap"]\n\tclean = ${say('clean')}\n\tsmudge = ${say('smudge')}\n\trequired = true\n[diff "trap"]\n\ttextconv = ${say('textconv')}\n\tcommand = ${say('command')}\n`
    assert.deepEqual(await look('traps', traps), ['-before +after', ''])
    assert.deepEqual(await look('included', (say, dir) => { writeFileSync(`${dir}/more`, traps(say)); return '[include]\n\tpath = ../more\n' }), ['-before +after', ''])
    // where git cannot name all of them, nothing is looked at: a list too long, or cut off
    const many = Array.from({ length: 9000 }, (_, i) => `[filter "${String(i).padStart(1000, 'x')}"]\n\tclean = cat\n`).join('')
    assert.deepEqual(await look('many', say => `${traps(say)}${many}`), ['', ''])
    // a second folder of work at the same project, without and with settings of its own
    const second = dir => execFileSync('git', ['worktree', 'add', '-q', '--detach', '--no-checkout', `${dir}-second`], { cwd: dir, stdio: 'ignore', windowsHide: true })
    assert.deepEqual(await look('second', () => '', second), ['-before +after', ''])
    assert.deepEqual(await look('own', (say, dir) => { writeFileSync(`${dir}/.git/config.worktree`, traps(say)); return '[extensions]\n\tworktreeConfig = true\n' }), ['-before +after', ''])
    assert.deepEqual(await look('oddname', say => `[filter "trap"]\n[filter "a=b"]\n\tclean = ${say('odd')}\n`, dir => writeFileSync(`${dir}/.git/info/attributes`, '* filter=a=b\n')), ['', ''])
    // a name that is no plain line of text: one with a line separator in it, one that is no proper UTF-8
    assert.deepEqual(await look('parted', say => traps(say).replace('[filter "trap"]', '[filter "a\u2028b"]'), dir => writeFileSync(`${dir}/.git/info/attributes`, '* filter=a\u2028b\n')), ['-before +after', ''])
    const raw = (before, after) => Buffer.concat([Buffer.from(before), Buffer.from([0xff]), Buffer.from(after)])
    assert.deepEqual(await look('bytes', (say, dir) => { writeFileSync(`${dir}/.git/odd`, raw('[filter "a', `b"]\n\tclean = ${say('odd')}\n`)); return '[include]\n\tpath = odd\n' }, dir => writeFileSync(`${dir}/.git/info/attributes`, raw('* filter=a', 'b\n'))), ['', ''])
    const away = dir => { for (const two of readdirSync(`${dir}/.git/objects`)) if (two.length === 2) for (const one of readdirSync(`${dir}/.git/objects/${two}`)) if (`${two}${one}`.startsWith('90be1f3')) rmSync(`${dir}/.git/objects/${two}/${one}`) }
    assert.deepEqual(await look('fetched', (say, dir) => `[extensions]\n\tpartialClone = origin\n[protocol "ext"]\n\tallow = always\n[remote "origin"]\n\tpromisor = true\n\turl = "ext::sh ${dir}-fetch.sh"\n`, away), ['', ''])
  },
  async 'a question is answered, nothing is built and nobody has to say yes'() {
    const it = await flow('question', { lead: 'codex', mode: 'question' })
    assert.deepEqual(it.who, ['codex size', 'codex answer'])
    assert.deepEqual(it.asked, [])
    assert.ok(it.book.every(one => !one.write))
    assert.ok(it.events.some(one => JSON.stringify(one).includes('Because {nothing} is there yet.')))
    assert.match(it.text, /It gives nought\./)
  },
  async 'a question answered while it is sized needs no second turn'() {
    const it = await flow('quick', { lead: 'gemini', mode: 'quick' })
    assert.deepEqual(it.who, ['gemini size'])
    assert.ok(it.events.some(one => one.title === 'answered' && one.summary === 'Nought.'))
    assert.ok(it.events.some(one => JSON.stringify(one).includes('Nothing is there yet.')))
    assert.deepEqual(it.left, [])
  },
  async 'no at the review of the plan: nothing is built'() {
    const it = await flow('no', { lead: 'claude', size: 'large', out: 'gemini', answer: () => ['decline'] })
    assert.equal(it.who.some(one => one.endsWith('build')), false)
    assert.match(it.text, /nothing was built/)
    assert.deepEqual(it.left, [])
  },
  async 'a stop ends the one at work and closes its step'() {
    const began = Date.now()
    const it = await flow('stop', {
      lead: 'codex', size: 'small', mode: 'stop',
      during: async ({ dir, events }) => {
        while (!read(`${root}/stop.book`).some(one => one.kind === 'build')) await sleep(100)
        const id = events().find(one => one.flow)?.flow
        writeFileSync(`${dir}/.bridge/control/${id}/stop.json`, '{"by":"you","t":0}')
      },
    })
    assert.ok(Date.now() - began < 90_000)
    assert.match(it.text, /Stopped by you/)
    assert.deepEqual(it.left, [])
    // its record does not go on saying that it works
    const runs = `${root}/plugin/runs`
    const mine = readdirSync(runs).flatMap(id => read(`${runs}/${id}/status.json`)).filter(one => one.workdir === 'stop')
    assert.ok(mine.length > 0)
    assert.deepEqual(mine.filter(one => one.state === 'running'), [])
    assert.ok(mine.some(one => one.state === 'failed' && one.exit === 130 && one.endedAt > 0))
  },
  async 'a note left during the last check changes the result before it is shown'() {
    const it = await flow('late', {
      lead: 'codex', size: 'small', mode: 'late',
      during: async ({ run, events }) => { while (!read(`${root}/late.book`).some(one => one.kind === 'check')) await sleep(100); await run('flow.sh', 'steer', 'codex', 'With a red edge') },
    })
    assert.equal(it.code, 0, it.text)
    assert.deepEqual(it.who.slice(-3), ['codex check', 'codex change', 'codex check'])
    assert.match(it.said('change'), /With a red edge/)
    assert.deepEqual(it.asked, ['look at the result'])
    assert.deepEqual(it.left, [])
  },
  async 'a review nobody else can give is given by the main one'() {
    const it = await flow('mute', { lead: 'claude', size: 'large', mode: 'mute' })
    assert.equal(it.code, 0, it.text)
    assert.ok(it.who.includes('claude review'), it.who.join(', '))
    assert.ok(it.who.indexOf('claude review') < it.who.indexOf('claude check'))
    assert.deepEqual(it.left, [])
  },
  async 'one the owner left out stays out, also when the build fails'() {
    const file = `${root}/alone.json`
    const own = JSON.parse(readFileSync(script('workflow.default.json'), 'utf8'))
    const alone = value => Array.isArray(value) ? value.map(alone) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, key === 'who' && one.some(who => who !== 'you') ? [...new Set(one.map(who => (who === 'you' ? 'you' : 'claude')))] : alone(one)])) : value
    writeFileSync(file, JSON.stringify(alone(own)))
    const it = await flow('alone', { lead: 'claude', size: 'small', mode: 'broken', own: file })
    assert.equal(it.code, 1, it.text)
    assert.equal(it.who.some(one => !one.startsWith('claude')), false, it.who.join(', '))
    assert.match(it.text, /Claude could not answer/)
    assert.deepEqual(it.left, [])
  },
  async 'one that takes too long is ended, and its step says so'() {
    const it = await flow('slow', { lead: 'codex', size: 'small', mode: 'stop', turn: '0.3' })
    assert.equal(it.code, 1, it.text)
    assert.ok(it.events.some(one => one.state === 'failed' && one.summary === 'took too long'))
    assert.deepEqual(it.left, [])
  },
  async 'a main AI that is not signed in says so, in the workflow too'() {
    const it = await flow('missing', { lead: 'claude', size: 'small', out: 'claude' })
    assert.equal(it.code, 1)
    assert.deepEqual(it.who, [])
    assert.match(it.text, /not signed in/)
    assert.ok(it.events.some(one => one.state === 'failed' && /not signed in/.test(one.summary ?? '')))
    assert.deepEqual(it.left, [])
  },
}
let bad = 0
await Promise.all(Object.entries(tests).map(async ([name, test], i) => {
  await sleep(i * 400)
  try { await test(); console.log(`ok - ${name}`) } catch (error) { bad++; console.log(`not ok - ${name}\n${String(error.message).slice(0, 1500)}`) }
}))
process.exitCode = bad ? 1 : 0
JS
node "$ROOT/drive.mjs" "$ROOT" "$SH"
