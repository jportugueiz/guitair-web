// GuitAIr · Modo Vivo · página de directo (tablet) + editor del mapa + setlist.
// Carga solo lo necesario para tocar: motor de audio, Worker del seguidor y esta pantalla (no el Estudio).
import { parseScore, guessPart } from './vivo-score.js?v=midi327';
import { newMap, newSection, validateMap, sectionRanges, Setlist, cumulativeTargets, chainOf, sceneSubtitle, eventLabel, REVERB_TYPES, DELAY_COLORS, MOD_TYPES, baseName, guessChord, noteName } from './vivo-map.js?v=vivo-4';
import { buildReference } from './vivo-follower.js?v=vivo-4';
import { ensayoValido } from './vivo-ensayo.js?v=vivo-4';
import { createReader } from './vivo-reader.js?v=vivo-4';
import { WebAdapter, NativeAdapter } from './vivo-audio.js?v=pausa325';

const $ = id => document.getElementById(id);
const html = document.documentElement, desktop = html.dataset.host === 'desktop';
const params = new URLSearchParams(location.search);
let edition = html.dataset.edition || 'electric';
const ENGINE_JSON = '208v';   // catálogo y presets del motor combinado (201 parámetros + colas)
// Ajustes del vivo (por edición). Los avisos de error son BETA y están apagados por defecto.
const settingsKey = () => `guitair-vivo-${edition}-ajustes`;
function loadSettings() { try { return { warnings: false, notas: false, ...JSON.parse(localStorage.getItem(settingsKey()) || '{}') }; } catch { return { warnings: false, notas: false }; } }
let settings = { warnings: false, notas: false };
const needsCalibration = () => edition === 'bass' && !map?.calibration && !ensayoValido(map);
window.addEventListener('error', e => { window.vivoError = String(e.error || e.message); });
window.addEventListener('unhandledrejection', e => { window.vivoError = String(e.reason?.message || e.reason); });

// ----------------------------------------------------------------------------- datos de la edición
let boot, presets, base, catalog, setlist, map, ref, targets, scenes = [], worker = null, adapter = null, audioOn = false;
let applied = { section: 0, sceneKey: null }, last = null, tapBpm = null, taps = [], locked = false, cleanOn = false, soloOn = false, recOn = false;

async function loadBoot() {
  if (desktop) { const { initDesktop } = await import('./desktop-bridge.js'); await initDesktop(); const b = window.desktopBridge.bootstrap; edition = b.instrument?.id || edition; html.dataset.edition = edition; return b; }
  const b = await (await fetch(`./ediciones/${edition}-${ENGINE_JSON}.json`, { cache: 'no-cache' })).json();
  try { const raw = localStorage.getItem(`guitair-web-${edition}-estado-082`); if (raw) { const doc = JSON.parse(raw); if (doc?.presets?.length) b.document = doc; } } catch { /* sin estado guardado */ }
  return b;
}
function presetIndex(b) {
  const m = new Map();
  // un preset de sección que el documento repite (origen «factory») sigue siendo de sección: no pierde el grupo
  const add = (p, group) => { const v = p.versions?.[p.versions.length - 1]; if (!v?.params) return; const old = m.get(p.id); m.set(p.id, { id: p.id, name: p.name, group: old?.group === 'Secciones' ? 'Secciones' : group, section: p.hierarchy?.section ?? old?.section, params: v.params }); };
  (b.section_presets || []).forEach(p => add(p, 'Secciones')); (b.catalog?.factory || []).forEach(p => add(p, 'Fábrica')); (b.document?.presets || []).forEach(p => add(p, p.origin === 'factory' ? 'Fábrica' : 'Mis sonidos'));
  return m;
}
const SECTION_ALIASES = { intro: ['intro'], verso: ['estrofa', 'verso'], estrofa: ['estrofa', 'verso'], coro: ['coro'], solo: ['solo'], puente: ['puente'], final: ['final', 'outro', 'coro'], outro: ['final', 'outro', 'coro'] };
// Marcas de sección de Guitar Pro/MusicXML en inglés u otras variantes → nombre base de las escenas de sección
const SECTION_WORDS = [[/^(intro|introducci[oó]n|opening)/, 'intro'], [/^(pre[- ]?(chorus|coro|estribillo))/, 'puente'], [/^(verse|verso|estrofa|strophe|couplet)/, 'verso'],
  [/^(chorus|coro|estribillo|refr[aá]n|hook)/, 'coro'], [/^(solo|guitar solo|lead)/, 'solo'], [/^(bridge|puente|interlude|interludio|riff|breakdown|middle ?8)/, 'puente'], [/^(outro|ending|final|fin|coda)/, 'final']];
const sectionKind = name => { const b = baseName(String(name).replace(/^[A-Z]\s*[-–:.)]\s*/, '')); for (const [re, k] of SECTION_WORDS) if (re.test(b)) return k; return b; };
/** Asigna escenas por nombre de sección (presets de sección de la edición; si no hay, los del usuario en orden). */
function autoScenes(m) {
  const list = [...presets.values()], used = new Map(); let k = 0;
  for (const s of m.sections) {
    const b = sectionKind(s.name); if (used.has(b)) { s.scene = { presetId: used.get(b) }; continue; }
    const alias = SECTION_ALIASES[b] || [b];
    let p = list.find(p => p.group === 'Secciones' && alias.includes(String(p.section || p.name).toLowerCase()))
      || list.find(p => alias.includes(String(p.section || p.name).toLowerCase()));
    if (!p) p = list.filter(p => p.group !== 'Secciones')[k++ % Math.max(1, list.length - 1)];
    if (p) { s.scene = { presetId: p.id }; used.set(b, p.id); }
  }
  return m;
}

// ----------------------------------------------------------------------------- canción activa
const reader = createReader($('reader'), { edition, perRow: innerWidth < 900 ? 3 : 4 });
function sceneKeyOf(k) { for (let j = k; j >= 0; j--) if (map.sections[j].scene?.presetId) return map.sections[j].scene.presetId; return 'base'; }
function sceneName(key) { const p = presets.get(key); return p ? p.name : 'Sonido actual'; }
function activate(i) {
  map = setlist.select(i); if (!map) return;
  ref = buildReference(map);
  targets = cumulativeTargets(map, presets, base).map(p => ({ ...p, tuner_enabled: true, tuner_mute: false }));
  scenes = []; const seen = new Set();
  map.sections.forEach((s, k) => { const key = sceneKeyOf(k); if (seen.has(key) || scenes.length >= 6) return; seen.add(key); scenes.push({ key, name: s.name.replace(/\s*\d+$/, ''), first: k, params: targets[k] }); });
  reader.setMap(map, ref, k => sceneSubtitle(targets[k], catalog));
  applied = { section: 0, sceneKey: sceneKeyOf(0), params: targets[0] };
  renderHeader(); renderScenes(); renderSections(); renderChain(targets[0]);
  reader.update({ measure: 0, pos: 0, frozen: false }, null);
  if (worker && audioOn) loadWorker();
}
function renderHeader() {
  const n = setlist.songs.length, i = setlist.data.current;
  $('song-num').textContent = `${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
  $('song-title').textContent = map.title; $('song-bpm').textContent = `${Math.round(map.score.tempos[0][1])} BPM`;
  $('song-tuning').textContent = map.info?.tuning || (map.score.capo ? `Capo ${map.score.capo}` : 'Afinación estándar');
  const ens = $('song-ens'); if (ens) { ens.hidden = !ensayoValido(map); ens.title = map.ensayo ? `Ensayada el ${new Date(map.ensayo.createdAt).toLocaleDateString('es')}: AInstein sigue tu versión por compás y armonía` : ''; }
  recBtn.textContent = ensayoValido(map) ? 'ENSAYAR DE NUEVO' : 'ENSAYAR';
  const nx = setlist.songs[i + 1]; $('next-title').textContent = nx ? nx.title : 'Fin del setlist';
  $('next-info').textContent = nx ? `${Math.round(nx.score.tempos[0][1])} BPM · ${nx.sections.length} secciones` : '';
}
function renderScenes() {
  const host = $('scenes'); host.replaceChildren();
  for (let i = 0; i < 6; i++) {
    const s = scenes[i], b = document.createElement('button'); b.type = 'button'; b.className = 'scene' + (s ? '' : ' empty');
    b.innerHTML = `<span class="top"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="led"></span></span><span class="txt"><span class="name"></span><span class="sub"></span></span>`;
    if (s) { b.dataset.key = s.key; b.querySelector('.name').textContent = s.name; b.querySelector('.sub').textContent = sceneSubtitle(s.params, catalog); b.title = sceneName(s.key);
      b.addEventListener('click', () => cmd('escena', { params: s.params, key: s.key })); }
    host.append(b);
  }
  lightScenes();
}
function lightScenes(nextKey) {
  for (const b of $('scenes').children) { b.classList.toggle('on', !cleanOn && b.dataset.key === applied.sceneKey); b.classList.toggle('next', !!nextKey && b.dataset.key === nextKey && nextKey !== applied.sceneKey); }
}
function renderSections() {
  const host = $('sec-list'); host.replaceChildren();
  sectionRanges(map).forEach((r, k) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k;
    const flags = Object.entries(r.flags || {}).filter(([, v]) => v).map(([f]) => ({ repeatable: '↻', skippable: '⤼', improvised: '≈', manual: 'M', neverAuto: '✕' }[f])).join(' ');
    b.innerHTML = `<span></span><small></small>`; b.firstChild.textContent = r.name; b.lastChild.textContent = `c. ${map.score.measures[r.m0].label}${flags ? '  ' + flags : ''}`;
    b.addEventListener('click', () => cmd('saltar', k)); host.append(b);
  });
}
function renderChain(p) {
  const host = $('chain'); host.querySelectorAll('.p,.ar').forEach(x => x.remove());
  chainOf(p, catalog).forEach((n, i, a) => { const s = document.createElement('span'); s.className = 'p' + (i === 0 ? ' di' : ''); s.textContent = n; host.append(s); if (i < a.length - 1) { const r = document.createElement('span'); r.className = 'ar'; r.textContent = '›'; host.append(r); } });
}

// ----------------------------------------------------------------------------- Worker del seguidor
let manualKey = null;
function loadWorker() {
  const ms = map.manualScene && presets.get(map.manualScene) ? { key: map.manualScene, params: { ...base, ...presets.get(map.manualScene).params } } : scenes.find(s => /solo/i.test(s.name));
  manualKey = ms?.key ?? null; const manual = ms?.params || null;
  const clean = { ...base, saturation_enabled: false, delay_enabled: false, mod_enabled: false, wah_enabled: false, pitch_enabled: false, reverb_mix: Math.min(base.reverb_mix ?? .2, .15), amp_type: 0, amp_gain: Math.min(base.amp_gain ?? .3, .3), tuner_enabled: true, tuner_mute: false };
  worker.postMessage({ type: 'load', map, targets, initial: targets[0], clean, manual, sampleRate: adapter.rate || 48000, edition, warnings: settings.warnings, follower: settings.notas ? 'notas' : 'armonia', autoAllowed: !needsCalibration() });
}
function cmd(c, arg) {
  if (!worker) return;
  if (c === 'escena') { applied.sceneKey = arg.key; cleanOn = false; $('btn-clean').setAttribute('aria-pressed', 'false'); lightScenes(); }
  worker.postMessage({ type: 'cmd', cmd: c, arg: c === 'escena' ? { params: arg.params } : arg });
}
function onWorker({ data }) {
  if (data.type === 'commit') {
    const p = { ...data.params, ...(tapBpm ? { bpm: tapBpm } : {}) };
    adapter?.apply(p, data.transitionMs);
    if (!['manual', 'todo-limpio', 'fuera-del-mapa', 'anulado'].includes(data.reason)) applied.sceneKey = sceneKeyOf(data.section);
    if (data.reason === 'fuera-del-mapa') applied.sceneKey = manualKey;
    applied.section = data.section; applied.params = data.params; renderChain(data.params); lightScenes();
    window.vivoCommits = (window.vivoCommits || 0) + 1; window.vivoLastCommit = { reason: data.reason, section: data.section, ms: data.transitionMs, t: data.t };
  } else if (data.type === 'state') onState(data);
  else if (data.type === 'calibration') { map.calibration = data.cal; setlist.upsert(map); loadWorker(); flash(`Calibración guardada: ${Math.round(100 * data.cal.covered)} % de las notas aprendidas`); }
  else if (data.type === 'ensayo-progreso') ensayoProgress(data.sec);
  else if (data.type === 'ensayo') ensayoDone(data.ensayo);
  else if (data.type === 'error') { console.warn('Seguidor:', data.message); window.vivoWorkerError = data.message; }
}
const sameObj = (a, b) => a && b && Object.keys(a).every(k => a[k] === b[k]);
const STATE_TXT = { siguiendo: 'SIGUIENDO', dudando: 'DUDANDO', perdido: 'PERDIDO', fuera: 'FUERA DEL MAPA', confirmando: 'UBICANDO…' };
function onState(d) {
  last = d; const st = d.st; window.vivoState = d;
  const sec = $('pos-sec'); sec.firstChild.textContent = st.sectionName.toUpperCase();
  $('pos-bar').textContent = `compás ${st.sectionMeasure}/${st.sectionMeasures} · ${st.measureLabel}`;
  const nx = d.next, ne = $('pos-next');
  ne.classList.toggle('manual', !!nx?.manual);
  ne.textContent = d.autoAllowed === false ? 'Seguimiento sin calibrar: los cambios son manuales' : d.mode === 'fuera' ? `Mapa en pausa en el compás ${st.measureLabel}: toca VOLVER AL MAPA para retomar aquí` : d.mode === 'limpio' ? 'TODO LIMPIO: AInstein en pausa' : !nx ? '' : nx.manual ? `→ ${nx.name.toUpperCase()} (manual: tócala tú)` : nx.phrase ? `→ ${nx.name.toUpperCase()} al terminar esta frase` : `→ ${nx.name.toUpperCase()} en ${nx.bars + 1} compases`;
  const state = d.mode === 'fuera' ? 'fuera' : (st.warning && st.state === 'siguiendo' ? 'dudando' : st.state), conf = $('conf'); conf.dataset.s = state; conf.textContent = STATE_TXT[state] || state.toUpperCase();
  if (d.cpu) $('st-cpu').textContent = `${d.cpu.pct.toFixed(1)} %`;
  if (!tapBpm) { $('tap-v').textContent = st.bpmShown ? Math.round(st.bpmShown) : '—'; $('tap-s').textContent = 'AInstein sigue tu tempo'; }
  const warn = d.mode === 'fuera' ? null : st.warning;
  reader.update(st, warn ? { ...warn, expectedMeasure: warn.expectedMeasure, expectedPos: warn.expectedPos } : null);
  // lista de secciones
  for (const b of $('sec-list').children) { const k = +b.dataset.k; b.classList.toggle('cur', k === st.section); b.classList.toggle('played', d.played.includes(k)); }
  lightScenes(nx && !nx.manual ? sceneKeyOf(nx.section) : null);
  // mensajes: aviso ámbar (error del músico) > perdido > toca para ubicar > propuesta
  const R = sectionRanges(map);
  if (warn) {
    const exp = R[warn.expectedSection], m = map.score.measures[warn.expectedMeasure];
    showMsg('warn', `Ojo: ahora va ${exp.name.toUpperCase()} (compás ${m.label})`, describe(d.expected), warn.offer ? ['¿Seguir por aquí?', () => cmd('seguir')] : null, warn.offer ? ['SOLO', () => toggleSolo()] : null);
  } else if (ensOn) { /* el ensayo muestra su propio progreso */ }
  else if (d.autoAllowed === false) showMsg('locate', 'Bajo: ensaya antes de tocar', 'El cambio automático se activa después de «ENSAYAR» (una pasada con el clic). Mientras tanto, cambia las escenas a mano.', ['Ensayar', () => $('btn-rec').click()], null);
  else if (d.mode === 'auto' && st.state === 'perdido') showMsg('lost', 'Perdido — toca la sección donde vas', 'La escena actual se mantiene. También puedes tocar la sección en la lista.', null, null);
  else if (d.mode === 'auto' && st.needLocate) showMsg('locate', 'Toca para ubicar', 'No confirmé dónde retomaste: toca la sección en la lista o sigue tocando.', null, null);
  else if (d.mode === 'auto' && d.proposal && d.proposal.section > st.section - 1 && R[d.proposal.section]) showMsg('locate', `Propuesta: ${R[d.proposal.section].name}`, 'Sección manual: AInstein no cambia sola.', ['Cambiar ahora', () => cmd('aceptar-propuesta')], null);
  else hideMsg();
}
function describe(evts) {
  if (!evts?.length) return '';
  return evts.slice(0, 6).map(e => e.chord || e.notes.map(n => n.name.replace(/-?\d+$/, '') + (n.string != null ? ` (${n.string}ª·${n.fret})` : '')).join('+')).join('  ·  ');
}
function showMsg(kind, title, sub, a, b) {
  const m = $('msg'); m.className = 'reader-msg show ' + kind; $('msg-title').textContent = title; $('msg-sub').textContent = sub || '';
  for (const [btn, def] of [[$('msg-a'), a], [$('msg-b'), b]]) { btn.hidden = !def; if (def) { btn.textContent = def[0]; btn.onclick = def[1]; } }
}
function hideMsg() { $('msg').className = 'reader-msg'; }
let flashTimer; function flash(text) { showMsg('locate', text, '', null, null); clearTimeout(flashTimer); flashTimer = setTimeout(hideMsg, 3500); }

// ----------------------------------------------------------------------------- audio
function onMetrics(m) {
  const hz = m.tuner_hz, conf = m.tuner_confidence, el = $('tu-note');
  const reference = Number(applied.params?.tuner_reference_hz ?? base?.tuner_reference_hz) || 440;
  const label = reference + ' Hz';
  if ($('tu-ref').textContent !== label) $('tu-ref').textContent = label;
  if (hz > 20 && conf > 0.5) {
    const midi = 69 + 12 * Math.log2(hz / reference), n = Math.round(midi), c = Math.round((midi - n) * 100);
    el.classList.remove('off'); el.firstChild.textContent = noteName(n).replace(/-?\d+$/, ''); $('tu-cents').textContent = `${c > 0 ? '+' : ''}${c} ¢`;
    [...$('tu-ticks').children].forEach((t, i) => t.classList.toggle('on', i === Math.max(0, Math.min(20, 10 + Math.round(c / 5)))));
  } else { $('tu-ticks').querySelector('.on')?.classList.remove('on'); el.classList.add('off'); el.firstChild.textContent = '—'; $('tu-cents').textContent = ''; }
  const db = 20 * Math.log10(Math.max(1e-6, m.output_peak || 0));
  $('out-db').textContent = `SALIDA ${db > -90 ? db.toFixed(1).replace('.', ',') : '—'} dB`;
  const w = Math.max(0, Math.min(100, (db + 60) / 60 * 100)); $('out-l').style.width = w + '%'; $('out-r').style.width = w + '%';
  if (m.sample_rate) $('st-rate').textContent = `${(m.sample_rate / 1000).toLocaleString('es')} kHz`;
  const lat = adapter?.audio?.latency?.totalEstimatedMs; if (lat) $('st-lat').textContent = `${lat.toFixed(1).replace('.', ',')} ms`;
}
async function startAudio(demo) {
  $('start-err').textContent = '';
  try {
    worker = worker || new Worker(new URL('./vivo-worker.js?v=oido322', import.meta.url), { type: 'module' });
    worker.onmessage = onWorker; worker.onerror = e => { window.vivoWorkerError = e.message; };
    adapter = desktop ? new NativeAdapter({ onMetrics, onStatus: s => s.state === 'error' && ($('start-err').textContent = s.message) }) : new WebAdapter({ onMetrics, onStatus: s => s.state === 'error' && ($('start-err').textContent = s.message) });
    const demoName = (params.get('demoaudio') || '').replace(/[^a-z0-9-]/g, '') || (edition === 'bass' ? 'demo-cancion-bajo' : 'demo-cancion');
    const demoUrl = demo ? new URL(`./assets/vivo/${demoName}.wav`, import.meta.url).href : null;
    const info = await adapter.start({ worker, params: targets[0], demoUrl });
    adapter.rate = info.sampleRate; audioOn = true; loadWorker();
    $('start').hidden = true; window.vivoAudio = 'running';
  } catch (e) { $('start-err').textContent = e.message; window.vivoAudio = 'error: ' + e.message; }
}

// ----------------------------------------------------------------------------- botones del vivo
function toggleSolo() {
  soloOn = !soloOn; $('btn-solo').setAttribute('aria-pressed', String(soloOn)); $('btn-solo').textContent = soloOn ? 'VOLVER AL MAPA' : 'SOLO LIBRE';
  cmd(soloOn ? 'fuera' : 'volver');
}
$('btn-solo').addEventListener('click', toggleSolo);
$('btn-undo').addEventListener('click', () => cmd('anular'));
$('btn-clean').addEventListener('click', () => { cleanOn = !cleanOn; $('btn-clean').setAttribute('aria-pressed', String(cleanOn)); cmd(cleanOn ? 'limpio' : 'reanudar'); lightScenes(); });
$('btn-tap').addEventListener('click', () => {
  const t = performance.now(); taps = taps.filter(x => t - x < 2500); taps.push(t);
  if (taps.length >= 3) { const d = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); tapBpm = Math.round(Math.max(40, Math.min(240, 60000 / d)));
    $('tap-v').textContent = tapBpm; $('tap-s').textContent = 'Delay sincronizado a tu pulso'; if (applied.params) adapter?.apply({ ...applied.params, bpm: tapBpm }, 40); }
});
$('btn-prev').addEventListener('click', () => { if (!locked && setlist.data.current > 0) activate(setlist.data.current - 1); });
$('btn-next').addEventListener('click', () => { if (!locked && setlist.data.current < setlist.songs.length - 1) activate(setlist.data.current + 1); });
$('btn-lock').addEventListener('click', () => { locked = !locked; const b = $('btn-lock'); b.setAttribute('aria-pressed', String(locked)); b.querySelector('span').textContent = locked ? 'Bloqueado' : 'Desbloqueado'; $('btn-map').disabled = locked; $('btn-settings').disabled = locked; });
$('btn-mode').addEventListener('click', () => { const m = reader.mode === 'partitura' ? 'acordes' : 'partitura'; reader.setMode(m); $('btn-mode').setAttribute('aria-pressed', String(m === 'acordes')); $('btn-mode').textContent = m === 'acordes' ? 'PARTITURA' : 'SOLO ACORDES'; if (last) onState(last); else reader.update({ measure: 0, pos: 0 }, null); });
$('btn-start').addEventListener('click', () => startAudio(false));
$('btn-demo').addEventListener('click', () => startAudio(true));
$('btn-map').addEventListener('click', () => openEditor());
$('btn-settings').addEventListener('click', () => { if (!locked) $('settings').hidden = false; });
$('btn-settings0').addEventListener('click', () => { $('settings').hidden = false; });
$('set-close').addEventListener('click', () => { $('settings').hidden = true; });
$('set-warnings').addEventListener('change', e => { settings.warnings = e.target.checked; localStorage.setItem(settingsKey(), JSON.stringify(settings)); worker?.postMessage({ type: 'settings', warnings: settings.warnings }); if (!settings.warnings) hideMsg(); });
$('set-notas').addEventListener('change', e => { settings.notas = e.target.checked; localStorage.setItem(settingsKey(), JSON.stringify(settings)); if (worker && audioOn) loadWorker(); });
$('btn-edit0').addEventListener('click', () => openEditor());
// ----------------------------------------------------------------------------- ENSAYAR
// Una pasada de la canción con el clic del motor (solo en la salida, no en la DI): un compás de cuenta y la
// canción entera. El Worker guarda solo rasgos compactos y, al terminar, aprende compás a compás cómo la toca
// ESTE músico (croma y ataques). El resultado se guarda con la canción (map.ensayo, ~8 KB) y desde entonces el
// seguidor va por compás y armonía (vivo-ensayo.js). Sin ensayo todo funciona como antes.
const recBtn = document.createElement('button'); recBtn.type = 'button'; recBtn.id = 'btn-rec'; recBtn.textContent = 'ENSAYAR'; recBtn.setAttribute('aria-pressed', 'false');
recBtn.title = 'Toca la canción una vez con el clic: AInstein aprende cómo la tocas TÚ y después la sigue por compás y armonía';
let ensOn = false, ensInfo = null;
function songSeconds(m, bpm) { const ms = m.score.measures, last = ms[ms.length - 1]; return (last.q + last.len) * 60 / bpm; }
function ensayoStart() {
  if (!worker || !audioOn) return flash('Inicia el audio para ensayar');
  const bpm = Math.round(map.score.tempos[0][1]), countIn = (map.score.measures[0].len || 4) * 60 / bpm;
  ensInfo = { bpm, countIn, total: countIn + songSeconds(map, bpm), id: map.id };
  ensOn = true; recBtn.setAttribute('aria-pressed', 'true'); recBtn.textContent = 'TERMINAR ENSAYO';
  adapter.apply({ ...applied.params, metro_enabled: true, bpm, metro_level_db: -10 }, 40);
  worker.postMessage({ type: 'ensayo-start' });
  ensayoProgress(0);
}
function ensayoStop(save) {
  if (!ensOn) return; ensOn = false; recBtn.setAttribute('aria-pressed', 'false');
  adapter?.apply({ ...applied.params, metro_enabled: false }, 40);
  if (save && ensInfo?.id === map.id) { worker.postMessage({ type: 'ensayo-stop', map, bpm: ensInfo.bpm, offset: ensInfo.countIn }); showMsg('locate', 'Aprendiendo tu versión…', 'Unos segundos: AInstein alinea tu toma con la partitura compás a compás.', null, null); }
  else { worker?.postMessage({ type: 'ensayo-cancel' }); flash('Ensayo cancelado: no se guardó nada'); }
  recBtn.textContent = ensayoValido(map) ? 'ENSAYAR DE NUEVO' : 'ENSAYAR';
}
function ensayoProgress(sec) {
  if (!ensOn || !ensInfo) return;
  const { bpm, countIn, total } = ensInfo;
  if (sec < countIn) { const beats = Math.ceil((countIn - sec) * bpm / 60); showMsg('locate', `Ensayo · cuenta ${beats}…`, `Toca la canción entera con el clic a ${bpm} BPM, como en directo.`, ['Terminar', () => ensayoStop(true)], ['Cancelar', () => ensayoStop(false)]); return; }
  const q = (sec - countIn) * bpm / 60, ms = map.score.measures; let m = 0; while (m + 1 < ms.length && ms[m + 1].q <= q) m++;
  const pct = Math.min(100, Math.round(100 * (sec - countIn) / (total - countIn)));
  const sec_ = sectionRanges(map).find(r => m >= r.m0 && m < r.m1);
  showMsg('locate', `Ensayo · compás ${ms[m].label}/${ms[ms.length - 1].label} · ${pct} %`, `${sec_ ? sec_.name.toUpperCase() + ' · ' : ''}${'▮'.repeat(Math.round(pct / 5))}${'▯'.repeat(20 - Math.round(pct / 5))}`, ['Terminar', () => ensayoStop(true)], ['Cancelar', () => ensayoStop(false)]);
  window.vivoEnsayo = { sec, measure: m, pct };
  if (sec >= total + 0.5 * (ms[ms.length - 1].len || 4) * 60 / bpm) ensayoStop(true);   // fin de la canción: se guarda solo
}
function ensayoDone(ensayo) {
  window.vivoEnsayoResult = ensayo;
  if (!ensayo || ensayo.covered < 0.6) { flash(`Ensayo incompleto (${Math.round(100 * (ensayo?.covered || 0))} % de la canción): no se guardó`); return; }
  map.ensayo = ensayo; setlist.upsert(map); renderHeader(); loadWorker();
  flash(`Ensayo guardado (${Math.round(100 * ensayo.covered)} % de la canción): AInstein sigue tu versión por compás y armonía`);
}
recBtn.addEventListener('click', () => ensOn ? ensayoStop(true) : ensayoStart());
document.querySelector('.reader .tools').prepend(recBtn);
for (let i = 0; i < 21; i++) { const t = document.createElement('i'); if (i === 10) t.className = 'c'; $('tu-ticks').append(t); }
addEventListener('keydown', e => { if (e.target.closest('input,select')) return; if (e.code === 'Space') { e.preventDefault(); toggleSolo(); } if (e.key === 'Escape') $('btn-clean').click(); });
addEventListener('resize', () => { reader.refresh(); if (last) onState(last); });

// ----------------------------------------------------------------------------- editor del mapa
let selM = 0, lastParsed = null;
function openEditor() { if (locked) return; $('editor').hidden = false; renderEditor(); }
$('ed-close').addEventListener('click', () => { $('editor').hidden = true; try { validateMap(map); setlist.upsert(map); } catch (e) { flash(e.message); } activate(setlist.data.current); });
function save() { try { validateMap(map); setlist.upsert(map); } catch (e) { flash(e.message); } renderEditor(); }
function sectionAt(m) { const R = sectionRanges(map); return R.find(r => m >= r.m0 && m < r.m1); }
function renderEditor() {
  const songs = $('ed-songs'); songs.replaceChildren();
  setlist.songs.forEach((s, i) => {
    const wrap = document.createElement('div'), b = document.createElement('button'); b.type = 'button'; b.textContent = `${i + 1}. ${s.title}`; b.className = i === setlist.data.current ? 'cur' : '';
    b.addEventListener('click', () => { setlist.select(i); map = setlist.current; selM = 0; lastParsed = null; renderEditor(); }); wrap.append(b);
    if (i === setlist.data.current) { const ops = document.createElement('div'); ops.className = 'ops'; for (const [t, f] of [['↑', () => setlist.move(s.id, -1)], ['↓', () => setlist.move(s.id, 1)], ['Borrar', () => { if (confirm(`¿Borrar «${s.title}» del setlist?`)) setlist.remove(s.id); }]]) { const o = document.createElement('button'); o.type = 'button'; o.textContent = t; o.addEventListener('click', () => { f(); map = setlist.current; renderEditor(); }); ops.append(o); } wrap.append(ops); }
    songs.append(wrap);
  });
  if (!map) return;
  $('ed-name').value = map.title; $('ed-title').textContent = `Compases · ${map.score.measures.length}`;
  const part = $('ed-part'); part.replaceChildren(); const parts = lastParsed ? lastParsed.parts : [{ id: map.score.partId, name: map.score.partName || map.score.partId }];
  for (const p of parts) { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; part.append(o); } part.value = map.score.partId; part.disabled = !lastParsed;
  const host = $('ed-measures'); host.replaceChildren(); const R = sectionRanges(map); const hm = map.score.harmony || [];
  map.score.measures.forEach((m, i) => {
    const r = R.find(x => i >= x.m0 && i < x.m1), b = document.createElement('button'); b.type = 'button'; b.className = 'meas' + (r.m0 === i ? ' start' : '') + (i === selM ? ' sel' : ''); b.dataset.band = String(r.index % 2); b.dataset.sec = r.name;
    const notes = map.score.notes.filter(n => n.q >= m.q - 1e-6 && n.q < m.q + m.len - 1e-6);
    const ch = hm.find(h => h.q >= m.q - 1e-6 && h.q < m.q + m.len - 1e-6)?.name || guessChord(notes.slice(0, 6).map(n => n.pitch)) || '';
    b.innerHTML = '<span class="mn"></span><span class="mc"></span><span class="mt"></span>';
    b.children[0].textContent = m.label + (m.marks?.length ? ' · ' + m.marks[0] : ''); b.children[1].textContent = ch; b.children[2].textContent = notes.slice(0, 5).map(n => noteName(n.pitch).replace(/-?\d+$/, '')).join(' ');
    b.addEventListener('click', () => { selM = i; renderEditor(); }); host.append(b);
  });
  // formulario de la sección del compás elegido
  const r = sectionAt(selM), s = map.sections[r.index], isStart = r.m0 === selM;
  $('ed-sel').textContent = `Compás ${map.score.measures[selM].label} · ${s.name}`;
  $('ed-mark').disabled = isStart; $('ed-unmark').disabled = r.index === 0;
  $('f-name').value = s.name; $('f-ramp').value = s.transitionMs ?? '';
  const sel = $('f-scene'); sel.replaceChildren(new Option('(mantener lo que suena)', ''));
  const groups = new Map(); for (const p of presets.values()) { if (!groups.has(p.group)) { const g = document.createElement('optgroup'); g.label = p.group; groups.set(p.group, g); sel.append(g); } groups.get(p.group).append(new Option(p.name, p.id)); }
  sel.value = s.scene?.presetId || '';
  for (const f of ['repeatable', 'skippable', 'improvised', 'manual', 'neverAuto']) $('f-' + f).checked = !!s.flags?.[f];
  const evs = $('f-events'); evs.replaceChildren();
  (s.events || []).forEach((e, i) => { const d = document.createElement('div'); d.className = 'ev'; d.innerHTML = '<span></span><button type="button">Quitar</button>'; d.firstChild.textContent = eventLabel(e); d.lastChild.addEventListener('click', () => { s.events.splice(i, 1); save(); }); evs.append(d); });
  $('ed-cal-note').textContent = ensayoValido(map) ? `Ensayada el ${new Date(map.ensayo.createdAt).toLocaleDateString('es')} (${Math.round(100 * map.ensayo.covered)} % de la canción): AInstein sigue tu versión por compás y armonía.` : map.ensayo ? 'El ensayo guardado era de otra versión de la partitura: vuelve a ensayar.' : 'Sin ensayo: AInstein sigue la partitura nota a nota. En el vivo, «ENSAYAR» y toca la canción entera una vez con el clic.';
  $('ed-ens-del').hidden = !map.ensayo;
  syncEvOptions();
}
const cur = () => map.sections[sectionAt(selM).index];
$('ed-name').addEventListener('change', e => { map.title = e.target.value || map.title; save(); });
$('ed-ens-del').addEventListener('click', () => { if (!confirm(`¿Borrar el ensayo de «${map.title}»? AInstein volverá a seguir la partitura nota a nota.`)) return; map.ensayo = null; save(); });
$('ed-part').addEventListener('change', e => { if (!lastParsed) return; const old = map.sections; map = newMap({ title: map.title, edition, score: lastParsed, partId: e.target.value }); map.sections = old; map.id = setlist.current.id; save(); });
$('ed-mark').addEventListener('click', () => { const R = sectionRanges(map); const k = sectionAt(selM).index; const prev = map.sections[k]; const ns = newSection(prev.name.replace(/\s*\d+$/, '') === prev.name ? 'Sección' : prev.name, selM); map.sections.splice(k + 1, 0, ns); save(); });
$('ed-unmark').addEventListener('click', () => { const k = sectionAt(selM).index; if (k > 0) { map.sections.splice(k, 1); save(); } });
$('f-name').addEventListener('change', e => { cur().name = e.target.value.trim() || cur().name; save(); });
$('f-scene').addEventListener('change', e => { cur().scene = e.target.value ? { presetId: e.target.value } : null; save(); });
$('f-ramp').addEventListener('change', e => { const v = Number(e.target.value); cur().transitionMs = v >= 10 && v <= 2000 ? v : null; save(); });
for (const f of ['repeatable', 'skippable', 'improvised', 'manual', 'neverAuto']) $('f-' + f).addEventListener('change', e => { cur().flags = { ...cur().flags, [f]: e.target.checked }; save(); });
function syncEvOptions() {
  const k = $('f-ev').value, o = $('f-ev2'); o.replaceChildren(); o.hidden = false; $('f-ev3').hidden = false;
  const ampSpec = catalog?.amp_type; const ampIds = ampSpec?.choice_ids || (ampSpec?.choices || []).map((_, i) => i);
  if (k === 'reverb') REVERB_TYPES.forEach((n, i) => o.append(new Option(n, i)));
  else if (k === 'delay-on') DELAY_COLORS.forEach((n, i) => o.append(new Option(n, i)));
  else if (k === 'mod-on') MOD_TYPES.forEach((n, i) => o.append(new Option(n, i)));
  else if (k === 'amp') (ampSpec?.choices || []).forEach((n, i) => o.append(new Option(n.replace(/^Benzai\s+/, ''), ampIds[i])));
  else o.hidden = true;
  $('f-ev3').placeholder = k === 'boost' ? 'dB' : k === 'amp' ? 'ganancia 0-10' : '%'; $('f-ev3').hidden = !['reverb', 'delay-on', 'boost', 'amp'].includes(k);
}
$('f-ev').addEventListener('change', syncEvOptions);
$('f-evadd').addEventListener('click', () => {
  const k = $('f-ev').value, v2 = Number($('f-ev2').value), v3 = $('f-ev3').value === '' ? null : Number($('f-ev3').value); let e;
  if (k === 'delay-on') e = { kind: 'delay', on: true, color: v2, ...(v3 != null ? { mix: v3 / 100 } : {}) };
  else if (k === 'delay-off') e = { kind: 'delay', on: false };
  else if (k === 'reverb') e = { kind: 'reverb', on: true, type: v2, ...(v3 != null ? { mix: v3 / 100 } : {}) };
  else if (k === 'reverb-off') e = { kind: 'reverb', on: false };
  else if (k === 'mod-on') e = { kind: 'mod', on: true, type: v2 }; else if (k === 'mod-off') e = { kind: 'mod', on: false };
  else if (k === 'drive-on') e = { kind: 'drive', on: true }; else if (k === 'drive-off') e = { kind: 'drive', on: false };
  else if (k === 'amp') e = { kind: 'amp', amp_type: v2, name: $('f-ev2').selectedOptions[0]?.textContent, ...(v3 != null ? { gain: v3 / 10 } : {}) };
  else if (k === 'boost') e = { kind: 'boost', db: Math.max(-12, Math.min(3, v3 ?? 0)) };
  (cur().events ||= []).push(e); save();
});
$('ed-file').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const score = await parseScore(new Uint8Array(await file.arrayBuffer()), file.name); lastParsed = score;
    map = autoScenes(newMap({ title: score.title || file.name.replace(/\.[^.]+$/, ''), edition, score, partId: guessPart(score, edition) }));
    setlist.upsert(map); setlist.select(setlist.songs.length - 1); selM = 0; renderEditor();
    const fromFile = map.sections.length > 1 || score.measures.some(m => m.marks?.length);
    flash(fromFile ? `Mapa propuesto desde las marcas del archivo: ${map.sections.map(s => s.name).join(' · ')}. Revisa las escenas.` : 'El archivo no trae marcas de sección: toca un compás para empezar una sección.');
  } catch (err) { flash(err.message); } finally { e.target.value = ''; }
});
$('ed-export').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([setlist.exportJson()], { type: 'application/json' })); a.download = `setlist-guitair-${edition}.json`; a.click(); });
$('ed-import').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { setlist.importJson(await f.text()); map = setlist.current; renderEditor(); } catch (err) { flash(err.message); } finally { e.target.value = ''; } });

// ----------------------------------------------------------------------------- arranque
async function main() {
  boot = await loadBoot();
  settings = loadSettings(); $('set-warnings').checked = settings.warnings; $('set-notas').checked = settings.notas;
  if (edition === 'bass') $('set-bass-note').hidden = false;
  catalog = Object.fromEntries((Array.isArray(boot.catalog.specs) ? boot.catalog.specs : Object.entries(boot.catalog.specs).map(([key, v]) => ({ key, ...v }))).map(s => [s.key, s]));
  presets = presetIndex(boot);
  base = { ...(boot.catalog.defaults || {}), ...(boot.document?.current?.params || {}), tuner_enabled: true, tuner_mute: false };
  setlist = new Setlist(desktop ? localStorage : localStorage, edition);
  if (!setlist.songs.length || params.has('demo')) {
    const name = edition === 'bass' ? 'demo-cancion-bajo' : 'demo-cancion';
    const score = await parseScore(new Uint8Array(await (await fetch(new URL(`./assets/vivo/${name}.musicxml`, import.meta.url))).arrayBuffer()), name + '.musicxml');
    const m = autoScenes(newMap({ title: 'Demo Modo Vivo', edition, score, partId: guessPart(score, edition) }));
    m.id = 'demo-modo-vivo-' + edition; m.info.tuning = 'Afinación estándar';
    m.sections[m.sections.length - 2].flags = { repeatable: true };      // el último coro puede repetirse
    try { const cal = await (await fetch(new URL(`./assets/vivo/${name}.cal.json`, import.meta.url))).json(); if (cal?.templates) m.calibration = cal; } catch { /* sin calibración */ }
    setlist.upsert(m); if (!setlist.songs.find(s => s.id === 'demo-segunda')) { const m2 = JSON.parse(JSON.stringify(m)); m2.id = 'demo-segunda'; m2.title = 'Demo · segunda canción'; setlist.upsert(m2); }
    try { const r = await fetch(new URL(`./assets/vivo/setlist-demo-${edition}.json`, import.meta.url)); if (r.ok) { const d = await r.json(); for (const s of d.songs || []) { try { validateMap(s); setlist.upsert(s); } catch { /* canción inválida */ } } } } catch { /* sin setlist demo */ }
    setlist.select(setlist.songs.findIndex(s => s.id === m.id));
  }
  activate(setlist.data.current);
  window.vivoReady = true;
  if (params.has('autostart')) startAudio(params.has('demo'));
}
main().catch(e => { $('start-err').textContent = 'No se pudo preparar el Modo Vivo: ' + e.message; window.vivoError = e.message; });
