// Measure only the selected capture stream. No recorder, DSP or audible path.
export function inputCheck(audio,refresh){
  const $=id=>document.getElementById(id)
  const dialog=$('device-dialog'),input=$('input-device'),channel=$('input-channel')
  const box=document.createElement('section')
  box.id='input-check'
  box.innerHTML='<div><button type="button" class="button primary" id="input-probe">Probar entrada · 5 s</button> <button type="button" class="button subtle" id="input-use" hidden></button></div><p role="status" id="input-result"></p>'
  input.closest('label').after(box)
  const css=document.createElement('style')
  css.textContent='#input-check{margin:7px 0 12px;padding:10px;background:#0b1922;border:1px solid #345564;border-radius:8px}#input-check div{display:flex;gap:8px;flex-wrap:wrap}#input-check button{font-size:13px;white-space:normal}#input-use[hidden]{display:none}#input-result{margin:8px 0 0;line-height:1.45;color:#a4f3ff;overflow-wrap:anywhere;user-select:text;font-size:13px}#input-check[data-error] p{color:#ffce83}'
  document.head.append(css)
  const probe=$('input-probe'),result=$('input-result'),use=$('input-use')
  const targeted=new URLSearchParams(location.search).get('entrada')==='1818'
  const title=()=>targeted&&!input.value?'Probar PreSonus 1/2 · 5 s':'Probar entrada · 5 s'
  const show=(s,error=false)=>{box.toggleAttribute('data-error',error);result.textContent=s}
  const reset=()=>{
    probe.textContent=title();use.hidden=true
    show('Toca durante la cuenta. Mide antes de los efectos, sin grabar ni enviar audio.')
  }
  const rates=document.createElement('p')
  rates.style.cssText='color:#b0d7ef;margin:6px 0 0;font-size:12px'
  box.append(rates)
  function updateRates(){
    const hz=audio.inputInfo?.sampleRate
    rates.textContent=audio.running&&!audio.demoMode?'Audio activo · Entrada '+(hz?hz+' Hz':'sin frecuencia informada')+' · Motor '+audio.context.sampleRate+' Hz':''
    rates.hidden=!rates.textContent
  }
  window.addEventListener('guitair-audio-state',updateRates)
  new MutationObserver(updateRates).observe(dialog,{attributes:true,attributeFilter:['open']})
  reset()
  let task=null
  const stop=stream=>stream?.getTracks().forEach(t=>t.stop())
  function end(j){
    if(!j||task!==j)return
    task=null;clearInterval(j.timer);clearTimeout(j.timeout)
    if(j.owned)stop(j.stream)
    j.source?.disconnect()
    j.ctx?.close().catch(()=>{})
    for(const [el,value] of j.locks)el.disabled=value
    probe.textContent=title()
  }
  function cancel(){
    if(task){end(task);reset()}
  }
  input.addEventListener('change',()=>{cancel();reset()})
  dialog.addEventListener('close',cancel)
  new MutationObserver(()=>{if(!dialog.hasAttribute('open'))cancel()}).observe(dialog,{attributes:true,attributeFilter:['open']})
  window.addEventListener('pagehide',cancel)
  const db=n=>n===0?'silencio':Math.round(20*Math.log10(n))+' dB'
  const available=o=>/audiobox|1818|presonus/i.test(o.text)&&o.value&&!o.disabled
  probe.onclick=async()=>{
    if(task){cancel();return}
    const j=task={locks:[]}
    const rate=Number($('audio-rate').value)
    use.hidden=true;probe.textContent='Cancelar prueba'
    for(const el of [input,channel,$('audio-rate'),$('device-start'),$('refresh-devices')]){
      j.locks.push([el,el.disabled]);el.disabled=true
    }
    const valid=()=>task===j&&dialog.hasAttribute('open')
    const fail=msg=>{if(task===j){end(j);show(msg,true)}}
    j.timeout=setTimeout(()=>fail('E0 · No se pudo iniciar la medición a tiempo. Comprueba el aviso de permiso del navegador.'),30000)
    try{
      show('Abriendo entrada…')
      j.ctx=new AudioContext(rate?{sampleRate:rate}:{})
      await j.ctx.resume()
      if(!valid())return
      if(targeted&&!input.value){
        if(!await refresh()||!valid()){fail('E1 · No pude listar las entradas. Consulta el aviso de permiso de arriba.');return}
        const devices=[...input.options].filter(available)
        const first=devices.filter(o=>/\b1\s*[/&+,\-–]\s*2\b/.test(o.text))
        const match=first.length===1?first[0]:devices.length===1&&!/\b\d+\s*[/&+,\-–]\s*\d+\b/.test(devices[0].text)?devices[0]:null
        if(!match){
          fail(devices.length?'E2 · Hay varias entradas o falta el par 1/2. Elige la entrada física en la lista y repite.':'E2 · El navegador no identifica una entrada PreSonus. No se probó el micrófono del PC. Elige la entrada en la lista.')
          return
        }
        input.value=match.value
      }
      const id=input.value
      const same=audio.running&&!audio.demoMode&&audio.stream&&(id===audio.requestedIn||id&&audio.inputInfo?.deviceId===id)
      j.owned=!same
      const stream=same?audio.stream:await navigator.mediaDevices.getUserMedia({audio:{deviceId:id?{exact:id}:undefined,channelCount:{ideal:2},...(rate?{sampleRate:{ideal:rate}}:{}),echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
      if(!valid()){if(j.owned)stop(stream);return}
      j.stream=stream
      const track=stream.getAudioTracks()[0],info=track.getSettings?.()||{}
      if(id&&info.deviceId&&id!==info.deviceId){fail('E3 · El dispositivo abierto no coincide con el elegido. Actualiza la lista.');return}
      const name=track.label||input.selectedOptions[0]?.text||'Entrada'
      const ctx=j.ctx,source=j.source=ctx.createMediaStreamSource(stream)
      const split=ctx.createChannelSplitter(2),silent=ctx.createGain()
      silent.gain.value=0;silent.connect(ctx.destination);source.connect(split)
      const meters=[0,1].map(i=>{
        const a=ctx.createAnalyser();a.fftSize=8192;split.connect(a,i);a.connect(silent)
        return {a,buf:new Float32Array(a.fftSize),peak:0}
      })
      const start=ctx.currentTime
      j.timer=setInterval(()=>{
        if(!valid()){cancel();return}
        if(track.readyState==='ended'){fail('E4 · Entrada desconectada · '+name);return}
        const [l,r]=meters.map(({a,buf},i)=>{
          a.getFloatTimeDomainData(buf)
          let p=meters[i].peak
          for(const x of buf)p=Math.max(p,Math.abs(x))
          return meters[i].peak=p
        })
        const remaining=5-(ctx.currentTime-start)
        const levels=name+' · Entrada '+(info.sampleRate?info.sampleRate+' Hz':'sin frecuencia informada')+' · Prueba '+ctx.sampleRate+' Hz · C1 '+db(l)+(info.channelCount===1?' · mono':' · C2 '+db(r))
        if(remaining>0){show('Toca ahora · '+Math.ceil(remaining)+' s · '+levels);return}
        if(track.muted||!track.enabled){fail('E5 · El navegador indica entrada silenciada · '+levels);return}
        const best=Math.max(l,r)
        if(best<.0001){fail('E6 · Sin señal antes de los efectos · '+levels);return}
        if(best<.003){fail('E7 · Nivel muy bajo. Revisa el volumen del instrumento y la ganancia de entrada · '+levels);return}
        const c=info.channelCount===1||l>=r?0:1
        end(j)
        show('Señal detectada · '+levels+' · Comprueba que responde al tocar.')
        use.hidden=false;use.textContent='Usar canal '+(c+1)+' e iniciar audio'
        use.onclick=()=>{
          if(input.value!==id||input.selectedOptions[0]?.disabled){reset();return}
          channel.value=String(c);use.hidden=true;$('device-start').click()
        }
      },65)
    }catch(e){
      const msg={NotAllowedError:'E1 · Acceso a la entrada denegado.',NotFoundError:'E2 · Dispositivo no encontrado.',OverconstrainedError:'E3 · Entrada no disponible.',NotReadableError:'E4 · Windows o el controlador no dejó abrir la entrada. Cierra otras aplicaciones de audio.'}
      fail(msg[e.name]||'E0 · '+e.message)
    }
  }
}
