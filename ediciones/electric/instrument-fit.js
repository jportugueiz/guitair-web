import {fingerprint} from './tone-analysis.js';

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
export async function calibrate(source,target){
 // Match two performances of the same phrase. Hold out their second halves.
 const n=Math.min(source.length,target.length,48000*20);
 if(n<48000*4)throw Error('Cada archivo debe contener al menos 4 s de la misma frase.');
 const half=Math.floor(n/2);
 const gains=fit(shape(source.subarray(0,half)),shape(target.subarray(0,half)));
 const comparison=source.slice(half,n),expected=shape(target.subarray(half,n));
 const ctx=new OfflineAudioContext(1,comparison.length,48000);
 const buffer=ctx.createBuffer(1,comparison.length,48000);buffer.copyToChannel(comparison,0);
 const input=ctx.createBufferSource();input.buffer=buffer;let last=input;
 centers.forEach((f,i)=>{const filter=ctx.createBiquadFilter();filter.type='peaking';filter.frequency.value=f;
  filter.Q.value=q;filter.gain.value=gains[i];last.connect(filter);last=filter;});
 last.connect(ctx.destination);input.start();
 const rendered=await ctx.startRendering();
 return {gains,before:bandError(shape(comparison),expected),after:bandError(shape(rendered.getChannelData(0)),expected)};
}
