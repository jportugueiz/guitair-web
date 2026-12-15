// Browser media promises can remain pending. Unwind the caller on cancel
// or timeout and release any device granted after the request expired.
export function bounded(promise,ms,message,signal,discard){
  return new Promise((resolve,reject)=>{
    let done=false
    const finish=(callback,value)=>{
      if(done)return
      done=true
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      callback(value)
    }
    const abort=()=>finish(reject,new DOMException('Prueba cancelada.','AbortError'))
    const timer=setTimeout(()=>finish(reject,new Error(typeof message==='function'?message():message)),ms)
    if(signal?.aborted)abort()
    else signal?.addEventListener('abort',abort,{once:true})
    Promise.resolve(promise).then(value=>{
      if(done){discard?.(value);return}
      finish(resolve,value)
    },error=>finish(reject,error))
  })
}
export const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop())

export async function openInput(constraints,{signal,step=()=>{},name='la entrada'}={}){
  signal?.throwIfAborted?.()
  const media=navigator.mediaDevices
  if(!media?.getUserMedia)throw Error('E1 · Abre el enlace HTTPS directamente en el navegador.')
  // A permission hint is advisory. Never wait for it to ask for the input.
  let permission
  step('Abriendo '+name+'… Si aparece una solicitud de acceso, pulsa Permitir.')
  let waiting=true
  try{
    navigator.permissions?.query({name:'microphone'}).then(status=>{
      if(!waiting||signal?.aborted)return
      permission=status
      if(status.state==='granted')step('Abriendo '+name+' · permiso concedido…')
      if(status.state==='prompt')step('Autoriza el micrófono en el aviso de esta pestaña para medir '+name+'.')
    }).catch(()=>{})
    const timeout=()=>{
      if(permission?.state==='prompt')return 'E9 · Permiso pendiente. Responde al aviso del navegador y repite la prueba.'
      if(permission?.state==='denied')return 'E1 · Acceso bloqueado. Permite el micrófono para este sitio.'
      return 'E9 · No se pudo abrir '+name+' a tiempo. '+(permission?.state==='granted'?'Permiso concedido. ':'')+'Cierra otras pestañas o aplicaciones que usen la interfaz y reintenta.'
    }
    const stream=await bounded(media.getUserMedia(constraints),25000,timeout,signal,stopTracks)
    try{
      if(signal?.aborted)throw new DOMException('Prueba cancelada.','AbortError')
      const expected=constraints.audio?.deviceId?.exact
      const track=stream.getAudioTracks()[0]
      if(!track||track.readyState==='ended')throw Error('E4 · La entrada se desconectó al iniciar. Vuelve a elegirla.')
      const actual=track.getSettings?.()?.deviceId
      if(expected&&actual&&!(Array.isArray(expected)?expected:[expected]).includes(actual))
        throw Error('E3 · Se abrió otra entrada. Actualiza la lista y vuelve a elegir tu interfaz.')
      return stream
    }catch(error){stopTracks(stream);throw error}
  }finally{waiting=false}
}

export async function listDevices(options={}){
  const {signal,step=()=>{}}=options
  if(!navigator.mediaDevices?.enumerateDevices)return {inputs:[],outputs:[]}
  const list=()=>{
    signal?.throwIfAborted?.()
    step('Buscando entradas y salidas…')
    return bounded(navigator.mediaDevices.enumerateDevices(),8000,'E8 · El navegador no devolvió la lista de dispositivos. Mantén la pestaña visible y vuelve a probar.',signal)
  }
  let all=await list()
  if(!all.some(d=>d.kind==='audioinput'&&d.label)&&navigator.mediaDevices.getUserMedia){
    // Some browsers only reveal labels while an authorized track is open.
    const probe=await openInput({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}},
      {...options,name:'el acceso para identificar los dispositivos'})
    try{all=await list()}finally{stopTracks(probe)}
  }
  const inputs=all.filter(d=>d.kind==='audioinput'),outputs=all.filter(d=>d.kind==='audiooutput')
  if(!outputs.length)outputs.push({deviceId:'',label:'Salida del sistema',kind:'audiooutput'})
  return {inputs,outputs}
}

export function captureError(error){
  const messages={
    NotAllowedError:'E1 · Acceso a la entrada denegado. Revisa el permiso de micrófono para este sitio.',
    NotFoundError:'E2 · El navegador no encuentra la entrada.',
    OverconstrainedError:'E3 · La entrada elegida ya no está disponible.',
    NotReadableError:'E4 · No se pudo abrir la entrada. Cierra otras aplicaciones que usen la interfaz.',
    AbortError:'E4 · Se interrumpió la apertura del dispositivo.'
  }
  return messages[error?.name]||error?.message||'Error al abrir la entrada.'
}
