// Formas de onda multirresolución (mipmap de picos min/max) y dibujo eficiente solo de lo visible.
// Nivel 0: 64 muestras por pico; cada nivel siguiente agrupa 4. Con mucho zoom se dibujan las muestras reales.
const BASE = 64, F = 4;
const cache = new WeakMap();
const pending = new WeakMap();
function build(b, from, to, lv0) {
  const ch = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i));
  for (let k = from; k < to; k++) { let a = 0, z = 0; const s = k * BASE, e = Math.min(b.length, s + BASE); for (const d of ch) for (let j = s; j < e; j++) { const v = d[j]; if (v < a) a = v; else if (v > z) z = v; } lv0.mn[k] = a; lv0.mx[k] = z; }
}
function levels(lv0) {
  const out = [lv0]; let p = lv0;
  while (p.mn.length > 64) { const n = Math.ceil(p.mn.length / F), mn = new Float32Array(n), mx = new Float32Array(n); for (let k = 0; k < n; k++) { let a = 0, z = 0; for (let j = k * F; j < Math.min(p.mn.length, k * F + F); j++) { if (p.mn[j] < a) a = p.mn[j]; if (p.mx[j] > z) z = p.mx[j]; } mn[k] = a; mx[k] = z; } p = { mn, mx, per: p.per * F }; out.push(p); }
  return out;
}
// Devuelve los picos si están listos; si el audio es largo los calcula por partes y llama a onReady.
export function peaksOf(b, onReady) {
  const c = cache.get(b); if (c) return c;
  const n = Math.ceil(b.length / BASE), lv0 = { mn: new Float32Array(n), mx: new Float32Array(n), per: BASE };
  if (b.length * b.numberOfChannels < 6e6) { build(b, 0, n, lv0); const L = levels(lv0); cache.set(b, L); return L; }
  if (!pending.has(b)) {
    pending.set(b, true); let k = 0; const step = Math.ceil(3e6 / BASE / b.numberOfChannels);
    const run = () => { const e = Math.min(n, k + step); build(b, k, e, lv0); k = e; if (k < n) setTimeout(run, 0); else { cache.set(b, levels(lv0)); pending.delete(b); onReady?.(); } };
    setTimeout(run, 0);
  }
  return null;
}
export function forget(b) { cache.delete(b); }
// Dibuja el clip entre los píxeles [px0, px1) (relativos al inicio del clip, en píxeles de contenido).
// x0: píxel de lienzo donde empieza el clip; off: segundos de audio al inicio del clip; env(tt) = ganancia por tiempo de clip.
export function drawWave(g, b, { x0, px0, px1, pps, off, mid, amp, env, color, dpr = 1 }) {
  const fs = b.sampleRate, spp = fs / pps, L = peaksOf(b, drawWave.onReady);
  g.fillStyle = color;
  if (spp < BASE / 2 || !L) {
    if (!L && spp >= BASE / 2) { g.fillRect(x0 + px0, mid, px1 - px0, 1); return; }
    // zoom alto: línea con las muestras reales (canal 0 + 1 promediados)
    const d0 = b.getChannelData(0), d1 = b.numberOfChannels > 1 ? b.getChannelData(1) : d0;
    g.strokeStyle = color; g.lineWidth = dpr; g.beginPath();
    for (let px = px0; px <= px1; px++) {
      const t = off + px / pps, i = Math.floor(t * fs); if (i < 0 || i >= b.length) continue;
      if (spp > 1.5) { let a = 1, z = -1; for (let j = i; j < Math.min(b.length, i + Math.ceil(spp)); j++) { const v = (d0[j] + d1[j]) / 2; if (v < a) a = v; if (v > z) z = v; } const f = env(px / pps); g.fillRect(x0 + px, mid - z * f * amp, 1, Math.max(dpr, (z - a) * f * amp)); }
      else { const v = (d0[i] + d1[i]) / 2 * env(px / pps); px === px0 ? g.moveTo(x0 + px, mid - v * amp) : g.lineTo(x0 + px, mid - v * amp); }
    }
    if (spp <= 1.5) g.stroke();
    return;
  }
  let lv = L[0]; for (const l of L) if (l.per <= spp) lv = l;
  const { mn, mx, per } = lv;
  for (let px = px0; px < px1; px++) {
    const a0 = (off + px / pps) * fs / per, i0 = Math.floor(a0), i1 = Math.max(i0 + 1, Math.floor(a0 + spp / per));
    let lo = 0, hi = 0; for (let i = Math.max(0, i0); i < i1 && i < mn.length; i++) { if (mn[i] < lo) lo = mn[i]; if (mx[i] > hi) hi = mx[i]; }
    const f = env(px / pps); if (hi - lo <= 0) continue;
    g.fillRect(x0 + px, mid - Math.min(1, hi * f) * amp, 1, Math.max(dpr * .8, Math.min(2, (hi - lo) * f) * amp));
  }
}
