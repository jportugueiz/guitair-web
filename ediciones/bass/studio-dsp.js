// Procesadores del motor BENZAI AUDIO (WebAssembly) para el estudio: tira de canal con sidechain, limitador de
// pico verdadero y unidad de efectos (reverb FDN / delay / chorus). Mismo código en vivo y en la exportación.
const STUB = { wasi_snapshot_preview1: { fd_close: () => 0, fd_seek: () => 0, fd_write: () => 0, proc_exit: () => 0 } };
class BzBase extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const inst = new WebAssembly.Instance(o.processorOptions.module, STUB); this.e = inst.exports; this.e._initialize?.();
    this.views();
    // Al matar el nodo se suelta la instancia WASM en el acto: un nodo desconectado puede no volver a llamar a process()
    // y su memoria quedaba retenida (cada reconstrucción del grafo sumaba instancias hasta que el render sin conexión salía mudo).
    this.port.onmessage = e => { if (e.data?.kill) { this.dead = true; this.e = this.io = this.par = this.buf = null; this.port.onmessage = null; this.port.close(); } else if (!this.dead) this.msg(e.data); };
  }
  views() { const b = this.e.memory.buffer; this.buf = b; this.io = [0, 1, 2, 3].map(k => new Float32Array(b, this.e.bz_io(k), 128)); this.par = new Float64Array(b, this.e.bz_par(), 64); }
  check() { if (this.buf !== this.e.memory.buffer) this.views(); }
  msg() { }
}
// Tira de canal. Entrada 0: audio; entrada 1: llave de cadena lateral. Parámetros automatizables (k-rate):
// ganancias de las 4 bandas, umbral del compresor y ganancia de entrada.
const AUTO = ['lowG', 'lmidG', 'hmidG', 'highG', 'thr', 'trim'];
const SLOT = { lowG: 7, lmidG: 9, hmidG: 12, highG: 15, thr: 17, trim: 28 };
class BzStrip extends BzBase {
  static get parameterDescriptors() { return AUTO.map(name => ({ name, defaultValue: 0, minValue: -80, maxValue: 40, automationRate: 'k-rate' })); }
  constructor(o) { super(o); this.e.bz_strip_init(sampleRate); this.views(); this.p = (o.processorOptions.params || []).slice(); this.dirty = true; this.imm = true; this.gr = 1; this.n = 0; this.last = {}; }
  msg(d) { if (d.params) { this.p = d.params.slice(); this.dirty = true; } }
  process(inputs, outputs, P) {
    if (this.dead) return false;
    const out = outputs[0], a = inputs[0], k = inputs[1], n = out[0].length;
    for (const name of AUTO) { const v = P[name][0]; if (this.last[name] !== v) { this.last[name] = v; this.dirty = true; } }
    this.check();
    if (this.dirty) { const p = this.par; p.fill(0); this.p.forEach((v, i) => p[i] = +v || 0); for (const name of AUTO) if (this.p.length) p[SLOT[name]] = this.last[name]; p[29] = this.imm ? 1 : 0; this.e.bz_strip_set(); this.imm = false; this.dirty = false; this.check(); }
    const io = this.io, L = a[0], R = a[1] || a[0];
    if (L) { io[0].set(L); io[1].set(R); } else { io[0].fill(0); io[1].fill(0); }
    if (k && k[0]) { io[2].set(k[0]); io[3].set(k[1] || k[0]); } else { io[2].fill(0); io[3].fill(0); }
    const g = this.e.bz_strip_process(n); if (g < this.gr) this.gr = g;
    out[0].set(io[0].subarray(0, n)); if (out[1]) out[1].set(io[1].subarray(0, n));
    if (++this.n >= 12) { this.port.postMessage({ gr: 20 * Math.log10(Math.max(1e-6, this.gr)) }); this.n = 0; this.gr = 1; }
    return true;
  }
}
class BzLimiter extends BzBase {
  constructor(o) {
    super(o); this.lat = this.e.bz_lim_init(sampleRate); this.views();
    // Encendido y techo iniciales por processorOptions: en un render sin conexión el primer bloque puede procesarse antes de
    // que llegue el mensaje del puerto, y el máster salía con el techo por defecto (−1 dBTP) aunque el destino pidiera −0,3.
    const po = o.processorOptions || {}; this.on = po.on === false ? 0 : 1; this.ceil = Number.isFinite(po.ceil) ? po.ceil : -1; this.gr = 1; this.n = 0; this.port.postMessage({ latency: this.lat }); }
  msg(d) { if ('on' in d) this.on = d.on ? 1 : 0; if ('ceil' in d) this.ceil = d.ceil; }
  process(inputs, outputs) {
    if (this.dead) return false;
    const out = outputs[0], a = inputs[0], n = out[0].length; this.check();
    const io = this.io; if (a[0]) { io[0].set(a[0]); io[1].set(a[1] || a[0]); } else { io[0].fill(0); io[1].fill(0); }
    this.par[0] = this.on; this.par[1] = this.ceil; const g = this.e.bz_lim_process(n); if (g < this.gr) this.gr = g;
    out[0].set(io[0].subarray(0, n)); if (out[1]) out[1].set(io[1].subarray(0, n));
    if (++this.n >= 12) { this.port.postMessage({ gr: 20 * Math.log10(Math.max(1e-6, this.gr)) }); this.n = 0; this.gr = 1; }
    return true;
  }
}
class BzFx extends BzBase {
  constructor(o) { super(o); this.e.bz_fx_init(sampleRate); this.views(); this.p = o.processorOptions.params || [1, 2, .6, .3, 10, 380, .3, 5000, .8, .5, 1, 1]; this.set(true); }
  set(imm) { this.check(); this.par.fill(0); this.p.forEach((v, i) => this.par[i] = +v || 0); this.par[12] = imm ? 1 : 0; this.e.bz_fx_set(); this.check(); }
  msg(d) { if (d.params) { this.p = d.params; this.set(false); } }
  process(inputs, outputs) {
    if (this.dead) return false;
    const out = outputs[0], a = inputs[0], n = out[0].length; this.check();
    const io = this.io; if (a[0]) { io[0].set(a[0]); io[1].set(a[1] || a[0]); } else { io[0].fill(0); io[1].fill(0); }
    this.e.bz_fx_process(n); this.check();
    out[0].set(this.io[0].subarray(0, n)); if (out[1]) out[1].set(this.io[1].subarray(0, n));
    return true;
  }
}
registerProcessor('benzai-strip', BzStrip);
registerProcessor('benzai-limiter', BzLimiter);
registerProcessor('benzai-fx', BzFx);
