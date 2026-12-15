// Metal Â· interpretaciÃ³n del MT-2. Ver manual Roland MT-2 y anÃ¡lisis de
// Electric Druid. Tono heredado disponible para escenas de tres mandos.
// FIR Blackman 4Ã—, retardo de grupo total de 24 muestras a la tasa del host.
const h=new Float64Array(97)
let sum=0
for(let i=0;i<=96;i++){
  const w=Math.PI*i/48,t=i-48
  sum+=h[i]=(.42-.5*Math.cos(w)+.08*Math.cos(2*w))*(t===0?.225:Math.sin(.225*Math.PI*t)/(Math.PI*t))
}
for(let i=0;i<=96;i++) h[i]/=sum
const unit=x=>Math.min(1,Math.max(0,Number.isFinite(x)?x:.5))
class Band {
  constructor(fs,hz,q){
    const w=2*Math.PI*hz/fs,alpha=Math.sin(w)/(2*q)
    this.b=alpha/(1+alpha); this.a=2*Math.cos(w)/(1+alpha); this.c=(alpha-1)/(1+alpha)
    this.reset()
  }
  reset(){this.z=this.v=0}
  tick(x){
    const y=this.z+this.b*x
    this.z=this.v+this.a*y
    this.v=this.c*y-this.b*x
    return y
  }
}
export class Metal {
  constructor(sr){
    const fs=sr*4,rc=f=>-Math.expm1(-2*Math.PI*f/fs)
    this.slew=-Math.expm1(-2*Math.PI*24/sr)
    this.hp=rc(106); this.pre=rc(7200); this.low=rc(340); this.ac=rc(48)
    this.cut=rc(13000); this.roll=rc(2650); this.dc=rc(12); this.air=rc(7600)
    this.mid=new Band(fs,1000,1.25)
    this.bass=new Band(fs,105,1.45); this.high=new Band(fs,4898,2.2)
    this.fir=h;this.phase=new Float64Array(4);this.up=new Float64Array(32); this.down=new Float64Array(128)
    this.set(.5,.5,.5);this.reset()
  }
  set(a,b,c){
    this.drive=2*126**unit(a)
    this.tone=unit(b)*2-1
    this.level=2*unit(c)
  }
  reset(){
    this.g=this.drive;this.t=this.tone;this.l=this.level
    this.up.fill(0);this.down.fill(0);this.j=0
    this.resetShape()
  }
  resetShape(){
    this.mid.reset();this.bass.reset();this.high.reset()
    this.a=this.b=this.c=this.d=this.e=this.f=this.u=this.v=0
  }
  follow(){
    this.g+=this.slew*(this.drive-this.g)
    this.t+=this.slew*(this.tone-this.t)
    this.l+=this.slew*(this.level-this.l)
  }
  interpolate(x){
    this.follow()
    const j=this.j=(this.j+1)&31
    this.up[j]=x
    // Calcula todas las fases en paralelo con una lectura por muestra.
    // Se conserva el FIR, el orden de acumulaciÃ³n y la Ãºltima fase parcial.
    const up=this.up,phase=this.phase
    let a=0,b=0,c=0,d=0
    for(let i=0,q=j;i<96;i+=4,q--){
      const v=up[q&31]*4
      a+=v*h[i+0]
      b+=v*h[i+1]
      c+=v*h[i+2]
      d+=v*h[i+3]
    }
    a+=up[(j-24)&31]*4*h[96]
    phase[0]=a
    phase[1]=b
    phase[2]=c
    phase[3]=d
    return phase
  }
  shape(phase,weight){
    for(let p=0;p<4;p++){
      let m=phase[p]
      this.a+=this.hp*(m-this.a)
      this.b+=this.pre*(m-this.a-this.b)
      // Primer operacional y divisor. Segundo operacional con ganancia 2â€¦252.
      const r=this.b+31*this.mid.tick(this.b)
      this.c+=this.low*(.5*r/Math.sqrt(1+r*r/9)-this.c)
      this.d+=this.ac*(this.c-this.d)
      this.e+=this.cut*(this.g*(this.c-this.d)-this.e)
      // Rodilla simÃ©trica, conducciÃ³n progresiva del par de diodos.
      const d=this.e/Math.sqrt(1+this.e*this.e/.3025)
      this.f+=this.roll*(d-this.f)
      const z=.32*d+.68*this.f
      const shaped=z+(1.1-.85*this.t)*this.bass.tick(z)+(1.15+1.65*this.t)*this.high.tick(z)
      this.u+=this.air*(shaped-this.u)
      this.v+=this.dc*(this.u-this.v)
      const wet=.08635104326*(this.u-this.v)*this.l
      phase[p]=weight===1?wet:phase[p]+weight*(wet-phase[p])
    }
  }
  decimate(){
    const end=this.j*4
    for(let p=0;p<4;p++)this.down[end+p]=this.phase[p]
    let y=h[48]*this.down[(end-48)&127]
    const down=this.down
    for(let i=0;i<48;i+=4){
      const a=end-i,b=end-96+i
      y+=h[i+0]*(down[(a-0)&127]+down[(b+0)&127])
      y+=h[i+1]*(down[(a-1)&127]+down[(b+1)&127])
      y+=h[i+2]*(down[(a-2)&127]+down[(b+2)&127])
      y+=h[i+3]*(down[(a-3)&127]+down[(b+3)&127])
    }
    // DI Guitar-TECHS 60 s a 48 kHz, centro âˆ’27,467 dBFS RMS igual al bypass.
    return y
  }
  tick(x){
    this.shape(this.interpolate(x),1)
    return this.decimate()
  }
}

// EQ activa posterior al recorte. Rango de BOSS MT-2 y topologÃ­a de
// Electric Druid. Q de medios y transiciÃ³n de agudos son aproximaciones.
class MetalFilter {
  constructor(rate){
    this.rate=rate
    this.speed=1-Math.exp(-1/(.007*rate))
    this.a=this.b=this.c=this.d=this.u=this.v=0
    this.reset()
  }
  reset(){this.x1=this.x2=this.y1=this.y2=0}
  setHigh(db){
    // RC branch of VR03b. Map the displayed gain to its electrical tap.
    const gain=10**(db/20)
    let lower=0,upper=1
    for(let i=0;i<32;i++){
      const tap=(lower+upper)/2
      const series=2200+100000*tap*(1-tap)
      if((series+22000*tap)/(series+22000*(1-tap))<gain)lower=tap
      else upper=tap
    }
    const tap=db===0?.5:(lower+upper)/2
    const series=2200+100000*tap*(1-tap)
    const scale=2*this.rate*10e-9
    const zero=scale*(series+22000*tap),pole=scale*(series+22000*(1-tap))
    this.A=(1+zero)/(1+pole);this.B=(1-zero)/(1+pole);this.C=0
    this.D=(1-pole)/(1+pole);this.U=0
    this.transition()
  }
  set(freq,db,q){
    const A=10**(db/40),w=2*Math.PI*freq/this.rate,c=Math.cos(w),s=Math.sin(w)
    const alpha=s/(2*q),den=1+alpha/A
    this.A=(1+alpha*A)/den;this.B=this.D=-2*c/den
    this.C=(1-alpha*A)/den;this.U=(1-alpha/A)/den
    this.transition()
  }
  transition(){
    if(!this.a){this.a=this.A;this.b=this.B;this.c=this.C;this.d=this.D;this.u=this.U}
    this.steps=Math.ceil(.15*this.rate)
  }
  tick(x){
    if(this.steps>0){
      const t=--this.steps?this.speed:1
      this.a+=t*(this.A-this.a);this.b+=t*(this.B-this.b);this.c+=t*(this.C-this.c)
      this.d+=t*(this.D-this.d);this.u+=t*(this.U-this.u)
    }
    const y=this.a*x+this.b*this.x1+this.c*this.x2-this.d*this.y1-this.u*this.y2
    this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y
    return y
  }
}
export class MetalEq {
  constructor(sr){
    this.low=new MetalFilter(sr);this.mid=new MetalFilter(sr);this.high=new MetalFilter(sr)
    this.set()
  }
  set(low=.5,mid=.5,freq=.5,high=.5){
    if(this.lo===low&&this.mi===mid&&this.freq===freq&&this.hi===high)return
    this.lo=low;this.mi=mid;this.freq=freq;this.hi=high
    this.low.set(105,30*unit(low)-15,3.1)
    this.mid.set(200*25**unit(freq),30*unit(mid)-15,1)
    this.high.setHigh(30*unit(high)-15)
  }
  reset(){this.low.reset();this.mid.reset();this.high.reset()}
  tick(x){return this.high.tick(this.mid.tick(this.low.tick(x)))}
}
