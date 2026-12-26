// Builds the app with esbuild: the main process and preload for Node (CommonJS),
// the window's script for the browser, and the static files beside it.
// `node build.mjs --tests` also bundles test/*.spec.ts into dist-test/ for `node --test`.
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, 'dist')
const common = { bundle: true, sourcemap: 'linked', logLevel: 'warning', target: 'es2023', tsconfig: join(here, 'tsconfig.json') }

const testsOnly = process.argv.includes('--tests-only')
if (!testsOnly) await buildApp()
if (testsOnly || process.argv.includes('--tests')) await buildTests()

async function buildApp() {
rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })

await build({
  ...common,
  entryPoints: { main: join(here, 'src/main/main.ts'), preload: join(here, 'src/main/preload.ts'), door: join(here, 'src/pets/door.ts') },
  outdir: dist,
  outExtension: { '.js': '.cjs' },
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
})

await build({
  ...common,
  entryPoints: { renderer: join(here, 'src/renderer/app.ts'), companion: join(here, 'src/renderer/companion.ts'), desk: join(here, 'src/pets/desk.ts'), menu: join(here, 'src/pets/menu.ts') },
  outdir: dist,
  platform: 'browser',
  format: 'iife',
})

// file by file: copying a whole folder (cpSync, recursive) ends Node.js 22 to 24 on Windows where the path has a letter
// outside ASCII, as in C:\Users\José
for (const file of ['index.html', 'styles.css', 'companion.html', 'companion.css']) copyFileSync(join(here, 'src/renderer', file), join(dist, file))
copyFileSync(join(here, 'src/renderer/house/house.css'), join(dist, 'house.css'))
const art = join(here, 'src/renderer/house/art')
mkdirSync(join(dist, 'house'), { recursive: true })
for (const file of readdirSync(art)) copyFileSync(join(art, file), join(dist, 'house', file))
for (const file of ['desk.html', 'desk.css', 'menu.html', 'menu.css']) copyFileSync(join(here, 'src/pets', file), join(dist, file))
// The drawing engine: plain scripts in one scope, joined in their numbered order.
const engine = join(here, 'src/pets/engine')
writeFileSync(join(dist, 'engine.js'), readdirSync(engine).filter(name => name.endsWith('.js')).sort().map(name => readFileSync(join(engine, name), 'utf8')).join('\n'))
// The serif, from the OFL-licensed @fontsource package: nothing is fetched at run time.
const fonts = join(here, 'node_modules/@fontsource-variable/literata/files')
mkdirSync(join(dist, 'fonts'), { recursive: true })
for (const name of ['literata-latin-wght-normal.woff2', 'literata-latin-wght-italic.woff2']) {
  copyFileSync(join(fonts, name), join(dist, 'fonts', name))
}
// Its license asks to travel with every copy of the font.
copyFileSync(join(fonts, '../LICENSE'), join(dist, 'fonts/LICENSE'))
// Written last: launch.js treats the build as current only when this exists.
writeFileSync(join(dist, '.complete'), new Date().toISOString())
}

async function buildTests() {
  const out = join(here, 'dist-test')
  rmSync(out, { recursive: true, force: true })
  const tests = readdirSync(join(here, 'test')).filter(name => name.endsWith('.spec.ts'))
  await build({
    ...common,
    entryPoints: tests.map(name => join(here, 'test', name)),
    outdir: out,
    outExtension: { '.js': '.mjs' },
    platform: 'node',
    format: 'esm',
    external: ['electron'],
  })
}
