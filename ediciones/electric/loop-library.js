import {encodeLoopWav,decodeLoopWav} from './vendor/bap/wav.js';
import {toBase64} from './desktop-bridge.js';
import {prepareLoopExport} from './loop-export.js?v=164'
export class LoopLibrary{
 async list(){return window.desktopBridge.call('library_list');}
 async save(name,data,bpm){return window.desktopBridge.call('library_save',{name,bpm,wav:toBase64(encodeLoopWav(data))});}
 async get(id){const meta=await window.desktopBridge.call('library_get',{id});const data=decodeLoopWav(await(await fetch(meta.url)).arrayBuffer());return {...meta,...data};}
 async remove(id){return window.desktopBridge.call('library_remove',{id});}
}
export function mountLoopLibrary({audio,store,notify}){
  const $=id=>document.getElementById(id),library=new LoopLibrary();let busy=false;
  const status=text=>{$('loop-library-status').textContent=text;};
  async function refresh(){try{const list=await library.list(),selected=$('saved-loops').value;$('saved-loops').replaceChildren(new Option('Selecciona un loop guardado',''));for(const m of list)$('saved-loops').add(new Option(`${m.name} · ${(m.frames/m.rate).toFixed(1)} s · ${m.rate/1000} kHz · ${m.bpm} BPM`,m.id));if(list.some(m=>m.id===selected))$('saved-loops').value=selected;status(`${list.length} loops guardados en GuitAIr. Exporta WAV como respaldo.`);}catch(e){status(e.message);}}
  async function task(fn){if(busy)return;busy=true;for(const id of ['loop-save','loop-load','loop-export','loop-delete','loop-import'])$(id).disabled=true;try{await fn();}catch(e){status(e.message);notify(e.message,'error');}finally{busy=false;for(const id of ['loop-save','loop-load','loop-export','loop-delete','loop-import'])$(id).disabled=false;}}
  const progress=p=>status(`Transfiriendo loop · ${Math.round(p*100)} %`);
  function download(record){const url=URL.createObjectURL(new Blob([encodeLoopWav(record)],{type:'audio/wav'})),a=document.createElement('a');a.href=url;a.download=(record.name||'GuitAIr-loop').replace(/[^\p{L}\p{N} _-]/gu,'_')+'.wav';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $('loop-save').addEventListener('click',()=>task(async()=>{const name=$('loop-save-name').value.trim();if(!name)throw new Error('Escribe un nombre para guardar el loop.');status('Preparando captura del loop…');if(audio.running)await audio.stop();const data=await audio.exportLoop(progress),m=await library.save(name,data,store.params.bpm);await refresh();$('saved-loops').value=m.id;status(`«${name}» guardado y comprobado. El loop queda detenido; pulsa PLAY cuando quieras.`);}));
  $('loop-load').addEventListener('click',()=>task(async()=>{const record=await library.get($('saved-loops').value);if(store.concert)throw new Error('Sal de modo concierto para reemplazar el loop.');if(audio.running)await audio.stop();await audio.importLoop(record,progress);document.getElementById('audio-rate').value=String(record.rate);if($('loop-restore-tempo').checked)store.apply({bpm:record.bpm},'Tempo del loop recuperado');status(`«${record.name}» recuperado. Pulsa PLAY; no se inicia automáticamente.`);}));
  $('loop-export').addEventListener('click',()=>task(async()=>{const id=$('saved-loops').value,record=id?await library.get(id):{...await audio.exportLoop(progress),name:$('loop-save-name').value};
    const result=prepareLoopExport(record,$('loop-protect')?.checked ?? true)
    download(result.record)
    status(result.gain<1
      ? 'WAV exportado con '+(20*Math.log10(result.gain)).toFixed(1)+' dB de ajuste para evitar saturación. Original intacto.'
      : result.peak>1 ? 'WAV original exportado. Supera 0 dBFS y puede saturar al reproducirlo.'
      : 'WAV original exportado sin cambios de nivel.')
    }));
  $('loop-delete').addEventListener('click',()=>task(async()=>{const id=$('saved-loops').value;if(!id)throw new Error('Selecciona un loop guardado.');if(!confirm('¿Eliminar este loop de la biblioteca de GuitAIr? Conserva antes un WAV si lo necesitas.'))return;await library.remove(id);await refresh();}));
  $('loop-import').addEventListener('click',()=>$('loop-import-file').click());
  $('loop-import-file').addEventListener('change',event=>task(async()=>{try{const file=event.target.files[0];if(!file)return;if(file.size>64*1024*1024)throw new Error('WAV demasiado grande.');const data=decodeLoopWav(await file.arrayBuffer()),meta=await library.save(file.name.replace(/\.wav$/i,''),data,store.params.bpm);await refresh();$('saved-loops').value=meta.id;status('WAV importado en la biblioteca. Cárgalo con audio a la misma frecuencia.');}finally{event.target.value='';}}));
  $('loop-refresh').addEventListener('click',refresh);refresh();return {library,refresh};
}
