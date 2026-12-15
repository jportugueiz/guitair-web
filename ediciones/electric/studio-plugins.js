// Plugins del estudio: inserciones por pista (hasta 8), en el orden de la lista.
// Tres familias:
//  1) GuitAIr: el motor real de la pedalera (WebAssembly) como plugin — amplificadores o la pedalera completa.
//  2) Efectos de estudio incluidos (Web Audio nativo).
//  3) Plugins externos Web Audio Modules 2.0 (WAM): se cargan por URL o desde la biblioteca comunitaria.
// Cada plugin se crea igual en vivo y en la exportación (OfflineAudioContext), así la mezcla exportada suena igual.
import { initializeWamHost } from './wam/index.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const db2g = d => Math.pow(10, d / 20);
const here = p => new URL(p, import.meta.url).href;
const P = (k, label, min, max, def, step = .01, unit = '', choices) => ({ k, label, min, max, def, step, unit, choices });

// ---------- motor GuitAIr ----------
let wasmModule = null, specsPromise = null;
async function guitairSpecs() {
  specsPromise ??= fetch(here('./parameters.json'), { cache: 'no-store' }).then(r => r.json()).then(j => j.specs || j).catch(() => ({}));
  return specsPromise;
}
async function guitairDsp(ctx, params) {
  wasmModule ??= fetch(here('./pedal-dsp-208v.wasm')).then(r => r.arrayBuffer()).then(b => WebAssembly.compile(b));
  if (!ctx.__guitairWorklet) ctx.__guitairWorklet = ctx.audioWorklet.addModule(here('./worklet-202-or1.js'));
  const [module] = await Promise.all([wasmModule, ctx.__guitairWorklet]);
  const node = new AudioWorkletNode(ctx, 'pedalera-dsp', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 1, channelCountMode: 'explicit', processorOptions: { module, channel: 0, params, loopSeconds: 1 } });
  await new Promise((ok, bad) => { const t = setTimeout(() => bad(new Error('El motor GuitAIr no respondió.')), 20000); node.port.onmessage = e => { if (e.data?.type === 'ready') { clearTimeout(t); ok(); } }; node.onprocessorerror = () => { clearTimeout(t); bad(new Error('Falló el motor GuitAIr.')); }; });
  node.port.onmessage = null; return node;
}
async function baseParams() {
  const specs = await guitairSpecs(), out = {};
  for (const [k, s] of Object.entries(specs)) { const v = s.default; out[k] = typeof v === 'boolean' ? v : Number(v); if (k.endsWith('_enabled')) out[k] = false; }
  return Object.assign(out, { bypass: false, input_gain_db: 0, output_gain_db: 0, metro_enabled: false, tuner_enabled: false, tuner_mute: false, master_eq31_enabled: false });
}
export async function currentPedalboard() {
  try { const s = window.opener?.guitairDesktop?.store?.params; if (s) return JSON.parse(JSON.stringify(s)); } catch { }
  try { const r = await fetch('/desktop/bootstrap', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); return j.document?.current?.params || j.document?.params || null; } } catch { }
  return null;
}
export async function ampChoices() {
  const s = (await guitairSpecs()).amp_type;
  return s?.choices ? s.choices.map((n, i) => [s.choice_ids?.[i] ?? i, n]).filter(([id]) => id !== 0) : [[4, 'Benzai 1959 Super Lead']];
}

// ---------- ayudas ----------
function wetDry(ctx) { const n = { input: ctx.createGain(), output: ctx.createGain(), wet: ctx.createGain(), dry: ctx.createGain() }; n.input.connect(n.dry).connect(n.output); n.wet.connect(n.output); return n; }
// El primer valor es exacto desde la primera muestra, los cambios tienen
// una rampa corta para no crear escalones ni reiniciar el grafo.
const targets = new WeakMap();
function smooth(ctx, param, value) {
  if (targets.get(param) === value) return;
  if (!targets.has(param) || !ctx.currentTime) param.value = value;
  else param.setTargetAtTime(value, ctx.currentTime, .008);
  targets.set(param, value);
}
function mix(n, m) { smooth(n.input.context, n.wet.gain, m); smooth(n.input.context, n.dry.gain, 1 - m); }
function noiseImpulse(ctx, sec, damp = .5) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * sec)), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let s = 1234 + c * 777, lp = 0; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; const x = (s / 2147483647) * 2 - 1; lp += (1 - damp * .9) * (x - lp); d[i] = lp * Math.pow(1 - i / len, 2.2) * .5; } }
  return b;
}
function curve(kind, drive) {
  const n = 4096, c = new Float32Array(n), k = drive;
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = kind === 'tape' ? Math.tanh(x * k) / Math.tanh(k) : kind === 'fuzz' ? Math.sign(x) * (1 - Math.exp(-Math.abs(x) * k * 2)) / (1 - Math.exp(-k * 2)) : (Math.atan(x * k) / Math.atan(k)); }
  return c;
}
const lfo = (ctx, hz, depth, target) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(target); o.start(); return { o, g }; };

// ---------- catálogo ----------
export const CATALOG = {
  'guitair-amp': {
    name: 'GuitAIr · Amplificador', cat: 'GuitAIr', desc: 'Los amplificadores reales de la pedalera (motor WebAssembly). Ideal para re-amplificar una pista DI.',
    params: [P('amp_type', 'Modelo', 0, 29, 4, 1, '', 'amps'), P('amp_gain', 'Ganancia', 1, 12, 4, .1), P('amp_tone', 'Tono', 0, 1, .5), P('amp_level_db', 'Nivel', -24, 12, -6, .5, ' dB'), P('cab_enabled', 'Gabinete', 0, 1, 1, 1, '', 'bool')],
    async create(ctx, p) {
      const base = await baseParams(), apply = q => Object.assign(base, { amp_enabled: true, amp_type: q.amp_type, amp_gain: q.amp_gain, amp_tone: q.amp_tone, amp_level_db: q.amp_level_db, cab_enabled: !!q.cab_enabled });
      const node = await guitairDsp(ctx, apply(p));
      return { input: node, output: node, set: q => node.port.postMessage({ type: 'params', params: apply(q) }), dispose() { try { node.port.postMessage({ type: 'stop' }); node.disconnect(); } catch { } } };
    }
  },
  'guitair-pedal': {
    name: 'GuitAIr · Pedalera completa', cat: 'GuitAIr', desc: 'Toda la cadena de la pedalera (pedales, ampli, gabinete, espacio) con el sonido que tenías al insertarlo.',
    params: [P('mix', 'Mezcla', 0, 1, 1), P('out', 'Salida', -24, 12, 0, .5, ' dB')],
    async create(ctx, p, state) {
      const params = Object.assign(await baseParams(), state.snapshot || {}, { bypass: false, metro_enabled: false, tuner_enabled: false, tuner_mute: false });
      const node = await guitairDsp(ctx, params), n = wetDry(ctx), out = ctx.createGain();
      n.input.connect(node).connect(n.wet); n.output.connect(out);
      const set = q => { mix(n, q.mix); smooth(ctx, out.gain, db2g(q.out)); }; set(p);
      return { input: n.input, output: out, set, dispose() { try { node.port.postMessage({ type: 'stop' }); node.disconnect(); } catch { } } };
    }
  },
  drive: {
    name: 'Overdrive / Distorsión', cat: 'Saturación', params: [P('mode', 'Tipo', 0, 2, 0, 1, '', ['Overdrive', 'Distorsión', 'Fuzz']), P('drive', 'Drive', 1, 40, 6, .1), P('tone', 'Tono', 600, 12000, 4000, 10, ' Hz'), P('level', 'Nivel', -30, 6, -8, .5, ' dB')],
    create(ctx, p) {
      const i = ctx.createGain(), hp = ctx.createBiquadFilter(), ws = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), o = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 90; ws.oversample = '4x'; lp.type = 'lowpass'; i.connect(hp).connect(ws).connect(lp).connect(o);
      const set = q => { ws.curve = curve(['soft', 'soft', 'fuzz'][q.mode], q.mode === 1 ? q.drive * 3 : q.drive); smooth(ctx, lp.frequency, q.tone); smooth(ctx, o.gain, db2g(q.level)); }; set(p);
      return { input: i, output: o, set };
    }
  },
  tape: {
    name: 'Saturación de cinta', cat: 'Saturación', params: [P('drive', 'Entrada', 1, 8, 2, .1), P('warmth', 'Calidez', 4000, 20000, 12000, 100, ' Hz'), P('level', 'Salida', -12, 6, -2, .5, ' dB')],
    create(ctx, p) { const i = ctx.createGain(), ws = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), o = ctx.createGain(); ws.oversample = '2x'; lp.type = 'lowpass'; lp.Q.value = .5; i.connect(ws).connect(lp).connect(o); const set = q => { ws.curve = curve('tape', q.drive); smooth(ctx, lp.frequency, q.warmth); smooth(ctx, o.gain, db2g(q.level)); }; set(p); return { input: i, output: o, set }; }
  },
  chorus: {
    name: 'Chorus', cat: 'Modulación', params: [P('rate', 'Velocidad', .05, 6, .8, .01, ' Hz'), P('depth', 'Profundidad', 0, 1, .5), P('mix', 'Mezcla', 0, 1, .5)],
    create(ctx, p) {
      const n = wetDry(ctx), sp = ctx.createChannelMerger(2), d = [ctx.createDelay(.05), ctx.createDelay(.05)], l = [];
      d.forEach((x, k) => { x.delayTime.value = .012 + k * .004; n.input.connect(x).connect(sp, 0, k); l.push(lfo(ctx, 1, .003, x.delayTime)); });
      sp.connect(n.wet);
      const set = q => { mix(n, q.mix); l.forEach((x, k) => { smooth(ctx, x.o.frequency, q.rate * (k ? 1.13 : 1)); smooth(ctx, x.g.gain, .0005 + q.depth * .005); }); }; set(p);
      return { input: n.input, output: n.output, set, dispose() { l.forEach(x => x.o.stop()); } };
    }
  },
  flanger: {
    name: 'Flanger', cat: 'Modulación', params: [P('rate', 'Velocidad', .02, 4, .25, .01, ' Hz'), P('depth', 'Profundidad', 0, 1, .7), P('fb', 'Realimentación', -.9, .9, .5), P('mix', 'Mezcla', 0, 1, .5)],
    create(ctx, p) {
      const n = wetDry(ctx), d = ctx.createDelay(.02), fb = ctx.createGain(); d.delayTime.value = .003; n.input.connect(d).connect(n.wet); d.connect(fb).connect(d); const m = lfo(ctx, 1, .002, d.delayTime);
      const set = q => { mix(n, q.mix); smooth(ctx, m.o.frequency, q.rate); smooth(ctx, m.g.gain, .0002 + q.depth * .0026); smooth(ctx, fb.gain, q.fb); }; set(p);
      return { input: n.input, output: n.output, set, dispose() { m.o.stop(); } };
    }
  },
  phaser: {
    name: 'Phaser', cat: 'Modulación', params: [P('rate', 'Velocidad', .05, 6, .5, .01, ' Hz'), P('depth', 'Profundidad', 0, 1, .7), P('stages', 'Etapas', 2, 8, 4, 2), P('mix', 'Mezcla', 0, 1, .5)],
    create(ctx, p) {
      const n = wetDry(ctx), ap = [...Array(8)].map(() => { const f = ctx.createBiquadFilter(); f.type = 'allpass'; f.frequency.value = 700; f.Q.value = .6; return f; }), mods = ap.map(f => lfo(ctx, 1, 400, f.frequency));
      let wired = [];
      const set = q => {
        mix(n, q.mix); mods.forEach(m => { smooth(ctx, m.o.frequency, q.rate); smooth(ctx, m.g.gain, 100 + q.depth * 900); });
        try { n.input.disconnect(ap[0]); } catch { } wired.forEach(([a, b]) => { try { a.disconnect(b); } catch { } }); wired = [];
        const k = clamp(Math.round(q.stages), 2, 8); n.input.connect(ap[0]); for (let s = 0; s < k - 1; s++) { ap[s].connect(ap[s + 1]); wired.push([ap[s], ap[s + 1]]); } ap[k - 1].connect(n.wet); wired.push([ap[k - 1], n.wet]);
      }; set(p);
      return { input: n.input, output: n.output, set, dispose() { mods.forEach(m => m.o.stop()); } };
    }
  },
  tremolo: {
    name: 'Trémolo', cat: 'Modulación', params: [P('rate', 'Velocidad', .5, 15, 5, .1, ' Hz'), P('depth', 'Profundidad', 0, 1, .6)],
    create(ctx, p) { const i = ctx.createGain(), o = ctx.createGain(); i.connect(o); const m = lfo(ctx, 1, .3, o.gain); const set = q => { smooth(ctx, m.o.frequency, q.rate); smooth(ctx, m.g.gain, q.depth / 2); smooth(ctx, o.gain, 1 - q.depth / 2); }; set(p); return { input: i, output: o, set, dispose() { m.o.stop(); } }; }
  },
  delay: {
    name: 'Eco (delay)', cat: 'Espacio', params: [P('time', 'Tiempo', 20, 2000, 380, 1, ' ms'), P('fb', 'Repeticiones', 0, .95, .35), P('tone', 'Tono', 800, 12000, 4500, 10, ' Hz'), P('ping', 'Ping-pong', 0, 1, 0, 1, '', 'bool'), P('mix', 'Mezcla', 0, 1, .3)],
    create(ctx, p) {
      const n = wetDry(ctx), dl = ctx.createGain(), dr = ctx.createGain();
      const left = ctx.createBiquadFilter(), right = ctx.createBiquadFilter();
      // Los dos lectores de cada canal conservan el mismo historial. Sólo se
      // reposiciona el lector silencioso; el lazo de feedback sigue sonando.
      const taps = [0, 1].map(index => [dl, dr].map((src, ch) => {
        const d = ctx.createDelay(2.5), g = ctx.createGain();
        d.delayTime.value = p.time / 1000; g.gain.value = index ? 0 : 1;
        src.connect(d).connect(g).connect(ch ? right : left);
        return { d, g };
      }));
      let active = 0, time = p.time, requested = time, ready = 0, timer;
      function shift() {
        clearTimeout(timer);
        if (time === requested || ctx.state === 'closed') return;
        const k = ctx.currentTime;
        if (k === 0 && ctx.state === 'suspended') {
          for (const { d } of taps[active]) d.delayTime.value = requested / 1000;
          time = requested; return;
        }
        if (k < ready) { timer = setTimeout(shift, Math.max(4, (ready - k) * 1000)); return; }
        const begin = k + .004, end = begin + .018;
        for (let i = 0; i < 2; i++) for (const { d, g } of taps[i]) {
          if (i !== active) d.delayTime.setValueAtTime(requested / 1000, k);
          g.gain.setValueAtTime(i === active ? 1 : 0, begin);
          g.gain.linearRampToValueAtTime(i === active ? 0 : 1, end);
        }
        active = 1 - active; time = requested; ready = end;
      }

      const repeat = ctx.createGain(), toRight = ctx.createGain(), toLeft = ctx.createGain();
      const center = ctx.createGain(), pingOut = ctx.createGain(), stereo = ctx.createChannelMerger(2);
      // A mono echo returns to both speakers. In ping-pong each delayed tap
      // feeds the opposite delay line, without summing both feedback paths.
      left.type = right.type = 'lowpass';
      n.input.connect(dl);
      left.connect(stereo, 0, 0); left.connect(center).connect(stereo, 0, 1);
      right.connect(pingOut).connect(stereo, 0, 1); stereo.connect(n.wet);
      left.connect(repeat).connect(dl);
      left.connect(toRight).connect(dr); right.connect(toLeft).connect(dl);
      const set = q => {
        requested = q.time; shift();
        smooth(ctx, n.wet.gain, q.mix); smooth(ctx, n.dry.gain, 1 - q.mix);
        smooth(ctx, left.frequency, q.tone); smooth(ctx, right.frequency, q.tone);
        smooth(ctx, center.gain, q.ping ? 0 : 1); smooth(ctx, pingOut.gain, q.ping ? 1 : 0);
        smooth(ctx, repeat.gain, q.ping ? 0 : q.fb);
        smooth(ctx, toRight.gain, q.ping ? q.fb : 0); smooth(ctx, toLeft.gain, q.ping ? q.fb : 0);
      }; set(p);
      return { input: n.input, output: n.output, set, dispose() { clearTimeout(timer); } };
    }
  },
  reverb: {
    name: 'Reverb', cat: 'Espacio', params: [P('size', 'Tamaño', .3, 8, 2.2, .1, ' s'), P('damp', 'Amortiguación', 0, 1, .4), P('pre', 'Pre-delay', 0, 150, 15, 1, ' ms'), P('mix', 'Mezcla', 0, 1, .25)],
    create(ctx, p) {
      const n = wetDry(ctx), pre = ctx.createDelay(.2), cv = ctx.createConvolver(); n.input.connect(pre).connect(cv).connect(n.wet); let key = '';
      const set = q => { mix(n, q.mix); pre.delayTime.value = q.pre / 1000; const k = q.size + ':' + q.damp; if (k !== key) { key = k; cv.buffer = noiseImpulse(ctx, q.size, q.damp); } }; set(p);
      return { input: n.input, output: n.output, set };
    }
  },
  widener: {
    name: 'Ensanchador estéreo', cat: 'Espacio', params: [P('width', 'Ancho', 0, 1, .5), P('time', 'Retardo', 2, 30, 12, .5, ' ms')],
    create(ctx, p) {
      const i = ctx.createGain(), sp = ctx.createChannelSplitter(2), m = ctx.createChannelMerger(2), d = ctx.createDelay(.05), wl = ctx.createGain(), o = ctx.createGain();
      i.connect(sp); sp.connect(m, 0, 0); sp.connect(d, 1); d.connect(wl).connect(m, 0, 1); m.connect(o); i.channelCountMode = 'explicit'; i.channelCount = 2; i.channelInterpretation = 'speakers';
      const set = q => { d.delayTime.value = q.width * q.time / 1000; wl.gain.value = 1; }; set(p);
      return { input: i, output: o, set };
    }
  },
  filter: {
    name: 'Filtro', cat: 'Ecualización', params: [P('type', 'Tipo', 0, 3, 0, 1, '', ['Paso bajo', 'Paso alto', 'Paso banda', 'Notch']), P('freq', 'Frecuencia', 30, 18000, 2000, 1, ' Hz'), P('q', 'Resonancia', .3, 18, .9, .1)],
    create(ctx, p) { const f = ctx.createBiquadFilter(); const set = q => { f.type = ['lowpass', 'highpass', 'bandpass', 'notch'][q.type]; smooth(ctx, f.frequency, q.freq); smooth(ctx, f.Q, q.q); }; set(p); return { input: f, output: f, set }; }
  },
  eq8: {
    name: 'EQ paramétrico 6 bandas', cat: 'Ecualización', params: [P('b1', '80 Hz', -15, 15, 0, .5, ' dB'), P('b2', '250 Hz', -15, 15, 0, .5, ' dB'), P('b3', '800 Hz', -15, 15, 0, .5, ' dB'), P('b4', '2,5 kHz', -15, 15, 0, .5, ' dB'), P('b5', '6 kHz', -15, 15, 0, .5, ' dB'), P('b6', '12 kHz', -15, 15, 0, .5, ' dB')],
    create(ctx, p) {
      const F = [80, 250, 800, 2500, 6000, 12000], f = F.map((hz, k) => { const b = ctx.createBiquadFilter(); b.type = k === 0 ? 'lowshelf' : k === 5 ? 'highshelf' : 'peaking'; b.frequency.value = hz; b.Q.value = 1; return b; });
      f.reduce((a, b) => a.connect(b)); const set = q => f.forEach((b, k) => smooth(ctx, b.gain, q['b' + (k + 1)])); set(p); return { input: f[0], output: f[5], set };
    }
  },
  limiter: {
    name: 'Limitador', cat: 'Dinámica', params: [P('thr', 'Umbral', -30, 0, -6, .5, ' dB'), P('rel', 'Liberación', 10, 500, 80, 1, ' ms'), P('gain', 'Ganancia', 0, 18, 3, .5, ' dB')],
    create(ctx, p) { const c = ctx.createDynamicsCompressor(), o = ctx.createGain(); c.ratio.value = 20; c.knee.value = 0; c.attack.value = .001; c.connect(o); const set = q => { smooth(ctx, c.threshold, q.thr); smooth(ctx, c.release, q.rel / 1000); smooth(ctx, o.gain, db2g(q.gain)); }; set(p); return { input: c, output: o, set, meter: () => c.reduction }; }
  },
  compressor: {
    name: 'Compresor de bus', cat: 'Dinámica', params: [P('thr', 'Umbral', -50, 0, -20, .5, ' dB'), P('ratio', 'Relación', 1, 20, 4, .1, ':1'), P('att', 'Ataque', 1, 100, 10, 1, ' ms'), P('rel', 'Liberación', 20, 1000, 200, 5, ' ms'), P('gain', 'Ganancia', 0, 24, 4, .5, ' dB'), P('mix', 'Paralelo', 0, 1, 1)],
    create(ctx, p) { const n = wetDry(ctx), c = ctx.createDynamicsCompressor(), g = ctx.createGain(); n.input.connect(c).connect(g).connect(n.wet); const set = q => { smooth(ctx, c.threshold, q.thr); smooth(ctx, c.ratio, q.ratio); smooth(ctx, c.attack, q.att / 1000); smooth(ctx, c.release, q.rel / 1000); smooth(ctx, g.gain, db2g(q.gain)); mix(n, q.mix); }; set(p); return { input: n.input, output: n.output, set, meter: () => c.reduction }; }
  },
  gain: {
    name: 'Ganancia / Polaridad', cat: 'Utilidad', params: [P('gain', 'Ganancia', -36, 24, 0, .5, ' dB'), P('inv', 'Invertir polaridad', 0, 1, 0, 1, '', 'bool')],
    create(ctx, p) { const g = ctx.createGain(); const set = q => smooth(ctx, g.gain, db2g(q.gain) * (q.inv ? -1 : 1)); set(p); return { input: g, output: g, set }; }
  },
  wam: {
    name: 'Plugin externo (WAM)', cat: 'Externos', params: [],
    async create(ctx, p, state) {
      if (!state.url) throw new Error('Falta la dirección del plugin.');
      const [groupId] = await hostFor(ctx);
      const mod = await import(/* webpackIgnore: true */ state.url);
      const WAM = mod.default; if (!WAM?.createInstance) throw new Error('La dirección no es un plugin WAM 2.0.');
      const inst = await WAM.createInstance(groupId, ctx, state.wamState ? { state: state.wamState } : undefined);
      const node = inst.audioNode; if (state.wamState) try { await node.setState(state.wamState); } catch { }
      return { input: node, output: node, set() { }, instance: inst, async getState() { try { return await node.getState(); } catch { return null; } }, dispose() { try { node.disconnect(); node.destroy?.(); } catch { } } };
    }
  }
};
const hosts = new WeakMap();
function hostFor(ctx) { if (!hosts.has(ctx)) hosts.set(ctx, initializeWamHost(ctx)); return hosts.get(ctx); }

export function defaults(type) { const o = {}; for (const q of CATALOG[type].params) o[q.k] = q.def; return o; }
export function newInsert(type, extra = {}) { return { id: Math.random().toString(36).slice(2, 10), type, on: true, p: defaults(type), ...extra }; }

// Construye la cadena de inserciones entre `from` y `to`. Devuelve {ready, nodes, dispose}.
export function buildInserts(ctx, list, from, to, onError) {
  const nodes = new Map(); let disposed = false;
  from.connect(to);
  const ready = (async () => {
    const made = [];
    for (const fx of list || []) {
      if (!fx.on || !CATALOG[fx.type]) continue;
      try { const n = await CATALOG[fx.type].create(ctx, { ...defaults(fx.type), ...fx.p }, fx); made.push([fx, n]); }
      catch (e) { onError?.(fx, e); }
    }
    if (disposed) { made.forEach(([, n]) => n.dispose?.()); return; }
    if (!made.length) return;
    try { from.disconnect(to); } catch { }
    let prev = from; for (const [fx, n] of made) { prev.connect(n.input); prev = n.output; nodes.set(fx.id, n); }
    prev.connect(to);
  })();
  return { ready, nodes, dispose() { disposed = true; for (const n of nodes.values()) { try { n.output.disconnect(); } catch { } n.dispose?.(); } } };
}

export async function communityLibrary() {
  const r = await fetch('https://www.webaudiomodules.com/community/plugins.json', { cache: 'force-cache' });
  if (!r.ok) throw new Error('No se pudo leer la biblioteca de plugins WAM.');
  const list = await r.json();
  return list.filter(p => p.path || p.url).map(p => ({ name: p.name, vendor: p.vendor || '', category: (p.category || p.keywords || []).toString(), url: new URL(p.path || p.url, 'https://www.webaudiomodules.com/community/').href, desc: p.description || '' }));
}
