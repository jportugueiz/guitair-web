// Modelo de la pedalera para el buscador: catálogo de amplis por edición, respuestas
// analíticas de las etapas lineales posteriores al ampli (EQ RBJ, simulador de gabinete,
// filtro de tono post) y ajuste de EQ por mínimos cuadrados. Coincide con dsp.cpp/guitar_fx.hpp.
import {BANDS,SR} from './tone-analysis.js?v=tone-3';

export const AMPS={
 electric:[0,3,4,5,6,7,16,17,18,26,27],
 bass:[0,11,12,13,15,22,23,24,25,28],
 acoustic:[0,8,9,10,14,19,20,21,29],
};
export const GAINS=[1,1.8,3,4.5,6.5,9,12];
export const TONES=[0,.25,.5,.75,1];
export const toneMode=a=>a===0||(a>=16&&a<=24)?'post':[26,27,29].includes(a)?'none':'grid';
export const hasRefCab=a=>a>=3&&a<=25;
// Opciones de gabinete que se exploran en cada edición.
export function cabOptions(edition,a){
 const o=[];
 if(hasRefCab(a))o.push('ref');
 if(edition==='electric')o.push('sim0','sim1','sim2');
 if(edition!=='electric'||!hasRefCab(a))o.push('none');
 return o;
}
export const EQ_FREQ={low_hz:180,mid_hz:1200,high_hz:5000};
export const EDITION_EQ={electric:{hp_hz:70,lp_hz:12000},bass:{hp_hz:25,lp_hz:14000},acoustic:{hp_hz:70,lp_hz:18000}};

// ---------- respuestas analíticas ----------
function biquadDb(b0,b1,b2,a1,a2,f){
 const w=2*Math.PI*f/SR,c1=Math.cos(w),s1=Math.sin(w),c2=Math.cos(2*w),s2=Math.sin(2*w);
 const nr=b0+b1*c1+b2*c2,ni=-(b1*s1+b2*s2),dr=1+a1*c1+a2*c2,di=-(a1*s1+a2*s2);
 return 10*Math.log10((nr*nr+ni*ni)/Math.max(1e-30,dr*dr+di*di));
}
export function rbj(type,hz,q,gdb){
 hz=Math.min(Math.max(hz,10),SR*.45);
 const w=2*Math.PI*hz/SR,cs=Math.cos(w),sn=Math.sin(w),a=sn/(2*q),A=10**(gdb/40);
 let b0=1,b1=-2*cs,b2=1,a0=1+a,a1=-2*cs,a2=1-a;
 if(type==='lp'){b0=(1-cs)/2;b1=1-cs;b2=b0;}
 else if(type==='hp'){b0=(1+cs)/2;b1=-(1+cs);b2=b0;}
 else if(type==='peak'){b0=1+a*A;b2=1-a*A;a0=1+a/A;a2=1-a/A;}
 return f=>biquadDb(b0/a0,b1/a0,b2/a0,a1/a0,a2/a0,f);
}
function onePole(hz,high=false){
 const c=1-Math.exp(-2*Math.PI*hz/SR);
 return f=>{const w=2*Math.PI*f/SR,re=1-(1-c)*Math.cos(w),im=(1-c)*Math.sin(w),d=re*re+im*im;
  if(!high)return 10*Math.log10(c*c/d);
  // 1 - LP: (1-(1-c)z^-1 - c)/(1-(1-c)z^-1) = (1-c)(1-z^-1)/(...)
  const nr=(1-c)*(1-Math.cos(w)),ni=(1-c)*Math.sin(w);return 10*Math.log10((nr*nr+ni*ni)/d);};
}
// Promedio de potencia en cada tercio (5 puntos).
export function bandCurve(fn){
 return BANDS.map(fc=>{let s=0;for(let k=-2;k<=2;k++)s+=10**(fn(fc*2**(k/15))/10);return 10*Math.log10(s/5);});
}
const cache=new Map();
function cached(key,make){let v=cache.get(key);if(!v){v=bandCurve(make());cache.set(key,v);}return v;}
export function cabCurve(opt){
 if(!opt.startsWith('sim'))return null;
 const t=+opt[3],hi=[85,100,65][t],lo=[5600,4300,3300][t];
 return cached('cab'+t,()=>{const h=onePole(hi,true),l=onePole(lo);return f=>h(f)+2*l(f);});
}
export function postToneCurve(t){
 const k=Math.round(t*100)/100;
 return cached('tone'+k,()=>onePole(1800+k*10500));
}
export function eqCurve(p){
 const key=['eq',p.hp_hz,p.lp_hz,p.low_db,p.mid_db,p.high_db,p.low_hz,p.mid_hz,p.high_hz,p.mid_q].join();
 return cached(key,()=>{
  const fs=[rbj('hp',p.hp_hz,Math.SQRT1_2,0),rbj('lp',p.lp_hz,Math.SQRT1_2,0),rbj('peak',p.low_hz,.7,p.low_db),rbj('peak',p.mid_hz,p.mid_q??.8,p.mid_db),rbj('peak',p.high_hz,.7,p.high_db)];
  return f=>fs.reduce((s,g)=>s+g(f),0);
 });
}
// Base lineal de las tres campanas (respuesta a +6 dB / 6).
const BASIS=['low','mid','high'].map(k=>{const f={low:180,mid:1200,high:5000}[k],q=k==='mid'?.8:.7;return bandCurve(rbj('peak',f,q,6)).map(v=>v/6);});

// Pesos por banda: graves dominados por las notas tocadas y extremo agudo poco fiable.
export function bandWeights(edition){
 return BANDS.map(f=>{
  if(edition==='bass'){if(f<35)return .2;if(f<60)return .5;if(f>9000)return .15;if(f>6000)return .4;return 1;}
  if(f<70)return .15;if(f<140)return .35;if(f<250)return .7;if(f>12000)return .15;if(f>9000)return .45;return 1;
 });
}

// Ajusta nivel y EQ de tres bandas: minimiza sum w*(r - base - k - B·θ)^2 + λ|θ|^2.
// Devuelve θ redondeado a 0,5 dB, el residuo exacto y la curva de EQ.
export function fitEq(resid,w,lambda,limit=9){
 // incógnitas: k, low, mid, high
 const n=resid.length,A=Array.from({length:4},()=>new Float64Array(4)),b=new Float64Array(4);
 for(let i=0;i<n;i++){const row=[1,BASIS[0][i],BASIS[1][i],BASIS[2][i]];
  for(let p=0;p<4;p++){b[p]+=w[i]*row[p]*resid[i];for(let q=0;q<4;q++)A[p][q]+=w[i]*row[p]*row[q];}}
 const W=w.reduce((s,v)=>s+v,0);for(let p=1;p<4;p++)A[p][p]+=lambda*W;
 const th=solve(A,b);
 return th.slice(1).map(v=>Math.round(Math.max(-limit,Math.min(limit,v))*2)/2);
}
function solve(A,b){
 const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];
  for(let r=0;r<n;r++)if(r!==c){const f=M[r][c]/M[c][c];for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k];}}
 return M.map((r,i)=>r[n]/r[i]);
}
// Distancia espectral ponderada tras quitar el nivel medio.
export function specDistance(a,b,w,abs=true){
 let sw=0,m=0;for(let i=0;i<a.length;i++){sw+=w[i];m+=w[i]*(a[i]-b[i]);}m/=sw;
 let s=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i]-m;s+=w[i]*(abs?Math.abs(d):d*d);}
 return abs?s/sw:Math.sqrt(s/sw);
}

// ---------- métrica de contenido (Mahalanobis) ----------
// Las diferencias espectrales que produce tocar otras notas son grandes y correlacionadas
// (registro grave). Σ se estima con el DI de la edición; la distancia y el ajuste de EQ
// usan P=Σ⁻¹ para no confundir "otras notas" con "otro ampli".
export function contentMetric(samples,{floor=1.2,lo=50,hi=12000}={}){
 const idx=BANDS.map((f,i)=>i).filter(i=>BANDS[i]>=lo&&BANDS[i]<=hi),n=idx.length;
 const X=samples.map(s=>{const v=idx.map(i=>s[i]);const m=v.reduce((a,b)=>a+b,0)/n;return v.map(x=>x-m);});
 const mu=new Float64Array(n);for(const v of X)v.forEach((x,i)=>mu[i]+=x/X.length);
 const S=Array.from({length:n},()=>new Float64Array(n));
 for(const v of X)for(let i=0;i<n;i++)for(let j=0;j<n;j++)S[i][j]+=(v[i]-mu[i])*(v[j]-mu[j])/(X.length-1);
 for(let i=0;i<n;i++)S[i][i]+=floor*floor;
 return {idx,P:invert(S).map(r=>Array.from(r,v=>+v.toFixed(5)))};
}
function invert(A){
 const n=A.length,M=A.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>+(i===j))]);
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c];for(let k=0;k<2*n;k++)M[c][k]/=d;
  for(let r=0;r<n;r++)if(r!==c){const f=M[r][c];if(f)for(let k=0;k<2*n;k++)M[r][k]-=f*M[c][k];}}
 return M.map(r=>r.slice(n));
}
// Ajuste GLS de nivel + EQ y distancia de Mahalanobis normalizada (en dB equivalentes).
export function fitEqGls(resid,metric,lambda,limit=9){
 const {idx,P}=metric,n=idx.length,cols=[()=>1,...BASIS.map(b=>i=>b[idx[i]])];
 const X=Array.from({length:n},(_,i)=>cols.map(c=>c(i))),r=idx.map(i=>resid[i]);
 const PX=X.map((_,i)=>cols.map((_,c)=>{let s=0;for(let j=0;j<n;j++)s+=P[i][j]*X[j][c];return s;}));
 const A=cols.map((_,a)=>cols.map((_,b)=>{let s=0;for(let i=0;i<n;i++)s+=X[i][a]*PX[i][b];return s;})),bb=cols.map((_,a)=>{let s=0;for(let i=0;i<n;i++)s+=PX[i][a]*r[i];return s;});
 const tr=P.reduce((s,row,i)=>s+row[i],0);for(let a=1;a<4;a++)A[a][a]+=lambda*tr;
 const th=solve(A,bb);
 return th.slice(1).map(v=>Math.round(Math.max(-limit,Math.min(limit,v))*2)/2);
}
export function mahal(a,b,metric){
 const {idx,P}=metric,n=idx.length,d=idx.map(i=>a[i]-b[i]);
 // quita el nivel óptimo (GLS)
 let num=0,den=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++){num+=P[i][j]*d[j];den+=P[i][j];}
 const k=num/den;let s=0;for(let i=0;i<n;i++){let t=0;for(let j=0;j<n;j++)t+=P[i][j]*(d[j]-k);s+=(d[i]-k)*t;}
 return Math.sqrt(Math.max(0,s)/n);
}
