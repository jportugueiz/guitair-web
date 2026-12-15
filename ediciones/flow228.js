// Vigila la entrega de mediciones, nunca la amplitud de la guitarra.
export function watchInput(){
 let dispose=()=>{}
 function refresh(){
  dispose()
  const a=window.guitairDesktop?.audio
  const ctx=a?.context, node=a?.node, track=a?.stream?.getAudioTracks()[0]
  if(!a?.running||!node||!track)return
  let last=performance.now(), clock=ctx.currentTime, misses=0, previous
  const title=document.querySelector('#engine-status'), detail=document.querySelector('#engine-detail')
  const dot=document.querySelector('#engine-dot')
  if(!title||!detail||!dot)return
  let position=-1, frozen=0
  const reset=()=>{last=performance.now();misses=0;position=-1;frozen=0}
  const meter=e=>{if(e.data?.type==='metrics')last=performance.now()}
  const clear=()=>{
   if(previous&&title.textContent===previous.warning){
    title.textContent=previous.title
    detail.textContent=previous.detail
    dot.className=previous.dot
   }
   previous=null
  }
  const timer=setInterval(()=>{
   if(a.node!==node||a.context!==ctx||!a.running||document.hidden||a.starting){
    reset();clear();return
   }
   const stalled=clock===ctx.currentTime
   clock=ctx.currentTime
   const player=a.playbackPlayer
   frozen=player&&(player.paused||player.currentTime===position)?frozen+1:0
   position=player?.currentTime??-1
   const lost=performance.now()-last>=2500
   if(!lost&&!track.muted&&frozen<4){misses=0;clear();return}
   if(++misses<2)return
   const warning=track.muted?'Entrada interrumpida':!lost?'Salida 7/8 interrumpida':stalled?'Reloj de audio detenido':'Sin mediciones del motor'
   if(!previous)previous={title:title.textContent,detail:detail.textContent,dot:dot.className}
   previous.warning=title.textContent=warning
   dot.className='status-dot error'
   detail.textContent=track.muted?'Comprueba la entrada de tu interfaz.':!lost?'E15 · El motor responde. Revisa la salida 7/8 en Interfaz de audio.':stalled?'E12A · Revisa la salida y la frecuencia en Interfaz de audio.':'E12B · Si no oyes tu guitarra, reinicia desde Interfaz de audio.'
  },750)
  node.port.addEventListener('message',meter)
  document.addEventListener('visibilitychange',reset)
  dispose=()=>{
   clearInterval(timer)
   node.port.removeEventListener('message',meter)
   document.removeEventListener('visibilitychange',reset)
   clear()
   dispose=()=>{}
  }
 }
 window.addEventListener('guitair-audio-state',()=>queueMicrotask(refresh))
 refresh()
}
