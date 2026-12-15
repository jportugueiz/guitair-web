// BENZAI Órbita • parallel, stereo, post-amplifier. No dry-path buffering.
// Only the cross-delay recirculates through Hold. Pitched grains feed a
// separate orthogonal room, so shimmer cannot multiply inside the loop.
const pole = hz => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);
const slew = ms => 1 - Math.exp(-1000 / (ms * sampleRate));
const samples = ms => Math.round(ms * sampleRate / 1000);
const clip = x => x > .78 ? .78+.18*Math.tanh((x-.78)/.18)
                  : x < -.78 ? -.78+.18*Math.tanh((x+.78)/.18) : x;
const defaults = {mix:.42, drive:.28, pitch:.45, space:.62, feedback:.46};
const voices = {
  electric: {low:91, high:5500, send:.91, fifth:.37, duck:6},
  acoustic: {low:134, high:6900, send:.81, fifth:.25, duck:8},
  bass:     {low:168, high:3800, send:.76, fifth:.49, duck:5}
};

class Ring {
  constructor(length) { this.buf=new Float32Array(length); this.pos=0; this.count=0; }
  reset() { this.pos=this.count=0; }
  push(x) {
    const b=this.buf;
    b[this.pos]=x;
    if(++this.pos===b.length)this.pos=0;
    if(this.count<b.length)this.count++;
  }
  whole(delay) {
    if(delay>this.count)return 0;
    const i=this.pos-delay;
    return this.buf[i<0?i+this.buf.length:i];
  }
  read(delay) {
    if(delay>this.count)return 0;
    let p=this.pos-delay;
    if(p<0)p+=this.buf.length;
    const index=Math.floor(p), next=index+1===this.buf.length?0:index+1;
    return this.buf[index]+(p-index)*(this.buf[next]-this.buf[index]);
  }
}

// Two overlapping read heads move towards the write head, a half-cycle apart.
// Complementary raised cosines suppress the discontinuity at each wrap.
class Rise {
  constructor(ratio,ms){
    this.phase=0;
    this.span=samples(ms);
    this.delta=(ratio-1)/this.span;
  }
  next(ring){
    const a=this.phase,b=a<.5?a+.5:a-.5;
    if((this.phase+=this.delta)>=1)this.phase--;
    const w=.5-.5*Math.cos(2*Math.PI*a);
    return w*ring.read(3+this.span*(1-a))+(1-w)*ring.read(3+this.span*(1-b));
  }
}

class Orbita extends AudioWorkletProcessor {
  constructor(options){
    super();
    this.v={...defaults}; this.goal={...defaults};
    this.enable=0; this.enabled=false; this.hold=0; this.freeze=false;
    this.slew=slew(15); this.fade=slew(5);
    this.attack=slew(2); this.release=slew(175);
    this.taps=[new Ring(samples(1510)),new Ring(samples(1510))];
    this.grains=new Ring(samples(108));
    this.oct=new Rise(2,73);
    this.fifth=new Rise(1.5,97);
    this.pitchFilter=pole(4900);
    this.damp=pole(4980);
    this.times=[31.3,39.7,47.9,58.7].map(samples);
    this.room=this.times.map(n=>new Ring(n+samples(2)));
    this.tail=new Float64Array(4);
    this.diffusers=[new Ring(samples(7.13)),new Ring(samples(11.39))];
    this.mod=0;this.motion=samples(.34);this.modStep=1.61/sampleRate;
    this.to=samples(375);this.switchStep=1/samples(35);
    this.reset();
    this.setup({edition:'electric',...options?.processorOptions});
    this.port.onmessage=e=>this.setup(e.data);
  }
  setup(p){
    if(!p)return;
    if(typeof p.enabled==='boolean')this.enabled=p.enabled;
    if(typeof p.hold==='boolean')this.freeze=p.hold;
    if(Object.hasOwn(voices,p.edition)){
      this.voice=voices[p.edition];
      this.hp=pole(this.voice.low);
      this.lp=pole(this.voice.high);
    }
    for(const name of Object.keys(defaults))if(Number.isFinite(p[name]))
      this.goal[name]=Math.max(0,Math.min(1,p[name]));
    if(Number.isFinite(p.bpm))this.to=Math.round(45*sampleRate/Math.min(300,Math.max(30,p.bpm)));
    if(this.enable===0){
      this.delay=this.target=this.to;
      Object.assign(this.v,this.goal);
    }
  }
  reset(){
    for(const r of this.taps)r.reset();
    for(const r of this.room)r.reset();
    for(const r of this.diffusers)r.reset();
    this.grains.reset();this.tail.fill(0);
    this.env=this.hpL=this.hpR=this.lpL=this.lpR=this.sh1=this.sh2=0;
    this.enable=this.hold=0;
    this.delay=this.target=this.to; this.cross=1;
  }
  process(inputs,outputs){
    const src=inputs[0],dst=outputs[0],l=src[0],r=src[1]||l,L=dst[0],R=dst[1];
    if(!this.enabled&&this.enable<.00001){
      if(this.enable)this.reset();
      if(l)L.set(l);else L.fill(0);
      if(R){if(r)R.set(r);else R.fill(0);}
      return true;
    }
    const v=this.v,g=this.goal,s=this.slew,voice=this.voice;
    const left=this.taps[0],right=this.taps[1],room=this.room,t=this.times,z=this.tail;
    for(let i=0;i<L.length;i++){
      const a=l?l[i]:0,b=r?r[i]:0;
      const peak=Math.max(Math.abs(a),Math.abs(b));
      this.env+=(peak-this.env)*(peak>this.env?this.attack:this.release);
      this.enable+=(+this.enabled-this.enable)*this.fade;
      this.hold+=(+this.freeze-this.hold)*this.fade;
      if(this.hold<1e-35)this.hold=0;
      v.mix+=s*(g.mix-v.mix); v.pitch+=s*(g.pitch-v.pitch);
      v.drive+=s*(g.drive-v.drive); v.feedback+=s*(g.feedback-v.feedback);
      v.space+=s*(g.space-v.space);
      if(this.cross===1&&this.delay!==this.to&&!this.freeze){
        this.target=this.to; this.cross=0;
      }
      let x=left.whole(this.delay),y=right.whole(this.delay);
      if(this.cross<1){
        x+=this.cross*(left.whole(this.target)-x);
        y+=this.cross*(right.whole(this.target)-y);
        this.cross=Math.min(1,this.cross+this.switchStep);
        if(this.cross===1)this.delay=this.target;
      }
      // Alternating accented and ghost taps, with a reduced bass send.
      // The drive stage has small-signal gain G. Keep the echo return
      // below unity before that stage, even near silence at full drive.
      const d=12*v.drive*v.drive, driveGain=1+.12*d;
      const loop=.81*v.feedback,fb=loop/driveGain;
      const u=(.72*a+.28*b)*voice.send+fb*y,w=.18*b*voice.send+fb*x;
      this.hpL+=this.hp*(u-this.hpL);this.hpR+=this.hp*(w-this.hpR);
      this.lpL+=this.lp*(u-this.hpL-this.lpL);this.lpR+=this.lp*(w-this.hpR-this.lpR);
      const satL=this.lpL*driveGain/(1+d*Math.abs(this.lpL));
      const satR=this.lpR*driveGain/(1+d*Math.abs(this.lpR));
      const h=this.hold;
      // At full Hold this is a unity permutation, no input or gain in the loop.
      left.push((1-h)*clip(satL)+h*y);
      right.push((1-h)*clip(satR)+h*x);
      const send=.58*(x+y)+.21*(satL+satR)*(1-h);
      this.sh1+=this.pitchFilter*(send-this.sh1);
      this.sh2+=this.pitchFilter*(this.sh1-this.sh2);
      this.grains.push(this.sh2);
      const o=v.pitch*this.oct.next(this.grains)*(1-voice.fifth);
      const f=v.pitch*this.fifth.next(this.grains)*voice.fifth;
      let cloud=send+o+f;
      for(let k=0;k<2;k++){
        const diff=this.diffusers[k];
        const ap=diff.whole(diff.buf.length)-.62*cloud;
        diff.push(cloud+.62*ap);cloud=ap;
      }
      const motion=this.motion*Math.sin(this.mod);
      this.mod+=this.modStep;
      if(this.mod>2*Math.PI)this.mod-=2*Math.PI;
      z[0]+=this.damp*(room[0].whole(t[0])-z[0]);
      z[1]+=this.damp*(room[1].read(t[1]+motion)-z[1]);
      z[2]+=this.damp*(room[2].read(t[2]-motion)-z[2]);
      z[3]+=this.damp*(room[3].whole(t[3])-z[3]);
      // Normalised Hadamard feedback. Spectral radius below .954 at full Space.
      const roomGain=.56+.39*v.space,gain=.5*roomGain,inj=.26*cloud;
      const p=z[0]+z[1],q=z[0]-z[1],m=z[2]+z[3],n=z[2]-z[3];
      room[0].push(gain*(p+m)+inj); room[1].push(gain*(q+n)-inj);
      room[2].push(gain*(p-m)+inj); room[3].push(gain*(q-n)+inj);
      // Reserve energy for repeated taps, the two pitch voices and the
      // three room returns. Only the parallel return is scaled. HOLD keeps
      // circulating the same samples, without injecting the player's notes.
      const harmonics=1+v.pitch*v.pitch*((1-voice.fifth)**2+voice.fifth**2);
      const ambience=1+3*.26*.26*v.space*v.space/(1-roomGain*roomGain);
      const headroom=Math.sqrt((1-loop*loop)/(harmonics*ambience));
      const mix=this.enable*v.mix,wet=1.53*mix*headroom/(1+voice.duck*this.env);
      const dry=1-.35*mix;
      const wl=dry*a+wet*(x+.65*o+.28*f+v.space*(z[0]-z[2]+z[3]));
      const wr=dry*b+wet*(y+.65*f+.28*o+v.space*(z[1]+z[2]-z[3]));
      // Ease in the final ceiling only while active, keeping bypass bit-identical.
      const guard=Math.min(1,32*mix);
      L[i]=wl+guard*(clip(wl)-wl);
      if(R)R[i]=wr+guard*(clip(wr)-wr);
    }
    return true;
  }
}
registerProcessor('benzai-orbita',Orbita);
