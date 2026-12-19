import {clipPlan,envelope} from './show-clip.js'
import {reference} from './show-reference.js?v=midi327'
export function accompaniment(){
 let ctx,source,gain,pan,version=0
 function stop(){version++;if(source){source.onended=null;source.stop();source.disconnect();source=null}gain?.disconnect();pan?.disconnect()}
 function level(t){if(!ctx)return;pan?.pan.setTargetAtTime((t.pan??0)/100,ctx.currentTime,.02);gain?.gain.setTargetAtTime((t.level??70)/100,ctx.currentTime,.02)}
 async function play(t,offset=0,duration=Infinity){
  stop();if(!t)return
  const token=version
  ctx??=new AudioContext()
  await ctx.resume()
  const requested=ctx.currentTime
  const blob=await reference(t.id)
  if(!blob)throw Error('No se encontró la toma de acompañamiento.')
  const buffer=await ctx.decodeAudioData(await blob.arrayBuffer())
  if(token!==version)return
  const c=clipPlan(t,buffer.duration,offset+duration)
  const elapsed=offset+ctx.currentTime-requested,inside=Math.max(0,elapsed-c.pos)
  if(inside>=c.span)return
  const when=ctx.currentTime+Math.max(0,c.pos-elapsed),env=ctx.createGain()
  env.gain.setValueAtTime(envelope(c,inside),when)
  for(const point of [c.attack,c.span-c.release,c.span]){
   if(point>inside)env.gain.linearRampToValueAtTime(envelope(c,point),when+point-inside)
  }
  gain=ctx.createGain();pan=ctx.createStereoPanner();source=ctx.createBufferSource()
  source.buffer=buffer;source.connect(env).connect(gain).connect(pan).connect(ctx.destination)
  gain.gain.value=(t.level??70)/100;pan.pan.value=(t.pan??0)/100
  const n=source;n.onended=()=>{if(n===source){source=null;n.disconnect();gain.disconnect();pan.disconnect()}}
  n.start(when,c.from+inside,c.span-inside)
 }
 return {play,stop,level}
}
