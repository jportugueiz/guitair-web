// Estudio web · captura PCM sin pérdidas en el hilo de audio. Entrada 0: sonido GuitAIr (estéreo). Entrada 1: guitarra seca.
class StudioRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.port.onmessage = e => { if (e.data === 'start') this.on = true; else if (e.data === 'stop') { this.on = false; this.port.postMessage({ done: true }); } };
  }
  process(inputs) {
    if (!this.on) return true;
    const mix = inputs[0], di = inputs[1];
    const n = (mix[0] || di?.[0] || []).length;
    if (!n) return true;
    const l = new Float32Array(n), r = new Float32Array(n), d = new Float32Array(n);
    if (mix[0]) l.set(mix[0]);
    r.set(mix[1] || mix[0] || l);
    if (di && di[0]) d.set(di[0]);
    this.port.postMessage({ l, r, d }, [l.buffer, r.buffer, d.buffer]);
    return true;
  }
}
registerProcessor('guitair-studio-recorder', StudioRecorder);
