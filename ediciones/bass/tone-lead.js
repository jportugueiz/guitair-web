// Modo «canción / mezcla» del buscador de sonido: análisis de la guitarra principal dentro de una
// mezcla. JS puro (Worker del navegador y Node), sin modelos entrenados:
//  1. separación armónico/percusiva por medianas (HPSS) en la banda 160 Hz–8 kHz;
//  2. seguimiento de la voz predominante (f0 por suma de armónicos + Viterbi);
//  3. para cada trama, potencia de cada armónico de esa voz menos el suelo entre armónicos
//     (lo que no es la guitarra solista: bajo, teclados, platos, colas);
//  4. peso de cada trama según cuánto domina la voz solista.
// Sale la guitarra aislada (parte armónica en 160 Hz–8 kHz, y solista por peine), la fiabilidad por
// banda (cuánto sobresalen sus armónicos del resto de la mezcla), rasgos de saturación que no dependen
// del balance espectral (sustain y caída por nota, impares/pares, densidad de armónicos) y las señales
// enmascaradas para medir ecos y reverb solo en la guitarra.
import {fft,quantile,SR,BANDS} from './tone-analysis.js?v=tone-5';

export const MIX_LO=160,MIX_HI=8000;
const N=4096,HOP=1024,NB=N/2,BIN=SR/N,FR=SR/HOP;
const hannN=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
const db=v=>10*Math.log10(Math.max(v,1e-20));
const hz=m=>440*2**((m-69)/12);

function stft(x){
 const T=Math.max(0,Math.floor((x.length-N)/HOP)+1),re=new Float64Array(N),im=new Float64Array(N),R=[],I=[];
 for(let t=0;t<T;t++){const at=t*HOP;for(let i=0;i<N;i++){re[i]=x[at+i]*hannN[i];im[i]=0;}fft(re,im);
  R.push(Float32Array.from(re.subarray(0,NB+1)));I.push(Float32Array.from(im.subarray(0,NB+1)));}
 return {R,I,T};
}
// Síntesis por solapamiento-suma (ventana de síntesis Hann, normalizada).
export function istft(R,I,mask,len){
 const y=new Float64Array(len),wsum=new Float64Array(len),re=new Float64Array(N),im=new Float64Array(N);
 for(let t=0;t<R.length;t++){const m=mask[t];
  for(let k=0;k<=NB;k++){const g=m[k];re[k]=R[t][k]*g;im[k]=I[t][k]*g;if(k>0&&k<NB){re[N-k]=re[k];im[N-k]=-im[k];}}
  fft(re,im,true);const at=t*HOP;
  for(let i=0;i<N&&at+i<len;i++){y[at+i]+=re[i]*hannN[i];wsum[at+i]+=hannN[i]*hannN[i];}}
 const out=new Float32Array(len);for(let i=0;i<len;i++)out[i]=wsum[i]>1e-3?y[i]/wsum[i]:0;return out;
}
// Mediana móvil (ventana impar) con ventana ordenada deslizante.
function medfilt(v,w){
 const n=v.length,h=w>>1,out=new Float32Array(n),win=new Float64Array(w+1);let cnt=0;
 const find=x=>{let a=0,b=cnt;while(a<b){const m=(a+b)>>1;if(win[m]<x)a=m+1;else b=m;}return a;};
 const ins=x=>{const i=find(x);win.copyWithin(i+1,i,cnt);win[i]=x;cnt++;};
 const del=x=>{const i=find(x);win.copyWithin(i,i+1,cnt);cnt--;};
 for(let k=0;k<=Math.min(n-1,h);k++)ins(v[k]);
 for(let i=0;i<n;i++){out[i]=win[cnt>>1];const add=i+h+1,rem=i-h;if(add<n)ins(v[add]);if(rem>=0)del(v[rem]);}
 return out;
}

export const LEAD_CAL={medT:17,medF:17,nh:10,decay:.85,sub:.6,jump:.04,domLo:.25,domHi:.55,floorQ:.5,maxH:40,tol:.012,snr:4,cont:1};
const F0_LO=52,F0_HI=96,F0_STEP=.25;
const CANDS=Array.from({length:Math.round((F0_HI-F0_LO)/F0_STEP)+1},(_,i)=>F0_LO+i*F0_STEP);
const BIDX=BANDS.map((f,i)=>i).filter(i=>BANDS[i]>=MIX_LO&&BANDS[i]<=MIX_HI);

// Análisis completo. x: mono 48 kHz. Opcional L/R para devolver la guitarra aislada por canal.
export function leadAnalysis(x,{L=null,R=null,cal=LEAD_CAL,signals=false}={}){
 const S=stft(x),T=S.T;if(T<24)return null;
 const kLo=Math.round(MIX_LO/BIN),kHi=Math.min(NB,Math.round(MIX_HI/BIN)),kTop=Math.min(NB,Math.round(9000/BIN));
 const P=S.R.map((r,t)=>{const p=new Float32Array(NB+1),ii=S.I[t];for(let k=0;k<=NB;k++)p[k]=r[k]*r[k]+ii[k]*ii[k];return p;});
 // HPSS: mediana en el tiempo (≈ 0,36 s) y en frecuencia (≈ 200 Hz) de la magnitud.
 const H=P.map(()=>new Float32Array(NB+1)),Pc=P.map(()=>new Float32Array(NB+1)),col=new Float32Array(T);
 for(let k=1;k<kTop;k++){for(let t=0;t<T;t++)col[t]=Math.sqrt(P[t][k]);const m=medfilt(col,cal.medT);for(let t=0;t<T;t++)H[t][k]=m[t];}
 for(let t=0;t<T;t++){const mg=Float32Array.from(P[t].subarray(0,kTop),Math.sqrt),m=medfilt(mg,cal.medF);for(let k=0;k<kTop;k++)Pc[t][k]=m[k];}
 const hmask=P.map((_,t)=>{const o=new Float32Array(NB+1);for(let k=kLo;k<kHi;k++){const h=H[t][k]**2,p=Pc[t][k]**2;o[k]=h/(h+p+1e-20);}return o;});
 const HP=P.map((p,t)=>Float32Array.from(p,(v,k)=>v*hmask[t][k]));
 // Indicadores de mezcla: parte percusiva y energía por debajo de 160 Hz frente a la banda de la guitarra.
 let low=0,mid=0,perc=0,harm=0;
 for(let t=0;t<T;t++){for(let k=2;k<kLo;k++)low+=P[t][k];for(let k=kLo;k<kHi;k++){mid+=P[t][k];perc+=Pc[t][k]**2;harm+=H[t][k]**2;}}
 const stats={low:db(low/mid),perc:db(perc/(perc+harm))};
 // Saliencia de f0 por suma de armónicos (magnitud comprimida) y castigo de la suboctava.
 const A=HP.map(p=>Float32Array.from(p,v=>Math.pow(v,.25))),C=CANDS.length,sal=[];
 for(let t=0;t<T;t++){const a=A[t],row=new Float32Array(C);
  for(let c=0;c<C;c++){const f=hz(CANDS[c]);let s=0;
   for(let h=1;h<=cal.nh;h++){const kb=f*h/BIN;if(kb>=kHi-1)break;const k0=Math.floor(kb);let m=Math.max(a[k0],a[k0+1]);if(f*h<MIX_LO)m=0;s+=m*cal.decay**(h-1);}
   let sub=0;for(let h=1;h<=4;h++){const kb=f*(h-.5)/BIN;if(kb<kLo||kb>=kHi-1)continue;const k0=Math.floor(kb);sub+=Math.max(a[k0],a[k0+1])*cal.decay**(h-1);}
   row[c]=s-cal.sub*sub;}
  sal.push(row);}
 // Viterbi con coste por salto (distancia en semitonos): sigue la melodía sin saltos de octava.
 const cost=new Float64Array(C),back=[],pen=cal.jump*F0_STEP;
 for(let t=0;t<T;t++){const row=sal[t];let mx=1e-9;for(let c=0;c<C;c++)mx=Math.max(mx,row[c]);
  const f=Float64Array.from(cost),arg=Int16Array.from({length:C},(_,i)=>i);
  for(let c=1;c<C;c++)if(f[c-1]+pen<f[c]){f[c]=f[c-1]+pen;arg[c]=arg[c-1];}
  for(let c=C-2;c>=0;c--)if(f[c+1]+pen<f[c]){f[c]=f[c+1]+pen;arg[c]=arg[c+1];}
  const bk=new Int16Array(C);for(let c=0;c<C;c++){cost[c]=f[c]+(1-row[c]/mx);bk[c]=arg[c];}back.push(bk);}
 let c=0;for(let i=1;i<C;i++)if(cost[i]<cost[c])c=i;
 const path=new Int16Array(T);for(let t=T-1;t>=0;t--){path[t]=c;c=back[t][c];}
 // Armónicos de la voz predominante: pico local menos suelo entre armónicos.
 const f0=new Float32Array(T),dom=new Float32Array(T),lev=new Float32Array(T),harmP=[],comb=[],floorP=[];
 for(let t=0;t<T;t++){let f=hz(CANDS[path[t]]);const hp=HP[t],m=new Float32Array(NB+1),hs=[],fs=[];let ein=0,etot=0;
  // f0 fina: interpolación parabólica de los picos de los 4 primeros armónicos (ponderada por nivel)
  {let sw=0,sf=0;for(let h=1;h<=4;h++){const kc=f*h/BIN;if(f*h<MIX_LO||kc>=kHi-2)continue;const d=Math.max(1.5,kc*.03);let kp=-1,pv=-1;
    for(let k=Math.max(kLo+1,Math.floor(kc-d));k<=Math.min(kHi-2,Math.ceil(kc+d));k++)if(hp[k]>pv){pv=hp[k];kp=k;}
    if(kp<0||pv<=0)continue;const a=Math.log(hp[kp-1]+1e-30),b=Math.log(pv),c2=Math.log(hp[kp+1]+1e-30),den=a-2*b+c2,dk=den<0?.5*(a-c2)/den:0;
    sf+=pv*(kp+Math.max(-.5,Math.min(.5,dk)))*BIN/h;sw+=pv;}
   if(sw>0){const fr=sf/sw;if(Math.abs(12*Math.log2(fr/f))<.5)f=fr;}}
  f0[t]=f;
  for(let k=kLo;k<kHi;k++)etot+=hp[k];
  const sp=f/BIN;
  for(let h=1;h<=cal.maxH;h++){const kc=f*h/BIN;if(f*h>=MIX_HI)break;if(f*h<MIX_LO){hs.push(0);fs.push(0);continue;}
   const d=Math.max(1.5,kc*cal.tol);let kp=Math.round(kc),pv=-1;for(let k=Math.max(kLo,Math.floor(kc-d));k<=Math.min(kHi-1,Math.ceil(kc+d));k++)if(hp[k]>pv){pv=hp[k];kp=k;}
   let pk=0;for(let k=kp-2;k<=kp+2;k++)if(k>=0&&k<=NB)pk+=hp[k];
   // suelo: cuantil de los bines entre este armónico y los vecinos (sin el lóbulo principal)
   const fl=[];const a0=Math.max(kLo,Math.round(kc-sp/2)),a1=Math.min(kHi-1,Math.round(kc+sp/2));
   for(let k=a0;k<=a1;k++)if(Math.abs(k-kp)>3)fl.push(hp[k]);
   const floor=fl.length>=2?quantile(fl,cal.floorQ):0,v=pv>=cal.snr*floor?Math.max(0,pk-5*floor):0;
   hs.push(v);fs.push(5*floor);ein+=v;
   const w=Math.max(2,d);for(let k=Math.max(kLo,Math.floor(kp-w));k<=Math.min(kHi-1,Math.ceil(kp+w));k++){const g=pk>0?v/pk:0;if(g>m[k])m[k]=g;}}
  harmP.push(hs);floorP.push(fs);comb.push(m);dom[t]=etot>0?ein/etot:0;lev[t]=db(ein);}
 // Continuidad: un armónico cuenta si también aparece en la trama anterior o en la siguiente con la
 // misma f0 (±0,5 semitonos). El ruido (platos, charles) da picos sueltos que no se repiten.
 if(cal.cont){const keep=harmP.map(h=>h.slice());
  for(let t=0;t<T;t++){const hs=harmP[t];let ein=0;
   for(let j=0;j<hs.length;j++){if(!hs[j])continue;
    const ok=[t-1,t+1].some(u=>u>=0&&u<T&&Math.abs(12*Math.log2(f0[u]/f0[t]))<.5&&harmP[u][j]>0);
    if(!ok){keep[t][j]=0;const kc=f0[t]*(j+1)/BIN,w=Math.max(2,kc*cal.tol);for(let k=Math.max(0,Math.floor(kc-w-2));k<=Math.min(NB,Math.ceil(kc+w+2));k++)comb[t][k]=0;}
    ein+=keep[t][j];}
   dom[t]=dom[t]>0?dom[t]*ein/Math.max(1e-20,hs.reduce((a,b)=>a+b,0)):0;lev[t]=db(ein);}
  for(let t=0;t<T;t++)harmP[t]=keep[t];}
 const top=quantile(Array.from(lev),.95);
 const wt=Float32Array.from(dom,(d,t)=>lev[t]>top-35?Math.max(0,Math.min(1,(d-cal.domLo)/(cal.domHi-cal.domLo))):0);
 const share=wt.reduce((a,b)=>a+b,0)/T;
 // Huella espectral de la guitarra: (a) potencia media de los armónicos por tercio («ltas»);
 // (b) envolvente por los armónicos en dB, relativa a cada trama («env»).
 const nb=BANDS.length,acc=new Float64Array(nb),nse=new Float64Array(nb),envS=new Float64Array(nb),envW=new Float64Array(nb);let wsum=0;
 const edges=BANDS.map(fc=>[fc*2**(-1/6),fc*2**(1/6)]);
 for(let t=0;t<T;t++){const w=wt[t];if(!w)continue;wsum+=w;const f=f0[t],hs=harmP[t];
  let tot=0;for(const v of hs)tot+=v;if(tot<=0)continue;
  const pts=[];hs.forEach((v,j)=>{const fh=f*(j+1);if(fh<MIX_LO)return;for(let b=0;b<nb;b++)if(fh>=edges[b][0]&&fh<edges[b][1]){acc[b]+=w*v/tot;nse[b]+=w*floorP[t][j]/tot;break;}pts.push([Math.log2(fh),db(v/tot+1e-9)]);});
  // envolvente: interpolación lineal (log f) entre armónicos con nivel; solo por encima de f0
  for(let b=0;b<nb;b++){const lf=Math.log2(BANDS[b]);if(BANDS[b]<f*.95||BANDS[b]<MIX_LO||BANDS[b]>MIX_HI)continue;
   let j=0;while(j<pts.length-1&&pts[j+1][0]<lf)j++;if(!pts.length)continue;
   let v;if(lf<=pts[0][0])v=pts[0][1];else if(j>=pts.length-1)v=pts[pts.length-1][1];else{const u=(lf-pts[j][0])/(pts[j+1][0]-pts[j][0]);v=pts[j][1]+(pts[j+1][1]-pts[j][1])*u;}
   envS[b]+=w*Math.max(-60,v);envW[b]+=w;}}
 if(wsum<3)return {stats,share,ok:false,T};
 const bw=BANDS.map(fc=>fc*(2**(1/6)-2**(-1/6)));
 const ltas=Array.from(acc,(v,b)=>db(v/wsum/bw[b]+1e-12)),env=Array.from(envS,(v,b)=>envW[b]>0?v/envW[b]:NaN);
 const cover=Array.from(envW,v=>v/wsum),rel=Array.from(acc,(v,b)=>db(v/(nse[b]+1e-30)));
 const norm=v=>{const ids=BIDX.filter(i=>BANDS[i]>=250&&BANDS[i]<=4000&&Number.isFinite(v[i]));const m=ids.reduce((s,i)=>s+v[i],0)/Math.max(1,ids.length);return v.map(x=>Number.isFinite(x)?x-m:0);};
 const sat=saturation({f0,wt,lev,harmP,T,x,comb,S,cal});
 const out={ok:true,ltas:norm(ltas),env:norm(env),cover,rel,share,stats,sat,f0,wt,T,midi:quantile(Array.from(f0).filter((v,t)=>wt[t]>.5).map(v=>12*Math.log2(v/440)+69),.5)};
 if(signals||L){
  const mask=comb.map((m,t)=>{const g=.1+.9*wt[t];return Float32Array.from(m,v=>v*g);});
  out.mask=mask;
  if(signals){out.lead=istft(S.R,S.I,mask,x.length);out.harm=istft(S.R,S.I,hmask,x.length);}
  if(L&&R){const a=stft(L),b=stft(R);out.leadL=istft(a.R,a.I,mask,L.length);out.leadR=istft(b.R,b.I,mask,R.length);}
 }
 return out;
}

// ---------- saturación (independiente del balance espectral) ----------
// Por nota (tramos con la misma f0 y la voz dominando):
//  sustain: pendiente del nivel de los armónicos tras el ataque (dB/s; cerca de 0 = comprimido);
//  drop: caída del pico del ataque a 150 ms después (dB).
// Por trama: odd (impares 3,5,7,9 frente a pares 2,4,6,8, dB) y dens (proporción de los 16 primeros
// armónicos a menos de 30 dB del más fuerte).
// La cresta (ventanas de 20 ms) se mide con describe() sobre la guitarra aislada (parte armónica).
export const SAT_KEYS=['sustain','drop','odd','dens'];
function saturation({f0,wt,lev,harmP,T}){
 const notes=[];let s=-1;const minLen=Math.round(.2*FR);
 for(let t=0;t<=T;t++){const v=t<T&&wt[t]>.3;
  if(s>=0&&(!v||Math.abs(12*Math.log2(f0[t]/f0[s]))>=.7)){if(t-s>=minLen)notes.push([s,t]);s=-1;}
  if(s<0&&v)s=t;}
 const slopes=[],drops=[];
 for(const [a,b] of notes){let pk=a;for(let t=a;t<Math.min(b,a+Math.round(.1*FR));t++)if(lev[t]>lev[pk])pk=t;
  const t0=pk+Math.round(.05*FR),t1=Math.min(b-1,pk+Math.round(1.2*FR));
  if(t1-t0>=Math.round(.12*FR)){let sx=0,sy=0,sxy=0,sxx=0,n=0;for(let t=t0;t<=t1;t++){const u=(t-t0)/FR;sx+=u;sy+=lev[t];sxy+=u*lev[t];sxx+=u*u;n++;}slopes.push((n*sxy-sx*sy)/(n*sxx-sx*sx));}
  const t150=pk+Math.round(.15*FR);if(t150<b)drops.push(lev[pk]-lev[t150]);}
 const odd=[],dens=[];
 for(let t=0;t<T;t++){if(wt[t]<.5)continue;const hs=harmP[t].slice(0,16);if(hs.length<6)continue;
  const mx=Math.max(...hs);if(mx<=0)continue;dens.push(hs.filter(v=>v>mx*1e-3).length/hs.length);
  let o=0,e=0;for(let h=2;h<=Math.min(9,hs.length);h++)(h%2?(o+=hs[h-1]):(e+=hs[h-1]));if(o>0&&e>0)odd.push(db(o/e));}
 const med=(v,d)=>v.length?quantile(v,.5):d;
 return {sustain:med(slopes,-15),drop:med(drops,4),odd:med(odd,0),dens:med(dens,.5),notes:notes.length};
}
// ---------- ecos de la guitarra aislada ----------
// GCC por ventanas entre la guitarra solista (máscara de peine) y la banda armónica completa (HPSS):
// el eco de una nota sigue sonando en la banda armónica aunque la guitarra ya toque otra nota (y el
// peine lo haya quitado de la solista); el bajo, la batería y los teclados no están correlados con la
// guitarra. La consistencia entre ventanas separa un eco de una frase que se repite.
// Combina dos perfiles: autocorrelación por ventanas de la banda armónica (sin batería) y correlación
// guitarra solista → banda armónica. Cada uno se normaliza por su mediana y su dispersión en los
// retardos ≥ 0,12 s; un eco real sobresale en los dos.
export function leadDelay(lead,harm,{windowedGcc,dec2,cal={minTau:.12}}={}){
 const a=dec2(lead),b=dec2(harm),A=windowedGcc(b,b),B=windowedGcc(a,b,{lo:200,hi:4000});if(!A.per.length||!B.per.length)return {score:0};
 const sr=A.sr,min=Math.round(cal.minTau*sr),n=Math.min(A.r.length,B.r.length);
 const z=r=>{const v=[];for(let i=min;i<n;i+=3)v.push(r[i]);const m=quantile(v,.5),s=(quantile(v,.9)-quantile(v,.1))/2.56||1e-9;return Float64Array.from(r,x=>(x-m)/s);};
 const za=z(A.r),zb=z(B.r),c=new Float64Array(n);for(let i=0;i<n;i++)c[i]=za[i]+zb[i];
 let bi=-1;for(let i=min;i<n-1;i++)if(c[i]>=c[i-1]&&c[i]>=c[i+1]&&(bi<0||c[i]>c[bi]))bi=i;if(bi<0)return {score:0};
 const cons=r=>{const per=r.per,th=per.map(row=>{const v=[];for(let i=min;i<row.length;i+=7)v.push(row[i]);return quantile(v,.97);});return per.filter((row,w)=>row[bi]>th[w]).length/per.length;};
 const at=(r,m)=>{const j0=Math.round(m*bi);if(j0+10>=n)return 0;let v=-1e9;for(let k=j0-8;k<=j0+8;k++)v=Math.max(v,r[k]);return v;};
 return {tau:bi/sr,za:za[bi],zb:zb[bi],z:c[bi],consA:cons(A),consB:cons(B),z2:at(c,2),score:c[bi]};
}
