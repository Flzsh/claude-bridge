// A leaf that draws nothing: it tells the pane whether the person asked for less motion,
// which the pictures cannot know themselves.

import type { ClientSurface } from 'claude-code'

export default function Motion(_props: unknown, surface: ClientSurface<boolean>) {
  const { Box } = surface.elements
  if (surface.state !== surface.isMotionReduced) {
    surface.setState(surface.isMotionReduced)
    surface.post({ still: surface.isMotionReduced })
  }
  return <Box />
}
