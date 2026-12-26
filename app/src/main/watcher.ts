// Runs native/watch.cs: whether an app fills the screen, and (only in the
// keyboard mode) which keys are down. Built once by Windows' own compiler; on a
// computer without it, or not on Windows, both are simply never reported.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'

export type Full = { x: number; y: number; right: number; bottom: number } | null

function built(appDir: string): string | null {
  if (process.platform !== 'win32') return null
  const source = join(appDir, 'native', 'watch.cs')
  const bin = join(appDir, 'native', 'bin')
  try {
    const name = `bridge-watch-${createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 12)}.exe`
    const file = join(bin, name)
    if (existsSync(file)) return file
    // the second is on every Windows, on ARM too
    const compiler = ['Framework64', 'Framework'].map(one => join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', one, 'v4.0.30319', 'csc.exe')).find(one => existsSync(one))
    if (!compiler) return null
    mkdirSync(bin, { recursive: true })
    // older versions of it go, unless one still runs
    for (const old of readdirSync(bin)) if (/^bridge-watch-[0-9a-f]+\.exe$/.test(old)) try { unlinkSync(join(bin, old)) } catch { /* still running */ }
    const result = spawnSync(compiler, ['-nologo', '-optimize+', '-target:winexe', `-out:${file}`, source], { windowsHide: true, timeout: 30_000 })
    return result.status === 0 && existsSync(file) ? file : null
  } catch {
    return null
  }
}

export class Watcher {
  private child: ChildProcess | null = null
  private keys = false
  private closed = false
  private tries = 0

  constructor(private readonly appDir: string, private readonly tell: { full(full: Full): void; key(key: number, down: boolean): void }) {}

  start() {
    if (this.child || this.closed) return
    const file = built(this.appDir)
    if (!file) return
    let child: ChildProcess
    try {
      child = this.child = spawn(file, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    } catch {
      // Windows would not start it: Smart App Control and some antivirus programs refuse what they do not know, and
      // this was built a moment ago. Node throws then (spawn UNKNOWN), and Bridge has to go on without it.
      return
    }
    let rest = ''
    child.stdin?.on('error', () => undefined)
    child.stdout?.on('data', part => {
      const lines = (rest + part).split(/\r?\n/)
      rest = lines.pop() ?? ''
      for (const line of lines) {
        const [kind, ...values] = line.split(' ')
        const n = values.map(Number)
        if (kind === 'F') this.tell.full(n[0] ? { x: n[1]!, y: n[2]!, right: n[3]!, bottom: n[4]! } : null)
        else if (kind === 'K' && this.keys) this.tell.key(n[0]!, n[1] === 1)
      }
    })
    const again = () => {
      if (this.child !== child) return
      this.child = null
      this.tell.full(null)
      if (!this.closed && this.tries++ < 3) setTimeout(() => this.start(), 3000)
    }
    child.on('error', () => {
      // not started either: asked again, Windows would only say so again
      this.tries = 3
      again()
    })
    child.on('exit', again)
    this.setKeys(this.keys)
  }

  setKeys(on: boolean) {
    this.keys = on
    this.child?.stdin?.write(`keys ${on ? 1 : 0}\n`)
  }

  stop() {
    this.closed = true
    this.child?.stdin?.end()
    this.child = null
  }
}
