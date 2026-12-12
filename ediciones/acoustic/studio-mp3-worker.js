// Codificación MP3 fuera del hilo principal con lamejs (LGPL-3.0, archivo aparte sin modificar: studio-vendor/lamejs).
importScripts('./studio-vendor/lamejs/lame.min.js');
onmessage = e => {
  try {
    const { L, R, rate, kbps } = e.data, enc = new lamejs.Mp3Encoder(R ? 2 : 1, rate, kbps), chunks = [], B = 1152 * 8;
    for (let i = 0; i < L.length; i += B) {
      const a = L.subarray(i, i + B), b = R ? R.subarray(i, i + B) : undefined, m = R ? enc.encodeBuffer(a, b) : enc.encodeBuffer(a);
      if (m.length) chunks.push(m);
      if ((i / B) % 50 === 0) postMessage({ progress: i / L.length });
    }
    const f = enc.flush(); if (f.length) chunks.push(f);
    postMessage({ chunks });
  } catch (err) { postMessage({ error: String(err && err.message || err) }); }
};
