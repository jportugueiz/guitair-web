// GuitAIr · Modo Vivo · toma de la DI para el seguidor (AudioWorklet).
// process() SOLO copia muestras a búferes preasignados y los transfiere al Worker por un MessagePort
// (sin análisis, sin asignar memoria salvo que el Worker deje de devolver búferes). El seguidor corre
// en el Worker, nunca aquí.
const BLOCK = 1024, POOL = 12;
class VivoTap extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.channel = options.processorOptions?.channel ?? 0;
    this.virtual = options.processorOptions?.virtual === true;
    this.pool = Array.from({ length: POOL }, () => new Float32Array(BLOCK));
    this.cur = this.pool.pop(); this.n = 0; this.out = null; this.active = true; this.dropped = 0;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'port') { this.out = data.port; this.out.onmessage = ({ data: d }) => { if (d.type === 'buffer' && d.samples?.length === BLOCK && this.pool.length < POOL * 2) this.pool.push(d.samples); }; }
      else if (data.type === 'channel') this.channel = data.channel;
      else if (data.type === 'stop') { this.active = false; this.out?.close(); }
    };
  }
  process(inputs, outputs) {
    if (!this.active) return false;
    const src = inputs[0]; const x = src?.[this.channel] || src?.[0];
    // Al apagar la última cuerda, el probador deja de alimentar su nodo.
    // Solo para él, completar con ceros el bloque que indica el reloj de salida.
    // En captura real no simular muestras si falta una entrada de la interfaz.
    const n = x?.length || (this.virtual ? outputs?.[0]?.[0]?.length || 0 : 0);
    for (let i = 0; i < n; i++) {
      this.cur[this.n++] = x?.length ? x[i] : 0;
      if (this.n === BLOCK) {
        if (this.out) { this.out.postMessage({ type: 'audio', samples: this.cur, frame: currentFrame + i + 1 }, [this.cur.buffer]); this.cur = this.pool.pop() || (this.dropped++, new Float32Array(BLOCK)); }
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('guitair-vivo-tap', VivoTap);
