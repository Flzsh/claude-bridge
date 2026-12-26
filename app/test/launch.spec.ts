import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

// launch.js in a folder of its own, with a Node.js program in Electron's place: nothing is opened, fetched or installed.
const root = mkdtempSync(join(tmpdir(), "bridge it's 你好 "))
after(() => rmSync(root, { recursive: true, force: true }))

let count = 0
/** A copy of the app: `electron` is the text of the package's main file (absent: not installed), `app` what Bridge itself does. */
function copy({ electron, app = '', isStale = false }: { electron?: string; app?: string; isStale?: boolean }): string {
  const here = join(root, `app ${++count}`)
  for (const dir of ['src', 'dist', ...(electron ? ['node_modules/electron'] : [])]) mkdirSync(join(here, dir), { recursive: true })
  for (const file of ['launch.js', 'stale.cjs', 'package.json']) copyFileSync(file, join(here, file))
  writeFileSync(join(here, 'dist/main.cjs'), app)
  if (!isStale) writeFileSync(join(here, 'dist/.complete'), '')
  else writeFileSync(join(here, 'src/a.ts'), '')
  if (electron) {
    writeFileSync(join(here, 'node_modules/electron/package.json'), '{ "main": "index.js" }')
    writeFileSync(join(here, 'node_modules/electron/index.js'), electron)
  }
  return here
}
const NODE = 'module.exports = process.execPath'
/** Runs it: how it ended, and its last line, which is what the person reads. */
function launch(here: string, { args = [] as string[], before = '', watch = '0' } = {}) {
  const file = join(here, 'before.cjs')
  writeFileSync(file, before)
  const { status, stdout } = spawnSync(process.execPath, ['-r', file, join(here, 'launch.js'), ...args], {
    encoding: 'utf8', timeout: 30_000, windowsHide: true, env: { ...process.env, BRIDGE_START_WATCH: watch },
  })
  return { status, line: stdout.trim().split('\n').at(-1) ?? '' }
}
const asOld = `Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '20.19.1' } })`

test('not set up: it says the one line to run, with the folder it is in', () => {
  const here = copy({})
  const { status, line } = launch(here)
  assert.equal(status, 3)
  assert.match(line, /isn't set up yet/)
  const quoted = process.platform === 'win32' ? `npm.cmd ci --prefix "${here}"` : `npm ci --prefix '${here.replace(/'/g, "'\\''")}'`
  assert.ok(line.endsWith(quoted), line)
})

test('a Node.js too old to set it up is named, before anything else', () => {
  assert.deepEqual(launch(copy({}), { before: asOld }), { status: 3, line: 'Bridge needs Node.js 22.12 or newer to be set up; this is 20.19.1. Get it from https://nodejs.org, then open Bridge again.' })
  // set up already: an older one still opens it
  const here = copy({ electron: NODE })
  writeFileSync(join(here, 'node_modules/electron/path.txt'), 'electron')
  assert.deepEqual(launch(here, { before: asOld }), { status: 0, line: 'Bridge opened.' })
})

test('Electron that could not be fetched is not called a missing setup', () => {
  const { status, line } = launch(copy({ electron: 'throw new Error("no network")' }))
  assert.equal(status, 3)
  assert.match(line, /could not fetch Electron.*install\.js"$/)
})

test('it opens Bridge on the folder, whatever letters that has', () => {
  const app = `require('fs').writeFileSync(require('path').join(__dirname, 'seen.json'), JSON.stringify(process.argv.slice(2)))`
  const here = copy({ electron: NODE, app })
  assert.deepEqual(launch(here, { args: ['--workdir', 'C:/桌面/my work'], watch: '5000' }), { status: 0, line: 'Bridge opened.' })
  const seen = JSON.parse(readFileSync(join(here, 'dist/seen.json'), 'utf8')) as string[]
  assert.deepEqual(seen, ['--workdir', 'C:/桌面/my work', `--workdir64=${Buffer.from('C:/桌面/my work').toString('base64url')}`, '--built'])
})

test('Bridge that ends at once is not called open: it passes on why', () => {
  const app = `console.error('[4242:1224/101010.5:ERROR:dbus/bus.cc:408] Failed to connect to the bus')
    console.error('[4242:1224/101010.6:FATAL:setuid_sandbox_host.cc(163)] The SUID sandbox helper binary was found, but is not configured correctly.')
    process.exitCode = 1`
  assert.deepEqual(launch(copy({ electron: NODE, app }), { watch: '5000' }), {
    status: 1, line: 'Bridge could not start: The SUID sandbox helper binary was found, but is not configured correctly.',
  })
  // a program that is not there at all
  const { status, line } = launch(copy({ electron: `module.exports = ${JSON.stringify(join(root, 'nowhere.exe'))}` }))
  assert.equal(status, 1)
  assert.match(line, /could not start: .*ENOENT/)
})

test('an Electron that Windows refuses is said in words', { skip: process.platform !== 'win32' }, () => {
  const program = join(root, 'refused.exe')
  writeFileSync(program, 'not a program')
  const { status, line } = launch(copy({ electron: `module.exports = ${JSON.stringify(program)}` }))
  assert.equal(status, 1)
  assert.match(line, /^Bridge could not start: Windows did not let Electron start.*Smart App Control/)
})

test('a folder it may not write in, or a build that fails, ends in words and not in waiting', () => {
  const closed = `const fs = require('fs'), make = fs.mkdirSync
    fs.mkdirSync = (path, ...rest) => { if (String(path).endsWith('build.lock')) throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); return make(path, ...rest) }`
  const here = copy({ electron: NODE, isStale: true })
  const { status, line } = launch(here, { before: closed })
  assert.equal(status, 1)
  assert.ok(line.includes('may not write') && line.endsWith(here), line)
  // no build.mjs in this copy: the build fails
  const failed = launch(here)
  assert.equal(failed.status, 1)
  assert.match(failed.line, /could not be built.*npm/)
  assert.equal(existsSync(join(here, 'build.lock')), false)
})

/** A copy with a build lock in it that was made so many seconds ago, and what lies in the lock. */
function locked(age: number, ...files: string[]) {
  const here = copy({ electron: NODE, isStale: true })
  const lock = join(here, 'build.lock')
  mkdirSync(lock)
  for (const file of files) writeFileSync(join(lock, file), 'not of a build')
  utimesSync(lock, Date.now() / 1000 - age, Date.now() / 1000 - age)
  return { here, lock }
}

test('a build lock that was left behind is taken away, also when the clock was set back since', () => {
  for (const age of [600, -3600]) {
    const { here, lock } = locked(age)
    // it came as far as the build, which this copy has not
    assert.match(launch(here).line, /could not be built.*npm/, `${age}`)
    assert.equal(existsSync(lock), false)
  }
})

test('a build lock that cannot be taken away is named, and what lies in it stays', () => {
  const { here, lock } = locked(600, 'notes.txt')
  const { status, line } = launch(here)
  assert.equal(status, 1)
  assert.ok(/in the way/.test(line) && line.endsWith(lock), line)
  assert.equal(readFileSync(join(lock, 'notes.txt'), 'utf8'), 'not of a build')
})

test('a lock that Windows is just removing, and will not speak of, ends nothing', () => {
  const going = `const fs = require('fs'), make = fs.mkdirSync, stat = fs.statSync
    let left = 3
    const no = () => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }) }
    fs.mkdirSync = (path, ...rest) => String(path).endsWith('build.lock') && left-- > 0 ? no() : make(path, ...rest)
    fs.statSync = (path, ...rest) => String(path).endsWith('build.lock') && left > 0 ? no() : stat(path, ...rest)`
  assert.match(launch(copy({ electron: NODE, isStale: true }), { before: going }).line, /could not be built.*npm/)
})
