// Seguimiento optativo de la partitura en el MISMO grafo de la pedalera.
// El worker sólo ve la señal de entrada y decide cuándo cambiar. La escena
// completa la recupera show.js por el camino normal del show.
const url=name=>new URL('./vivo-'+name+'.js?v='+(name==='worker'?'oido322':name==='tap'?'pausa325':'vivo-4'),document.baseURI)
const failure=()=>Error('Se interrumpió la entrada. Comprueba el audio y vuelve a activar el seguimiento.')
const nativeTasks=new WeakMap()
function nativeRun(bridge,fn){
 const task=(nativeTasks.get(bridge)||Promise.resolve()).catch(()=>{}).then(fn)
 nativeTasks.set(bridge,task)
 return task
}
export async function followShow({song,index,edition,audio,signal,onChange,onState,onError,rampMs=300}){
 const {guide,parts}=song
 if(!guide?.score?.notes?.length)throw Error('Faltan las notas. Vuelve a vincular la partitura.')
 if(!audio.running||audio.demoMode)throw Error('Para seguir la partitura, conecta tu instrumento e inicia el audio.')
 if(edition==='bass')throw Error('El bajo necesita calibración. Abre Seguimiento con partitura y graba un ensayo.')
 const {newSection,validateMap}=await import(url('map'))
 signal.throwIfAborted()
 const score=structuredClone(guide.score)
 if(guide.bpm>0)score.tempos[0][1]=guide.bpm
 const sections=parts.map(p=>({...newSection(p.name,p.start),transitionMs:Math.max(150,Math.min(2000,rampMs||0))}))
 const map={version:2,edition,title:song.name,score,sections,info:{bpm:score.tempos[0][1]}}
 validateMap(map)
 // El rack y Órbita también pueden variar sin ningún cambio de parámetros base.
 // La posición interna fuerza la notificación incluso con destinos base iguales.
 const targets=parts.map((p,k)=>({...p.sound.params,__part:k}))
 const start=audio.context,worker=new Worker(url('worker'),{type:'module'})
 let last=performance.now()
 const stream=audio.stream
 const track=stream?.getAudioTracks()[0]
 const check=()=>{
  if(!audio.running||audio.context!==start||audio.demoMode||audio.stream!==stream)throw failure()
  if(stream&&(!track||track.readyState!=='live'||!track.enabled||track.muted))throw failure()
 }
 const fail=e=>{if(!signal.aborted)onError(e?.message||'Seguimiento interrumpido. Puedes seguir cambiando a mano.')}
 const watch=setInterval(()=>{try{check();if(performance.now()-last>3000)throw failure()}catch(e){fail(e)}},500)
 signal.addEventListener('abort',()=>{clearInterval(watch);worker.terminate()},{once:true})
 worker.onerror=fail
 worker.onmessage=({data})=>{
  if(signal.aborted)return
  try{
   check()
   if(data.type==='error')throw Error(data.message)
   if(data.type==='state'){last=performance.now();onState(data.st)}
   if(data.type==='commit'&&data.reason!=='salto'){
    const {__part,...params}=data.params
    if(__part!==data.section||!parts[__part])throw Error('El cambio no corresponde a esta canción.')
    onChange(__part,params,data.transitionMs)
   }
  }catch(e){fail(e)}
 }
 function load(sampleRate){
  check()
  worker.postMessage({type:'load',edition,sampleRate,map,targets,initial:targets[index],follower:'armonia',autoAllowed:true})
  if(index)worker.postMessage({type:'cmd',cmd:'saltar',arg:index})
 }
 if(audio.isNative){
  const bridge=audio.bridge
  let timer
  signal.addEventListener('abort',()=>{
   clearTimeout(timer)
   nativeRun(bridge,()=>bridge.call('vivo',{enabled:false,trails:false})).catch(()=>{})
  },{once:true})
  const response=await nativeRun(bridge,()=>bridge.call('vivo',{enabled:true,trails:true}))
  if(signal.aborted)return
  const rate=response.sample_rate
  let cursor=response.cursor
  load(rate)
  const pull=async()=>{
   try{
    const r=await bridge.call('vivo_di',{cursor})
    if(signal.aborted)return
    check()
    if(r.sample_rate!==rate||r.cursor!==cursor+r.frames||r.frames<0||r.frames>16384)throw failure()
    if(r.frames){
     const bytes=atob(r.data)
     if(bytes.length!==4*r.frames)throw failure()
     const data=new Uint8Array(bytes.length)
     for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i)
     worker.postMessage({type:'audio',samples:new Float32Array(data.buffer)},[data.buffer])
    }
    cursor=r.cursor
    if(!signal.aborted)timer=setTimeout(pull,25)
   }catch(e){fail(e)}
  }
  pull()
 }else{
  const source=audio.sourceGain||audio.source
  if(!source||!start?.audioWorklet)throw failure()
  await start.audioWorklet.addModule(url('tap'))
  if(signal.aborted)return
  load(start.sampleRate)
  const tap=new AudioWorkletNode(start,'guitair-vivo-tap',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],
    channelCount:2,channelCountMode:'explicit',channelInterpretation:'discrete',processorOptions:{channel:audio.inputChannel===1?1:0,virtual:!stream}})
  const mute=start.createGain(),pipe=new MessageChannel()
  signal.addEventListener('abort',()=>{
   tap.port.postMessage({type:'stop'})
   try{source.disconnect(tap)}catch{}
   tap.disconnect();mute.disconnect()
  },{once:true})
  tap.onprocessorerror=fail
  mute.gain.value=0
  worker.postMessage({type:'port',port:pipe.port2},[pipe.port2])
  tap.port.postMessage({type:'port',port:pipe.port1},[pipe.port1])
  source.connect(tap)
  tap.connect(mute).connect(start.destination)
 }
}
