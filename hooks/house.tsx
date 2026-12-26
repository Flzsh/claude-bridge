// The painted pane as Claude Code draws it: the scene's layers (core/pane-scene.ts), each a
// still picture in a box of its own, one over another, and on top the controls in rows.
// Offsets here are made of clear pictures, since boxes are placed in characters and a
// painting needs its pixels.

import type { ElementTable, EngineInterface } from 'claude-code'

import type { HouseModel } from '../types'
import { artOf, CLEAR, houseScene, type Act, type Press, type Scene, type SceneView } from '../core/pane-scene'
import type { PaneTheme } from '../core/pane'
import { isDark, type Sky } from '../core/sky'

type Els = Pick<ElementTable<'desktop'>, 'Box' | 'Button' | 'Svg'>

// ---------------------------------------------------------------- the pictures

/** Each picture as a data address, read once; '' is one that could not be read. */
const pictures = new Map<string, string>()

/** Reads what a model needs. False when the sky or a figure is missing: then the plain picture stands in. */
export async function loadArt($: EngineInterface, root: string, model: HouseModel, sky: Sky, still: boolean): Promise<Record<string, string> | null> {
  const names = artOf(model, sky, still)
  await Promise.all(names.filter(name => !pictures.has(name)).map(async name => {
    try {
      pictures.set(name, `data:image/avif;base64,${(await $.fs.read(`${root}/hooks/assets/${name}.avif`, { as: 'bytes' })).base64}`)
    } catch {
      pictures.set(name, '')
    }
  }))
  if (names.every(name => !pictures.get(name))) return null
  return Object.fromEntries(names.map(name => [name, pictures.get(name) ?? '']))
}

// ---------------------------------------------------------------- the sheet under it

/** The colours of the list of runs below the painting: a sheet of paper by day, a night-blue one in
 * the dark. A brief and a reply are Claude Code's own text, light or dark as its window is, so they
 * lie on the colour that goes with it. */
export const sheetTheme = (sky: Sky): PaneTheme =>
  isDark(sky)
    ? { ground: '#27264a', edge: '#6a639c', waitingEdge: '#e3a74a', ink: '#f6eee1', dim: '#b9b0cf', accent: '#f0a27c', ok: '#9fce8f', warn: '#efbd6b', bad: '#f0988a', running: '#efbd6b', slip: 'inverseText', mono: false, italic: false }
    : { ground: '#fffaf0', edge: '#43342a', waitingEdge: '#96590a', ink: '#43342a', dim: '#75624f', accent: '#bc5428', ok: '#3f7a3a', warn: '#96590a', bad: '#a3301b', running: '#96590a', slip: 'inverseText', mono: false, italic: false }

export const sheetMakers = (sky: Sky) => (isDark(sky) ? { claude: '#f0a27c', codex: '#c4b8f7', gemini: '#a8b6ff' } : { claude: '#b04c22', codex: '#6352ad', gemini: '#4353cf' })

// ---------------------------------------------------------------- the scene, kept until it changes

let sceneKey = ''
let scene: Scene | null = null
export function sceneOf(model: HouseModel, view: SceneView): Scene {
  const key = JSON.stringify([model, { ...view, art: Object.keys(view.art).filter(name => view.art[name]) }])
  if (!scene || key !== sceneKey) {
    scene = houseScene(model, view)
    sceneKey = key
  }
  return scene
}

/** The pane's pixels for its cells: width in full, height for the painting to fill it. */
export const paneSize = (columns: number, rows: number) => ({
  width: Math.min(720, Math.max(216, columns > 0 ? columns * 7 - 4 : 420)),
  height: Math.min(900, Math.max(500, rows > 0 ? rows * 18 - 30 : 660)),
})

/** The scene as boxes. `press` hears what was pressed. */
export function drawScene({ Box, Button, Svg }: Els, { w, h: tall, layers, presses }: Scene, press: (act: Act, id: string) => unknown) {
  const gap = (key: string, width: number, height: number) => (width > 0 && height > 0 ? <Svg key={key} source={CLEAR} alt="" width={Math.round(width)} height={Math.round(height)} /> : null)
  // the controls lie in one layer: each layer covers all above it, and would take its presses
  const rows: { y: number; h: number; list: Press[] }[] = []
  for (const one of [...presses].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1)
    if (row && row.y === one.y) { row.list.push(one); row.h = Math.max(row.h, one.h) } else rows.push({ y: one.y, h: one.h, list: [one] })
  }
  let down = 0
  return (
    <Box flexDirection="column">
      {gap('tall', 1, tall)}
      {layers.map(layer => (
        <Box key={`at-${layer.key}`} position="absolute" top={0} left={0} width="100%" flexDirection="column" alignItems="center">
          {gap('y', 1, layer.y)}
          <Box flexDirection="row" gap={0}>
            {gap('x', layer.x, 1)}
            <Svg source={layer.source} alt={layer.alt} width={Math.round(layer.w)} height={Math.round(layer.h)} />
            {gap('r', w - layer.x - layer.w, 1)}
          </Box>
        </Box>
      ))}
      <Box key="at-controls" position="absolute" top={0} left={0} width="100%" flexDirection="column" alignItems="center">
        {rows.map(row => {
          const above = row.y - down
          down = row.y + row.h
          let across = 0
          return (
            <Box key={`row-${row.list[0]!.key}`} flexDirection="column">
              {gap('y', 1, above)}
              <Box flexDirection="row" gap={0}>
                {row.list.flatMap(one => {
                  const before = one.x - across
                  across = one.x + one.w
                  return [
                    gap(`x-${one.key}`, before, 1),
                    // the ring under it shows while the pointer is on it; the button lies above, so it takes the press
                    <Box key={`on-${one.key}`} flexDirection="column">
                      {gap('room', one.w, one.h)}
                      {one.hover ? (
                        <Box position="absolute" top={0} left={0} display="none" hover={{ display: 'flex' }}>
                          <Svg source={one.hover} alt="" width={Math.round(one.w)} height={Math.round(one.h)} />
                        </Box>
                      ) : null}
                      <Box position="absolute" top={0} left={0}>
                        <Button key={one.key} label={one.label} plain onPress={async () => press(one.act, one.id)}>
                          <Svg source={one.source} alt="" width={Math.round(one.w)} height={Math.round(one.h)} />
                        </Button>
                      </Box>
                    </Box>,
                  ]
                })}
                {gap('r', w - across, 1)}
              </Box>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
