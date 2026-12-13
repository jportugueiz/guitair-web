// GuitAIr · Modo Vivo · seguidor por notas, independiente del tempo.
//
// Corre en un Worker (web) o en el hilo de UI del escritorio alimentado por el host nativo; NUNCA en
// process(). Solo DSP propio: croma causal, flujo espectral (ataques) y energía. Sin Basic Pitch ni
// modelos de terceros. El "oído" propio futuro se enchufa con setObservationModel().
//
// Modelo:
//  * La partitura se convierte en una CADENA DE EVENTOS (grupos de notas que atacan juntas, silencios
//    y secciones improvisadas) en el orden del mapa (repeticiones ya desplegadas).
//  * Seguidor del MAPA = HMM izquierda-derecha sobre esa cadena. El tiempo que se pasa en un evento es
//    libre (auto-lazo), el avance lo dispara un ATAQUE detectado: tocar más lento o más rápido,
//    detenerse o retomar no cambia nada. Saltos solo donde el mapa los permite (sección repetible,
//    sección que puede omitirse) y saltos de un compás (compás repetido/omitido).
//    Así las secciones idénticas se resuelven por ORDEN: si no se tocó ningún coro, es el primero.
//  * Modelo GLOBAL (mismos eventos, saltos a cualquier compás): solo para detectar desvíos del músico
//    y para relocalizar cuando el seguidor se pierde. Entre ocurrencias idénticas prefiere la siguiente
//    aún no tocada.
//  * SOLO / fuera del mapa: congela posición (sección, compás y nota). Al volver arranca con una ventana
//    local alrededor del punto congelado; si no confirma, pide "toca para ubicar".

/** Parámetros afinados con Guitar-TECHS (ver INFORME.md §Validación). */
export const TUNE = { kappa: 5, early: 0.12, onsetThr: 0.3, weakThr: 0.16, weakVal: 0.35, onsetDecay: 0.62, minFrac: 0.6, adv: 0.72, smooth: 0.10, silenceDb: 32, restSim: 0.2,
  ringQ: 1.5, ringW: 0, skip: 0.1, lowHz: 160, onsetBeta: 0, measSkip: 0.002, soft: false, tempoReg: false, pauseSec: 0.6, resumeAdv: 0.8, snapSec: 1.0, snapBars: 2.5, silNote: 0.95, prune: 0, skipSec: 0.5, resumeCalm: 2.0, relocD: 0.6, relocTau: 1.5, relocHold: 1.0, relocConc: 0.85, relocNear: 1 };
import { sectionRanges, contentClasses, noteName, guessChord } from './vivo-map.js?v=vivo-4';

// ------------------------------------------------------------------ FFT real (radix-2)
class FFT {
  constructor(n) {
    this.n = n; this.rev = new Uint32Array(n); const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); this.rev[i] = r; }
    this.cos = new Float64Array(n / 2); this.sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / n); this.sin[i] = -Math.sin(2 * Math.PI * i / n); }
    this.re = new Float64Array(n); this.im = new Float64Array(n);
  }
  /** x: Float32Array(n) → magnitudes Float32Array(n/2+1) */
  mag(x, out) {
    const { n, re, im, rev } = this;
    for (let i = 0; i < n; i++) { re[rev[i]] = x[i]; im[rev[i]] = 0; }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half, tr = re[b] * this.cos[k] - im[b] * this.sin[k], ti = re[b] * this.sin[k] + im[b] * this.cos[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let i = 0; i <= n / 2; i++) out[i] = Math.hypot(re[i], im[i]);
    return out;
  }
}

// ------------------------------------------------------------------ rasgos causales
export class FeatureExtractor {
  constructor(sampleRate, { fmin = 75, fmax = 2500, nfft = 2048, hop = 512, smoothSec = TUNE.smooth } = {}) {
    this.D = sampleRate >= 88200 ? 4 : sampleRate >= 32000 ? 2 : 1; this.rate = sampleRate / this.D;
    this.nfft = nfft; this.hop = hop; this.fps = this.rate / hop;
    // FIR paso bajo para diezmar (ventana de Blackman, 31 coeficientes, corte 0,42·Nyquist del destino)
    const T = 31; this.fir = new Float32Array(T); const fc = 0.42 / this.D;
    for (let i = 0; i < T; i++) { const m = i - (T - 1) / 2, w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / (T - 1)) + 0.08 * Math.cos(4 * Math.PI * i / (T - 1)); this.fir[i] = w * (m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m)); }
    const sum = this.fir.reduce((a, b) => a + b, 0); for (let i = 0; i < T; i++) this.fir[i] /= sum;
    this.hist = new Float32Array(T); this.hpos = 0; this.phase = 0;
    this.buf = new Float32Array(nfft); this.w = 0; this.fill = 0; this.sinceHop = 0; this.samples = 0;
    this.win = new Float32Array(nfft); for (let i = 0; i < nfft; i++) this.win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / nfft);
    this.fft = new FFT(nfft); this.frame = new Float32Array(nfft); this.S = new Float32Array(nfft / 2 + 1); this.L = new Float32Array(nfft / 2 + 1); this.Lprev = new Float32Array(nfft / 2 + 1);
    // croma con asignación SUAVE: cada bin reparte su energía entre las clases de altura que cubre su ancho
    // real (a 22 kHz y 2048 puntos un bin mide ~11 Hz: más de un semitono por debajo de ~180 Hz). Los
    // fundamentales graves mal resueltos pesan menos; sus armónicos llevan la información.
    this.bins = []; const df = this.rate / nfft;
    for (let k = 1; k <= nfft / 2; k++) {
      const f = k * df; if (f < fmin || f > fmax) continue;
      const m = 69 + 12 * Math.log2(f / 440), half = Math.max(0.5, 6 * Math.log2((f + df / 2) / Math.max(1, f - df / 2)));
      const w = (f < 1200 ? 1 : 0.5) * Math.min(1, f / TUNE.lowHz);
      if (!TUNE.soft) { this.bins.push([k, ((Math.round(m) % 12) + 12) % 12, (f < 1200 ? 1 : 0.5)]); continue; }
      const lo = Math.floor(m - half + 0.5), hi = Math.ceil(m + half - 0.5); let tot = 0; const parts = [];
      for (let p = lo; p <= hi; p++) { const ov = Math.max(0, Math.min(m + half, p + 0.5) - Math.max(m - half, p - 0.5)); if (ov > 0) { parts.push([((p % 12) + 12) % 12, ov]); tot += ov; } }
      for (const [pc, ov] of parts) this.bins.push([k, pc, w * ov / tot]);
    }
    this.g = Math.exp(-1 / (smoothSec * this.fps)); this.acc = new Float32Array(12); this.started = false;
    this.fluxMax = 1e-6; this.prevFlux = 0; this.lastOnset = -99; this.k = 0; this.levelMax = -60; this.silentFor = 0;
  }
  /** Devuelve los frames completos con este bloque. */
  push(x, out = []) {
    const T = this.fir.length;
    for (let i = 0; i < x.length; i++) {
      this.hist[this.hpos] = x[i]; this.hpos = (this.hpos + 1) % T; this.samples++;
      if (++this.phase < this.D) continue; this.phase = 0;
      let y = 0; for (let j = 0; j < T; j++) y += this.fir[j] * this.hist[(this.hpos + j) % T];
      this.buf[this.w] = y; this.w = (this.w + 1) % this.nfft; if (this.fill < this.nfft) this.fill++;
      if (this.fill === this.nfft && ++this.sinceHop >= this.hop) { this.sinceHop = 0; out.push(this.analyze()); }
    }
    return out;
  }
  analyze() {
    const { nfft, S, L, Lprev } = this;
    let e = 0; for (let i = 0; i < nfft; i++) { const v = this.buf[(this.w + i) % nfft]; this.frame[i] = v * this.win[i]; e += v * v; }
    this.fft.mag(this.frame, S);
    const rmsDb = 10 * Math.log10(e / nfft + 1e-12);
    let flux = 0; for (let k = 0; k < S.length; k++) { L[k] = Math.log1p(100 * S[k]); const d = L[k] - Lprev[k]; if (d > 0) flux += d; }
    const c = new Float32Array(12), oc = this.ocAcc || (this.ocAcc = new Float32Array(12));
    for (let i = 0; i < 12; i++) oc[i] *= 0.5;
    for (const [k, pc, w] of this.bins) { c[pc] += w * Math.sqrt(S[k]); const d = L[k] - Lprev[k]; if (d > 0) oc[pc] += w * d; }
    Lprev.set(L);
    // croma de ATAQUES (energía nueva por clase de altura): distingue la nota atacada aunque sigan sonando las anteriores
    const ochroma = new Float32Array(12); { let m = 0, n = 0; for (let i = 0; i < 12; i++) m += oc[i]; m /= 12; for (let i = 0; i < 12; i++) { ochroma[i] = oc[i] - m; n += ochroma[i] ** 2; } n = Math.sqrt(n) + 1e-9; for (let i = 0; i < 12; i++) ochroma[i] /= n; }
    const g = this.k === 0 ? 0 : this.g; for (let i = 0; i < 12; i++) this.acc[i] = g * this.acc[i] + (1 - g) * c[i];
    const chroma = new Float32Array(12); let mean = 0; for (let i = 0; i < 12; i++) mean += this.acc[i]; mean /= 12;
    let nrm = 0; for (let i = 0; i < 12; i++) { chroma[i] = this.acc[i] - mean; nrm += chroma[i] ** 2; } nrm = Math.sqrt(nrm) + 1e-9; for (let i = 0; i < 12; i++) chroma[i] /= nrm;
    this.fluxMax = Math.max(flux, this.fluxMax * 0.995); const fluxN = flux / this.fluxMax;
    this.levelMax = Math.max(rmsDb, this.levelMax - 0.5 / this.fps * 1);
    const silent = rmsDb < Math.max(-70, this.levelMax - TUNE.silenceDb);
    // ataque: cruce ascendente del umbral con 70 ms de período refractario (sin anticipación: causal)
    let onset = 0;
    if (!silent && fluxN > TUNE.onsetThr && fluxN > this.prevFlux && this.k - this.lastOnset >= Math.round(0.07 * this.fps)) { onset = 1; this.lastOnset = this.k; }
    else if (!silent && fluxN > TUNE.weakThr && fluxN > this.prevFlux * 1.3 && this.k - this.lastOnset >= Math.round(0.07 * this.fps)) onset = TUNE.weakVal;
    this.prevFlux = fluxN;
    // crédito de ataque que dura ~80 ms: el croma de la nota nueva tarda en dominar la ventana
    this.onsetWin = Math.max(onset, (this.onsetWin || 0) * TUNE.onsetDecay);
    this.silentFor = silent ? this.silentFor + 1 / this.fps : 0;
    const t = this.samples / (this.rate * this.D);
    this.k++;
    return { k: this.k - 1, t, fps: this.fps, chroma, ochroma, craw: c, flux: fluxN, onset: this.onsetWin, onsetRaw: onset, rmsDb, silent, silentFor: this.silentFor };
  }
}

// ------------------------------------------------------------------ referencia (cadena de eventos)
const HARM = [[0, 1.0], [7, 0.35], [4, 0.15]];
function templateOf(active) {
  const c = new Float32Array(12);
  for (const [p, w] of active) for (const [h, g] of HARM) c[(p + h) % 12] += g * w;
  let mean = 0; for (let i = 0; i < 12; i++) mean += c[i]; mean /= 12;
  let n = 0; for (let i = 0; i < 12; i++) { c[i] -= mean; n += c[i] ** 2; } n = Math.sqrt(n) + 1e-9;
  for (let i = 0; i < 12; i++) c[i] /= n; return c;
}

export function buildReference(map) {
  const sc = map.score, R = sectionRanges(map), classes = contentClasses(map);
  const notes = [...sc.notes].sort((a, b) => a.q - b.q);
  const ev = [];
  const mStart = sc.measures.map(m => m.q);
  const measureOf = q => { let lo = 0, hi = mStart.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (mStart[mid] <= q + 1e-6) lo = mid; else hi = mid - 1; } return lo; };
  for (const r of R) {
    const first = ev.length;
    if (r.flags?.improvised) {
      ev.push({ q: r.q0, dur: r.q1 - r.q0, kind: 'free', section: r.index, measure: r.m0, notes: [], template: null });
    } else {
      const inSec = notes.filter(n => n.q >= r.q0 - 1e-6 && n.q < r.q1 - 1e-6);
      const onsets = [...new Set(inSec.map(n => Math.round(n.q * 32) / 32))].sort((a, b) => a - b);
      if (!onsets.length || onsets[0] > r.q0 + 1e-6) ev.push({ q: r.q0, dur: 0, kind: 'rest', section: r.index, measure: r.m0, notes: [], template: null });
      onsets.forEach(oq => {
        // silencio entre notas: si todo lo anterior terminó al menos 1/4 de negra antes del ataque
        const last = ev[ev.length - 1];
        if (last && last.section === r.index && last.kind === 'note') {
          const endAll = Math.max(...last.notesAll.map(n => n.q + n.dur));
          if (oq - endAll >= 1) ev.push({ q: endAll, dur: 0, kind: 'rest', section: r.index, measure: measureOf(endAll), notes: [], template: null });
        }
        const at = inSec.filter(n => Math.abs(n.q - oq) < 1 / 64);
        const ringing = notes.filter(n => n.q < oq - 1 / 64 && n.q + n.dur > oq + 0.05);
        // en guitarra las notas suelen seguir sonando aunque la partitura las corte ("let ring"): las
        // notas atacadas en la última negra y media pesan con decaimiento, salvo que haya un silencio escrito
        const recent = notes.filter(n => n.q < oq - 1 / 64 && n.q >= oq - TUNE.ringQ && !(n.q + n.dur > oq + 0.05));
        const active = [...at.map(n => [n.pitch, 1]), ...ringing.map(n => [n.pitch, 0.5]), ...recent.map(n => [n.pitch, TUNE.ringW * Math.exp(-(oq - n.q) / TUNE.ringQ)])];
        ev.push({ q: oq, dur: 0, kind: 'note', section: r.index, measure: measureOf(oq), notes: at, notesAll: [...at, ...ringing], template: templateOf(active), otemplate: templateOf(at.map(n => [n.pitch, 1])) });
      });
    }
    for (let i = first; i < ev.length; i++) ev[i].dur = (i + 1 < ev.length ? ev[i + 1].q : r.q1) - ev[i].q;
    r.e0 = first; r.e1 = ev.length;
    // duraciones dentro de la sección (la última hasta el final de la sección)
    for (let i = first; i < ev.length; i++) ev[i].dur = ((i + 1 < r.e1) ? ev[i + 1].q : r.q1) - ev[i].q;
  }
  // inicio y fin de cada compás en eventos
  const M = sc.measures.length, mFirst = new Int32Array(M).fill(-1), mLast = new Int32Array(M).fill(-1);
  ev.forEach((e, i) => { if (mFirst[e.measure] < 0) mFirst[e.measure] = i; mLast[e.measure] = i; });
  // sucesores permitidos por el mapa (secuencial + repetible + omitible + compás repetido/omitido)
  const succ = ev.map(() => []);
  const add = (i, j, w) => { if (j >= 0 && j < ev.length) succ[i].push([j, w]); };
  ev.forEach((e, i) => {
    const r = R[e.section];
    if (e.kind === 'free') { add(i, r.e1 < ev.length ? r.e1 : i, 1); if (r.flags?.repeatable) add(i, r.e0, 0.3); }
    else if (i === r.e1 - 1) {
      // fin de sección
      const nx = R[e.section + 1];
      if (nx) add(i, nx.e0, 1);
      if (r.flags?.repeatable) add(i, r.e0, 0.6);
      if (nx?.flags?.skippable && R[e.section + 2]) add(i, R[e.section + 2].e0, TUNE.skipSec);
      if (!nx) add(i, i, 1);
    } else {
      if (ev[i + 1].kind === 'rest' && i + 2 < r.e1) { add(i, i + 1, 0.5); add(i, i + 2, 0.5); }   // el silencio escrito puede no existir (nota que sigue sonando)
      else { add(i, i + 1, 1 - TUNE.skip); if (i + 2 < r.e1 && ev[i + 1].kind !== 'rest') add(i, i + 2, TUNE.skip); }
    }
    if (e.kind !== 'free' && mLast[e.measure] === i) {   // compás omitido o repetido (error leve, sin aviso)
      const m = e.measure;
      if (m + 2 < M && mFirst[m + 2] >= 0 && ev[mFirst[m + 2]].section === e.section) add(i, mFirst[m + 2], TUNE.measSkip);
      if (mFirst[m] >= 0 && mFirst[m] !== i) add(i, mFirst[m], TUNE.measSkip);
    }
    const tot = succ[i].reduce((a, b) => a + b[1], 0); for (const s of succ[i]) s[1] /= tot;
  });
  return { events: ev, ranges: R, classes, succ, mFirst, mLast, measures: sc.measures, tempos: sc.tempos };
}

// ------------------------------------------------------------------ observación (enchufable)
/** Modelo de observación por defecto: croma. Un "oído" propio puede reemplazarlo con la misma interfaz. */
export class ChromaObservation {
  constructor({ kappa = TUNE.kappa, restSim = TUNE.restSim, freeSim = 0.25 } = {}) { this.kappa = kappa; this.restSim = restSim; this.freeSim = freeSim; }
  /** Devuelve verosimilitudes por evento (out) y similitud cruda (sim) para la trama f. */
  likelihoods(f, events, out, sim) {
    const k = this.kappa;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (f.silent) { out[i] = e.kind === 'rest' ? 1 : e.kind === 'free' ? 0.85 : TUNE.silNote; sim[i] = NaN; continue; }
      let s;
      if (e.kind === 'note') {
        const T = e.template; s = 0; for (let j = 0; j < 12; j++) s += T[j] * f.chroma[j];
        if (f.onset > 0.2 && f.ochroma) { const O = e.otemplate; let so = 0; for (let j = 0; j < 12; j++) so += O[j] * f.ochroma[j]; const b = TUNE.onsetBeta * Math.min(1, f.onset); s = (1 - b) * s + b * so; }
      }
      else s = e.kind === 'rest' ? this.restSim : this.freeSim;
      sim[i] = s; out[i] = Math.exp(k * (s - 1));
    }
  }
}

// ------------------------------------------------------------------ HMM sobre la cadena de eventos
class ChainHMM {
  // Cada evento tiene K subestados (≈ semicorcheas, máx. 6). Los subestados avanzan con el tiempo TOCADO
  // (en silencio no avanzan) a una velocidad que exige ~60 % de la duración esperada al tempo del músico:
  // impide "adelantarse" saltando repeticiones de un riff. El último subestado espera un ATAQUE sin límite
  // de tiempo: tocar lento o detenerse no cuesta nada.
  constructor(ref, { global = false, pJump = 0.004, minFrac = TUNE.minFrac } = {}) {
    this.ref = ref; this.N = ref.events.length; this.global = global; this.pJump = pJump; this.minFrac = minFrac;
    const ev = ref.events; this.K = new Int32Array(this.N); this.base = new Int32Array(this.N); let S = 0;
    for (let i = 0; i < this.N; i++) { this.K[i] = ev[i].kind === 'note' ? Math.max(1, Math.min(6, Math.round(ev[i].dur * 4))) : 1; this.base[i] = S; S += this.K[i]; }
    this.S = S; this.alpha = new Float64Array(S); this.pred = new Float64Array(S); this.em = new Float64Array(this.N);
    this.starts = []; for (let m = 0; m < ref.mFirst.length; m++) if (ref.mFirst[m] >= 0) this.starts.push(this.base[ref.mFirst[m]]);
    this.seed([[0, 1]]);
  }
  seed(weights) { this.alpha.fill(0); let s = 0; for (const [i, w] of weights) { this.alpha[this.base[i]] += w; s += w; } for (let i = 0; i < this.S; i++) this.alpha[i] /= s || 1; this.marg(); }
  /** a: masa por EVENTO; se coloca en el primer subestado de cada evento. */
  seedArray(a) { this.alpha.fill(0); let s = 0; for (let i = 0; i < this.N; i++) s += a[i]; for (let i = 0; i < this.N; i++) this.alpha[this.base[i]] = a[i] / (s || 1); this.marg(); }
  seedStates(a) { this.alpha.set(a); this.marg(); }
  marg() { const { em, alpha, base, K } = this; for (let i = 0; i < this.N; i++) { let m = 0; for (let k = 0; k < K[i]; k++) m += alpha[base[i] + k]; em[i] = m; } }
  step(f, like, secPerQ, fps) {
    const { alpha, pred, N, ref, base, K } = this; const ev = ref.events;
    // PAUSA: pasado un silencio de ~0,6 s el músico se detuvo (no es un silencio escrito corto): la posición
    // se congela tal cual. Sin esto la masa deriva hacia los silencios escritos (verosimilitud 1 frente a
    // 0,65 de las notas) durante cientos de tramas y, al volver, salta a otra ocurrencia de la sección.
    if (f.silent && f.silentFor > TUNE.pauseSec) { this.logMatch = 0; this.paused = true; return this.em; }
    pred.fill(0);
    // REANUDACIÓN tras una pausa: lo que estaba sonando ya se tocó; lo más probable es que el músico entre
    // con el evento SIGUIENTE (o repita el mismo). Se adelanta la masa una vez, antes de la observación.
    if (this.paused && !f.silent) {
      this.paused = false; const pr = TUNE.resumeAdv; this.calm = Math.round(TUNE.resumeCalm * fps);
      if (pr > 0) {
        for (let i = 0; i < N; i++) {
          if (this.em[i] < 1e-13) continue; const m = this.em[i], succ = ref.succ[i];
          for (let k = 0; k < K[i]; k++) alpha[base[i] + k] *= 1 - pr;
          for (const [j, w] of succ) if (j !== i) pred[base[j]] += m * pr * w;
        }
        for (let i = 0; i < this.S; i++) alpha[i] += pred[i]; pred.fill(0); this.marg();
      }
    }
    const op = f.onset, playing = !f.silent;
    for (let i = 0; i < N; i++) {
      const e = ev[i], succ = ref.succ[i], b = base[i], Ki = K[i];
      if (this.em[i] < 1e-13) continue;
      // avance entre subestados (tiempo tocado)
      const r = playing && Ki > 1 ? Math.min(1, (Ki - 1) / Math.max(1, this.minFrac * e.dur * secPerQ * fps)) : 0;
      for (let k = 0; k < Ki - 1; k++) {
        const a = alpha[b + k]; if (a < 1e-14) continue;
        const early = this.calm > 0 ? 0 : TUNE.early * op;   // tolerancia a tocar mucho más rápido (no justo al retomar)
        pred[b + k] += a * (1 - r - early); pred[b + k + 1] += a * r;
        for (const [j, w] of succ) pred[base[j]] += a * early * w;
      }
      const a = alpha[b + Ki - 1]; if (a < 1e-14) continue;
      let pa;
      const nx = succ.length ? ev[succ[0][0]] : null;
      if (e.kind === 'free') pa = 0.02;
      else if (nx && nx.kind === 'rest' && nx.section === e.section) pa = f.silent ? 0.25 : 0.003 + TUNE.adv * op;
      else if (e.kind === 'rest') pa = f.silent ? 0.002 : 0.02 + 0.7 * op;
      else pa = 0.003 + TUNE.adv * op;
      pred[b + Ki - 1] += a * (1 - pa);
      for (const [j, w] of succ) pred[base[j]] += a * pa * w;
    }
    if (this.calm > 0) this.calm--;
    if (this.global) {
      const jm = this.pJump / this.starts.length; for (let i = 0; i < this.S; i++) pred[i] *= 1 - this.pJump;
      for (const s of this.starts) pred[s] += jm;
    }
    let tot = 0, ml = 0;
    for (let i = 0; i < N; i++) { const L = like[i]; for (let k = 0; k < K[i]; k++) { const j = base[i] + k, v = pred[j] * L; ml += v; alpha[j] = v; tot += pred[j]; } }
    this.logMatch = Math.log(Math.max(ml / (tot || 1), 1e-300));
    if (ml > 0) for (let i = 0; i < this.S; i++) alpha[i] /= ml; else { this.alpha.set(pred); let s2 = 0; for (const v of pred) s2 += v; for (let i = 0; i < this.S; i++) alpha[i] /= s2 || 1; }
    // PODA (solo el seguidor del mapa): los residuos diminutos que viajan por cadenas de saltos "early" no
    // pueden convertirse, amplificados por la verosimilitud, en un salto lejano. Relocalizar es cosa del global.
    if (!this.global && TUNE.prune > 0) { let s3 = 0; for (let i = 0; i < this.S; i++) { if (alpha[i] < TUNE.prune) alpha[i] = 0; s3 += alpha[i]; } if (s3 > 0) for (let i = 0; i < this.S; i++) alpha[i] /= s3; }
    this.marg();
    return this.em;
  }
  /** Pausa en frontera: la masa de las notas del último tramo de cada sección (sin silencios escritos por
   *  delante) pasa al final de la sección. Devuelve la masa movida. */
  snapToSectionEnds(bars) {
    const { alpha, base, K, ref } = this, ev = ref.events; let moved = 0;
    for (const r of ref.ranges) {
      if (r.e1 - r.e0 < 2 || r.flags?.improvised) continue;
      const last = r.e1 - 1, m = ref.measures[ev[last].measure], tailQ = r.q1 - bars * (m?.len || 4), dst = base[last] + K[last] - 1;
      for (let i = last - 1; i >= r.e0 && ev[i].q >= tailQ - 1e-6; i--) {
        if (ev[i].kind !== 'note') break;              // silencio escrito por delante: la pausa puede ser ese silencio
        for (let k = 0; k < K[i]; k++) { const a = alpha[base[i] + k]; if (a > 0) { alpha[dst] += a; alpha[base[i] + k] = 0; moved += a; } }
      }
      if (ev[last].kind === 'note') for (let k = 0; k < K[last] - 1; k++) { const a = alpha[base[last] + k]; alpha[dst] += a; alpha[base[last] + k] = 0; moved += a; }
    }
    this.marg(); return moved;
  }
  argmax() { let b = 0; for (let i = 1; i < this.N; i++) if (this.em[i] > this.em[b]) b = i; return b; }
  massNear(i, lo, hi) { let s = 0; for (let j = Math.max(0, i - lo); j <= Math.min(this.N - 1, i + hi); j++) s += this.em[j]; return s; }
}

// ------------------------------------------------------------------ seguidor completo
export const STATES = { FOLLOW: 'siguiendo', DOUBT: 'dudando', LOST: 'perdido', FROZEN: 'fuera', CONFIRM: 'confirmando' };

export class ScoreFollower {
  constructor(map, opts = {}) {
    this.opts = { warnBars: 1.5, intentBars: 4, confirmBars: 3, warnings: false, relTau: 20, relMax: 0.2, secConc: 0.85, secGap: 0.3, secMin: 1.5, secRate: 0.7, chordTau: 0.3, chordDrop: 0.25, chordHold: 0.8, refractory: 4, stuckAlarm: false, stuckOnsets: 5, stuckSec: 2.0, ...opts };   // stuckAlarm: medido, sube los avisos falsos a 0,85/min → apagado
    this.map = map; this.ref = buildReference(map);
    this.obs = opts.observation || new ChromaObservation(opts.obsOpts || {});
    this.track = new ChainHMM(this.ref); this.glob = new ChainHMM(this.ref, { global: true });
    const N = this.ref.events.length; this.like = new Float64Array(N); this.sim = new Float64Array(N);
    this.secPerQ = 60 / (map.score.tempos[0][1] || 120);
    if (map.calibration?.secPerQ) this.secPerQ = map.calibration.secPerQ;
    if (map.calibration?.templates) this.applyCalibration(map.calibration);
    this.state = STATES.FOLLOW; this.pos = 0; this.lastAdvanceT = 0; this.lastAdvanceQ = 0; this.t = 0;
    this.played = new Set(); this.lastConfident = { pos: 0, t: 0 }; this.snapshot = Float64Array.from(this.track.alpha);
    this.win = []; this.simEma = 0.6; this.warning = null; this.devSince = null; this.lostSince = null; this.frozen = null;
    this.confirmUntil = 0; this.needLocate = false; this.progressQ = -1; this.progressT = 0; this.onsetsSinceProgress = 0; this.onsetT = 0; this.evOnsetT = 0; this.cpuMs = 0; this.frames = 0; this.globalRun = false;
  }
  setObservationModel(m) { this.obs = m; }
  applyCalibration(c) {
    const T = c.templates; if (!T || T.length !== this.ref.events.length * 12) return;
    this.ref.events.forEach((e, i) => { if (e.kind !== 'note') return; const t = new Float32Array(12); let m = 0, n = 0; for (let j = 0; j < 12; j++) { t[j] = 0.5 * e.template[j] + 0.5 * T[i * 12 + j]; m += t[j]; } m /= 12; for (let j = 0; j < 12; j++) { t[j] -= m; n += t[j] ** 2; } n = Math.sqrt(n) + 1e-9; for (let j = 0; j < 12; j++) t[j] /= n; e.template = t; });
  }
  barSec() { const m = this.ref.measures[this.ref.events[this.pos]?.measure ?? 0]; return (m?.len || 4) * this.secPerQ; }
  sectionOf(i) { return this.ref.events[i]?.section ?? 0; }

  // -------------------------------------------- comandos del músico
  freeze() { if (this.state === STATES.FROZEN) return; this.frozen = { pos: this.pos, t: this.t }; this.state = STATES.FROZEN; this.warning = null; }
  resume() {
    if (!this.frozen) return;
    const p = this.frozen.pos, ev = this.ref.events, m = ev[p].measure, back = this.ref.mFirst[Math.max(0, m - 1)];
    const fwdM = Math.min(this.ref.measures.length - 1, m + 3); const fwd = this.ref.mLast[fwdM] >= 0 ? this.ref.mLast[fwdM] : ev.length - 1;
    const w = []; for (let i = Math.max(0, back); i <= fwd; i++) w.push([i, i === p ? 8 : i > p ? 1 : 0.5]);
    this.track.seed(w); this.pos = p; this.progressQ = -1; this.progressT = this.t; this.frozen = null; this.state = STATES.CONFIRM; this.confirmUntil = null; this.needLocate = false; this.win = []; this.simEma = 0.5;
  }
  jumpToSection(k) {
    const r = this.ref.ranges[k]; if (!r) return;
    this.track.seed([[r.e0, 6], [Math.min(r.e1 - 1, r.e0 + 1), 1]]); this.pos = r.e0; this.progressQ = -1; this.progressT = this.t; this.frozen = null;
    this.state = STATES.CONFIRM; this.confirmUntil = null; this.needLocate = false; this.warning = null; this.devSince = null; this.lostSince = null; this.win = [];
  }
  acceptDeviation() { // "¿Seguir por aquí?"
    if (!this.warning?.globalPos && this.warning?.globalPos !== 0) return;
    this.relocateFromGlobal(this.lastConfident.pos); this.warning = null; this.devSince = null;
  }

  /** Relocaliza el seguidor del mapa desde el modelo global; entre ocurrencias idénticas prefiere la siguiente no tocada. */
  relocateFromGlobal(fromPos, near = false) {
    const g = this.glob.em, R = this.ref.ranges, cls = this.ref.classes;
    const massBySec = R.map(r => { let s = 0; for (let i = r.e0; i < r.e1; i++) s += g[i]; return s; });
    const byClass = new Map(); R.forEach((r, k) => byClass.set(cls[k], (byClass.get(cls[k]) || 0) + massBySec[k]));
    const best = [...byClass.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const fromSec = this.sectionOf(fromPos);
    const cands = R.filter((r, k) => cls[k] === best);
    let pick = cands.find(r => r.index >= fromSec && !this.played.has(r.index)) || cands.find(r => r.index >= fromSec) || cands[cands.length - 1];
    if (near) { // proactiva: la ocurrencia más cercana a la posición actual del mapa (sin saltar hacia atrás más de una sección)
      const cur = this.sectionOf(this.pos); pick = cands.reduce((b, r) => { const dr = r.index - cur, db = b.index - cur; const cost = x => x >= -1 ? Math.abs(x) : 99 + Math.abs(x); return cost(dr) < cost(db) ? r : b; }, cands[0]);
    }
    // la distribución global de toda la clase se proyecta sobre la ocurrencia elegida (mismo contenido = mismo desplazamiento)
    const seed = new Float64Array(this.ref.events.length);
    for (const r of cands) for (let i = r.e0; i < r.e1; i++) { const j = pick.e0 + (i - r.e0); if (j < pick.e1) seed[j] += g[i]; }
    this.track.seedArray(seed); this.pos = this.track.argmax(); this.state = STATES.DOUBT; this.lostSince = null; this.win = []; this.simEma = 0.5;
    return pick.index;
  }

  // -------------------------------------------- una trama de audio
  step(f) {
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    this.t = f.t; this.frames++; this.lastF = f;
    const ev = this.ref.events;
    this.obs.likelihoods(f, ev, this.like, this.sim);
    if (f.onsetRaw >= 1) this.onsetT = f.t;
    // el modelo global solo corre si hace falta (sospecha de desvío o pérdida), para ahorrar CPU
    const needGlobal = this.state !== STATES.FROZEN && (this.opts.alwaysGlobal || this.opts.warnings || TUNE.relocD > 0 || this.globalRun || this.simEma < 0.55 || this.state === STATES.LOST || this.state === STATES.DOUBT || !!this.warning);
    if (needGlobal) { if (!this.globalRun) { this.glob.seedArray(Array.from(this.track.em, v => v + 1e-4)); this.globalRun = true; } this.glob.step(f, this.like, this.secPerQ, f.fps || 46.875); }
    if (this.state === STATES.FROZEN) { this.cpuMs += (typeof performance !== 'undefined' ? performance : Date).now() - t0; return this.report(f); }
    // PAUSA EN FRONTERA: el músico se detuvo más de ~1 s cerca del final de una sección. Lo normal es que la
    // sección haya terminado (el seguidor puede ir unos tiempos atrasado): la posición pasa al final de la
    // sección para que el conductor pre-arme en el silencio y, al volver, se entre en la sección siguiente.
    if (f.silent && f.silentFor > TUNE.snapSec && !this.snapped && TUNE.snapBars > 0) { this.snapped = true; this.track.snapToSectionEnds(TUNE.snapBars); }
    if (!f.silent) this.snapped = false;
    const devFrozen = false;   // durante un aviso el seguidor del mapa sigue corriendo: la escena sigue al mapa, no al error
    if (!devFrozen) this.track.step(f, this.like, this.secPerQ, f.fps || 46.875);
    const prev = this.pos; let a = this.track.argmax();
    // sección por MASA posterior con histéresis: un pico aislado no cambia la sección informada
    {
      const R = this.ref.ranges, al = this.track.em; let best = -1, bm = 0, curM = 0;
      for (const r of R) { let m = 0; for (let i = r.e0; i < r.e1; i++) m += al[i]; if (m > bm) { bm = m; best = r.index; } if (r.index === this.curSec) curM = m; }
      if (this.curSec == null || best === this.curSec || bm > 0.7 || curM < 0.2) this.curSec = best;
      if (ev[a].section !== this.curSec) { const r = R[this.curSec]; let b = r.e0; for (let i = r.e0; i < r.e1; i++) if (al[i] > al[b]) b = i; a = b; }
    }
    // similitud esperada bajo el posterior (calidad de seguimiento) y concentración
    if (!f.silent) {
      let s = 0, w = 0; for (let i = Math.max(0, a - 6); i <= Math.min(ev.length - 1, a + 6); i++) if (!Number.isNaN(this.sim[i])) { s += this.track.em[i] * this.sim[i]; w += this.track.em[i]; }
      const sNow = w > 0 ? s / w : 0.5, g = Math.exp(-1 / (Math.max(1.2, this.barSec()) * 43)); this.sNow = sNow;
      this.simEma = g * this.simEma + (1 - g) * sNow;
      this.win.push([f.t, this.track.logMatch, needGlobal ? this.glob.logMatch : this.track.logMatch]);
    }
    const W = Math.max(2.5, this.opts.warnBars * this.barSec());
    while (this.win.length && this.win[0][0] < f.t - W) this.win.shift();
    const e = ev[a]; const barEv = Math.max(4, (this.ref.mLast[e.measure] - this.ref.mFirst[e.measure]) + 1);
    const conc = this.track.massNear(a, barEv, barEv);
    if (!devFrozen) {
      // tempo: regresión (tiempo ↔ negras) sobre los últimos avances seguros; una pausa reinicia la ventana
      if (!TUNE.tempoReg) {
        if (a > prev && ev[a].section === ev[prev].section && conc > 0.6) {
          const dq = ev[a].q - ev[prev].q, dt = f.t - this.evOnsetT;
          if (dq >= 0.125 && dq <= 4 && dt > 0.05 && f.silentFor === 0) { const r = dt / dq; if (r > 0.12 && r < 2.5) this.secPerQ = 0.88 * this.secPerQ + 0.12 * r; }
        }
      }
      if (f.silentFor > 0.6) this.tq = [];
      if (a > prev && a - prev <= 2 && conc > 0.6 && f.t - this.onsetT < 0.15 && this.onsetT !== this.lastTq) {
        this.lastTq = this.onsetT; (this.tq ||= []).push([this.onsetT, ev[a].q]); while (this.tq.length > 16) this.tq.shift();
        const P = this.tq; if (P.length >= 6 && P[P.length - 1][1] - P[0][1] >= 2) {
          let mt = 0, mq = 0; for (const [t, q] of P) { mt += t; mq += q; } mt /= P.length; mq /= P.length;
          let num = 0, den = 0; for (const [t, q] of P) { num += (q - mq) * (t - mt); den += (q - mq) ** 2; }
          const r = den > 0 ? num / den : 0; if (r > 0.12 && r < 2.5) { this.shownSpq = this.shownSpq ? 0.8 * this.shownSpq + 0.2 * r : r; if (TUNE.tempoReg) this.secPerQ = 0.8 * this.secPerQ + 0.2 * r; }
        }
      }
      if (a !== prev) this.evOnsetT = f.t;
      this.pos = a;
      if (ev[a].q >= (this.progressQ ?? -1) + 1) { this.progressQ = ev[a].q; this.progressT = f.t; this.onsetsSinceProgress = 0; }
      else if (ev[a].q < (this.progressQ ?? 0) - 8) { this.progressQ = ev[a].q; this.progressT = f.t; this.onsetsSinceProgress = 0; }
      if (f.onsetRaw >= 1) this.onsetsSinceProgress = (this.onsetsSinceProgress || 0) + 1;
    }
    // ---- estados de confianza
    const playingSec = this.win.length ? this.win[this.win.length - 1][0] - this.win[0][0] : 0;
    if (this.state === STATES.CONFIRM) {
      if (this.confirmUntil == null && !f.silent) this.confirmUntil = f.t + this.opts.confirmBars * this.barSec();
      if (conc > 0.8 && this.simEma > 0.55 && this.win.length > 20) this.state = STATES.FOLLOW;
      else if (this.confirmUntil != null && f.t > this.confirmUntil) this.needLocate = true;
    } else if (!devFrozen) {
      const lost = this.simEma < 0.32 && playingSec >= W * 0.9;
      if (lost) { if (this.lostSince == null) this.lostSince = f.t; }
      else this.lostSince = null;
      if (this.lostSince != null && f.t - this.lostSince > 0.5) this.state = STATES.LOST;
      else if (this.state === STATES.LOST) { if (this.simEma > 0.5) this.state = STATES.DOUBT; }
      else this.state = conc > 0.75 && this.simEma > 0.5 ? STATES.FOLLOW : STATES.DOUBT;
    }
    if (this.state === STATES.FOLLOW) {
      this.lastConfident = { pos: this.pos, t: f.t };
      if (this.frames % 8 === 0) this.snapshot.set(this.track.alpha);
      const s = ev[this.pos].section; for (let k = 0; k < s; k++) if (!this.played.has(k) && this.lastSec != null && this.lastSec >= k) this.played.add(k);
      this.lastSec = s;
    }
    // ---- relocalización (c): perdido → cuando el global se concentra, se vuelve a la ocurrencia que corresponde
    if (this.state === STATES.LOST && needGlobal) {
      const ga = this.glob.argmax(), gconc = this.glob.massNear(ga, barEv, barEv);
      const ok = gconc > 0.7 && this.lastGlobalOk != null && f.t - this.lastGlobalOk > Math.max(1.5, this.barSec());
      if (gconc > 0.7) { if (this.lastGlobalOk == null) this.lastGlobalOk = f.t; } else this.lastGlobalOk = null;
      if (ok) { this.relocateFromGlobal(this.lastConfident.pos); this.lastGlobalOk = null; this.relocations = (this.relocations || 0) + 1; }
    }
    // ---- relocalización PROACTIVA (tempo libre): el mapa no se declara perdido, pero el modelo global explica
    // el audio claramente mejor de forma sostenida y está concentrado (plegando ocurrencias idénticas)
    if (TUNE.relocD > 0 && needGlobal && !f.silent && this.state !== STATES.CONFIRM) {
      const dd = this.glob.logMatch - this.track.logMatch, gR = Math.exp(-1 / (TUNE.relocTau * (f.fps || 46.875)));
      this.relocEma = this.relocEma == null ? 0 : gR * this.relocEma + (1 - gR) * dd;
      const ga = this.glob.argmax(), far = Math.abs(ev[ga].q - ev[this.pos].q) > 2;
      const cls = this.ref.classes, mS = ev[this.pos].section, gS = ev[ga].section;
      // con los avisos activos, material de OTRA clase de contenido es un posible error del músico: se avisa, no se relocaliza
      const otherClass = cls[gS] !== cls[mS] && cls[gS] !== cls[Math.min(this.ref.ranges.length - 1, mS + 1)];
      const cand = this.relocEma > TUNE.relocD && far && this.foldedConc(ga) > TUNE.relocConc && !(this.opts.warnings && otherClass);
      if (cand) { if (this.relocSince == null) this.relocSince = f.t; } else this.relocSince = null;
      if (this.relocSince != null && f.t - this.relocSince > TUNE.relocHold && !this.warning) {
        this.relocateFromGlobal(this.lastConfident.pos, TUNE.relocNear > 0); this.relocSince = null; this.relocEma = 0; this.relocations = (this.relocations || 0) + 1; this.proRelocs = (this.proRelocs || 0) + 1;
      }
    }
    this.detectDeviation(f, needGlobal);
    if (!needGlobal && this.globalRun && this.simEma > 0.6 && !this.warning) this.globalRun = false;
    this.cpuMs += (typeof performance !== 'undefined' ? performance : Date).now() - t0;
    return this.report(f);
  }

  // -------------------------------------------- avisos de error del músico (BETA, apagados por defecto)
  // Dos detectores medidos sobre Guitar-TECHS (INFORME vivo2 §3):
  //  * SECCIÓN equivocada: racha sostenida (≥ 1,5 s tocados) en la que el modelo GLOBAL, plegando las
  //    ocurrencias idénticas, está concentrado en material de OTRA clase de contenido (ni la sección del
  //    mapa ni la siguiente) y explica el audio claramente mejor (≥ 0,7 nats/trama de media).
  //  * NOTAS/ACORDE equivocados: la similitud en la posición del mapa cae de golpe (EMA de 0,3 s) 0,25 por
  //    debajo de su línea base durante 0,8 s tocados.
  //  * Compuerta de FIABILIDAD: si a largo plazo (τ 20 s) el global explica sistemáticamente mejor que el
  //    mapa, el seguidor no es fiable en esta toma y NO se avisa (sería ruido).
  // La sección anunciada es la del MAPA (lo que corresponde), nunca la del error.
  foldedConc(ga) {
    const R = this.ref.ranges, cl = this.ref.classes, ev = this.ref.events, e = ev[ga], o = ga - R[e.section].e0, g = this.glob.em; let m = 0;
    for (let k = 0; k < R.length; k++) { if (cl[k] !== cl[e.section]) continue; const q = R[k]; for (let j = Math.max(q.e0, q.e0 + o - 6); j <= Math.min(q.e1 - 1, q.e0 + o + 6); j++) m += g[j]; }
    return m;
  }
  detectDeviation(f, needGlobal) {
    const W = this.opts;
    if (!W.warnings) { this.warning = null; this.devSince = null; return; }
    if (this.state === STATES.CONFIRM || this.state === STATES.FROZEN) { this.warning = null; this.devSince = null; this.secRun = null; this.lowFor = 0; return; }
    if (!needGlobal || f.silent) return;
    const ev = this.ref.events, cls = this.ref.classes, R = this.ref.ranges, fps = f.fps || 46.875;
    const d = this.glob.logMatch - this.track.logMatch;
    const gL = Math.exp(-1 / (W.relTau * fps)); this.relD = this.relD == null ? 0 : gL * this.relD + (1 - gL) * d;
    const gF = Math.exp(-1 / (W.chordTau * fps));
    if (this.sNow != null) { this.fastSim = this.fastSim == null ? this.sNow : gF * this.fastSim + (1 - gF) * this.sNow; this.baseSim = this.baseSim == null ? 0.7 : 0.998 * this.baseSim + 0.002 * this.sNow; }
    const reliable = (this.relAtRun ?? this.relD) < W.relMax;
    // --- sección equivocada
    const ga = this.glob.argmax(), gSec = ev[ga].section, mSec = ev[this.pos].section;
    const fc = this.foldedConc(ga);
    const diff = fc > W.secConc && cls[gSec] !== cls[mSec] && cls[gSec] !== cls[Math.min(R.length - 1, mSec + 1)];
    if (diff && (!this.secRun || cls[gSec] === this.secRun.cls)) {
      if (!this.secRun) this.secRun = { t0: f.t, cls: cls[gSec], sd: 0, n: 0, rel: this.relD };
      this.secRun.sd += d; this.secRun.n++; this.secRun.last = f.t; this.secRun.g = ga;
    } else if (this.secRun && f.t - this.secRun.last > W.secGap) this.secRun = null;
    const r = this.secRun;
    const secAlarm = r && f.t - r.t0 >= W.secMin && r.sd / Math.max(1, r.n) >= W.secRate && r.rel < W.relMax;
    // --- notas / acorde equivocado
    this.lowFor = (this.fastSim != null && this.fastSim < this.baseSim - W.chordDrop) ? (this.lowFor || 0) + 1 / fps : 0;
    const chordAlarm = this.lowFor > W.chordHold && this.relD < W.relMax;
    // --- atascado al FINAL de una sección: el músico sigue atacando notas pero no entra en la siguiente
    // (p. ej. repite el verso en lugar del coro). Lo que corresponde es la sección SIGUIENTE.
    const curR = R[mSec], atEnd = ev[this.pos].measure >= curR.m1 - 1 && !!R[mSec + 1];
    const stuck = atEnd && this.onsetsSinceProgress >= W.stuckOnsets && f.t - this.progressT > Math.max(W.stuckSec, this.barSec());
    const stuckAlarm = W.stuckAlarm && stuck && fc > W.secConc && cls[gSec] !== cls[mSec + 1] && this.relD < W.relMax;
    this.dbg = { d, rel: this.relD, fc, fast: this.fastSim, base: this.baseSim, run: r ? f.t - r.t0 : 0 };
    // lo que corresponde AHORA: la posición del mapa o, si está en el último compás de su sección, la siguiente
    let expectedNow = atEnd ? R[mSec + 1].e0 : this.pos;
    if (this.warning && ev[expectedNow].section < ev[this.warning.expectedPos].section) expectedNow = this.warning.expectedPos;   // no retrocede durante el aviso
    if (secAlarm || chordAlarm || stuckAlarm) {
      if (!this.warning && f.t - (this.lastWarnEnd ?? -99) > W.refractory) {
        this.warning = { kind: secAlarm || stuckAlarm ? 'seccion' : 'notas', since: f.t, expectedPos: expectedNow, globalPos: ga, globalSection: gSec };
        this.devSince = f.t; this.warnCount = (this.warnCount || 0) + 1;
      } else if (this.warning) { this.warning.globalPos = ga; this.warning.globalSection = gSec; if (secAlarm || stuckAlarm) this.warning.kind = 'seccion'; }
      this.okSince = null;
    }
    if (this.warning) {
      // el aviso sigue a la posición del MAPA (lo que corresponde ahora)
      this.warning.expectedPos = expectedNow;
      this.warning.offer = f.t - this.devSince > W.intentBars * this.barSec();
      const back = !secAlarm && !chordAlarm && !stuckAlarm && (this.fastSim ?? 1) > this.baseSim - W.chordDrop / 2 && !(r && f.t - r.t0 >= W.secMin / 2);
      if (back) { if (this.okSince == null) this.okSince = f.t; if (f.t - this.okSince > 1) { this.warning = null; this.devSince = null; this.lastWarnEnd = f.t; this.secRun = null; this.lowFor = 0; } }
      else this.okSince = null;
    }
  }

  // -------------------------------------------- estado para la UI y el conductor
  report(f) {
    const ev = this.ref.events, pos = this.frozen ? this.frozen.pos : this.pos, e = ev[pos], R = this.ref.ranges;
    const sec = R[e.section], meas = this.ref.measures[e.measure];
    const elapsed = Math.max(0, f.t - this.evOnsetT);
    const qNow = e.q + Math.min(e.dur, elapsed / this.secPerQ);
    return {
      t: f.t, pos, q: e.q, qNow, measure: e.measure, measureLabel: meas.label, section: e.section, sectionName: sec.name,
      sectionMeasure: e.measure - sec.m0 + 1, sectionMeasures: sec.m1 - sec.m0, kind: e.kind,
      state: this.state, needLocate: this.needLocate, secPerQ: this.secPerQ, bpm: 60 / this.secPerQ, bpmShown: this.shownSpq ? 60 / this.shownSpq : null,
      silent: f.silent, silentFor: f.silentFor, onset: f.onset, conf: this.simEma,
      warning: this.warning ? { ...this.warning, expectedSection: ev[this.warning.expectedPos].section, expectedMeasure: ev[this.warning.expectedPos].measure } : null,
      frozen: !!this.frozen,
    };
  }
  /** Próximos eventos a mostrar (nota/acorde, cuerda y traste si existen). */
  upcoming(pos, n = 8) {
    const ev = this.ref.events, out = [];
    for (let i = pos; i < ev.length && out.length < n; i++) {
      const e = ev[i]; if (e.kind !== 'note') continue;
      const ps = e.notes.map(x => x.pitch);
      out.push({ i, q: e.q, measure: e.measure, chord: ps.length > 1 ? guessChord(ps) : null, notes: e.notes.map(x => ({ name: noteName(x.pitch), string: x.string, fret: x.fret })) });
    }
    return out;
  }
}

/** Calibración con una toma de ensayo grabada CON CLIC al tempo de la partitura: cada evento cae en
 *  q·60/bpm + desfase. El desfase se busca maximizando la coincidencia de croma (−1…+4 s). */
export function calibrateWithClick(map, samples, sampleRate, opts = {}) {
  const fe = new FeatureExtractor(sampleRate, opts.features || {}), ref = buildReference(map), frames = fe.push(samples);
  const bpm = opts.bpm || map.score.tempos[0][1], spq = 60 / bpm, ev = ref.events, N = ev.length;
  const evAt = t => { const q = t / spq; let lo = 0, hi = N - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ev[mid].q <= q) lo = mid; else hi = mid - 1; } return lo; };
  let best = 0, bestS = -1e9;
  for (let off = -1; off <= 4; off += 0.02) { let s = 0; for (let k = 0; k < frames.length; k += 3) { const f = frames[k]; if (f.silent) continue; const e = ev[evAt(f.t - 0.05 - off)]; if (e?.kind === 'note') for (let j = 0; j < 12; j++) s += e.template[j] * f.chroma[j]; } if (s > bestS) { bestS = s; best = off; } }
  const acc = new Float64Array(N * 12), cnt = new Float64Array(N);
  for (const f of frames) { if (f.silent) continue; const t = f.t - 0.05 - best; if (t < 0) continue; const i = evAt(t); if (ev[i].kind !== 'note' || t / spq > ev[i].q + ev[i].dur) continue; for (let j = 0; j < 12; j++) acc[i * 12 + j] += f.chroma[j]; cnt[i]++; }
  const templates = new Array(N * 12).fill(0);
  ev.forEach((e, i) => { for (let j = 0; j < 12; j++) templates[i * 12 + j] = cnt[i] ? +(acc[i * 12 + j] / cnt[i]).toFixed(4) : (e.template ? +e.template[j].toFixed(4) : 0); });
  return { templates, secPerQ: spq, offset: best, covered: cnt.filter(x => x > 0).length / Math.max(1, ev.filter(e => e.kind === 'note').length), mode: 'clic', createdAt: new Date().toISOString() };
}

/** Calibración con una toma de ensayo SIN clic: el propio seguidor alinea y se aprenden las plantillas. */
export function calibrateFromTake(map, samples, sampleRate) {
  const fe = new FeatureExtractor(sampleRate), fol = new ScoreFollower({ ...map, calibration: null });
  const N = fol.ref.events.length, acc = new Float64Array(N * 12), cnt = new Float64Array(N);
  const frames = fe.push(samples);
  for (const f of frames) {
    const st = fol.step(f);
    if (st.state === STATES.FOLLOW && !f.silent && fol.ref.events[st.pos].kind === 'note') { for (let j = 0; j < 12; j++) acc[st.pos * 12 + j] += f.chroma[j]; cnt[st.pos]++; }
  }
  const templates = new Array(N * 12).fill(0);
  fol.ref.events.forEach((e, i) => { for (let j = 0; j < 12; j++) templates[i * 12 + j] = cnt[i] ? +(acc[i * 12 + j] / cnt[i]).toFixed(4) : (e.template ? +e.template[j].toFixed(4) : 0); });
  const covered = cnt.filter(x => x > 0).length / Math.max(1, fol.ref.events.filter(e => e.kind === 'note').length);
  return { templates, secPerQ: fol.secPerQ, covered, createdAt: new Date().toISOString() };
}
