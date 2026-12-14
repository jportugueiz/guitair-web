// Corrección fija de salida después del circuito. DI eléctrica de 60 s,
// 48 kHz, mandos al 50 % y bypass a −27,467 dBFS RMS. Sin AGC ni cambios
// en los umbrales de recorte: TS808 +1,353, RAT 2 −5,638 y Pi −9,265 dB.
const centerTrim=[1.16854798,0.52249447,0.34416631]
class Banco extends AudioWorkletProcessor {
  constructor(){
    super()
    const {Pedal,Guard,rc}=globalThis.benzaiCircuits
    this.guard=new Guard(sampleRate);this.vol=this.want=0.25118864
    this.fx=[0,1,2].map(i=>new Pedal(sampleRate,i))
    this.target=-1;this.blend=[0,0,0];this.smooth=rc(31,sampleRate)
    this.delay=new Float64Array(24);this.idx=0;this.peak=0;this.tick=0
    this.port.onmessage=({data})=>{
      this.want=data.level;this.target=data.selected
      data.controls.forEach((knobs,k)=>this.fx[k].set(...knobs))
    }
  }
  process(inputs,outputs){
    const src=inputs[0][0],dst=outputs[0][0]
    for(let i=0;i<dst.length;i++){
      const x=src?src[i]:0
      const dry=this.delay[this.idx];this.delay[this.idx]=x;this.idx=(this.idx+1)%24
      let out=dry
      for(let n=0;n<3;n++){
        const w=this.blend[n]+=((n===this.target?1:0)-this.blend[n])*this.smooth
        if(n!==this.target && w<1e-7){
          if(w>0){
            const fx=this.fx[n];fx.up.fill(0);fx.down.fill(0);fx.s.fill(0)
            this.blend[n]=0
          }
          continue
        }
        const y=this.fx[n].process(x*1.6)*centerTrim[n]/1.6
        out+=w*(y-dry)
      }
      this.vol+=(this.want-this.vol)*this.smooth
      dst[i]=this.guard.process(out*this.vol)
      this.peak=Math.max(this.peak,Math.abs(dst[i]))
    }
    if(++this.tick>=15){this.port.postMessage(this.peak);this.tick=this.peak=0}
    return true
  }
}
registerProcessor('guitair-pedals-01',Banco)
