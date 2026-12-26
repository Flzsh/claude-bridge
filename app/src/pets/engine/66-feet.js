// Feet: they stand where they were put. When she leans or sways they stay; when she has gone too far for them, one after the other they take a step.
const LEG = { claude: 13, gemini: 13 }, TOSOLE = { claude: 8, gemini: 11 } // TOSOLE: from her shoes down to the edge of the roof
Pet.prototype.plant = function (dt, raw, P) {
  if (this.who === 'gpt' || !this.r.F.ground) return
  const S = (this.ft ??= [0, 1].map(() => ({ x: null, u: 1, a: 0, b: 0, e: 0, l: 0 }))), bob = (raw.base ?? 0) - P.y /* base: how far below its place the roof is that she stands on */, off = P.float > 0.5 || this.held || this.air || (this.cur.life && this.cur.n !== 'naps' && !raw.stand) || Math.abs(P.rot) > 0.5
  // k: how much of her stands. A small bob is her knees and toes, a real hop takes the feet along
  const k = off ? 0 : (1 - sm(9, 22, bob)) * (1 - sm(0.12, 0.4, P.sit)) * (bob < -6 ? 0 : 1), hip = this.hip ?? 0, at = this.X + P.x - hip, v = (at - (this.fa ?? at)) / Math.max(dt, 1e-3), far = LEG[this.who]; this.fa = at
  const run = P.run ?? (P.run = [[0, 0], [0, 0]]), own = Math.abs(run[0][0]) + Math.abs(run[0][1]) + Math.abs(run[1][0]) + Math.abs(run[1][1]) > 2.5 // an act that moves the feet itself keeps them
  this.fk = (this.fk ?? 0) + ((own ? 0 : k) - (this.fk ?? 0)) * (1 - Math.exp(-dt * (k > (this.fk ?? 0) ? 1.6 : 0.9)))
  for (const [i, s] of S.entries()) {
    if (s.x === null || this.fk < 0.06) { s.x = at; s.u = 1 }
    if (s.u < 1) { s.u = Math.min(1, s.u + dt / 5.2); const q = s.u * s.u * (3 - 2 * s.u); s.b += v * dt * (1 - s.u) * 0.6; s.x = mix(s.a, s.b, q); s.l = 13 * Math.sin(PI * s.u) } else s.l = 0
    s.e = s.x - at
  }
  // standing still for a moment, she puts her feet back under her
  this.fq = Math.abs(v) < 0.5 ? (this.fq ?? 0) + dt : 0; const calm = this.fq > 7, reach = calm ? 3.5 : far
  // the foot that is left behind goes first; the other one waits until it is nearly down
  const want = [0, 1].filter(i => S[i].u >= 1 && Math.abs(S[i].e) > (S[1 - i].u < 1 ? reach * 1.5 : reach)).sort((a, b) => Math.abs(S[b].e) - Math.abs(S[a].e) || (v > 0 ? b - a : a - b)); if (want.length && this.fk > 0.5) { const i = want[0], s = S[i]; if (S[1 - i].u >= 0.55) { s.u = 0; s.a = s.x; s.b = at + clamp(v * 3.2, -far * 0.9, far * 0.9) } }
  // no foot is ever pulled further than her leg can go
  for (const [i, s] of S.entries()) { const lim = far * 1.6; if (Math.abs(s.e) > lim) { s.x = at + Math.sign(s.e) * lim; s.e = s.x - at } const w = this.fk, side = i ? 1 : -1; run[i] = [run[i][0] + (s.e - hip) * w, run[i][1] - (this.toes?.[i] ?? 0) * w + (bob - s.l - Math.sin(P.rot) * side * 34) * w + TOSOLE[this.who] * this.up * (1 - P.sit)] }
  P.y += TOSOLE[this.who] * this.up * P.sit
}
/** her legs bend from the hem down, not only at the shoe; the third number: how far out the bows of her shoes reach, which go with them */
const LEGS = { gemini: [568, 624, 92] }
