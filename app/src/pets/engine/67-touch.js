// Your hand on her. The pointer moves her hair, her ears and her tail; a stroke on the head pleases her; thrown, she turns about her own middle; a wall is hard; and too much shaking makes her head spin.
// All of it lies on top of whatever she plays, runs on dt, and costs nothing while nobody touches her.

/** The looks a hand can bring to her face, painted before anything else. */
for (const [w, L] of Object.entries({ claude: [['calm', 'o'], ['glad', 'smile'], ['tight', 'wavy'], ['dizzy', 'wavy']], gpt: [['glad', 'smile'], ['wow', 'o'], ['tight', 'wavy'], ['dizzy', 'wavy']], gemini: [['calm', 'o'], ['glad', 'cat'], ['glad', 'open'], ['tight', 'wavy'], ['dizzy', 'wavy']] })) for (const x of L) if (!FACES[w].some(y => y[0] === x[0] && y[1] === x[1])) FACES[w].push(x)

const softly = u => u * u * (3 - 2 * u), round1 = a => ((a + PI) % TAU + TAU) % TAU - PI
/** How long she is in the air from height H (0 or less) at speed v. */
const airtime = (H, v, G = GRAV) => (-v + Math.sqrt(Math.max(0, v * v - 2 * G * H))) / G

// ---------------------------------------------------------------- small things of each girl
/** Claude: what grows where you stroke her. */
const patFlower = (r, i) => kitp(r, 'patflower' + i % 4, 74, 74, (P, g) => {
  const [a, b, c, n] = [['#f08a55', '#d9592f', '#ffdfa6', 8], ['#fff3dc', '#f3cfa0', '#e9853c', 9], ['#f9b49b', '#e07a68', '#fff0c8', 6], ['#ffd07a', '#ee9a3c', '#8a4a26', 10]][i % 4]
  for (const s of [-1, 1]) P.at(s * 13, 13, s * 2.3, 1, () => P.lay(P2(p => { p.moveTo(0, 2); p.bezierCurveTo(-9, -6, -7, -19, 0, -24); p.bezierCurveTo(7, -19, 9, -6, 0, 2) }), '#b9c275', { to: '#7f9a4c', box: [0, -24, 0, 2], d: 3, w: 1.6 }))
  for (let k = 0; k < n; k++) P.at(0, 0, (k / n) * TAU, 1, () => P.lay(P2(p => { p.moveTo(0, -4); p.bezierCurveTo(-9.5, -10, -8, -25, 0, -28); p.bezierCurveTo(8, -25, 9.5, -10, 0, -4) }), a, { to: b, box: [0, -28, 0, -4], d: 3, hi: 0.4, w: 1.7 }))
  P.lay(P2(p => p.arc(0, 0, 7.4, 0, TAU)), c, { d: 2.4, w: 1.7 })
})
const patPetal = (r, i) => kitp(r, 'patpetal' + i % 4, 26, 34, P => P.lay(P2(p => { p.moveTo(0, 13); p.bezierCurveTo(-11, 4, -8, -12, 0, -14); p.bezierCurveTo(8, -12, 11, 4, 0, 13) }), ['#f08a55', '#fff3dc', '#f9b49b', '#ffd07a'][i % 4], { to: ['#d9592f', '#f3cfa0', '#e07a68', '#ee9a3c'][i % 4], box: [0, -14, 0, 13], d: 3, w: 1.6 }))
/** Gemini: the hearts that float up a live stream. */
const liveHeart = (r, i) => prop(r, 'liveheart' + i % 4, 76, 72, g => { const [a, b, c] = [['#ffd3ec', '#ff5cae', '255,92,174'], ['#d8f4ff', '#45b8f6', '90,190,255'], ['#fff3c4', '#ffb93a', '255,196,90'], ['#e6d6ff', '#9a68f6', '160,110,255']][i % 4], p = P2(p => { p.moveTo(38, 60); p.bezierCurveTo(8, 40, 11, 15, 25, 14); p.bezierCurveTo(33, 13.5, 38, 20, 38, 25); p.bezierCurveTo(38, 20, 43, 13.5, 51, 14); p.bezierCurveTo(65, 15, 68, 40, 38, 60) }), q = g.createLinearGradient(20, 12, 50, 62); g.shadowColor = `rgba(${c},.95)`; g.shadowBlur = 9; q.addColorStop(0, a); q.addColorStop(0.75, b); g.fillStyle = q; g.fill(p); g.shadowBlur = 0; g.strokeStyle = '#4a2470'; g.lineWidth = 2.6; g.stroke(p); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3.4; g.beginPath(); g.arc(26, 25, 6.4, 3.3, 4.7); g.stroke() })
/** GPT: what is left in the air where a spark jumped. */
const sparkP = r => prop(r, 'patspark', 60, 60, g => { const q = g.createRadialGradient(30, 30, 0, 30, 30, 28); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(214,204,255,.85)'); q.addColorStop(1, 'rgba(150,130,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 60, 60); g.fillStyle = '#fff'; starShape(g, 30, 30, 25, 3.4, 4); g.fill() })
/** What goes round a head that spins: letters, planets, stars of the show. */
const SPIN = {
  claude: r => ['a', '?', '&'].map((c, i) => glyph(r, c, i)),
  gpt: r => [ringed(r), sparkP(r), kitp(r, 'dizzymoon', 40, 40, P => { P.lay(P2(p => p.arc(0, 0, 15, 0, TAU)), '#f4efff', { to: '#a79ad6', box: [-10, -10, 12, 12], d: 4, w: 1.8 }); P.lay(P2(p => p.arc(-5, -3, 3.4, 0, TAU)), '#cfc5ec', { d: 1, w: 1 }); P.lay(P2(p => p.arc(5, 5, 2.4, 0, TAU)), '#cfc5ec', { d: 1, w: 1 }) })],
  gemini: r => [popS(r), popH(r, 0), popS(r)],
}
const SPINK = { claude: [1, 1.05, 1], gpt: [0.9, 1.35, 1.35], gemini: [1.7, 1.45, 1.3] }

// ---------------------------------------------------------------- the pointer as a finger
/** The pointer near her, in her own drawing; nothing = it has gone. */
Pet.prototype.finger = function (x, y) {
  const f = (this.fi ??= { on: false, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0 })
  if (x == null) { f.on = false; return }
  if (!f.on) { f.on = true; f.x = x; f.y = y; f.vx = f.vy = 0 }
  f.tx = x; f.ty = y
}
Object.defineProperty(Pet.prototype, 'patted', { get() { return Boolean(this.pt?.on || this.tk?.on) } })
/** A hand is moving on her head, whether a stroke comes of it or not. */
Object.defineProperty(Pet.prototype, 'rubbed', { get() { return Boolean(this.patted || this.pt?.still < 4 || this.tk?.still < 4) } })
/** Something of a hand is still to be seen on her: she is drawn more often. */
Object.defineProperty(Pet.prototype, 'stirred', { get() { const f = this.fi, z = this.pt; return Boolean((f?.on && Math.abs(f.vx) + Math.abs(f.vy) > 1.5 && Math.abs(f.x - this.r.F.cx) < 250 && f.y > -40 && f.y < 650) || z?.w > 0 || z?.after > 0 || z?.q > 0.05 || z?.zap >= 0 || this.pk || this.zz || this.tk?.w > 0 || this.dz || this.bu || this.sk || this.brolly || this.bits.length) } })

Rig.prototype.brushed = function (ph, dt) {
  const U = this.touch, F = this.F, B = this.B, k = 1 - Math.exp(-dt * 0.9); if (!B) return
  if (F.aho) { const a = B.root(B.head0(...F.aho)), d = Math.hypot(U.x - a[0], U.y - a[1] + 20) / 62; if (d < 1) ph.av += (clamp(U.vx / 46, -0.5, 0.5) - ph.av) * (1 - d * d) * k }
  const T = F.root && this.L2.find(o => o.k === 7); if (T?.P) { let d = 1e9; for (let i = 0; i < T.n; i += 3) d = Math.min(d, Math.abs(T.P[i * 2] - U.x) + Math.abs(T.P[i * 2 + 1] - U.y)); if (d < 60) { const p = B.root(B.body0(...F.root)), ox = U.x - p[0], oy = U.y - p[1], w = clamp((ox * U.vy - oy * U.vx) / Math.max(4900, ox * ox + oy * oy), -0.35, 0.35); for (let i = 0; i < 3; i++) ph.tv[i] += (w * (0.5 + 0.4 * i) - ph.tv[i]) * (1 - d / 60) * k } }
  if (Math.abs(U.x - F.cx) < 150 && U.y > F.hip + 10 && U.y < F.ground - 10) ph.sv += (clamp(U.vx * 0.4, -13, 13) - ph.sv) * 0.45 * k
}

/** One picture of what the hand does to her: called with the pose she is about to take. */
Pet.prototype.touched = function (dt, raw, low, P) {
  const r = this.r, F = r.F, f = this.fi; r.touch = null
  if (f?.on) { const k = 1 - Math.exp(-dt * 1.6), x = f.x + (f.tx - f.x) * k, y = f.y + (f.ty - f.y) * k; f.vx = (x - f.x) / Math.max(dt, 0.05); f.vy = (y - f.y) / Math.max(dt, 0.05); f.x = x; f.y = y; if (!this.held && Math.abs(f.vx) + Math.abs(f.vy) > 1.2) r.touch = f }
  if (this.pt || (f?.on && !this.held && !this.air)) this.stroked(dt, raw, low, P)
  if (f) this.circled(dt, raw, P); if (f || this.tk) this.tickled(dt, raw, low, P); if (this.pk) this.pressed(dt, low, P)
  if (!this.air) this.fly = null; this.knocked(dt, low, P); this.flown(dt, low, P); this.bends(dt, P); this.dazed(dt, low, P); if (this.zz || this.cur?.n === 'naps') this.sleeps(dt, low, P)
}

// ---------------------------------------------------------------- asleep
for (const [w, L] of Object.entries({ claude: [['calm', 'flat']], gpt: [['wink', 'rest']], gemini: [['wink', 'cat']] })) for (const x of L) if (!FACES[w].some(y => y[0] === x[0] && y[1] === x[1])) FACES[w].push(x)
/** Somebody pokes her in her sleep (n = how often by now), or takes her up out of it ('up'). */
Pet.prototype.rouse = function (n = 1) { this.zz = { t: 0, n, side: this.zz ? -this.zz.side : 1 } }
/** Asleep her eyes stay closed under a hand, and she smiles if it strokes her. Poked, each has a way of her own: Claude hugs her book and frowns through half an eye, GPT opens the one that counts and shakes her wings into place, Gemini peeps, flicks her ears and turns to her other side. Then they sleep on. */
Pet.prototype.sleeps = function (dt, low, P) {
  const z = this.zz, nap = this.cur.n === 'naps', pat = this.pt?.w ?? 0; if (this.pt && nap) this.pt.q = Math.min(this.pt.q, 0.6)
  if (nap) { low.e = '1calm'; if (pat > 0.1 || this.pt?.after > 0) low.m = 'smile'; else if (low.m === 'o' || low.m === 'flat') low.m = 'rest' } if (!z) return; const t = (z.t += dt)
  if (z.n === 'up') { /* it takes her a moment to see where she is */ if (t > 34) { this.zz = null; return } const limp = key(t, [[0, 1], [8, 1], [20, 0]]); P.nod += 9 * limp; P.tilt += 0.09 * limp; P.loose += 0.5 * limp; low.e = t < 9 ? '1calm' : t < 13 ? '0.5calm' : t < 16 ? '1calm' : t < 19 ? '0.4calm' : t < 21 ? '1calm' : '0calm'; low.m = t < 13 ? 'rest' : t < 30 ? 'o' : 'rest'; return }
  if (!nap || t > 50) { this.zz = null; return }
  const calm = this.mild ? 0 : 1, start = calm * Math.exp(-t / 3.2) * Math.sin(Math.min(t, 7) * 0.9), u = key(t, [[0, 0], [4, 1], [27, 1], [46, 0]]), s = z.side, more = Math.min(1.5, 0.8 + 0.3 * z.n), arm = (x, y, a) => { for (const i of [0, 1]) { const m = i ? -1 : 1; P.arms[i][0] += m * x; P.arms[i][1] += y; P.arms[i][2] += m * a } }; P.hy -= 9 * start * more; P.nod -= 7 * u * more
  if (this.who === 'claude') { arm(5 * u, -5 * u, 0.05 * u); P.tilt -= 0.07 * u; P.yaw -= 6 * u; P.x += 3 * calm * Math.sin(t * 1.4) * Math.exp(-t / 7); if (t > 5 && t < 24) low.e = t > 12 && t < 14 ? '1calm' : '0.5calm'; low.m = t > 5 && t < 30 ? 'flat' : 'rest' }
  else if (this.who === 'gpt') { P.y -= 15 * u * more; P.wing += 0.5 * Math.max(0, start) + 0.34 * (calm ? Math.abs(Math.sin(t * 0.62)) : 0.5) * key(t, [[2, 0], [5, 1], [14, 1], [19, 0]]); P.tail += 0.16 * u * Math.sin(t * 0.22); P.tilt -= 0.05 * u; if (t > 6 && t < 30) low.e = '1wink'; low.m = 'rest' }
  else { const flick = calm * Math.sin(t * 2.1) * (key(t, [[1, 0], [2, 1], [7, 1], [9, 0]]) + key(t, [[24, 0], [25, 1], [29, 1], [31, 0]])); P.ear += 0.9 * flick; P.tilt += 0.22 * s * u; P.hx += 9 * s * u; P.tail -= 0.62 * u * Math.abs(Math.sin(t * 0.36)) /* it lies on the floor: it lifts and slaps down again */; arm(4 * u, -3 * u, 0); if (t > 5 && t < 22) low.e = '1wink'; low.m = t > 5 && t < 34 ? 'cat' : 'rest' }
}

// ---------------------------------------------------------------- a press
/** How each of them comes back from under a finger: Claude at once and gently, GPT floats and takes her time, Gemini is a spring. */
const BACK = { claude: { K: 1.35, D: 0.5, far: 1 }, gpt: { K: 0.62, D: 0.7, far: 1.2 }, gemini: { K: 2.1, D: 0.58, far: 1.05 } }
/** What of her is at this point of her own drawing, as she stands now: { n: head, face, arm, belly, skirt, tail or hair, i: which of two, d: how far beside it }. */
Pet.prototype.partAt = function (x, y) {
  const r = this.r, F = r.F, B = r.B; if (!B) return { n: y < F.neck[1] ? 'head' : 'belly', i: 0, d: 0 }
  const seg = (a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t) }, c = B.root(B.head0(...F.face)), f = [x - c[0], y - c[1]]
  if (Math.hypot(f[0] / 98, (f[1] + 4) / 62) < 1) return { n: 'face', i: f[0] < 0 ? 0 : 1, d: 0 }; const chin = y < B.root(B.head0(...F.neck))[1] - 8 && Math.abs(f[0]) < 176; if (chin) return { n: 'head', i: 0, d: 0 }
  for (const i of [0, 1]) { const at = B.arm(i), h = at(...(F.hand?.[i] ?? HANDS2[this.who][i])), e = at(...F.elbow[i]); if (seg(B.root(e), B.root(h)) < 34) return { n: 'arm', i, d: 0 } }
  const p = B.root([F.cx, F.hip]); if (y < p[1] - 6 && Math.abs(x - p[0]) < 92) return { n: 'belly', i: 0, d: 0 }; const T = this.tip(x, y, 30); if (T && Math.abs(x - p[0]) > 74) return T; return y < p[1] - 6 ? (T ?? { n: 'belly', i: 0, d: 0 }) : { n: 'skirt', i: x < p[0] ? 0 : 1, d: 0 }
}
const HANDS2 = { claude: [[146, 420], [330, 422]] }
/** The end of her tail or of a lock, if this point is on it (or so far beside it). */
Pet.prototype.tip = function (x, y, near = 12) {
  const r = this.r, F = r.F, T = F.root && r.L2.find(o => o.k === 7); let best = null; if (T?.P) for (let i = 0; i < T.n; i++) { const d = Math.hypot(T.P[i * 2] - x, T.P[i * 2 + 1] - y); if (d < near && (!best || d < best.d)) best = { n: 'tail', i: 0, d } }
  if (best) return best; for (const [i, c] of (r.ch?.hair ?? []).entries()) if (c.p && i !== 2) for (let j = 2; j < c.p.length; j++) { const d = Math.hypot(c.p[j][0] - x, c.p[j][1] - y) - 26; if (d < near && (!best || d < best.d)) best = { n: 'hair', i, d } } return best
}
/** A finger presses her at this point of her own drawing; nothing = it lets go. Whatever she plays goes on. u = how large she is drawn: small on the screen, she gives way further, or nobody would see it. */
Pet.prototype.prod = function (x, y, u = 0.317) {
  if (x == null) { if (this.pk?.on) { this.pk.on = false; this.jogs(this.pk, -0.6) } return }
  const F = this.r.F, a = this.partAt(x, y), c = this.r.B?.root([F.cx, F.hip])[0] ?? F.cx; this.pk = { k: 0, v: 0, ...this.pk, on: true, t: 0, x, y, part: a.n, i: a.i, big: clamp(Math.pow(0.317 / u, 0.62), 0.55, 1.8), side: a.n === 'arm' ? (a.i ? 1 : -1) : clamp((x - c) / (a.n === 'face' ? 60 : 105), -1, 1) }; this.jogs(this.pk, 1)
}
/** What hangs on her gets a push of its own, in the picture the finger comes and in the one it goes: hair, skirt and tail swing on by themselves. */
Pet.prototype.jogs = function (q, w) {
  const r = this.r, F = r.F, ph = r.ph, m = w * (this.mild ? 0.35 : 1) * Math.min(1.25, q.big), s = q.side; if (!ph || !r.ch?.hair[0].w) return
  for (const [i, c] of r.ch.hair.entries()) { const out = Math.sign(r.X[i] - F.cx), go = { head: -out * 0.2, face: s * 0.1, belly: s * 0.13 - out * 0.05, arm: s * 0.1, skirt: s * 0.05, tail: -0.05, hair: i === q.i ? 0.42 * (Math.sign(q.x - (c.p?.[4]?.[0] ?? q.x)) || out) : 0 }[q.part]; for (let j = 0; j < c.n; j++) c.w[j] += go * m * (0.5 + 0.5 * (j / c.n)) }
  ph.sv += { head: 0, face: 0, belly: -5 * s, arm: -3 * s, skirt: -11 * s, tail: 4, hair: 0 }[q.part] * m; if (F.root) for (let i = 0; i < 3; i++) ph.tv[i] += { head: 0.05, face: 0.03, belly: 0.07, arm: 0.05, skirt: 0.07, tail: 0.2, hair: 0.03 }[q.part] * (1 + 0.5 * i) * m; if (F.aho) ph.av += (q.part === 'head' ? 0.12 * (s < 0 ? 1 : -1) : 0.04 * s) * m
}
/** She gives way under it in the same picture, where it is and with all of her, and springs back a little too far. */
Pet.prototype.pressed = function (dt, low, P) {
  const q = this.pk, C = BACK[this.who], r = this.r; q.t += dt
  if (q.on) { const k0 = q.k; q.k += (1 - q.k) * (1 - Math.exp(-dt * 2.6)); q.v = (q.k - k0) / Math.max(dt, 0.05) } else if (this.mild) { q.k *= Math.exp(-dt * 0.55); q.v = 0; if (q.k < 0.01) { this.pk = null; return } } else { const n = Math.max(1, Math.ceil(dt * 5)), h = dt / n; for (let i = 0; i < n; i++) { q.v = (q.v - q.k * C.K * h) * Math.pow(C.D, h); q.k += q.v * h } if (Math.abs(q.k) < 0.01 && Math.abs(q.v) < 0.02) { this.pk = null; return } }
  const s = q.side, k = q.k * q.big * C.far * (this.mild ? 0.7 : 1), g = clamp(k, -1, 1.25), n = k > 0 ? k : 0.3 * k, /* her neck does not stretch: on the way back the head goes only a little too high */ fly = this.who === 'gpt', arm = (i, x, y, a) => { const m = i ? -1 : 1, A = P.arms[i], N = [A[0] + m * x, A[1] + y, A[2] + m * a], top = this.who === 'claude' ? 9 : 16, l0 = Math.hypot(A[0], A[1]), l1 = Math.hypot(N[0], N[1]); /* a touch never makes her change to the arm that reaches */ if (l0 < top + 2 && l1 > top) { N[0] *= Math.max(l0, top) / l1; N[1] *= Math.max(l0, top) / l1 } if (Math.abs(A[2]) < 0.28) N[2] = clamp(N[2], -0.28, 0.28); P.arms[i] = N }; let D = null
  if (q.part === 'head') { P.hy += 21 * n; P.nod += 7 * g; P.hx -= 11 * s * k; P.tilt -= 0.085 * s * g; P.lift += 0.7 * Math.max(0, g); P.sy *= 1 - 0.02 * g; for (const i of [0, 1]) arm(i, -4 * k, -5 * k, 0.12 * g); if (fly) { P.y += 11 * k; P.wing += 0.24 * g } if (this.who === 'gemini') P.ear += 0.5 * g; D = [0, 9 * k, 105, 0] }
  else if (q.part === 'face') { P.hx -= 15 * s * k; P.turn -= 5 * s * g; P.yaw -= 5 * s * g; P.hy += 5 * n * (1 - Math.abs(s)); P.tilt -= 0.075 * s * g; P.lean -= 0.03 * s * g; D = [-7 * s * k, 0, 64, 0] }
  else if (q.part === 'belly') { const S = Math.sign(s || 1) * Math.max(0.45, Math.abs(s)); P.x -= 13 * S * k; P.hy += 14 * n; P.nod += 8 * g; P.lean += 0.05 * S * g; P.tilt += 0.05 * S * g; P.sway += 9 * S * k; for (const i of [0, 1]) arm(i, 7 * n, 9 * n, 0.03 * g); if (fly) { P.y -= 9 * k; P.wing += 0.3 * g; P.tail += 0.12 * g } D = [-9 * S * k, 2 * k, 84, 0.22 * g] }
  else if (q.part === 'arm') { arm(q.i, 17 * k, 4 * k, 0.24 * g); arm(1 - q.i, -4 * k, -3 * k, 0.05 * g); P.x -= 8 * s * k; P.lean -= 0.06 * s * g; P.yaw -= 6 * s * g; P.tilt += 0.05 * s * g; P.hy += 4 * k; if (fly) P.wing += 0.16 * g; D = [-6 * s * k, 0, 60, 0.06 * g] }
  else if (q.part === 'skirt') { P.sway -= (fly ? 40 : 22) * s * k; P.x -= (fly ? 10 : 5) * s * k; P.nod += 5 * g; P.hy += 4 * k; P.tilt += 0.05 * s * g; const R = (P.run ??= [[0, 0], [0, 0]]); if (!fly) { R[q.i] = [R[q.i][0] - 11 * s * k, R[q.i][1] - 11 * Math.max(0, k)] } else { P.tail += 0.1 * g; P.wing += 0.14 * g } D = fly ? [-24 * s * k, -7 * k, 120, 0.12 * g] : [-14 * s * k, -5 * k, 88, 0.16 * g] }
  else if (q.part === 'tail') { P.tail += (fly ? 0.3 : 0.42) * g; P.x -= 9 * k; P.lean -= 0.035 * g; P.turn += 5 * g; P.tilt += 0.06 * g; P.nod += 4 * g; if (this.who === 'gemini') P.ear += 0.5 * g; if (fly) P.wing += 0.2 * g; D = fly ? [9 * k, 15 * k, 92, 0.14 * g] : [6 * k, 6 * k, 62, 0.1 * g] }
  else { P.tilt += 0.055 * s * g; P.hx += 7 * s * k; P.turn += 4 * s * g; P.hy += 3 * k; D = [3 * s * k, 11 * k, 74, 0.16 * g] }
  // the spot itself: cloth and hair draw in round the finger and go with it, less the further away they are
  { const [dx, dy, R, z] = D, set = r.set, x = q.x, y = q.y; r.set = p => { const o = set ? set(p) : p, ux = o[0] - x, uy = o[1] - y, d = (ux * ux + uy * uy) / (R * R); if (d >= 1) return o; const f = (1 - d) * (1 - d); return [o[0] + (dx - ux * z) * f, o[1] + (dy - uy * z) * f] } }
  if (q.k > 0.35 && q.t < 14) { if (q.part === 'face' || q.part === 'head') low.e = '1calm'; else if (q.part !== 'hair') { low.e = '0calm'; low.m = this.who === 'gpt' ? 'rest' : 'o' } }
}

// ---------------------------------------------------------------- rubbed where she is ticklish
/** To and fro below her chin: she squirms away from the finger, and each has her own way to bear it. */
/** Round and round her head goes the pointer: her eyes go along, then her head, and after the third time everything turns for her too. A hand that strokes in circles stays on her head and is a stroke. */
Pet.prototype.circled = function (dt, raw, P) {
  const f = this.fi, q = (this.ci ??= { a: 0, at: null }), F = this.r.F, B = this.r.B; q.a *= Math.pow(0.994, dt); if (Math.abs(q.a) < 0.02) q.a = 0
  if (!f.on || !B || this.held || this.air || raw.set || this.wall || this.dz || this.pal || this.cur.work || this.board || this.pk || this.patted || this.cur.n === 'naps') { q.a *= Math.pow(0.8, dt); q.at = null } else {
    const c = B.root(B.head0(F.cx, 170)), x = f.x - c[0], y = f.y - c[1], d = Math.hypot(x, y), at = Math.atan2(y, x); if (d < 120 || d > 480) { q.a *= Math.pow(0.92, dt); q.at = null } else { if (q.at !== null) q.a += round1(at - q.at); q.at = at }
    if (Math.abs(q.a) > 5.5 * PI) { this.dz = { t: 0, len: 46, way: Math.sign(q.a) }; q.at = null } }
  const w = sm(3, 14, Math.abs(q.a)) * (this.mild ? 0.4 : 1), a = q.at ?? q.was ?? 0; if (q.at !== null) q.was = q.at; if (w > 0) { P.hx += 11 * w * Math.cos(a); P.hy += 5 * w * Math.sin(a); P.tilt += 0.055 * w * Math.cos(a) }
}
Pet.prototype.tickled = function (dt, raw, low, P) {
  const F = this.r.F, f = this.fi, cx = F.cx, z = (this.tk ??= { on: false, w: 0, t: 0, n: 0, d: [0, 0], run: [0, 0], last: 99, still: 99, side: 0, hold: null })
  const fit = !this.held && !this.air && !raw.set && !this.wall && !this.dz && !this.pal && !this.cur.work && !this.board && Math.abs(P.rot) < 0.35, over = Boolean(f?.on) && fit && Math.abs(this.ci?.a ?? 0) < 5 && Math.abs(f.x - cx) < 125 && f.y > F.neck[1] + 36 && f.y < F.hip + 50
  if (over) for (const [i, v] of [f.vx, f.vy].entries()) if (Math.abs(v) > 2.5) { const d = Math.sign(v); if (d !== z.d[i]) { if (z.run[i] > 18) { z.n++; z.last = 0 } z.d[i] = d; z.run[i] = 0 } z.run[i] += Math.abs(v) * dt }
  z.last += dt; if (z.last > 20) z.n = 0; z.still = over && Math.abs(f.vx) + Math.abs(f.vy) > 2 ? 0 : z.still + dt
  const was = z.on; z.on = z.on ? z.still < 9 && fit : over && z.n >= 3; if (z.on && !was && z.w < 0.05) z.t = 0; if (was && !z.on) z.n = 0
  z.w = clamp(z.w + dt * (z.on ? 0.24 : -0.11), 0, 1); z.hold = null; if (z.w <= 0) return; z.t += dt; z.side += (clamp((f.x - cx) / 60, -1, 1) - z.side) * (1 - Math.exp(-dt * (z.on ? 0.45 : 0.1)))
  const w = softly(z.w), t = this.mild ? 0 : z.t, /* whoever has asked for little movement gets the laugh without the shaking */ s = z.side, own = this.cur.n === 'rest', hold = (a, b) => { if (own && z.on) z.hold = [a, b] }; P.lean -= 0.095 * s * w; P.x -= 15 * s * w; P.hx -= 5 * s * w
  if (this.who === 'claude') { // she laughs behind her hand, without a sound
    const q = Math.sin(t * 1.9); P.y -= 5 * Math.abs(Math.sin(t * 0.95)) * w; P.tilt += (0.05 * s + 0.016 * q) * w; P.nod += 6 * w; P.hy += (5 + 1.6 * q) * w; if (own) { P.arms[0][1] -= 7 * w; P.arms[0][2] += 0.07 * q * w } P.sway += 6 * q * w
    hold(null, [cx + 26, F.neck[1] + 1 + 1.5 * q, -0.5]); low.e = z.on || z.w > 0.55 ? '1glad' : '0.5calm'; low.m = 'smile'
  } else if (this.who === 'gpt') { // she bears it with dignity, for a moment
    const g = sm(13, 19, z.t), q = Math.sin(t * 2.7); P.x += 1.5 * q * (1 - g) * w; P.wing += (-0.12 * (1 - g) + (0.3 + 0.26 * Math.abs(Math.sin(t * 0.8))) * g) * w; P.y -= 15 * g * w; P.tail += (0.12 * (1 - g) * Math.sin(t * 0.9) + 0.24 * g * Math.sin(t * 0.5)) * w; P.tilt += (0.07 * s + 0.02 * Math.sin(t * 1.5) * g) * w; P.nod += (5 - 3 * g) * w
    hold([cx - 40, 414 + 2 * q, 0.7], [cx + 38, 404 - 2 * q, -0.7]); low.e = g < 0.5 ? '1tight' : z.on || z.w > 0.55 ? '1glad' : '0.5calm'; low.m = g < 0.5 ? 'wavy' : 'smile'
  } else { // she laughs out loud and stamps
    const a = t * 0.95, l = Math.max(0, Math.sin(a)), r = Math.max(0, -Math.sin(a)); P.y -= 6 * Math.abs(Math.sin(a)) * w; P.run = [[0, -30 * l * w], [0, -30 * r * w]]; P.tail += 0.42 * Math.sin(t * 0.9) * w; P.ear += 0.5 * w; P.tilt += (0.06 * s + 0.08 * Math.sin(a)) * w; P.nod -= 4 * w
    hold([cx - 42, 428 + 4 * l, 0.7], [cx + 42, 428 + 4 * r, -0.7]); low.e = z.on || z.w > 0.55 ? '1glad' : '0calm'; low.m = z.on ? 'open' : 'cat'
  }
}

// ---------------------------------------------------------------- a stroke on the head
/** This point of her own drawing is on her crown. more = how far beside it still counts. */
Pet.prototype.crown = function (x, y, more = 0) { const r = this.r, F = r.F, c = r.B ? r.B.root(r.B.head0(F.cx, 150)) : [F.cx, 150]; return Math.abs(x - c[0]) < 158 + more && y - c[1] > -165 - more && y - c[1] < F.eyes[1].calm - 188 + more }
/** Would a finger that goes along here stroke her? (On a screen that you touch it must be told from picking her up.) */
Pet.prototype.likes = function (x, y, more) { return !this.held && !this.air && !this.raw?.set && !this.wall && !this.dz && !this.pal?.load && this.crown(x, y, more) }
Pet.prototype.stroked = function (dt, raw, low, P) {
  const r = this.r, F = r.F, f = this.fi, who = this.who, z = (this.pt ??= { on: false, w: 0, t: 0, n: 0, dir: 0, run: 0, last: 99, still: 99, way: 0, push: 0, lean: 0, press: 0, after: 0, ear: 0, ev: 0, q: 0, zap: -1, flowers: [], next: 0, crown: 0 })
  const c = r.B ? r.B.root(r.B.head0(F.cx, 150)) : [F.cx, 150], dx = f.x - c[0], dy = f.y - c[1], fit = !this.held && !this.air && !raw.set && Math.abs(P.rot) < 0.35 && !this.wall && !this.dz && !this.pal?.load
  const over = f.on && fit && this.crown(f.x, f.y), sp = Math.abs(f.vx) + Math.abs(f.vy) * 0.6
  // to and fro, twice: that is a stroke and not somebody passing by
  if (over && Math.abs(f.vx) > 2.5) { const d = Math.sign(f.vx); if (d !== z.dir) { if (z.run > 26) { z.n++; z.last = 0 } z.dir = d; z.run = 0 } z.run += Math.abs(f.vx) * dt }
  z.last += dt; if (z.last > 26) z.n = 0; z.still = over && sp > 1.6 ? 0 : z.still + dt
  const was = z.on; z.on = z.on ? z.still < 15 : over && z.n >= 2; if (z.on && !was) { z.t = 0; z.after = 0 } if (was && !z.on) { z.after = 34; z.n = 0 } z.t += dt; z.after = Math.max(0, z.after - dt)
  z.w = clamp(z.w + dt * (z.on ? 0.14 : -0.085), 0, 1); const w = softly(z.w), way = z.on ? sp * dt : 0; z.way = z.on ? z.way + way : Math.max(0, z.way - dt * 6)
  // the hand presses her down a little and takes her head along
  z.press += ((z.on ? clamp(sp / 22, 0.25, 1) : 0) - z.press) * (1 - Math.exp(-dt * 0.4)); z.push += (clamp(f.vx * 0.13, -6, 6) * (z.on ? 1 : 0) - z.push) * (1 - Math.exp(-dt * 0.6)); z.lean += (clamp(dx / 130, -1, 1) - z.lean) * (1 - Math.exp(-dt * 0.25))
  if (w > 0.001) {
    const C = { claude: [3, 0.04, 6], gpt: [3, 0.03, 4], gemini: [7, 0.085, 7] }[who], t = z.t; P.hx += (C[0] * z.lean + z.push) * w; P.tilt += (C[1] * z.lean + 0.006 * z.push) * w; P.nod += (2 + C[2] * z.press) * w; P.hy += (1 + 5 * z.press) * w; P.sy *= 1 - 0.016 * z.press * w; P.sx *= 1 + 0.009 * z.press * w
    if (who === 'claude') { P.lean += 0.012 * z.lean * w; for (const i of [0, 1]) { const m = i ? -1 : 1; /* no higher than the arms she is drawn with go along */ P.arms[i][0] += m * 3 * w; P.arms[i][1] -= (7.5 + 1.5 * Math.sin(t * 0.24 + i)) * w; P.arms[i][2] += m * 0.06 * w } P.sway += 9 * Math.sin(t * 0.17) * w; if (!this.pal) this.hip += 0 }
    else if (who === 'gpt') { P.y -= (9 + 3 * Math.sin(t * 0.14)) * w * (1 - clamp(P.sit, 0, 1)); P.wing += (0.16 + 0.12 * Math.sin(t * 0.34)) * w; P.tail += 0.16 * Math.sin(t * 0.2) * w; for (const i of [0, 1]) { const m = i ? -1 : 1; P.arms[i][1] -= 5 * w; P.arms[i][2] += m * 0.16 * w } }
    else { const purr = this.mild ? 0 : 0.75 * Math.sin(t * 2.3) * w; P.x += purr; P.tail += (0.1 + 0.3 * Math.sin(t * 0.24)) * w; P.lean += 0.03 * z.lean * w; for (const i of [0, 1]) { const m = i ? -1 : 1, b = Math.max(0, Math.sin(t * 0.42 + i * PI)); P.arms[i][0] += m * 9 * w; P.arms[i][1] -= (12 + 13 * b) * w; P.arms[i][2] += m * (0.24 + 0.2 * b) * w } }
  }
  // ears fold under the hand and spring up behind it
  if (F.ears && (z.w > 0 || r.touch || Math.abs(z.ear) + Math.abs(z.ev) > 0.01)) { const q = (z.ears ??= [[0, 0], [0, 0]]); P.fold = F.ears.map((e, i) => { const at = r.B ? r.B.root(r.B.head0(...e)) : e, near = f.on && fit ? clamp(1.5 - Math.hypot(f.x - at[0], f.y - at[1]) / 84, 0, 1) : 0, to = 0.52 * w + near * clamp(sp / 5 + z.w, 0, 1) * 0.68, [v, s] = q[i], S = (s + (to - v) * 0.4 * dt) * Math.pow(0.68, dt); q[i] = [clamp(v + S * dt, -0.24, 1.2), S]; return q[i][0] }); z.ear = Math.abs(q[0][0]) + Math.abs(q[1][0]); z.ev = Math.abs(q[0][1]) + Math.abs(q[1][1]) }
  this[{ claude: 'blooms', gpt: 'charges', gemini: 'cheers' }[who]](dt, z, w, way, c, low, P)
}
/** Claude: a wreath grows where you stroke. She keeps it for a while; then the flowers let go. */
Pet.prototype.blooms = function (dt, z, w, way, c, low, P) {
  const f = this.fi, F = this.r.F; if (w > 0.1) { low.e = z.on && z.t < 8 ? '0calm' : z.on || z.w > 0.5 ? '1glad' : '0calm'; low.m = z.on && z.t < 8 ? 'o' : 'smile' } else if (z.after > 0) low.m = 'smile'
  if (z.on && z.way > 240 && z.flowers.length < 7 && !this.pal?.load) { z.next -= way; if (z.next <= 0) { // on the line of her crown, where the hand is, and not where one stands already
    const x = clamp(f.x - (c[0] - F.cx), F.cx - 128, F.cx + 62), at = F.cx - 4, u = (x - at) / 150, y = 62 + 92 * u * u; if (z.flowers.every(q => Math.hypot(q.x - x, q.y - y) > 33)) { z.flowers.push({ x, y, t: 0, i: z.flowers.length * 3 + 1, k: 0.62 + 0.2 * h3(z.flowers.length, z.crown, 3), rot: u * 0.9 + 0.3 * (h3(z.flowers.length, 2, 3) - 0.5), bend: 0, bv: 0 }); z.next = 70 } else z.next = 24 } }
  if (!z.flowers.length) return; z.idle = z.on ? 0 : (z.idle ?? 0) + dt; for (const q of z.flowers) { q.t += dt; const d = Math.abs(f.x - (c[0] - F.cx) - q.x) + Math.abs(f.y - (c[1] - 150) - q.y); if (f.on && d < 60) q.bv += (clamp(f.vx / 40, -0.6, 0.6) - q.bv) * (1 - d / 60) * (1 - Math.exp(-dt)); q.bv = (q.bv - q.bend * 0.3 * dt) * Math.pow(0.78, dt); q.bend = clamp(q.bend + q.bv * dt, -0.7, 0.7) }
  // one after another they come loose; the petals sail down
  if (z.idle > 130 || this.held || this.air) { z.drop = (z.drop ?? 0) - dt * (this.held || this.air ? 4 : 1); if (z.drop <= 0) { z.drop = 7; const q = z.flowers.shift(), [x, y] = this.r.B.root(this.r.B.head0(q.x, q.y)); for (let k = 0; k < 4; k++) this.bits.push({ free: true, p: patPetal(this.r, q.i), x: x + (k - 1.5) * 9, y: y - 4 * (k % 2), vx: (k - 1.5) * 1.5 + this.vX * 0.3, vy: -2.4 - k * 0.5, g: 0.52, drag: 0.9, flit: k * 1.7 + q.i, rot: k * 1.6, w: (k % 2 ? 1 : -1) * 0.1, k: 0.62 * q.k + 0.24, t: 0, life: 62, low: F.ground - 4 + 8 * h3(k, q.i, 1) }); if (!z.flowers.length) { z.crown++; z.next = 0 } } }
}
/** GPT: rub her and she takes a charge. Her hair rises with it, until it jumps over to your hand. */
Pet.prototype.charges = function (dt, z, w, way, c, low, P) {
  if (z.zap < 0) z.q = clamp(z.q + way / 1900 - (z.on ? 0 : dt * 0.012), 0, 1); const q = softly(z.q); z.up = ((z.up ?? 0) + dt / mix(26, 11, q)) % 1; P.lift += 1.25 * q; P.loose += 0.34 * q; P.gust += 0.05 * q * Math.sin(this.t * 1.7)
  if (w > 0.1) { low.e = z.t < 9 && z.on ? '0calm' : z.on || z.w > 0.5 ? '0.5calm' : '0calm'; low.m = 'rest' }
  if (z.q >= 1 && z.on && z.zap < 0) { z.zap = 0; z.at = [this.fi.x, this.fi.y]; z.seed = (z.seed ?? 3) + 1 }
  if (z.zap >= 0) { const was = z.zap, t = (z.zap += dt), k = Math.exp(-t / 3); if (was < 7 && t >= 7) for (const [i, H] of [HL, HR].entries()) for (let j = 0; j < 2; j++) { const at = onHead(this.r.B, H[3]); this.bits.push({ free: true, p: puff(this.r), x: at[0], y: at[1] - 8 - 12 * j, vx: (i ? 1 : -1) * 0.5, vy: -3.2 - j, g: 0, drag: 0.95, flit: i * 2 + j, rot: i + j, w: 0.02, k: 0.44 + 0.14 * j, t: 0, life: 24 + 6 * j }) } z.q = Math.max(0, z.q - dt * 0.3); P.hy += 9 * k * w; P.x += 2.4 * Math.sin(t * 3) * k; P.wing += 0.5 * k; if (t < 11) { low.e = '1wow'; low.m = 'o' } else if (t < 40) { low.e = '1glad'; low.m = 'smile' } else z.zap = -1 }
}
/** Gemini: every stroke is a like. They float up as on a live stream. */
Pet.prototype.cheers = function (dt, z, w, way, c, low, P) {
  if (w > 0.1) { low.e = z.on && z.t < 5 ? '0calm' : z.on || z.w > 0.5 ? '1glad' : '0calm'; low.m = z.on && z.t < 5 ? 'o' : 'cat' } else if (z.after > 0) { low.m = 'cat'; P.ear += 0.5 * Math.sin((z.after / 34) * PI) }
  if (!z.on || z.way < 120) return; z.next -= way; if (z.next > 0) return; z.next = 78; const n = (z.hearts = (z.hearts ?? 0) + 1), a = h3(n, 1, 4); this.bits.push({ free: true, p: liveHeart(this.r, n), x: this.fi.x + 26 * (a - 0.5), y: this.fi.y - 26, vx: 3.4 * (a - 0.5), vy: -8.5 - 3 * h3(n, 2, 4), g: -0.16, drag: 0.95, flit: a * 6, rot: 0.24 * (a - 0.5), w: 0, k: 0.52 + 0.34 * h3(n, 3, 4), t: 0, life: 40 })
}

// ---------------------------------------------------------------- let go
/** Out of your hand: she turns about her own middle from here on, and the swing she had goes along. How far she turns is settled now, so that she comes down on her feet. */
/** the most of it, and how long it lasts */
const RUSH = 420, RUSHES = 0.9
Pet.prototype.rushes = function (dt) { const q = this.rush; if (!q) return; const e = Math.exp(-dt / RUSHES), n = RUSHES * (1 - e); this.X += q[0] * n; this.H += q[1] * n; q[0] *= e; q[1] *= e; if (Math.abs(q[0]) + Math.abs(q[1]) < 3) this.rush = null }
Pet.prototype.launch = function () {
  const F = this.r.F, c = [F.cx, 326], g = this.pv ?? c, C = Math.cos(this.a), S = Math.sin(this.a), lx = c[0] - g[0], ly = c[1] - g[1]; this.brolly = null
  /* what the hand gave her beyond the speed she flies with, the air takes from her within a few pictures: she shoots off and slows down, and does not stop short as the hand lets go */
  const vx = this.vX - this.va * (lx * S + ly * C), vh = this.vH + this.va * (lx * C - ly * S); this.vX = clamp(vx, -118, 118); this.vH = clamp(vh, -112, 60); this.rush = this.mild ? null : [clamp(vx - this.vX, -RUSH, RUSH), clamp(vh - this.vH, -RUSH, 0)]; this.pivot(c); this.shaken = this.shook > SHAKEN; this.shook = 0
  if (this.H > -30) { this.fly = this.rush = null; return }
  if (this.who === 'gpt') { this.fly = { glide: true, t: 0 }; return }
  this.fly = { t: 0 }; this.aims(airtime(this.H + (this.rush?.[1] ?? 0) * RUSHES, this.vH))
}
/** So many pictures until she is down: that settles how often she turns, and whether it is worth opening the roof. */
Pet.prototype.aims = function (T) {
  const q = this.fly; if (!q || q.glide || !T) return; const gem = this.who === 'gemini', top = -this.H + (this.vH < 0 ? (this.vH * this.vH) / (2 * GRAV) : 0), free = this.a + (this.va * 0.9 + this.vX * 0.0018) * T, most = gem ? 2 : 1
  q.roof = !this.brolly && this.who === 'claude' && top > 950 && Boolean(this.r.s.bits?.roof && this.r.s.bits['k rod'] && this.r.s.bits['k rodtie']); q.n = T < 10 || q.roof ? 0 : clamp(Math.round((free * (gem ? 1.7 : 0.9)) / TAU), -most, most); q.t = 0; q.T = T; q.a0 = this.a; q.v0 = this.va; this.spins()
}
/** Where and when she comes down to this height if nobody touches her: the same air and the same walls, half a picture at a time. Nothing if she never gets above it. */
Pet.prototype.path = function (room, low = 0) {
  const q = this.fly, d = 0.5, air = 19 * this.light; if (!q) return null; let X = this.X + (this.rush?.[0] ?? 0) * RUSHES, H = this.H + (this.rush?.[1] ?? 0) * RUSHES, v = this.vX, h = this.vH, B = this.brolly ? this.brolly.t : -1, over = H < low - 30, wall = false
  for (let t = d; t < 170; t += d) { if (q.glide) { h = (h + (4.4 - Math.min(3.6, Math.abs(v) * 0.05)) * this.sinks(H) * d) * Math.pow(0.88, d); v *= Math.pow(0.95, d) } else { if (q.roof && B < 0 && h > -4) B = 0; const o = B < 0 ? 0 : clamp((B - 2) / 5, 0, 1); for (let i = 0; i < 3; i++) h += (GRAV * (1 - o * Math.min(5, (h / air) * Math.abs(h / air))) * d) / 3; v *= Math.pow(B < 0 ? 0.985 : 0.93, d); if (B >= 0) B += d }
    X += v * d; H += h * d; if (X < room.left) { X = room.left; v = Math.abs(v) * 0.46; wall = true } if (X > room.right) { X = room.right; v = -Math.abs(v) * 0.46; wall = true } if (H < low - 30) over = true; if (h > 0 && H >= low) return over ? { x: X, t, wall } : null }
  return null
}
/** Her speed of turning at the start, held to what brings her round without turning back. */
Pet.prototype.spins = function () { const q = this.fly, L = Math.max(5, q.T * 0.9), D = TAU * q.n - q.a0; q.v0 = Math.abs(D) > 0.02 ? (clamp((q.v0 * L) / D, -0.4, 2.6) * D) / L : 0 }
/** How much more room she takes while she is turned: to the sides and upwards. */
Pet.prototype.girth = function () { const s = Math.abs(Math.sin(this.a)), c = Math.abs(Math.cos(this.a)); return [Math.max(0, c * 196 + s * 300 - 205), Math.min(0, c * 306 + s * 196 - 306)] }
/** How high her soles are, however she hangs. */
Pet.prototype.sole = function () { const F = this.r.F, p = this.pv; if (!p) return this.H; return this.H + p[1] + (F.cx - p[0]) * Math.sin(this.a) + (F.ground - p[1]) * Math.cos(this.a) - F.ground }
const SHAKEN = 1500
/** How she turns in the air; the hand's pendulum has nothing to say there. True while it is so. */
Pet.prototype.turns = function (dt) {
  const q = this.fly; if (!q || this.held || !this.air) return false; q.t += dt
  if (q.glide) { const to = clamp(this.vX * 0.0075, -0.46, 0.46); this.va += ((to - this.a) * 0.06 - this.va * 0.34) * dt; this.a = clamp(this.a + this.va * dt, -1.6, 1.6); return true }
  if (this.brolly) { const n = Math.max(1, Math.ceil(dt * 2)), h = dt / n; for (let i = 0; i < n; i++) { this.va = (this.va - 0.034 * Math.sin(this.a) * h) * Math.pow(this.H > -260 ? 0.86 : 0.972, h); this.a = clamp(this.a + this.va * h, -0.7, 0.7) } return true }
  const L = Math.max(5, q.T * 0.9), s = clamp(q.t / L, 0, 1), s2 = s * s, s3 = s2 * s, a = (2 * s3 - 3 * s2 + 1) * q.a0 + (s3 - 2 * s2 + s) * L * q.v0 + (3 * s2 - 2 * s3) * TAU * q.n; this.va = (a - this.a) / dt; this.a = a; q.tuck = q.n ? Math.sin(clamp((s - 0.06) / 0.84, 0, 1) * PI) : 0; return true
}
/** The smaller she is drawn, the less the air holds her: nobody hangs over the desktop for a quarter of a minute (desk.ts sets it with her size). */
Pet.prototype.light = 1
/** How fast GPT lets herself down from there: from high up with half closed wings, and slowly over the last of the way. */
Pet.prototype.sinks = function (H) { return this.light * (1 + 1.7 * sm(260, 900, -H)) }
/** Her way through the air after a throw. Thrown means thrown: no friend and no jump of her own comes through here. */
Pet.prototype.sails = function (dt) {
  const q = this.fly, B = this.brolly
  if (q.glide) { const v = Math.abs(this.vX); this.vH = (this.vH + (4.4 - Math.min(3.6, v * 0.05)) * this.sinks(this.H) * dt) * Math.pow(0.88, dt); this.vX *= Math.pow(0.95, dt); return }
  // the biggest book in the house opens above her when she begins to fall
  if (q.roof && !B && this.vH > -4) { this.brolly = { t: 0, out: 0, shut: 0 }; this.pivot([396, -10]); this.va = this.va * 0.3 - this.vX * 0.0011 }
  const open = B ? clamp((B.t - 2) / 5, 0, 1) : 0, n = Math.max(1, Math.ceil(dt * 5)), h = dt / n; for (let i = 0; i < n; i++) this.vH += GRAV * (1 - open * Math.min(5, (this.vH / (19 * this.light)) * Math.abs(this.vH / (19 * this.light)))) * h; this.vX *= Math.pow(B ? 0.93 : 0.985, dt)
}
/** What flies off at a bump: petals sail, sparks go out where they are, stars drop. */
const FALLS = { claude: { g: 1.15, drag: 0.88, life: 30 }, gpt: { g: 0, drag: 0.84, life: 13 }, gemini: { g: 2.3, drag: 0.93, life: 22 } }
/** The end of the world on one side. Gives back how much of her speed she keeps. */
Pet.prototype.hits = function (side) { this.rush = null; const v = Math.abs(this.vX); if (!this.air || !this.fly || v < 13) return 0.35; this.bumps(side, v); return this.who === 'gpt' ? 0.6 : 0.46 }
/** Something hard at her side, a wall or a friend: it shows on her, bits fly, and how she turns is settled anew. */
Pet.prototype.bumps = function (side, v) {
  const fly = this.fly, k = clamp(v / 70, 0.2, 1); this.bu = { side, k, t: 0 }; const r = this.r, at = [r.F.cx + side * 190, 330]
  const N = 4 + Math.round(4 * k); for (let i = 0; i < N; i++) { const a = PI * (0.5 + side * 0.5) + ((i + 0.5) / N - 0.5) * 2.5, s = 15 + 20 * k * h3(i, 3, 3); this.bits.push({ free: true, p: { claude: () => patPetal(r, i), gpt: () => sparkP(r), gemini: () => popS(r) }[this.who](), x: at[0], y: at[1] - 60 + 14 * (i - N / 2), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 7, ...FALLS[this.who], ...(this.who === 'claude' ? { flit: i } : {}), rot: i, w: 0.2 * (i % 2 ? 1 : -1), k: 0.95 + 0.6 * h3(i, 4, 3), t: 0 }) }
  if (!fly.glide && !this.brolly) { const T = airtime(this.H, this.vH), v0 = this.va * 0.4 - side * 0.05 * k; this.fly = { ...fly, seen: false, bumped: true, t: 0, T, a0: this.a, v0, n: Math.abs(this.a) < PI ? 0 : Math.round(this.a / TAU) }; this.spins() } else fly.seen = false; if (k > 0.62) this.shaken = true
}
/** The top of the screen: she bumps her head, and down she comes. */
Pet.prototype.bonks = function (roof) {
  this.rush = null
  const v = -this.vH, r = this.r, k = clamp(v / 60, 0.15, 1); this.H = Math.max(this.H, Math.min(roof, this.H + 12)); this.vH = v * 0.22; if (v < 12) return; this.bu = { up: true, side: 0, k, t: 0 }; if (k > 0.8) this.shaken = true
  for (let i = 0; i < 7; i++) { const a = PI * (0.04 + 0.92 * (i / 6)), s = 16 + 16 * k * h3(i, 5, 3); this.bits.push({ free: true, p: { claude: () => patPetal(r, i), gpt: () => sparkP(r), gemini: () => popS(r) }[this.who](), x: r.F.cx - Math.cos(a) * 70, y: 26, vx: Math.cos(a) * -s, vy: Math.sin(a) * s * 0.35 - 3, ...FALLS[this.who], ...(this.who === 'claude' ? { flit: i } : {}), rot: i, w: 0.16 * (i % 2 ? 1 : -1), k: 0.95 + 0.55 * h3(i, 4, 3), t: 0 }) }
  const q = this.fly; q.seen = false; if (!q.glide && !this.brolly) { q.bumped = true; q.t = 0; q.T = airtime(this.H, this.vH); q.a0 = this.a; q.v0 = this.va * 0.5; q.n = Math.round(this.a / TAU); q.roof = false; this.spins() }
}
/** Down again: what is left over from the air. Returns true when she lands softly. */
Pet.prototype.touches = function () {
  const q = this.fly; this.fly = null; if (!q) return false; this.a = round1(this.a); const roof = this.brolly; if (roof) roof.shut = 0.01; const v = this.vX; if (!roof && this.who !== 'gpt' && Math.abs(v) > 16) this.sk = { v: clamp(v / 60, -1, 1), t: 0 }
  if (this.shaken) { this.shaken = false; this.dz = { t: 0, len: 62 }; return true } this.lands = (this.lands ?? -1) + 1; return Boolean(roof) || (!q.n && this.lands % 3 !== 0)
}
Pet.prototype.flown = function (dt, low, P) {
  /* the three parts of her umbrella are drawn while she is in the hand, one after the other: the storm has an umbrella of its own */ if (this.held && this.who === 'claude' && (this.umb ??= 0) < 7) { const k = this.umb; this.umb += Math.min(dt, 1); [umbRod, umbTie, roofBook].forEach((f, i) => { if (k < 2 * i + 2 && this.umb >= 2 * i + 2) f(this.r) }) }
  const q = this.fly; if (this.held) { this.fly = null; if (this.brolly) this.brolly.shut ||= 0.01; if (this.shook > SHAKEN) { low.e = '1dizzy'; low.m = 'wavy' } }
  if (q?.tuck) { const k = q.tuck; P.sy *= 1 - 0.07 * k; P.sx *= 1 + 0.02 * k; P.hy += 7 * k; P.nod += 7 * k; P.run = [[7 * k, -26 * k], [-7 * k, -24 * k]]; for (const i of [0, 1]) { const m = i ? -1 : 1; P.arms[i][0] += m * 14 * k; P.arms[i][1] += 6 * k } if (this.who === 'gemini' && k > 0.2) { low.e = '1glad'; low.m = 'cat' } }
  if (q?.glide && this.air) { const v = clamp(Math.abs(this.vX) / 36, 0, 1); P.wing += (0.2 + 0.1 * Math.sin(this.t * 0.7)) * v; P.tail += 0.2 * Math.sin(this.t * 0.3) * v - 0.12 * v; P.lift += 0.4 * v; for (const i of [0, 1]) { const m = i ? -1 : 1; P.arms[i][0] -= m * 3 * v; P.arms[i][1] -= 3 * v; P.arms[i][2] += m * 0.34 * v } if (v > 0.3) low.e = '1calm'; else if (v > 0.12) low.e = '0.5calm' }
  // she slides a little on her heels, leaning back against it
  if (this.sk) { const s = this.sk; s.t += dt; const e = Math.exp(-s.t / 5); P.lean -= 0.13 * s.v * e; P.x += 9 * s.v * e; P.tilt += 0.05 * s.v * e; if (s.t < 5 && (s.n = (s.n ?? 0) + dt) > 1.1) { s.n = 0; this.bits.push({ free: true, p: puff(this.r), x: this.r.F.cx + 40 * Math.sign(s.v), y: this.r.F.ground - 8, vx: 4 * s.v, vy: -1.4, g: -0.03, drag: 0.86, rot: s.t, w: 0.03, k: 0.34, t: 0, life: 14 }) } if (s.t > 16) this.sk = null }
  const B = this.brolly; if (!B) return; B.t += dt; if (B.shut) B.shut += dt; B.out = clamp(B.out + (B.shut > 8 ? -dt / 9 : dt / 4), 0, 1); if (B.shut > 8 && B.out <= 0) { this.brolly = null; return }
  B.open = B.shut ? mix(1, 0.13, softly(clamp(B.shut / 8, 0, 1))) : B.t < 2 ? 0.13 : mix(0.13, 1, 1 - Math.exp(-(B.t - 2) / 2.6) * Math.cos((B.t - 2) * 0.62)); const o = softly(B.out); B.at = [mix(300, 396, o), mix(520, 414, o) /* no deeper: its hook must not come out under her shoes */]; B.a = mix(-0.03, -0.12, o) + 0.3 * Math.sin(o * PI) * (B.shut ? 1 : 0.8); /* her hand slides along the pole to where her arm reaches it: the pole comes out from behind her, not her arm */ { const s = Math.sin(B.a), c = Math.cos(B.a), k = (mix(300, 330, o) - B.at[0]) * s - (mix(430, 372, o) - B.at[1]) * c, h = [B.at[0] + k * s, B.at[1] - k * c]; B.hold = [null, { b: h, r: -0.12 - Math.atan2(h[0] - 318, h[1] - 363) }] } if (this.air && !B.shut) { const k = clamp(B.t / 6, 0, 1); P.run = [[4 * Math.sin(this.t * 0.23) * k, -3 * k], [4 * Math.sin(this.t * 0.23 + 0.9) * k, -7 * k]]; low.e = B.t < 7 ? '0calm' : '1glad'; low.m = B.t < 7 ? 'o' : 'smile' }
}
Pet.prototype.knocked = function (dt, low, P) {
  const b = this.bu; if (!b) return; b.t += dt; const e = Math.exp(-b.t / 2.6) * (this.mild ? 0.4 : Math.cos(b.t * 0.5)) * b.k * (b.soft ? sm(0, 1.3, b.t) * 1.25 : 1); if (b.up) { P.sy *= 1 - 0.17 * e; P.sx *= 1 + 0.1 * e; P.nod += 9 * Math.max(0, e); P.y -= 80 * Math.max(0, e) } else if (b.down) { P.sy *= 1 - 0.15 * e; P.sx *= 1 + 0.09 * e; P.nod += 10 * Math.max(0, e); P.hy += 6 * Math.max(0, e) } else { P.sx *= 1 - 0.2 * e; P.sy *= 1 + 0.12 * e; P.x += b.side * 40 * Math.max(0, e) } if (b.t < 11 && this.who !== 'gpt') { low.e = '1tight'; low.m = 'wavy' } if (b.t > 16) this.bu = null
}
/** Everything turns: she sways in circles under it, then shakes it off. */
Pet.prototype.dazed = function (dt, low, P) {
  const d = this.dz; if (!d) return; if (this.held || this.air) { /* picked up while it still goes round: it leaves her within a few pictures */ d.go = (d.go ?? 1) - dt / 6; if (d.go <= 0) { this.dz = null; return } } const go = softly(d.go ?? 1); d.t += dt; const u = d.t / d.len, k = sm(0, 0.08, u) * (1 - sm(0.68, 0.86, u)) * go, a = this.mild ? 0.6 : d.t * 0.34, off = u > 0.76 && !this.mild ? Math.sin((u - 0.76) / 0.24 * PI) * Math.sin(d.t * 1.9) * go : 0; if (u >= 1) { this.dz = null; return }
  P.x += 13 * Math.sin(a) * k; P.lean += 0.045 * Math.sin(a - 0.4) * k; P.tilt += 0.1 * Math.sin(a - 0.9) * k + 0.05 * off; P.nod += (4 + 4 * Math.cos(a - 0.9)) * k; P.hx += 7 * Math.sin(a - 0.7) * k; P.yaw += 9 * off; P.turn += 5 * off; for (const i of [0, 1]) { const own = this.who === 'claude' && !i /* the arm with her book stays the one that is drawn */; P.arms[i][0] += (i ? 1 : -1) * (own ? 3 : 6) * k; P.arms[i][1] += (own ? -7 + 2 * Math.sin(a) : -9 + 6 * Math.sin(a + i * PI)) * k; P.arms[i][2] += (i ? -1 : 1) * (own ? 0.06 : 0.4) * k }
  d.k = k; if (go < 0.5) return; if (u < 0.74) { low.e = '1dizzy'; low.m = 'wavy' } else if (u < 0.93) { low.e = '1tight'; low.m = 'wavy' } else low.e = '0calm'
}

// ---------------------------------------------------------------- her body in the air
/** Her speed as her arms and legs feel it: the same air as in her hair (engine.js), a little late. */
Pet.prototype.feels = function (dt, vx, vy) { const w = (this.wf ??= [0, 0]), on = this.held || this.air, z = 1 - Math.exp(-dt * (on ? 0.55 : 1.2)); w[0] += ((on ? vx : 0) - w[0]) * z; w[1] += ((on ? vy : 0) - w[1]) * z }
/** up, sink: 0..1; side: -1..1, where she flies to; turn: how fast she swings round (-1..1); near: the floor comes, 0..1 over the last pictures of a fall */
const lofty = (pet, who) => { const [x, y] = pet?.wf ?? [0, 0], v = pet?.vH ?? 0, h = Math.max(0, -(pet?.H ?? -400)), T = who === 'gpt' ? h / Math.max(7, v) : (Math.sqrt(Math.max(0, v * v + 2 * GRAV * h)) - v) / GRAV; return { up: Math.tanh(Math.max(0, -y) / 70), sink: Math.tanh(Math.max(0, y) / (who === 'gpt' ? 16 : 62)), side: Math.tanh(x / 85), turn: clamp((pet?.va ?? 0) * 7, -1, 1), near: pet?.air && !pet.held ? 1 - sm(0.8, 5, T) : 0 } }
/** An arm by where its hand is: up = the angle at the shoulder, 0 hanging, half a turn straight up, always on her outside; far = how much of the arm's length lies between shoulder and hand; rot = how the hand is turned. The same measures as rein() has. */
const handOut = (pet, i, up, far, rot = 0) => { const F = pet.r.F, w = pet.who, me = w === 'claude', sd = i ? 1 : -1, J = me ? JOINT.claude[i] : JOINT[w], H = me ? (i ? FISTS[1] : [178, 432]) : F.hand[i], E = F.elbow[i], c = Math.cos(rot), s = Math.sin(rot), hx = H[0] - E[0], hy = H[1] - E[1], x0 = (me ? 256 : F.cx) + sd * J[0], out = y => (me ? 0 : sd * J[2] * sm(-8, 26, y - J[1])), R = Math.hypot(H[0] - x0 - out(H[1]), H[1] - J[1]) * far, y = J[1] + R * Math.cos(up); return [x0 + out(y) + sd * R * Math.sin(up) - E[0] - c * hx + s * hy, y - E[1] - s * hx - c * hy, rot] }
const blendTo = (a, b, k) => a.map((v, j) => mix(v, b[j], k))
const FLIGHT = {
  /* soft: she keeps hold of her book, the free arm looks for something to hold on to, her feet tread the air */
  claude: {
    hold: (P, f, pet) => { if (!pet) return P; const { up, sink, side, turn } = lofty(pet, 'claude'), a = P.arms, w = Math.sin(f * 0.55); return { ...P, sway: (P.sway ?? 0) + 9 * turn, tilt: (P.tilt ?? 0) - 0.05 * side - 0.03 * turn, nod: (P.nod ?? 0) + 4 * up - 5 * sink, arms: [[a[0][0] - 4 * sink, a[0][1] + 4 * up - 9 * sink, a[0][2] + 0.05 * sink], blendTo(a[1], handOut(pet, 1, 0.75 + 1.2 * sink + 0.55 * Math.abs(turn) * (1 - sink) + 0.18 * w * sink, 0.93, -0.5), clamp(1.3 * sink + 0.9 * Math.abs(turn) + 0.6 * up, 0, 1))], feet: null, run: (P.feet ?? [0, 0]).map((y, i) => [17 * turn - 12 * side + (i ? 3 : -3) * sink, 0.7 * y + (i ? 7 : 4) * up - (i ? 6 : 10) * sink]) } },
    fall: (P, f, pet) => { const { up, sink, side, near } = lofty(pet, 'claude'), k = pet ? sink : 0.7, air = 1 - near, w = Math.sin(f * 0.66), q = Math.sin(f * 0.66 + 2), br = wave(f, 2); return { ...P, quick: true, x: 0, lean: -0.06 * side, tilt: -0.05 * side + 0.035 * w * k * air, hy: -4 * k * air, nod: 3 * k * air + 3 * near - 3 * up, sy: 1 + 0.025 * k * air, sx: 1 - 0.012 * k * air, flare: 0.05 * k, sway: -7 * side, arms: [[-4 - 5 * k, -br - 13 * k * air + 3 * up, 0.04 + 0.12 * k + 0.04 * q * k], pet ? handOut(pet, 1, 0.62 + 1.38 * k + 0.24 * w * k * air + 0.2 * side - 0.25 * near, 0.95 - 0.05 * q * k, -0.35 - 0.3 * k) : [12, -20, -0.7]], feet: null, run: [[-9 * side + mix(-3 - 8 * w * k, -7, near), mix(5 * up - (9 + 6 * q) * k, 4, near)], [-9 * side + mix(3 + 8 * w * k, 7, near), mix(8 * up - (9 - 6 * q) * k, 4, near)]] } } },
  /* she glides: her wings carry her, she sinks from side to side like a leaf */
  gpt: {
    hold: (P, f, pet) => { if (!pet) return P; const { up, sink, side, turn } = lofty(pet, 'gpt'), a = P.arms, go = Math.min(1, Math.abs(side) + 0.8 * sink), b = Math.sin(f * 0.5); return { ...P, wing: (P.wing ?? 0) + (0.5 + 0.18 * b) * go - 0.22 * up, tail: (P.tail ?? 0) + 0.2 * turn - 0.1 * side, sway: (P.sway ?? 0) + 9 * turn, tilt: (P.tilt ?? 0) - 0.05 * side, arms: a.map((q, i) => { const m = i ? 1 : -1; return [q[0] + m * 4 * sink, q[1] + 6 * up - 6 * sink, q[2] - m * (0.22 * sink - 0.3 * up)] }), run: (P.run ?? [[0, 0], [0, 0]]).map(([x, y], i) => [x + 14 * turn - 11 * side, y + (i ? 6 : 2) * up - (i ? 2 : 6) * sink]) } },
    fall: (P, f, pet) => { const { up, sink, side, near } = lofty(pet, 'gpt'), k = pet ? sink : 0.8, L = Math.sin(f * 0.23), late = Math.sin(f * 0.23 - 0.9), b = Math.sin(f * 0.46), air = 1 - near, own = 1 - 0.7 * Math.abs(side); return { ...P, quick: true, x: 15 * late * own * air, rot: 0.065 * L * own * air, lean: -0.03 * L * own, tilt: -0.045 * late * own, nod: 2 * k - 4 * near, hy: -2 * k, wing: 0.3 + 0.42 * k + 0.16 * b * air + 0.28 * near - 0.2 * up, tail: 0.05 - 0.16 * late * own - 0.12 * side, sway: -8 * late * own, sy: 1 + 0.012 * k, arms: [0, 1].map(i => { const m = i ? 1 : -1; return pet ? handOut(pet, i, 0.62 + 0.68 * k + 0.07 * b * air - 0.16 * m * L * own + 0.12 * m * side + 0.12 * near, 0.95, -m * (0.3 + 0.3 * k)) : [m * 9, -16, -m * 0.65] }), feet: null, run: [[-9 * side - 6 * late * own, mix(-4, 2, near)], [-9 * side - 7 * late * own, mix(2, 3, near)]], e: '0calm' } } },
  /* a cat: all four stretched out, the tail turns against her, and she comes down on her feet */
  gemini: {
    hold: (P, f, pet) => { if (!pet) return P; const { up, sink, side, turn } = lofty(pet, 'gemini'), a = P.arms; return { ...P, tail: (P.tail ?? 0) + 0.45 * turn - 0.2 * side, ear: Math.max(P.ear ?? 0, 0.7 * sink), sway: (P.sway ?? 0) + 6 * turn, tilt: (P.tilt ?? 0) - 0.05 * side, nod: (P.nod ?? 0) + 4 * up - 4 * sink, arms: a.map((q, i) => { const m = i ? 1 : -1; return blendTo(q, handOut(pet, i, 0.7 + 1.25 * sink + 0.4 * Math.max(0, m * turn) - 0.2 * up, 0.96, -m * (0.4 + 0.5 * sink)), clamp(1.3 * sink + 0.8 * Math.abs(turn) + 0.7 * up, 0, 1)) }), feet: null, run: (P.feet ?? [0, 0]).map((y, i) => [17 * turn - 12 * side + (i ? 8 : -8) * sink, 0.7 * y + (i ? 7 : 4) * up - 6 * sink]) } },
    fall: (P, f, pet) => { const { up, sink, side, turn, near } = lofty(pet, 'gemini'), k = pet ? sink : 0.7, w = Math.sin(f * 0.8), air = 1 - near; return { ...P, quick: true, x: 0, lean: -0.07 * side, tilt: -0.04 * side, nod: 5 * k * air - 2 * up + 4 * near, hy: -3 * k * air, sy: 1 + 0.03 * k * air - 0.02 * near, sx: 1 - 0.01 * k * air, ear: 0.75 * k, tail: 0.1 * k + 0.24 * w * k * air - 0.5 * turn - 0.15 * side, sway: -5 * side, flare: 0.04 * k, arms: [0, 1].map(i => { const m = i ? 1 : -1; return pet ? handOut(pet, i, mix(0.7 + 1.3 * k + 0.2 * w * m * k + 0.15 * m * side, 1.15, near), 0.97, -m * (0.45 + 0.6 * k * air)) : [m * 9, -12, -m * 0.8] }), feet: null, run: [[-9 * side + mix(-11 * k, -9, near), mix(6 * up - (6 + 3 * w) * k, 5, near)], [-9 * side + mix(11 * k, 9, near), mix(4 * up - (6 - 3 * w) * k, 5, near)]], m: near > 0.5 ? 'cat' : P.m } } } }
/** Down on her feet: the knees take it, deepest a picture or two after she has touched, head and arms follow, and she comes up a little further than she stands. */
const KNEES = { claude: 0.36, gpt: 0.16, gemini: 0.5 }
Pet.prototype.bends = function (dt, P) {
  const q = this.kn; if (!q) return; if (this.held || this.air) { this.kn = null; return } q.t += dt; const w = this.who, dip = t => sm(-0.7, 1.8, t) * (1 - sm(2.4, w === 'gemini' ? 9 : 11.5, t)), t = q.t, k = q.k, d = dip(t) * k, late = dip(t - 1.1) * k, o = sm(8, 12.5, t) * (1 - sm(12.5, 21, t)) * k; if (t > 22) { this.kn = null; return }
  P.sit += KNEES[w] * d; P.sy *= 1 + 0.014 * o; P.nod += 8 * late - 2 * o; P.hy += 5 * late; if (w === 'gpt') P.wing += 0.3 * late; else if (w === 'gemini') { P.ear += 0.3 * late; P.tail -= 0.3 * late }
  for (const i of [0, 1]) { const m = i ? 1 : -1, own = w === 'claude' && !i ? 0.35 : 1; P.arms[i][0] += m * 7 * late * own; P.arms[i][1] += 12 * late - 5 * o; P.arms[i][2] -= m * (0.34 * late + 0.05 * o) * own }
}

// ---------------------------------------------------------------- what is to be seen of it
/** Drawn with her act's own things; null while there is nothing. */
Pet.prototype.ofHand = function () {
  const z = this.pt, d = this.dz, B = this.brolly, on = z && (z.flowers.length || z.q > 0.12 || z.zap >= 0); if (!on && !d && !B) return null; const F = this.r.F, H = (R, x, y) => R.root(R.head0(x, y)), leans = R => { const a = H(R, F.cx, 40), b = H(R, F.cx, 200); return Math.atan2(a[0] - b[0], b[1] - a[1]) }
  const orbit = (r, R, front) => { if (!d || d.k < 0.02) return; const c = H(R, F.cx, 20), P = SPIN[this.who](r); P.forEach((p, i) => { const a = d.t * 0.3 * (d.way ?? 1) + (i / P.length) * TAU, s = Math.sin(a); if (s > 0 !== front) return; put(r, p, c[0] + Math.cos(a) * 150, c[1] + 30 * s - 22, { k: SPINK[this.who][i] * (0.9 + 0.16 * s) * d.k, rot: 0.3 * Math.sin(a * 2 + i), a: Math.min(1, d.k * 1.6) }) }) }
  const roof = r => { const [x, y] = B.at, s = Math.sin(B.a), c = Math.cos(B.a), m = r.B.m ? p => r.B.root(p) : p => p, turn = Math.atan2(r.B.m[3], r.B.m[0]), at = (k, dx = 0, dy = 0) => m([x + k * s + dx, y - k * c + dy]); put(r, umbRod(r), ...at(170), { rot: B.a + turn }); put(r, roofBook(r), ...at(424), { k: 1.16, kx: B.open, rot: B.a + turn }); put(r, umbTie(r), ...at(84, 10, 34), { k: 0.86, rot: B.a + turn + 0.1 * Math.sin(this.t * 0.3) }) }
  return {
    behind: (r, R) => { R ??= r.B; orbit(r, R, false); if (B && B.out < 0.62) roof(r) },
    front: (r, R) => { R ??= r.B
      for (const q of z?.flowers ?? []) { const [x, y] = H(R, q.x, q.y), g = clamp(q.t / 9, 0, 1), k = q.k * (1 + 2.4 * (g - 1) ** 3 + 1.4 * (g - 1) ** 2); put(r, patFlower(r, q.i), x, y, { k, rot: q.rot + q.bend + leans(R) }) }
      if (z && this.who === 'gpt' && (z.q > 0.12 || z.zap >= 0) && r.G) { const Z = [], n = Math.floor(this.t / 1.25), hot = z.zap >= 0 ? 0 : sm(0.12, 0.4, z.q), s = z.up, pw = hot * (s < 0.86 ? 0.72 + 0.28 * h3(n, 2, 2) : (1 - s) / 0.14)
        // it climbs from horn to horn: low where they are near each other, up to the tips, there it breaks, and again
        const across = (s, p, k, seed) => { const a = H(R, ...alongP(HL, s)), b = H(R, ...alongP(HR, s)), up = 20 + 74 * s * s, m = [(a[0] + b[0]) / 2 + (h3(seed, 1, 1) - 0.5) * 30, (a[1] + b[1]) / 2 - up], c = [mix(a[0], m[0], 0.5), mix(a[1], m[1], 0.78)], d = [mix(b[0], m[0], 0.5), mix(b[1], m[1], 0.78)]; for (const [i, [p0, p1]] of [[a, c], [c, m], [m, d], [d, b]].entries()) for (const q of fork(p0, p1, seed + i, 0.2, 4, k)) Z.push({ ...q, p }); for (const e of [a, b]) put(r, sparkP(r), ...e, { k: 0.8 * p * k, rot: seed }) }
        if (pw > 0.03) { across(s, pw, 0.9, n * 5 + 1); if (z.q > 0.6 && h3(n, 7, 7) > 0.4) across(Math.max(0, s - 0.09), pw * 0.6, 0.6, n * 5 + 3) }
        if (z.zap >= 0 && z.zap < 7) { const t = z.zap, p = 1 - t / 7, seed = z.seed * 9 + Math.floor(t / 1.2); for (const [j, h] of [HL[3], HR[3], [F.aho[0], F.aho[1] - 30]].entries()) for (const b of fork(H(R, ...h), [this.fi.x, this.fi.y], seed + j * 40, 0.24, 5, 1)) Z.push({ ...b, p: p * (j < 2 ? 1.15 : 0.7) }); put(r, sparkP(r), this.fi.x, this.fi.y, { k: 3 * p, rot: t * 0.2 }); put(r, sparkP(r), this.fi.x, this.fi.y, { k: 1.9 * p, rot: 0.8 - t * 0.2 }) }
        if (Z.length) { r.G.bolts(Z, 0.72); r.G.flush('sky', 0) } }
      if (B && B.out >= 0.62) roof(r); orbit(r, R, true) } }
}

// ---------------------------------------------------------------- over the screen by herself: onto the building in the app's window, and down from it
/** pet.hop = { g: how far she has gathered herself, s: how much of the way is behind her, dir: to which side, vx, vy: her speed in the air, t: time in the air, land: since when she is down again, or -1 }. The way itself is given from outside, as vX and vH. */
const leaps = who => (f, pet) => {
  const h = pet?.hop ?? { g: 0, s: 0, dir: 1, vx: 0, vy: 0, t: 0, land: -1 }, D = h.dir, down = h.land >= 0, air = !down && h.t > 0, g = air || down ? 0 : h.g, off = air ? Math.exp(-h.t / 2.2) : 0, hit = down ? Math.exp(-h.land / 3) * sm(-0.6, 0.9, h.land) : 0, up = air ? clamp(-h.vy / 120, 0, 1) : 0, sink = air ? clamp(h.vy / 110, 0, 1) : 0, top = air ? 1 - Math.max(up, sink) : 0, side = air ? clamp(h.vx / 110, -1, 1) : 0
  if (who === 'gpt') { const beat = Math.sin((h.t / 6.4) * TAU), work = air ? 1 - sm(0.5, 0.76, h.s) : 0, brake = air ? sm(0.74, 0.96, h.s) : hit
    return { f, y: -26 + 15 * g + (air ? -5 * beat * work : 0) + 12 * hit, float: 1, loose: 1.15, breath: wave(f, 2, 0.2), wing: 0.04 + 0.95 * g + (air ? 0.98 + 0.86 * beat * work + 0.2 * brake : 0.9 * hit), tail: -0.3 * side - 0.16 * g * D + 0.14 * brake, rot: 0.24 * side, lean: 0.05 * side, sway: -10 * side, yaw: (9 * g + 9 * Math.abs(side)) * D, turn: 5 * side + 3 * g * D, nod: 5 * g - 5 * up + 5 * brake, tilt: -0.05 * side, lift: 0.45 * sink + 0.3 * brake, run: [[-15 * side, 5 * g - 4 * work], [-15 * side, 5 * g - 4 * work]], arms: [[-5 * brake - 8 * side, 7 * g - 9 * work + 5 * brake, 0.12 - 0.16 * g + 0.4 * work + 0.42 * brake], [5 * brake - 8 * side, 7 * g - 9 * work + 5 * brake, -0.12 + 0.16 * g - 0.4 * work - 0.42 * brake]], e: '0calm', m: down ? 'smile' : 'rest' } }
  const cat = who === 'gemini', far = cat ? 1.5 : 1, wag = cat ? Math.sin(f * 2.1) * g : 0, reach = up * (1 - off * 0.5)
  return { f, float: air ? 1 : 0, loose: 1, breath: wave(f, 2), x: -7 * D * g * far + 3 * wag, sx: 1 + 0.026 * g * far - 0.012 * up + 0.04 * hit, sy: 1 - 0.066 * g * far + 0.035 * up + 0.02 * sink - 0.085 * hit, rot: (cat ? 0.36 : 0.17) * side * up - (cat ? 0.1 : 0.06) * side * sink, lean: 0.05 * D * g * far + 0.05 * side * up, sway: 7 * D * g + 5 * wag, yaw: 8 * D * (g + 0.7 * Math.abs(side) * (1 - sink)), turn: 4 * D * g + 4 * side * (1 - sink), tilt: -0.03 * side + 0.02 * hit * D, hy: 9 * g + 8 * hit, nod: 7 * g - 5 * up + 5 * sink + 9 * hit, flare: 0.05 * top + 0.17 * sink + 0.12 * hit, lift: 0.1 * up + 0.7 * sink + 0.5 * hit, air: 0.3 * sink, tail: cat ? 0.34 * wag - 0.3 * D * g - 0.5 * side * up + 0.4 * sink + 0.3 * hit : 0, ear: cat ? 0.5 * g + 0.5 * sink + 0.8 * hit : 0,
    /* the feet leave last and hang after her; on top she draws them in; coming down she puts them out */ run: [[-15 * side * up + 7 * top, 9 * up - 20 * top * far + 3 * sink], [-15 * side * up - 7 * top, 5 * up - 16 * top * far + 6 * sink]],
    /* back and down to gather herself, thrown up as she goes, spread for the balance */ arms: [0, 1].map(i => { const m = i ? 1 : -1, lead = Math.max(0, m * D); return [m * (8 * g + 5 * reach + 9 * sink + 5 * hit) + 10 * side * reach * lead * far, 13 * g - 17 * reach * far - 7 * top - 15 * sink + 10 * hit, -m * (0.34 * g + (0.36 + 0.4 * lead * far) * reach + 0.3 * top + (cat ? 0.75 : 0.5) * sink + 0.26 * hit + 0.03)] }),
    e: down && h.land < 3 ? '1calm' : '0calm', m: g > 0 ? 'rest' : up > 0.55 ? 'o' : cat ? 'cat' : 'smile' }
}
for (const w of ['claude', 'gpt', 'gemini']) LIFE[w].leaps = [leaps(w), 1e9]
/** Leaping, falling, landing, walking her arms keep their length: the first three hundredths more are as the pose has it, and nothing goes beyond a tenth. A hand that holds something or lies on a friend is left where it is. */
const REINED = new Set(['leaps', 'fall', 'land', 'goes', 'gets off', 'keys'])
Pet.prototype.rein = function (P, dt) {
  const w = this.who, F = this.r.F, me = w === 'claude', [free, soft] = this.cur.n !== 'keys' ? [1.03, 0.06] : [1.3, this.board?.apart ? 0.4 : 0.12] /* over the keys they may be longer */, on = (REINED.has(this.cur.n) || this.dz) && !this.pal && !this.held; this.rk = (this.rk ?? 0) + ((on ? 1 : 0) - (this.rk ?? 0)) * (1 - Math.exp(-dt * (on ? 0.9 : 0.45))); if (this.rk < 0.02) return
  for (const i of [0, 1]) { if (this.gr?.[i]?.w > 0.02) continue
    const sd = i ? 1 : -1, J = me ? JOINT.claude[i] : JOINT[w], H = me ? (i ? FISTS[1] : [178, 432]) : F.hand[i], E = F.elbow[i], a = P.arms[i], x0 = (me ? 256 : F.cx) + sd * J[0], out = y => (me ? 0 : sd * J[2] * sm(-8, 26, y - J[1])), c = Math.cos(a[2]), s = Math.sin(a[2]), hx = H[0] - E[0], hy = H[1] - E[1], px = E[0] + c * hx - s * hy, py = E[1] + s * hx + c * hy, R = Math.max(Math.hypot(H[0] - x0 - out(H[1]), H[1] - J[1]), this.cur.n === 'keys' ? 1.88 * LIMB[w] : 0)
    const vx = px - x0 - out(py + a[1]), vy = py - J[1], m = Math.hypot(vx + a[0], vy + a[1]) / R; if (m <= free) continue; const to = (free + soft * (1 - Math.exp((free - m) / soft))) * R, A = a[0] ** 2 + a[1] ** 2, B = vx * a[0] + vy * a[1], C = vx * vx + vy * vy - to * to, D = B * B - A * C, q = A < 1e-6 ? 0 : clamp((Math.sqrt(Math.max(0, D)) - B) / A, 0, 1) /* never short enough on this way: where it comes nearest, so the hand does not leap */, k = 1 - (1 - q) * this.rk; a[0] *= k; a[1] *= k
    /* a forearm that is turned outwards is too long by its turn alone: then the hand comes in towards the shoulder */ const X = vx + a[0], Y = vy + a[1], l = Math.hypot(X, Y); if (l > to * 1.001) { const z = (to / l - 1) * this.rk; a[0] += X * z; a[1] += Y * z } }
}
