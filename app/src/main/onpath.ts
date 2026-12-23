// Where a command-line tool is on PATH. Windows would look in the folder the app was started in
// first, so a program that lies there under the same name must never be the one that runs.

import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'

const runs = (file: string) => {
  try {
    accessSync(file, constants.X_OK)
    return statSync(file).isFile()
  } catch {
    return false
  }
}

export function onPath(name: string, path = process.env.PATH ?? '', windows = process.platform === 'win32'): string | null {
  for (const raw of path.split(delimiter)) {
    const dir = raw.replace(/^"|"$/g, '')
    if (!isAbsolute(dir)) continue
    const file = join(dir, windows ? `${name}.exe` : name)
    if (runs(file)) return file
  }
  return null
}

/** Antigravity's program: where its installer puts it on Windows, else the one on PATH. */
export function agyPath(): string | null {
  const own = process.platform === 'win32' && process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe') : ''
  return own && runs(own) ? own : onPath('agy')
}
