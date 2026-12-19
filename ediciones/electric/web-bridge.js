import {ampLevel as ampMonitorLevel} from '../amp-levels.js?v=329';
import {recordedInput} from './electric-profiles.js?v=es335-146';
import {previewLoop} from './amp-preview-loop.js';
// GuitAIr web · reemplaza al motor nativo de Windows por el motor C++ en WebAssembly del navegador.
// Presets: localStorage de este navegador (una clave por edición). Loops: IndexedDB.
import {decodeLoopWav} from './vendor/bap/wav.js';
const fromBase64=raw=>Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
const WEB_ONLY='Disponible en la app de escritorio de GuitAIr. En la versión web el audio, los presets y los loops funcionan en este navegador.';

function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open('guitair-web-loops',1);r.onupgradeneeded=()=>r.result.createObjectStore('loops',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function tx(mode,fn){const db=await openDb();return new Promise((resolve,reject)=>{const t=db.transaction('loops',mode),s=t.objectStore('loops');let out;Promise.resolve(fn(s,v=>{out=v;})).catch(reject);t.oncomplete=()=>resolve(out);t.onerror=()=>reject(t.error);});}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});

function asset(path){
  const url=new URL(path,import.meta.url);
  url.search=new URL(import.meta.url).search;
  return url;
}

async function bytes(url){
  const response=await fetch(url);
  if(!response.ok)throw Error('No se pudo cargar '+new URL(url).pathname);
  return response.arrayBuffer();
}

function wave(chunks,rate){
  let frames=0;
  for(const [left] of chunks)frames+=left.length;
  if(!frames)throw Error('La toma no contiene audio.');
  const data=new ArrayBuffer(44+8*frames),view=new DataView(data);
  function tag(at,name){for(let i=0;i<4;i++)view.setUint8(at+i,name.charCodeAt(i));}
  tag(0,'RIFF');view.setUint32(4,36+8*frames,true);tag(8,'WAVE');tag(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,3,true);view.setUint16(22,2,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*8,true);view.setUint16(32,8,true);
  view.setUint16(34,32,true);tag(36,'data');view.setUint32(40,8*frames,true);
  const output=new Float32Array(data,44);let offset=0;
  for(const [left,right] of chunks)for(let i=0;i<left.length;i++){output[offset++]=left[i];output[offset++]=right[i];}
  return new Blob([data],{type:'audio/wav'});
}

function temporaryUrl(blob){
  const url=URL.createObjectURL(blob);
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  return {url};
}

async function renderPreview(bridge,seconds,params,asBuffer=false){
  params=recordedInput(params);
  const rate=48000,ctx=new OfflineAudioContext(2,seconds*rate,rate);
  if(!ctx.audioWorklet)throw Error('La escucha procesada necesita AudioWorklet y una conexión HTTPS o localhost.');
  bridge.module??=bytes(asset('./pedal-dsp-331electric.wasm?v=331')).then(data=>WebAssembly.compile(data)).catch(e=>{bridge.module=null;throw e;});
  bridge.di??=bytes(asset('./assets/amp-editor/'+bridge.edition+'-di-78.wav')).then(data=>ctx.decodeAudioData(data)).catch(e=>{bridge.di=null;throw e;});
  const [module,di]=await Promise.all([bridge.module,bridge.di,ctx.audioWorklet.addModule(asset('./worklet-331amp.js?v=331'))]);
  if(di.duration+.0001<seconds)throw Error('La pista DI está incompleta.');
  const src=ctx.createBufferSource();src.buffer=previewLoop(ctx,di,seconds,0);
  const dsp=new AudioWorkletNode(ctx,'pedalera-dsp',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{module,channel:0,params,loopSeconds:1}});
  let timer;
  try{
    const ready=new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('El motor no respondió a la prueba.')),30000);
      dsp.port.onmessage=e=>{if(e.data.type==='ready')resolve();};
      dsp.onprocessorerror=()=>reject(Error('Falló el motor DSP del navegador.'));
    });
    src.connect(dsp).connect(ctx.destination);src.start(0,0,seconds);
    const [result]=await Promise.all([ctx.startRendering(),ready]);
    if(asBuffer)return result;
    return wave([[result.getChannelData(0),result.getChannelData(1)]],rate);
  }finally{clearTimeout(timer);src.disconnect();dsp.disconnect();dsp.port.close();}
}

async function startRecording(bridge){
  const audio=window.guitairDesktop?.audio;
  if(!audio?.running||!audio.node)throw Error('Inicia el audio de la pedalera.');
  if(bridge.take)throw Error('Ya hay una grabación activa.');
  const output=audio.ampOutput||audio.node;
  const ctx=audio.context,tap=ctx.createScriptProcessor(4096,2,2),chunks=[];
  // The live WebAssembly node already feeds the speakers. This tap only collects its PCM output.
  let started,timer;
  const ready=new Promise((resolve,reject)=>{
    started=resolve;
    timer=setTimeout(()=>reject(Error('La salida de la pedalera no entregó audio.')),8000);
  });
  tap.onaudioprocess=({inputBuffer})=>{
    chunks.push([inputBuffer.getChannelData(0).slice(),inputBuffer.getChannelData(1).slice()]);
    started();
  };
  bridge.take={chunks,rate:ctx.sampleRate,tap,node:output,micApplied:Boolean(audio.ampOutput)};
  try{
    output.connect(tap);tap.connect(ctx.destination);await ready;
  }catch(error){
    bridge.take=null;tap.onaudioprocess=null;
    try{output.disconnect(tap);}catch{}
    tap.disconnect();throw error;
  }finally{clearTimeout(timer);}
  return {running:true};
}

function stopRecording(bridge){
  const take=bridge.take;
  if(!take)throw Error('No hay una toma en curso.');
  bridge.take=null;take.tap.onaudioprocess=null;
  try{take.node.disconnect(take.tap);}catch{}
  take.tap.disconnect();
  return {...temporaryUrl(wave(take.chunks,take.rate)),micApplied:take.micApplied};
}

export class WebBridge{
  constructor(bootstrap,edition){this.bootstrap=bootstrap;this.edition=edition;this.transition=0;this.web=true;this.renderQueue=Promise.resolve();this.mics=new Map();
    window.addEventListener('guitair-web-metrics',({detail})=>window.dispatchEvent(new CustomEvent('benzai-meters',{detail:{...detail,running:Boolean(window.guitairDesktop?.audio?.running)}})));}
  comparePhrase(params){return renderPreview(this,4,params,true);}
  async makeAmpPreview(context,params){
    const monitorParams=p=>({...recordedInput(p),ampMonitorGain:ampMonitorLevel(p,'electric')});
    if(!context.audioWorklet)throw Error('La escucha en vivo necesita AudioWorklet.');
    this.previewContexts??=new WeakMap();
    if(!this.previewContexts.has(context)){
      const loaded=context.audioWorklet.addModule(asset('./worklet-331amp.js?v=331')).catch(error=>{
        this.previewContexts.delete(context);
        throw error;
      });
      this.previewContexts.set(context,loaded);
    }
    this.module??=bytes(asset('./pedal-dsp-331electric.wasm?v=331')).then(data=>WebAssembly.compile(data)).catch(error=>{
      this.module=null;throw error;
    });
    const [module]=await Promise.all([this.module,this.previewContexts.get(context)]);
    const node=new AudioWorkletNode(context,'pedalera-dsp',{
      numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],
      processorOptions:{module,channel:0,params:monitorParams(params)}
    });
    let closed=false,timeout;
    function close(){
      if(closed)return;
      closed=true;node.port.postMessage({type:'stop'});node.disconnect();node.port.close();
    }
    try{
      await new Promise((resolve,reject)=>{
        timeout=setTimeout(()=>reject(Error('El amplificador en vivo no respondió.')),15000);
        node.port.onmessage=({data})=>{if(data.type==='ready')resolve();};
        node.onprocessorerror=()=>reject(Error('No se pudo iniciar el amplificador en vivo.'));
      });
    }catch(error){close();throw error;}
    finally{clearTimeout(timeout);}
    return {node,close,update(values){
      if(!closed)node.port.postMessage({type:'params',params:monitorParams(values),transitionMs:25});
    }};
  }
  storage(){
    const key='guitair-web-'+this.edition+'-estado-082',memory=new Map(),initial=JSON.stringify(this.bootstrap.document);
    const prefix='guitair-desktop-state';
    const real=k=>k===prefix||k.startsWith(prefix+':')?key+k.slice(prefix.length):k;
    return {
      getItem:k=>{try{const v=localStorage.getItem(real(k));if(v!=null)return v;}catch{}return memory.get(real(k))??(k==='guitair-desktop-state'?initial:null);},
      setItem:(k,v)=>{memory.set(real(k),v);try{localStorage.setItem(real(k),v);}catch{}},
      removeItem:k=>{memory.delete(real(k));try{localStorage.removeItem(real(k));}catch{}},
    };
  }
  sync(method,args){throw new Error(WEB_ONLY);}
  async call(method,args={}){
    if(method==='library_list'){const all=await tx('readonly',(s,done)=>req(s.getAll()).then(done));return (all||[]).filter(r=>r.edition===this.edition).map(({wav,...m})=>m).sort((a,b)=>b.created_at.localeCompare(a.created_at));}
    if(method==='library_save'){
      const bytes=fromBase64(args.wav),info=decodeLoopWav(bytes.buffer);
      const meta={id:crypto.randomUUID().replace(/-/g,''),edition:this.edition,name:String(args.name).slice(0,80),bpm:Number(args.bpm)||120,rate:info.rate,frames:info.samples.length/2,created_at:new Date().toISOString()};
      await tx('readwrite',s=>req(s.put({...meta,wav:new Blob([bytes],{type:'audio/wav'})})));return meta;
    }
    if(method==='library_get'){const r=await tx('readonly',(s,done)=>req(s.get(args.id)).then(done));if(!r)throw new Error('El loop ya no existe en este navegador.');const {wav,...meta}=r;return {...meta,url:URL.createObjectURL(wav)};}
    if(method==='library_remove'){await tx('readwrite',s=>req(s.delete(args.id)));return {removed:true};}
    if(method==='amp_preview'){
      const seconds=Number(args.seconds);
      if(seconds!==8&&seconds!==60)throw Error('La escucha admite 8 o 60 segundos.');
      const params={...window.guitairDesktop.store.params};
      const level=args.audition_level;
      if(Number.isFinite(level)&&level>=-24&&level<=6)params.amp_level_db=Math.min(params.amp_level_db,level);
      const render=this.renderQueue.then(()=>renderPreview(this,seconds,params));
      this.renderQueue=render.then(()=>{},()=>{});
      return temporaryUrl(await render);
    }
    if(method==='amp_preset_mic'){
      const key=JSON.stringify(['guitair-mic',this.edition,args.id,args.version]);
      if(args.mic!==undefined){
        const val=JSON.stringify(args.mic);
        this.mics.set(key,val);try{localStorage.setItem(key,val);}catch{}
      }
      let val=this.mics.get(key);
      if(val===undefined)try{val=localStorage.getItem(key);}catch{}
      return val?JSON.parse(val):null;
    }
    if(method==='record_start')return startRecording(this);
    if(method==='record_stop')return stopRecording(this);
    if(method==='status')return {running:Boolean(window.guitairDesktop?.audio?.running)};
    throw new Error(WEB_ONLY);
  }
}
