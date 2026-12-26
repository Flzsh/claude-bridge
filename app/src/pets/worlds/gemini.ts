// Gemini's things: her concert. A screen that drones carry in, a stage in a flight case, and light to run it with.
import { card } from './gemini-card'
import { Case } from './gemini-menu'
import type { World } from './world'

export const gemini: World = { fonts: [], card, menu: () => new Case() }
