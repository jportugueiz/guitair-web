// Stereo peak guard. Estimate three intersample phases before the existing
// 64-frame delay. A 32-frame gain ramp leaves room for the FIR lookahead.
const taps=60
const coeff=new Float64Array(3*taps)
let bound=1
for(let phase=1;phase<=3;phase++){
 let sum=0,abs=0
 for(let j=0;j<taps;j++){
  const x=j-29-phase/4, w=Math.PI*x/30
  const a=Math.sin(Math.PI*x)/(Math.PI*x)*(.42+.5*Math.cos(w)+.08*Math.cos(2*w))
  coeff[3*j+phase-1]=a
  sum+=a;abs+=Math.abs(a)
 }
 bound=Math.max(bound,abs/Math.abs(sum))
 for(let j=0;j<taps;j++)coeff[3*j+phase-1]/=sum
}
const threshold=.88/bound
function interpolate(ring,i){
 let a=0,b=0,c=0
 for(let j=0;j<coeff.length;j+=3){
  const x=ring[i++&63]
  a+=x*coeff[j];b+=x*coeff[j+1];c+=x*coeff[j+2]
 }
 return Math.max(Math.abs(a),Math.abs(b),Math.abs(c))
}
class MonitorGuard extends AudioWorkletProcessor {
 constructor(){
  super()
  this.left=new Float32Array(64)
  this.right=new Float32Array(64)
  this.history=new Float64Array(32).fill(1);this.hi=0;this.hot=0;this.stereo=0
  this.index=0;this.sum=32;this.gain=1;this.queue=new Float64Array(128);this.times=new Float64Array(128);this.head=0;this.tail=0;this.clock=0;this.pending=0
  this.release=1-Math.exp(-1/(sampleRate*.09))
 }
 process(inputs,outputs){
  const src=inputs[0],out=outputs[0],l=src[0],r=src[1]||l
  for(let n=0;n<out[0].length;n++){
   const a=l&&Number.isFinite(l[n])?l[n]:0,b=r&&Number.isFinite(r[n])?r[n]:0
   let peak=Math.max(Math.abs(a),Math.abs(b))
   const i=this.index
   // The ring still contains the previous 64 frames. Below threshold
   // no weighted sum of the last 60 samples can exceed the ceiling.
   if(this.hot){
    peak=Math.max(peak,interpolate(this.left,i-taps))
    if(this.stereo)peak=Math.max(peak,interpolate(this.right,i-taps))
    this.hot--
   }
   // Only share the interpolation when both FIR windows are identical.
   if(a!==b)this.stereo=taps
   else if(this.stereo)this.stereo--
   if(Math.max(Math.abs(a),Math.abs(b))>=threshold)this.hot=taps
   let g=1
   if(peak>.88 || this.pending){
    // Sliding minimum across both endpoints of the lookahead window.
    // Keep secondary peaks protected during release.
    const t=this.clock++
    while(this.head<this.tail && this.times[this.head&127]<t-64)this.head++
    if(peak>.88){
     const target=.88/peak
     while(this.head<this.tail && this.queue[(this.tail-1)&127]>=target)this.tail--
     this.queue[this.tail&127]=target;this.times[this.tail&127]=t;this.tail++
    }
    const limit=this.head<this.tail?this.queue[this.head&127]:1
    this.gain=Math.min(limit,this.gain+(1-this.gain)*this.release)
    if(limit===1 && this.gain>.9999999)this.gain=1
    this.sum+=this.gain-this.history[this.hi]
    this.history[this.hi]=this.gain
    this.hi=(this.hi+1)%32;g=Math.min(1,this.sum/32)
    if(this.gain<1)this.pending=64
    else if(--this.pending===0)this.sum=32
   }
   out[0][n]=this.left[i]*g
   out[1][n]=this.right[i]*g
   this.left[i]=a;this.right[i]=b
   this.index=(i+1)&63
  }
  return true
 }
}
registerProcessor('guitair-monitor-199',MonitorGuard)

