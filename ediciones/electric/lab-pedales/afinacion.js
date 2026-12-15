// Benzai. Transposición de guitarra por remuestreo y empalme sincronizado.
// Referencias funcionales: https://digitech.com/wp-content/uploads/2022/09/DigiTech_Drop_Manual.pdf
// https://digitech.com/dp/whammy/ . Algoritmo propio, sin detectar una nota única.
// Drop añade los pasos 8..11 y mezcla continua. No replica firmware de terceros.
// Whammy 5, manual p. 6: ten destinations, ordered by semitone.
export const intervals=Object.freeze([-36,-24,-12,-7,-5,-2,5,7,12,24])
export function migrateTarget(value,count){
 if(count===intervals.length)return value
 const old=[-24,-12,-7,-5,5,7,12,24][Math.round(7*unit(value))]
 return intervals.indexOf(old)/(intervals.length-1)
}
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0
class Pitch {
 constructor(sr){
  this.ms=sr/1000
  this.buffer=new Float32Array(2**Math.ceil(Math.log2(sr*.070)))
  this.mask=this.buffer.length-1
  this.step=Math.max(1,Math.round(sr/12000))
  this.slew=-Math.expm1(-1/(this.ms*5))
  this.target=this.volume=this.mix=1
  this.filterState=new Float64Array(6)
  this.reset()
 }
 accelerate(module){
  if(!module||this.buffer.length>16384||!this.first)return
  const kernel=new WebAssembly.Instance(module,{env:{tan:Math.tan}}).exports
  kernel.init(this.ms,this.buffer.length,this.step,+this.filtered,this.slew,this.fall)
  kernel.control(this.target,this.mix,this.volume)
  this.samples=new Float64Array(kernel.memory.buffer,kernel.samples(),128)
  this.kernel=kernel
  this.tick=kernel.tick
 }
 reset(){
  this.kernel?.reset()
  this.buffer.fill(0);this.filterState.fill(0)
  this.index=this.fade=this.old=0
  this.quiet=0;this.env=0;this.hold=0;this.fall=Math.exp(-1/(15*this.ms));this.first=true;this.nextSearch=15*this.ms
 }
 control(semitones,mix,volume){
  this.target=2**(semitones/12)
  this.mix=mix
  this.volume=2*unit(volume)
  this.kernel?.control(this.target,this.mix,this.volume)
 }
 // Filtro previo Butterworth de 6 polos para ascensos. La frecuencia de corte
 // sigue la velocidad de lectura y queda por debajo de la nueva Nyquist.
 lowpass(x){
  if(!(this.index&15)){
   const k=Math.tan(1.29/Math.max(1,this.rate))
   this.k=k
   this.g0=1/(1+k*(1.93185165+k))
   this.g1=1/(1+k*(1.41421356+k))
   this.g2=1/(1+k*(.51763809+k))
  }
  const k=this.k,z=this.filterState
  for(let j=0;j<6;j+=2){
   const v=((x-z[j+1])*k+z[j])*(j===0?this.g0:j===2?this.g1:this.g2)
   x=z[j+1]+k*v
   z[j]=2*v-z[j];z[j+1]=2*x-z[j+1]
  }
  return x
 }
 read(delay){
  const p=this.index-delay,i=Math.floor(p),f=p-i,m=this.mask,b=this.buffer
  const a=b[(i-1)&m],x=b[i&m],y=b[(i+1)&m],z=b[(i+2)&m]
  return x+.5*f*(y-a+f*(2*a-5*x+4*y-z+f*(3*(x-y)+z-a)))
 }
 // Correlación normalizada en dos pasadas sobre el historial. Busca un salto
 // de fase coherente aunque cambien la cuerda, la intensidad o el acorde.
 splice(down){
  const b=this.buffer,m=this.mask,s=this.step,ms=this.ms
  const t=this.index-Math.round(this.delay),sign=down?1:-1
  const short=down&&this.delay<42*ms
  let jump=Math.round(ms*13),best=-1
  for(let pass=0;pass<2;pass++){
   const stride=pass?1:s,lo=pass?jump-s:Math.round(ms*7),hi=pass?jump+s:Math.round(ms*(short?14:42))
   const span=Math.round(ms*10),inc=pass?s:4*s
   best=-1
   for(let n=lo;n<=hi;n+=stride){
    let dot=0,energy=1e-14
    for(let j=0;j<span;j+=inc){
     const a=b[(t-j)&m],v=b[(t+sign*n-j)&m]
     dot+=a*v;energy+=a*a+v*v
    }
    const score=2*dot/energy
    if(score>best){best=score;jump=n}

   }
  }
  if(short&&best<.99999){this.nextSearch=43*ms;return}
  this.nextSearch=15*ms
  // Corregir el periodo fraccional evita acumular error de entonación al
  // empalmar una cuerda cuya frecuencia no divide la frecuencia de muestreo.
  let xy=0,yy=1e-14
  for(let j=0;j<10*ms;j+=s){
   const ix=t+sign*jump-j
   const slope=.5*(b[(ix+1)&m]-b[(ix-1)&m])
   xy+=(b[(t-j)&m]-b[ix&m])*slope
   yy+=slope*slope
  }
  jump+=sign*Math.max(-.5,Math.min(.5,xy/yy))
  this.old=this.delay
  this.delay-=sign*jump
  this.fade=1
  this.decay=this.filtered?1/Math.max(1,Math.min(ms*(down?4:1.9),(this.old-3)/3,(this.delay-3)/3)):1/(4*ms)
 }
 tick(x){
  if(!Number.isFinite(x))x=0
  if(this.first){
   this.first=false
   this.rate=this.target;this.wet=this.mix;this.gain=this.volume
   this.delay=this.filtered&&this.target>1?13*this.ms:3
  }
  this.rate+=(this.target-this.rate)*this.slew
  this.wet+=(this.mix-this.wet)*this.slew
  this.gain+=(this.volume-this.gain)*this.slew
  this.buffer[this.index]=this.filtered?this.lowpass(x):x
  // Re-anchor a fresh attack after a quiet gap, including a low DI noise floor.
  // The ring stays live through the gap to preserve decays and low-level playing.
  const magnitude=Math.abs(x)
  const attack=this.hold<=0 && x*x>Math.max(.000009,25*this.env)
  this.env+=(1-this.fall)*(x*x-this.env)
  if(this.hold>0)this.hold--
  if(magnitude<.001){
   this.quiet++
  }else{
   if(this.quiet>60*this.ms||attack){
    this.hold=60*this.ms
    this.nextSearch=15*this.ms
    this.old=this.delay
    this.fade=this.quiet>60*this.ms?0:1
    this.decay=1/Math.max(1,Math.min(1.5*this.ms,(this.old-3)/3))
    this.delay=Math.max(this.rate,this.target)>1?13*this.ms:3
   }
   this.quiet=0
  }
  const drift=1-this.rate
  if(this.fade>0&&this.delay<6.5*this.ms&&drift<0)this.fade=0
  if(this.fade<=0){
   if(this.delay>this.nextSearch&&drift>0)this.splice(true)
   else if(this.delay<6.5*this.ms&&drift<0)this.splice(false)
  }
  let y=this.read(this.delay)
  if(this.fade>0){
   const u=this.fade
   y+=(this.read(this.old)-y)*u*u*(3-2*u)
   this.old+=drift;this.fade-=this.decay
  }
  this.index=(this.index+1)&this.mask
  this.delay+=drift
  return (x+this.wet*(y-x))*this.gain
 }
}
export class Drop extends Pitch {
 constructor(sr){super(sr);this.filtered=false;this.set(0,1,.5)}
 set(a,b,c){this.control(-1-Math.round(11*unit(a)),unit(b),c)}
}
export class Expresion extends Pitch {
 constructor(sr){super(sr);this.filtered=true;this.set(0,8/9,.5)}
 set(a,b,c){
  const pos=unit(a)
  this.control(intervals[Math.round((intervals.length-1)*unit(b))]*pos,Math.min(1,pos*100),c)
 }
}

