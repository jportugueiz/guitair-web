// Puente del estudio con el DSP de BENZAI AUDIO (benzai-dsp.wasm + studio-dsp.js) y utilidades de su consola:
// ley de fader y curva exacta de la EQ (portadas de ui/src/console/faderlaw.ts y eqcurve.ts, commit ea3e0d5).
const here = p => new URL(p, import.meta.url).href;
let modP = null;
export function benzaiModule() { return modP ??= fetch(here('./benzai-dsp.wasm?v=studio-pro-7')).then(r => { if (!r.ok) throw new Error('Falta benzai-dsp.wasm'); return r.arrayBuffer(); }).then(b => WebAssembly.compile(b)); }
const loaded = new WeakMap();
export async function loadBenzai(ctx) {
  if (!loaded.has(ctx)) loaded.set(ctx, Promise.all([benzaiModule(), ctx.audioWorklet.addModule(here('./studio-dsp.js?v=ain-50'))]).then(([m]) => (ctx.__bz = m)));
  return loaded.get(ctx);
}
export const benzaiReady = ctx => !!ctx.__bz;

// ---- modelo → parámetros del motor ----
export function eqDefaults(eq = {}) {
  return { on: false, hp: 20, hpOn: undefined, hpSlope: 0, lpOn: false, lp: 18000, low: 0, lowf: 110, mid: 0, midf: 1000, midq: 1, hmid: 0, hmidf: 3500, hmidq: 1, high: 0, highf: 7000, ...eq };
}
export function compDefaults(c = {}) { return { on: false, thr: -18, ratio: 3, att: 10, rel: 150, makeup: 0, knee: 6, rms: false, auto: false, scHpf: 0, sc: '', ...c }; }
export function stripParams(eqIn, compIn, trimDb = 0, ext = false) {
  const e = eqDefaults(eqIn), c = compDefaults(compIn), hpOn = e.on && (e.hpOn ?? e.hp > 20.5);
  return [hpOn ? 1 : 0, e.hp, e.hpSlope, e.on && e.lpOn ? 1 : 0, e.lp, e.on ? 1 : 0, e.lowf, e.low, e.midf, e.mid, e.midq, e.hmidf, e.hmid, e.hmidq, e.highf, e.high,
    c.on ? 1 : 0, c.thr, c.ratio, c.att, c.rel, c.knee, c.makeup, c.rms ? 1 : 0, c.auto ? 1 : 0, c.scHpf > 0 ? 1 : 0, c.scHpf || 80, ext ? 1 : 0, trimDb, 0];
}
export function createStrip(ctx, eq, comp, trim = 0, ext = false) {
  const n = new AudioWorkletNode(ctx, 'benzai-strip', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { module: ctx.__bz, params: stripParams(eq, comp, trim, ext) } });
  n.gr = 0; n.port.onmessage = e => { if ('gr' in e.data) n.gr = e.data.gr; };
  n.setStrip = (eq2, comp2, trim2 = 0, ext2 = false, when) => {
    const e = eqDefaults(eq2), c = compDefaults(comp2), on = e.on, k = when ?? ctx.currentTime, P = n.parameters;
    const set = (name, v) => { const p = P.get(name); if (!p.__auto) { if (when != null || !k) p.setValueAtTime(v, k); else p.setTargetAtTime(v, k, .008); } };
    set('lowG', on ? e.low : 0); set('lmidG', on ? e.mid : 0); set('hmidG', on ? e.hmid : 0); set('highG', on ? e.high : 0); set('thr', c.thr); set('trim', trim2);
    n.port.postMessage({ params: stripParams(eq2, comp2, trim2, ext2) });
  };
  n.setStrip(eq, comp, trim, ext, 0); n.kill = () => { try { n.disconnect(); } catch { } n.port.postMessage({ kill: 1 }); };
  return n;
}
export function createLimiter(ctx, on = true, ceil = -1) {
  const n = new AudioWorkletNode(ctx, 'benzai-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { module: ctx.__bz, on, ceil } });
  n.gr = 0; n.latency = Math.round(ctx.sampleRate * .0015) + 31; n.port.onmessage = e => { if ('gr' in e.data) n.gr = e.data.gr; if ('latency' in e.data) n.latency = e.data.latency; };
  n.set = (on, ceil) => n.port.postMessage({ on, ceil }); n.kill = () => { try { n.disconnect(); } catch { } n.port.postMessage({ kill: 1 }); }; return n;
}
// Unidad de efectos: tipo 1 hall, 2 plate, 3 room, 4 delay, 5 ping-pong, 6 chorus.
export function fxParams(o) { return [o.type ?? 1, o.rt60 ?? 2.2, o.size ?? .6, o.damp ?? .35, o.pre ?? 12, o.time ?? 380, o.fb ?? .35, o.tone ?? 5000, o.rate ?? .8, o.depth ?? .5, 1, o.width ?? 1]; }
export function createFx(ctx, o) {
  const n = new AudioWorkletNode(ctx, 'benzai-fx', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { module: ctx.__bz, params: fxParams(o) } });
  n.set = o2 => n.port.postMessage({ params: fxParams(o2) }); n.kill = () => { try { n.disconnect(); } catch { } n.port.postMessage({ kill: 1 }); }; return n;
}

// ---- ley de fader de la consola BENZAI: +10 arriba, 0 dB al 76 % del recorrido, −∞ abajo ----
export const OFF_DB = -144;
const LAW = [[OFF_DB, 0], [-80, .025], [-60, .06], [-40, .17], [-30, .27], [-20, .39], [-10, .56], [-5, .66], [0, .76], [5, .88], [10, 1]];
export function dbToPos(db) { if (!Number.isFinite(db) || db <= OFF_DB) return 0; if (db >= 10) return 1; for (let i = 1; i < LAW.length; i++) { const [d1, p1] = LAW[i], [d0, p0] = LAW[i - 1]; if (db <= d1) return p0 + (db - d0) / (d1 - d0) * (p1 - p0); } return 1; }
export function posToDb(pos) { if (!(pos > .01)) return OFF_DB; if (pos >= 1) return 10; for (let i = 1; i < LAW.length; i++) { const [d1, p1] = LAW[i], [d0, p0] = LAW[i - 1]; if (pos <= p1) return Math.round((d0 + (pos - p0) / (p1 - p0) * (d1 - d0)) * 10) / 10; } return 10; }
export function formatDb(db) { if (!Number.isFinite(db) || db <= OFF_DB) return '−∞'; const r = Math.round(db * 10) / 10; return ((r > 0 ? '+' : '') + r.toFixed(1)).replace('.', ',').replace('-', '−'); }
export const dbGain = db => db <= OFF_DB ? 0 : Math.pow(10, db / 20);

// ---- curva exacta de la tira (SVF TPT, mismas fórmulas que el motor) ----
const BQ = Math.SQRT1_2;
const warp = (fc, fs) => Math.tan(Math.PI * Math.max(1, Math.min(fc, .45 * fs)) / fs);
const ident = (fc, fs) => ({ g: warp(fc, fs), k: 1 / BQ, m0: 1, m1: 0, m2: 0 });
const hpf = (fc, fs, q = BQ) => ({ g: warp(fc, fs), k: 1 / q, m0: 1, m1: -1 / q, m2: -1 });
const hpf1 = (fc, fs) => ({ g: warp(fc, fs), k: 2, m0: 1, m1: -1, m2: -1, first: true });
const lpf = (fc, fs) => ({ g: warp(fc, fs), k: 1 / BQ, m0: 0, m1: 0, m2: 1 });
const bell = (fc, fs, q, db) => { const a = Math.pow(10, db / 40), k = 1 / (q * a); return { g: warp(fc, fs), k, m0: 1, m1: k * (a * a - 1), m2: 0 }; };
const lshelf = (fc, fs, db) => { const a = Math.pow(10, db / 40), k = 1 / BQ; return { g: warp(fc, fs) / Math.sqrt(a), k, m0: 1, m1: k * (a - 1), m2: a * a - 1 }; };
const hshelf = (fc, fs, db) => { const a = Math.pow(10, db / 40), k = 1 / BQ; return { g: warp(fc, fs) * Math.sqrt(a), k, m0: a * a, m1: k * (1 - a) * a, m2: 1 - a * a }; };
function mag(c, f, fs) {
  const w = Math.tan(Math.PI * Math.min(f, .4999 * fs) / fs) / c.g;
  if (c.first) return w / Math.hypot(1, w);
  const dr = 1 - w * w, di = c.k * w, dd = dr * dr + di * di, bpR = w * di / dd, bpI = w * dr / dd, lpR = dr / dd, lpI = -di / dd;
  return Math.hypot(c.m0 + c.m1 * bpR + c.m2 * lpR, c.m1 * bpI + c.m2 * lpI);
}
export function eqResponseDb(eqIn, f, fs) {
  const e = eqDefaults(eqIn), on = e.on, hpOn = on && (e.hpOn ?? e.hp > 20.5);
  const st = [on && e.lpOn ? lpf(e.lp, fs) : ident(e.lp, fs), lshelf(e.lowf, fs, on ? e.low : 0), bell(e.midf, fs, e.midq, on ? e.mid : 0), bell(e.hmidf, fs, e.hmidq, on ? e.hmid : 0), hshelf(e.highf, fs, on ? e.high : 0)];
  if (hpOn) { if (e.hpSlope === 1) st.push(hpf(e.hp, fs, 1), hpf1(e.hp, fs)); else if (e.hpSlope === 2) st.push(hpf(e.hp, fs, .54119610014619698), hpf(e.hp, fs, 1.3065629648763766)); else st.push(hpf(e.hp, fs)); }
  let m = 1; for (const c of st) m *= mag(c, f, fs); return 20 * Math.log10(Math.max(m, 1e-12));
}
export function compCurveDb(inDb, thr, ratio, knee, makeup) { const over = inDb - thr, slope = 1 / ratio - 1; let gc = 0; if (2 * over >= knee) gc = slope * over; else if (2 * over > -knee) gc = slope * (over + knee / 2) ** 2 / (2 * knee); return inDb + gc + makeup; }
