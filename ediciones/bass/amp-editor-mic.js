import {micData} from './amp-editor-mic-data.js?v=mic-2';
// On-axis responses sampled every 1/12 octave from 20 Hz to 20 kHz (121 points) from the manufacturer curve
// published at https://micarchive.com/mics/{model-id}/curves.json, relative to 1 kHz. Values outside the
// published range repeat the last published value.
export const profiles={"shure-sm57": {"name": "SM 57", "db": [-11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.38, -11.24, -10.79, -10.34, -9.89, -9.44, -8.99, -8.54, -8.09, -7.64, -7.19, -6.74, -6.29, -5.85, -5.4, -4.95, -4.5, -4.02, -3.55, -3.1, -2.67, -2.3, -1.97, -1.64, -1.33, -1.09, -0.85, -0.63, -0.55, -0.58, -0.63, -0.7, -0.78, -0.87, -0.98, -1.11, -1.29, -1.38, -1.44, -1.47, -1.48, -1.47, -1.43, -1.37, -1.28, -1.16, -0.96, -0.8, -0.66, -0.52, -0.4, -0.3, -0.21, -0.14, -0.07, -0.02, 0.01, 0.03, 0.06, 0.11, 0.16, 0.2, 0.22, 0.25, 0.26, 0.29, 0.34, 0.41, 0.51, 0.64, 0.79, 0.96, 1.17, 1.39, 1.64, 1.93, 2.25, 2.51, 2.81, 3.13, 3.51, 3.92, 4.38, 4.89, 5.44, 5.88, 6.17, 6.28, 6.16, 5.38, 3.21, 3.05, 2.01, 3.29, 3.98, 3.87, 2.89, 1.69, 1.74, 1.9, 0.62, -0.95, -2.79, -5.02, -8.06, -8.44, -8.44, -8.44, -8.44]}, "sennheiser-md-421-ii": {"name": "MD 421-II", "db": [-8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -8.01, -7.57, -6.96, -6.2, -5.39, -4.62, -3.86, -3.18, -2.55, -1.99, -1.51, -1.06, -0.68, -0.4, -0.23, -0.15, -0.13, -0.13, -0.13, -0.12, -0.12, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.11, -0.1, -0.05, 0.01, 0.09, 0.24, 0.42, 0.62, 0.83, 1.02, 1.2, 1.37, 1.59, 1.86, 2.14, 2.42, 2.67, 2.88, 3.15, 3.47, 3.88, 4.35, 4.9, 5.6, 6.09, 6.84, 7.28, 7.45, 7.67, 7.89, 7.84, 7.63, 7.49, 7.28, 7.17, 6.75, 6.23, 5.71, 5.3, 4.97, 4.8, 4.85, 4.83, 4.79, 4.79, 4.87, 5.1, 5.15, 4.93, 4.55, 2.6, 0.17, -2.63, -5.78, -9.22, -11.5]}, "royer-r-121": {"name": "R-121", "db": [-4, -3.67, -2.84, -2.22, -1.62, -1.31, -0.78, 0.07, 1.35, 1.91, 2.21, 2.22, 2.22, 2.1, 1.93, 1.79, 1.81, 1.58, 1.38, 1.55, 1.45, 1.17, 0.87, 0.48, -0.08, -0.37, -0.43, -0.46, -0.46, -0.46, -0.51, -0.57, -0.59, -0.62, -0.65, -0.68, -0.71, -0.74, -0.77, -0.8, -0.82, -0.83, -0.85, -0.87, -0.9, -0.94, -0.97, -0.99, -0.94, -0.87, -0.82, -0.82, -0.86, -0.9, -0.98, -1.06, -1.15, -1.28, -1.49, -1.59, -1.48, -1.39, -1.1, -0.95, -0.59, -0.37, -0.24, -0.1, 0.04, 0.17, 0.36, 0.57, 0.81, 1.12, 1.43, 1.74, 1.87, 2.01, 2.13, 2.21, 2.18, 2.05, 1.91, 1.74, 1.69, 1.76, 1.98, 2.19, 2.27, 2.3, 2.32, 2.33, 2.3, 2.27, 2.22, 2.14, 2.05, 1.91, 1.81, 1.74, 1.62, 1.51, 1.35, 1.24, 1.11, 0.97, 0.82, 0.64, 0.4, 0.08, -0.32, -0.77, -1.06, -1.22, -1.42, -1.79, -2.03, -1.39, 0.14, 0.22, 0.22]}, "sennheiser-e609": {"name": "e 609", "db": [-13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -13.41, -12.36, -11.26, -10.33, -9.67, -9.16, -8.52, -7.41, -6.2, -4.98, -3.77, -2.64, -1.7, -1.18, -0.85, -0.6, -0.56, -0.71, -0.83, -0.9, -0.92, -0.91, -0.9, -0.89, -0.87, -0.85, -0.82, -0.8, -0.78, -0.76, -0.75, -0.74, -0.75, -0.77, -0.8, -0.85, -0.91, -0.93, -0.93, -0.92, -0.9, -0.86, -0.81, -0.76, -0.69, -0.62, -0.54, -0.46, -0.38, -0.3, -0.24, -0.17, -0.12, -0.07, -0.03, -0.01, 0.01, 0.02, 0.04, 0.07, 0.12, 0.22, 0.35, 0.54, 0.8, 1.12, 1.5, 1.95, 2.46, 3, 3.55, 4.11, 4.69, 5.31, 5.97, 6.69, 7.27, 7.62, 7.79, 7.9, 7.99, 7.87, 7.41, 6.71, 5.86, 5.15, 4.7, 4.37, 4.1, 3.85, 3.58, 3.28, 2.95, 2.61, 2.27, 1.95, 1.68, 1.53, 1.35, 1.09, 0.68, 0.05, -0.77, -1.82, -3.26, -5.61, -9.83, -14.94, -18.64]}, "sennheiser-e906": {"name": "e 906", "db": [-14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.76, -14.75, -14.19, -13.11, -12.35, -11.74, -11.2, -10.72, -10.4, -10.17, -9.9, -9.53, -9.05, -8.46, -7.74, -6.97, -6.2, -5.64, -5.13, -4.7, -4.1, -3.52, -3.09, -2.82, -2.61, -2.44, -2.26, -2.02, -1.8, -1.62, -1.41, -1.23, -1.09, -0.98, -0.89, -0.81, -0.74, -0.68, -0.61, -0.52, -0.42, -0.31, -0.19, -0.18, -0.13, -0.1, -0.08, -0.06, -0.05, -0.05, -0.05, -0.05, -0.05, -0.05, -0.04, -0.03, 0, 0.02, 0, -0.02, -0.02, -0.04, -0.07, -0.12, -0.22, -0.43, -0.5, -0.44, -0.47, -0.43, -0.4, -0.27, -0.19, -0.11, 0.09, 0.45, 0.98, 1.57, 2.07, 2.85, 3.78, 4.37, 4.42, 4.04, 3.53, 3.03, 2.34, 1.39, 0.57, -0.16, -0.61, -0.37, -0.17, -0.36, -0.76, -1.25, -1.47, -1.51, -1.47, -1.95, -3.09, -4.29, -5.75, -8.08, -11.56, -15.71, -18.89, -20.89, -21.54, -21.59]}, "beyerdynamic-m-160": {"name": "M 160", "db": [-7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -7.07, -6.81, -6.27, -5.78, -5.2, -4.69, -4.16, -3.67, -3.21, -2.78, -2.41, -2.11, -1.88, -1.72, -1.6, -1.53, -1.46, -1.36, -1.33, -1.2, -1.12, -1.09, -1.03, -0.94, -0.91, -0.82, -0.8, -0.74, -0.74, -0.69, -0.65, -0.65, -0.65, -0.65, -0.59, -0.56, -0.34, -0.34, -0.27, -0.15, -0.24, -0.21, -0.21, -0.21, -0.16, -0.16, -0.12, -0.12, -0.12, -0.12, -0.08, -0.08, -0.03, -0.03, -0.03, -0.03, 0.01, 0.01, 0.06, 0.15, 0.07, 0.22, 0.34, 0.45, 0.58, 0.67, 0.78, 0.92, 1.02, 1.08, 1.13, 1.2, 1.24, 1.29, 1.35, 1.55, 1.7, 1.94, 2.04, 1.93, 1.9, 1.81, 1.81, 1.81, 1.81, 1.81, 1.81, 1.81, 1.81, 1.75, 1.67, 1.43, 0.95, 0.48, 0.03, -0.09, -0.28, -0.52, -0.78, -1.05, -1.32, -1.56, -1.84, -2.11, -2.29, -2.45, -2.49, -2.49, -2.49]}, "akg-c414-xlii": {"name": "C414 XLII", "db": [-0.15, -0.15, -0.15, -0.15, -0.15, -0.15, -0.15, -0.15, -0.3, -0.3, -0.3, -0.3, -0.15, -0.15, -0.15, -0.15, -0.15, -0.15, -0.15, -0.15, 0, 0, 0, 0, 0, 0, 0.15, 0.15, 0.15, 0.3, 0.3, 0.39, 0.45, 0.57, 0.6, 0.6, 0.6, 0.71, 0.75, 0.75, 0.75, 0.75, 0.86, 0.9, 0.9, 0.92, 1.05, 1.05, 1.2, 1.2, 1.17, 0.9, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.71, 0.57, 0.3, 0.06, -0.17, -0.5, -0.9, -1.17, -1.35, -1.35, -1.35, -1.2, -1.05, -0.75, -0.41, 0, 0.4, 0.88, 1.22, 1.8, 2.1, 2.25, 2.25, 2.25, 2.25, 2.25, 2.25, 2.25, 2.4, 2.7, 3.09, 3.88, 4.51, 4.92, 4.96, 4.79, 4.31, 3.6, 3.09, 2.7, 2.55, 2.4, 2.55, 2.55, 2.7, 2.7, 2.7, 2.61, 2.4, 2.23, 1.8, 1.2, 0.25, -0.94, -2.25, -3.92, -4.65]}, "neumann-u-87-ai": {"name": "U 87 Ai", "db": [-7.88, -7.55, -7.14, -6.74, -6.33, -5.91, -5.5, -5.08, -4.68, -4.25, -3.84, -3.45, -3.03, -2.64, -2.25, -1.88, -1.53, -1.2, -0.91, -0.63, -0.4, -0.21, -0.06, 0.04, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0, 0, 0, 0, 0, 0, 0, 0, -0.01, -0.01, -0.01, -0.01, -0.01, -0.01, -0.01, -0.01, -0.01, -0.02, -0.02, -0.02, -0.02, -0.02, -0.02, -0.02, -0.02, -0.02, -0.03, -0.03, -0.04, -0.04, -0.02, 0.03, 0.11, 0.24, 0.42, 0.67, 0.99, 1.37, 1.76, 2.08, 2.28, 2.37, 2.37, 2.3, 2.1, 1.76, 1.24, 0.58, -0.26, -1.25, -2.39, -3.65, -4.98, -6.38, -7.81, -9.26, -9.64]}, "electro-voice-re20": {"name": "RE20", "db": [-3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.96, -3.94, -3.44, -2.94, -2.44, -1.91, -1.41, -1.1, -0.83, -0.56, -0.17, 0.06, 0.27, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 0.64, 0.79, 0.65, 0.51, 0.45, 0.44, 0.48, 0.56, 0.63, 0.72, 0.81, 0.86, 0.86, 0.76, 0.61, 0.46, 0.31, 0.15, 0.08, 0.09, 0.11, 0.12, 0.13, 0.12, 0.1, 0.08, 0.06, 0.04, 0.02, 0, -0.02, -0.01, -0.01, 0, 0, 0.01, 0.01, 0.04, 0.35, 0.45, 0.25, 0.04, -0.16, -0.36, -0.56, -0.75, -0.75, -0.65, -0.42, -0.06, 0.3, 0.57, 0.78, 1, 0.43, -0.18, -0.52, -0.81, -1.14, -1.04, -0.85, -0.45, 0.86, 0.85, 0.83, 1.03, 1.24, 1.45, 1.65, 1.36, 1.71, 1.86, 1.7, 1.69, 1.53, 1.16, 0.79, 0.42, 0.05, -0.31, -0.68, -0.99, -1.02, -1.35, -2.47, -3.42, -4.66]}, "akg-d112": {"name": "D112", "db": [-9.6, -9.11, -8.37, -7.61, -6.7, -6.1, -5.51, -4.62, -4.08, -3.48, -2.59, -2.02, -1.6, -0.71, -0.3, 0.19, 0.5, 1.2, 1.6, 2, 2.3, 2.4, 2.9, 3.1, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.9, 3.9, 3.7, 3.6, 3.4, 3.2, 2.9, 2.4, 2.2, 1.9, 1.6, 1.3, 0.9, 0.5, 0.3, 0.2, 0, 0, -0.1, -0.1, -0.1, 0.3, 0.2, -0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.3, 0.5, 1, 1.5, 2, 2.5, 3.3, 3.7, 4.2, 4.4, 4.8, 5, 5, 5, 5, 4.7, 4.3, 3.9, 3.4, 2.8, 2.2, 1.7, 1.4, 0.8, 0.4, 0.3, 0.1, 0, 0.1, 0.2, 0.5, 1.5, 1.8, 1.9, 1.8, 1.5, 0.9, 0.1, -0.8, -2.1, -3.4, -5.1, -7, -9.4, -10]}};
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
 const db=profiles[m.model].db,last=db.length-1,steps=last/10;
 const i=clamp(steps*Math.log2(Math.max(20,f)/20),0,last),j=Math.floor(i);
 return interpolate(db[j],db[Math.min(last,j+1)],i-j);
}
// Cone position is a property of the speaker. The table was measured cap to cone at 1 inch and holds
// until 16 cm. It fades out by 60 cm, where the whole cone reaches the capsule. Off-centre close
// positions also lose low end as the microphone moves away (0.75 dB per doubling of distance at the edge).
function conePlacement(m){
 const c=micData.cone;
 if(!c)return null;
 const offset=clamp(Math.abs(m.position??0)/100,0,1)*c.fullScaleIn,cm=Math.max(.1,m.distance);
 const [near,far]=c.nearCm;
 const full=c.positionFullCm??far,weight=cm<=full?1:cm>=c.fadeCm?0:1-Math.log(cm/full)/Math.log(c.fadeCm/full);
 if(!weight||!offset)return null;
 const k=c.offsetsIn.findIndex(o=>o>=offset),b=Math.max(1,k),a=b-1;
 const t=(offset-c.offsetsIn[a])/(c.offsetsIn[b]-c.offsetsIn[a]);
 const position=c.position[a].map((v,i)=>interpolate(v,c.position[b][i],t));
 const shelf=-c.lowShelfDbPerOctave*(offset/c.fullScaleIn)*Math.log2(clamp(cm,near,far)/near);
 return f=>weight*(logLookup(f,c.frequency,position)+shelf*clamp(Math.log(1000/f)/Math.log(1000/300),0,1));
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
 const cone=conePlacement(m);
 // Optional: when the cabinet impulse already contains a microphone (for example the 1960AX capture,
 // made with an SM57), pass capturedWith so that only the difference between both microphones is added.
 const base=profiles[m.capturedWith]?{...m,model:m.capturedWith}:null;
 return f=>(base?-onAxis(base,f):0)+onAxis(m,f)+(angles?logLookup(f,frequency,angles):ideal)
  +(distanceCurve?logLookup(f,distanceFrequency,distanceCurve):0)+(cone?cone(f):0);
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
// Position moves in 5 % steps so that dragging reuses cached kernels.
const positionStep=m=>Math.round(Math.abs(m.position??0)/5)*5;
function kernel(rate,m){
 m={...m,position:positionStep(m)};
 const key=[rate,m.model,m.angle,m.distance,positionStep(m),m.capturedWith||''].join('/');
 if(kernels.has(key))return kernels.get(key);
 const n=2**Math.ceil(Math.log2(rate/7)),re=new Float64Array(n),im=new Float64Array(n);
 const curve=placementCurve(m);
 for(let i=0;i<=n/2;i++){const value=curve(i*rate/n)*Math.LN10/20;re[i]=value;if(i>0)re[n-i]=value;}
 fft(re,im,true);im.fill(0);
 for(let i=1;i<n/2;i++)re[i]*=2;
 re.fill(0,n/2+1);fft(re,im,false);
 for(let i=0;i<n;i++){const v=Math.exp(re[i]),a=im[i];re[i]=v*Math.cos(a);im[i]=v*Math.sin(a);}
 fft(re,im,true);
 // Minimum phase packs the response into the first few hundred samples (99.9 % of the energy within
 // 10 ms in every tested setting), so half of the analysis length with a short fade is kept.
 const keep=n>>1,fade=keep>>3,ir=new Float32Array(keep);
 for(let i=0;i<keep;i++)ir[i]=re[i]*(i<keep-fade?1:.5+.5*Math.cos(Math.PI*(i-keep+fade)/fade));
 if(kernels.size>=12)kernels.delete(kernels.keys().next().value);
 kernels.set(key,ir);return ir;
}

export function micChain(ctx,source,destination,initial){
 const filter=type=>{const n=ctx.createBiquadFilter();n.type=type;return n;};
 const low=filter('lowshelf'),mid=filter('peaking'),high=filter('highshelf'),cut=filter('lowpass');
 const delay=ctx.createDelay(.02),gain=ctx.createGain(),wet=ctx.createGain(),dry=ctx.createGain();
 const generic=ctx.createGain(),profileInput=ctx.createGain();
 source.connect(profileInput);
 source.connect(dry).connect(destination);
 source.connect(generic).connect(low).connect(mid).connect(high).connect(cut).connect(delay);
 delay.connect(gain).connect(wet).connect(destination);
 // Kernel changes are serialised: one 25 ms linear crossfade at a time, between a fading-out and a
 // fading-in ConvolverNode (a ConvolverNode accepts one buffer only). Requests that arrive during a
 // fade wait for it to end and only the latest is applied, so overlapping ramps cannot produce steps.
 const FADE=.025;
 let active=null,signature='',pending=null,busyUntil=0,timer=0;
 function swap(m,id,now){
  const t=ctx.currentTime,old=active;
  if(id){
   const ir=kernel(ctx.sampleRate,m),buffer=ctx.createBuffer(1,ir.length,ctx.sampleRate);
   buffer.copyToChannel(ir,0);
   const node=ctx.createConvolver(),level=ctx.createGain();
   node.normalize=false;node.buffer=buffer;
   level.gain.setValueAtTime(now?1:0,t);
   if(!now)level.gain.linearRampToValueAtTime(1,t+FADE);
   profileInput.connect(node).connect(level).connect(delay);
   active={node,level};
  }else active=null;
  if(old){
   old.level.gain.setValueAtTime(1,t);old.level.gain.linearRampToValueAtTime(0,t+FADE);
   const drop=()=>{if(ctx.currentTime<t+FADE+.005)return setTimeout(drop,10);try{profileInput.disconnect(old.node);}catch{}old.node.disconnect();old.level.disconnect();};
   setTimeout(drop,10);
  }
  signature=id;busyUntil=now?t:t+FADE+.003;
 }
 function service(){
  timer=0;if(!pending)return;
  if(ctx.currentTime<busyUntil){timer=setTimeout(service,5);return;}
  const p=pending;pending=null;if(p.id!==signature)swap(p.m,p.id,false);
 }
 function selectKernel(m,now){
  const id=profiles[m.model]?[m.model,m.angle,m.distance,positionStep(m),m.capturedWith||''].join('/'):'';
  if(now){pending=null;if(id!==signature)swap(m,id,true);return;}
  if(id===signature&&!pending)return;
  pending={m:{...m},id};if(!timer)service();
 }
 const set=(p,v,now)=>now?p.setValueAtTime(v,ctx.currentTime):p.setTargetAtTime(v,ctx.currentTime,.018);
 function update(m,now=false){
  const named=!!profiles[m.model],v=voices[m.model],isWet=named||!!v;
  selectKernel(m,now);
  set(generic.gain,v?1:0,now);set(dry.gain,isWet?0:1,now);set(wet.gain,isWet?1:0,now);
  if(!isWet)return;
  const edge=Math.abs(m.position)/100,off=1-Math.cos(m.angle*Math.PI/180),cm=m.distance;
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
export async function printMic(buffer,mic,protectExport=false){
 const ctx=new OfflineAudioContext(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
 const source=ctx.createBufferSource();source.buffer=buffer;micChain(ctx,source,ctx.destination,mic);source.start();
 const result=await ctx.startRendering();
 // One linked trim preserves dynamics and stereo balance after microphone EQ.
 if(protectExport){
  const channels=Array.from({length:result.numberOfChannels},(_,i)=>result.getChannelData(i));
  let peak=0;
  for(const data of channels)for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
  if(!Number.isFinite(peak))throw Error('La toma contiene muestras inválidas.');
  if(peak>.93)for(const data of channels)for(let i=0;i<data.length;i++)data[i]*=.93/peak;
 }
 return wavBlob(result);
}
