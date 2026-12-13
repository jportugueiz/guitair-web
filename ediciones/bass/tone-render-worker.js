// Worker de render: una instancia del motor WebAssembly de la pedalera por Worker.
import {OfflineEngine} from './tone-engine.js?v=tone-5';
import {segmentsAudio} from './tone-search.js?v=tone-51';
let engine=null,di=null;
self.onmessage=({data})=>{
 try{
  if(data.type==='init'){engine=new OfflineEngine(data.module,data.keys,data.defaults);di=data.di;self.postMessage({type:'ready'});return;}
  if(data.type==='render'){
   // input: toma del usuario (paso «calibra con tu guitarra»); si no, el DI de la edición.
   const x=data.input?data.input:data.segs?segmentsAudio(di,data.segs):di.subarray(0,Math.round((data.seconds||20)*48000));
   const y=engine.render(x,data.params,{tail:data.tail||0,stereo:!!data.stereo});
   self.postMessage({type:'done',id:data.id,y},data.stereo?[y[0].buffer,y[1].buffer]:[y.buffer]);
  }
 }catch(e){self.postMessage({type:'error',id:data.id,error:e.message||String(e)});}
};
