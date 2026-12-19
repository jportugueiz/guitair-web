export function clipPlan(t, length, section=Infinity){
 const pos=Math.max(0,t.position||0),from=Math.min(length,Math.max(0,t.trimStart||0))
 const end=Math.min(length,t.trimEnd??length)
 const span=Math.max(0,Math.min(end-from,section-pos))
 const a=Math.max(0,t.fadeIn||0),b=Math.max(0,t.fadeOut||0),scale=Math.min(1,span/(a+b||1))
 return {pos,from,span,attack:a*scale,release:b*scale}
}
export function envelope(c,time){
 return Math.max(0,Math.min(1,c.attack?time/c.attack:1,c.release?(c.span-time)/c.release:1))
}
export async function clipMetadata(blob){
 const ctx=new OfflineAudioContext(1,1,24000)
 const buffer=await ctx.decodeAudioData(await blob.arrayBuffer())
 const peaks=Array(160).fill(0)
 for(let c=0;c<buffer.numberOfChannels;c++){
  const data=buffer.getChannelData(c)
  for(let i=0;i<data.length;i+=4){const k=Math.floor(i*160/data.length);peaks[k]=Math.max(peaks[k],Math.abs(data[i]))}
 }
 return {length:buffer.duration,peaks:peaks.map(v=>Math.round(v*1000)/1000)}
}
