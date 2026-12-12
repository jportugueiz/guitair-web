// GuitAIr · Modo Vivo · lector propio de Guitar Pro (.gp3, .gp4, .gp5, .gpx, .gp). Gemelo de
// app/practice/guitarpro.py (mismas reglas, mismas pruebas). Sin dependencias ni DOM.
//  * GP3/GP4/GP5: binario little-endian.
//  * GPX (GP6): contenedor BCFZ (compresión por bits) o BCFS, sistema de archivos en sectores de 4 KiB → score.gpif.
//  * GP (GP7/8): ZIP → Content/score.gpif.
// Devuelve el modelo común de vivo-score.js: notas en negras con altura SONORA, cuerda (1 = la más aguda)
// y traste, repeticiones/casillas/D.C./D.S./Coda/Fine desplegadas, marcas de sección y mapa de tempo.

import { parseXml, unzipBytes, ScoreError } from './vivo-score.js?v=vivo-2';

const MAX_BYTES = 20 * 1024 * 1024, MAX_NOTES = 60000, MAX_ORDER = 20000;
const TARGETS = ['Coda', 'DoubleCoda', 'Segno', 'SegnoSegno', 'Fine'];
const JUMPS = ['DaCapo', 'DaCapoAlCoda', 'DaCapoAlDoubleCoda', 'DaCapoAlFine', 'DaSegno', 'DaSegnoAlCoda', 'DaSegnoAlDoubleCoda', 'DaSegnoAlFine',
  'DaSegnoSegno', 'DaSegnoSegnoAlCoda', 'DaSegnoSegnoAlDoubleCoda', 'DaSegnoSegnoAlFine', 'DaCoda', 'DaDoubleCoda'];
const TUPLET = { 3: [3, 2], 5: [5, 4], 6: [6, 4], 7: [7, 4], 9: [9, 8], 10: [10, 8], 11: [11, 8], 12: [12, 8], 13: [13, 8] };
const err = m => new ScoreError(m);

// ============================================================================ binario GP3-GP5
class Reader {
  constructor(u8) { this.d = u8; this.v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = 0; }
  need(n) { if (this.p + n > this.d.length) throw err('Archivo Guitar Pro truncado o dañado'); const p = this.p; this.p += n; return p; }
  i8() { return this.v.getInt8(this.need(1)); }
  u8() { return this.v.getUint8(this.need(1)); }
  i16() { return this.v.getInt16(this.need(2), true); }
  i32() { return this.v.getInt32(this.need(4), true); }
  f64() { return this.v.getFloat64(this.need(8), true); }
  bool() { return this.u8() !== 0; }
  skip(n) { this.need(n); }
  bstr(size) { const n = this.u8(), p = this.need(size); return latin(this.d.subarray(p, p + Math.min(n, size))); }
  istr() { const n = this.i32(); if (n < 0 || n > 1 << 20) throw err('Archivo Guitar Pro dañado (cadena)'); const p = this.need(n); return latin(this.d.subarray(p, p + n)); }
  ibstr() { const n = this.i32(); if (n < 0 || n > 1 << 16) throw err('Archivo Guitar Pro dañado (cadena)'); return n === 0 ? '' : this.bstr(n - 1); }
}
const CP1252 = { 0x80: '€', 0x8a: 'Š', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x96: '–', 0x97: '—', 0x9a: 'š', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ' };
function latin(b) { let s = ''; for (const c of b) s += CP1252[c] || String.fromCharCode(c); return s; }
const vgt = (a, b) => a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];
const veq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

function parseGp345(u8, name) {
  const r = new Reader(u8);
  const version = r.bstr(30), m = version.match(/v(\d)\.(\d)(\d)/);
  if (!m || !/^FICHIER GUITARE? PRO/.test(version)) throw err(version.startsWith('CLIPBOARD') ? 'Portapapeles de Guitar Pro: guarda la canción como archivo' : 'No es un archivo Guitar Pro 3, 4 o 5');
  const major = +m[1], vt = [+m[1], +m[2], +m[3]];
  if (![3, 4, 5].includes(major)) throw err('Versión de Guitar Pro no admitida: ' + version);
  const v500 = veq(vt, [5, 0, 0]), after500 = vgt(vt, [5, 0, 0]);
  const info = []; for (let i = 0; i < (major === 5 ? 9 : 8); i++) info.push(r.ibstr());
  const title = info[0].trim();
  for (let i = r.i32(); i > 0; i--) r.ibstr();
  if (major < 5) r.bool();
  if (major >= 4) { r.i32(); for (let i = 0; i < 5; i++) { r.i32(); r.istr(); } }
  if (major === 5) {
    if (after500) { r.i32(); r.i32(); r.skip(11); }
    r.skip(30); for (let i = 0; i < 10; i++) r.ibstr();
    r.ibstr();
  }
  const tempo = r.i32();
  if (major === 5 && after500) r.bool();
  if (major === 5) { r.i8(); r.i32(); } else { r.i32(); if (major === 4) r.i8(); }
  const channels = []; for (let i = 0; i < 64; i++) { channels.push(r.i32()); r.skip(8); }
  const targets = new Map(), jumps = new Map();
  if (major === 5) {
    for (const t of TARGETS) { const v = r.i16(); if (v > 0) { if (!targets.has(v - 1)) targets.set(v - 1, new Set()); targets.get(v - 1).add(t); } }
    for (const j of JUMPS) { const v = r.i16(); if (v > 0) jumps.set(v - 1, j); }
    r.i32();
  }
  const nMeas = r.i32(), nTracks = r.i32();
  if (!(nMeas > 0 && nMeas < 10000 && nTracks > 0 && nTracks < 128)) throw err('Archivo Guitar Pro dañado (cabecera)');
  const heads = []; let num = 4, den = 4;
  for (let i = 0; i < nMeas; i++) {
    if (major === 5 && i > 0) r.skip(1);
    const fl = r.u8();
    if (fl & 0x01) num = r.i8();
    if (fl & 0x02) den = r.i8();
    const h = { num, den, repeatFwd: !!(fl & 0x04), repeatTimes: 0, endings: new Set(), marks: [], targets: targets.get(i) || new Set(), jump: jumps.get(i) || null, altMask: 0 };
    let alt = 0;
    if (fl & 0x08) { const v = r.i8(); h.repeatTimes = major === 5 ? v : v + 1; }
    if (major < 5 && (fl & 0x10)) { const v = r.u8(); let prev = 0; for (let k = heads.length - 1; k >= 0; k--) { if (heads[k].repeatFwd) break; prev |= heads[k].altMask; } alt = ((1 << v) - 1) ^ prev; }
    if (fl & 0x20) { const mk = r.ibstr(); r.skip(4); if (mk.trim()) h.marks.push(mk.trim()); }
    if (fl & 0x40) { r.i8(); r.i8(); }
    if (major === 5 && (fl & 0x10)) alt = r.u8();
    if (major === 5) { if (fl & 0x03) r.skip(4); if (!(fl & 0x10)) r.skip(1); r.u8(); }
    h.altMask = alt; for (let k = 0; k < 8; k++) if ((alt >> k) & 1) h.endings.add(k + 1);
    heads.push(h);
  }
  const tracks = [];
  for (let t = 0; t < nTracks; t++) {
    if (major === 5 && (t === 0 || v500)) r.skip(1);
    const fl = r.u8(), tname = r.bstr(40).trim(), nstr = r.i32();
    const tun = []; for (let i = 0; i < 7; i++) tun.push(r.i32()); tun.length = Math.max(0, Math.min(7, nstr));
    r.i32(); const ch = r.i32() - 1; r.i32(); r.i32(); const capo = r.i32(); r.skip(4);
    if (major === 5) {
      r.i16(); r.u8(); r.u8(); r.u8(); r.i32(); r.i32(); r.i32(); r.skip(12);
      r.i32(); r.i32(); r.i32(); if (v500) { r.i16(); r.skip(1); } else r.i32();
      if (after500) { r.skip(4); r.ibstr(); r.ibstr(); }
    }
    tracks.push({ id: 'T' + (t + 1), name: tname || 'Pista ' + (t + 1), program: ch >= 0 && ch < 64 ? channels[ch] : null, tuning: tun, capo: Math.max(0, capo), perc: !!(fl & 0x01) || ch === 9, bars: [], tab: true });
  }
  if (major === 5) r.skip(v500 ? 2 : 1);
  const tempos = [], harmony = [], lastFret = new Map();
  heads.forEach((h, mi) => {
    tracks.forEach((tr, ti) => {
      const events = [];
      for (let v = 0; v < (major === 5 ? 2 : 1); v++) { let q = 0; for (let n = r.i32(); n > 0; n--) q += gpBeat(r, major, vt, tr, mi, q, v, events, tempos, ti === 0 ? harmony : null, lastFret); }
      if (major === 5 && r.p < r.d.length) r.u8();
      tr.bars.push(events);
    });
  });
  return assemble(title || name, heads, tracks, tempo, tempos, harmony);
}

function gpBeat(r, major, vt, tr, mi, q, voice, events, tempos, harmony, lastFret) {
  const fl = r.u8(), status = fl & 0x40 ? r.u8() : 1, dv = r.i8();
  let len = dv >= -2 && dv <= 6 ? 4 / (1 << (dv + 2)) : 1;
  if (fl & 0x01) len *= 1.5;
  if (fl & 0x20) { const [en, ti] = TUPLET[r.i32()] || [1, 1]; len *= ti / en; }
  if (fl & 0x02) { const nm = gpChord(r, major); if (harmony && nm) harmony.push([mi, q, nm]); }
  if (fl & 0x04) r.ibstr();
  let beatHarm = null;
  if (fl & 0x08) beatHarm = gpBeatEffects(r, major);
  if (fl & 0x10) { const bpm = gpMixTable(r, major, vt); if (bpm != null && bpm >= 20 && bpm <= 400) tempos.push([mi, q, bpm]); }
  const sflags = r.u8();
  for (let s = 1; s <= tr.tuning.length; s++) if (sflags & (1 << (7 - s))) gpNote(r, major, tr, s, q, len, voice, events, status, lastFret, beatHarm);
  if (major === 5) { const f2 = r.i16(); if (f2 & 0x800) r.u8(); }
  return status === 0 ? 0 : len;
}

function gpChord(r, major) {
  if (!r.bool()) { const nm = r.ibstr(); if (r.i32()) for (let i = 0; i < 6; i++) r.i32(); return nm.trim(); }
  if (major === 3) {
    r.bool(); r.skip(3); for (let i = 0; i < 5; i++) r.i32(); r.bool(); const nm = r.bstr(22);
    for (let i = 0; i < 3; i++) r.i32(); r.i32(); for (let i = 0; i < 6; i++) r.i32(); r.i32(); for (let i = 0; i < 6; i++) r.i32(); r.skip(8);
    return nm.trim();
  }
  r.bool(); r.skip(3); r.u8(); r.u8(); r.u8(); r.i32(); r.i32(); r.bool(); const nm = r.bstr(22);
  r.u8(); r.u8(); r.u8(); r.i32(); for (let i = 0; i < 7; i++) r.i32(); r.u8(); r.skip(15); r.skip(8); r.skip(7); r.bool();
  return nm.trim();
}
function gpBend(r) { r.i8(); r.i32(); const n = r.i32(); if (n < 0 || n > 1000) throw err('Archivo Guitar Pro dañado (bend)'); r.skip(9 * n); }
function gpBeatEffects(r, major) {
  if (major === 3) { const f1 = r.u8(); if (f1 & 0x20) { r.u8(); r.i32(); } if (f1 & 0x40) { r.i8(); r.i8(); } return f1 & 0x04 ? 'natural' : f1 & 0x08 ? 'artificial' : null; }
  const f1 = r.i8(), f2 = r.i8();
  if (f1 & 0x20) r.i8();
  if (f2 & 0x04) gpBend(r);
  if (f1 & 0x40) { r.i8(); r.i8(); }
  if (f2 & 0x02) r.i8();
  return null;
}
function gpMixTable(r, major, vt) {
  const after500 = vgt(vt, [5, 0, 0]), v500 = veq(vt, [5, 0, 0]);
  r.i8();
  if (major === 5) { r.i32(); r.i32(); r.i32(); if (v500) { r.i16(); r.skip(1); r.skip(1); } else r.i32(); }
  const vals = []; for (let i = 0; i < 6; i++) vals.push(r.i8());
  if (major === 5) r.ibstr();
  const tempo = r.i32();
  for (const v of vals) if (v >= 0) r.i8();
  if (tempo >= 0) { r.i8(); if (major === 5 && after500) r.bool(); }
  if (major >= 4) r.i8();
  if (major === 5) { r.i8(); if (after500) { r.ibstr(); r.ibstr(); } }
  return tempo >= 0 ? tempo : null;
}
function gpNote(r, major, tr, s, q, len, voice, events, status, lastFret, beatHarm) {
  const fl = r.u8(), ntype = fl & 0x20 ? r.u8() : 1, tech = [];
  if (fl & 0x04) tech.push('ghost');
  if (major < 5 && (fl & 0x01)) { r.i8(); r.i8(); }
  if (fl & 0x10) r.i8();
  let fret = null;
  if (fl & 0x20) fret = r.i8();
  if (fl & 0x80) { r.i8(); r.i8(); }
  if (major === 5) { if (fl & 0x01) r.f64(); r.u8(); }
  let grace = null, harm = null;
  if (fl & 0x08) { const e = gpNoteEffects(r, major); tech.push(...e.tech); grace = e.grace; harm = e.harm; }
  if (beatHarm) { tech.push('harmonic'); harm = harm || beatHarm; }
  const key = tr.id + ':' + voice + ':' + s;
  if (ntype === 2) fret = lastFret.has(key) ? lastFret.get(key) : (fret ?? 0);
  if (fret == null || fret < 0 || fret > 99) fret = 0;
  lastFret.set(key, fret);
  if (status === 0) return;
  if (ntype === 3) tech.push('dead');
  const open = tr.tuning[s - 1] + tr.capo; let pitch = open + fret;
  if (harm === 'natural' && harmOffset(fret) != null) pitch = open + harmOffset(fret);
  else if (harm === 'artificial' || harm === 'artificial15') pitch = open + fret + (harm === 'artificial15' ? 24 : 12);
  if (grace && ntype !== 2) events.push({ q: grace[1] ? q : Math.max(0, q - 0.125), dur: 0.125, pitch: open + grace[0], string: s, fret: grace[0], tech: ['grace'], voice: String(voice + 1), tieStop: false });
  events.push({ q, dur: len, pitch, string: s, fret, tech: [...new Set(tech)].sort(), voice: String(voice + 1), tieStop: ntype === 2 });
}
function gpGrace(r, major) {
  if (major === 5) { const fret = r.u8(); r.u8(); r.u8(); r.u8(); const fl = r.u8(); return fl & 1 ? null : [fret, !!(fl & 2)]; }
  const fret = r.i8(); r.u8(); r.u8(); r.i8(); return fret < 0 ? null : [fret, false];
}
function gpNoteEffects(r, major) {
  const tech = []; let grace = null, harm = null;
  if (major === 3) {
    const f1 = r.u8();
    if (f1 & 0x02) tech.push('hammer-on');
    if (f1 & 0x01) { gpBend(r); tech.push('bend'); }
    if (f1 & 0x10) grace = gpGrace(r, major);
    if (f1 & 0x04) tech.push('slide');
    return { tech, grace, harm };
  }
  const f1 = r.i8(), f2 = r.i8();
  if (f1 & 0x02) tech.push('hammer-on');
  if (f1 & 0x01) { gpBend(r); tech.push('bend'); }
  if (f1 & 0x10) grace = gpGrace(r, major);
  if (f2 & 0x04) r.i8();
  if (f2 & 0x08) { if (major === 5) r.u8(); else r.i8(); tech.push('slide'); }
  if (f2 & 0x10) { const ht = r.i8(); if (ht === 1) harm = 'natural'; else if ((major === 5 && ht === 2) || (major === 4 && (ht === 15 || ht === 22))) harm = 'artificial'; else if (major === 4 && ht === 17) harm = 'artificial15'; if (major === 5) { if (ht === 2) { r.u8(); r.i8(); r.u8(); } else if (ht === 3) r.u8(); } tech.push('harmonic'); }
  if (f2 & 0x20) { r.i8(); r.i8(); }
  if (f2 & 0x01) tech.push('staccato');
  if (f2 & 0x02) tech.push('palm-mute');
  return { tech, grace, harm };
}

// ============================================================================ GPX (BCFZ/BCFS) y GP (zip)
function bcfz(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), expected = dv.getInt32(4, true);
  if (expected <= 0 || expected > MAX_BYTES * 5) throw err('Archivo .gpx dañado');
  const out = new Uint8Array(expected); let n = 0, p = 8, bit = 8, cur = 0;
  const b1 = () => { if (bit >= 8) { if (p >= u8.length) throw 0; cur = u8[p++]; bit = 0; } return (cur >> (7 - bit++)) & 1; };
  const bits = k => { let v = 0; for (let i = 0; i < k; i++) v = (v << 1) | b1(); return v; };
  const rev = k => { let v = 0; for (let i = 0; i < k; i++) v |= b1() << i; return v; };
  try {
    while (n < expected) {
      if (b1()) {
        const ws = bits(4), off = rev(ws), size = rev(ws), src = n - off;
        if (src < 0 || off <= 0) throw err('Archivo .gpx dañado (compresión)');
        const k = Math.min(off, size, expected - n); for (let i = 0; i < k; i++) out[n++] = out[src + i];
      } else { for (let k = rev(2); k > 0 && n < expected; k--) out[n++] = bits(8); }
    }
  } catch (e) { if (e !== 0) throw e; }
  return out.subarray(0, n);
}
function bcfsFiles(fs) {
  const dv = new DataView(fs.buffer, fs.byteOffset, fs.byteLength), files = new Map(), SEC = 0x1000; let off = SEC;
  while (off + 3 < fs.length) {
    if (dv.getInt32(off, true) === 2) {
      let e = off + 4; while (e < off + 4 + 127 && fs[e]) e++;
      const name = new TextDecoder().decode(fs.subarray(off + 4, e)), size = dv.getInt32(off + 0x8c, true), ptr = off + 0x94, chunks = [];
      for (let k = 0; ptr + 4 * k + 4 <= fs.length; k++) { const s = dv.getInt32(ptr + 4 * k, true); if (s === 0) break; off = s * SEC; chunks.push(fs.subarray(off, off + SEC)); }
      const all = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      files.set(name, all.subarray(0, Math.max(0, size)));
    }
    off += SEC;
  }
  return files;
}
async function gpifBytes(u8) {
  const head = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  let files;
  if (head === 'BCFZ') files = bcfsFiles(bcfz(u8).subarray(4));
  else if (head === 'BCFS') files = bcfsFiles(u8.subarray(4));
  else if (head.startsWith('PK')) {
    const z = await unzipBytes(u8), path = z.names.find(n => n.toLowerCase().endsWith('score.gpif'));
    if (!path) throw err('El .gp no contiene score.gpif');
    return await z.read(path);
  } else throw err('No es un archivo Guitar Pro 6/7/8');
  for (const [k, v] of files) if (k.toLowerCase().endsWith('score.gpif')) return v;
  throw err('El .gpx no contiene score.gpif');
}

// armónicos naturales: traste del armónico → semitonos sobre la cuerda al aire (sonido real)
const HARM = [[12, 12], [7, 19], [19, 19], [5, 24], [24, 24], [4, 28], [9, 28], [16, 28], [3.2, 31], [2.7, 34], [2.4, 36]];
const harmOffset = v => { for (const [k, o] of HARM) if (Math.abs(v - k) < 0.05) return o; return null; };
const NOTE_VALUE = { Whole: 4, Half: 2, Quarter: 1, Eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125, '256th': 0.015625 };
const TEMPO_UNIT = { 1: 0.5, 2: 1, 3: 1.5, 4: 2, 5: 3 };
const ids = t => (t || '').trim().split(/\s+/).filter(Boolean).map(Number);
const txt = (el, path) => (el.textOf(path) || '').trim();

function parseGpif(text, name) {
  if (/<!ENTITY/i.test(text.slice(0, 4096))) throw err('score.gpif con entidades: no admitido');
  const root = parseXml(text);
  if (root.tag !== 'GPIF') throw err('score.gpif inválido');
  const byId = (sec, tag) => { const m = new Map(), s = root.find(sec); if (s) for (const e of s.findAll(tag)) m.set(e.get('id'), e); return m; };
  const bars = byId('Bars', 'Bar'), voices = byId('Voices', 'Voice'), beats = byId('Beats', 'Beat'), notes = byId('Notes', 'Note'), rhythms = byId('Rhythms', 'Rhythm');
  const tracks = [];
  (root.find('Tracks')?.findAll('Track') || []).forEach((t, i) => {
    let tun = null, capo = 0;
    for (const p of t.iter('Property')) {
      if (p.get('name') === 'Tuning' && !tun) tun = ids(p.textOf('Pitches'));
      else if (p.get('name') === 'CapoFret') capo = parseInt(p.textOf('Fret') || '0', 10) || 0;
    }
    const prog = txt(t, 'GeneralMidi/Program') || txt(t, 'Sounds/Sound/MIDI/Program');
    const perc = txt(t, 'InstrumentSet/Type').toLowerCase().includes('drum') || txt(t, 'GeneralMidi/PrimaryChannel') === '9';
    tun = tun || [];
    tracks.push({ id: 'T' + (i + 1), name: txt(t, 'Name') || 'Pista ' + (i + 1), program: /^-?\d+$/.test(prog) ? +prog : null, tuning: [...tun].reverse(), capo: Math.max(0, capo), perc, bars: [], tab: tun.length > 0 });
  });
  const heads = [];
  for (const mb of root.find('MasterBars')?.findAll('MasterBar') || []) {
    const tm = (txt(mb, 'Time') || '4/4').split('/'); const num = parseInt(tm[0], 10) || 4, den = parseInt(tm[1], 10) || 4;
    const rep = mb.find('Repeat'), end = rep && rep.get('end') === 'true';
    const h = { num, den, repeatFwd: !!rep && rep.get('start') === 'true', repeatTimes: end ? Math.max(2, parseInt(rep.get('count') || '2', 10) || 2) : 0, endings: new Set(ids(mb.textOf('AlternateEndings'))), marks: [], targets: new Set(), jump: null, barIds: ids(mb.textOf('Bars')) };
    const sec = mb.find('Section'); if (sec) { const s = txt(sec, 'Text') || txt(sec, 'Letter'); if (s) h.marks.push(s); }
    const dirs = mb.find('Directions');
    if (dirs) { for (const d of dirs.findAll('Target')) if (TARGETS.includes(d.text.trim())) h.targets.add(d.text.trim()); for (const d of dirs.findAll('Jump')) if (JUMPS.includes(d.text.trim())) h.jump = d.text.trim(); }
    heads.push(h);
  }
  heads.forEach(h => tracks.forEach((tr, ti) => {
    const events = [], bar = bars.get(String(h.barIds[ti] ?? -1));
    if (bar) ids(bar.textOf('Voices')).forEach((vid, vn) => {
      const voice = voices.get(String(vid)); if (vid < 0 || !voice) return;
      let q = 0;
      for (const bid of ids(voice.textOf('Beats'))) {
        const b = beats.get(String(bid)); if (!b) continue;
        const rh = rhythms.get(b.find('Rhythm')?.get('ref')); let len = 1;
        if (rh) {
          len = NOTE_VALUE[txt(rh, 'NoteValue') || 'Quarter'] ?? 1;
          const dot = rh.find('AugmentationDot'); if (dot) len *= 2 - 0.5 ** (parseInt(dot.get('count') || '1', 10) || 1);
          const tp = rh.find('PrimaryTuplet'); if (tp) { const n = +tp.get('num'), d = +tp.get('den'); if (n > 0 && d > 0) len *= d / n; }
        }
        const gtype = txt(b, 'GraceNotes'), grace = !!gtype, gq = gtype === 'OnBeat' ? q : Math.max(0, q - 0.125);
        for (const nid of ids(b.textOf('Notes'))) {
          const n = notes.get(String(nid)); if (!n) continue;
          const ev = gpifNote(n, tr, grace ? gq : q, grace ? 0.125 : len, vn);
          if (ev) { if (grace) ev.tech = [...new Set([...ev.tech, 'grace'])].sort(); events.push(ev); }
        }
        if (!grace) q += len;
      }
    });
    tr.bars.push(events);
  }));
  const tempos = []; let tempo0 = 120;
  for (const a of root.find('MasterTrack/Automations')?.findAll('Automation') || []) {
    if (txt(a, 'Type') !== 'Tempo') continue;
    const parts = txt(a, 'Value').split(/\s+/), bpm = parseFloat(parts[0]) * (TEMPO_UNIT[parts[1] || '2'] ?? 1);
    const bi = parseInt(txt(a, 'Bar') || '0', 10), pos = parseFloat(txt(a, 'Position') || '0');
    if (!(bpm >= 10 && bpm <= 400) || !(bi >= 0 && bi < Math.max(1, heads.length)) || !Number.isFinite(pos)) continue;
    const h = heads[bi] || { num: 4, den: 4 }; tempos.push([bi, pos * h.num * 4 / h.den, bpm]);
  }
  tempos.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  if (tempos.length && tempos[0][0] === 0 && tempos[0][1] === 0) tempo0 = tempos[0][2];
  return assemble(txt(root, 'Score/Title') || name, heads, tracks, tempo0, tempos, []);
}

function gpifNote(n, tr, q, len, vn) {
  const props = new Map(); for (const p of n.find('Properties')?.findAll('Property') || []) props.set(p.get('name'), p);
  const tie = n.find('Tie'), tieStop = !!tie && tie.get('destination') === 'true';
  const iv = (p, tag) => { const s = (p.textOf(tag) || '').trim(); return /^-?\d+$/.test(s) ? +s : null; };
  let string = null, fret = null, pitch = null;
  if (props.has('String') && props.has('Fret') && tr.tuning.length) {
    const si = iv(props.get('String'), 'String'); fret = iv(props.get('Fret'), 'Fret'); const ns = tr.tuning.length;
    if (si != null && fret != null && si >= 0 && si < ns) {
      string = ns - si; const open = tr.tuning[string - 1] + tr.capo; pitch = open + fret;
      const htype = props.has('HarmonicType') ? txt(props.get('HarmonicType'), 'HType') : '';
      const hval = props.has('HarmonicFret') ? parseFloat(txt(props.get('HarmonicFret'), 'HFret')) : fret, off = Number.isFinite(hval) ? harmOffset(hval) : null;
      if (htype === 'Natural' && off != null) pitch = open + off;
      else if (['Artificial', 'Pinch', 'Tap', 'Semi'].includes(htype) && off != null) pitch = open + fret + off;
    }
  }
  if (pitch == null && props.has('Midi')) pitch = iv(props.get('Midi'), 'Number');
  if (pitch == null && props.has('Tone') && props.has('Octave')) { const t = iv(props.get('Tone'), 'Step'), o = iv(props.get('Octave'), 'Number'); if (t != null && o != null) pitch = 12 * o + t; }
  if (pitch == null || pitch < 0 || pitch > 127) return null;
  const tech = [];
  for (const [k, tag] of [['Muted', 'dead'], ['HopoOrigin', 'hammer-on'], ['Slide', 'slide'], ['Bended', 'bend'], ['HarmonicType', 'harmonic'], ['PalmMuted', 'palm-mute'], ['Tapped', 'tap']]) if (props.has(k)) tech.push(tag);
  return { q, dur: len, pitch, string, fret, tech: [...new Set(tech)].sort(), voice: String(vn + 1), tieStop };
}

// ============================================================================ despliegue y modelo común
/** Orden de ejecución: repeticiones, casillas y saltos (D.C./D.S. al Fine/Coda, Da Coda). Tras un salto no
 *  se repite y en las casillas se toma la última (convención habitual). */
export function unrollGp(heads) {
  const n = heads.length, groupMax = new Array(n).fill(0);
  for (let i = 0; i < n;) { if (heads[i].endings.size) { let j = i; while (j < n && heads[j].endings.size) j++; let mx = 0; for (let k = i; k < j; k++) mx = Math.max(mx, ...heads[k].endings); for (let k = i; k < j; k++) groupMax[k] = mx; i = j; } else i++; }
  const find = t => { const k = heads.findIndex(h => h.targets.has(t)); return k < 0 ? null : k; };
  const order = [], taken = new Set(); let i = 0, start = 0, passno = 1, jumped = false, inVolta = false, mode = null;
  while (i >= 0 && i < n && order.length < MAX_ORDER) {
    const h = heads[i];
    if (h.repeatFwd && !jumped) { start = i; passno = 1; }
    jumped = false;
    if (h.endings.size) { inVolta = true; if ((mode && Math.max(...h.endings) !== groupMax[i]) || (!mode && !h.endings.has(passno))) { i++; continue; } }
    else if (inVolta) { inVolta = false; start = i; passno = 1; }
    order.push([i, passno]);
    if (mode === 'fine' && h.targets.has('Fine')) break;
    if ((mode === 'coda' || mode === 'doublecoda') && (h.jump === 'DaCoda' || h.jump === 'DaDoubleCoda')) {
      const tgt = find(h.jump === 'DaCoda' ? 'Coda' : 'DoubleCoda');
      if (tgt != null && tgt > i) { i = tgt; mode = 'done'; jumped = true; inVolta = false; continue; }
    }
    if (!mode && h.repeatTimes && passno < h.repeatTimes) { passno++; i = start; jumped = true; inVolta = false; continue; }
    if (h.repeatTimes) { start = i + 1; passno = 1; }
    const j = h.jump;
    if (j && j !== 'DaCoda' && j !== 'DaDoubleCoda' && !taken.has(i)) {
      taken.add(i);
      const tgt = j.startsWith('DaCapo') ? 0 : find(j.startsWith('DaSegnoSegno') ? 'SegnoSegno' : 'Segno');
      if (tgt != null) { mode = j.endsWith('AlFine') ? 'fine' : j.endsWith('AlDoubleCoda') ? 'doublecoda' : j.endsWith('AlCoda') ? 'coda' : 'plain'; i = tgt; start = tgt; passno = 1; jumped = true; inVolta = false; continue; }
    }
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

function assemble(title, heads, tracks, tempo0, tempos, harmony) {
  if (!heads.length) throw err('El archivo Guitar Pro no tiene compases');
  const order = unrollGp(heads), times = new Map(); for (const [mi] of order) times.set(mi, (times.get(mi) || 0) + 1);
  const lens = heads.map(h => h.num * 4 / h.den);
  const score = { title: title || '', format: 'guitarpro', parts: [], tempos: [[0, +tempo0 || 120]], sigs: [], measures: [], harmony: [] };
  let q = 0; const starts = [];
  order.forEach(([mi, passno], idx) => {
    const h = heads[mi];
    score.measures.push({ n: idx + 1, label: String(mi + 1) + (times.get(mi) > 1 ? '·' + passno : ''), q, len: lens[mi], num: h.num, den: h.den, marks: passno === 1 ? [...h.marks] : [] });
    for (const [bm, tq, bpm] of tempos) if (bm === mi && !(bm === 0 && tq === 0 && idx === 0)) score.tempos.push([q + tq, bpm]);
    for (const [bm, tq, nm] of harmony) if (bm === mi) score.harmony.push({ q: q + tq, name: nm });
    starts.push(q); q += lens[mi];
  });
  score.sigs = score.measures.map(m => [m.q, m.num, m.den]);
  let total = 0;
  for (const tr of tracks) {
    if (tr.perc) continue;
    let evs = []; order.forEach(([mi], k) => { for (const ev of tr.bars[mi] || []) evs.push({ ...ev, q: starts[k] + ev.q }); });
    evs = mergeTies(evs); total += evs.length;
    if (total > MAX_NOTES) throw err('Partitura demasiado grande');
    score.parts.push({ id: tr.id, name: tr.name, program: tr.program, notes: evs, tab: !!tr.tab, tuning: tr.tuning.length ? [...tr.tuning].reverse() : null, capo: tr.capo });
  }
  return score;
}

// ============================================================================ entrada
/** bytes de .gp3/.gp4/.gp5/.gpx/.gp → modelo común (sin finish(): lo aplica vivo-score.js). */
export async function parseGuitarPro(bytes, name = '') {
  try { return await parseGuitarProRaw(bytes, name); }
  catch (e) { if (e instanceof ScoreError) throw e; throw err('Archivo Guitar Pro dañado'); }   // DataView fuera de rango, etc.
}
async function parseGuitarProRaw(bytes, name) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!u8.length) throw err('Archivo vacío');
  if (u8.length > MAX_BYTES) throw err('Partitura demasiado grande (máx. 20 MB)');
  const head = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (head === 'BCFZ' || head === 'BCFS' || head.startsWith('PK')) return parseGpif(new TextDecoder().decode(await gpifBytes(u8)), name);
  const sig = String.fromCharCode(...u8.subarray(1, 19));
  if (u8.length > 31 && (sig === 'FICHIER GUITAR PRO' || sig === 'FICHIER GUITARE PR' || sig.startsWith('CLIPBOARD'))) return parseGp345(u8, name);
  throw err('No es un archivo Guitar Pro reconocible');
}
