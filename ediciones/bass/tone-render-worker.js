// Worker de render: una instancia del motor WebAssembly de la pedalera por Worker.
import {OfflineEngine} from './tone-engine.js?v=tone-2';
import {segmentsAudio} from './tone-search.js?v=tone-2';
let engine=null,di=null;
self.onmessage=({data})=>{
 try{
  if(data.type==='init'){engine=new OfflineEngine(data.module,data.keys,data.defaults);di=data.di;self.postMessage({type:'ready'});return;}
  if(data.type==='render'){
   const x=data.segs?segmentsAudio(di,data.segs):di.subarray(0,Math.round((data.seconds||20)*48000));
   const y=engine.render(x,data.params,{tail:data.tail||0});
   self.postMessage({type:'done',id:data.id,y},[y.buffer]);
  }
 }catch(e){self.postMessage({type:'error',id:data.id,error:e.message||String(e)});}
};
