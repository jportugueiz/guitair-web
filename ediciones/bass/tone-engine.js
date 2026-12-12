// Motor offline de GuitAIr para el buscador de sonido: instancia el mismo
// pedal-dsp.wasm que la pedalera y procesa bloques de 128 muestras con
// pedal_process, escribiendo los parámetros en la memoria compartida igual que worklet.js.
export function parseParamKeys(workletSource){
 const m=workletSource.match(/const PARAM_KEYS\s*=\s*(\[[\s\S]*?\]);/);
 if(!m)throw Error('No se encontró la lista de parámetros del motor.');
 const body=m[1].replace(/\/\/[^\n]*/g,'');
 return [...body.matchAll(/'([a-z0-9_]+)'/g)].map(v=>v[1]);
}
const wasi={wasi_snapshot_preview1:{fd_close:()=>8,fd_seek:()=>8,fd_write:()=>8,proc_exit:c=>{throw Error('DSP WASI terminó ('+c+').');},environ_sizes_get:()=>0,environ_get:()=>0}};
export const SR=48000;
export class OfflineEngine{
 constructor(module,keys,defaults){
  this.keys=keys;this.defaults=defaults;
  const inst=new WebAssembly.Instance(module,wasi);this.e=inst.exports;this.e._initialize?.();
  if(!this.e.pedal_init(SR,1))throw Error('Frecuencia DSP no compatible.');
  if(this.e.pedal_parameter_count()!==keys.length+5)throw Error('La lista de parámetros no coincide con el motor publicado.');
 }
 // Base neutral: todos los bloques opcionales apagados; el llamador añade la cadena.
 base(){
  const p={...this.defaults};
  for(const k of Object.keys(p))if(k.endsWith('_enabled'))p[k]=false;
  Object.assign(p,{amp_enabled:true,eq_enabled:false,input_gain_db:0,output_gain_db:-18,instrument_voice:0,bypass:false,metro_enabled:false,tuner_enabled:false,delay_sync:false,order:[0,1,2,3,4]});
  return p;
 }
 set(params){
  const e=this.e,P=new Float32Array(e.memory.buffer,e.pedal_parameters(),this.keys.length+5);
  this.keys.forEach((k,i)=>{const v=params[k];P[i]=typeof v==='boolean'?+v:(Number.isFinite(v)?v:P[i]);});
  const order=Array.isArray(params.order)&&params.order.length===5?params.order:[0,1,2,3,4];
  order.forEach((v,i)=>P[this.keys.length+i]=v);
  e.pedal_commit();
 }
 // x: Float32Array mono a 48 kHz. Devuelve la mezcla (L+R)/2.
 render(x,params,{tail=0,gain=1,stereo=false}={}){
  const e=this.e;e.pedal_init(SR,1);
  const full={...this.base(),...params};
  this.set(full);
  const mem=e.memory.buffer,I=new Float32Array(mem,e.pedal_input(),256),O=new Float32Array(mem,e.pedal_output(),256);
  I.fill(0);for(let k=0;k<64;k++)e.pedal_process(128);
  this.set(full);
  for(let k=0;k<64;k++)e.pedal_process(128);
  const n=x.length+Math.round(tail*SR),y=new Float32Array(n),r=stereo?new Float32Array(n):null;
  for(let off=0;off<n;off+=128){
   for(let i=0;i<128;i++){const v=off+i<x.length?x[off+i]*gain:0;I[2*i]=v;I[2*i+1]=v;}
   e.pedal_process(128);
   const m=Math.min(128,n-off);
   if(stereo)for(let i=0;i<m;i++){y[off+i]=O[2*i];r[off+i]=O[2*i+1];}
   else for(let i=0;i<m;i++)y[off+i]=.5*(O[2*i]+O[2*i+1]);
  }
  return stereo?[y,r]:y;
 }
}
