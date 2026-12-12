// Medidas de efectos de tiempo sobre una toma mono a 48 kHz.
import {fft,quantile,SR} from './tone-analysis.js?v=tone-3';
const pow2=n=>2**Math.ceil(Math.log2(n));

// Diezmado ×2 con un FIR de media banda simple (suficiente para medidas de tiempo).
function half(x){const h=[-.0106,0,.0528,0,-.1477,0,.6055,1,.6055,0,-.1477,0,.0528,0,-.0106],s=h.reduce((a,b)=>a+b,0),n=Math.floor(x.length/2),y=new Float32Array(n);
 for(let i=0;i<n;i++){let v=0;for(let k=0;k<h.length;k++){const j=2*i+k-7;if(j>=0&&j<x.length)v+=h[k]*x[j];}y[i]=v/s;}return y;}

// ---------- delay: autocorrelación con blanqueo parcial (GCC-PHAT β) ----------
export function delayProfile(x,maxSeconds=1.6){
 const y=half(x.length>48000*16?x.subarray(0,48000*16):x),sr=SR/2,n=pow2(2*y.length);
 const re=new Float64Array(n),im=new Float64Array(n);re.set(y);fft(re,im);
 // Blanqueo con suavizado de la magnitud para no romper la estructura armónica fina.
 const mag=new Float64Array(n/2+1);for(let k=0;k<=n/2;k++)mag[k]=re[k]*re[k]+im[k]*im[k];
 const sm=new Float64Array(n/2+1),R=Math.max(2,Math.round(n/sr*60));let acc=0;
 for(let k=0;k<=n/2+R;k++){if(k<=n/2)acc+=mag[k];if(k-2*R-1>=0)acc-=mag[k-2*R-1];const c=k-R;if(c>=0&&c<=n/2)sm[c]=acc/(2*R+1);}
 for(let k=0;k<n;k++){const kk=k<=n/2?k:n-k,f=kk*sr/n,band=f>150&&f<9000?1:0;
  const p=re[k]*re[k]+im[k]*im[k];re[k]=band*p/Math.pow(sm[kk]+1e-20,.9);im[k]=0;}
 fft(re,im,true);
 const lag0=re[0]||1,max=Math.min(n/2,Math.round(maxSeconds*sr)),r=new Float32Array(max);
 for(let i=0;i<max;i++)r[i]=re[i]/lag0;
 return {r,sr};
}
export function analyzeDelay(x){
 const {r,sr}=delayProfile(x),min=Math.round(.06*sr);
 // Prominencia: valor sobre el fondo local (mediana de |r| en ±25 ms).
 const W=Math.round(.025*sr);let best={p:0};
 const prom=i=>{const loc=[];for(let k=i-W;k<=i+W;k+=3)if(Math.abs(k-i)>4)loc.push(Math.abs(r[k]));const bg=quantile(loc,.9);return {p:r[i]-bg,bg};};
 for(let i=min;i<r.length-W;i++){if(r[i]<r[i-1]||r[i]<r[i+1])continue;const q=prom(i);if(q.p>best.p)best={p:q.p,i,v:r[i],bg:q.bg};}
 if(!best.i)return {score:0};
 const tau=best.i/sr;
 // Repeticiones en 2τ y 3τ para la realimentación.
 const at=m=>{const c=Math.round(m*best.i);let v=-1,j=c;for(let k=c-6;k<=c+6;k++)if(k>0&&k<r.length&&r[k]>v){v=r[k];j=k;}return j<r.length-W?Math.max(0,prom(j).p):0;};
 const p2=at(2),p3=at(3);
 return {score:best.p,peak:best.v,tau,p2,p3,ratio:best.p>0?p2/best.p:0};
}

// ---------- envolvente en dB (tramas de 5 ms) ----------
function envelope(x,hop=240){
 const n=Math.floor(x.length/hop),e=new Float32Array(n);
 for(let i=0;i<n;i++){let s=0;for(let k=i*hop;k<(i+1)*hop;k++)s+=x[k]*x[k];e[i]=10*Math.log10(s/hop+1e-14);}
 return e;
}
// ---------- reverb: caídas tras cortes y suelo entre notas ----------
export function analyzeReverb(x){
 const e=envelope(x),top=quantile(e,.95),fr=SR/240;
 // Pendientes en ventanas de 80 ms (16 tramas) con nivel inicial alto.
 const L=16,slopes=[];
 for(let i=0;i+L<e.length;i+=2){if(e[i]<top-30)continue;let sx=0,sy=0,sxy=0,sxx=0;for(let k=0;k<L;k++){sx+=k;sy+=e[i+k];sxy+=k*e[i+k];sxx+=k*k;}slopes.push((L*sxy-sx*sy)/(L*sxx-sx*sx)*fr);}
 const fast=slopes.length?quantile(slopes,.02):0;
 // Colas: tras una caída de ≥12 dB en 60 ms, mide el descenso adicional 100–400 ms después.
 const tails=[];
 for(let i=20;i+90<e.length;i++){
  if(e[i-12]<top-12)continue;
  if(e[i-12]-e[i]<12)continue;
  let peak=-1e9;for(let k=i-20;k<i-6;k++)peak=Math.max(peak,e[k]);
  const a=e[i+20],b=e[i+80];
  let rise=false;for(let k=i;k<i+80;k++)if(e[k+1]-e[k]>6){rise=true;break;}
  if(rise)continue;
  tails.push({rel:a-peak,slope:(b-a)/(60/fr)});i+=40;
 }
 const rel=tails.length?quantile(tails.map(t=>t.rel),.5):-60,ts=tails.length?quantile(tails.map(t=>t.slope),.5):-200;
 return {fast,tails:tails.length,tailRel:rel,tailSlope:ts,floor:quantile(e,.1)-top};
}

// ---------- modulación: espectro de modulación por bandas ----------
export function analyzeModulation(x){
 const N=2048,hop=480,fr=SR/hop,w=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
 const edges=[];for(let f=200;f<8000;f*=2**(1/4))edges.push([Math.round(f*N/SR),Math.round(f*2**(1/4)*N/SR)]);
 const T=Math.floor((x.length-N)/hop);if(T<fr*3)return {score:0,trem:0};
 const B=edges.length,band=Array.from({length:B},()=>new Float32Array(T)),broad=new Float32Array(T);
 const re=new Float64Array(N),im=new Float64Array(N);
 for(let t=0;t<T;t++){for(let i=0;i<N;i++){re[i]=x[t*hop+i]*w[i];im[i]=0;}fft(re,im);let tot=0;
  for(let b=0;b<B;b++){let s=0;for(let k=edges[b][0];k<edges[b][1];k++)s+=re[k]*re[k]+im[k]*im[k];band[b][t]=10*Math.log10(s+1e-12);tot+=s;}
  broad[t]=10*Math.log10(tot+1e-12);}
 const top=quantile(broad,.9),active=Array.from(broad,v=>v>top-25);
 const M=pow2(T)*2;
 const spec=series=>{
  // quita la tendencia lenta (media móvil de 2 s) y enmascara tramas sin señal
  const n=series.length,out=new Float64Array(M),im2=new Float64Array(M),R=Math.round(fr);
  let c=0;for(let t=0;t<n;t++){let s=0,m=0;for(let k=Math.max(0,t-R);k<Math.min(n,t+R);k++){s+=series[k];m++;}out[t]=active[t]?series[t]-s/m:0;c+=active[t];}
  for(let t=0;t<n;t++)out[t]*=.5-.5*Math.cos(2*Math.PI*t/n);
  fft(out,im2);const p=new Float64Array(M/2);for(let k=0;k<M/2;k++)p[k]=out[k]*out[k]+im2[k]*im2[k];return p;
 };
 const lo=Math.ceil(.3*M/fr),hi=Math.floor(6*M/fr);
 const pick=p=>{let bi=lo;for(let k=lo;k<=hi;k++)if(p[k]>p[bi])bi=k;const ref=[];for(let k=lo;k<=hi;k++)if(Math.abs(k-bi)>3)ref.push(p[k]);return {hz:bi*fr/M,prom:10*Math.log10(p[bi]/(quantile(ref,.5)+1e-20)),k:bi};};
 // forma espectral: banda menos nivel global (insensible a trémolo y a la dinámica)
 const shape=new Float64Array(M/2),phases=[];
 for(let b=0;b<B;b++){const s=spec(band[b].map((v,t)=>v-broad[t]));for(let k=0;k<M/2;k++)shape[k]+=s[k]/B;}
 const bs=spec(broad);
 const sh=pick(shape),tr=pick(bs);
 // Distribución en frecuencia de la modulación de forma en la línea detectada.
 const prof=[];for(let b=0;b<B;b++){const s=spec(band[b].map((v,t)=>v-broad[t]));let a=0;for(let k=sh.k-1;k<=sh.k+1;k++)a+=s[k];prof.push(10*Math.log10(a+1e-12));}
 const centers=edges.map(([a,b])=>Math.sqrt(a*b)*SR/N);
 let mx=-1e9,mi=0;prof.forEach((v,i)=>{if(v>mx){mx=v;mi=i;}});
 const lowShare=prof.slice(0,Math.floor(B/2)).reduce((s,v)=>s+10**(v/10),0)/prof.reduce((s,v)=>s+10**(v/10),0);
 return {shapeHz:sh.hz,shapeProm:sh.prom,tremHz:tr.hz,tremProm:tr.prom,focusHz:centers[mi],lowShare};
}
export function analyzeEffects(x){return {delay:analyzeDelay(x),reverb:analyzeReverb(x),mod:analyzeModulation(x)};}

// ---------- fuente: instrumento y densidad de mezcla ----------
// Registro: autocorrelación normalizada en tramas diezmadas (×8 → 6 kHz).
export function pitchRegister(x){
 const down=8,size=480,maxLag=200,minLag=6,out=[];
 const n=Math.floor(x.length/down),d=new Float32Array(n);
 // paso bajo simple antes de diezmar
 let a=0;const c=1-Math.exp(-2*Math.PI*1200/48000);let b=0;
 for(let i=0,j=0;i<x.length&&j<n;i++){a+=c*(x[i]-a);b+=c*(a-b);if(i%down===down-1)d[j++]=b;}
 for(let at=0;at+size+maxLag<n;at+=300){
  let e=0;for(let i=0;i<size;i++)e+=d[at+i]**2;if(e<1e-9)continue;
  let best=0,bl=0;const r=[];
  for(let lag=minLag;lag<=maxLag;lag++){let s=0,e2=0;for(let i=0;i<size;i++){s+=d[at+i]*d[at+i+lag];e2+=d[at+i+lag]**2;}r[lag]=s/Math.sqrt(e*e2+1e-20);}
  for(let lag=minLag+1;lag<maxLag;lag++)if(r[lag]>r[lag-1]&&r[lag]>=r[lag+1]&&r[lag]>best){best=r[lag];bl=lag;}
  if(best<.75)continue;
  // primer pico cercano al máximo (evita octavas por debajo)
  for(let lag=minLag+1;lag<bl;lag++)if(r[lag]>r[lag-1]&&r[lag]>=r[lag+1]&&r[lag]>best-.08){bl=lag;break;}
  out.push(12*Math.log2(6000/bl/440)+69);
 }
 return out;
}
export function analyzeSource(x,ltas,bands,side=null){
 const p=pitchRegister(x);
 const P=v=>10**(v/10),sum=(lo,hi)=>bands.reduce((s,f,i)=>s+(f>=lo&&f<hi?P(ltas[i]):0),0);
 const low=10*Math.log10(sum(30,90)/sum(90,2000)+1e-12);
 const air=10*Math.log10(sum(7000,17000)/sum(500,4000)+1e-12);
 const midi=p.length>=4?quantile(p,.5):null,midiLo=p.length>=4?quantile(p,.1):null;
 // percusión: picos de flujo simultáneos en graves (<120 Hz) y agudos (>5 kHz)
 const hop=480,N=1024,T=Math.floor((x.length-N)/hop);let hits=0,frames=0;
 const re=new Float64Array(N),im=new Float64Array(N);let prevL=0,prevH=0;const fl=[],fh=[];
 for(let t=0;t<T;t++){for(let i=0;i<N;i++){re[i]=x[t*hop+i]*(.5-.5*Math.cos(2*Math.PI*i/N));im[i]=0;}fft(re,im);
  let l=0,h=0;for(let k=1;k<3;k++)l+=re[k]**2+im[k]**2;for(let k=107;k<N/2;k++)h+=re[k]**2+im[k]**2;
  const L=10*Math.log10(l+1e-12),H=10*Math.log10(h+1e-12);fl.push(L-prevL);fh.push(H-prevH);prevL=L;prevH=H;}
 for(let t=1;t<fl.length;t++){frames++;if(fh[t]>9&&fl[t]>6)hits++;}
 const perc=frames?hits/frames*100:0;
 return {midi,midiLo,pitched:p.length,low,air,perc,side};
}

// ---------- estéreo: reverb y modulación ----------
// La pedalera (y casi todas las reverbs y chorus estéreo) decorrelacionan los canales.
// r = L − g·R (g por mínimos cuadrados) elimina la parte coherente, aunque la guitarra
// esté paneada: lo que queda es reverberación o modulación.
export function analyzeStereo(L,R){
 const n=Math.min(L.length,R.length);let lr=0,rr=0,ll=0;
 for(let i=0;i<n;i++){lr+=L[i]*R[i];rr+=R[i]*R[i];ll+=L[i]*L[i];}
 if(ll<1e-9||rr<1e-9)return null;
 const g=lr/rr,res=new Float32Array(n),mid=new Float32Array(n);let er=0;
 for(let i=0;i<n;i++){res[i]=L[i]-g*R[i];mid[i]=.5*(L[i]+R[i]);er+=res[i]*res[i];}
 const incoh=10*Math.log10(er/ll+1e-12);
 // Caída del residuo tras los ataques: estima RT60.
 const hop=240,fr=48000/hop,m=Math.floor(n/hop),em=new Float32Array(m),erv=new Float32Array(m);
 for(let i=0;i<m;i++){let a=0,b=0;for(let k=i*hop;k<(i+1)*hop;k++){a+=mid[k]*mid[k];b+=res[k]*res[k];}em[i]=10*Math.log10(a/hop+1e-14);erv[i]=10*Math.log10(b/hop+1e-14);}
 // suavizado 30 ms del residuo
 const sm=new Float32Array(m);for(let i=0;i<m;i++){let s=0,c=0;for(let k=Math.max(0,i-3);k<=Math.min(m-1,i+3);k++){s+=10**(erv[k]/10);c++;}sm[i]=10*Math.log10(s/c);}
 const slopes=[];const top=quantile(sm,.95);
 for(let i=0;i+40<m;i++){if(sm[i]<top-15)continue;let pk=true;for(let k=Math.max(0,i-10);k<=Math.min(m-1,i+10);k++)if(sm[k]>sm[i]){pk=false;break;}if(!pk)continue;
  // pendiente 60–300 ms tras el máximo local
  let sx=0,sy=0,sxy=0,sxx=0,c=0;for(let k=i+12;k<Math.min(m,i+60);k++){const t=(k-i)/fr;sx+=t;sy+=sm[k];sxy+=t*sm[k];sxx+=t*t;c++;}
  slopes.push((c*sxy-sx*sy)/(c*sxx-sx*sx));}
 const resSlope=slopes.length?quantile(slopes,.5):0;
 // Modulación: diferencia de nivel entre canales por bandas (ILD) a lo largo del tiempo.
 const N=2048,hp=480,T=Math.floor((n-N)/hp),w=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
 const edges=[];for(let f=200;f<8000;f*=2**(1/3))edges.push([Math.round(f*N/48000),Math.round(f*2**(1/3)*N/48000)]);
 const B=edges.length,ild=Array.from({length:B},()=>new Float64Array(T)),act=new Uint8Array(T);
 const a=new Float64Array(N),ai=new Float64Array(N),b=new Float64Array(N),bi=new Float64Array(N);const lev=new Float64Array(T);
 for(let t=0;t<T;t++){for(let i=0;i<N;i++){a[i]=L[t*hp+i]*w[i];b[i]=R[t*hp+i]*w[i];ai[i]=bi[i]=0;}fft(a,ai);fft(b,bi);let tot=0;
  for(let q=0;q<B;q++){let pl=0,pr=0;for(let k=edges[q][0];k<edges[q][1];k++){pl+=a[k]*a[k]+ai[k]*ai[k];pr+=b[k]*b[k]+bi[k]*bi[k];}ild[q][t]=10*Math.log10((pl+1e-12)/(pr+1e-12));tot+=pl+pr;}lev[t]=10*Math.log10(tot+1e-12);}
 const lt=quantile(lev,.9);for(let t=0;t<T;t++)act[t]=lev[t]>lt-30?1:0;
 const frm=48000/hp,M=2**Math.ceil(Math.log2(T))*2,lo=Math.ceil(.3*M/frm),hi=Math.floor(6*M/frm);
 const sum=new Float64Array(M/2),peaks=[];let swing=0;
 for(let q=0;q<B;q++){const s=new Float64Array(M),si=new Float64Array(M);let mean=0,c=0;for(let t=0;t<T;t++)if(act[t]){mean+=ild[q][t];c++;}mean/=Math.max(1,c);
  let v=0;for(let t=0;t<T;t++){const d=act[t]?ild[q][t]-mean:0;s[t]=d*(.5-.5*Math.cos(2*Math.PI*t/T));v+=d*d;}swing+=Math.sqrt(v/Math.max(1,c))/B;
  fft(s,si);let bk=lo;for(let k=lo;k<=hi;k++){const p=s[k]*s[k]+si[k]*si[k];sum[k]+=p;if(p>s[bk]*s[bk]+si[bk]*si[bk])bk=k;}peaks.push(bk);}
 let bk=lo;for(let k=lo;k<=hi;k++)if(sum[k]>sum[bk])bk=k;
 const ref=[];for(let k=lo;k<=hi;k++)if(Math.abs(k-bk)>3)ref.push(sum[k]);
 const prom=10*Math.log10(sum[bk]/(quantile(ref,.5)+1e-20));
 const agree=peaks.filter(k=>Math.abs(k-bk)<=2).length/B;
 // perfil por bandas en la línea detectada y modulación de amplitud del nivel global
 const prof=[];for(let q=0;q<B;q++){const s2=new Float64Array(M),si2=new Float64Array(M);let mean=0,c=0;for(let t=0;t<T;t++)if(act[t]){mean+=ild[q][t];c++;}mean/=Math.max(1,c);
  for(let t=0;t<T;t++)s2[t]=(act[t]?ild[q][t]-mean:0)*(.5-.5*Math.cos(2*Math.PI*t/T));fft(s2,si2);let a2=0;for(let k=bk-1;k<=bk+1;k++)a2+=s2[k]*s2[k]+si2[k]*si2[k];prof.push(a2);}
 const ptot=prof.reduce((x,y)=>x+y,0)||1,centers=edges.map(([x,y])=>Math.sqrt(x*y)*48000/N);
 const lowShare=prof.reduce((acc,v,q)=>acc+(centers[q]<2000?v:0),0)/ptot;
 const lv=new Float64Array(M),lvi=new Float64Array(M);let lm=0,lc=0;for(let t=0;t<T;t++)if(act[t]){lm+=lev[t];lc++;}lm/=Math.max(1,lc);
 for(let t=0;t<T;t++)lv[t]=(act[t]?lev[t]-lm:0)*(.5-.5*Math.cos(2*Math.PI*t/T));fft(lv,lvi);
 const lp=k=>lv[k]*lv[k]+lvi[k]*lvi[k],lref=[];for(let k=lo;k<=hi;k++)if(Math.abs(k-bk)>3)lref.push(lp(k));
 const amProm=10*Math.log10((lp(bk)+lp(bk-1)+lp(bk+1))/3/(quantile(lref,.5)+1e-20));
 return {lowShare,amProm,incoh,resSlope,rt:resSlope<0?Math.min(8,-60/resSlope):8,modHz:bk*frm/M,modProm:prom,agree,swing};
}
