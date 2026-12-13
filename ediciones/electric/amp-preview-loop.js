// La escucha corta usa el pasaje 12–20 s. Nunca modificar la DI completa en caché.
export function previewLoop(ctx,source,seconds,offset=12){
 if(seconds!==8)return source;
 const rate=source.sampleRate,start=Math.round(offset*rate),length=seconds*rate;
 const fade=Math.round(.005*rate);
 const loop=ctx.createBuffer(source.numberOfChannels,length,rate);
 for(let ch=0;ch<source.numberOfChannels;ch++){
  const data=loop.getChannelData(ch);
  source.copyFromChannel(data,ch,start);
  for(let i=0;i<fade;i++){
   const k=.5-.5*Math.cos(Math.PI*i/(fade-1));
   data[i]*=k;data[length-1-i]*=k;
  }
 }
 return loop;
}
