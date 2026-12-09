// Versión web: el audio usa el mismo DSP C++ compilado a WebAssembly dentro de un AudioWorklet.
import {PedalAudio as BrowserAudio} from './audio.js';
export class PedalAudio extends BrowserAudio{
  constructor({onMetrics,onStatus}={}){
    super({onMetrics:m=>{onMetrics?.(m);window.dispatchEvent(new CustomEvent('guitair-web-metrics',{detail:m}));},onStatus});
    this.isNative=false;this.latency=this.latency||{};this.nativeStatus={backend:'Web Audio'};
  }
}
