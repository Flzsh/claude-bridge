// Claude's things: books, letters, pressed plants, old wood and brass.
import { card } from './claude-card'
import { Bookcase } from './claude-menu'
import type { World } from './world'

export const claude: World = { fonts: ['500 15px Literata', '600 15px Literata', '700 30px Literata', 'italic 500 13px Literata'], card, menu: () => new Bookcase() }
