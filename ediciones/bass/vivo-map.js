// GuitAIr · Modo Vivo · mapa de canción (versión 2) y setlist.
// El mapa nace de la partitura: secciones por compás (orden de ejecución, repeticiones desplegadas),
// cada una con su escena (preset completo) y/o eventos sueltos ("delay ON", "reverb Hall 40 %",
// "ampli 1959 lead") y marcas: repetible, puede omitirse, improvisada, manual, nunca automática.
// Puro JS sin DOM: lo usan la página, el Worker del seguidor y las pruebas en Node.

export const MAP_VERSION = 2;
export const FLAG_LABELS = {
  repeatable: 'Repetible', skippable: 'Puede omitirse', improvised: 'Improvisada',
  manual: 'Manual (solo propone)', neverAuto: 'Nunca automática',
};
export const REVERB_TYPES = ['Classic', 'Room', 'Hall', 'Plate', 'Hall 480', 'Spring', 'Bloom'];
export const DELAY_COLORS = ['Digital', 'Tape', 'Radio', 'Space Echo', 'BBD', 'Reverse'];
export const MOD_TYPES = ['Chorus', 'Flanger', 'Phaser', 'Tremolo'];
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_ES = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
export const noteName = (p, es = false) => (es ? NOTE_ES : NOTE_NAMES)[((p % 12) + 12) % 12] + (es ? '' : String(Math.floor(p / 12) - 1));

// ------------------------------------------------------------------ creación
export function compactScore(score, partId) {
  const part = score.parts.find(p => p.id === partId) || score.parts[0];
  return {
    title: score.title, format: score.format, partId: part.id, partName: part.name,
    measures: score.measures.map(m => ({ n: m.n, label: m.label, q: m.q, len: m.len, num: m.num, den: m.den, marks: m.marks || [] })),
    tempos: score.tempos, tab: !!part.tab, tuning: part.tuning || null, capo: part.capo || 0,
    notes: part.notes.map(n => ({ q: +n.q.toFixed(4), dur: +n.dur.toFixed(4), pitch: n.pitch, ...(n.string != null ? { string: n.string, fret: n.fret } : {}) })),
    harmony: (score.harmony || []).map(h => ({ q: h.q, name: h.name })),
  };
}

export function newMap({ title, edition, score, partId }) {
  const s = compactScore(score, partId);
  // Propuesta inicial: una sección por marca de ensayo/texto si la partitura la trae; si no, una sola.
  const sections = [];
  s.measures.forEach((m, i) => { const mk = (m.marks || []).find(x => /^[A-ZÁÉÍÓÚ]|intro|verso|estrofa|coro|solo|puente|final|outro/i.test(x)); if (mk && mk.length <= 24) sections.push(newSection(mk, i)); });
  if (!sections.length || sections[0].startMeasure !== 0) sections.unshift(newSection('Intro', 0));
  return { version: MAP_VERSION, id: 'cancion-' + Math.random().toString(36).slice(2, 10), title: title || s.title || 'Canción sin título',
    edition, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), score: s, sections,
    manualScene: null, follow: { mode: 'auto', minConfidence: 0.8 }, calibration: null, info: { bpm: Math.round(s.tempos[0][1]), tuning: '', capo: s.capo || 0 } };
}
export function newSection(name, startMeasure) {
  return { id: 's' + Math.random().toString(36).slice(2, 8), name, startMeasure, scene: null, events: [], flags: {}, transitionMs: null };
}

// ------------------------------------------------------------------ validación y rangos
export function validateMap(map) {
  const err = m => { throw new Error('Mapa de canción inválido: ' + m); };
  if (!map || map.version !== MAP_VERSION) err('versión');
  const M = map.score?.measures?.length || 0;
  if (!M) err('sin compases');
  if (!Array.isArray(map.sections) || !map.sections.length) err('sin secciones');
  let prev = -1;
  map.sections.forEach((s, i) => {
    if (!Number.isInteger(s.startMeasure) || s.startMeasure < 0 || s.startMeasure >= M) err(`compás de inicio de ${s.name}`);
    if (i === 0 && s.startMeasure !== 0) err('la primera sección debe empezar en el compás 1');
    if (s.startMeasure <= prev) err(`las secciones deben estar en orden (${s.name})`);
    prev = s.startMeasure;
    for (const e of s.events || []) if (!EVENT_KINDS[e.kind]) err(`evento desconocido en ${s.name}`);
    if (s.transitionMs != null && !(s.transitionMs >= 10 && s.transitionMs <= 2000)) err(`rampa de ${s.name}`);
  });
  return true;
}
/** [{index, name, m0, m1 (exclusivo), q0, q1, ...section}] */
export function sectionRanges(map) {
  const ms = map.score.measures, end = ms.length;
  return map.sections.map((s, i) => {
    const m0 = s.startMeasure, m1 = i + 1 < map.sections.length ? map.sections[i + 1].startMeasure : end;
    return { ...s, index: i, m0, m1, q0: ms[m0].q, q1: m1 < end ? ms[m1].q : ms[end - 1].q + ms[end - 1].len };
  });
}
/** Etiqueta repetida ("Coro 2" → "Coro") para contar ocurrencias. */
export const baseName = name => String(name || '').replace(/\s*\d+\s*$/, '').trim().toLowerCase();
/** Ocurrencia (1, 2, 3…) de cada sección entre las de igual nombre base. */
export function occurrences(map) {
  const seen = {}; return map.sections.map(s => { const b = baseName(s.name); seen[b] = (seen[b] || 0) + 1; return seen[b]; });
}
/** Clases de contenido: secciones con exactamente las mismas notas (relativas a su inicio) comparten clase. */
export function contentClasses(map) {
  const R = sectionRanges(map), notes = map.score.notes, keys = new Map();
  return R.map(r => {
    const k = notes.filter(n => n.q >= r.q0 - 1e-6 && n.q < r.q1 - 1e-6).map(n => `${(n.q - r.q0).toFixed(2)}:${n.pitch}`).join(',') + '|' + (r.q1 - r.q0).toFixed(2);
    if (!keys.has(k)) keys.set(k, keys.size); return keys.get(k);
  });
}

// ------------------------------------------------------------------ eventos sueltos
export const EVENT_KINDS = {
  delay: { label: e => `Delay ${e.on ? 'ON' : 'OFF'}${e.on && e.color != null ? ' · ' + DELAY_COLORS[e.color] : ''}${e.on && e.mix != null ? ' ' + Math.round(e.mix * 100) + ' %' : ''}`,
    apply: (p, e) => { p.delay_enabled = !!e.on; if (e.color != null) p.delay_color = e.color; if (e.mix != null) p.delay_mix = e.mix; } },
  reverb: { label: e => `Reverb ${e.on === false ? 'OFF' : (e.type != null ? REVERB_TYPES[e.type] : 'ON')}${e.on !== false && e.mix != null ? ' ' + Math.round(e.mix * 100) + ' %' : ''}`,
    apply: (p, e) => { p.reverb_enabled = e.on !== false; if (e.type != null) { p.reverb_type = e.type; p.reverb_fdn_enabled = e.type >= 1 && e.type <= 3; } if (e.mix != null) p.reverb_mix = e.mix; } },
  mod: { label: e => `Modulación ${e.on ? (e.type != null ? MOD_TYPES[e.type] : 'ON') : 'OFF'}`, apply: (p, e) => { p.mod_enabled = !!e.on; if (e.type != null) p.mod_type = e.type; } },
  drive: { label: e => `Drive ${e.on ? 'ON' : 'OFF'}`, apply: (p, e) => { p.saturation_enabled = !!e.on; } },
  amp: { label: e => `Ampli ${e.name || e.amp_type}${e.gain != null ? ' · ganancia ' + Math.round(e.gain * 10) : ''}`, apply: (p, e) => { p.amp_enabled = true; p.amp_type = e.amp_type; if (e.gain != null) p.amp_gain = e.gain; } },
  boost: { label: e => `Volumen ${e.db >= 0 ? '+' : ''}${e.db} dB`, apply: (p, e) => { p.output_gain_db = (p.output_gain_db ?? 0) + e.db; } },
  param: { label: e => `${e.key} = ${e.value}`, apply: (p, e) => { p[e.key] = e.value; } },
};
export function eventLabel(e) { return EVENT_KINDS[e.kind]?.label(e) ?? '?'; }

/** Parámetros destino de una sección: escena completa (preset) + eventos, partiendo de los parámetros base. */
export function sectionTarget(map, index, presets, base) {
  const s = map.sections[index];
  let p = { ...base };
  if (s.scene?.presetId) { const pr = presets.get(s.scene.presetId); if (pr) p = { ...p, ...pr.params }; }
  for (const e of s.events || []) EVENT_KINDS[e.kind]?.apply(p, e);
  return p;
}
/** ¿La sección cambia algo? (sin escena ni eventos = mantener lo que suena). */
export const sectionChanges = s => !!(s.scene?.presetId || (s.events && s.events.length));

// ------------------------------------------------------------------ política de seguridad (INFORME autopilot §3.5)
const LEVEL_KEYS = ['output_gain_db', 'input_gain_db', 'solo_boost_db', 'comp_makeup_db', 'amp_level_db', 'saturation_level_db', 'ir_gain_db'];
export function safeTransition(prev, next, opts = {}) {
  const maxUpDb = opts.maxUpDb ?? 3, minRampMs = opts.minRampMs ?? 150, upRampMs = opts.upRampMs ?? 600;
  const out = { ...next }, notes = [];
  let up = 0;
  for (const k of LEVEL_KEYS) {
    if (typeof prev[k] === 'number' && typeof next[k] === 'number') {
      const d = next[k] - prev[k];
      if (d > maxUpDb) { out[k] = prev[k] + maxUpDb; notes.push(`${k} limitado a +${maxUpDb} dB`); }
      up = Math.max(up, Math.min(d, maxUpDb));
    }
  }
  const louder = up > 0.25 || ['saturation_drive', 'amp_gain'].some(k => (next[k] ?? 0) > (prev[k] ?? 0) + 1e-6)
    || (!prev.saturation_enabled && next.saturation_enabled);
  let ms = Math.max(minRampMs, opts.transitionMs ?? 300);
  if (louder) ms = Math.max(ms, upRampMs);
  return { params: out, transitionMs: Math.min(2000, ms), louder, notes };
}

// ------------------------------------------------------------------ descripción (cadena y subtítulos de escena)
export function chainOf(params, catalog) {
  const choice = (key, v) => { const sp = catalog?.[key]; if (!sp?.choices) return null; const ids = sp.choice_ids || sp.choices.map((_, i) => i); const k = ids.indexOf(v); return k >= 0 ? sp.choices[k] : null; };
  const out = ['DI'];
  if (params.comp_enabled) out.push('Comp');
  if (params.saturation_enabled) out.push('Drive');
  if (params.amp_enabled !== false && params.amp_type != null) out.push((choice('amp_type', params.amp_type) || ['Clean', 'Crunch', 'Lead'][params.amp_type] || 'Ampli').replace(/^Benzai\s+/, ''));
  if (params.mod_enabled) out.push(MOD_TYPES[params.mod_type] || 'Mod');
  if (params.delay_enabled) out.push(DELAY_COLORS[params.delay_color] || 'Delay');
  if (params.reverb_enabled) out.push(REVERB_TYPES[params.reverb_type] || 'Reverb');
  return out;
}
export function sceneSubtitle(params, catalog) { return chainOf(params, catalog).slice(1).join(' · ') || 'Limpio'; }

// ------------------------------------------------------------------ setlist (por edición, en el almacenamiento local)
export class Setlist {
  constructor(storage, edition) { this.storage = storage; this.key = `guitair-vivo-${edition}-setlist-v2`; this.edition = edition; this.load(); }
  load() {
    try { const raw = this.storage.getItem(this.key); this.data = raw ? JSON.parse(raw) : null; } catch { this.data = null; }
    if (!this.data || !Array.isArray(this.data.songs)) this.data = { name: 'Mi setlist', songs: [], current: 0 };
    return this.data;
  }
  save() { this.storage.setItem(this.key, JSON.stringify(this.data)); }
  get songs() { return this.data.songs; }
  get current() { return this.data.songs[this.data.current] || null; }
  select(i) { this.data.current = Math.max(0, Math.min(this.data.songs.length - 1, i)); this.save(); return this.current; }
  upsert(map) { validateMap(map); map.updatedAt = new Date().toISOString(); const i = this.data.songs.findIndex(s => s.id === map.id); if (i >= 0) this.data.songs[i] = map; else this.data.songs.push(map); this.save(); return map; }
  remove(id) { this.data.songs = this.data.songs.filter(s => s.id !== id); this.data.current = Math.min(this.data.current, Math.max(0, this.data.songs.length - 1)); this.save(); }
  move(id, delta) { const i = this.data.songs.findIndex(s => s.id === id), j = i + delta; if (i < 0 || j < 0 || j >= this.data.songs.length) return; const [x] = this.data.songs.splice(i, 1); this.data.songs.splice(j, 0, x); this.save(); }
  exportJson() { return JSON.stringify({ format: 'guitair-setlist', version: MAP_VERSION, edition: this.edition, ...this.data }, null, 1); }
  importJson(text) { const d = JSON.parse(text); if (d.format !== 'guitair-setlist' || !Array.isArray(d.songs)) throw new Error('No es un setlist de GuitAIr'); d.songs.forEach(validateMap); this.data = { name: d.name || 'Setlist', songs: d.songs, current: 0 }; this.save(); }
}

// ------------------------------------------------------------------ cifrado aproximado (para "solo acordes" cuando la partitura no trae <harmony>)
const CHORD_SHAPES = [[[0, 4, 7], ''], [[0, 3, 7], 'm'], [[0, 4, 7, 10], '7'], [[0, 3, 7, 10], 'm7'], [[0, 4, 7, 11], 'maj7'], [[0, 7], '5'], [[0, 2, 7], 'sus2'], [[0, 5, 7], 'sus4'], [[0, 3, 6], 'dim'], [[0, 4, 8], 'aug']];
export function guessChord(pitches) {
  const pcs = [...new Set(pitches.map(p => ((p % 12) + 12) % 12))];
  if (pcs.length < 2) return null;
  const bass = ((Math.min(...pitches) % 12) + 12) % 12;
  let best = null;
  for (const root of pcs) for (const [shape, suf] of CHORD_SHAPES) {
    const want = shape.map(x => (root + x) % 12); const hit = want.filter(x => pcs.includes(x)).length, extra = pcs.filter(x => !want.includes(x)).length;
    const score = hit * 2 - extra * 1.5 - (want.length - hit) * 2 + (root === bass ? 0.5 : 0);
    if (hit === want.length && (!best || score > best.score)) best = { score, name: NOTE_NAMES[root] + suf + (root !== bass ? '/' + NOTE_NAMES[bass] : '') };
  }
  return best?.name || null;
}

/** Parámetros destino ACUMULADOS por sección: la escena completa más cercana hacia atrás (o la base)
 *  y luego los eventos sueltos de cada sección hasta k, en el orden del mapa. Determinista por sección. */
export function cumulativeTargets(map, presets, base) {
  const out = []; let cur = { ...base };
  map.sections.forEach((s, k) => {
    if (s.scene?.presetId) { const pr = presets.get(s.scene.presetId); if (pr) cur = { ...base, ...pr.params }; }
    else cur = { ...cur };
    for (const e of s.events || []) EVENT_KINDS[e.kind]?.apply(cur, e);
    out.push(cur);
  });
  return out;
}
export function sameParams(a, b) { if (!a || !b) return false; for (const k of Object.keys(b)) { if (k === 'order') { if (JSON.stringify(a.order) !== JSON.stringify(b.order)) return false; continue; } if (a[k] !== b[k] && !(typeof a[k] === 'number' && typeof b[k] === 'number' && Math.abs(a[k] - b[k]) < 1e-6)) return false; } return true; }
