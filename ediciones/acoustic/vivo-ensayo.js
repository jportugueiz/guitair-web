// GuitAIr · Modo Vivo · ENSAYO: la app aprende cómo toca la canción ESTE músico y después la sigue por
// armonía (croma) y ritmo (ataques) con un modelo de compás y tempo, en vez de nota por nota.
//
// Por qué (INFORME vivo3): con una partitura que no es la transcripción exacta de lo que se toca (otra
// versión, otro arreglo, solo acordes) el seguidor nota a nota acierta el 30-40 % de los cambios. Una
// pasada de ensayo con clic da, compás a compás, el croma y los ataques reales del músico.
//
// Modelo (puntero de compás, «bar pointer»):
//  * La canción (repeticiones ya desplegadas) se divide en CELDAS de semicorchea. Cada celda tiene una
//    plantilla de croma y una probabilidad de ataque, aprendidas del ensayo (o, sin ensayo, de la partitura
//    y el cifrado).
//  * Estado oculto = (celda, tempo). Con cada trama de audio la posición avanza exactamente una subcelda al
//    tempo de su estado; el tempo cambia poco a poco. Los saltos solo existen donde el mapa los permite
//    (sección repetible / que puede omitirse): las secciones idénticas se resuelven por ORDEN.
//  * PAUSA (silencio > 0,6 s): la posición vuelve a donde empezó el silencio y se congela; al retomar, la
//    masa se reparte hacia delante (hasta el inicio de la sección siguiente) y la observación decide.
//  * SOLO: congela; VOLVER siembra alrededor del punto congelado (igual que el seguidor por notas).
//  * Relocalización: si la similitud cae de forma sostenida, una fracción de la masa se reparte por los
//    compases cercanos (±relocBars) y la observación vuelve a enganchar.
// Corre en el mismo Worker que el seguidor por notas (nunca en process()). Coste medido en INFORME vivo3.

import { buildReference, STATES, FeatureExtractor, TUNE } from './vivo-follower.js?v=vivo-4';
import { sectionRanges, noteName, guessChord } from './vivo-map.js?v=vivo-4';

/** Parámetros elegidos SOLO con el conjunto de desarrollo (progresión 1 de GuitarSet, INFORME vivo3 §2). */
export const ETUNE = {
  kappa: 1.5, onsetW: 0.6, onsetEps: 0.15, onsetMode: 'cell', onsetGeneric: 0, smoothCells: 2, smoothScore: 1, smoothEns: 4,
  tMin: 0.67, tMax: 1.5, nT: 17, pTempo: 0.0005, tempoSd: 0.05, tempoPull: 0.5, tempoAdaptTau: 15,
  pRep: 0.3, pSkip: 0.3, pRepErr: 0, pMeas: 0.0, followConc: 0.6, followSim: 0.2, lostSim: 0.05, concCells: 8, simTau: 1.5,
  resumeFwdBars: 1.0, hybTau: 8, hybBeta: 1, relocAfter: 2.0, relocFrac: 0.3, relocBars: 4, prune: 1e-9, scoreChordW: 0.5,
};
export const ENSAYO_VERSION = 1;

// ------------------------------------------------------------------ rejilla de celdas
export function cellGrid(map) {
  const ms = map.score.measures, q = [], meas = [], R = sectionRanges(map), sec = [];
  ms.forEach((m, i) => { const n = Math.max(1, Math.round((m.len || 4) * 4)); for (let k = 0; k < n; k++) { q.push(m.q + k * 0.25); meas.push(i); } });
  const mCell = new Int32Array(ms.length + 1); { let c = 0; ms.forEach((m, i) => { mCell[i] = c; c += Math.max(1, Math.round((m.len || 4) * 4)); }); mCell[ms.length] = c; }
  for (let c = 0; c < q.length; c++) sec.push(R.findIndex(r => meas[c] >= r.m0 && meas[c] < r.m1));
  const ranges = R.map(r => ({ ...r, c0: mCell[r.m0], c1: mCell[r.m1] }));
  return { C: q.length, q: Float64Array.from(q), meas: Int32Array.from(meas), sec: Int32Array.from(sec), mCell, ranges };
}
const cellAtQ = (g, qq) => { let lo = 0, hi = g.C - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (g.q[mid] <= qq + 1e-9) lo = mid; else hi = mid - 1; } return lo; };

function norm12(c) { let m = 0; for (let i = 0; i < 12; i++) m += c[i]; m /= 12; let n = 0; for (let i = 0; i < 12; i++) { c[i] -= m; n += c[i] * c[i]; } n = Math.sqrt(n); if (n < 1e-9) { c.fill(0); return c; } for (let i = 0; i < 12; i++) c[i] /= n; return c; }

// ------------------------------------------------------------------ cifrado → clases de altura
const PCN = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function chordPcs(name) {
  const m = /^([A-G])([#b♯♭]?)(.*)$/.exec(String(name || '').trim()); if (!m) return null;
  const root = (PCN[m[1]] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0) + 12) % 12;
  let q = m[3].split('/')[0]; const iv = [0];
  const minor = /^(m(?!aj)|min|-)/.test(q), dim = /^(dim|°|o)/.test(q) || /m7b5|ø/.test(q), aug = /^(aug|\+)/.test(q), sus4 = /sus4?/.test(q) && !/sus2/.test(q), sus2 = /sus2/.test(q);
  iv.push(sus4 ? 5 : sus2 ? 2 : minor || dim ? 3 : 4); iv.push(dim || /b5/.test(q) ? 6 : aug ? 8 : 7);
  if (/maj7|M7|Δ/.test(q)) iv.push(11); else if (/dim7|°7/.test(q)) iv.push(9); else if (/7|9|11|13/.test(q)) iv.push(10);
  if (/6/.test(q) && !/7/.test(q)) iv.push(9);
  return iv.map(x => (root + x) % 12);
}

// ------------------------------------------------------------------ plantillas desde la partitura (sin ensayo)
const HARM = [[0, 1.0], [7, 0.35], [4, 0.15]];
export function scoreTemplates(map, g = cellGrid(map), opts = {}) {
  const P = { ...ETUNE, ...opts }, C = g.C, chroma = new Float32Array(C * 12), onset = new Float32Array(C);
  const notes = map.score.notes || [];
  for (const n of notes) {
    const c0 = cellAtQ(g, n.q), c1 = Math.max(c0 + 1, cellAtQ(g, n.q + Math.max(n.dur, 0.25) - 1e-6) + 1);
    onset[c0] = 1;
    for (let c = c0; c < Math.min(C, c1 + 2); c++) { const w = c < c1 ? 1 : 0.4; for (const [h, gg] of HARM) chroma[c * 12 + (n.pitch + h) % 12] += w * gg; }
  }
  // cifrado: cada símbolo vale hasta el siguiente
  const hm = [...(map.score.harmony || [])].map(h => ({ q: h.q, pcs: chordPcs(h.name ?? h.text) })).filter(h => h.pcs).sort((a, b) => a.q - b.q);
  const hasNotes = new Uint8Array(C); for (let c = 0; c < C; c++) { let s = 0; for (let j = 0; j < 12; j++) s += chroma[c * 12 + j]; hasNotes[c] = s > 0 ? 1 : 0; }
  for (let k = 0; k < hm.length; k++) {
    const c0 = cellAtQ(g, hm[k].q), c1 = k + 1 < hm.length ? cellAtQ(g, hm[k + 1].q) : C;
    for (let c = c0; c < c1; c++) {
      let s = 0; for (let j = 0; j < 12; j++) s += chroma[c * 12 + j]; const w = hasNotes[c] ? P.scoreChordW * s / hm[k].pcs.length : 1;
      hm[k].pcs.forEach((p, i) => { chroma[c * 12 + p] += w * (i === 0 ? 1.2 : 1); });
    }
  }
  return finishTemplates(g, chroma, onset, P);
}
function finishTemplates(g, chroma, onset, P) {
  const C = g.C, out = new Float32Array(C * 12), w = Math.max(0, P.smoothCells | 0);
  for (let c = 0; c < C; c++) {
    const t = new Float32Array(12);
    for (let d = -w; d <= w; d++) { const k = c + d; if (k < 0 || k >= C || g.sec[k] !== g.sec[c]) continue; const wt = 1 - Math.abs(d) / (w + 1); for (let j = 0; j < 12; j++) t[j] += wt * chroma[k * 12 + j]; }
    norm12(t); out.set(t, c * 12);
  }
  return { chroma: out, onset };
}

// Perfil de ataques: por celda (tal cual), por posición dentro del compás promediada en la sección
// («bar»: el patrón rítmico del músico en esa parte) y mezcla con un perfil métrico genérico.
const METRIC = c => (c % 16 === 0 ? 1 : c % 4 === 0 ? 0.8 : c % 2 === 0 ? 0.55 : 0.3);
export function onsetProfile(g, onset, P) {
  const C = g.C, out = new Float32Array(C), mode = P.onsetMode || 'cell', gw = P.onsetGeneric ?? 0;
  if (mode === 'cell') out.set(onset);
  else for (const r of g.ranges) {
    const acc = new Float64Array(16), n = new Float64Array(16);
    for (let c = r.c0; c < r.c1; c++) { const k = (c - g.mCell[g.meas[c]]) % 16; acc[k] += onset[c]; n[k]++; }
    for (let c = r.c0; c < r.c1; c++) { const k = (c - g.mCell[g.meas[c]]) % 16; out[c] = n[k] ? acc[k] / n[k] : 0; }
  }
  if (gw > 0) for (let c = 0; c < C; c++) out[c] = (1 - gw) * out[c] + gw * METRIC(c - g.mCell[g.meas[c]]);
  return out;
}

// ------------------------------------------------------------------ aprender del ensayo (con clic)
/** frames: tramas de FeatureExtractor de la toma de ensayo. La canción empieza en `offset` s (tras la
 *  cuenta de entrada) a `bpm` (el clic). Se afina el desfase ±0,2 s por coincidencia con la partitura.
 *  transpose: semitonos a sumar (solo para evaluar con tomas en otra tonalidad). */
export function learnRehearsal(map, frames, { bpm, offset = 0, transpose = 0, searchLo = -0.05, searchHi = 0.2, lag = 0.05 } = {}) {
  const g = cellGrid(map), C = g.C, spq = 60 / (bpm || map.score.tempos[0][1]);
  const st = scoreTemplates(map, g, { smoothCells: 4 });
  const cellOf = t => { const qq = (t - offset) / spq; if (qq < 0 || qq >= g.q[C - 1] + 0.25) return -1; return cellAtQ(g, qq); };
  let best = offset, bestS = -1e9;
  // el desfase real = cuenta de entrada + latencia de ida y vuelta (0-0,2 s); la búsqueda por croma devuelve
  // además el retardo propio de los rasgos (~0,05 s, medido en GuitarSet), que se descuenta: así la plantilla
  // de cada celda incluye ese retardo y la posición en vivo sale compensada.
  for (let off = offset + searchLo; off <= offset + searchHi + 1e-9; off += 0.01) {
    let s = 0; for (let k = 0; k < frames.length; k += 2) { const f = frames[k]; if (f.silent) continue; const qq = (f.t - off) / spq; if (qq < 0) continue; const c = cellAtQ(g, qq); if (qq >= g.q[C - 1] + 0.25) break; for (let j = 0; j < 12; j++) s += st.chroma[c * 12 + j] * f.chroma[(j - transpose + 120) % 12]; }
    if (s > bestS) { bestS = s; best = off; }
  }
  best -= lag;
  const acc = new Float64Array(C * 12), cnt = new Float64Array(C), ons = new Float64Array(C);
  for (const f of frames) {
    const qq = (f.t - best) / spq; if (qq < 0 || qq >= g.q[C - 1] + 0.25) continue; const c = cellAtQ(g, qq);
    cnt[c]++; if (f.onsetRaw >= 1) ons[c]++;
    if (!f.silent) for (let j = 0; j < 12; j++) acc[c * 12 + (j + transpose + 120) % 12] += f.chroma[j];
  }
  const chroma = new Float32Array(C * 12), onset = new Float32Array(C); let covered = 0;
  for (let c = 0; c < C; c++) {
    let e = 0; for (let j = 0; j < 12; j++) e += Math.abs(acc[c * 12 + j]);
    if (e > 0) { covered++; for (let j = 0; j < 12; j++) chroma[c * 12 + j] = acc[c * 12 + j] / cnt[c]; } else for (let j = 0; j < 12; j++) chroma[c * 12 + j] = st.chroma[c * 12 + j];
    onset[c] = Math.min(1, ons[c]);
  }
  return encodeEnsayo({ C, chroma, onset, bpm: 60 / spq, offset: best, covered: covered / C, title: map.title });
}

// ------------------------------------------------------------------ guardar con la canción (compacto)
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')); };
const unb64 = s => { const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
export function encodeEnsayo({ C, chroma, onset, bpm, offset, covered, title }) {
  const q = new Int8Array(C * 12); for (let i = 0; i < q.length; i++) q[i] = Math.max(-127, Math.min(127, Math.round(chroma[i] * 127)));
  const o = new Uint8Array(C); for (let i = 0; i < C; i++) o[i] = Math.round(Math.min(1, onset[i]) * 255);
  return { v: ENSAYO_VERSION, cells: C, bpm: +bpm.toFixed(2), offset: +offset.toFixed(3), covered: +covered.toFixed(3), chroma: b64(new Uint8Array(q.buffer)), onset: b64(o), createdAt: new Date().toISOString() };
}
export function decodeEnsayo(e) {
  const q = new Int8Array(unb64(e.chroma).buffer), o = unb64(e.onset);
  return { C: e.cells, chroma: Float32Array.from(q, x => x / 127), onset: Float32Array.from(o, x => x / 255) };
}
/** ¿El ensayo guardado corresponde a este mapa (mismos compases)? */
export function ensayoValido(map) {
  const e = map?.ensayo; if (!e || e.v !== ENSAYO_VERSION || !e.chroma || !e.onset) return false;
  const ms = map.score?.measures || []; let C = 0; for (const m of ms) C += Math.max(1, Math.round((m.len || 4) * 4));
  return e.cells === C && map.sections?.every(s => s.startMeasure < ms.length);
}

// ------------------------------------------------------------------ seguidor por puntero de compás
export class EnsayoFollower {
  constructor(map, opts = {}) {
    this.opts = { warnings: false, ...opts }; this.P = { ...ETUNE, ...(opts.tune || {}) }; const P = this.P;
    this.map = map; this.ref = buildReference(map); this.g = cellGrid(map); const g = this.g, C = g.C;
    let T;
    if (opts.templates) T = opts.templates;
    else if (ensayoValido(map) && !opts.noEnsayo) { const d = decodeEnsayo(map.ensayo); T = finishTemplates(g, d.chroma, d.onset, { ...P, smoothCells: P.smoothEns ?? P.smoothCells }); T.onset = d.onset; this.fromEnsayo = true; }
    else T = scoreTemplates(map, g, { ...P, smoothCells: P.smoothScore ?? P.smoothCells });
    this.T = T.chroma; this.O = onsetProfile(g, T.onset, P); { let s = 0; for (let c = 0; c < C; c++) s += this.O[c]; this.Om = Math.max(0.05, s / C); }
    this.spq0 = 60 / (map.score.tempos[0][1] || 120); this.fps = opts.fps || 46.875;
    // tempos (factor sobre el de la partitura) y subceldas por tempo
    const J = P.nT; this.phi = Float64Array.from({ length: J }, (_, j) => Math.exp(Math.log(P.tMin) + (Math.log(P.tMax) - Math.log(P.tMin)) * j / (J - 1)));
    this.layers = []; for (let j = 0; j < J; j++) {
      const n = this.spq0 / this.phi[j] / 4 * this.fps, S = Math.max(C, Math.round(C * n));
      const cell = new Int32Array(S); for (let s = 0; s < S; s++) cell[s] = Math.min(C - 1, Math.floor(s / n));
      const first = new Int32Array(C + 1).fill(-1); for (let s = S - 1; s >= 0; s--) first[cell[s]] = s; first[C] = S;
      this.layers.push({ n, S, cell, first, a: new Float64Array(S), b: new Float64Array(S), lo: 0, hi: -1 });
    }
    // saltos permitidos al terminar cada sección
    // pRepErr: repetir una sección NO marcada como repetible (error del músico: «toca otra vez el verso»)
    this.jumps = g.ranges.map((r, k) => { const out = [], nx = g.ranges[k + 1]; if (nx) out.push([nx.c0, 1]); if (r.flags?.repeatable) out.push([r.c0, P.pRep]); else if (nx && P.pRepErr > 0) out.push([r.c0, P.pRepErr]); if (nx?.flags?.skippable && g.ranges[k + 2]) out.push([g.ranges[k + 2].c0, P.pSkip]); const t = out.reduce((a, b) => a + b[1], 0); return out.map(([c, w]) => [c, w / (t || 1)]); });
    this.endCell = new Int32Array(C).fill(-1); g.ranges.forEach((r, k) => { if (r.c1 > r.c0) this.endCell[r.c1 - 1] = k; });
    this.like = new Float64Array(C); this.em = new Float64Array(C); this.tm = new Float64Array(J);
    this.tempoCenterIdx = (J - 1) * (0 - Math.log(P.tMin)) / (Math.log(P.tMax) - Math.log(P.tMin));
    this.seedCells([[0, 1]]);
    this.state = STATES.FOLLOW; this.pos = 0; this.cell = 0; this.curSec = 0; this.t = 0; this.played = new Set(); this.frozen = null; this.warning = null; this.needLocate = false;
    this.simEma = 0.5; this.cpuMs = 0; this.frames = 0; this.started = false; this.paused = false; this.lowSince = null; this.secPerQ = this.spq0;
  }
  setObservationModel() { }
  // ---- siembra: masa por celda, tempo según el actual
  seedCells(w, tempoW = null) {
    const J = this.layers.length, tw = tempoW || this.tempoPrior();
    for (const L of this.layers) { L.a.fill(0); L.lo = L.S; L.hi = -1; }
    let tot = 0; for (const [, x] of w) tot += x;
    for (const [c, x] of w) for (let j = 0; j < J; j++) { const L = this.layers[j], s = L.first[Math.max(0, Math.min(this.g.C - 1, c))]; const v = x / tot * tw[j]; if (v <= 0) continue; L.a[s] += v; if (s < L.lo) L.lo = s; if (s > L.hi) L.hi = s; }
    this.marg();
  }
  tempoPrior(center = 1) { const J = this.layers.length, w = new Float64Array(J); let s = 0; for (let j = 0; j < J; j++) { const d = Math.log(this.phi[j] / center) / this.P.tempoSd; w[j] = Math.exp(-0.5 * d * d); s += w[j]; } for (let j = 0; j < J; j++) w[j] /= s; return w; }
  marg() {
    const em = this.em, tm = this.tm; em.fill(0); tm.fill(0);
    this.layers.forEach((L, j) => { for (let s = L.lo; s <= L.hi; s++) { const v = L.a[s]; if (v) { em[L.cell[s]] += v; tm[j] += v; } } });
  }
  snapshotState() { return this.layers.map(L => ({ a: L.a.slice(L.lo, L.hi + 1), lo: L.lo, hi: L.hi })); }
  restoreState(snap) { this.layers.forEach((L, j) => { L.a.fill(0); const s = snap[j]; L.lo = s.lo; L.hi = s.hi; if (s.hi >= s.lo) L.a.set(s.a, s.lo); }); this.marg(); }
  /** Reparte la masa hacia delante (pausa): cada celda c → [c, c + fwd] y, si está cerca del final de su
   *  sección, también al inicio de la siguiente. */
  spreadForward(fwdCells) {
    const C = this.g.C, w = []; const em = Float64Array.from(this.em);
    const snap = Math.round(TUNE.snapBars * 16);
    for (let c = 0; c < C; c++) {
      if (em[c] < 1e-6) continue; const r = this.g.ranges[this.g.sec[c]];
      // hacia delante hasta fwdCells; si estaba en el último tramo de la sección, también el primer compás de la siguiente
      const end = Math.min(C - 1, c + fwdCells), toNext = r.c1 - c <= snap && r.c1 < C ? Math.min(C - 1, r.c1 + 4) : -1;
      const ks = []; for (let k = c; k <= end; k++) ks.push(k); if (toNext > end) for (let k = Math.max(end + 1, r.c1); k <= toNext; k++) ks.push(k);
      for (const k of ks) w.push([k, em[c] * (k === c ? 3 : k >= r.c1 && k <= r.c1 + 4 ? 2 : 1) / (ks.length + 6)]);
    }
    if (w.length) this.seedCells(w, this.tmNorm());
  }
  tmNorm() { const s = this.tm.reduce((a, b) => a + b, 0) || 1; return Array.from(this.tm, v => v / s); }

  // ---- una trama
  step(f) {
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    this.t = f.t; this.frames++; this.lastF = f; const P = this.P; this.logMatch = 0;
    if (this.state === STATES.FROZEN) { this.cpuMs += (typeof performance !== 'undefined' ? performance : Date).now() - t0; return this.report(f); }
    if (!this.started) { if (f.silent) return this.report(f); this.started = true; }
    // PAUSA: al cumplir pauseSec de silencio se vuelve a la posición del inicio del silencio y se congela
    if (f.silent) {
      if (!this.silSnap && f.silentFor <= 1.5 / this.fps) this.silSnap = this.snapshotState();
      if (f.silentFor > TUNE.pauseSec) { if (!this.paused && this.silSnap) { this.restoreState(this.silSnap); this.paused = true; } this.cpuMs += (typeof performance !== 'undefined' ? performance : Date).now() - t0; return this.report(f); }
    } else {
      this.silSnap = null;
      if (this.paused) { this.paused = false; this.spreadForward(Math.round(P.resumeFwdBars * 16)); }
    }
    this.advance(f);
    this.observe(f);
    this.decide(f);
    this.cpuMs += (typeof performance !== 'undefined' ? performance : Date).now() - t0;
    return this.report(f);
  }
  advance() {
    const P = this.P, J = this.layers.length, C = this.g.C;
    for (let j = 0; j < J; j++) {
      const L = this.layers[j]; if (L.hi < L.lo) continue; const { a, b, cell, first, S } = L; let lo = L.lo, hi = Math.min(S - 1, L.hi + 1);
      for (let s = L.lo; s <= hi; s++) b[s] = 0;
      let nlo = S, nhi = -1;
      const put = (s, v) => { b[s] += v; if (s < nlo) nlo = s; if (s > nhi) nhi = s; };
      for (let s = L.lo; s <= L.hi; s++) {
        const v = a[s]; if (!v) continue;
        const c = cell[s], last = s + 1 >= S || cell[s + 1] !== c;
        if (last && this.endCell[c] >= 0) {
          const jm = this.jumps[this.endCell[c]];
          if (!jm.length) { put(s, v); continue; }          // fin de la canción: se queda
          for (const [cc, w] of jm) put(first[cc], v * w);
        } else if (s + 1 < S) put(s + 1, v); else put(s, v);
      }
      // b puede tener masa fuera de [lo, hi] por los saltos: se copia de vuelta solo lo activo
      for (let s = L.lo; s <= hi; s++) a[s] = 0;
      if (nhi >= nlo) { for (let s = nlo; s <= nhi; s++) { a[s] = b[s]; b[s] = 0; } }
      L.lo = nlo; L.hi = nhi;
    }
    // cambio de tempo (vecinos), misma posición relativa
    if (P.pTempo > 0) {
      // deriva de tempo hacia los vecinos, con retorno suave al tempo de referencia (tempoPull): en tramos
      // poco informativos (solos, acordes largos) el tempo no se va solo hacia los extremos
      const tmp = this.layers.map(L => ({ lo: L.lo, hi: L.hi, a: L.a.slice(L.lo, L.hi + 1) })), jc = this.tempoCenterIdx ?? (J - 1) / 2;
      for (let j = 0; j < J; j++) {
        const src = tmp[j]; if (src.hi < src.lo) continue; const L = this.layers[j];
        for (const dj of [-1, 1]) {
          const k = j + dj; if (k < 0 || k >= J) continue; const D = this.layers[k], ratio = D.S / L.S;
          const toward = Math.sign(jc - j) === dj ? 1 : Math.abs(jc - j) < 0.5 ? 0 : -1, mv = P.pTempo / 2 * (1 + (P.tempoPull || 0) * toward);
          for (let s = src.lo; s <= src.hi; s++) { const v = src.a[s - src.lo]; if (v < 1e-14) continue; const m = v * mv; L.a[s] -= m; const d = Math.min(D.S - 1, Math.round(s * ratio)); D.a[d] += m; if (d < D.lo) D.lo = d; if (d > D.hi) D.hi = d; }
        }
      }
    }
  }
  observe(f) {
    const P = this.P, C = this.g.C, like = this.like, T = this.T, O = this.O;
    if (f.silent) like.fill(1);
    else {
      const ch = f.chroma, on = (f.onsetRaw || 0) >= 1;
      for (let c = 0; c < C; c++) {
        let s = 0; const o = c * 12; for (let j = 0; j < 12; j++) s += T[o + j] * ch[j];
        let l = Math.exp(P.kappa * (s - 1));
        if (on && P.onsetW > 0) l *= Math.pow((P.onsetEps + O[c]) / (P.onsetEps + this.Om), P.onsetW);
        like[c] = l;
      }
    }
    let tot = 0;
    for (const L of this.layers) { for (let s = L.lo; s <= L.hi; s++) { const v = L.a[s]; if (!v) continue; const x = v * like[L.cell[s]]; L.a[s] = x; tot += x; } }
    this.logMatch = Math.log(Math.max(tot, 1e-300));
    if (tot > 0) for (const L of this.layers) { for (let s = L.lo; s <= L.hi; s++) L.a[s] /= tot; }
    // poda de colas
    const pr = P.prune; for (const L of this.layers) { while (L.lo <= L.hi && L.a[L.lo] < pr) { L.a[L.lo] = 0; L.lo++; } while (L.hi >= L.lo && L.a[L.hi] < pr) { L.a[L.hi] = 0; L.hi--; } }
    this.marg();
    // similitud esperada en la posición (calidad)
    if (!f.silent) { let s = 0; const ch = f.chroma; for (let c = 0; c < C; c++) { const m = this.em[c]; if (m < 1e-4) continue; let d = 0; for (let j = 0; j < 12; j++) d += T[c * 12 + j] * ch[j]; s += m * d; } const g = Math.exp(-1 / (P.simTau * this.fps)); this.simEma = g * this.simEma + (1 - g) * s; }
  }
  decide(f) {
    const P = this.P, g = this.g, C = g.C, em = this.em;
    // sección por masa con histéresis
    const R = g.ranges; let best = 0, bm = -1, curM = 0;
    for (const r of R) { let m = 0; for (let c = r.c0; c < r.c1; c++) m += em[c]; if (m > bm) { bm = m; best = r.index; } if (r.index === this.curSec) curM = m; }
    if (best === this.curSec || bm > 0.6 || curM < 0.25) this.curSec = best;
    const r = R[this.curSec]; let bc = r.c0; for (let c = r.c0; c < r.c1; c++) if (em[c] > em[bc]) bc = c;
    // posición media local (alrededor del máximo) y tempo
    let sm = 0, sc = 0; for (let c = Math.max(r.c0, bc - P.concCells); c <= Math.min(r.c1 - 1, bc + P.concCells); c++) { sm += em[c]; sc += em[c] * c; }
    const cMean = sm > 0 ? sc / sm : bc; this.cell = Math.round(cMean);
    let ts = 0, tw = 0; for (let j = 0; j < this.tm.length; j++) { ts += this.tm[j] * Math.log(this.phi[j]); tw += this.tm[j]; }
    this.secPerQ = this.spq0 / Math.exp(ts / (tw || 1));
    if (P.tempoAdaptTau > 0 && this.state === STATES.FOLLOW && !f.silent) {   // el centro sigue al tempo real del músico, despacio
      const J = this.tm.length, idx = (J - 1) * (ts / (tw || 1) - Math.log(P.tMin)) / (Math.log(P.tMax) - Math.log(P.tMin)), gA = Math.exp(-1 / (P.tempoAdaptTau * this.fps));
      this.tempoCenterIdx = gA * this.tempoCenterIdx + (1 - gA) * idx;
    }
    this.qNow = g.q[0] + (cMean - 0) * 0.25; if (this.qNow < g.q[Math.min(C - 1, Math.floor(cMean))]) this.qNow = g.q[Math.min(C - 1, Math.floor(cMean))];
    this.qNow = g.q[Math.min(C - 1, Math.floor(cMean))] + (cMean - Math.floor(cMean)) * 0.25;
    this.conc = sm;
    // estado
    if (this.state === STATES.CONFIRM) { if (sm > P.followConc && this.simEma > P.followSim && f.t - this.confirmT > 1.0) this.state = STATES.FOLLOW; }
    else if (this.simEma < P.lostSim) { if (this.lowSince == null) this.lowSince = f.t; if (f.t - this.lowSince > 0.5) this.state = STATES.LOST; }
    else { this.lowSince = null; this.state = sm > P.followConc && this.simEma > P.followSim ? STATES.FOLLOW : STATES.DOUBT; }
    // relocalización local: similitud baja sostenida → parte de la masa a los compases cercanos
    if (!this.noReloc && !f.silent && this.simEma < P.followSim) { if (this.relocSince == null) this.relocSince = f.t; if (f.t - this.relocSince > P.relocAfter) { this.relocLocal(); this.relocSince = f.t; } } else this.relocSince = null;
    // nota/evento del seguidor por notas que corresponde (para la partitura en pantalla y el conductor)
    const ev = this.ref.events; let lo = 0, hi = ev.length - 1; const qq = this.qNow + 1e-6;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ev[mid].q <= qq) lo = mid; else hi = mid - 1; }
    while (lo + 1 < ev.length && ev[lo].section < this.curSec) lo++;
    while (lo > 0 && ev[lo].section > this.curSec) lo--;
    this.pos = lo;
    if (this.state === STATES.FOLLOW) { const s = this.curSec; for (let k = 0; k < s; k++) if (!this.played.has(k) && this.lastSec != null && this.lastSec >= k) this.played.add(k); this.lastSec = s; }
  }
  relocLocal() {
    const P = this.P, C = this.g.C, frac = P.relocFrac, W = P.relocBars * 16, w = [];
    const em = this.em; let bc = 0; for (let c = 1; c < C; c++) if (em[c] > em[bc]) bc = c;
    const r = this.g.ranges[this.g.sec[bc]];
    for (let c = Math.max(0, bc - W); c <= Math.min(C - 1, bc + W); c += 4) w.push([c, frac / (2 * W / 4 + 1)]);
    // mezcla: (1-frac) de lo que había + frac repartido
    const keep = []; for (let c = 0; c < C; c++) if (em[c] > 1e-9) keep.push([c, em[c] * (1 - frac)]);
    this.seedCells([...keep, ...w], this.tmNorm()); this.relocs = (this.relocs || 0) + 1;
  }

  // ---- comandos del músico
  freeze() { if (this.state === STATES.FROZEN) return; this.frozen = { pos: this.pos, cell: this.cell, t: this.t, tm: this.tmNorm() }; this.state = STATES.FROZEN; }
  resume() {
    if (!this.frozen) return; const c = this.frozen.cell, C = this.g.C, w = [];
    for (let k = Math.max(0, c - 16); k <= Math.min(C - 1, c + 48); k++) w.push([k, k === c ? 8 : k > c ? 1 : 0.5]);
    this.seedCells(w, this.frozen.tm); this.frozen = null; this.state = STATES.CONFIRM; this.confirmT = this.t; this.paused = false; this.silSnap = null; this.started = false;
  }
  jumpToSection(k) { const r = this.g.ranges[k]; if (!r) return; this.seedCells([[r.c0, 6], [r.c0 + 4, 1]], this.tmNorm()); this.frozen = null; this.state = STATES.CONFIRM; this.confirmT = this.t; this.curSec = k; this.started = false; }
  acceptDeviation() { }
  sectionOf(i) { return this.ref.events[i]?.section ?? 0; }
  report(f) {
    const ev = this.ref.events, pos = this.frozen ? this.frozen.pos : this.pos, e = ev[pos], R = this.ref.ranges;
    const secIdx = this.frozen ? e.section : this.curSec, sec = R[secIdx], cell = this.frozen ? this.frozen.cell : this.cell, mi = this.g.meas[Math.min(this.g.C - 1, cell)], meas = this.ref.measures[mi];
    return {
      t: f.t, pos, q: e.q, qNow: this.qNow ?? 0, measure: mi, measureLabel: meas.label, section: secIdx, sectionName: sec.name,
      sectionMeasure: mi - sec.m0 + 1, sectionMeasures: sec.m1 - sec.m0, kind: e.kind,
      state: this.state, needLocate: this.needLocate, secPerQ: this.secPerQ, bpm: 60 / this.secPerQ, bpmShown: 60 / this.secPerQ,
      silent: f.silent, silentFor: f.silentFor, onset: f.onset, conf: this.simEma, warning: null, frozen: !!this.frozen, follower: this.fromEnsayo ? 'ensayo' : 'armonia',
    };
  }
  upcoming(pos, n = 8) {
    const ev = this.ref.events, out = [];
    for (let i = pos; i < ev.length && out.length < n; i++) { const e = ev[i]; if (e.kind !== 'note') continue; const ps = e.notes.map(x => x.pitch); out.push({ i, q: e.q, measure: e.measure, chord: ps.length > 1 ? guessChord(ps) : null, notes: e.notes.map(x => ({ name: noteName(x.pitch), string: x.string, fret: x.fret })) }); }
    return out;
  }
}

// ------------------------------------------------------------------ híbrido según la confianza
/** Corre a la vez el puntero de compás con las plantillas de la PARTITURA y con las del ENSAYO, y mezcla
 *  sus posteriores según la evidencia reciente de cada uno (verosimilitud acumulada con olvido, τ =
 *  hybTau s). Si el músico toca lo escrito gana la partitura; si toca «a su manera», gana el ensayo. */
export class HybridFollower extends EnsayoFollower {
  constructor(map, opts = {}) {
    super(map, { ...opts, noEnsayo: true });
    const P = this.P;
    // la sub-cadena de la PARTITURA admite «repetir una sección por error» (pRepErrScore): si el músico toca lo
    // escrito, esa cadena lo detecta; la del ensayo no (sus secciones pueden sonar parecidas entre sí)
    const subs = [new EnsayoFollower(map, { ...opts, noEnsayo: true, tune: { ...(opts.tune || {}), pRepErr: P.pRepErrScore ?? P.pRepErr } })];
    if (ensayoValido(map) && !opts.noEnsayo) subs.push(new EnsayoFollower(map, opts));
    this.subs = subs; this.lam = new Float64Array(subs.length); this.w = Float64Array.from(subs, () => 1 / subs.length); this.noReloc = true;
    for (const L of this.layers) { L.a = new Float64Array(0); L.b = new Float64Array(0); L.lo = 0; L.hi = -1; }   // las capas propias no se usan
  }
  step(f) {
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now(); const P = this.P;
    this.t = f.t; this.frames++; this.lastF = f;
    if (this.state === STATES.FROZEN) return this.report(f);
    const g = Math.exp(-1 / (P.hybTau * this.fps));
    this.subs.forEach((s, k) => { s.step(f); this.lam[k] = g * this.lam[k] + (s.logMatch || 0); });
    let mx = -Infinity; for (const v of this.lam) mx = Math.max(mx, v); let tot = 0;
    for (let k = 0; k < this.subs.length; k++) { this.w[k] = Math.exp(P.hybBeta * (this.lam[k] - mx)); tot += this.w[k]; }
    for (let k = 0; k < this.subs.length; k++) this.w[k] /= tot;
    this.em.fill(0); this.tm.fill(0); this.simEma = 0;
    this.subs.forEach((s, k) => { const w = this.w[k]; for (let c = 0; c < this.em.length; c++) this.em[c] += w * s.em[c]; for (let j = 0; j < this.tm.length; j++) this.tm[j] += w * s.tm[j]; this.simEma += w * s.simEma; });
    this.decide(f);
    this.cpuMs += (typeof performance !== 'undefined' ? performance : Date).now() - t0;
    return this.report(f);
  }
  freeze() { super.freeze(); this.subs.forEach(s => s.freeze()); }
  resume() { if (!this.frozen) return; this.subs.forEach(s => s.resume()); this.frozen = null; this.state = STATES.CONFIRM; this.confirmT = this.t; }
  jumpToSection(k) { this.subs.forEach(s => s.jumpToSection(k)); this.frozen = null; this.state = STATES.CONFIRM; this.confirmT = this.t; this.curSec = k; }
  report(f) { const r = super.report(f); r.follower = 'hibrido'; r.weights = Array.from(this.w); return r; }
}

/** Copia compacta de una trama (lo único que necesita el aprendizaje del ensayo). */
export const compactFrame = f => ({ t: f.t, chroma: Float32Array.from(f.chroma), onsetRaw: f.onsetRaw, silent: f.silent });

/** Ensayo desde muestras (Worker): rasgos + aprendizaje. */
export function learnFromSamples(map, samples, sampleRate, opts = {}) {
  const fe = new FeatureExtractor(sampleRate, opts.features || {}), frames = [];
  for (let o = 0; o < samples.length; o += 4096) fe.push(samples.subarray(o, Math.min(samples.length, o + 4096)), frames);
  return learnRehearsal(map, frames, opts);
}
