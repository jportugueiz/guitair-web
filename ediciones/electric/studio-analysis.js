// Sección de medición del master: analizador de espectro (FFT 8192, escala logarítmica, retención de picos),
// goniómetro (vectorscopio M/S con persistencia), correlación de fase y sonoridad EBU R128 (M, S, I, LRA, TP).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function createAnalysis(box) {
  box.innerHTML = `<div class="an-head"><span>MEDICIÓN · MASTER</span><span class="an-src" id="an-src">MEZCLA</span></div>
    <div class="an-grid"><canvas class="an-spec" title="Analizador de espectro · doble clic: reiniciar picos"></canvas><div class="an-side"><canvas class="an-gonio" title="Goniómetro (M/S)"></canvas><div class="an-corr" title="Correlación de fase: +1 mono, 0 estéreo ancho, −1 fuera de fase"><i></i><span>−1</span><span>0</span><span>+1</span></div></div>
    <div class="an-loud"><div><small>MOMENTÁNEA</small><b data-l="m">—</b></div><div><small>CORTO PLAZO</small><b data-l="s">—</b></div><div><small>INTEGRADA</small><b data-l="I">—</b></div><div><small>RANGO LRA</small><b data-l="lra">—</b></div><div><small>PICO VERDADERO</small><b data-l="tp">—</b></div><div><small>MÁX. MOMENT.</small><b data-l="maxM">—</b></div></div></div>`;
  const spec = box.querySelector('.an-spec'), gon = box.querySelector('.an-gonio'), corrI = box.querySelector('.an-corr i');
  let nodes = null, fbuf = null, hold = null, tL = null, tR = null, last = 0, corr = 0;
  spec.ondblclick = () => hold?.fill(-200);
  const fit = c => { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(10, Math.round(r.width * d)), h = Math.max(10, Math.round(r.height * d)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return [w, h, d]; };
  function drawSpec() {
    const an = nodes.spec, [W, H, d] = fit(spec), g = spec.getContext('2d');
    if (!fbuf || fbuf.length !== an.frequencyBinCount) { fbuf = new Float32Array(an.frequencyBinCount); hold = new Float32Array(an.frequencyBinCount).fill(-200); }
    an.getFloatFrequencyData(fbuf);
    const fs = an.context.sampleRate, bin = fs / an.fftSize, fx = f => Math.log10(f / 20) / Math.log10(20000 / 20) * W, top = -6, bot = -96, Y = db => (top - clamp(db, bot, top)) / (top - bot) * H;
    g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H);
    g.font = `${9 * d}px Inter,system-ui`; g.lineWidth = 1;
    for (const f of [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = Math.round(fx(f)) + .5; g.strokeStyle = '#141d24'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.fillStyle = '#4a5c6a'; g.fillText(f >= 1000 ? f / 1000 + 'k' : f, x + 2, H - 3 * d); }
    for (let db = -12; db >= -90; db -= 12) { const y = Math.round(Y(db)) + .5; g.strokeStyle = '#11181e'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.fillStyle = '#34444f'; g.fillText(db, 2, y - 2); }
    // espectro con pendiente de 4,5 dB/oct (visualización habitual en masterización) y suavizado por bandas de 1/6 oct.
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#ff8a3dcc'); grad.addColorStop(.35, '#3fd0ffaa'); grad.addColorStop(1, '#3fd0ff10');
    g.beginPath(); g.moveTo(0, H); const px = Math.max(2, Math.round(2 * d)); let hp = [];
    for (let x = 0; x <= W; x += px) {
      const f = 20 * Math.pow(1000, x / W), f0 = f / 1.06, f1 = f * 1.06; let i0 = Math.max(1, Math.floor(f0 / bin)), i1 = Math.max(i0 + 1, Math.ceil(f1 / bin)), s = 0, k = 0;
      for (let i = i0; i < i1 && i < fbuf.length; i++) { s += Math.pow(10, fbuf[i] / 10); k++; if (fbuf[i] > hold[i]) hold[i] = fbuf[i]; else hold[i] -= .08; }
      const tilt = 4.5 * Math.log2(f / 1000), db = (k ? 10 * Math.log10(s / k + 1e-20) : -200) + tilt; g.lineTo(x, Y(db));
      let hm = -200; for (let i = i0; i < i1 && i < hold.length; i++) if (hold[i] > hm) hm = hold[i]; hp.push([x, Y(hm + tilt)]);
    }
    g.lineTo(W, H); g.closePath(); g.fillStyle = grad; g.fill();
    g.strokeStyle = '#ffd24d88'; g.lineWidth = d; g.beginPath(); hp.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  }
  function drawGonio() {
    const [W, H, d] = fit(gon), g = gon.getContext('2d'), n = nodes.l.fftSize;
    if (!tL || tL.length !== n) { tL = new Float32Array(n); tR = new Float32Array(n); }
    nodes.l.getFloatTimeDomainData(tL); nodes.r.getFloatTimeDomainData(tR);
    g.fillStyle = 'rgba(5,8,10,.35)'; g.fillRect(0, 0, W, H);
    const c = W / 2, m = H / 2, s = Math.min(W, H) * .46;
    g.strokeStyle = '#18242c'; g.lineWidth = 1; g.beginPath(); g.moveTo(c, 0); g.lineTo(c, H); g.moveTo(0, m); g.lineTo(W, m); g.moveTo(c - s, m - s); g.lineTo(c + s, m + s); g.moveTo(c + s, m - s); g.lineTo(c - s, m + s); g.stroke();
    let ll = 0, rr = 0, lr = 0, pk = 0; for (let i = 0; i < n; i++) { const a = tL[i], b = tR[i]; ll += a * a; rr += b * b; lr += a * b; pk = Math.max(pk, Math.abs(a), Math.abs(b)); }
    const scale = pk > 0 ? Math.min(4, .9 / pk) : 1; g.fillStyle = '#7ef0ff'; const dot = Math.max(1, d);
    for (let i = 0; i < n; i += 2) { const a = tL[i] * scale, b = tR[i] * scale, x = c + (b - a) * .7071 * s, y = m - (a + b) * .7071 * s; g.fillRect(x, y, dot, dot); }
    g.fillStyle = '#4a6070'; g.font = `${9 * d}px Inter,system-ui`; g.fillText('M', c + 3, 10 * d); g.fillText('L', 3, 10 * d); g.fillText('R', W - 9 * d, 10 * d);
    const cc = ll > 1e-9 && rr > 1e-9 ? lr / Math.sqrt(ll * rr) : 0; corr += (cc - corr) * .25;
    corrI.style.left = ((corr + 1) / 2 * 100) + '%'; corrI.style.background = corr < 0 ? '#ff4b5c' : corr < .3 ? '#ffd24d' : '#39d98a';
  }
  const f1 = v => Number.isFinite(v) ? v.toFixed(1).replace('.', ',').replace('-', '−') : '—';
  return {
    attach(n) { nodes = n; },
    source(label, ref) { const e = box.querySelector('#an-src'); e.textContent = label; e.classList.toggle('ref', !!ref); },
    draw(L) {
      if (!nodes || !box.isConnected || box.offsetParent === null) return;
      const now = performance.now(); if (now - last < 33) return; last = now;
      drawSpec(); drawGonio();
      if (L) for (const [k, u] of [['m', ' LUFS'], ['s', ' LUFS'], ['I', ' LUFS'], ['lra', ' LU'], ['tp', ' dBTP'], ['maxM', ' LUFS']]) { const e = box.querySelector(`[data-l="${k}"]`); e.textContent = f1(L[k]) + (Number.isFinite(L[k]) ? u : ''); if (k === 'tp') e.classList.toggle('over', L.tp > -1); }
    },
    get correlation() { return corr; },
  };
}
