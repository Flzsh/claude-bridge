// Starts the Bridge app detached, so it outlives Claude Code's plugin reloads,
// and exits at once. Usage: node app/launch.js [--workdir <folder>]
// Exit codes: 0 opened, 1 could not start, 3 not set up. Its last line is for the person: /bridge
// shows it (hooks/launch.ts).
'use strict'

const { spawn } = require('node:child_process')
const { existsSync, mkdtempSync, openSync, readFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { buildIfStale } = require('./stale.cjs')

const here = __dirname
// One line for the terminal people have: PowerShell on Windows knows no &&, and usually blocks `npm`, which is a script there.
const SET_UP = process.platform === 'win32' ? `npm.cmd ci --prefix "${here}"` : `npm ci --prefix '${here.replace(/'/g, "'\\''")}'`
// How long it watches whether Bridge ends right after its start, in ms. What does that is not Windows: a missing library, no screen, a sandbox the system refuses.
const WATCH = Number(process.env.BRIDGE_START_WATCH ?? (process.platform === 'win32' ? 0 : 1500))

/** Electron's program: its package's main export is the path to it. Missing, the package fetches it first. */
function findElectron() {
  const folder = join(here, 'node_modules', 'electron')
  const isInstalled = existsSync(join(folder, 'package.json'))
  const needed = require('./package.json').engines.node.match(/\d+/g).map(Number)
  const [major, minor] = process.versions.node.split('.').map(Number)
  // fetching it takes a newer Node.js than starting it
  if ((major < needed[0] || (major === needed[0] && minor < needed[1])) && !existsSync(join(folder, 'path.txt'))) {
    return { why: `Bridge needs Node.js ${needed[0]}.${needed[1]} or newer to be set up; this is ${process.versions.node}. Get it from https://nodejs.org, then open Bridge again.` }
  }
  if (!isInstalled) return { why: `Bridge isn't set up yet. Run this once in ${process.platform === 'win32' ? 'PowerShell' : 'a terminal'}, then open Bridge again:  ${SET_UP}` }
  try {
    return { path: require(folder) }
  } catch {
    return { why: `Bridge could not fetch Electron, the program it runs in, from github.com. Check the connection and open Bridge again; this shows what is wrong:  node "${join(folder, 'install.js')}"` }
  }
}

/** Why a program did not start. Electron comes without a signature: a Windows that asks for one refuses it, and says so in a word nobody can read. */
const refused = error => (process.platform === 'win32' && /^(UNKNOWN|EACCES|EPERM)$/.test(error.code) ? `Windows did not let Electron start, the program it runs in; Smart App Control or an antivirus may be blocking it (${error.message})` : error.message)

/** Starts a program that goes on by itself: null, or how it failed when it did so within `ms`. */
function start(program, args, ms, errors = 'ignore') {
  return new Promise(resolve => {
    let timer
    const end = how => { clearTimeout(timer); resolve(how) }
    let child
    try {
      child = spawn(program, args, { detached: true, stdio: ['ignore', 'ignore', errors] })
    } catch (error) {
      return end(refused(error))
    }
    child.on('error', error => end(refused(error)))
    // 0: Bridge was open already, and shows itself
    child.on('exit', (code, signal) => end(code === 0 ? null : `it ended with ${signal ?? code}`))
    child.on('spawn', () => { timer = setTimeout(() => { child.unref(); end(null) }, ms) })
  })
}

/** What Electron wrote as it failed, in one line: the reason it knows itself, without its time stamps. */
function reason(text) {
  const lines = text.split('\n').map(line => line.replace(/^\[[^\]]*\]\s*/, '').trim()).filter(Boolean)
  return lines.find(line => /sandbox|shared librar|X server|DISPLAY/i.test(line)) ?? lines.at(-1)
}

async function main() {
  const say = (code, line) => { console.log(line); process.exitCode = code }
  const { path, why } = findElectron()
  if (!path) return say(3, why)

  // Build when there is no build yet, or the sources changed since (a plugin update).
  const built = buildIfStale(here)
  const lock = join(here, 'build.lock')
  if (built === 'refused') return say(1, existsSync(lock) ? `Something is in the way of building Bridge. Delete it, then open Bridge again: ${lock}` : `Bridge may not write in its own folder, so it cannot be built there: ${here}`)
  if (built === 'failed') return say(1, `Bridge could not be built. Setting it up again often helps:  ${SET_UP}`)

  // The folder also travels as --workdir64 (base64url): when Bridge is already open, Windows hands the
  // arguments to it through a path that can garble letters outside ASCII (a folder like OneDrive\桌面).
  // One word, not two: on the way Electron puts every switch before every value.
  const args = process.argv.slice(2)
  const at = args.indexOf('--workdir')
  if (at !== -1 && args[at + 1]) args.push(`--workdir64=${Buffer.from(args[at + 1], 'utf8').toString('base64url')}`)
  // --built: checked just now, so the app need not check again
  const all = [here, ...args, '--built']
  let failed = await start(path, all, WATCH)
  if (failed && WATCH) {
    // once more, now to hear why: a file, since a pipe would break when this ends and Bridge goes on
    const log = join(mkdtempSync(join(tmpdir(), 'bridge-start-')), 'errors.txt')
    failed = await start(path, all, 3 * WATCH, openSync(log, 'w'))
    if (failed) failed = reason(readFileSync(log, 'utf8')) ?? failed
  }
  if (failed) return say(1, `Bridge could not start: ${failed}`)
  console.log('Bridge opened.')
}

main().catch(error => {
  console.log(`Bridge could not start: ${error.message}`)
  process.exitCode = 1
})
