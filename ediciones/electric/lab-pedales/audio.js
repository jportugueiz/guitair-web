import {Metal,MetalEq} from './metal.js?v=eq147'
import {Barrido} from './barrido.js?v=167'
import {Drop,Expresion} from './afinacion.js?v=307'
// Corrección fija de salida después del circuito. DI eléctrica de 60 s,
// 48 kHz, mandos al 50 % y bypass a −27,467 dBFS RMS. Sin AGC ni cambios
// en los umbrales de recorte: TS808 +1,353, RAT 2 −5,638 y Pi −15,897 dB.
const centerTrim=[1.16854798,0.52249447,0.16038672226]
class Banco extends AudioWorkletProcessor {
  constructor(options){
    super()
    const {Pedal,Guard,rc}=globalThis.benzaiCircuits
    this.guard=new Guard(sampleRate);this.vol=this.want=0.25118864
    this.fx=[0,1,2].map(i=>new Pedal(sampleRate,i))
    this.fx.push(new Metal(sampleRate),new Barrido(sampleRate),new Drop(sampleRate),new Expresion(sampleRate))
    this.stack=[0,1,2].map(i=>new Pedal(sampleRate,i,4))
    this.stack.push(new Metal(sampleRate))
    this.blend=new Float64Array(this.fx.length)
    const module=options?.processorOptions?.stack
    this.refresh=0
    if(module){
      try{this.initKernel(module)}
      catch{this.kernel=null}
    }
    this.metalEq=new MetalEq(sampleRate)

    // Ajuste solo de exceso de energía después del último circuito activo.
    // Cada nodo de este banco es mono. No se enlazan los dos detectores.
    this.dryFixed=0
    this.driveTime=-Math.expm1(-1/(.025*sampleRate))
    this.driveQuick=-Math.expm1(-1/(.0005*sampleRate))
    this.driveSlew=-Math.expm1(-1/(.004*sampleRate))
    this.pauseFrames=Math.ceil(.016*sampleRate)
    this.driveQuiet=-Math.expm1(-1/(.012*sampleRate))
    this.driveDc=this.driveReserve=this.driveBody=0
    // El FIR aporta las primeras 24 muestras de la confirmación.
    this.dropHold=Math.max(0,Math.ceil(.00125*sampleRate)-24)
    this.dropRamp=Math.ceil(.0005*sampleRate)
    this.dropLeft=this.dropEnergy=this.dropThreshold=0
    this.driveAhead=0
    this.samplePeriod=1/sampleRate
    this.bodyRate=-Math.expm1(-1/(.085*sampleRate))
    this.driveArmed=true
    this.driveActive=false;this.pauseLeft=0
    this.driveMask=this.switchLeft=0
    this.driveLevelRate=-Math.expm1(-2*Math.PI*24/sampleRate)
    this.driveGain=this.driveLevel=this.driveWant=1
    this.dryLong=this.wetLong=this.dryShort=this.wetShort=0
    this.levelBlock=new Float64Array(128)
    const pitch=options?.processorOptions?.pitch
    if(pitch){
      try{
        this.fx[5].accelerate(pitch)
        this.fx[6].accelerate(pitch)
      }catch{
        this.fx[5]=new Drop(sampleRate)
        this.fx[6]=new Expresion(sampleRate)
      }
    }
    this.stackMix=0;this.useStack=false
    this.target=0;this.smooth=rc(31,sampleRate)
    this.delay=new Float64Array(24);this.warm=0;this.idx=0;this.peak=0;this.tick=0
    const unavailableMask=options?.processorOptions?.unavailableMask??8
    this.port.onmessage=({data})=>{
      if(data.type==='diagnostics'){
        this.port.postMessage({kernel:this.kernel?'WASM':'JS',mask:this.target,stack:this.useStack,pitch:this.fx[5].kernel&&this.fx[6].kernel?"WASM":"JS"})
        return
      }
      this.want=data.level;this.target=(data.mask??(data.selected>=0?1<<data.selected:0))&127&~unavailableMask
      data.controls.forEach((knobs,k)=>{
        if(k===3)this.metalEq.set(knobs[3],knobs[4],knobs[5],knobs[6])
        this.fx[k].set(...knobs)
        this.stack[k]?.set(...knobs)
      })
      this.refresh=Math.ceil(.15*sampleRate)
      const m=this.target&15
      // El último mando de salida escala la señal ya distorsionada. Los
      // anteriores siguen determinando la excitación de la etapa siguiente.
      if(m!==this.driveMask){
        this.driveBody=this.driveReserve=0
        this.driveMask=m
        this.switchLeft=2*this.pauseFrames
      }
      const last=31-Math.clz32(m)
      const level=last<0?.5:data.controls[last][2]
      this.driveWant=last<2?4*level/(3-2*level):2*level
      this.useStack=m===7||m===11||m===13||m>=14
    }
  }
  initKernel(module){
    // Las tablas y constantes se calculan una sola vez y son compartidas
    // con el camino JS. No hay asignaciones dentro del bucle de audio.
    const kernel=new WebAssembly.Instance(module).exports
    const [o,,f,m]=this.stack
    const view=ptr=>new Float64Array(kernel.memory.buffer,ptr)
    view(kernel.taps()).set(m.fir)
    view(kernel.overdrive()).set(o.tsClip.table)
    view(kernel.fuzz()).set(f.piClip.table)
    const logs=view(kernel.logs())
    for(let i=0;i<=4096;i++)logs[i]=Math.log1p(i*6/4096)
    this.params=view(kernel.params())
    this.params.set([o.a,o.b,o.tsC,1000/o.tsZ,2*o.tsZ,o.e,o.f,o.ud,o.g])
    this.params.set([f.h,f.piA,f.k,f.c,f.m,...centerTrim,
      m.hp,m.pre,m.low,m.ac,m.cut,m.roll,m.air,m.dc,
      m.mid.b,m.mid.a,m.mid.c,m.bass.b,m.bass.a,m.bass.c,m.high.b,m.high.a,m.high.c],23)
    this.kernel=kernel
    // Precalentar fuera de process antes de conectar los canales. Sin
    // inyectar señal ni conservar memoria de la prueba en el amplificador.
    this.blend.fill(1,0,4)
    this.refresh=1
    for(let i=0;i<512;i++)this.stacked(i===0?.05:0)
    this.blend.fill(0);kernel.reset()
  }
  fade(n){
    const on=(this.target>>n)&1,previous=this.blend[n]
    if(previous===on)return on
    const w=previous+(on-previous)*this.smooth
    if(Math.abs(on-w)>1e-7)return this.blend[n]=w
    if(!on){
      if(n<4)this.kernel?.clearStage(n)
      const fx=this.fx[n]
      if(n<3){fx.s.fill(0);this.stack[n].s.fill(0)}
      else{fx.reset();if(n===3){this.stack[3].resetShape();this.metalEq.reset()}}
    }
    return this.blend[n]=on
  }
  stacked(x){
    if(this.kernel){
      const o=this.stack[0],d=this.stack[1],f=this.stack[2],m=this.stack[3],k=this.params,w=this.blend
      if(this.refresh){
        this.refresh--
        o.follow();d.follow();f.follow();m.follow()
        k[9]=f.T;k[10]=o.feedR;k[11]=o.shunt;k[12]=o.norm;k[13]=o.invZ;k[14]=o.feed
        k[15]=d.r;k[16]=d.fb;k[17]=d.op;k[18]=d.cut;k[19]=f.gain
        k[20]=o.output;k[21]=d.output;k[22]=f.output
      }
      return this.kernel.tick(x,w[0],w[1],w[2],w[3],m.g,m.t,m.l)
    }
    const converter=this.stack[3],phase=converter.interpolate(x*1.6)
    for(let n=0;n<3;n++)if(this.blend[n])this.stack[n].shape(phase,this.blend[n],centerTrim[n])
    for(let i=0;i<4;i++)phase[i]/=1.6
    if(this.blend[3])converter.shape(phase,this.blend[3])
    return converter.decimate()
  }
  standard(x,dry){
    let out=x,remaining=1
    const converter=this.fx[0]
    if((this.target&7)||this.blend[0]||this.blend[1]||this.blend[2]){
      const phase=converter.interpolate(x*1.6)
      for(let n=0;n<3;n++){
        const w=this.blend[n]
        if(!w)continue
        this.fx[n].shape(phase,w,centerTrim[n])
        remaining*=1-w
      }
      out=converter.decimate()/1.6
      // El FIR introduce 24 muestras incluso con las etapas casi apagadas.
      // A la entrada de otro pedal, fundir al original sin saltar de fase.
      this.warm=Math.min(1,this.warm+1/128)
      out=x+this.warm*(out+remaining*(x-dry)-x)
    }else if(this.warm){
      // Cuando termina el último fundido, el bloque siguiente puede saltar
      // standard(). Vaciar el FIR ahora, antes de tomar esa vía directa.
      converter.up.fill(0);converter.down.fill(0);this.warm=0
    }
    const metal=this.blend[3]
    if(metal)out+=metal*(this.fx[3].tick(out)-out)
    return out
  }
  balanceDrive(x,dry,out,remaining){
    // Retirar de la medida la rama original mientras se conmuta el pedal.
    if(!this.driveActive){
      this.driveAhead=0
      for(let i=0;i<this.delay.length;i++)this.driveAhead+=this.delay[i]*this.delay[i]
    }else this.driveAhead=Math.max(0,this.driveAhead+x*x-dry*dry)
    this.driveActive=true
    const wet=out-remaining*x
    const ref=(1-remaining)*dry
    const level=this.driveLevel+=(this.driveWant-this.driveLevel)*this.driveLevelRate
    const dry2=ref*ref,wet2=wet*wet/Math.max(.0001,level*level)
    // Al llegar a un punto fijo, el producto más grande del detector
    // ya redondea exactamente a cero en Float64. Mantener el valor original
    // y seguir procesando el circuito, el detector húmedo y cada nueva nota.
    if(dry2===0&&this.dryShort!==this.dryFixed&&this.dryShort<1e-305&&this.dryShort*this.driveQuick===0)this.dryFixed=this.dryShort
    const fixed=dry2===0&&this.dropLeft===0&&this.pauseLeft===0&&this.dryShort===this.dryFixed&&this.dryLong===this.dryFixed
    if(!fixed)this.dryShort+=this.driveQuick*(dry2-this.dryShort)
    this.wetShort+=this.driveQuick*(wet2-this.wetShort)
    // Exigir una caída superior a 31 dB y comprobar cada nueva muestra
    // hasta completar 1,25 ms. Así un cruce de cero grave no vacía por sí
    // solo el detector. La confirmación cabe en la latencia ya existente.
    const next=this.driveAhead/24
    let drop=false
    if(remaining||this.switchLeft||this.pauseLeft)this.dropLeft=0
    else if(this.dropLeft){
      if(x*x>this.dropThreshold)this.dropLeft=0
      else{
        this.dropEnergy+=x*x
        this.dropLeft--
        drop=this.dropLeft===0
      }
    }else if(this.dryLong>1e-4&&dry2<this.dryLong*.0007&&next<this.dryLong*.0007&&next<this.dryShort*.002){
      this.dropThreshold=this.dryLong*.0009
      this.dropEnergy=this.driveAhead
      this.dropLeft=this.dropHold
      drop=!this.dropLeft
    }
    if(drop){
      this.dryLong=this.dryShort=this.dropEnergy/(24+this.dropHold)
      this.wetLong=this.wetShort
      // Bajo −70 dBFS, mantener la medida rápida hasta 48 ms. Salir de
      // ese plazo adicional en cuanto regresa la señal.
      this.pauseLeft=this.pauseFrames*(this.dryLong<1e-7?3:1)
    }else if(this.pauseLeft>this.pauseFrames&&this.dryShort>1e-7)this.pauseLeft=this.pauseFrames
    // La vía rápida detecta cortes, reentradas y fundidos breves. Seguir
    // cada cruce de cero deformaría las notas graves y tenues sostenidas.
    if(!fixed&&this.dryShort<1e-6&&this.dryShort<this.dryLong*.01)this.pauseLeft=this.pauseFrames
    if(this.dryLong<1e-7&&this.dryShort<1e-7)this.driveArmed=true
    if(this.driveArmed&&this.dryShort>1e-6&&this.dryLong<1e-6&&this.dryShort>12*this.dryLong){
      this.driveArmed=false
      this.dryLong=this.wetLong=0
      this.pauseLeft=Math.ceil(.25*this.pauseFrames)
    }
    const paused=this.pauseLeft>0
    if(paused)this.pauseLeft--
    const ramp=paused?Math.min(1,1.33*this.pauseLeft/this.pauseFrames):0
    const rate=this.driveTime+ramp*ramp*ramp*(this.driveQuick-this.driveTime)
    if(!fixed||drop)this.dryLong+=rate*(dry2-this.dryLong)
    this.driveDc+=rate*(ref-this.driveDc)
    if(Math.abs(this.driveDc)<1e-15)this.driveDc=0
    this.wetLong+=rate*(wet2-this.wetLong)
    // Un volumen de salida superior al centro sigue funcionando en la nota,
    // sin trasladar ese refuerzo a las pausas silenciosas.
    const t=Math.max(0,Math.min(1,(1e-6-this.dryLong)/9e-7))
    const quiet=t*t*(3-2*t)
    // Medio decibelio de margen únicamente en el fondo silencioso.
    const loud=this.wetLong*(1+quiet*(1.13*Math.max(1,level*level)-1))
    // En un único pedal se deja sostener la nota con parte de la energía
    // que el recorte ya restó al ataque. Medir antes del volumen manual.
    // Con varias saturaciones se conserva la corrección original del banco.
    let allowed=this.dryLong
    if(this.driveMask&&(this.driveMask&(this.driveMask-1))===0){
      this.driveBody+=this.bodyRate*(dry2-this.driveBody)
      if(allowed<1e-6||paused){
        this.driveReserve=0
        this.driveBody=allowed
      }else{
        // Energía de entrada menos energía del circuito, con fuga. El
        // fondo, las caídas rápidas y los cambios de pedal no la conservan.
        const fall=this.driveBody/allowed
        const rapid=Math.min(1,Math.max(0,(fall-1.5)*2))
        const spent=wet2+this.driveReserve*(0.125+Math.min(1,Math.max(0,fall-3))*100)
        this.driveReserve=Math.max(0,this.driveReserve+this.samplePeriod*(dry2-spent))
        if(loud>allowed&&this.driveReserve>0.0006){
          // El margen de potencia decrece hasta cero al llegar a −60 dBFS.
          const lift=3*(allowed-1e-6)/(allowed+1e-5)
          const energy=this.driveReserve-0.0006
          const room=Math.min(energy*2,allowed*lift)
          allowed+=room*energy/(energy+.001)*(1-rapid)
        }
      }
    }
    let target=loud>allowed&&loud>1e-24?Math.sqrt(allowed/loud):1
    // Misma ley que BenzaiRack. Medir antes del volumen manual, sin
    // levantar las pausas ni una salida cerrada.
    if(loud<this.dryLong&&this.dryLong>1e-6&&loud>1e-10&&level>.01){
      const aim=Math.min(this.dryLong,.04/Math.max(1,level*level))
      if(aim>loud){
        const boost=Math.min(3.5,Math.sqrt((aim+1e-6)/(loud+1e-6)))
        const u=Math.max(0,Math.min(1,(this.dryShort-1e-7)/9e-7))
        const a=Math.max(0,1-2*this.driveDc*this.driveDc/this.dryLong)
        target=1+u*u*(3-2*u)*a*a*(3-2*a)*(boost-1)
      }
    }
    let speed=this.dryLong<1e-6&&target<this.driveGain*.5?1:
      paused||(!fixed&&this.dryShort>this.dryLong*4)?this.driveQuick:
      this.driveSlew+quiet*(this.driveQuiet-this.driveSlew)
    // El circuito entrante puede elevar el fondo antes de que se asiente
    // la medida larga. Limitarlo solo durante el cambio de combinación.
    if(this.switchLeft){
      const hold=Math.min(1,this.switchLeft--/this.pauseFrames)
      if(this.dryShort<1e-6){
        const u=Math.min(1,(1e-6-this.dryShort)/9e-7)
        const mix=hold*u*u*(3-2*u)
        const hot=this.wetShort*Math.max(1,level*level)*1.13
        const limit=hot>this.dryShort&&hot>1e-24?Math.sqrt(this.dryShort/hot):1
        target+=mix*(Math.min(limit,target)-target)
        speed+=mix*((target<this.driveGain?1:this.driveQuick)-speed)
      }
    }
    // Evitar que el detector rápido levante el ruido entre ataques.
    if(this.pauseLeft>this.pauseFrames&&target>this.driveGain)speed+=quiet*(this.driveQuiet-speed)
    if(drop&&target<this.driveGain&&!(this.target&112)&&!this.blend[4]&&!this.blend[5]&&!this.blend[6]){
      // El limitador aún no ha entregado estas muestras. Solo se atenúan.
      // Con wah o afinación posteriores, conservar su historial independiente.
      const buf=this.guard.x,n=Math.min(this.dropHold+this.dropRamp,buf.length)
      const depth=1-target/this.driveGain
      for(let j=1;j<=n;j++){
        const t=j<=this.dropHold?1:(n+1-j)/(n+1-this.dropHold)
        buf[(this.guard.i+buf.length-j)%buf.length]*=1-depth*t*t*(3-2*t)
      }
      speed=1
    }
    this.driveGain+=speed*(target-this.driveGain)
    return remaining*x+wet*this.driveGain
  }
  process(inputs,outputs){
    const src=inputs[0][0],dst=outputs[0][0]
    // Después de la última nota, los integradores del barrido conservan
    // residuos menores que el mínimo de Float32. Limpiarlos por bloque.
    const sweepState=this.fx[4]
    if(Math.abs(sweepState.s1)<1e-100)sweepState.s1=0
    if(Math.abs(sweepState.s2)<1e-100)sweepState.s2=0
    // During fades process sample by sample. Once fully engaged the dry
    // contribution is zero and both pitch stages can run in whole blocks.
    const d=this.fx[5],w=this.fx[6],nFrames=dst.length
    const pitchMask=this.target&96
    const fast=nFrames===128 && pitchMask && d.kernel && w.kernel &&
      this.blend[5]===((pitchMask>>5)&1) && this.blend[6]===((pitchMask>>6)&1)
    const first=pitchMask&32?d:w,last=pitchMask&64?w:d
    // Sin saturaciones, con Barrido y afinación estables, no hay fundidos.
    // Preservar las 24 muestras de latencia, ganancia, protección y medidor.
    const mix=this.blend,sweep=(this.target>>4)&1
    const direct=!(this.target&15)&&!this.stackMix&&!mix[0]&&!mix[1]&&!mix[2]&&!mix[3]&&mix[4]===sweep&&
      (fast||(!pitchMask&&!mix[5]&&!mix[6]))
    if(direct){
      const wah=this.fx[4]
      for(let i=0;i<nFrames;i++){
        const x=src&&Number.isFinite(src[i])?src[i]:0
        const dry=this.delay[this.idx];this.delay[this.idx]=x;this.idx=(this.idx+1)%24
        wah.rackTrim=this.vol
        let out=x
        if(sweep)out+=wah.tick(x)-x
        if(!fast)out+=(1-sweep)*(dry-x)
        this.vol+=(this.want-this.vol)*this.smooth
        if(fast){
          first.samples[i]=out
          this.levelBlock[i]=this.vol
        }else{
          dst[i]=this.guard.process(out*this.vol)
          this.peak=Math.max(this.peak,Math.abs(dst[i]))
        }
      }
    }else{
    const stages=fast?5:this.fx.length
    for(let i=0;i<dst.length;i++){
      const x=src&&Number.isFinite(src[i])?src[i]:0
      const dry=this.delay[this.idx];this.delay[this.idx]=x;this.idx=(this.idx+1)%24
      // Tres o cuatro saturaciones comparten una sola conversión a 4x.
      // Con una o dos se conserva el FIR a 8x de los primeros tres pedales.
      // Fundir al cambiar de ruta. Reiniciar la rama dormida evita que
      // vuelva a sonar una cola de la ejecución anterior al reactivarla.
      let out=x,remaining=1
      for(let n=0;n<4;n++)remaining*=1-this.fade(n)
      if(this.useStack){
        if(this.stackMix===0){
          for(let n=0;n<3;n++)this.stack[n].s.fill(0)
          this.stack[3].reset();this.kernel?.reset();this.refresh=Math.ceil(.15*sampleRate)
        }
        this.stackMix=Math.min(1,this.stackMix+1/512)
      }else{
        if(this.stackMix===1){
          for(let n=0;n<3;n++)this.fx[n].s.fill(0)
          this.fx[0].up.fill(0);this.fx[0].down.fill(0);this.fx[3].reset()
          this.warm=0
        }
        this.stackMix=Math.max(0,this.stackMix-1/512)
      }
      if(this.stackMix<1)out=this.standard(x,dry)
      if(this.stackMix>0)out+=this.stackMix*(this.stacked(x)-out)
      if(this.blend[3])out+=this.blend[3]*(this.metalEq.tick(out)-out)
      if(remaining<1)out=this.balanceDrive(x,dry,out,remaining)
      else if(this.driveActive){
        this.dropLeft=this.driveAhead=this.driveDc=this.driveReserve=this.driveBody=0
        this.driveActive=false
        this.driveArmed=true
        this.pauseLeft=0
        this.dryLong=this.wetLong=this.dryShort=this.wetShort=0
        this.driveGain=this.driveLevel=1
      }
      for(let n=4;n<stages;n++){
        if(n===4)this.fx[n].rackTrim=this.vol
        const w=this.fade(n)
        if(!w)continue
        out+=w*(this.fx[n].tick(out)-out)
        remaining*=1-w
      }
      if(!fast)out+=remaining*(dry-x)
      this.vol+=(this.want-this.vol)*this.smooth
      if(fast){
        first.samples[i]=out
        this.levelBlock[i]=this.vol
        continue
      }
      dst[i]=this.guard.process(out*this.vol)
      this.peak=Math.max(this.peak,Math.abs(dst[i]))
    }
    }
    if(fast){
      first.kernel.render(nFrames)
      if(last!==first){
        last.samples.set(first.samples)
        last.kernel.render(nFrames)
      }
      for(let i=0;i<nFrames;i++){
        dst[i]=this.guard.process(last.samples[i]*this.levelBlock[i])
        this.peak=Math.max(this.peak,Math.abs(dst[i]))
      }
    }
    if(++this.tick>=15){this.port.postMessage(this.peak);this.tick=this.peak=0}
    return true
  }
}
registerProcessor('guitair-pedals-01',Banco)
