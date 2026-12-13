// Coordinador del buscador de sonido. Carga el catálogo, el DI y el motor publicado,
// reparte renders entre Workers y ejecuta el flujo de análisis-síntesis.
import {runSearch} from './tone-pipeline.js?v=tone-5';
import {bankPlan,excerpt,ampParams,bankFeatures,assembleBank,segmentFeatures,contentSigma,BANK_VERSION,fxTemplatePlan,fxTemplateFeatures,TPL_SEGS,isoPlan,isoEntry,assembleIso,ISO_SECONDS,ISO_SEG} from './tone-search.js?v=tone-5';
import {leadAnalysis} from './tone-lead.js?v=tone-5';
import {describe} from './tone-analysis.js?v=tone-5';
import {calibrate} from './tone-calibrate.js?v=tone-5';
import {parseParamKeys} from './tone-engine.js?v=tone-5';

let ctx=null,cancelled=false;
const post=(type,data={})=>self.postMessage({type,...data});
async function sha256(buf){const d=await crypto.subtle.digest('SHA-256',buf);return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function get(url,kind='json'){const r=await fetch(new URL(url,import.meta.url));if(!r.ok)throw Error('No se pudo cargar '+url+'.');return kind==='json'?r.json():kind==='text'?r.text():r.arrayBuffer();}
// WAV PCM 16/24/32 o float32 → Float32Array mono (primer canal).
export function parseWav(buf){
 const v=new DataView(buf);if(v.getUint32(0,false)!==0x52494646)throw Error('DI de la edición no válido.');
 let p=12,fmt=null;
 while(p+8<=v.byteLength){const id=v.getUint32(p,false),size=v.getUint32(p+4,true);
  if(id===0x666d7420)fmt={format:v.getUint16(p+8,true),channels:v.getUint16(p+10,true),rate:v.getUint32(p+12,true),bits:v.getUint16(p+22,true)};
  else if(id===0x64617461&&fmt){const bytes=fmt.bits/8,n=Math.floor(size/(bytes*fmt.channels)),x=new Float32Array(n);
   for(let i=0;i<n;i++){const o=p+8+i*bytes*fmt.channels;
    x[i]=fmt.format===3?v.getFloat32(o,true):fmt.bits===16?v.getInt16(o,true)/32768:fmt.bits===24?((v.getInt8(o+2)<<16)|(v.getUint8(o+1)<<8)|v.getUint8(o))/8388608:v.getInt32(o,true)/2147483648;}
   if(fmt.rate!==48000)throw Error('El DI de la edición debe estar a 48 kHz.');return x;}
  p+=8+size+(size&1);}
 throw Error('DI de la edición sin datos.');
}
class Pool{
 constructor(n,init){this.free=[];this.queue=[];this.jobs=new Map();this.id=0;this.workers=[];
  this.ready=Promise.all(Array.from({length:n},()=>new Promise((ok,fail)=>{
   const w=new Worker(new URL('./tone-render-worker.js?v=tone-5',import.meta.url),{type:'module'});this.workers.push(w);
   w.onmessage=({data})=>{
    if(data.type==='ready'){this.free.push(w);ok();this.pump();return;}
    const job=this.jobs.get(data.id);if(!job)return;this.jobs.delete(data.id);this.free.push(w);this.pump();
    data.type==='done'?job.ok(data.y):job.fail(Error(data.error));
   };
   w.onerror=e=>fail(Error('El motor de render no arrancó: '+(e.message||'error')));
   w.postMessage({type:'init',...init,di:init.di.slice()});
  })));}
 render(params,opts={}){return new Promise((ok,fail)=>{this.queue.push({params,opts,ok,fail});this.pump();});}
 pump(){while(this.free.length&&this.queue.length){const w=this.free.pop(),j=this.queue.shift(),id=++this.id;this.jobs.set(id,j);w.postMessage({type:'render',id,params:j.params,segs:j.opts.segs,tail:j.opts.tail,seconds:j.opts.seconds,stereo:j.opts.stereo,input:j.opts.input});}}
 close(){this.workers.forEach(w=>w.terminate());}
}
async function cachedBank(hash){
 try{const db=await new Promise((ok,fail)=>{const r=indexedDB.open('guitair-tone-bank',1);r.onupgradeneeded=()=>r.result.createObjectStore('banks');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
  return {db,value:await new Promise(ok=>{const q=db.transaction('banks').objectStore('banks').get(hash);q.onsuccess=()=>ok(q.result||null);q.onerror=()=>ok(null);})};}
 catch{return {db:null,value:null};}
}
// Nombres del motor publicado: no se fijan aquí. Se aceptan los que pase la interfaz y, si no,
// se leen de web-bridge.js (el mismo que carga la pedalera); como último recurso, los nombres base.
async function engineFiles(hint){
 if(hint?.wasm&&hint?.worklet)return hint;
 let wasm='./pedal-dsp.wasm',worklet='./worklet.js';
 try{const src=await get('./web-bridge.js','text');
  const w=src.match(/['"`](\.\/pedal-dsp[\w.-]*\.wasm)/),k=src.match(/['"`](\.\/worklet[\w.-]*\.js)/);
  if(w)wasm=w[1];if(k)worklet=k[1];}catch{}
 return {wasm,worklet};
}
// Comprueba con dos renders que el catálogo coincide con el motor cargado (mismo DI, mismos ajustes).
async function bankMatches(pool,bank){
 const amps=Object.values(bank.amps),pick=[amps[1]||amps[0],amps[Math.floor(amps.length/2)]];let sum=0,worst=0,n=0;
 await Promise.all(pick.map(async A=>{const g=A.gains[4],t=A.tones[Math.floor(A.tones.length/2)];
  const y=await pool.render(ampParams(A.a,g,t,null),{segs:[0,1]}),segs=segmentFeatures(y,2),ref=A.grid[g+'|'+t];
  for(let k=0;k<2;k++){if(!segs[k]||!ref[k])continue;const d=segs[k].L.map((v,i)=>v-ref[k].L[i]).slice(3,24),m=d.reduce((a,b)=>a+b,0)/d.length,e=d.reduce((a,b)=>a+Math.abs(b-m),0)/d.length;sum+=e;worst=Math.max(worst,e);n++;}}));
 return n>0&&sum/n<=.6&&worst<=1.5;
}
async function prepare(edition,hint){
 if(ctx?.edition===edition)return ctx;
 post('progress',{value:.01,text:'Cargando el motor de la pedalera…'});
 const files=await engineFiles(hint);
 const [wasm,workletText,spec,diBuf]=await Promise.all([get(files.wasm,'bin'),get(files.worklet,'text'),get('./parameters.json'),get('./assets/amp-editor/'+edition+'-di.wav','bin')]);
 const keys=parseParamKeys(workletText),module=await WebAssembly.compile(wasm),hash=await sha256(wasm),di=parseWav(diBuf);
 const threads=Math.max(1,Math.min(3,(self.navigator?.hardwareConcurrency||2)));
 const pool=new Pool(threads>3?3:2,{module,keys,defaults:spec.defaults,di:excerpt(di)});
 let bank=null;
 // Escritorio: una interfaz para las tres ediciones (tone-bank-<edición>.json). Web: tone-bank.json por carpeta.
 for(const name of ['tone-bank-'+edition+'.json','tone-bank.json']){try{bank=await get('./assets/amp-editor/'+name);break;}catch{}}
 if(bank&&(bank.version!==BANK_VERSION||bank.edition!==edition))bank=null;
 if(bank&&bank.wasm!==hash&&!(bank.compatible||[]).includes(hash)){
  // Otra versión del motor: si los amplis suenan igual que en el catálogo, se reutiliza.
  post('progress',{value:.03,text:'Comprobando que el catálogo coincide con esta versión del motor…'});
  await pool.ready;if(!(await bankMatches(pool,bank)))bank=null;
 }
 if(!bank){
  const store=await cachedBank(hash+':'+edition+':'+BANK_VERSION);
  bank=store.value;
  if(!bank){
   await pool.ready;const jobs=bankPlan(edition);let done=0;
   const results=await Promise.all(jobs.map(j=>pool.render(ampParams(j.a,j.g,j.t,j.cab),{seconds:16}).then(y=>{done++;post('progress',{value:.02+.9*done/jobs.length,text:'Preparando el catálogo para esta versión del motor ('+done+'/'+jobs.length+'). Solo ocurre una vez.'});return bankFeatures(y);})));
   bank=assembleBank(edition,jobs,results,{wasm:hash});bank.sigma=contentSigma(di);
   try{store.db?.transaction('banks','readwrite').objectStore('banks').put(bank,hash+':'+edition+':'+BANK_VERSION);}catch{}
  }
 }
 await pool.ready;
 // Plantillas de reverb (tipo por su firma): vienen en el catálogo; si el catálogo se regeneró
 // aquí o es de una versión anterior, se renderizan con el motor cargado (una vez por sesión).
 if(!Array.isArray(bank.fx)||!bank.fx.length){
  const jobs=fxTemplatePlan(edition);let done=0;
  bank.fx=(await Promise.all(jobs.map(j=>pool.render(j.params,{segs:TPL_SEGS,stereo:true}).then(y=>{done++;post('progress',{value:.02+.08*done/jobs.length,text:'Preparando las firmas de reverb de este motor ('+done+'/'+jobs.length+')…'});return fxTemplateFeatures(j,y);})))).filter(Boolean);
 }
 ctx={edition,pool,bank,files,di:excerpt(di),hash};return ctx;
}
// Catálogo aislado del modo mezcla: viene en el catálogo. Si el catálogo se regeneró aquí (otro motor),
// se construye una vez, solo cuando hace falta (la primera mezcla), y se guarda con el catálogo.
async function ensureIso(c){
 if(c.bank.iso)return true;
 const jobs=isoPlan(c.edition);let done=0;const L=ISO_SEG*48000;
 const entries=await Promise.all(jobs.map(j=>c.pool.render(ampParams(j.a,j.g,j.t,null),{seconds:ISO_SECONDS}).then(y=>{
  const segs=[];for(let at=0;at+L<=y.length;at+=L){const la=leadAnalysis(y.subarray(at,at+L),{signals:true}),f=la?.harm?describe(la.harm):null;
   segs.push(f?{L:f.ltas.map(v=>v+f.level),e:f.level,env:f.env,spread:f.spread,flat:f.flat,peak:f.peak,crest:f.crest,dyn:f.dyn,sat:la.sat}:null);}
  done++;post('progress',{value:.05+.6*done/jobs.length,text:'Preparando el modo canción para esta versión del motor ('+done+'/'+jobs.length+'). Solo ocurre una vez.'});
  return isoEntry(segs);})));
 c.bank.iso=assembleIso(jobs,entries);
 try{const store=await cachedBank(c.hash+':'+c.edition+':'+BANK_VERSION);store.db?.transaction('banks','readwrite').objectStore('banks').put(c.bank,c.hash+':'+c.edition+':'+BANK_VERSION);}catch{}
 return true;
}
self.onmessage=async({data})=>{
 if(data.type==='cancel'){cancelled=true;return;}
 if(data.type==='calibrate'){
  cancelled=false;
  try{const c=await prepare(data.edition,data.engine);const t0=performance.now();
   post('progress',{value:.2,text:'Midiendo tu guitarra y adaptando el preset…'});
   const r=await calibrate({params:data.params,user:data.samples,edi:c.di,render:(p,x)=>c.pool.render(p,{input:x}),check:()=>{if(cancelled)throw Object.assign(Error('Calibración detenida.'),{cancelled:true});}});
   post('calibrated',{...r,ms:performance.now()-t0});
  }catch(e){post('error',{error:e.cancelled?'Calibración detenida.':(e.message||String(e)),cancelled:!!e.cancelled});}
  return;
 }
 if(data.type!=='analyze')return;
 cancelled=false;
 try{
  const c=await prepare(data.edition,data.engine);
  const t0=performance.now();
  const result=await runSearch({ref:data.samples,side:data.side,stereo:data.stereo,bank:c.bank,edition:data.edition,allowed:data.ids,names:data.names,current:data.current,
   render:(p,o)=>c.pool.render(p,o),cancelled:()=>cancelled,progress:(value,text)=>post('progress',{value,text}),ensureIso:()=>ensureIso(c)});
  post('result',{options:result.options.map(({mix,...o})=>o),warnings:result.warnings,mixture:result.mixture,density:result.density,mode:result.mode,lead:result.analysis.lead,refLufs:result.refLufs,ms:performance.now()-t0});
 }catch(e){post('error',{error:e.cancelled?'Análisis detenido.':(e.message||String(e)),cancelled:!!e.cancelled});}
};
