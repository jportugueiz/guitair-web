import {routeOutput} from './fx-routing.js?v=fx91';
import {micChain,micDefaults} from './amp-editor-mic.js?v=mic-2';
// Versión web: el audio usa el mismo DSP C++ compilado a WebAssembly dentro de un AudioWorklet.
import {PedalAudio as BrowserAudio} from './audio.js?v=led83';
export class PedalAudio extends BrowserAudio{
  constructor({onMetrics,onStatus}={}){
    super({onMetrics:m=>{onMetrics?.(m);window.dispatchEvent(new CustomEvent('guitair-web-metrics',{detail:m}));},onStatus});
    this.isNative=false;this.latency=this.latency||{};this.nativeStatus={backend:'Web Audio'};
  }
  // La caja 1960AX medida del motor ya viene grabada con un SM57: en ese caso el micro elegido solo aporta su diferencia con el SM57.
  cabinetMic(params=this.lastParams||this.params){
    const rate=this.context?.sampleRate;
    return params&&params.amp_enabled&&params.amp_type===4&&params.reference_cab_enabled&&[44100,48000,96000].includes(rate)?'shure-sm57':undefined;
  }
  micSettings(){const m={...micDefaults,...(this.ampMic||{})};delete m.capturedWith;const c=this.cabinetMic();return c?{...m,capturedWith:c}:m;}
  set(params,options){
    const res=super.set(params,options);this.lastParams=this.params;
    const c=this.cabinetMic();if(c!==this.appliedCabinetMic){this.appliedCabinetMic=c;this.updateAmpMic?.(this.micSettings());}
    return res;
  }
  setAmpMic(value){
    this.ampMic={...micDefaults,...value};delete this.ampMic.capturedWith;
    this.updateAmpMic?.(this.micSettings());
  }
  connectOutput(node,ctx){
    this.ampOutput=ctx.createGain();
    this.appliedCabinetMic=this.cabinetMic();this.updateAmpMic=micChain(ctx,node,this.ampOutput,this.micSettings());
    this.monitor=ctx.createGain();this.ampOutput.connect(this.monitor);
    if(this.outputNote&&this.pair==='78')throw Error(this.outputNote)
    routeOutput(ctx,this.monitor,this.pair);
  }
  async stop(){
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
