// The three as they stand in a menu: a face in a frame, or the whole small figure.
import type { Girl } from '../../../../core/cast'
import type { Faces, Pen2D } from './world'

/** Where her face is in her picture: the middle and how much round it, as parts of the picture's height. */
const FACE: Record<Girl, [number, number, number]> = { claude: [250 / 640, 182 / 640, 345 / 640], gpt: [283 / 640, 188 / 640, 365 / 640], gemini: [272 / 640, 196 / 640, 372 / 640] }
export function face(g: Pen2D, faces: Faces, who: Girl, x: number, y: number, s: number, clip: Path2D) {
  const im = faces[who]
  if (!im) return
  const [cx, cy, r] = FACE[who], h = im.height
  g.save()
  g.clip(clip)
  g.imageSmoothingQuality = 'high'
  g.drawImage(im, (cx - r / 2) * h, (cy - r / 2) * h, r * h, r * h, x - s / 2, y - s / 2, s, s)
  g.restore()
}
/** Herself, the middle of her face at x, y, as large as in `face`; nothing is cut off. For one who walks about. */
export function bust(g: Pen2D, faces: Faces, who: Girl, x: number, y: number, s: number) {
  const im = faces[who]
  if (!im) return
  const [cx, cy, r] = FACE[who], h = s / r
  g.save()
  g.imageSmoothingQuality = 'high'
  g.drawImage(im, x - cx * h, y - cy * h, (h * im.width) / im.height, h)
  g.restore()
}
/** Her whole figure, `h` high, standing on y. */
export function figure(g: Pen2D, faces: Faces, who: Girl, x: number, y: number, h: number) {
  const im = faces[who]
  if (!im) return
  const w = (h * im.width) / im.height
  g.save()
  g.imageSmoothingQuality = 'high'
  g.drawImage(im, x - w / 2, y - h, w, h)
  g.restore()
}
