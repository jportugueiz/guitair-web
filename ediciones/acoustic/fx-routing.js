// Select only the pair explicitly chosen. A named stereo endpoint such as
// "Outputs 7/8" is already mapped by the driver and uses the normal path.
export function routeOutput(ctx,source,pair){
  const sink=ctx.destination
  if(pair!=='78'){source.connect(sink);return}
  if(!(sink.maxChannelCount>=8))throw Error('El navegador no expone ocho salidas. Selecciona AudioBox 7/8 como salida estéreo en el navegador o el sistema y elige «Estéreo del dispositivo» aquí.')
  sink.channelCount=8
  sink.channelInterpretation='discrete'
  const split=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(8)
  source.connect(split)
  split.connect(merge,0,6);split.connect(merge,1,7)
  merge.connect(sink)
}
export function setupRouting(audio,store){
  const $=id=>document.getElementById(id)
  const dialog=$('device-dialog')
  const block=document.createElement('section')
  block.id='fx-routing'
  block.innerHTML='<label class="field-label">Canales de salida<select id="fx-pair"><option value="stereo">Estéreo del dispositivo</option><option value="78">7/8 · interfaz multicanal</option></select></label><p>AudioBox 1818VSL · los audífonos usan 7/8. Si «Salida de audio» ya dice 7/8, deja Estéreo.</p><div><button type="button" class="button subtle" id="fx-listen">Probar salida</button><button type="button" class="button subtle" id="fx-mute">Silenciar GuitAIr 3 s</button></div><p role="status" id="fx-hint">La prueba reproduce dos notas suaves por la salida elegida.</p><p id="fx-path"></p>'
  dialog.querySelector('#device-start').closest('.modal-actions').before(block)
  const style=document.createElement('style')
  style.textContent='#fx-routing{padding:10px 12px;border:1px solid #325565;border-radius:8px;background:#101b24;margin:9px 0;color:#bfd3df;font-size:12px}#fx-routing p{margin:7px 0;line-height:1.4}#fx-routing div{display:flex;gap:8px;flex-wrap:wrap}#fx-routing .button{font-size:12px;padding:8px}#fx-path,#fx-hint{color:#93ebff;overflow-wrap:anywhere}#device-dialog[open]{max-height:94dvh;overflow-y:auto}'
  document.head.append(style)
  const test=$('fx-listen'),mute=$('fx-mute'),hint=$('fx-hint'),pair=$('fx-pair')
  let playing=null,monitored=null,taps=[],splitter=null,until=0,playingTimer
  const format=a=>a<.0001?'—':Math.round(20*Math.log10(a))+' dB'
  const peak=t=>{
    t.node.getFloatTimeDomainData(t.wave)
    let n=0
    for(const s of t.wave)n=Math.max(n,Math.abs(s))
    return t.peak=Math.max(t.peak*.82,n)
  }
  function detach(){
    if(splitter){try{monitored.disconnect(splitter);splitter.disconnect()}catch{}}
    if(taps[2])try{taps[2].source.disconnect(taps[2].node)}catch{}
    monitored=splitter=null;taps=[]
  }
  function check(){
    if(!dialog.open){detach();return}
    mute.disabled=!audio.running||!audio.monitor||performance.now()<until
    if(!audio.running||!audio.source){detach();$('fx-path').textContent='Inicia el audio y vuelve a abrir Interfaz para comprobar la señal.';return}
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
    let note='Toca una nota.'
    if(store.params.bypass)note='BYPASS activo. Desactívalo para oír el procesamiento.'
    else if(ch!==2&&Math.max(l,r)>.003&&(ch?r:l)<Math.max(l,r)*.04)note='Hay señal en el canal '+(ch?1:2)+'. Selecciónalo y pulsa Reiniciar.'
    else if(o>.0003)note='Hay señal a la salida del motor. Prueba silenciarla durante 3 s.'
    else if(Math.max(l,r)>.003)note='Entra señal pero la salida es débil. Revisa la puerta de ruido y el nivel.'
    $('fx-path').textContent=(audio.demoMode?'Toma de prueba':audio.inputInfo?.label||'Entrada')+' · Canal 1 '+format(l)+' · Canal 2 '+format(r)+' · DSP '+format(o)+' · '+note
  }
  new MutationObserver(()=>{clearInterval(playingTimer);check();if(dialog.open)playingTimer=setInterval(check,180)}).observe(dialog,{attributes:true,attributeFilter:['open']})
  mute.onclick=()=>{
    if(!audio.running||!audio.monitor)return
    const t=audio.context.currentTime,g=audio.monitor.gain
    g.cancelScheduledValues(t);g.setValueAtTime(1,t);g.linearRampToValueAtTime(0,t+.02)
    g.setValueAtTime(0,t+3);g.linearRampToValueAtTime(1,t+3.02)
    until=performance.now()+3050;mute.disabled=true
    hint.textContent='GuitAIr en silencio durante 3 s. Si sigues oyendo la guitarra, hay otra ruta de escucha.'
    setTimeout(()=>{if(performance.now()>=until)hint.textContent='Prueba terminada. Si también sonaba durante el silencio, revisa el monitoreo directo o el de otra app.'},3100)
  }
  test.onclick=async()=>{
    if(playing)return
    test.disabled=true
    let ctx
    try{
      ctx=playing=new AudioContext()
      const output=$('output-device').value
      if(output&&output!=='default'){
        if(!ctx.setSinkId)throw Error('Este navegador usa la salida del sistema. Selecciónala en los ajustes de sonido.')
        await ctx.setSinkId(output)
      }
      const pairNode=ctx.createChannelMerger(2)
      routeOutput(ctx,pairNode,pair.value)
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
      hint.textContent='Izquierda y derecha · dos notas. Si no las oyes, revisa la salida seleccionada.'
      await new Promise(resolve=>setTimeout(resolve,1300))
    }catch(e){hint.textContent=e.message}
    finally{await ctx?.close().catch(()=>{});playing=null;test.disabled=false}
  }
  dialog.addEventListener('close',()=>{detach();playing?.close().catch(()=>{})})
}
