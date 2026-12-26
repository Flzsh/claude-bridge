import type { Girl } from '../../../../core/cast'
import { claude } from './claude'
import { gemini } from './gemini'
import { gpt } from './gpt'
import type { World } from './world'

export const WORLDS: Record<Girl, World> = { claude, gpt, gemini }
