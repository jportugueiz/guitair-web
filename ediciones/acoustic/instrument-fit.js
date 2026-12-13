import {fingerprint} from './tone-analysis.js?v=acoustic-56';

export const centers=[63,125,250,500,1000,2000,4000,8000];
const edges=[45,89,177,354,707,1414,2828,5657,11314];
const q=1.414;
const limit=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const median=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)];
function relative(values){const center=median(values);return values.map(v=>v-center);}
function shape(signal){
 const x=fingerprint(signal,edges);
 if(!x)throw Error('El fragmento contiene silencio o señal insuficiente.');
 return x.slice(0,centers.length);
}
function response(center,probe,db){
 const w=2*Math.PI*center/48000, cos=Math.cos(w), a=Math.sin(w)/(2*q), gain=10**(db/40);
 const p=2*Math.PI*probe/48000;
 const modulus=(first,last)=>Math.hypot(first-2*cos*Math.cos(p)+last*Math.cos(2*p),-2*cos*Math.sin(p)+last*Math.sin(2*p));
 return 20*Math.log10(modulus(1+a*gain,1-a*gain)/modulus(1+a/gain,1-a/gain));
}
// Fit the overlapping native peak filters to the reliably excited octaves.
// Each coefficient is independently bounded, with shrinkage toward bypass.
function fit(source,target){
 const difference=relative(target.map((v,i)=>v-source[i]));
 const weights=source.map((v,i)=>limit((Math.min(v,target[i])+50)/20,0,1));
 if(weights.filter(v=>v>.25).length<3)throw Error('Graba una frase con más notas y registro.');
 const gains=centers.map(()=>0),predicted=centers.map(()=>0);
 for(let pass=0;pass<5;pass++)for(let j=0;j<centers.length;j++){
  const basis=centers.map(f=>response(centers[j],f,1));
  const norm=basis.reduce((s,v,i)=>s+weights[i]*v*v,.20);
  const step=basis.reduce((s,v,i)=>s+weights[i]*v*(difference[i]-predicted[i]),-.20*gains[j])/norm;
  const next=limit(gains[j]+step,-9,9);
  for(let i=0;i<centers.length;i++)predicted[i]+=response(centers[j],centers[i],next)-response(centers[j],centers[i],gains[j]);
  gains[j]=next;
 }
 return gains.map(v=>Math.round(v*10)/10);
}
function bandError(source,target){
 const differences=relative(target.map((v,i)=>v-source[i]));
 const weights=source.map((v,i)=>limit((Math.min(v,target[i])+50)/20,0,1));
 const total=weights.reduce((a,b)=>a+b,0);
 if(weights.filter(v=>v>.25).length<3)throw Error('La segunda mitad tiene poca información para el contraste.');
 return differences.reduce((s,v,i)=>s+weights[i]*Math.abs(v),0)/total;
}
const fftSize=8192,half=fftSize/2;
const windowHann=Float64Array.from({length:fftSize},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(fftSize-1)));
const reverse=Uint16Array.from({length:fftSize},(_,i)=>parseInt(i.toString(2).padStart(13,'0').split('').reverse().join(''),2));
const cos=Float64Array.from({length:half},(_,i)=>Math.cos(-2*Math.PI*i/fftSize)),sin=Float64Array.from({length:half},(_,i)=>Math.sin(-2*Math.PI*i/fftSize));
// Long-term third-octave spectrum, 62.5 Hz to 8 kHz, at 48 kHz.
const probes=Array.from({length:22},(_,i)=>1000*2**((i-12)/3));
const bins=Array.from({length:23},(_,i)=>Math.ceil(1000*2**((i-12.5)/3)*fftSize/48000));
function thirds(x){
 const N=fftSize,re=new Float64Array(N),im=new Float64Array(N),power=probes.map(()=>0);
 for(let offset=0;offset+N<=x.length;offset+=1536){
  im.fill(0);
  for(let i=0;i<N;i++)re[reverse[i]]=x[offset+i]*windowHann[i];
  for(let size=2;size<=N;size*=2){const m=size/2,step=N/size;
  for(let i=0;i<N;i+=size)for(let j=0;j<m;j++){
   const a=i+j,b=a+m,k=j*step,r=re[b]*cos[k]-im[b]*sin[k],z=re[b]*sin[k]+im[b]*cos[k];
   re[b]=re[a]-r;im[b]=im[a]-z;re[a]+=r;im[a]+=z;
  }
 }

  for(let j=0;j<power.length;j++)for(let k=bins[j];k<bins[j+1];k++)power[j]+=re[k]**2+im[k]**2;
 }
 const floor=Math.max(1e-20,Math.max(...power)*1e-7);
 return power.map(p=>10*Math.log10(Math.max(p,floor)));
}
function center(v){const avg=v.reduce((a,b)=>a+b,0)/v.length;return v.map(x=>x-avg);}
function difference(a,b){return center(a.map((x,i)=>x-b[i]));}
function deviation(a,b){return Math.hypot(...difference(a,b))/a.length**.5;}
function refine(base,source,target){
 const residual=difference(target,source), gains=base.slice();
 const columns=centers.map(f=>center(probes.map(p=>response(f,p,1))));
 for(let pass=0;pass<6;pass++)columns.forEach((col,j)=>{
  const pull=1;
  const step=col.reduce((s,x,i)=>s+x*residual[i],pull*(base[j]-gains[j]))/(pull+col.reduce((s,x)=>s+x*x,0));
  const value=limit(gains[j]+step,-9,9);
  col.forEach((x,i)=>residual[i]-=x*(value-gains[j]));
  gains[j]=value;
 });
 return gains.map(x=>Math.round(x*10)/10);
}
export async function calibrate(source,target,acoustic=false){
 // Match two performances of the same phrase. Hold out their second halves.
 const n=Math.min(source.length,target.length,48000*20);
 if(n<48000*4)throw Error('Cada archivo debe contener al menos 4 s de la misma frase.');
 const half=Math.floor(n/2);
 const train=source.subarray(0,half), goal=target.subarray(0,half);
 const base=fit(shape(train),shape(goal));

 const comparison=source.slice(half,n),expected=target.subarray(half,n);
 const octave=shape(expected);
 if(!acoustic){
  const y=await filtered(comparison,base);
  return {gains:base,before:bandError(shape(comparison),octave),after:bandError(shape(y),octave)};
 }
 const gains=refine(base,thirds(await filtered(train,base)),thirds(goal));
 const detail=thirds(expected);
 const before=bandError(shape(comparison),octave),fineBefore=deviation(thirds(comparison),detail);
 async function check(coefficients){
  const y=await filtered(comparison,coefficients);
  const after=bandError(shape(y),octave),fineAfter=deviation(thirds(y),detail);
  return {gains:coefficients,before,after,fineBefore,fineAfter,accepted:after+.1<before&&fineAfter+.1<fineBefore};
 }
 const candidate=await check(gains);
 const original=await check(base);
 // Prefer the established fit unless both metrics improve or it fails validation.
 if(!candidate.accepted)return original;
 if(!original.accepted)return candidate;
 return candidate.after<=original.after&&candidate.fineAfter<=original.fineAfter?candidate:original;
}
async function filtered(comparison,gains){
 const ctx=new OfflineAudioContext(1,comparison.length,48000);
 const buffer=ctx.createBuffer(1,comparison.length,48000);buffer.copyToChannel(comparison,0);
 const input=ctx.createBufferSource();input.buffer=buffer;let last=input;
 centers.forEach((f,i)=>{const filter=ctx.createBiquadFilter();filter.type='peaking';filter.frequency.value=f;
  filter.Q.value=q;filter.gain.value=gains[i];last.connect(filter);last=filter;});
 last.connect(ctx.destination);input.start();
 const rendered=await ctx.startRendering();
 return rendered.getChannelData(0);
}
