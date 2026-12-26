// A girl is cut out of her picture once, in the painter's thread, and comes to the stage ready to wear: the stage itself only hands her sheets to the card.
/** what her arms were made of, kept with her picture (sleeve.js, under.js) */
const KEPT = ['bk', 'capes', 'frill', 'tops', 'loose', 'bodice']
/** In the painter's thread: everything about her that took long. r = just made, nothing on a card. */
const wearable = r => {
  const s = r.s, st = r.st, head = r.layers.at(-1), T = head.T, w = s.w; let x0 = w, y0 = s.h, x1 = 0, y1 = 0
  for (let y = 0, i = 0; y < s.h; y++) for (let x = 0; x < w; x++, i += 4) if (T[i] || T[i + 1] || T[i + 2] || T[i + 3]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1 }
  const W = x1 - x0, fine = new Float32Array(W * (y1 - y0) * 4); for (let y = y0; y < y1; y++) fine.set(T.subarray((y * w + x0) * 4, (y * w + x1) * 4), (y - y0) * W * 4)
  /* her sheets, as the card wants them */ const mine = st.picture; st.picture = (U, W, H) => ({ U, W, H }); for (const o of r.L2) if (o.k === 6) r.sheet(o, () => T, 'head'); else r.sheet(o, 'T', o.k); for (const _ of limbs(r)); st.picture = mine
  const sheets = {}; for (const k in r.tx) if (r.tx[k]?.U instanceof Uint8Array) sheets[k] = r.tx[k]; r.tx = {}; st.tex?.clear(); st.live?.clear()
  const kept = {}; for (const k of KEPT) { const v = s[k]; if (!v) continue; if (ArrayBuffer.isView(v)) { lazily(s, k); kept[k] = PACKED.get(s)[k] } else kept[k] = [v].flat().map(q => { lazily(q, 'T'); return { box: q.box, T: PACKED.get(q).T } }) }
  const U = bytes(T), layers = r.layers.map(l => { const Z = PACKED.get(l) ?? {}; return { k: l.k, S: l.S, cells: l.cells, two: l.two, T: l === head ? [PACK(U), U.length] : Z.T, T2: Z.T2 ?? null } })
  return { w, h: s.h, d: s.d, own: r.own, free: s.wingFree, seamed: s.seamed, layers, prep: r.L2.map(({ L, vao, pb, ...o }) => o), kept, head: [x0, y0, x1, y1, fine], sheets }
}
/** Her picture as `new Live` takes it, with all of that in it. raw: whoever draws her faces needs her head as finely as it was cut. */
const dress = (who, K, raw = false) => {
  const put = (o, k, z) => { if (z) stow(o, k, ...z); else o[k] = null; return o }, layers = K.layers.map(l => put(put({ k: l.k, S: l.S, cells: l.cells, two: l.two }, 'T', l.T), 'T2', l.T2)), s = { w: K.w, h: K.h, d: K.d, whole: K, back: layers[0], wingFree: K.free, seamed: K.seamed, joined: true }
  if (raw) { const [x0, y0, x1, y1, fine] = K.head, W = x1 - x0, T = new Float32Array(K.w * K.h * 4); for (let y = y0; y < y1; y++) T.set(fine.subarray((y - y0) * W * 4, (y - y0 + 1) * W * 4), (y * K.w + x0) * 4); Object.defineProperty(layers.at(-1), 'T', { value: T, writable: true, configurable: true, enumerable: true }) }
  for (const k in K.kept) { const v = K.kept[k]; if (v[0] instanceof Uint8Array) stow(s, k, ...v); else { const q = v.map(e => put({ box: e.box }, 'T', e.T)); s[k] = k === 'bk' ? q[0] : q } }
  s.cut = { F: FACE[who], own: K.own, layers: layers.slice(1), faces: {} }; return s
}
/** Where `new Live` would cut, she only gets dressed. */
const dressed = r => { const K = r.s.whole; r.layers = [r.s.back, ...r.layers]; r.chains(); r.L2 = K.prep.map((o, i) => { o = { ...o, L: r.layers[i] }; r.wire(o); return o }) }
/** The sheets she comes with go on the card a few at a time, before anything else is made for her arms. */
const sheetsOn = function* (r) { const S = r.s.whole?.sheets; if (!S) return; let t = performance.now(); for (const o of r.L2) for (const k of Object.keys(S)) if (k === String(o.k) || (o.k === 6 && k === 'head')) { r.sheet(o, null, k); if (performance.now() - t > 5) { yield; t = performance.now() } } }
/** Everything her arms need, after her own sheets (sleeve.js). */
{ const arms = limbs; limbs = function* (r) { yield* sheetsOn(r); yield* arms(r) } }
