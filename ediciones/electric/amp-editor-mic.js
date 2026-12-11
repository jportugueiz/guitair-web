import {micData} from './amp-editor-mic-data.js';
// On-axis responses sampled from https://micarchive.com/mics/{model-id}/curves.json, relative to 1 kHz.
export const profiles={"shure-sm57": {"name": "SM 57", "db": [-11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -10.79, -9.89, -8.99, -8.09, -7.19, -6.29, -5.4, -4.5, -3.55, -2.67, -1.97, -1.33, -0.85, -0.55, -0.63, -0.78, -0.98, -1.29, -1.44, -1.48, -1.43, -1.28, -0.96, -0.66, -0.4, -0.21, -0.07, 0.01, 0.06, 0.16, 0.22, 0.26, 0.34, 0.51, 0.79, 1.17, 1.64, 2.25, 2.81, 3.51, 4.38, 5.44, 6.17, 6.16, 3.21, 2.01, 3.98, 2.89, 1.74, 0.62, -2.79, -8.06, -8.44, -8.44]}, "sennheiser-md-421-ii": {"name": "MD 421-II", "db": [-8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -6.96, -5.39, -3.86, -2.55, -1.51, -0.68, -0.23, -0.13, -0.13, -0.12, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.1, 0.01, 0.24, 0.62, 1.02, 1.37, 1.86, 2.42, 2.88, 3.47, 4.35, 5.6, 6.84, 7.45, 7.89, 7.63, 7.28, 6.75, 5.71, 4.97, 4.85, 4.79, 4.87, 5.15, 4.55, 0.17, -5.78, -11.5]}, "royer-r-121": {"name": "R-121", "db": [-4.0, -2.84, -1.62, -0.78, 1.35, 2.21, 2.22, 1.93, 1.81, 1.38, 1.45, 0.87, -0.08, -0.43, -0.46, -0.51, -0.59, -0.65, -0.71, -0.77, -0.82, -0.85, -0.9, -0.97, -0.94, -0.82, -0.86, -0.98, -1.15, -1.49, -1.48, -1.1, -0.59, -0.24, 0.04, 0.36, 0.81, 1.43, 1.87, 2.13, 2.18, 1.91, 1.69, 1.98, 2.27, 2.32, 2.3, 2.22, 2.05, 1.81, 1.62, 1.35, 1.11, 0.82, 0.4, -0.32, -1.06, -1.42, -2.03, 0.14, 0.22]}, "sennheiser-e609": {"name": "e 609", "db": [-13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -11.26, -9.67, -8.52, -6.2, -3.77, -1.7, -0.85, -0.56, -0.83, -0.92, -0.9, -0.87, -0.82, -0.78, -0.75, -0.75, -0.8, -0.91, -0.93, -0.9, -0.81, -0.69, -0.54, -0.38, -0.24, -0.12, -0.03, 0.01, 0.04, 0.12, 0.35, 0.8, 1.5, 2.46, 3.55, 4.69, 5.97, 7.27, 7.79, 7.99, 7.41, 5.86, 4.7, 4.1, 3.58, 2.95, 2.27, 1.68, 1.35, 0.68, -0.77, -3.26, -9.83, -18.64]}, "sennheiser-e906": {"name": "e 906", "db": [-14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.75, -13.11, -11.74, -10.72, -10.17, -9.53, -8.46, -6.97, -5.64, -4.7, -3.52, -2.82, -2.44, -2.02, -1.62, -1.23, -0.98, -0.81, -0.68, -0.52, -0.31, -0.18, -0.1, -0.06, -0.05, -0.05, -0.05, -0.03, 0.02, -0.02, -0.04, -0.12, -0.43, -0.44, -0.43, -0.27, -0.11, 0.45, 1.57, 2.85, 4.37, 4.04, 3.03, 1.39, -0.16, -0.37, -0.36, -1.25, -1.51, -1.95, -4.29, -8.08, -15.71, -20.89, -21.59]}, "beyerdynamic-m-160": {"name": "M 160", "db": [-7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -6.27, -5.2, -4.16, -3.21, -2.41, -1.88, -1.6, -1.46, -1.33, -1.12, -1.03, -0.91, -0.8, -0.74, -0.65, -0.65, -0.59, -0.34, -0.27, -0.24, -0.21, -0.16, -0.12, -0.12, -0.08, -0.03, -0.03, 0.01, 0.06, 0.07, 0.34, 0.58, 0.78, 1.02, 1.13, 1.24, 1.35, 1.7, 2.04, 1.9, 1.81, 1.81, 1.81, 1.81, 1.67, 0.95, 0.03, -0.28, -0.78, -1.32, -1.84, -2.29, -2.49, -2.49]}, "akg-c414-xlii": {"name": "C414 XLII", "db": [-0.15, -0.15, -0.15, -0.15, -0.3, -0.3, -0.15, -0.15, -0.15, -0.15, 0.0, 0.0, 0.0, 0.15, 0.15, 0.3, 0.45, 0.6, 0.6, 0.75, 0.75, 0.86, 0.9, 1.05, 1.2, 1.17, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.71, 0.3, -0.17, -0.9, -1.35, -1.35, -1.05, -0.41, 0.4, 1.22, 2.1, 2.25, 2.25, 2.25, 2.4, 3.09, 4.51, 4.96, 4.31, 3.09, 2.55, 2.55, 2.7, 2.7, 2.4, 1.8, 0.25, -2.25, -4.65]}, "neumann-u-87-ai": {"name": "U 87 Ai", "db": [-7.88, -7.14, -6.33, -5.5, -4.68, -3.84, -3.03, -2.25, -1.53, -0.91, -0.4, -0.06, 0.05, 0.05, 0.05, 0.04, 0.04, 0.04, 0.04, 0.03, 0.03, 0.03, 0.03, 0.03, 0.02, 0.02, 0.02, 0.02, 0.01, 0.01, 0.01, 0.01, 0.0, 0.0, -0.0, -0.0, -0.01, -0.01, -0.01, -0.01, -0.01, -0.02, -0.02, -0.02, -0.02, -0.03, -0.04, -0.02, 0.11, 0.42, 0.99, 1.76, 2.28, 2.37, 2.1, 1.24, -0.26, -2.39, -4.98, -7.81, -9.64]}, "electro-voice-re20": {"name": "RE20", "db": [-3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.44, -2.44, -1.41, -0.83, -0.17, 0.27, 0.46, 0.46, 0.46, 0.46, 0.46, 0.64, 0.65, 0.45, 0.48, 0.63, 0.81, 0.86, 0.61, 0.31, 0.08, 0.11, 0.13, 0.1, 0.06, 0.02, -0.02, -0.01, 0.0, 0.01, 0.35, 0.25, -0.16, -0.56, -0.75, -0.42, 0.3, 0.78, 0.43, -0.52, -1.14, -0.85, 0.86, 0.83, 1.24, 1.65, 1.71, 1.7, 1.53, 0.79, 0.05, -0.68, -1.02, -2.47, -4.66]}, "akg-d112": {"name": "D112", "db": [-9.6, -8.37, -6.7, -5.51, -4.08, -2.59, -1.6, -0.3, 0.5, 1.6, 2.3, 2.9, 3.4, 3.6, 3.8, 3.9, 3.7, 3.4, 2.9, 2.2, 1.6, 0.9, 0.3, 0.0, -0.1, -0.1, 0.2, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.3, 1.0, 2.0, 3.3, 4.2, 4.8, 5.0, 5.0, 4.3, 3.4, 2.2, 1.4, 0.4, 0.1, 0.1, 0.5, 1.8, 1.8, 0.9, -0.8, -3.4, -7.0, -10.0]}};
const voices={
 direct:null,
 dynamic:{cut:11200,low:2.6,high:-1,mid:2.5,hz:3400},
 ribbon:{cut:8500,low:4.5,high:-3.5,mid:-1,hz:3800},
 condenser:{cut:19000,low:1.5,high:1.2,mid:.7,hz:6000}
};
export const micDefaults={model:'direct',position:0,distance:8,angle:0};
const kernels=new Map();
const interpolate=(a,b,t)=>a+(b-a)*t;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function logLookup(freq,points,levels){
 if(freq<=points[0])return levels[0];
 const last=points.length-1;
 if(freq>=points[last])return levels[last];
 let lo=0,hi=last;
 while(hi-lo>1){const mid=(hi+lo)>>1;if(points[mid]<=freq)lo=mid;else hi=mid;}
 return interpolate(levels[lo],levels[hi],Math.log(freq/points[lo])/Math.log(points[hi]/points[lo]));
}
function onAxis(m,f){
 const i=clamp(6*Math.log2(Math.max(20,f)/20),0,60),j=Math.floor(i);
 return interpolate(profiles[m.model].db[j],profiles[m.model].db[Math.min(60,j+1)],i-j);
}
function angularSlice(matrix,angle){
 const index=clamp(angle/5,0,15),a=Math.floor(index),b=Math.min(15,a+1);
 return matrix[a].map((v,i)=>interpolate(v,matrix[b][i],index-a));
}
function placementCurve(m){
 const measured=micData.surrey.models[m.model],published=micData.published[m.model]||{};
 const t=clamp(Math.log(m.distance/50)/Math.log(125/50),0,1);
 let frequency,angles;
 if(measured){
  frequency=micData.surrey.frequency;
  const near=angularSlice(measured.angle50,m.angle),far=angularSlice(measured.angle125,m.angle);
  angles=near.map((v,i)=>interpolate(v,far[i],t));
 }else if(published.angles){
  frequency=published.angles.frequency;angles=angularSlice(published.angles.db,m.angle);
 }
 // For models with no measured angle grid, use the nominal first-order polar pressure pattern.
 const polar=published.pattern??.5;
 const ideal=20*Math.log10(Math.max(.01,Math.abs(polar+(1-polar)*Math.cos(m.angle*Math.PI/180))));
 let distanceCurve=null,distanceFrequency=null;
 if(published.near){
  const anchors=published.near,cm=clamp(m.distance,anchors[0].cm,anchors.at(-1).cm);
  const i=Math.max(1,anchors.findIndex(a=>a.cm>=cm)),a=anchors[i-1],b=anchors[i];
  const mix=Math.log(cm/a.cm)/Math.log(b.cm/a.cm);
  distanceFrequency=micData.nearFrequency;
  distanceCurve=a.db.map((v,j)=>interpolate(v,b.db[j],mix));
 }else if(measured){
  distanceFrequency=micData.surrey.frequency;distanceCurve=measured.proximity50.map(v=>v*(1-t));
 }
 return f=>onAxis(m,f)+(angles?logLookup(f,frequency,angles):ideal)
  +(distanceCurve?logLookup(f,distanceFrequency,distanceCurve):0);
}

// Radix-2 FFT. A real cepstrum gives a minimum-phase approximation from magnitude-only data.
function fft(re,im,inverse){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){
  let k=n>>1;
  while(j&k){j^=k;k>>=1;}
  j^=k;
  if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}
 }
 for(let size=2;size<=n;size*=2){
  const half=size>>1,theta=(inverse?2:-2)*Math.PI/size,wr=Math.cos(theta),wi=Math.sin(theta);
  for(let start=0;start<n;start+=size){
   let c=1,s=0;
   for(let j=0;j<half;j++){
    const a=start+j,b=a+half,r=c*re[b]-s*im[b],v=c*im[b]+s*re[b];
    re[b]=re[a]-r;im[b]=im[a]-v;re[a]+=r;im[a]+=v;
    const next=c*wr-s*wi;s=c*wi+s*wr;c=next;
   }
  }
 }
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
}
function kernel(rate,m){
 const key=[rate,m.model,m.angle,m.distance].join('/');
 if(kernels.has(key))return kernels.get(key);
 const n=2**Math.ceil(Math.log2(rate/7)),re=new Float64Array(n),im=new Float64Array(n);
 const curve=placementCurve(m);
 for(let i=0;i<=n/2;i++){const value=curve(i*rate/n)*Math.LN10/20;re[i]=value;if(i>0)re[n-i]=value;}
 fft(re,im,true);im.fill(0);
 for(let i=1;i<n/2;i++)re[i]*=2;
 re.fill(0,n/2+1);fft(re,im,false);
 for(let i=0;i<n;i++){const v=Math.exp(re[i]),a=im[i];re[i]=v*Math.cos(a);im[i]=v*Math.sin(a);}
 fft(re,im,true);
 const ir=Float32Array.from(re);
 if(kernels.size>=12)kernels.delete(kernels.keys().next().value);
 kernels.set(key,ir);return ir;
}

export function micChain(ctx,source,destination,initial){
 const filter=type=>{const n=ctx.createBiquadFilter();n.type=type;return n;};
 const low=filter('lowshelf'),mid=filter('peaking'),high=filter('highshelf'),cut=filter('lowpass');
 const delay=ctx.createDelay(.02),gain=ctx.createGain(),wet=ctx.createGain(),dry=ctx.createGain();
 const generic=ctx.createGain(),edgeFilter=filter('highshelf'),profileInput=ctx.createGain();
 source.connect(profileInput);
 source.connect(dry).connect(destination);
 source.connect(generic).connect(low).connect(mid).connect(high).connect(cut).connect(delay);
 edgeFilter.connect(delay);edgeFilter.frequency.value=2350;
 delay.connect(gain).connect(wet).connect(destination);
 let active=null,signature='';
 function selectKernel(m,now){
  const id=profiles[m.model]?[m.model,m.angle,m.distance].join('/'):'';
  if(signature===id)return;
  const old=active,t=ctx.currentTime;
  if(id){
   // A ConvolverNode accepts only one non-null buffer. Crossfade two independent paths.
   const ir=kernel(ctx.sampleRate,m),buffer=ctx.createBuffer(1,ir.length,ctx.sampleRate);
   buffer.copyToChannel(ir,0);
   const node=ctx.createConvolver(),level=ctx.createGain();
   node.normalize=false;node.buffer=buffer;
   level.gain.setValueAtTime(now?1:0,t);
   if(!now)level.gain.linearRampToValueAtTime(1,t+.025);
   profileInput.connect(node).connect(level).connect(edgeFilter);
   active={node,level};
  }else active=null;
  if(old){
   old.level.gain.cancelAndHoldAtTime(t);old.level.gain.linearRampToValueAtTime(0,t+.025);
   setTimeout(()=>{profileInput.disconnect(old.node);old.node.disconnect();old.level.disconnect();},60);
  }
  signature=id;
 }
 const set=(p,v,now)=>now?p.setValueAtTime(v,ctx.currentTime):p.setTargetAtTime(v,ctx.currentTime,.018);
 function update(m,now=false){
  const named=!!profiles[m.model],v=voices[m.model],isWet=named||!!v;
  selectKernel(m,now);
  set(generic.gain,v?1:0,now);set(dry.gain,isWet?0:1,now);set(wet.gain,isWet?1:0,now);
  if(!isWet)return;
  const edge=Math.abs(m.position)/100,off=1-Math.cos(m.angle*Math.PI/180),cm=m.distance;
  set(edgeFilter.gain,-5.5*edge,now);
  if(v){
   set(low.frequency,155,now);set(low.gain,v.low*8/(cm+4),now);
   set(mid.frequency,v.hz,now);set(mid.Q,.78,now);set(mid.gain,v.mid,now);
   set(high.frequency,2350,now);set(high.gain,v.high-5.5*edge-5*off,now);
   set(cut.Q,.707,now);set(cut.frequency,Math.min(.46*ctx.sampleRate,v.cut*(1-.28*edge)*(1-.35*off)),now);
  }
  // Use a whole-sample propagation delay. Fractional linear interpolation colours high frequencies.
  set(delay.delayTime,Math.round(cm*ctx.sampleRate/34300)/ctx.sampleRate,now);set(gain.gain,Math.min(1.1,Math.sqrt(12/(cm+8))),now);
 }
 update(initial,true);return update;
}
export function wavBlob(buffer){
 const channels=buffer.numberOfChannels,frames=buffer.length,raw=new ArrayBuffer(44+frames*channels*4),v=new DataView(raw);
 const tag=(i,s)=>Array.from(s).forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)));
 tag(0,'RIFF');v.setUint32(4,raw.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,3,true);v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);
 v.setUint32(28,buffer.sampleRate*channels*4,true);v.setUint16(32,channels*4,true);v.setUint16(34,32,true);
 tag(36,'data');v.setUint32(40,raw.byteLength-44,true);
 const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
 for(let i=0,o=44;i<frames;i++)for(const ch of data){v.setFloat32(o,ch[i],true);o+=4;}
 return new Blob([raw],{type:'audio/wav'});
}
export async function printMic(buffer,mic){
 const ctx=new OfflineAudioContext(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
 const source=ctx.createBufferSource();source.buffer=buffer;micChain(ctx,source,ctx.destination,mic);source.start();
 return wavBlob(await ctx.startRendering());
}
