// ---------------------------------------------------------------- Every way a floor can go up. last = when the last tile starts; how = where a tile is, t pictures after it started.
const H3 = (i, j, s) => h3(i * 3 + 1, j + 2, s), out3 = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3), jump = (t, T, d, a) => (t > T ? a * Math.exp(-(t - T) / d) * Math.cos((t - T) * 0.85) : 0)
const LAYS = {
  claude: [
    { n: 'pages', last: 41, when: WHEN.claude, how: HOW.claude },
    // seedlings: every tile comes up out of the old roof and opens like a leaf
    { n: 'garden', last: 42, dust: 'gold', when: (i, j) => Math.abs(i - 5.5) * 3.1 + (2 - j) * 7 + 6 * H3(i, j, 1), how: (i, j, t) => { const u = clamp(t / 15, 0, 1), e = back2(u), b = jump(t, 15, 5, 0.1); return { y: 74 * (1 - out3(u)), x: 16 * Math.sin(u * PI * 2 + i) * (1 - u), rot: (i % 2 ? 0.7 : -0.7) * (1 - e), kx: Math.max(0.05, e + b), ky: Math.max(0.05, 0.3 + 0.7 * e - b), lum: 0.72 + 0.28 * u, a: sm(0, 0.15, u) } } },
    // one long strip of paper unfolds, crease by crease
    { n: 'fold', last: 44, when: i => i * 4, how: (i, j, t) => { const u = clamp(t / 9, 0, 1), e = out3(u), c = Math.cos((1 - e) * PI * 0.94); return { x: -34 * (1 - c), y: -26 * Math.sin(u * PI), kx: c || 0.01, lum: 0.62 + 0.38 * Math.abs(c), rot: -0.16 * Math.sin(u * PI), a: u > 0 ? 1 : 0 } } },
    // set in lead: whole lines slide in from both sides, then the press comes down
    { n: 'press', last: 40, when: (i, j) => (2 - j) * 11 + (j % 2 ? i : 11 - i) * 1.4, how: (i, j, t, r, f, L) => { const u = clamp(t / 14, 0, 1), s = j % 2 ? -1 : 1, z = f - 56; return { x: s * 760 * Math.pow(1 - u, 3), y: jump(t, 14, 3, -5) + (z > 0 ? jump(z, 0, 4, 12) : 0), lum: 1 + (z > 0 ? 0.4 * thump(z, 0, 4) : 0), a: sm(0, 0.12, u) } } },
  ],
  gpt: [
    { n: 'orbit', last: 38, when: WHEN.gpt, how: HOW.gpt },
    // they hang about her like a slow cloud, then gravity is switched on
    { n: 'collapse', last: 2, dust: 'moon', len: 40, when: () => 0, how: (i, j, t) => { const G = 32 + 3 * H3(i, j, 4), u = clamp((t - G) / 7, 0, 1), e = u * u, a = i * 0.7 + j * 2.2 + t * 0.045, R = 330 + 170 * H3(i, j, 2), v = 1 - e, x0 = (i - 5.5) * 64, w = sm(0, 16, t); return { x: (Math.cos(a) * R - x0) * v, y: (-330 + Math.sin(a) * 150 * (0.6 + 0.6 * H3(i, j, 3)) - (j - 1) * 53) * v, rot: (a * 0.8 + 2) * v, k: (0.42 + 0.58 * e) * w, lum: 1 + 0.8 * thump(t, G + 7, 5) * (t > G + 7 ? 1 : 0), a: w } } },
    // a scan line: first the drawing in light, then the thing itself
    { n: 'blueprint', last: 41, dust: 'gold', when: (i, j) => i * 3.6 + j * 0.8, how: (i, j, t) => { const u = clamp(t / 16, 0, 1), g = sm(0.35, 0.8, u); return { y: -22 * (1 - out3(u)), k: 1 + 0.26 * (1 - out3(u)), lum: 2.3 - 1.3 * g, a: sm(0, 0.1, u) * (0.34 + 0.66 * g), rot: 0.12 * (1 - u) * (i % 2 ? 1 : -1) } } },
    // crystals: each tile is struck out of one bright point, from the middle outwards
    { n: 'crystal', last: 39, dust: 'moon', when: (i, j) => Math.hypot(i - 5.5, (j - 1) * 1.6) * 6.2, how: (i, j, t) => { const u = clamp(t / 10, 0, 1), e = back2(u); return { x: -(i - 5.5) * 30 * (1 - out3(u)), y: -(j - 1) * 26 * (1 - out3(u)), k: Math.max(0.04, e), rot: 0.785 * (1 - out3(u)), lum: 1 + 1.6 * Math.exp(-t / 5), a: sm(0, 0.08, u) } } },
  ],
  gemini: [
    { n: 'beat', last: 49, when: WHEN.gemini, how: HOW.gemini },
    // stickers, slapped on from your side of the glass
    { n: 'stickers', last: 44, when: (i, j) => 13 * Math.floor(((i * 5 + j * 7) % 36) / 9) + ((i * 5 + j * 7) % 9) * 0.6, how: (i, j, t) => { const u = clamp(t / 8, 0, 1), b = jump(t, 8, 3.4, 0.14); return { x: (H3(i, j, 5) - 0.5) * 220 * (1 - u), y: -150 * (1 - u) * (1 - u), k: mix(3.6, 1, u * u), rot: (H3(i, j, 6) - 0.5) * 2.4 * (1 - u), kx: 1 + b, ky: 1 - b, lum: 1 + 0.3 * thump(t, 8, 4) * (t > 8 ? 1 : 0), a: sm(0, 0.35, u) } } },
    // dealt like cards, face down, turned over as they land
    { n: 'deal', last: 46, when: (i, j) => ((i * 7 + j * 5) % 36) * 1.28, how: (i, j, t) => { const u = clamp(t / 13, 0, 1), e = out3(u), x0 = 252 - (262 + (i - 5.5) * 64); return { x: x0 * (1 - e), y: (-190 - (j - 1) * 53) * (1 - e) - 90 * Math.sin(u * PI), rot: (i - 5.5) * 0.9 * (1 - e), kx: Math.cos((1 - sm(0.45, 1, u)) * PI) || 0.01, k: 0.6 + 0.4 * e, a: sm(0, 0.1, u) } } },
    // the dance floor: columns jump like the bars of a song
    { n: 'bars', last: 44, when: (i, j) => Math.abs(((i * 5) % 12) - 6) * 6 + (2 - j) * 2.6, how: (i, j, t) => { const u = clamp(t / 10, 0, 1), h = 190 + 130 * H3(i, 0, 3), y = u < 1 ? 210 * (1 - u) - h * Math.sin(u * PI) : -34 * Math.abs(Math.sin((t - 10) * 0.48)) * Math.exp(-(t - 10) / 7); return { y, ky: 1 + 0.22 * Math.sin(u * PI), lum: 1 + 0.5 * Math.exp(-Math.abs(t - 10) / 4), a: sm(0, 0.2, u) } } },
  ],
  you: [
    { n: 'unfold', last: 28, when: WHEN.you, how: HOW.you },
    // your click: it drops in one piece and shakes itself straight
    { n: 'drop', last: 10, when: () => 0, how: (i, j, t) => { const u = clamp(t / 13, 0, 1), b = jump(t, 13, 4, 1), d = (i - 5.5) / 5.5; return { y: -640 * (1 - u * u) - Math.abs(b) * 16, x: 5 * b, rot: 0.012 * b * d, lum: 1 + 0.3 * thump(t, 13, 5) * (t > 13 ? 1 : 0), a: sm(0, 0.2, u) } } },
    // typed: tile after tile, left to right, line by line
    { n: 'typed', last: 28, when: (i, j) => j * 9.6 + i * 0.8, how: (i, j, t) => { const u = clamp(t / 5, 0, 1); return { y: -13 * (1 - u), k: 1 + 0.12 * (1 - u), lum: 1.5 - 0.5 * u, a: u > 0 ? 1 : 0 } } },
  ],
}
/** Two or three at one floor. k: which place she has from the left, n: how many. Each lays the part under her own feet, all in the same time. */
const inner = (i, k, n) => { const c = NX / n, q = i - k * c; return k === 0 ? q / c : k === n - 1 ? (c - 1 - q) / c : 1.1 - Math.abs(q - (c - 1) / 2) / c }
const TEAM = [
  // from both ends towards each other; the last tile closes the middle
  { n: 'meet', last: 42, when: (i, j, k, n) => inner(i, k, n) * 36 + (2 - j) * 2, how: (i, j, t, r, f, L, who) => LAYS[who][0].how(i, j, t, r, f, L) },
  // each throws the other's tiles across; they cross in the air
  { n: 'pass', last: 42, when: (i, j, k, n) => (1 - inner(i, k, n)) * 26 + (2 - j) * 5, how: (i, j, t, r, f, L, who, k, n) => { const u = clamp(t / 16, 0, 1), s = k === 0 ? 1 : k === n - 1 ? -1 : i % 2 ? 1 : -1, e = 1 - u; return { x: s * (n > 2 ? 500 : 380) * e, y: -560 * u * e - (170 + (j - 1) * 53) * e + jump(t, 16, 3, -6), rot: s * 6.3 * e, k: 0.6 + 0.4 * u, a: sm(0, 0.12, u) } } },
  // line by line, down the whole row and back
  { n: 'relay', last: 44, when: (i, j) => (2 - j) * 15 + (j % 2 ? i : 11 - i) * 1.15, how: (i, j, t) => { const u = clamp(t / 9, 0, 1), b = jump(t, 9, 3, 0.12); return { y: -260 * (1 - u * u), kx: 1 + b, ky: 1 - b, rot: 0.3 * (1 - u) * (j % 2 ? 1 : -1), lum: 1 + 0.45 * thump(t, 9, 4) * (t > 9 ? 1 : 0), a: sm(0, 0.2, u) } } },
  // two strands that wind round each other and come down into place
  { n: 'twine', last: 40, when: (i, j, k, n) => i * 2.4 + (2 - j) * 3, how: (i, j, t, r, f, L, who, k, n) => { const u = clamp(t / 20, 0, 1), v = 1 - u * u * (3 - 2 * u), a = u * 7.4 + k * TAU / n + i * 0.24, c = 262 + (n > 2 ? (1 - k) * 402 : (k ? -1 : 1) * 214) - (262 + (i - 5.5) * 64); return { x: v * (c * 0.55 + Math.cos(a) * 190), y: -v * (430 + (j - 1) * 53) + v * Math.sin(a) * 60, k: 0.55 + 0.45 * (1 - v) + 0.12 * v * Math.sin(a), lum: 1 + 0.35 * v * Math.sin(a), rot: v * Math.cos(a) * 0.9, a: sm(0, 0.15, u) } } },
  // everyone in her own way, side by side
  { n: 'mixed', last: 46, when: (i, j, k, n) => ((i - k * NX / n) / (NX / n)) * 30 + (2 - j) * 5, how: (i, j, t, r, f, L, who) => LAYS[who][({ claude: 1, gpt: 3, gemini: 2 })[who]].how(i, j, t, r, f, L) },
]
/** which way this floor goes up: never the way the last one of hers did */
const wayOf = (pet, maker) => { const c = pet?.now, T = pet?.team?.n > 1 && maker !== 'you' ? pet.team : null; if (!c) return LAYS[maker][0]; if (c.wayOf !== maker) { c.wayOf = maker; const n = T ? TEAM : LAYS[maker], who = T ? T.who.join('+') : maker, k = T?.turn ?? pet.way?.[maker] ?? pet.desk.n[who] ?? 0; c.way = n[(k % n.length + n.length) % n.length] } return c.way }
