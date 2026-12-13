// GuitAIr Studio web · graba en el navegador, sin pérdidas: el sonido GuitAIr (WAV estéreo 24 bit) y la guitarra seca (WAV mono 24 bit).
// Marcas de canción y momentos, varias tomas, informe post-show. Nada se sube a internet: todo queda en este equipo.
import { saveTake, listTakes, loadAudio, deleteTake, channel } from './studio-store.js?v=web-studio-3';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clock = s => { s = Math.max(0, Number(s) || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60); return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(x).padStart(2, '0'); };
const db = v => v > 0 ? 20 * Math.log10(v) : -Infinity;
const fmt = v => Number.isFinite(v) ? v.toFixed(1).replace('.', ',') + ' dBFS' : '—';
const safe = s => (s || 'Show').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 60) || 'Show';

function wav(channels, rate) {
  const n = channels[0].length, ch = channels.length, bytes = n * ch * 3, buf = new ArrayBuffer(44 + bytes), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 3, true); v.setUint16(32, ch * 3, true); v.setUint16(34, 24, true); str(36, 'data'); v.setUint32(40, bytes, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    let s = Math.max(-1, Math.min(1, channels[c][i])); s = Math.round(s < 0 ? s * 8388608 : s * 8388607);
    v.setUint8(o, s & 255); v.setUint8(o + 1, (s >> 8) & 255); v.setUint8(o + 2, (s >> 16) & 255); o += 3;
  }
  return new Blob([buf], { type: 'audio/wav' });
}
function join(chunks, n) { const out = new Float32Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out; }
function stats(x) { let p = 0, s = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; s += x[i] * x[i]; } return { peak: db(p), rms: db(Math.sqrt(s / Math.max(1, x.length))) }; }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

export function mountStudio({ store, audio, notify }) {
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = new URL('./studio.css', import.meta.url); document.head.append(link);
  const panel = document.createElement('section'); panel.className = 'panel studio-deck'; panel.id = 'studio-deck';
  panel.innerHTML = `
  <div class="section-title"><h2>ESTUDIO DE GRABACIÓN EN VIVO</h2><span id="studio-state-label" class="studio-pill">PREPARADO</span></div>
  <div class="studio-recorder">
    <button id="studio-rec" class="studio-rec" type="button" aria-pressed="false" title="Grabar show · G"><span class="studio-rec-dot"></span><strong>GRABAR</strong><small>SHOW</small></button>
    <div class="studio-live">
      <label class="studio-name">Nombre del show<input id="studio-name" maxlength="80" placeholder="Ensayo, concierto, idea…"></label>
      <div class="studio-time"><strong id="studio-time">00:00</strong><span id="studio-info">Inicia el audio y pulsa GRABAR</span></div>
      <div class="studio-meters">
        <div><span>GUITARRA (DI seca)</span><div class="studio-meter"><i id="studio-meter-di"></i></div><small id="studio-peak-di">—</small></div>
        <div><span>SONIDO GUITAIR</span><div class="studio-meter"><i id="studio-meter-mix"></i></div><small id="studio-peak-mix">—</small></div>
      </div>
    </div>
  </div>
  <div class="studio-actions">
    <button id="studio-song" class="button studio-big" type="button" title="Nueva canción · N">♪ NUEVA CANCIÓN</button>
    <button id="studio-mark" class="button studio-big" type="button" title="Marcar momento · M">★ MARCAR MOMENTO</button>
  </div>
  <p class="studio-hint">Se graban <b>dos pistas a la vez y sin pérdida</b>: tu guitarra limpia y el sonido de GuitAIr, en WAV de 24 bit. Los cambios de sonido quedan marcados solos. Las tomas se guardan en este navegador aunque cierres la página. Edítalas, mézclalas y ponles efectos en <b>ABRIR ESTUDIO ↗</b>.</p>
  <div class="studio-sessions-head"><h3>TUS GRABACIONES</h3><div><button id="studio-open" class="button primary" type="button">ABRIR ESTUDIO ↗</button></div></div>
  <div id="studio-sessions" class="studio-sessions"><p class="muted">Todavía no hay tomas.</p></div>`;
  document.querySelector('.main-stage')?.append(panel);
  const $ = id => panel.querySelector('#' + id);
  const bar = document.createElement('div'); bar.id = 'studio-recbar'; bar.hidden = true;
  bar.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;display:flex;align-items:center;gap:14px;padding:10px 14px 10px 18px;border-radius:999px;background:#2a0c10;border:2px solid #ff3b4e;box-shadow:0 10px 40px #000a;color:#fff;font:600 16px system-ui';
  bar.innerHTML = '<span style="width:12px;height:12px;border-radius:50%;background:#ff3b4e;box-shadow:0 0 12px #ff3b4e"></span><span>GRABANDO</span><strong id="studio-bar-time" style="font:700 20px ui-monospace,monospace;min-width:5ch">00:00</strong><button type="button" id="studio-bar-mark" style="padding:8px 12px;border-radius:999px;border:1px solid #ff9aa4;background:transparent;color:#fff;font:600 14px system-ui;cursor:pointer">★ MARCAR</button><button type="button" id="studio-bar-stop" style="padding:10px 18px;border-radius:999px;border:0;background:#ff3b4e;color:#fff;font:800 16px system-ui;cursor:pointer">■ DETENER</button>';
  document.body.append(bar);
  const openStudio = id => { const w = window.open(new URL('./studio.html?v=studio-pro-8' + (id ? '&take=' + encodeURIComponent(id) : ''), import.meta.url), 'guitair-studio', 'popup,width=1500,height=920'); if (!w) notify?.('El navegador bloqueó la ventana: permite ventanas emergentes para este sitio.', 'error'); else w.focus(); };

  const quick = document.createElement('button'); quick.type = 'button'; quick.id = 'studio-quick'; quick.className = 'studio-quick'; quick.title = 'Grabar show completo · G';
  quick.innerHTML = '<span class="studio-rec-dot"></span><span id="studio-quick-text">GRABAR</span>';
  (document.querySelector('.engine-options') || document.querySelector('.header-actions'))?.prepend(quick);

  const show = () => {
    window.guitairLiveWorkspace?.setView?.(false);
    document.querySelectorAll('.console-tab').forEach(t => { const on = t.getAttribute('href') === '#studio-deck'; t.classList.toggle('selected', on); });
    document.querySelectorAll('.workspace-selected').forEach(p => p.classList.remove('workspace-selected'));
    document.body.classList.add('section-focus'); panel.classList.add('workspace-selected'); panel.scrollIntoView({ block: 'start' });
  };
  const tabs = document.querySelector('.console-tabs');
  if (tabs) { const a = document.createElement('a'); a.className = 'console-tab'; a.href = '#studio-deck'; a.textContent = '● ESTUDIO'; a.addEventListener('click', e => { e.preventDefault(); show(); }); tabs.append(a); }
  const menu = document.querySelector('#workspace-menu .workspace-menu-list');
  if (menu) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'ESTUDIO DE GRABACIÓN'; b.addEventListener('click', () => { const m = document.getElementById('workspace-menu'); if (m) m.open = false; show(); }); menu.append(b); }
  if (location.hash === '#estudio') setTimeout(show, 300);

  let rec = null;
  const presetName = () => store?.state?.preset?.name || document.querySelector('.preset-title, h1')?.textContent?.trim() || 'Sonido';

  async function start() {
    const ctx = audio?.context, out = audio?.ampOutput || audio?.node;
    if (!ctx || !audio.running || !out) { notify?.('Primero pulsa «Iniciar audio».', 'error'); return; }
    if (audio.__studioModule !== ctx) { await ctx.audioWorklet.addModule(new URL('./studio-recorder.js?v=web-studio-3', import.meta.url)); audio.__studioModule = ctx; }
    const node = new AudioWorkletNode(ctx, 'guitair-studio-recorder', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
    out.connect(node, 0, 0);
    if (audio.source) audio.source.connect(node, 0, 1);
    const r = { node, ctx, l: [], r: [], d: [], n: 0, peakMix: 0, peakDi: 0, marks: [], songs: 1, started: new Date(), name: $('studio-name').value.trim() || 'Show ' + new Date().toLocaleString('es') };
    r.marks.push({ t: 0, kind: 'canción', label: 'Canción 1 · ' + presetName() });
    node.port.onmessage = e => {
      if (e.data.done) return finish(r);
      const { l, r: rr, d } = e.data; r.l.push(l); r.r.push(rr); r.d.push(d); r.n += l.length;
      for (let i = 0; i < l.length; i += 8) { const a = Math.max(Math.abs(l[i]), Math.abs(rr[i])); if (a > r.peakMix) r.peakMix = a; const b = Math.abs(d[i]); if (b > r.peakDi) r.peakDi = b; }
      r.liveMix = Math.max(r.liveMix * .9 || 0, Math.abs(l[0])); r.liveDi = Math.max(r.liveDi * .9 || 0, Math.abs(d[0]));
    };
    node.port.postMessage('start');
    rec = r; r.lastPreset = presetName(); ui();
    r.timer = setInterval(() => {
      const t = r.n / ctx.sampleRate; $('studio-time').textContent = clock(t); bar.querySelector('#studio-bar-time').textContent = clock(t); $('studio-info').textContent = `● Grabando · ${r.marks.filter(m => m.kind === 'canción').length} canción(es) · ${r.marks.length} marca(s)`;
      $('studio-meter-mix').style.width = Math.max(0, Math.min(100, (db(r.peakMix) + 60) / 60 * 100)) + '%'; $('studio-meter-di').style.width = Math.max(0, Math.min(100, (db(r.peakDi) + 60) / 60 * 100)) + '%';
      $('studio-peak-mix').textContent = fmt(db(r.peakMix)); $('studio-peak-di').textContent = fmt(db(r.peakDi));
      const p = presetName(); if (p !== r.lastPreset) { r.marks.push({ t, kind: 'sonido', label: 'Cambio de sonido · ' + p }); r.lastPreset = p; }
      if (t > 3600) { notify?.('Se alcanzó 1 hora: la toma se cierra para proteger la memoria.', 'info'); stop(); }
    }, 250);
    notify?.('Grabando show. Pulsa de nuevo para detener.', 'info');
  }
  function stop() { if (!rec) return; clearInterval(rec.timer); rec.node.port.postMessage('stop'); }
  async function finish(r) {
    try { r.node.disconnect(); } catch { }
    const rate = r.ctx.sampleRate, L = join(r.l, r.n), R = join(r.r, r.n), D = join(r.d, r.n);
    const ms = stats(L), ds = stats(D);
    rec = null; ui();
    try {
      await saveTake({ name: r.name, created: r.started.getTime(), seconds: r.n / rate, rate, marks: r.marks, mixStats: ms, diStats: ds, clipped: db(r.peakMix) > -0.1, edition: document.documentElement.dataset.edition || '' },
        [{ name: 'Sonido GuitAIr', channels: [L, R] }, { name: 'Guitarra seca (DI)', channels: [D] }]);
      notify?.(`Toma guardada (${clock(r.n / rate)}). Ábrela en el estudio para editarla.`, 'info');
    } catch (e) { notify?.('No se pudo guardar en el navegador: ' + e.message + '. Se descarga el WAV.', 'error'); download(wav([L, R], rate), safe(r.name) + ' - GuitAIr.wav'); }
    list();
  }
  function report(t) {
    const rows = t.marks.map(m => `<tr><td>${clock(m.t)}</td><td>${esc(m.kind)}</td><td>${esc(m.label)}</td></tr>`).join('');
    const html = `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>Informe · ${esc(t.name)}</title><style>body{font:15px system-ui;margin:2rem;max-width:760px}td,th{border-bottom:1px solid #ddd;padding:.3rem .6rem;text-align:left}</style>
<h1>Informe del show · ${esc(t.name)}</h1><p>${t.started.toLocaleString('es')} · duración ${clock(t.seconds)} · ${t.rate / 1000} kHz · WAV 24 bit</p>
<h2>Niveles</h2><table><tr><th></th><th>Pico</th><th>Promedio (RMS)</th></tr><tr><td>Sonido GuitAIr</td><td>${fmt(t.mixStats.peak)}</td><td>${fmt(t.mixStats.rms)}</td></tr><tr><td>Guitarra seca</td><td>${fmt(t.diStats.peak)}</td><td>${fmt(t.diStats.rms)}</td></tr></table>
<p>${t.clipped ? '⚠ La salida llegó a 0 dBFS: baja el volumen de salida para la próxima toma.' : 'Sin saturación digital en la salida.'}</p>
<h2>Marcas</h2><table><tr><th>Tiempo</th><th>Tipo</th><th>Detalle</th></tr>${rows}</table>
<p>Archivos: «${esc(safe(t.name))} - GuitAIr.wav» (estéreo) y «${esc(safe(t.name))} - Guitarra DI.wav» (mono, para re-amplificar).</p></html>`;
    return new Blob([html], { type: 'text/html' });
  }
  let takes = [];
  async function list() {
    const box = $('studio-sessions');
    try { takes = await listTakes(); } catch { takes = []; }
    if (!takes.length) { box.innerHTML = '<p class="muted">Todavía no hay tomas.</p>'; ui(); return; }
    box.replaceChildren(...takes.map(t => {
      const row = document.createElement('div'); row.className = 'studio-session';
      row.innerHTML = `<div><strong>${esc(t.name)}</strong> <small>${new Date(t.created).toLocaleString('es')} · ${clock(t.seconds)} · ${t.marks?.length || 0} marca(s) · pico ${fmt(t.mixStats?.peak)}${t.clipped ? ' · ⚠ saturó' : ''}</small></div>
      <div class="studio-session-actions"><button class="button primary" data-a="edit" type="button">EDITAR EN ESTUDIO ↗</button><button class="button" data-a="mix" type="button">⬇ GUITAIR (WAV)</button><button class="button subtle" data-a="di" type="button">⬇ GUITARRA SECA</button><button class="button subtle" data-a="rep" type="button">INFORME</button><button class="button subtle" data-a="del" type="button">BORRAR</button></div>`;
      const get = async i => loadAudio(t.tracks[i].key);
      row.querySelector('[data-a=edit]').onclick = () => openStudio(t.id);
      row.querySelector('[data-a=mix]').onclick = async () => download(wav(await get(0), t.rate), safe(t.name) + ' - GuitAIr.wav');
      row.querySelector('[data-a=di]').onclick = async () => download(wav(await get(1), t.rate), safe(t.name) + ' - Guitarra DI.wav');
      row.querySelector('[data-a=rep]').onclick = () => download(report({ ...t, started: new Date(t.created) }), safe(t.name) + ' - Informe.html');
      row.querySelector('[data-a=del]').onclick = async () => { if (confirm('¿Borrar la toma «' + t.name + '»? No se puede deshacer.')) { await deleteTake(t); list(); } };
      return row;
    }));
    ui();
  }
  function ui() {
    const on = !!rec;
    $('studio-rec').setAttribute('aria-pressed', String(on)); $('studio-rec').querySelector('strong').textContent = on ? 'DETENER' : 'GRABAR';
    $('studio-state-label').textContent = on ? '● GRABANDO' : 'PREPARADO'; $('studio-state-label').classList.toggle('rec', on);
    quick.classList.toggle('rec', on); quick.querySelector('#studio-quick-text').textContent = on ? 'DETENER' : 'GRABAR';
    bar.hidden = !on;
    if (!on) $('studio-info').textContent = takes.length ? `${takes.length} toma(s) lista(s) para descargar` : 'Inicia el audio y pulsa GRABAR';
  }
  window.guitairStudioRate = () => audio?.context?.sampleRate || null;
  window.guitairStudioTap = async cb => {
    const ctx = audio?.context, out = audio?.ampOutput || audio?.node;
    if (!ctx || !audio.running || !out) return null;
    if (audio.__studioModule !== ctx) { await ctx.audioWorklet.addModule(new URL('./studio-recorder.js?v=web-studio-3', import.meta.url)); audio.__studioModule = ctx; }
    const node = new AudioWorkletNode(ctx, 'guitair-studio-recorder', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
    out.connect(node, 0, 0);
    let finish;
    node.port.onmessage = e => {
      if (e.data.done) finish?.(true);
      if (e.data.l) cb(e.data.l, e.data.r);
    };
    node.port.postMessage('start');
    return () => new Promise(resolve => {
      const timer = setTimeout(() => finish(false), 2000);
      finish = ok => {
        clearTimeout(timer);
        node.port.onmessage = null;
        node.port.close();
        try { out.disconnect(node); } catch { }
        resolve(ok);
      };
      try { node.port.postMessage('stop'); } catch { finish(false); }
    });
  };
  let starting = false;
  const toggle = () => { if (rec) return stop(); if (starting) return; starting = true; start().catch(e => notify?.('No se pudo grabar: ' + e.message, 'error')).finally(() => starting = false); };
  $('studio-rec').onclick = toggle; quick.onclick = toggle;
  const mark = kind => { if (!rec) { notify?.('Primero pulsa GRABAR.', 'error'); return; } const t = rec.n / rec.ctx.sampleRate; if (kind === 'canción') { rec.songs++; rec.marks.push({ t, kind, label: 'Canción ' + rec.songs + ' · ' + presetName() }); } else rec.marks.push({ t, kind: 'momento', label: 'Momento marcado' }); notify?.(kind === 'canción' ? 'Nueva canción marcada' : 'Momento marcado', 'info'); };
  bar.querySelector('#studio-bar-stop').onclick = stop; bar.querySelector('#studio-bar-mark').onclick = () => mark('momento');
  $('studio-open').onclick = () => openStudio();
  channel && (channel.onmessage = () => list());
  list();
  $('studio-song').onclick = () => mark('canción'); $('studio-mark').onclick = () => mark('momento');
  window.addEventListener('keydown', e => { if (e.target.closest?.('input,textarea,select')) return; const k = e.key.toLowerCase(); if (k === 'g' && !e.ctrlKey && !e.metaKey) toggle(); else if (k === 'n' && rec) mark('canción'); else if (k === 'm' && rec) mark('momento'); });
  window.addEventListener('beforeunload', e => { if (rec) { e.preventDefault(); e.returnValue = ''; } });
  return { show, list };
}
