// Automatización: carriles por pista con puntos y curvas (volumen, pan, mute, envíos, EQ, umbral del compresor y
// parámetros de los plugins). La misma evaluación sirve para la reproducción, la exportación y el dibujo.
import { dbToPos, posToDb, formatDb } from './studio-benzai.js?v=studio-pro-2';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Lista de destinos automatizables de una pista. catalog: CATALOG de plugins; buses: lista de buses de envío.
export function targets(t, catalog, buses = []) {
  const pct = v => Math.round(v * 100) + ' %';
  const L = [
    { key: 'vol', label: 'Volumen', min: -144, max: 10, kind: 'db', def: () => t.vol, fmt: formatDb },
    { key: 'pan', label: 'Panorama', min: -1, max: 1, kind: 'lin', def: () => t.pan, fmt: v => Math.abs(v) < .01 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100) },
    { key: 'mute', label: 'Silencio (mute)', min: 0, max: 1, kind: 'step', def: () => t.mute ? 1 : 0, fmt: v => v >= .5 ? 'MUTE' : 'abierto' },
  ];
  if (t.kind !== 'vca') {
    L.push({ key: 'rev', label: 'Envío reverb', min: 0, max: 1, kind: 'lin', def: () => t.rev, fmt: pct }, { key: 'dly', label: 'Envío delay', min: 0, max: 1, kind: 'lin', def: () => t.dly, fmt: pct });
    for (const b of buses) if (b.id !== t.id) L.push({ key: 'send:' + b.id, label: 'Envío a ' + b.name, min: 0, max: 1, kind: 'lin', def: () => t.sends?.[b.id]?.lvl ?? 0, fmt: pct });
    for (const [k, n] of [['low', 'graves'], ['mid', 'medios graves'], ['hmid', 'medios agudos'], ['high', 'agudos']]) L.push({ key: 'eq.' + k, label: 'EQ ' + n, min: -15, max: 15, kind: 'lin', def: () => t.eq[k] || 0, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB' });
    L.push({ key: 'comp.thr', label: 'Compresor · umbral', min: -50, max: 0, kind: 'lin', def: () => t.comp.thr, fmt: v => v.toFixed(1) + ' dB' });
    for (const fx of t.fx || []) for (const q of catalog[fx.type]?.params || []) if (!q.choices || q.choices === 'bool') L.push({ key: `fx:${fx.id}:${q.k}`, label: `${catalog[fx.type].name} · ${q.label}`, min: q.min, max: q.max, kind: q.choices === 'bool' ? 'step' : 'lin', def: () => fx.p[q.k] ?? q.def, fmt: v => (+v).toFixed(q.step >= 1 ? 0 : 2) + (q.unit || ''), fx, q });
  }
  return L;
}
export const norm = (d, v) => d.kind === 'db' ? dbToPos(v) : (v - d.min) / (d.max - d.min);
export const denorm = (d, y) => d.kind === 'db' ? posToDb(clamp(y, 0, 1)) : d.kind === 'step' ? (y >= .5 ? 1 : 0) : clamp(d.min + y * (d.max - d.min), d.min, d.max);
// Forma del tramo: c en [-1, 1] (0 = recta). Exponencial simétrica.
export function shape(x, c) { if (!c) return x; const k = c * 6; return (Math.exp(k * x) - 1) / (Math.exp(k) - 1); }
// Valor del carril en el tiempo t (en el dominio del destino). Interpola en el dominio normalizado (dB → ley de fader).
export function valueAt(d, lane, t) {
  const p = lane?.pts; if (!p?.length) return d.def();
  if (t <= p[0].t) return p[0].v; if (t >= p[p.length - 1].t) return p[p.length - 1].v;
  let lo = 0, hi = p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].t <= t) lo = m; else hi = m; }
  const a = p[lo], b = p[hi]; if (d.kind === 'step') return a.v;
  const x = shape((t - a.t) / Math.max(1e-9, b.t - a.t), a.c || 0);
  if (d.kind === 'db') return denormFine(d, norm(d, a.v) + (norm(d, b.v) - norm(d, a.v)) * x);
  return a.v + (b.v - a.v) * x;
}
function denormFine(d, y) { // sin redondeo a 0,1 dB para curvas suaves
  if (y <= .01) return -144; const LAW = [[-144, 0], [-80, .025], [-60, .06], [-40, .17], [-30, .27], [-20, .39], [-10, .56], [-5, .66], [0, .76], [5, .88], [10, 1]];
  for (let i = 1; i < LAW.length; i++) { const [d1, p1] = LAW[i], [d0, p0] = LAW[i - 1]; if (y <= p1) return d0 + (y - p0) / (p1 - p0) * (d1 - d0); } return 10;
}
export const has = lane => !!lane?.pts?.length;
// Curva muestreada para setValueCurveAtTime. map: valor del destino → valor del AudioParam.
export function curve(d, lane, from, dur, map, rate = 200) {
  const n = Math.max(2, Math.min(200000, Math.ceil(dur * rate) + 1)), a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = map(valueAt(d, lane, from + dur * i / (n - 1)));
  return a;
}
// Escribe un valor en el carril (Touch/Latch) sustituyendo lo que hubiera entre t0 y t1.
export function writeRange(lane, t0, t1, v) {
  lane.pts = lane.pts.filter(p => p.t < t0 - 1e-6 || p.t > t1 + 1e-6);
  lane.pts.push({ t: t1, v, c: 0 }); if (!lane.pts.some(p => Math.abs(p.t - t0) < 1e-6)) lane.pts.push({ t: t0, v, c: 0 });
  lane.pts.sort((a, b) => a.t - b.t);
}
// Reducción de puntos redundantes tras escribir (colineales en el dominio normalizado).
export function thin(d, lane, tol = .004) {
  const p = lane.pts; if (p.length < 3) return; const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) { const a = out[out.length - 1], b = p[i], c = p[i + 1]; if (a.c || b.c) { out.push(b); continue; } const x = (b.t - a.t) / Math.max(1e-9, c.t - a.t), y = norm(d, a.v) + (norm(d, c.v) - norm(d, a.v)) * x; if (Math.abs(y - norm(d, b.v)) > tol) out.push(b); }
  out.push(p[p.length - 1]); lane.pts = out;
}

// Dibujo de un carril en un lienzo del tamaño de la vista. v0: segundo del borde izquierdo.
export function drawLane(g, d, lane, { w, h, pps, v0, color, dpr, sel, grid }) {
  g.fillStyle = '#0a0d11'; g.fillRect(0, 0, w, h); grid?.(g);
  const top = 6 * dpr, bot = h - 6 * dpr, Y = y => bot - y * (bot - top);
  g.strokeStyle = '#1c242d'; g.lineWidth = 1; for (const q of [0, .25, .5, .75, 1]) { g.beginPath(); g.moveTo(0, Math.round(Y(q)) + .5); g.lineTo(w, Math.round(Y(q)) + .5); g.stroke(); }
  if (d.kind === 'db') { g.fillStyle = '#3a4a57'; g.font = `${9 * dpr}px Inter,system-ui`; g.fillText('0 dB', 4 * dpr, Y(dbToPos(0)) - 2 * dpr); g.strokeStyle = '#2a3a46'; g.setLineDash([3 * dpr, 4 * dpr]); g.beginPath(); g.moveTo(0, Y(dbToPos(0))); g.lineTo(w, Y(dbToPos(0))); g.stroke(); g.setLineDash([]); }
  const p = lane?.pts || [], X = t => (t - v0) * pps * dpr;
  g.strokeStyle = p.length ? color : '#4a5866'; g.lineWidth = 2 * dpr; g.beginPath();
  if (!p.length) { const y = Y(norm(d, d.def())); g.setLineDash([5 * dpr, 5 * dpr]); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); return; }
  const t0 = v0, t1 = v0 + w / dpr / pps, step = 2 / pps;
  for (let t = t0, first = true; t <= t1 + step; t += step) { const y = Y(norm(d, valueAt(d, lane, t))); first ? g.moveTo(X(t), y) : g.lineTo(X(t), y); first = false; }
  g.stroke();
  g.fillStyle = color + '22'; g.lineTo(X(t1 + step), bot); g.lineTo(X(t0), bot); g.closePath(); g.fill();
  for (const q of p) { const x = X(q.t); if (x < -10 || x > w + 10) continue; const y = Y(norm(d, q.v)), r = (sel?.has(q) ? 5 : 4) * dpr; g.fillStyle = sel?.has(q) ? '#fff' : '#0a0d11'; g.strokeStyle = color; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
}
export function laneY(h, y) { const top = 6, bot = h - 6; return clamp((bot - y) / (bot - top), 0, 1); }
export function hitPoint(d, lane, { x, y, h, pps, v0 }) {
  const top = 6, bot = h - 6; let best = null, bd = 9;
  for (const q of lane?.pts || []) { const dx = (q.t - v0) * pps - x, dy = bot - norm(d, q.v) * (bot - top) - y, dd = Math.hypot(dx, dy); if (dd < bd) { bd = dd; best = q; } }
  return best;
}
