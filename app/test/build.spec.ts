import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

/** File by file: what copies and removes whole folders in Node.js is what this is about. */
function copy(from: string, to: string) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from, { withFileTypes: true })) (entry.isDirectory() ? copy : copyFileSync)(join(from, entry.name), join(to, entry.name))
}

test("the app is built in the folder of a José, a 桌面 and an O'Brien, and built again", { timeout: 60_000 }, async t => {
  const root = mkdtempSync(join(realpathSync.native(tmpdir()), "José 桌面 O'Brien-"))
  const app = join(root, 'app')
  const modules = join(app, 'node_modules')
  t.after(async () => {
    // the link first, by itself: what it leads to stays
    if (process.platform === 'win32') rmdirSync(modules)
    else unlinkSync(modules)
    await rm(root, { recursive: true, force: true })
  })
  copy('src', join(app, 'src'))
  copy('../core', join(root, 'core'))
  for (const file of ['build.mjs', 'stale.cjs', 'tsconfig.json', 'package.json']) copyFileSync(file, join(app, file))
  symlinkSync(resolve('node_modules'), modules, 'junction')
  const build = () => {
    const run = spawnSync(process.execPath, ['-p', 'require(process.argv[1]).buildIfStale(process.argv[2])', join(app, 'stale.cjs'), app], { encoding: 'utf8', windowsHide: true, timeout: 40_000 })
    return run.stdout.trim().split('\n').at(-1) || `ended with ${run.status}: ${run.stderr}`
  }
  assert.equal(build(), 'built')
  for (const file of ['main.cjs', 'index.html', 'desk.js', 'engine.js', 'fonts/LICENSE', '.complete']) assert.ok(existsSync(join(app, 'dist', file)), file)
  assert.equal(readdirSync(join(app, 'dist', 'house')).length, readdirSync('src/renderer/house/art').length)
  assert.equal(build(), 'current')
  writeFileSync(join(app, 'src', 'newer.ts'), '')
  assert.equal(build(), 'built')
  assert.deepEqual(readdirSync(app).filter(name => name.endsWith('.lock')), [])
})
