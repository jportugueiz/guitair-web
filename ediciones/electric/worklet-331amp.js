// The render callback calls the original C++ DSP; it does not build JS effects.
const PARAM_KEYS = [
  'bypass', 'input_gain_db', 'output_gain_db', 'eq_enabled',
  'hp_hz', 'lp_hz', 'low_db', 'mid_db', 'high_db', 'low_hz', 'mid_hz', 'high_hz', 'mid_q',
  'notch_hz', 'notch_q', 'notch_db', 'comp_enabled', 'comp_rms', 'comp_threshold_db', 'comp_ratio',
  'comp_attack_ms', 'comp_release_ms', 'comp_knee_db', 'comp_makeup_db',
  'delay_enabled', 'delay_sync', 'delay_ping_pong', 'delay_ms', 'bpm', 'delay_beats',
  'delay_mix', 'delay_feedback', 'delay_hp_hz', 'delay_lp_hz', 'reverb_enabled',
  'reverb_mix', 'reverb_decay', 'reverb_damping', 'reverb_predelay_ms', 'mod_enabled', 'mod_type',
  'mod_mix', 'mod_rate_hz', 'mod_depth_ms', 'mod_feedback', 'polarity', 'saturation_enabled',
  'saturation_drive', 'solo_boost_db', 'solo_presence_db', 'solo_delay_mix', 'loop_quantize',
  'loop_beats', 'loop_level', 'loop_feedback',
  'eq8_enabled',
  'eq8_63_db','eq8_63_type','eq8_125_db','eq8_125_type','eq8_250_db','eq8_250_type','eq8_500_db','eq8_500_type',
  'eq8_1000_db','eq8_1000_type','eq8_2000_db','eq8_2000_type','eq8_4000_db','eq8_4000_type','eq8_8000_db','eq8_8000_type',
  'reverb_type','reverb_hp_hz','reverb_lp_hz','delay_color','delay_drive',
  'metro_enabled','metro_level_db','metro_beats','metro_division','metro_tone_hz','metro_accent',
  // 0.8.0: mismos parámetros que la aplicación nativa (compuerta, IR, afinador, guitarra, EQ maestro 31)
  'gate_threshold_db','gate_attack_ms','gate_hold_ms','gate_release_ms','gate_range_db','ir_mix',
  'ir_gain_db','tuner_reference_hz','saturation_tone','saturation_level_db','wah_position','wah_depth',
  'wah_mix','pitch_semitones','pitch_mix','amp_gain','amp_tone','amp_level_db',
  'cab_mix','master_eq31_20_db','master_eq31_25_db','master_eq31_31_5_db','master_eq31_40_db','master_eq31_50_db',
  'master_eq31_63_db','master_eq31_80_db','master_eq31_100_db','master_eq31_125_db','master_eq31_160_db','master_eq31_200_db',
  'master_eq31_250_db','master_eq31_315_db','master_eq31_400_db','master_eq31_500_db','master_eq31_630_db','master_eq31_800_db',
  'master_eq31_1000_db','master_eq31_1250_db','master_eq31_1600_db','master_eq31_2000_db','master_eq31_2500_db','master_eq31_3150_db',
  'master_eq31_4000_db','master_eq31_5000_db','master_eq31_6300_db','master_eq31_8000_db','master_eq31_10000_db','master_eq31_12500_db',
  'master_eq31_16000_db','master_eq31_20000_db','saturation_type','amp_type','cab_type','gate_enabled',
  'ir_enabled','tuner_enabled','tuner_mute','reverb_fdn_enabled','wah_enabled','wah_auto',
  'pitch_enabled','amp_enabled','cab_enabled','master_eq31_enabled','reference_cab_enabled','svt_controls_enabled','svt_bass','svt_mid','svt_treble','svt_mid_frequency','svt_ultra_hi','orange_fac_enabled','orange_fac_position','orange_controls_enabled','orange_bass','orange_treble','orange_volume','b15_controls_enabled','b15_bass','b15_treble','amp_eq3_enabled','amp_eq3_bass','amp_eq3_mid','amp_eq3_treble','aguilar_deep','aguilar_bright','vox_tremolo','marshall_channel','amp_input_pad','roland_space','fishman_phase','b15_interstage_enabled','b15_volume','b15_ultra_hi','b15_ultra_lo','instrument_voice','instrument_63_db','instrument_125_db','instrument_250_db','instrument_500_db','instrument_1000_db','instrument_2000_db','instrument_4000_db','instrument_8000_db','instrument_source',
  'fx_routing','reverb_shimmer','delay_mod',
  'twin_channel','twin_bright_normal','twin_bright_vibrato','twin_reverb','twin_speed','twin_intensity',
  'bassman_channel','bassman_normal_volume','bassman_bright_volume',
];
const LOOP_STATES = ['empty', 'recording', 'playing', 'overdubbing', 'stopped'];

// WASI is used only to link libc++ and malloc. No filesystem/network is available.
function wasiImports() {
  return { wasi_snapshot_preview1: {
    fd_close: () => 8,
    fd_seek: () => 8,
    fd_write: () => 8,
    proc_exit: (code) => { throw new Error(`DSP WASI terminó (${code}).`); },
    environ_sizes_get: () => 0,
    environ_get: () => 0,
  }};
}

class PedalProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.active = true;
    this.frameCount = 0;
    this.lastMeterFrame = 0;
    this.channel = options.processorOptions.channel ?? 0;
    const instance = new WebAssembly.Instance(options.processorOptions.module, wasiImports());
    this.dsp = instance.exports;
    this.dsp._initialize?.();
    // La memoria del motor crece solo durante pedal_init (fuera de process()). El looper reserva hasta 60 s a 48 kHz
    // (el mismo número de muestras a frecuencias más altas); instancias sin looper (estudio, render) piden 1 s.
    const wanted=Number(options.processorOptions.loopSeconds);
    const loopSeconds=Number.isFinite(wanted)?Math.min(60,Math.max(1,wanted)):Math.min(60,60*48000/sampleRate);
    if (!this.dsp.pedal_init(sampleRate, loopSeconds)) throw new Error('Frecuencia DSP no compatible.');
    // Capture every view after prepare: no memory growth or buffer creation in process().
    const memory = this.dsp.memory.buffer;
    this.key = new Float32Array(memory,this.dsp.pedal_gate_key(0),256);
    this.useKey=false;
    this.input = new Float32Array(memory, this.dsp.pedal_input(), 256);
    this.output = new Float32Array(memory, this.dsp.pedal_output(), 256);
    if(this.dsp.pedal_parameter_count()!==PARAM_KEYS.length+5)
      throw new Error('El motor WebAssembly y la consola corresponden a versiones distintas.');
    this.params = new Float32Array(memory, this.dsp.pedal_parameters(), PARAM_KEYS.length+5);
    this.meters = new Float64Array(memory, this.dsp.pedal_metrics(), 20);
    this.loopChunk=new Float32Array(memory,this.dsp.pedal_loop_chunk(),4096);this.loopTransfer=null;
    this.metrics = {
      input_peak: 0, output_peak: 0, input_rms: 0, output_rms: 0,
      compressor_reduction_db: 0, limiter_reduction_db: 0,
      loop_seconds: 0, loop_position: 0, loop_state: 'empty', solo: false,
      loop_pending: false, processed_frames: 0, nonfinite_samples: 0, limited_samples: 0,
      sample_rate: sampleRate,
      compressor_input_db:-120,compressor_output_db:-120,metro_beat:0,render_quantum_frames:0,
    };
    this.message = { type: 'metrics', metrics: this.metrics };
    this.port.onmessage = ({ data }) => {
      if (data.type === 'params') this.set(data.params,data.transitionMs);
      else if (data.type === 'watch-instrument') {
        this.receipt = {type:'instrument-ready', token:data.token, voice:0, end:0};
        // 14 time constants of the slowest instrument blend (10 ms):
        // the remainder is below 1e-6. Count rendered audio, not wall time.
        this.settleFrames = Math.ceil(sampleRate * .14);
      }
      else if (data.type === 'action') {if(!this.loopTransfer||data.action<3)this.dsp.pedal_action(data.action);}
      else if (data.type === 'loop-rpc') this.transfer(data);
      else if (data.type === 'gate-key') this.useKey=!!data.active;
      else if (data.type === 'trails') this.dsp.pedal_scene_trails?.(data.on ? 1 : 0); // Modo Vivo: colas de delay/reverb
      else if (data.type === 'stop') this.active = false;
    };
    this.set(options.processorOptions.params || {});
    this.port.postMessage({ type: 'ready', sampleRate });
  }

  set(values,transitionMs=0) {
    for (let i = 0; i < PARAM_KEYS.length; ++i) {
      const value = values[PARAM_KEYS[i]];
      if (typeof value === 'boolean') this.params[i] = value ? 1 : 0;
      else if (typeof value === 'number' && Number.isFinite(value)) this.params[i] = value;
    }
    // OR120: reservar margen antes del limitador, sin tocar la saturación del previo.
    // Guardar el nivel solicitado, no acumular compensación en mensajes parciales.
    // La consola calibra la salida completa antes del limitador. El
    // resto de clientes (DAW, análisis) conserva el nivel original.
    if(Number.isFinite(values.ampMonitorGain))this.dsp.pedal_amp_monitor(values.ampMonitorGain);
    const masterIndex=PARAM_KEYS.indexOf('amp_level_db');
    if(Number.isFinite(values.amp_level_db)||this.requestedMaster===undefined)
      this.requestedMaster=this.params[masterIndex];
    const requested=this.requestedMaster;
    const model=this.params[PARAM_KEYS.indexOf('amp_type')];
    let effective=requested;
    if(model===7&&requested>-18)effective=-18+(requested+18)*.5;
    // Mantener el centro y reservar margen en la mitad superior. E4m queda intacto.
    if(model===18&&requested>-9)effective=-9+(requested+9)*.4;

    // Super Lead: reserva medida a la salida del modelo. No altera la excitación
    // de la etapa, el valor guardado ni el punto central de fábrica (2, -9).
    if(model===4){
      const gain=this.params[PARAM_KEYS.indexOf('amp_gain')];
      const drive=20*Math.log10(Math.max(1,gain/2));
      const compensation=drive<=12?drive:12+Math.tanh(drive-12);
      const knee=drive<=12?drive:12+3*Math.tanh((drive-12)/3);
      const headroom=6+knee/2-compensation;
      effective=requested-compensation*(requested+24)/30-headroom*Math.max(0,(requested+9)/15);
    }
    // Clean: margen de salida medido con la DI de esta edición.
    // Conservar el mínimo y el punto medio de fábrica sin alterar el previo.
    if(model===0){
      const gain=this.params[PARAM_KEYS.indexOf('amp_gain')];
      const trim=10*Math.log10(Math.max(1,gain/3));
      effective=requested-trim*(requested+24)/30-4.5*Math.max(0,(requested+9)/15);
    }
    const upper=Math.max(0,(requested+9)/15);
    if(model===5)effective=requested-6.5*upper;
    if(model===26){
      const gain=this.params[PARAM_KEYS.indexOf('amp_gain')];
      const reserve=6+2*Math.min(1,Math.max(0,(gain-6)/3));
      effective=requested-reserve*upper;
    }
    if(model===6||model===16){
      const gain=this.params[PARAM_KEYS.indexOf('amp_gain')];
      const margin=model===6?6+18*Math.log10(Math.max(1,gain/6.5)):4+9*Math.log10(Math.max(1,gain/3));
      effective=requested-margin*upper;
    }
    this.params[masterIndex]=effective;
    if (Array.isArray(values.order) && values.order.length === 5) {
      const names = { eq: 0, compressor: 1, modulation: 2, delay: 3, reverb: 4 };
      const order = values.order.map(value => typeof value === 'string' ? names[value.toLowerCase()] : value);
      if (new Set(order).size === 5 && order.every(value => Number.isInteger(value) && value >= 0 && value <= 4)) {
        for (let i = 0; i < 5; ++i) this.params[PARAM_KEYS.length + i] = order[i];
      }
    }
    if(Number.isFinite(transitionMs)&&transitionMs>0)this.dsp.pedal_scene_commit(Math.min(2000,transitionMs));else this.dsp.pedal_commit();
  }
  transfer(data){
    try{
      let result=null;const {op,offset,frames}=data;
      if(op==='export-begin'){
        if(this.loopTransfer)throw new Error('Ya hay una transferencia.');
        this.dsp.pedal_metrics();if(this.meters[8]===1||this.meters[8]===3)throw new Error('Detén la grabación o el overdub antes de guardar.');
        const n=this.dsp.pedal_loop_frames();if(!n)throw new Error('El loop está vacío.');
        this.dsp.pedal_action(8);this.loopTransfer='export';result={frames:n,rate:sampleRate};
      }else if(op==='read'){
        if(this.loopTransfer!=='export'||!Number.isSafeInteger(offset)||!Number.isInteger(frames)||frames<1||frames>2048||!this.dsp.pedal_loop_read(offset,frames))throw new Error('Lectura de loop inválida.');
        result=this.loopChunk.slice(0,frames*2);
      }else if(op==='import-begin'){
        if(this.loopTransfer)throw new Error('Ya hay una transferencia.');
        this.dsp.pedal_metrics();if(this.meters[8]===1||this.meters[8]===3)throw new Error('Detén la grabación o el overdub antes de cargar.');
        this.dsp.pedal_action(8);if(!Number.isSafeInteger(frames)||!this.dsp.pedal_loop_begin(frames))throw new Error('Loop fuera de capacidad.');this.loopTransfer='import';
      }else if(op==='write'){
        if(this.loopTransfer!=='import'||!(data.samples instanceof Float32Array)||data.samples.length<2||data.samples.length>4096||data.samples.length%2||!Number.isSafeInteger(offset))throw new Error('Bloque de audio inválido.');
        this.loopChunk.set(data.samples);if(!this.dsp.pedal_loop_write(offset,data.samples.length/2))throw new Error('Audio de loop inválido o fuera de secuencia.');
      }else if(op==='finish'){
        if(this.loopTransfer==='import'&&!this.dsp.pedal_loop_finish())throw new Error('La carga está incompleta.');this.loopTransfer=null;
      }else if(op==='cancel'){this.dsp.pedal_loop_cancel();this.loopTransfer=null;}
      else throw new Error('Operación de loop desconocida.');
      this.port.postMessage({type:'loop-rpc',id:data.id,result});
    }catch(e){this.port.postMessage({type:'loop-rpc',id:data.id,error:e.message});}
  }

  report() {
    this.dsp.pedal_metrics();
    const m = this.meters, result = this.metrics;
    result.input_peak = m[0]; result.output_peak = m[1];
    result.input_rms = m[2]; result.output_rms = m[3];
    result.compressor_reduction_db = m[4]; result.limiter_reduction_db = m[5];
    result.loop_seconds = m[6]; result.loop_position = m[7]; result.loop_state = LOOP_STATES[m[8]];
    result.solo = Boolean(m[9]); result.loop_pending = Boolean(m[10]);
    result.processed_frames = m[11]; result.nonfinite_samples = m[12]; result.limited_samples = m[13];
    result.compressor_input_db=m[14];result.compressor_output_db=m[15];result.metro_beat=m[16];
    result.tuner_hz=m[17];result.tuner_confidence=m[18];result.tuner_dbfs=m[19];
    result.scene_remaining_ms=this.dsp.pedal_scene_remaining()*1000/sampleRate;
    this.port.postMessage(this.message);
  }

  process(inputs, outputs) {
    const destination = outputs[0];
    if (!this.active || !destination?.length) return false;
    const source = inputs[0];
    const left = source?.[this.channel] || source?.[0];
    const right = this.channel === 2 ? (source?.[1] || left) : left;
    const direct=this.useKey?inputs[1]:null;
    const keyL=direct?.[this.channel]||direct?.[0];
    const keyR=this.channel===2?(direct?.[1]||keyL):keyL;
    this.dsp.pedal_gate_key(keyL?1:0);
    const frames = destination[0].length;
    this.metrics.render_quantum_frames=frames;
    // Worklet render quantum is currently 128, but process future larger quanta in bounded chunks.
    for (let offset = 0; offset < frames; offset += 128) {
      const count = Math.min(128, frames - offset);
      for (let i = 0; i < count; ++i) {
        this.input[i * 2] = left ? left[offset + i] : 0;
        this.input[i * 2 + 1] = right ? right[offset + i] : 0;
      }
      if(keyL)for(let i=0;i<count;++i){
        this.key[i*2]=keyL[offset+i];
        this.key[i*2+1]=keyR[offset+i];
      }
      this.dsp.pedal_process(count);
      for (let i = 0; i < count; ++i) {
        destination[0][offset + i] = this.output[i * 2];
        if (destination[1]) destination[1][offset + i] = this.output[i * 2 + 1];
      }
    }
    if (this.receipt && this.dsp.pedal_scene_remaining() === 0) {
      this.settleFrames -= frames;
      if (this.settleFrames <= 0) {
        this.receipt.voice = this.params[PARAM_KEYS.indexOf('instrument_voice')];
        this.receipt.end = (currentFrame + frames) / sampleRate;
        this.port.postMessage(this.receipt);
        this.receipt = null;
      }
    }
    this.frameCount += frames;
    if (this.frameCount - this.lastMeterFrame >= sampleRate / 15) {
      this.lastMeterFrame = this.frameCount;
      this.report();
    }
    return true;
  }
}
registerProcessor('pedalera-dsp', PedalProcessor);
