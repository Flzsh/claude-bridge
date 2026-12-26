// Acting: what the whole of her does at the moments of an act. ACTING[who][act] = [[from, how long, what, how much, side or count], ...], times in pictures of that act.
// Every move gathers first, goes, and settles; all of them end where they began, so that an act that goes round has no seam.
const settleOut = (t, w = 0.62, z = 0.13) => Math.exp(-z * t) * Math.cos(w * t), arcOf = (u, a = 0.3, b = 0.7) => sm(0, a, u) * (1 - sm(b, 1, u)), gather = u => (u < 0.2 ? Math.sin(u / 0.2 * PI) : 0), after = u => (u > 0.8 ? Math.sin((u - 0.8) / 0.2 * PI) : 0)
const MOVE = {
  // leans over to one side, hips the other way; first a little back
  lean: u => { const v = arcOf(u, 0.36, 0.66) - 0.22 * gather(u) - 0.1 * after(u); return { x: 12 * v, lean: 0.055 * v, tilt: 0.035 * v, sway: -9 * v, tail: -0.12 * v, sy: -0.01 * Math.abs(v), hy: 1.5 * v } },
  // bends down to see better
  peer: u => { const v = arcOf(u, 0.34, 0.7) - 0.16 * gather(u); return { nod: 6.5 * v, hy: 6 * v, sy: -0.018 * v, tilt: 0.03 * v, a: [2 * v, -3 * v, 0.03 * v], wing: -0.08 * v } },
  // gathers, then all of her goes up
  up: u => { const g = gather(u / 1.1), v = arcOf(clamp((u - 0.14) / 0.86, 0, 1), 0.26, 0.62), d = after(u); return { y: -8 * v, sy: 0.026 * v - 0.026 * g - 0.018 * d, nod: 3 * g - 5 * v + 2 * d, breath: 0.9 * v, flare: 0.05 * v, a: [-4 * v, -7 * v + 4 * g, 0.12 * v], wing: 0.34 * v - 0.12 * g, ear: 0.5 * v } },
  hop: (u, L) => { const g = gather(u), t = clamp((u - 0.2) / 0.5, 0, 1), h = 4 * t * (1 - t), d = u > 0.7 ? settleOut((u - 0.7) * L, 0.7, 0.2) * sm(0, 0.03, u - 0.7) : 0; return { y: -34 * h, sy: 0.03 * h - 0.034 * g - 0.036 * d, flare: 0.13 * h, nod: 3 * g - 4 * h + 4 * d, a: [-6 * h, -14 * h + 5 * g, 0.45 * h], wing: 0.5 * h, ear: 0.7 * h, tail: 0.2 * h } },
  // a fright, or a surprise: back at once, then it trembles out
  start: (u, L) => { const t = u * L, v = sm(0, 4, t) * (0.62 * settleOut(t - 3.4 > 0 ? t - 3.4 : 0, 0.46, 0.11) + 0.38 * (1 - sm(0.45, 1, u))) * (1 - sm(0.86, 1, u)); return { x: -9 * v, y: -10 * Math.max(0, v), lean: -0.05 * v, tilt: -0.04 * v, sy: 0.024 * v, nod: -6 * v, a: [-7 * v, -9 * v, 0.24 * v], wing: 0.45 * v, ear: 0.9 * Math.max(0, v), tail: 0.24 * v, sway: 8 * v } },
  // lets everything hang
  droop: u => { const v = arcOf(u, 0.4, 0.8); return { hy: 8 * v, nod: 5 * v, sy: -0.022 * v, tilt: 0.045 * v, a: [2 * v, 7 * v, -0.04 * v], wing: -0.2 * v, tail: -0.12 * v, breath: -0.7 * v, ear: -0.5 * v } },
  sigh: u => { const i = arcOf(clamp(u / 0.55, 0, 1), 0.7, 0.8), o = arcOf(clamp((u - 0.42) / 0.58, 0, 1), 0.3, 0.55); return { breath: 1.7 * i - 1 * o, hy: -5 * i + 6 * o, sy: 0.012 * i - 0.014 * o, nod: -3 * i + 5 * o, a: [0, -6 * i + 5 * o, 0.05 * i], wing: 0.12 * i - 0.12 * o } },
  // shoulders that laugh
  giggle: (u, L) => { const v = arcOf(u, 0.16, 0.72), b = Math.sin(u * L * 0.95); return { y: -2.4 * Math.max(0, b) * v, hy: 3 * b * v, sy: 0.007 * b * v, tilt: 0.05 * Math.sin(u * L * 0.24) * v, nod: 3 * v, a: [2 * v, -3 * v + 3 * b * v, 0.05 * v], tail: 0.16 * Math.sin(u * L * 0.5) * v } },
  // high, then down with all her weight
  press: (u, L) => { const g = arcOf(clamp(u / 0.46, 0, 1), 0.6, 0.86), t = (u - 0.42) * L, d = t > 0 ? sm(0, 3.6, t) * (settleOut(t, 0.55, 0.16) * 0.8 + 0.2 * (1 - sm(0.7, 1, u))) * (1 - sm(0.88, 1, u)) : 0; return { y: -7 * g, sy: 0.022 * g - 0.042 * d, nod: -4 * g + 7 * d, hy: 5 * d, a: [0, -4 * g, 0.03 * g], flare: 0.08 * d } },
  proud: u => { const v = arcOf(u, 0.24, 0.74) - 0.14 * gather(u) - 0.12 * after(u); return { nod: -6 * v, sy: 0.018 * v, y: -4 * v, lean: -0.02 * v, tilt: -0.035 * v, breath: 1.1 * v, a: [-3 * v, -3 * v, 0.1 * v], wing: 0.26 * v, tail: 0.14 * v } },
  // from one side to the other, n times
  sways: (u, L, n) => { const v = arcOf(u, 0.16, 0.84), s = Math.sin(u * n * TAU), c = Math.sin(u * n * TAU - 0.7); return { x: 11 * s * v, lean: -0.04 * s * v, tilt: 0.06 * c * v, sway: -10 * Math.sin(u * n * TAU - 1.1) * v, yaw: 5 * s * v, sy: -0.012 * (1 - Math.abs(s)) * v, tail: 0.2 * Math.sin(u * n * TAU - 1.3) * v, a: [0, 3 * s * v, 0] } },
  sweep: u => { const v = arcOf(u, 0.2, 0.8), s = -Math.cos(sm(0.12, 0.88, u) * PI); return { x: 13 * s * v, lean: 0.045 * s * v, tilt: 0.05 * s * v, yaw: 8 * s * v, turn: 4 * s * v, nod: -4 * v, sway: -8 * s * v } },
  nods: (u, L, n) => { const v = arcOf(u, 0.1, 0.9), b = Math.sin(u * n * PI) ** 2; return { nod: 6 * b * v, hy: 3 * b * v, sy: -0.009 * b * v, tilt: 0.02 * v } },
  shakes: (u, L, n) => { const v = arcOf(u, 0.14, 0.74), s = Math.sin(u * n * TAU); return { yaw: 12 * s * v, turn: 6 * s * v, tilt: 0.03 * Math.sin(u * n * TAU - 0.6) * v, x: -4 * s * v, sway: 9 * Math.sin(u * n * TAU - 1) * v } },
  taps: (u, L, n) => { const v = arcOf(u, 0.1, 0.9), b = Math.sin(u * n * PI) ** 2; return { toes: [0, 9 * b * v], tilt: 0.05 * v, x: -7 * v, lean: 0.03 * v, nod: 2 * b * v, tail: 0.24 * Math.sin(u * n * PI) * v } },
  twirl: u => { const v = arcOf(u, 0.16, 0.8), s = Math.sin(u * TAU * 1.5); return { yaw: 15 * s * v, turn: 6 * s * v, sway: -26 * Math.sin(u * TAU * 1.5 - 0.9) * v, lean: 0.03 * s * v, tilt: -0.05 * s * v, y: -5 * Math.abs(s) * v, flare: 0.1 * v, a: [-6 * v, -6 * v, 0.3 * v], tail: 0.3 * Math.sin(u * TAU * 1.5 - 1) * v } },
  shiver: (u, L) => { const v = arcOf(u, 0.2, 0.7), s = Math.sin(u * L * 2.4); return { x: 1.7 * s * v, hy: 2 * v, sy: -0.008 * v, a: [2 * v, -2 * v, 0], wing: 0.1 * s * v } } }
const ACTING = {
  claude: {
    'merges two plans': [[26, 26, 'peer', 0.9], [58, 30, 'lean', 0.8, -1], [92, 30, 'lean', 0.8, 1], [126, 34, 'proud', 0.9]],
    'signed and sealed': [[6, 20, 'press', 0.55], [38, 20, 'press', 0.55], [64, 30, 'press', 1.25], [92, 26, 'proud', 1]],
    'a house in a book': [[8, 26, 'up', 1.1], [36, 24, 'lean', 0.6, -1], [58, 44, 'twirl', 0.7]],
    'the quill has opinions': [[6, 20, 'peer', 0.8], [26, 24, 'lean', 0.9, 1], [48, 22, 'shakes', 0.7, 2], [68, 24, 'sigh', 1], [90, 28, 'giggle', 1.2]],
    'saves her place': [[2, 32, 'peer', 0.9], [34, 26, 'up', 0.9], [60, 30, 'sweep', 0.7], [88, 30, 'sways', 0.8, 1]],
    'ding, your turn': [[8, 20, 'press', 0.7], [30, 20, 'press', 0.7], [54, 28, 'lean', 0.9, 1], [84, 34, 'sways', 0.8, 1]],
    'writes the plan': [[112, 30, 'up', 1], [128, 26, 'giggle', 0.9], [160, 40, 'nods', 0.6, 3]],
    paused: [[50, 66, 'sigh', 0.9], [140, 80, 'droop', 0.5]],
    'keeps watch': [[32, 44, 'lean', 1, -1], [80, 40, 'nods', 0.8, 2], [124, 34, 'sigh', 0.8], [162, 44, 'lean', 1, 1]],
    'checks it closely': [[118, 30, 'start', 0.7, 1]],
    'a job is lost': [[24, 28, 'start', 0.9, 1], [56, 92, 'droop', 0.9], [152, 56, 'sigh', 1]],
    'your note arrives': [[14, 22, 'start', 0.6, -1], [48, 26, 'peer', 0.9], [84, 32, 'nods', 0.9, 3]],
    'you say no': [[24, 26, 'start', 0.7, 1], [58, 46, 'sigh', 1]] },
  gpt: {
    'fishes for stars': [[40, 92, 'droop', 0.7], [139, 26, 'start', 0.8, -1], [168, 26, 'lean', 0.8, -1], [196, 26, 'up', 1.2], [214, 44, 'giggle', 0.8], [250, 32, 'sigh', 0.8]],
    'keeps the planets turning': [[2, 34, 'up', 0.9], [40, 50, 'sways', 0.6, 1], [94, 34, 'sigh', 0.9], [146, 76, 'sweep', 0.8, -1], [226, 30, 'proud', 0.6]],
    'sun, earth and moon': [[14, 76, 'sways', 0.8, 1], [92, 44, 'proud', 1]],
    'the earth on one finger': [[16, 60, 'sways', 0.6, 1], [104, 32, 'up', 1.3], [140, 52, 'proud', 1.1], [204, 34, 'peer', 0.7]],
    'lets a dragon out of the stars': [[10, 34, 'up', 0.8], [62, 26, 'start', 0.7, 1], [90, 88, 'sways', 0.8, 2], [184, 34, 'peer', 0.8], [222, 32, 'proud', 0.9]],
    'a long job': [[14, 84, 'lean', 0.8, 1], [106, 60, 'sigh', 0.8], [184, 42, 'proud', 1]],
    paused: [[36, 30, 'start', 0.4, 1], [84, 70, 'sigh', 0.9], [170, 60, 'peer', 0.5]],
    'out of energy': [[48, 150, 'droop', 0.8]],
    'waits for you': [[54, 60, 'sigh', 0.9], [126, 90, 'sways', 0.7, 2]],
    'maps the files': [[40, 38, 'lean', 0.9, -1], [88, 38, 'lean', 0.9, 1], [138, 44, 'proud', 1]],
    'runs the tests': [[6, 28, 'up', 1], [52, 60, 'nods', 0.7, 4], [118, 34, 'up', 1.2], [176, 50, 'nods', 0.7, 3]],
    'reads the brief': [[10, 50, 'peer', 0.8], [88, 36, 'up', 0.9], [140, 60, 'peer', 0.7]],},
  gemini: {
    paused: [],
    'it failed': [],
    'you say no': [], 'looks it up twice': [],
    'makes her own plan': [] } }
/** All moves of this act that are on at time t, added up. */
const SIDED = new Set(['x', 'lean', 'tilt', 'yaw', 'turn', 'sway', 'tail']), COUNTS = new Set(['sways', 'nods', 'shakes', 'taps'])
/** Acts without an end go round: from which picture on, and how long one round is. */
const ROUND = { 'fishes for stars': [70, 290], 'keeps the planets turning': [100, 260] }
const acted = (who, name, t) => { const nm = name.replace(/^.*?:(?! )/, ''), L = ACTING[who]?.[nm]; if (!L) return null; const go = ROUND[nm]; if (go) { if (t < go[0]) return null; t = (t - go[0]) % go[1] } let o = null; for (const [a, len, what, k = 1, n = 1] of L) { const u = (t - a) / len; if (u <= 0 || u >= 1) continue; const m = MOVE[what](u, len, n), s = COUNTS.has(what) ? 1 : n; o ??= { a: [0, 0, 0] }; for (const [q, v] of Object.entries(m)) { if (q === 'a') for (let z = 0; z < 3; z++) o.a[z] += v[z] * k; else if (q === 'toes') o.toes = v.map(x => x * k); else o[q] = (o[q] ?? 0) + v * k * (SIDED.has(q) ? s : 1) } } return o }
/** Every act knows how to stop in the middle (moves.js, leaves). */
const playOn = Pet.prototype.play
Pet.prototype.play = function (name, o) { if (!this.tidyUp) { this.tidyUp = true; for (const n of Object.values(this.acts)) if (n.n !== 'rest') n.f = leaves(n.f) } return playOn.call(this, name, o) }
/** Gemini's arm is as long as it is, 92 units from her shoulder to her palm: where an act or a mood asks for more, her hand stops short on the same line, softly, and beside her face, never in it. The acts in FARG are played by others as well, or belong to the craft of building. */
const ARMG = 92, FARG = new Set(['her stage', 'no signal', 'waits for you', 'a step is done', 'calls her twin', 'holds her tight', 'sits on her head', 'carries her', 'keys' /* her hands have to come to the keys and to the mouse */]), shyOf = (S, p, s = 0) => { const x = p[0] - S[0], y = p[1] - S[1], d = Math.hypot(x, y), k = 10, m = ARMG - k; if (d <= m) return p; const q = m + k * (1 - Math.exp((m - d) / k)); if (!s) return [S[0] + (x * q) / d, S[1] + (y * q) / d]; let a = Math.atan2(-y, x * s); const top = 0.72, over = a > top && a < 2.6 ? (a - top) * (1 - sm(1.9, 2.6, a)) * sm(m, m + 40, d) : 0; a -= over * 0.92; return [S[0] + s * q * Math.cos(a), S[1] - q * Math.sin(a)] }
const shoulderG = (B, i, p) => { const J = JOINT.gemini, s = i ? 1 : -1, S = B.body0(252 + s * J[0], J[1]); return B.body0(252 + s * (J[0] + J[2] * sm(-8, 26, p[1] - S[1])), J[1]) }, graspAll = Pet.prototype.grasp
Pet.prototype.grasp = function (dt, raw, P) { if (this.who !== 'gemini' || FARG.has(this.cur.n) || this.brolly?.hold || this.tk?.hold || (this.pal && !this.held && !this.air && this.cur.n !== 'land') /* with a friend on her head in your hand, falling or landing, her arms are as long as ever */) return graspAll.call(this, dt, raw, P); const r = this.r, B = r.bones(P), O = B.root([0, 0]), X = B.root([1, 0]), Y = B.root([0, 1]), a = X[0] - O[0], b = Y[0] - O[0], c = X[1] - O[1], d = Y[1] - O[1], D = a * d - b * c || 1, near = (i, p) => shyOf(shoulderG(B, i, p), p, i ? 1 : -1)
  graspAll.call(this, dt, raw.hold ? { ...raw, hold: raw.hold.map((t, i) => { if (!t) return t; if (t.b) return { ...t, b: near(i, t.b) }; const x = t[0] - O[0], y = t[1] - O[1]; return [...B.root(near(i, [(d * x - b * y) / D, (a * y - c * x) / D])), t[2]] }) } : raw, P); for (const i of [0, 1]) { const p = B.arm(i)(...r.F.hand[i]), q = near(i, p); P.arms[i][0] += q[0] - p[0]; P.arms[i][1] += q[1] - p[1] } }
/** acts that were made anew: the old extra gestures timed for them are gone */
for (const [who, name] of NEWER) delete ACTING[who]?.[name]
