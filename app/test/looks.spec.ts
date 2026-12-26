import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

// Every look of the window offers everything: a look may arrange things as it likes, but what one
// can do, all can. Read from the sources, so an action lost in a rewrite fails here.
const root = join(import.meta.dirname, '..')
const read = (...files: string[]) => files.map(file => readFileSync(join(root, 'src', 'renderer', file), 'utf8')).join('\n')
const LOOKS = {
  building: read('house/view.ts', 'house/cards.ts', 'house/scene.ts', 'house/paper.ts', 'house/signs.ts'),
  terminal: read('flow/cli.ts', 'flow/tabs.ts', 'flow/steps.ts', 'flow/term.ts'),
  drawn: read('flow/drawn.ts', 'flow/tabs.ts', 'flow/steps.ts'),
}
const ACTIONS: Record<string, RegExp> = {
  'pick a folder': /pickFolder\(/,
  'a folder used before': /setWorkdir\(/,
  'the look': /nextTheme\(|setTheme\(/,
  'the companion bar': /companionToggle\(|companionSet\(/,
  'stay on top': /\.pin\(/,
  'the Codex model': /setModel\(/,
  'both efforts': /setEffort\(/,
  'what Codex may do': /setMode\(/,
  'the Codex account': /codexAccountNext\(/,
  'the steps of a workflow': /openSteps\(|setWorkflow\(|saveWorkflow\(/,
  'an earlier workflow': /showFlow\(/,
  'choose a step': /\.select\(/,
  'progress, brief and result': /setTab\(|data-tab|'brief'/,
  'the page of one AI': /setPane\(/,
  'pause and go on': /togglePause\(/,
  'say something': /\.send\(/,
  'whom to tell': /cycleTarget\(/,
  'answer a question': /\.answer\(/,
  'open a tab': /selectTab\(|tabAt\(/,
  'close a tab': /closeTab\(/,
  'steps by hand': /onKey|keydown/,
}
for (const [look, source] of Object.entries(LOOKS)) {
  test(`the ${look} look offers everything`, () => {
    const missing = Object.entries(ACTIONS).filter(([, sign]) => !sign.test(source)).map(([name]) => name)
    assert.deepEqual(missing, [])
  })
}
