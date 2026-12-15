import {monitorLevel} from './monitor-level196.js'
import {bypassPedals,pedalMask,watchPedalMask} from './lab-pedales/rack.js?v=324'
import {tempo,stopOrbit,connectOrbit} from '../orbita.js?v=orbit307'
import {ampLevel} from '../amp-levels.js?v=level110'
const edition=document.documentElement.dataset.edition
import {bounded,stopTracks} from './capture-io.js?v=154';
import {routeOutput} from './fx-routing.js?v=route146';
import {observeOutputLevel} from '../output238.mjs?v=317';
import {micChain,micDefaults} from './amp-editor-mic.js?v=mic-2';
// Versión web: el audio usa el mismo DSP C++ compilado a WebAssembly dentro de un AudioWorklet.
import {PedalAudio as BrowserAudio} from './audio.js?v=324';
export class PedalAudio extends BrowserAudio{
  constructor({onMetrics,onStatus}={}){
    super({onMetrics:m=>{
      this.outputMeter?.read(m);
      onMetrics?.(m);
      window.dispatchEvent(new CustomEvent('guitair-web-metrics',{detail:m}));
    },onStatus});
    this.isNative=false;this.latency=this.latency||{};this.nativeStatus={backend:'Web Audio'};
  }
  // La caja 1960AX medida del motor ya viene grabada con un SM57: en ese caso el micro elegido solo aporta su diferencia con el SM57.
  cabinetMic(params=this.lastParams||this.params){
    const rate=this.context?.sampleRate;
    return params&&params.amp_enabled&&params.amp_type===4&&params.reference_cab_enabled&&[44100,48000,96000].includes(rate)?'shure-sm57':undefined;
  }
  micSettings(){const m={...micDefaults,...(this.ampMic||{})};delete m.capturedWith;const c=this.cabinetMic();return c?{...m,capturedWith:c}:m;}
  // El probador cambia sólo la entrada del motor en directo, sin escribir presets.
  setTouchProfile(profile,params){
    this.touchProfile=profile;
    this.set(params);
    window.dispatchEvent(new Event('guitair-touch-profile'));
  }
  set(params,options){
    if(this.touchProfile)params={...params,...this.touchProfile.values};
    const res=super.set(params,options);this.lastParams=this.params;
    tempo(this.params);bypassPedals(this.params.bypass)
    this.updateAmpMonitor?.(this.params)
    if(this.ampOutput)this.ampOutput.gain.setTargetAtTime(ampLevel(this.params,edition),this.context.currentTime,.018)
    const c=this.cabinetMic();if(c!==this.appliedCabinetMic){this.appliedCabinetMic=c;this.updateAmpMic?.(this.micSettings());}
    return res;
  }
  setAmpMic(value){
    this.ampMic={...micDefaults,...value};delete this.ampMic.capturedWith;
    this.updateAmpMic?.(this.micSettings());
  }
  async connectOutput(node,ctx,live){
    this.ampOutput=ctx.createGain();
    this.appliedCabinetMic=this.cabinetMic();this.updateAmpMic=micChain(ctx,node,this.ampOutput,this.micSettings());
    this.monitor=ctx.createGain();this.ampOutput.gain.value=ampLevel(this.params,edition)
    const postFX=ctx.createGain()
    // Protect the complete stereo mix, including Órbita and the phone.
    await ctx.audioWorklet.addModule(new URL('../monitor-199.js?v=318',import.meta.url).href)
    if(ctx!==this.context)throw Error('Audio detenido')
    const guard=this.monitorGuard=new AudioWorkletNode(ctx,'guitair-monitor-199',{outputChannelCount:[2]})
    guard.connect(this.monitor)
    this.outputMeter=observeOutputLevel(this.monitor)
    let output=guard
    this.testerLevel=null
    if(this.inputInfo?.label==='Guitarra táctil'){
      output=this.testerLevel=ctx.createGain()
      output.gain.value=10**((this.testerDb??0)/20)
      output.connect(guard)
    }
    const trim=ctx.createGain()
    const level=p=>monitorLevel(p,pedalMask())
    trim.gain.value=level(this.params)
    postFX.connect(trim).connect(output)
    this.updateAmpMonitor=p=>trim.gain.setTargetAtTime(level(p),ctx.currentTime,.008)
    this.unwatchMask?.()
    this.unwatchMask=watchPedalMask(()=>this.updateAmpMonitor?.(this.params))
    await connectOrbit(ctx,this.ampOutput,postFX)
    if(ctx!==this.context)throw Error('Audio detenido')
    if(this.outputNote&&this.pair!=='stereo')throw Error(this.outputNote)
    if(!live){routeOutput(ctx,this.monitor,this.pair);return}
    // Keep a zero-gain connection to the original clock. Only the processed
    // signal is sent to the stereo media stream. No dry or default output.
    const silent=this.silentClock=ctx.createGain()
    silent.gain.value=0
    this.monitor.connect(silent).connect(ctx.destination)
    this.playbackBus=ctx.createMediaStreamDestination()
    this.monitor.connect(this.playbackBus)
  }
  async startPlayback(outputId,signal){
    const player=this.playbackPlayer=new Audio()
    player.playsInline=true
    if(!outputId||!player.setSinkId)throw Error('E11 · Abre el enlace en Chrome o Edge para seleccionar la salida 7/8.')
    try{
      await bounded(player.setSinkId(outputId),6000,'E11 · No respondió la salida 7/8.',signal)
      if(signal.aborted||this.playbackPlayer!==player||player.sinkId!==outputId)throw Error('Salida incorrecta')
    }catch(e){
      if(signal.aborted)throw e
      throw Error('E11 · El motor recibe la guitarra, pero el navegador no pudo seleccionar la salida 7/8.')
    }
    player.srcObject=this.playbackBus.stream
    try{
      await bounded(player.play(),6500,'E15 · No se inició la reproducción en 7/8.',signal)
      if(player.paused||player.error||player.sinkId!==outputId)throw Error('Salida inactiva')
    }catch(e){
      if(signal.aborted)throw e
      throw Error(e.name==='NotAllowedError'?'E15 · El navegador bloqueó la reproducción. Permite sonido en este sitio.':'E15 · El motor recibe señal pero no arrancó la reproducción en 7/8.')
    }
    player.onerror=()=>{if(this.playbackPlayer===player)this.fail('Se interrumpió la reproducción en 7/8.')}
  }
  async stop(){
    const player=this.playbackPlayer
    this.playbackPlayer=null
    if(player){player.onerror=null;player.pause();player.srcObject=null}
    stopTracks(this.playbackBus?.stream);this.playbackBus=null
    this.silentClock?.disconnect();this.silentClock=null
    this.monitorGuard?.disconnect();this.monitorGuard=null
    this.outputMeter?.disconnect();this.outputMeter=null
    this.unwatchMask?.()
    this.unwatchMask=null
    this.updateAmpMonitor=null
    stopOrbit()
    this.monitor?.disconnect();this.monitor=null;
    this.ampOutput?.disconnect();
    this.ampOutput=null;this.updateAmpMic=null;
    await super.stop();
  }
  async start(options={}){
    this.outputNote='';this.requestedIn=options.inputId||'';this.requestedOut=options.outputId||'';this.pair=options.pair||'stereo';await super.start(options);
    const i=this.inputInfo,rate=this.context?.sampleRate;
    // Se muestra en la barra del motor: qué interfaz, cuántos canales y a qué frecuencia entró de verdad.
    this.nativeStatus={backend:i?`${i.label||'Entrada'} · ${i.channelCount||'?'} canal(es) · ${(rate/1000).toLocaleString('es')} kHz${this.outputNote?' · '+this.outputNote:''}`:'Web Audio'};
    window.dispatchEvent(new CustomEvent('guitair-native-message',{detail:'Audio activo: '+this.nativeStatus.backend}));
  }
}
