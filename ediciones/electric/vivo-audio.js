// GuitAIr · Modo Vivo · adaptadores de audio. La pantalla no sabe si corre en el navegador o en la app.
//  * Web: el mismo motor C++/WASM (audio.js) + un tap del AudioWorklet que manda la DI al Worker.
//  * Escritorio: el host nativo copia la DI a un anillo sin bloqueos (VIVO/VIVODI) y la página la reenvía al Worker.
// Ninguno carga el Estudio.

export class WebAdapter {
  constructor({ onMetrics, onStatus }) { this.onMetrics = onMetrics; this.onStatus = onStatus; this.kind = 'web'; }
  async start({ worker, params, inputId = '', channel = 0, demoUrl = null } = {}) {
    if (this.audio) await this.stop();
    try {
      const { PedalAudio } = await import('./desktop-audio.js?v=331c');
      this.audio = new PedalAudio({ onMetrics: m => this.onMetrics?.(m), onStatus: s => this.onStatus?.(s) });
      this.audio.set(params);
      await this.audio.start({ inputId, channel, demoUrl });
      const ctx = this.audio.context;
      await ctx.audioWorklet.addModule(new URL('./vivo-tap.js?v=pausa325', import.meta.url));
      this.tap = new AudioWorkletNode(ctx, 'guitair-vivo-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'discrete', processorOptions: { channel: channel === 2 ? 0 : channel } });
      this.mute = ctx.createGain(); this.mute.gain.value = 0;
      (this.audio.sourceGain || this.audio.source).connect(this.tap); this.tap.connect(this.mute).connect(ctx.destination);
      const ch = new MessageChannel();
      this.tap.port.postMessage({ type: 'port', port: ch.port1 }, [ch.port1]);
      worker.postMessage({ type: 'port', port: ch.port2 }, [ch.port2]);
      this.audio.node.port.postMessage({ type: 'trails', on: true });
      return { sampleRate: ctx.sampleRate, latencyMs: this.audio.latency?.totalEstimatedMs ?? null };
    } catch (error) {
      await this.stop();
      throw error;
    }
  }
  apply(params, transitionMs) { this.audio?.set(params, { transitionMs }); }
  get running() { return !!this.audio?.running; }
  async stop() { try { this.tap?.port.postMessage({ type: 'stop' }); this.tap?.disconnect(); this.mute?.disconnect(); } catch { } await this.audio?.stop(); }
}

const b64ToF32 = s => { const bin = atob(s), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Float32Array(u8.buffer); };

export class NativeAdapter {
  constructor({ onMetrics, onStatus }) { this.onMetrics = onMetrics; this.onStatus = onStatus; this.kind = 'native'; }
  async start({ worker, params }) {
    const bridge = this.bridge = window.desktopBridge;
    let s = await bridge.call('status');
    if (!s.running) { await bridge.call('start', { capture: -1, playback: -1, rate: 48000, frames: 128, channel: 0 }); s = await bridge.call('status'); }
    const v = await bridge.call('vivo', { enabled: true, trails: true });
    this.cursor = v.cursor; this.rate = v.sample_rate || s.sample_rate || 48000; this.worker = worker; this.alive = true;
    await this.apply(params, 0);
    const pull = async () => {
      if (!this.alive) return;
      try { const r = await bridge.call('vivo_di', { cursor: this.cursor }); this.cursor = r.cursor; if (r.frames) { const x = b64ToF32(r.data); worker.postMessage({ type: 'audio', samples: x }, [x.buffer]); } }
      catch (e) { this.onStatus?.({ state: 'error', message: e.message }); }
      setTimeout(pull, 25);
    };
    const poll = async () => { if (!this.alive) return; try { const m = await bridge.call('status'); this.onMetrics?.(m); } catch { } setTimeout(poll, 100); };
    pull(); poll();
    this.onStatus?.({ state: 'running', message: 'Audio nativo activo' });
    return { sampleRate: this.rate, latencyMs: null };
  }
  apply(params, transitionMs) { return this.bridge.call('vivo_scene', { params, transition_ms: Math.max(10, transitionMs || 10) }).catch(e => this.onStatus?.({ state: 'error', message: e.message })); }
  get running() { return this.alive; }
  async stop() { this.alive = false; try { await this.bridge.call('vivo', { enabled: false, trails: false }); } catch { } }
}
