const N=2048,half=N/2;
const windowHann=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1)));
const reverse=Uint16Array.from({length:N},(_,i)=>parseInt(i.toString(2).padStart(11,'0').split('').reverse().join(''),2));
const cos=Float64Array.from({length:half},(_,i)=>Math.cos(-2*Math.PI*i/N)),sin=Float64Array.from({length:half},(_,i)=>Math.sin(-2*Math.PI*i/N));
function quantile(values,p){const s=[...values].sort((a,b)=>a-b),i=(s.length-1)*p,j=Math.floor(i);return s[j]+(s[Math.ceil(i)]-s[j])*(i-j);}
function frame(x,offset,edges){
 const re=new Float64Array(N),im=new Float64Array(N);
 let energy=0,peak=0;
 for(let i=0;i<N;i++){let v=x[offset+i];energy+=v*v;peak=Math.max(peak,Math.abs(v));re[reverse[i]]=v*windowHann[i];}
 for(let size=2;size<=N;size*=2){const m=size/2,step=N/size;
  for(let i=0;i<N;i+=size)for(let j=0;j<m;j++){
   const a=i+j,b=a+m,k=j*step,r=re[b]*cos[k]-im[b]*sin[k],z=re[b]*sin[k]+im[b]*cos[k];
   re[b]=re[a]-r;im[b]=im[a]-z;re[a]+=r;im[a]+=z;
  }
 }
 let bands=[],sum=0;
 for(let i=1;i<edges.length;i++){let e=0;for(let j=edges[i-1];j<edges[i];j++)e+=re[j]**2+im[j]**2;bands.push(e);sum+=e;}
 return {power:energy/N,crest:20*Math.log10(Math.max(1e-10,peak/Math.sqrt(Math.max(energy/N,1e-30)))),shape:bands.map(v=>Math.max(-65,10*Math.log10(Math.max(1e-12,v/Math.max(sum,1e-30)))))};
}
export function fingerprint(x,bands){
 const edges=bands.map(f=>Math.ceil(f*N/48000)),frames=[];
 for(let at=0;at+N<=x.length;at+=1024)frames.push(frame(x,at,edges));
 const peak=Math.max(...frames.map(f=>f.power));
 const active=frames.filter(f=>f.power>Math.max(1e-12,peak*.001));
 if(active.length<5)return null;
 const energy=active.map(f=>10*Math.log10(f.power));
 return [...bands.slice(1).map((_,j)=>quantile(active.map(f=>f.shape[j]),.5)),quantile(active.map(f=>f.crest),.5),quantile(energy,.85)-quantile(energy,.15)];
}
const weights=[.38,.62,.8,1,1,1,1,1.2,1.2,1,.68,.3,.85,.35];
function distance(a,b,crestWeight=1){let s=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);s+=weights[i]*d*(i===12?crestWeight:1);}return s/weights.reduce((p,v)=>p+v,0);}
export function analyzePassages(x,bands,edition){
 const windows=Math.max(1,Math.min(16,Math.floor(x.length/48000))),target=[];
 for(let j=0;j<windows;j++){const start=Math.round(j/Math.max(1,windows-1)*Math.max(0,x.length-48000));const f=fingerprint(x.subarray(start,start+48000),bands);if(f)target.push(f);}
 return {target,narrow:edition==='bass'&&narrowBassRegister(x)};
}
export function rank(x,bank,edition,allowed){
 const {target,narrow}=analyzePassages(x,bank.bands,edition);
 return rankFingerprints(target,bank,edition,allowed,narrow);
}
export function rankFingerprints(target,bank,edition,allowed,narrow=false){
 if(!target.length)throw Error('El fragmento no tiene suficiente seÃ±al. Selecciona una parte donde suene el instrumento.');
 const candidates=bank.rows.filter(([ed,id])=>ed===edition&&id!==1&&id!==2&&allowed.includes(id)).map(([,id,setting,refs])=>{
  function compare(crestWeight, windows=target){
   const baseScores=[],expandedScores=[];
   const baseCount=bank.baseReferenceCount?.[edition]??refs.length;
   for(const f of windows){
    const distances=refs.map(v=>distance(f,v,crestWeight));
    const nearestPair=values=>{
     values.sort((a,b)=>a-b);
     return .8*values[0]+.2*values[1];
    };
    baseScores.push(nearestPair(distances.slice(0,baseCount)));
    if(refs.length>baseCount)expandedScores.push(nearestPair(distances));
   }
   const summary=values=>quantile(values,.5)*.8+quantile(values,.85)*.2;
   const baseScore=summary(baseScores);
   return expandedScores.length ? .75*baseScore+.25*summary(expandedScores) : baseScore;
  }
  const crestWeight=edition==='bass'?3:1;
  const normalization=edition==='bass'?weights.reduce((sum,w)=>sum+w,0)/(weights.reduce((sum,w)=>sum+w,0)+2*weights[12]):1;
  const score=compare(crestWeight)*normalization;
  const halves=edition!=='electric'&&target.length>=4?[0,1].map(parity=>compare(crestWeight,target.filter((_,i)=>i%2===parity))*normalization):[];
  return {id,setting,score,halves,recipeScore:edition==="electric"?compare(4):score};
 }).sort((a,b)=>a.score-b.score);
 const out=[];
 for(const candidate of candidates){
  if(out.some(v=>v.id===candidate.id))continue;
  const closeGains=candidates.filter(v=>v.id===candidate.id&&v.score<=candidate.score+.45)
   .map(v=>bank.settings[v.setting][0]);
  const recipes=candidates.filter(v=>v.id===candidate.id);
  recipes.sort((a,b)=>a.recipeScore-b.recipeScore);
  const bestRecipe=recipes[0];
  closeGains.push(bank.settings[bestRecipe.setting][0]);
  out.push({...candidate,setting:bestRecipe.setting,auditionSettings:recipes.slice(0,3).map(v=>v.setting),nearbyGains:[Math.min(...closeGains),Math.max(...closeGains)]});
  if(out.length===3)break;
 }
 if(out.length && edition!=='electric'){
  const first=out[0], runnerUp=out[1];
  const margin=runnerUp?runnerUp.score-first.score:0;
  const reasons=[];
  if(target.length<4)reasons.push('Hay menos de cuatro ventanas con señal útil.');
  if(first.score>(edition==='bass'?2.5:5))reasons.push('La toma queda lejos del banco medido.');
  if(!runnerUp || margin<.45)reasons.push('Varios modelos tienen una respuesta parecida.');
  if(first.halves.length && [0,1].some(i=>candidates.reduce((a,b)=>a.halves[i]<b.halves[i]?a:b).id!==first.id)){
   reasons.push('Los pasajes del fragmento favorecen modelos distintos.');
  }
  if(narrow)reasons.push('La toma contiene muy poca variedad de notas de bajo.');
  first.identification={uncertain:reasons.length>0,reasons,margin};
 }
 return out;
}

// For a sustained bass note, the instrument and the amp cannot be separated reliably.
// Short decimated frames and normalized autocorrelation estimate register without
// assuming the note name or a particular bass model.
function narrowBassRegister(samples){
 const down=8, size=600, pitches=[];
 for(let start=0;start+(size+172)*down<=samples.length;start+=12000){
  const frame=new Float64Array(size+172);
  for(let i=0;i<frame.length;i++){
   for(let j=0;j<down;j++)frame[i]+=samples[start+down*i+j]/down;
  }
  const correlations=[];
  for(let lag=12;lag<=171;lag++){
   let cross=0,left=0,right=0;
   for(let i=0;i<size;i++){const a=frame[i],b=frame[i+lag];cross+=a*b;left+=a*a;right+=b*b;}
   correlations[lag]=cross/Math.sqrt(Math.max(1e-18,left*right));
  }
  const peaks=[];
  for(let lag=13;lag<171;lag++)if(correlations[lag]>=.8 && correlations[lag]>=correlations[lag-1] && correlations[lag]>correlations[lag+1])peaks.push(lag);
  if(peaks.length){
   const best=Math.max(...peaks.map(lag=>correlations[lag]));
   const lag=peaks.find(lag=>correlations[lag]>=best-.06);
   pitches.push(12*Math.log2(6000/lag));
  }
 }
 return pitches.length>=4 && quantile(pitches,.85)-quantile(pitches,.15)<2;
}
