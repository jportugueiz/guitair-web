// Búsqueda por análisis-síntesis: catálogo renderizado con el motor real + ajuste
// analítico de las etapas lineales + refinamiento con renders reales en el Worker.
import {describe,BANDS} from './tone-analysis.js?v=tone-5';
import {spaceFeatures,delayColor} from './tone-effects.js?v=tone-5';
import {AMPS,GAINS,TONES,toneMode,hasRefCab,cabOptions,cabCurve,postToneCurve,eqCurve,bandWeights,fitEq,fitEqGls,mahal,specDistance,EQ_FREQ,EDITION_EQ} from './tone-model.js?v=tone-5';

export const BANK_VERSION=4;
// El catálogo renderiza los primeros 28 s del DI de la edición y guarda la huella de
// cada tramo de 2 s: así el buscador puede elegir el "contenido" (registro, acordes,
// notas sueltas) que más se parece al fragmento del usuario.
export const DI_SECONDS=16,SEG_SECONDS=2,NSEG=DI_SECONDS/SEG_SECONDS;

export function excerpt(di){return di.subarray(0,DI_SECONDS*48000);}
// Concatena tramos elegidos (índices) con fundidos cortos, para los renders en vivo.
export function segmentsAudio(di,list){
 const L=SEG_SECONDS*48000,y=new Float32Array(L*list.length);
 list.forEach((k,j)=>{const c=Float32Array.from(di.subarray(k*L,(k+1)*L)),f=480;for(let i=0;i<f;i++){c[i]*=i/f;c[L-1-i]*=i/f;}y.set(c,j*L);});
 return y;
}
export function ampParams(a,g,t,cab){
 const p={amp_enabled:true,amp_type:a,amp_gain:g,amp_tone:t,reference_cab_enabled:cab==='ref',cab_enabled:!!cab&&cab.startsWith('sim'),cab_type:cab&&cab.startsWith('sim')?+cab[3]:0,cab_mix:1};
 return p;
}
export function bankPlan(edition){
 const jobs=[];
 for(const a of AMPS[edition]){
  const tones=toneMode(a)==='grid'?TONES:[.5];
  for(const g of GAINS)for(const t of tones)jobs.push({a,g,t,cab:null});
  if(hasRefCab(a))for(const g of [3,9])jobs.push({a,g,t:.5,cab:'ref'});
 }
 return jobs;
}
// Resume un render del extracto completo: huella larga y huella del primer fragmento.
export function segmentFeatures(y,count=Math.floor(y.length/(SEG_SECONDS*48000))){
 const L=SEG_SECONDS*48000,out=[];
 for(let k=0;k<count;k++){const f=describe(y.subarray(k*L,(k+1)*L));out.push(f?compact(f):null);}
 return out;
}
function compact(f){return {L:f.ltas.map(v=>v+f.level),e:f.level,env:f.env,spread:f.spread,flat:f.flat,peak:f.peak,crest:f.crest,dyn:f.dyn};}
export function bankFeatures(y){return {segs:segmentFeatures(y,NSEG)};}
export function assembleBank(edition,jobs,results,meta={}){
 const amps={};
 const r1=v=>Math.round(v*10)/10;
 for(const [i,j] of jobs.entries()){
  const A=amps[j.a]??={a:j.a,gains:GAINS,tones:toneMode(j.a)==='grid'?TONES:[.5],grid:{},refPairs:[]};
  const r=results[i];if(!r?.segs)continue;
  const segs=r.segs.map(f=>f&&{L:f.L.map(r1),e:r1(f.e),env:f.env.map(v=>v.map(r1)),spread:f.spread.map(r1),flat:f.flat.map(r1),peak:f.peak.map(r1),crest:r1(f.crest),dyn:r1(f.dyn)});
  if(j.cab==='ref')A.refPairs.push({g:j.g,segs});else A.grid[j.g+'|'+j.t]=segs;
 }
 for(const A of Object.values(amps)){
  if(A.refPairs.length){
   const curves=[];
   for(const p of A.refPairs){const b=A.grid[p.g+'|0.5'];p.segs.forEach((s,k)=>{if(s&&b[k])curves.push(s.L.map((v,i)=>v-b[k].L[i]));});}
   A.refCurve=curves[0].map((_,i)=>r1(quantileMid(curves.map(c=>c[i]))));
  }
  delete A.refPairs;
 }
 return {version:BANK_VERSION,edition,bands:BANDS,seconds:DI_SECONDS,segSeconds:SEG_SECONDS,...meta,amps};
}
function quantileMid(v){const s=[...v].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];}

// ---------- mezcla de contenido ----------
const FEATS=['spread','flat','peak'];
// Huella de una entrada de la rejilla con pesos de contenido w (potencia ~ proporción de tiempo).
export function mixEntry(segs,w){
 const nb=BANDS.length,P=new Float64Array(nb);let W=0;const o={spread:new Float64Array(7),flat:new Float64Array(7),peak:new Float64Array(7),crest:0,dyn:0,env:segs.find(Boolean).env.map(v=>new Float64Array(v.length))};
 segs.forEach((s,k)=>{if(!s||!w[k])return;for(let b=0;b<nb;b++)P[b]+=w[k]*10**(s.L[b]/10);
  const ew=w[k]*10**(s.e/10);W+=ew;for(const f of FEATS)for(let i=0;i<7;i++)o[f][i]+=ew*s[f][i];o.crest+=ew*s.crest;o.dyn+=ew*s.dyn;s.env.forEach((v,j)=>v.forEach((x,i)=>o.env[j][i]+=ew*x));});
 const L=Array.from(P,v=>10*Math.log10(v+1e-20));
 const i0=BANDS.findIndex(f=>f>=100),i1=BANDS.findIndex(f=>f>5000);let m=0;for(let i=i0;i<i1;i++)m+=L[i];m/=i1-i0;
 o.ltas=L.map(v=>v-m);o.level=m;
 for(const f of FEATS)o[f]=Array.from(o[f],v=>v/W);o.crest/=W;o.dyn/=W;o.env=o.env.map(v=>Array.from(v,x=>x/W));
 return o;
}
function lerpF(a,b,u){
 if(u<=0)return a;if(u>=1)return b;
 const o={ltas:a.ltas.map((v,i)=>v+(b.ltas[i]-v)*u),env:a.env.map((e,j)=>e.map((v,i)=>v+(b.env[j][i]-v)*u))};
 for(const k of FEATS)o[k]=a[k].map((v,i)=>v+(b[k][i]-v)*u);
 for(const k of ['crest','dyn','level'])o[k]=a[k]+(b[k]-a[k])*u;return o;
}
function seat(grid,v){let i=0;while(i<grid.length-2&&v>grid[i+1])i++;return [i,Math.max(0,Math.min(1,(v-grid[i])/(grid[i+1]-grid[i]||1)))];}
// Prepara, para un ampli y unos pesos, las huellas mezcladas de toda la rejilla.
function mixedGrid(A,w){const o={};for(const [k,segs] of Object.entries(A.grid))o[k]=mixEntry(segs,w);return o;}
export function interp(A,G,g,t){
 const key=(gg,tt)=>G[gg+'|'+tt];
 const [gi,gu]=seat(A.gains,g);
 if(A.tones.length===1)return lerpF(key(A.gains[gi],A.tones[0]),key(A.gains[gi+1],A.tones[0]),gu);
 const [ti,tu]=seat(A.tones,t);
 return lerpF(lerpF(key(A.gains[gi],A.tones[ti]),key(A.gains[gi+1],A.tones[ti]),gu),lerpF(key(A.gains[gi],A.tones[ti+1]),key(A.gains[gi+1],A.tones[ti+1]),gu),tu);
}

// Curva lineal (gabinete + tono post) que se suma a la huella sin gabinete.
export function linearCurve(A,cab,t){
 const n=BANDS.length,c=new Float64Array(n);
 if(cab==='ref'&&A.refCurve)for(let i=0;i<n;i++)c[i]+=A.refCurve[i];
 const cc=cab?cabCurve(cab):null;if(cc)for(let i=0;i<n;i++)c[i]+=cc[i];
 if(toneMode(A.a)==='post'){const p=postToneCurve(t),q=postToneCurve(.5);for(let i=0;i<n;i++)c[i]+=p[i]-q[i];}
 return c;
}

export const DEFAULT_WEIGHTS={lambda:.3,spec:1,crest:.25,spread:.06,flat:.05,peak:.05,eqCost:.1,mixPrior:.3,mixIter:0,envMix:.5,envIdx:1,sigma0:2,lowHz:250,lowW:.05,tonePrior:1};
// Ajustes por edición, elegidos en el conjunto de desarrollo (DI 30–45 s), no en el de prueba.
export const EDITION_WEIGHTS={electric:{mixMode:true},acoustic:{lowHz:800,lowW:.2,tonePrior:4,lambda:3,eqCost:1,dereverb:1,modMix:.2},bass:{lowHz:0,tonePrior:0}};
export const weightsForEdition=e=>({...DEFAULT_WEIGHTS,...(EDITION_WEIGHTS[e]||{})});
export function featureDistance(ref,cand,w,W){
 let d=W.spec*specDistance(specVec(ref,W),specVec(cand,W),w);
 d+=W.crest*Math.abs(ref.crest-cand.crest);
 for(const k of FEATS)if(W[k]){let s=0;for(let i=1;i<6;i++)s+=Math.abs(ref[k][i]-cand[k][i]);d+=W[k]*s/5;}
 return d;
}
// Pesos por banda: base de la edición dividida por la variabilidad que produce el contenido
// (dispersión del DI en tramos de 2 s, guardada en el catálogo). Menos peso donde "otras notas"
// cambian mucho el espectro.
const wCache=new Map();
export function weightsFor(edition,sigma,W){
 const m=W.envMix??0,s0=W.sigma0??2,key=[edition,m,s0,sigma?1:0,W.lowHz,W.lowW].join('|');
 if(wCache.has(key)){const w=wCache.get(key);return W.bandW?w.map((v,i)=>v*W.bandW[i]):w;}
 const lowHz=W.lowHz??0,base=bandWeights(edition).map((v,i)=>BANDS[i]<lowHz?v*(W.lowW??.2):v);
 const w=sigma&&s0>0?base.map((v,i)=>{const sg=(1-m)*sigma.ltas[i]+m*sigma.env[i];return v/(1+(sg/s0)**2);}):base;
 wCache.set(key,w);return W.bandW?w.map((v,i)=>v*W.bandW[i]):w;
}
function withCurve(f,curve){return {...f,ltas:f.ltas.map((v,i)=>v+curve[i]),env:f.env.map(e=>e.map((v,i)=>v+curve[i]))};}
// Vector espectral usado para comparar: mezcla de LTAS (potencia) y envolvente cepstral.
export function specVec(f,W){const m=W.envMix??0,k=W.envIdx??0;if(!m)return f.ltas;return f.ltas.map((v,i)=>(1-m)*v+m*f.env[k][i]);}
const FINE=[1,1.4,1.8,2.4,3,3.7,4.5,5.5,6.5,7.7,9,10.5,12];
function tonesFor(A){return A.tones.length>1||toneMode(A.a)==='post'?[0,.125,.25,.375,.5,.625,.75,.875,1]:[.5];}

// Mejor (ganancia, tono, gabinete, EQ) de un ampli con pesos de contenido fijos.
export function scanAmp(ref,A,G,edition,W,{gains=FINE,tones=tonesFor(A),cabs=cabOptions(edition,A.a),sigma=null}={}){
 const w=weightsFor(edition,sigma,W),eqBase={...EDITION_EQ[edition],...EQ_FREQ,mid_q:.8};let best=null;
 for(const g of gains)for(const t of tones){
  const base=interp(A,G,g,toneMode(A.a)==='post'?.5:t);
  for(const cab of cabs){
   const lc=linearCurve(A,cab,t),rv=specVec(ref,W),bv=specVec(base,W),resid=rv.map((v,i)=>v-bv[i]-lc[i]);
   const [low,mid,high]=fitEq(resid,w,W.lambda);
   const eq={...eqBase,low_db:low,mid_db:mid,high_db:high},ec=eqCurve(eq);
   const curve=lc.map((v,i)=>v+ec[i]),cand=withCurve(base,curve);
   // En una mezcla la cola de la sala también prolonga las notas.
   // Si el ataque cae pronto, reducir el peso de la saturación estimada.
   // Desfavorecer extremos ambiguos sin excluir ningún valor del mando.
   const mixed=edition==='electric'&&W.satW&&A.sat&&Number.isFinite(ref.sat?.drop);
   const fall=mixed?Math.max(0,Math.min(1,(ref.sat.drop-.65)/1.2)):0;
   const sd=satTerm(ref,A,g,t,W)*(1-.5*fall);
   const gainCost=mixed?(Math.max(0,g-6)/6)**2:0;
   const d=featureDistance(ref,cand,w,W)+W.eqCost*(Math.abs(low)+Math.abs(mid)+Math.abs(high))+(W.tonePrior??0)*Math.abs(t-.5)+sd+gainCost;
   if(!best||d<best.d)best={a:A.a,g,t,cab,eq,d,curve,cand,sd,spec:specDistance(rv,specVec(cand,W),w)};
  }
 }
 return best;
}
// ---------- modo «canción / mezcla» ----------
// Catálogo aislado (bank.iso): el DI de la edición renderizado con cada ampli, ganancia y tono, pasado
// por el MISMO aislamiento que la referencia (leadAnalysis: parte armónica en 160 Hz–8 kHz) y descrito
// en tramos de 4 s. Así la comparación no castiga lo que el aislamiento cambia por sí mismo.
// A.sat['g|t']: rasgos de saturación de esa entrada (sustain, caída, impares/pares, densidad).
export const ISO_SECONDS=16,ISO_SEG=4;
export const SAT_W={sat_sustain:1,sat_drop:.5,sat_odd:0,sat_dens:0,susMax:-1,susScale:4};
// Pesos del modo mezcla (elegidos con el conjunto de desarrollo de mezclas sintéticas, no con el ciego).
export const MIX_WEIGHTS={envMix:.9,satW:1,mixLo:160,mixHi:8000,densityPenalty:.5};
export function isoPlan(edition){return bankPlan(edition).filter(j=>!j.cab);}
export function isoEntry(segs){
 const r1=v=>Math.round(v*10)/10,r2=v=>Math.round(v*100)/100,ok=segs.filter(Boolean);
 const sat=ok.length?Object.fromEntries(['sustain','drop','odd','dens'].map(k=>[k,r2(ok.reduce((a,s)=>a+s.sat[k],0)/ok.length)])):null;
 return {segs:segs.map(f=>f&&{L:f.L.map(r1),e:r1(f.e),env:f.env.map(v=>v.map(r1)),spread:f.spread.map(r1),flat:f.flat.map(r1),peak:f.peak.map(r1),crest:r1(f.crest),dyn:r1(f.dyn)}),sat};
}
export function assembleIso(jobs,entries){
 const amps={};
 jobs.forEach((j,i)=>{const e=entries[i];if(!e)return;const A=amps[j.a]??={grid:{},sat:{}};A.grid[j.g+'|'+j.t]=e.segs;A.sat[j.g+'|'+j.t]=e.sat;});
 return {seconds:ISO_SECONDS,segSeconds:ISO_SEG,amps};
}
// Vista del catálogo para el modo mezcla: mismas curvas de gabinete, rejilla aislada.
export function isoView(bank){
 const amps={};
 for(const [k,A] of Object.entries(bank.amps)){const I=bank.iso?.amps?.[k];if(!I)continue;amps[k]={...A,grid:I.grid,sat:I.sat};}
 return {...bank,amps};
}
export function interpSat(A,g,t){
 const key=(gg,tt)=>A.sat[gg+'|'+tt],[gi,gu]=seat(A.gains,g),mix=(a,b,u)=>{const o={};for(const k in a)o[k]=a[k]+(b[k]-a[k])*u;return o;};
 if(A.tones.length===1)return mix(key(A.gains[gi],A.tones[0]),key(A.gains[gi+1],A.tones[0]),gu);
 const [ti,tu]=seat(A.tones,t);
 return mix(mix(key(A.gains[gi],A.tones[ti]),key(A.gains[gi+1],A.tones[ti]),gu),mix(key(A.gains[gi],A.tones[ti+1]),key(A.gains[gi+1],A.tones[ti+1]),gu),tu);
}
// Término de saturación: la ganancia y el ampli salen sobre todo de aquí (sustain por nota de la
// guitarra aislada: un ampli saturado comprime y la nota apenas cae). El sustain de la referencia se
// limita a susMax porque la reverb y el delay lo alargan.
function satTerm(ref,A,g,t,W){
 if(!W.satW||!ref.sat||!A.sat)return 0;const c=interpSat(A,g,toneMode(A.a)==='post'?.5:t),r=ref.sat;
 const sc={sustain:W.susScale??SAT_W.susScale,drop:1,odd:3,dens:.15};let s=0;
 for(const k of ['sustain','drop','odd','dens']){const w=W['sat_'+k]??SAT_W['sat_'+k];if(!w)continue;let a=r[k];if(k==='sustain')a=Math.min(a,W.susMax??SAT_W.susMax);s+=w*Math.min(3,Math.abs(a-c[k])/sc[k]);}
 return W.satW*s;
}
// Ajusta los pesos de contenido (softmax) para explicar el LTAS de la referencia con una cadena dada.
export function fitMixture(ref,A,best,edition,W,w0){
 const near=(grid,v)=>grid.reduce((p,c)=>Math.abs(c-v)<Math.abs(p-v)?c:p);
 const segs=A.grid[near(A.gains,best.g)+'|'+near(A.tones,toneMode(A.a)==='post'?.5:best.t)];
 const K=segs.length,ok=segs.map(Boolean),nb=BANDS.length,bw=bandWeights(edition);
 const P=segs.map(s=>s?s.L.map(v=>10**(v/10)):null);
 const target=ref.ltas.map((v,i)=>v-best.curve[i]);
 const z=new Float64Array(K);if(w0)for(let k=0;k<K;k++)z[k]=Math.log(Math.max(1e-6,w0[k]*K));
 const lr=.5;
 for(let it=0;it<120;it++){
  let mx=-1e9;for(let k=0;k<K;k++)if(ok[k])mx=Math.max(mx,z[k]);
  const w=Array.from(z,(v,k)=>ok[k]?Math.exp(v-mx):0),S=w.reduce((a,b)=>a+b,0);for(let k=0;k<K;k++)w[k]/=S;
  const mix=new Float64Array(nb);for(let k=0;k<K;k++)if(w[k])for(let b=0;b<nb;b++)mix[b]+=w[k]*P[k][b];
  const L=Array.from(mix,v=>10*Math.log10(v));
  let sw=0,m=0;for(let b=0;b<nb;b++){sw+=bw[b];m+=bw[b]*(L[b]-target[b]);}m/=sw;
  // gradiente de sum bw*(L-target-m)^2 respecto a w_k, después respecto a z_k
  const gw=new Float64Array(K);
  for(let b=0;b<nb;b++){const e=2*bw[b]*(L[b]-target[b]-m)/sw*10/Math.LN10/mix[b];for(let k=0;k<K;k++)if(w[k])gw[k]+=e*P[k][b];}
  for(let k=0;k<K;k++)if(w[k])gw[k]+=W.mixPrior*(Math.log(w[k]*K+1e-12)+1);
  let dot=0;for(let k=0;k<K;k++)dot+=w[k]*gw[k];
  for(let k=0;k<K;k++)if(ok[k])z[k]-=lr*K*w[k]*(gw[k]-dot);
 }
 let mx=-1e9;for(let k=0;k<K;k++)if(ok[k])mx=Math.max(mx,z[k]);
 const w=Array.from(z,(v,k)=>ok[k]?Math.exp(v-mx):0),S=w.reduce((a,b)=>a+b,0);return w.map(v=>v/S);
}

// Recorre amp → ganancia → tono → gabinete → EQ, con dos pasadas de contenido.
export function rankBank(ref,bank,{W=DEFAULT_WEIGHTS,allowed=null,top=6}={}){
 const edition=bank.edition,out=[];
 for(const A of Object.values(bank.amps)){
  if(allowed&&!allowed.includes(A.a))continue;
  const K=Object.values(A.grid)[0].length;let w=Array(K).fill(1/K);
  let best=scanAmp(ref,A,mixedGrid(A,w),edition,W,{sigma:bank.sigma});
  for(let it=0;it<W.mixIter;it++){
   w=fitMixture(ref,A,best,edition,W,w);
   best=scanAmp(ref,A,mixedGrid(A,w),edition,W,{sigma:bank.sigma});
  }
  best.mix=w;out.push(best);
 }
 out.sort((p,q)=>p.d-q.d);
 return out.slice(0,top);
}

// ---------- refinamiento con renders reales ----------
function lerpSeg(a,b,u){if(!a||!b)return a||b;if(u<=0)return a;if(u>=1)return b;const o={L:a.L.map((v,i)=>v+(b.L[i]-v)*u),env:a.env.map((e,j)=>e.map((v,i)=>v+(b.env[j][i]-v)*u)),e:a.e+(b.e-a.e)*u,crest:a.crest+(b.crest-a.crest)*u,dyn:a.dyn+(b.dyn-a.dyn)*u};for(const k of FEATS)o[k]=a[k].map((v,i)=>v+(b[k][i]-v)*u);return o;}
export function interpSegs(A,g,t){
 const key=(gg,tt)=>A.grid[gg+'|'+tt],[gi,gu]=seat(A.gains,g),L=s=>s.length;
 const lerpArr=(x,y,u)=>x.map((s,k)=>lerpSeg(s,y[k],u));
 if(A.tones.length===1)return lerpArr(key(A.gains[gi],A.tones[0]),key(A.gains[gi+1],A.tones[0]),gu);
 const [ti,tu]=seat(A.tones,t);
 return lerpArr(lerpArr(key(A.gains[gi],A.tones[ti]),key(A.gains[gi+1],A.tones[ti]),gu),lerpArr(key(A.gains[gi],A.tones[ti+1]),key(A.gains[gi+1],A.tones[ti+1]),gu),tu);
}
// Mejor gabinete + EQ para una huella base ya fijada.
export function scanBase(ref,A,base,t,edition,W,sigma=null){
 const w=weightsFor(edition,sigma,W),eqBase={...EDITION_EQ[edition],...EQ_FREQ,mid_q:.8};let best=null;
 for(const cab of cabOptions(edition,A.a)){
  const lc=linearCurve(A,cab,t),rv=specVec(ref,W),bv=specVec(base,W),resid=rv.map((v,i)=>v-bv[i]-lc[i]);
  const [low,mid,high]=fitEq(resid,w,W.lambda);
  const eq={...eqBase,low_db:low,mid_db:mid,high_db:high},ec=eqCurve(eq),curve=lc.map((v,i)=>v+ec[i]),cand=withCurve(base,curve);
  const d=featureDistance(ref,cand,w,W)+W.eqCost*(Math.abs(low)+Math.abs(mid)+Math.abs(high))+(W.tonePrior??0)*Math.abs(t-.5);
  if(!best||d<best.d)best={cab,eq,d,curve,cand,spec:specDistance(rv,specVec(cand,W),w)};
 }
 return best;
}
export function topSegments(mix,count=3){return mix.map((w,k)=>[w,k]).sort((a,b)=>b[0]-a[0]).slice(0,count).map(v=>v[1]).sort((a,b)=>a-b);}
export function compactSegs(y,count){return segmentFeatures(y,count);}

// ---------- efectos: de la medida a parámetros de la pedalera ----------
export const FX_CAL={delayOn:.095,delayMinTau:.12,delayWin:.05,stereoOn:-22,modScore:17,revWithMod:-4};
// ---------- plantillas de efectos (renderizadas con el motor real, contenido del catálogo) ----------
// Tipos de reverb del motor: [reverb_type, reverb_fdn_enabled]. Classic, Room, Hall, Plate (Schroeder),
// Room/Hall/Plate con la FDN de Benzai, Hall 480, Spring y Bloom.
export const REVERB_VARIANTS=[[0,0],[1,0],[2,0],[3,0],[1,1],[2,1],[3,1],[4,0],[5,0],[6,0]];
export const REVERB_NAMES=['Classic','Room','Hall','Plate','Hall 480','Spring','Bloom'];
export const REVERB_DECAYS=[.15,.3,.45],TPL_MIX=.35,TPL_SEGS=[0,1,2,3];
export function fxTemplatePlan(edition){
 const a=AMPS[edition][0],jobs=[];
 for(const [t,f] of REVERB_VARIANTS)for(const decay of REVERB_DECAYS)
  jobs.push({kind:'reverb',t,f,decay,params:{...ampParams(a,3,.5,null),reverb_enabled:true,reverb_type:t,reverb_fdn_enabled:!!f,reverb_mix:TPL_MIX,reverb_decay:decay,reverb_damping:.35,reverb_predelay_ms:15}});
 return jobs;
}
const r2=v=>Math.round(v*100)/100,r1=v=>Math.round(v*10)/10;
export function fxTemplateFeatures(job,[L,R]){
 const s=spaceFeatures(L,R);if(!s)return null;
 return {kind:job.kind,t:job.t,f:job.f,decay:job.decay,q:s.q.map(r2),env:s.env.map(e=>e.slice(0,TPL_ENV).map(r1))};
}
// Comparación de la firma de la referencia con las plantillas.
export const TPL_ENV=100,REV_CAL={a0:3,a1:100,shift:[-20,30],lq:.3,decay:.3};
const QIDX=BANDS.map((f,i)=>i).filter(i=>BANDS[i]>=160&&BANDS[i]<=8000);
function corr(a,b){const n=a.length;let ma=0,mb=0;for(let i=0;i<n;i++){ma+=a[i];mb+=b[i];}ma/=n;mb/=n;let s=0,sa=0,sb=0;for(let i=0;i<n;i++){s+=(a[i]-ma)*(b[i]-mb);sa+=(a[i]-ma)**2;sb+=(b[i]-mb)**2;}return s/Math.sqrt(sa*sb+1e-12);}
export const colorDb=q=>q.map(v=>10*Math.log10(1+v/2));
function qShape(a,b){const ca=colorDb(a),cb=colorDb(b),d=QIDX.map(i=>ca[i]-cb[i]),m=d.reduce((x,y)=>x+y,0)/d.length;return d.reduce((x,y)=>x+Math.abs(y-m),0)/d.length;}
function envSim(r,t,c){let tot=0;for(let b=0;b<3;b++){let best=-2;const tv=t.env[b].slice(c.a0,c.a1);
  for(let s=c.shift[0];s<=c.shift[1];s++){if(c.a0+s<0||c.a1+s>r.env[b].length)continue;best=Math.max(best,corr(r.env[b].slice(c.a0+s,c.a1+s),tv));}tot+=best;}return tot/3;}
// Elige tipo y decaimiento por la firma; la mezcla sale de comparar el nivel de q con la plantilla.
export function matchReverb(space,templates,c=REV_CAL){
 const T=(templates||[]).filter(t=>t.kind==='reverb');if(!space||!T.length)return null;
 const sc=T.map(t=>({t,s:envSim(space,t,c)-c.lq*qShape(space.q,t.q)})).sort((a,b)=>b.s-a.s);
 const best0=sc[0].t,second=sc.find(x=>x.t.t!==best0.t||x.t.f!==best0.f);
 // Decaimiento: la cola dura más que los 8 s de la toma y la estimación por la respuesta no fue
 // fiable en desarrollo (error 0,135 frente a 0,073 con un valor fijo), así que se usa el valor medio.
 const same=T.filter(t=>t.t===best0.t&&t.f===best0.f);const decay=c.decay??best0.decay;
 const best=same.reduce((p,t)=>Math.abs(t.decay-decay)<Math.abs(p.decay-decay)?t:p,best0);
 const lvl=q=>{const v=QIDX.filter(i=>BANDS[i]>=250&&BANDS[i]<=4000).map(i=>10*Math.log10(Math.max(1e-3,q[i])));return v.reduce((a,b)=>a+b,0)/v.length;};
 const k=(TPL_MIX/(1-TPL_MIX))*10**((lvl(space.q)-lvl(best.q))/20),mix=k/(1+k);
 return {type:best.t,fdn:!!best.f,decay:+decay.toFixed(2),mix,score:sc[0].s,margin:sc[0].s-(second?.s??-1)};
}
// Medidas → parámetros de la pedalera. Delay: autocorrelación (mono). Reverb y modulación:
// decorrelación estéreo y oscilación periódica de la diferencia entre canales. En mono,
// la reverb y la modulación no se proponen (se avisa), para no inventar efectos.
export const DELAY_NAMES=['Digital','Tape','Radio','Space Echo','BBD','Reverse'];
export function estimateEffects(fx,cal=FX_CAL,{templates=null,W={},signature=null}={}){
 const out={delay:null,reverb:null,mod:null,notes:[]};
 const d=fx.delay,w=fx.delayW;
 if(d.score>cal.delayOn&&d.tau>=cal.delayMinTau){
  out.delay={delay_enabled:true,delay_sync:false,delay_ping_pong:false,delay_ms:Math.round(d.tau*1000),delay_feedback:+Math.max(0,Math.min(.7,.05+1.05*d.ratio)).toFixed(2),delay_mix:+Math.max(.1,Math.min(.5,.12+.7*d.score)).toFixed(2),delay_color:0,delay_hp_hz:80,delay_lp_hz:8000};
 }else if(W.delayWin!==false&&w&&w.score>=cal.delayWin&&w.tau>=cal.delayMinTau){
  // Eco con deriva (cinta, Space Echo, BBD): la autocorrelación fina no lo ve; la de ventanas sí.
  out.delay={delay_enabled:true,delay_sync:false,delay_ping_pong:false,delay_ms:Math.round(w.tau*1000),delay_feedback:+Math.max(0,Math.min(.6,.05+.8*w.ratio)).toFixed(2),delay_mix:.3,delay_color:1,delay_hp_hz:80,delay_lp_hz:8000};
 }
 if(out.delay&&W.delayColor!==false&&signature){
  const sig=signature(out.delay.delay_ms/1000),col=delayColor(sig);out.delay.delay_color=col;out.delaySignature=sig;
  if(col===3)Object.assign(out.delay,{delay_feedback:Math.min(out.delay.delay_feedback,.3),delay_mod:.35,delay_drive:1.5});
  if(col===1)Object.assign(out.delay,{delay_drive:1.5});
 }
 const s=fx.stereo;
 if(!s){out.notes.push('mono');return out;}
 if(s.incoh>cal.stereoOn){
  const score=s.modProm+20*s.agree,mod=s.modHz>=.5&&score>=cal.modScore;
  if(mod){
   let type=0;
   if(s.lowShare<.62&&s.swing>3.5)type=2;
   else if(s.swing<1.5)type=3;
   else if(s.lowShare>.93&&s.swing>3.3)type=1;
   else if(s.agree>=.75&&s.swing<3)type=3;
   out.mod={mod_enabled:true,mod_type:type,mod_rate_hz:+Math.min(5,s.modHz).toFixed(2),mod_depth_ms:type===3?9:type===1?6:6,mod_mix:W.modMix??(type===3?.45:.4),mod_feedback:type===1?.4:.2};
  }
  if(!mod||s.incoh>cal.revWithMod){
   out.reverb={reverb_enabled:true,reverb_type:0,reverb_fdn_enabled:false,reverb_decay:.3,reverb_mix:+Math.max(.15,Math.min(.5,.45+.03*s.incoh)).toFixed(2),reverb_damping:.35,reverb_predelay_ms:15};
   // Tipo, decaimiento y mezcla por la firma medida (plantillas del motor).
   const m=W.revType!==false?matchReverb(fx.space,templates):null;
   if(m){Object.assign(out.reverb,{reverb_type:m.type,reverb_fdn_enabled:m.fdn,reverb_decay:m.decay});
    if(W.revMix!=='incoh')out.reverb.reverb_mix=+Math.max(.1,Math.min(.5,m.mix)).toFixed(2);
    out.reverbMatch=m;}
  }
 }
 return out;
}

// Dispersión por banda debida al contenido (DI seco, tramos de 2 s de los primeros 30 s).
export function contentSigma(di){
 const L=[],E=[];
 for(let s=0;s+2<=30&&(s+2)*48000<=di.length;s+=1){const f=describe(di.subarray(s*48000,(s+2)*48000));if(f){L.push(f.ltas);E.push(f.env[1]);}}
 const sd=V=>BANDS.map((_,i)=>{const v=V.map(r=>r[i]),m=v.reduce((a,b)=>a+b,0)/v.length;return +Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/Math.max(1,v.length-1)).toFixed(2);});
 return {ltas:sd(L),env:sd(E)};
}
