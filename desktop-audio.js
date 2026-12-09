// Versión web: el audio usa el mismo DSP C++ compilado a WebAssembly dentro de un AudioWorklet.
import {PedalAudio as BrowserAudio} from './audio.js?v=5b9e88494d';
export class PedalAudio extends BrowserAudio{
  constructor({onMetrics,onStatus}={}){
    super({onMetrics:m=>{onMetrics?.(m);window.dispatchEvent(new CustomEvent('guitair-web-metrics',{detail:m}));},onStatus});
    this.isNative=false;this.latency=this.latency||{};this.nativeStatus={backend:'Web Audio'};
  }
  async start(options={}){
    this.outputNote='';await super.start(options);
    const i=this.inputInfo,rate=this.context?.sampleRate;
    // Se muestra en la barra del motor: qué interfaz, cuántos canales y a qué frecuencia entró de verdad.
    this.nativeStatus={backend:i?`${i.label||'Entrada'} · ${i.channelCount||'?'} canal(es) · ${(rate/1000).toLocaleString('es')} kHz${this.outputNote?' · '+this.outputNote:''}`:'Web Audio'};
    window.dispatchEvent(new CustomEvent('guitair-native-message',{detail:'Audio activo: '+this.nativeStatus.backend}));
  }
}
