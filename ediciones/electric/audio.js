import {wirePedals,disconnectPedals,pedalMask,watchPedalMask,rackLoad,rackRateNotice,heavyChain} from './lab-pedales/rack.js?v=331c';
import {listDevices,openInput,bounded} from './capture-io.js?v=154';
import {BapSpectrum} from './vendor/bap/spectrum.js';
const ACTIONS = ['SoloOn', 'SoloOff', 'SoloToggle', 'Record', 'Play', 'Overdub', 'Undo', 'Redo', 'Stop', 'Clear'];
const normalizeAction = name => String(name).replace(/[_ -]/g, '').toLowerCase();

// La entrada puede funcionar a otra frecuencia. Importa el reloj real del procesador.
function requireRoom(ctx,params){
  if(ctx?.sampleRate>48000&&heavyChain(params))
    throw Error('E2 con la cadena completa requiere 44,1 o 48 kHz. Elige 48 kHz en Interfaz de audio y vuelve a iniciar el motor.');
}
export class PedalAudio {
  constructor({ onMetrics = null, onStatus = null } = {}) {
    this.onMetrics = onMetrics;
    this.onStatus = onStatus;
    this.context = null;
    this.node = null;
    this.stream = null;
    this.source = null;
    this.params = {};
    this.starting = false;
    this.stopping = false;
    this.epoch = 0;
    this.cancelReady = null;
    this.rpcId=0;this.loopRequests=new Map();this.loopBusy=false;
    this.latency = { baseMs: null, outputMs: null, totalEstimatedMs: null, quantumFrames: null, hint: null };
  }

  get running() { return this.context?.state === 'running' && Boolean(this.node); }
  status(state, message) { this.onStatus?.({ state, message }); }

  static devices(options) { return listDevices(options); }
  devices(options) { return PedalAudio.devices(options); }

  async start(options = {}) {
    if (this.starting) throw new Error('El audio se está iniciando.');
    if (this.running) return;
    // Fuente virtual mono del probador. Nunca abrir el micrófono para una cuerda táctil.
    const virtual = options.touchInstrument === true;
    const demoUrl = options.demoUrl ? new URL(options.demoUrl, import.meta.url) : null;
    if (demoUrl && demoUrl.origin !== new URL(import.meta.url).origin) throw new Error('La demo debe estar incluida en GuitAIr.');
    if (!globalThis.isSecureContext || (!virtual && !demoUrl && !navigator.mediaDevices?.getUserMedia)) {
      throw new Error('El audio requiere HTTPS o localhost y permiso de micrófono.');
    }
    const rate = Number(options.rate ?? options.sampleRate ?? 48000);
    if (![44100, 48000, 96000].includes(rate)) throw new Error('Selecciona 44100, 48000 o 96000 Hz.');
    const inputId = options.inputId ?? options.inputDeviceId ?? '';
    const outputId = options.outputId ?? options.outputDeviceId ?? '';
    const channel = Number(options.channel ?? 0);
    if (![0, 1, 2].includes(channel)) throw new Error('Canal inválido: selecciona 1, 2 o estéreo.');
    const latencyHint=options.latencyHint??'interactive';
    if(!['interactive','balanced','playback'].includes(latencyHint))throw new Error('Selecciona un modo de latencia válido.');
    // Una entrada ya comprobada pertenece al asistente hasta que se acepta.
    // Rechazar la combinación antes de tomar posesión del dispositivo.
    requireRoom(options.liveInput?.ctx,this.params);
    this.starting = true;
    const disposing = this.stop();
    const epoch = this.epoch;
    try {
      await disposing;
      if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.');
      this.status('starting', 'Preparando motor C++ y entrada de audio…');
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) throw new Error('Tu navegador no admite Web Audio.');
      // Usar la frecuencia real del dispositivo (p. ej. Scarlett a 44,1 kHz en el Mac). Forzar otra puede dejar la entrada muda en Safari.
      // Keep automatic negotiation by default. A user-selected engine rate is explicit.
      const fixed=options.rate!=null||options.sampleRate!=null
      const live=options.liveInput
      // The explicit PreSonus connection transfers the very same source,
      // stream and running clock used to measure the input. No second open.
      const prefer48=virtual||!!demoUrl||heavyChain(this.params)
      let reduced=!live&&prefer48&&fixed&&rate>48000
      let context=live?.ctx??new Context(fixed?{sampleRate:reduced?48000:rate,latencyHint}:{latencyHint})
      if(!fixed&&!live&&prefer48&&context.sampleRate>48000){
        await context.close()
        reduced=true
        context=new Context({sampleRate:48000,latencyHint})
      }
      if(reduced&&context.sampleRate!==48000){
        await context.close()
        throw Error('El motor no pudo abrir 48 kHz. Ajusta la salida a 48 kHz en el sistema.')
      }
      if(fixed&&!reduced&&context.sampleRate!==rate){
        await context.close()
        throw Error('El navegador no aceptó la frecuencia elegida. Prueba Automática.')
      }
      if (!live && ![44100, 48000, 96000].includes(context.sampleRate)) { await context.close(); context = new Context({ sampleRate: 48000, latencyHint }); }
      requireRoom(context,this.params);
      this.context = context;
      rackRateNotice(reduced?'Motor a 48 kHz para evitar cortes con la pedalera eléctrica. La frecuencia de la interfaz se conserva.':'');
      if(live){
        this.stream=live.stream;
        const track=this.stream.getAudioTracks()[0];
        const actual=track?.getSettings?.().deviceId;
        if(live.id!==inputId||(actual&&actual!==inputId)||track?.readyState!=='live'||!track.enabled||track.muted)
          throw Error('E4 · La entrada cambió o se desconectó al iniciar el motor.');
      }else await bounded(context.suspend(),8000,'E10 · El motor no pudo preparar la salida de audio.');
      if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.');
      if (!context.audioWorklet) throw new Error('Tu navegador no admite AudioWorklet. Usa Chrome, Edge o Firefox actualizados.');
      if (![44100, 48000, 96000].includes(context.sampleRate)) throw new Error('Frecuencia del navegador no compatible con este motor.');
      const [response] = await Promise.all([
        fetch(new URL('./pedal-dsp-331electric.wasm?v=331', import.meta.url)),
        context.audioWorklet.addModule(new URL('./worklet-331amp.js?v=331', import.meta.url)),
      ]);
      if (!response.ok) throw new Error('No se pudo descargar el motor de audio.');
      const module = await WebAssembly.compile(await response.arrayBuffer());
      if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.');
      const constraints = { audio: {
        deviceId: inputId ? { exact: inputId } : undefined,
        channelCount: { ideal: 2 }, ...(fixed?{sampleRate:{ideal:rate}}:{}),
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
      }};
      const capture=this.captureController=new AbortController();
      const stream = (demoUrl || virtual) ? null : live?.stream??await openInput(constraints,{signal:capture.signal});
      if (this.epoch !== epoch) { stream?.getTracks().forEach(t => t.stop()); throw new Error('Inicio de audio cancelado.'); }
      this.stream=stream;
      let demoBuffer = null;
      if (demoUrl) {
        const response = await fetch(demoUrl);
        if (!response.ok) throw new Error('No se pudo cargar la guitarra de demostración.');
        demoBuffer = await context.decodeAudioData(await response.arrayBuffer());
      }
      if (this.epoch !== epoch) { stream?.getTracks().forEach(track => track.stop()); throw new Error('Inicio de audio cancelado.'); }
      // In the 1818 connection the capture clock stays independent from
      // the Windows playback endpoint, including while the DSP is starting.
      if (!live && outputId && outputId !== 'default') {
        if (context.setSinkId) { try { await bounded(context.setSinkId(outputId),8000,'E11 · La selección de salida no respondió.'); } catch (e) { if(e.message?.startsWith('E11'))throw e; this.outputNote = 'No se pudo elegir esa salida; suena por la salida del sistema.'; } }
        else this.outputNote = 'Este navegador usa la salida del sistema: elige tu interfaz en Ajustes del Sistema › Sonido › Salida.';
        if (virtual && this.outputNote) throw Error('E11 · No se pudo abrir la salida elegida para el probador. Revisa la salida en Interfaz de audio.');
      }
      const track = stream?.getAudioTracks()[0];
      this.inputInfo = track ? { label: track.label, ...(track.getSettings?.() || {}) } : null;
      if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.');
      requireRoom(context,this.params);
      const node = this.node = new AudioWorkletNode(context, 'pedalera-dsp', {
        numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2],
        channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'discrete',
        processorOptions: { module, channel, params: this.monitorParams?.(this.params)??this.params },
      });
      let markReady,blocks=0,peakIn=0,peakOut=0,postPlayback
      const flowing=(stream||virtual)&&new Promise(resolve=>{markReady=resolve})
      const ready = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('El motor de audio no respondió.')), 20000);
        this.cancelReady = () => { clearTimeout(timeout); reject(new Error('Inicio de audio cancelado.')); };
        node.port.onmessage = ({ data }) => {
          if(data.type==='loop-rpc'){const pending=this.loopRequests.get(data.id);if(pending){this.loopRequests.delete(data.id);clearTimeout(pending.timer);data.error?pending.reject(new Error(data.error)):pending.resolve(data.result);}}
          if (data.type === 'ready') { clearTimeout(timeout); this.cancelReady = null; resolve(); }
          if (data.type === 'metrics') {
            if(postPlayback && ++postPlayback.blocks>=3 &&
               this.playbackPlayer?.currentTime>postPlayback.start && !this.playbackPlayer.paused){
              postPlayback.resolve()
              postPlayback=null
            }
            if(markReady){
              blocks++
              peakIn=Math.max(peakIn,data.metrics.input_peak||0)
              peakOut=Math.max(peakOut,data.metrics.output_peak||0)
              if(blocks>=2&&(!live||(peakIn>.001&&peakOut>.0001))){
                markReady();markReady=null
              }
            }
            if(data.metrics.render_quantum_frames)this.latency.quantumFrames=data.metrics.render_quantum_frames;
            this.onMetrics?.({ ...data.metrics, baseLatencyMs: this.latency.baseMs,
              outputLatencyMs: this.latency.outputMs });
          }
        };
        node.onprocessorerror = () => {
          clearTimeout(timeout);
          reject(new Error('El procesador de audio se detuvo.'));
          this.fail('El procesador de audio se detuvo. Vuelve a iniciar el audio.');
        };
      });
      await ready;
      if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.');
      this.source = virtual ? context.createGain() : demoBuffer ? context.createBufferSource() : live?.source??context.createMediaStreamSource(stream);
      if(virtual){
        this.source.channelCount = 1;
        this.source.channelCountMode = 'explicit';
        this.inputInfo = {label:'Guitarra táctil',channelCount:1};
      }
      this.demoMode = Boolean(demoBuffer);
      if (demoBuffer) { this.source.buffer = demoBuffer; this.source.loop = true; this.source.loopStart = Math.max(0, Math.min(demoBuffer.duration || 0, Number(options.demoLoopStart) || 0)); }
      this.inputChannel = channel;
      this.sourceGain=context.createGain();this.source.connect(this.sourceGain);
      await wirePedals(context,this.sourceGain,node,channel);
      this.sourceGain.connect(node,0,1);
      const keyUpdate=()=>node.port.postMessage({type:'gate-key',active:!!(pedalMask()&15)});
      this.unwatchKey=watchPedalMask(keyUpdate);
      keyUpdate();
      if(this.epoch!==epoch)throw Error('Inicio de audio cancelado.');
      await this.connectOutput(node,context,live);
      if(this.epoch!==epoch)throw Error('Inicio de audio cancelado.');
      live?.detachMeters();
      for (const track of stream?.getAudioTracks() || []) track.addEventListener('ended', () => {
        if (!this.stopping && this.epoch === epoch) this.fail('La entrada de audio se desconectó.');
      });
      context.onstatechange = () => {
        if (this.stopping || this.epoch !== epoch) return;
        if (this.starting && (stream || virtual)) return;
        if (context.state === 'running') this.status('running', this.demoMode ? 'DEMO · guitarra Runway → DSP real' : 'Audio activo · C++ / WebAssembly');
        else if (context.state === 'suspended' || context.state === 'interrupted') {
          this.status(context.state, 'Audio interrumpido. Pulsa Iniciar para reconectar.');
        }
      };
      if(context.state!=='running')await bounded(context.resume(),8000,'E10 · No arrancó el reloj del motor. Comprueba la salida de audio seleccionada.');
      if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.');
      if(live){
        live.step('Toca ahora · comprobando el canal 1 y la salida del motor…')
        const startedAt=context.currentTime
        await bounded(flowing,8000,()=>blocks<2?
          (context.currentTime-startedAt<.15?'E12A · El reloj de audio se detuvo antes de abrir 7/8.':'E12B · El reloj avanza pero el procesador no devuelve mediciones.'):
          peakIn<=.001?'E13 · La entrada funcionó en la prueba pero el motor no recibió una nota. Toca mientras se conecta.':
          'E14 · El motor recibe el canal 1 pero no genera señal de salida. Revisa el afinador, la puerta y el volumen.',live.signal)
        if (this.epoch !== epoch) throw new Error('Inicio de audio cancelado.')
        live.step('Canal 1 y motor verificados · abriendo audífonos 7/8…')
        await this.startPlayback(outputId,live.signal)
        // Confirm actual rendering still progresses after playback starts.
        const verified=new Promise(resolve=>{postPlayback={blocks:0,resolve,start:this.playbackPlayer.currentTime}})
        await bounded(verified,3500,()=>postPlayback?.blocks>=3?
          'E15 · El motor avanza pero la reproducción 7/8 está detenida.':
          'E16 · Se interrumpió el motor al iniciar la reproducción en 7/8.',live.signal)
        if (this.epoch!==epoch) throw new Error('Inicio de audio cancelado.')
      }
      // Ready only confirms module initialization. A silent input is valid,
      // but a stalled worklet must never be reported as running.
      if(flowing&&!live){
        const start=context.currentTime
        await bounded(flowing,5000,()=>context.currentTime-start<.15
          ?'E12A · Reloj de audio detenido. Comprueba la salida y prueba frecuencia automática.'
          :'E12B · El motor no devuelve bloques de audio. Revisa la salida elegida y vuelve a iniciar.',capture.signal)
        if(this.epoch!==epoch)throw Error('Inicio de audio cancelado.')
        if(track?.readyState==='ended')throw Error('E4 · Se perdió la entrada mientras iniciaba el motor.')
      }
      if (demoBuffer) this.source.start();
      const base = Number.isFinite(context.baseLatency) ? context.baseLatency * 1000 : null;
      const output = Number.isFinite(context.outputLatency) ? context.outputLatency * 1000 : null;
      this.latency = { baseMs: base, outputMs: output,
        totalEstimatedMs: !live && base !== null && output !== null ? base + output : null,
        quantumFrames: null, hint: latencyHint };
      const info = this.inputInfo, inputText = info ? `${info.label || 'Entrada'} · ${info.channelCount || '?'} canal(es) · ${(context.sampleRate / 1000).toLocaleString('es')} kHz` : '';
      this.status('running', this.demoMode ? 'DEMO · guitarra Runway → DSP real' : ['Audio activo', inputText, this.outputNote].filter(Boolean).join(' · '));
    } catch (error) {
      await this.stop();
      let message = error?.message || 'No se pudo iniciar el audio.';
      if (error?.name === 'NotAllowedError') message = 'Permiso de micrófono denegado. Autorízalo en el navegador y vuelve a iniciar.';
      if (error?.name === 'NotFoundError') message = 'No se encontró una entrada de audio. Conecta tu interfaz y vuelve a iniciar.';
      if (error?.name === 'NotSupportedError' && options.rate!=null) message='El navegador no pudo usar la frecuencia seleccionada. Prueba Automática.';
      if (error?.name === 'NotReadableError') message = 'La entrada está ocupada o no puede abrirse. Revisa la interfaz y otras aplicaciones.';
      this.status('error', message);
      throw new Error(message, { cause: error });
    } finally { this.starting = false; }
  }

  connectOutput(node,context){node.connect(context.destination);}

  async stop() {
    for(const p of this.loopRequests.values()){clearTimeout(p.timer);p.reject(new Error('El audio se detuvo durante la transferencia.'));}this.loopRequests.clear();
    this.soundcheckTap?.close();
    rackRateNotice('');
    this.stopping = true;
    this.captureController?.abort();this.captureController=null;
    ++this.epoch;
    const context = this.context;
    this.cancelReady?.();
    this.cancelReady = null;
    this.context = null;
    if (context) context.onstatechange = null;
    if (this.node) {
      try { this.node.port.postMessage({ type: 'stop' }); } catch { /* Release resources even after a port failure. */ }
      this.node.disconnect(); this.node.port.close();
    }
    try { this.source?.stop?.(); } catch { /* A source may already have ended. */ }
    this.source?.disconnect();
    this.unwatchKey?.();this.unwatchKey=null;disconnectPedals();this.sourceGain?.disconnect();this.sourceGain=null;
    this.stream?.getTracks().forEach(track => track.stop());
    this.node = this.source = this.stream = null;
    this.demoMode = false;
    this.latency = { baseMs: null, outputMs: null, totalEstimatedMs: null, quantumFrames: null, hint: null };
    if (context && context.state !== 'closed') await context.close();
    this.stopping = false;
    this.status('stopped', 'Audio detenido');
  }

  async fail(message) { await this.stop(); this.status('error', message); }
  createSoundcheckTap() {
    if (!this.running || !this.source) throw new Error('Inicia el audio antes de medir.');
    this.soundcheckTap?.close();
    const source = this.source, context = this.context;
    const splitter = context.createChannelSplitter(2);
    source.connect(splitter);
    const channels = this.inputChannel === 2 ? [0, 1] : [this.inputChannel || 0];
    const taps = channels.map(channel => {
      const analyser = context.createAnalyser(); analyser.fftSize = 4096; analyser.smoothingTimeConstant = 0;
      splitter.connect(analyser, channel);
      return {analyser, wave:new Float32Array(4096)};
    });
    const spectrum = new BapSpectrum(context.sampleRate);
    let closed = false;
    const tap = {sampleRate:context.sampleRate, read:() => {
      if (closed || !this.running || this.context !== context) throw new Error('La entrada de audio cambió; repite la prueba.');
      for(const t of taps)t.analyser.getFloatTimeDomainData(t.wave);
      return spectrum.measure(taps.map(t=>t.wave));
    }, close:()=>{if(closed)return;closed=true;try{source.disconnect(splitter);}catch{} splitter.disconnect();for(const t of taps)t.analyser.disconnect();if(this.soundcheckTap===tap)this.soundcheckTap=null;}};
    this.soundcheckTap=tap; return tap;
  }
  set(params,{transitionMs=0}={}) {
    const candidate = { ...this.params, ...params, ...(params.order ? { order: [...params.order] } : {}) };
    requireRoom(this.context,candidate);
    rackLoad(candidate);
    this.node?.port.postMessage({ type: 'params', params: this.monitorParams?.(candidate)??candidate,...(transitionMs>0?{transitionMs}:{} )});
    this.params = candidate;
  }
  action(name) {
    if(this.loopBusy)throw new Error('Espera a terminar la transferencia del loop.');
    const action = ACTIONS.findIndex(item => normalizeAction(item) === normalizeAction(name));
    if (action < 0) throw new Error(`Acción desconocida: ${name}`);
    if (!this.running) throw new Error('Inicia el audio para usar SOLO y el looper.');
    this.node.port.postMessage({ type: 'action', action });
  }
  loopRPC(op,fields={}){
    if(!this.running)return Promise.reject(new Error('Inicia audio para acceder al looper.'));
    const id=++this.rpcId;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.loopRequests.delete(id);reject(new Error('El looper no respondió.'));},5000);this.loopRequests.set(id,{resolve,reject,timer});try{this.node.port.postMessage({type:'loop-rpc',op,id,...fields});}catch(e){clearTimeout(timer);this.loopRequests.delete(id);reject(e);}});
  }
  async exportLoop(progress=()=>{}){
    if(this.loopBusy)throw new Error('Ya hay una transferencia de loop.');this.loopBusy=true;const epoch=this.epoch;
    try{const info=await this.loopRPC('export-begin'),samples=new Float32Array(info.frames*2);
      for(let offset=0;offset<info.frames;offset+=2048){if(epoch!==this.epoch)throw new Error('Cambió la entrada.');const n=Math.min(2048,info.frames-offset),chunk=await this.loopRPC('read',{offset,frames:n});samples.set(chunk,offset*2);progress((offset+n)/info.frames);}
      await this.loopRPC('finish');return {...info,samples};
    }finally{if(epoch===this.epoch&&this.running)await this.loopRPC('cancel').catch(()=>{});this.loopBusy=false;}
  }
  async importLoop({samples,rate},progress=()=>{}){
    if(this.loopBusy)throw new Error('Ya hay una transferencia de loop.');
    if(!(samples instanceof Float32Array)||!samples.length||samples.length%2||!this.context||rate!==this.context.sampleRate||samples.length/2>rate*60||!samples.every(Number.isFinite))throw new Error('Loop incompatible: usa la misma frecuencia del audio activo y hasta 60 s.');
    this.loopBusy=true;const epoch=this.epoch;
    try{await this.loopRPC('import-begin',{frames:samples.length/2});for(let offset=0;offset<samples.length/2;offset+=2048){if(epoch!==this.epoch)throw new Error('Cambió la entrada.');const n=Math.min(2048,samples.length/2-offset);await this.loopRPC('write',{offset,samples:samples.slice(offset*2,(offset+n)*2)});progress((offset+n)/(samples.length/2));}await this.loopRPC('finish');}
    finally{if(epoch===this.epoch&&this.running)await this.loopRPC('cancel').catch(()=>{});this.loopBusy=false;}
  }
}
