// Only preparation owns a reference player. The stage just recalls the section's sound.
export function reference(id,file){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('guitair-show-references',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('files')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('files',file===undefined?'readonly':'readwrite')
   const files=tx.objectStore('files')
   const op=file===undefined?files.get(id):file===null?files.delete(id):files.put(file,id)
   tx.oncomplete=()=>resolve(op.result)
   tx.onabort=()=>reject(tx.error)
   db.close()
  }
 })
}
export async function readScore(file,edition){
 const [reader,mapper]=await Promise.all(['vivo-score','vivo-map'].map(name=>import(new URL('./'+name+'.js?v='+(name==='vivo-score'?'midi327':'vivo-4'),document.baseURI))))
 const score=await reader.parseScore(new Uint8Array(await file.arrayBuffer()),file.name)
 const map=mapper.newMap({score,edition,partId:reader.guessPart(score,edition)})
 const length=map.score.measures.length
 if(!length)throw Error('No hay compases en este archivo.')
 const sections=map.sections.map(s=>({name:s.name,start:s.startMeasure}))
 return {name:map.title,guide:{type:'score',length,bpm:map.info.bpm,track:map.score.partName,score:map.score},sections}
}
// A low-rate amplitude envelope is enough for drawing and rough change points.
// Beat estimate requires distinct, repeating onsets. Do not infer chord names from amplitude.
export async function readAudio(file){
 if(file.size>180*1024*1024)throw Error('Usa una toma de menos de 180 MB.')
 const ctx=new OfflineAudioContext(1,1,24000)
 const buffer=await ctx.decodeAudioData(await file.arrayBuffer())
 if(buffer.duration<2||buffer.duration>1800)throw Error('Usa una toma de entre 2 segundos y 30 minutos.')
 const data=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
 const env=new Float32Array(Math.ceil(buffer.duration*100)),peaks=Array(600).fill(0)
 for(const x of data){
  for(let i=0;i<x.length;i+=240){
   let e=0,peak=0
   for(let j=i;j<Math.min(x.length,i+240);j++){
    e+=x[j]*x[j];peak=Math.max(peak,Math.abs(x[j]))
   }
   const k=Math.floor(i/x.length*600)
   peaks[k]=Math.max(peaks[k],peak);env[i/240]+=Math.sqrt(e/240)
  }
 }
 const max=Math.max(...peaks)
 if(max<.0001)throw Error('La toma está en silencio. Comprueba la entrada de grabación.')
 const onset=env.map((v,i)=>i?Math.max(0,v-env[i-1]):0)
 let best=0,bpm=0
 for(let lag=31;lag<=100;lag++){
  let sum=0,energy=0
  for(let i=lag;i<onset.length;i++){
   const a=onset[i],b=onset[i-lag]
   sum+=2*a*b;energy+=a*a+b*b
  }
  if(sum>best*energy){best=sum/energy;bpm=Math.round(6000/lag)}
 }
 const changes=[]
 for(let i=800;i<env.length-800;i+=50){
  let a=0,b=0
  for(let j=0;j<400;j++){a+=env[i-1-j];b+=env[i+j]}
  if(Math.max(a,b)>max*5&&Math.min(a,b)<Math.max(a,b)*.58)
   changes.push({start:i/100,weight:Math.abs(a-b)})
 }
 const suggestions=[]
 for(const c of changes.sort((a,b)=>b.weight-a.weight)){
  if(suggestions.every(t=>Math.abs(c.start-t)>=10))suggestions.push(c.start)
  if(suggestions.length>=6)break
 }
 return {guide:{type:'audio',length:buffer.duration,bpm:env.length>=800&&best>.24?bpm:0,
  peaks:peaks.map(x=>Math.round(100*Math.sqrt(x/max))),suggestions:suggestions.sort((a,b)=>a-b)},
  sections:[{name:'Intro',start:0}]}
}
export function time(t){
 const n=Math.floor(t*10)
 return Math.floor(n/600)+':'+String(Math.floor(n/10)%60).padStart(2,'0')+'.'+n%10
}
export function timeline(s,position){
 const {guide:g,parts}=s
 const audio=g.type==='audio'
 // onda rellena y simétrica (estilo editor de audio); la vista detallada la redibuja show.js con el audio real
 const peaks=g.peaks?.length?'M0 100'+g.peaks.map((p,i)=>'L'+i+' '+(100-p*.96)).join('')+g.peaks.map((_,i)=>g.peaks.length-1-i).map(i=>'L'+i+' '+(100+g.peaks[i]*.96)).join('')+'Z':''
 const bars=audio?'':Array.from({length:Math.min(100,g.length)},(_,i)=>'M'+Math.round(i*g.length/Math.min(100,g.length))*600/g.length+' 5v190').join('')
 const marks=parts.map((part,index)=>{
  const finish=parts[index+1]?.start??g.length
  const name=String(part.name).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const hue=Math.round(index*137.508)%360
  const geometry='left:'+100*part.start/g.length+'%;width:'+100*(finish-part.start)/g.length+'%;--section-hue:'+hue
  return '<div class="sh-region" style="'+geometry+'"><button type="button" data-act="part:'+index+'" title="'+name+'" aria-label="'+name+'">'+name+'</button></div>'
 }).join('')

 return '<div class="sh-wave"><svg viewBox="0 0 600 200" preserveAspectRatio="none"><path class="'+(audio?'sh-pk':'')+'" d="'+(peaks||bars)+'"/>'+(audio?'<path class="sh-rm" d=""/>':'')+'</svg>'+marks+
 '<b style="left:'+100*position/g.length+'%"></b><input aria-label="Posición de la guía" type="range" min="0" max="'+(audio?g.length:g.length-1)+'" step="'+(audio?.01:1)+'" value="'+position+'"></div>'
}
// Pass only the selected audio to the existing finder. Never start playback or apply a result.
export async function excerpt(file,start,end){
 const ctx=new OfflineAudioContext(1,1,48000)
 const buf=await ctx.decodeAudioData(await file.arrayBuffer())
 const from=Math.round(start*48000),len=Math.min(buf.length-from,Math.round((end-start)*48000),30*48000)
 if(len<96000)throw Error('Elige una sección de al menos dos segundos.')
 const ch=Math.min(2,buf.numberOfChannels),size=len*ch*2
 const raw=new ArrayBuffer(size+44),view=new DataView(raw)
 const label=(i,t)=>[...t].forEach((c,n)=>view.setUint8(i+n,c.charCodeAt(0)))
 const uint=(i,v)=>view.setUint32(i,v,true),short=(i,v)=>view.setInt16(i,v,true)
 label(0,'RIFF');uint(4,36+size);label(8,'WAVEfmt ');uint(16,16);short(20,1);short(22,ch)
 uint(24,48000);uint(28,48000*ch*2);short(32,2*ch);short(34,16);label(36,'data');uint(40,size)
 for(let c=0;c<ch;c++){
  const x=buf.getChannelData(c)
  for(let i=0;i<len;i++)short(44+2*(i*ch+c),Math.round(32767*Math.min(1,Math.max(-1,x[from+i]))))
 }
 return new File([raw],'Referencia de la sección.wav',{type:'audio/wav'})
}

