// After an update of the plugin: what the person set in the version before comes along.
//   node bring.mjs      once for each version; the plugin runs it as a session starts (hooks/register.tsx), until all has come
// Claude Code keeps every version in a folder of its own, …/cache/<marketplace>/<plugin>/<version>, and deletes the old
// one two weeks after the update (code.claude.com/docs/en/plugins/loading). Bridge's settings stand in that folder, and
// so do the records by which it knows the workflows begun on this computer. The jobs' logs (runs/) stay behind.
import { constants, copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const OWN = ['settings.json', 'workflow.json', 'workflows.json', 'status/codex-account', 'status/codex-accounts.json', 'status/look.json', 'status/flows-past.txt']
const RECORDS = 'status/flows'
const MARK = 'status/brought.txt'
// what came so far, while something could not be read at that moment
const SO_FAR = 'status/brought-so-far.txt'

const look = file => { try { return lstatSync(file) } catch { return null } }
const names = dir => { try { return readdirSync(dir) } catch { return [] } }
/** What a version says of itself. If that is there and cannot be read now, all ends here and the next session tries again: an older version is not taken for the last. */
function plugin(dir) {
  const file = join(dir, '.claude-plugin', 'plugin.json')
  const text = look(file) ? readFileSync(file, 'utf8') : ''
  try { return JSON.parse(text) } catch { return {} }
}

/** The person's own things in a version's folder, by name. Files only: nothing a link leads to. */
const things = dir => [...OWN, ...names(join(dir, RECORDS)).filter(name => name.endsWith('.json')).map(name => `${RECORDS}/${name}`)]
  .filter(name => look(join(dir, name))?.isFile())

/** The version used last before this one; null where a plugin is updated in its place, as a clone is. */
function before() {
  const { name, version } = plugin(here)
  if (!version || basename(here) !== version) return null
  let found = null
  let last = 0
  for (const entry of names(dirname(here))) {
    const dir = join(dirname(here), entry)
    if (dir === here || !look(dir)?.isDirectory() || plugin(dir).name !== name) continue
    const used = Math.max(0, ...[MARK, SO_FAR, ...things(dir)].map(one => look(join(dir, one))?.mtimeMs ?? 0))
    if (used > last) [found, last] = [dir, used]
  }
  return found
}

if (!look(join(here, MARK))) {
  const old = before()
  mkdirSync(join(here, old ? RECORDS : 'status'), { recursive: true })
  const came = look(join(here, SO_FAR)) ? readFileSync(join(here, SO_FAR), 'utf8').split('\n') : []
  let isAll = true
  for (const name of old ? things(old) : []) {
    // never twice: the person may have set it back since
    if (came.includes(name)) continue
    try {
      copyFileSync(join(old, name), join(here, name), constants.COPYFILE_EXCL)
    } catch (error) {
      // what this version has already is newer, and stays; anything else is tried again as the next session starts
      if (error.code !== 'EEXIST') {
        isAll = false
        continue
      }
    }
    came.push(name)
  }
  writeFileSync(join(here, isAll ? MARK : SO_FAR), came.join('\n'))
}
