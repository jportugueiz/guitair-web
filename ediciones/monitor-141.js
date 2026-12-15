// Stereo-linked sample peak guard. A moving average of 64 gain requests
// ramps down before each peak. Hold covers the entire lookahead window.
class MonitorGuard extends AudioWorkletProcessor {
 constructor(){
  super()
  this.left=new Float32Array(64)
  this.right=new Float32Array(64)
  this.history=new Float64Array(64).fill(1)
  this.index=0;this.sum=64;this.gain=1;this.queue=new Float64Array(128);this.times=new Float64Array(128);this.head=0;this.tail=0;this.clock=0;this.pending=0
  this.release=1-Math.exp(-1/(sampleRate*.09))
 }
 process(inputs,outputs){
  const src=inputs[0],out=outputs[0],l=src[0],r=src[1]||l
  for(let n=0;n<out[0].length;n++){
   const a=l&&Number.isFinite(l[n])?l[n]:0,b=r&&Number.isFinite(r[n])?r[n]:0
   const peak=Math.max(Math.abs(a),Math.abs(b))
   const i=this.index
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
    this.sum+=this.gain-this.history[i]
    this.history[i]=this.gain
    g=Math.min(1,this.sum/64)
    if(this.gain<1)this.pending=64
    else if(--this.pending===0)this.sum=64
   }
   out[0][n]=this.left[i]*g
   out[1][n]=this.right[i]*g
   this.left[i]=a;this.right[i]=b
   this.index=(i+1)&63
  }
  return true
 }
}
registerProcessor('guitair-monitor-141',MonitorGuard)
