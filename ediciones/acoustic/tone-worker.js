import {rank} from './tone-analysis.js?v=acoustic-56';
let bank;
self.onmessage=async({data})=>{
 try{
  if(!bank){const r=await fetch('./assets/amp-editor/timbres.json');if(!r.ok)throw Error('Falta el catálogo de timbres.');bank=await r.json();}
  const matches=rank(data.samples,bank,data.edition,data.ids).map(m=>{
   function recipe(setting){
   const [gain,tone,bass,mid,high]=bank.settings[setting];
   return {...bank.base,amp_type:m.id,amp_gain:gain,amp_tone:tone,low_db:bass,mid_db:mid,high_db:high,hp_hz:data.edition==='bass'?30:65,lp_hz:18000,reference_cab_enabled:m.id>=3&&m.id<=25};
   }
   return {...m,name:bank.names[m.id],params:recipe(m.setting),auditions:m.auditionSettings.map(recipe)};
  });
  self.postMessage({matches});
 }catch(e){self.postMessage({error:e.message});}
};
