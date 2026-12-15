// GuitAIr · Modo Vivo · lector de partituras (MusicXML .musicxml/.xml/.mxl, MIDI .mid y Guitar Pro .gp/.gpx/.gp3/.gp4/.gp5).
// Puerto en JS de app/practice/reference.py: altura SONORA (<transpose>), repeticiones y casillas
// de 1.ª/2.ª desplegadas en orden de ejecución, mapa de tempo y compases, cuerda/traste.
// Sin dependencias ni DOM: corre igual en la página, en un Worker y en Node (pruebas).
// Guitar Pro: lector propio en vivo-gp.js (se carga solo al abrir un archivo de Guitar Pro).
// Sigue el punto de extensión registerScoreReader(ext, async bytes => score) para otros formatos.

const MAX_BYTES = 20 * 1024 * 1024, MAX_NOTES = 60000;
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KIND_SUFFIX = { major: '', minor: 'm', 'dominant': '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', diminished: 'dim', augmented: 'aug', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2', power: '5', 'half-diminished': 'm7b5', 'diminished-seventh': 'dim7', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9' };
const GUITAR_WORDS = ['guit', 'gtr', 'guitarra', 'chitarra', 'gitarre', 'bass', 'bajo', 'basse'];

export class ScoreError extends Error {}

// ------------------------------------------------------------------ extensión (Guitar Pro, etc.)
const readers = new Map();
/** Registra un lector externo: ext ('.gp', '.gp5'…) → async (Uint8Array, nombre) → score común. */
export function registerScoreReader(ext, fn) { readers.set(ext.toLowerCase(), fn); }
export const GP_EXTENSIONS = ['.gp', '.gpx', '.gp3', '.gp4', '.gp5'];
export function supportedExtensions() { return ['.musicxml', '.xml', '.mxl', '.mid', '.midi', ...GP_EXTENSIONS, ...readers.keys()]; }

// ------------------------------------------------------------------ modelo común
function newScore(title, format) { return { title: title || '', format, parts: [], tempos: [], sigs: [], measures: [] }; }

function finish(score) {
  if (!score.tempos.length || score.tempos[0][0] > 0) score.tempos.unshift([0, 120]);
  score.tempos.sort((a, b) => a[0] - b[0]);
  for (const part of score.parts) {
    const seen = new Map();
    const sorted = [...part.notes].sort((a, b) => a.q - b.q || a.pitch - b.pitch || ((b.string != null) - (a.string != null)));
    for (const n of sorted) {
      const k = Math.round(n.q * 1e4) + ':' + n.pitch;
      const old = seen.get(k);
      if (old) {
        old.dur = Math.max(old.dur, n.dur);
        for (const f of ['string', 'fret']) if (old[f] == null && n[f] != null) old[f] = n[f];
        old.tech = [...new Set([...(old.tech || []), ...(n.tech || [])])].sort();
        continue;
      }
      seen.set(k, n);
    }
    part.notes = [...seen.values()].sort((a, b) => a.q - b.q || a.pitch - b.pitch);
    part.count = part.notes.length;
    if (part.count) { part.low = Math.min(...part.notes.map(n => n.pitch)); part.high = Math.max(...part.notes.map(n => n.pitch)); }
  }
  score.parts = score.parts.filter(p => p.notes.length);
  if (!score.parts.length) throw new ScoreError('La partitura no tiene notas con altura');
  return score;
}

export function guessPart(score, edition) {
  const rank = p => {
    const name = (p.name || '').toLowerCase();
    let named = GUITAR_WORDS.some(w => name.includes(w));
    if (edition === 'bass') named = named && (name.includes('bass') || name.includes('bajo'));
    const prog = p.program;
    const gm = prog != null && ((prog >= 24 && prog <= 31) || (edition === 'bass' && prog >= 32 && prog <= 39));
    return [(named || gm || p.tab) ? 1 : 0, p.count];
  };
  return score.parts.reduce((best, p) => { const a = rank(p), b = rank(best); return (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) ? p : best; }).id;
}

function measuresFromSigs(sigs, endQ) {
  sigs = [...sigs].sort((a, b) => a[0] - b[0]);
  const out = []; let q = 0, k = 0, n = 1;
  while (q < endQ - 1e-6 && n < 20000) {
    while (k + 1 < sigs.length && sigs[k + 1][0] <= q + 1e-6) k++;
    const [, num, den] = sigs[k]; const len = num * 4 / den;
    out.push({ n, label: String(n), q, len, num, den }); q += len; n++;
  }
  return out;
}

// ------------------------------------------------------------------ MIDI
function vlq(d, i) { let v = 0; for (let k = 0; k < 4; k++) { const b = d[i++]; v = (v << 7) | (b & 0x7f); if (!(b & 0x80)) return [v, i]; } throw new ScoreError('MIDI dañado (longitud variable)'); }

export function parseMidi(data, name = '') {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const tag = i => String.fromCharCode(u8[i], u8[i + 1], u8[i + 2], u8[i + 3]);
  if (u8.length < 14 || tag(0) !== 'MThd') throw new ScoreError('No es un archivo MIDI');
  const hlen = dv.getUint32(4), ntr = dv.getUint16(10), div = dv.getUint16(12);
  if (div & 0x8000) throw new ScoreError('MIDI con división SMPTE: no admitido');
  const ppq = div; let i = 8 + hlen;
  const score = newScore(name, 'midi'), markers = [];
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  for (let t = 0; t < ntr; t++) {
    if (i + 8 > u8.length || tag(i) !== 'MTrk') break;
    const size = dv.getUint32(i + 4); const trk = u8.subarray(i + 8, i + 8 + size); i += 8 + size;
    let j = 0, tick = 0, status = 0, tname = '', program = null; const active = new Map(), notes = [];
    while (j < trk.length) {
      let dt; [dt, j] = vlq(trk, j); tick += dt;
      const b = trk[j];
      if (b === 0xff) {
        const typ = trk[j + 1]; let ln; [ln, j] = vlq(trk, j + 2); const body = trk.subarray(j, j + ln); j += ln;
        if (typ === 0x51 && ln === 3) score.tempos.push([tick / ppq, 60e6 / ((body[0] << 16) | (body[1] << 8) | body[2])]);
        else if (typ === 0x58 && ln >= 2) score.sigs.push([tick / ppq, body[0], 2 ** body[1]]);
        else if ((typ === 0x03 || typ === 0x04) && !tname) tname = String.fromCharCode(...body).trim();
        else if (typ === 0x06 && body.length) {
          // Una pista de marcas puede venir separada de la guitarra y no contener notas.
          let label;
          try { label = utf8.decode(body); }
          catch { label = new TextDecoder('windows-1252').decode(body); }
          label = label.replace(/[\x00-\x1f\x7f]/g, ' ').trim().normalize('NFC');
          if (label) markers.push({ q: tick / ppq, label });
          if (markers.length > MAX_NOTES) throw new ScoreError('Demasiadas marcas en el MIDI');
        }
        else if (typ === 0x2f) break;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) { let ln; [ln, j] = vlq(trk, j + 1); j += ln; continue; }
      if (b & 0x80) { status = b; j++; } else if (!status) throw new ScoreError('MIDI dañado (running status)');
      const kind = status & 0xf0, ch = status & 0x0f, nb = (kind === 0xc0 || kind === 0xd0) ? 1 : 2;
      const d0 = trk[j], d1 = trk[j + 1]; j += nb;
      if (kind === 0xc0) program = d0;
      if (ch === 9) continue;
      const key = ch * 128 + d0;
      if (kind === 0x90 && d1 > 0) { if (!active.has(key)) active.set(key, []); active.get(key).push([tick, d1]); }
      else if (kind === 0x80 || (kind === 0x90 && d1 === 0)) {
        const st = active.get(key);
        if (st && st.length) { const [s, vel] = st.shift(); notes.push({ q: s / ppq, dur: Math.max(1, tick - s) / ppq, pitch: d0, vel }); }
      }
      if (notes.length > MAX_NOTES) throw new ScoreError('MIDI demasiado grande');
    }
    if (notes.length) score.parts.push({ id: 'T' + (t + 1), name: tname || 'Pista ' + (t + 1), program, notes, tab: false });
  }
  if (!score.sigs.some(([q]) => q === 0)) score.sigs.unshift([0, 4, 4]);
  let end = 0; for (const p of score.parts) for (const n of p.notes) end = Math.max(end, n.q + n.dur);
  score.measures = measuresFromSigs(score.sigs, end);
  // El mapa cambia por compases. Una marca intermedia pertenece al compás
  // que la contiene. Conservar la primera etiqueta al duplicarla entre pistas.
  const seen = new Set();
  for (const { q, label } of markers.sort((a, b) => a.q - b.q)) {
    const m = score.measures[measureAt(score, q)];
    if (!m || q >= m.q + m.len) continue;
    const key = m.n + ':' + label.toLowerCase();
    if (!seen.has(key)) { seen.add(key); (m.marks ??= []).push(label); }
  }
  return finish(score);
}

// ------------------------------------------------------------------ XML mínimo (sin entidades externas)
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeText = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));
class El {
  constructor(tag, attrs) { this.tag = tag; this.attrs = attrs; this.children = []; this.text = ''; }
  get(k) { return this.attrs[k]; }
  find(path) { let cur = [this]; for (const seg of path.split('/')) { const next = []; for (const c of cur) for (const ch of c.children) if (ch.tag === seg) next.push(ch); if (!next.length) return null; cur = next; } return cur[0]; }
  findAll(tag) { return this.children.filter(c => c.tag === tag); }
  *iter(tag) { for (const c of this.children) { if (c.tag === tag) yield c; yield* c.iter(tag); } }
  deep(tag) { for (const x of this.iter(tag)) return x; return null; }
  textOf(path) { const e = this.find(path); return e ? e.text : null; }
}
export function parseXml(src) {
  if (/<!ENTITY/i.test(src.slice(0, 4096))) throw new ScoreError('MusicXML con entidades: no admitido');
  const root = new El('#doc', {}); const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1] !== undefined) { stack[stack.length - 1].text += m[1]; continue; }
    if (m[2]) { const name = m[2].split(':').pop(); while (stack.length > 1) { const e = stack.pop(); if (e.tag === name) break; } continue; }
    if (m[3]) {
      const attrs = {}; const ar = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g; let a;
      while ((a = ar.exec(m[4] || ''))) attrs[a[1].split(':').pop()] = decodeText(a[3] ?? a[4] ?? '');
      const el = new El(m[3].split(':').pop(), attrs); stack[stack.length - 1].children.push(el);
      if (!m[5]) stack.push(el);
      continue;
    }
    if (m[6] !== undefined && stack.length > 1) stack[stack.length - 1].text += decodeText(m[6]).trim();
  }
  const top = root.children.find(c => c.tag);
  if (!top) throw new ScoreError('MusicXML inválido');
  return top;
}

// ------------------------------------------------------------------ .mxl (zip) con DecompressionStream
async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new ScoreError('Este navegador no descomprime .mxl: exporta .musicxml sin comprimir');
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}
export async function unzipBytes(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const files = new Map();
  let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new ScoreError('Archivo .mxl dañado');
  let p = dv.getUint32(eocd + 16, true); const count = dv.getUint16(eocd + 10, true);
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new ScoreError('Archivo .mxl dañado');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    files.set(name, { method, csize, usize, off }); p += 46 + nlen + xlen + clen;
  }
  return { names: [...files.keys()], async read(name) {
    const f = files.get(name); if (!f) return null;
    if (f.usize > MAX_BYTES * 5) throw new ScoreError('Partitura comprimida demasiado grande');
    const lh = f.off, start = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true);
    const raw = u8.subarray(start, start + f.csize);
    return f.method === 0 ? raw : await inflateRaw(raw);
  } };
}

// ------------------------------------------------------------------ MusicXML
const num = (el, path, def = null, cast = parseFloat) => { const t = el.textOf(path); if (t == null || t.trim() === '') return def; const v = cast(t.trim()); return Number.isFinite(v) ? v : def; };
const endingNumbers = t => new Set((String(t || '').match(/\d+/g) || []).map(Number));

export function unroll(measures) {
  const order = []; let i = 0, start = 0, passno = 1, jumped = false, inVolta = false;
  while (i < measures.length && order.length < 20000) {
    const m = measures[i];
    if (m.repeatFwd && !jumped) { start = i; passno = 1; }
    jumped = false;
    if (m.endings.size) { inVolta = true; if (!m.endings.has(passno)) { i++; continue; } }
    else if (inVolta) { inVolta = false; start = i; passno = 1; }
    order.push([i, passno]);
    if (m.repeatBwd && passno < m.repeatTimes) { passno++; i = start; jumped = true; inVolta = false; continue; }
    if (m.repeatBwd) { start = i + 1; passno = 1; }
    i++;
  }
  return order;
}

function mergeTies(notes) {
  const out = [], open = new Map();
  for (const n of [...notes].sort((a, b) => a.q - b.q || a.pitch - b.pitch)) {
    const key = n.pitch + '|' + n.voice, prev = open.get(key), stop = n.tieStop; delete n.tieStop;
    if (stop && prev && Math.abs(prev.q + prev.dur - n.q) < 1e-3) { prev.dur += n.dur; continue; }
    out.push(n); open.set(key, n);
  }
  return out;
}

export function parseMusicXmlText(text, name = '') {
  const root = parseXml(text);
  if (root.tag === 'score-timewise') throw new ScoreError('MusicXML "timewise" no admitido; expórtalo como partwise');
  if (root.tag !== 'score-partwise') throw new ScoreError('No es una partitura MusicXML');
  const title = (root.textOf('work/work-title') || root.textOf('movement-title') || name || '').trim();
  const score = newScore(title, 'musicxml');
  const names = {}, programs = {};
  for (const sp of root.iter('score-part')) {
    names[sp.get('id')] = (sp.textOf('part-name') || sp.get('id') || '').trim();
    const prog = sp.deep('midi-program'); if (prog && /^\d+$/.test(prog.text)) programs[sp.get('id')] = +prog.text - 1;
  }
  let first = true;
  for (const part of root.findAll('part')) {
    const pid = part.get('id'); const raw = [];
    let divisions = 1, transpose = 0, tab = false, beats = 4, btype = 4; const tuning = {}; let capo = 0;
    for (const m of part.findAll('measure')) {
      const info = { label: m.get('number') || String(raw.length + 1), implicit: m.get('implicit') === 'yes', repeatFwd: false, repeatBwd: false, repeatTimes: 2, endings: new Set(), events: [], tempos: [], marks: [], harmony: [] };
      for (const bl of m.findAll('barline')) {
        const rep = bl.find('repeat');
        if (rep) { if (rep.get('direction') === 'forward') info.repeatFwd = true; else if (rep.get('direction') === 'backward') { info.repeatBwd = true; info.repeatTimes = parseInt(rep.get('times') || '2', 10) || 2; } }
        const end = bl.find('ending'); if (end && end.get('type') === 'start') for (const x of endingNumbers(end.get('number'))) info.endings.add(x);
      }
      let cur = 0, maxpos = 0, lastStart = 0;
      for (const el of m.children) {
        if (el.tag === 'attributes') {
          divisions = num(el, 'divisions', divisions) || divisions;
          if (el.find('time')) { beats = num(el, 'time/beats', beats, s => parseInt(s.split('+')[0], 10)); btype = num(el, 'time/beat-type', btype, s => parseInt(s, 10)); }
          const tr = el.find('transpose'); if (tr) transpose = (num(tr, 'chromatic', 0) || 0) + 12 * (num(tr, 'octave-change', 0) || 0);
          for (const cl of el.findAll('clef')) if ((cl.textOf('sign') || '').toUpperCase() === 'TAB') tab = true;
          const sd = el.find('staff-details');
          if (sd) { for (const st of sd.findAll('staff-tuning')) { const line = parseInt(st.get('line') || '0', 10), stp = st.textOf('tuning-step'), oc = num(st, 'tuning-octave', null, s => parseInt(s, 10)); if (stp in STEP && oc != null) tuning[line] = (oc + 1) * 12 + STEP[stp] + (num(st, 'tuning-alter', 0) || 0); } capo = num(sd, 'capo', capo) || 0; }
        } else if (el.tag === 'direction' || el.tag === 'sound') {
          const snd = el.tag === 'sound' ? el : el.find('sound');
          let t = snd && snd.get('tempo') ? parseFloat(snd.get('tempo')) : NaN;
          if (!Number.isFinite(t) && el.tag === 'direction') {
            const pm = el.deep('per-minute'), unit = ((el.deep('beat-unit') || {}).text || 'quarter').trim();
            if (pm && pm.text) { const v = parseFloat((pm.text.match(/[\d.]+/) || [])[0]); if (Number.isFinite(v)) t = v * ({ half: 2, eighth: .5, whole: 4, '16th': .25 }[unit] || 1) * (el.deep('beat-unit-dot') ? 1.5 : 1); }
          }
          if (t >= 10 && t <= 400) info.tempos.push([cur / divisions, t]);
          if (el.tag === 'direction') { const w = el.deep('words') || el.deep('rehearsal'); if (w && w.text) info.marks.push(w.text.trim()); }
        } else if (el.tag === 'harmony') {
          const step = (el.textOf('root/root-step') || '').trim();
          if (step in STEP) {
            const alt = num(el, 'root/root-alter', 0) || 0, kindEl = el.find('kind'), kind = kindEl ? (kindEl.get('text') ?? KIND_SUFFIX[(kindEl.text || '').trim()] ?? '') : '';
            const bassStep = (el.textOf('bass/bass-step') || '').trim(), bassAlt = num(el, 'bass/bass-alter', 0) || 0;
            info.harmony.push({ q: cur / divisions, name: step + (alt > 0 ? '#' : alt < 0 ? 'b' : '') + kind + (bassStep in STEP ? '/' + bassStep + (bassAlt > 0 ? '#' : bassAlt < 0 ? 'b' : '') : '') });
          }
        } else if (el.tag === 'backup') { cur = Math.max(0, cur - (num(el, 'duration', 0) || 0)); }
        else if (el.tag === 'forward') { cur += num(el, 'duration', 0) || 0; maxpos = Math.max(maxpos, cur); }
        else if (el.tag === 'note') {
          const dur = num(el, 'duration', 0) || 0, chord = !!el.find('chord'), grace = !!el.find('grace');
          if (el.find('cue')) continue;
          const start = chord ? lastStart : cur;
          if (!chord && !grace) { cur += dur; maxpos = Math.max(maxpos, cur); }
          lastStart = start;
          const p = el.find('pitch'); if (!p || el.find('rest')) continue;
          const stp = (p.textOf('step') || '').trim(); if (!(stp in STEP)) continue;
          const pitch = Math.round((num(p, 'octave', 4, s => parseInt(s, 10)) + 1) * 12 + STEP[stp] + (num(p, 'alter', 0) || 0)) + transpose;
          const tech = []; const techn = el.find('notations/technical'); let string = null, fret = null;
          if (techn) { string = num(techn, 'string', null, s => parseInt(s, 10)); fret = num(techn, 'fret', null, s => parseInt(s, 10)); for (const t of ['hammer-on', 'pull-off', 'bend', 'harmonic', 'tap']) if (techn.find(t)) tech.push(t); }
          const nots = el.find('notations'); if (nots && (nots.find('slide') || nots.find('glissando'))) tech.push('slide');
          if ((el.textOf('notehead') || '').trim() === 'x') tech.push('dead');
          if (grace) tech.push('grace');
          const note = { q: start / divisions, dur: grace ? 0.0625 : dur / divisions, pitch, string, fret, tech, voice: el.textOf('voice') || '1' };
          if (el.findAll('tie').some(t => t.get('type') === 'stop')) note.tieStop = true;
          info.events.push(note);
        }
      }
      info.len = info.implicit ? Math.max(maxpos / divisions, 0.25) : beats * 4 / btype;
      info.num = beats; info.den = btype; raw.push(info);
    }
    const order = unroll(raw); const notes = [], measures = []; let q = 0;
    const times = new Map(); for (const [mi] of order) times.set(mi, (times.get(mi) || 0) + 1);
    order.forEach(([mi, passno], idx) => {
      const m = raw[mi];
      measures.push({ n: idx + 1, label: m.label + (times.get(mi) > 1 ? '·' + passno : ''), q, len: m.len, num: m.num, den: m.den, marks: passno === 1 ? m.marks : [] });
      for (const ev of m.events) notes.push({ ...ev, q: q + ev.q });
      if (first) { for (const [tq, bpm] of m.tempos) score.tempos.push([q + tq, bpm]); for (const h of m.harmony) (score.harmony ||= []).push({ q: q + h.q, name: h.name }); }
      q += m.len;
    });
    if (first) { score.measures = measures; score.sigs = measures.map(mm => [mm.q, mm.num, mm.den]); first = false; }
    score.parts.push({ id: pid, name: names[pid] || pid, program: programs[pid] ?? null, notes: mergeTies(notes), tab, tuning: Object.keys(tuning).length ? Object.keys(tuning).sort((a, b) => a - b).map(k => tuning[k]) : null, capo });
  }
  return finish(score);
}

// ------------------------------------------------------------------ entrada
export async function parseScore(bytes, filename = '') {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!u8.length) throw new ScoreError('Archivo vacío');
  if (u8.length > MAX_BYTES) throw new ScoreError('Partitura demasiado grande (máx. 20 MB)');
  const low = filename.toLowerCase(), stem = filename.replace(/\.[^.]+$/, '');
  const ext = (low.match(/\.[^.]+$/) || [''])[0];
  if (readers.has(ext)) return finish(await readers.get(ext)(u8, stem));
  const head = String.fromCharCode(...u8.subarray(0, 4));
  if (ext === '.mid' || ext === '.midi' || head === 'MThd') return parseMidi(u8, stem);
  const gpSig = String.fromCharCode(...u8.subarray(1, 19));
  if (GP_EXTENSIONS.includes(ext) || head === 'BCFZ' || head === 'BCFS' || gpSig === 'FICHIER GUITAR PRO' || gpSig === 'FICHIER GUITARE PR') {
    if (head.startsWith('PK') && !GP_EXTENSIONS.includes(ext)) { /* zip sin extensión GP: se prueba como .mxl abajo */ }
    else { const { parseGuitarPro } = await import('./vivo-gp.js?v=vivo-4'); return finish(await parseGuitarPro(u8, stem)); }
  }
  if (head.startsWith('PK')) {
    const z = await unzipBytes(u8); let path = null;
    if (z.names.includes('META-INF/container.xml')) { const c = parseXml(new TextDecoder().decode(await z.read('META-INF/container.xml'))); const rf = c.deep('rootfile'); path = rf && rf.get('full-path'); }
    path = path || z.names.find(n => /\.(xml|musicxml)$/i.test(n) && !n.startsWith('META-INF'));
    if (!path) throw new ScoreError('El .mxl no contiene una partitura');
    return parseMusicXmlText(new TextDecoder().decode(await z.read(path)), stem);
  }
  const text = new TextDecoder().decode(u8);
  if (['.musicxml', '.xml'].includes(ext) || text.slice(0, 4096).includes('<score-partwise')) return parseMusicXmlText(text, stem);
  throw new ScoreError('Formato no reconocido: usa Guitar Pro (.gp, .gpx, .gp3, .gp4, .gp5), MusicXML (.musicxml, .mxl) o MIDI (.mid)');
}

export function tempoAt(score, q) { let bpm = score.tempos[0][1]; for (const [tq, b] of score.tempos) if (tq <= q + 1e-9) bpm = b; return bpm; }
export function qToSeconds(score, q) {
  let t = 0, lastQ = 0, bpm = score.tempos[0][1];
  for (const [tq, b] of score.tempos.slice(1)) { if (tq >= q) break; t += (tq - lastQ) * 60 / bpm; lastQ = tq; bpm = b; }
  return t + (q - lastQ) * 60 / bpm;
}
/** Medida (índice 0-based en orden de ejecución) que contiene la negra q. */
export function measureAt(score, q) { const ms = score.measures; let lo = 0, hi = ms.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ms[mid].q <= q + 1e-6) lo = mid; else hi = mid - 1; } return lo; }
