// Where two pieces of her meet. The drawing is cut in whole points; here every cut becomes a smooth soft edge: the ink line goes with the piece on top, what lies below runs on underneath
// in its own colour, and the piece on top is worked out so that both together are the drawing again, point for point.
const seams = r => {
  if (r.s.seamed) return
  r.s.seamed = true
  const { w, h, d } = r.s, N = w * h, own = r.own, Ls = r.layers, lo = 6 * w, hi = N - 6 * w, exact = !!r.F.arms /* Claude's arms and dress are cut along lines read off the drawing: they stay as they are */
  const rank = new Uint8Array(20).fill(255); Ls.forEach((L, i) => (rank[L.k] = i))
  const A4 = [1, -1, w, -w], A8 = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1], arm = k => k === 3 || k === 4, pair = (a, b) => (a > 12 ? a - 10 : a) === (b > 12 ? b - 10 : b)
  const Y = new Float32Array(N); for (let i = 0, o = 0; i < N; i++, o += 4) Y[i] = d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11
  const solid = i => d[i * 4 + 3] > 250, gray = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, apart = (c, i) => Math.hypot(c[0] - d[i * 4], c[1] - d[i * 4 + 1], c[2] - d[i * 4 + 2])
  /** All points that touch another piece. */
  const rims = () => { const o = []; for (let i = lo; i < hi; i++) { const a = own[i]; if (!a) continue; for (let z = 0; z < 8; z++) { const b = own[i + A8[z]]; if (b && b !== a) { o.push(i); break } } } return o }
  // 1. the ink to the piece on top, and what clings to it from below back to where it belongs
  const sure = r.cloth?.sure, hair = Ls.find(L => L.k === 1).T, healed = i => { const o = i * 4, a = hair[o], b = hair[o + 1], c = hair[o + 2]; return a + b + c > 130 && Math.max(Math.abs(a - d[o]), Math.abs(b - d[o + 1]), Math.abs(c - d[o + 2])) > 3 ? [a, b, c] : null }
  /** Which way leads out of piece k here. */
  const away = (i, k) => { let x = 0, y = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (own[i + b * w + a] === k) { x -= a; y -= b } const m = Math.hypot(x, y); return m ? [x / m, y / m] : null }
  /** The colour of piece k three to five points along n. */
  const look = (i, n, k, s) => { let c = 0, R = 0, G = 0, B = 0; for (let t = 3; t < 6; t++) { const j = i + Math.round(n[1] * t * s) * w + Math.round(n[0] * t * s); if (own[j] === k && solid(j)) { c++; R += d[j * 4]; G += d[j * 4 + 1]; B += d[j * 4 + 2] } } return c ? [R / c, G / c, B / c] : null }
  const first = own.slice(), all = new Set(); let moved = 0
  for (let pass = 0; pass < 4; pass++) {
    const mv = []; for (const i of rims()) {
      const a = own[i]; if (!solid(i) || (r.fix[i] && !exact)) continue; let up = 0, low = 0; for (let z = 0; z < 4; z++) { const b = own[i + A4[z]]; if (!b || b === a || pair(a, b)) continue; if (rank[b] > rank[a]) up = b; else low = b }
      if (exact && (arm(up) || (r.fix[i] && (up || low)))) {
        if (pass > 1 || !up || r.fix[i] >= 54) continue; const o = a === 2 ? sure?.get(i) : a === 1 ? healed(i) : null, n = away(i, up), c = o || (n && !pass && look(i, n, a, 1)); if (!c || !n) continue
        const l = gray(c), on = t => Y[i + Math.round(n[1] * t) * w + Math.round(n[0] * t)] < l - 12; if (Y[i] < l - (pass ? 28 : o ? 5 : 12) && !(on(2) && on(3))) mv.push(i, up); continue }
      if (up) { const n = away(i, up), c = n && look(i, n, a, 1); if (c && pass < 3 && Y[i] < gray(c) - 15) { mv.push(i, up); continue } }
      if (low && !(exact && arm(a))) { const n = away(i, low), c = n && look(i, n, low, -1), m = n && look(i, n, a, 1); if (c && m && apart(c, i) < 34 && apart(c, i) < apart(m, i) * 0.45) mv.push(i, low) } }
    for (let q = 0; q < mv.length; q += 2) { own[mv[q]] = mv[q + 1]; all.add(mv[q]) } moved += mv.length / 2; if (!mv.length) break }
  for (let pass = 0; pass < 3; pass++) { const mv = []; for (const i of all) { const a = own[i]; if (a === first[i]) continue; let n = 0; for (let z = 0; z < 8; z++) if (own[i + A8[z]] === a) n++; if (n < 3) mv.push(i) } for (const i of mv) own[i] = first[i] } // no whiskers: a line of the hair that only touches the edge stays hair
  // 2. no stairs: every point near a cut goes with the majority round it
  const K = [], G1 = [], G2 = []; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { K.push(y * w + x); G1.push(Math.exp(-(x * x + y * y) / 3.4)); G2.push(Math.exp(-(x * x + y * y) / 2)) }
  const v = new Float32Array(20); for (let pass = 0; pass < 2; pass++) { const mv = []; for (const i of rims()) { if (!solid(i) || r.fix[i]) continue; const a = own[i]; let same = false; v.fill(0); for (let z = 0; z < 49; z++) { const b = own[i + K[z]]; if (!b) continue; v[b] += G1[z]; if (b !== a && (pair(b, a) || (exact && (arm(b) || arm(a))))) { same = true; break } } if (same) continue; let b = a, m = v[a] * 1.02; for (let k = 1; k < 20; k++) if (v[k] > m) { m = v[k]; b = k } if (b !== a) mv.push(i, b) } for (let q = 0; q < mv.length; q += 2) own[mv[q]] = mv[q + 1]; moved += mv.length / 2 }
  // how far every point is from the next cut, up to seven points
  const far = new Uint8Array(N).fill(9), band = []; { let q = rims(); for (const i of q) far[i] = 0; for (let s = 1; q.length; s++) { for (const i of q) band.push(i); if (s > 7) break; const n = []; for (const i of q) for (let z = 0; z < 4; z++) { const j = i + A4[z]; if (own[j] && far[j] === 9) { far[j] = s; n.push(j) } } q = n } }
  // 3. every piece from the bottom up: its own points as drawn, and under what lies on top it runs on in the colour it has beside the cut
  const cloth = r.cloth, known = (i, k) => r.under?.[k]?.get(i) ?? (!exact ? null : k === 1 ? healed(i) : k === 2 && sure ? (cloth[i * 4 + 3] > 250 ? [cloth[i * 4], cloth[i * 4 + 1], cloth[i * 4 + 2]] : sure.get(i)) : null) // what lies there for certain: her healed hair, the painted cloth
  const near = new Float32Array(N * 4), rim = new Uint8Array(N), src = new Int32Array(N).fill(-1), step = new Uint8Array(N) // near = what is laid so far; rim = the last half-dark points of an ink line that lie on the piece below: whose line it is
  /** Beside the cut: the colour that runs on there, and the plain colour of the cloth or hair round it, without its fine lines. */
  const cache = new Map(), clean = (x0, k) => { let c = cache.get(x0); if (c) return c; const mine = j => { const q = own[j] === k && far[j] >= 2 && solid(j) && (k === 1 ? healed(j) : null); return own[j] === k && far[j] >= 2 && (!q || Y[j] < gray(q) + 25) ? q || [d[j * 4], d[j * 4 + 1], d[j * 4 + 2]] : null }
    let R = 0, G = 0, B = 0, m = 0; for (let z = 0; z < 5; z++) { const q = mine(z ? x0 + A4[z - 1] : x0), g = z ? 1 : 2; if (q) { m += g; R += q[0] * g; G += q[1] * g; B += q[2] * g } } c = m ? [R / m, G / m, B / m] : known(x0, k) ?? [d[x0 * 4], d[x0 * 4 + 1], d[x0 * 4 + 2]]
    const L = []; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const j = x0 + b * w + a, q = own[j] === k && mine(j); if (q) L.push([gray(q), q]) } let p = c; if (L.length > 5) { L.sort((a, b) => a[0] - b[0]); const q = L.slice(L.length * 0.55 | 0, Math.ceil(L.length * 0.9)); if (gray(c) < q[0][0] - 14) p = [0, 1, 2].map(z => q.reduce((s, e) => s + e[1][z], 0) / q.length) }
    c = [...c, ...p]; cache.set(x0, c); return c }
  for (const L of Ls) { const { k, T } = L, me = rank[k]; if (k) {
      cache.clear(); const seen = []; let q = []; for (const i of band) if (own[i] === k && far[i] >= 2 && far[i] < 6 && solid(i)) { src[i] = i; step[i] = 0; q.push(i); seen.push(i) }
      for (let s = 1; s < 9 && q.length; s++) { const n = []; for (const i of q) for (let z = 0; z < 4; z++) { const j = i + A4[z], b = own[j]; if (src[j] < 0 && b && (b === k ? far[j] < 2 : rank[b] > me)) { src[j] = src[i]; step[j] = s; n.push(j); seen.push(j) } } q = n }
      const old = []; for (const i of band) { const b = own[i], o = i * 4
        if (b === k) { let c = known(i, k); if (c && k === 1 && Y[i] >= gray(c) + 25) { T[o] = c[0]; T[o + 1] = c[1]; T[o + 2] = c[2]; T[o + 3] = 255; continue } /* a speck of cloth between two curls */
          if (far[i] < 2 && solid(i) && (exact || !r.fix[i])) { let up = 0; for (let z = 0; z < 4; z++) for (let t = 1; t <= far[i] + 1; t++) { const e = own[i + A4[z] * t]; if (e && rank[e] > me && !pair(e, k) && (!up || rank[e] > rank[up])) up = e } if (up) { c ??= src[i] < 0 ? null : clean(src[i], k); if (c && apart(c, i) > 9 && (exact || Y[i] < gray(c) + 1 /* a lighter point is no end of an ink line */)) { rim[i] = up; T[o] = c[0]; T[o + 1] = c[1]; T[o + 2] = c[2]; T[o + 3] = 255; continue } } }
          const a = d[o + 3] / 255; for (let z = 0; z < 3; z++) T[o + z] = d[o + z] * a; T[o + 3] = d[o + 3] }
        else if (rank[b] > me) { const had = T[o + 3] > 0, was = first[i] === k; if (src[i] < 0) { if (was) T[o] = T[o + 1] = T[o + 2] = T[o + 3] = 0; continue } if (!had && !was) { if (pair(b, k) && step[i] < 6 && solid(i)) old.push(o, d[o], d[o + 1], d[o + 2], 255) /* a sleeve goes on under the arm it hangs from: it is one cloth */; continue }
          const P = was ? known(i, k) : null; if (P) { old.push(o, P[0], P[1], P[2], P[3] ?? 255); continue }
          const c = clean(src[i], k), e = k > 12 ? 1 : sm(2.6, 6, step[i]) /* a fine line runs out under the piece on top */, t = was ? 0 : (k === 2 && exact) || ((r.tuck?.[i] ?? 0) >> k) & 1 ? 1 /* Claude's dress is painted on under her arms fold by fold: there it needs no more cloth */ : sm(2, 7, far[i] + 1), A = was ? 255 : T[o + 3], f = A / 255; old.push(o, mix(mix(c[0], c[3], e) * f, T[o], t), mix(mix(c[1], c[4], e) * f, T[o + 1], t), mix(mix(c[2], c[5], e) * f, T[o + 2], t), A) }
        else T[o] = T[o + 1] = T[o + 2] = T[o + 3] = 0 }
      for (let q = 0; q < old.length; q += 5) { const o = old[q]; T[o] = old[q + 1]; T[o + 1] = old[q + 2]; T[o + 2] = old[q + 3]; T[o + 3] = old[q + 4] } for (const i of seen) src[i] = -1
      // 4. its edge towards everything below it: smooth, and never more see-through than the drawing allows
      const edge = []; for (const i of band) { const on = rim[i] === k; if (!on && (own[i] !== k || far[i] > 3 || !solid(i))) continue; const o = i * 4, A = near[o + 3]; let a = 0
        if (on) rim[i] = 0; else { if (A < 250) continue; let all = 0, mine = 0; for (let z = 0; z < 49; z++) { const b = own[i + K[z]]; if (!b) continue; all += G2[z]; if (rank[b] >= me) mine += G2[z] } if (mine > all * 0.9995) continue; a = clamp((mine / all - 0.5) / 0.43, 0, 1) }
        const give = on ? 0 : 6; for (let z = 0; z < 3; z++) { const v = d[o + z], b = A ? near[o + z] * 255 / A : 0; a = Math.max(a, v < b ? (b - v - give) / Math.max(1, b) : (v - b - give) / Math.max(1, 255 - b)) } if (!on && a > 0.995) continue; a = Math.min(1, a); edge.push(o, a) }
      for (let q = 0; q < edge.length; q += 2) { const o = edge[q], a = edge[q + 1]; for (let z = 0; z < 3; z++) T[o + z] = clamp(d[o + z] - (1 - a) * near[o + z], 0, 255 * a); T[o + 3] = 255 * a } }
    for (const i of band) { const o = i * 4, a = T[o + 3] / 255; if (!a) continue; for (let z = 0; z < 4; z++) near[o + z] = T[o + z] + near[o + z] * (1 - a) }
    if (k) { const S = L.S, W = Math.ceil(w / S) + 1, has = new Uint8Array(W * (Math.ceil(h / S) + 1)); for (const [x, y] of L.cells) has[y / S * W + x / S] = 1; for (const i of band) if (T[i * 4 + 3]) { const x = i % w, y = (i / w) | 0; for (let b = -1; b < 2; b += 2) for (let a = -1; a < 2; a += 2) { const X = Math.floor((x + a) / S), Z = Math.floor((y + b) / S); if (X >= 0 && Z >= 0 && X * S < w && Z * S < h && !has[Z * W + X]) { has[Z * W + X] = 1; L.cells.push([X * S, Z * S]) } } } } }
  for (const L of r.layers) mend(r, L.k, L.T)
  // an arm that turns leaves the sleeve below its wrist: the same clean piece, but its lower end stops there and has a line
  for (const L of r.layers) if (L.T2) { const k = L.k, U = (L.T2 = Float32Array.from(L.T)), ink = r.F.line; for (let i = 0; i < N; i++) { if (!U[i * 4 + 3]) continue; if (own[i] === k + 10) { for (let z = 0; z < 4; z++) U[i * 4 + z] = 0; continue } if (own[i] === k && [1, -1, w, 2 * w].some(z => own[i + z] === k + 10)) for (let z = 0; z < 3; z++) U[i * 4 + z] = ink[z] * U[i * 4 + 3] / 255 } }
  // hidden hair has only hair colours: the blur of the drawing beside an arm or a hem left pink and grey spots there
  if (r.who === 'claude') { const L = r.layers.find(o => o.k === 1), T = L.T, C = new Float32Array(N * 3), has = new Uint8Array(N), hid = []
    for (let i = w * 300; i < N - w; i++) { const o = i * 4, a = T[o + 3]; if (a < 8) continue; const R = T[o] * 255 / a, G = T[o + 1] * 255 / a, B = T[o + 2] * 255 / a; if (own[i] !== 1 && B > G * 0.78 && R * 0.3 + G * 0.59 + B * 0.11 > 46) { hid.push(i); continue } if (R - G > 58 && B < G * 0.78) { C[i * 3] = R; C[i * 3 + 1] = G; C[i * 3 + 2] = B; has[i] = 1 } }
    seep(w, hid, C, has, 40); for (const i of hid) { const a = T[i * 4 + 3] / 255; if (has[i]) for (let z = 0; z < 3; z++) T[i * 4 + z] = C[i * 3 + z] * a } if (typeof process !== 'undefined' && process.env?.SAY) console.log('tinted', hid.length) }
  r.cloth = r.fix = r.under = r.tuck = null; if (r.s.cut) r.s.cut.cloth = r.s.cut.fix = null
  return { moved, band: band.length }
}
