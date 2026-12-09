import {sectionPresets} from './sections.js';

export const SECTION_DEMO_STEPS=[
  {at:0,text:'Ir a intro',cue:'intro',section:'Intro'},
  {at:8,text:'Grabar loop',cue:'record',loop:'recording'},
  {at:18,text:'Reproducir loop',cue:'play',loop:'playing'},
  {at:27,text:'Ir a estrofa',cue:'verse',section:'Estrofa'},
  {at:35,text:'Ir al coro',cue:'chorus',section:'Coro'},
  {at:42,text:'Añadir capa',cue:'overdub',loop:'overdubbing'},
  {at:49,text:'Reproducir loop',cue:'play',loop:'playing'},
  {at:56,text:'Ir al puente',cue:'bridge',section:'Puente'},
  {at:64,text:'Ir a solo',cue:'solo',section:'Solo'},
  {at:72,text:'Detener loop',cue:'stop',loop:'stopped'}
];
export const SECTION_DEMO_LENGTH=80;

export function mountSectionDemo({store,audio,catalog,voice,getMetrics,notify}){
  const $=id=>document.getElementById(id);let session=null,timer=null,generation=0,busy=false,report=null,recorder=null,chunks=[],recordUrl=null,streamDestination=null;
  const log=text=>{const li=document.createElement('li');li.textContent=text;$('section-demo-log').append(li);li.scrollIntoView?.({block:'nearest'});};
  function muteInput(mute){const gain=audio.sourceGain?.gain;if(gain){gain.cancelScheduledValues(audio.context.currentTime);gain.setTargetAtTime(mute?0:1,audio.context.currentTime,.01);}}
  function capture(){
    if(audio.isNative){recorder=audio.createRecorder(record=>{const a=$('section-demo-audio');a.href=record.url;a.download=record.name;a.hidden=false;});return;}
    if(typeof MediaRecorder==='undefined')return;
    try{streamDestination=audio.context.createMediaStreamDestination();audio.node.connect(streamDestination);chunks=[];
      recorder=new MediaRecorder(streamDestination.stream);recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onstop=()=>{if(chunks.length){if(recordUrl)URL.revokeObjectURL(recordUrl);recordUrl=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));$('section-demo-audio').href=recordUrl;$('section-demo-audio').download='GuitAIr-demo-secciones-loop.webm';$('section-demo-audio').hidden=false;}};recorder.start();
    }catch(e){log('Audio descargable no disponible: '+e.message);recorder=null;}
  }
  async function say(key,token){
    if(!session||generation!==token)return;
    const ctx=audio.context,source=ctx.createBufferSource(),gain=ctx.createGain();gain.gain.value=.28;source.buffer=session.cues[key];source.connect(gain).connect(ctx.destination);if(streamDestination)gain.connect(streamDestination);
    session.speaker=source;await new Promise(resolve=>{source.onended=()=>{gain.disconnect();resolve();};source.start();});
  }
  function restore(s){
    if(store.revision!==s.revision||store.concert)return;
    const previous=s.before.current_preset;
    if(previous&&JSON.stringify(previous.params)===JSON.stringify(s.before.params))store.loadPreset(previous.id,previous.version,store.revision);
    else store.apply(s.before.params,'Restaurar sonido tras demo de secciones',false,store.revision);
  }
  async function stop(reason='Demo detenida.',completed=false){
    if(!session)return;const s=session;session=null;++generation;clearInterval(timer);timer=null;
    try{s.speaker?.stop();}catch{}voice.endDemo();
    if(recorder&&recorder.state!=='inactive'){const r=recorder;await new Promise(resolve=>{r.addEventListener('stop',resolve,{once:true});r.stop();});}
    if(audio.epoch===s.epoch&&audio.demoMode)await audio.stop();
    try{restore(s);}catch(e){notify(e.message,'error');}
    report={kind:'guitair-section-voice-demo',recognition:'Transcripciones programadas de voz sintetizada; no prueba ASR ni micrófono',completed,
      sections:[...s.sections],observed_loop_states:[...s.states],loop_only_peak:s.loopOnlyPeak,loop_only_input_peak:s.loopOnlyInputPeak,
      max_loop_seconds:s.loopSeconds,nonfinite_samples:s.nonfinite,events:s.events,
      checks:{five_sections:s.sections.size===5,recording:s.states.has('recording'),playing:s.states.has('playing'),overdubbing:s.states.has('overdubbing'),stopped:s.states.has('stopped'),
        loop_audible_without_input:s.loopOnlyPeak>1e-4&&s.loopOnlyInputPeak<1e-4,no_nonfinite_samples:s.nonfinite===0},microphone_opened:false};
    report.result=completed&&Object.values(report.checks).every(Boolean)?'PASS':completed?'INCOMPLETE':'CANCELLED';
    $('section-demo-stop').disabled=true;$('section-demo-start').disabled=false;$('section-demo-report').disabled=false;
    $('section-demo-status').textContent=reason+(completed?' · '+report.result+' · parámetros anteriores restaurados si no hubo edición manual.':'');
    $('section-demo-live').textContent=`${s.sections.size}/5 secciones · loop ${s.loopSeconds.toFixed(1)} s · ${report.checks.loop_audible_without_input?'loop solo comprobado':'loop solo sin comprobar'}`;
    streamDestination=null;
  }
  async function perform(step,token){
    const s=session;s.working=true;
    $('section-demo-status').textContent='Voz sintetizada: «'+step.text+'»';log('Voz simulada: '+step.text);
    await say(step.cue,token);if(session!==s||generation!==token)return;
    let result=voice.handle(step.text);if(!result?.ok)throw new Error(result?.error||'No se preparó la orden.');
    await say('confirm',token);if(session!==s||generation!==token)return;
    result=voice.handle('Confirmar cambio');if(!result?.ok)throw new Error(result?.error||'No se confirmó la orden.');
    s.revision=store.revision;
    if(step.section){if(store.currentPreset?.hierarchy.section!==step.section)throw new Error('La sección no coincide con la orden.');s.sections.add(step.section);}
    s.events.push({seconds:audio.context.currentTime-s.started,text:step.text,confirmation:'Confirmar cambio',section:store.currentPreset?.hierarchy.section});
    log('Confirmado · '+(step.section||step.loop));s.working=false;
  }
  function tick(){
    const s=session;if(!s)return;
    if(!audio.running||!audio.demoMode||audio.epoch!==s.epoch)throw new Error('La sesión de audio cambió.');
    if(store.revision!==s.revision||store.concert)throw new Error('Edición manual detectada. Demo detenida conservando tus cambios.');
    const elapsed=audio.context.currentTime-s.started;
    if(elapsed-s.lastTick>.8)throw new Error('La reproducción se interrumpió. Repite la demo.');s.lastTick=elapsed;
    const m=getMetrics()||{};if(m.loop_state)s.states.add(m.loop_state);s.loopSeconds=Math.max(s.loopSeconds,Number(m.loop_seconds)||0);s.nonfinite=Math.max(s.nonfinite,Number(m.nonfinite_samples)||0);
    const loopOnly=elapsed>=23&&elapsed<26;muteInput(loopOnly);
    if(loopOnly&&!s.isolated){s.isolated=Object.fromEntries(['eq_enabled','eq8_enabled','comp_enabled','mod_enabled','delay_enabled','reverb_enabled'].map(k=>[k,store.params[k]]));store.apply(Object.fromEntries(Object.keys(s.isolated).map(k=>[k,false])),'Demo: aislar looper',false,s.revision);s.revision=store.revision;}
    else if(!loopOnly&&s.isolated){store.apply(s.isolated,'Demo: restaurar efectos',false,s.revision);s.revision=store.revision;s.isolated=null;}
    if(loopOnly&&elapsed>=23.3&&m.loop_state==='playing'){s.loopOnlyPeak=Math.max(s.loopOnlyPeak,Number(m.output_peak)||0);s.loopOnlyInputPeak=Math.max(s.loopOnlyInputPeak,Number(m.input_peak)||0);}
    $('section-demo-live').textContent=`${store.currentPreset?.hierarchy.section||'Preparando'} · loop: ${m.loop_state||'esperando motor'} · ${(Number(m.loop_seconds)||0).toFixed(1)} s${loopOnly?' · sólo looper, entrada silenciada':''}`;
    $('section-demo-progress').value=Math.min(1,elapsed/SECTION_DEMO_LENGTH);
    if(!s.working&&s.index<SECTION_DEMO_STEPS.length&&elapsed>=SECTION_DEMO_STEPS[s.index].at){const step=SECTION_DEMO_STEPS[s.index++];perform(step,generation).catch(e=>{notify(e.message,'error');stop(e.message);});}
    if(elapsed>=SECTION_DEMO_LENGTH&&!s.working)stop('Demo completada',true).catch(e=>notify(e.message,'error'));
  }
  $('section-demo-start').addEventListener('click',async()=>{
    if(busy||session)return;busy=true;$('section-demo-start').disabled=true;
    try{
      if(audio.running||audio.starting)throw new Error('Detén el audio actual antes de iniciar esta demo.');if(store.concert)throw new Error('Sal del modo concierto para ejecutar esta demo.');
      report=null;$('section-demo-report').disabled=true;$('section-demo-audio').hidden=true;$('section-demo-log').replaceChildren();
      $('section-demo-status').textContent='Preparando guitarra y órdenes habladas…';
      const keys=[...new Set([...SECTION_DEMO_STEPS.map(s=>s.cue),'confirm'])],buffers=await Promise.all(keys.map(async key=>{const r=await fetch('./assets/demo/voice/'+key+'.wav');if(!r.ok)throw new Error('No se pudo cargar la voz incluida.');return r.arrayBuffer();}));
      const before=store.snapshot();audio.set(store.params);await audio.start({demoUrl:'./assets/demo/acoustic-runway.mp3',demoLoopStart:3.5,channel:2,rate:48000});
      const cues=Object.fromEntries(await Promise.all(keys.map(async(key,i)=>[key,await audio.context.decodeAudioData(buffers[i])])));
      voice.beginDemo(sectionPresets(catalog).map(p=>p.id));
      session={before,revision:store.revision,epoch:audio.epoch,started:audio.context.currentTime,cues,index:0,working:false,lastTick:0,sections:new Set(),states:new Set(),events:[],loopOnlyPeak:0,loopOnlyInputPeak:0,loopSeconds:0,nonfinite:0};++generation;
      capture();$('section-demo-stop').disabled=false;
      timer=setInterval(()=>{try{tick();}catch(e){notify(e.message,'error');stop(e.message).catch(()=>{});}},100);tick();
    }catch(e){if(session)await stop(e.message);else if(audio.demoMode)await audio.stop();notify(e.message,'error');$('section-demo-status').textContent=e.message;$('section-demo-start').disabled=false;}
    finally{busy=false;}
  });
  $('section-demo-stop').addEventListener('click',()=>stop().catch(e=>notify(e.message,'error')));
  $('section-demo-report').addEventListener('click',()=>{if(!report)return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));a.href=url;a.download='GuitAIr-demo-secciones-informe.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  document.addEventListener('visibilitychange',()=>{if(!audio.isNative&&document.hidden&&session)stop('Demo detenida al ocultar la pestaña.').catch(()=>{});});
  window.addEventListener('pagehide',()=>{if(session)stop('Demo detenida al salir.').catch(()=>{});});
  return {stop,getReport:()=>report};
}
