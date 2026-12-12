// GuitAIr Studio · estación de grabación multipista en el navegador.
// Sesión con tempo y cuadrícula, pistas ilimitadas, grabación simultánea (micrófono/interfaz o la pedalera GuitAIr) con
// cuenta previa, metrónomo, punch y monitoreo de entrada; edición no destructiva con deshacer; mezclador con inserciones
// (EQ de 4 bandas, compresor), envíos a reverb y delay, master con limitador y medidor LUFS/pico verdadero; exportación
// de mezcla y stems en WAV con normalización por plataforma. La sesión se guarda sola en este navegador.
import { listTakes, loadAudio, saveAudio, saveProject, loadProject, channel } from './studio-store.js?v=web-studio-3';
import { CATALOG, newInsert, defaults as fxDefaults, buildInserts, communityLibrary, currentPedalboard, ampChoices } from './studio-plugins.js?v=web-studio-8';
import { desktopToken, vst3List, vst3Editor, vst3Render } from './studio-vst3.js?v=web-studio-9';
import { knobLayers, installSkin } from './studio-skin.js?v=web-studio-5';
installSkin();

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const g2db = g => g > 0 ? 20 * Math.log10(g) : -Infinity;
const db2g = d => Math.pow(10, d / 20);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const COLORS = ['#3fd0ff', '#ff8a3d', '#8f7bff', '#39d98a', '#ff5d8f', '#ffd24d', '#4de0c8', '#c07bff', '#ff6b4a', '#7bb6ff'];
const HEAD = 236;

const opener = (() => { try { return window.opener && window.opener.guitairStudioTap ? window.opener : null; } catch { return null; } })();
const ac = new AudioContext({ latencyHint: 'interactive', ...(opener?.guitairStudioRate?.() ? { sampleRate: opener.guitairStudioRate() } : {}) });

const P = { name: 'Proyecto sin título', bpm: 120, sig: [4, 4], markers: [], tracks: [], snap: true, grid: .25, loop: null, punch: false, click: false, count: true };
const UI = { pps: 50, pos: 0, sel: { track: null, clip: null }, playing: false, rec: null, undo: [], redo: [], monitors: new Map(), lh: 92 };
let G = null, play = null, saveTimer = null;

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
function newTrack(name, extra = {}) {
  const i = P.tracks.length;
  return { id: uid(), name, color: COLORS[i % COLORS.length], vol: 0, pan: 0, mute: false, solo: false, arm: false, mon: false, source: 'mic', device: '', inCh: 'mono0',
    eq: { on: false, hp: 20, low: 0, mid: 0, midf: 1000, midq: 1, high: 0 }, comp: { on: false, thr: -18, ratio: 3, att: 10, rel: 150, makeup: 0 },
    rev: 0, dly: 0, fx: [], clips: [], ...extra };
}
const bufId = b => b.__id || (b.__id = uid());
function clip(buf, start, extra = {}) { bufId(buf); return { id: uid(), buf, start, offset: 0, dur: buf.duration, gain: 0, fin: 0, fout: 0, name: '', ...extra }; }
const fxCopy = l => (l || []).map(f => ({ ...f, p: { ...f.p } }));
const snapshot = () => P.tracks.map(t => ({ ...t, eq: { ...t.eq }, comp: { ...t.comp }, fx: fxCopy(t.fx), clips: t.clips.map(c => ({ ...c })) }));
function commit() { UI.undo.push({ tracks: snapshot(), markers: P.markers.map(m => ({ ...m })) }); if (UI.undo.length > 100) UI.undo.shift(); UI.redo = []; dirty(); }
function restore(s) { P.tracks = s.tracks; P.markers = s.markers; const t = P.tracks.find(x => x.id === UI.sel.track?.id); UI.sel.track = t || null; UI.sel.clip = t?.clips.find(c => c.id === UI.sel.clip?.id) || null; rebuild(); dirty(); }
function undo() { if (!UI.undo.length) return; UI.redo.push({ tracks: snapshot(), markers: P.markers.map(m => ({ ...m })) }); restore(UI.undo.pop()); status('Deshecho'); }
function redo() { if (!UI.redo.length) return; UI.undo.push({ tracks: snapshot(), markers: P.markers.map(m => ({ ...m })) }); restore(UI.redo.pop()); status('Rehecho'); }

// ---------- motor de audio ----------
function impulse(ctx, sec = 2.4) { const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let s = 9301 + c * 49297; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; const env = Math.pow(1 - i / n, 3) * (i < ctx.sampleRate * .012 ? i / (ctx.sampleRate * .012) : 1); d[i] = ((s / 2147483647) * 2 - 1) * env * .6; } } return b; }
function trackChain(ctx, t, G) {
  const n = {}; n.input = ctx.createGain();
  n.hp = ctx.createBiquadFilter(); n.hp.type = 'highpass'; n.hp.Q.value = .707;
  n.low = ctx.createBiquadFilter(); n.low.type = 'lowshelf'; n.low.frequency.value = 110;
  n.mid = ctx.createBiquadFilter(); n.mid.type = 'peaking';
  n.high = ctx.createBiquadFilter(); n.high.type = 'highshelf'; n.high.frequency.value = 7000;
  n.comp = ctx.createDynamicsCompressor(); n.comp.knee.value = 4; n.wet = ctx.createGain(); n.dry = ctx.createGain(); n.makeup = ctx.createGain(); n.sum = ctx.createGain();
  n.pan = ctx.createStereoPanner(); n.fader = ctx.createGain(); n.meter = ctx.createAnalyser(); n.meter.fftSize = 1024;
  n.revS = ctx.createGain(); n.dlyS = ctx.createGain();
  n.fxIn = ctx.createGain(); n.input.connect(n.fxIn); n.hp.connect(n.low).connect(n.mid).connect(n.high);
  n.fx = buildInserts(ctx, t.fx, n.fxIn, n.hp, fxError);
  n.high.connect(n.comp).connect(n.makeup).connect(n.wet).connect(n.sum); n.high.connect(n.dry).connect(n.sum);
  n.sum.connect(n.pan).connect(n.fader); n.fader.connect(G.bus); n.fader.connect(n.meter);
  n.fader.connect(n.revS).connect(G.revIn); n.fader.connect(n.dlyS).connect(G.dlyIn);
  setTrack(n, t, ctx); return n;
}
const audible = t => !t.mute && (!P.tracks.some(x => x.solo) || t.solo);
function setTrack(n, t, ctx) {
  const k = ctx.currentTime, s = (p, v) => p.setTargetAtTime(v, k, .008), e = t.eq.on, c = t.comp.on;
  s(n.hp.frequency, e ? t.eq.hp : 10); s(n.low.gain, e ? t.eq.low : 0); s(n.mid.gain, e ? t.eq.mid : 0); s(n.mid.frequency, t.eq.midf); s(n.mid.Q, t.eq.midq); s(n.high.gain, e ? t.eq.high : 0);
  n.comp.threshold.value = t.comp.thr; n.comp.ratio.value = t.comp.ratio; n.comp.attack.value = t.comp.att / 1000; n.comp.release.value = t.comp.rel / 1000;
  s(n.makeup.gain, db2g(t.comp.makeup)); s(n.wet.gain, c ? 1 : 0); s(n.dry.gain, c ? 0 : 1);
  s(n.pan.pan, t.pan); s(n.fader.gain, audible(t) ? db2g(t.vol) : 0); s(n.revS.gain, t.rev); s(n.dlyS.gain, t.dly);
}
function buildGraph(ctx, dest, live) {
  const G = {}; G.bus = ctx.createGain(); G.master = ctx.createGain(); G.lim = ctx.createDynamicsCompressor(); G.limOn = ctx.createGain(); G.limOff = ctx.createGain(); G.out = ctx.createGain();
  G.lim.threshold.value = -1; G.lim.ratio.value = 20; G.lim.attack.value = .001; G.lim.release.value = .08; G.lim.knee.value = 0;
  G.mfx = buildInserts(ctx, P.masterFx, G.bus, G.master, fxError); G.master.connect(G.lim).connect(G.limOn).connect(G.out); G.master.connect(G.limOff).connect(G.out); G.out.connect(dest);
  G.revIn = ctx.createGain(); G.conv = ctx.createConvolver(); G.conv.buffer = impulse(ctx, P.revSize || 2.4); G.revRet = ctx.createGain(); G.revIn.connect(G.conv).connect(G.revRet).connect(G.bus);
  G.dlyIn = ctx.createGain(); G.delay = ctx.createDelay(4); G.fb = ctx.createGain(); G.dlyHp = ctx.createBiquadFilter(); G.dlyHp.type = 'highpass'; G.dlyHp.frequency.value = 180; G.dlyRet = ctx.createGain();
  G.dlyIn.connect(G.delay).connect(G.dlyHp).connect(G.dlyRet).connect(G.bus); G.dlyHp.connect(G.fb).connect(G.delay);
  G.revM = ctx.createAnalyser(); G.dlyM = ctx.createAnalyser(); G.revRet.connect(G.revM); G.dlyRet.connect(G.dlyM);
  G.meter = ctx.createAnalyser(); G.meter.fftSize = 2048; G.out.connect(G.meter);
  G.tracks = new Map(P.tracks.map(t => [t.id, trackChain(ctx, t, G)]));
  G.ready = Promise.all([G.mfx.ready, ...[...G.tracks.values()].map(n => n.fx.ready)]);
  setMaster(G, ctx); return G;
}
function setMaster(G, ctx) {
  const k = ctx.currentTime, s = (p, v) => p.setTargetAtTime(v, k, .008);
  s(G.master.gain, db2g(P.masterVol || 0)); s(G.limOn.gain, P.limiter !== false ? 1 : 0); s(G.limOff.gain, P.limiter !== false ? 0 : 1);
  s(G.revRet.gain, db2g(P.revRet ?? 0)); s(G.dlyRet.gain, db2g(P.dlyRet ?? 0));
  const dt = P.dlySync === false ? (P.dlyTime || .35) : beatLen() * (P.dlyNote || .75); s(G.delay.delayTime, clamp(dt, .02, 3.9)); s(G.fb.gain, P.dlyFb ?? .35);
}
async function ensureLoudness() {
  if (G.loud || !ac.audioWorklet) return;
  try { await ac.audioWorklet.addModule(new URL('./studio-meter.js?v=web-studio-3', import.meta.url)); G.loud = new AudioWorkletNode(ac, 'guitair-loudness', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); G.out.connect(G.loud); G.loud.port.onmessage = e => UI.loud = e.data; } catch (e) { console.warn(e); }
}
function rebuild() {
  const wasPlaying = UI.playing && !UI.rec, pos = UI.pos;
  if (play) stopSources();
  if (G) { try { G.out.disconnect(); } catch { } for (const [, m] of UI.monitors) try { m.src.disconnect(); } catch { } }
  G = buildGraph(ac, ac.destination, true); ensureLoudness();
  for (const t of P.tracks) if (t.mon) startMonitor(t);
  render(); if (wasPlaying) startPlay(pos);
}
function live(t) { const n = G?.tracks.get(t.id); if (n) for (const x of P.tracks) { const m = G.tracks.get(x.id); if (m) setTrack(m, x, ac); } dirty(); }
function scheduleClips(ctx, G, from, when, until = Infinity, only) {
  const srcs = [];
  for (const t of P.tracks) {
    if (only && t !== only) continue;
    const n = G.tracks.get(t.id);
    for (const c of t.clips) {
      const end = c.start + c.dur; if (end <= from || c.start >= until) continue;
      const skip = Math.max(0, from - c.start), at = when + Math.max(0, c.start - from), dur = Math.min(c.dur - skip, until - Math.max(c.start, from)); if (dur <= 0) continue;
      const s = ctx.createBufferSource(); s.buffer = c.buf; const g = ctx.createGain(); s.connect(g).connect(n.input);
      const base = db2g(c.gain), p = g.gain, t0 = at - skip;
      p.setValueAtTime(c.fin && skip < c.fin ? base * skip / c.fin : base, Math.max(0, at - .001));
      if (c.fin && skip < c.fin) p.linearRampToValueAtTime(base, t0 + c.fin);
      if (c.fout) { const fs = t0 + c.dur - c.fout; if (fs > at) p.setValueAtTime(base, fs); p.linearRampToValueAtTime(0, t0 + c.dur); }
      s.start(at, c.offset + skip, dur); srcs.push(s);
    }
  }
  return srcs;
}
function clicks(from, when, bars) {
  const out = [], b = beatLen(), first = Math.ceil(from / b - 1e-6);
  for (let i = first; i * b < from + bars; i++) {
    const t = when + (i * b - from); if (t < ac.currentTime) continue;
    const o = ac.createOscillator(), g = ac.createGain(), acc = ((i % P.sig[0]) + P.sig[0]) % P.sig[0] === 0;
    o.frequency.value = acc ? 1760 : 1180; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(acc ? .5 : .3, t + .001); g.gain.exponentialRampToValueAtTime(.0001, t + .06);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .08); out.push(o);
  }
  return out;
}
async function startPlay(from = UI.pos, pre = 0) {
  await ac.resume(); stopSources();
  const when = ac.currentTime + .06, until = P.loop && !UI.rec ? P.loop.b : Infinity;
  const srcs = scheduleClips(ac, G, Math.max(0, from), when + Math.max(0, -from), until);
  play = { srcs, when, from, clicks: P.click || pre ? clicks(from, when, P.click ? 3600 : pre) : [] };
  UI.playing = true; $('t-play').textContent = '❚❚'; requestAnimationFrame(tick);
}
function stopSources() { if (!play) return; for (const s of [...play.srcs, ...play.clicks]) try { s.stop(); } catch { } play = null; }
function stopPlay() { stopSources(); UI.playing = false; $('t-play').textContent = '▶'; }
const now = () => play ? play.from + Math.max(0, ac.currentTime - play.when) : UI.pos;
const mbuf = new Float32Array(2048);
function peakOf(an) { an.getFloatTimeDomainData(mbuf); let p = 0; for (let i = 0; i < an.fftSize && i < mbuf.length; i++) { const a = Math.abs(mbuf[i]); if (a > p) p = a; } return p; }
const meterW = p => clamp((g2db(p) + 60) / 60 * 100, 0, 100);
function tick() {
  if (UI.playing) {
    UI.pos = now();
    if (P.loop && !UI.rec && UI.pos >= P.loop.b) { startPlay(P.loop.a); return; }
    if (!P.loop && !UI.rec && UI.pos > projectEnd() + 2 && !P.click) { stopPlay(); UI.pos = projectEnd(); }
    follow();
  }
  meters(); drawCursor(); if (UI.playing || UI.monitors.size) requestAnimationFrame(tick);
}
function meters() {
  if (!G) return;
  for (const t of P.tracks) { const n = G.tracks.get(t.id); if (!n) continue; const w = meterW(peakOf(n.meter)) + '%'; document.querySelectorAll(`[data-meter="${t.id}"]`).forEach(e => e.style[e.classList.contains('v') ? 'height' : 'width'] = w); }
  const mw = meterW(peakOf(G.meter)) + '%'; document.querySelectorAll('[data-meter=master]').forEach(e => e.style.height = mw);
  document.querySelectorAll('[data-meter=rev]').forEach(e => e.style.height = meterW(peakOf(G.revM)) + '%'); document.querySelectorAll('[data-meter=dly]').forEach(e => e.style.height = meterW(peakOf(G.dlyM)) + '%');
  const L = UI.loud; if (L) { const f = v => Number.isFinite(v) ? v.toFixed(1) : '—'; const el = $('loud'); if (el) el.innerHTML = `<span>M</span><b>${f(L.m)}</b><span>S</span><b>${f(L.s)}</b><span>INT</span><b>${f(L.I)} LUFS</b><span>TP</span><b style="color:${L.tp > -1 ? '#ff6b6b' : '#7ef0ff'}">${f(L.tp)} dBTP</b>`; }
}
function follow() { const a = $('arrange'), x = HEAD + UI.pos * UI.pps; if (x > a.scrollLeft + a.clientWidth - 60 || x < a.scrollLeft + HEAD) a.scrollLeft = Math.max(0, x - HEAD - 120); }

// ---------- monitoreo y grabación ----------
async function micStream(t) { return navigator.mediaDevices.getUserMedia({ audio: { deviceId: t.device ? { exact: t.device } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } }); }
function routeInput(src, t) { // devuelve un nodo con la selección de canal, estéreo
  if (t.inCh === 'stereo') return src;
  const sp = ac.createChannelSplitter(2), mg = ac.createChannelMerger(2), k = t.inCh === 'mono1' ? 1 : 0; src.connect(sp); sp.connect(mg, k, 0); sp.connect(mg, k, 1); return mg;
}
async function startMonitor(t) {
  stopMonitor(t); if (t.source !== 'mic') return;
  try { const stream = await micStream(t), src = ac.createMediaStreamSource(stream), node = routeInput(src, t); node.connect(G.tracks.get(t.id).input); UI.monitors.set(t.id, { stream, src: node }); requestAnimationFrame(tick); }
  catch (e) { t.mon = false; status('No se pudo abrir la entrada: ' + e.message); render(); }
}
function stopMonitor(t) { const m = UI.monitors.get(t.id); if (!m) return; try { m.src.disconnect(); } catch { } m.stream.getTracks().forEach(x => x.stop()); UI.monitors.delete(t.id); }
async function recNode() { if (!ac.__rec) { await ac.audioWorklet.addModule(new URL('./studio-recorder.js?v=web-studio-3', import.meta.url)); ac.__rec = true; } return new AudioWorkletNode(ac, 'guitair-studio-recorder', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); }
async function startRecord() {
  const armed = P.tracks.filter(t => t.arm);
  if (!armed.length) { status('Arma una pista (botón R) o crea una con «+ Pista».'); return; }
  await ac.resume();
  const pre = P.count ? barLen() : 0, start = (P.punch && P.loop ? P.loop.a : UI.pos);
  const takes = [];
  for (const t of armed) {
    const buf = { l: [], r: [], n: 0 }; let stop;
    if (t.source === 'pedal') {
      if (!opener) { status('Abre el estudio desde la pedalera (ABRIR ESTUDIO) con el audio iniciado para grabar su sonido.'); return; }
      stop = await opener.guitairStudioTap((l, r) => { buf.l.push(l); buf.r.push(r); buf.n += l.length; });
      if (!stop) { status('Inicia el audio en la pedalera para grabar su sonido.'); return; }
    } else {
      const m = UI.monitors.get(t.id); let stream = m?.stream, owned = false, node;
      if (!stream) { stream = await micStream(t); owned = true; }
      const src = ac.createMediaStreamSource(stream), routed = routeInput(src, t), rn = await recNode();
      routed.connect(rn, 0, 0);
      rn.port.onmessage = e => { if (e.data.l) { buf.l.push(e.data.l); buf.r.push(e.data.r); buf.n += e.data.l.length; } };
      rn.port.postMessage('start');
      stop = () => { rn.port.postMessage('stop'); setTimeout(() => { try { routed.disconnect(); } catch { } if (owned) stream.getTracks().forEach(x => x.stop()); }, 120); };
      node = rn;
    }
    takes.push({ t, buf, stop });
  }
  const t0 = ac.currentTime;
  UI.rec = { takes, start, pre, rate: ac.sampleRate, t0, lead: 0 };
  $('t-rec').classList.add('on'); status(`● Grabando en ${armed.map(t => t.name).join(', ')}${pre ? ' · cuenta previa' : ''}`);
  await startPlay(start - pre, pre);
  if (UI.rec && play) UI.rec.lead = Math.max(0, play.when - t0);
}
function stopRecord() {
  const r = UI.rec; if (!r) return; UI.rec = null; $('t-rec').classList.remove('on');
  r.takes.forEach(k => k.stop()); stopPlay();
  setTimeout(() => {
    commit();
    const lat = (P.latencyMs ?? Math.round(((ac.outputLatency || 0) + (ac.baseLatency || 0)) * 1000)) / 1000;
    let added = 0;
    for (const { t, buf } of r.takes) {
      if (!buf.n) continue;
      const b = ac.createBuffer(2, buf.n, r.rate), L = b.getChannelData(0), R = b.getChannelData(1); let o = 0;
      buf.l.forEach((c, i) => { L.set(c, o); R.set(buf.r[i], o); o += c.length; });
      // la toma empieza en (start - pre); se quita la cuenta previa y la latencia de ida y vuelta.
      let offset = r.pre + lat + (r.lead || 0), cs = r.start; if (offset >= b.duration) continue;
      let dur = b.duration - offset;
      if (P.punch && P.loop) { dur = Math.min(dur, P.loop.b - P.loop.a); }
      const take = (t.clips.filter(c => c.name.startsWith('Toma')).length) + 1;
      t.clips.push(clip(b, cs, { offset, dur, name: 'Toma ' + take })); added++;
      saveAudio('b:' + bufId(b), [L, R]).catch(() => { });
    }
    status(added ? `Grabación agregada · latencia compensada ${Math.round(lat * 1000)} ms` : 'No llegó audio de la entrada.'); UI.pos = r.start; render(); dirty(true);
  }, 160);
}

// ---------- dibujo del arreglo ----------
const peaksCache = new WeakMap();
function peaks(b) { let p = peaksCache.get(b); if (p) return p; const per = Math.max(1, Math.floor(b.sampleRate / 500)), n = Math.ceil(b.length / per), mn = new Float32Array(n), mx = new Float32Array(n), ch = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i)); for (let i = 0; i < n; i++) { let a = 0, z = 0; const s = i * per, e = Math.min(b.length, s + per); for (const d of ch) for (let j = s; j < e; j++) { const v = d[j]; if (v < a) a = v; else if (v > z) z = v; } mn[i] = a; mx[i] = z; } p = { mn, mx, rate: b.sampleRate / per }; peaksCache.set(b, p); return p; }
const contentW = () => Math.max(($('arrange').clientWidth || 900) - HEAD, (Math.max(projectEnd(), UI.pos, P.loop?.b || 0) + 40) * UI.pps);
function drawRuler() {
  const c = $('ruler'), w = contentW(); c.width = w; c.style.width = w + 'px'; const g = c.getContext('2d'); g.fillStyle = '#12161b'; g.fillRect(0, 0, w, 34);
  if (P.loop) { g.fillStyle = P.punch ? '#5a1a22' : '#14485a'; g.fillRect(P.loop.a * UI.pps, 0, (P.loop.b - P.loop.a) * UI.pps, 14); }
  const bar = barLen(), bpx = bar * UI.pps, every = bpx < 28 ? Math.ceil(28 / bpx) * (bpx < 8 ? 4 : 1) : 1;
  g.font = '10px Inter,system-ui';
  for (let i = 0; i * bar * UI.pps < w; i++) {
    const x = Math.round(i * bpx) + .5;
    if (i % every === 0) { g.fillStyle = '#5c6d7a'; g.fillRect(x, 14, 1, 20); g.fillStyle = '#aab7c2'; g.fillText(String(i + 1), x + 3, 25); }
    if (bpx > 60) for (let k = 1; k < P.sig[0]; k++) { g.fillStyle = '#2b3540'; g.fillRect(x + k * beatLen() * UI.pps, 26, 1, 8); }
  }
  for (const m of P.markers) { const x = m.t * UI.pps; g.fillStyle = '#ffd24d'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, 0); g.lineTo(x, 9); g.fill(); g.fillStyle = '#ffd24d'; g.fillText(m.label.slice(0, 22), x + 10, 9); }
}
function drawLane(t, cv) {
  const w = contentW(), h = UI.lh - 1; cv.width = w; cv.height = h; cv.style.width = w + 'px'; const g = cv.getContext('2d');
  g.fillStyle = UI.sel.track === t ? '#0f141a' : '#0b0e12'; g.fillRect(0, 0, w, h);
  if (P.loop) { g.fillStyle = '#0f2630'; g.fillRect(P.loop.a * UI.pps, 0, (P.loop.b - P.loop.a) * UI.pps, h); }
  const bar = barLen() * UI.pps; g.fillStyle = '#151b22'; for (let x = 0; x < w; x += bar) g.fillRect(Math.round(x), 0, 1, h);
  if (bar > 80) { g.fillStyle = '#10151b'; const b = beatLen() * UI.pps; for (let x = 0; x < w; x += b) g.fillRect(Math.round(x), 0, 1, h); }
  for (const c of t.clips) {
    const x = c.start * UI.pps, cw = Math.max(3, c.dur * UI.pps), sel = UI.sel.clip === c, aud = audible(t);
    g.fillStyle = t.color + (aud ? '33' : '14'); g.fillRect(x, 1, cw, h - 2);
    g.fillStyle = t.color + (aud ? 'cc' : '55'); g.fillRect(x, 1, cw, 14);
    g.strokeStyle = sel ? '#ffffff' : t.color; g.lineWidth = sel ? 2 : 1; g.strokeRect(x + .5, 1.5, cw - 1, h - 3);
    g.fillStyle = '#071015'; g.font = '600 10px Inter,system-ui'; g.save(); g.beginPath(); g.rect(x, 0, cw, 15); g.clip(); g.fillText((c.name || t.name) + (c.gain ? `  ${c.gain > 0 ? '+' : ''}${c.gain.toFixed(1)} dB` : ''), x + 5, 11); g.restore();
    const p = peaks(c.buf), mid = 15 + (h - 17) / 2, amp = (h - 19) / 2, gain = db2g(c.gain);
    g.fillStyle = aud ? t.color : '#3a4752';
    const x0 = Math.max(0, Math.floor(-x)), x1 = Math.min(cw, $('arrange').scrollLeft + ($('arrange').clientWidth || 2000) - x + 50);
    for (let px = Math.max(x0, Math.floor($('arrange').scrollLeft - HEAD - x)); px < x1; px++) {
      if (px < 0) continue;
      const a0 = c.offset + px / UI.pps, i0 = Math.floor(a0 * p.rate), i1 = Math.max(i0 + 1, Math.floor((a0 + 1 / UI.pps) * p.rate)); let lo = 0, hi = 0;
      for (let i = i0; i < i1 && i < p.mn.length; i++) { if (p.mn[i] < lo) lo = p.mn[i]; if (p.mx[i] > hi) hi = p.mx[i]; }
      const tt = px / UI.pps; let f = gain; if (c.fin && tt < c.fin) f *= tt / c.fin; if (c.fout && tt > c.dur - c.fout) f *= Math.max(0, (c.dur - tt) / c.fout);
      g.fillRect(x + px, mid - clamp(hi * f, 0, 1) * amp, 1, Math.max(1, clamp((hi - lo) * f, 0, 2) * amp));
    }
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 1;
    if (c.fin) { g.beginPath(); g.moveTo(x, h - 2); g.lineTo(x + c.fin * UI.pps, 16); g.stroke(); }
    if (c.fout) { g.beginPath(); g.moveTo(x + cw - c.fout * UI.pps, 16); g.lineTo(x + cw, h - 2); g.stroke(); }
    g.fillStyle = '#fff8'; g.fillRect(x + c.fin * UI.pps - 3, 16, 6, 6); g.fillRect(x + cw - c.fout * UI.pps - 3, 16, 6, 6);
  }
}
function drawCursor() {
  $('lcd-bars').textContent = bbt(UI.pos); $('lcd-time').textContent = hms(UI.pos);
  const cur = $('cursor'); cur.style.left = (HEAD + UI.pos * UI.pps) + 'px'; cur.style.height = Math.max($('lanes').scrollHeight + 34, $('arrange').clientHeight) + 'px';
}
function render() {
  $('empty').hidden = P.tracks.length > 0; document.documentElement.style.setProperty('--lh', UI.lh + 'px');
  drawRuler();
  const lanes = $('lanes'); lanes.replaceChildren();
  P.tracks.forEach((t, i) => {
    const lane = document.createElement('div'); lane.className = 'lane' + (UI.sel.track === t ? ' sel' : ''); lane.dataset.id = t.id;
    lane.innerHTML = `<div class="thead"><div class="col" style="background:${t.color}"></div><div class="body">
      <div class="top"><input value="${esc(t.name)}" aria-label="Nombre de pista"><button class="tb r ${t.arm ? 'on' : ''}" data-k="arm" title="Armar para grabar">R</button><button class="tb i ${t.mon ? 'on' : ''}" data-k="mon" title="Escuchar la entrada">I</button><button class="tb m ${t.mute ? 'on' : ''}" data-k="mute" title="Silencio">M</button><button class="tb s ${t.solo ? 'on' : ''}" data-k="solo" title="Solo">S</button></div>
      <div class="src">${t.source === 'pedal' ? '🎸 Pedalera GuitAIr' : '🎙 ' + (t.inCh === 'stereo' ? 'Entradas 1–2' : t.inCh === 'mono1' ? 'Entrada 2' : 'Entrada 1')} · ${t.vol > 0 ? '+' : ''}${t.vol} dB${t.eq.on ? ' · EQ' : ''}${t.comp.on ? ' · COMP' : ''}</div>
      <div class="hmeter"><i data-meter="${t.id}"></i></div></div></div>`;
    const cv = document.createElement('canvas'); lane.append(cv); lanes.append(lane);
    lane.querySelector('input').onchange = e => { commit(); t.name = e.target.value; render(); };
    lane.querySelectorAll('[data-k]').forEach(b => b.onclick = ev => { ev.stopPropagation(); toggleTrack(t, b.dataset.k); });
    lane.querySelector('.thead').onmousedown = e => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') select(t, null); };
    drawLane(t, cv); laneMouse(t, cv);
  });
  strips(); drawCursor(); inspector(); browserMarkers();
}
function select(t, c) { UI.sel.track = t; UI.sel.clip = c; render(); }
function toggleTrack(t, k) {
  if (k === 'arm') { t.arm = !t.arm; if (t.arm) UI.sel.track = t; }
  else if (k === 'mon') { t.mon = !t.mon; t.mon ? startMonitor(t) : stopMonitor(t); }
  else { t[k] = !t[k]; }
  live(t); render();
}
function laneAt(y) { const lanes = [...document.querySelectorAll('.lane')]; for (const l of lanes) { const r = l.getBoundingClientRect(); if (y >= r.top && y < r.bottom) return P.tracks.find(t => t.id === l.dataset.id); } return null; }
function laneMouse(t, cv) {
  cv.onmousedown = e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, time = x / UI.pps;
    const c = t.clips.slice().reverse().find(c => time >= c.start && time <= c.start + c.dur);
    if (!c) { UI.pos = snapT(time, e); select(t, null); if (UI.playing && !UI.rec) startPlay(UI.pos); return; }
    select(t, c);
    const cx = c.start * UI.pps, cw = c.dur * UI.pps, near = (a, b) => Math.abs(a - b) < 7;
    const mode = y < 24 && near(x, cx + c.fin * UI.pps) ? 'fin' : y < 24 && near(x, cx + cw - c.fout * UI.pps) ? 'fout' : near(x, cx) ? 'l' : near(x, cx + cw) ? 'r' : 'm';
    const o = { ...c }, x0 = e.clientX; let moved = false, owner = t;
    const mv = ev => {
      if (!moved && Math.abs(ev.clientX - x0) < 3 && mode !== 'm') return; if (!moved) { commit(); moved = true; }
      const d = (ev.clientX - x0) / UI.pps;
      if (mode === 'm') { c.start = snapT(o.start + d, ev); const nt = laneAt(ev.clientY); if (nt && nt !== owner) { owner.clips = owner.clips.filter(x => x !== c); nt.clips.push(c); owner = nt; UI.sel.track = nt; render(); return; } }
      else if (mode === 'l') { const ns = clamp(snapT(o.start + d, ev), o.start - o.offset, o.start + o.dur - .02), dd = ns - o.start; c.start = ns; c.offset = o.offset + dd; c.dur = o.dur - dd; }
      else if (mode === 'r') { const ne = clamp(snapT(o.start + o.dur + d, ev), o.start + .02, o.start + c.buf.duration - o.offset); c.dur = ne - o.start; }
      else if (mode === 'fin') c.fin = clamp(o.fin + d, 0, c.dur - c.fout);
      else if (mode === 'fout') c.fout = clamp(o.fout - d, 0, c.dur - c.fin);
      const lc = document.querySelector(`.lane[data-id="${owner.id}"] canvas`); if (lc) drawLane(owner, lc);
    };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); if (moved) { if (UI.playing && !UI.rec) startPlay(now()); render(); dirty(); } };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
  cv.onmousemove = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, tm = x / UI.pps, c = t.clips.find(c => tm >= c.start && tm <= c.start + c.dur); if (!c) { cv.style.cursor = 'text'; return; } const cx = c.start * UI.pps, cw = c.dur * UI.pps; cv.style.cursor = (y < 24 && (Math.abs(x - cx - c.fin * UI.pps) < 7 || Math.abs(x - cx - cw + c.fout * UI.pps) < 7)) ? 'crosshair' : (Math.abs(x - cx) < 7 || Math.abs(x - cx - cw) < 7) ? 'ew-resize' : 'grab'; };
}

// ---------- mezclador ----------
function knob(value, min, max, label, set, fmt, size = 34, accent = '#3fd0ff', style = 'alu') {
  const w = document.createElement('div'); w.style.textAlign = 'center';
  const L = knobLayers(size, accent, style), k = document.createElement('div'); k.className = 'hwknob'; k.title = label + ' · arrastra; doble clic para restablecer; Mayús para ajuste fino';
  k.style.width = k.style.height = size + 'px'; k.style.margin = '0 auto';
  const base = new Image(), cap = new Image(), gloss = new Image(); base.src = L.base; cap.src = L.cap; gloss.src = L.gloss; k.append(base, cap, gloss);
  const l = document.createElement('div'); l.className = 'knob-l';
  const show = v => { cap.style.transform = `rotate(${-135 + 270 * (v - min) / (max - min)}deg)`; l.textContent = fmt ? fmt(v) : label; };
  show(value);
  k.onpointerdown = e => { k.setPointerCapture(e.pointerId); const y0 = e.clientY, v0 = value; k.onpointermove = ev => { value = clamp(v0 + (y0 - ev.clientY) * (max - min) / (ev.shiftKey ? 600 : 150), min, max); show(value); set(value); }; k.onpointerup = () => { k.onpointermove = null; dirty(); }; };
  k.ondblclick = () => { value = (min < 0 && max > 0) ? 0 : min; show(value); set(value); };
  k.onwheel = e => { e.preventDefault(); value = clamp(value - Math.sign(e.deltaY) * (max - min) / 50, min, max); show(value); set(value); dirty(); };
  w.append(k, l); return w;
}
function fader(value, min, max, set) { const f = document.createElement('input'); f.type = 'range'; f.className = 'fader'; f.min = min; f.max = max; f.step = .1; f.value = value; f.oninput = () => set(+f.value); f.ondblclick = () => { f.value = 0; set(0); }; return f; }
function strips() {
  const box = $('strips'); box.replaceChildren();
  for (const t of P.tracks) {
    const s = document.createElement('div'); s.className = 'strip' + (UI.sel.track === t ? ' sel' : '');
    s.innerHTML = `<div class="cap" style="background:${t.color}"></div><div class="ins"><button class="${t.eq.on ? 'on' : ''}" data-i="eq">EQ</button><button class="${t.comp.on ? 'on' : ''}" data-i="comp">COMP</button><button class="${t.fx?.some(f => f.on) ? 'on' : ''}" data-fx title="Plugins de la pista">FX${t.fx?.length ? ' ' + t.fx.length : ''}</button></div>`;
    s.querySelector('[data-fx]').onclick = () => { UI.sel.track = t; UI.sel.clip = null; render(); setTimeout(() => document.querySelector('#inspector .plugins')?.scrollIntoView({ block: 'start' }), 60); };
    s.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { commit(); t[b.dataset.i].on = !t[b.dataset.i].on; UI.sel.track = t; live(t); render(); });
    const k = document.createElement('div'); k.className = 'knobs';
    k.append(knob(t.rev, 0, 1, 'Envío a reverb', v => { t.rev = v; live(t); }, v => 'REV ' + Math.round(v * 100), 28, '#8f7bff', 'black'), knob(t.dly, 0, 1, 'Envío a delay', v => { t.dly = v; live(t); }, v => 'DLY ' + Math.round(v * 100), 28, '#ffd24d', 'black'));
    s.append(k, knob(t.pan, -1, 1, 'Paneo', v => { t.pan = v; live(t); }, v => Math.abs(v) < .01 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100), 34, t.color));
    const fb = document.createElement('div'); fb.className = 'fadebox'; const db = document.createElement('div'); db.className = 'db';
    const fd = fader(t.vol, -60, 12, v => { t.vol = Math.round(v * 10) / 10; db.textContent = (t.vol > 0 ? '+' : '') + t.vol.toFixed(1); live(t); });
    const vm = document.createElement('div'); vm.className = 'vm'; vm.innerHTML = `<i class="v" data-meter="${t.id}"></i>`;
    fb.append(fd, vm); db.textContent = (t.vol > 0 ? '+' : '') + t.vol.toFixed(1);
    const msr = document.createElement('div'); msr.className = 'msr'; msr.innerHTML = `<button class="tb m ${t.mute ? 'on' : ''}" data-k="mute">M</button><button class="tb s ${t.solo ? 'on' : ''}" data-k="solo">S</button><button class="tb r ${t.arm ? 'on' : ''}" data-k="arm">R</button>`;
    msr.querySelectorAll('[data-k]').forEach(b => b.onclick = () => toggleTrack(t, b.dataset.k));
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = t.name; nm.style.borderBottom = '2px solid ' + t.color;
    s.append(fb, db, msr, nm); s.onmousedown = e => { if (e.target === s || e.target === nm) select(t, null); };
    box.append(s);
  }
  const ret = (name, key, meter, extra) => {
    const s = document.createElement('div'); s.className = 'strip'; s.innerHTML = `<div class="cap" style="background:#55606b"></div><div class="knob-l" style="margin:2px 0 4px">RETORNO</div>`;
    extra?.(s);
    const fb = document.createElement('div'); fb.className = 'fadebox'; const db = document.createElement('div'); db.className = 'db'; const v0 = P[key] ?? 0; db.textContent = v0.toFixed(1);
    fb.append(fader(v0, -60, 6, v => { P[key] = v; db.textContent = v.toFixed(1); setMaster(G, ac); dirty(); }), Object.assign(document.createElement('div'), { className: 'vm', innerHTML: `<i data-meter="${meter}"></i>` }));
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = name; s.append(fb, db, nm); box.append(s);
  };
  ret('REVERB', 'revRet', 'rev', s => { const k = document.createElement('div'); k.className = 'knobs'; k.append(knob(P.revSize || 2.4, .4, 8, 'Tamaño', v => { P.revSize = Math.round(v * 10) / 10; clearTimeout(ret.t); ret.t = setTimeout(() => { G.conv.buffer = impulse(ac, P.revSize); }, 250); }, v => v.toFixed(1) + ' s')); s.append(k); });
  ret('DELAY', 'dlyRet', 'dly', s => { const k = document.createElement('div'); k.className = 'knobs'; const notes = [.25, .5, .75, 1, 1.5]; k.append(knob(P.dlyNote || .75, .25, 1.5, 'Tiempo', v => { P.dlyNote = notes.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); setMaster(G, ac); }, v => ({ .25: '1/16', .5: '1/8', .75: '1/8·', 1: '1/4', 1.5: '1/4·' })[notes.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a)]), knob(P.dlyFb ?? .35, 0, .9, 'Rep.', v => { P.dlyFb = v; setMaster(G, ac); }, v => 'FB ' + Math.round(v * 100))); s.append(k); });
  const m = document.createElement('div'); m.className = 'strip master';
  m.innerHTML = `<div class="cap" style="background:#fff"></div><div class="ins"><button class="${P.limiter !== false ? 'on' : ''}" id="lim">Limitador −1 dB</button></div><div class="loud" id="loud"><span>INT</span><b>— LUFS</b></div>`;
  const fb = document.createElement('div'); fb.className = 'fadebox'; const db = document.createElement('div'); db.className = 'db'; db.textContent = (P.masterVol || 0).toFixed(1);
  fb.append(fader(P.masterVol || 0, -60, 6, v => { P.masterVol = v; db.textContent = v.toFixed(1); setMaster(G, ac); dirty(); }), Object.assign(document.createElement('div'), { className: 'vm', innerHTML: '<i data-meter="master"></i>' }), Object.assign(document.createElement('div'), { className: 'vm', innerHTML: '<i data-meter="master"></i>' }));
  const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = 'MASTER'; m.append(fb, db, nm); box.append(m);
  m.querySelector('#lim').onclick = () => { P.limiter = P.limiter === false; setMaster(G, ac); render(); };
  m.querySelector('#loud').ondblclick = () => G.loud?.port.postMessage('reset');
}

// ---------- inspector ----------
function row(label, v, min, max, step, unit, set) { const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}${unit}</output>`; const i = l.querySelector('input'), o = l.querySelector('output'); i.oninput = () => { o.textContent = (+i.value) + unit; set(+i.value); }; i.onchange = () => dirty(); return l; }
function drawEq(cv, t) {
  const n = G?.tracks.get(t.id); if (!n) return; const W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = 90 * devicePixelRatio, g = cv.getContext('2d');
  const N = 200, f = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N), tot = new Float32Array(N).fill(0);
  for (let i = 0; i < N; i++) f[i] = 20 * Math.pow(1000, i / (N - 1));
  for (const b of [n.hp, n.low, n.mid, n.high]) { b.getFrequencyResponse(f, mag, ph); for (let i = 0; i < N; i++) tot[i] += 20 * Math.log10(mag[i] + 1e-9); }
  g.fillStyle = '#06090b'; g.fillRect(0, 0, W, H); g.strokeStyle = '#18222b'; for (const fr of [100, 1000, 10000]) { const x = Math.log10(fr / 20) / 3 * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
  g.strokeStyle = t.eq.on ? t.color : '#4a5866'; g.lineWidth = 2 * devicePixelRatio; g.beginPath(); for (let i = 0; i < N; i++) { const x = i / (N - 1) * W, y = H / 2 - clamp(tot[i], -18, 18) / 18 * (H / 2 - 4); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
}
async function inspector() {
  const box = $('inspector'), t = UI.sel.track; box.className = 'inspector insp';
  if (!t) { box.innerHTML = `<h3>Sesión</h3><p class="hint">Selecciona una pista o un clip para ver sus ajustes.</p><div class="sub">COMPENSACIÓN DE LATENCIA</div>`; box.append(row('Latencia', P.latencyMs ?? Math.round(((ac.outputLatency || 0) + (ac.baseLatency || 0)) * 1000), 0, 400, 1, ' ms', v => P.latencyMs = v)); box.insertAdjacentHTML('beforeend', '<p class="hint">Se resta al grabar para que lo nuevo quede alineado con lo que escuchabas. Usa auriculares.</p>'); P.masterFx ??= []; box.insertAdjacentHTML('beforeend', '<div class="sub">MASTER</div>'); pluginRack(box, P.masterFx, () => refxMaster(), 'Master'); return; }
  box.innerHTML = `<h3 style="display:flex;align-items:center;gap:8px"><input type="color" value="${t.color}" style="width:26px;height:22px;border:0;background:none;padding:0">${esc(t.name)}</h3>`;
  box.querySelector('input[type=color]').oninput = e => { t.color = e.target.value; render(); };
  const c = UI.sel.clip;
  if (c) {
    box.insertAdjacentHTML('beforeend', `<div class="sub">CLIP · ${esc(c.name || 'sin nombre')}</div>`);
    box.append(row('Ganancia', c.gain, -24, 24, .1, ' dB', v => { c.gain = v; redrawTrack(t); }), row('Fade in', +c.fin.toFixed(2), 0, Math.min(20, c.dur), .01, ' s', v => { c.fin = v; redrawTrack(t); }), row('Fade out', +c.fout.toFixed(2), 0, Math.min(20, c.dur), .01, ' s', v => { c.fout = v; redrawTrack(t); }));
    box.insertAdjacentHTML('beforeend', `<p class="hint">Inicio ${bbt(c.start)} · duración ${c.dur.toFixed(2)} s</p>`);
    if (await desktopToken()) vst3Section(box, t, c);
  }
  box.insertAdjacentHTML('beforeend', '<div class="sub">ENTRADA</div>');
  const src = document.createElement('label'); src.className = 'row'; src.innerHTML = '<span>Fuente</span><select style="grid-column:2/4"><option value="mic">Micrófono / interfaz</option><option value="pedal">Pedalera GuitAIr (sonido procesado)</option></select>'; src.querySelector('select').value = t.source; src.querySelector('select').onchange = e => { t.source = e.target.value; if (t.mon) startMonitor(t); render(); };
  box.append(src);
  if (t.source === 'mic') {
    const dv = document.createElement('label'); dv.className = 'row'; dv.innerHTML = '<span>Dispositivo</span><select style="grid-column:2/4"><option value="">Predeterminado</option></select>'; box.append(dv);
    try { const ins = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput'); ins.forEach((x, i) => dv.querySelector('select').append(new Option(x.label || 'Entrada ' + (i + 1), x.deviceId))); } catch { }
    dv.querySelector('select').value = t.device; dv.querySelector('select').onchange = e => { t.device = e.target.value; if (t.mon) startMonitor(t); };
    const ch = document.createElement('label'); ch.className = 'row'; ch.innerHTML = '<span>Canal</span><select style="grid-column:2/4"><option value="mono0">Entrada 1 (mono)</option><option value="mono1">Entrada 2 (mono)</option><option value="stereo">Entradas 1–2 (estéreo)</option></select>'; box.append(ch);
    ch.querySelector('select').value = t.inCh; ch.querySelector('select').onchange = e => { t.inCh = e.target.value; if (t.mon) startMonitor(t); render(); };
  } else if (!opener) box.insertAdjacentHTML('beforeend', '<p class="hint">Para grabar la pedalera abre el estudio con ABRIR ESTUDIO desde la pedalera, con el audio iniciado.</p>');
  const fx = (title, key, build) => { const d = document.createElement('div'); d.className = 'fx'; d.innerHTML = `<header><span>${title}</span><button class="${t[key].on ? 'on' : ''}">${t[key].on ? 'ACTIVO' : 'APAGADO'}</button></header>`; d.querySelector('button').onclick = () => { commit(); t[key].on = !t[key].on; live(t); render(); }; build(d); box.append(d); };
  box.insertAdjacentHTML('beforeend', '<div class="sub">INSERCIONES</div>');
  fx('EQ de 4 bandas', 'eq', d => { const cv = document.createElement('canvas'); cv.className = 'eq'; d.append(cv); const upd = () => { live(t); setTimeout(() => drawEq(cv, t), 30); };
    d.append(row('Paso alto', t.eq.hp, 20, 400, 1, ' Hz', v => { t.eq.hp = v; upd(); }), row('Graves', t.eq.low, -15, 15, .5, ' dB', v => { t.eq.low = v; upd(); }), row('Medios', t.eq.mid, -15, 15, .5, ' dB', v => { t.eq.mid = v; upd(); }), row('Frec. medios', t.eq.midf, 150, 8000, 10, ' Hz', v => { t.eq.midf = v; upd(); }), row('Ancho (Q)', t.eq.midq, .3, 8, .1, '', v => { t.eq.midq = v; upd(); }), row('Agudos', t.eq.high, -15, 15, .5, ' dB', v => { t.eq.high = v; upd(); }));
    setTimeout(() => drawEq(cv, t), 30); });
  fx('Compresor', 'comp', d => { d.append(row('Umbral', t.comp.thr, -50, 0, 1, ' dB', v => { t.comp.thr = v; live(t); }), row('Relación', t.comp.ratio, 1, 20, .5, ':1', v => { t.comp.ratio = v; live(t); }), row('Ataque', t.comp.att, 1, 100, 1, ' ms', v => { t.comp.att = v; live(t); }), row('Liberación', t.comp.rel, 20, 1000, 10, ' ms', v => { t.comp.rel = v; live(t); }), row('Ganancia', t.comp.makeup, 0, 24, .5, ' dB', v => { t.comp.makeup = v; live(t); }));
    const gr = document.createElement('p'); gr.className = 'hint'; d.append(gr); const up = () => { if (!gr.isConnected) return; const n = G?.tracks.get(t.id); gr.textContent = 'Reducción: ' + (n ? n.comp.reduction.toFixed(1) : '0') + ' dB'; setTimeout(up, 120); }; up(); });
  pluginRack(box, (t.fx ??= []), () => refx(t), t.name);
  box.insertAdjacentHTML('beforeend', '<div class="sub">ENVÍOS</div>');
  box.append(row('Reverb', t.rev, 0, 1, .01, '', v => { t.rev = v; live(t); }), row('Delay', t.dly, 0, 1, .01, '', v => { t.dly = v; live(t); }));
}
function redrawTrack(t) { const cv = document.querySelector(`.lane[data-id="${t.id}"] canvas`); if (cv) drawLane(t, cv); dirty(); }

// ---------- edición ----------
const targetClip = () => { const t = UI.sel.track; return t ? (UI.sel.clip || t.clips.find(c => UI.pos > c.start && UI.pos < c.start + c.dur)) : null; };
function split() { const t = UI.sel.track, c = targetClip(); if (!c || UI.pos <= c.start + .005 || UI.pos >= c.start + c.dur - .005) { status('Pon el cursor dentro de un clip de la pista seleccionada.'); return; } commit(); const cut = UI.pos - c.start, b = { ...c, id: uid(), start: UI.pos, offset: c.offset + cut, dur: c.dur - cut, fin: 0 }; c.dur = cut; c.fout = 0; t.clips.push(b); UI.sel.clip = b; render(); }
function del() { const t = UI.sel.track, c = UI.sel.clip; if (!c) return; commit(); t.clips = t.clips.filter(x => x !== c); UI.sel.clip = null; render(); }
function dup() { const t = UI.sel.track, c = UI.sel.clip; if (!c) return; commit(); const b = { ...c, id: uid(), start: snapT(c.start + c.dur) }; t.clips.push(b); UI.sel.clip = b; render(); }
function fade(k) { const c = UI.sel.clip; if (!c) return; commit(); c[k] = c[k] ? 0 : Math.min(barLen() / 2, c.dur / 3); render(); }
function normalize() { const c = UI.sel.clip; if (!c) return; let pk = 0; const s0 = Math.floor(c.offset * c.buf.sampleRate), s1 = Math.floor((c.offset + c.dur) * c.buf.sampleRate); for (let ch = 0; ch < c.buf.numberOfChannels; ch++) { const d = c.buf.getChannelData(ch); for (let i = s0; i < s1; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; } } if (!pk) return; commit(); c.gain = Math.round((-1 - g2db(pk)) * 10) / 10; render(); status(`Normalizado a −1 dBFS (${c.gain > 0 ? '+' : ''}${c.gain} dB)`); }
function addMarker() { commit(); P.markers.push({ t: UI.pos, label: 'Marca ' + (P.markers.length + 1), kind: 'marca' }); P.markers.sort((a, b) => a.t - b.t); render(); }
function addTrack() { commit(); const t = newTrack('Pista ' + (P.tracks.length + 1), { arm: true }); P.tracks.forEach(x => x.arm = false); P.tracks.push(t); UI.sel = { track: t, clip: null }; rebuild(); }

// ---------- exportación ----------
function lufs(buf) {
  const fs = buf.sampleRate, chs = [...Array(Math.min(2, buf.numberOfChannels))].map((_, i) => buf.getChannelData(i)), step = Math.round(fs * .1), pw = [];
  const k = () => { let f0 = 1681.974450955533, G = 3.999843853973347, Q = .7071752369554196, K = Math.tan(Math.PI * f0 / fs), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, .4996667741545416), a0 = 1 + K / Q + K * K; const a = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]; f0 = 38.13547087602444; Q = .5003270373238773; K = Math.tan(Math.PI * f0 / fs); a0 = 1 + K / Q + K * K; return [a, [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]]; };
  const coefs = k(), sq = new Float64Array(Math.floor(buf.length / step) + 1);
  for (const d of chs) { let s = [0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < d.length; i++) { let x = d[i]; const [a, b] = coefs; let y = a[0] * x + a[1] * s[0] + a[2] * s[1] - a[3] * s[2] - a[4] * s[3]; s[1] = s[0]; s[0] = x; s[3] = s[2]; s[2] = y; x = y; y = b[0] * x + b[1] * s[4] + b[2] * s[5] - b[3] * s[6] - b[4] * s[7]; s[5] = s[4]; s[4] = x; s[7] = s[6]; s[6] = y; sq[Math.floor(i / step)] += y * y * (chs.length === 1 ? 2 : 1); } }
  for (let i = 0; i + 3 < sq.length; i++) pw.push((sq[i] + sq[i + 1] + sq[i + 2] + sq[i + 3]) / (4 * step));
  const L = p => -.691 + 10 * Math.log10(p), abs = pw.filter(p => L(p) > -70); if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10, g = abs.filter(p => L(p) > rel); return L(g.reduce((a, b) => a + b, 0) / g.length);
}
function truePeakLimit(buf, ceilingDb) {
  const ceil = db2g(ceilingDb), n = buf.length, look = Math.round(buf.sampleRate * .0015), rel = Math.exp(-1 / (buf.sampleRate * .06));
  const taps = [.25, .5, .75].map(f => { const t = []; for (let k = -8; k < 8; k++) { const x = k + f, s = Math.sin(Math.PI * x) / (Math.PI * x), w = .5 + .5 * Math.cos(Math.PI * x / 8); t.push(s * w); } return t; });
  const need = new Float32Array(n).fill(1), chs = [...Array(buf.numberOfChannels)].map((_, i) => buf.getChannelData(i));
  for (const d of chs) for (let i = 0; i < n; i++) { let p = Math.abs(d[i]); if (i >= 8 && i < n - 8) for (const t of taps) { let v = 0; for (let k = 0; k < 16; k++) v += d[i - 8 + k] * t[k]; v = Math.abs(v); if (v > p) p = v; } if (p > ceil) need[i] = Math.min(need[i], ceil / p); }
  const gmin = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 1; for (let k = 0; k <= look && i + k < n; k++) if (need[i + k] < m) m = need[i + k]; gmin[i] = m; }
  let env = 1; for (let i = 0; i < n; i++) { env = Math.min(gmin[i], 1 - (1 - env) * rel); for (const d of chs) d[i] *= env; }
}
function wavOf(buf, bits) {
  const ch = buf.numberOfChannels, n = buf.length, B = bits / 8, bytes = n * ch * B, ab = new ArrayBuffer(44 + bytes), v = new DataView(ab), fs = buf.sampleRate, str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, bits === 32 ? 3 : 1, true); v.setUint16(22, ch, true); v.setUint32(24, fs, true); v.setUint32(28, fs * ch * B, true); v.setUint16(32, ch * B, true); v.setUint16(34, bits, true); str(36, 'data'); v.setUint32(40, bytes, true);
  const d = [...Array(ch)].map((_, i) => buf.getChannelData(i)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    let s = d[c][i];
    if (bits === 32) { v.setFloat32(o, s, true); o += 4; continue; }
    if (bits === 16) { s = clamp(s + (Math.random() - Math.random()) / 32768, -1, 1); v.setInt16(o, Math.round(s < 0 ? s * 32768 : s * 32767), true); o += 2; continue; }
    s = clamp(s, -1, 1); const q = Math.round(s < 0 ? s * 8388608 : s * 8388607); v.setUint8(o, q & 255); v.setUint8(o + 1, (q >> 8) & 255); v.setUint8(o + 2, (q >> 16) & 255); o += 3;
  }
  return new Blob([ab], { type: 'audio/wav' });
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function render0(only, a, b) {
  const tail = P.tracks.some(t => t.rev > 0) ? (P.revSize || 2.4) + .5 : P.tracks.some(t => t.dly > 0) ? 3 : .3, fs = ac.sampleRate;
  const off = new OfflineAudioContext(2, Math.ceil((b - a + tail) * fs), fs), G2 = buildGraph(off, off.destination);
  if (only) for (const t of P.tracks) { const n = G2.tracks.get(t.id); n.fader.gain.value = t === only ? db2g(t.vol) : 0; }
  await G2.ready; scheduleClips(off, G2, a, 0, b); return off.startRendering();
}
async function doExport() {
  await syncWamStates();
  const what = $('x-what').value, bits = +$('x-bits').value, target = $('x-loud').value, tp = +$('x-tp').value;
  const a = $('x-range').value === 'loop' && P.loop ? P.loop.a : 0, b = $('x-range').value === 'loop' && P.loop ? P.loop.b : projectEnd();
  if (b - a <= 0) { status('No hay audio para exportar.'); return; }
  const base = (P.name || 'GuitAIr Studio').replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'GuitAIr Studio';
  if (what !== 'stems') {
    status('Renderizando la mezcla…'); const out = await render0(null, a, b); let info = '';
    if (target) { const L0 = lufs(out); if (Number.isFinite(L0)) { let L = L0; for (let k = 0; k < 4 && Math.abs(+target - L) > .2; k++) { const g = db2g(+target - L); for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; } truePeakLimit(out, tp - .1); L = lufs(out); } info = ` · ${L0.toFixed(1)} → ${L.toFixed(1)} LUFS, pico verdadero ≤ ${tp} dBTP${Math.abs(+target - L) > .5 ? ' (el material es muy dinámico: el limitador no permite llegar al objetivo sin distorsionar)' : ''}`; } }
    else truePeakLimit(out, -0.1);
    download(wavOf(out, bits), `${base} - Mezcla.wav`); status('Mezcla exportada' + info);
  }
  if (what !== 'mix') for (const t of P.tracks) { if (!t.clips.length) continue; status('Exportando pista ' + t.name + '…'); const out = await render0(t, a, b); download(wavOf(out, bits), `${base} - ${t.name.replace(/[^\p{L}\p{N} _.-]/gu, '')}.wav`); await new Promise(r => setTimeout(r, 400)); }
  if (what !== 'mix') status('Pistas exportadas.');
}

// ---------- VST3 (escritorio) ----------
function vst3Section(box, t, c) {
  const d = document.createElement('div'); d.className = 'fx plug';
  d.innerHTML = `<header><span>Procesar con VST3</span><span class="pbtns"><button data-a="scan" title="Buscar plugins instalados">⟳</button></span></header>
    <div class="pbody"><label class="row"><span>Plugin</span><select style="grid-column:2/4"><option value="">Buscando plugins…</option></select></label>
    <button class="wide" data-a="ui">▣ Abrir interfaz del plugin</button><button class="wide primary" data-a="apply">Aplicar al clip</button>
    <p class="hint">${c.vst3?.length ? 'Ya procesado con: ' + c.vst3.map(esc).join(' → ') + '. ' : ''}El plugin corre aparte de la pedalera y procesa el clip sin conexión (como AudioSuite). Deshacer con Ctrl+Z.</p></div>`;
  const sel = d.querySelector('select');
  const fill = async refresh => {
    sel.innerHTML = '<option value="">Buscando plugins…</option>';
    try {
      const r = await vst3List(refresh); sel.innerHTML = '';
      if (!r.plugins.length) sel.append(new Option(r.folders.length ? 'No hay plugins VST3 de efectos instalados' : 'No se encontró la carpeta VST3', ''));
      for (const pl of r.plugins) sel.append(new Option(`${pl.name} · ${pl.vendor}`, pl.id));
      if (r.failed.length) status(`${r.failed.length} plugin(s) VST3 no se pudieron leer y se omitieron.`);
      if (P.vst3Last && r.plugins.some(x => x.id === P.vst3Last)) sel.value = P.vst3Last;
    } catch (e) { sel.innerHTML = ''; sel.append(new Option(e.message, '')); }
  };
  fill(false); sel.onchange = () => { P.vst3Last = sel.value; };
  d.querySelector('[data-a=scan]').onclick = () => fill(true);
  P.vst3State ??= {};
  d.querySelector('[data-a=ui]').onclick = async () => {
    const id = sel.value; if (!id) return; status('Interfaz del plugin abierta en otra ventana: ajústalo y ciérrala para guardar.');
    try { const r = await vst3Editor(id, P.vst3State[id]); P.vst3State[id] = r.state; dirty(); status(r.editor ? 'Ajustes del plugin guardados.' : 'Este plugin no tiene interfaz propia: se usará su ajuste por defecto.'); }
    catch (e) { status('No se pudo abrir el plugin: ' + e.message); }
  };
  d.querySelector('[data-a=apply]').onclick = async () => {
    const id = sel.value; if (!id) return; const name = sel.selectedOptions[0].text.split(' · ')[0];
    const b = c.buf, sr = b.sampleRate, s0 = Math.floor(c.offset * sr), n = Math.max(1, Math.floor(c.dur * sr));
    const slice = ac.createBuffer(b.numberOfChannels, n, sr); for (let ch = 0; ch < b.numberOfChannels; ch++) slice.copyToChannel(b.getChannelData(ch).subarray(s0, s0 + n), ch);
    status(`Procesando «${c.name || 'clip'}» con ${name}…`);
    try {
      const out = await ac.decodeAudioData(await vst3Render(id, P.vst3State[id], wavOf(slice, 32)));
      // recorta la cola en silencio, pero nunca por debajo de la duración original
      let end = out.length; const floor = 1e-5; outer: for (; end > n; end--) for (let ch = 0; ch < out.numberOfChannels; ch++) if (Math.abs(out.getChannelData(ch)[end - 1]) > floor) break outer;
      const nb = ac.createBuffer(out.numberOfChannels, Math.max(end, Math.min(out.length, n)), out.sampleRate); for (let ch = 0; ch < out.numberOfChannels; ch++) nb.copyToChannel(out.getChannelData(ch).subarray(0, nb.length), ch);
      commit(); c.buf = nb; const key = bufId(nb); c.offset = 0; c.dur = nb.duration; c.vst3 = [...(c.vst3 || []), name];
      saveAudio('b:' + key, [...Array(nb.numberOfChannels)].map((_, i) => nb.getChannelData(i))).catch(() => { });
      rebuild(); status(`Clip procesado con ${name}.`); dirty(true);
    } catch (e) { status('No se pudo procesar: ' + e.message); }
  };
  box.append(d);
}

// ---------- plugins ----------
function fxError(fx, e) { status(`No se pudo cargar «${fx.name || CATALOG[fx.type]?.name || fx.type}»: ${e.message}`); }
function refx(t) { const n = G?.tracks.get(t.id); if (!n) return; n.fx.dispose(); try { n.fxIn.disconnect(); } catch { } n.fx = buildInserts(ac, t.fx, n.fxIn, n.hp, fxError); n.fx.ready.then(() => meterLoop()); dirty(); strips(); }
function refxMaster() { if (!G) return; G.mfx.dispose(); try { G.bus.disconnect(); } catch { } G.mfx = buildInserts(ac, P.masterFx, G.bus, G.master, fxError); dirty(); }
function meterLoop() { }
function liveNode(fx) { if (!G) return null; if (G.mfx.nodes.has(fx.id)) return G.mfx.nodes.get(fx.id); for (const n of G.tracks.values()) if (n.fx.nodes.has(fx.id)) return n.fx.nodes.get(fx.id); return null; }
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
    d.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      commit(); const a = b.dataset.a;
      if (a === 'x') list.splice(i, 1); else if (a === 'on') fx.on = !fx.on; else { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; }
      rewire(); inspector();
    });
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
  const v = fx.p[q.k] ?? q.def, upd = val => { fx.p[q.k] = val; const n = liveNode(fx); n?.set({ ...fxDefaults(fx.type), ...fx.p }); dirty(); };
  if (q.choices === 'bool') { const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${esc(q.label)}</span><input type="checkbox" style="justify-self:start" ${v ? 'checked' : ''}>`; l.querySelector('input').onchange = e => upd(e.target.checked ? 1 : 0); return l; }
  if (q.choices) {
    const l = document.createElement('label'); l.className = 'row'; l.innerHTML = `<span>${esc(q.label)}</span><select style="grid-column:2/4"></select>`; const sel = l.querySelector('select');
    const fill = opts => { opts.forEach(([id, name]) => sel.append(new Option(name, id))); sel.value = String(v); };
    if (q.choices === 'amps') ampChoices().then(fill); else fill(q.choices.map((n, i) => [i, n]));
    sel.onchange = () => upd(+sel.value); return l;
  }
  return row(q.label, +(+v).toFixed(3), q.min, q.max, q.step, q.unit, upd);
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
  // App de escritorio: las grabaciones del estudio nativo (MIX procesado + DI) se pueden traer como pistas.
  try {
    const r = await fetch('/desktop/studio-sessions', { cache: 'no-store' });
    if (r.ok) {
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
      saveAudio('b:' + bufId(b), [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i))).catch(() => { });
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
  const box = $('b-markers'); box.innerHTML = '<button class="item" id="mk-add">＋ Marcador en el cursor (M)</button>';
  box.querySelector('#mk-add').onclick = addMarker;
  P.markers.forEach((m, i) => { const b = document.createElement('div'); b.className = 'item'; b.innerHTML = `<b>${esc(m.label)}</b><small>${bbt(m.t)} · ${hms(m.t).slice(0, 8)}</small>`; b.onclick = () => { UI.pos = m.t; if (UI.playing && !UI.rec) startPlay(m.t); render(); }; b.ondblclick = () => { const v = prompt('Nombre del marcador', m.label); if (v) { commit(); m.label = v; render(); } }; box.append(b); });
}
async function importFiles(files) {
  commit(); let n = 0;
  for (const f of files) { try { const b = await ac.decodeAudioData(await f.arrayBuffer()); const t = newTrack(f.name.replace(/\.[^.]+$/, '')); t.clips.push(clip(b, UI.pos, { name: t.name })); P.tracks.push(t); n++; const ch = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i)); saveAudio('b:' + bufId(b), ch).catch(() => { }); } catch { status('No se pudo leer ' + f.name); } }
  rebuild(); status(n + ' archivo(s) importado(s).'); dirty(true);
}

// ---------- guardado automático ----------
function dirty(now) { clearTimeout(saveTimer); saveTimer = setTimeout(save, now ? 50 : 1500); }
async function save() {
  try {
    await syncWamStates();
    const tracks = P.tracks.map(t => ({ ...t, clips: t.clips.map(c => ({ ...c, buf: undefined, bufId: bufId(c.buf), rate: c.buf.sampleRate, chs: c.buf.numberOfChannels })) }));
    await saveProject({ id: 'current', saved: Date.now(), ...P, tracks });
  } catch (e) { console.warn('guardado', e); }
}
async function restoreProject() {
  const p = await loadProject().catch(() => null); if (!p || !p.tracks?.length) return false;
  const cache = new Map();
  for (const t of p.tracks) for (const c of t.clips) {
    if (!cache.has(c.bufId)) { const key = c.bufId.startsWith('take:') ? c.bufId.slice(5) : 'b:' + c.bufId, chs = await loadAudio(key).catch(() => null); if (!chs) { cache.set(c.bufId, null); continue; } const b = ac.createBuffer(chs.length, chs[0].length, c.rate || ac.sampleRate); chs.forEach((d, i) => b.copyToChannel(d, i)); b.__id = c.bufId; cache.set(c.bufId, b); }
    c.buf = cache.get(c.bufId);
  }
  for (const t of p.tracks) t.clips = t.clips.filter(c => c.buf).map(({ bufId: _, rate, chs, ...c }) => c);
  Object.assign(P, p); delete P.id; delete P.saved; $('proj-name').textContent = P.name; $('bpm').value = P.bpm; $('sig').value = P.sig.join('/'); $('grid').value = String(P.grid);
  ['snap', 'click', 'count', 'punch'].forEach(k => $(k === 'snap' ? 'snap' : 't-' + k).classList.toggle('on', !!P[k])); $('t-loop').classList.toggle('on', !!P.loop);
  return true;
}

// ---------- controles ----------
function wire() {
  const on = (id, f) => $(id).onclick = f;
  on('t-play', () => UI.playing ? (UI.rec ? stopRecord() : (UI.pos = now(), stopPlay(), render())) : startPlay(UI.pos));
  on('t-stop', () => { if (UI.rec) return stopRecord(); if (!UI.playing) UI.pos = 0; stopPlay(); render(); });
  on('t-home', () => { UI.pos = P.loop ? P.loop.a : 0; if (UI.playing && !UI.rec) startPlay(UI.pos); render(); $('arrange').scrollLeft = 0; });
  on('t-rec', () => UI.rec ? stopRecord() : startRecord().catch(e => { UI.rec = null; $('t-rec').classList.remove('on'); status('No se pudo grabar: ' + e.message); }));
  on('t-loop', () => { if (P.loop) P.loop = null; else { const c = UI.sel.clip; P.loop = c ? { a: c.start, b: c.start + c.dur } : { a: snapT(UI.pos), b: snapT(UI.pos) + barLen() * 4 }; } $('t-loop').classList.toggle('on', !!P.loop); render(); dirty(); });
  on('t-punch', () => { P.punch = !P.punch; if (P.punch && !P.loop) { P.loop = { a: snapT(UI.pos), b: snapT(UI.pos) + barLen() * 2 }; $('t-loop').classList.add('on'); } $('t-punch').classList.toggle('on', P.punch); render(); });
  on('t-click', () => { P.click = !P.click; $('t-click').classList.toggle('on', P.click); if (UI.playing && !UI.rec) startPlay(now()); });
  on('t-count', () => { P.count = !P.count; $('t-count').classList.toggle('on', P.count); });
  on('snap', () => { P.snap = !P.snap; $('snap').classList.toggle('on', P.snap); });
  $('grid').onchange = e => { P.grid = +e.target.value; render(); };
  $('bpm').onchange = e => { P.bpm = clamp(+e.target.value || 120, 30, 300); setMaster(G, ac); render(); dirty(); };
  $('sig').onchange = e => { P.sig = e.target.value.split('/').map(Number); render(); dirty(); };
  on('e-split', split); on('e-del', del); on('e-dup', dup); on('e-fin', () => fade('fin')); on('e-fout', () => fade('fout')); on('e-norm', normalize); on('e-undo', undo); on('e-redo', redo);
  on('z-in', () => zoom(1.5)); on('z-out', () => zoom(1 / 1.5)); on('z-fit', () => { const e = projectEnd() || 30; UI.pps = clamp(($('arrange').clientWidth - HEAD - 40) / e, 1, 1000); render(); });
  on('add-track', addTrack); on('help', () => $('dlg-help').showModal());
  on('export', () => { $('x-info').textContent = `Sesión: ${hms(projectEnd()).slice(0, 8)} · ${ac.sampleRate / 1000} kHz · ${P.tracks.length} pistas${P.loop ? ' · ciclo ' + bbt(P.loop.a) + ' → ' + bbt(P.loop.b) : ''}`; $('dlg-export').showModal(); });
  $('dlg-export').addEventListener('close', () => { if ($('dlg-export').returnValue === 'ok') doExport().catch(e => status('Error al exportar: ' + e.message)); });
  on('console-toggle', () => { const hidden = getComputedStyle(document.documentElement).getPropertyValue('--console').trim() === '22px'; document.documentElement.style.setProperty('--console', hidden ? '330px' : '22px'); $('console-toggle').textContent = hidden ? '▾' : '▴'; render(); });
  $('proj-name').onblur = () => { P.name = $('proj-name').textContent.trim() || 'Proyecto sin título'; dirty(); };
  document.querySelectorAll('.btabs button').forEach(b => b.onclick = () => { document.querySelectorAll('.btabs button').forEach(x => x.classList.toggle('on', x === b)); for (const k of ['takes', 'markers', 'files']) $('b-' + k).hidden = k !== b.dataset.b; });
  $('import').onchange = e => importFiles([...e.target.files]);
  for (const el of [$('arrange'), $('b-files')]) { el.ondragover = e => e.preventDefault(); el.ondrop = e => { e.preventDefault(); importFiles([...e.dataTransfer.files].filter(f => f.type.startsWith('audio') || /\.(wav|aif|aiff|mp3|flac|ogg|m4a)$/i.test(f.name))); }; }
  $('arrange').addEventListener('scroll', () => { clearTimeout(wire.s); wire.s = setTimeout(() => P.tracks.forEach(t => { const cv = document.querySelector(`.lane[data-id="${t.id}"] canvas`); if (cv) drawLane(t, cv); }), 60); });
  $('arrange').addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); } }, { passive: false });
  $('ruler').onmousedown = e => {
    const r = $('ruler').getBoundingClientRect(), t0 = (e.clientX - r.left) / UI.pps;
    if (!e.shiftKey && e.clientY - r.top > 14) { UI.pos = snapT(t0, e); if (UI.playing && !UI.rec) startPlay(UI.pos); render(); return; }
    const mv = ev => { const t1 = (ev.clientX - r.left) / UI.pps; if (Math.abs(t1 - t0) * UI.pps > 4) { const a = snapT(Math.min(t0, t1), ev), b = snapT(Math.max(t0, t1), ev); if (b > a) { P.loop = { a, b }; $('t-loop').classList.add('on'); drawRuler(); } } };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); render(); dirty(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
  addEventListener('keydown', e => {
    if (e.target.closest('input:not([type=range]),select,[contenteditable]')) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (k === ' ') { e.preventDefault(); $('t-play').click(); }
    else if (c && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (c && k === 'y') { e.preventDefault(); redo(); }
    else if (c && k === 'd') { e.preventDefault(); dup(); } else if (c && k === 't') { e.preventDefault(); addTrack(); }
    else if (k === 'r' && !c) $('t-rec').click(); else if (k === 'enter' || k === 'home') $('t-home').click(); else if (k === 'l') $('t-loop').click(); else if (k === 'c' && !c) $('t-click').click();
    else if (k === 's' && !c) split(); else if (k === 'delete' || k === 'backspace') del(); else if (k === 'f') fade(e.shiftKey ? 'fout' : 'fin'); else if (k === 'n') normalize();
    else if (k === 'm') addMarker(); else if (k === 'g') $('snap').click(); else if (k === 'x') $('console-toggle').click(); else if (k === 'z') $('z-fit').click();
    else if (k === '+' || k === '=') zoom(1.5); else if (k === '-') zoom(1 / 1.5); else if (k === '?') $('dlg-help').showModal();
  });
  addEventListener('resize', render);
  addEventListener('beforeunload', () => { save(); });
  channel && (channel.onmessage = () => browserTakes());
}
function zoom(f) { const a = $('arrange'), center = (a.scrollLeft + a.clientWidth / 2 - HEAD) / UI.pps; UI.pps = clamp(UI.pps * f, 1, 1000); render(); a.scrollLeft = Math.max(0, center * UI.pps - a.clientWidth / 2 + HEAD); }

(async () => {
  wire();
  const restored = await restoreProject();
  G = buildGraph(ac, ac.destination, true); ensureLoudness();
  const list = await browserTakes();
  const want = new URLSearchParams(location.search).get('take'), t = list.find(x => x.id === want);
  if (t && !P.tracks.some(x => x.clips.some(c => c.buf?.__id?.startsWith('take:' + t.id)))) await addTake(t); else render();
  $('rate').textContent = `${ac.sampleRate / 1000} kHz · ${opener ? 'conectado a la pedalera' : 'sin pedalera'}`;
  status(restored ? 'Sesión recuperada' : 'Listo. Pulsa ? para ver los atajos.');
})();
