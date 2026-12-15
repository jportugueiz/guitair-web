// Barrido · wah manual. Aproximación de la resonancia de la red LC del GCB95.
// Smith, LAC 2008, §4.1.2 (https://lac.linuxaudio.org/2008/download/papers/22.pdf):
// interpolación de frecuencia y Q de tres mediciones. El manual GCB95 da
// máximos de 19,5 y 19 dB antes de compensar el nivel para la pedalera.
// No hay seguidor de envolvente: la primera perilla hace de balancín.
const clamp=x=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):.5
// Ajustes internos medidos con DI en cinco posiciones. Además se atenúa
// dinámicamente la resonancia en tick(). Ver revision306/barrido.py.
const trims=[.3982,.4805,.69011678,.93330911,1.04430042]
export class Barrido {
  constructor(sr){
    this.sr=sr
    this.slew=1-Math.exp(-1/(.012*sr))
    this.rackTrim=1
    this.energyRate=-Math.expm1(-1/(.080*sr))
    this.attack=-Math.expm1(-1/(.006*sr))
    this.release=-Math.expm1(-1/(.350*sr))
    this.set(.5,.5,.5)
    this.reset()
  }
  set(a,b,c){
    const position=clamp(a)
    const i=Math.min(3,Math.floor(position*4))
    const trim=trims[i]+(4*position-i)*(trims[i+1]-trims[i])
    const f=450*2**(2.3*position)
    const q=2**(3-2*position+1.7*(clamp(b)-.5))
    this.G=Math.tan(Math.PI*f/this.sr)
    this.K=1/q
    this.V=trim*10**((19.5-.5*position)/20)
    this.level=2*clamp(c)
  }
  reset(){
    this.s1=this.s2=0
    this.inputPower=this.bandPower=0;this.protection=1;this.outputLevel=this.level
    this.g=this.G;this.k=this.K;this.v=this.V
  }
  tick(x){
    // Dos integradores trapezoidales con realimentación implícita. El ancho
    // cambia con la posición; el control de resonancia no amplifica el pico.
    const g=this.g+=(this.G-this.g)*this.slew
    const k=this.k+=(this.K-this.k)*this.slew
    const v=this.v+=(this.V-this.v)*this.slew
    const mid=(this.s1+g*(x-this.s2))/(1+g*(g+k))
    const low=this.s2+g*mid
    this.s1=2*mid-this.s1
    this.s2=2*low-this.s2
    // Monitor resonance before the musician's level knob. Attenuation only.
    const band=v*k*mid
    this.inputPower+=this.energyRate*(x*x-this.inputPower)
    this.bandPower+=this.energyRate*(band*band*this.rackTrim*this.rackTrim-this.bandPower)
    const limit=1.41253754*this.inputPower+1e-10
    const target=this.bandPower>limit?Math.sqrt(limit/this.bandPower):1
    this.protection+=(target-this.protection)*(target<this.protection?this.attack:this.release)
    this.outputLevel+=(this.level-this.outputLevel)*this.slew
    const out=band*this.protection*this.outputLevel
    // Suaviza únicamente los extremos antes del limitador común.
    return Math.abs(out)<.78?out:Math.sign(out)*(.78+.15*Math.tanh((Math.abs(out)-.78)/.15))
  }
}
