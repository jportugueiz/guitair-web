import {studioViews} from '../studio-views.js?v=117';
import {createStudioEQ} from './studio-eq.js?v=eq81';
// GuitAIr Studio PRO · estación de grabación multipista en el navegador.
// Sesión con tempo y cuadrícula; pistas de audio, buses auxiliares y VCA; grabación (micro/interfaz o pedalera GuitAIr)
// con cuenta previa, metrónomo, punch, grabación en ciclo con tomas y comping por barrido; edición no destructiva con
// fundidos cruzados automáticos; automatización con carriles, puntos y curvas (Read/Touch/Latch); mezclador con la
// tira de canal del motor BENZAI AUDIO (EQ SVF + compresor con sidechain, WASM), envíos pre/post, grupos y VCA; master
// con limitador de pico verdadero BENZAI, medición EBU R128 completa, espectro, goniómetro, correlación y referencia A/B
// con volumen igualado; exportación WAV/BWF, FLAC y MP3 de mezcla, stems y regiones. La sesión se guarda sola.
import { listTakes, loadAudio, saveAudio, saveSession, saveProject, loadProject, deleteAudio, channel } from './studio-store.js?v=117';
import { CATALOG, newInsert, defaults as fxDefaults, buildInserts, communityLibrary, currentPedalboard, ampChoices } from './studio-plugins.js?v=118';
import { desktopToken, vst3List, vst3Editor, vst3Render } from './studio-vst3.js?v=studio-pro-7';
import { knobLayers, installSkin } from './studio-skin.js?v=studio-pro-7';
import { loadBenzai, createStrip, createLimiter, createFx, eqDefaults, compDefaults, dbToPos, posToDb, formatDb, dbGain, OFF_DB } from './studio-benzai.js?v=118';
import * as A from './studio-auto.js?v=ain-50';
import { wavOf, flacOf, mp3Of } from './studio-codecs.js?v=studio-pro-7';
import { drawWave, forget as forgetPeaks } from './studio-peaks.js?v=studio-pro-7';
import { createAnalysis } from './studio-analysis.js?v=studio-pro-7';
import { stopExcerpt, initPractice, inPractice, savedPracticeSettings, endPracticeIfActive } from './studio-practice.js?v=245';
import { initAInstein } from './studio-ainstein.js?v=ain-50';
installSkin();

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const g2db = g => g > 0 ? 20 * Math.log10(g) : -Infinity;
const db2g = d => Math.pow(10, d / 20);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const COLORS = ['#B8FF3C', '#38E1FF', '#FFC23D', '#A56BFF', '#FF6FB5', '#FF8A3D', '#4DE0C8', '#7BB6FF', '#FF5A4E', '#C07BFF'];
// The timeline canvas and sticky controls must share the same row height.
const touchLanes = matchMedia('(pointer: coarse)').matches;
const HEAD = 236, TAKE_H = touchLanes ? 58 : 44, AUTO_H = touchLanes ? 108 : 88, DPR = () => Math.min(2, devicePixelRatio || 1);
const GROUPS = ['', 'A', 'B', 'C', 'D', 'E', 'F'];

const opener = (() => { try { return window.opener && window.opener.guitairStudioTap ? window.opener : null; } catch { return null; } })();
const ac = new AudioContext({ latencyHint: 'interactive', ...(opener?.guitairStudioRate?.() ? { sampleRate: opener.guitairStudioRate() } : {}) });

const P = { version: 2, name: 'Proyecto sin título', bpm: 120, sig: [4, 4], markers: [], tracks: [], snap: true, grid: .25, loop: null, punch: false, click: false, count: true, xfadeMs: 10 };
const UI = { pps: 50, pos: 0, sel: { track: null, clip: null }, playing: false, rec: null, undo: [], redo: [], monitors: new Map(), lh: matchMedia('(pointer: coarse)').matches ? 132 : 92, ab: 'A', mono: false, dim: false, faders: new Map(), writing: new Map() };
let G = null, play = null, saveTimer = null, AN = null, REF = null;

// ---------- tiempo musical ----------
const beatLen = () => (60 / P.bpm) * (4 / P.sig[1]);
const barLen = () => beatLen() * P.sig[0];
const gridLen = () => P.grid >= 1 ? barLen() : (60 / P.bpm) * (P.grid * 4);
const snapT = (t, ev) => (P.snap && !ev?.altKey) ? Math.max(0, Math.round(t / gridLen()) * gridLen()) : Math.max(0, t);
function bbt(t) { const b = beatLen(), beats = t / b, bar = Math.floor(beats / P.sig[0]), beat = Math.floor(beats - bar * P.sig[0]), tick = Math.floor((beats - Math.floor(beats)) * 960); return `${bar + 1}.${beat + 1}.${String(tick).padStart(3, '0')}`; }
const hms = t => { t = Math.max(0, t); const m = Math.floor(t / 60); return String(m).padStart(2, '0') + ':' + (t - m * 60).toFixed(3).padStart(6, '0'); };
const projectEnd = () => P.tracks.reduce((e, t) => t.clips.reduce((x, c) => Math.max(x, c.start + c.dur), e), 0);
function status(t) { $('status').textContent = t; }

// ---------- modelo ----------
const isAudio = t => (t.kind || 'audio') === 'audio', isBus = t => t.kind === 'bus', isVca = t => t.kind === 'vca';
function normTrack(t) {
  t.kind ??= 'audio'; t.out ??= ''; t.sends ??= {}; t.group ??= ''; t.vca ??= ''; t.revPre ??= false; t.dlyPre ??= false;
  t.auto ??= {}; t.autoShow ??= []; t.autoMode ??= 'read'; t.takes ??= []; t.showTakes ??= false; t.fx ??= []; t.clips ??= [];
  t.eq = eqDefaults(t.eq); t.comp = compDefaults(t.comp); t.rev ??= 0; t.dly ??= 0; t.vol ??= 0; t.pan ??= 0;
  return t;
}
function newTrack(name, extra = {}) {
  const i = P.tracks.length;
  return normTrack({ id: uid(), name, color: COLORS[i % COLORS.length], vol: 0, pan: 0, mute: false, solo: false, arm: false, mon: false, source: 'mic', device: '', inCh: 'mono0', rev: 0, dly: 0, ...extra });
}
const bufId = b => b.__id || (b.__id = uid());
function clip(buf, start, extra = {}) { bufId(buf); return { id: uid(), buf, start, offset: 0, dur: buf.duration, gain: 0, fin: 0, fout: 0, name: '', ...extra }; }
// copia profunda que conserva las referencias a AudioBuffer (para deshacer)
function dc(o) { if (o === null || typeof o !== 'object' || o instanceof AudioBuffer) return o; if (Array.isArray(o)) return o.map(dc); const r = {}; for (const k in o) r[k] = dc(o[k]); return r; }
// El master entra en el deshacer: AInstein ingeniero cambia su cadena (ganancia, EQ, compresor, limitador) con un paso de Ctrl+Z.
const MASTER_KEYS = ['masterFx', 'revSize', 'revRoom', 'revDamp', 'revPre', 'revType', 'dlyTime', 'dlySync', 'dlyNote', 'dlyPing', 'dlyFb', 'dlyTone', 'masterVol', 'masterEq', 'masterComp', 'limiter', 'ceiling', 'revRet', 'dlyRet'];
const snapshot = () => ({ tracks: dc(P.tracks), markers: dc(P.markers), master: dc(Object.fromEntries(MASTER_KEYS.map(k => [k, P[k]]))) });
function commit() { UI.undo.push(snapshot()); if (UI.undo.length > 100) UI.undo.shift(); UI.redo = []; dirty(); }
function restore(s) { P.tracks = s.tracks; P.markers = s.markers; if (s.master) for (const k of MASTER_KEYS) { if (s.master[k] === undefined) delete P[k]; else P[k] = s.master[k]; } const t = P.tracks.find(x => x.id === UI.sel.track?.id); UI.sel.track = t || null; UI.sel.clip = t?.clips.find(c => c.id === UI.sel.clip?.id) || null; rebuild(); dirty(); }
function undo() { if (UI.rec || preparing || closing || !UI.undo.length) return; UI.redo.push(snapshot()); restore(UI.undo.pop()); status('Deshecho'); }
function redo() { if (UI.rec || preparing || closing || !UI.redo.length) return; UI.undo.push(snapshot()); restore(UI.redo.pop()); status('Rehecho'); }
const byId = id => P.tracks.find(t => t.id === id);
const busesFor = t => P.tracks.filter(b => isBus(b) && b !== t && !feeds(b, t));
// ¿b alimenta (directa o indirectamente) a t? (evita ciclos de ruteo)
function feeds(b, t, seen = new Set()) { if (b === t) return true; if (seen.has(b.id)) return false; seen.add(b.id); const outs = [b.out, ...Object.keys(b.sends || {}).filter(k => b.sends[k].lvl > 0)].map(byId).filter(Boolean); return outs.some(o => o === t || feeds(o, t, seen)); }

// ---------- motor de audio ----------
function revParams() { return { type: P.revType || 1, rt60: P.revSize || 2.4, size: P.revRoom ?? .7, damp: P.revDamp ?? .35, pre: P.revPre ?? 15, width: 1 }; }
function dlyParams() { const dt = P.dlySync === false ? (P.dlyTime || .35) : beatLen() * (P.dlyNote || .75); return { type: P.dlyPing ? 5 : 4, time: clamp(dt, .02, 2) * 1000, fb: Math.min(.8, P.dlyFb ?? .35), tone: P.dlyTone ?? 5000, width: 1 }; }
function trackChain(ctx, t, G) {
  const n = { t }; n.input = ctx.createGain(); n.fxIn = ctx.createGain(); n.stripIn = ctx.createGain();
  n.strip = createStrip(ctx, t.eq, t.comp, 0, !!t.comp.sc); n.muteG = ctx.createGain(); n.amute = ctx.createGain();
  n.pan = ctx.createStereoPanner(); n.fader = ctx.createGain(); n.vcaG = ctx.createGain(); n.meter = ctx.createAnalyser(); n.meter.fftSize = 2048; n.meter.smoothingTimeConstant = .7;
  n.revS = ctx.createGain(); n.dlyS = ctx.createGain(); n.sends = new Map();
  n.input.connect(n.fxIn); n.stripIn.connect(n.strip, 0, 0);
  n.fx = buildInserts(ctx, t.fx, n.fxIn, n.stripIn, fxError);
  n.strip.connect(n.muteG).connect(n.amute).connect(n.pan).connect(n.fader).connect(n.vcaG); n.vcaG.connect(n.meter);
  const tap = pre => pre ? n.pan : n.vcaG;
  tap(t.revPre).connect(n.revS).connect(G.revIn); tap(t.dlyPre).connect(n.dlyS).connect(G.dlyIn);
  return n;
}
// Solo con buses: un bus suena si recibe de una pista en solo; una pista suena si alimenta a un bus en solo.
function soloSet() {
  const soloed = P.tracks.filter(t => t.solo && !isVca(t)); if (!soloed.length) return null;
  const on = new Set(soloed.map(t => t.id));
  for (const s of soloed) for (const b of P.tracks) if (isBus(b) && feeds(s, b)) on.add(b.id);
  for (const s of soloed.filter(isBus)) for (const t of P.tracks) if (!isVca(t) && feeds(t, s)) on.add(t.id);
  return on;
}
const vcaOf = t => t.vca ? byId(t.vca) : null;
function audible(t, solo = soloSet()) { const v = vcaOf(t); return !t.mute && !(v && v.mute) && (!solo || solo.has(t.id)); }
// Valor efectivo de un destino: el del carril de automatización (modo distinto de Off) en la posición dada o el del modelo.
function eff(t, key, base, at = UI.pos) { const lane = t.auto?.[key]; if (t.autoMode === 'off' || !A.has(lane) || UI.writing.has(t.id + key)) return base; const d = defOf(t, key); return d ? A.valueAt(d, lane, at) : base; }
function defOf(t, key) { return A.targets(t, CATALOG, busesFor(t)).find(d => d.key === key); }
// New GainNodes start at unity. Apply the session before the first sample
// so even a disabled send cannot leak into reverb or delay during the ramp.
function setTrack(n, t, ctx, solo = soloSet(), initial = false) {
  if (play && ctx === ac && !initial && n.autoEQ !== t.eq.on) refreshAuto(t);
  n.autoEQ = t.eq.on;
  const k = ctx.currentTime, s = (p, v) => { if (!p.__auto) { if (initial) p.value = v; else p.setTargetAtTime(v, k, .008); } };
  n.strip.setStrip({ ...t.eq, low: eff(t, 'eq.low', t.eq.low), mid: eff(t, 'eq.mid', t.eq.mid), hmid: eff(t, 'eq.hmid', t.eq.hmid), high: eff(t, 'eq.high', t.eq.high) }, { ...t.comp, thr: eff(t, 'comp.thr', t.comp.thr) }, 0, !!t.comp.sc);
  s(n.muteG.gain, !(ctx === ac && inPractice()) && audible(t, solo) ? 1 : 0); s(n.amute.gain, eff(t, 'mute', 0) >= .5 ? 0 : 1);
  s(n.pan.pan, eff(t, 'pan', t.pan)); s(n.fader.gain, dbGain(eff(t, 'vol', t.vol)));
  const v = vcaOf(t); s(n.vcaG.gain, v ? dbGain(v.vol) : 1);
  s(n.revS.gain, eff(t, 'rev', t.rev)); s(n.dlyS.gain, eff(t, 'dly', t.dly));
  for (const [id, g] of n.sends) s(g.gain, eff(t, 'send:' + id, t.sends[id]?.lvl ?? 0));
}
function buildGraph(ctx, dest, live) {
  const G = { ctx, live }; G.bus = ctx.createGain(); G.mstripIn = ctx.createGain(); G.master = ctx.createGain(); G.out = ctx.createGain();
  G.mstrip = createStrip(ctx, P.masterEq, P.masterComp); G.lim = createLimiter(ctx, P.limiter !== false, P.ceiling ?? -1);
  G.mfx = buildInserts(ctx, P.masterFx, G.bus, G.mstripIn, fxError); G.mstripIn.connect(G.mstrip, 0, 0);
  G.mstrip.connect(G.master).connect(G.lim).connect(G.out);
  if (live) {
    G.mixMon = ctx.createGain(); G.refGain = ctx.createGain(); G.refGain.gain.value = 0; G.mon = ctx.createGain(); G.monoN = ctx.createGain(); G.dimG = ctx.createGain();
    G.out.connect(G.mixMon).connect(G.mon); G.refGain.connect(G.mon); G.mon.connect(G.monoN).connect(G.dimG).connect(dest);
    G.spl = ctx.createChannelSplitter(2); G.anL = ctx.createAnalyser(); G.anR = ctx.createAnalyser(); G.anL.fftSize = G.anR.fftSize = 2048; G.spec = ctx.createAnalyser(); G.spec.fftSize = 8192; G.spec.smoothingTimeConstant = .75;
    G.monoN.connect(G.spl); G.spl.connect(G.anL, 0); G.spl.connect(G.anR, 1); G.monoN.connect(G.spec);
  } else G.out.connect(dest);
  G.revIn = ctx.createGain(); G.rev = createFx(ctx, revParams()); G.revRet = ctx.createGain(); G.revIn.connect(G.rev).connect(G.revRet).connect(G.bus);
  G.dlyIn = ctx.createGain(); G.dly = createFx(ctx, dlyParams()); G.dlyRet = ctx.createGain(); G.dlyIn.connect(G.dly).connect(G.dlyRet).connect(G.bus);
  G.revM = ctx.createAnalyser(); G.dlyM = ctx.createAnalyser(); G.revRet.connect(G.revM); G.dlyRet.connect(G.dlyM);
  G.meter = ctx.createAnalyser(); G.meter.fftSize = 2048; G.out.connect(G.meter);
  G.tracks = new Map(P.tracks.filter(t => !isVca(t)).map(t => [t.id, trackChain(ctx, t, G)]));
  // ruteo: salida a master o a un bus; envíos a buses; llaves de sidechain
  for (const [id, n] of G.tracks) {
    const t = n.t, o = t.out && G.tracks.get(t.out); (o && !feeds(byId(t.out), t) ? n.vcaG.connect(o.input) : n.vcaG.connect(G.bus));
    for (const [bid, sd] of Object.entries(t.sends || {})) { const b = G.tracks.get(bid); if (!b || feeds(byId(bid), t)) continue; const g = ctx.createGain(); (sd.pre ? n.pan : n.vcaG).connect(g).connect(b.input); n.sends.set(bid, g); }
    const key = t.comp.sc && G.tracks.get(t.comp.sc); if (key && key !== n) key.strip.connect(n.strip, 0, 1);
  }
  G.ready = Promise.all([G.mfx.ready, ...[...G.tracks.values()].map(n => n.fx.ready)]);
  const solo = soloSet(); for (const n of G.tracks.values()) setTrack(n, n.t, ctx, solo, true);
  setMaster(G, ctx, true); return G;
}
function setMaster(G, ctx, initial = false) {
  const k = ctx.currentTime, s = (p, v) => { if (initial) p.value = v; else p.setTargetAtTime(v, k, .008); };
  s(G.master.gain, dbGain(P.masterVol || 0)); G.lim.set(P.limiter !== false, P.ceiling ?? -1);
  G.mstrip.setStrip(P.masterEq, P.masterComp);
  s(G.revRet.gain, dbGain(P.revRet ?? 0)); s(G.dlyRet.gain, dbGain(P.dlyRet ?? 0));
  G.rev.set(revParams()); G.dly.set(dlyParams());
  if (G.live) { G.monoN.channelCountMode = 'explicit'; G.monoN.channelCount = UI.mono ? 1 : 2; s(G.dimG.gain, UI.dim ? db2g(-20) : 1); abGains(G); }
}
async function ensureLoudness() {
  if (!ac.audioWorklet) return; const g = G;
  try {
    if (!UI.loudNode) { await ac.audioWorklet.addModule(new URL('./studio-meter.js?v=studio-pro-7', import.meta.url)); UI.loudNode = new AudioWorkletNode(ac, 'guitair-loudness', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); UI.loudNode.port.onmessage = e => UI.loud = e.data; }
    if (g && !g.loud) { g.out.connect(UI.loudNode); g.loud = UI.loudNode; }
  } catch (e) { console.warn(e); }
}
// Libera los procesadores del grafo anterior (los AudioWorklet seguirían corriendo aunque estén desconectados).
function disposeGraph(g) {
  try { g.dimG?.disconnect(); g.out.disconnect(); } catch { }
  for (const n of g.tracks.values()) { try { n.input.disconnect(); n.vcaG.disconnect(); } catch { } n.fx.dispose(); n.strip.kill(); }
  g.mfx.dispose(); for (const x of [g.mstrip, g.lim, g.rev, g.dly]) x.kill();
}
function rebuild() {
  const wasPlaying = UI.playing && !UI.rec, pos = wasPlaying ? now() : UI.pos;
  if (play) stopSources();
  if (G) { disposeGraph(G); waitingForMonitor.clear(); for (const id of UI.monitors.keys()) stopMonitor({id}); }
  G = buildGraph(ac, ac.destination, true); AN?.attach({ spec: G.spec, l: G.anL, r: G.anR }); ensureLoudness();
  for (const t of P.tracks) if (t.mon) startMonitor(t);
  render(); if (wasPlaying) startPlay(pos);
}
function live() { if (!G) return; const solo = soloSet(); for (const n of G.tracks.values()) setTrack(n, n.t, ac, solo); dirty(); }

// ---------- clips: fundidos cruzados automáticos ----------
function xfades(t) {
  const m = new Map(), cs = t.clips.slice().sort((a, b) => a.start - b.start);
  for (const c of cs) m.set(c, { xin: 0, xout: 0 });
  for (let i = 0; i < cs.length; i++) for (let j = 0; j < i; j++) {
    const a = cs[j], b = cs[i], ae = a.start + a.dur, be = b.start + b.dur;
    if (ae > b.start + 1e-4 && ae < be && a.start < b.start) { const o = ae - b.start; m.get(b).xin = Math.max(m.get(b).xin, o); m.get(a).xout = Math.max(m.get(a).xout, o); }
  }
  return m;
}
// Envolvente de ganancia del clip en el tiempo tt (s desde el inicio del clip): fundidos del usuario (lineales) y cruzados (igual potencia).
function clipEnv(c, x) {
  const base = db2g(c.gain);
  return tt => { let f = base; if (c.fin && tt < c.fin) f *= tt / c.fin; if (c.fout && tt > c.dur - c.fout) f *= Math.max(0, (c.dur - tt) / c.fout); if (x?.xin && tt < x.xin) f *= Math.sin(Math.PI / 2 * clamp(tt / x.xin, 0, 1)); if (x?.xout && tt > c.dur - x.xout) f *= Math.cos(Math.PI / 2 * clamp((tt - (c.dur - x.xout)) / x.xout, 0, 1)); return f; };
}
function scheduleClips(ctx, G, from, when, until = Infinity, only) {
  const srcs = [];
  for (const t of P.tracks) {
    if (!isAudio(t) || (only && t !== only)) continue;
    const n = G.tracks.get(t.id); if (!n) continue; const X = xfades(t);
    for (const c of t.clips) {
      const end = c.start + c.dur; if (end <= from || c.start >= until) continue;
      const skip = Math.max(0, from - c.start), at = when + Math.max(0, c.start - from), dur = Math.min(c.dur - skip, until - Math.max(c.start, from)); if (dur <= 0) continue;
      const s = ctx.createBufferSource(); s.buffer = c.buf; const g = ctx.createGain(); s.connect(g).connect(n.input);
      const x = X.get(c), env = clipEnv(c, x), A1 = Math.max(c.fin || 0, x.xin), B1 = Math.max(c.fout || 0, x.xout), p = g.gain, t0 = at - skip;
      const seg = (a, b) => { const len = b - a; if (len <= 1e-4) return; const N = Math.max(8, Math.min(20000, Math.ceil(len * 400))), arr = new Float32Array(N); for (let i = 0; i < N; i++) arr[i] = env(a + len * i / (N - 1)); p.setValueCurveAtTime(arr, t0 + a, len); };
      if (!A1 && !B1) p.setValueAtTime(env(skip), at);
      else if (A1 + B1 >= c.dur - skip || c.dur - skip < 2) seg(skip, skip + dur);
      else { if (skip < A1) seg(skip, A1); else p.setValueAtTime(env(skip), at); const fs = Math.max(skip, c.dur - B1); if (fs < skip + dur) { if (fs > A1) p.setValueAtTime(db2g(c.gain), t0 + Math.max(A1, skip) + 1e-4); seg(fs + 2e-4, Math.min(c.dur, skip + dur)); } }
      s.start(at, c.offset + skip, dur); srcs.push(s);
    }
  }
  return srcs;
}

// ---------- automatización en el grafo ----------
function autoParam(n, t, key) {
  if (key === 'vol') return [n.fader.gain, v => dbGain(v)];
  if (key === 'pan') return [n.pan.pan, v => v];
  if (key === 'mute') return [n.amute.gain, v => v >= .5 ? 0 : 1];
  if (key === 'rev') return [n.revS.gain, v => v];
  if (key === 'dly') return [n.dlyS.gain, v => v];
  if (key.startsWith('send:')) { const g = n.sends.get(key.slice(5)); return g ? [g.gain, v => v] : null; }
  if (key.startsWith('eq.')) { const nm = { 'eq.low': 'lowG', 'eq.mid': 'lmidG', 'eq.hmid': 'hmidG', 'eq.high': 'highG' }[key]; return [n.strip.parameters.get(nm), v => t.eq.on ? v : 0]; }
  if (key === 'comp.thr') return [n.strip.parameters.get('thr'), v => v];
  return null;
}
// Programa la automatización de [from, until) a partir del instante when. Devuelve los destinos de plugin (se aplican aparte).
function scheduleAuto(ctx, G, from, when, until, first) {
  const fxl = [];
  for (const t of P.tracks) {
    if (t.autoMode === 'off') continue; const n = G.tracks.get(t.id); if (!n) continue;
    for (const [key, lane] of Object.entries(t.auto || {})) {
      if (!A.has(lane) || UI.writing.has(t.id + key)) continue; const d = defOf(t, key); if (!d) continue;
      if (key.startsWith('fx:')) { fxl.push({ t, key, d, lane }); continue; }
      const pm = autoParam(n, t, key); if (!pm || !pm[0]) continue; const [p, map] = pm;
      const last = lane.pts[lane.pts.length - 1].t, end = Number.isFinite(until) ? until : Math.max(from, last) + .25, dur = end - from - .003;
      if (first) { p.cancelScheduledValues(0); p.__auto = true; (G.autoParams ??= new Set()).add(p); p.setValueAtTime(map(A.valueAt(d, lane, from)), Math.max(0, when - .002)); }
      if (dur > .01) p.setValueCurveAtTime(A.curve(d, lane, from, dur, map, d.kind === 'step' ? 1000 : 200), when, dur);
    }
  }
  return fxl;
}
// En reproducción sólo cambia la agenda del parámetro editado. Las fuentes,
// la referencia, las colas y el reloj de grabación siguen corriendo.
function holdParam(p, at) {
  // Ancla explícita incluso cuando el evento anterior era setTargetAtTime.
  const v = p.value;
  p.cancelScheduledValues(at); p.setValueAtTime(v, at);
}
function fillAuto(a) {
  const k = ac.currentTime;
  if (a.until > k + .25) return;
  const { p, map, d, lane } = a;
  if (a.until < k) { holdParam(p, k); a.until = k + .012; }
  const L = play.loop;
  for (; a.until < k + .55; a.until += .005) {
    const pos = play.from + Math.max(0, a.until - play.when);
    const t = L && pos >= L.b ? L.a + ((pos - L.b) % (L.b - L.a)) : pos;
    p.linearRampToValueAtTime(map(A.valueAt(d, lane, t)), a.until);
    if (!L && t >= lane.pts[lane.pts.length - 1].t) { a.until = Infinity; break; }
  }
}
function refreshAuto(track, key) {
  if (!play) return;
  const k = ac.currentTime;
  for (const t of track ? [track] : P.tracks) {
    const n = G.tracks.get(t.id); if (!n) continue;
    const defs = A.targets(t, CATALOG, busesFor(t));
    for (const d of defs) {
      if (key && key !== d.key) continue;
      const lane = t.auto?.[d.key];
      const active = t.autoMode !== 'off' && A.has(lane) && !UI.writing.has(t.id + d.key);
      if (d.fx) {
        if (active) play.fxAuto.set(d.key, { key: d.key, d, lane });
        else play.fxAuto.delete(d.key);
        continue;
      }
      const pm = autoParam(n, t, d.key); if (!pm?.[0]) continue;
      const [p, map] = pm;
      if (!active && !p.__auto) continue;
      holdParam(p, k); p.__auto = active;
      if (!active) play.params.delete(p);
      else {
        const a = { p, map, d, lane, until: Math.max(k + .012, play.when) };
        play.params.set(p, a); fillAuto(a);
      }
    }
  }
  applyFxAuto(play.fxAuto.values(), now());
}
function changeMode(t, mode) {
  for (const [id,w] of UI.writing) if (w.t === t) { A.thin(w.d,t.auto[w.key]); UI.writing.delete(id); }
  t.autoMode = mode; refreshAuto(t); live(); render(); dirty();
}
function cancelAuto() {
  for (const p of play.params.keys()) { holdParam(p, ac.currentTime); p.__auto = false; }
  applyFxAuto([], 0);
}
// Los insertos reciben el estado completo una sola vez por actualización.
// Al quitar un carril se recupera el valor manual sin pisar los demás.
function applyFxAuto(list, time, g = G) {
  const values = new Map(), previous = g.fxValues ??= new Map();
  for (const { key, d, lane } of list) {
    const [, id, k] = key.split(':'), node = liveNode({ id }, g);
    if (!node || !d.fx) continue;
    if (!values.has(node)) values.set(node, { fx: d.fx, q: { ...fxDefaults(d.fx.type), ...d.fx.p } });
    values.get(node).q[k] = A.valueAt(d, lane, time);
  }
  for (const [node, { fx }] of previous) if (!values.has(node)) node.set({ ...fxDefaults(fx.type), ...fx.p });
  for (const [node, { q }] of values) {
    const old = previous.get(node)?.q;
    if (!old || Object.keys(q).some(k => q[k] !== old[k])) node.set(q);
  }
  g.fxValues = values;
}

// ---------- transporte (ciclo sin huecos: cada pasada se programa por adelantado) ----------
function clicksIn(a, b, whenOfT) {
  const out = [], bl = beatLen();
  for (let i = Math.ceil(a / bl - 1e-6); i * bl < b - 1e-6; i++) {
    const t = whenOfT(i * bl); if (t < ac.currentTime) continue;
    const o = ac.createOscillator(), g = ac.createGain(), acc = ((i % P.sig[0]) + P.sig[0]) % P.sig[0] === 0;
    o.frequency.value = acc ? 1760 : 1180; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(acc ? .5 : .3, t + .001); g.gain.exponentialRampToValueAtTime(.0001, t + .06);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .08); o.__t = t; out.push(o);
  }
  return out;
}
function schedulePass(from, when, until, first) {
  const s = Math.max(0, from), w = when + Math.max(0, -from);
  play.srcs.push(...scheduleClips(ac, G, s, w, until));
  if (first) refreshAuto();
  if (REF) refStart(s, w, until);
  if (Number.isFinite(until)) { const lim = P.click ? until : first ? Math.min(until, from + play.pre) : from; if (lim > from) play.clicks.push(...clicksIn(from, lim, x => when + (x - from))); }
  else { play.open = { from, when }; play.clickTo = from; }
}
async function startPlay(from = UI.pos, pre = 0) {
  await ac.resume(); stopSources();
  const loop = P.loop && !(UI.rec && P.punch) && from < P.loop.b ? { ...P.loop } : null, when = ac.currentTime + .06;
  play = { params: new Map(), fxAuto: new Map(), srcs: [], clicks: [], when, from, loop, pre, clickTo: from, refs: [] };
  const end = loop ? loop.b : Infinity;
  schedulePass(from, when, end, true);
  play.nextWhen = when + (end - from);
  UI.playing = true; $('t-play').textContent = '❚❚'; if (from <= .05) G.loud?.port.postMessage('reset'); scheduleTick();
}
function pump() { // programa la siguiente pasada del ciclo y el metrónomo con anticipación
  if (!play) return; const L = play.loop;
  while (L && ac.currentTime > play.nextWhen - .5) {  schedulePass(L.a, play.nextWhen, L.b, false); play.passStart = play.nextWhen; play.nextWhen += L.b - L.a; }
  const o = play.open;
  if (o && (P.click || play.pre)) { const lim = P.click ? Infinity : play.from + play.pre, b = Math.min(o.from + (ac.currentTime - o.when) + .8, lim); if (b > play.clickTo) { play.clicks.push(...clicksIn(play.clickTo, b, x => o.when + (x - o.from))); play.clickTo = b; } }
  if (play.clicks.length > 64) play.clicks = play.clicks.filter(c => c.__t === undefined || c.__t > ac.currentTime - 1);
  for (const a of play.params.values()) fillAuto(a);
  if (play.fxAuto.size) applyFxAuto(play.fxAuto.values(), now());
}
function stopSources() { stopExcerpt(); if (!play) return; for (const s of [...play.srcs, ...play.clicks, ...(play.refs || [])]) try { s.stop(); } catch { } cancelAuto(); play = null; live(); }
function stopPlay() { stopSources(); UI.playing = false; $('t-play').textContent = '▶'; for (const k of [...UI.writing.keys()]) UI.writing.delete(k); live(); }
function now() {
  if (!play) return UI.pos; const e = play.from + Math.max(0, ac.currentTime - play.when), L = play.loop;
  return L && e >= L.b ? L.a + ((e - L.b) % (L.b - L.a)) : e;
}
const mbuf = new Float32Array(2048);
function peakOf(an) { an.getFloatTimeDomainData(mbuf); let p = 0; for (let i = 0; i < an.fftSize && i < mbuf.length; i++) { const a = Math.abs(mbuf[i]); if (a > p) p = a; } return p; }
const meterW = p => clamp((g2db(p) + 60) / 66 * 100, 0, 100);
let waveScale = 1;
function drawRecording(t, g, w, h, vs) {
  const rec = UI.rec;
  const take = rec?.takes.find(k => k.t.id === t.id);
  if (!take) return;
  const buf = take.buf;
  // Retain only peak summaries for drawing. The journal still gets the original PCM.
  const peaks = take.peaks || (take.peaks = []);
  for (let i = peaks.length; i < buf.l.length; i++) {
    const l = buf.l[i], r = buf.r[i];
    let peak = 0;
    for (let k = 0; k < l.length; k++) peak = Math.max(peak, Math.abs(l[k]), Math.abs(r[k]));
    peaks.push(peak);
  }
  if (!peaks.length) return;
  const offset = rec.pre + rec.lat + rec.lead;
  const elapsed = buf.n / buf.rate - offset;
  if (elapsed <= 0) return;
  const period = rec.loop ? rec.loop.b - rec.loop.a : Infinity;
  const duration = rec.cycle ? elapsed % period : Math.min(elapsed, period);
  const x = (rec.start - vs) * UI.pps;
  const end = Math.min(w, x + duration * UI.pps);
  const blocksPerSecond = buf.rate / buf.l[0].length;
  const base = offset + elapsed - duration;
  if (end <= Math.max(x,0)) return;
  g.fillStyle = '#ff5a4e24';
  g.fillRect(x, 3, end-x, h-6);
  g.fillStyle = '#ff887e';
  for (let px = Math.max(0,Math.floor(x)); px < end; px++) {
    const a = (base + (px-x)/UI.pps) * blocksPerSecond;
    const b = Math.min(peaks.length, Math.ceil(a + blocksPerSecond/UI.pps));
    let level = 0;
    for (let i = Math.max(0,Math.floor(a)); i < b; i++) level = Math.max(level,peaks[i]);
    const height = Math.max(1,Math.min(1,level*waveScale)*(h-10));
    g.fillRect(px,(h-height)/2,1,height);
  }
}
let tickPending = false;
function scheduleTick() {
  if (tickPending) return;
  tickPending = true;
  requestAnimationFrame(tick);
}
function tick() {
  tickPending = false;
  if (UI.playing) {
    pump(); UI.pos = now();
    if (!play?.loop && !UI.rec && UI.pos > projectEnd() + 2 && !P.click) { stopPlay(); UI.pos = projectEnd(); }
    latchWrite(); follow(); autoFaders();
    if (UI.rec && performance.now() >= (UI.rec.nextDraw || 0)) {
      UI.rec.nextDraw = performance.now() + 40;
      for (const take of UI.rec.takes) take.canvas?.__draw();
    }
  }
  meters(); drawCursor(); AN?.draw(UI.loud); if (UI.playing || UI.monitors.size) scheduleTick();
}
let idleN = 0; function idleTick() { if (!UI.playing && !UI.monitors.size && ++idleN % 3 === 0) { meters(); AN?.draw(UI.loud); } requestAnimationFrame(idleTick); }
function meters() {
  if (!G) return;
  for (const [id, n] of G.tracks) { const w = meterW(peakOf(n.meter)) + '%'; document.querySelectorAll(`[data-meter="${id}"]`).forEach(e => e.style[e.classList.contains('v') ? 'height' : 'width'] = w); }
  const mw = meterW(peakOf(G.meter)) + '%'; document.querySelectorAll('[data-meter=master]').forEach(e => e.style.height = mw);
  document.querySelectorAll('[data-meter=rev]').forEach(e => e.style.height = meterW(peakOf(G.revM)) + '%'); document.querySelectorAll('[data-meter=dly]').forEach(e => e.style.height = meterW(peakOf(G.dlyM)) + '%');
  const gr = $('lim-gr'); if (gr) gr.textContent = 'GR ' + (G.lim.gr < -.05 ? G.lim.gr.toFixed(1) : '0,0') + ' dB';
  const L = UI.loud; readout(L);
  if (L) { const f = v => Number.isFinite(v) ? v.toFixed(1) : '—'; const el = $('loud'); if (el) el.innerHTML = `<span>S</span><b>${f(L.s)}</b><span>INT</span><b>${f(L.I)}</b><span>TP</span><b style="color:${L.tp > -1 ? '#ff6b6b' : '#7ef0ff'}">${f(L.tp)}</b>`; }
}
// Lectura grande del master y chip de sonoridad de la cabecera (solo muestran lo que ya mide el estudio).
function readout(L) {
  const n = (v, d = 1) => Number.isFinite(v) ? v.toLocaleString('es', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : '—';
  const put = (id, text, cls) => { const e = $(id); if (e && e.textContent !== text) e.textContent = text; if (e) e.className = cls || ''; };
  put('m-int', L ? n(L.I) + ' LUFS' : '— LUFS'); put('m-tp', L ? n(L.tp) + ' dBTP' : '— dBTP', L && L.tp > -1 ? 'over' : '');
  put('m-lra', L ? n(L.lra) + ' LU' : '— LU');
  const c = AN?.correlation; put('m-phase', Number.isFinite(c) ? (c >= 0 ? '+' : '−') + Math.abs(c).toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—', Number.isFinite(c) && c < 0 ? 'over' : '');
  put('hdr-lufs', (L ? n(L.I) : '—') + ' LUFS', 'chip lufs');
}
function follow() { const a = $('arrange'), x = HEAD + UI.pos * UI.pps; if (x > a.scrollLeft + a.clientWidth - 60 || x < a.scrollLeft + HEAD) a.scrollLeft = Math.max(0, x - HEAD - 120); }
function autoFaders() { for (const t of P.tracks) { const f = UI.faders.get(t.id); if (f && t.autoMode !== 'off' && A.has(t.auto.vol) && !UI.writing.has(t.id + 'vol')) f.show(A.valueAt(defOf(t, 'vol'), t.auto.vol, UI.pos)); } }

// ---------- escritura de automatización (Touch / Latch) ----------
function touchValue(t, key, v) {
  if (!UI.playing || UI.rec || !['touch', 'latch'].includes(t.autoMode)) return false;
  const id = t.id + key, d = defOf(t, key); if (!d) return false;
  if (!UI.writing.has(id)) { commit(); t.auto[key] ??= { pts: [] }; UI.writing.set(id, { t, key, d, last: now(), v }); refreshAuto(t, key); if (!t.autoShow.includes(key)) t.autoShow.push(key); }
  const w = UI.writing.get(id), tt = now(); A.writeRange(t.auto[key], Math.min(w.last, tt), tt, v); w.last = tt; w.v = v; return true;
}
function touchRelease(t, key) { const w = UI.writing.get(t.id + key); if (!w || t.autoMode === 'latch') return; UI.writing.delete(t.id + key); A.thin(w.d, t.auto[key]); refreshAuto(t, key); render(); }
function latchWrite() { for (const w of UI.writing.values()) { const tt = now(); if (tt > w.last + .1 || tt < w.last) { A.writeRange(w.t.auto[w.key], tt < w.last ? tt : w.last, tt, w.v); w.last = tt; } } }

// ---------- monitoreo y grabación ----------
async function micStream(t) { return navigator.mediaDevices.getUserMedia({ audio: { deviceId: t.device ? { exact: t.device } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } }); }
function routeInput(src, t) {
  if (t.inCh === 'stereo') return src;
  const sp = ac.createChannelSplitter(2), mg = ac.createChannelMerger(2), k = t.inCh === 'mono1' ? 1 : 0; src.connect(sp); sp.connect(mg, k, 0); sp.connect(mg, k, 1); return mg;
}
// A late permission response must not turn monitoring back on after a second click.
const waitingForMonitor = new Map();
async function startMonitor(t) {
  stopMonitor(t);
  if (t.source !== 'mic' || !isAudio(t)) { t.mon = false; return; }
  const token = {};
  waitingForMonitor.set(t.id, token);
  let stream;
  const wanted = () => waitingForMonitor.get(t.id) === token && t.mon && byId(t.id) === t && G?.tracks.has(t.id);
  try {
    await ac.resume();
    if (!wanted()) return;
    stream = await micStream(t);
    if (!wanted()) return;
    const src = ac.createMediaStreamSource(stream), node = routeInput(src,t);
    node.connect(G.tracks.get(t.id).input);
    UI.monitors.set(t.id, { stream, src: node, source: src });
    stream = null;
    scheduleTick();
  } catch (e) {
    if (wanted()) { t.mon = false; status('No se pudo abrir la entrada: ' + e.message); render(); }
  } finally {
    stream?.getTracks().forEach(x => x.stop());
    if (waitingForMonitor.get(t.id) === token) waitingForMonitor.delete(t.id);
  }
}
function stopMonitor(t) {
  waitingForMonitor.delete(t.id);
  const m = UI.monitors.get(t.id);
  if (!m) return;
  try { m.src.disconnect(); m.source.disconnect(); } catch {}
  m.stream.getTracks().forEach(x => x.stop());
  UI.monitors.delete(t.id);
}
async function recNode() { if (!ac.__rec) { await ac.audioWorklet.addModule(new URL('./studio-recorder.js?v=web-studio-3', import.meta.url)); ac.__rec = true; } return new AudioWorkletNode(ac, 'guitair-studio-recorder', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); }
const latencySec = () => (P.latencyMs ?? Math.round(((ac.outputLatency || 0) + (ac.baseLatency || 0)) * 1000)) / 1000 + (G?.lim?.latency || 0) / ac.sampleRate;
let preparing, closing = false;
async function releaseInputs(takes) {
  const results = await Promise.allSettled(takes.splice(0).map(async k => k.stop()));
  return results.every(x => x.status === 'fulfilled' && x.value !== false);
}
function cancelStart() {
  const job = preparing;
  if (!job || job.cancelled) return;
  job.cancelled = true;
  job.cleanup = releaseInputs(job.takes);
  status('Inicio de grabación cancelado.');
}
addEventListener('pagehide', () => {
  cancelStart();
  waitingForMonitor.clear();
  for (const id of UI.monitors.keys()) stopMonitor({id});
  if (UI.rec) releaseInputs([...UI.rec.takes]);
});
async function startRecord() {
  stopExcerpt();
  endPracticeIfActive();
  if (closing || preparing || UI.rec) return;
  const armed = P.tracks.filter(t => t.arm && isAudio(t));
  if (!armed.length) { status('Arma una pista (botón R) o crea una con «+ Pista».'); return; }
  const takes = [], job = preparing = { takes };
  try {
  await ac.resume();
  const cycle = !!P.loop && !P.punch, pre = P.count ? barLen() : 0, start = (P.loop && (P.punch || cycle) ? P.loop.a : UI.pos);
  const recId = 'r' + Date.now().toString(36);
  for (const t of armed) {
    if (job.cancelled) return;
    const buf = { l: [], r: [], n: 0, rate: ac.sampleRate, flushed: 0, parts: 0 }; let stop;
    if (t.source === 'pedal') {
      if (!opener) { status('Abre el estudio desde la pedalera (ABRIR ESTUDIO) con el audio iniciado para grabar su sonido.'); return; }
      buf.rate = opener.guitairStudioRate?.() || ac.sampleRate;
      stop = await opener.guitairStudioTap((l, r) => { buf.l.push(l); buf.r.push(r); buf.n += l.length; });
      if (!stop) { status('Inicia el audio en la pedalera para grabar su sonido.'); return; }
    } else {
      // Recording owns a separate track. Muting the monitor must not stop the take.
      const m = UI.monitors.get(t.id); let stream = m?.stream.clone(), owned = !!stream;
      if (!stream) { stream = await micStream(t); owned = true; }
      let src, routed, rn;
      const cleanup = () => {
        if (rn) { rn.port.onmessage = null; rn.port.close(); }
        routed?.disconnect(); src?.disconnect();
        if (owned) stream.getTracks().forEach(x => x.stop());
      };
      try {
        if (job.cancelled) { cleanup(); return; }
        rn = await recNode();
        if (job.cancelled) { cleanup(); return; }
        src = ac.createMediaStreamSource(stream);
        routed = routeInput(src, t);
        routed.connect(rn, 0, 0);
        let finish;
        rn.port.onmessage = e => {
          if (e.data.done) finish?.(true);
          if (e.data.l) { buf.l.push(e.data.l); buf.r.push(e.data.r); buf.n += e.data.l.length; }
        };
        rn.port.postMessage('start');
        stop = () => new Promise(resolve => {
          const timer = setTimeout(() => finish(false), 2000);
          finish = ok => { clearTimeout(timer); cleanup(); resolve(ok); };
          try { rn.port.postMessage('stop'); } catch { finish(false); }
        });
      } catch (err) { cleanup(); throw err; }
    }
    takes.push({ t, buf, stop, canvas: tCanvas.get(t) });
  }
  if (job.cancelled) return;
  const t0 = ac.currentTime;
  UI.rec = { id: recId, takes, start, pre, rate: ac.sampleRate, t0, lead: 0, cycle, loop: P.loop ? { ...P.loop } : null, lat: latencySec() };
  $('t-rec').classList.add('on'); status(`● Grabando en ${armed.map(t => t.name).join(', ')}${cycle ? ' · ciclo: cada pasada es una toma' : ''}${pre ? ' · cuenta previa' : ''}`);
  await startPlay(start - pre, pre);
  if (!UI.rec) { job.started = true; stopPlay(); return; }
  if (play) UI.rec.lead = Math.max(0, play.when - t0);
  UI.rec.writing = journal();
  job.started = true;
  } finally {
    try {
      if (!job.started) {
        if (UI.rec?.takes === takes) { UI.rec = null; stopPlay(); }
        await Promise.all([job.cleanup, releaseInputs(takes)]);
      }
    } finally { preparing = null; }
  }
}
// Diario de grabación: cada 4 s se guarda el audio nuevo en IndexedDB; si el navegador se cierra, se recupera al abrir.
async function journal() {
  const r = UI.rec; if (!r) return;
  try {
    for (const [i, k] of r.takes.entries()) { const b = k.buf, nl = b.l.length; if (nl <= b.flushed) continue; const L = concat(b.l.slice(b.flushed, nl)), R = concat(b.r.slice(b.flushed, nl)); await saveAudio(`rec:${r.id}:${i}:${b.parts}`, [L, R]); b.parts++; b.flushed = nl; }
    await saveProject({ id: 'recjournal', rec: r.id, start: r.start, pre: r.pre, lead: r.lead, lat: r.lat, rate: r.rate, tracks: r.takes.map((k, i) => ({ id: k.t.id, name: k.t.name, parts: k.buf.parts, rate: k.buf.rate, i })), t: Date.now() });
  } catch (e) { console.warn('diario', e); }
  if (UI.rec === r) setTimeout(() => { if (UI.rec === r) r.writing = journal(); }, 4000);
}
const concat = list => { const n = list.reduce((a, b) => a + b.length, 0), o = new Float32Array(n); let k = 0; for (const c of list) { o.set(c, k); k += c.length; } return o; };
async function recoverJournal() {
  const j = await loadProject('recjournal').catch(() => null); if (!j || j.done || !j.tracks) return 0;
  let n = 0;
  for (const tr of j.tracks) {
    const parts = []; for (let p = 0; p < tr.parts; p++) { const a = await loadAudio(`rec:${j.rec}:${tr.i}:${p}`).catch(() => null); if (a) parts.push(a); }
    if (!parts.length) continue;
    const L = concat(parts.map(p => p[0])), R = concat(parts.map(p => p[1])), b = ac.createBuffer(2, L.length, tr.rate || j.rate); b.copyToChannel(L, 0); b.copyToChannel(R, 1);
    const off = j.pre + j.lat + (j.lead || 0); if (off >= b.duration) continue;
    let t = byId(tr.id); if (!t) { t = newTrack(tr.name + ' (recuperada)'); P.tracks.push(t); }
    const c = clip(b, j.start, { offset: off, dur: b.duration - off, name: 'Recuperada' }); t.clips.push(c); t.takes.push({ id: uid(), name: 'Recuperada', clip: { ...c } });
    pendingAudio.set('b:' + bufId(b), [L, R]); n++;
  }
  if (!n || await save()) await closeJournal(j.rec, j.tracks);
  return n;
}
async function closeJournal(id, tracks) { try { const keys = []; for (const tr of tracks) for (let p = 0; p < (tr.parts ?? 999); p++) keys.push(`rec:${id}:${tr.i}:${p}`); await deleteAudio(keys.slice(0, 5000)); await saveProject({ id: 'recjournal', done: true }); } catch { } }
async function stopRecord() {
  if (preparing && !UI.rec) return cancelStart();
  const r = UI.rec; if (!r) return; UI.rec = null; $('t-rec').classList.remove('on');
  closing = true;
  try {
    const drained = releaseInputs([...r.takes]);
    stopPlay();
    const ok = await drained;
    await r.writing;
    commit(); let added = 0, takesN = 0;
    for (const { t, buf } of r.takes) {
      if (!buf.n) continue;
      const b = ac.createBuffer(2, buf.n, buf.rate), L = b.getChannelData(0), R = b.getChannelData(1); let o = 0;
      buf.l.forEach((c, i) => { L.set(c, o); R.set(buf.r[i], o); o += c.length; });
      const offset = r.pre + r.lat + (r.lead || 0); if (offset >= b.duration) continue;
      const num = () => t.takes.length + 1;
      if (r.cycle && r.loop) {
        const Lp = r.loop.b - r.loop.a, total = b.duration - offset; let passes = Math.floor(total / Lp + 1e-6); const rem = total - passes * Lp; if (rem > Math.min(1, Lp * .25)) passes++;
        let lastFull = null;
        for (let k = 0; k < passes; k++) { const off = offset + k * Lp, dur = Math.min(Lp, b.duration - off); if (dur <= .05) continue; const c = clip(b, r.loop.a, { offset: off, dur, name: 'Toma ' + num() }); t.takes.push({ id: uid(), name: c.name, clip: c }); takesN++; if (dur >= Lp - .01) lastFull = c; else if (!lastFull) lastFull = c; }
        if (lastFull) { replaceRange(t, r.loop.a, r.loop.a + lastFull.dur, { ...lastFull, id: uid() }); t.showTakes = true; added++; }
      } else {
        let dur = b.duration - offset; if (P.punch && r.loop) dur = Math.min(dur, r.loop.b - r.loop.a);
        const c = clip(b, r.start, { offset, dur, name: 'Toma ' + num() }); t.takes.push({ id: uid(), name: c.name, clip: { ...c, id: uid() } }); replaceRange(t, c.start, c.start + c.dur, c); added++; takesN++;
      }
      pendingAudio.set('b:' + bufId(b), [L, R]);
    }
    const persisted = await save();
    if (persisted) await closeJournal(r.id, r.takes.map((k, i) => ({ i, parts: k.buf.parts })));
    status(added ? `Grabación agregada${takesN > 1 ? ` · ${takesN} tomas: arrastra sobre un carril de toma para elegir fragmentos (comping)` : ''} · latencia compensada ${Math.round(r.lat * 1000)} ms` : 'No llegó audio de la entrada.'); UI.pos = r.start; rebuild(); dirty(true);
    if (!persisted) status('Sesión sin guardar. Libera espacio y pulsa Ctrl+S antes de salir.');
    else if (!ok) status('La entrada no confirmó el cierre. Revisa el final de la toma.');
  } finally { closing = false; }
}
// Sustituye el material de la pista entre s y e por el clip nuevo (sin pérdida: los clips existentes se recortan).
// Deja un solape de P.xfadeMs a cada lado para que el fundido cruzado automático evite clics.
function replaceRange(t, s, e, nc) {
  const xf = (P.xfadeMs ?? 10) / 1000 / 2, out = [];
  for (const c of t.clips) {
    const ce = c.start + c.dur; if (ce <= s || c.start >= e) { out.push(c); continue; }
    if (c.start < s) { const keep = Math.min(ce, s + xf) - c.start; out.push({ ...c, dur: keep, fout: Math.min(c.fout, keep / 3) }); }
    if (ce > e) { const ns = Math.max(c.start, e - xf), cut = ns - c.start; out.push({ ...c, id: uid(), start: ns, offset: c.offset + cut, dur: ce - ns, fin: 0 }); }
  }
  if (nc) {
    // Extend only into existing neighbouring audio. An isolated punch or take
    // must end at the loop boundary, even if the source buffer continues.
    const left = out.some(c => c.start < s && c.start + c.dur >= s);
    const right = out.some(c => c.start <= e && c.start + c.dur > e);
    const ext0 = left ? Math.max(0, Math.min(xf, nc.offset, nc.start)) : 0;
    const ext1 = right ? Math.max(0, Math.min(xf, nc.buf.duration - nc.offset - nc.dur)) : 0;
    out.push({ ...nc, start: nc.start - ext0, offset: nc.offset - ext0, dur: nc.dur + ext0 + ext1 });
  }
  t.clips = out;
}
function compRange(t, take, s, e) {
  const tc = take.clip, a = Math.max(s, tc.start), b = Math.min(e, tc.start + tc.dur); if (b - a < .01) return;
  commit(); replaceRange(t, a, b, { ...tc, id: uid(), start: a, offset: tc.offset + (a - tc.start), dur: b - a, name: take.name, fin: 0, fout: 0 });
  UI.sel = { track: t, clip: null }; render(); status(`Comping: ${take.name} de ${bbt(a)} a ${bbt(b)}`);
}

// ---------- dibujo del arreglo (lienzos del tamaño de la vista) ----------
const contentW = () => Math.max(($('arrange').clientWidth || 900) - HEAD, (Math.max(projectEnd(), UI.pos, P.loop?.b || 0) + 40) * UI.pps);
const viewW = () => Math.max(50, ($('arrange').clientWidth || 900) - HEAD);
const v0 = () => $('arrange').scrollLeft / UI.pps;
function prep(cv, h) { const d = DPR(), w = viewW(); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.width = w + 'px'; cv.style.height = h + 'px'; } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return [g, w, h, d]; }
function gridLines(g, w, h, vs) {
  const bar = barLen() * UI.pps, beat = beatLen() * UI.pps, x0 = -((vs * UI.pps) % bar);
  if (bar > 80) { g.fillStyle = '#0F131A'; for (let x = -((vs * UI.pps) % beat); x < w; x += beat) g.fillRect(Math.round(x), 0, 1, h); }
  g.fillStyle = '#161B24'; for (let x = x0; x < w; x += bar) g.fillRect(Math.round(x), 0, 1, h);
}
function drawRuler() {
  const c = $('ruler'), [g, w] = prep(c, 34), vs = v0(); $('rspace').style.width = contentW() + 'px';
  g.fillStyle = '#0B0E13'; g.fillRect(0, 0, w, 34); g.fillStyle = '#1C222D'; g.fillRect(0, 33, w, 1);
  if (P.loop) { g.fillStyle = P.punch ? '#5a1a22' : '#0D2A33'; g.fillRect((P.loop.a - vs) * UI.pps, 0, (P.loop.b - P.loop.a) * UI.pps, 8); g.fillStyle = P.punch ? '#FF5A4E' : '#38E1FF'; g.fillRect((P.loop.a - vs) * UI.pps, 7, (P.loop.b - P.loop.a) * UI.pps, 1); }
  const bar = barLen(), bpx = bar * UI.pps, every = bpx < 28 ? Math.ceil(28 / bpx) * (bpx < 8 ? 4 : 1) : 1;
  g.font = '600 12px "JetBrains Mono",ui-monospace,monospace';
  for (let i = Math.max(0, Math.floor(vs / bar) - 1); (i * bar - vs) * UI.pps < w; i++) {
    const x = Math.round((i * bar - vs) * UI.pps) + .5;
    if (i % every === 0) { g.fillStyle = '#3A4352'; g.fillRect(x, 22, 1, 12); g.fillStyle = '#C9D1DE'; g.fillText(String(i + 1), x + 4, 21); }
    if (bpx > 60) for (let k = 1; k < P.sig[0]; k++) { g.fillStyle = '#232A36'; g.fillRect(x + k * beatLen() * UI.pps, 28, 1, 6); }
  }
  g.font = '600 10px "JetBrains Mono",ui-monospace,monospace';
  for (const m of P.markers) { const x = (m.t - vs) * UI.pps; if (x < -200 || x > w) continue; g.fillStyle = '#FFC23D'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, 0); g.lineTo(x, 9); g.fill(); g.fillText(m.label.slice(0, 22), x + 10, 9); }
}
function drawClip(g, t, c, x, h, vs, sel, aud, X, dim) {
  const cw = Math.max(3, c.dur * UI.pps), w = viewW(); if (x > w || x + cw < 0) return;
  const y0 = dim ? 2 : 4, hh = h - y0 * 2, r = Math.min(8, cw / 2, hh / 3), on = aud && !dim;
  g.save(); g.beginPath(); g.roundRect(x + .5, y0 + .5, cw - 1, hh - 1, r);
  g.fillStyle = t.color + (dim ? '0d' : aud ? '1c' : '0a'); g.fill();
  g.strokeStyle = sel ? '#ffffff' : t.color + (dim ? '55' : aud ? 'd0' : '4d'); g.lineWidth = sel ? 2 : 1.2; g.stroke();
  if (on) { g.strokeStyle = t.color + '30'; g.lineWidth = 4; g.stroke(); }
  g.clip();
  const top = dim ? y0 : y0 + 15;
  if (!dim) { g.fillStyle = sel ? '#ffffff' : aud ? t.color : '#8A94A6'; g.font = '600 10px "JetBrains Mono",ui-monospace,monospace'; g.fillText((c.name || t.name).toUpperCase() + (c.gain ? `  ${c.gain > 0 ? '+' : ''}${c.gain.toFixed(1)} dB` : ''), Math.max(x, 0) + 7, y0 + 11); }
  const px0 = Math.max(0, Math.floor(-x)), px1 = Math.min(Math.ceil(cw), Math.ceil(w - x) + 1), mid = top + (h - y0 - top) / 2, amp = (h - y0 - top - 4) / 2;
  g.save(); g.beginPath(); g.rect(0,top,w,h-y0-top); g.clip();
  // Halo suave (una pasada más ancha y translúcida) y forma de onda nítida encima.
  if (on) drawWave(g, c.buf, { x0: x, px0, px1, pps: UI.pps, off: c.offset, mid, amp: amp * waveScale * 1.12, env: clipEnv(c, X?.get(c)), color: t.color + '38' });
  drawWave(g, c.buf, { x0: x, px0, px1, pps: UI.pps, off: c.offset, mid, amp: amp * waveScale, env: clipEnv(c, X?.get(c)), color: dim ? t.color + '88' : aud ? t.color : '#3a4752' });
  g.restore();
  const xv = X?.get(c);
  if (xv?.xin) { const xw = xv.xin * UI.pps; g.strokeStyle = '#ffe9a8'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, h - y0); g.lineTo(x + xw, top); g.moveTo(x, top); g.lineTo(x + xw, h - y0); g.stroke(); g.fillStyle = '#ffe9a822'; g.fillRect(x, top, xw, h - top - y0); }
  if (!dim) {
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 1;
    if (c.fin) { g.beginPath(); g.moveTo(x, h - y0); g.lineTo(x + c.fin * UI.pps, 16); g.stroke(); }
    if (c.fout) { g.beginPath(); g.moveTo(x + cw - c.fout * UI.pps, 16); g.lineTo(x + cw, h - y0); g.stroke(); }
    g.fillStyle = '#fff8'; g.fillRect(x + c.fin * UI.pps - 3, 16, 6, 6); g.fillRect(x + cw - c.fout * UI.pps - 3, 16, 6, 6);
  }
  g.restore();
}
const tCanvas = new WeakMap();
function drawLane(t, cv) {
  tCanvas.set(t,cv);
  const take = UI.rec?.takes.find(k => k.t.id === t.id);
  if (take) take.canvas = cv;
  const h = UI.lh - 1, [g, w] = prep(cv, h), vs = v0();
  g.fillStyle = UI.sel.track === t ? '#0C1016' : isBus(t) ? '#0A0C11' : '#090B0F'; g.fillRect(0, 0, w, h);
  if (P.loop) { g.fillStyle = '#0B1C22'; g.fillRect((P.loop.a - vs) * UI.pps, 0, (P.loop.b - P.loop.a) * UI.pps, h); }
  gridLines(g, w, h, vs);
  if (!isAudio(t)) { g.fillStyle = '#8A94A6'; g.font = '12px "Space Grotesk",system-ui'; g.fillText(isBus(t) ? 'Bus auxiliar · recibe de: ' + (P.tracks.filter(x => x.out === t.id || x.sends?.[t.id]?.lvl > 0).map(x => x.name).join(', ') || '—') : 'VCA · controla: ' + (P.tracks.filter(x => x.vca === t.id).map(x => x.name).join(', ') || '—'), 10, h / 2); return; }
  const aud = audible(t), X = xfades(t);
  for (const c of t.clips) drawClip(g, t, c, (c.start - vs) * UI.pps, h, vs, UI.sel.clip === c, aud, X);
  if (UI.rec) drawRecording(t,g,w,h,vs);
}
// carril de toma: el material usado en el comp se resalta
function drawTake(t, take, cv) {
  const h = TAKE_H - 1, [g, w] = prep(cv, h), vs = v0(); g.fillStyle = '#07090C'; g.fillRect(0, 0, w, h); gridLines(g, w, h, vs);
  const tc = take.clip; drawClip(g, t, tc, (tc.start - vs) * UI.pps, h, vs, false, true, null, true);
  for (const c of t.clips) { if (c.buf !== tc.buf) continue; const a = Math.max(c.offset, tc.offset), b = Math.min(c.offset + c.dur, tc.offset + tc.dur); if (b <= a) continue; const s = tc.start + (a - tc.offset); g.fillStyle = t.color + '55'; g.fillRect((s - vs) * UI.pps, 1, (b - a) * UI.pps, h - 2); g.fillStyle = t.color; g.fillRect((s - vs) * UI.pps, h - 4, (b - a) * UI.pps, 3); }
  if (UI.swipe?.take === take) { const a = Math.min(UI.swipe.a, UI.swipe.b), b = Math.max(UI.swipe.a, UI.swipe.b); g.fillStyle = '#ffffff30'; g.fillRect((a - vs) * UI.pps, 0, (b - a) * UI.pps, h); }
}
function drawAuto(t, key, cv) {
  const h = AUTO_H - 1, [g, w, , d] = prep(cv, h), dd = defOf(t, key); if (!dd) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  A.drawLane(g, dd, t.auto[key], { w: w * d, h: h * d, pps: UI.pps, v0: v0(), color: t.color, dpr: d, sel: UI.autoSel, grid: gg => { gg.save(); gg.scale(d, d); gridLines(gg, w, h, v0()); gg.restore(); } });
}
function drawCursor() {
  $('lcd-bars').textContent = bbt(UI.pos); $('lcd-time').textContent = hms(UI.pos);
  const ph = $('playhead'); if (ph) ph.style.left = (UI.pos * UI.pps) + 'px';
  const cur = $('cursor'); cur.style.left = (HEAD + UI.pos * UI.pps) + 'px'; cur.style.height = Math.max($('lanes').scrollHeight + 34, $('arrange').clientHeight) + 'px';
}
let drawPending = false;
function drawAll() { if (drawPending) return; drawPending = true; requestAnimationFrame(() => { drawPending = false; drawRuler(); document.querySelectorAll('#lanes canvas[data-draw]').forEach(cv => cv.__draw?.()); }); }
drawWave.onReady = drawAll;
function render() {
  $('empty').hidden = P.tracks.length > 0; document.documentElement.style.setProperty('--lh', UI.lh + 'px');
  drawRuler();
  const lanes = $('lanes'), cw = contentW(); lanes.replaceChildren();
  const row = (cls, h, head, draw, mouse) => { const lane = document.createElement('div'); lane.className = 'lane ' + cls; lane.style.height = h + 'px'; lane.innerHTML = `<div class="thead">${head}</div><div class="lcont" style="width:${cw}px"><canvas data-draw></canvas></div>`; const cv = lane.querySelector('canvas'); cv.__draw = () => draw(cv); lanes.append(lane); draw(cv); mouse?.(cv); return lane; };
  for (const t of P.tracks) {
    const sel = UI.sel.track === t, kindIc = isBus(t) ? '⇉ BUS' : isVca(t) ? '▤ VCA' : t.source === 'pedal' ? '🎸 Pedalera GuitAIr' : '🎙 ' + (t.inCh === 'stereo' ? 'Entradas 1–2' : t.inCh === 'mono1' ? 'Entrada 2' : 'Entrada 1');
    const head = `<div class="col" style="background:${t.color}"></div><div class="body">
      <div class="top"><input value="${esc(t.name)}" aria-label="Nombre de pista"></div>
      <div class="msri"><button class="tb m ${t.mute ? 'on' : ''}" data-k="mute" title="Silencio" aria-label="Silencio · ${esc(t.name)}" aria-pressed="${!!t.mute}">M</button>${isVca(t) ? '' : `<button class="tb s ${t.solo ? 'on' : ''}" data-k="solo" title="Solo" aria-label="Solo · ${esc(t.name)}" aria-pressed="${!!t.solo}">S</button>`}${isAudio(t) ? `<button class="tb r ${t.arm ? 'on' : ''}" data-k="arm" title="Armar para grabar" aria-label="Armar para grabar · ${esc(t.name)}" aria-pressed="${!!t.arm}">R</button><button class="tb i ${t.mon ? 'on' : ''}" data-k="mon" title="Escuchar la entrada" aria-label="Escuchar la entrada · ${esc(t.name)}" aria-pressed="${!!t.mon}">I</button>` : ''}</div>
      <div class="src">${kindIc} · ${formatDb(t.vol)} dB${t.group ? ' · G' + t.group : ''}${t.out ? ' → ' + esc(byId(t.out)?.name || '') : ''}</div>
      <div class="hrow"><div class="hmeter"><i data-meter="${t.id}"></i></div><button class="tb a ${t.autoShow.length ? 'on' : ''}" data-k="auto" title="Carriles de automatización · A">A</button>${t.takes.length ? `<button class="tb t ${t.showTakes ? 'on' : ''}" data-k="takes" title="Carriles de tomas (comping)">T${t.takes.length}</button>` : ''}</div></div>`;
    const lane = row((sel ? 'sel ' : '') + (isBus(t) ? 'bus' : isVca(t) ? 'vca' : ''), UI.lh, head, cv => drawLane(t, cv), cv => laneMouse(t, cv));
    lane.dataset.id = t.id;
    lane.querySelector('input').onchange = e => { commit(); t.name = e.target.value; render(); };
    lane.querySelectorAll('[data-k]').forEach(b => b.onclick = ev => { ev.stopPropagation(); toggleTrack(t, b.dataset.k); });
    lane.querySelector('.thead').onmousedown = e => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') select(t, null); };
    if (t.showTakes) t.takes.forEach((tk, i) => {
      const r = row('take', TAKE_H, `<div class="col" style="background:${t.color}55"></div><div class="body tk"><span title="${esc(tk.name)}">${esc(tk.name)}</span><button class="tb" data-a="use" title="Usar la toma entera en el comp">▶</button><button class="tb" data-a="up" title="Subir">▲</button><button class="tb" data-a="del" title="Quitar la toma de la lista (el audio usado en el comp se conserva)">✕</button></div>`, cv => drawTake(t, tk, cv), cv => takeMouse(t, tk, cv));
      r.dataset.id = t.id; r.querySelector('[data-a=use]').onclick = () => compRange(t, tk, tk.clip.start, tk.clip.start + tk.clip.dur);
      r.querySelector('[data-a=del]').onclick = () => { commit(); t.takes = t.takes.filter(x => x !== tk); render(); };
      r.querySelector('[data-a=up]').onclick = () => { if (!i) return; commit(); [t.takes[i - 1], t.takes[i]] = [t.takes[i], t.takes[i - 1]]; render(); };
    });
    for (const key of t.autoShow) {
      const defs = A.targets(t, CATALOG, busesFor(t)), d = defs.find(x => x.key === key); if (!d) continue;
      const opts = defs.map(x => `<option value="${x.key}" ${x.key === key ? 'selected' : ''}>${A.has(t.auto[x.key]) ? '● ' : ''}${esc(x.label)}</option>`).join('');
      const r = row('auto', AUTO_H, `<div class="col" style="background:${t.color}33"></div><div class="body au"><select data-a="key" title="Parámetro automatizado">${opts}</select><div class="aurow"><select data-a="mode" title="Modo de automatización de la pista"><option value="off">Off</option><option value="read">Read</option><option value="touch">Touch</option><option value="latch">Latch</option></select><button class="tb" data-a="add" title="Otro carril">＋</button><button class="tb" data-a="clr" title="Borrar la automatización de este parámetro">⌫</button><button class="tb" data-a="hide" title="Ocultar carril">−</button></div></div>`, cv => drawAuto(t, key, cv), cv => autoMouse(t, key, cv));
      r.dataset.id = t.id; const ks = r.querySelector('[data-a=key]'), ms = r.querySelector('[data-a=mode]'); ms.value = t.autoMode;
      ks.onchange = () => { t.autoShow[t.autoShow.indexOf(key)] = ks.value; t.autoShow = [...new Set(t.autoShow)]; render(); dirty(); };
      ms.onchange = () => { changeMode(t, ms.value); };
      r.querySelector('[data-a=add]').onclick = () => { const nx = defs.find(x => !t.autoShow.includes(x.key)); if (nx) { t.autoShow.push(nx.key); render(); dirty(); } };
      r.querySelector('[data-a=clr]').onclick = () => { commit(); UI.writing.delete(t.id + key); delete t.auto[key]; refreshAuto(t,key); live(); render(); };
      r.querySelector('[data-a=hide]').onclick = () => { t.autoShow = t.autoShow.filter(k => k !== key); render(); dirty(); };
    }
  }
  strips(); drawCursor(); inspector(); browserMarkers();
}
function select(t, c) { UI.sel.track = t; UI.sel.clip = c; render(); }
function groupOf(t) { return t.group ? P.tracks.filter(x => x.group === t.group && x !== t) : []; }
function toggleTrack(t, k) {
  if (k === 'auto') { t.autoShow = t.autoShow.length ? [] : [Object.keys(t.auto).find(x => A.has(t.auto[x])) || 'vol']; render(); dirty(); return; }
  if (k === 'takes') { t.showTakes = !t.showTakes; render(); return; }
  if (k === 'arm') { t.arm = !t.arm; if (t.arm) UI.sel.track = t; }
  else if (k === 'mon') { t.mon = !t.mon; t.mon ? startMonitor(t) : stopMonitor(t); }
  else { t[k] = !t[k]; for (const o of groupOf(t)) o[k] = t[k]; }
  live(); render();
}
const laneAt = y => { for (const l of document.querySelectorAll('.lane:not(.take):not(.auto)')) { const r = l.getBoundingClientRect(); if (y >= r.top && y < r.bottom) return byId(l.dataset.id); } return null; };
function laneMouse(t, cv) {
  if (!isAudio(t)) { cv.onmousedown = () => select(t, null); return; }
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left + v0() * UI.pps, e.clientY - r.top]; };
  cv.onmousedown = e => {
    const [x, y] = at(e), time = x / UI.pps;
    const c = t.clips.slice().reverse().find(c => time >= c.start && time <= c.start + c.dur);
    if (!c) { UI.pos = snapT(time, e); select(t, null); if (UI.playing && !UI.rec) startPlay(UI.pos); return; }
    select(t, c);
    const cx = c.start * UI.pps, cw = c.dur * UI.pps, near = (a, b) => Math.abs(a - b) < 7;
    const mode = y < 24 && near(x, cx + c.fin * UI.pps) ? 'fin' : y < 24 && near(x, cx + cw - c.fout * UI.pps) ? 'fout' : near(x, cx) ? 'l' : near(x, cx + cw) ? 'r' : 'm';
    const o = { ...c }, x0 = e.clientX; let moved = false, owner = t;
    const mv = ev => {
      if (!moved && Math.abs(ev.clientX - x0) < 3 && mode !== 'm') return; if (!moved) { commit(); moved = true; }
      const d = (ev.clientX - x0) / UI.pps;
      if (mode === 'm') { c.start = snapT(o.start + d, ev); const nt = laneAt(ev.clientY); if (nt && nt !== owner && isAudio(nt)) { owner.clips = owner.clips.filter(x => x !== c); nt.clips.push(c); owner = nt; UI.sel.track = nt; render(); return; } }
      else if (mode === 'l') { const ns = clamp(snapT(o.start + d, ev), o.start - o.offset, o.start + o.dur - .02), dd = ns - o.start; c.start = ns; c.offset = o.offset + dd; c.dur = o.dur - dd; }
      else if (mode === 'r') { const ne = clamp(snapT(o.start + o.dur + d, ev), o.start + .02, o.start + c.buf.duration - o.offset); c.dur = ne - o.start; }
      else if (mode === 'fin') c.fin = clamp(o.fin + d, 0, c.dur - c.fout);
      else if (mode === 'fout') c.fout = clamp(o.fout - d, 0, c.dur - c.fin);
      const lc = document.querySelector(`.lane[data-id="${owner.id}"]:not(.take):not(.auto) canvas`); if (lc) drawLane(owner, lc);
    };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); if (moved) { if (UI.playing && !UI.rec) startPlay(now()); render(); dirty(); } };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
  cv.onmousemove = e => { const [x, y] = at(e), tm = x / UI.pps, c = t.clips.find(c => tm >= c.start && tm <= c.start + c.dur); if (!c) { cv.style.cursor = 'text'; return; } const cx = c.start * UI.pps, cw = c.dur * UI.pps; cv.style.cursor = (y < 24 && (Math.abs(x - cx - c.fin * UI.pps) < 7 || Math.abs(x - cx - cw + c.fout * UI.pps) < 7)) ? 'crosshair' : (Math.abs(x - cx) < 7 || Math.abs(x - cx - cw) < 7) ? 'ew-resize' : 'grab'; };
}
// Comping por barrido: arrastrar sobre un carril de toma lleva ese fragmento al comp; un clic usa la toma entera.
function takeMouse(t, take, cv) {
  cv.style.cursor = 'cell';
  cv.onmousedown = e => {
    const r = cv.getBoundingClientRect(), tm = ev => snapT((ev.clientX - r.left) / UI.pps + v0(), ev);
    UI.swipe = { take, a: tm(e), b: tm(e) }; let moved = false;
    const mv = ev => { UI.swipe.b = tm(ev); moved = moved || Math.abs(UI.swipe.b - UI.swipe.a) > 0; drawTake(t, take, cv); };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const s = UI.swipe; UI.swipe = null; if (moved && Math.abs(s.b - s.a) > .02) compRange(t, take, Math.min(s.a, s.b), Math.max(s.a, s.b)); else compRange(t, take, take.clip.start, take.clip.start + take.clip.dur); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
}
// Carril de automatización: clic añade punto, arrastrar mueve, doble clic borra, Alt+arrastrar sobre un tramo curva.
function autoMouse(t, key, cv) {
  const d = defOf(t, key);
  cv.onmousedown = e => {
    const r = cv.getBoundingClientRect(), h = r.height, geo = ev => ({ x: ev.clientX - r.left, y: ev.clientY - r.top, h, pps: UI.pps, v0: v0() });
    const lane = t.auto[key] ??= { pts: [] }, gm = geo(e), hit = A.hitPoint(d, lane, gm), time = gm.x / UI.pps + gm.v0;
    commit();
    if (e.altKey && !hit) { // curvatura del tramo
      const seg = lane.pts.slice().reverse().find(p => p.t <= time); if (!seg) return; const c0 = seg.c || 0, y0 = e.clientY;
      const mv = ev => { seg.c = clamp(c0 + (y0 - ev.clientY) / 80, -1, 1); drawAuto(t, key, cv); refreshAuto(t, key); };
      const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); live(); dirty(); };
      addEventListener('mousemove', mv); addEventListener('mouseup', up); return;
    }
    let p = hit;
    if (!p) { p = { t: snapT(time, e), v: A.denorm(d, A.laneY(h, gm.y)), c: 0 }; if (!lane.pts.length) lane.pts.push({ t: 0, v: d.def(), c: 0 }); lane.pts.push(p); lane.pts.sort((a, b) => a.t - b.t); }
    UI.autoSel = new Set([p]); drawAuto(t, key, cv); refreshAuto(t, key);
    const mv = ev => { const g2 = geo(ev); p.t = Math.max(0, ev.shiftKey ? p.t : snapT(g2.x / UI.pps + g2.v0, ev)); p.v = A.denorm(d, A.laneY(h, g2.y)); lane.pts.sort((a, b) => a.t - b.t); drawAuto(t, key, cv); refreshAuto(t, key); const o = $('status'); o.textContent = `${d.label}: ${d.fmt(p.v)} en ${bbt(p.t)}`; };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); live(); dirty(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
  cv.ondblclick = e => { const r = cv.getBoundingClientRect(), lane = t.auto[key]; const hit = A.hitPoint(d, lane, { x: e.clientX - r.left, y: e.clientY - r.top, h: r.height, pps: UI.pps, v0: v0() }); if (hit) { commit(); lane.pts = lane.pts.filter(p => p !== hit); drawAuto(t, key, cv); refreshAuto(t, key); live(); dirty(); } };
}

// ---------- mezclador ----------
function knob(value, min, max, label, set, fmt, size = 34, accent = '#3fd0ff', style = 'alu', onEnd) {
  const w = document.createElement('div'); w.style.textAlign = 'center';
  const L = knobLayers(size, accent, style), k = document.createElement('div'); k.className = 'hwknob'; k.title = label + ' · arrastra; doble clic para restablecer; Mayús para ajuste fino';
  k.style.width = k.style.height = size + 'px'; k.style.margin = '0 auto';
  const base = new Image(), cap = new Image(), gloss = new Image(); base.src = L.base; cap.src = L.cap; gloss.src = L.gloss; k.append(base, cap, gloss);
  const l = document.createElement('div'); l.className = 'knob-l';
  const show = v => { cap.style.transform = `rotate(${-135 + 270 * (v - min) / (max - min)}deg)`; l.textContent = fmt ? fmt(v) : label; };
  show(value);
  k.onpointerdown = e => { k.setPointerCapture(e.pointerId); const y0 = e.clientY, v0 = value; k.onpointermove = ev => { value = clamp(v0 + (y0 - ev.clientY) * (max - min) / (ev.shiftKey ? 600 : 150), min, max); show(value); set(value); }; k.onpointerup = () => { k.onpointermove = null; onEnd?.(); dirty(); }; };
  k.ondblclick = () => { value = (min < 0 && max > 0) ? 0 : min; show(value); set(value); onEnd?.(); };
  k.onwheel = e => { e.preventDefault(); value = clamp(value - Math.sign(e.deltaY) * (max - min) / 50, min, max); show(value); set(value); dirty(); };
  w.append(k, l); return w;
}
// Fader con la ley de la consola BENZAI (+10 arriba, 0 dB al 76 %, −∞ abajo) y piezas de su acabado hardware.
function hwFader(db, set, onEnd, max = 10) {
  const f = document.createElement('div'); f.className = 'bzfader'; f.tabIndex = 0; f.title = 'Arrastra · doble clic: 0 dB · Mayús: ajuste fino · rueda';
  f.innerHTML = '<div class="slot"></div><div class="scale">' + [10, 5, 0, -5, -10, -20, -30, -40, -60].filter(x => x <= max).map(x => `<span style="bottom:${dbToPos(x) * 100}%">${x > 0 ? '+' + x : x}</span>`).join('') + '<span style="bottom:0">∞</span></div><div class="cap"></div>';
  const cap = f.querySelector('.cap'); let v = db;
  const show = x => { v = x; f.style.setProperty('--led-pos', dbToPos(x) * 100 + '%'); cap.style.bottom = `calc(${dbToPos(x)} * (100% - 40px))`; };
  // Pointer coordinates are physical CSS pixels, even in the compact zoomed mixer.
  const H = () => Math.max(1, f.getBoundingClientRect().height - cap.getBoundingClientRect().height);
  f.onpointerdown = e => { f.setPointerCapture(e.pointerId); const y0 = e.clientY, p0 = dbToPos(v); const r = cap.getBoundingClientRect(); if (e.target !== cap && (e.clientY < r.top || e.clientY > r.bottom)) { const fr = f.getBoundingClientRect(); const p = clamp((fr.bottom - r.height / 2 - e.clientY) / H(), 0, 1); show(Math.min(max, posToDb(p))); set(v); }
    const p1 = dbToPos(v); f.onpointermove = ev => { const p = clamp(p1 + (y0 - ev.clientY) / H() * (ev.shiftKey ? .15 : 1), 0, 1); show(Math.min(max, posToDb(p))); set(v); }; f.onlostpointercapture = f.onpointerup = f.onpointercancel = () => { if (!f.onpointermove) return; f.onpointermove = null; onEnd?.(); dirty(); }; void p0; };
  f.ondblclick = () => { show(0); set(0); onEnd?.(); };
  f.onwheel = e => { e.preventDefault(); const nv = v <= OFF_DB ? -60 : clamp(Math.round((v - Math.sign(e.deltaY) * .5) * 10) / 10, -60, max); show(nv); set(nv); dirty(); };
  f.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const nv = clamp(v + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? .1 : 1), -60, max); show(nv); set(nv); dirty(); } };
  show(db); f.show = show; return f;
}
function strips() {
  const box = $('strips'); box.replaceChildren(); UI.faders.clear();
  for (const t of P.tracks) {
    const s = document.createElement('div'); s.className = 'strip' + (UI.sel.track === t ? ' sel' : '') + (isBus(t) ? ' bus' : isVca(t) ? ' vca' : '');
    const outOpts = isVca(t) ? '' : `<select class="route" title="Salida de la pista"><option value="">→ Master</option>${busesFor(t).map(b => `<option value="${b.id}" ${t.out === b.id ? 'selected' : ''}>→ ${esc(b.name)}</option>`).join('')}</select>`;
    s.innerHTML = `<div class="cap" style="background:${t.color}"></div>${isVca(t) ? '<div class="vcatag">VCA</div>' : `<div class="ins"><button class="${t.eq.on ? 'on' : ''}" data-i="eq">EQ</button><button class="${t.comp.on ? 'on' : ''}${t.comp.sc ? ' sc' : ''}" data-i="comp" title="${t.comp.sc ? 'Sidechain desde ' + esc(byId(t.comp.sc)?.name || '') : 'Compresor'}">DYN</button><button class="${t.fx?.some(f => f.on) ? 'on' : ''}" data-fx title="Plugins de la pista">FX${t.fx?.length ? ' ' + t.fx.length : ''}</button></div>${outOpts}`}`;
    s.querySelector('.route')?.addEventListener('change', e => { commit(); t.out = e.target.value; rebuild(); });
    s.addEventListener('click', e => { if(document.body.dataset.view==='mix' && e.target.closest('[data-fx],[data-i]')){ document.body.classList.add('details'); $('show-inspector').setAttribute('aria-pressed','true'); } },true);
    s.querySelector('[data-fx]')?.addEventListener('click', () => { UI.sel.track = t; UI.sel.clip = null; render(); setTimeout(() => document.querySelector('#inspector .plugins')?.scrollIntoView({ block: 'start' }), 60); });
    s.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { commit(); t[b.dataset.i].on = !t[b.dataset.i].on; UI.sel.track = t; live(); render(); });
    if (!isVca(t)) {
      const k = document.createElement('div'); k.className = 'knobs';
      k.append(knob(t.rev, 0, 1, 'Envío a reverb' + (t.revPre ? ' (pre)' : ''), v => { touchValue(t, 'rev', v); t.rev = v; live(); }, v => (t.revPre ? 'pR' : 'R') + Math.round(v * 100), 26, '#8f7bff', 'black', () => touchRelease(t, 'rev')), knob(t.dly, 0, 1, 'Envío a delay' + (t.dlyPre ? ' (pre)' : ''), v => { touchValue(t, 'dly', v); t.dly = v; live(); }, v => (t.dlyPre ? 'pD' : 'D') + Math.round(v * 100), 26, '#ffd24d', 'black', () => touchRelease(t, 'dly')),
        knob(t.pan, -1, 1, 'Paneo', v => { touchValue(t, 'pan', v); t.pan = v; live(); }, v => Math.abs(v) < .01 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100), 28, t.color, 'alu', () => touchRelease(t, 'pan')));
      s.append(k);
    }
    const fb = document.createElement('div'); fb.className = 'fadebox'; const db = document.createElement('div'); db.className = 'db';
    const fd = hwFader(eff(t, 'vol', t.vol), v => {
      const delta = v - t.vol; touchValue(t, 'vol', v); t.vol = v; db.textContent = formatDb(v);
      for (const o of groupOf(t)) { o.vol = o.vol <= OFF_DB ? o.vol : clamp(Math.round((o.vol + delta) * 10) / 10, -60, 10); UI.faders.get(o.id)?.show(o.vol); }
      if (isVca(t)) live(); else live();
    }, () => touchRelease(t, 'vol'));
    UI.faders.set(t.id, { show: x => { fd.show(x); db.textContent = formatDb(x); } });
    const vm = document.createElement('div'); vm.className = 'vm'; vm.innerHTML = isVca(t) ? '' : `<i class="v" data-meter="${t.id}"></i>`;
    fb.append(fd, vm); db.textContent = formatDb(eff(t, 'vol', t.vol));
    const msr = document.createElement('div'); msr.className = 'msr'; msr.innerHTML = `<button class="tb m ${t.mute ? 'on' : ''}" data-k="mute" aria-label="Silencio · ${esc(t.name)}" aria-pressed="${!!t.mute}">M</button>${isVca(t) ? '' : `<button class="tb s ${t.solo ? 'on' : ''}" data-k="solo" aria-label="Solo · ${esc(t.name)}" aria-pressed="${!!t.solo}">S</button>`}${isAudio(t) ? `<button class="tb r ${t.arm ? 'on' : ''}" data-k="arm" aria-label="Armar · ${esc(t.name)}" aria-pressed="${!!t.arm}">R</button>` : ''}`;
    msr.querySelectorAll('[data-k]').forEach(b => b.onclick = () => toggleTrack(t, b.dataset.k));
    const am = document.createElement('div'); am.className = 'amode ' + t.autoMode; am.title = 'Modo de automatización (clic para cambiar)'; am.textContent = { off: 'OFF', read: 'READ', touch: 'TOUCH', latch: 'LATCH' }[t.autoMode] + (t.group ? ' · ' + t.group : '');
    am.onclick = () => { const m = ['read', 'touch', 'latch', 'off']; changeMode(t, m[(m.indexOf(t.autoMode) + 1) % 4]); };
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = t.name; nm.style.borderBottom = '2px solid ' + t.color;
    msr.append(am); s.append(fb, db, msr, nm); s.onmousedown = e => { if (e.target === s || e.target === nm) select(t, null); };
    box.append(s);
  }
  const ret = (name, key, meter, extra) => {
    const s = document.createElement('div'); s.className = 'strip fxret'; s.innerHTML = `<div class="cap" style="background:#55606b"></div><div class="knob-l" style="margin:2px 0 4px">RETORNO BENZAI</div>`;
    extra?.(s);
    const fb = document.createElement('div'); fb.className = 'fadebox'; const db = document.createElement('div'); db.className = 'db'; const v0_ = P[key] ?? 0; db.textContent = formatDb(v0_);
    fb.append(hwFader(v0_, v => { P[key] = v; db.textContent = formatDb(v); setMaster(G, ac); dirty(); }), Object.assign(document.createElement('div'), { className: 'vm', innerHTML: `<i class="v" data-meter="${meter}"></i>` }));
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = name; s.append(fb, db, nm); box.append(s);
  };
  ret('REVERB', 'revRet', 'rev', s => { const k = document.createElement('div'); k.className = 'knobs'; k.append(knob(P.revSize || 2.4, .4, 8, 'Tiempo RT60', v => { P.revSize = Math.round(v * 10) / 10; G.rev.set(revParams()); }, v => v.toFixed(1) + ' s'), knob(P.revType || 1, 1, 3, 'Tipo: hall / plate / room', v => { P.revType = Math.round(v); G.rev.set(revParams()); }, v => ['HALL', 'PLATE', 'ROOM'][Math.round(v) - 1])); s.append(k); });
  ret('DELAY', 'dlyRet', 'dly', s => { const k = document.createElement('div'); k.className = 'knobs'; const notes = [.25, .5, .75, 1, 1.5], near = v => notes.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); k.append(knob(P.dlyNote || .75, .25, 1.5, 'Tiempo (sincronizado al tempo)', v => { P.dlyNote = near(v); setMaster(G, ac); }, v => ({ .25: '1/16', .5: '1/8', .75: '1/8·', 1: '1/4', 1.5: '1/4·' })[near(v)]), knob(P.dlyFb ?? .35, 0, .8, 'Repeticiones', v => { P.dlyFb = v; setMaster(G, ac); }, v => 'FB ' + Math.round(v * 100))); s.append(k); });
  const m = document.createElement('div'); m.className = 'strip master';
  m.innerHTML = `<div class="cap" style="background:#fff"></div><div class="ins"><button class="${P.limiter !== false ? 'on' : ''}" id="lim" title="Limitador de pico verdadero BENZAI (4×, anticipación 1,5 ms)">TP LIM ${String(P.ceiling ?? -1).replace('.', ',').replace('-', '−')}</button></div><div class="lim-gr" id="lim-gr">GR 0,0 dB</div>
    <div class="ins mon"><button id="mono" class="${UI.mono ? 'on' : ''}" title="Escucha en mono (comprobar fase)">MONO</button><button id="dim" class="${UI.dim ? 'on' : ''}" title="Atenuar la escucha −20 dB">DIM</button></div>
    <div class="ins ab"><button id="ab-a" class="${UI.ab === 'A' ? 'on' : ''}" title="Escuchar la mezcla">MEZCLA</button><button id="ab-b" class="${UI.ab === 'B' ? 'on ref' : ''}" title="${REF ? 'Escuchar la referencia «' + esc(P.ref?.name) + '» con volumen igualado · Q' : 'Carga una referencia en el inspector de sesión'}">REF</button></div><div class="loud" id="loud"><span>INT</span><b>—</b></div>
    <div class="mreadout" id="mreadout" title="Doble clic: reiniciar la medición"><div><small>INTEGRADO</small><b id="m-int">—</b></div><div><small>TRUE PEAK</small><b id="m-tp">—</b></div><div><small>LRA</small><b id="m-lra">—</b></div><div><small>FASE</small><b id="m-phase">—</b></div></div>`;
  const fb = document.createElement('div'); fb.className = 'fadebox'; const db = document.createElement('div'); db.className = 'db'; db.textContent = formatDb(P.masterVol || 0);
  fb.append(hwFader(P.masterVol || 0, v => { P.masterVol = v; db.textContent = formatDb(v); setMaster(G, ac); dirty(); }), Object.assign(document.createElement('div'), { className: 'vm', innerHTML: '<i class="v" data-meter="master"></i>' }), Object.assign(document.createElement('div'), { className: 'vm', innerHTML: '<i class="v" data-meter="master"></i>' }));
  const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = 'MASTER'; m.append(fb, db, nm); box.append(m);
  m.querySelector('#lim').onclick = () => { commit(); P.limiter = P.limiter === false; setMaster(G, ac); render(); };
  m.querySelector('#mono').onclick = () => { UI.mono = !UI.mono; setMaster(G, ac); strips(); };
  m.querySelector('#dim').onclick = () => { UI.dim = !UI.dim; setMaster(G, ac); strips(); };
  m.querySelector('#ab-a').onclick = () => setAB('A'); m.querySelector('#ab-b').onclick = () => setAB('B');
  m.querySelector('#loud').ondblclick = m.querySelector('#mreadout').ondblclick = () => G.loud?.port.postMessage('reset');
  const an = document.createElement('div'); an.className = 'analysis'; box.append(an);
  AN = createAnalysis(an); AN.attach({ spec: G.spec, l: G.anL, r: G.anR }); AN.source(UI.ab === 'B' ? 'REFERENCIA · igualada ' + (REF ? formatDb(REF.match) + ' dB' : '') : 'MEZCLA', UI.ab === 'B');
}

// ---------- referencia A/B con volumen igualado ----------
function abGains(g = G) { if (!g?.live) return; const k = ac.currentTime, b = UI.ab === 'B' && REF; g.mixMon.gain.setTargetAtTime(b ? 0 : 1, k, .012); g.refGain.gain.setTargetAtTime(b ? db2g(REF.match) : 0, k, .012); }
function setAB(v) { if (v === 'B' && !REF) { status('Carga primero una canción de referencia (inspector de sesión → Referencia A/B).'); return; } UI.ab = v; abGains(); strips(); status(v === 'B' ? `Escuchando la referencia «${P.ref.name}» igualada a la mezcla (${formatDb(REF.match)} dB)` : 'Escuchando la mezcla'); }
function refStart(from, when, until) {
  if (!REF || !G.live) return; const s = ac.createBufferSource(); s.buffer = REF.buf; s.loop = true; s.connect(G.refGain);
  const off = from % REF.buf.duration; s.start(when, off); if (Number.isFinite(until)) s.stop(when + (until - from)); play.refs.push(s);
}
async function loadReference(file) {
  status('Analizando la referencia…');
  const b = await ac.decodeAudioData(await file.arrayBuffer()); const L = lufs(b);
  P.ref = { name: file.name.replace(/\.[^.]+$/, ''), bufId: bufId(b), rate: b.sampleRate, chs: b.numberOfChannels, lufs: L };
  pendingAudio.set('b:' + bufId(b), [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i)));
  REF = { buf: b, lufs: L, match: 0 }; await matchReference(); dirty(true); render();
}
async function matchReference() {
  if (!REF) return; let mix = UI.loud?.I;
  if (!Number.isFinite(mix) && projectEnd() > 0) { status('Midiendo la sonoridad de la mezcla para igualar…'); const out = await render0(null, 0, Math.min(projectEnd(), 120)); mix = lufs(out); }
  REF.mix = mix; REF.match = Number.isFinite(mix) && Number.isFinite(REF.lufs) ? clamp(mix - REF.lufs, -30, 12) : 0; if (P.ref) P.ref.match = REF.match; abGains(); dirty();
  status(`Referencia «${P.ref.name}»: ${REF.lufs.toFixed(1)} LUFS · mezcla ${Number.isFinite(mix) ? mix.toFixed(1) : '—'} LUFS · ganancia de igualación ${formatDb(REF.match)} dB`);
}

// ---------- inspector ----------
function row(label, v, min, max, step, unit, set, key, t) {
  const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}${unit}</output>`;
  const i = l.querySelector('input'), o = l.querySelector('output');
  const light = () => i.style.setProperty('--led-pos', (+i.value - min) / (max - min || 1));
  light();
  i.oninput = () => { light(); o.textContent = (+i.value) + unit; if (key && t) touchValue(t, key, +i.value); set(+i.value); }; i.onchange = () => { if (key && t) touchRelease(t, key); dirty(); };
  if (key && t && A.has(t.auto[key])) l.classList.add('automated');
  return l;
}
function sel(label, options, value, set) { const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${label}</span><select style="grid-column:2/4">${options.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('')}</select>`; const s = l.querySelector('select'); s.value = value; s.onchange = () => set(s.value); return l; }
function chk(label, value, set) { const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${label}</span><input type="checkbox" style="justify-self:start" ${value ? 'checked' : ''}>`; l.querySelector('input').onchange = e => set(e.target.checked); return l; }
function eqWindow(panel,eq,redraw,onChange) {
  const rows = [...panel.querySelectorAll('.row')];
  const bank = document.createElement('div');
  bank.className = 'eq-bank';
  for (const [start,end] of [[0,3],[3,5],[5,8],[8,11],[11,13],[13,15]]) {
    const strip = document.createElement('section');
    strip.append(...rows.slice(start,end));
    bank.append(strip);
  }
  const open = document.createElement('button');
  open.className = 'eq-expand';
  open.textContent = 'Ampliar EQ ↗';
  panel.append(bank,open);
  open.onclick = () => {
    const dlg = document.createElement('dialog');
    dlg.className = 'eq-console';
    dlg.setAttribute('aria-label','Ecualizador Benzai SVF');
    const anchor = document.createComment('EQ');
    panel.replaceWith(anchor);
    const close = document.createElement('button');
    close.textContent = 'Listo';
    close.onclick = () => dlg.close();
    const power = panel.querySelector('header button'), original = power.onclick;
    power.onclick = () => {
      commit(); eq.on = !eq.on; power.classList.toggle('on',eq.on);
      power.textContent = eq.on ? 'ACTIVO' : 'APAGADO';
      onChange(); dirty(); redraw(); strips();
    };
    panel.querySelector('header').append(close);
    dlg.append(panel);
    document.body.append(dlg);
    dlg.onkeydown = e => e.stopPropagation();
    dlg.onclose = () => {
      close.remove(); power.onclick = original;
      anchor.replaceWith(panel); dlg.remove(); redraw(); open.focus({preventScroll:true});
    };
    dlg.showModal(); redraw();
  };
}
function stripEditor(box, owner, eq, comp, color, onChange, t, an) {
  const fx = (title, obj, build) => { const d = document.createElement('div'); d.className = 'fx bz'; d.innerHTML = `<header><span>${title}</span><button class="${obj.on ? 'on' : ''}">${obj.on ? 'ACTIVO' : 'APAGADO'}</button></header>`; d.querySelector('button').onclick = () => { commit(); obj.on = !obj.on; onChange(); inspector(); strips(); }; build(d); box.append(d); };
  fx('EQ · BENZAI SVF', eq, d => {
    const upd = () => { onChange(); graph.draw(); };
    d.append(chk('Paso alto', eq.hpOn ?? eq.hp > 20.5, v => { eq.hpOn = v; upd(); }), row('Frec. PA', eq.hp, 20, 600, 1, ' Hz', v => { eq.hp = v; upd(); }), sel('Pendiente', [[0, '12 dB/oct'], [1, '18 dB/oct'], [2, '24 dB/oct']], eq.hpSlope, v => { eq.hpSlope = +v; upd(); }),
      row('Graves', eq.low, -15, 15, .5, ' dB', v => { eq.low = v; upd(); }, 'eq.low', t), row('Frec. graves', eq.lowf, 40, 500, 1, ' Hz', v => { eq.lowf = v; upd(); }),
      row('Medios graves', eq.mid, -15, 15, .5, ' dB', v => { eq.mid = v; upd(); }, 'eq.mid', t), row('Frec.', eq.midf, 100, 3000, 10, ' Hz', v => { eq.midf = v; upd(); }), row('Q', eq.midq, .3, 8, .1, '', v => { eq.midq = v; upd(); }),
      row('Medios agudos', eq.hmid, -15, 15, .5, ' dB', v => { eq.hmid = v; upd(); }, 'eq.hmid', t), row('Frec.', eq.hmidf, 800, 12000, 10, ' Hz', v => { eq.hmidf = v; upd(); }), row('Q', eq.hmidq, .3, 8, .1, '', v => { eq.hmidq = v; upd(); }),
      row('Agudos', eq.high, -15, 15, .5, ' dB', v => { eq.high = v; upd(); }, 'eq.high', t), row('Frec. agudos', eq.highf, 2000, 16000, 10, ' Hz', v => { eq.highf = v; upd(); }),
      chk('Paso bajo', eq.lpOn, v => { eq.lpOn = v; upd(); }), row('Frec. PB', eq.lp, 1000, 20000, 10, ' Hz', v => { eq.lp = v; upd(); }));
    const graph = createStudioEQ({
      panel:d, eq, module:ac.__bz, sampleRate:ac.sampleRate, analyser:an,
      isPlaying:()=>UI.playing, commit
    });
    d.querySelector('header').after(graph.element);
    eqWindow(d,eq,graph.draw,onChange);
    requestAnimationFrame(graph.draw);
  });
  fx('Compresor · BENZAI', comp, d => {
    d.append(row('Umbral', comp.thr, -50, 0, .5, ' dB', v => { comp.thr = v; onChange(); }, 'comp.thr', t), row('Relación', comp.ratio, 1, 20, .1, ':1', v => { comp.ratio = v; onChange(); }), row('Ataque', comp.att, .1, 100, .1, ' ms', v => { comp.att = v; onChange(); }), row('Liberación', comp.rel, 10, 2000, 5, ' ms', v => { comp.rel = v; onChange(); }), row('Rodilla', comp.knee, 0, 24, .5, ' dB', v => { comp.knee = v; onChange(); }), row('Ganancia', comp.makeup, 0, 24, .5, ' dB', v => { comp.makeup = v; onChange(); }),
      chk('Detector RMS', comp.rms, v => { comp.rms = v; onChange(); }), chk('Liberación auto', comp.auto, v => { comp.auto = v; onChange(); }), row('PA lateral', comp.scHpf, 0, 400, 5, ' Hz', v => { comp.scHpf = v; onChange(); }));
    if (t) d.append(sel('Sidechain', [['', 'Interna (la propia pista)'], ...P.tracks.filter(x => x !== t && !isVca(x) && !feeds(t, x)).map(x => [x.id, 'Llave: ' + x.name])], comp.sc || '', v => { commit(); comp.sc = v; rebuild(); }));
    const gr = document.createElement('p'); gr.className = 'hint gr'; d.append(gr); const up = () => { if (!gr.isConnected) return; const n = owner(); gr.innerHTML = `Reducción <b>${n ? Math.min(0, n.gr).toFixed(1) : '0,0'} dB</b>`; setTimeout(up, 120); }; requestAnimationFrame(up);
  });
}
let inspectorVersion=0;
async function inspector() {
  const version=++inspectorVersion;
  const box = $('inspector'), mastering = document.body.dataset.view === 'master', t = mastering ? null : UI.sel.track; box.className = 'inspector insp';
  if (!t) {
    box.innerHTML = `<h3>Sesión</h3><p class="hint">Selecciona una pista o un clip para ver sus ajustes.</p><div class="sub">COMPENSACIÓN DE LATENCIA</div>`;
    box.append(row('Latencia', P.latencyMs ?? Math.round(((ac.outputLatency || 0) + (ac.baseLatency || 0)) * 1000), 0, 400, 1, ' ms', v => P.latencyMs = v));
    box.insertAdjacentHTML('beforeend', `<p class="hint">Se resta al grabar para que lo nuevo quede alineado con lo que escuchabas (más ${G?.lim ? (G.lim.latency / ac.sampleRate * 1000).toFixed(1) : '2'} ms del limitador del master). Usa auriculares.</p><div class="sub">EDICIÓN</div>`);
    box.append(row('Fundido cruzado', P.xfadeMs ?? 10, 0, 100, 1, ' ms', v => { P.xfadeMs = v; dirty(); }));
    box.insertAdjacentHTML('beforeend', '<p class="hint">Solape automático al hacer comping o grabar encima. Al solapar dos clips a mano se crea un fundido cruzado de igual potencia en todo el solape.</p><div class="sub">REFERENCIA A/B</div>');
    const rf = document.createElement('div'); rf.className = 'fx'; rf.innerHTML = `<p class="hint">${REF ? `<b>${esc(P.ref.name)}</b> · ${REF.lufs.toFixed(1)} LUFS · igualación ${formatDb(REF.match)} dB` : 'Carga una canción terminada para compararla con tu mezcla al mismo volumen (botón REF del master, tecla Q).'}</p><label class="drop small">Elegir referencia<input type="file" accept="audio/*" hidden id="ref-file"></label>${REF ? '<button class="wide" id="ref-match">Volver a igualar</button><button class="wide" id="ref-del">Quitar referencia</button>' : ''}`;
    if(mastering) box.innerHTML='<h3>Procesamiento máster</h3>';
    box.append(rf); rf.querySelector('#ref-file').onchange = e => e.target.files[0] && loadReference(e.target.files[0]).catch(er => status('No se pudo leer la referencia: ' + er.message));
    rf.querySelector('#ref-match')?.addEventListener('click', () => matchReference()); rf.querySelector('#ref-del')?.addEventListener('click', () => { REF = null; P.ref = null; UI.ab = 'A'; abGains(); render(); dirty(); });
    box.insertAdjacentHTML('beforeend', '<div class="sub">MASTER</div>');
    P.masterEq = eqDefaults(P.masterEq); P.masterComp = compDefaults(P.masterComp);
    stripEditor(box, () => G?.mstrip, P.masterEq, P.masterComp, '#ffffff', () => { setMaster(G, ac); dirty(); }, null, G?.spec);
    box.append(sel('Techo del limitador', [[-0.1, '−0,1 dBTP'], [-0.3, '−0,3 dBTP'], [-1, '−1,0 dBTP'], [-2, '−2,0 dBTP']], String(P.ceiling ?? -1), v => { P.ceiling = +v; setMaster(G, ac); strips(); dirty(); }));
    P.masterFx ??= []; pluginRack(box, P.masterFx, () => refxMaster(), 'Master');
    if(mastering)return;
    box.insertAdjacentHTML('beforeend', '<div class="sub">RETORNOS BENZAI</div>');
    box.append(sel('Reverb', [[1, 'Hall (FDN 8 líneas)'], [2, 'Plate'], [3, 'Room']], String(P.revType || 1), v => { P.revType = +v; setMaster(G, ac); dirty(); }), row('Tamaño', P.revRoom ?? .7, 0, 1, .01, '', v => { P.revRoom = v; setMaster(G, ac); }), row('Amortiguación', P.revDamp ?? .35, 0, 1, .01, '', v => { P.revDamp = v; setMaster(G, ac); }), row('Pre-delay', P.revPre ?? 15, 0, 150, 1, ' ms', v => { P.revPre = v; setMaster(G, ac); }),
      chk('Delay ping-pong', !!P.dlyPing, v => { P.dlyPing = v; setMaster(G, ac); dirty(); }), row('Tono delay', P.dlyTone ?? 5000, 800, 16000, 50, ' Hz', v => { P.dlyTone = v; setMaster(G, ac); }));
    return;
  }
  box.innerHTML = `<h3 style="display:flex;align-items:center;gap:8px"><input type="color" value="${t.color}" style="width:26px;height:22px;border:0;background:none;padding:0">${esc(t.name)} <small class="kind">${isBus(t) ? 'BUS' : isVca(t) ? 'VCA' : 'AUDIO'}</small></h3>`;
  box.querySelector('input[type=color]').oninput = e => { t.color = e.target.value; render(); };
  const c = UI.sel.clip;
  if (c) {
    box.insertAdjacentHTML('beforeend', `<div class="sub">CLIP · ${esc(c.name || 'sin nombre')}</div>`);
    box.append(row('Ganancia', c.gain, -24, 24, .1, ' dB', v => { c.gain = v; redrawTrack(t); }), row('Fade in', +c.fin.toFixed(2), 0, Math.min(20, c.dur), .01, ' s', v => { c.fin = v; redrawTrack(t); }), row('Fade out', +c.fout.toFixed(2), 0, Math.min(20, c.dur), .01, ' s', v => { c.fout = v; redrawTrack(t); }));
    box.insertAdjacentHTML('beforeend', `<p class="hint">Inicio ${bbt(c.start)} · duración ${c.dur.toFixed(2)} s · edición sin pérdida: estira los bordes para recuperar audio.</p>`);
    const desktop = await desktopToken();
    if (version!==inspectorVersion) return;
    if (desktop) vst3Section(box, t, c);
  }
  box.insertAdjacentHTML('beforeend', '<div class="sub">RUTEO</div>');
  if (!isVca(t)) box.append(sel('Salida', [['', 'Master'], ...busesFor(t).map(b => [b.id, b.name])], t.out, v => { commit(); t.out = v; rebuild(); }));
  box.append(sel('Grupo', GROUPS.map(g => [g, g ? 'Grupo ' + g + ' (fader, mute y solo enlazados)' : 'Sin grupo']), t.group, v => { t.group = v; render(); dirty(); }));
  if (!isVca(t)) box.append(sel('VCA', [['', 'Ninguno'], ...P.tracks.filter(isVca).map(v => [v.id, v.name])], t.vca, v => { t.vca = v; live(); render(); }));
  box.append(sel('Automatización', [['off', 'Off'], ['read', 'Read (reproduce)'], ['touch', 'Touch (escribe mientras tocas)'], ['latch', 'Latch (escribe hasta parar)']], t.autoMode, v => { changeMode(t, v); }));
  if (isVca(t)) return;
  if (isAudio(t)) {
    box.insertAdjacentHTML('beforeend', '<div class="sub">ENTRADA</div>');
    box.append(sel('Fuente', [['mic', 'Micrófono / interfaz'], ['pedal', 'Pedalera GuitAIr (sonido procesado)']], t.source, v => { t.source = v; if (t.mon) startMonitor(t); render(); }));
    if (t.source === 'pedal') {
      const info = document.createElement('div');
      const settings = document.createElement('button');
      settings.textContent = 'Elegir guitarra o bajo';
      const ampSettings = document.createElement('button');
      ampSettings.textContent = 'Configurar amplificador';
      ampSettings.onclick = () => {
        if (!opener || opener.closed) return;
        opener.focus();
        opener.document.querySelector('.amp-open-editor')?.click();
      };
      settings.onclick = () => {
        if (!opener || opener.closed) { status('Abre Estudio desde la pedalera con el audio iniciado.'); return; }
        opener.focus();
        opener.document.querySelector('.ae-instruments')?.click();
      };
      function refresh() {
        if (!info.isConnected) return;
        const state = opener && !opener.closed && opener.guitairDesktop?.store.params;
        if (!state) info.textContent = 'Abre Estudio desde tu pedalera para conectarla.';
        else {
          const doc = opener.document, voice = state.instrument_voice;
          const id = voice > 16 && voice <= 32 ? voice-16 : voice===1 ? 2 : voice;
          const instrument = doc.querySelector('.ii-gallery-grid [data-id="'+id+'"] span')?.textContent;
          const amp = doc.querySelector('.ae-model option[value="'+state.amp_type+'"]')?.textContent;
          info.textContent = (instrument || (voice ? 'Perfil '+voice : 'Instrumento original')) + ' · ' +
            (state.amp_enabled ? amp || 'Ampli activo' : 'Ampli apagado') + ' · Arma R y pulsa Grabar';
        }
        setTimeout(refresh,700);
      }
      settings.hidden = ampSettings.hidden = !opener || opener.closed;
      box.append(info,settings,ampSettings); refresh();
    }
    if (t.source === 'mic') {
      const dv = sel('Dispositivo', [['', 'Predeterminado']], t.device, v => { t.device = v; if (t.mon) startMonitor(t); }); box.append(dv);
      try { const ins = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput'); ins.forEach((x, i) => dv.querySelector('select').append(new Option(x.label || 'Entrada ' + (i + 1), x.deviceId))); dv.querySelector('select').value = t.device; } catch { }
      if (version!==inspectorVersion) return;
      box.append(sel('Canal', [['mono0', 'Entrada 1 (mono)'], ['mono1', 'Entrada 2 (mono)'], ['stereo', 'Entradas 1–2 (estéreo)']], t.inCh, v => { t.inCh = v; if (t.mon) startMonitor(t); render(); }));
    } else if (!opener) box.insertAdjacentHTML('beforeend', '<p class="hint">Para grabar la pedalera abre el estudio con ABRIR ESTUDIO desde la pedalera, con el audio iniciado.</p>');
  }
  box.insertAdjacentHTML('beforeend', '<div class="sub">TIRA DE CANAL · MOTOR BENZAI AUDIO</div>');
  stripEditor(box, () => G?.tracks.get(t.id)?.strip, t.eq, t.comp, t.color, () => live(), t, G?.tracks.get(t.id)?.meter);
  pluginRack(box, (t.fx ??= []), () => refx(t), t.name);
  box.insertAdjacentHTML('beforeend', '<div class="sub">ENVÍOS</div>');
  const send = (label, get, setv, pre, setPre, key) => { const r = row(label, +get().toFixed(2), 0, 1, .01, '', v => { setv(v); live(); }, key, t); const b = document.createElement('button'); b.className = 'prebtn' + (pre ? ' on' : ''); b.textContent = pre ? 'PRE' : 'POST'; b.title = 'Envío antes o después del fader'; b.onclick = e => { e.preventDefault(); commit(); setPre(!pre); rebuild(); }; r.append(b); r.classList.add('send'); box.append(r); };
  send('Reverb', () => t.rev, v => t.rev = v, t.revPre, v => t.revPre = v, 'rev');
  send('Delay', () => t.dly, v => t.dly = v, t.dlyPre, v => t.dlyPre = v, 'dly');
  for (const b of busesFor(t)) { const sd = t.sends[b.id] ?? { lvl: 0, pre: false }; send('→ ' + b.name, () => sd.lvl, v => { t.sends[b.id] = { ...sd, lvl: v }; sd.lvl = v; if (!G.tracks.get(t.id)?.sends.has(b.id) && v > 0) { clearTimeout(inspector.rb); inspector.rb = setTimeout(rebuild, 400); } }, sd.pre, v => { t.sends[b.id] = { ...sd, pre: v }; }, 'send:' + b.id); }
  if (!busesFor(t).length) box.insertAdjacentHTML('beforeend', '<p class="hint">Crea un bus (+ Bus) para enviar o agrupar pistas: subgrupos de guitarras, bus de batería, reverb dedicada…</p>');
}
function redrawTrack(t) { const cv = document.querySelector(`.lane[data-id="${t.id}"]:not(.take):not(.auto) canvas`); if (cv) drawLane(t, cv); dirty(); }

// ---------- edición ----------
const targetClip = () => { const t = UI.sel.track; return t ? (UI.sel.clip || t.clips.find(c => UI.pos > c.start && UI.pos < c.start + c.dur)) : null; };
function split() { const t = UI.sel.track, c = targetClip(); if (!c || UI.pos <= c.start + .005 || UI.pos >= c.start + c.dur - .005) { status('Pon el cursor dentro de un clip de la pista seleccionada.'); return; } commit(); const cut = UI.pos - c.start, b = { ...c, id: uid(), start: UI.pos, offset: c.offset + cut, dur: c.dur - cut, fin: 0 }; c.dur = cut; c.fout = 0; t.clips.push(b); UI.sel.clip = b; render(); }
function del() { const t = UI.sel.track, c = UI.sel.clip; if (!c) return; commit(); t.clips = t.clips.filter(x => x !== c); UI.sel.clip = null; render(); }
function dup() { const t = UI.sel.track, c = UI.sel.clip; if (!c) return; commit(); const b = { ...c, id: uid(), start: snapT(c.start + c.dur) }; t.clips.push(b); UI.sel.clip = b; render(); }
function fade(k) { const c = UI.sel.clip; if (!c) return; commit(); c[k] = c[k] ? 0 : Math.min(barLen() / 2, c.dur / 3); render(); }
function normalize() { const c = UI.sel.clip; if (!c) return; let pk = 0; const s0 = Math.floor(c.offset * c.buf.sampleRate), s1 = Math.floor((c.offset + c.dur) * c.buf.sampleRate); for (let ch = 0; ch < c.buf.numberOfChannels; ch++) { const d = c.buf.getChannelData(ch); for (let i = s0; i < s1; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; } } if (!pk) return; commit(); c.gain = Math.round((-1 - g2db(pk)) * 10) / 10; render(); status(`Normalizado a −1 dBFS (${c.gain > 0 ? '+' : ''}${c.gain} dB)`); }
// Cortar silencios: divide el clip seleccionado en las partes que superan el umbral (sin pérdida).
function stripSilence(thrDb = -48, minSil = .25, pad = .04) {
  const t = UI.sel.track, c = UI.sel.clip; if (!c) { status('Selecciona un clip para cortar sus silencios.'); return; }
  const b = c.buf, fs = b.sampleRate, win = Math.round(fs * .01), thr = db2g(thrDb), s0 = Math.floor(c.offset * fs), s1 = Math.floor((c.offset + c.dur) * fs), chs = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i));
  const loud = []; for (let s = s0; s < s1; s += win) { let p = 0; for (const d of chs) for (let i = s; i < Math.min(s1, s + win); i++) { const a = Math.abs(d[i]); if (a > p) p = a; } loud.push(p > thr); }
  const parts = []; let st = -1, quiet = 0;
  loud.forEach((l, i) => { if (l) { if (st < 0) st = i; quiet = 0; } else if (st >= 0 && ++quiet * win / fs >= minSil) { parts.push([st, i - quiet + 1]); st = -1; quiet = 0; } }); if (st >= 0) parts.push([st, loud.length]);
  if (!parts.length) { status('El clip está por debajo del umbral.'); return; }
  commit(); t.clips = t.clips.filter(x => x !== c);
  for (const [a, e] of parts) { const ta = Math.max(0, a * win / fs - pad), te = Math.min(c.dur, e * win / fs + pad); t.clips.push({ ...c, id: uid(), start: c.start + ta, offset: c.offset + ta, dur: te - ta, fin: Math.min(.01, (te - ta) / 4), fout: Math.min(.03, (te - ta) / 4) }); }
  UI.sel.clip = null; render(); status(`Silencios cortados: ${parts.length} fragmento(s) por encima de ${thrDb} dBFS`);
}
function addMarker() { commit(); P.markers.push({ t: UI.pos, label: 'Marca ' + (P.markers.length + 1), kind: 'marca' }); P.markers.sort((a, b) => a.t - b.t); render(); }
function addTrack(kind = 'audio') { commit(); const n = P.tracks.filter(x => (x.kind || 'audio') === kind).length + 1, t = newTrack(kind === 'bus' ? 'Bus ' + n : kind === 'vca' ? 'VCA ' + n : 'Pista ' + (P.tracks.length + 1), { kind, arm: kind === 'audio', source: kind === 'audio' && (opener?.guitairDesktop?.audio?.running || opener?.guitairDesktop?.audio?.starting) ? 'pedal' : 'mic' }); if (kind === 'audio') P.tracks.forEach(x => x.arm = false); if (kind === 'vca') t.color = '#c9d3dc'; if (kind === 'bus') t.color = '#e0a040'; P.tracks.push(t); UI.sel = { track: t, clip: null }; rebuild(); status(kind === 'bus' ? 'Bus creado: elige «Salida → ' + t.name + '» en las pistas o usa sus envíos.' : kind === 'vca' ? 'VCA creado: asígnalo a pistas en su inspector (VCA).' : 'Pista creada y armada.'); }

// ---------- exportación ----------
function lufs(buf) {
  const fs = buf.sampleRate, chs = [...Array(Math.min(2, buf.numberOfChannels))].map((_, i) => buf.getChannelData(i)), step = Math.round(fs * .1), pw = [];
  const k = () => { let f0 = 1681.974450955533, G = 3.999843853973347, Q = .7071752369554196, K = Math.tan(Math.PI * f0 / fs), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, .4996667741545416), a0 = 1 + K / Q + K * K; const a = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]; f0 = 38.13547087602444; Q = .5003270373238773; K = Math.tan(Math.PI * f0 / fs); a0 = 1 + K / Q + K * K; return [a, [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]]; };
  const coefs = k(), sq = new Float64Array(Math.floor(buf.length / step) + 1);
  for (const d of chs) { let s = [0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < d.length; i++) { let x = d[i]; const [a, b] = coefs; let y = a[0] * x + a[1] * s[0] + a[2] * s[1] - a[3] * s[2] - a[4] * s[3]; s[1] = s[0]; s[0] = x; s[3] = s[2]; s[2] = y; x = y; y = b[0] * x + b[1] * s[4] + b[2] * s[5] - b[3] * s[6] - b[4] * s[7]; s[5] = s[4]; s[4] = x; s[7] = s[6]; s[6] = y; sq[Math.floor(i / step)] += y * y * (chs.length === 1 ? 2 : 1); } }
  for (let i = 0; i + 3 < sq.length; i++) pw.push((sq[i] + sq[i + 1] + sq[i + 2] + sq[i + 3]) / (4 * step));
  const L = p => -.691 + 10 * Math.log10(p), abs = pw.filter(p => L(p) > -70); if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10, g = abs.filter(p => L(p) > rel); const I = L(g.reduce((a, b) => a + b, 0) / g.length);
  // LRA (EBU 3342) con ventanas de 3 s cada 100 ms
  const st = []; for (let i = 0; i + 30 <= sq.length; i++) { let s = 0; for (let k2 = 0; k2 < 30; k2++) s += sq[i + k2]; st.push(s / (30 * step)); }
  const sa = st.filter(p => L(p) > -70); if (sa.length > 2) { const rl = L(sa.reduce((a, b) => a + b, 0) / sa.length) - 20, v = sa.filter(p => L(p) > rl).map(L).sort((a, b) => a - b); lufs.lra = v.length > 2 ? v[Math.round((v.length - 1) * .95)] - v[Math.round((v.length - 1) * .1)] : NaN; } else lufs.lra = NaN;
  lufs.maxM = Math.max(...pw.map(L)); return I;
}
function truePeak(buf) { let tp = 0; const taps = [.25, .5, .75].map(f => { const t = []; for (let k = -8; k < 8; k++) { const x = k + f, s = Math.sin(Math.PI * x) / (Math.PI * x), w = .5 + .5 * Math.cos(Math.PI * x / 8); t.push(s * w); } return t; }); for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { let p = Math.abs(d[i]); if (p > tp) tp = p; if (i >= 8 && i < d.length - 8 && p > tp * .5) for (const t of taps) { let v = 0; for (let k = 0; k < 16; k++) v += d[i - 8 + k] * t[k]; v = Math.abs(v); if (v > tp) tp = v; } } } return g2db(tp); }
function truePeakLimit(buf, ceilingDb) {
  const ceil = db2g(ceilingDb), n = buf.length, look = Math.round(buf.sampleRate * .0015), rel = Math.exp(-1 / (buf.sampleRate * .06));
  const taps = [.25, .5, .75].map(f => { const t = []; for (let k = -8; k < 8; k++) { const x = k + f, s = Math.sin(Math.PI * x) / (Math.PI * x), w = .5 + .5 * Math.cos(Math.PI * x / 8); t.push(s * w); } return t; });
  const need = new Float32Array(n).fill(1), chs = [...Array(buf.numberOfChannels)].map((_, i) => buf.getChannelData(i));
  for (const d of chs) for (let i = 0; i < n; i++) { let p = Math.abs(d[i]); if (i >= 8 && i < n - 8) for (const t of taps) { let v = 0; for (let k = 0; k < 16; k++) v += d[i - 8 + k] * t[k]; v = Math.abs(v); if (v > p) p = v; } if (p > ceil) need[i] = Math.min(need[i], ceil / p); }
  const gmin = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 1; for (let k = 0; k <= look && i + k < n; k++) if (need[i + k] < m) m = need[i + k]; gmin[i] = m; }
  let env = 1; for (let i = 0; i < n; i++) { env = Math.min(gmin[i], 1 - (1 - env) * rel); for (const d of chs) d[i] *= env; }
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
// Render sin conexión con el MISMO grafo (tira BENZAI, limitador, retornos, automatización e inserciones).
async function render0(only, a, b) {
  const fs = ac.sampleRate;
  // Keep effect tails when the last note ends, including inserts on the master.
  const echoTail = (seconds, fb) => seconds * (fb > 0 ? Math.max(1, Math.ceil(Math.log(.001) / Math.log(Math.min(.95, fb)))) : 1);
  const rackTail = (list, track) => (list || []).reduce((total, fx) => {
    if (!fx.on || (fx.type !== 'reverb' && fx.type !== 'delay')) return total;
    const p = { ...fxDefaults(fx.type), ...fx.p };
    // El tiempo de cola depende también de los parámetros automatizados.
    if (track && track.autoMode !== 'off') for (const k of ['time', 'fb', 'size', 'pre', 'mix']) {
      const lane = track.auto?.['fx:' + fx.id + ':' + k];
      if (A.has(lane)) p[k] = lane.pts.reduce((m, point) => Math.max(m, point.v), 0);
    }
    if (p.mix <= 0) return total;
    return total + (fx.type === 'reverb' ? p.size + p.pre / 1000 : echoTail(p.time / 1000, p.fb));
  }, 0);
  const d = dlyParams();
  const sendTail = Math.max(
    P.tracks.some(t => t.rev > 0 || t.auto?.rev) ? (P.revSize || 2.4) + .5 : 0,
    P.tracks.some(t => t.dly > 0 || t.auto?.dly) ? Math.max(3, echoTail(d.time / 1000, d.fb)) : 0
  );
  const signalTail = Math.max(0, ...P.tracks.map(t => rackTail(t.fx, t))) + sendTail + rackTail(P.masterFx);
  const tail = Math.max(.3, Math.min(60, signalTail + .05));
  const lat = Math.round(fs * .0015) + 31, len = Math.ceil((b - a + tail) * fs) + lat;
  const off = new OfflineAudioContext(2, len, fs); await loadBenzai(off);
  const G2 = buildGraph(off, off.destination, false);
  if (only) { const keep = new Set([only.id]); for (const t of P.tracks) if (isBus(t) && feeds(only, t)) keep.add(t.id); for (const [id, n] of G2.tracks) if (!keep.has(id)) { n.muteG.gain.cancelScheduledValues(0); n.muteG.gain.value = 0; } }
  await G2.ready; scheduleClips(off, G2, a, 0, b); const fxl = scheduleAuto(off, G2, a, 0, b + tail, true);
  if (fxl.length) for (let t = 0; t < b - a + tail; t += .05) off.suspend(Math.round(t * fs / 128) * 128 / fs).then(() => { applyFxAuto(fxl, a + t, G2); off.resume(); }).catch(() => { });
  const out = await off.startRendering(), real = G2.lim.latency || lat, res = new AudioBuffer({ numberOfChannels: 2, length: out.length - real, sampleRate: fs });
  disposeGraph(G2); // suelta los procesadores WASM del render: sin esto, tras unos renders largos la exportación salía muda
  for (let c = 0; c < 2; c++) res.copyToChannel(out.getChannelData(c).subarray(real), c);
  return res;
}
const safe = s => String(s).replace(/[^\p{L}\p{N} _.-]/gu, '').trim();
async function encode(buf, fmt, meta) {
  const [kind, q] = fmt.split(':');
  if (kind === 'mp3') return [await mp3Of(buf, +q, p => status(`Codificando MP3… ${Math.round(p * 100)} %`)), 'mp3'];
  if (kind === 'flac') return [flacOf(buf, +q, { TITLE: meta.title, ARTIST: 'GuitAIr Studio', ...(Number.isFinite(meta.loud?.I) ? { REPLAYGAIN_TRACK_GAIN: (-18 - meta.loud.I).toFixed(2) + ' dB' } : {}) }), 'flac'];
  const bwf = $('x-bwf').checked;
  return [wavOf(buf, +q, bwf ? { bext: { desc: meta.title, timeRef: meta.start * buf.sampleRate + (P.bwfOffset || 0) * buf.sampleRate, loud: meta.loud }, cues: meta.cues } : {}), 'wav'];
}
async function doExport() {
  await syncWamStates();
  const what = $('x-what').value, fmt = $('x-fmt').value, target = $('x-loud').value, tp = +$('x-tp').value, range = $('x-range').value;
  if (range === 'loop' && !P.loop) return status('Selecciona un ciclo antes de exportar.');
  if (range === 'markers' && !P.markers.length) return status('Crea marcadores antes de exportar.');
  const end = projectEnd(); let regions = [];
  if (range === 'loop' && P.loop) regions = [{ a: P.loop.a, b: P.loop.b, name: '' }];
  else if (range === 'markers' && P.markers.length) { const ms = P.markers.filter(m => m.t < end); regions = ms.map((m, i) => ({ a: m.t, b: i + 1 < ms.length ? ms[i + 1].t : end, name: m.label })).filter(r => r.b - r.a > .05); }
  else regions = [{ a: 0, b: end, name: '' }];
  if (!regions.length || end <= 0) { status('No hay audio para exportar.'); return; }
  const base = safe(P.name || 'GuitAIr Studio') || 'GuitAIr Studio'; let n = 0; UI.lastExport = null;
  for (const r of regions) {
    const tag = r.name ? ' - ' + safe(r.name) : '', cues = P.markers.filter(m => m.t >= r.a && m.t < r.b).map(m => ({ t: m.t - r.a, label: m.label }));
    if (what !== 'stems') {
      status('Renderizando la mezcla' + tag + '…'); const out = await render0(null, r.a, r.b); let info = '';
      if (target) { const L0 = lufs(out); if (Number.isFinite(L0)) { let L = L0; for (let k = 0; k < 4 && Math.abs(+target - L) > .2; k++) { const g = db2g(+target - L); for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; } truePeakLimit(out, tp - .1); L = lufs(out); } info = ` · ${L0.toFixed(1)} → ${L.toFixed(1)} LUFS, pico verdadero ≤ ${tp} dBTP${Math.abs(+target - L) > .5 ? ' (material muy dinámico: el limitador no permite llegar al objetivo sin distorsionar)' : ''}`; } }
      else truePeakLimit(out, -0.1);
      const I = lufs(out), loud = { I, LRA: lufs.lra, M: lufs.maxM, TP: truePeak(out) };
      const [blob, ext] = await encode(out, fmt, { title: P.name + tag, start: r.a, loud, cues });
      download(blob, `${base}${tag} - Mezcla.${ext}`); n++; status('Mezcla exportada' + info); UI.lastExport = { I, LRA: lufs.lra, TP: loud.TP, size: blob.size, ext };
    }
    if (what !== 'mix') for (const t of P.tracks) { if (!isAudio(t) || !t.clips.length) continue; status('Exportando pista ' + t.name + tag + '…'); const out = await render0(t, r.a, r.b); const [blob, ext] = await encode(out, fmt, { title: t.name, start: r.a, cues }); download(blob, `${base}${tag} - ${safe(t.name)}.${ext}`); n++; await new Promise(res => setTimeout(res, 300)); }
  }
  status(`Exportación terminada: ${n} archivo(s).` + (UI.lastExport ? ` Mezcla: ${UI.lastExport.I.toFixed(1)} LUFS · LRA ${Number.isFinite(UI.lastExport.LRA) ? UI.lastExport.LRA.toFixed(1) : '—'} LU · ${UI.lastExport.TP.toFixed(1)} dBTP` : ''));
}

// ---------- VST3 (escritorio) ----------
function vst3Section(box, t, c) {
  const d = document.createElement('div'); d.className = 'fx plug';
  d.innerHTML = `<header><span>Procesar con VST3</span><span class="pbtns"><button data-a="scan" title="Buscar plugins instalados">⟳</button></span></header>
    <div class="pbody"><label class="row"><span>Plugin</span><select style="grid-column:2/4"><option value="">Buscando plugins…</option></select></label>
    <button class="wide" data-a="ui">▣ Abrir interfaz del plugin</button><button class="wide primary" data-a="apply">Aplicar al clip</button>
    <p class="hint">${c.vst3?.length ? 'Ya procesado con: ' + c.vst3.map(esc).join(' → ') + '. ' : ''}El plugin corre aparte de la pedalera y procesa el clip sin conexión (como AudioSuite). Deshacer con Ctrl+Z.</p></div>`;
  const sl = d.querySelector('select');
  const fill = async refresh => {
    sl.innerHTML = '<option value="">Buscando plugins…</option>';
    try { const r = await vst3List(refresh); sl.innerHTML = ''; if (!r.plugins.length) sl.append(new Option(r.folders.length ? 'No hay plugins VST3 de efectos instalados' : 'No se encontró la carpeta VST3', '')); for (const pl of r.plugins) sl.append(new Option(`${pl.name} · ${pl.vendor}`, pl.id)); if (r.failed.length) status(`${r.failed.length} plugin(s) VST3 no se pudieron leer y se omitieron.`); if (P.vst3Last && r.plugins.some(x => x.id === P.vst3Last)) sl.value = P.vst3Last; }
    catch (e) { sl.innerHTML = ''; sl.append(new Option(e.message, '')); }
  };
  fill(false); sl.onchange = () => { P.vst3Last = sl.value; };
  d.querySelector('[data-a=scan]').onclick = () => fill(true);
  P.vst3State ??= {};
  d.querySelector('[data-a=ui]').onclick = async () => { const id = sl.value; if (!id) return; status('Interfaz del plugin abierta en otra ventana: ajústalo y ciérrala para guardar.'); try { const r = await vst3Editor(id, P.vst3State[id]); P.vst3State[id] = r.state; dirty(); status(r.editor ? 'Ajustes del plugin guardados.' : 'Este plugin no tiene interfaz propia: se usará su ajuste por defecto.'); } catch (e) { status('No se pudo abrir el plugin: ' + e.message); } };
  d.querySelector('[data-a=apply]').onclick = async () => {
    const id = sl.value; if (!id) return; const name = sl.selectedOptions[0].text.split(' · ')[0];
    const b = c.buf, sr = b.sampleRate, s0 = Math.floor(c.offset * sr), n = Math.max(1, Math.floor(c.dur * sr));
    const slice = ac.createBuffer(b.numberOfChannels, n, sr); for (let ch = 0; ch < b.numberOfChannels; ch++) slice.copyToChannel(b.getChannelData(ch).subarray(s0, s0 + n), ch);
    status(`Procesando «${c.name || 'clip'}» con ${name}…`);
    try {
      const out = await ac.decodeAudioData(await vst3Render(id, P.vst3State[id], wavOf(slice, 32)));
      let end = out.length; const floor = 1e-5; outer: for (; end > n; end--) for (let ch = 0; ch < out.numberOfChannels; ch++) if (Math.abs(out.getChannelData(ch)[end - 1]) > floor) break outer;
      const nb = ac.createBuffer(out.numberOfChannels, Math.max(end, Math.min(out.length, n)), out.sampleRate); for (let ch = 0; ch < out.numberOfChannels; ch++) nb.copyToChannel(out.getChannelData(ch).subarray(0, nb.length), ch);
      commit(); c.buf = nb; const key = bufId(nb); c.offset = 0; c.dur = nb.duration; c.vst3 = [...(c.vst3 || []), name];
      pendingAudio.set('b:' + key, [...Array(nb.numberOfChannels)].map((_, i) => nb.getChannelData(i)));
      rebuild(); status(`Clip procesado con ${name}.`); dirty(true);
    } catch (e) { status('No se pudo procesar: ' + e.message); }
  };
  box.append(d);
}

// ---------- plugins ----------
function fxError(fx, e) { status(`No se pudo cargar «${fx.name || CATALOG[fx.type]?.name || fx.type}»: ${e.message}`); }
function refx(t) { const n = G?.tracks.get(t.id); if (!n) return; n.fx.dispose(); try { n.fxIn.disconnect(); } catch { } n.fx = buildInserts(ac, t.fx, n.fxIn, n.stripIn, fxError); dirty(); strips(); }
function refxMaster() { if (!G) return; G.mfx.dispose(); try { G.bus.disconnect(); } catch { } G.mfx = buildInserts(ac, P.masterFx, G.bus, G.mstripIn, fxError); dirty(); }
function liveNode(fx, g = G) { if (!g) return null; if (g.mfx.nodes.has(fx.id)) return g.mfx.nodes.get(fx.id); for (const n of g.tracks.values()) if (n.fx.nodes.has(fx.id)) return n.fx.nodes.get(fx.id); return null; }
async function syncWamStates() {
  const all = [...(P.masterFx || []), ...P.tracks.flatMap(t => t.fx || [])].filter(f => f.type === 'wam');
  for (const f of all) { const n = liveNode(f); if (n?.getState) { const st = await n.getState(); if (st) f.wamState = JSON.parse(JSON.stringify(st)); } }
}
function pluginRack(box, list, rewire, owner) {
  const wrap = document.createElement('div'); wrap.className = 'plugins';
  wrap.innerHTML = `<div class="sub">PLUGINS · ${esc(owner)}</div>`;
  list.forEach((fx, i) => {
    const def = CATALOG[fx.type], d = document.createElement('div'); d.className = 'fx plug' + (fx.on ? '' : ' off');
    d.innerHTML = `<header><span title="${esc(def?.desc || '')}">${i + 1}. ${esc(fx.name || def?.name || fx.type)}</span><span class="pbtns"><button data-a="up" title="Subir">▲</button><button data-a="dn" title="Bajar">▼</button><button data-a="on" class="${fx.on ? 'on' : ''}">${fx.on ? 'ON' : 'OFF'}</button><button data-a="x" title="Quitar">✕</button></span></header>`;
    d.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { commit(); const a = b.dataset.a; if (a === 'x') list.splice(i, 1); else if (a === 'on') fx.on = !fx.on; else { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; } rewire(); inspector(); });
    const body = document.createElement('div'); body.className = 'pbody'; d.append(body);
    for (const q of def?.params || []) body.append(paramRow(fx, q));
    if (fx.type === 'guitair-pedal') { const b = document.createElement('button'); b.className = 'wide'; b.textContent = fx.snapshot ? '⟳ Tomar de nuevo el sonido actual de la pedalera' : '⟳ Tomar el sonido actual de la pedalera'; b.onclick = async () => { const s = await currentPedalboard(); if (!s) { status('Abre el estudio desde la pedalera (o desde la app de escritorio) para tomar su sonido.'); return; } commit(); fx.snapshot = s; rewire(); inspector(); status('Sonido de la pedalera capturado en el plugin.'); }; body.append(b); if (!fx.snapshot) body.insertAdjacentHTML('beforeend', '<p class="hint">Sin sonido tomado: usa la cadena por defecto (amplificador limpio).</p>'); }
    if (fx.type === 'wam') { body.insertAdjacentHTML('beforeend', `<p class="hint">${esc(fx.url || '')}</p>`); const b = document.createElement('button'); b.className = 'wide'; b.textContent = '▣ Abrir interfaz del plugin'; b.onclick = () => openWamGui(fx); body.append(b); }
    wrap.append(d);
  });
  const add = document.createElement('button'); add.className = 'wide addfx'; add.textContent = list.length >= 8 ? 'Máximo 8 plugins' : '+ Añadir plugin'; add.disabled = list.length >= 8; add.onclick = () => pickPlugin(list, rewire);
  wrap.append(add); box.append(wrap);
}
function paramRow(fx, q) {
  const v = fx.p[q.k] ?? q.def, upd = val => { fx.p[q.k] = val; const n = liveNode(fx); if (play && G.fxValues?.has(n)) applyFxAuto(play.fxAuto.values(), now()); else n?.set({ ...fxDefaults(fx.type), ...fx.p }); dirty(); };
  if (q.choices === 'bool') { const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${esc(q.label)}</span><input type="checkbox" style="justify-self:start" ${v ? 'checked' : ''}>`; l.querySelector('input').onchange = e => upd(e.target.checked ? 1 : 0); return l; }
  if (q.choices) {
    const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${esc(q.label)}</span><select style="grid-column:2/4"></select>`; const s = l.querySelector('select');
    const fill = opts => { opts.forEach(([id, name]) => s.append(new Option(name, id))); s.value = String(v); };
    if (q.choices === 'amps') ampChoices().then(fill); else fill(q.choices.map((n, i) => [i, n]));
    s.onchange = () => upd(+s.value); return l;
  }
  const t = P.tracks.find(x => x.fx?.includes(fx));
  return row(q.label, +(+v).toFixed(3), q.min, q.max, q.step, q.unit, upd, t ? `fx:${fx.id}:${q.k}` : null, t);
}
async function openWamGui(fx) {
  const n = liveNode(fx); if (!n?.instance) { status('El plugin aún no está cargado.'); return; }
  let dlg = document.getElementById('dlg-wam'); if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlg-wam'; document.body.append(dlg); }
  dlg.innerHTML = `<form method="dialog" class="dlg wide"><h2>${esc(fx.name || 'Plugin')}</h2><div class="wamgui"></div><div class="dlg-actions"><button class="primary">Cerrar</button></div></form>`;
  try { const el = await n.instance.createGui(); dlg.querySelector('.wamgui').append(el); dlg.onclose = () => { try { n.instance.destroyGui?.(el); } catch { } syncWamStates().then(() => dirty()); }; dlg.showModal(); }
  catch (e) { status('Este plugin no tiene interfaz propia: ' + e.message); }
}
async function pickPlugin(list, rewire) {
  let dlg = document.getElementById('dlg-plug'); if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlg-plug'; document.body.append(dlg); }
  const cats = {}; for (const [k, d] of Object.entries(CATALOG)) if (k !== 'wam') (cats[d.cat] ??= []).push([k, d]);
  dlg.innerHTML = `<form method="dialog" class="dlg wide plugpick"><h2>Añadir plugin</h2>
    ${Object.entries(cats).map(([c, l]) => `<div class="sub">${esc(c.toUpperCase())}</div><div class="pgrid">${l.map(([k, d]) => `<button type="button" data-k="${k}" title="${esc(d.desc || '')}"><b>${esc(d.name)}</b>${d.desc ? `<small>${esc(d.desc)}</small>` : ''}</button>`).join('')}</div>`).join('')}
    <div class="sub">PLUGINS EXTERNOS · WEB AUDIO MODULES 2.0</div>
    <p class="hint">Carga cualquier plugin WAM 2.0 por su dirección (index.js), o elige uno de la biblioteca comunitaria de webaudiomodules.com. Los plugins externos se ejecutan en tu navegador y vienen de sus autores.</p>
    <div class="wamrow"><input id="wam-url" type="url" placeholder="https://…/index.js" spellcheck="false"><button type="button" id="wam-add">Cargar</button><button type="button" id="wam-lib">Biblioteca comunitaria</button></div>
    <div id="wam-list" class="pgrid"></div>
    <div class="dlg-actions"><button class="primary">Cerrar</button></div></form>`;
  const addFx = fx => { commit(); list.push(fx); rewire(); dlg.close(); inspector(); status(`Plugin agregado: ${fx.name || CATALOG[fx.type].name}`); };
  dlg.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => { const fx = newInsert(b.dataset.k); if (fx.type === 'guitair-pedal') fx.snapshot = await currentPedalboard() || undefined; addFx(fx); });
  const addWam = (url, name) => { try { new URL(url); } catch { status('Escribe una dirección válida que termine en index.js'); return; } addFx(newInsert('wam', { url, name: name || decodeURIComponent(url.split('/').slice(-2, -1)[0] || 'Plugin WAM') })); };
  dlg.querySelector('#wam-add').onclick = () => addWam(dlg.querySelector('#wam-url').value.trim());
  dlg.querySelector('#wam-lib').onclick = async () => {
    const box = dlg.querySelector('#wam-list'); box.innerHTML = '<p class="hint">Cargando biblioteca…</p>';
    try { const lib = await communityLibrary(); box.innerHTML = ''; for (const p of lib) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<b>${esc(p.name)}</b><small>${esc(p.vendor)}${p.category ? ' · ' + esc(p.category) : ''}</small>`; b.title = p.desc; b.onclick = () => addWam(p.url, p.name); box.append(b); } }
    catch (e) { box.innerHTML = `<p class="hint">${esc(e.message)} Puedes pegar la dirección del plugin arriba.</p>`; }
  };
  dlg.showModal();
}

// ---------- navegador ----------
async function browserTakes() {
  const box = $('b-takes'); let list = []; try { list = await listTakes(); } catch { }
  box.innerHTML = list.length ? '' : '<p class="hint">Aún no hay tomas. Graba en la pedalera (pestaña ● ESTUDIO) o directamente aquí.</p>';
  for (const t of list) { const b = document.createElement('button'); b.className = 'item'; b.innerHTML = `<b>${esc(t.name)}</b><small>${new Date(t.created).toLocaleString('es')} · ${hms(t.seconds).slice(0, 5)} · ${t.marks?.length || 0} marcas</small>`; b.onclick = () => addTake(t); box.append(b); }
  if (await desktopToken()) try {
    const r = await fetch('/desktop/studio-sessions', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
      const sessions = (await r.json()).sessions || [];
      if (sessions.length) { box.querySelector('.hint')?.remove(); box.insertAdjacentHTML('beforeend', '<p class="hint" style="margin-top:8px">Grabaciones de la pedalera (escritorio)</p>'); }
      for (const s of sessions) { if (s.unfinished) continue; const b = document.createElement('button'); b.className = 'item'; b.innerHTML = `<b>${esc(s.name)}</b><small>${s.created_at ? new Date(s.created_at).toLocaleString('es') + ' · ' : ''}${hms(s.seconds || 0).slice(0, 8)} · MIX + DI</small>`; b.onclick = () => addDesktopSession(s); box.append(b); }
    }
  } catch { }
  return list;
}
async function addDesktopSession(s) {
  if ((s.seconds || 0) > 1800 && !confirm('Esta grabación dura más de 30 minutos y puede usar mucha memoria. ¿Cargarla igual?')) return;
  status('Cargando grabación de la pedalera…'); commit(); let n = 0;
  for (const [part, label] of [['mix', 'Pedalera'], ['di', 'DI']]) {
    try {
      const r = await fetch(`/desktop/studio-take?id=${encodeURIComponent(s.id)}&part=${part}`, { cache: 'no-store' }); if (!r.ok) continue;
      const b = await ac.decodeAudioData(await r.arrayBuffer()); const t = newTrack(`${s.name} · ${label}`); t.clips.push(clip(b, 0, { name: s.name })); if (part === 'di') t.mute = true; P.tracks.push(t); n++;
      pendingAudio.set('b:' + bufId(b), [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i)));
    } catch { }
  }
  if (P.name === 'Proyecto sin título') { P.name = s.name; $('proj-name').textContent = P.name; }
  rebuild(); status(n ? `Grabación agregada: ${s.name} (DI silenciada para re-amplificar)` : 'No se pudo leer la grabación'); dirty(true);
}
async function addTake(t) {
  status('Cargando toma…'); commit();
  for (const tr of t.tracks) { const chs = await loadAudio(tr.key); if (!chs) continue; const b = ac.createBuffer(chs.length, chs[0].length, t.rate); chs.forEach((d, i) => b.copyToChannel(d, i)); b.__id = 'take:' + tr.key; P.tracks.push(newTrack(tr.name, { clips: [clip(b, 0, { name: t.name })] })); }
  for (const m of t.marks || []) P.markers.push({ t: m.t, label: m.label, kind: m.kind });
  P.markers.sort((a, b) => a.t - b.t); if (P.name === 'Proyecto sin título') { P.name = t.name; $('proj-name').textContent = P.name; }
  rebuild(); status('Toma agregada: ' + t.name); dirty(true);
}
function browserMarkers() {
  const box = $('b-markers'); box.innerHTML = '<button class="item" id="mk-add">＋ Marcador en el cursor (M)</button><p class="hint">Los marcadores definen regiones para exportar por partes y viajan como marcas «cue» en el WAV/BWF.</p>';
  box.querySelector('#mk-add').onclick = addMarker;
  P.markers.forEach(m => { const b = document.createElement('div'); b.className = 'item'; b.innerHTML = `<b>${esc(m.label)}</b><small>${bbt(m.t)} · ${hms(m.t).slice(0, 8)}</small>`; b.onclick = () => { UI.pos = m.t; if (UI.playing && !UI.rec) startPlay(m.t); render(); }; b.ondblclick = () => { const v = prompt('Nombre del marcador', m.label); if (v) { commit(); m.label = v; render(); } }; box.append(b); });
}
async function importFiles(files) {
  commit(); let n = 0;
  for (const f of files) { try { status('Importando ' + f.name + '…'); const b = await ac.decodeAudioData(await f.arrayBuffer()); const t = newTrack(f.name.replace(/\.[^.]+$/, '')); t.clips.push(clip(b, UI.pos, { name: t.name })); P.tracks.push(t); n++; const ch = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i)); pendingAudio.set('b:' + bufId(b), ch); } catch { status('No se pudo leer ' + f.name); } }
  rebuild(); status(n + ' archivo(s) importado(s).'); dirty(true);
}

// ---------- guardado automático y recuperación ----------
function dirty(now) { clearTimeout(saveTimer); saveTimer = setTimeout(save, now ? 50 : 1500); }
const clipOut = c => ({ ...c, buf: undefined, bufId: bufId(c.buf), rate: c.buf.sampleRate, chs: c.buf.numberOfChannels });
// Keep unsaved audio in memory for an explicit retry after storage failures.
const pendingAudio = new Map();
let lastBackup = 0;
async function save() {
  try {
    await syncWamStates();
    const tracks = P.tracks.map(t => ({ ...t, clips: t.clips.map(clipOut), takes: (t.takes || []).map(k => ({ ...k, clip: clipOut(k.clip) })) }));
    const doc = { id: 'current', saved: Date.now(), ...P, ...savedPracticeSettings(), tracks };
    const pending = [...pendingAudio];
    if (pending.length) {
      await saveSession(doc, pending);
      for (const [key,channels] of pending) if (pendingAudio.get(key) === channels) pendingAudio.delete(key);
    } else await saveProject(doc);
    if (Date.now() - lastBackup > 5 * 60e3) { lastBackup = Date.now(); await saveProject({ ...doc, id: 'backup' }); }
    $('saved').textContent = 'Guardado ' + new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return true;
  } catch (e) { console.warn('guardado', e); $('saved').textContent = 'Error al guardar: ' + e.message; return false; }
}
async function restoreProject() {
  let p = await loadProject().catch(() => null); if (!p || !p.tracks?.length) { const b = await loadProject('backup').catch(() => null); if (b?.tracks?.length) p = b; else return false; }
  const cache = new Map();
  const getBuf = async c => {
    if (!cache.has(c.bufId)) { const key = c.bufId.startsWith('take:') ? c.bufId.slice(5) : 'b:' + c.bufId, chs = await loadAudio(key).catch(() => null); if (!chs) { cache.set(c.bufId, null); } else { const b = ac.createBuffer(chs.length, chs[0].length, c.rate || ac.sampleRate); chs.forEach((d, i) => b.copyToChannel(d, i)); b.__id = c.bufId; cache.set(c.bufId, b); } }
    return cache.get(c.bufId);
  };
  const clipIn = async c => { const buf = await getBuf(c); if (!buf) return null; const { bufId: _, rate, chs, ...r } = c; return { ...r, buf }; };
  for (const t of p.tracks) {
    t.mon = false;
    t.clips = (await Promise.all((t.clips || []).map(clipIn))).filter(Boolean);
    t.takes = (await Promise.all((t.takes || []).map(async k => { const c = await clipIn(k.clip); return c ? { ...k, clip: c } : null; }))).filter(Boolean);
    normTrack(t);
  }
  Object.assign(P, p); delete P.id; delete P.saved; P.version = 2; $('proj-name').textContent = P.name; $('bpm').value = P.bpm; $('sig').value = P.sig.join('/'); $('grid').value = String(P.grid);
  ['snap', 'click', 'count', 'punch'].forEach(k => $(k === 'snap' ? 'snap' : 't-' + k).classList.toggle('on', !!P[k])); $('t-loop').classList.toggle('on', !!P.loop);
  if (P.ref?.bufId) { const b = await getBuf({ bufId: P.ref.bufId, rate: P.ref.rate }); if (b) REF = { buf: b, lufs: P.ref.lufs, match: P.ref.match ?? 0 }; else P.ref = null; }
  return true;
}

// ---------- controles ----------
function wire() {
  const on = (id, f) => $(id).onclick = f;
  on('t-play', () => UI.playing ? (UI.rec ? stopRecord() : (UI.pos = now(), stopPlay(), render())) : startPlay(UI.pos));
  on('t-stop', () => { if (!UI.rec && endPracticeIfActive()) return; if (preparing && !UI.rec) return cancelStart(); if (UI.rec) return stopRecord(); if (!UI.playing) UI.pos = 0; else UI.pos = now(); stopPlay(); render(); });
  on('t-home', () => { UI.pos = P.loop ? P.loop.a : 0; if (UI.playing && !UI.rec) startPlay(UI.pos); render(); $('arrange').scrollLeft = 0; });
  on('t-rec', () => UI.rec || preparing ? stopRecord() : startRecord().catch(e => { UI.rec = null; $('t-rec').classList.remove('on'); status('No se pudo grabar: ' + e.message); }));
  on('t-loop', () => { if (P.loop) { P.loop = null; P.punch = false; $('t-punch').classList.remove('on'); } else { const c = UI.sel.clip; P.loop = c ? { a: c.start, b: c.start + c.dur } : { a: snapT(UI.pos), b: snapT(UI.pos) + barLen() * 4 }; } $('t-loop').classList.toggle('on', !!P.loop); if (UI.playing && !UI.rec) startPlay(now()); render(); dirty(); });
  on('t-punch', () => { P.punch = !P.punch; if (P.punch && !P.loop) { P.loop = { a: snapT(UI.pos), b: snapT(UI.pos) + barLen() * 2 }; $('t-loop').classList.add('on'); } $('t-punch').classList.toggle('on', P.punch); render(); dirty(); });
  on('t-click', () => { P.click = !P.click; $('t-click').classList.toggle('on', P.click); if (UI.playing && !UI.rec) startPlay(now()); dirty(); });
  on('t-count', () => { P.count = !P.count; $('t-count').classList.toggle('on', P.count); dirty(); });
  on('snap', () => { P.snap = !P.snap; $('snap').classList.toggle('on', P.snap); dirty(); });
  $('grid').onchange = e => { P.grid = +e.target.value; render(); dirty(); };
  $('bpm').onchange = e => { P.bpm = clamp(+e.target.value || 120, 30, 300); setMaster(G, ac); render(); dirty(); };
  $('sig').onchange = e => { P.sig = e.target.value.split('/').map(Number); render(); dirty(); };
  on('e-split', split); on('e-del', del); on('e-dup', dup); on('e-fin', () => fade('fin')); on('e-fout', () => fade('fout')); on('e-norm', normalize); on('e-undo', undo); on('e-redo', redo); on('e-silence', () => stripSilence());
  $('wave-scale').onchange = e => { waveScale = Number(e.target.value); drawAll(); };
  on('z-in', () => zoom(1.5)); on('z-out', () => zoom(1 / 1.5)); on('z-fit', () => { const e = projectEnd() || 30; UI.pps = clamp(($('arrange').clientWidth - HEAD - 40) / e, .5, 4000); render(); });
  on('add-track', () => addTrack('audio')); on('add-bus', () => addTrack('bus')); on('add-vca', () => addTrack('vca')); on('help', () => $('dlg-help').showModal());
  on('export', () => {
    // Escape preserves a dialog's previous returnValue unless reset on open.
    $('dlg-export').returnValue = '';
    const range = $('x-range');
    range.querySelector('[value=loop]').disabled = !P.loop;
    range.querySelector('[value=markers]').disabled = !P.markers.some(m => m.t < projectEnd());
    if (range.selectedOptions[0]?.disabled) range.value = 'all';
    $('x-info').textContent = `Sesión: ${hms(projectEnd()).slice(0, 8)} · ${ac.sampleRate / 1000} kHz · ${P.tracks.length} pistas${P.loop ? ' · ciclo ' + bbt(P.loop.a) + ' → ' + bbt(P.loop.b) : ''} · ${P.markers.length} marcadores`; $('dlg-export').showModal(); });
  $('x-fmt').onchange = () => { $('x-bwf-row').hidden = !$('x-fmt').value.startsWith('wav'); };
  $('dlg-export').addEventListener('close', () => { if ($('dlg-export').returnValue === 'ok') doExport().catch(e => { console.warn(e); status('Error al exportar: ' + e.message); }); });
  $('proj-name').onblur = () => { P.name = $('proj-name').textContent.trim() || 'Proyecto sin título'; dirty(); };
  document.querySelectorAll('.btabs button').forEach(b => b.onclick = () => { document.querySelectorAll('.btabs button').forEach(x => x.classList.toggle('on', x === b)); for (const k of ['takes', 'markers', 'files', 'practice', 'ainstein']) $('b-' + k).hidden = k !== b.dataset.b; });
  $('import').onchange = e => importFiles([...e.target.files]);
  $('demo-session')?.addEventListener('click', async () => { try { status('Cargando la sesión de demostración…'); const names = ['guitarra-ritmica', 'bajo', 'bateria', 'guitarra-melodia']; const files = await Promise.all(names.map(async n => { const r = await fetch(new URL('./assets/studio-demo/' + n + '.mp3', import.meta.url)); if (!r.ok) throw Error(n); return new File([await r.blob()], n + '.mp3', { type: 'audio/mpeg' }); })); const fresh = !P.tracks.length; UI.pos = 0; await importFiles(files); if (fresh && P.tracks.length === 4) { P.bpm = 96; $('bpm').value = 96; if (G) setMaster(G, ac); render(); dirty(); } status('Sesión de demostración cargada: 4 pistas. Prueba AInstein para mezclar y masterizar.'); } catch (err) { status('No se pudo cargar la demo: ' + err.message); } });
  for (const el of [$('arrange'), $('b-files')]) { el.ondragover = e => e.preventDefault(); el.ondrop = e => { e.preventDefault(); importFiles([...e.dataTransfer.files].filter(f => f.type.startsWith('audio') || /\.(wav|aif|aiff|mp3|flac|ogg|m4a)$/i.test(f.name))); }; }
  $('arrange').addEventListener('scroll', drawAll);
  $('arrange').addEventListener('mousedown', e => { if (e.target.id === 'lanes' || e.target.id === 'arrange' || e.target.id === 'empty') select(null, null); });
  $('arrange').addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); } }, { passive: false });
  $('ruler').onmousedown = e => {
    const r = $('ruler').getBoundingClientRect(), t0 = (e.clientX - r.left) / UI.pps + v0();
    if (!e.shiftKey && e.clientY - r.top > 14) { UI.pos = snapT(t0, e); if (UI.playing && !UI.rec) startPlay(UI.pos); render(); return; }
    const mv = ev => { const t1 = (ev.clientX - r.left) / UI.pps + v0(); if (Math.abs(t1 - t0) * UI.pps > 4) { const a = snapT(Math.min(t0, t1), ev), b = snapT(Math.max(t0, t1), ev); if (b > a) { P.loop = { a, b }; $('t-loop').classList.add('on'); drawRuler(); } } };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); render(); dirty(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest('input:not([type=range]):not([type=checkbox]),select,[contenteditable]')) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (k === ' ') { e.preventDefault(); $('t-play').click(); }
    else if (c && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (c && k === 'y') { e.preventDefault(); redo(); }
    else if (c && k === 's') { e.preventDefault(); save().then(ok => status(ok ? 'Sesión guardada.' : 'No se guardó la sesión. Revisa el almacenamiento disponible.')); }
    else if (c && k === 'd') { e.preventDefault(); dup(); } else if (c && k === 't') { e.preventDefault(); addTrack(e.shiftKey ? 'bus' : 'audio'); }
    else if (c && k === 'e') { e.preventDefault(); split(); } // Pro Tools: Ctrl+E separa el clip
    else if (k === 'r' && !c) $('t-rec').click(); else if (k === 'enter' || k === 'home') $('t-home').click(); else if (k === 'l') $('t-loop').click(); else if (k === 'c' && !c) $('t-click').click();
    else if (k === 's' && !c) split(); else if (k === 'b' && !c) split(); else if (k === 'delete' || k === 'backspace') del(); else if (k === 'f') fade(e.shiftKey ? 'fout' : 'fin'); else if (k === 'n') normalize();
    else if (k === 'm') addMarker(); else if (k === 'g') $('snap').click(); else if (k === 'x' && !c) { if (document.body.dataset.view === 'mix') { document.body.classList.remove('compact-mix'); document.querySelector('[data-mode=all]').click(); } else $('console-toggle').click(); } else if (k === 'z') $('z-fit').click();
    else if (k === 'a' && UI.sel.track) toggleTrack(UI.sel.track, 'auto'); else if (k === 'q') setAB(UI.ab === 'A' ? 'B' : 'A');
    else if (k === '+' || k === '=') zoom(1.5); else if (k === '-') zoom(1 / 1.5); else if (k === '?') $('dlg-help').showModal(); else if (k === 'escape') select(null, null);
    else if (k === 'p' && !c) { UI.pos = Math.max(0, UI.pos - barLen()); render(); } else if (k === 'arrowleft' && c) { UI.pos = Math.max(0, UI.pos - barLen()); render(); } else if (k === 'arrowright' && c) { UI.pos += barLen(); render(); }
  });
  addEventListener('resize', render);
  addEventListener('beforeunload', () => { save(); });
  channel && (channel.onmessage = () => browserTakes());
}
function zoom(f) { const a = $('arrange'), center = (a.scrollLeft + a.clientWidth / 2 - HEAD) / UI.pps; UI.pps = clamp(UI.pps * f, .5, 4000); render(); a.scrollLeft = Math.max(0, center * UI.pps - a.clientWidth / 2 + HEAD); drawAll(); }

(async () => {

  try { await loadBenzai(ac); } catch (e) { status('No se pudo cargar el motor BENZAI: ' + e.message); throw e; }
  navigator.storage?.persist?.().catch(() => { });
  const restored = await restoreProject();
  const recovered = await recoverJournal().catch(() => 0);
  G = buildGraph(ac, ac.destination, true); ensureLoudness();
  const list = await browserTakes();
  const want = new URLSearchParams(location.search).get('take'), t = list.find(x => x.id === want);
  if (t && !P.tracks.some(x => x.clips.some(c => c.buf?.__id?.startsWith('take:' + t.id)))) await addTake(t); else render();
  wire();
  document.querySelectorAll('[data-session-start]').forEach(button => { button.disabled = false; });
  $('rate').textContent = `${ac.sampleRate / 1000} kHz · motor BENZAI · ${opener ? 'conectado a la pedalera' : 'sin pedalera'}`;
  status(recovered ? `Se recuperó ${recovered} grabación(es) interrumpida(s).` : restored ? 'Sesión recuperada' : 'Listo. Pulsa ? para ver los atajos.');
  if (recovered) dirty(true);
  requestAnimationFrame(idleTick);
  window.__studio = { get REF() { return REF; }, P, UI, get G() { return G; }, render0, lufs, compRange, replaceRange, stripSilence, setAB, save, startPlay, stopPlay, now, A };
  // Informe de práctica (fase 1): tempo/compás/ciclo para «Practicar compases X–Y al 70 %».
  const setTempo = (bpm, sig) => { P.bpm = clamp(+bpm || 120, 30, 300); if (sig) P.sig = sig; $('bpm').value = P.bpm; $('sig').value = P.sig.join('/'); if (G) setMaster(G, ac); render(); dirty(); };
  const setClick = on => { P.click = !!on; $('t-click').classList.toggle('on', P.click); };
  const setLoop = (a, b) => { P.loop = b > a ? { a, b } : null; $('t-loop').classList.toggle('on', !!P.loop); render(); dirty(); };
  Object.assign(window.__studio, { ac, render, live, setTempo, setClick, setLoop, status, addDesktopSession, barLen, playback: () => play });
  initPractice(window.__studio);
  // AInstein ingeniero (mezcla asistida y máster a un destino): propone, el usuario prueba y aprueba, y se verifica midiendo.
  Object.assign(window.__studio, { snapshot, restore, clone: dc, pushUndo: s => { UI.undo.push(s); if (UI.undo.length > 100) UI.undo.shift(); UI.redo = []; dirty(); }, rebuild, setMaster: () => { setMaster(G, ac); strips(); dirty(); }, truePeak, projectEnd });
  initAInstein(window.__studio);
  studioViews({UI,render,status,drawAll});
})();
