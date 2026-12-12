// Medidor de sonoridad (ITU-R BS.1770 / EBU R128): momentánea 400 ms, corto plazo 3 s, integrada con compuertas, y pico verdadero 4×.
class Biquad { constructor(b0, b1, b2, a1, a2) { Object.assign(this, { b0, b1, b2, a1, a2, x1: 0, x2: 0, y1: 0, y2: 0 }); }
  tick(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; } }
function kWeight(fs) {
  // Coeficientes BS.1770 recalculados para la frecuencia de muestreo (Mansbridge).
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan(Math.PI * f0 / fs), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const pre = new Biquad((Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / fs); a0 = 1 + K / Q + K * K;
  const rlb = new Biquad(1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  return [pre, rlb];
}
const TAPS = (() => { const t = []; for (let p = 0; p < 4; p++) { const ph = []; for (let k = -6; k < 6; k++) { const x = k + p / 4; const s = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x); const w = 0.5 + 0.5 * Math.cos(Math.PI * x / 6); ph.push(s * w); } t.push(ph); } return t; })();
class LoudnessMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.f = [kWeight(sampleRate), kWeight(sampleRate)];
    this.block = Math.round(sampleRate * 0.1); this.acc = 0; this.n = 0; this.blocks = []; this.hist = [[], []]; this.tp = 0; this.peak = 0; this.gated = [];
    this.port.onmessage = e => { if (e.data === 'reset') { this.blocks = []; this.gated = []; this.tp = 0; this.peak = 0; this.st = []; this.lra = NaN; this.maxM = -Infinity; this.maxS = -Infinity; this.k = 0; } };
    this.st = []; this.lra = NaN; this.maxM = -Infinity; this.maxS = -Infinity; this.k = 0;
  }
  process(inputs) {
    const ch = inputs[0]; if (!ch || !ch[0]) return true;
    const n = ch[0].length;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let c = 0; c < Math.min(2, ch.length); c++) {
        const x = ch[c][i], f = this.f[c]; const y = f[1].tick(f[0].tick(x)); s += y * y;
        const h = this.hist[c]; h.push(x); if (h.length > 12) h.shift();
        const a = Math.abs(x); if (a > this.peak) this.peak = a;
        if (h.length === 12) for (let p = 1; p < 4; p++) { let v = 0; const t = TAPS[p]; for (let k = 0; k < 12; k++) v += h[k] * t[k]; v = Math.abs(v); if (v > this.tp) this.tp = v; }
      }
      if (ch.length === 1) s *= 2;
      this.acc += s; this.n++;
      if (this.n >= this.block) { this.blocks.push(this.acc / this.n); this.acc = 0; this.n = 0; if (this.blocks.length > 30) this.blocks.shift(); this.emit(); }
    }
    return true;
  }
  emit() {
    const L = p => p > 0 ? -0.691 + 10 * Math.log10(p) : -Infinity;
    const m4 = this.blocks.slice(-4), m = L(m4.reduce((a, b) => a + b, 0) / Math.max(1, m4.length));
    const s = L(this.blocks.reduce((a, b) => a + b, 0) / Math.max(1, this.blocks.length));
    if (m4.length === 4) { const z = m4.reduce((a, b) => a + b, 0) / 4; if (L(z) > -70) this.gated.push(z); }
    let I = -Infinity;
    if (this.gated.length) { const abs = this.gated.reduce((a, b) => a + b, 0) / this.gated.length; const rel = L(abs) - 10; const g = this.gated.filter(z => L(z) > rel); if (g.length) I = L(g.reduce((a, b) => a + b, 0) / g.length); }
    // Rango de sonoridad (EBU Tech 3342): corto plazo cada 100 ms, compuerta absoluta −70 y relativa −20 LU, P95 − P10.
    if (this.blocks.length === 30) { const z = this.blocks.reduce((a, b) => a + b, 0) / 30; if (L(z) > -70) this.st.push(z); }
    if (m > this.maxM) this.maxM = m; if (this.blocks.length === 30 && s > this.maxS) this.maxS = s;
    if (++this.k % 10 === 0 && this.st.length > 10) { const abs = this.st.reduce((a, b) => a + b, 0) / this.st.length, rel = L(abs) - 20, v = this.st.filter(z => L(z) > rel).map(L).sort((a, b) => a - b); if (v.length > 2) this.lra = v[Math.round((v.length - 1) * .95)] - v[Math.round((v.length - 1) * .10)]; }
    this.port.postMessage({ lra: this.lra, maxM: this.maxM, maxS: this.maxS, m, s, I, tp: this.tp > 0 ? 20 * Math.log10(this.tp) : -Infinity, peak: this.peak > 0 ? 20 * Math.log10(this.peak) : -Infinity });
    this.peak *= 0.6;
  }
}
registerProcessor('guitair-loudness', LoudnessMeter);
