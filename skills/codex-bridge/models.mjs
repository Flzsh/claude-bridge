// Which models each AI offers right now, asked of the tools themselves (codex debug models, agy
// models), so nobody types a version by hand and a new one is used the day it appears.
// Run through models.sh.
//
//   list [--fresh]     what every signed-in Codex account and Gemini can run, best first
//   codex <wanted>     the exact name for a job on one account: MODEL=…, and NOTE=… when it needs saying
//   gemini <wanted>    the same for Gemini
//
// <wanted> is a family ("sol", "astra", "neon": its newest version), "newest", or an exact name.
// For codex: --account <name> (main when left out), --home <its folder> and --bin <codex>. Answers are kept for six
// hours in <plugin>/status/models.json; when a tool can't be asked, the last answer counts.
import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { connect } from 'node:net'
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.env.BRIDGE_PLUGIN_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const home = process.env.BRIDGE_CODEX_HOME_DIR || homedir()
const file = join(root, 'status', 'models.json')
const KEEP = 6 * 3600 * 1000

const args = process.argv.slice(2)
const flag = name => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args.splice(at, 2)[1]
}
const fresh = args.includes('--fresh') && !!args.splice(args.indexOf('--fresh'), 1)
const account = String(flag('--account') ?? 'main').replace(/[^a-z0-9-]/g, '') || 'main'
const givenBin = flag('--bin')
const givenHome = flag('--home')
const [command = 'list', wantedRaw = ''] = args
const wanted = wantedRaw.trim().toLowerCase()

function saved() {
  try {
    const all = JSON.parse(readFileSync(file, 'utf8'))
    return { v: 1, codex: all.codex && typeof all.codex === 'object' ? all.codex : {}, gemini: all.gemini ?? null }
  } catch {
    return { v: 1, codex: {}, gemini: null }
  }
}
const store = saved()
function keep() {
  try {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.tmp-${randomBytes(6).toString('hex')}`
    writeFileSync(temp, `${JSON.stringify(store)}\n`, { flag: 'wx' })
    renameSync(temp, file)
  } catch {} // the answer still holds for this run
}
const isFresh = one => {
  if (fresh || !one || !Array.isArray(one.models) || !one.models.length) return false
  const age = Date.now() - one.at
  return age >= 0 && age < (one.builtin ? KEEP / 36 : KEEP)
}

/** A tool's place on PATH. Windows itself would look in the folder this was started in first, and run what lies there. */
function onPath(name) {
  for (const raw of (process.env.PATH ?? '').split(delimiter)) {
    const dir = raw.replace(/^"|"$/g, '')
    if (!isAbsolute(dir)) continue
    for (const end of process.platform === 'win32' ? ['.exe', '.cmd', '.bat'] : ['']) {
      const file = join(dir, name + end)
      try {
        accessSync(file, constants.X_OK)
        if (statSync(file).isFile()) return file
      } catch {} // not here, or not a program
    }
  }
  return ''
}

/** How long a tool may take, in ms (the tests are in a hurry). */
const PATIENCE = 20_000 * (Number(process.env.BRIDGE_ASK_WAIT) || 1)

/** What a tool prints, or '' when it is missing, fails or takes too long. */
function ask(bin, words, env) {
  if (!bin) return Promise.resolve('')
  // a .cmd shim (npm's codex on Windows) only starts through the shell; the words are fixed ones
  const shell = process.platform === 'win32' && !/\.exe$/i.test(bin)
  return new Promise(done => {
    // from the plugin's own folder: a .cmd looks for node in the folder it runs in first
    const options = { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ...env } }
    const line = () => [bin, ...words].map(word => `"${word.replace(/"/g, '\\"')}"`).join(' ')
    const child = shell ? spawn(line(), { ...options, shell }) : spawn(bin, words, options)
    const parts = []
    const timer = setTimeout(() => {
      // a .cmd is only the shell around the program: ended alone, it would leave the program running and this waiting for it
      if (shell) spawn(join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
      else child.kill()
    }, PATIENCE)
    child.stdout.on('data', part => parts.push(part))
    child.on('error', () => (clearTimeout(timer), done('')))
    child.on('close', code => (clearTimeout(timer), done(code === 0 ? Buffer.concat(parts).toString('utf8') : '')))
  })
}

/** A program the owner named: a path from here, or a name on PATH. */
const given = bin => (/[\\/]/.test(bin) ? resolve(bin) : onPath(bin.replace(/\.(?:exe|cmd|bat)$/i, '')))

/** Codex's own program: the one given, else the desktop app's (often newer), else the one on PATH. */
function codexBin() {
  if (givenBin) return given(givenBin)
  if (process.env.CODEX_BIN) return given(process.env.CODEX_BIN)
  const dir = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin')
  if (dir && existsSync(dir)) {
    const found = readdirSync(dir).map(one => join(dir, one, 'codex.exe')).filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    if (found[0]) return found[0]
  }
  return onPath('codex')
}
function agyBin() {
  if (givenBin) return given(givenBin)
  if (process.env.AGY_BIN) return given(process.env.AGY_BIN)
  const own = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe')
  return own && existsSync(own) ? own : onPath('agy')
}

const number = version => version.split('.').reduce((sum, part, i) => sum + Number(part) / 1000 ** i, 0)

function readCodex(text) {
  try {
    return (JSON.parse(text).models ?? [])
      .filter(one => one && one.visibility === 'list' && /^[a-z0-9][a-z0-9._-]{0,60}$/.test(one.slug))
      .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
      .map(one => {
        const [, version = '', family = ''] = /^gpt-(\d+(?:\.\d+)*)(?:-([a-z]+))?$/.exec(one.slug) ?? []
        return { name: one.slug, version, family, efforts: (one.supported_reasoning_levels ?? []).map(level => level.effort ?? level).filter(level => /^[a-z]+$/.test(level)) }
      })
  } catch {
    return []
  }
}

/** Whether anything listens there. */
const listens = (host, port) => new Promise(done => {
  const socket = connect({ host, port, timeout: 1500 })
  const end = yes => (socket.destroy(), done(yes))
  // only a refusal says that nothing is there
  socket.on('connect', () => end(true)).on('timeout', () => end(true)).on('error', error => end(error.code !== 'ECONNREFUSED'))
})

const OFFICIAL = 'https://chatgpt.com/backend-api/codex'
/** The program on this computer that a sign-in's own config sends Codex through, when it isn't running ("127.0.0.1:8317"). */
async function deadProxy(dir) {
  const config = await readFile(join(dir, 'config.toml'), 'utf8').catch(() => '')
  const local = /^\s*openai_base_url\s*=\s*"(http|https):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::(\d+))?(?:\/|")/m.exec(config)
  if (!local) return ''
  const port = Number(local[3] ?? (local[1] === 'https' ? 443 : 80))
  return (await listens(local[2].replace(/[[\]]/g, ''), port)) ? '' : `${local[2]}:${port}`
}
const homeOf = name => (command === 'codex' && givenHome ? givenHome : join(home, name === 'main' ? '.codex' : `.codex-${name}`))
let shipped // the list inside Codex itself, months old: what it prints when it can't reach its own
async function codexModels(name) {
  if (isFresh(store.codex[name])) return store.codex[name].models
  const dir = homeOf(name)
  const bin = codexBin()
  const env = { CODEX_HOME: dir }
  const own = /^https?:\/\/[\w.:/[\]-]+$/.test(process.env.CODEX_BRIDGE_BASE_URL ?? '') ? process.env.CODEX_BRIDGE_BASE_URL : ''
  const via = url => ['debug', 'models', '-c', `openai_base_url="${url}"`]
  shipped ??= ask(bin, ['debug', 'models', '--bundled'], env)
  let text = await ask(bin, own ? via(own) : ['debug', 'models'], env)
  let builtin = !!text && text === (await shipped)
  if (builtin) {
    // Codex sent through a program on this computer that isn't running: ask its normal address.
    // One that runs is there for a reason, and is never gone around: then the first try was only slow. Its own copy of the list goes back as it was.
    const isLocal = !!(await deadProxy(dir))
    const cache = join(dir, 'models_cache.json')
    const before = isLocal ? await readFile(cache).catch(() => null) : null
    const again = await ask(bin, isLocal && !own ? via(OFFICIAL) : own ? via(own) : ['debug', 'models'], env)
    if (before) await writeFile(cache, before).catch(() => undefined)
    if (again && again !== (await shipped)) [text, builtin] = [again, false]
  }
  const models = readCodex(text)
  const last = store.codex[name]
  // a real answer from before beats the built-in one
  if (models.length && !(builtin && last && !last.builtin)) {
    store.codex[name] = { at: Date.now(), models, ...(builtin ? { builtin: true } : {}) }
    keep()
  }
  return store.codex[name]?.models ?? []
}

async function geminiModels() {
  if (isFresh(store.gemini)) return store.gemini.models
  const models = []
  for (const line of (await ask(agyBin(), ['models'], {})).split(/\r?\n/)) {
    const [, name, version = '', family, effort] = /^(gemini-(?:(\d+(?:\.\d+)*)-)?([a-z]+))-(minimal|low|medium|high|xhigh|max)\s/.exec(`${line} `) ?? []
    if (!name) continue
    const known = models.find(one => one.name === name)
    if (known) known.efforts.push(effort)
    else models.push({ name, version, family, efforts: [effort] })
  }
  if (models.length) {
    store.gemini = { at: Date.now(), models }
    keep()
  }
  return store.gemini?.models ?? []
}

function accounts() {
  const names = []
  for (const entry of existsSync(home) ? readdirSync(home) : []) {
    const match = /^\.codex(?:-([a-z0-9-]{1,40}))?$/.exec(entry)
    if (match && existsSync(join(home, entry, 'auth.json'))) names.push(match[1] ?? 'main')
  }
  return names.sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : a.localeCompare(b)))
}

/** The newest of a family; equal versions keep the maker's own order. */
const newestOf = (models, family) => models.filter(one => one.version && (!family || one.family === family)).sort((a, b) => number(b.version) - number(a.version))[0]
const said = one => (one.family ? `${one.family[0].toUpperCase()}${one.family.slice(1)}${one.version ? ` ${one.version}` : ''}` : one.name)

// Used only where no list was ever read (no network, an old Codex): the newest in December 2026.
const LAST = { sol: 'gpt-6.2-sol', astra: 'gpt-6.3-astra', terra: 'gpt-6.1-terra', luna: 'gpt-6-luna', neon: 'gemini-4-neon', helium: 'gemini-helium' }

function settle(models, want, who) {
  if (!models.length) return { model: LAST[want] ?? (/[-.\d]/.test(want) ? want : who === 'Gemini' ? LAST.neon : LAST.sol), note: `${who}'s model list did not answer, so this may not be the newest` }
  const exact = models.find(one => one.name === want)
  if (exact) return { model: exact.name }
  if (want === 'newest') return { model: (who === 'Gemini' ? models[0] : newestOf(models) ?? models[0]).name }
  if (/^[a-z]+$/.test(want)) {
    // Google's families without a version ("gemini-helium") are their own newest
    const found = newestOf(models, want) ?? models.find(one => one.family === want)
    if (found) return { model: found.name, found }
    const other = who === 'Gemini' ? models[0] : newestOf(models) ?? models[0]
    return { model: other.name, note: `${who} offers no "${want}" now, so this runs on ${said(other)}` }
  }
  return { model: want, note: `${want} is not on ${who}'s list (${models.map(one => one.name).join(', ')})` }
}

function answer({ model, note }) {
  console.log(`MODEL=${model}`)
  if (note) console.log(`NOTE=${note}`)
}

if (command === 'list') {
  const names = accounts()
  const [gemini, ...lists] = await Promise.all([geminiModels(), ...names.map(codexModels)])
  for (const [i, name] of names.entries()) {
    const models = lists[i]
    console.log(`CODEX=${name} | ${models.length ? models.filter(one => one.family).map(one => `${one.name}${newestOf(models, one.family) === one ? '*' : ''}`).join(', ') : 'no answer'}${store.codex[name]?.builtin ? ' | (the list shipped with Codex; its live one did not answer)' : ''}`)
  }
  if (gemini.length) console.log(`GEMINI=${gemini.map(one => one.name).join(', ')}`)
  console.log('* the newest of its family. Ask for a family (CODEX_BRIDGE_MODEL=astra, AGY_MODEL=neon) and the job gets its newest version.')
} else if (command === 'codex') {
  const got = settle(await codexModels(account), wanted || 'sol', `Codex account "${account}"`)
  if (got.found && store.codex[account]?.builtin) got.note = `the live list of account "${account}" did not answer, so this is the newest one Codex knew when it was installed`
  // a newer version of the same family on another sign-in is said, never passed over in silence
  if (got.found) {
    const better = Object.entries(store.codex)
      .filter(([name]) => name !== account)
      .map(([name, one]) => ({ name, model: newestOf(one.models ?? [], got.found.family) }))
      .filter(one => one.model && number(one.model.version) > number(got.found.version))
      .sort((a, b) => number(b.model.version) - number(a.model.version))[0]
    if (better) got.note = `account "${account}" has ${said(got.found)}; ${said(better.model)} is on account "${better.name}"`
  }
  answer(got)
  // the job itself is not sent round such a program (its owner put it there): it is told, or Codex would wait for it for ever
  const dead = process.env.CODEX_BRIDGE_BASE_URL ? '' : await deadProxy(homeOf(account))
  if (dead) console.log(`PROXY=${dead}`)
} else if (command === 'gemini') answer(settle(await geminiModels(), wanted || 'newest', 'Gemini'))
else {
  console.error('models: usage: list [--fresh] | codex <wanted> [--account <name>] [--bin <codex>] | gemini <wanted>')
  process.exitCode = 2
}
