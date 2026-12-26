import type { EngineInterface } from 'claude-code'

/** The first start fetches Electron (about 160 MB): as long as Claude Code lets a program run at all. */
const PATIENCE_MS = 600_000

/**
 * Opens the Bridge desktop app on this session's folder (app/launch.js starts
 * it detached and exits), on an agent's page with the box addressed to it when `ask` names one.
 * '' when it opened; else what is wrong and what to do, in words for the person.
 */
export async function openApp($: EngineInterface, pluginRoot: string, cwd: string, ask?: 'codex' | 'gemini'): Promise<string> {
  const root = pluginRoot.replace(/[\\/]+$/, '')
  const began = await $.clock.now()
  const slow = $.clock.after(5000, () => $.ui.toast('Bridge is getting ready. After an install or an update this can take a few minutes.', { timeoutMs: 20_000 }))
  let why: string
  try {
    const { exitCode, stdout } = await $.process.run(['node', `${root}/app/launch.js`, '--workdir', cwd, ...(ask ? [`--ask=${ask}`] : [])], {
      timeoutMs: PATIENCE_MS,
    })
    if (exitCode === 0) {
      $.ui.toast('Bridge opened', { timeoutMs: 3000 })
      return ''
    }
    // launch.js says it in its last line
    why = stdout.trim().split('\n').at(-1) || 'Bridge could not open.'
  } catch {
    why = (await $.clock.now()) - began < PATIENCE_MS
      ? 'Bridge needs Node.js on the PATH of Claude Code. Get it from https://nodejs.org, start Claude Code again, then open Bridge.'
      : 'Bridge was not ready after ten minutes. Open it again to go on.'
  } finally {
    slow.cancel()
  }
  $.ui.toast(why, { timeoutMs: 10_000 })
  return why
}
