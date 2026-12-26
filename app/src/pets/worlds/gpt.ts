// GPT's things: an observatory in white porcelain and silver, and the night sky in it.
import { card } from './gpt-card'
import { Observatory } from './gpt-menu'
import type { World } from './world'

export const gpt: World = { fonts: [], card, menu: () => new Observatory() }
