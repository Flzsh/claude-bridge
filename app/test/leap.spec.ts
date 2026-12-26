import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GRAV, meets, onWay, planLeap, reachOf, type Leap, type Spot } from '../src/pets/leap'

const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)
const steps = (leap: Leap, to: Spot) => Array.from({ length: Math.ceil(leap.T * 3) + 1 }, (_, i) => onWay(leap, to, i / 3))

test('a leap begins where she stands and ends where she wants to, at the size she has there', () => {
  for (const flies of [true, false]) for (const [from, to] of [[{ x: 1200, y: 897 }, { x: 380, y: 514 }], [{ x: 380, y: 514 }, { x: 1200, y: 897 }]] as [Spot, Spot][]) {
    const leap = planLeap(flies, from, to, [0.32, 0.16])
    const a = onWay(leap, to, 0), b = onWay(leap, to, leap.T)
    near(a.x, from.x); near(a.y, from.y); near(a.u, 0.32); near(b.x, to.x); near(b.y, to.y); near(b.u, 0.16)
  }
})
test('the two who cannot fly are pulled down evenly, as by everything else', () => {
  const leap = planLeap(false, { x: 1000, y: 897 }, { x: 600, y: 514 }, [0.32, 0.2])
  near(leap.g, GRAV * 0.26)
  const way = steps(leap, { x: 600, y: 514 })
  for (let i = 1; i + 2 < way.length; i++) near((way[i + 1]!.y - 2 * way[i]!.y + way[i - 1]!.y) * 9, leap.g, 0.05)
  assert.ok(Math.min(...way.map(one => one.y)) < 514 - 15, 'she comes down on the roof from above')
})
test('nobody is in the air for longer than 1.4 seconds, and nobody changes her size at a stroke', () => {
  for (const flies of [true, false]) for (const u of [0.12, 0.32, 0.8]) for (const y of [600, 200]) {
    const to = { x: 400, y }, leap = planLeap(flies, { x: 400 + reachOf(u, 0.2), y: 897 }, to, [u, 0.2])
    assert.ok(leap.T <= 28)
    const way = steps(leap, to)
    for (let i = 1; i < way.length; i++) assert.ok(Math.abs(way[i]!.u - way[i - 1]!.u) < 0.08 * Math.max(u, 0.2))
  }
})
test('two who would fly through each other are seen beforehand', () => {
  const u: [number, number] = [0.3, 0.2]
  const a = planLeap(false, { x: 900, y: 897 }, { x: 500, y: 514 }, u), b = planLeap(false, { x: 1100, y: 897 }, { x: 300, y: 514 }, u)
  assert.ok(meets(b, { x: 300, y: 514 }, a, { x: 500, y: 514 }, 0))
  assert.ok(!meets(b, { x: 900, y: 514 }, a, { x: 500, y: 514 }, 0))
})
