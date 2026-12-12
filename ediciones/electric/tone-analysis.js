// Huella acústica para «Buscar sonido por audio». Todo en JS puro: lo usan el Worker
// del navegador y las pruebas en Node. Frecuencia de trabajo: 48 kHz mono.
export const SR=48000;

// ---------- FFT radix-2 en sitio ----------
const fftCache=new Map();
function plan(n){
 let p=fftCache.get(n);if(p)return p;
 const bits=Math.log2(n),rev=new Uint32Array(n),cos=new Float64Array(n/2),sin=new Float64Array(n/2);
 for(let i=0;i<n;i++){let r=0,v=i;for(let b=0;b<bits;b++){r=(r<<1)|(v&1);v>>=1;}rev[i]=r;}
 for(let i=0;i<n/2;i++){cos[i]=Math.cos(-2*Math.PI*i/n);sin[i]=Math.sin(-2*Math.PI*i/n);}
 p={rev,cos,sin};fftCache.set(n,p);return p;
}
export function fft(re,im,inverse=false){
 const n=re.length,{rev,cos,sin}=plan(n),s=inverse?-1:1;
 for(let i=0;i<n;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
 for(let size=2;size<=n;size<<=1){const h=size>>1,step=n/size;
  for(let i=0;i<n;i+=size)for(let j=0,k=0;j<h;j++,k+=step){
   const a=i+j,b=a+h,c=cos[k],d=s*sin[k],tr=re[b]*c-im[b]*d,ti=re[b]*d+im[b]*c;
   re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
}
const hannCache=new Map();
function hann(n){let w=hannCache.get(n);if(!w){w=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/n));hannCache.set(n,w);}return w;}
export function quantile(v,p){if(!v.length)return NaN;const s=Float64Array.from(v).sort(),i=(s.length-1)*p,j=Math.floor(i);return s[j]+(s[Math.min(s.length-1,j+1)]-s[j])*(i-j);}
const db=v=>10*Math.log10(Math.max(v,1e-20));

// Tercios de octava de 40 Hz a 16 kHz.
export const BANDS=Array.from({length:27},(_,i)=>1000*2**((i-14)/3));
export const OCT=[125,250,500,1000,2000,4000,8000];

// ---------- espectrograma básico ----------
// Devuelve potencias por bin de cada trama (N=4096, salto 2048) y la energía de trama.
export function spectrogram(x,N=4096,hop=2048){
 const w=hann(N),frames=[],re=new Float64Array(N),im=new Float64Array(N);
 for(let at=0;at+N<=x.length;at+=hop){
  let e=0;for(let i=0;i<N;i++){const v=x[at+i];e+=v*v;re[i]=v*w[i];im[i]=0;}
  fft(re,im);
  const p=new Float32Array(N/2);for(let k=0;k<N/2;k++)p[k]=re[k]*re[k]+im[k]*im[k];
  frames.push({p,e:e/N,at});
 }
 return frames;
}
function bandEdges(centers,N,width){return centers.map(f=>[Math.max(1,Math.round(f*2**(-width/2)*N/SR)),Math.max(2,Math.round(f*2**(width/2)*N/SR))]);}

// Tramas con señal: por encima de -45 dB del percentil 95 y de un suelo absoluto.
function activeFrames(frames){
 const top=quantile(frames.map(f=>f.e),.95);
 return frames.filter(f=>f.e>Math.max(top*10**(-4.5),1e-11));
}

// ---------- huella tímbrica ----------
export function describe(x){
 const frames=spectrogram(x),act=activeFrames(frames),N=4096;
 if(act.length<6)return null;
 const third=bandEdges(BANDS,N,1/3),oct=bandEdges(OCT,N,1);
 // LTAS ponderado por energía (promedio de potencia).
 const sum=new Float64Array(N/2);for(const f of act)for(let k=0;k<N/2;k++)sum[k]+=f.p[k];
 const ltas=third.map(([a,b])=>{let s=0;for(let k=a;k<b;k++)s+=sum[k];return db(s/(act.length*(b-a)));});
 const ref=mean(ltas.slice(BANDS.findIndex(f=>f>=100),BANDS.findIndex(f=>f>5000)));
 const shape=ltas.map(v=>v-ref);
 // Estadísticos por octava invariantes a una ganancia por banda (EQ).
 const spread=[],flat=[],peak=[];
 for(const [a,b] of oct){
  const lv=[],fl=[];
  for(const f of act){let s=0,lg=0;for(let k=a;k<b;k++){s+=f.p[k];lg+=Math.log(f.p[k]+1e-24);}const m=s/(b-a);lv.push(db(m));fl.push(10*(lg/(b-a))/Math.LN10-db(m));}
  spread.push(quantile(lv,.9)-quantile(lv,.1));flat.push(quantile(fl,.5));peak.push(quantile(lv,.98)-quantile(lv,.6));
 }
 // Cresta de ventanas de 20 ms y relación brillo/nivel.
 const crest=crestStat(x);
 const lvl=[],bright=[];const lo=bandEdges([500],N,2)[0],hi=bandEdges([4000],N,2)[0];
 for(const f of act){let a=0,b=0;for(let k=lo[0];k<lo[1];k++)a+=f.p[k];for(let k=hi[0];k<hi[1];k++)b+=f.p[k];lvl.push(db(f.e));bright.push(db(b)-db(a));}
 const slope=regress(lvl,bright);
 const levels=act.map(f=>db(f.e));
 // Envolvente cepstral media (independiente de las notas tocadas): dos suavizados.
 const env=[envelopeLtas(act,third,16),envelopeLtas(act,third,32)];
 return {env,ltas:shape,level:ref,spread,flat,peak,crest,slope,dyn:quantile(levels,.9)-quantile(levels,.1),frames:act.length};
}
function mean(v){let s=0;for(const a of v)s+=a;return s/v.length;}
function regress(x,y){const mx=mean(x),my=mean(y);let a=0,b=0;for(let i=0;i<x.length;i++){a+=(x[i]-mx)*(y[i]-my);b+=(x[i]-mx)**2;}return b>0?a/b:0;}
function crestStat(x){
 const w=960,c=[],r=[];
 for(let at=0;at+w<=x.length;at+=w){let e=0,p=0;for(let i=at;i<at+w;i++){const v=x[i];e+=v*v;const a=v<0?-v:v;if(a>p)p=a;}r.push(e/w);c.push(p);}
 const top=quantile(r,.95),out=[];
 for(let i=0;i<r.length;i++)if(r[i]>top*.03)out.push(20*Math.log10(c[i]/Math.sqrt(r[i])));
 return out.length?quantile(out,.5):0;
}

// Envolvente espectral por liftrado cepstral de cada trama (quefrencia < q muestras),
// promediada en dB y relativa al nivel de la trama. Normalizada como el LTAS.
function envelopeLtas(frames,edges,q){
 const N=4096,re=new Float64Array(N),im=new Float64Array(N),acc=new Float64Array(edges.length);
 for(const f of frames){
  for(let k=0;k<N/2;k++){const v=db(f.p[k]+1e-14);re[k]=v;re[N-1-k]=v;im[k]=0;im[N-1-k]=0;}
  fft(re,im,true);for(let k=q;k<N-q;k++){re[k]=0;im[k]=0;}fft(re,im);
  const lev=db(f.e);
  edges.forEach(([a,b],i)=>{let s=0;for(let k=a;k<b;k++)s+=re[k];acc[i]+=s/(b-a)-lev;});
 }
 const v=Array.from(acc,x=>x/frames.length),i0=BANDS.findIndex(f=>f>=100),i1=BANDS.findIndex(f=>f>5000);
 let m=0;for(let i=i0;i<i1;i++)m+=v[i];m/=i1-i0;return v.map(x=>x-m);
}

// ---------- compatibilidad: huella anterior usada por instrument-fit.js ----------
const LN=2048,Lhalf=LN/2;
const lWindow=Float64Array.from({length:LN},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(LN-1)));
const lReverse=Uint16Array.from({length:LN},(_,i)=>parseInt(i.toString(2).padStart(11,'0').split('').reverse().join(''),2));
const lcos=Float64Array.from({length:Lhalf},(_,i)=>Math.cos(-2*Math.PI*i/LN)),lsin=Float64Array.from({length:Lhalf},(_,i)=>Math.sin(-2*Math.PI*i/LN));
function lquantile(values,p){const s=[...values].sort((a,b)=>a-b),i=(s.length-1)*p,j=Math.floor(i);return s[j]+(s[Math.ceil(i)]-s[j])*(i-j);}
function lframe(x,offset,edges){
 const re=new Float64Array(LN),im=new Float64Array(LN);
 let energy=0,peak=0;
 for(let i=0;i<LN;i++){let v=x[offset+i];energy+=v*v;peak=Math.max(peak,Math.abs(v));re[lReverse[i]]=v*lWindow[i];}
 for(let size=2;size<=LN;size*=2){const m=size/2,step=LN/size;
  for(let i=0;i<LN;i+=size)for(let j=0;j<m;j++){
   const a=i+j,b=a+m,k=j*step,r=re[b]*lcos[k]-im[b]*lsin[k],z=re[b]*lsin[k]+im[b]*lcos[k];
   re[b]=re[a]-r;im[b]=im[a]-z;re[a]+=r;im[a]+=z;
  }
 }
 let bands=[],sum=0;
 for(let i=1;i<edges.length;i++){let e=0;for(let j=edges[i-1];j<edges[i];j++)e+=re[j]**2+im[j]**2;bands.push(e);sum+=e;}
 return {power:energy/LN,crest:20*Math.log10(Math.max(1e-10,peak/Math.sqrt(Math.max(energy/LN,1e-30)))),shape:bands.map(v=>Math.max(-65,10*Math.log10(Math.max(1e-12,v/Math.max(sum,1e-30)))))};
}
export function fingerprint(x,bands){
 const edges=bands.map(f=>Math.ceil(f*LN/48000)),frames=[];
 for(let at=0;at+LN<=x.length;at+=1024)frames.push(lframe(x,at,edges));
 const peak=Math.max(...frames.map(f=>f.power));
 const active=frames.filter(f=>f.power>Math.max(1e-12,peak*.001));
 if(active.length<5)return null;
 const energy=active.map(f=>10*Math.log10(f.power));
 return [...bands.slice(1).map((_,j)=>lquantile(active.map(f=>f.shape[j]),.5)),lquantile(active.map(f=>f.crest),.5),lquantile(energy,.85)-lquantile(energy,.15)];
}
