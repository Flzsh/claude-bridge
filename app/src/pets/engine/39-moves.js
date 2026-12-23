// How each of them carries herself while she works: laid over the working animations, so nobody stands still in front of her own props.
const cyc3 = (f, w, L) => { const n = L.length, u = f / w, i = Math.floor(u), q = sm(0.62, 1, u - i), a = L[i % n], b = L[(i + 1) % n]; return [mix(a[0], b[0], q), mix(a[1], b[1], q)] }
/** weight from one foot to the other: hips first, head last, skirt after that */
const weigh = (f, a = 14, w = 0.09, ph = 0) => { const s = Math.sin(f * w + ph), c = Math.cos(f * w + ph), l = Math.sin(f * w + ph - 0.7); return { x: a * s, lean: 0.0016 * a * s, tilt: -0.0022 * a * l, yaw: 0.75 * a * l, sway: -0.32 * a * c, hy: -0.12 * a * c * c, sy: 1 + 0.0007 * a * c * c } }
/** no weight at all: she drifts on a slow figure of eight, tail and wings answering */
const hover3 = (f, a = 30, w = 0.062, ph = 0) => { const s = Math.sin(f * w + ph), c = Math.cos(f * w + ph), l = Math.sin(f * w + ph - 0.8), y = Math.sin(f * w * 2 + ph); return { x: a * s, y: -a * 0.5 * y, rot: 0.0016 * a * c, lean: 0.001 * a * c, tilt: -0.0018 * a * l, yaw: 0.5 * a * l, tail: -0.0075 * a * c, wing: 0.006 * a * Math.max(0, y), sway: -0.2 * a * c } }
const nudge = (f, t, d) => (f < t ? 0 : ring(f, t, d, 0.9)), mixed = (...L) => { const o = {}; for (const q of L) for (const [k, v] of Object.entries(q)) if (k === 'arms') o.arms = o.arms ? o.arms.map((a, i) => a.map((x, z) => x + v[i][z])) : v; else if (typeof v === 'number') { const n = k === 'sx' || k === 'sy' ? 1 : 0; o[k] = (o[k] ?? n) + v - n } else if (v !== undefined) o[k] = v; return o }
/** she turns to a thing: feet, then hips, then head */
const face2 = (f, w, L, a = 1) => { const p = cyc3(f, w, L), s = clamp((p[0] - 256) / 260, -1, 1) * a, k = clamp((p[1] - 330) / 260, -1, 1) * a; return { see: p, x: 20 * s, lean: 0.035 * s, yaw: 11 * s, turn: 3 * s, nod: 3.5 * k, tilt: 0.02 * s, sway: -4 * s } }
const MOVES = {
  claude: {
    'writes the plan': f => ({}),
    'waits for you': f => mixed(weigh(f, 12, 0.075), { nod: -2 * arc(clamp((f % 120 - 80) / 26, 0, 1)) }),
    'paused': f => ({ hx: 6 * Math.sin(f * 0.07), tilt: 0.04 * Math.sin(f * 0.07), sway: 4 * Math.sin(f * 0.07), yaw: 5 * Math.sin(f * 0.07 - 0.5), nod: 3 * Math.sin(f * 0.14) }),
    'it failed': f => mixed({ see: f % 160 < 100 ? [256, 640] : null }, weigh(f, 7, 0.06), { nod: 3 }),
    'sizes the task': f => mixed(weigh(f, 9, 0.105), face2(f, 34, [[110, 560], [400, 540]], 0.9)),
    'merges two plans': f => mixed(face2(f, 30, [[60, 470], [470, 470], [256, 600]], 0.9), weigh(f, 6, 0.14), { nod: 2 * Math.sin(f * 0.42) }),
    'sends the brief': f => mixed(weigh(f, 13, 0.1), { see: f % 60 < 34 ? [256, 520] : [560, 120] }),
    'paints the screens': f => mixed(weigh(f, 15, 0.12), { tilt: 0.03 * Math.sin(f * 0.12 + 1), see: [180 + 170 * Math.sin(f * 0.12), 420] }),
    'reads everything': f => mixed(face2(f, 22, [[70, 520], [240, 590], [430, 530], [150, 560], [350, 590]]), { hy: -2 * Math.abs(Math.sin(f * 0.143)), y: -5 * Math.abs(Math.sin(f * 0.143)) }),
    'checks it closely': f => { const [n, q] = cyc(f, 0, 96), k = key(q, [[0, 0], [16, 1], [58, 1], [72, -0.4], [88, 0]]); return { see: [270 + 60 * Math.sin(f * 0.09), 560], lean: 0.05 * k * (n % 2 ? 1 : -1), nod: 9 * k, hy: 7 * k, x: 12 * k * (n % 2 ? 1 : -1), sy: 1 - 0.02 * k, tilt: 0.05 * Math.sin(f * 0.09) } },
    'keeps watch': f => mixed(weigh(f, 9, 0.07), { see: f % 150 < 40 ? [50, 60] : f % 150 < 80 ? [470, 60] : f % 150 < 120 ? [300, 500] : null }),
    'goes on': f => mixed({ see: f < 20 ? [256, 520] : null }, weigh(f, 14, 0.13)), 'your note arrives': f => mixed(weigh(f, 12, 0.1), { see: f < 60 ? [340, 430] : null, nod: 3 * ease(f, 40, 52) * (1 - ease(f, 80, 92)) }), 'nobody answered': f => weigh(f, 8, 0.08), 'you say no': f => mixed(weigh(f, 12, 0.11), { see: f < 60 ? [256, 540] : null }), 'a job is lost': f => mixed(weigh(f, 13, 0.1), { see: [256, 620] }), 'a step is done': f => mixed(weigh(f, 14, 0.12), { see: f < 50 ? [256, 560] : null }), 'lays a floor': f => ({ see: [256 + 170 * Math.sin(f * 0.12), 660] }),
  },
  gpt: {
    'builds it': f => ({}), 'waits for you': f => hover3(f, 24, 0.055), 'paused': f => hover3(f, 22, 0.05), 'it failed': f => mixed(hover3(f, 16, 0.06), { see: f % 140 < 90 ? [470, 60] : null }),
    'all done': f => hover3(f, 22, 0.085), 'reads the brief': f => mixed(hover3(f, 26, 0.066), { see: f % 150 < 60 ? [268, 520] : [268, -120] }), 'maps the files': f => { const a = f * 0.045; return mixed(hover3(f, 24, 0.045), { see: [268 + 280 * Math.cos(a), 470 + 90 * Math.sin(a)], yaw: 13 * Math.cos(a), turn: 3 * Math.cos(a) }) },
    'runs the tests': f => { const u = ((f * 0.02) % 1); return mixed(hover3(f, 22, 0.08), { see: [-60 + 660 * u, 20 + 120 * Math.abs(u - 0.5)] }) }, 'untangles a bug': f => mixed(hover3(f, 24, 0.09), { see: [268 + 60 * Math.sin(f * 0.2), 500], tilt: 0.05 * Math.sin(f * 0.1) }),
    'compares a change': f => mixed(hover3(f, 14, 0.08), face2(f, 28, [[40, 330], [500, 330]], 1.1)), 'thinks hard': f => mixed(hover3(f, 34, 0.06), { rot: 0.03 * Math.sin(f * 0.06) }), 'a long job': f => mixed(hover3(f, 16, 0.05), { see: f % 170 < 110 ? [520, -40] : null }), 'out of energy': f => hover3(f, 10, 0.05),
    'goes on': f => mixed(hover3(f, 14, 0.09), { see: null }), 'your note bends its path': f => mixed(hover3(f, 22, 0.07), { see: [268 + 200 * Math.cos(f * 0.09), 260 + 160 * Math.sin(f * 0.09)] }), 'you say no': f => mixed(hover3(f, 18, 0.06), { see: [268, 560] }), 'tries again': f => mixed(hover3(f, 16, 0.07), { see: [500, 40] }), 'a step is done': f => mixed(hover3(f, 20, 0.08), { see: f < 60 ? [268, 540] : [440, 600] }), 'hands it back': f => mixed(hover3(f, 18, 0.07), { see: f < 60 ? [268, 100] : null }), 'lays a floor': f => mixed(hover3(f, 14, 0.09), { see: [268 + 180 * Math.sin(f * 0.1), 660] }),
  },
  gemini: {
    'paused': f => ({ x: 10 * Math.sin(f * 0.08), tilt: 0.03 * Math.sin(f * 0.08 - 0.6), tail: 0.2 * Math.sin(f * 0.16) }), 'it failed': f => mixed(weigh(f, 13, 0.1), { see: [252, 600], tail: 0.16 * Math.sin(f * 0.3) }), 'makes her own plan': f => mixed(weigh(f, 12, 0.13)), 'writes the copy': f => mixed(weigh(f, 15, 0.15), { nod: 2.4 * Math.sin(f * 0.45), see: f % 90 < 60 ? [252, 520] : [470, 180] }), 'looks it up twice': f => ({ see: [252, 520] }), 'compares two looks': f => ({ see: [160 + 180 * (0.5 + 0.5 * Math.sin(f * 0.1)), 560] }),
    'scrolls the files': f => ({}), 'sings the words': f => ({ see: null }), 'takes the pictures': f => weigh(f, 10, 0.12), 'nobody answered': f => mixed(weigh(f, 9, 0.12), { see: f < 88 ? [252, 520] : [320, 120] }), 'no signal': f => ({}), 'your comment pops in': f => ({ see: f < 20 ? [600, 60] : f < 74 ? [252, 520] : null }), 'you say no': f => ({ see: f < 64 ? [252 + 200 * Math.sin(f * 0.3), 200] : [252, 480] }), 'lays a floor': f => ({ see: [252 + 180 * Math.sin(f * 0.24), 660] }),
  },
}
