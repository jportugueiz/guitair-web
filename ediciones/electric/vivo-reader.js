// GuitAIr · Modo Vivo · lectura guiada (SVG propio, sin librerías).
// Muestra el compás actual resaltado y los siguientes; la nota/acorde actual marcado; tablatura si la
// partitura trae cuerda/traste; cifrado (de <harmony> o deducido de las notas); nombre de la sección y
// los cambios de escena dentro de la propia partitura. Avanza con la POSICIÓN DEL SEGUIDOR, no con un
// reloj: si el músico se detiene, la partitura espera. Modo "acordes" para quien no lee pentagrama.
import { sectionRanges, guessChord, noteName } from './vivo-map.js?v=vivo-1';

const NS = 'http://www.w3.org/2000/svg';
const LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];      // C C# D D# E F F# G G# A A# B → índice diatónico
const SHARP = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const el = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };

export function createReader(root, { edition = 'electric', perRow = 4 } = {}) {
  const svg = el('svg', { class: 'reader-svg', role: 'img', 'aria-label': 'Partitura que sigue al músico' });
  root.append(svg);
  let map = null, ref = null, R = [], mode = 'partitura', start = -1, W = 1000, H = 250, cells = [], changes = new Map(), harmony = [];
  const bass = edition === 'bass';

  function setMap(m, r, sceneLabel) {
    map = m; ref = r; R = sectionRanges(m); start = -1;
    changes = new Map(); R.forEach((s, i) => { if (i > 0 && (s.scene?.presetId || (s.events || []).length)) changes.set(s.m0, { name: s.name, label: sceneLabel ? sceneLabel(i) : '' }); });
    harmony = (m.score.harmony || []).slice().sort((a, b) => a.q - b.q);
    if (!harmony.length) {                     // cifrado deducido de los acordes de la partitura (cuando cambia)
      let last = null;
      for (const e of r.events) if (e.kind === 'note' && e.notes.length > 1) { const n = guessChord(e.notesAll.map(x => x.pitch)); if (n && n !== last) { harmony.push({ q: e.q, name: n, guessed: true }); last = n; } }
    }
  }
  function setMode(m) { mode = m; start = -1; }

  // posición vertical en el pentagrama (clave de sol 8vb para guitarra, clave de fa 8vb para bajo)
  function staffStep(p) { const s = p + 12; const oct = Math.floor(s / 12), pc = ((s % 12) + 12) % 12; return oct * 7 + LETTER[pc]; }
  const BOTTOM = bass ? staffStep(43 - 12) : staffStep(64 - 12);   // línea inferior: Sol2 (fa) / Mi4 (sol)

  function render(first) {
    start = first; svg.replaceChildren(); cells = [];
    const rect = root.getBoundingClientRect(); W = Math.max(600, rect.width || 1000); H = Math.max(180, rect.height || 250);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const ms = map.score.measures, n = Math.min(perRow, ms.length - first);
    const mw = W / perRow, hasTab = map.score.notes.some(x => x.string != null) && mode === 'partitura';
    const low = H < 260, top = low ? 46 : 52, lineGap = mode === 'partitura' ? (low ? 8 : 10) : 0, staffTop = top + (low ? 28 : 34), tabTop = staffTop + 4 * lineGap + (low ? 42 : 62), tabGap = low ? 9 : 11;
    for (let k = 0; k < n; k++) {
      const m = first + k, meas = ms[m], x0 = k * mw, g = el('g', { class: 'm', 'data-m': m });
      g.append(el('rect', { x: x0 + 2, y: 2, width: mw - 4, height: H - 4, rx: 14, class: 'm-bg' }));
      const sec = R.find(s => s.m0 === m);
      const secOf = R.find(s => m >= s.m0 && m < s.m1);
      g.append(el('text', { x: x0 + 14, y: 24, class: 'm-num' }, `${meas.label}`));
      if (sec) g.append(el('text', { x: x0 + 46, y: 24, class: 'm-sec' }, sec.name.toUpperCase()));
      else if (k === 0 && secOf) g.append(el('text', { x: x0 + 46, y: 24, class: 'm-sec dim' }, `${secOf.name.toUpperCase()} · ${m - secOf.m0 + 1}/${secOf.m1 - secOf.m0}`));
      const ch = changes.get(m);
      if (ch) { g.append(el('rect', { x: x0 + 2, y: 2, width: 6, height: H - 4, rx: 3, class: 'm-change' })); g.append(el('text', { x: x0 + 14, y: 44, class: 'm-change-t' }, `→ ${ch.name.toUpperCase()}${ch.label ? ' · ' + ch.label : ''}`)); }
      const qx = q => x0 + 22 + (q - meas.q) / meas.len * (mw - 44);
      // cifrado
      for (const h of harmony) if (h.q >= meas.q - 1e-6 && h.q < meas.q + meas.len - 1e-6) g.append(el('text', { x: qx(h.q), y: mode === 'partitura' ? top + 14 : top + 70, class: 'chord' + (mode === 'acordes' ? ' big' : '') + (h.guessed ? ' guessed' : '') }, h.name));
      if (mode === 'partitura') {
        for (let i = 0; i < 5; i++) g.append(el('line', { x1: x0 + 10, x2: x0 + mw - 10, y1: staffTop + i * lineGap, y2: staffTop + i * lineGap, class: 'staff' }));
        g.append(el('line', { x1: x0 + mw - 2, x2: x0 + mw - 2, y1: staffTop, y2: staffTop + 4 * lineGap, class: 'bar' }));
        if (hasTab) { const S = bass ? 4 : 6; for (let i = 0; i < S; i++) g.append(el('line', { x1: x0 + 10, x2: x0 + mw - 10, y1: tabTop + i * tabGap, y2: tabTop + i * tabGap, class: 'tab' })); }
      }
      // eventos del compás
      const evs = ref.events.map((e, i) => [e, i]).filter(([e]) => e.measure === m && e.kind === 'note');
      for (const [e, i] of evs) {
        const x = qx(e.q), ge = el('g', { class: 'ev', 'data-ev': i });
        if (mode === 'partitura') {
          for (const nt of e.notes) {
            const st = staffStep(nt.pitch), y = staffTop + 4 * lineGap - (st - BOTTOM) * lineGap / 2;
            for (let l = BOTTOM - 2; l >= st; l -= 2) ge.append(el('line', { x1: x - 9, x2: x + 9, y1: staffTop + 4 * lineGap - (l - BOTTOM) * lineGap / 2, y2: staffTop + 4 * lineGap - (l - BOTTOM) * lineGap / 2, class: 'ledger' }));
            for (let l = BOTTOM + 10; l <= st; l += 2) ge.append(el('line', { x1: x - 9, x2: x + 9, y1: staffTop + 4 * lineGap - (l - BOTTOM) * lineGap / 2, y2: staffTop + 4 * lineGap - (l - BOTTOM) * lineGap / 2, class: 'ledger' }));
            const hollow = (nt.dur || e.dur) >= 2;
            ge.append(el('ellipse', { cx: x, cy: y, rx: 6.2, ry: 4.6, class: hollow ? 'head hollow' : 'head', transform: `rotate(-20 ${x} ${y})` }));
            if (SHARP[((nt.pitch % 12) + 12) % 12]) ge.append(el('text', { x: x - 17, y: y + 5, class: 'acc' }, '♯'));
            if ((nt.dur || e.dur) < 4) ge.append(el('line', { x1: x + 5.6, x2: x + 5.6, y1: y, y2: y - 30, class: 'stem' }));
            if (hasTab && nt.string != null) ge.append(el('text', { x, y: tabTop + (nt.string - 1) * tabGap + 4.5, class: 'fret' }, String(nt.fret)));
          }
        } else {
          // modo acordes/secciones: nombres grandes de nota para líneas sueltas
          if (e.notes.length === 1 && !harmony.some(h => Math.abs(h.q - e.q) < 1e-6)) ge.append(el('text', { x, y: top + 120, class: 'nname' + (e.dur * (mw - 44) / meas.len < 34 ? ' small' : '') }, noteName(e.notes[0].pitch).replace(/-?\d+$/, '')));
          ge.append(el('rect', { x: x - 2, y: top + 132, width: 4, height: 14, rx: 2, class: 'tick' }));
        }
        g.append(ge);
      }
      svg.append(g); cells.push(g);
    }
    // cursor de posición (se mueve con el seguidor)
    svg.append(el('rect', { class: 'cursor', x: -10, y: 40, width: 4, height: H - 60, rx: 2 }));
  }

  /** st: informe del seguidor; warn: aviso activo (o null) */
  function update(st, warn) {
    if (!map) return;
    const focus = warn ? warn.expectedMeasure : st.measure;
    const first = Math.max(0, Math.min(focus, map.score.measures.length - 1));
    if (first !== start || cells.length === 0) render(first);
    for (const g of cells) {
      const m = +g.dataset.m;
      g.classList.toggle('now', !warn && m === st.measure);
      g.classList.toggle('expected', !!warn && m === warn.expectedMeasure);
    }
    svg.querySelectorAll('.ev.cur').forEach(x => x.classList.remove('cur'));
    const pos = warn ? warn.expectedPos : st.pos;
    const cur = svg.querySelector(`.ev[data-ev="${pos}"]`);
    const cursor = svg.querySelector('.cursor');
    if (cur) { cur.classList.add('cur'); const b = cur.getBBox(); cursor.setAttribute('x', b.x + b.width / 2 - 2); cursor.classList.toggle('warn', !!warn); cursor.style.opacity = st.frozen ? .35 : 1; }
  }
  return { setMap, setMode, update, get mode() { return mode; }, refresh() { start = -1; } };
}
