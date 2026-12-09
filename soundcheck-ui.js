import {Measurement, SoundcheckSession, BAND_HZ} from './soundcheck.js';

export function mountSoundcheck({store,audio,notify}){
  const $=id=>document.getElementById(id), session=new SoundcheckSession(store);
  let tap=null,timer=null,noise=null,report=null,capture=null,capturedEpoch=null;
  const status=text=>{$('soundcheck-status').textContent=text;};
  const message=text=>{$('soundcheck-message').textContent=text;};
  const busy=value=>{for(const id of ['soundcheck-noise','soundcheck-play'])$(id).disabled=value;};
  const clearProposal=()=>{$('soundcheck-apply').disabled=true;$('soundcheck-ab').disabled=true;session.discard();report=null;$('soundcheck-download').disabled=true;};
  function cancel(text='Prueba cancelada. El sonido se conserva.'){
    clearInterval(timer);timer=null;tap?.close();tap=null;capture=null;noise=null;busy(false);$('soundcheck-play').disabled=true;$('soundcheck-cancel').disabled=true;status(text);$('soundcheck-progress').value=0;
  }
  function showReport(next){
    report=next;const output=$('soundcheck-result');output.replaceChildren();
    const heading=document.createElement('p');heading.textContent=`Reposo ${next.noise.rmsDb.toFixed(1)} dBFS · interpretación ${next.playing.rmsDb.toFixed(1)} dBFS · pico ${next.playing.peakDb.toFixed(1)} dBFS · separación ${next.snrDb.toFixed(1)} dB`;output.append(heading);
    const bands=document.createElement('div');bands.className='soundcheck-bands';
    next.playing.bands.forEach((energy,i)=>{const item=document.createElement('span');const relative=10*Math.log10(Math.max(1e-12,energy)/Math.max(1e-12,...next.playing.bands));item.textContent=`${BAND_HZ[i]>=1000?BAND_HZ[i]/1000+'k':BAND_HZ[i]} Hz: ${relative.toFixed(1)} dB rel.`;bands.append(item);});output.append(bands);
    for(const text of next.warnings){const p=document.createElement('p');p.textContent=text;output.append(p);}
    for(const [key,value] of Object.entries(next.changes)){const p=document.createElement('p');p.className='soundcheck-proposal';p.textContent=`Propuesta: ${key==='low_db'?'Graves':key} ${store.params[key]} → ${value} dB. Se aplicará al EQ de GuitAIr, procesado por el núcleo Benzai.`;output.append(p);}
    $('soundcheck-apply').disabled=!next.usable||!Object.keys(next.changes).length||store.concert;$('soundcheck-download').disabled=false;
  }
  async function measure(stage){
    try{
      if(!audio.running)throw new Error('Pulsa Iniciar audio y selecciona la entrada de tu guitarra.');
      if(store.concert)throw new Error('Sal de modo concierto para preparar ajustes.');
      if(stage==='playing'&&!noise)throw new Error('Mide primero tres segundos de reposo.');
      if(store.params.metro_enabled)throw new Error('Apaga el metrónomo para medir sin contaminar el reposo.');
      session.discard();$('soundcheck-apply').disabled=true;$('soundcheck-ab').disabled=true;$('soundcheck-download').disabled=true;
      if(stage==='noise'){noise=null;report=null;$('soundcheck-result').replaceChildren();}
      tap=audio.createSoundcheckTap();await tap.ready;capturedEpoch=audio.epoch;const revision=store.revision;
      capture={stage,revision,epoch:audio.epoch,measurement:new Measurement(),started:performance.now(),last:performance.now(),duration:stage==='noise'?3000:8000};
      busy(true);$('soundcheck-cancel').disabled=false;message(stage==='noise'?'No toques las cuerdas durante tres segundos.':'Toca ocho segundos como lo harás en el escenario: acordes, arpegios y ataques fuertes.');
      timer=setInterval(()=>{
        try{
          if(document.hidden||!audio.running||audio.epoch!==capture.epoch||store.revision!==capture.revision||performance.now()-capture.last>600)throw new Error('La entrada, el sonido o la pestaña cambiaron. Repite la prueba.');
          capture.last=performance.now();capture.measurement.add(tap.read());const elapsed=performance.now()-capture.started;
          $('soundcheck-progress').value=Math.min(1,elapsed/capture.duration);status(`${stage==='noise'?'Midiendo reposo':'Midiendo interpretación'} · ${Math.max(0,Math.ceil((capture.duration-elapsed)/1000))} s`);
          if(elapsed>=capture.duration){
            const measured=capture.measurement.summary();clearInterval(timer);timer=null;tap.close();tap=null;capture=null;busy(false);$('soundcheck-cancel').disabled=true;
            if(stage==='noise'){noise={summary:measured,revision,epoch:audio.epoch};$('soundcheck-play').disabled=false;status('Reposo medido. Cuando estés listo, pulsa Medir interpretación.');}
            else{const next=session.prepare(noise.summary,measured);next.sample_rate=audio.context.sampleRate;next.input_channel=audio.inputChannel;next.input_source=audio.demoMode?'Runway generated demo / initial digital silence':'live device';if(audio.demoMode)next.warnings.unshift('DEMO: el reposo es silencio digital preparado. Esta separación no mide el ruido ni la relación señal/ruido de una interfaz física.');showReport(next);noise=null;$('soundcheck-play').disabled=true;status('Medición terminada. Revisa el informe antes de aplicar.');message('No se ha modificado tu sonido. El balance espectral orienta la revisión; no define cómo debe sonar una guitarra.');}
          }
        }catch(e){cancel(e.message);notify(e.message,'error');}
      },100);
    }catch(e){notify(e.message,'error');status(e.message);}
  }
  $('soundcheck-noise').addEventListener('click',()=>measure('noise'));
  $('soundcheck-play').addEventListener('click',()=>{if(noise&&(noise.revision!==store.revision||noise.epoch!==audio.epoch)){noise=null;$('soundcheck-play').disabled=true;status('El sonido o la entrada cambiaron: mide de nuevo el reposo.');return;}measure('playing');});
  $('soundcheck-cancel').addEventListener('click',()=>cancel());
  $('soundcheck-apply').addEventListener('click',async()=>{
    $('soundcheck-apply').disabled=true;
    try{
      if(!audio.running||audio.epoch!==capturedEpoch)throw new Error('La entrada cambió o se detuvo. Repite la prueba.');
      session.apply();$('soundcheck-ab').disabled=false;status('B · propuesta aplicada. Puedes comparar o deshacer el ajuste.');
    }catch(e){status(e.message);notify(e.message,'error');}
  });
  $('soundcheck-ab').addEventListener('click',()=>{try{if(!audio.running||audio.epoch!==capturedEpoch)throw new Error('La entrada cambió; comparación cancelada.');const side=session.compare();$('soundcheck-ab').disabled=false;status(`${side} · ${side==='A'?'sonido anterior':'propuesta aplicada'}. Comparación sin igualación automática de volumen.`);}catch(e){$('soundcheck-ab').disabled=true;notify(e.message,'error');}});
  $('soundcheck-download').addEventListener('click',()=>{if(!report)return;const blob=new Blob([JSON.stringify({...report,processing:'GuitAIr C++ / Benzai TPT EQ',audio_recorded:false,standalone:true,analyser:'BAP FFT integrado'},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='GuitAIr-prueba-de-sonido.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
  store.subscribe(()=>{if(session.pending&&session.pending.revision!==store.revision){$('soundcheck-apply').disabled=true;status('El sonido cambió. Repite la medición antes de aplicar.');}if(session.comparison&&session.comparison.revision!==store.revision)$('soundcheck-ab').disabled=true;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&capture)cancel('Medición cancelada al ocultar la pestaña.');});
  window.addEventListener('pagehide',()=>cancel());
  return {measureNoise:()=>measure('noise'),measurePlaying:()=>{if(noise)measure('playing');},cancel:()=>cancel(),};
}
