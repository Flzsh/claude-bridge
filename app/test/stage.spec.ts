import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardPlace, covers, deskOf, inside, isOn, leastHiding, menuAt, nearest, rowMiddle, setsBetter, setUp, spread, unitOf, wallAt, wallsOf } from '../src/pets/stage'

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
  assert.ok(x - (500 + 330) * u >= -0.01)
  assert.equal(rowMiddle(800, 3, u, area), 800)
  assert.equal(rowMiddle(0, 3, unitOf(480), { ...area, width: 500 }), 250)
})
test('what is wider than the screen stands in its middle', () => {
  const small = { x: 0, y: 0, width: 960, height: 700 }
  const team = { x: 480, half: (946 + 30) * unitOf(480), least: 946 * unitOf(480) }
  assert.equal(setUp(team, [], [], small, []), 480)
  assert.equal(setUp({ ...team, x: 900 }, [], [], small, []), 480)
  assert.deepEqual(spread([{ x: 100, half: 700 }], [], { ...small, x: 200 }), [680])
  // with no room at all for a second one nobody is pushed over the edge
  for (const x of spread([{ x: 0, half: 600 }, { x: 960, half: 100 }], [], small)) assert.ok(x >= 100 && x <= 860)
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
test('a full screen brings everybody closer together, not on top of each other', () => {
  const at = (width: number, blocks: { x: number; half: number; least: number }[] = []) =>
    spread([300, 310, 320].map(x => ({ x, half: 100, least: 60 })), blocks, { x: 0, y: 0, width, height: 500 }).sort((a, b) => a - b)
  const apart = (list: number[]) => Math.min(list[1]! - list[0]!, list[2]! - list[1]!)
  assert.ok(apart(at(900)) >= 199)
  const close = at(420)
  assert.ok(apart(close) >= 119 && close[0]! >= 59 && close[2]! <= 361, String(close))
  // beside a desk, too: it makes room as far as it can
  const beside = at(700, [{ x: 150, half: 200, least: 120 }])
  assert.ok(apart(beside) >= 119 && beside[0]! >= 150 + 120 + 60 - 1 && beside[2]! <= 641, String(beside))
})
test('the building: pictures take turns, the owner\'s floor changes no place', () => {
  const desk = deskOf([{ who: 'gpt' }, { who: 'you' }, { who: 'gpt' }, { who: 'claude+gpt' }])
  assert.deepEqual(desk.tower.map(f => `${f.who}${f.i}`), ['you0', 'gpt0', 'you1', 'gpt1', 'claude+gpt0'])
  assert.equal(desk.site, 3)
})

test('whoever has to make room stands beside the cards of the window, not in front of them', () => {
  const page = { x: 0, y: 0, width: 857, height: 480 }
  const her = { x: 620, half: 49, least: 38 }
  const team = { x: 650, half: 127, least: 122 }
  const card = { x: 263, half: 237 }
  // the nearest free place is in front of the card; there is one beside the team on the other side
  assert.ok(spread([her], [team], page)[0]! < 500)
  assert.ok(spread([her], [team], page, [card])[0]! > 770)
  // whoever stands in front of it steps aside, unless she was put there to stay
  assert.ok(spread([{ ...her, x: 420 }], [team], page, [card])[0]! > 770)
  assert.deepEqual(spread([{ ...her, x: 420 }], [team], page, [card], true), [420])
  // no room beside it: in front of it rather than on top of the team
  const tight = { ...page, width: 800 }
  assert.deepEqual(spread([her], [team], tight, [card]), spread([her], [team], tight))
})

test('nobody stands in front of what is read in the window, the most important first', () => {
  const screen = { x: 0, y: 0, width: 1536, height: 816 }
  const block = (from: number, to: number) => ({ x: (from + to) / 2, half: (to - from) / 2 })
  const three = [900, 1150, 1400].map(x => ({ x, half: 97, least: 74 }))
  const over = (at: number[], read: { x: number; half: number }[]) => at.filter((x, i) => covers({ ...three[i]!, x }, read) >= 0).length
  const apart = (at: number[]) => at.every((a, i) => at.every((b, k) => i === k || Math.abs(a - b) >= 147))
  // the window over the whole screen: a long review on the right, the building and its tags on the left
  const house = [block(1130, 1510), block(190, 515), block(520, 820)]
  const there = spread(three, [], screen, house)
  assert.equal(over(there, house), 0, String(there))
  assert.ok(apart(there), String(there))
  // asked again they stay
  assert.deepEqual(spread(three, [], screen, house), there)
  // a row of keys all over the ground: the line one types on stays free
  const line = block(30, 800), keys = block(20, 1500)
  const beside = spread(three, [], screen, [line, keys])
  assert.equal(over(beside, [line]), 0, String(beside))
  // room for two beside the line, the words on the sheet and the cards: the third stands in front of the last of them only
  const drawn = [block(204, 921), block(1160, 1495), block(330, 540)]
  const full = spread(three, [], screen, drawn)
  assert.equal(over(full, drawn.slice(0, 1)), 0, String(full))
  assert.equal(over(full, drawn), 1, String(full))
  assert.ok(apart(full), String(full))
  // room for one only: she takes it, and nobody is pushed onto her
  const small = { ...screen, width: 760 }, wide = block(170, 760)
  const some = spread(three.map((one, i) => ({ ...one, x: 200 + i * 200 })), [], small, [wide])
  assert.equal(over(some, [wide]), 2, String(some))
  assert.ok(apart(some), String(some))
  // a team sets up beside it as well
  const team = { x: 400, half: 160, least: 150 }
  assert.equal(covers({ ...team, x: setUp(team, [], [], screen, [line]) }, [line]), -1)
})

test('a team sets up a step to the side when that leaves the third a place beside it', () => {
  const page = { x: 0, y: 0, width: 857, height: 480 }
  const card = { x: 263, half: 237 }
  const her = { x: 620, half: 55, least: 42 }
  const team = { x: 643, half: 141, least: 135 }
  const x = setUp(team, [her], [], page, [card])
  assert.ok(x < 643 && x > 620, `a small step: ${x}`)
  assert.ok(spread([her], [{ ...team, x }], page, [card])[0]! > 770)
  // nothing to read there, or nobody resting: it stays where it was put
  assert.equal(setUp(team, [her], [], page, []), 643)
  assert.equal(setUp(team, [], [], page, [card]), 643)
  // no place for her even so
  assert.equal(setUp(team, [her], [], { ...page, width: 800 }, [card]), setUp(team, [], [], { ...page, width: 800 }, [card]))
})

test('her card and her menu go where they hide least', () => {
  const page = { x: 0, y: 0, width: 1500, height: 900 }
  const girl = (x: number) => ({ x: x - 75, y: 720, width: 150, height: 176 })
  const over = (x: number, height: number) => ({ at: inside({ x: x - 160, y: 720 - height, width: 320, height }, page), cost: 0, name: 'over' })
  const beside = (x: number) => ({ at: inside({ x: x + 80, y: 720, width: 320, height: 176 }, page), cost: 0.4, name: 'beside' })
  // alone, or in a row whose hair it only just touches: over her head
  assert.equal(leastHiding([over(700, 190), beside(700)], girl(700), []).name, 'over')
  assert.equal(leastHiding([{ ...over(700, 190), at: { ...over(700, 190).at, y: 546 } }, beside(700)], girl(700), [girl(490), girl(910)]).name, 'over')
  // somebody sits on her head: beside her
  assert.equal(leastHiding([over(700, 190), beside(700)], girl(700), [{ ...girl(700), y: 550 }]).name, 'beside')
  // no room above her: moved onto the screen it would lie over her face
  const high = { ...girl(700), y: 60 }
  assert.equal(leastHiding([{ at: inside({ x: 540, y: -130, width: 320, height: 190 }, page), cost: 0, name: 'over' }, { at: { x: 780, y: 60, width: 320, height: 176 }, cost: 0.4, name: 'beside' }], high, []).name, 'beside')
  // all of it stays on the screen
  assert.deepEqual(inside({ x: 1400, y: -20, width: 320, height: 200 }, page), { x: 1180, y: 0, width: 320, height: 200 })
})

test('a friend moves up a little rather than walk past everybody for more room', () => {
  const area = { x: 0, y: 0, width: 1500, height: 900 }
  const girl = (x: number) => ({ x, half: 93, least: 71 })
  const [claude, gemini] = spread([girl(930), girl(1350)], [{ x: 1140, half: 189, least: 84 }], area)
  assert.ok(claude! > 850 && claude! <= 930, `claude ${claude}`)
  assert.ok(gemini! > 1340 && gemini! < 1430, `gemini ${gemini}`)
})

test('a menu opens where every face can still be seen, and near the hand', () => {
  const page = { x: 0, y: 0, width: 1280, height: 720 }, girl = (x: number) => ({ x: x - 145, y: 165, width: 290, height: 327 }), size = { width: 306, height: 375 }
  const face = (x: number) => ({ x: x - 87, y: 198, width: 174, height: 137 }), over = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  for (const [who, hand] of [[270, 300], [640, 660], [1050, 1070]] as const) {
    const at = menuAt(size, { x: hand, y: 360 }, { her: girl(who), others: [270, 640, 1050].filter(x => x !== who).map(girl) }, page)
    for (const x of [270, 640, 1050]) assert.equal(over(at, face(x)), false, `the menu of ${who} hides the face of ${x}`)
    assert.ok(at.x >= 0 && at.y >= 0 && at.x + at.width <= 1280 && at.y + at.height <= 720)
  }
  // alone on the ground of a screen: at her side, standing on the same ground
  const alone = menuAt(size, { x: 700, y: 800 }, { her: { x: 600, y: 700, width: 200, height: 340 }, others: [] }, { x: 0, y: 0, width: 1920, height: 1040 })
  assert.deepEqual([alone.x, alone.y], [800, 665])
  // and with nobody there it opens at the hand
  assert.deepEqual(menuAt(size, { x: 700, y: 600 }, null, page), { x: 676, y: 249, ...size })
})

test('a card hides nobody\'s face, keeps to its owner and does not change places for nothing', () => {
  const u = 190 / 600, card = { w: 280, h: 180, gap: 12 }
  const girl = (x: number, foot = 890) => ({ face: { x: x - 96 * u, y: foot - 330 * u, width: 192 * u, height: 148 * u }, body: { x: x - 205 * u, y: foot - 540 * u, width: 410 * u, height: 540 * u } })
  type Box = { x: number; y: number; width: number; height: number }
  const over = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  const away = (a: Box, b: Box) => Math.hypot(Math.max(a.x - b.x - b.width, 0, b.x - a.x - a.width), Math.max(a.y - b.y - b.height, 0, b.y - a.y - a.height))
  const wide = { x: 0, y: 0, width: 1440, height: 900 }, narrow = { x: 0, y: 0, width: 420, height: 900 }
  const scenes = { row: [girl(180), girl(330), girl(480)], hug: [girl(330), girl(250, 860), girl(410, 860)], stack: [girl(210), girl(210, 770), girl(210, 650)] }
  for (const [page, area] of Object.entries({ wide, narrow })) for (const [name, all] of Object.entries(scenes)) for (const [i, her] of all.entries()) {
    if (page === 'narrow' && name === 'row' && i === 2) continue
    const others = all.filter(one => one !== her), to = cardPlace(card, her, others, area, null), at = to.at
    for (const one of all) assert.equal(over(at, one.face), false, `${page}, ${name}: the card of ${i} hides the face of ${all.indexOf(one)}`)
    assert.ok(at.x >= 0 && at.y >= 0 && at.x + at.width <= area.width && at.y + at.height <= area.height)
    if (page === 'wide' && name === 'row') for (const one of others) assert.ok(away(at, her.face) <= away(at, one.face) + 3, `the card of ${i} is nearer to ${all.indexOf(one)}`)
    // she breathes: the card stays where it is
    const breath = { face: { ...her.face, y: her.face.y + 3 }, body: her.body }
    assert.equal(cardPlace(card, breath, others, area, to.key).key, to.key)
  }
})

test('a team that finds no place off the words sets up before what matters least, and as large as it may', () => {
  // each size as it was tried, the largest first: how many are off the words, and the first thing the team lies on
  const pick = (ways: { off: number; on: number }[]) => ways.reduce<{ off: number; on: number } | null>((best, one) => (setsBetter(one, best) ? one : best), null)
  // the field first, then the bar of keys: smaller it clears the field
  assert.deepEqual(pick([{ off: 0, on: 0 }, { off: 0, on: 2 }, { off: 0, on: 2 }]), { off: 0, on: 2 })
  const alike = [{ off: 0, on: 1 }, { off: 0, on: 1 }]
  assert.equal(pick(alike), alike[0])
  // off everything counts for more, and with it more of the others
  assert.deepEqual(pick([{ off: 0, on: 5 }, { off: 1, on: -1 }, { off: 3, on: -1 }, { off: 3, on: -1 }]), { off: 3, on: -1 })
})
