import {micChain,micDefaults} from './amp-editor-mic.js';
// Versión web: el audio usa el mismo DSP C++ compilado a WebAssembly dentro de un AudioWorklet.
import {PedalAudio as BrowserAudio} from './audio.js';
export class PedalAudio extends BrowserAudio{
  constructor({onMetrics,onStatus}={}){
    super({onMetrics:m=>{onMetrics?.(m);window.dispatchEvent(new CustomEvent('guitair-web-metrics',{detail:m}));},onStatus});
    this.isNative=false;this.latency=this.latency||{};this.nativeStatus={backend:'Web Audio'};
  }
  setAmpMic(value){
    this.ampMic={...micDefaults,...value};
    this.updateAmpMic?.(this.ampMic);
  }
  connectOutput(node,ctx){
    this.ampOutput=ctx.createGain();
    this.updateAmpMic=micChain(ctx,node,this.ampOutput,this.ampMic||micDefaults);
    this.ampOutput.connect(ctx.destination);
  }
  async stop(){
    this.ampOutput?.disconnect();
    this.ampOutput=null;this.updateAmpMic=null;
    await super.stop();
  }
  async start(options={}){
    this.outputNote='';await super.start(options);
    const i=this.inputInfo,rate=this.context?.sampleRate;
    // Se muestra en la barra del motor: qué interfaz, cuántos canales y a qué frecuencia entró de verdad.
    this.nativeStatus={backend:i?`${i.label||'Entrada'} · ${i.channelCount||'?'} canal(es) · ${(rate/1000).toLocaleString('es')} kHz${this.outputNote?' · '+this.outputNote:''}`:'Web Audio'};
    window.dispatchEvent(new CustomEvent('guitair-native-message',{detail:'Audio activo: '+this.nativeStatus.backend}));
  }
}
