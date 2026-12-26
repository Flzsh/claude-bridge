// What is left out on a system that does not allow it, and the words for it.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { deskNote, onWayland } from '../src/main/system'

const fine = { platform: 'win32', wayland: false, on: true, failed: '' }

test('Wayland is only where Electron took it, or where it names nothing and the session is one', () => {
  assert.equal(onWayland('linux', 'wayland', 'wayland'), true)
  assert.equal(onWayland('linux', '', 'wayland'), true)
  // started with --ozone-platform=x11 in a Wayland session: an X11 program
  assert.equal(onWayland('linux', 'x11', 'wayland'), false)
  assert.equal(onWayland('linux', 'x11', 'x11'), false)
  assert.equal(onWayland('linux', ''), false)
  assert.equal(onWayland('win32', '', 'wayland'), false)
  assert.equal(onWayland('darwin', ''), false)
})

test('nothing is said where nothing is in the way', () => {
  assert.equal(deskNote(fine), '')
  assert.equal(deskNote({ ...fine, on: false }), '')
  assert.equal(deskNote({ ...fine, platform: 'darwin' }), '')
  assert.equal(deskNote({ ...fine, platform: 'linux' }), '')
})

test('Wayland, a missing compositor and a missing WebGL 2 are named', () => {
  assert.match(deskNote({ platform: 'linux', wayland: true, on: false, failed: '' }), /X11.*Wayland/)
  assert.match(deskNote({ ...fine, platform: 'linux', on: false }), /compositor/)
  assert.match(deskNote({ ...fine, failed: 'Error: no WebGL2' }), /WebGL 2/)
  assert.match(deskNote({ ...fine, failed: 'TypeError: x' }), /could not be drawn/)
})
