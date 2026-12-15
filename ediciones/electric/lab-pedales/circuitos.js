const rc=(hz,fs)=>-Math.expm1(-2*Math.PI*hz/fs)
const curve=(x,k)=>x/(k+(1-k)*x)
function diodes(v,threshold){
  const a=Math.abs(v),n=Math.max(0,a/threshold-.68)
  return n===0?v:Math.sign(v)*threshold*(.68+.32*n/(.32+n)+.042*Math.log1p(n))
}
// Serie 02. Inversión monótona de la ecuación i = v/R + 2 Is sinh(v/nVt).
// Tabla cuadrática: más resolución cerca del cero. Los parámetros de unión
// son nominales, no identificados sobre un ejemplar físico concreto.
function junction(g,vt){
  const N=4096, span=32,tab=new Float64Array(N+1)
  for(let j=1;j<=N;j++){
    let a=0,b=1.6,x=span*(j/N)**2
    for(let k=0;k<32;k++){
      const z=(a+b)*.5
      if(z+g*Math.sinh(z/vt)>x)b=z
      else a=z
    }
    tab[j]=(a+b)*.5
  }
  const solve=v=>{
    const f=Math.min(N-1e-6,N*Math.sqrt(Math.abs(v)/span)),i=f|0
    return Math.sign(v)*(tab[i]+(tab[i+1]-tab[i])*(f-i))
  }
  solve.table=tab
  return solve
}
// FIR simétrico a 8x, subida polifásica y bajada con pares de muestras.
// 24 muestras de retardo de ida y vuelta. La rama directa se alinea en el banco.
const OS=8,L=192
function lowpass(){
  const h=new Float64Array(L+1)
  let sum=0
  for(let i=0;i<=L;i++){
    const t=2*Math.PI*i/L,x=i-L/2
    h[i]=(.42-.5*Math.cos(t)+.08*Math.cos(2*t))*(x===0?.1125:Math.sin(.1125*Math.PI*x)/(Math.PI*x))
    sum+=h[i]
  }
  return h.map(x=>x/sum)
}
const taps=lowpass()
class Pedal {
  constructor(rate,id,os=OS){
    this.id=id; this.rate=rate; this.fs=os*rate
    this.s=new Float64Array(12);this.phase=new Float64Array(8);this.up=new Float64Array(32);this.down=new Float64Array(256); this.j=0
    this.slew=rc(24,rate);this.a=rc(7.2,this.fs);this.b=rc(720,this.fs)
    // Pi V3 · red pasiva ajustada a la respuesta de ElectroSmash §4.1.
    // Polos efectivos de la mezcla: valle de 6,5 dB a 1 kHz con Tone al centro.
    this.c=rc(553,this.fs);this.d=rc(3288,this.fs);this.e=rc(1539,this.fs)
    this.f=rc(60.47,this.fs);this.g=rc(3.8,this.fs);this.h=rc(1200,this.fs)
    this.k=rc(55,this.fs);this.l=rc(1780,this.fs);this.m=rc(1784,this.fs)
    this.ud=300000/this.fs
    // Capacidad equivalente de las dos etapas del Pi. Cada retorno
    // conserva su propia tensión en lugar de saturar un paso bajo terminado.
    this.piA=1/(1+this.fs/(2*Math.PI*1780))
    this.piClip=id===2?junction(2*.00012*this.piA,.046):null
    this.tsZ=1/(2*this.fs*220e-9)
    this.tsC=this.fs*51e-12
    this.tsClip=id===0?junction(2*2.5e-9/(this.tsC+1/151000),.046):null
    this.set(.5,.5,.5,true)
  }
  set(d,t,v,init=false){
    this.drive=d;this.tone=t;this.level=v
    if(init){this.D=d;this.T=t;this.V=v}
    this.update()
  }
  update(){
    const {D:d,T:t,V:v,fs}=this
    if(this.id===0){
      this.r=51000+500000*curve(d,4)
      this.feedR=1/(this.tsC+1/this.r)
      // Red de tono de dos condensadores, cursor de 20 kΩ y retorno 1 kΩ.
      const w=.5+4*(t-.5)**3
      this.invZ=1/(220+20000*w*(1-w)+this.tsZ)
      this.feed=1000*w
      this.shunt=1000*(1-w)*this.invZ
      this.norm=1/(1.1+1000/this.tsZ+this.shunt)
      this.output=curve(v,3)
    }else if(this.id===1){
      this.r=100000*curve(d,8)
      this.fb=rc(1/(2*Math.PI*Math.max(this.r,1)*1e-10),fs)
      this.op=rc(1e6/(1+this.r/43.36),fs)
      this.cut=rc(1/(2*Math.PI*(1500+100000*curve(t,4))*3.3e-9),fs)
      this.output=curve(v,3)
    }else{
      // ElectroSmash Big Muff Pi §3.1 y §5. Controles lineales de 100 kΩ.
      // Divisor de Sustain con R23 en serie. A cero queda 1/101.
      this.gain=(1+100*d)/101;this.output=4.5*v
    }
  }
  lp(i,x,a){return this.s[i]+=a*(x-this.s[i])}
  follow(){
    if(this.D!==this.drive||this.T!==this.tone||this.V!==this.level){
      this.D+=this.slew*(this.drive-this.D);this.T+=this.slew*(this.tone-this.T);this.V+=this.slew*(this.level-this.V)
      if(Math.abs(this.D-this.drive)+Math.abs(this.T-this.tone)+Math.abs(this.V-this.level)<1e-7){
        this.D=this.drive;this.T=this.tone;this.V=this.level
      }
      this.update()
    }
  }
  interpolate(x){
    const j=this.j=(this.j+1)&31
    this.up[j]=x
    // Calcula todas las fases en paralelo con una lectura por muestra.
    // Se conserva el FIR, el orden de acumulación y la última fase parcial.
    const up=this.up,phase=this.phase
    let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0
    for(let i=0,q=j;i<192;i+=8,q--){
      const v=up[q&31]*8
      a+=v*taps[i+0]
      b+=v*taps[i+1]
      c+=v*taps[i+2]
      d+=v*taps[i+3]
      e+=v*taps[i+4]
      f+=v*taps[i+5]
      g+=v*taps[i+6]
      h+=v*taps[i+7]
    }
    a+=up[(j-24)&31]*8*taps[192]
    phase[0]=a
    phase[1]=b
    phase[2]=c
    phase[3]=d
    phase[4]=e
    phase[5]=f
    phase[6]=g
    phase[7]=h
    return phase
  }
  shape(phase,weight,trim){
    this.follow()
    for(let p=0;p<phase.length;p++){
      let u=phase[p]
      u-=this.lp(0,u,this.a)
      let y
      if(this.id===0){
        // TS808. Retorno no inversor, RC de ganancia y clip en realimentación.
        const hp=u-this.lp(1,u,this.b)
        // Primer paso interpolado y corrección implícita para el potenciómetro.
        const feed=this.feedR*(hp/4700+this.tsC*this.s[2])
        const v=this.tsClip(feed),dv=Math.abs(feed-v)
        const k=(this.feedR*(this.tsC+1/151000)-1)
        this.s[2]=v-k*(feed-v)/(1+(1+k)*dv/.046)
        const z=u+this.s[2]
        const a=(z+1000/this.tsZ*this.s[3]+this.shunt*this.s[4])*this.norm
        const cur=(a-this.s[4])*this.invZ
        this.s[3]=2*a-this.s[3]
        this.s[4]+=2*this.tsZ*cur
        y=a+this.feed*cur
      }else if(this.id===1){
        // RAT. Dos corrientes de ganancia, ancho de banda y slew limitados.
        const i=(u-this.lp(1,u,this.e))/47+(u-this.lp(2,u,this.f))/560
        const v=u+this.lp(3,this.r*i,this.fb)
        const dv=(v-this.s[4])*this.op
        this.s[4]=Math.max(-3.7,Math.min(3.7,this.s[4]+Math.max(-this.ud,Math.min(this.ud,dv))))
        y=this.lp(5,diodes(this.s[4],.60),this.cut)
      }else{
        // Pi V3. Previo, dos etapas de recorte y mezcla de ramas pasivas.
        let z=this.lp(1,u-this.lp(2,u,this.g),this.h)*9.6*this.gain
        z=this.s[3]=this.piClip(this.piA*14.8*(z-this.lp(4,z,this.k))+(1-this.piA)*this.s[3])
        z=this.s[5]=this.piClip(this.piA*17.78*(z-this.lp(6,z,this.k))+(1-this.piA)*this.s[5])
        const lo=this.lp(7,z,this.c),hi=z-this.lp(8,z,this.m)
        y=.8934*((1-this.T)*lo+this.T*hi)
      }
      const wet=(y-this.lp(9,y,this.g))*this.output*trim
      phase[p]=weight===1?wet:phase[p]+weight*(wet-phase[p])
    }
  }
  decimate(){
    const j=this.j,phase=this.phase
    for(let p=0;p<8;p++)this.down[j*OS+p]=phase[p]
    const end=OS*j
    let sum=taps[L/2]*this.down[(end-L/2)&255]
    const down=this.down
    for(let i=0;i<96;i+=4){
      const a=end-i,b=end-192+i
      sum+=taps[i+0]*(down[(a-0)&255]+down[(b+0)&255])
      sum+=taps[i+1]*(down[(a-1)&255]+down[(b+1)&255])
      sum+=taps[i+2]*(down[(a-2)&255]+down[(b+2)&255])
      sum+=taps[i+3]*(down[(a-3)&255]+down[(b+3)&255])
    }
    return sum
  }
  process(x){
    this.shape(this.interpolate(x),1,1)
    return this.decimate()
  }

}

// Techo de monitorización. El medidor y el control trabajan después del pedal.
// Mínimo retenido y suavizado durante el retardo anticipado de 1,5 ms.
class Guard {
  constructor(rate){
    const n=Math.ceil(rate*.0015)
    this.x=new Float64Array(n); this.g=new Float64Array(n).fill(1)
    this.release=rc(2.5,rate)
    this.queue=new Float64Array(n+1);this.expires=new Float64Array(n+1)
    this.i=this.clock=this.head=this.tail=0; this.gain=this.smoothed=1
  }
  process(v){
    const i=this.i,n=this.x.length
    const y=this.x[i]*this.smoothed
    const wanted=.86/Math.max(.86,Math.abs(v))
    // Cada pico, incluso si sigue a otro mayor, limita hasta salir del retardo.
    const size=n+1
    if(this.head!==this.tail&&this.expires[this.head]<=this.clock)this.head=(this.head+1)%size
    while(this.head!==this.tail){
      const prev=(this.tail+n)%size
      if(this.queue[prev]<wanted)break
      this.tail=prev
    }
    this.queue[this.tail]=wanted;this.expires[this.tail]=this.clock++ + n;this.tail=(this.tail+1)%size
    this.gain=Math.min(this.queue[this.head],this.gain+this.release*(1-this.gain))
    this.smoothed+=(this.gain-this.g[i])/n
    this.x[i]=v;this.g[i]=this.gain;this.i=(i+1)%n
    return y
  }
}
if(typeof module!=='undefined'){module.exports=Pedal;module.exports.Guard=Guard}
else globalThis.benzaiCircuits={Pedal,Guard,rc}
