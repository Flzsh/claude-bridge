// What each of them has in her hands while she works, and where: [left, right], a place in the scene [x, y, turn], or on her own body { b: [x, y] }. null = that hand is free.
const both = (x, y, w, dy = 0, rot = 0.1) => [{ b: [x - w, y + dy], r: rot }, { b: [x + w, y + dy], r: -rot }]
const HOLDS = {
  claude: {
    'sends the brief': f => { if (f > 45) return null; const k = steps(f, [[0, 0], [2, 1], [16, 0.78], [26, 0.6], [36, 0.42]], 0.6, 4); return [null, [256 + 62 * k, 474 - 5 * Math.sin(f * 0.2), -0.1]] },
    'checks it closely': f => { const L = loupeAt(f); return [null, [L.x + 118 * Math.sin(L.th), L.y + 118 * Math.cos(L.th), mix(-0.2, -0.5, L.eye)]] },
    'paints the screens': f => { const b = brushAt(f); const q = cyc(f, 8, 120)[1]; return b.w > 0.3 || (f > 8 && q < 8) ? [null, [b.h[0], b.h[1], -0.2]] : null },
    'keeps watch': f => { const [, q] = cyc(f, 30, 128), sip = f > 30 ? key(q, [[50, 0], [66, 1], [84, 1], [98, 0]]) : 0; return f < 8 ? null : [null, [256 + 50 - 4 * sip, mix(484 + 3 * Math.sin(f * 0.08), 356, sip), -0.15 - 0.2 * sip]] },
    'sizes the task': f => [null, [272, 448 + 4 * Math.sin(f * 0.07), -0.2]],
  },
  gpt: {
    'reads the brief': f => (f < 6 ? null : both(268, 484, 70)),
    'compares a change': f => { const q = cyc(f, 16, 150)[1], m = f < 16 ? 0 : ease(q, 18, 38) * (1 - ease(q, 116, 138)); return m > 0.8 ? [[152, 474, 0.15], [386, 474, -0.15]] : null },
    'out of energy': f => (f < 5 ? null : both(268, 498, 56)),
    'hands it back': f => (f > 5 && f < 46 ? both(268, 490, 66) : null),
    'you say no': f => (f > 5 && f < 34 ? both(268, 492, 84) : null),
  },
  gemini: {
    'writes the copy': f => { const q = cyc(f, 16, 32)[1], a = f > 16 && q > 6 && q < 26 ? Math.sin(q * 1.9) : 0; return f < 4 ? null : [{ b: [196, 492 + 4 * a], r: 0.1 }, { b: [308, 492 - 4 * a], r: -0.1 }] },
    'takes the pictures': f => { const q = cyc(f, 14, 66)[1], up = f < 14 ? 0 : key(q, [[0, 0], [9, 1], [20, 1], [30, 0]]), free = f > 14 && q > 26 && q < 58; const y = mix(470, 278, up), w = 80; return f < 4 ? null : [{ b: [252 - w, y], r: 0.1 + 0.5 * up }, free ? null : { b: [252 + w, y], r: -0.1 - 0.5 * up }] },
    'nobody answered': f => (f > 4 && f < 84 ? both(252, 494, 64) : null),
    'goes on': f => { const op = ease(f, 6, 16) * (1 - ease(f, 18, 21)); return f > 4 && f < 32 ? [[156, 500, 0.1], [330, 440 - 52 * op + 6 * (f > 21 ? 1 : 0), -0.2 - 0.4 * op]] : null },
  },
}
/** The magnifier: the ring is over the words, the handle leads to her hand. */
const loupeAt = f => { const q = cyc(f, 12, 150)[1], y = f < 12 || q > 125 ? 0 : clamp(q / 100, 0, 1), row = Math.min(3, Math.floor(y * 4)), u = clamp(y * 4 - row, 0, 1), sx = row % 2 ? 1 - u : u, eye = key(q, [[104, 0], [114, 1], [136, 1], [147, 0]]) * (f > 12 ? 1 : 0); return { x: mix(mix(196, 300, sx), 336, eye), y: mix(500 + (row + (row < 3 ? sm(0.7, 1, u) : 0)) * 24, 254, eye), th: mix(2.25 - 0.25 * (sx - 0.5), 0.52, eye), eye } }
/** The brush: its tip is on the canvas, its handle goes through her fingers. */
const brushAt = f => { const q = cyc(f, 8, 120)[1], prog = clamp((q - 6) / 82, 0, 1), y = prog * 5, row = Math.min(4, Math.floor(y)), u = clamp(y - row, 0, 1), sx = row % 2 ? 1 - u : u, w = ease(q, 2, 8) * (1 - ease(q, 88, 96)), t = [mix(340, 262 + (sx - 0.5) * 288, w), mix(500, 528 + ((row + 0.5 + (row < 4 ? sm(0.66, 1, u) : 0)) / 5 - 0.5) * 198 + 10 * Math.sin(q * 0.9), w)], a = [338, 424], d = Math.hypot(a[0] - t[0], a[1] - t[1]), k = clamp(1 - 88 / Math.max(d, 1), 0.2, 0.62), h = [mix(t[0], a[0], 1 - k), mix(t[1], a[1], 1 - k)]; return { t, h, w, rot: Math.atan2(h[0] - t[0], t[1] - h[1]) } }
/** A place of the stage as a place on her body: B.root() backwards. */
const unroot = (B, p) => { const z = B.root([0, 0]), a = B.root([1, 0]), b = B.root([0, 1]), m = [a[0] - z[0], b[0] - z[0], a[1] - z[1], b[1] - z[1]], D = m[0] * m[3] - m[1] * m[2] || 1, x = p[0] - z[0], y = p[1] - z[1]; return [(m[3] * x - m[1] * y) / D, (m[0] * y - m[2] * x) / D] }
/** Her arm reaches until her palm is where the thing is. arms = the pose's own list; w = how far she has got. */
const toHold = (r, B, arms, i, T, w) => { const H = FIST(r)[0][i], o = arms[i], p = T.b ? B.root(T.b) : T, turn = T.b ? T.r : T[2], a = (arms[i] = [o[0], o[1], mix(o[2], turn ?? 0, w)]), z = B.root([0, 0]), ex = B.root([1, 0]), ey = B.root([0, 1]), m = [ex[0] - z[0], ey[0] - z[0], ex[1] - z[1], ey[1] - z[1]], det = m[0] * m[3] - m[1] * m[2] || 1; for (let k = 0; k < 2; k++) { const c = B.root(B.arm(i)(...H)), e = [p[0] - c[0], p[1] - c[1]]; a[0] += (m[3] * e[0] - m[1] * e[1]) / det; a[1] += (m[0] * e[1] - m[2] * e[0]) / det } a[0] = mix(o[0], a[0], w); a[1] = mix(o[1], a[1], w) }
/** Her thumb and the folds of two fingers over the thing her hands are at (HOLDS): the `last` of an act, for it lies on her hand, and that is laid after everything else. on: only these hands. */
const thumbs = (r, ...on) => { const G = r.pet?.gr; if (G) for (const i of on) if (G[i].w > 0.7) holdOn(r, i, { ball: false, a: sm(0.7, 0.95, G[i].w) }) }
/** The same for a wide thing between her two hands (a box, a roll): each thumb lies inwards, over the edge of the thing, whichever way her forearm comes. */
const thumbsIn = (r, ...on) => { const G = r.pet?.gr; if (G) for (const i of on) if (G[i].w > 0.7) { const M = armOf(r, i, false), p = r.B.root(M.p), C = r.B.root(M.C); holdOn(r, i, { ball: false, a: sm(0.7, 0.95, G[i].w), rot: (i ? PI - 0.42 : 0.42) - Math.atan2(p[1] - C[1], p[0] - C[0]) }) } }
