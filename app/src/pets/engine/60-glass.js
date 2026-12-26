// ---------------------------------------------------------------- One order for everybody
/** Beside somebody one canvas is not enough: her wall would cover a friend, and a friend's hair would cut off the page in her hands. So her picture comes apart while it is painted: what is behind her, herself, what she works with. A page lays every back under everybody and every front over everybody. The canvas her stage draws on holds the last part; `top` says which one that is: 1 herself (and what was before, if all is on one), 2 what is in front of her. */
class Glasses {
  constructor(rig) { this.r = rig; this.cv = rig.st.cv; this.two = [null, null]; this.g = [null, null]; this.used = [false, false]; this.last = [0, 0]; this.top = 1 }
  /** Apart from the next picture on, or all of it on one again. */
  split(on) { this.r.apart = on ? this : null; const now = performance.now(); for (const i of [0, 1]) { const c = this.two[i]; if (this.used[i]) this.last[i] = now; else if (c && c.width > 1 && now - this.last[i] > 2500) c.width = c.height = 1 /* a glass nobody needs takes no room */ } this.used[0] = this.used[1] = false; this.top = 1 }
  /** What has been painted so far goes on a glass of its own; nothing painted, nothing to lay down. */
  take(i, any) { this.top = i + 1; if (!(this.used[i] = any)) return; const q = this.cv, one = this.r.st.one, c = (this.two[i] ??= document.createElement('canvas')), g = (this.g[i] ??= c.getContext('2d')); this.show(!one); if (c.width !== q.width || c.height !== q.height) { c.width = q.width; c.height = q.height } if (one) return one.hand(g, q.width, q.height); g.globalCompositeOperation = 'copy'; g.drawImage(q, 0, 0) }
  /** What was painted last, on her own canvas. */
  show(hand = true) { const r = this.r, st = r.st, b = r.box ?? FIELD; st.on(null); st.pass('screen', (g, u) => { g.uniform1i(u.T, st.bind(0, r.main.t)); g.uniform2f(u.W, b.w, b.h) }, { V: [2, 2, -1, -1], over: false }); if (hand) st.one?.hand(st.g2, st.cv.width, st.cv.height) }
}
