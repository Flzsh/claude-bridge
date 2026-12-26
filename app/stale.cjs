// Builds the app again when its build is older than its sources (a plugin update), one build at a
// time. Shared by launch.js, run by Node, and by the app itself when it is opened from the Start
// menu, where Electron runs the build as Node (ELECTRON_RUN_AS_NODE).
'use strict'

const { spawnSync } = require('node:child_process')
const { existsSync, mkdirSync, readdirSync, rmdirSync, statSync } = require('node:fs')
const { join } = require('node:path')

/** The newest modification time under a folder (sources only). */
function newest(dir) {
  let latest = 0
  if (!existsSync(dir)) return latest
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) latest = Math.max(latest, newest(path))
    else if (/\.(ts|tsx|js|css|html)$/.test(entry.name)) latest = Math.max(latest, statSync(path).mtimeMs)
  }
  return latest
}

/** No build yet, or the sources changed since. build.mjs writes dist/.complete last, so a build
 * that stopped half-way never looks current. */
function isStale(here) {
  const built = join(here, 'dist', '.complete')
  return Math.max(newest(join(here, 'src')), newest(join(here, '..', 'core'))) > (existsSync(built) ? statSync(built).mtimeMs : 0)
}

const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** Takes the lock away. Not with rmSync: Node.js 23.0 to 24.13.0 on Windows leaves everything where it is, and says nothing,
 * when the path has a letter outside ASCII (C:\Users\José; nodejs/node#61067). */
function unlock(lock) {
  try {
    rmdirSync(lock)
  } catch {
    // another one was faster
  }
}

/** How long ago the lock was made, in ms, also when the clock was set back since; null when there is none, or the system will not say. */
function ageOf(lock) {
  try {
    return Math.abs(Date.now() - statSync(lock).mtimeMs)
  } catch {
    return null
  }
}

/**
 * Builds the app in `here` when it is stale: 'current' (nothing to do), 'built', 'failed' or
 * 'refused' (it may not write there, or an old lock is in the way and stays).
 * A second caller waits for the first one's build (up to 2 min), then checks again instead of
 * building over it; a lock older than that was left behind.
 */
function buildIfStale(here, { node = process.execPath, env = process.env, quiet = false } = {}) {
  if (!isStale(here)) return 'current'
  const lock = join(here, 'build.lock')
  for (let refused = 0; ; pause(250)) {
    try {
      mkdirSync(lock)
      break
    } catch {
      const age = ageOf(lock)
      // another one builds
      if (age !== null && age <= 120_000) continue
      if (age !== null) unlock(lock)
      // It can neither be made nor taken away: for a moment on Windows while one is being removed, for good in a folder that
      // is not ours, or when something lies in the lock (only an empty one goes, so nothing is lost with it).
      if (++refused > 12) return 'refused'
    }
  }
  try {
    if (!isStale(here)) return 'current'
    const result = spawnSync(node, [join(here, 'build.mjs')], { cwd: here, env, stdio: quiet ? 'ignore' : 'inherit', windowsHide: true })
    return result.status === 0 ? 'built' : 'failed'
  } finally {
    unlock(lock)
  }
}

module.exports = { buildIfStale }
