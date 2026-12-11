// GuitAIr Studio · estudio multipista en el navegador.
// Pistas ilimitadas, grabación por pista (micrófono/interfaz o la pedalera GuitAIr), edición de clips con deshacer,
// efectos por pista (EQ, compresor, reverb, delay), master con limitador y exportación WAV 24 bit. Todo queda en el equipo.
import { listTakes, loadAudio, channel } from './studio-store.js?v=web-studio-2';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dbToGain = d => Math.pow(10, d / 20);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tfmt = s => { s = Math.max(0, s); const m = Math.floor(s / 60), x = s - m * 60; return String(m).padStart(2, '0') + ':' + x.toFixed(1).padStart(4, '0'); };
const uid = () => Math.random().toString(36).slice(2, 9);
const HEAD = 190;

const opener = (() => { try { return window.opener && window.opener.guitairStudioTap ? window.opener : null; } catch { return null; } })();
const openerRate = (() => { try { return opener?.guitairStudioRate?.() || null; } catch { return null; } })();
const ac = new AudioContext(openerRate ? { sampleRate: openerRate, latencyHint: 'interactive' } : { latencyHint: 'interactive' });

const S = { tracks: [], sel: { track: null, clip: null }, pps: 40, pos: 0, playing: false, loop: null, markers: [], undo: [], redo: [], recording: null, latencyMs: null };
let play = null;
const peaksCache = new WeakMap();

function status(t) { $('status').textContent = t; }
function newTrack(name, extra = {}) {
  return { id: uid(), name, vol: 0, pan: 0, mute: false, solo: false, armed: false, source: 'mic', device: '', inChannel: 'mono0',
    fx: { eq: { on: false, low: 0, mid: 0, midf: 1000, high: 0 }, comp: { on: false, thr: -18, ratio: 4 }, rev: { on: false, mix: .2, size: 2.2 }, dly: { on: false, mix: .25, time: .35, fb: .35 } },
    clips: [], ...extra };
}
function clipOf(buf, start = 0, extra = {}) { return { id: uid(), buf, start, offset: 0, dur: buf.duration, gain: 0, fin: 0, fout: 0, ...extra }; }
function projectEnd() { let e = 0; for (const t of S.tracks) for (const c of t.clips) e = Math.max(e, c.start + c.dur); return e; }

// ---------- deshacer ----------
const snap = () => S.tracks.map(t => ({ ...t, fx: JSON.parse(JSON.stringify(t.fx)), clips: t.clips.map(c => ({ ...c })) }));
function commit() { S.undo.push(snap()); if (S.undo.length > 80) S.undo.shift(); S.redo = []; }
function undo() { if (!S.undo.length) return; S.redo.push(snap()); S.tracks = S.undo.pop(); fixSel(); restartIfPlaying(); render(); }
function redo() { if (!S.redo.length) return; S.undo.push(snap()); S.tracks = S.redo.pop(); fixSel(); restartIfPlaying(); render(); }
function fixSel() { const t = S.tracks.find(t => t.id === S.sel.track?.id); S.sel.track = t || null; S.sel.clip = t?.clips.find(c => c.id === S.sel.clip?.id) || null; }

// ---------- motor de audio ----------
function impulse(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let seed = 12345 + ch * 777; for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = ((seed / 2147483647) * 2 - 1) * Math.pow(1 - i / len, 2.6); } }
  return b;
}
function buildTrack(ctx, t, bus) {
  const input = ctx.createGain();
  const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120;
  const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.Q.value = 1;
  const high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 6000;
  const comp = ctx.createDynamicsCompressor(); comp.attack.value = .005; comp.release.value = .15; comp.knee.value = 6;
  const compBypass = ctx.createGain(), compWet = ctx.createGain();
  const pan = ctx.createStereoPanner(), fader = ctx.createGain();
  input.connect(low).connect(mid).connect(high);
  high.connect(comp).connect(compWet).connect(pan); high.connect(compBypass).connect(pan);
  pan.connect(fader).connect(bus);
  const revSend = ctx.createGain(), conv = ctx.createConvolver(); conv.buffer = impulse(ctx, t.fx.rev.size); fader.connect(revSend).connect(conv).connect(bus);
  const dlySend = ctx.createGain(), delay = ctx.createDelay(2), fb = ctx.createGain(); fader.connect(dlySend).connect(delay); delay.connect(fb).connect(delay); delay.connect(bus);
  const n = { input, low, mid, high, comp, compBypass, compWet, pan, fader, revSend, dlySend, delay, fb, conv, size: t.fx.rev.size };
  applyTrack(n, t, ctx);
  return n;
}
function audible(t) { const solo = S.tracks.some(x => x.solo); return !t.mute && (!solo || t.solo); }
function applyTrack(n, t, ctx) {
  const f = t.fx, now = ctx.currentTime;
  n.low.gain.setTargetAtTime(f.eq.on ? f.eq.low : 0, now, .01); n.mid.gain.setTargetAtTime(f.eq.on ? f.eq.mid : 0, now, .01); n.mid.frequency.setTargetAtTime(f.eq.midf, now, .01); n.high.gain.setTargetAtTime(f.eq.on ? f.eq.high : 0, now, .01);
  n.comp.threshold.value = f.comp.thr; n.comp.ratio.value = f.comp.ratio;
  n.compWet.gain.setTargetAtTime(f.comp.on ? 1 : 0, now, .01); n.compBypass.gain.setTargetAtTime(f.comp.on ? 0 : 1, now, .01);
  n.pan.pan.setTargetAtTime(t.pan, now, .01);
  n.fader.gain.setTargetAtTime(audible(t) ? dbToGain(t.vol) : 0, now, .01);
  n.revSend.gain.setTargetAtTime(f.rev.on ? f.rev.mix : 0, now, .01);
  if (n.size !== f.rev.size) { n.conv.buffer = impulse(ctx, f.rev.size); n.size = f.rev.size; }
  n.dlySend.gain.setTargetAtTime(f.dly.on ? f.dly.mix : 0, now, .01); n.delay.delayTime.setTargetAtTime(f.dly.time, now, .01); n.fb.gain.setTargetAtTime(f.dly.on ? f.dly.fb : 0, now, .01);
}
function buildMaster(ctx, dest) {
  const bus = ctx.createGain(), vol = ctx.createGain(), lim = ctx.createDynamicsCompressor(), limBy = ctx.createGain(), limWet = ctx.createGain(), an = ctx.createAnalyser();
  lim.threshold.value = -1.5; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12; lim.knee.value = 0; an.fftSize = 2048;
  bus.connect(vol); vol.connect(lim).connect(limWet).connect(an); vol.connect(limBy).connect(an); an.connect(dest);
  const m = { bus, vol, limBy, limWet, an };
  applyMaster(m, ctx); return m;
}
function applyMaster(m, ctx) { const on = $('m-lim').checked; m.vol.gain.setTargetAtTime(dbToGain(+$('m-vol').value), ctx.currentTime, .01); m.limWet.gain.value = on ? 1 : 0; m.limBy.gain.value = on ? 0 : 1; }
function schedule(ctx, nodes, from, when, until = Infinity) {
  const srcs = [];
  for (const t of S.tracks) {
    const n = nodes.get(t.id);
    for (const c of t.clips) {
      const end = c.start + c.dur; if (end <= from || c.start >= until) continue;
      const skip = Math.max(0, from - c.start), at = when + Math.max(0, c.start - from), dur = Math.min(c.dur - skip, until - Math.max(c.start, from));
      if (dur <= 0) continue;
      const src = ctx.createBufferSource(); src.buffer = c.buf; const g = ctx.createGain(); src.connect(g).connect(n.input);
      const base = dbToGain(c.gain), p = g.gain, clipT0 = at - skip;
      p.setValueAtTime(base, ctx.currentTime);
      if (c.fin > 0) { if (skip < c.fin) { p.setValueAtTime(base * (skip / c.fin), at); p.linearRampToValueAtTime(base, clipT0 + c.fin); } }
      if (c.fout > 0) { const fs = clipT0 + c.dur - c.fout; if (fs > at) p.setValueAtTime(base, fs); p.linearRampToValueAtTime(0, clipT0 + c.dur); }
      src.start(at, c.offset + skip, dur); srcs.push(src);
    }
  }
  return srcs;
}
async function startPlay(from = S.pos) {
  await ac.resume();
  stopPlay(false);
  const master = buildMaster(ac, ac.destination), nodes = new Map(S.tracks.map(t => [t.id, buildTrack(ac, t, master.bus)]));
  const when = ac.currentTime + .05, until = S.loop ? S.loop.b : Infinity;
  const srcs = schedule(ac, nodes, from, when, until);
  play = { master, nodes, srcs, when, from };
  S.playing = true; $('t-play').textContent = '❚❚'; tick();
}
function stopPlay(resetUi = true) {
  if (play) { for (const s of play.srcs) try { s.stop(); } catch { } setTimeout(((m, ns) => () => { m.an.disconnect(); for (const n of ns.values()) n.fader.disconnect(); })(play.master, play.nodes), 300); }
  play = null; S.playing = false; if (resetUi) $('t-play').textContent = '▶';
}
function restartIfPlaying() { if (S.playing && !S.recording) startPlay(S.pos); }
function currentPos() { return play ? play.from + Math.max(0, ac.currentTime - play.when) : S.pos; }
const meterBuf = new Float32Array(2048);
function tick() {
  if (!play) return;
  S.pos = currentPos();
  if (S.loop && S.pos >= S.loop.b && !S.recording) { S.pos = S.loop.a; startPlay(S.pos); return; }
  if (!S.loop && !S.recording && S.pos > projectEnd() + 1) { stopPlay(); render(); return; }
  play.master.an.getFloatTimeDomainData(meterBuf); let pk = 0; for (const v of meterBuf) pk = Math.max(pk, Math.abs(v));
  $('m-meter').style.width = clamp((20 * Math.log10(pk + 1e-9) + 60) / 60 * 100, 0, 100) + '%';
  drawCursor(); requestAnimationFrame(tick);
}
function liveUpdate(t) { const n = play?.nodes.get(t.id); if (n) applyTrack(n, t, ac); if (play) for (const x of S.tracks) { const m = play.nodes.get(x.id); if (m) applyTrack(m, x, ac); } }

// ---------- grabación ----------
async function recorderNode(ctx) {
  if (!ctx.__rec) { await ctx.audioWorklet.addModule(new URL('./studio-recorder.js?v=web-studio-2', import.meta.url)); ctx.__rec = true; }
  return new AudioWorkletNode(ctx, 'guitair-studio-recorder', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
}
async function startRecord() {
  const armed = S.tracks.filter(t => t.armed);
  if (!armed.length) { status('Arma una pista con ● para grabar en ella (o crea una con «+ Pista»).'); return; }
  await ac.resume();
  const takes = [];
  for (const t of armed) {
    const chunks = { l: [], r: [], n: 0 }; let stopFn;
    if (t.source === 'pedal') {
      if (!opener) { status('Para grabar la pedalera, abre el estudio desde la pedalera con el audio iniciado.'); return; }
      stopFn = await opener.guitairStudioTap((l, r) => { chunks.l.push(l); chunks.r.push(r); chunks.n += l.length; });
      if (!stopFn) { status('Inicia el audio en la pedalera para grabar su sonido.'); return; }
    } else {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: t.device ? { exact: t.device } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } });
      const src = ac.createMediaStreamSource(stream), node = await recorderNode(ac);
      const split = ac.createChannelSplitter(2), merge = ac.createChannelMerger(2);
      src.connect(split);
      if (t.inChannel === 'stereo') src.connect(node, 0, 0);
      else { const k = t.inChannel === 'mono1' ? 1 : 0; split.connect(merge, k, 0); split.connect(merge, k, 1); merge.connect(node, 0, 0); }
      node.port.onmessage = e => { if (e.data.l) { chunks.l.push(e.data.l); chunks.r.push(e.data.r); chunks.n += e.data.l.length; } };
      node.port.postMessage('start');
      stopFn = () => { node.port.postMessage('stop'); src.disconnect(); stream.getTracks().forEach(x => x.stop()); };
    }
    takes.push({ t, chunks, stopFn });
  }
  const start = S.pos;
  S.recording = { takes, start, rate: openerRate || ac.sampleRate };
  $('t-rec').classList.add('on'); status('● Grabando en ' + armed.map(t => t.name).join(', '));
  await startPlay(start);
}
function stopRecord() {
  const r = S.recording; if (!r) return;
  S.recording = null; $('t-rec').classList.remove('on');
  for (const k of r.takes) k.stopFn();
  stopPlay();
  setTimeout(() => {
    commit();
    const lat = (S.latencyMs ?? Math.round(((ac.outputLatency || 0) + (ac.baseLatency || 0)) * 1000)) / 1000;
    for (const { t, chunks } of r.takes) {
      if (!chunks.n) continue;
      const buf = ac.createBuffer(2, chunks.n, r.rate); const L = buf.getChannelData(0), R = buf.getChannelData(1); let o = 0;
      chunks.l.forEach((c, i) => { L.set(c, o); R.set(chunks.r[i], o); o += c.length; });
      const trimmed = Math.min(lat, buf.duration * .5);
      t.clips.push(clipOf(buf, r.start, { offset: trimmed, dur: buf.duration - trimmed }));
    }
    status('Grabación agregada. Compensación de latencia: ' + Math.round(lat * 1000) + ' ms.'); render();
  }, 150);
}

// ---------- dibujo ----------
function peaks(buf) {
  let p = peaksCache.get(buf); if (p) return p;
  const per = Math.max(1, Math.floor(buf.sampleRate / 400)), n = Math.ceil(buf.length / per), mn = new Float32Array(n), mx = new Float32Array(n);
  const chs = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  for (let i = 0; i < n; i++) { let a = 1, b = -1; const s = i * per, e = Math.min(buf.length, s + per); for (const d of chs) for (let j = s; j < e; j++) { const v = d[j]; if (v < a) a = v; if (v > b) b = v; } mn[i] = a; mx[i] = b; }
  p = { mn, mx, rate: buf.sampleRate / per }; peaksCache.set(buf, p); return p;
}
function width() { return Math.max(($('lanes').clientWidth || 800) - HEAD, (Math.max(projectEnd(), S.pos) + 30) * S.pps); }
function drawRuler() {
  const c = $('ruler'), w = width(); c.width = w; c.style.width = w + 'px'; const g = c.getContext('2d');
  g.fillStyle = '#0c141a'; g.fillRect(0, 0, w, 28);
  if (S.loop) { g.fillStyle = '#1d4c5c'; g.fillRect(S.loop.a * S.pps, 0, (S.loop.b - S.loop.a) * S.pps, 28); }
  const step = S.pps > 120 ? 1 : S.pps > 40 ? 5 : S.pps > 15 ? 10 : 30;
  g.fillStyle = '#7f9aa6'; g.font = '11px system-ui';
  for (let s = 0; s * S.pps < w; s += step) { const x = s * S.pps; g.fillRect(x, 18, 1, 10); g.fillText(tfmt(s).slice(0, 5), x + 3, 14); }
  for (const m of S.markers) { const x = m.t * S.pps; g.fillStyle = m.kind === 'canción' ? '#ffd34d' : '#ff7ab6'; g.fillRect(x, 0, 2, 28); g.fillText(m.label.slice(0, 26), x + 4, 26); }
}
function drawLane(t, cv) {
  const w = width(), h = 95; cv.width = w; cv.height = h; cv.style.width = w + 'px'; const g = cv.getContext('2d');
  g.fillStyle = S.sel.track === t ? '#0d1b22' : '#081015'; g.fillRect(0, 0, w, h);
  if (S.loop) { g.fillStyle = '#0f2a33'; g.fillRect(S.loop.a * S.pps, 0, (S.loop.b - S.loop.a) * S.pps, h); }
  for (const c of t.clips) {
    const x = c.start * S.pps, cw = Math.max(2, c.dur * S.pps), sel = S.sel.clip === c;
    g.fillStyle = sel ? '#1c5a6e' : '#163845'; g.fillRect(x, 4, cw, h - 8);
    g.strokeStyle = sel ? '#7ff0ff' : '#2e6f84'; g.strokeRect(x + .5, 4.5, cw - 1, h - 9);
    const p = peaks(c.buf), gain = dbToGain(c.gain), mid = h / 2, amp = (h - 14) / 2;
    g.fillStyle = audible(t) ? '#9ff2ff' : '#4d6a74';
    for (let px = 0; px < cw; px++) {
      const t0 = c.offset + px / S.pps, t1 = c.offset + (px + 1) / S.pps; let i0 = Math.floor(t0 * p.rate), i1 = Math.max(i0 + 1, Math.floor(t1 * p.rate)); let a = 0, b = 0;
      for (let i = i0; i < i1 && i < p.mn.length; i++) { if (p.mn[i] < a) a = p.mn[i]; if (p.mx[i] > b) b = p.mx[i]; }
      let f = 1; const tt = px / S.pps; if (c.fin && tt < c.fin) f = tt / c.fin; if (c.fout && tt > c.dur - c.fout) f = Math.max(0, (c.dur - tt) / c.fout);
      g.fillRect(x + px, mid - b * amp * gain * f, 1, Math.max(1, (b - a) * amp * gain * f));
    }
    g.fillStyle = '#e6eef2'; g.font = '11px system-ui'; g.fillText((c.gain ? (c.gain > 0 ? '+' : '') + c.gain.toFixed(1) + ' dB ' : '') + (c.fin ? '◢' : '') + (c.fout ? '◣' : ''), x + 4, 16);
  }
}
function drawCursor() {
  $('t-time').textContent = tfmt(S.pos);
  let cur = document.getElementById('cursor');
  if (!cur) { cur = document.createElement('div'); cur.id = 'cursor'; cur.style.cssText = 'position:absolute;top:0;bottom:0;width:2px;background:#ff4b5c;z-index:4;pointer-events:none'; $('lanes').parentElement.append(cur); }
  cur.style.left = (HEAD + S.pos * S.pps) + 'px'; cur.style.height = Math.max($('lanes').scrollHeight + 30, 200) + 'px';
}
function render() {
  $('empty').hidden = S.tracks.length > 0;
  drawRuler();
  const lanes = $('lanes'); lanes.replaceChildren();
  for (const t of S.tracks) {
    const lane = document.createElement('div'); lane.className = 'lane' + (S.sel.track === t ? ' sel' : '');
    lane.innerHTML = `<div class="thead"><input type="text" value="${esc(t.name)}" aria-label="Nombre de pista">
      <div class="row"><button data-k="mute" class="${t.mute ? 'on' : ''}" title="Silencio">M</button><button data-k="solo" class="${t.solo ? 'on' : ''}" title="Solo">S</button><button data-k="armed" class="${t.armed ? 'on' : ''}" title="Armar para grabar" style="${t.armed ? 'background:#ff3b4e;border-color:#ff3b4e;color:#fff' : ''}">●</button><button data-k="del" title="Borrar pista">✕</button></div>
      <div class="row"><input type="range" min="-36" max="6" step="0.5" value="${t.vol}" title="Volumen"><small style="min-width:44px;text-align:right">${t.vol} dB</small></div>
      <div class="row"><input type="range" min="-1" max="1" step="0.05" value="${t.pan}" title="Paneo"><small style="min-width:44px;text-align:right">${t.pan === 0 ? 'C' : (t.pan < 0 ? 'I ' : 'D ') + Math.round(Math.abs(t.pan) * 100)}</small></div></div>`;
    const cv = document.createElement('canvas'); lane.append(cv); lanes.append(lane);
    const [name, vol, pan] = lane.querySelectorAll('input');
    name.onchange = () => { t.name = name.value; renderInspector(); };
    vol.oninput = () => { t.vol = +vol.value; vol.nextElementSibling.textContent = t.vol + ' dB'; liveUpdate(t); };
    pan.oninput = () => { t.pan = +pan.value; liveUpdate(t); pan.nextElementSibling.textContent = t.pan === 0 ? 'C' : (t.pan < 0 ? 'I ' : 'D ') + Math.round(Math.abs(t.pan) * 100); };
    lane.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'del') { if (t.clips.length && !confirm('¿Borrar la pista «' + t.name + '»?')) return; commit(); S.tracks = S.tracks.filter(x => x !== t); fixSel(); restartIfPlaying(); render(); renderInspector(); return; }
      t[k] = !t[k]; if (k === 'armed') { S.sel.track = t; } liveUpdate(t); render(); renderInspector();
    });
    lane.querySelector('.thead').onmousedown = e => { if (e.target.tagName === 'DIV' || e.target.classList.contains('thead')) { S.sel.track = t; S.sel.clip = null; render(); renderInspector(); } };
    drawLane(t, cv); attachLane(t, cv);
  }
  drawCursor();
}
function attachLane(t, cv) {
  cv.onmousedown = e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, time = x / S.pps;
    const c = t.clips.slice().reverse().find(c => time >= c.start && time <= c.start + c.dur);
    S.sel.track = t; S.sel.clip = c || null; renderInspector();
    if (!c) { S.pos = Math.max(0, time); if (S.playing) startPlay(S.pos); render(); return; }
    const edgeL = Math.abs(x - c.start * S.pps) < 7, edgeR = Math.abs(x - (c.start + c.dur) * S.pps) < 7;
    const mode = edgeL ? 'l' : edgeR ? 'r' : 'm', o = { start: c.start, offset: c.offset, dur: c.dur }, x0 = e.clientX; let changed = false;
    const move = ev => {
      const d = (ev.clientX - x0) / S.pps; if (!changed && Math.abs(ev.clientX - x0) > 2) { commit(); changed = true; } if (!changed) return;
      if (mode === 'm') c.start = Math.max(0, o.start + d);
      else if (mode === 'l') { const dd = clamp(d, -o.offset, o.dur - .05); c.start = o.start + dd; c.offset = o.offset + dd; c.dur = o.dur - dd; }
      else c.dur = clamp(o.dur + d, .05, c.buf.duration - c.offset);
      drawLane(t, cv);
    };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); if (changed) { restartIfPlaying(); render(); } else render(); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  cv.onmousemove = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, time = x / S.pps; const c = t.clips.find(c => time >= c.start && time <= c.start + c.dur); cv.style.cursor = c ? (Math.abs(x - c.start * S.pps) < 7 || Math.abs(x - (c.start + c.dur) * S.pps) < 7 ? 'ew-resize' : 'grab') : 'text'; };
}

// ---------- inspector de efectos y entrada ----------
function slider(label, v, min, max, step, unit, set) {
  const l = document.createElement('label'); l.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}${unit}</output>`;
  const i = l.querySelector('input'), o = l.querySelector('output'); i.oninput = () => { o.textContent = (+i.value) + unit; set(+i.value); }; return l;
}
async function renderInspector() {
  const box = $('inspector'), t = S.sel.track;
  if (!t) { box.innerHTML = '<h2>EFECTOS DE LA PISTA</h2><p class="hint">Selecciona una pista.</p>'; return; }
  box.innerHTML = `<h2>PISTA · ${esc(t.name)}</h2>`;
  const sec = (title, key, build) => {
    const d = document.createElement('div'); d.className = 'fx';
    const on = key ? t.fx[key].on : null;
    d.innerHTML = `<header><span>${title}</span>${key ? `<button class="${on ? 'on' : ''}">${on ? 'ACTIVO' : 'APAGADO'}</button>` : ''}</header>`;
    if (key) d.querySelector('button').onclick = () => { t.fx[key].on = !t.fx[key].on; liveUpdate(t); renderInspector(); };
    build(d); box.append(d);
  };
  sec('Entrada para grabar', null, async d => {
    const s = document.createElement('label'); s.innerHTML = '<span>Fuente</span><select style="grid-column:2/4"><option value="mic">Micrófono / interfaz</option><option value="pedal">Pedalera GuitAIr (sonido procesado)</option></select>';
    const sel = s.querySelector('select'); sel.value = t.source; sel.onchange = () => { t.source = sel.value; renderInspector(); }; d.append(s);
    if (t.source === 'mic') {
      const dv = document.createElement('label'); dv.innerHTML = '<span>Dispositivo</span><select style="grid-column:2/4"><option value="">Predeterminado</option></select>'; d.append(dv);
      try { const list = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput'); for (const x of list) { const o = document.createElement('option'); o.value = x.deviceId; o.textContent = x.label || 'Entrada ' + (list.indexOf(x) + 1); dv.querySelector('select').append(o); } } catch { }
      dv.querySelector('select').value = t.device; dv.querySelector('select').onchange = e => t.device = e.target.value;
      const ch = document.createElement('label'); ch.innerHTML = '<span>Canal</span><select style="grid-column:2/4"><option value="mono0">Entrada 1 (mono)</option><option value="mono1">Entrada 2 (mono)</option><option value="stereo">1–2 estéreo</option></select>'; d.append(ch);
      ch.querySelector('select').value = t.inChannel; ch.querySelector('select').onchange = e => t.inChannel = e.target.value;
    } else if (!opener) d.insertAdjacentHTML('beforeend', '<p class="hint">Abre este estudio desde la pedalera (botón ABRIR ESTUDIO) con el audio iniciado.</p>');
    const lat = Math.round(((ac.outputLatency || 0) + (ac.baseLatency || 0)) * 1000);
    d.append(slider('Compensar', S.latencyMs ?? lat, 0, 300, 1, ' ms', v => S.latencyMs = v));
    d.insertAdjacentHTML('beforeend', '<p class="hint">Usa auriculares al grabar para que lo que suena no entre de nuevo por el micrófono.</p>');
  });
  sec('Ecualizador', 'eq', d => { d.append(slider('Graves', t.fx.eq.low, -15, 15, .5, ' dB', v => { t.fx.eq.low = v; liveUpdate(t); }), slider('Medios', t.fx.eq.mid, -15, 15, .5, ' dB', v => { t.fx.eq.mid = v; liveUpdate(t); }), slider('Frec. medios', t.fx.eq.midf, 200, 5000, 10, ' Hz', v => { t.fx.eq.midf = v; liveUpdate(t); }), slider('Agudos', t.fx.eq.high, -15, 15, .5, ' dB', v => { t.fx.eq.high = v; liveUpdate(t); })); });
  sec('Compresor', 'comp', d => { d.append(slider('Umbral', t.fx.comp.thr, -50, 0, 1, ' dB', v => { t.fx.comp.thr = v; liveUpdate(t); }), slider('Relación', t.fx.comp.ratio, 1, 20, .5, ':1', v => { t.fx.comp.ratio = v; liveUpdate(t); })); });
  sec('Reverb', 'rev', d => { d.append(slider('Mezcla', t.fx.rev.mix, 0, 1, .01, '', v => { t.fx.rev.mix = v; liveUpdate(t); }), slider('Tamaño', t.fx.rev.size, .4, 6, .1, ' s', v => { t.fx.rev.size = v; liveUpdate(t); })); });
  sec('Delay', 'dly', d => { d.append(slider('Mezcla', t.fx.dly.mix, 0, 1, .01, '', v => { t.fx.dly.mix = v; liveUpdate(t); }), slider('Tiempo', t.fx.dly.time, .05, 1.5, .01, ' s', v => { t.fx.dly.time = v; liveUpdate(t); }), slider('Repeticiones', t.fx.dly.fb, 0, .9, .01, '', v => { t.fx.dly.fb = v; liveUpdate(t); })); });
  const c = S.sel.clip;
  if (c) sec('Clip seleccionado', null, d => { d.append(slider('Ganancia', c.gain, -24, 24, .5, ' dB', v => { c.gain = v; render(); }), slider('Fundido ent.', c.fin, 0, Math.min(10, c.dur), .05, ' s', v => { c.fin = v; render(); }), slider('Fundido sal.', c.fout, 0, Math.min(10, c.dur), .05, ' s', v => { c.fout = v; render(); })); });
}

// ---------- edición ----------
function targetClip() { const t = S.sel.track; if (!t) return null; return S.sel.clip || t.clips.find(c => S.pos > c.start && S.pos < c.start + c.dur) || null; }
function split() { const t = S.sel.track, c = targetClip(); if (!c || S.pos <= c.start || S.pos >= c.start + c.dur) { status('Pon el cursor rojo dentro de un clip de la pista seleccionada.'); return; } commit(); const cut = S.pos - c.start; const b = { ...c, id: uid(), start: S.pos, offset: c.offset + cut, dur: c.dur - cut, fin: 0 }; c.dur = cut; c.fout = 0; t.clips.push(b); S.sel.clip = b; restartIfPlaying(); render(); }
function del() { const t = S.sel.track, c = S.sel.clip; if (!c) return; commit(); t.clips = t.clips.filter(x => x !== c); S.sel.clip = null; restartIfPlaying(); render(); renderInspector(); }
function dup() { const t = S.sel.track, c = S.sel.clip; if (!c) return; commit(); const b = { ...c, id: uid(), start: c.start + c.dur }; t.clips.push(b); S.sel.clip = b; render(); }
function fade(k) { const c = S.sel.clip; if (!c) return; commit(); c[k] = c[k] ? 0 : Math.min(1, c.dur / 3); restartIfPlaying(); render(); renderInspector(); }
function normalize() { const c = S.sel.clip; if (!c) return; let pk = 0; const s0 = Math.floor(c.offset * c.buf.sampleRate), s1 = Math.floor((c.offset + c.dur) * c.buf.sampleRate); for (let ch = 0; ch < c.buf.numberOfChannels; ch++) { const d = c.buf.getChannelData(ch); for (let i = s0; i < s1; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; } } if (!pk) return; commit(); c.gain = Math.round((-0.3 - 20 * Math.log10(pk)) * 10) / 10; restartIfPlaying(); render(); renderInspector(); }

// ---------- exportación ----------
function wav(buf) {
  const n = buf.length, ch = buf.numberOfChannels, bytes = n * ch * 3, ab = new ArrayBuffer(44 + bytes), v = new DataView(ab), rate = buf.sampleRate;
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 3, true); v.setUint16(32, ch * 3, true); v.setUint16(34, 24, true); str(36, 'data'); v.setUint32(40, bytes, true);
  const d = Array.from({ length: ch }, (_, i) => buf.getChannelData(i)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { let s = clamp(d[c][i], -1, 1); s = Math.round(s < 0 ? s * 8388608 : s * 8388607); v.setUint8(o, s & 255); v.setUint8(o + 1, (s >> 8) & 255); v.setUint8(o + 2, (s >> 16) & 255); o += 3; }
  return new Blob([ab], { type: 'audio/wav' });
}
async function exportMix() {
  const end = projectEnd(); if (!end) { status('No hay audio para exportar.'); return; }
  const tail = S.tracks.some(t => t.fx.rev.on || t.fx.dly.on) ? 3 : .2, rate = ac.sampleRate;
  status('Exportando mezcla…');
  const off = new OfflineAudioContext(2, Math.ceil((end + tail) * rate), rate);
  const master = buildMaster(off, off.destination), nodes = new Map(S.tracks.map(t => [t.id, buildTrack(off, t, master.bus)]));
  schedule(off, nodes, 0, 0);
  const out = await off.startRendering();
  const a = document.createElement('a'); a.href = URL.createObjectURL(wav(out)); a.download = 'GuitAIr Studio - Mezcla.wav'; document.body.append(a); a.click(); a.remove();
  status('Mezcla exportada (' + tfmt(out.duration) + ', WAV 24 bit).');
}

// ---------- tomas e importación ----------
async function loadTakes() {
  const box = $('takes'); let list = [];
  try { list = await listTakes(); } catch { }
  if (!list.length) { box.innerHTML = '<p class="hint">Aún no hay tomas. Graba en la pedalera (pestaña ● ESTUDIO).</p>'; return list; }
  box.replaceChildren(...list.map(t => { const b = document.createElement('button'); b.className = 'take'; b.innerHTML = `<b>${esc(t.name)}</b><small>${new Date(t.created).toLocaleString('es')} · ${tfmt(t.seconds).slice(0, 5)}</small>`; b.onclick = () => addTake(t); return b; }));
  return list;
}
async function addTake(t) {
  status('Cargando toma…'); commit();
  const start = S.tracks.length ? projectEnd() > 0 ? 0 : 0 : 0;
  for (const tr of t.tracks) {
    const chs = await loadAudio(tr.key); if (!chs) continue;
    const buf = ac.createBuffer(chs.length, chs[0].length, t.rate); chs.forEach((d, i) => buf.copyToChannel(d, i));
    S.tracks.push(newTrack(tr.name + ' · ' + t.name, { clips: [clipOf(buf, start)] }));
  }
  S.markers = (t.marks || []).map(m => ({ ...m }));
  S.sel.track = S.tracks[S.tracks.length - 1]; render(); renderInspector(); status('Toma agregada: ' + t.name);
}
async function importFiles(files) {
  commit();
  for (const f of files) { try { const buf = await ac.decodeAudioData(await f.arrayBuffer()); S.tracks.push(newTrack(f.name.replace(/\.[^.]+$/, ''), { clips: [clipOf(buf, S.pos)] })); } catch (e) { status('No se pudo leer ' + f.name); } }
  render(); status('Audio importado.');
}

// ---------- controles ----------
function addRecButtons() {
  const rec = document.createElement('button'); rec.id = 't-rec'; rec.title = 'Grabar en las pistas armadas · R'; rec.textContent = '● REC'; rec.style.cssText = 'color:#ff5d6c;font-weight:800';
  $('t-stop').after(rec); rec.onclick = () => S.recording ? stopRecord() : startRecord().catch(e => status('No se pudo grabar: ' + e.message));
  const add = document.createElement('button'); add.textContent = '+ Pista'; add.title = 'Nueva pista para grabar o pegar audio';
  $('e-undo').before(add); add.onclick = () => { commit(); const t = newTrack('Pista ' + (S.tracks.length + 1), { armed: true }); S.tracks.forEach(x => x.armed = false); S.tracks.push(t); S.sel.track = t; S.sel.clip = null; render(); renderInspector(); };
}
addRecButtons();
$('t-play').onclick = () => S.playing ? (S.recording ? stopRecord() : (S.pos = currentPos(), stopPlay(), render())) : startPlay(S.pos);
$('t-stop').onclick = () => { if (S.recording) return stopRecord(); stopPlay(); S.pos = S.loop ? S.loop.a : 0; render(); };
$('t-home').onclick = () => { S.pos = 0; if (S.playing) startPlay(0); render(); };
$('t-loop').onclick = () => { if (S.loop) { S.loop = null; $('t-loop').classList.remove('on'); render(); return; } const c = S.sel.clip; S.loop = c ? { a: c.start, b: c.start + c.dur } : { a: S.pos, b: S.pos + 8 }; $('t-loop').classList.add('on'); status('Repetición: ' + tfmt(S.loop.a) + ' → ' + tfmt(S.loop.b) + ' (arrastra en la regla para cambiarla)'); render(); };
$('e-split').onclick = split; $('e-del').onclick = del; $('e-dup').onclick = dup; $('e-fin').onclick = () => fade('fin'); $('e-fout').onclick = () => fade('fout'); $('e-norm').onclick = normalize; $('e-undo').onclick = undo; $('e-redo').onclick = redo;
$('z-in').onclick = () => { S.pps = Math.min(800, S.pps * 1.5); render(); }; $('z-out').onclick = () => { S.pps = Math.max(2, S.pps / 1.5); render(); };
$('import').onchange = e => importFiles([...e.target.files]);
$('export').onclick = () => exportMix().catch(e => status('Error al exportar: ' + e.message));
$('m-vol').oninput = () => { $('m-vol-o').textContent = $('m-vol').value + ' dB'; if (play) applyMaster(play.master, ac); };
$('m-lim').onchange = () => { if (play) applyMaster(play.master, ac); };
$('ruler').onmousedown = e => {
  const r = $('ruler').getBoundingClientRect(), t0 = (e.clientX - r.left) / S.pps;
  if (!e.shiftKey) { S.pos = Math.max(0, t0); if (S.playing) startPlay(S.pos); render(); }
  const move = ev => { const t1 = (ev.clientX - r.left) / S.pps; if (Math.abs(t1 - t0) * S.pps > 4) { S.loop = { a: Math.max(0, Math.min(t0, t1)), b: Math.max(t0, t1) }; $('t-loop').classList.add('on'); drawRuler(); } };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); render(); };
  window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
};
window.addEventListener('keydown', e => {
  if (e.target.closest('input[type=text],select')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); $('t-play').click(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
  else if (k === 's' && !e.ctrlKey) split(); else if (k === 'delete' || k === 'backspace') del(); else if (k === 'd' && !e.ctrlKey) dup();
  else if (k === 'r') $('t-rec').click(); else if (k === 'l') $('t-loop').click(); else if (k === 'home') $('t-home').click();
});
window.addEventListener('resize', render);
window.addEventListener('beforeunload', e => { if (S.tracks.some(t => t.clips.length)) { e.preventDefault(); e.returnValue = ''; } });
channel && (channel.onmessage = () => loadTakes());

(async () => {
  const list = await loadTakes();
  const want = new URLSearchParams(location.search).get('take');
  const t = list.find(x => x.id === want); if (t) await addTake(t);
  render(); renderInspector();
  status(opener ? 'Conectado a la pedalera · ' + ac.sampleRate / 1000 + ' kHz' : 'Estudio listo · ' + ac.sampleRate / 1000 + ' kHz');
})();
