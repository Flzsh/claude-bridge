import assert from 'node:assert/strict'
import { test } from 'node:test'

import { barOf, spotOf } from '../src/main/spot'

const big = { x: 0, y: 0, width: 1920, height: 1032 }
const side = { x: 1920, y: 0, width: 1280, height: 984 }

test('the window opens in the middle of the main screen the first time', () => {
  assert.deepEqual(spotOf(null, [big, side]), { x: 370, y: 126, width: 1180, height: 780 })
})
test('and is never larger than a small one', () => {
  assert.deepEqual(spotOf(null, [{ x: 0, y: 0, width: 1280, height: 680 }]), { x: 50, y: 12, width: 1180, height: 656 })
})
test('it opens where it was left, on whichever screen that is', () => {
  const left = { x: 2000, y: 60, width: 1000, height: 700 }
  assert.deepEqual(spotOf(left, [big, side]), left)
})
test('where that screen is gone, it is back on the main one', () => {
  assert.deepEqual(spotOf({ x: 2000, y: 60, width: 1000, height: 700 }, [big]), { x: 370, y: 126, width: 1180, height: 780 })
})
test('left half outside, it comes in whole; what is no spot does not count', () => {
  assert.deepEqual(spotOf({ x: 1500, y: 600, width: 1180, height: 780 }, [big]), { x: 740, y: 252, width: 1180, height: 780 })
  assert.deepEqual(spotOf({ x: 'a', y: 1 }, [big]).width, 1180)
})

const bar = { width: 268, height: 92 }
const corner = (box: { x: number; y: number }) => [box.x + bar.width, box.y + bar.height]
test('the bar sits in the corner of the main screen until it is moved', () => {
  assert.deepEqual(barOf(null, bar, [big, side]), { x: 1636, y: 928, width: 268, height: 92 })
})
test('it keeps its corner on whichever screen it was left', () => {
  for (const at of [[1000, 500], [1920, 1032], [2500, 400], [3200, 984]] as const) assert.deepEqual(corner(barOf({ x: at[0], y: at[1] }, bar, [big, side])), at)
  // a screen to the left of the main one, and one above it
  assert.deepEqual(corner(barOf({ x: -300, y: 700 }, bar, [big, { x: -1280, y: 0, width: 1280, height: 984 }])), [-300, 700])
  assert.deepEqual(corner(barOf({ x: 900, y: -200 }, bar, [big, { x: 0, y: -1080, width: 1920, height: 1040 }])), [900, -200])
})
test('where that screen is gone, the bar is at the near edge of one that is there, and whole', () => {
  assert.deepEqual(corner(barOf({ x: 2500, y: 400 }, bar, [big])), [1920, 400])
  assert.deepEqual(corner(barOf({ x: -300, y: 5000 }, bar, [big])), [268, 1032])
})
