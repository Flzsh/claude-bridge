// What a system other than Windows does not let Bridge do is left out there, and said in the window
// in the words below. The reasons are from Electron's documentation and source (version 45) and
// Chromium's; none of it was tried on such a computer.

/** Linux with Wayland: a program may not say where its windows go, keep them on top, or ask where the
 * pointer is, and the last of these can end the app (electron.d.ts: setBounds, setAlwaysOnTop,
 * getCursorScreenPoint; electron issue 41559). `ozone` is the display Electron took, "wayland" or "x11". */
export const onWayland = (platform: string, ozone: string, session = '') => platform === 'linux' && (ozone || session) === 'wayland'

/** What is in the way of the figures here, in words; '' when nothing is. `failed`: why they could not be drawn. */
export function deskNote({ platform, wayland, on, failed }: { platform: string; wayland: boolean; on: boolean; failed: string }): string {
  if (wayland) return 'The figures and the companion bar need X11: on Wayland a program may not place its windows.'
  if (failed) return /webgl/i.test(failed) ? 'The figures need WebGL 2, and the graphics driver here does not give it.' : 'The figures could not be drawn on this computer.'
  // Chromium draws a see-through window only where a compositor runs (ui/gfx/x/visual_manager.cc): without one
  // theirs, as large as the screen, would be black. Nothing tells the app beforehand, so there they wait to be asked.
  if (platform === 'linux' && !on) return 'They come out when you let them. Without a compositor their window would be black.'
  return ''
}
