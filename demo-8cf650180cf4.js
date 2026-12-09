// Real file input -> original C++ AudioWorklet. No microphone or animated fake meters.
export function mountDemo({audio,store,catalog,notify,soundcheck}){
  const $=id=>document.getElementById(id);let timer=null,guide=null,started=0,lastStage=-1,busy=false;
  const stages=[{at:0,label:'Preparación: reposo digital y guitarra de entrada',changes:{}},
    {at:12,label:'EQ y compresión: controlar ataques y dar cuerpo',changes:{eq_enabled:true,low_db:1.5,mid_db:-1,high_db:.5,comp_enabled:true,comp_threshold_db:-25,comp_ratio:3,comp_makeup_db:2}},
    {at:20,label:'Delay Tape: repeticiones a corchea con puntillo',changes:{delay_enabled:true,delay_mix:.28,delay_feedback:.35,delay_color:1,delay_sync:true,delay_beats:.75,bpm:96}},
    {at:28,label:'Reverb Plate: profundidad con cortes de graves y agudos',changes:{reverb_enabled:true,reverb_type:3,reverb_mix:.25,reverb_hp_hz:180,reverb_lp_hz:6000}},
    {at:36,label:'SOLO: boost y presencia reversibles',action:true}];
  function restore(){const g=guide;guide=null;if(g&&store.revision===g.revision&&!store.concert){try{store.apply(g.before,'Restaurar sonido tras demo',false,g.revision);}catch(e){notify(e.message,'error');}}}
  async function stop(){clearInterval(timer);timer=null;soundcheck.cancel();if(audio.demoMode)await audio.stop();restore();$('demo-status').textContent='Demo detenida. Se restauran los parámetros si no hubo cambios manuales.';$('demo-stop').disabled=true;}
  function tick(){
    if(!audio.running||!audio.demoMode){clearInterval(timer);timer=null;restore();$('demo-stop').disabled=true;$('demo-status').textContent='Demo detenida. Puedes volver a iniciarla sin micrófono.';return;}
    const elapsed=audio.context.currentTime-started;
    if(guide&&(store.revision!==guide.revision||store.concert)){guide=null;$('demo-status').textContent='Cambiaste el sonido: continúas en modo manual, sin más ajustes automáticos.';}
    if(!guide)return;
    let index=stages.findLastIndex(stage=>elapsed>=stage.at);
    if(index!==lastStage){const stage=stages[index];if(Object.keys(stage.changes||{}).length)store.apply(stage.changes,'Demo: '+stage.label,false,guide.revision);if(stage.action)audio.action('SoloOn');guide.revision=store.revision;lastStage=index;$('demo-status').textContent=stage.label;}
    $('demo-progress').value=Math.min(1,elapsed/44);
    if(!guide.noise&&elapsed>.2&&elapsed<1){soundcheck.measureNoise();guide.noise=true;}
    if(!guide.playing&&elapsed>=3.6&&elapsed<4.5){soundcheck.measurePlaying();guide.playing=true;}
    if(elapsed>=44)stop().catch(e=>notify(e.message,'error'));
  }
  async function start(guided){
    if(busy)return;busy=true;$('demo-manual').disabled=$('demo-guided').disabled=true;
    try{
      if(audio.running||audio.starting)throw new Error('Detén el audio actual antes de iniciar la demo.');
      if(guided&&store.concert)throw new Error('Sal del modo concierto para ejecutar la demo guiada.');
      if(guided){guide={before:store.params,revision:store.revision};store.apply({...catalog.defaults,bpm:96},'Preparar demo guiada',false,guide.revision);guide.revision=store.revision;}
      audio.set(store.params);await audio.start({demoUrl:'./assets/demo/acoustic-runway.mp3',demoLoopStart:3.5,channel:2,rate:48000});
      started=audio.context.currentTime;lastStage=-1;$('demo-stop').disabled=false;$('demo-status').textContent=guided?'Demo guiada iniciada: 3,5 s de silencio digital, después guitarra generada.':'Demo manual: cambia los controles y escucha el DSP real. La muestra se repite con pausas.';
      timer=setInterval(()=>{try{tick();}catch(e){stop().catch(()=>{});notify(e.message,'error');}},100);
    }catch(e){restore();notify(e.message,'error');$('demo-status').textContent=e.message;}
    finally{busy=false;$('demo-manual').disabled=$('demo-guided').disabled=false;}
  }
  $('demo-manual').addEventListener('click',()=>start(false));$('demo-guided').addEventListener('click',()=>start(true));$('demo-stop').addEventListener('click',()=>stop().catch(e=>notify(e.message,'error')));
  window.addEventListener('pagehide',()=>{clearInterval(timer);restore();});
}
