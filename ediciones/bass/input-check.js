import {captureError,openInput,stopTracks} from './capture-io.js?v=154'
export function isInterface(label){
  return !/loopback|monitor of|webcam|microphone array|matriz de micr|stereo mix|mezcla estéreo|virtual cable/i.test(label)&&
    /\b(?:scarlett|focusrite|clarett|audiobox|1818vsl|presonus|steinberg|ur22|ur44|audient|motu|apogee|apollo|volt [124]|babyface|fireface|u-phoria|umc\d+\w*|irig|guitar link|helix|hx stomp|guitar input|instrument input|entrada de instrumento|usb audio interface)\b/i.test(label)
}
// Measure only the selected capture stream. No recorder, DSP or audible path.
export function inputCheck(audio,refresh,startAudio){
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
  const direct=document.createElement('button')
  direct.id='input-direct';direct.type='button';direct.className='button primary'
  direct.textContent='Conectar C1 a 7/8'
  if(targeted){probe.before(direct);probe.className='button subtle'}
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
  const stop=stopTracks
  function end(j){
    if(!j||task!==j)return
    task=null;clearInterval(j.timer);j.controller.abort()
    if(j.owned)stop(j.stream)
    j.source?.disconnect()
    j.ctx?.close().catch(()=>{})
    for(const [el,value] of j.locks)el.disabled=value
    probe.textContent=title()
    direct.disabled=false
  }
  function cancel(){
    if(task){end(task);reset()}
  }
  let manual=false
  input.addEventListener('change',()=>{manual=true;cancel();reset()})
  if(!targeted){
    const detect=document.createElement('button')
    detect.id='detect-interface';detect.type='button';detect.className='button primary'
    detect.textContent='Detectar interfaz y canal'
    probe.before(detect);probe.className='button subtle'
    detect.onclick=()=>measure(false,true)
  }
  dialog.addEventListener('close',cancel)
  new MutationObserver(()=>{if(!dialog.hasAttribute('open'))cancel()}).observe(dialog,{attributes:true,attributeFilter:['open']})
  window.addEventListener('pagehide',cancel)
  const db=n=>n===0?'silencio':Math.round(20*Math.log10(n))+' dB'
  const available=o=>/audiobox|1818|presonus/i.test(o.text)&&o.value&&!o.disabled
  // Offer the shortcut only for an unambiguous 1818VSL pair.
  const pair1818=(select,rx)=>[...select.options].filter(o=>available(o)&&/1818/i.test(o.text)&&rx.test(o.text))
  function directPair(){
    const out=$('output-device')
    const ins=pair1818(input,/\b1\s*[/&+,–-]\s*2\b/)
    const outs=pair1818(out,/\b7\s*[/&+,–-]\s*8\b/)
    if(ins.length!==1||outs.length!==1)return
    if((input.value&&input.value!==ins[0].value)||(out.value&&out.value!==outs[0].value))return
    return [ins[0],outs[0]]
  }
  if(!targeted&&typeof HTMLMediaElement.prototype.setSinkId==='function'){
    direct.hidden=true
    direct.textContent='PreSonus · Conectar C1 a 7/8'
    direct.title='Baja el volumen de los audífonos y toca mientras se conecta.'
    probe.before(direct)
    const sync=()=>{direct.hidden=!directPair()}
    const observer=new MutationObserver(sync)
    for(const select of [input,$('output-device')]){
      observer.observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']})
      select.addEventListener('change',sync)
    }
    sync()
  }
  probe.onclick=()=>measure(false)
  direct.onclick=()=>measure(true)
  async function measure(connect,detect=false){
    if(task){cancel();return}
    if(audio.starting||audio.stopping){show('Espera a que termine de iniciar o detenerse el audio.');return}
    if(connect&&audio.running){show('Detén el audio activo antes de conectar la PreSonus.',true);return}
    direct.disabled=true
    const j=task={locks:[],controller:new AbortController()}
    const rate=Number($('audio-rate').value)
    use.hidden=true;probe.textContent='Cancelar prueba'
    for(const el of [input,channel,$('audio-rate'),$('device-start'),$('refresh-devices'),$('output-device'),$('fx-pair'),$('audio-latency')]){
      j.locks.push([el,el.disabled]);el.disabled=true
    }
    const valid=()=>task===j&&dialog.hasAttribute('open')
    const fail=msg=>{if(task===j){end(j);show(msg,true)}}
    const step=s=>{if(valid())show(s)}
    const signal=j.controller.signal
    try{
      // Start from the click, but never wait for the output to open before
      // requesting the input. Chromium can analyze without any speaker device.
      const Context=window.AudioContext||window.webkitAudioContext
      const opts={latencyHint:$('audio-latency').value,...(rate?{sampleRate:rate}:{})}
      if('setSinkId' in Context.prototype){
        try{j.ctx=new Context({...opts,sinkId:{type:'none'}})}catch{}
      }
      j.ctx??=new Context(opts)
      j.ctx.resume().catch(()=>{})
      if(detect){
        if(!await refresh({signal,step})||!valid()){fail('E8 · No se pudo actualizar la lista. Repite la detección.');return}
        if(!input.value&&!manual){
          const candidates=[...input.options].filter(o=>o.value&&!o.disabled&&isInterface(o.text))
          const first=candidates.filter(o=>/\b1\s*[/&+,–-]\s*2\b/.test(o.text))
          const unique=candidates.length===1?candidates[0]:first.length===1&&candidates.every(o=>o.text.replace(/\b\d+\s*[/&+,–-]\s*\d+\b/g,'')===first[0].text.replace(/\b\d+\s*[/&+,–-]\s*\d+\b/g,''))?first[0]:null
          if(!unique){fail(candidates.length?'Elige tu interfaz en Entrada de audio y pulsa Probar entrada.':'No pude distinguir tu interfaz del micrófono. Elige la entrada y pulsa Probar entrada.');return}
          input.value=unique.value
        }
      }
      if(connect&&!targeted){
        if(!await refresh({signal,step})||!valid()){fail('E8 · Actualiza las entradas y salidas.');return}
        const pair=directPair()
        if(!pair){fail('E11 · La ruta PreSonus cambió. Revisa la entrada 1/2 y la salida 7/8.');return}
        input.value=pair[0].value
        $('output-device').value=pair[1].value
        $('fx-pair').value='stereo'
        channel.value='0'
      }else if(targeted&&(!input.value||connect)){
        if(!await refresh({signal,step})||!valid()){fail('E8 · Se interrumpió la búsqueda de entradas. Vuelve a probar.');return}
        const devices=[...input.options].filter(available)
        const first=devices.filter(o=>/\b1\s*[/&+,\-–]\s*2\b/.test(o.text))
        const match=first.length===1?first[0]:devices.length===1&&!/\b\d+\s*[/&+,\-–]\s*\d+\b/.test(devices[0].text)?devices[0]:null
        if(!match){
          fail(devices.length?'E2 · Hay varias entradas o falta el par 1/2. Elige la entrada física en la lista y repite.':'E2 · El navegador no identifica una entrada PreSonus. No se probó el micrófono del PC. Elige la entrada en la lista.')
          return
        }
        input.value=match.value
        if(connect){
          const outs=[...$('output-device').options].filter(o=>available(o)&&/\b7\s*[/&+,\-–]\s*8\b/.test(o.text))
          if(outs.length!==1){fail('E11 · No se identificó una salida PreSonus 7/8 única. Revisa la lista de salidas.');return}
          $('output-device').value=outs[0].value
          $('fx-pair').value='stereo'
          channel.value='0'
        }
      }
      if(input.selectedOptions[0]?.disabled){fail('E2 · La entrada está desconectada. Actualiza la lista.');return}
      const id=input.value
      const same=!connect&&audio.running&&!audio.demoMode&&audio.stream&&(id===audio.requestedIn||id&&audio.inputInfo?.deviceId===id)
      j.owned=!same
      const stream=same?audio.stream:await openInput({audio:{deviceId:id?{exact:id}:undefined,channelCount:{ideal:2},...(rate?{sampleRate:{ideal:rate}}:{}),echoCancellation:false,noiseSuppression:false,autoGainControl:false}},{signal,step,name:input.selectedOptions[0]?.text})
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
      // Time the measurement only once audio is available. Detect a stopped
      // audio clock with wall time, independently of any pending resume().
      step('Entrada abierta · '+name+' · esperando las primeras muestras…')
      let last=ctx.currentTime,progress=performance.now(),start=null
      j.timer=setInterval(()=>{
        if(!valid()){cancel();return}
        if(track.readyState==='ended'){fail('E4 · Entrada desconectada · '+name);return}
        const now=ctx.currentTime
        if(now<=last){
          if(performance.now()-progress>8000)fail('E10 · '+name+' se abrió, pero el reloj de audio no avanza. Prueba en una pestaña activa con frecuencia automática.')
          return
        }
        if(start===null)start=now
        last=now;progress=performance.now()
        const [l,r]=meters.map(({a,buf},i)=>{
          a.getFloatTimeDomainData(buf)
          let p=meters[i].peak
          for(const x of buf)p=Math.max(p,Math.abs(x))
          return meters[i].peak=p
        })
        const remaining=5-(now-start)
        const levels=name+' · Entrada '+(info.sampleRate?info.sampleRate+' Hz':'sin frecuencia informada')+' · Prueba '+ctx.sampleRate+' Hz · C1 '+db(l)+(info.channelCount===1?' · mono':' · C2 '+db(r))
        if(connect&&l>.003&&now-start>=.25&&!track.muted&&track.enabled){
          clearInterval(j.timer)
          const detachMeters=()=>{source.disconnect(split);split.disconnect();silent.disconnect()}
          step('Canal 1 '+db(l)+' · sigue tocando mientras se conecta el motor…')
          const liveInput={ctx,stream,source,id,signal,step,detachMeters,accept(){
            j.owned=false;j.source=null;j.ctx=null;end(j)
            show('Canal 1 verificado · salida 7/8')
          }}
          // Ownership transfers only on successful startup. Cancel, close
          // or failure releases the input, including during a delayed start.
          startAudio({liveInput}).then(ok=>{
            if(!ok&&task===j)fail($('device-message')?.textContent?.trim()||'No se pudo conectar. Revisa la entrada 1/2 y la salida 7/8.')
          }).catch(e=>fail(captureError(e)))
          return
        }
        if(remaining>0){show('Toca ahora · '+Math.ceil(remaining)+' s · '+levels);return}
        if(track.muted||!track.enabled){fail('E5 · El navegador indica entrada silenciada · '+levels);return}
        if(connect&&r>.003&&l<=.003){fail('Señal solo en canal 2. Usa «Probar entrada» para seleccionar ese canal.');return}
        const best=connect?l:Math.max(l,r)
        if(best<.0001){fail('E6 · Sin señal antes de los efectos · '+levels);return}
        if(best<.003){fail('E7 · Nivel muy bajo. Revisa el volumen del instrumento y la ganancia de entrada · '+levels);return}
        if(connect){fail('E7 · Señal insuficiente en el canal 1.');return}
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
      fail(captureError(e))
    }
  }
}
