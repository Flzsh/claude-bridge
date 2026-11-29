// The Codex accounts Bridge can run jobs on, for Claude to choose between when the owner picked
// "auto" (Claude decides). Run through accounts.sh.
//
//   list                        MODE=…, the fallback, and a line per account (ACCOUNT=name | plan | what it is for)
//   describe <name> <text>      say what an account is for (one line; empty clears it)
//   auto [<fallback>]           Claude chooses per job; the fallback is used where no account fits
//   pick <name>                 always this account
//
// An account is a Codex sign-in folder: ~/.codex ("main") or ~/.codex-<name>, signed in with
// CODEX_HOME=~/.codex-<name> codex login. Only the plan's name is read from a sign-in.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.env.BRIDGE_PLUGIN_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const home = process.env.BRIDGE_CODEX_HOME_DIR || homedir()
const pickFile = join(root, 'status', 'codex-account')
const notesFile = join(root, 'status', 'codex-accounts.json')

const clean = name => String(name ?? '').replace(/[^a-z0-9-]/g, '').slice(0, 40)
const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)

function plan(file) {
  try {
    const token = JSON.parse(readFileSync(file, 'utf8')).tokens?.id_token
    if (typeof token !== 'string') return ''
    const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'))
    return clean(claims['https://api.openai.com/auth']?.chatgpt_plan_type)
  } catch {
    return ''
  }
}

const PLANS = { plus: 'Plus', pro: 'Pro', team: 'Business', business: 'Business', enterprise: 'Enterprise', edu: 'Edu', free: 'Free' }

function accounts() {
  const found = []
  for (const entry of existsSync(home) ? readdirSync(home) : []) {
    const match = /^\.codex(?:-([a-z0-9-]{1,40}))?$/.exec(entry)
    const file = match && join(home, entry, 'auth.json')
    if (file && existsSync(file)) found.push({ name: match[1] ?? 'main', plan: plan(file) })
  }
  return found.sort((a, b) => (a.name === 'main' ? -1 : b.name === 'main' ? 1 : a.name.localeCompare(b.name)))
}

function notes() {
  try {
    const saved = JSON.parse(readFileSync(notesFile, 'utf8'))
    return saved && typeof saved === 'object' && saved.descriptions && typeof saved.descriptions === 'object' ? saved.descriptions : {}
  } catch {
    return {}
  }
}

function pick() {
  try {
    const [mode, fallback] = readFileSync(pickFile, 'utf8').trim().split(/\s+/)
    return mode === 'auto' ? { mode: 'auto', fallback: clean(fallback) } : { mode: 'fixed', name: clean(mode) || 'main' }
  } catch {
    return { mode: 'fixed', name: 'main' }
  }
}

function writeAtomic(file, text) {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.tmp-${randomBytes(6).toString('hex')}`
  writeFileSync(temp, text, { flag: 'wx' })
  renameSync(temp, file)
}

const known = name => accounts().some(one => one.name === name)
const fail = message => {
  console.error(`accounts: ${message}`)
  process.exitCode = 2
}

const [command = 'list', ...args] = process.argv.slice(2)
if (command === 'list') {
  const now = pick()
  const said = notes()
  console.log(now.mode === 'auto' ? `MODE=auto\nFALLBACK=${now.fallback || 'main'}` : `MODE=fixed\nPICK=${now.name}`)
  for (const one of accounts()) console.log(`ACCOUNT=${one.name} | ${PLANS[one.plan] ?? one.plan ?? ''} | ${said[one.name] || '(no description yet)'}`)
} else if (command === 'describe') {
  const name = clean(args[0])
  if (!known(name)) fail(`no account "${args[0] ?? ''}" is signed in (${accounts().map(one => one.name).join(', ') || 'none'})`)
  else {
    const descriptions = { ...notes() }
    const text = oneLine(args.slice(1).join(' '))
    if (text) descriptions[name] = text
    else delete descriptions[name]
    writeAtomic(notesFile, JSON.stringify({ descriptions }, null, 2) + '\n')
    console.log(`DESCRIBED=${name}`)
  }
} else if (command === 'auto') {
  const fallback = clean(args[0]) || (accounts().find(one => PLANS[one.plan] === 'Business')?.name ?? 'main')
  if (!known(fallback)) fail(`no account "${args[0] ?? fallback}" is signed in`)
  else {
    writeAtomic(pickFile, `auto ${fallback}\n`)
    console.log(`MODE=auto\nFALLBACK=${fallback}`)
  }
} else if (command === 'pick') {
  const name = clean(args[0])
  if (!known(name)) fail(`no account "${args[0] ?? ''}" is signed in`)
  else {
    writeAtomic(pickFile, `${name}\n`)
    console.log(`PICK=${name}`)
  }
} else fail('usage: list | describe <name> <text> | auto [<fallback>] | pick <name>')
