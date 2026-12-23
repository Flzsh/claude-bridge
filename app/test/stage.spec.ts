import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deskOf, isOn, nearest, rowMiddle, unitOf, wallAt, wallsOf } from '../src/pets/stage'

const area = { x: 0, y: 0, width: 1600, height: 900 }

test('the size has a smallest and a largest', () => {
  assert.equal(unitOf(5), 72 / 600)
  assert.equal(unitOf(300), 0.5)
  assert.equal(unitOf(5000), 480 / 600)
})
test('the click counts on her, not on the empty corners around her', () => {
  const foot = { x: 500, y: 880 }, u = unitOf(300)
  assert.ok(isOn('claude', foot, u, { x: 500, y: 880 - 200 }))
  assert.ok(isOn('claude', foot, u, { x: 500, y: 880 - 40 }))
  assert.ok(!isOn('claude', foot, u, { x: 500 + 95, y: 880 - 20 }))
  assert.ok(!isOn('claude', foot, u, { x: 500, y: 880 - 320 }))
  assert.ok(isOn('claude', foot, u, { x: 500, y: 880 - 320 }, { x: 0, y: -200 }))
})
test('a wall is an outer edge only', () => {
  assert.deepEqual(wallsOf(area, 400, []), ['left', 'right'])
  assert.deepEqual(wallsOf(area, 400, [{ x: 1600, y: 0, width: 1600, height: 900 }]), ['left'])
  assert.equal(wallAt(area, ['left'], 12), 'left')
  assert.equal(wallAt(area, ['left'], 1595), null)
  assert.equal(wallAt(area, ['left', 'right'], 800), null)
})
test('a row stays on the screen', () => {
  const u = unitOf(190)
  const x = rowMiddle(10, 3, u, area)
  assert.ok(x - (402 + 330) * u >= -0.01)
  assert.equal(rowMiddle(800, 3, u, area), 800)
  assert.equal(rowMiddle(0, 3, unitOf(480), { ...area, width: 500 }), 250)
})
test('nobody stands on somebody, and everybody stays on the screen', () => {
  const blocks: { x: number; half: number }[] = []
  for (const want of [1580, 1585, 1590]) blocks.push({ x: nearest(want, 65, blocks, area), half: 65 })
  assert.equal(blocks[0]!.x, 1535)
  for (const a of blocks) for (const b of blocks) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 129)
  for (const one of blocks) assert.ok(one.x + 65 <= 1600 && one.x - 65 >= 0)
  assert.equal(nearest(800, 65, [{ x: 200, half: 100 }], area), 800)
  // no room at all: where she wanted to be
  assert.equal(nearest(800, 65, [{ x: 800, half: 900 }], area), 800)
})
test('the building: pictures take turns, the owner\'s floor changes no place', () => {
  const desk = deskOf([{ who: 'gpt' }, { who: 'you' }, { who: 'gpt' }, { who: 'claude+gpt' }])
  assert.deepEqual(desk.tower.map(f => `${f.who}${f.i}`), ['you0', 'gpt0', 'you1', 'gpt1', 'claude+gpt0'])
  assert.equal(desk.site, 3)
})
