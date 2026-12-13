// Flujo completo del buscador: análisis → catálogo → refinamiento con el motor → efectos → propuestas.
// No depende del navegador: el Worker y las pruebas de Node le pasan una función render().
import {describe,BANDS} from './tone-analysis.js?v=tone-5';
import {analyzeEffects,analyzeSource,analyzeStereo,spaceFeatures,analyzeDelayWindowed,delaySignature,delayColor,windowedGcc,dec2} from './tone-effects.js?v=tone-5';
import {rankBank,interpSegs,mixEntry,scanBase,topSegments,compactSegs,ampParams,estimateEffects,weightsForEdition,specVec,weightsFor,colorDb,REVERB_NAMES,DELAY_NAMES,isoView,MIX_WEIGHTS} from './tone-search.js?v=tone-51';
import {leadAnalysis,leadDelay,MIX_LO,MIX_HI} from './tone-lead.js?v=tone-5';
import {toneMode,EDITION_EQ,fitEq,eqCurve,specDistance} from './tone-model.js?v=tone-5';
import {lufs} from './tone-loudness.js?v=tone-5';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const LIVE_SEGS=2; // tramos de 2 s del DI que se renderizan en vivo
function addDelta(base,live,pred){
 const o={...base,ltas:base.ltas.map((v,i)=>v+live.ltas[i]-pred.ltas[i]),env:base.env.map((e,j)=>e.map((v,i)=>v+live.env[j][i]-pred.env[j][i]))};
 for(const k of ['spread','flat','peak'])o[k]=base[k].map((v,i)=>v+live[k][i]-pred[k][i]);
 for(const k of ['crest','dyn'])o[k]=base[k]+live[k]-pred[k];
 return o;
}
export function sourceWarnings(src,edition,f){
 const notes=[];let density=0;
 const bassLike=src.midi!==null&&src.midi<45&&src.low>-12;
 const guitarLike=src.midi!==null&&src.midi>=47;
 if(edition!=='bass'&&bassLike)notes.push({kind:'instrument',text:'El registro del fragmento parece de bajo. Para un bajo, usa la edición Bajo de GuitAIr.'});
 if(edition==='bass'&&guitarLike&&src.low<-14)notes.push({kind:'instrument',text:'El registro del fragmento parece de guitarra, no de bajo. Para guitarra, usa la edición Eléctrica o Acústica.'});
 if(edition!=='bass'&&src.low>-6){density+=1.2;notes.push({kind:'mix',text:'Hay mucha energía por debajo de 90 Hz: es probable que suene un bajo o un bombo de fondo.'});}
 if(src.perc>2.5){density+=1.5;notes.push({kind:'mix',text:'Se detectan golpes de batería (ataques simultáneos en graves y agudos).'});}
 if(src.side!==null&&src.side>-3){density+=.4;notes.push({kind:'mix',text:'La toma es muy estéreo: suele indicar una mezcla o efectos de estudio.'});}
 if(src.pitched<3)density+=.5;
 return {notes,density,mixture:density>=1.2};
}

// Puntuación de parecido 0–100 % (nunca 100): parte de la distancia espectral y de cresta.
export function similarity(spec,crestDiff,fxPenalty,density){
 const raw=100-9*Math.max(0,spec-.6)-4*Math.max(0,crestDiff-.5)-fxPenalty-12*density;
 return Math.round(clamp(raw,5,96));
}

const REGIONS=[['graves',60,250],['medios graves',250,800],['medios',800,2500],['presencia',2500,6000],['brillo',6000,12000]];
export function explain(ref,cand,fxEst,fxRef,opt,mode='clean'){
 const out={match:[],differ:[]};
 // En una mezcla los graves son del bajo y de la batería: no se comparan.
 const regions=mode==='mix'?REGIONS.filter(([n])=>n!=='graves'):REGIONS;
 for(const [name,lo,hi] of regions){
  const ids=BANDS.map((f,i)=>i).filter(i=>BANDS[i]>=lo&&BANDS[i]<hi);
  const m=ids.reduce((s,i)=>s+ref.ltas[i]-cand.ltas[i],0)/ids.length;
  // quita el desplazamiento medio para hablar de forma, no de volumen
  out[name]=m;
 }
 const mean=regions.reduce((s,[n])=>s+out[n],0)/regions.length;
 for(const [name] of regions){const d=out[name]-mean;delete out[name];
  if(Math.abs(d)<1.5)out.match.push(name);
  else{let t=`La referencia tiene ${d>0?'más':'menos'} ${name} (${d>0?'+':''}${d.toFixed(1).replace('.',',')} dB).`;
   if(name==='graves'&&d>0&&fxEst.reverb)t=`La referencia tiene más graves de sala (${'+'+d.toFixed(1).replace('.',',')} dB): puede venir del micrófono o de la habitación.`;
   out.differ.push(t);}
 }
 const cd=ref.crest-cand.crest;
 if(Math.abs(cd)>1.5)out.differ.push(cd<0?'La referencia está más comprimida o saturada (menos diferencia entre picos y media).':'La referencia tiene más dinámica en los ataques (más pico sobre la media).');
 else out.match.push('saturación y compresión');
 return out;
}

export async function runSearch(o){
 const {ref,bank,render,edition,names={},current=null,progress=()=>{},W=weightsForEdition(o.edition),refine=true,options=3,side=null}=o;
 const check=()=>{if(o.cancelled?.())throw Object.assign(Error('Análisis detenido.'),{cancelled:true});};
 progress(.03,'Analizando el fragmento…');
 const f0=describe(ref);if(!f0)throw Error('El fragmento no tiene suficiente señal. Elige una parte donde suene el instrumento.');
 const src=analyzeSource(ref,f0.ltas,BANDS,side),warn=sourceWarnings(src,edition,f0);
 // Modo «canción / mezcla»: si el fragmento es una mezcla (bajo, batería…), se aísla la guitarra
 // principal y todo lo que sigue (ampli, ganancia, EQ, efectos) se mide solo sobre ella.
 let mode='clean',lead=null;
 if(W.mixMode&&warn.mixture&&o.mixMode!==false&&!bank.iso&&o.ensureIso){try{await o.ensureIso();}catch{}check();}
 if(W.mixMode&&warn.mixture&&bank.iso&&o.mixMode!==false){
  progress(.05,'Es una mezcla: aislando la guitarra principal…');
  lead=leadAnalysis(ref,{L:o.stereo?.[0],R:o.stereo?.[1],signals:true});
  if(lead?.ok&&lead.share>=.25)mode='mix';
  else warn.notes.push({kind:'mix',text:'No se pudo aislar una guitarra principal en este fragmento: se analiza la mezcla completa.'});
  check();
 }
 if(mode==='mix')return runMix({...o,W,check,progress,f0,src,warn,lead});
 const fx=analyzeEffects(ref);fx.stereo=o.stereo?analyzeStereo(o.stereo[0],o.stereo[1]):null;
 fx.space=o.stereo&&fx.stereo&&W.revType!==false?spaceFeatures(o.stereo[0],o.stereo[1]):null;
 if(W.delayWin!==false){
  // Mezcla y, en estéreo, cada canal: en un Space Echo la cabeza 1 suena a la izquierda y la 2 a la derecha.
  const c=[analyzeDelayWindowed(ref),...(o.stereo?o.stereo.map(analyzeDelayWindowed):[])].filter(v=>v.score>0).sort((a,b)=>b.score-a.score);
  let best=c[0]||{score:0};for(const v of c)if(best.tau&&Math.abs(best.tau-2*v.tau)<.006&&v.score>=.5*best.score){best=v;break;}
  fx.delayW=best;
 }
 const fxEst=estimateEffects(fx,undefined,{templates:bank.fx,W,signature:tau=>delaySignature(ref,o.stereo?.[0],o.stereo?.[1],tau)});
 // La reverb de la referencia colorea su espectro (+10·log10(1+q/2) por banda). Se descuenta antes
 // de buscar el ampli, porque la propuesta ya lleva su propia reverb: así no se colorea dos veces.
 let f=f0;
 if(W.dereverb&&fxEst.reverb&&fx.space){const c=colorDb(fx.space.q).map(v=>v*W.dereverb);f={...f0,ltas:f0.ltas.map((v,i)=>v-c[i]),env:f0.env.map(e=>e.map((v,i)=>v-c[i]))};}
 check();progress(.12,'Comparando con el catálogo del motor…');
 const ranked=rankBank(f,bank,{W,allowed:o.allowed,top:6});
 check();
 const picks=ranked.slice(0,options);
 let refined=picks;
 if(refine){
  progress(.2,'Afinando ganancia y tono con el motor real…');
  let done=0;const total=Math.min(2,picks.length);
  // Afinado con renders reales para las dos primeras; la tercera queda con la estimación del catálogo.
  refined=await Promise.all(picks.map(async(c,i)=>{
   if(i>=2)return c;
   const r=await refineAmp(c,f,bank,render,edition,W,check);done++;progress(.2+.5*done/total,'Afinando ganancia y tono con el motor real…');return r;}));
  refined.sort((p,q)=>p.d-q.d);
 }
 return finishSearch({...o,W,check,progress,f,fx,fxEst,src,warn,refined,ranked,mode});
}
async function finishSearch(o){
 const {ref,bank,render,edition,names={},current=null,progress,check,W,f,fx,fxEst,src,warn,refined,ranked,mode}=o;
 check();progress(.72,'Añadiendo efectos y midiendo cada propuesta…');
 const optionsOut=await Promise.all(refined.map(async c=>{
  const A=bank.amps[c.a],segs=topSegments(c.mix,LIVE_SEGS);
  const params={...ampParams(c.a,+c.g.toFixed(1),+c.t.toFixed(2),c.cab),eq_enabled:true,...c.eq,amp_level_db:0,
   delay_enabled:false,reverb_enabled:false,mod_enabled:false,...(fxEst.delay||{}),...(fxEst.reverb||{}),...(fxEst.mod||{})};
  let y=await render(params,{segs,tail:fxEst.delay||fxEst.reverb?1:0});
  check();
  // Cierre del bucle con los efectos: su coloración (medida con el motor sobre el mismo DI)
  // se descuenta del ajuste de EQ, para no colorear dos veces lo que la referencia ya trae.
  if(W.fxEq===true&&(fxEst.delay||fxEst.reverb||fxEst.mod)){
   const dry=await render({...params,delay_enabled:false,reverb_enabled:false,mod_enabled:false},{segs,tail:0});check();
   const fw=describe(y.subarray(0,dry.length)),fd=describe(dry);
   if(fw&&fd){
    const a=specVec(fw,W),b=specVec(fd,W),r=specVec(f,W),cv=specVec(c.cand,W),w=weightsFor(edition,bank.sigma,W);
    const resid=r.map((v,i)=>v-cv[i]-(a[i]-b[i]));
    const [dl,dm,dh]=fitEq(resid,w,W.lambda);
    const lim=v=>Math.max(-12,Math.min(12,Math.round(v*2)/2));
    const eq2={...c.eq,low_db:lim(c.eq.low_db+dl),mid_db:lim(c.eq.mid_db+dm),high_db:lim(c.eq.high_db+dh)};
    if(eq2.low_db!==c.eq.low_db||eq2.mid_db!==c.eq.mid_db||eq2.high_db!==c.eq.high_db){
     Object.assign(params,eq2);y=await render(params,{segs,tail:fxEst.delay||fxEst.reverb?1:0});check();
    }
   }
  }
  const fxc=analyzeEffects(y);
  const pen=fxPenalty(fx,fxc,fxEst);
  return {...c,params,audio:y,loud:lufs(y),fxc,pen};
 }));
 let currentLoud=null;
 if(current){const segs=topSegments(refined[0].mix,LIVE_SEGS);const y=await render({...current,output_gain_db:-18},{segs,tail:0});currentLoud=lufs(y);}
 progress(.97,'Preparando las propuestas…');
 const refLoud=lufs(ref);
 const out=optionsOut.map((c,i)=>{
  const crestDiff=Math.abs(f.crest-c.cand.crest);
  // En modo mezcla la saturación de la guitarra aislada (c.sd) también cuenta en el parecido.
  const score=mode==='mix'?similarity(c.spec+(c.sd||0),crestDiff,c.pen,warn.density*(W.densityPenalty??MIX_WEIGHTS.densityPenalty))
   :similarity(c.spec,crestDiff,c.pen,warn.density);
  // nivel del ampli para igualar la sonoridad del sonido actual (PROBAR a igual volumen)
  const level=currentLoud===null?0:clamp(Math.round((currentLoud-c.loud)*2)/2,-24,6);
  const params={...c.params,amp_level_db:level};
  const ex=explain(f,c.cand,fxEst,fx,c,mode);
  return {rank:i+1,id:c.a,name:names[c.a]||('Ampli '+c.a),score,params,explain:ex,effects:describeFx(fxEst),gain:c.g,tone:c.t,cab:c.cab,
   audio:c.audio,audioLufs:c.loud,distance:c.d,spec:c.spec,mix:c.mix};
 });
 // Modo mezcla: se mantiene el orden de la búsqueda (espectro + saturación).
 if(mode==='mix')out.sort((a,b)=>a.distance-b.distance);else out.sort((a,b)=>b.score-a.score);out.forEach((o,i)=>o.rank=i+1);
 return {options:out,warnings:warn.notes,mixture:warn.mixture,density:warn.density,refLufs:refLoud,mode,analysis:{f,fx,src,fxEst,lead:o.leadInfo||null},ranked};
}
// Acepta un eco de la guitarra aislada (reglas elegidas con el conjunto de desarrollo de mezclas).
export const MIX_DELAY_CAL={z:14,zLo:11,zb:3,consB:.05,zbStrong:5,consStrong:.1};
export function mixDelay(ld,cal=MIX_DELAY_CAL){
 if(!ld||!ld.tau||ld.tau<.12)return false;
 return ld.z>=cal.z||(ld.z>=cal.zLo&&ld.zb>=cal.zb&&ld.consB>=cal.consB)||(ld.zb>=cal.zbStrong&&ld.consB>=cal.consStrong);
}
// Una cola de sala o la percusión pueden simular saturación. Ante un
// empate o una primera opción muy saturada contrastamos la planitud
// espectral de las octavas centrales (500, 1000 y 2000 Hz). En los
// extremos es menos discriminante. Pesos empíricos del modo canción.
export function rankSong(f,bank,opts){
 const initial=rankBank(f,bank,opts);
 if(initial.length<2||!f.flat||!(initial[0].g>=9||initial[1].d-initial[0].d<.75))return initial;
 const mid=(f.flat[2]+f.flat[3]+f.flat[4])/3;
 if(!Number.isFinite(mid)||mid<=-16)return initial;
 const rise=Math.min(1,(mid+16)/3),fall=Math.max(0,Math.min(1,(mid+13)/3));
 const flat=.05+.95*rise-.7*fall;
 return rankBank(f,bank,{...opts,W:{...opts.W,flat}});
}
async function runMix(o){
 const {ref,bank,check,progress,f0,src,warn,lead}=o,W={...o.W,...MIX_WEIGHTS,...(o.W.mix||{})};
 const fh=describe(lead.harm);if(!fh)throw Error('El fragmento no tiene suficiente señal. Elige una parte donde suene el instrumento.');
 const f={...fh,sat:lead.sat};
 // Efectos medidos solo en la guitarra: reverb y modulación con la guitarra aislada en L y R; el
 // delay por los ecos de la solista en la banda armónica (la autocorrelación de la mezcla confunde
 // el ritmo de la batería con un eco).
 const fx=analyzeEffects(lead.harm);fx.delay={score:0};fx.delayW={score:0};
 fx.stereo=o.stereo&&lead.leadL?analyzeStereo(lead.leadL,lead.leadR):null;
 fx.space=fx.stereo&&W.revType!==false?spaceFeatures(lead.leadL,lead.leadR):null;
 const fxEst=estimateEffects(fx,undefined,{templates:bank.fx,W});
 const ld=leadDelay(lead.lead,lead.harm,{windowedGcc,dec2});fx.leadDelay=ld;
 if(mixDelay(ld)){
  const sig=W.delayColor!==false?delaySignature(lead.harm,null,null,ld.tau):null,col=sig?delayColor(sig):0;
  fxEst.delay={delay_enabled:true,delay_sync:false,delay_ping_pong:false,delay_ms:Math.round(ld.tau*1000),delay_feedback:ld.z2>3?.35:.25,delay_mix:.25,delay_color:col===3?1:col,delay_hp_hz:80,delay_lp_hz:8000};
  if(col===1||col===3)fxEst.delay.delay_drive=1.5;
 }
 check();progress(.12,'Comparando la guitarra aislada con el catálogo del motor…');
 const bandW=BANDS.map(fq=>fq<W.mixLo||fq>W.mixHi?0:1);
 const ranked=rankSong(f,isoView(bank),{W:{...W,bandW},allowed:o.allowed,top:6});
 const refined=ranked.slice(0,o.options??3);
 // El registro de la mezcla lo marca el bajo: el aviso de instrumento se decide con la guitarra aislada.
 if(Number.isFinite(lead.midi)&&lead.midi>=47)for(let i=warn.notes.length-1;i>=0;i--)if(warn.notes[i].kind==='instrument')warn.notes.splice(i,1);
 warn.notes.unshift({kind:'mix-mode',text:`Modo canción: el fragmento es una mezcla. Se aisló la guitarra principal (${MIX_LO} Hz–${MIX_HI/1000} kHz, voz predominante) y se ignora lo que suena por debajo de ${MIX_LO} Hz. El porcentaje estima el parecido sonoro. El orden también considera la textura de la guitarra y cuánto hay que ajustar la ganancia y el ecualizador.`});
 const leadInfo={share:+lead.share.toFixed(2),midi:Number.isFinite(lead.midi)?Math.round(lead.midi):null,sat:lead.sat,delay:ld.tau?{ms:Math.round(ld.tau*1000),z:+ld.z.toFixed(1),zb:+ld.zb.toFixed(1)}:null};
 return finishSearch({...o,W:{...W,bandW},f,fx,fxEst,src,warn,refined,ranked,mode:'mix',leadInfo});
}
function fxPenalty(fx,fxc,est){
 let p=0;
 if(est.delay&&fxc.delay.score<.5*fx.delay.score)p+=4;
 if(est.reverb&&fxc.reverb.tailRel<fx.reverb.tailRel-8)p+=4;
 return p;
}
export function describeFx(est){
 const out=[];
 if(est.delay)out.push(`Delay ${DELAY_NAMES[est.delay.delay_color??0]} ${est.delay.delay_ms} ms · realimentación ${Math.round(est.delay.delay_feedback*100)} % · mezcla ${Math.round(est.delay.delay_mix*100)} %`);
 if(est.reverb){const r=est.reverb,name=REVERB_NAMES[r.reverb_type]+(r.reverb_fdn_enabled?' (FDN)':'');out.push(`Reverb ${name} · decaimiento ${r.reverb_decay.toFixed(2).replace('.',',')} · mezcla ${Math.round(r.reverb_mix*100)} %`);}
 if(est.mod)out.push(`${['Chorus','Flanger','Phaser','Trémolo'][est.mod.mod_type]} a ${est.mod.mod_rate_hz.toFixed(2).replace('.',',')} Hz`);
 return out;
}

async function refineAmp(c,ref,bank,render,edition,W,check){
 const A=bank.amps[c.a],segs=topSegments(c.mix,LIVE_SEGS);
 const wR=segs.map(k=>c.mix[k]),sR=wR.reduce((a,b)=>a+b,0)||1;for(let i=0;i<wR.length;i++)wR[i]/=sR;
 const cache=new Map(),post=toneMode(c.a)==='post';
 const baseAt=(g,tr)=>{const key=g+'|'+tr;if(!cache.has(key))cache.set(key,(async()=>{
   const y=await render(ampParams(c.a,g,tr,null),{segs});check();
   const live=mixEntry(compactSegs(y,segs.length),wR),pred=interpSegs(A,g,tr);
   return addDelta(mixEntry(pred,c.mix),live,mixEntry(segs.map(k=>pred[k]),wR));})());return cache.get(key);};
 const evalAt=async(g,t)=>{
  g=clamp(+g.toFixed(2),1,12);t=clamp(+t.toFixed(2),0,1);
  const base=await baseAt(g,post?.5:t);
  if(!post)return {...c,g,t,...scanBase(ref,A,base,t,edition,W,bank.sigma)};
  let best=null;for(let k=0;k<=8;k++){const tt=k/8,s=scanBase(ref,A,base,tt,edition,W,bank.sigma);if(!best||s.d<best.d)best={...c,g,t:tt,...s};}
  return best;
 };
 const g0=c.g,up=Math.min(12,g0*1.3),dn=Math.max(1,g0/1.3);
 let pts=await Promise.all([evalAt(dn,c.t),evalAt(g0,c.t),evalAt(up,c.t)]);
 let best=pts.reduce((a,b)=>b.d<a.d?b:a);
 return best;
}
