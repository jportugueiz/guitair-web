// GuitAIr Studio · Informe de práctica (fase 1).
// Carga una partitura de referencia (Guitar Pro, MusicXML o MIDI), elige una grabación de la pedalera (escritorio: MIX + DI) y pide al
// escritorio que verifique la DI contra la partitura. Rojo = error con evidencia clara; amarillo = dudoso (no cuenta);
// verde = bien. Desde la tarjeta se practican los compases con más errores al 70 % con el click del estudio.
import { desktopToken } from './studio-vst3.js?v=studio-pro-7';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND_ICON = { 'nota equivocada': '≠', 'nota faltante': '∅', 'nota sobrante': '+', atrasada: '→', adelantada: '←', dudosa: '?' };
const ENGINE_NAME = { 'guitair-oido': 'GuitAIr oído (incluido, beta)', 'basic-pitch': 'Basic Pitch (opcional, externo)', armonico: 'Armónico sin modelo (indicativo)' };

let S, box, state = { sessions: [], session: null, file: null, data: null, info: null, part: null, report: null, practicing: null, engine: null };

async function rpc(method, args = {}) {
  const t = await desktopToken();
  if (!t) throw new Error('No se pudo conectar con el motor de práctica.');
  const r = await fetch('/desktop/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Guitair-Desktop': t }, body: JSON.stringify({ method, args }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error del estudio'); return j.result;
}
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

export function initPractice(studio) {
  S = studio; box = document.getElementById('b-practice'); if (!box) return;
  document.querySelector('.btabs [data-b="practice"]')?.addEventListener('click', () => { if (!state.loaded) refresh(); });
  renderPanel();
}

async function refresh() {
  state.loaded = true;
  if (!(await desktopToken())) { box.innerHTML = '<p class="hint">El informe requiere una pista de señal directa (DI). Comprueba la conexión con el motor de práctica.</p>'; return; }
  try { state.sessions = ((await rpc('studio_sessions')).sessions || []).filter(s => s.di && !s.unfinished && !s.recording); } catch (e) { S.status(e.message); }
  try { state.engine = await rpc('studio_practice_state'); } catch { }
  if (!state.session && state.sessions.length) state.session = state.sessions[0].id;
  renderPanel();
  loadReports();
}

function renderPanel() {
  const sess = state.sessions.map(s => `<option value="${esc(s.id)}" ${s.id === state.session ? 'selected' : ''}>${esc(s.name)}${s.bpm ? ` · ${Math.round(s.bpm)} BPM${s.metronome ? ' ♩' : ''}` : ''}</option>`).join('');
  const parts = (state.info?.parts || []).map(p => `<option value="${esc(p.id)}" ${p.id === state.part ? 'selected' : ''}>${esc(p.name)} · ${p.count} notas</option>`).join('');
  const eng = state.engine?.engine || 'armonico';
  box.innerHTML = `
  <div class="pr-head">PRÁCTICA CON PARTITURA</div>
  <label class="pr-l">Grabación de la pedalera<select id="pr-sess">${sess || '<option value="">Sin grabaciones con DI</option>'}</select></label>
  <label class="pr-drop">${state.file ? '📄 ' + esc(state.file) : 'Partitura de referencia: <u>Guitar Pro, MusicXML o MIDI</u>'}<input id="pr-file" type="file" accept=".musicxml,.xml,.mxl,.mid,.midi,.gp,.gpx,.gp3,.gp4,.gp5" hidden></label>
  ${state.info ? `<p class="hint">${esc(state.info.title || '')} · ${state.info.measures} compases · ${state.info.bpm} BPM escrito${state.info.tempo_changes ? ` (+${state.info.tempo_changes} cambios)` : ''} · ${state.info.sig.join('/')}${state.info.sections?.length ? ` · secciones: ${esc(state.info.sections.map(x => x.name).join(', '))}` : ''}</p>
  <label class="pr-l">Parte<select id="pr-part">${parts}</select></label>` : ''}
  <details class="pr-adv"><summary>Opciones</summary>
    <label class="pr-l">Compás 1 en la toma (s)<input id="pr-bar1" type="number" step="0.01" min="0" placeholder="automático"></label>
    <label class="pr-l">Tempo de la toma (BPM)<input id="pr-bpm" type="number" step="0.1" min="30" max="300" placeholder="del metrónomo"></label>
    <div class="pr-engine">Motor: <b>${esc(ENGINE_NAME[eng] || eng)}</b>
      ${state.engine?.requested_engine && state.engine.requested_engine !== eng ? '<p role="status">Tu motor guardado no está disponible. Este análisis usará el motor armónico. Conservamos tu elección.</p>' : ''}
      ${eng === 'armonico' ? '<p class="hint">Sin modelo entrenado: marca dudas, no acusa errores. Elige «GuitAIr oído» (incluido) o Basic Pitch para marcar errores.</p>' : ''}
      ${eng === 'guitair-oido' ? '<p class="hint">Detector propio de GuitAIr (beta), entrenado solo con datos de uso comercial permitido. Más preciso que el armónico; en verificación aún marca algo más de falsos rojos que Basic Pitch.</p>' : ''}
      ${state.engine && !state.engine.onnxruntime ? '<p class="hint">Este equipo no tiene onnxruntime en el runtime de GuitAIr: Basic Pitch no está disponible (GuitAIr oído funciona igual, en NumPy).</p>' : ''}
      <label class="chk"><input type="checkbox" id="pr-accept" ${state.engine?.basic_pitch_accepted ? 'checked' : ''}> Entiendo que los pesos de Basic Pitch (Spotify, código Apache-2.0) se entrenaron también con datos de uso no comercial (MAESTRO, MedleyDB, iKala) y que GuitAIr no los incluye.</label>
      <label class="pr-drop small">${state.engine?.basic_pitch_installed ? '✓ nmp.onnx instalado' : 'Instalar nmp.onnx (Basic Pitch 0.4.0)'}<input id="pr-model" type="file" accept=".onnx" hidden></label>
      <select id="pr-eng"><option value="armonico" ${eng === 'armonico' ? 'selected' : ''}>Armónico sin modelo</option>${state.engine?.oido_installed === false ? '' : `<option value="guitair-oido" ${eng === 'guitair-oido' ? 'selected' : ''}>GuitAIr oído (beta)</option>`}<option value="basic-pitch" ${eng === 'basic-pitch' ? 'selected' : ''}>Basic Pitch</option></select>
    </div>
  </details>
  <button id="pr-run" class="primary" ${state.data && state.session ? '' : 'disabled'}>Verificar toma</button>
  <div id="pr-progress" class="pr-progress" hidden><i></i></div>
  <div id="pr-card"></div>
  <div id="pr-hist"></div>`;
  const $ = id => box.querySelector('#' + id);
  $('pr-sess').onchange = e => { stopExcerpt(); if (state.practicing) endPractice(); state.session = e.target.value; state.report = null; renderPanel(); loadReports(); };
  $('pr-file').onchange = e => pickScore(e.target.files[0]);
  if ($('pr-part')) $('pr-part').onchange = e => { state.part = e.target.value; };
  $('pr-accept').onchange = e => rpc('studio_practice_config', { accept_basic_pitch: e.target.checked }).then(r => { state.engine = r; renderPanel(); }).catch(err => S.status(err.message));
  $('pr-model').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { state.engine = await rpc('studio_practice_model', { data: b64(await f.arrayBuffer()) }); S.status('Modelo Basic Pitch verificado e instalado.'); } catch (err) { S.status(err.message); } renderPanel(); };
  $('pr-eng').onchange = e => rpc('studio_practice_config', { engine: e.target.value }).then(r => { state.engine = r; renderPanel(); }).catch(err => { S.status(err.message); renderPanel(); });
  $('pr-run').onclick = run;
  if (state.report) card(state.report);
}

async function pickScore(f) {
  if (!f) return;
  try {
    const data = b64(await f.arrayBuffer());
    const info = await rpc('studio_score_info', { data, name: f.name });
    Object.assign(state, { file: f.name, data, info, part: info.default_part });
  } catch (e) { S.status(e.message); Object.assign(state, { file: null, data: null, info: null }); }
  renderPanel();
}

async function run() {
  const sid = state.session;
  const q = id => box.querySelector('#' + id), opts = {};
  if (q('pr-bar1')?.value !== '') opts.bar1_seconds = +q('pr-bar1').value;
  if (q('pr-bpm')?.value) opts.bpm = +q('pr-bpm').value;
  const bar = q('pr-progress'); bar.hidden = false; q('pr-run').disabled = true; S.status('Verificando la DI contra la partitura…');
  try {
    let job = await rpc('studio_practice', { id: state.session, data: state.data, name: state.file, part: state.part, options: opts });
    while (!job.done) { await new Promise(r => setTimeout(r, 350)); job = await rpc('studio_job', { id: job.id }); bar.firstElementChild.style.width = Math.round(100 * job.progress) + '%'; }
    if (sid !== state.session) return;
    if (job.error) throw new Error(job.error);
    state.report = job.result; const grade = practiceScore(job.result); S.status(grade ? `Informe listo · ${grade.value} % de aciertos en las notas evaluadas.` : 'Informe sin calificación. Revisa la toma por compases.');
    renderPanel(); loadReports();
  } catch (e) { S.status('No se pudo verificar: ' + e.message); bar.hidden = true; q('pr-run').disabled = false; }
}

async function loadReports() {
  const h = box.querySelector('#pr-hist'); if (!h || !state.session) return;
  try {
    const list = (await rpc('studio_practice_reports', { id: state.session })).reports || [];
    h.innerHTML = list.length ? '<p class="hint">Informes anteriores</p>' + list.slice(0, 6).map(r => `<button class="item" data-f="${esc(r.file)}"><b>${esc(r.title || 'Partitura')}</b><small>${new Date(r.created_at).toLocaleString('es')} · ${Number.isFinite(r.percent) ? r.percent + ' %' : 'Sin calificación'}</small></button>`).join('') : '';
    h.querySelectorAll('[data-f]').forEach(b => b.onclick = async () => { try { const sid = state.session, report = await rpc('studio_practice_report', { id: sid, file: b.dataset.f }); if (sid !== state.session || !b.isConnected) return; state.report = report; renderPanel(); loadReports(); } catch (e) { S.status(e.message); } });
  } catch { }
}

// ---------- tarjeta «INFORME DE PRÁCTICA» ----------
function barCode(b) { return 'c.' + b.label + (b.section ? ' · ' + b.section : ''); }
function rangeLabel(p) { return (p.from === p.to ? `compás ${p.from_label}` : `compases ${p.from_label}–${p.to_label}`) + (p.section ? ` (${p.section})` : ''); }

function practiceScore(r) {
  const s = r.summary;
  const graded = s.graded ?? (s.correct + s.red - (s.counts?.extra || 0));
  if (r.engine === 'armonico' || !graded || !Number.isFinite(s.percent)) return null;
  return { value: s.percent.toLocaleString('es', { maximumFractionDigits: 1 }), graded };
}

function card(r, target = box.querySelector('#pr-card'), full = false) {
  const s = r.summary, bars = r.bars || [], reds = r.events.filter(e => e.level === 'rojo'), yel = r.events.filter(e => e.level === 'amarillo');
  const ranges = r.practice || [], grade = practiceScore(r);
  target.innerHTML = `<section class="pr-card">
    <header><span>INFORME DE PRÁCTICA</span><small>${esc(r.score.title || '')}${r.score.part_name ? ' · ' + esc(r.score.part_name) : ''}</small></header>
    <div class="pr-score"><b>${grade ? grade.value + '<i>%</i>' : '—'}</b><span>${grade ? `${s.correct} aciertos de ${grade.graded} notas evaluadas (${s.notes} escritas)` : 'Sin calificación'}<br>${r.engine === 'armonico' ? 'Análisis orientativo' : `<em class="r">${s.red} errores</em>`} · <em class="y">${s.yellow} dudas</em></span></div>
    <div class="pr-map" style="--rows:${Math.ceil(bars.length / 16)}">${bars.map(b => `<i class="${{ rojo: 'r', amarillo: 'y', verde: 'g' }[b.status] || 'e'}" data-n="${b.n}" title="${esc(barCode(b))}${b.red ? ` · ${b.red} error(es)` : ''}${b.yellow ? ` · ${b.yellow} duda(s)` : ''}"></i>`).join('')}</div>
    ${ranges.length ? ranges.map((p,i) => `<button class="pr-go" data-practice="${i}">Practicar ${esc(rangeLabel(p))} al ${p.percent_tempo} % <small>${Number(p.bpm).toLocaleString('es')} BPM</small></button>`).join('') : (!grade || s.yellow || s.red ? '<p class="hint">Escucha los compases marcados. Las dudas quedan fuera de la calificación.</p>' : '<p class="pr-clean">Sin errores detectados. Prueba a subir el tempo.</p>')}
    ${state.practicing ? '<button class="pr-stop">Terminar práctica y restaurar la sesión</button>' : ''}
    <ul class="pr-list">${(full ? reds.concat(yel) : reds.slice(0, 8)).map(e => `<li class="${e.level === 'rojo' ? 'r' : 'y'}"><code>${esc('c.' + e.bar_label)}</code><span>${KIND_ICON[e.kind_es] || ''} ${esc(e.kind_es)}${e.expected ? ` · <b>${esc(e.expected)}</b>` : ''}${e.played && e.played !== e.expected ? ` → ${esc(e.played)}` : ''}${e.tab ? ` <small>cuerda ${e.tab.string} traste ${e.tab.fret}</small>` : ''}${e.dev_ms != null && /atrasada|adelantada/.test(e.kind_es) ? ` <small>${e.dev_ms > 0 ? '+' : ''}${Math.round(e.dev_ms)} ms</small>` : ''}${full && e.detail ? ` <small>${esc(e.detail)}</small>` : ''}</span><button data-t="${e.t}" title="Escuchar este momento de la toma">▶</button></li>`).join('')}</ul>
    ${!full && (reds.length > 8 || yel.length) ? `<button class="pr-more">Ver informe completo (${r.engine === 'armonico' ? '' : reds.length + ' errores · '}${yel.length} dudas)</button>` : ''}
    <footer>${esc(ENGINE_NAME[r.engine] || r.engine)} · ${r.take.bpm} BPM · compás 1 a ${Number(r.take.bar1_seconds).toLocaleString('es', { maximumFractionDigits: 2 })} s${r.timing?.offset_vs_click_ms != null ? ` · ${r.timing.offset_vs_click_ms > 0 ? 'detrás' : 'delante'} del click ${Math.abs(Math.round(r.timing.offset_vs_click_ms))} ms` : ''}</footer>
  </section>`;
  target.querySelectorAll('.pr-map i[data-n]').forEach(i => i.onclick = () => { const b = bars.find(x => x.n === +i.dataset.n); if (b) listen(b.t - 0.3, b.t_end + 0.3); });
  target.querySelectorAll('button[data-t]').forEach(b => b.onclick = () => listen(+b.dataset.t - 1.2, +b.dataset.t + 1.8));
  target.querySelectorAll('[data-practice]').forEach(b => b.onclick = () => {
    if (full) document.getElementById('dlg-practice')?.close();
    practice(r, ranges[+b.dataset.practice]);
  });
  target.querySelector('.pr-stop')?.addEventListener('click', endPractice);
  target.querySelector('.pr-more')?.addEventListener('click', () => { const d = document.getElementById('dlg-practice'); card(r, document.getElementById('practice-full'), true); d.showModal(); });
}

// ---------- escuchar y practicar ----------
let preview = null;
export function stopExcerpt() {
  const old = preview;
  preview = null;
  old?.request.abort();
  if (old?.source) {
    try { old.source.stop(); } catch {}
    old.source.disconnect();
    old.gain.disconnect();
  }
}
async function listen(a, b) {
  if (S.UI.rec) return S.status('Detén la grabación antes de escuchar la toma.');
  const id = state.session;
  if (!id) return S.status('Selecciona una grabación para escucharla.');
  if (state.practicing) endPractice();
  S.stopPlay();
  const current = preview = {request: new AbortController()};
  const start = Math.max(0, a), end = Math.min(start + 30, b);
  try {
    const ctx = S.ac;
    await ctx.resume();
    const url = new URLSearchParams({id, part:'mix', start, end});
    const res = await fetch('/desktop/studio-take?' + url, {cache:'no-store', signal:current.request.signal});
    if (!res.ok || res.headers.get('X-Guitair-Excerpt') !== '1') throw Error('Fragmento no disponible.');
    const audio = await ctx.decodeAudioData(await res.arrayBuffer());
    if (preview !== current || id !== state.session || S.UI.rec || S.UI.playing) return;
    const src = current.source = ctx.createBufferSource();
    const g = current.gain = ctx.createGain();
    src.buffer = audio;
    src.connect(g).connect(S.G.mon);
    const t = ctx.currentTime + .02, fade = Math.min(.008, audio.duration / 3);
    g.gain.setValueAtTime(0,t).linearRampToValueAtTime(1,t+fade)
      .setValueAtTime(1,t+audio.duration-fade).linearRampToValueAtTime(0,t+audio.duration);
    src.onended = () => { if (preview === current) stopExcerpt(); };
    src.start(t);
    S.status('Escuchando la toma original · Pulsa Detener para salir.');
  } catch (err) {
    if (preview === current) { stopExcerpt(); S.status('No se pudo escuchar la toma. ' + err.message); }
  }
}
export function savedPracticeSettings() {
  const o = state.practicing;
  return o ? { bpm: o.bpm, sig: o.sig, click: o.click, loop: o.loop } : {};
}
export function inPractice() { return !!state.practicing; }
export function endPracticeIfActive() {
  if (!state.practicing) return false;
  endPractice();
  return true;
}
function practice(r, p) {
  if (S.UI.rec) return S.status('Detén la grabación antes de practicar.');
  stopExcerpt();
  if (!state.practicing) state.practicing = { bpm: S.P.bpm, sig: [...S.P.sig], click: S.P.click, loop: S.P.loop ? { ...S.P.loop } : null, pos: S.UI.pos };
  S.stopPlay();
  S.setTempo(p.bpm, r.score.sig);
  const bl = S.barLen(), a = (p.from - 1) * bl, b = p.to * bl;
  S.live();   // la toma va a su velocidad original: se silencia mientras practicas
  S.setClick(true); S.setLoop(a, b); S.UI.pos = a; S.startPlay(a);
  S.status(`Practicando ${rangeLabel(p)} al ${p.percent_tempo} % (${p.bpm} BPM) en bucle con click. Toca con la pedalera; «Terminar práctica» restaura la sesión.`);
  card(r);
}
function endPractice() {
  const o = state.practicing; if (!o) return; state.practicing = null;
  S.stopPlay(); S.setTempo(o.bpm, o.sig); S.setClick(o.click); S.setLoop(o.loop?.a ?? 0, o.loop?.b ?? 0);
  S.UI.pos = o.pos; S.live(); S.render(); S.status('Práctica terminada: sesión restaurada.');
  if (state.report) card(state.report);
}

// Para vistas previas y pruebas visuales (no depende del escritorio).
export function renderReport(r, target, full = false) { card(r, target, full); }
