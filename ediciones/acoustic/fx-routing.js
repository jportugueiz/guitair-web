// Select only the pair explicitly chosen. A named stereo endpoint such as
// "Outputs 7/8" is already mapped by the driver and uses the normal path.
export function routeOutput(ctx,source,pair){
  const sink=ctx.destination
  if(pair==='stereo'||pair==null){source.connect(sink);return}
  const end=pair==='78'?8:Number(/^pair-(4|6|10|12|14|16|18|20|22|24|26|28|30|32)$/.exec(pair)?.[1])
  if(!Number.isInteger(end)||!(sink.maxChannelCount>=end))
    throw Error('El dispositivo no expone ese par de salidas. Si el controlador ya ofrece el par por nombre, selecciónalo como dispositivo y usa «Estéreo del dispositivo».')
  sink.channelCount=end
  sink.channelInterpretation='discrete'
  const split=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(end)
  source.connect(split)
  split.connect(merge,0,end-2);split.connect(merge,1,end-1)
  merge.connect(sink)
}
export function setupRouting(audio,store){
  const $=id=>document.getElementById(id)
  const dialog=$('device-dialog')
  const block=document.createElement('section')
  block.id='fx-routing'
  block.innerHTML='<label class="field-label">Canales de salida<select id="fx-pair"><option value="stereo">Estéreo del dispositivo</option><option value="pair-4">3/4 · multicanal</option><option value="pair-6">5/6 · multicanal</option><option value="78">7/8 · multicanal</option><option value="pair-10">9/10 · multicanal</option><option value="pair-12">11/12 · multicanal</option><option value="pair-14">13/14 · multicanal</option><option value="pair-16">15/16 · multicanal</option><option value="pair-18">17/18 · multicanal</option><option value="pair-20">19/20 · multicanal</option><option value="pair-22">21/22 · multicanal</option><option value="pair-24">23/24 · multicanal</option><option value="pair-26">25/26 · multicanal</option><option value="pair-28">27/28 · multicanal</option><option value="pair-30">29/30 · multicanal</option><option value="pair-32">31/32 · multicanal</option></select></label><p>AudioBox 1818VSL · los audífonos usan 7/8. Si «Salida de audio» ya dice 7/8, deja Estéreo.</p><div><button type="button" class="button subtle" id="fx-listen">Probar salida</button><button type="button" class="button subtle" id="fx-audition">Probar efectos 6 s</button><button type="button" class="button subtle" id="fx-mute">Silenciar GuitAIr 3 s</button></div><p role="status" id="fx-hint">Prueba de efectos · una frase limpia y la misma una octava más alta. La guitarra se silencia durante la prueba.</p><p id="fx-path"></p><button hidden type="button" class="button primary" id="fx-channel"></button>'
  dialog.querySelector('#device-start').closest('.modal-actions').before(block)
  const style=document.createElement('style')
  style.textContent='#fx-channel[hidden]{display:none}#fx-routing{padding:10px 12px;border:1px solid #325565;border-radius:8px;background:#101b24;margin:9px 0;color:#bfd3df;font-size:12px}#fx-routing p{margin:7px 0;line-height:1.4}#fx-routing div{display:flex;gap:8px;flex-wrap:wrap}#fx-routing .button{font-size:12px;padding:8px}#fx-path,#fx-hint{color:#93ebff;overflow-wrap:anywhere}#device-dialog[open]{max-height:94dvh;overflow-y:auto}'
  document.head.append(style)
  const test=$('fx-listen'),mute=$('fx-mute'),hint=$('fx-hint'),pair=$('fx-pair')
  let playing=null,monitored=null,taps=[],splitter=null,until=0,playingTimer
  // A short A/B through the *running* processor and monitor. No new capture,
  // no second AudioContext, no preset writes and no uploads.
  const ab=$('fx-audition'),status=hint,fix=$('fx-channel')
  let job=null,afterMute=null,suggestUntil=0
  function routeChanged(){
    return audio.running&&(
      $('input-device').value!==(audio.requestedIn||'')||
      $('output-device').value!==(audio.requestedOut||'')||
      Number($('input-channel').value)!==audio.inputChannel||
      pair.value!==(audio.pair||'stereo'))
  }
  function busy(){
    return !!(window.desktopBridge?.take||store.concert||audio.loopBusy||
      document.querySelector('#loop-state:is(.playing,.recording,.overdubbing)')||
      document.querySelector('[data-vivo-recording="true"],.vivo-recording'))
  }
  function release(j,text){
    if(!j||job!==j)return
    job=null;clearTimeout(j.deadline);clearInterval(j.guard);j.fetch.abort()
    if(j.src){
      j.src.onended=null
      try{j.src.stop()}catch{}
      j.src.disconnect();j.level?.disconnect();j.stereo?.disconnect()
    }
    if(j.modified&&audio.node===j.node&&audio.context===j.ctx&&j.ctx.state!=='closed'){
      // Always give the live controls back, including any change made by MIDI.
      try{j.node.port.postMessage({type:'params',params:audio.params})}finally{
        const t=j.ctx.currentTime
        j.dry.gain.cancelScheduledValues(t)
        j.dry.gain.setValueAtTime(0,t)
        j.dry.gain.linearRampToValueAtTime(j.gain,t+.035)
      }
    }
    for(const [el,disabled] of j.locked)el.disabled=disabled
    ab.textContent='Probar efectos 6 s'
    status.textContent=text
    check()
  }
  function nextPhrase(j,index){
    if(job!==j)return
    if(!audio.running||audio.node!==j.node||!dialog.open||busy()){
      release(j,'Prueba detenida.');return
    }
    try{
      const {ctx,node}=j
      // Select one channel of the same DI at both passes and duplicate into
      // the two input lanes so a channel-2 setup and stereo work identically.
      const src=j.src=ctx.createBufferSource(),level=j.level=ctx.createGain(),stereo=j.stereo=ctx.createChannelMerger(2)
      src.buffer=j.buffer
      level.channelCount=1;level.channelCountMode='explicit'
      src.connect(level);level.connect(stereo,0,0);level.connect(stereo,0,1);stereo.connect(node)
      const t=ctx.currentTime+.12
      level.gain.setValueAtTime(0,ctx.currentTime)
      level.gain.linearRampToValueAtTime(.68,t+.025)
      level.gain.setValueAtTime(.68,t+2.58)
      level.gain.linearRampToValueAtTime(0,t+2.72)
      node.port.postMessage({type:'params',params:{...j.clean,pitch_enabled:!!index,pitch_mix:1,pitch_semitones:12}})
      j.part=index;j.from=t
      status.textContent=index?'2/2 · Misma frase una octava arriba.':'1/2 · Frase limpia. La entrada se reanudará al terminar.'
      src.onended=()=>{
        src.disconnect();level.disconnect();stereo.disconnect();j.src=null
        if(job!==j)return
        if(!index){nextPhrase(j,1);return}
        const detected=j.max.every(v=>v>.0001)
        release(j,detected?'El motor emitió ambas frases. Si las oíste, toca ahora y revisa los canales de entrada. Si no, revisa la salida activa.':'Faltó señal en la salida del motor. Reinicia el audio y comprueba la configuración.')
      }
      src.start(t,4,2.86)
    }catch(e){release(j,e.message)}
  }
  ab.onclick=async()=>{
    if(job){release(job,'Prueba cancelada.');return}
    if(!audio.running||audio.demoMode){status.textContent='Inicia el audio con tu interfaz y vuelve a abrir este panel.';return}
    if(routeChanged()){status.textContent='Primero pulsa Reiniciar para aplicar la entrada y la salida que elegiste.';return}
    if(busy()){status.textContent='Detén la grabación o el looper y sal del modo concierto para probar.';return}
    if(playing||performance.now()<until)return
    clearTimeout(afterMute)
    const j=job={ctx:audio.context,node:audio.node,dry:audio.sourceGain,gain:audio.sourceGain.gain.value,
      part:-1,max:[0,0],fetch:new AbortController(),locked:[]}
    for(const el of dialog.querySelectorAll('select,#refresh-devices,#device-start,#fx-mute,#fx-listen')){
      j.locked.push([el,el.disabled]);el.disabled=true
    }
    status.textContent='Preparando la frase de prueba…';ab.textContent='Cancelar prueba'
    j.deadline=setTimeout(()=>release(j,'Tiempo de espera agotado. Se restauró la entrada.'),25000)
    try{
      const name={electric:'electric-di-78',acoustic:'acoustic-di',bass:'bass-di'}[document.documentElement.dataset.edition]||'electric-di-78'
      const r=await fetch(new URL('./assets/amp-editor/'+name+'.wav',import.meta.url),{signal:j.fetch.signal})
      if(!r.ok)throw Error('No se pudo abrir la toma de prueba.')
      j.buffer=await j.ctx.decodeAudioData(await r.arrayBuffer())
      if(job!==j)return
      if(audio.node!==j.node||!audio.running||!dialog.open||busy()){release(j,'Prueba detenida.');return}
      j.clean={...audio.params,bypass:false,input_gain_db:0,output_gain_db:-6,instrument_voice:0,
        amp_enabled:false,eq_enabled:false,eq8_enabled:false,master_eq31_enabled:false,gate_enabled:false,
        delay_enabled:false,reverb_enabled:false,mod_enabled:false,comp_enabled:false,ir_enabled:false,
        saturation_enabled:false,cab_enabled:false,wah_enabled:false,tuner_mute:false,reverb_fdn_enabled:false,tuner_enabled:false,metro_enabled:false}
      const now=j.ctx.currentTime
      j.modified=true
      j.dry.gain.cancelScheduledValues(now);j.dry.gain.setValueAtTime(j.gain,now)
      j.dry.gain.linearRampToValueAtTime(0,now+.025)
      j.guard=setInterval(()=>{
        if(job===j&&(!dialog.open||busy()||audio.node!==j.node||!audio.running))release(j,'Prueba detenida.')
      },100)
      setTimeout(()=>nextPhrase(j,0),45)
    }catch(e){release(j,e.message)}
  }
  dialog.addEventListener('close',()=>release(job,'Prueba cancelada.'))
  window.addEventListener('pagehide',()=>release(job,'Prueba cancelada.'))
  window.addEventListener('guitair-audio-state',()=>{if(job&&!audio.running)release(job,'Audio detenido.')})

  fix.onclick=()=>{
    if(job||playing||!audio.running||routeChanged()||fix.hidden)return
    if(busy()){hint.textContent='Detén la grabación o el looper antes de reiniciar.';return}
    $('input-channel').value=fix.dataset.ch
    $('device-start').click()
  }
  const format=a=>a<.0001?'—':Math.round(20*Math.log10(a))+' dB'
  const peak=t=>{
    t.node.getFloatTimeDomainData(t.wave)
    let n=0
    for(const s of t.wave)n=Math.max(n,Math.abs(s))
    t.current=n;return t.peak=Math.max(t.peak*.82,n)
  }
  function detach(){
    if(splitter){try{monitored.disconnect(splitter);splitter.disconnect()}catch{}}
    if(taps[2])try{taps[2].source.disconnect(taps[2].node)}catch{}
    monitored=splitter=null;taps=[];suggestUntil=0
  }
  function check(){
    if(!dialog.open){release(job,'Prueba cancelada.');detach();return}
    ab.disabled=!job&&(!audio.running||audio.demoMode||!!playing||performance.now()<until)
    let showFix=false
    mute.disabled=!!job||!!playing||!audio.running||!audio.monitor||performance.now()<until
    if(!audio.running||!audio.source){fix.hidden=true;detach();$('fx-path').textContent='Inicia el audio y vuelve a abrir Interfaz para comprobar la señal.';return}
    if(monitored!==audio.source){
      detach();monitored=audio.source;splitter=audio.context.createChannelSplitter(2)
      monitored.connect(splitter)
      for(let i=0;i<3;i++){
        const node=audio.context.createAnalyser();node.fftSize=4096
        if(i<2)splitter.connect(node,i)
        else audio.ampOutput.connect(node)
        taps.push({node,source:audio.ampOutput,peak:0,wave:new Float32Array(4096)})
      }
    }
    const [l,r,o]=taps.map(peak),ch=audio.inputChannel
    if(job&&job.part>=0&&audio.context.currentTime>job.from+.15)job.max[job.part]=Math.max(job.max[job.part],taps[2].current)
    let note='Toca una nota. Si ambos canales siguen en —, elige tu interfaz en Entrada de audio y reinicia.'
    const mono=audio.inputInfo?.channelCount===1
    if(ch!==2&&Math.max(l,r)>.003&&!job){
      suggestUntil=(ch?r:l)<Math.max(l,r)*.04?performance.now()+6500:0
    }
    if(job)note='Prueba en curso.'
    else if(audio.demoMode)note='Detén la toma e inicia el audio con tu interfaz.'
    else if(routeChanged())note='Selección pendiente. Pulsa Reiniciar para aplicarla.'
    else if(store.params.bypass)note='BYPASS activo. Desactívalo para oír el procesamiento.'
    else if((mono&&ch===1)||performance.now()<suggestUntil){
      const other=ch?1:2
      note=mono?'El navegador solo entrega un canal.':'Hay señal en el canal '+other+'.'
      if(!busy()){
        showFix=true;fix.disabled=!!playing||performance.now()<until
        fix.dataset.ch=String(other-1);fix.textContent='Usar canal '+other+' y reiniciar'
      }
    }
    else if(o>.0003)note='Hay señal a la salida del motor. Prueba silenciarla durante 3 s.'
    else if(Math.max(l,r)>.003)note='Entra señal pero la salida es débil. Revisa la puerta de ruido y el nivel.'
    fix.hidden=!showFix
    $('fx-path').textContent=(audio.demoMode?'Toma de prueba':audio.inputInfo?.label||'Entrada')+' · Canal 1 '+format(l)+' · Canal 2 '+format(r)+' · DSP '+format(o)+' · '+note+(audio.outputNote?' '+audio.outputNote:'')
  }
  new MutationObserver(()=>{clearInterval(playingTimer);check();if(dialog.open)playingTimer=setInterval(check,180)}).observe(dialog,{attributes:true,attributeFilter:['open']})
  mute.onclick=()=>{
    if(job||playing||!audio.running||!audio.monitor)return
    const t=audio.context.currentTime,g=audio.monitor.gain
    g.cancelScheduledValues(t);g.setValueAtTime(1,t);g.linearRampToValueAtTime(0,t+.02)
    g.setValueAtTime(0,t+3);g.linearRampToValueAtTime(1,t+3.02)
    until=performance.now()+3050;mute.disabled=true
    hint.textContent='GuitAIr en silencio durante 3 s. Si sigues oyendo la guitarra, hay otra ruta de escucha.'
    afterMute=setTimeout(()=>{if(performance.now()>=until)hint.textContent='Prueba terminada. Si también sonaba durante el silencio, revisa el monitoreo directo o el de otra app.'},3100)
  }
  test.onclick=async()=>{
    if(playing||job||performance.now()<until)return
    clearTimeout(afterMute)
    test.disabled=true
    const live=audio.running&&!routeChanged()
    let ctx,pairNode
    try{
      ctx=playing=live?audio.context:new AudioContext()
      const output=$('output-device').value
      if(!live&&output&&output!=='default'){
        if(!ctx.setSinkId)throw Error('Este navegador usa la salida del sistema. Selecciónala en los ajustes de sonido.')
        await ctx.setSinkId(output)
      }
      pairNode=ctx.createChannelMerger(2)
      if(live)pairNode.connect(audio.monitor)
      else routeOutput(ctx,pairNode,pair.value)
      await ctx.resume()
      if(!dialog.open)return
      const start=ctx.currentTime+.05
      for(let i=0;i<2;i++){
        const osc=ctx.createOscillator(),g=ctx.createGain(),t=start+i*.56
        osc.frequency.value=i?554.37:440
        g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.038,t+.025)
        g.gain.exponentialRampToValueAtTime(.00001,t+.47)
        osc.connect(g);g.connect(pairNode,0,i);osc.start(t);osc.stop(t+.5)
      }
      hint.textContent=live?'Dos notas por la salida activa de GuitAIr.':'Dos notas por la salida elegida. Inicia o reinicia el audio para aplicarla.'
      await new Promise(resolve=>setTimeout(resolve,1300))
    }catch(e){hint.textContent=e.message}
    finally{pairNode?.disconnect();if(!live)await ctx?.close().catch(()=>{});playing=null;test.disabled=false}
  }
  dialog.addEventListener('close',()=>{detach();if(playing!==audio.context)playing?.close().catch(()=>{})})
}
