// Piel de hardware del estudio: perillas, faders y texturas dibujadas por código con luz fija desde arriba a la izquierda.
// Capas por perilla: base fija (sombra, falda, escala), tapa giratoria (moleteado + indicador) y reflejo fijo encima.
const DPR = Math.min(3, window.devicePixelRatio || 1);
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w * DPR); c.height = Math.round(h * DPR); const g = c.getContext('2d'); g.scale(DPR, DPR); return [c, g]; }
function noise(g, w, h, amount, seed = 7) { const img = g.getImageData(0, 0, w * DPR, h * DPR), d = img.data; let s = seed; for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = ((s / 2147483647) - .5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(img, 0, 0); }
const cache = new Map();
export function knobLayers(size, accent = '#3fd0ff', style = 'alu') {
  const key = size + accent + style; if (cache.has(key)) return cache.get(key);
  const S = size, c = S / 2, R = S * .36;
  // Base: sombra proyectada, anillo de escala y falda.
  const [base, b] = canvas(S, S);
  b.save(); b.translate(c + S * .03, c + S * .05); b.fillStyle = 'rgba(0,0,0,.55)'; b.filter = `blur(${S * .05}px)`; b.beginPath(); b.arc(0, 0, R * 1.08, 0, 7); b.fill(); b.restore(); b.filter = 'none';
  b.strokeStyle = 'rgba(210,225,235,.55)'; b.lineCap = 'round';
  for (let i = 0; i <= 10; i++) { const a = (-225 + 270 * i / 10) * Math.PI / 180, r0 = R * 1.18, r1 = R * (i % 5 === 0 ? 1.36 : 1.29); b.lineWidth = i % 5 === 0 ? S * .022 : S * .014; b.beginPath(); b.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); b.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); b.stroke(); }
  const skirt = b.createRadialGradient(c - R * .3, c - R * .4, R * .2, c, c, R * 1.12); skirt.addColorStop(0, '#3a3f45'); skirt.addColorStop(.7, '#16191c'); skirt.addColorStop(1, '#050607');
  b.fillStyle = skirt; b.beginPath(); b.arc(c, c, R * 1.1, 0, 7); b.fill();
  b.strokeStyle = 'rgba(255,255,255,.08)'; b.lineWidth = 1; b.beginPath(); b.arc(c, c, R * 1.09, Math.PI * 1.05, Math.PI * 1.75); b.stroke();
  // Tapa giratoria: moleteado metálico y línea indicadora.
  const [cap, k] = canvas(S, S);
  const metal = style === 'black' ? ['#4a4f55', '#1b1e21', '#0d0f11'] : ['#e9edf0', '#9aa3ab', '#5b636b'];
  const body = k.createRadialGradient(c, c, R * .2, c, c, R); body.addColorStop(0, metal[1]); body.addColorStop(1, metal[2]);
  k.fillStyle = body; k.beginPath(); k.arc(c, c, R, 0, 7); k.fill();
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; k.strokeStyle = i % 2 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.18)'; k.lineWidth = Math.max(1, S * .012); k.beginPath(); k.moveTo(c + Math.cos(a) * R * .86, c + Math.sin(a) * R * .86); k.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R); k.stroke(); }
  const face = k.createConicGradient(0, c, c); // metal cepillado circular
  for (let i = 0; i <= 12; i++) face.addColorStop(i / 12, i % 2 ? metal[0] : metal[1]);
  k.fillStyle = face; k.beginPath(); k.arc(c, c, R * .8, 0, 7); k.fill();
  noise(k, S, S, style === 'black' ? 10 : 18, 99);
  k.strokeStyle = accent; k.lineWidth = S * .05; k.lineCap = 'round'; k.shadowColor = accent; k.shadowBlur = S * .08;
  k.beginPath(); k.moveTo(c, c - R * .25); k.lineTo(c, c - R * .74); k.stroke(); k.shadowBlur = 0;
  // Reflejo fijo: luz de estudio arriba a la izquierda y borde.
  const [gloss, s] = canvas(S, S);
  const hl = s.createRadialGradient(c - R * .38, c - R * .45, 0, c - R * .3, c - R * .35, R * 1.05); hl.addColorStop(0, 'rgba(255,255,255,.55)'); hl.addColorStop(.35, 'rgba(255,255,255,.12)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  s.fillStyle = hl; s.beginPath(); s.arc(c, c, R * .8, 0, 7); s.fill();
  const rim = s.createLinearGradient(c - R, c - R, c + R, c + R); rim.addColorStop(0, 'rgba(255,255,255,.5)'); rim.addColorStop(.5, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(0,0,0,.6)');
  s.strokeStyle = rim; s.lineWidth = S * .02; s.beginPath(); s.arc(c, c, R * .8, 0, 7); s.stroke();
  s.strokeStyle = 'rgba(0,0,0,.5)'; s.beginPath(); s.arc(c, c, R, 0, 7); s.stroke();
  const out = { base: base.toDataURL(), cap: cap.toDataURL(), gloss: gloss.toDataURL() }; cache.set(key, out); return out;
}
export function faderCap(w = 30, h = 46) {
  const [c, g] = canvas(w, h);
  g.fillStyle = 'rgba(0,0,0,.5)'; g.filter = 'blur(3px)'; g.fillRect(3, 6, w - 4, h - 6); g.filter = 'none';
  const body = g.createLinearGradient(0, 0, 0, h); body.addColorStop(0, '#d9dde1'); body.addColorStop(.18, '#9ea6ad'); body.addColorStop(.5, '#6d757c'); body.addColorStop(.82, '#9ea6ad'); body.addColorStop(1, '#4b5258');
  g.fillStyle = body; g.beginPath(); g.roundRect(1, 1, w - 4, h - 4, 3); g.fill();
  for (let y = 6; y < h - 8; y += 3) { g.fillStyle = y < h / 2 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)'; g.fillRect(4, y, w - 10, 1); }
  g.fillStyle = '#f5f7f8'; g.fillRect(3, h / 2 - 2, w - 8, 2.5); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(3, h / 2 + .5, w - 8, 1);
  noise(g, w, h, 12, 3); return c.toDataURL();
}
export function brushed(w = 512, h = 256, tone = 32) {
  const [c, g] = canvas(w, h); g.fillStyle = `rgb(${tone},${tone + 3},${tone + 7})`; g.fillRect(0, 0, w, h);
  let s = 11; for (let y = 0; y < h; y += .5) { s = (s * 16807) % 2147483647; g.fillStyle = `rgba(255,255,255,${(s / 2147483647) * .035})`; g.fillRect(0, y, w, .5); }
  noise(g, w, h, 6, 5); return c.toDataURL();
}
// Piel «tech 2030» (coherente con el Modo Vivo): tiras como tarjetas oscuras de vidrio, faders metálicos
// y medidores de LED por segmentos (lima, ámbar arriba, rojo al final) fijos a la altura del medidor.
export function installSkin(accent = '#38E1FF') {
  const st = document.createElement('style');
  st.textContent = `
  .strip{background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.01) 30%,rgba(0,0,0,.2)),#0A0C11!important;border:1px solid #1A2029!important;border-radius:14px!important;box-shadow:inset 0 1px 0 #ffffff0d,0 8px 18px #0009}
  .strip.master{background:linear-gradient(180deg,rgba(184,255,60,.07),rgba(184,255,60,.01) 35%,rgba(0,0,0,.2)),#0A0D08!important;border-color:#2B3F0E!important}
  .console{background:#06070A!important}
  .hwknob{position:relative;cursor:ns-resize;touch-action:none}
  .hwknob img{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;user-select:none}
  .fader{-webkit-appearance:none;appearance:none;background:transparent;width:30px!important;flex:none}
  .fader::-webkit-slider-runnable-track{width:6px;background:linear-gradient(90deg,#000,#262c31 50%,#000);border-radius:3px;box-shadow:0 0 0 1px #0008,inset 0 0 4px #000}
  .fader::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:46px;background:url(${faderCap()}) center/100% 100% no-repeat;border:0;margin-left:-12px;cursor:grab}
  .fadebox{gap:6px!important}
  .fader::-moz-range-thumb{width:30px;height:46px;background:url(${faderCap()}) center/100% 100% no-repeat;border:0}
  .vm{container-type:size;width:8px;border-radius:2px;box-shadow:inset 0 0 0 1px #000,0 0 0 1px #161B24;
    background:repeating-linear-gradient(0deg,transparent 0 3px,#06070A 3px 5px) bottom/100% 100cqh,linear-gradient(0deg,#1c2a0a 0 64%,#2e2810 64% 84%,#2e1210 84%) bottom/100% 100cqh!important}
  .vm i{background:repeating-linear-gradient(0deg,transparent 0 3px,#06070A 3px 5px) bottom/100% 100cqh,linear-gradient(0deg,#B8FF3C 0 64%,#FFC23D 64% 84%,#FF5A4E 84%) bottom/100% 100cqh!important;box-shadow:0 0 10px rgba(184,255,60,.35)}
  .lcd{background:transparent!important;box-shadow:none!important}
  `;
  document.head.append(st);
}
