import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { Watcher } from '../src/main/watcher'

test('a PC that does not let the small Windows program start still gets the rest of Bridge', { skip: process.platform !== 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-watch-'))
  try {
    // in the place of the built program lies something Windows refuses to start: node throws, it does not tell by an event
    const source = '// no matter'
    mkdirSync(join(dir, 'native', 'bin'), { recursive: true })
    writeFileSync(join(dir, 'native', 'watch.cs'), source)
    writeFileSync(join(dir, 'native', 'bin', `bridge-watch-${createHash('sha256').update(source).digest('hex').slice(0, 12)}.exe`), 'not a program')
    const told: unknown[] = []
    const watcher = new Watcher(dir, { full: at => told.push(at), key: () => undefined })
    assert.doesNotThrow(() => { watcher.start(); watcher.setKeys(true); watcher.stop() })
    assert.deepEqual(told, [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
