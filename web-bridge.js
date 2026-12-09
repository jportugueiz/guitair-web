// GuitAIr web · reemplaza al motor nativo de Windows por el motor C++ en WebAssembly del navegador.
// Presets: localStorage de este navegador (una clave por edición). Loops: IndexedDB.
import {decodeLoopWav} from './vendor/bap/wav.js';
const fromBase64=raw=>Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
const WEB_ONLY='Disponible en la app de escritorio de GuitAIr. En la versión web el audio, los presets y los loops funcionan en este navegador.';

function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open('guitair-web-loops',1);r.onupgradeneeded=()=>r.result.createObjectStore('loops',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function tx(mode,fn){const db=await openDb();return new Promise((resolve,reject)=>{const t=db.transaction('loops',mode),s=t.objectStore('loops');let out;Promise.resolve(fn(s,v=>{out=v;})).catch(reject);t.oncomplete=()=>resolve(out);t.onerror=()=>reject(t.error);});}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});

export class WebBridge{
  constructor(bootstrap,edition){this.bootstrap=bootstrap;this.edition=edition;this.transition=0;this.web=true;}
  storage(){
    const key='guitair-web-'+this.edition+'-estado-082',memory=new Map(),initial=JSON.stringify(this.bootstrap.document);
    const real=k=>k==='guitair-desktop-state'?key:k;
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
    if(method==='status')return {running:false};
    throw new Error(WEB_ONLY);
  }
}
