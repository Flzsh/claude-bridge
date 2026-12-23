// Each one's own small mark, drawn here: Claude's open book, GPT's ringed
// planet, Gemini's twin sparkle. The same marks stand for them everywhere.
import type { Girl } from '../../../core/cast'

const INK = '#43342a'
const art: Record<Girl, string> = {
  claude: `<path d="M14 8.2C11.6 6 7.4 5.4 3.6 6.4v14.2c3.8-1 8-.3 10.4 1.8 2.4-2.1 6.6-2.8 10.4-1.8V6.4C20.6 5.4 16.4 6 14 8.2z" fill="#fff"/><path d="M3.6 6.4c3.8-1 8-.4 10.4 1.8v14.2c-2.4-2.1-6.6-2.8-10.4-1.8z" fill="#f0a57c"/><path d="M14 8.2v14.2M17 11.4c1.500-.6 3-.8 4.600-.7M17 14.800c1.500-.6 3-.8 4.600-.7" fill="none"/>`,
  gpt: `<circle cx="14" cy="14" r="7.200" fill="#b7a8ee"/><path d="M8.200 10.200c3 .9 7.400.8 11-.6M7 15.400c2.700 1.200 6 1.500 9 1" fill="none" stroke-width="1.100"/><path d="M8 18.600C4.400 20.600 2 21.200 1.700 20.200c-.4-1.500 4.600-5.300 11.300-8.500S25.600 7.200 26.300 8.500c.5 1-2.200 3.300-5.800 5.500" fill="none"/>`,
  gemini: `<path d="M11.500 3.600c.9 5.400 3 7.600 8.200 8.600-5.200 1-7.300 3.300-8.200 8.700-.9-5.400-3-7.700-8.200-8.700 5.200-1 7.300-3.200 8.200-8.600z" fill="#8fa4ff"/><path d="M20.800 15.200c.5 3 1.700 4.200 4.500 4.800-2.800.6-4 1.900-4.500 4.900-.5-3-1.700-4.300-4.500-4.900 2.800-.6 4-1.800 4.500-4.800z" fill="#ffd0e4"/>`,
}
export const mark = (who: Girl, size = 28): string =>
  `<svg viewBox="0 0 28 28" width="${size}" height="${size}" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art[who]}</svg>`
