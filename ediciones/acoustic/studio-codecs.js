// Formatos de exportación del estudio: WAV/BWF (bext v2 con marca de tiempo y sonoridad, marcadores 'cue '),
// FLAC (codificador propio: predictores fijos, Rice particionado, decorrelación estéreo) y MP3 (lamejs en un worker).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- PCM ----------
function quantize(buf, bits, dither = true) {
  const ch = buf.numberOfChannels, n = buf.length, out = [], max = bits === 16 ? 32767 : 8388607, min = -max - 1;
  for (let c = 0; c < ch; c++) {
    const d = buf.getChannelData(c), q = new Int32Array(n);
    for (let i = 0; i < n; i++) { let s = d[i]; if (bits === 16 && dither) s += (Math.random() - Math.random()) / 32768; q[i] = clamp(Math.round(s * (max + 1)), min, max); }
    out.push(q);
  }
  return out;
}

// ---------- WAV / BWF ----------
// opts: { bext: { desc, originator, ref, date: Date, timeRef (muestras desde medianoche), loud: {I, LRA, TP, M, S}, history } , cues: [{t (s), label}] }
export function wavOf(buf, bits, opts = {}) {
  const ch = buf.numberOfChannels, n = buf.length, B = bits / 8, fs = buf.sampleRate, bytes = n * ch * B;
  const enc = new TextEncoder(), parts = [];
  const chunk = (id, body) => { const pad = body.length & 1, h = new Uint8Array(8 + body.length + pad), v = new DataView(h.buffer); for (let i = 0; i < 4; i++) h[i] = id.charCodeAt(i); v.setUint32(4, body.length, true); h.set(body, 8); return h; };
  if (opts.bext) {
    const b = opts.bext, hist = enc.encode(b.history || `A=PCM,F=${fs},W=${bits},M=${ch === 2 ? 'stereo' : 'mono'},T=GuitAIr Studio\r\n`), body = new Uint8Array(602 + hist.length), v = new DataView(body.buffer);
    const put = (o, s, len) => body.set(enc.encode(String(s || '')).subarray(0, len), o);
    const d = b.date || new Date(), p2 = x => String(x).padStart(2, '0');
    put(0, b.desc, 256); put(256, b.originator || 'GuitAIr Studio', 32); put(288, b.ref || ('GSTD' + Date.now().toString(36).toUpperCase()), 32);
    put(320, `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, 10); put(330, `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`, 8);
    const tr = Math.max(0, Math.round(b.timeRef || 0)); v.setUint32(338, tr % 4294967296, true); v.setUint32(342, Math.floor(tr / 4294967296), true);
    v.setUint16(346, 2, true);
    const L = b.loud || {}, i16 = x => Number.isFinite(x) ? clamp(Math.round(x * 100), -32768, 32767) : 0x7fff;
    v.setInt16(412, i16(L.I), true); v.setInt16(414, i16(L.LRA), true); v.setInt16(416, i16(L.TP), true); v.setInt16(418, i16(L.M), true); v.setInt16(420, i16(L.S), true);
    body.set(hist, 602); parts.push(chunk('bext', body));
  }
  const fmt = new Uint8Array(16), fv = new DataView(fmt.buffer);
  fv.setUint16(0, bits === 32 ? 3 : 1, true); fv.setUint16(2, ch, true); fv.setUint32(4, fs, true); fv.setUint32(8, fs * ch * B, true); fv.setUint16(12, ch * B, true); fv.setUint16(14, bits, true);
  parts.push(chunk('fmt ', fmt));
  if (bits === 32) { const f = new Uint8Array(4); new DataView(f.buffer).setUint32(0, n, true); parts.push(chunk('fact', f)); }
  const data = new Uint8Array(bytes), dv = new DataView(data.buffer);
  if (bits === 32) { const d = [...Array(ch)].map((_, c) => buf.getChannelData(c)); let o = 0; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { dv.setFloat32(o, d[c][i], true); o += 4; } }
  else { const q = quantize(buf, bits); let o = 0; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = q[c][i]; if (bits === 16) { dv.setInt16(o, s, true); o += 2; } else { data[o] = s & 255; data[o + 1] = (s >> 8) & 255; data[o + 2] = (s >> 16) & 255; o += 3; } } }
  parts.push(chunk('data', data));
  if (opts.cues?.length) {
    const cues = opts.cues.filter(c => c.t >= 0 && c.t * fs < n), cb = new Uint8Array(4 + 24 * cues.length), cv = new DataView(cb.buffer); cv.setUint32(0, cues.length, true);
    const lab = [];
    cues.forEach((c, i) => { const o = 4 + 24 * i, pos = Math.round(c.t * fs); cv.setUint32(o, i + 1, true); cv.setUint32(o + 4, pos, true); cb.set(enc.encode('data'), o + 8); cv.setUint32(o + 20, pos, true); const t = enc.encode((c.label || '') + '\0'), lb = new Uint8Array(4 + t.length); new DataView(lb.buffer).setUint32(0, i + 1, true); lb.set(t, 4); lab.push(chunk('labl', lb)); });
    parts.push(chunk('cue ', cb));
    const adtl = new Uint8Array(4 + lab.reduce((a, b) => a + b.length, 0)); adtl.set(enc.encode('adtl')); let o = 4; for (const l of lab) { adtl.set(l, o); o += l.length; } parts.push(chunk('LIST', adtl));
  }
  const total = parts.reduce((a, b) => a + b.length, 0), head = new Uint8Array(12), hv = new DataView(head.buffer);
  head.set(enc.encode('RIFF')); hv.setUint32(4, 4 + total, true); head.set(enc.encode('WAVE'), 8);
  return new Blob([head, ...parts], { type: 'audio/wav' });
}

// ---------- FLAC ----------
class Bits {
  constructor(cap = 1 << 16) { this.b = new Uint8Array(cap); this.n = 0; this.acc = 0; this.k = 0; }
  grow() { const nb = new Uint8Array(this.b.length * 2); nb.set(this.b); this.b = nb; }
  put(v, k) { // k <= 24 por llamada
    while (k > 0) { const t = Math.min(k, 8 - this.k), sh = k - t; this.acc = (this.acc << t) | ((v >>> sh) & ((1 << t) - 1)); this.k += t; k -= t; if (this.k === 8) { if (this.n >= this.b.length) this.grow(); this.b[this.n++] = this.acc; this.acc = 0; this.k = 0; } }
  }
  bits(v, k) { if (k > 24) { this.put(Math.floor(v / 16777216) & ((1 << (k - 24)) - 1), k - 24); this.put(v & 0xffffff, 24); } else this.put(v, k); }
  sbits(v, k) { this.bits(k >= 32 ? v >>> 0 : (v & (2 ** k - 1)), k); }
  unary(q) { while (q >= 24) { this.put(0, 24); q -= 24; } this.put(1, q + 1); }
  align() { if (this.k) this.put(0, 8 - this.k); }
  bytes() { return this.b.subarray(0, this.n); }
}
const CRC8 = new Uint8Array(256), CRC16 = new Uint16Array(256);
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 255 : (c << 1) & 255; CRC8[i] = c; let d = i << 8; for (let k = 0; k < 8; k++) d = d & 0x8000 ? ((d << 1) ^ 0x8005) & 0xffff : (d << 1) & 0xffff; CRC16[i] = d; }
const crc8 = (b, a, e) => { let c = 0; for (let i = a; i < e; i++) c = CRC8[c ^ b[i]]; return c; };
const crc16 = (b, a, e) => { let c = 0; for (let i = a; i < e; i++) c = ((c << 8) & 0xffff) ^ CRC16[(c >> 8) ^ b[i]]; return c; };
function residual(x, order, out) {
  const n = x.length;
  for (let i = order; i < n; i++) {
    let r; switch (order) {
      case 0: r = x[i]; break; case 1: r = x[i] - x[i - 1]; break; case 2: r = x[i] - 2 * x[i - 1] + x[i - 2]; break;
      case 3: r = x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3]; break; default: r = x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4];
    }
    out[i] = r;
  }
}
const zz = r => r >= 0 ? 2 * r : -2 * r - 1;
// Mejor partición Rice para el residuo res[order..n). Devuelve {bits, p, ks}
function ricePlan(res, order, n) {
  let best = null;
  for (let p = 0; p <= 6; p++) {
    if (n % (1 << p) || (n >> p) <= order) break;
    const ps = n >> p, ks = [], bitsArr = []; let total = 0;
    for (let q = 0; q < 1 << p; q++) {
      const a = q === 0 ? order : q * ps, e = (q + 1) * ps; let sum = 0; for (let i = a; i < e; i++) sum += zz(res[i]);
      const cnt = e - a, mean = cnt ? sum / cnt : 0; let k0 = mean > 1 ? Math.max(0, Math.floor(Math.log2(mean))) : 0, bk = 0, bb = Infinity;
      for (let k = Math.max(0, k0 - 1); k <= Math.min(30, k0 + 1); k++) { let b = cnt * (k + 1); if (k0 < 2 || cnt < 64) { for (let i = a; i < e; i++) b += Math.floor(zz(res[i]) / 2 ** k); } else b += Math.round(sum / 2 ** k); if (b < bb) { bb = b; bk = k; } }
      ks.push(bk); bitsArr.push(bb); total += bb;
    }
    const method = ks.some(k => k >= 15) ? 1 : 0; total += (1 << p) * (method ? 5 : 4) + 6;
    if (!best || total < best.bits) best = { bits: total, p, ks, method };
  }
  return best;
}
function subframe(x, bps) {
  const n = x.length; let cst = true; for (let i = 1; i < n; i++) if (x[i] !== x[0]) { cst = false; break; }
  if (cst) return { type: 'c', bits: 8 + bps, v: x[0] };
  let best = { type: 'v', bits: 8 + n * bps }; const res = new Int32Array(n);
  for (let o = 0; o <= 4 && o < n; o++) { residual(x, o, res); const pl = ricePlan(res, o, n); if (!pl) continue; const b = 8 + o * bps + 2 + pl.bits; if (b < best.bits) best = { type: 'f', bits: b, o, pl, res: res.slice() }; }
  return best;
}
function writeSub(w, sf, x, bps) {
  if (sf.type === 'c') { w.put(0, 8); w.sbits(sf.v, bps); return; }
  if (sf.type === 'v') { w.put(2, 8); for (let i = 0; i < x.length; i++) w.sbits(x[i], bps); return; }
  w.put((8 + sf.o) << 1, 8); for (let i = 0; i < sf.o; i++) w.sbits(x[i], bps);
  const { p, ks, method } = sf.pl, n = x.length, ps = n >> p; w.put(method, 2); w.put(p, 4);
  for (let q = 0; q < 1 << p; q++) { const k = ks[q]; w.put(k, method ? 5 : 4); const a = q === 0 ? sf.o : q * ps, e = (q + 1) * ps; for (let i = a; i < e; i++) { const u = zz(sf.res[i]), hi = Math.floor(u / 2 ** k); w.unary(hi); if (k) w.bits(u - hi * 2 ** k, k); } }
}
export function flacOf(buf, bits = 24, tags = {}) {
  const q = quantize(buf, bits), ch = q.length, n = buf.length, fs = buf.sampleRate, BS = 4096, w = new Bits(1 << 20);
  // fLaC + STREAMINFO + VORBIS_COMMENT
  [0x66, 0x4c, 0x61, 0x43].forEach(c => w.put(c, 8));
  w.put(0, 1); w.put(0, 7); w.put(34, 24);
  w.put(BS, 16); w.put(BS, 16); w.put(0, 24); w.put(0, 24); w.put(fs, 20); w.put(ch - 1, 3); w.put(bits - 1, 5); w.bits(Math.floor(n / 2 ** 32), 4); w.bits(n >>> 0, 32);
  for (let i = 0; i < 16; i++) w.put(0, 8);
  const enc = new TextEncoder(), vendor = enc.encode('GuitAIr Studio FLAC'), com = Object.entries({ ENCODER: 'GuitAIr Studio', ...tags }).map(([k, v]) => enc.encode(`${k}=${v}`));
  const le32 = v => { for (let i = 0; i < 4; i++) w.put((v >>> (8 * i)) & 255, 8); };
  w.put(1, 1); w.put(4, 7); w.put(8 + vendor.length + com.reduce((a, c) => a + 4 + c.length, 0), 24);
  le32(vendor.length); vendor.forEach(b => w.put(b, 8)); le32(com.length); for (const c of com) { le32(c.length); c.forEach(b => w.put(b, 8)); }
  const sizeCode = bits === 16 ? 4 : bits === 24 ? 6 : 0;
  for (let f = 0, s0 = 0; s0 < n; f++, s0 += BS) {
    const len = Math.min(BS, n - s0), start = w.n;
    const chans = q.map(c => c.subarray(s0, s0 + len));
    let assign = ch - 1, subs, data;
    if (ch === 2) {
      const L = chans[0], R = chans[1], S = new Int32Array(len), M = new Int32Array(len); for (let i = 0; i < len; i++) { S[i] = L[i] - R[i]; M[i] = (L[i] + R[i]) >> 1; }
      const sl = subframe(L, bits), sr = subframe(R, bits), ss = subframe(S, bits + 1), sm = subframe(M, bits);
      const opts = [[1, [sl, sr], [L, R], [bits, bits]], [8, [sl, ss], [L, S], [bits, bits + 1]], [9, [ss, sr], [S, R], [bits + 1, bits]], [10, [sm, ss], [M, S], [bits, bits + 1]]];
      const best = opts.reduce((a, b) => (b[1][0].bits + b[1][1].bits < a[1][0].bits + a[1][1].bits ? b : a));
      assign = best[0]; subs = best[1]; data = best[2]; subs.bps = best[3];
    } else { subs = chans.map(c => subframe(c, bits)); data = chans; subs.bps = chans.map(() => bits); }
    w.put(0xfff8, 16); w.put(7, 4); w.put(0, 4); w.put(assign, 4); w.put(sizeCode, 3); w.put(0, 1);
    // número de trama en UTF-8 extendido
    if (f < 0x80) w.put(f, 8); else if (f < 0x800) { w.put(0xc0 | (f >> 6), 8); w.put(0x80 | (f & 63), 8); } else if (f < 0x10000) { w.put(0xe0 | (f >> 12), 8); w.put(0x80 | ((f >> 6) & 63), 8); w.put(0x80 | (f & 63), 8); } else { w.put(0xf0 | (f >> 18), 8); w.put(0x80 | ((f >> 12) & 63), 8); w.put(0x80 | ((f >> 6) & 63), 8); w.put(0x80 | (f & 63), 8); }
    w.put(len - 1, 16);
    w.put(crc8(w.b, start, w.n), 8);
    subs.forEach((sf, i) => writeSub(w, sf, data[i], subs.bps[i]));
    w.align(); const c = crc16(w.b, start, w.n); w.put(c, 16);
  }
  return new Blob([w.bytes().slice()], { type: 'audio/flac' });
}

// ---------- MP3 (lamejs, LGPL, en un worker) ----------
export function mp3Of(buf, kbps = 320, onProgress) {
  return new Promise((ok, bad) => {
    const wk = new Worker(new URL('./studio-mp3-worker.js?v=studio-pro-3', import.meta.url));
    const toI16 = d => { const o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) { const s = clamp(d[i] + (Math.random() - Math.random()) / 32768, -1, 1); o[i] = s < 0 ? s * 32768 : s * 32767; } return o; };
    const L = toI16(buf.getChannelData(0)), R = buf.numberOfChannels > 1 ? toI16(buf.getChannelData(1)) : null;
    wk.onmessage = e => { if (e.data.progress != null) onProgress?.(e.data.progress); else if (e.data.error) { wk.terminate(); bad(new Error(e.data.error)); } else { wk.terminate(); ok(new Blob(e.data.chunks, { type: 'audio/mpeg' })); } };
    wk.onerror = e => { wk.terminate(); bad(new Error(e.message || 'Falló el codificador MP3')); };
    wk.postMessage({ L, R, rate: buf.sampleRate, kbps }, [L.buffer, ...(R ? [R.buffer] : [])]);
  });
}
