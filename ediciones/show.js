import {clipPlan,clipMetadata} from './show-clip.js'
import {accompaniment} from './accompaniment.js'
import {reference,readAudio,readScore,excerpt,timeline,time} from './show-reference.js?v=midi327'
import {followShow} from './show-follow.js?v=pausa325'
import {formatShowTime,parseShowTime,saveShowMark} from './show-marks.js'
// Manual shows run in the pedalboard's own audio graph, without a score or second input.
const fx={
 gate:'Puerta', saturation:'Drive',wah:'Wah',pitch:'Pitch',amp:'Ampli',cab:'Cabina',
 eq:'EQ',comp:'Compresor',mod:'Chorus',delay:'Delay',reverb:'Reverb',solo:'Boost'
}
const sequence=['eq','comp','mod','delay','reverb']
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t,on=false,attrs='')=>'<button type="button" data-act="'+a+'" '+(on?'class="lit" ':'')+attrs+'>'+esc(t)+'</button>'
const num=i=>String(i+1).padStart(2,'0')
const move=(arr,i,j)=>{if(i>=0&&j>=0&&j<arr.length)arr.splice(j,0,arr.splice(i,1)[0])}
const copy=v=>JSON.parse(JSON.stringify(v))
export function mountShow({store,audio,rack,apply,notify,syncFactory}){
 const edition=document.documentElement.dataset.edition
 const key='guitair.shows.v1.'+edition
 document.querySelector('#vivo-link')?.setAttribute('hidden','')
 const launch=document.createElement('button')
 launch.id='prepare-show';launch.type='button';launch.className='button';launch.textContent='PREPARAR SHOW'
 launch.setAttribute('aria-haspopup','dialog')
 document.querySelector('.header-actions').prepend(launch)
 const d=document.createElement('dialog')
 d.id='bz-show';d.setAttribute('aria-label','Preparar show')
 document.body.append(d)
 const $=s=>d.querySelector(s)
 let db,raw,si=0,pi=0,stage=false,editing=false,live,drag=-1,original
 const show=()=>db.shows[db.active],song=()=>show()?.songs[si],part=()=>song()?.parts[pi]
 const info=(t,showLimit=stage)=>{
  const warning=showLimit&&rack?.limitNotice?.()
  const label=warning&&t?warning+' \u00b7 '+t:warning||t
  const node=$('.sh-info')
  if(node.textContent!==label)node.textContent=label
 }
 function save(){
  try{
   if(localStorage.getItem(key)!==raw)throw Error('El repertorio cambió en otra pestaña. Cierra y vuelve a abrir el show.')
   const value=JSON.stringify(db)
   localStorage.setItem(key,value);raw=value
  }catch(e){
   db=raw?JSON.parse(raw):{shows:[],active:0};si=pi=0
   if(e.name==='QuotaExceededError'||e.message?.includes('Archivo de configuración demasiado grande'))
    throw Error('No hay espacio para guardar este cambio. Conservamos la versión anterior del show.')
   throw e
  }
 }
 const backing=accompaniment()
 function hearBacking(p,offset=0){
  const s=song(),idx=s.parts.indexOf(p),limit=s.parts[idx+1]?.start??s.guide?.length
  const duration=s.guide?.type==='audio'&&Number.isFinite(limit)?limit-p.start-offset:Infinity
  if(duration<=0){backing.stop();return}
  backing.play(p.backing,offset,duration).catch(e=>info(e.message))
 }
 function backingPanel(p){
  const t=p.backing
  return '<section class="sh-backing"><strong>Acompañamiento</strong> '+btn('recordBacking','Grabar guitarra')+' <label class="button">Importar toma<input id="sh-import-backing" type="file" accept="audio/*" hidden></label>'+
   (t?'<p>'+esc(t.name)+'</p>'+btn('hearBacking','Escuchar toma')+btn('stopBacking','Detener')+
   mixDial('level','Volumen',t.level??70)+mixDial('pan','Paneo',t.pan??0)+btn('centerBacking','Centrar')+clipEditor(t):'')+'</section>'
 }
 function mixDial(key,label,value){
  const min=key==='pan'?-100:0
  const deg=-135+270*(value-min)/(100-min)
  const display=key==='pan'?panName(value):value+' %'
  return '<label class="sh-mixdial" style="--rotation:'+deg+'deg">'+label+'<span class="sh-dialface"><input type="range" data-mix="'+key+'" min="'+min+'" max="100" value="'+value+'" aria-label="'+label+' de acompañamiento" aria-valuetext="'+display+'"></span><output>'+display+'</output></label>'
 }
 // Zoom con la rueda: Ctrl (o ⌘) + rueda, o pellizco en el touchpad, sobre la secuencia o la pista de guitarra.
 // Acerca alrededor del punto que está bajo el mouse, sin mover el cursor de reproducción.
 let wheelBusy=false
 d.addEventListener('wheel',e=>{
  const area=e.target.closest('.sh-wave,.sh-gtr');if(!area||!(e.ctrlKey||e.metaKey))return
  const s=song(),g=s?.guide;if(!g||g.type!=='audio')return
  e.preventDefault();if(wheelBusy)return;wheelBusy=true
  requestAnimationFrame(()=>{wheelBusy=false
   const slider=$('.sh-wave input');if(!slider)return
   const left=+slider.min,span=+slider.max-left,r=area.getBoundingClientRect(),frac=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))
   const at=left+frac*span,next=Math.max(.05,Math.min(g.length,span*Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.012)))
   const nl=Math.max(0,Math.min(g.length-next,at-frac*next))
   zoomSpans.set(s,next>=g.length-1e-6?0:next)
   const sel=$('#sh-zoom');if(sel){let o=[...sel.options].find(x=>Math.abs(+x.value-(zoomSpans.get(s)||0))<1e-6)
    if(!o){o=sel.querySelector('option[data-libre]')||sel.appendChild(Object.assign(document.createElement('option'),{}));o.dataset.libre='1';o.value=String(next);o.textContent=next>=1?next.toFixed(1).replace('.',',')+' s':Math.round(next*1000)+' ms'}
    sel.value=o.value}
   frameWave(s,nl+next/2)
   const sl=$('.sh-wave input'),L=+sl.min,S=+sl.max-L
   $('.sh-wave b').style.left=100*(cursor-L)/S+'%';paintLane(L,S,cursor)
  })
 },{passive:false})
 d.addEventListener('pointerdown',e=>{
  const input=e.target.closest('input[data-mix]')
  if(!input||e.button!==0)return
  e.preventDefault();input.focus();input.setPointerCapture(e.pointerId)
  const y=e.clientY,start=+input.value
  const move=ev=>{
   const delta=(y-ev.clientY)*(+input.max-input.min)/(ev.shiftKey?800:160)
   input.value=Math.round(start+delta);input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  const end=()=>{
   input.removeEventListener('pointermove',move)
   input.dispatchEvent(new Event('change',{bubbles:true}))
  }
  input.addEventListener('pointermove',move)
  input.addEventListener('lostpointercapture',end,{once:true})
 })
 function sectionSeconds(){
  const s=song()
  return s.guide?.type==='audio'?end(s,pi)-part().start:Infinity
 }
 function clipEditor(t){
  if(!t.length)return btn('loadClip','Editar toma')
  const section=sectionSeconds(),c=clipPlan(t,t.length,section)
  const total=Number.isFinite(section)?section:Math.max(t.length*2,c.pos+t.length,1)
  const field=(k,label,v,max)=>'<label>'+label+' (s)<input type="number" data-clip="'+k+'" min="0" max="'+max+'" step="0.001" value="'+Number(v.toFixed(3))+'"></label>'
  const bars=(t.peaks||[]).map((v,i)=>'M'+i+' '+(20-19*Math.sqrt(v))+'v'+(38*Math.sqrt(v))).join('')
  const viewStart=160*c.from/t.length,viewWidth=Math.max(.001,160*c.span/t.length)
  return '<details class="sh-clip"><summary>Editar toma</summary><div class="sh-clip-track" data-span="'+total+'"><button type="button" class="sh-clip-body" aria-label="Mover toma" style="left:'+100*c.pos/total+'%;width:'+100*c.span/total+'%"><svg viewBox="'+viewStart+' 0 '+viewWidth+' 40" preserveAspectRatio="none"><path d="'+bars+'"/></svg></button></div>'+
  field('position','Entrada en la sección',c.pos,Number.isFinite(section)?section:86400)+field('trimStart','Desde la toma',c.from,t.length)+field('trimEnd','Hasta',t.trimEnd??t.length,t.length)+field('fadeIn','Fade in',c.attack,c.span)+field('fadeOut','Fade out',c.release,c.span)+'</details>'
 }
 function editClip(k,v){
  const t=part().backing,next={...t,[k]:v}
  if(!Number.isFinite(v)||v<0||v>86400||!(clipPlan(next,t.length,sectionSeconds()).span>.0004))throw Error('Deja al menos un milisegundo de toma dentro de la sección.')
  if((next.trimEnd??t.length)>t.length+.0005)throw Error('La salida supera la duración de la toma.')
  backing.stop();t[k]=v;save();draw();$('.sh-clip').open=true
 }
 d.addEventListener('pointerdown',e=>{
  const clip=e.target.closest('.sh-clip-body');if(!clip)return
  const lane=clip.parentElement,start=e.clientX,pos=part().backing.position||0,span=+lane.dataset.span
  const len=clipPlan(part().backing,part().backing.length,sectionSeconds()).span
  const position=x=>Math.max(0,Math.min(span-.001,pos+(x-start)*span/lane.clientWidth))
  clip.setPointerCapture(e.pointerId)
  clip.onpointermove=ev=>{const v=position(ev.clientX);clip.style.left=100*v/span+'%';clip.style.width=100*Math.min(len,span-v)/span+'%';d.querySelector('[data-clip=position]').value=v.toFixed(3)}
  clip.onpointerup=ev=>{clip.onpointermove=null;safe(()=>editClip('position',+position(ev.clientX).toFixed(3)))}
  clip.onpointercancel=()=>{draw();$('.sh-clip').open=true}
 })
 function panName(n){return n===0?'Centro':Math.abs(n)+' % '+(n<0?'izquierda':'derecha')}
 async function attachBacking(file,p){
  if(!file)return
  const id=crypto.randomUUID(),old=p.backing
  const meta=await clipMetadata(file)
  await reference(id,file)
  try{p.backing={...meta,id,name:file.name,pan:0,level:70};save()}catch(e){p.backing=old;await reference(id,null);throw e}
  draw('Toma guardada en '+p.name+'.')
 }
 d.addEventListener('input',e=>{
  const k=e.target.dataset.mix
  if(!['pan','level'].includes(k)||!part()?.backing)return
  const t=part().backing;t[k]=Number(e.target.value);backing.level(t)
  const input=e.target,label=input.closest('.sh-mixdial'),display=k==='pan'?panName(t.pan):t.level+' %'
  label.style.setProperty('--rotation',(-135+270*(t[k]-input.min)/(input.max-input.min))+'deg');label.querySelector('output').textContent=display;input.setAttribute('aria-valuetext',display)
 })
 d.addEventListener('change',e=>{
  if(e.target.dataset.clip){safe(()=>editClip(e.target.dataset.clip,e.target.valueAsNumber));return}
  if(e.target.dataset.mix)safe(save)
  if(e.target.id==='sh-import-backing'){const p=part(),file=e.target.files[0];run(()=>attachBacking(file,p))}
 })
 function capture(){
  const params=store.params
  // Master correction belongs to the room, not to the song.
  for(const k of Object.keys(params))if(k.startsWith('master_eq31_'))delete params[k]
  return {params,layout:window.guitairPedalLayout?.read(),rack:rack?.read(),mic:audio.micSettings?.(),solo:audio.running&&document.querySelector('#solo-button')?.getAttribute('aria-pressed')==='true',
   amp:document.querySelector('[data-pedal="amp"] select option:checked')?.textContent||document.querySelector('[data-pedal="amp"] .effect-value')?.textContent||'Amplificador'}
 }
 function recall(v,transitionMs,rackButton){
  if(store.concert)throw Error('Desactiva «Modo concierto» antes de cambiar de sonido. El escenario del show protege tus secciones guardadas.')
  if(audio.loopBusy)throw Error('Espera a que termine la carga del loop.')
  if(rack&&(!v.rack||v.rack.controls.length!==rack.names.length))throw Error('Pedales incompatibles con esta edición.')
  const rampMs=Math.max(80,Number(transitionMs)||120)
  if(audio.running)apply(rack?.toParams?{...v.params,...rack.toParams(v.rack)}:v.params,rampMs)
  else {
   apply(v.params)
  }
  if(v.mic&&JSON.stringify(audio.micSettings?.())!==JSON.stringify(v.mic))audio.setAmpMic?.(v.mic)
  if(rackButton!==undefined&&rack?.toggleAt)rack.toggleAt(rackButton)
  else rack?.write(v.rack)
  window.guitairPedalLayout?.apply(v.layout)
  if(audio.running)audio.action(v.solo?'SoloOn':'SoloOff')
  // La vista en vivo sigue los valores aplicados. Conservar intacto el sonido guardado.
  return {...v,params:store.params,rack:rack?.read()??v.rack}
 }
 // Respetar las posiciones de los mandos de shows antiguos al ocultar un pedal retirado.
 const rackKeys=rack?rack.names.map((_,i)=>'r'+i).filter((_,i)=>!((rack.unavailableMask??0)&(1<<i))):[]
 function keys(v){
  return ['gate',...rackKeys,'saturation','wah','pitch','amp','cab',...v.params.order.map(i=>sequence[i]),'solo']
 }
 const special=k=>/^r\d+$/.test(k)
 const title=(k,v)=>special(k)?rack.names[+k.slice(1)]:k==='mod'?['Chorus','Flanger','Phaser','Tremolo'][v.params.mod_type]||'Modulación':fx[k]
 const on=(k,v)=>special(k)?!!((v.rack.mask??(v.rack.selected>=0?1<<v.rack.selected:0))&(1<<+k.slice(1))):k==='solo'?v.solo:k==='eq'?v.params.eq_enabled||v.params.eq8_enabled:v.params[k+'_enabled']
 const included=(p,k)=>on(k,p.sound)||p.extra.includes(k)
 const list=p=>keys(p.sound).filter(k=>included(p,k))
 function pedal(k,v){
  const id=({saturation:'drive',solo:'boost'})[k]||k
  const art=window.guitairPedalLayout?.artwork(id,v.params)||''
  const active=!!on(k,v)
  return '<button type="button" class="sh-fx" aria-pressed="'+active+'" data-act="fx:'+k+'"><span class="sh-art" style="'+art+'"></span><strong>'+esc(title(k,v))+'</strong><span>'+(active?'Encendido':'Apagado')+'</span></button>'
 }

 let cursor=0,job=0,dispose=()=>{},playing=false
 const stop=()=>{backing.stop();job++;dispose();dispose=()=>{};if($('#sh-recording'))info('Grabación descartada.');if($('.sh-grid'))$('.sh-grid').inert=false;if(playing){info('');d.querySelectorAll('.playing').forEach(t=>t.classList.remove('playing'))}playing=false;const button=$('[data-act="play"]');if(button)button.textContent='▶ Ensayar'}
 const clock=(g,t)=>g.type==='audio'?formatShowTime(t):'Compás '+(1+t)
 const end=(s,i)=>s.parts[i+1]?.start??s.guide.length
 const zoomSpans=new WeakMap()
 let decodedGuide=null,decodedAudio=null
 function paintBounds(wave,s,left,right){
  wave.querySelector('.sh-bounds')?.remove()
  const draft=subDraft?.song===s?subDraft:null
  if(!draft&&!s.parts[pi]?.subsection)return
  const from=draft?(draft.from?parseShowTime(draft.from)/1000:null):s.parts[pi].start
  const to=draft?(draft.to?parseShowTime(draft.to)/1000:null):end(s,pi)
  const pct=t=>100*(t-left)/(right-left)
  const layer=document.createElement('div')
  layer.className='sh-bounds'
  if(from!==null&&to!==null&&to>left&&from<right){
   const fill=document.createElement('span')
   fill.className='sh-bounds-fill'
   fill.style.left=pct(Math.max(left,from))+'%'
   fill.style.right=100-pct(Math.min(right,to))+'%'
   layer.append(fill)
  }
  for(const [t,label,key] of [[from,'Inicio','from'],[to,'Salida','to']]){
   if(t===null||t<left||t>right)continue
   const pin=document.createElement('span')
   pin.className='sh-bound '+key;pin.style.left='clamp(0px, '+pct(t)+'%, calc(100% - 2px))'
   pin.dataset.time=formatShowTime(t)
   const flag=document.createElement('span');flag.textContent=label
   if(pct(t)>90)flag.style.right='0'
   pin.append(flag);layer.append(pin)
  }
  wave.append(layer)
 }
 function frameWave(s,t){
  const wave=$('.sh-wave'),slider=wave.querySelector('input'),g=s.guide
  const span=Math.min(zoomSpans.get(s)||g.length,g.length)
  const left=Math.max(0,Math.min(t-span/2,g.length-span)),right=left+span
  slider.min=left;slider.max=right
  wave.classList.toggle("sh-marking",subDraft?.song===s);paintBounds(wave,s,left,right)
  wave.style.height=span<g.length?'clamp(150px,24vh,320px)':''
  wave.querySelectorAll('.sh-region').forEach((el,i)=>{
   const a=Math.max(left,s.parts[i].start),b=Math.min(right,end(s,i))
   el.hidden=b<=a
   el.style.left=100*(a-left)/span+'%';el.style.width=100*Math.max(0,b-a)/span+'%'
  })
  wave.querySelector('b').style.left=100*(t-left)/span+'%'
  paintLane(left,span,t)
  const read=$('.sh-window')
  if(read)read.textContent=formatShowTime(left)+' – '+formatShowTime(right)
  const path=wave.querySelector('.sh-pk')||wave.querySelector('path')
  const svg=wave.querySelector('svg')
  svg.setAttribute('viewBox',[600*left/g.length,0,600*span/g.length,200].join(' '))
  if(decodedGuide!==g){
   decodedGuide=g
   decodedAudio=getFile().then(async file=>new OfflineAudioContext(1,1,24000).decodeAudioData(await file.arrayBuffer()))
  }
  const token=wave.frameToken={}
  decodedAudio.then(buffer=>{
   if(!wave.isConnected||wave.frameToken!==token)return
   const samples=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
   const columns=Math.min(2400,Math.max(600,Math.ceil(wave.clientWidth*(devicePixelRatio||1))))
   const rate=buffer.sampleRate,pk=new Float32Array(columns),rm=new Float32Array(columns)
   if(!buffer.guitairMax){let m=0;for(const ch of samples)for(let j=0;j<ch.length;j+=7)m=Math.max(m,Math.abs(ch[j]));buffer.guitairMax=m||1}
   for(let x=0;x<columns;x++){
    const a=Math.floor((left+x*span/columns)*rate),b=Math.min(buffer.length,Math.max(a+1,Math.floor((left+(x+1)*span/columns)*rate)))
    let peak=0,e=0
    for(const ch of samples)for(let j=a;j<b;j++){const v=Math.abs(ch[j]);if(v>peak)peak=v;e+=v*v}
    pk[x]=Math.min(1,peak/buffer.guitairMax);rm[x]=Math.min(1,Math.sqrt(e/Math.max(1,(b-a)*samples.length))/buffer.guitairMax)
   }
   const [pa,pr]=waveAreas(pk,rm)
   svg.setAttribute('viewBox','0 0 '+columns+' 200');path.setAttribute('d',pa);wave.querySelector('.sh-rm')?.setAttribute('d',pr)
  }).catch(()=>{if(wave.isConnected&&wave.frameToken===token){decodedGuide=null;info('No se pudo cargar el detalle de la onda.')}})
 }
 function position(t){
  cursor=t
  if(!$('.sh-wave'))return
  const slider=$('.sh-wave input')
  if(t<+slider.min||t>+slider.max)frameWave(song(),t)
  slider.value=t
  $('.sh-wave b').style.left=100*(t-Number(slider.min))/(song().guide.type==='audio'?Number(slider.max)-Number(slider.min):song().guide.length)+'%'
  if(song().guide.type==='audio')paintLane(+slider.min,+slider.max-+slider.min,t)
  $('.sh-read').textContent=clock(song().guide,t)
  if($('#sh-cursor')&&document.activeElement!==$('#sh-cursor'))$('#sh-cursor').value=formatShowTime(t)
 }
 // Onda profesional: envolvente de picos y, dentro, el nivel medio (RMS), rellenas y simétricas.
 // pk y rm: valores 0..1 por columna. Devuelve [pathPicos, pathMedio] en un lienzo de columnas × 200.
 function waveAreas(pk,rm,a=0,b=pk.length){
  const sc=v=>Math.min(96,v*96),top=(arr)=>{let d='M'+a+' 100';for(let i=a;i<b;i++)d+='L'+i+' '+(100-sc(arr[i])).toFixed(1);d+='L'+b+' 100';for(let i=b-1;i>=a;i--)d+='L'+i+' '+(100+sc(arr[i])).toFixed(1);return d+'Z'}
  return [top(pk),rm?top(rm):'']
 }
 // Audio de cada toma, medido una vez: picos y RMS a 100 columnas por segundo
 const takeWaves=new Map()
 function takeWave(t){
  if(!takeWaves.has(t.id))takeWaves.set(t.id,reference(t.id).then(async f=>{if(!f)return null
   const buf=await new OfflineAudioContext(1,1,24000).decodeAudioData(await f.arrayBuffer())
   const n=Math.max(1,Math.min(8000,Math.ceil(buf.duration*100))),pk=new Float32Array(n),rm=new Float32Array(n),ch=[...Array(buf.numberOfChannels)].map((_,i)=>buf.getChannelData(i)),per=buf.length/n
   for(let k=0;k<n;k++){const a=Math.floor(k*per),b=Math.max(a+1,Math.floor((k+1)*per));let p=0,e=0;for(const c of ch)for(let j=a;j<b;j++){const v=Math.abs(c[j]);if(v>p)p=v;e+=v*v}pk[k]=p;rm[k]=Math.sqrt(e/((b-a)*ch.length))}
   let m=0;for(const v of pk)m=Math.max(m,v);if(m>0)for(let k=0;k<n;k++){pk[k]/=m;rm[k]/=m}
   return {pk,rm,n}}).catch(()=>null))
  return takeWaves.get(t.id)
 }
 // Pista de guitarra: las tomas de «Grabar guitarra» de cada sección, en su propio carril debajo de la secuencia,
 // en el mismo tiempo que la onda (sigue el zoom y el cursor). Pulsar una toma abre su sección.
 function guitarClips(s){
  return s.parts.map((p,i)=>{const t=p.backing;if(!t)return null
   const sec=end(s,i)-p.start,len=t.length||sec,c=clipPlan(t,len,sec)
   return {i,p,t,len,from:c.from,t0:p.start+c.pos,t1:p.start+c.pos+c.span,hue:Math.round(i*137.508)%360}}).filter(Boolean)
 }
 function guitarLane(s){
  const g=s.guide,clips=guitarClips(s)
  const body=clips.map(c=>{
   const pk=(c.t.peaks||[]).map(Number),[a,b]=waveAreas(pk,null)
   const off=c.t.level===0?' sh-gtr-off':''
   return '<button type="button" class="sh-gtr-clip'+off+'" data-id="'+esc(c.t.id)+'" data-n="'+Math.max(1,pk.length)+'" data-act="part:'+c.i+'" data-t0="'+c.t0+'" data-t1="'+c.t1+'" data-from="'+c.from+'" data-len="'+c.len+'" title="'+esc(c.p.name+' · '+c.t.name)+'" style="--section-hue:'+c.hue+';left:'+100*c.t0/g.length+'%;width:'+100*(c.t1-c.t0)/g.length+'%">'+
    '<span>'+esc(c.p.name)+'</span><svg viewBox="'+Math.max(1,pk.length)*c.from/c.len+' 0 '+Math.max(.001,Math.max(1,pk.length)*(c.t1-c.t0)/c.len)+' 200" preserveAspectRatio="none"><path class="sh-pk" d="'+a+'"/><path class="sh-rm" d=""/></svg></button>'}).join('')
  return '<div class="sh-gtr" role="group" aria-label="Pista de guitarra grabada"><small>GUITARRA</small>'+body+
   (clips.length?'':'<em>Sin guitarra grabada. Usa «Grabar guitarra» en una sección y la toma aparecerá aquí, alineada con la secuencia.</em>')+
   '<b style="left:'+100*cursor/g.length+'%"></b></div>'
 }
 let laneFrame=null
 function paintLane(left,span,t){
  laneFrame=[left,span,t]
  const lane=$('.sh-gtr');if(!lane)return
  lane.style.height=span<(song()?.guide?.length||span)-1e-6?'clamp(110px,17vh,240px)':''
  lane.querySelectorAll('.sh-gtr-clip:not([data-real])').forEach(el=>{el.dataset.real='1';const t=song()?.parts.find(p=>p.backing?.id===el.dataset.id)?.backing;if(!t)return
   takeWave(t).then(w=>{if(!w||!el.isConnected)return;const [a,b]=waveAreas(w.pk,w.rm);el.dataset.n=w.n;el.querySelector('.sh-pk').setAttribute('d',a);el.querySelector('.sh-rm').setAttribute('d',b);if(laneFrame)paintLane(...laneFrame)})})
  lane.querySelectorAll('.sh-gtr-clip').forEach(el=>{
   const t0=+el.dataset.t0,t1=+el.dataset.t1,from=+el.dataset.from,len=+el.dataset.len
   const a=Math.max(left,t0),b=Math.min(left+span,t1)
   el.hidden=b<=a;if(b<=a)return
   el.style.left=100*(a-left)/span+'%';el.style.width=100*(b-a)/span+'%'
   const n=+el.dataset.n;el.querySelector('svg').setAttribute('viewBox',[n*(from+a-t0)/len,0,Math.max(.001,n*(b-a)/len),200].join(' '))
  })
  lane.querySelector('b').style.left=100*(t-left)/span+'%'
 }
 function tools(s){
  const g=s.guide
  if(!g)return '<div class="sh-guide">'+btn('attach','Vincular secuencia a esta canción',true)+'<input hidden id="sh-attach" type="file" accept=".wav,.mp3,audio/*"></div>'
  const wav=g.type==='audio',pos=clock(g,cursor)
  return '<div class="sh-guide"><div class="sh-line"><small>'+(wav?'REFERENCIA · SOLO ENSAYO':'PARTITURA · '+esc(g.track||'Compases'))+'</small><output class="sh-read">'+pos+'</output> / '+(wav?time(g.length):g.length)+
   (wav?btn('play','▶ Ensayar')+'<select id="sh-mode" aria-label="Reproducir"><option value="all">Desde el cursor</option><option value="part">Revisar tramo</option><option value="loop">Repetir tramo</option></select>':'')+
   '</div>'+(!wav&&!g.score?.notes?.length?'<label>Vuelve a vincular la partitura original para usar el seguimiento en escena <input type="file" id="sh-link" accept=".gp,.gpx,.gp3,.gp4,.gp5,.musicxml,.xml,.mxl,.mid,.midi"></label>':'')+timeline(s,cursor)+(wav?guitarLane(s):'')+(wav?'<div class="sh-line"><label>Zoom de la onda <select id="sh-zoom">'+[[0,'Canción completa'],[10,'10 segundos'],[1,'1 segundo'],[.1,'100 ms']].map(([n,label])=>'<option value="'+n+'" '+((zoomSpans.get(s)||0)===n?'selected':'')+'>'+label+'</option>').join('')+'</select></label><output class="sh-window"></output></div>'+rangeEditor(s):'')+'<div class="sh-line">'+(wav?'<label>Cursor <input id="sh-cursor" aria-label="Tiempo exacto del cursor" value="'+pos+'"></label>'+btn('nudge:-1','−1 ms')+btn('nudge:1','+1 ms'):'')+btn('addPart',wav?'Marcar cambio aquí':'Dividir aquí',true)+btn('shift','Mover inicio aquí',false,pi?'':'disabled')+
   (wav?btn('find','Buscar sonido'):'')+'</div><details><summary>'+(g.bpm?g.bpm+' BPM '+(wav?'estimados':'iniciales'):'Tempo sin confirmar')+' · Ajustar guía</summary>'+
   '<p>'+(wav?'El tempo y los cambios de intensidad son aproximados. Escucha antes de decidir. La búsqueda usa hasta 30 s de la sección.':'Las marcas de ensayo se importan al abrir la partitura. En MIDI, una marca a mitad de compás se aplica desde el inicio de ese compás.')+
   ' El tempo se aplica a los sonidos de esta canción solo al confirmar.</p><form data-form="tempo"><input type="number" aria-label="BPM" min="30" max="300" name="name" value="'+(g.bpm||'')+'" placeholder="BPM" required><button>Aplicar tempo</button></form>'+
   (g.suggestions?.length?'<p>Posibles cambios de intensidad. Pulsa para situar el cursor.</p>'+g.suggestions.map(t=>btn('seek:'+t,time(t))).join(' '):'')+'</details></div>'
 }
 let subDraft=null
 function rangeEditor(s){
  if(subDraft?.song===s&&subDraft.parent===parentIndex(s,pi)){
   const field=(key,label)=>btn('subStamp:'+key,'Marcar '+label.toLowerCase())+'<output data-time="'+key+'">'+(subDraft[key]||'Sin marcar')+'</output>'
   return '<form data-form="subsection" class="sh-line"><strong>'+esc(s.parts[subDraft.parent].name)+'</strong><span>Mueve el cursor sobre la onda y marca cada extremo.</span>'+field('from','Inicio')+field('to','Salida')+'<input name="name" aria-label="Nombre de la subsección" placeholder="Nombre de la subsección" required value="'+esc(subDraft.name)+'"><button>Guardar subsección</button>'+btn('cancelSub','Cancelar')+'</form>'
  }
  const range={from:s.parts[pi].start,to:end(s,pi)}
  return '<form data-form="range" class="sh-line">'+['from','to'].map((key,i)=>{
   const label=i?'Salida':'Entrada'
   return '<label>'+label+' <input name="'+key+'" aria-label="'+label+' del tramo" value="'+formatShowTime(range[key])+'" placeholder="00:00:00.000" required></label>'+btn('stamp:'+key,'Marcar '+label.toLowerCase())
  }).join('')+'<input name="name" aria-label="Nombre del tramo" placeholder="Nombre del tramo" required>'+btn('previewRange','Escuchar tramo')+'<button>Guardar tramo</button>'+(s.parts[pi].subsection?btn('subSound','Elegir sonido · '+s.parts[pi].name,true):'')+'</form>'
 }
 function readRange(){
  const f=$('[data-form="range"]').elements
  const from=parseShowTime(f.from.value)/1000,to=parseShowTime(f.to.value)/1000
  if(from>=to||to>song().guide.length)throw Error('La salida debe estar después de la entrada y dentro de la canción.')
  return {from,to}
 }
 function insertRange(s,name,{from,to},child=false){
  const same=(a,b)=>Math.round(a*1000)===Math.round(b*1000)
  if(s.parts.some(p=>p.start>from&&!same(p.start,from)&&p.start<to&&!same(p.start,to)))throw Error('El tramo contiene otro cambio. Ajusta sus límites para conservarlo.')
  const prior=s.parts.filter(p=>p.start<from||same(p.start,from)).at(-1)
  const resume=copy(prior)
  if(!same(to,s.guide.length)&&!s.parts.some(p=>same(p.start,to)))s.parts.push({...resume,subsection:child||resume.subsection,start:to,cueSeconds:null,loopAction:null})
  const current=s.parts.find(p=>same(p.start,from))||{...copy(prior),start:from,cueSeconds:null,loopAction:null}
  if(child&&!same(prior.start,from))current.subsection=true
  current.name=name
  if(!s.parts.includes(current))s.parts.push(current)
  s.parts.sort((a,b)=>a.start-b.start);pi=s.parts.indexOf(current);cursor=from
 }
 function parentIndex(s,index){
  while(index>0&&s.parts[index].subsection)index--
  return index
 }
 function groupEnd(s,index){
  let i=parentIndex(s,index)+1
  while(i<s.parts.length&&s.parts[i].subsection)i++
  return i
 }
 function newSubsection(){
  const s=song(),parent=parentIndex(s,pi),limit=groupEnd(s,pi)
  let fields=form('subsection','Nombre de la subsección','Guardar subsección')
  if(s.guide?.type==='audio'){
   subDraft={song:s,parent,name:'',from:'',to:''}
   draw();$('.sh-wave input').focus();return
  }
  ask('<strong>'+esc(s.parts[parent].name)+'</strong>'+fields)
 }
 function addSubsection(s,name,f){
  const parent=parentIndex(s,pi),limit=groupEnd(s,pi)
  if(s.guide?.type==='audio'){
   if(!subDraft?.from||!subDraft.to)throw Error('Marca la entrada y la salida con el cursor sobre la onda.')
   const from=parseShowTime(subDraft.from)/1000,to=parseShowTime(subDraft.to)/1000
   if(from<=s.parts[parent].start||to<=from||to>(s.parts[limit]?.start??s.guide.length))throw Error('Sitúa la entrada y la salida dentro de la sección, después de su inicio.')
   insertRange(s,name,{from,to},true)
   return
  }
  const index=s.guide?checkSplit():pi+1
  if(index<=parent||index>limit)throw Error('Sitúa el cursor dentro de esta sección.')
  s.parts.splice(index,0,{...copy(s.parts[index-1]),subsection:true,name,start:s.guide?cursor:undefined,cueSeconds:null,loopAction:null})
  pi=index
 }
 function markEditor(s,p){
  if(!window.desktopBridge)return ''
  const stamp=formatShowTime(s.guide?.type==='audio'?p.start:p.cueSeconds??(pi===0?0:null))
  return '<details><summary>Marcas para sincronización</summary><form data-form="mark">'+
   '<label>Inicio de la canción en el reloj del show <input name="origin" required value="'+formatShowTime((s.syncStartMs??0)/1000)+'"></label>'+
   '<label>Entrada de esta sección desde el inicio <input name="mark" placeholder="00:12.350" value="'+stamp+'"></label>'+
   '<label>Looper al entrar <select name="loop">'+[['','Sin acción'],['Play','Reproducir loop'],['Stop','Detener loop']].map(([v,t])=>'<option value="'+v+'" '+(v===p.loopAction?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
   '<button>Guardar marca</button></form><p>La siguiente marca indica cuándo termina este sonido.</p></details>'
 }
 function options(){
  return '<div class="sh-options">'+btn('audio','Cargar audio')+btn('score','Cargar partitura')+btn('record','Grabar ensayo')+btn('manual','Empezar sin archivo',true)+
   '</div><input hidden type="file" id="sh-audio" accept=".wav,.mp3,audio/*"><input hidden type="file" id="sh-score" accept=".gp,.gpx,.gp3,.gp4,.gp5,.musicxml,.xml,.mxl,.mid,.midi">'
 }
 function addSource(){
  ask('<div><h3>¿Cómo quieres añadir la canción?</h3>'+options()+'<p>Usa WAV o MP3 para ensayar. Con una partitura Guitar Pro, MusicXML o MIDI puedes seguir tu interpretación en escena.</p></div>')
 }
 async function linkScore(file){
  const id=job,s=song()
  if(!file)return
  const {guide,sections}=await readScore(file,edition)
  if(id!==job||s!==song())return
  if(!guide.score.notes.length||guide.length!==s.guide.length||guide.track!==s.guide.track)throw Error('La pista o los compases no coinciden. Elige la partitura original.')
  const previous=s.guide.score,score=guide.score
  let added=0
  if(score.format==='midi'){
   if(previous?.notes?.length&&(previous.notes.length!==score.notes.length||previous.notes.some((n,i)=>{
    const next=score.notes[i]
    return n.q!==next.q||n.dur!==next.dur||n.pitch!==next.pitch
   })||previous.measures.some((m,i)=>m.q!==score.measures[i]?.q||m.len!==score.measures[i]?.len)))
    throw Error('Las notas o la métrica no coinciden. Elige el MIDI original.')
   // Dar prioridad a cada inicio ya editado. Las nuevas secciones heredan
   // una copia del sonido que estaba en uso en ese punto del show.
   const selected=part(),merged=[]
   let i=0
   for(const section of sections){
    while(i<s.parts.length&&s.parts[i].start<=section.start)merged.push(s.parts[i++])
    const prior=merged[merged.length-1]
    if(!prior||prior.start===section.start||!score.measures[section.start].marks.length)continue
    merged.push({...copy(prior),...section})
    added++
   }
   s.parts=merged.concat(s.parts.slice(i))
   pi=s.parts.indexOf(selected)
  }else if(previous?.format==='midi')throw Error('Elige el MIDI original.')
  s.guide.score=score
  save()
  draw(added?'Secciones recuperadas del MIDI · '+added+'. Se conservaron tus sonidos.':'Partitura vinculada. Conservamos las secciones y los sonidos del show.')
 }
 function checkSplit(move=false){
  const s=song(),t=cursor
  const idx=move?pi:s.parts.filter(p=>p.start<t).length
  const margin=s.guide.type==='audio'?.1:1
  if(!idx||t<s.parts[idx-1].start+margin||t>end(s,move?idx:idx-1)-margin)throw Error(move?'El inicio debe quedar entre las dos secciones vecinas.':'Elige otro punto en la guía para dividir la sección.')
  return idx
 }
 async function attachSequence(file){
  const id=job,s=song(),{guide}=await readAudio(file)
  if(job!==id||song()!==s)return
  const parts=s.parts.map((p,i)=>({...p,start:i?p.cueSeconds:0}))
  if(parts.some((p,i)=>!Number.isFinite(p.start)||p.start>=guide.length||(i&&p.start<=parts[i-1].start)))
   throw Error('Revisa las entradas de las secciones. Cada sección necesita una marca distinta dentro de esta secuencia.')
  guide.id=crypto.randomUUID()
  await reference(guide.id,file)
  if(job!==id||song()!==s){await reference(guide.id,null);return}
  s.guide=guide;s.parts=parts;cursor=parts[pi].start
  try{save()}catch(e){await reference(guide.id,null);throw e}
  draw('Secuencia vinculada. Pulsa Ensayar para escuchar desde el cursor.')
 }
 async function loadFile(file,score=false){
  if(!file)return
  const id=job
  ask('Leyendo la guía en este equipo…')
  const data=score?await readScore(file,edition):await readAudio(file)
  if(job!==id)return
  const {guide,sections}=data
  if(!score){
   guide.id=crypto.randomUUID()
   await reference(guide.id,file)
   if(job!==id){await reference(guide.id,null);return}
  }
  const name=(data.name||file.name.replace(/\.[^.]+$/,'')||'Canción').slice(0,60)
  const sound=capture()
  si=show().songs.push({name,guide,parts:sections.map(x=>({...x,sound:copy(sound),extra:[]}))})-1
  pi=cursor=0
  try{save()}catch(e){if(guide.id)await reference(guide.id,null);throw e}
  draw('Elige un punto en la guía y pulsa «Dividir aquí». Cada sección puede tener un sonido distinto.')
 }
 async function record(){
  const id=job
  const {rehearse}=await import('./rehearse.js?v=206')
  if(id!==job)return
  const file=await rehearse(audio,cleanup=>dispose=cleanup)
  if(id!==job)return
  dispose=()=>{}
  if(file)await loadFile(file)
 }
 async function getFile(){
  const f=await reference(song().guide.id)
  if(!f)throw Error('La referencia ya no está en este equipo. Los sonidos siguen disponibles.')
  return f
 }
 async function play(range){
  const id=job,s=song(),mode=$('#sh-mode').value,from=range?.from??(mode==='all'?cursor:part().start)
  const file=await getFile()
  if(job!==id)return
  const url=URL.createObjectURL(file),player=new Audio(url)
  let raf,active=-1
  playing=true
  $('[data-act="play"]').textContent='Ⅱ Pausar'
  const saved=audio.running?capture():null
  dispose=()=>{
   player.pause();player.onended=player.onerror=null;player.removeAttribute('src');player.load();URL.revokeObjectURL(url);cancelAnimationFrame(raf)
   if(saved)safe(()=>recall(saved))
  }
  const advance=()=>{
   if(id!==job)return
   const t=player.currentTime
   if((range||mode!=='all')&&t>=(range?.to??end(s,pi))){
    if(!range&&mode==='loop')player.currentTime=from
    else{stop();position(from);return}
   }
   const i=mode==='all'?Math.max(0,s.parts.filter(p=>p.start<=t).length-1):pi
   if(i!==active){
    active=i;hearBacking(s.parts[i],Math.max(0,t-s.parts[i].start))
    if(saved)try{recall(s.parts[i].sound)}catch(e){stop();info(e.message);return}
    info((saved?'Ensayando · ':'Solo referencia · ')+s.parts[i].name)
    for(const tab of d.querySelectorAll('[data-act^="part:"]'))tab.classList.toggle('playing',tab.dataset.act==='part:'+i)
   }
   position(player.currentTime);raf=requestAnimationFrame(advance)
  }
  player.volume=.45
  player.currentTime=from
  player.onended=()=>{if(!range&&mode==='loop'){player.currentTime=from;player.play().catch(()=>stop())}else{stop();position(from)}}
  player.onerror=()=>{stop();info('No se pudo reproducir la guía.')}
  await player.play()
  if(id===job)advance()
 }
 async function findTone(){
  const id=job,s=song()
  info('Preparando un fragmento de la sección…')
  const file=await excerpt(await getFile(),part().start,end(s,pi))
  if(job!==id)return
  const panel=document.querySelector('#amp-editor .tone-find')
  if(!panel)throw Error('Abre el editor del ampli para buscar el sonido.')
  edit('amp')
  const transfer=new DataTransfer()
  transfer.items.add(file)
  const input=panel.querySelector('input[type=file]')
  panel.open=true
  input.files=transfer.files
  panel.querySelector('.tf-length').value='30'
  await input.onchange({target:input})
  if(editing&&panel.closest('dialog')?.open){
   panel.scrollIntoView({block:'center'})
   panel.querySelector('.tf-analyze').click()
  }
 }
 function run(fn){
  const id=job
  fn().catch(e=>{if(id===job){stop();draw(e.message||'No se pudo leer la guía.')}})
 }
 function draw(message=''){
  const sh=show(),s=song(),p=part()
  const scroll=$('.sh-songs')?.scrollTop||0
  const mode=$('#sh-mode')?.value
  d.classList.toggle('stage',stage)
  let html='<header><div><small>GuitAIr　/　'+(stage?'EN ESCENA':'PREPARAR SHOW')+'</small><h2>'+esc(stage?s.name:sh?.name||'Tu primer show')+'</h2></div>'
  if(stage){
   if(s.guide?.score?.notes?.length&&edition!=='bass')html+=btn('follow',following?'Pasar a manual':'Seguir mi guitarra · Beta',!!following,'aria-pressed="'+!!following+'"')
   html+=btn('exit','Volver a preparar')
  }
  else html+=(sh?'<select aria-label="Mis shows" id="sh-list">'+db.shows.map((x,i)=>'<option value="'+i+'" '+(db.active===i?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>'+btn('new','+ Show'):'')+btn('tutorial','▶ Demo')+btn('close','Cerrar ×')
  html+='</header><div class="sh-info" role="status"></div>'
  if(!sh)html+='<div class="sh-welcome"><small>01　/　REPERTORIO</small><h2>¿Cómo se llama tu show?</h2><p>Agrega tus canciones y guarda un sonido para cada parte. Puedes tocar sin partitura.</p>'+form('create','Nombre del show','Crear show')+btn('manual','Empezar sin archivo')+'</div>'
  else if(stage){
   const next=sh.songs[si+1]
   html+='<div class="sh-playing"><span>'+num(si)+' / '+sh.songs.length+'　 ·　'+esc(p.name)+'</span><span>'+esc(live.params.amp_enabled?live.amp:'Ampli apagado')+'　 ·　'+Math.round(live.params.bpm)+' BPM</span></div>'
   html+='<nav class="sh-tabs">'+tabs(s)+'</nav><div class="sh-board">'+list(p).map(k=>pedal(k,live)).join('')+'</div>'
   html+='<footer>'+btn('prev','‹ Anterior',false,si?'':'disabled')+btn('restore','Restaurar sección')+btn('bypass',live.params.bypass?'Volver al sonido':'Bypass',live.params.bypass)+btn('next',next?'Siguiente › '+next.name:'Fin del show',true,next?'':'disabled')+'</footer>'
  }else{

   html+='<div class="sh-grid"><aside><small>01　/　REPERTORIO</small>'+(s?btn('sources','+ Añadir canción',true):'<p>¿Ya sabes qué tocar? Escribe el nombre y añade tus secciones a mano.</p>')+
   '<div class="sh-songs">'+sh.songs.map((x,i)=>'<div draggable="true" data-index="'+i+'">'+btn('song:'+i,num(i)+'　'+x.name,i===si)+btn('up:'+i,'↑',false,'aria-label="Subir canción" '+(i?'':'disabled'))+btn('down:'+i,'↓',false,'aria-label="Bajar canción" '+(i+1===sh.songs.length?'disabled':''))+'</div>').join('')+'</div>'+
   form('song','Canción sin archivo','Añadir')+
   (s?'<div class="sh-go"><small>EN ESCENA</small><p>'+(syncFactory?'Empieza en manual. En escena, «Sincronizar al show» permite seguir las marcas por MIDI o por red. La guía queda en silencio.':s.guide?.score?.notes?.length?(edition==='bass'?'Bajo manual. Para seguir la partitura, calibra el bajo en Más opciones.':'Prueba «Seguir mi guitarra» en ensayo. Para el concierto, usa el modo manual.'):'Tú cambias de sección. La referencia queda en silencio.')+'</p>'+btn('start','Empezar show',true)+btn('here','Tocar desde aquí')+'</div>':'')+
   '<details><summary>Más opciones</summary><p>El repertorio se guarda automáticamente en este equipo.</p>'+btn('renameShow','Renombrar show')+
   (s?.guide?.score?.format==='midi'&&s.guide.score.notes?.length?'<p>Vuelve a elegir el archivo original para añadir las secciones que faltan sin cambiar tus sonidos.</p>'+btn('recoverMidi','Recuperar secciones del MIDI')+'<input hidden type="file" id="sh-link" accept=".mid,.midi">':'')+
   '<p>Para calibrar el bajo o grabar un ensayo de referencia, abre el seguimiento avanzado. Conserva sus propios ajustes.</p><a href="./vivo.html" target="_blank" rel="noopener">Seguimiento con partitura ↗</a></details></aside><section>'
   if(!s)html+='<h2>Añade tu primera canción</h2><p>Elige una guía para preparar las secciones o crea la canción sin archivo.</p>'+options()+'<p>Admite audio WAV o MP3 y partituras Guitar Pro, MusicXML o MIDI. La grabación usa la entrada activa o el micrófono predeterminado.</p>'
   else{
    html+='<div class="sh-line"><h2>'+esc(s.name)+'</h2>'+btn('renameSong','Renombrar')+btn('removeSong','Quitar canción')+'</div>'+tools(s)+backingPanel(p)+'<nav class="sh-tabs">'+tabs(s)+(s.guide?'':btn('addPart','+ Sección'))+'</nav>'
    html+='<div class="sh-line"><h3>'+esc(p.name)+'</h3>'+btn('addSub','+ Subsección')+btn('renamePart','Renombrar')+btn('removePart','Quitar',false,s.parts.length===1?'disabled':'')+'</div>'
    html+='<div class="sh-section-work">'+markEditor(s,p)+'<div class="sh-section-sound">'
    html+='<small>02　/　SONIDO　 ·　'+esc(p.sound.params.amp_enabled?p.sound.amp:'Ampli apagado')+'</small>'
    html+='<div class="sh-line">'+btn('edit:instrument',edition==='bass'?'Bajo':'Guitarra')+btn('edit:amp','Amplificador')+btn('edit','Efectos',true)+btn('listen','Probar sección')+'</div>'
    html+='<div class="sh-board">'+list(p).map(k=>pedal(k,p.sound)).join('')+'</div>'
    html+='<div class="sh-line">'+btn('extras','+ Pedales apagados')+btn('use','Guardar sonido actual')+'</div></div></div>'
   }
   html+='</section></div>'
  }
  d.innerHTML=html
  if(stage)sync?.attach()
  if(mode&&$("#sh-mode"))$("#sh-mode").value=mode
  if($('.sh-songs')){
   const list=$('.sh-songs'),active=list.querySelector('.lit')
   list.scrollTop=scroll
   if(active){
    const row=active.getBoundingClientRect(),bounds=list.getBoundingClientRect()
    if(row.bottom>bounds.bottom)list.scrollTop+=row.bottom-bounds.bottom
    else if(row.top<bounds.top)list.scrollTop+=row.top-bounds.top
   }
  }
  const slider=$(".sh-wave input")
  if(slider){
   slider.oninput=()=>{stop();position(+slider.value)}
   if(s.guide.type==='audio'){
    slider.step='0.001';frameWave(s,cursor);slider.value=cursor
    slider.title='Clic para situar · arrastra para afinar (8 píxeles por ms) · Mayús + arrastre desde el cursor actual'
    slider.style.touchAction='none'
    let dragPoint=null
    slider.onpointerdown=e=>{
     if(e.button!==0||!e.isPrimary)return
     e.preventDefault();stop();slider.focus({preventScroll:true})
     const rect=slider.getBoundingClientRect(),left=Number(slider.min),right=Number(slider.max)
     const fraction=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))
     const start=Math.round(1000*(e.shiftKey?cursor:left+fraction*(right-left)))
     dragPoint={x:e.clientX,start,id:e.pointerId}
     slider.setPointerCapture(e.pointerId);position(Math.min(s.guide.length,start/1000))
    }
    slider.onpointermove=e=>{
     if(dragPoint?.id!==e.pointerId)return
     const ms=dragPoint.start+Math.trunc((e.clientX-dragPoint.x)/8)
     position(Math.max(0,Math.min(s.guide.length,ms/1000)))
    }
    slider.onlostpointercapture=()=>{if(dragPoint){dragPoint=null;slider.dispatchEvent(new Event('change',{bubbles:true}))}}
    slider.onkeydown=e=>{
     if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.ctrlKey||e.metaKey||e.altKey)return
     e.preventDefault();e.stopPropagation();stop()
     const step=(e.key==='ArrowRight'?1:-1)*(e.shiftKey?10:1)
     position(Math.max(0,Math.min(s.guide.length,(Math.round(cursor*1000)+step)/1000)))
     slider.dispatchEvent(new Event('change',{bubbles:true}))
    }
   }
  }
  const board=$('.sh-board')
  if(board)board.style.setProperty('--count',Math.max(1,board.childElementCount))
  info(message||(stage?(live.params.bypass?'Bypass activo · efectos en pausa':sync?.active()?'':'Los cambios al tocar son temporales. Selecciona una sección para cargar su sonido.'):''))
 }
 function tabs(s){
  const parent=parentIndex(s,pi),limit=groupEnd(s,pi)
  const sections=s.parts.map((p,i)=>p.subsection?'':btn('part:'+i,p.name,parent===i)).join('')
  if(limit===parent+1)return sections
  const children=s.parts.slice(parent,limit).map((p,j)=>btn('part:'+(parent+j),j?p.name:'Inicio',pi===parent+j)).join('')
  return sections+'</nav><nav class="sh-tabs" aria-label="Subsecciones de '+esc(s.parts[parent].name)+'"><strong>'+esc(s.parts[parent].name)+'</strong>'+children
 }
 function form(id,placeholder,action,value=''){
  return '<form data-form="'+id+'"><input name="name" aria-label="'+placeholder+'" placeholder="'+placeholder+'" maxlength="60" required value="'+esc(value)+'"><button class="lit">'+action+'</button></form>'
 }
 function ask(html){
  $('.sh-info').innerHTML=html+(html.includes('data-act="cancel"')?'':btn('cancel','Cancelar'));d.scrollTop=0
  $('.sh-info input')?.focus()
 }
 function trails(on){audio.node?.port.postMessage({type:'trails',on})}
 let following=null
 const sync=syncFactory?.({
  d,audio,show,index:()=>si,visible:()=>stage&&d.open,
  stopFollowing(){if(following){manual();draw()}},
  change(i,j){
   const ms=Number(document.querySelector('#scene-transition-ms')?.value??300)
   const target=show().songs[i].parts[j]
   live=recall(copy(target.sound),Math.max(10,Math.min(2000,ms||10)))
   si=i;pi=j;hearBacking(target);draw()
   $('.sh-tabs .lit')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
 })
 function manual(){
  following?.abort()
  following=null
 }
 function follow(){
  if(sync?.active()){info('Pasa a manual antes de activar el seguimiento de guitarra.');return}
  if(following){manual();draw('Modo manual. Tú cambias de sección.');return}
  const controller=following=new AbortController(),s=song()
  const valid=()=>following===controller&&stage&&d.open&&song()===s
  const onError=message=>{if(valid()){manual();draw('Modo manual · '+message)}}
  draw('Escuchando la entrada de la pedalera…')
  followShow({song:s,index:pi,audio,edition,signal:controller.signal,
   rampMs:Number(document.querySelector('#scene-transition-ms')?.value??300),onError,
   onChange(i,params,ms){
    if(!valid())return
    const v=copy(s.parts[i].sound)
    v.params=params
    live=recall(v,ms)
    pi=i;hearBacking(s.parts[i]);draw('Seguimiento · '+s.parts[i].name)
   },
   onState(st){
    if(!valid())return
    const message=st.silent?'En pausa · se mantiene el sonido':st.state==='siguiendo'?
     'Siguiendo · compás '+(st.measure+1)+' de '+s.guide.length:'Buscando la posición · se mantiene el sonido'
    if($('.sh-info').textContent!==message)info(message)
   }
  }).catch(e=>onError(e.message))
 }
 // El evento de cierre puede llegar después de reabrir el diálogo y activar otro seguimiento.
 d.addEventListener('close',()=>{if(d.open)return;backing.stop();subDraft=null;sync?.close();manual();if(stage)trails(false)})
 window.addEventListener('pagehide',()=>{sync?.close(true);manual()})
 function go(i,j){
  const target=show().songs[i].parts[j]
  const v=copy(target.sound)
  trails(true)
  try{live=recall(v)}catch(e){if(!stage)trails(false);throw e}
  si=i;pi=j;stage=true;hearBacking(target);draw();d.scrollTop=0
 }
 function back(){
  sync?.close()
  manual()
  trails(false)
  if(stage&&original&&!store.concert)recall(original)
  cursor=part()?.start||0;stage=false;original=null;live=null;draw()
 }
 function toggle(k){
  const v=copy(live),enable=!on(k,v)
  if(special(k)){const r=v.rack,bit=1<<+k.slice(1);r.mask??=r.selected>=0?1<<r.selected:0;r.mask=enable?r.mask|bit:r.mask&~bit;r.selected=31-Math.clz32(r.mask)}
  else if(k==='solo')v.solo=enable
  else if(k==='eq'){
   const prev=part().sound.params
   v.params.eq8_enabled=enable&&prev.eq8_enabled
   v.params.eq_enabled=enable&&(prev.eq_enabled||!prev.eq8_enabled)
  }else v.params[k+'_enabled']=enable
  live=recall(v,0,special(k)?+k.slice(1):undefined);draw()
 }
 function showTutorial(){
  const viewer=document.createElement('dialog')
  viewer.className='sh-tutorial'
  viewer.setAttribute('aria-label','Demo de Preparar Show')
  viewer.innerHTML='<header><strong>Preparar Show · Demo con guitarra eléctrica</strong><button type="button">Cerrar ×</button></header><video controls playsinline preload="metadata"><track kind="captions" srclang="es" label="Español"></video><footer><button type="button">Escuchar los dos minutos</button></footer>'
  const movie=viewer.querySelector('video')
  const source=new URL('./preparar-show-demo.mp4',import.meta.url)
  const loading=new AbortController();let videoURL
  movie.querySelector('track').src=new URL('./preparar-show-demo.vtt',import.meta.url)
  const listen=viewer.querySelector('footer button')
  listen.disabled=true
  movie.onloadedmetadata=()=>{listen.disabled=false}
  listen.onclick=()=>{movie.currentTime=182;movie.play().catch(()=>{})}
  viewer.querySelector('header button').onclick=()=>viewer.close()
  viewer.addEventListener('close',()=>{movie.pause();movie.removeAttribute('src');movie.load();loading.abort();if(videoURL)URL.revokeObjectURL(videoURL);viewer.remove()},{once:true})
  document.body.append(viewer);viewer.showModal()
  const root=document.documentElement
  if(!document.fullscreenElement && root.requestFullscreen){
   root.requestFullscreen().then(()=>{
    const leave=()=>{if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{})}
    if(viewer.open)viewer.addEventListener('close',leave,{once:true})
    else leave()
   }).catch(()=>{})
  }
  fetch(source,{signal:loading.signal}).then(async response=>{
   if(!response.ok)throw Error('Video no disponible.')
   const blob=await response.blob()
   if(loading.signal.aborted)return
   videoURL=URL.createObjectURL(blob);movie.src=videoURL;movie.play().catch(()=>{})
  }).catch(()=>{if(!loading.signal.aborted)viewer.querySelector('strong').textContent='No se pudo cargar el video de Preparar Show.'})
 }
 function finish(){
  editing=false;launch.textContent='PREPARAR SHOW'
  document.querySelector('#sh-return')?.remove()
 }
 function editSectionAmp(){
  const editor=document.querySelector('#amp-editor'),opener=document.querySelector('.amp-open-editor')
  if(!editor||!opener)throw Error('El editor de amplificadores todavía no está listo.')
  const prior=capture()
  recall(part().sound)
  const listeners=new AbortController()
  let saving=false
  editor.addEventListener('click',e=>{
   if(e.target.closest('.ae-save'))saving=true
   if(e.target.closest('.ae-cancel'))saving=false
  },{capture:true,signal:listeners.signal})
  editor.addEventListener('cancel',()=>{saving=false},{signal:listeners.signal})
  function finishAmp(){
   listeners.abort()
   safe(()=>{
    try{if(saving){part().sound=capture();save()}}
    finally{recall(prior)}
    draw(saving?'Amplificador guardado en '+part().name+'.':'Edición cancelada.')
   })
  }
  editor.addEventListener('close',finishAmp,{once:true,signal:listeners.signal})
  opener.click()
  const picker=document.querySelector('#ae-archive-picker[open]')
  if(picker)picker.addEventListener('close',()=>{if(!picker.returnValue)finishAmp()},{once:true})
  else if(!editor.open)finishAmp()
 }
 function edit(target){
  if(target==='amp'){editSectionAmp();return}
  original=capture();recall(part().sound);editing=true;d.close()
  launch.textContent='GUARDAR SECCIÓN'
  const cancel=document.createElement('button')
  cancel.type='button';cancel.id='sh-return';cancel.className='button';cancel.textContent='Cancelar'
  launch.after(cancel)
  cancel.onclick=()=>safe(()=>{recall(original);finish();d.showModal();draw('Edición cancelada.')})
  const shortcuts={amp:'.amp-open-editor',instrument:'.instrument-gallery-button',rack:'#pedals-open'}
  if(window.showPedalFamily && (special(target)||target==='rack'||['saturation','pitch','wah','cab',...sequence].includes(target))){
   window.guitairLiveWorkspace?.setView(true)
   window.showPedalFamily(({rack:'r0',saturation:'drive'})[target]||target)
   return
  }
  const selector=shortcuts[target]
  if(selector)document.querySelector(selector)?.click()
  else if(target){
   window.guitairLiveWorkspace?.setView(true)
   document.querySelector('[data-bank="'+(sequence.includes(target)?'space':'guitar')+'"]')?.click()
   document.querySelector('[data-pedal="'+target+'"]')?.scrollIntoView({block:'center'})
  }
  else{
   window.guitairLiveWorkspace?.setView(true)
   document.querySelector('[data-bank="space"]')?.click()
   launch.scrollIntoView({block:'nearest'})
  }
  notify('Ajusta '+part().name+' y pulsa GUARDAR SECCIÓN arriba.')
 }
 function safe(fn){try{fn()}catch(e){if(d.open)info(e.message);else notify(e.message,'error')}}
 launch.onclick=()=>safe(()=>{
  if(editing){
   part().sound=capture();save();finish();d.showModal();draw('Sección guardada.');return
  }
  raw=localStorage.getItem(key);db=raw?JSON.parse(raw):{shows:[],active:0}
  si=pi=cursor=0;stage=false;draw();d.showModal()
 })
 function reorder(i,j){
  const selected=song()
  move(show().songs,i,j);si=show().songs.indexOf(selected);save();draw()
 }
 d.ondragstart=e=>{const row=e.target.closest('[data-index]');if(row){drag=+row.dataset.index;e.dataTransfer.setData('text/plain',String(drag))}}
 d.ondragover=e=>{if(drag>=0)e.preventDefault()}
 d.ondragend=()=>drag=-1
 d.ondrop=e=>{e.preventDefault();const row=e.target.closest('[data-index]');if(row&&drag>=0)safe(()=>{stop();reorder(drag,+row.dataset.index)});drag=-1}
 d.addEventListener('input',e=>{if(subDraft&&e.target.matches('[data-form="subsection"] [name=name]'))subDraft.name=e.target.value})
 d.onchange=e=>safe(()=>{
  if(e.target.matches('.sh-wave input')&&song()?.guide?.type==='audio'){
   if(subDraft?.song===song())return
   const index=song().parts.findLastIndex(p=>p.start<=cursor)
   if(index>=0&&index!==pi){pi=index;draw();$(".sh-wave input").focus({preventScroll:true})}
   return
  }
  if(e.target.id==='sh-zoom'){stop();zoomSpans.set(song(),Number(e.target.value));draw();$('.sh-wave input').focus({preventScroll:true});return}
  if(e.target.id==='sh-cursor'){
   const t=parseShowTime(e.target.value)/1000
   if(t>song().guide.length)throw Error('El cursor debe quedar dentro de la secuencia.')
   stop();position(t);return
  }
  if(e.target.id==='sh-attach'){const file=e.target.files[0];stop();if(file)run(()=>attachSequence(file));return}
  if(e.target.id==='sh-link'){const file=e.target.files[0];e.target.value='';stop();run(()=>linkScore(file));return}
  if(e.target.id==='sh-mode'){stop();return}
  if(['sh-audio','sh-score'].includes(e.target.id)){stop();run(()=>loadFile(e.target.files[0],e.target.id==='sh-score'));return}
  if(e.target.id==='sh-list'){stop();cursor=0;db.active=+e.target.value;si=pi=0;save();draw()}
 })
 d.onsubmit=e=>{e.preventDefault();safe(()=>{
  stop();const f=e.target
  if(f.dataset.form==='mark'){
   saveShowMark(song(),pi,f.elements.origin.value,f.elements.mark.value,f.elements.loop.value||null)
   save();draw('Marca guardada.');return
  }
  const name=f.elements.name.value.trim()
  if(!name){f.elements.name.focus();return}
  switch(f.dataset.form){
   case 'subsection':addSubsection(song(),name,f);subDraft=null;break
   case 'range':{const r=readRange();insertRange(song(),name,r);break}
   case 'create':cursor=0;db.active=db.shows.push({name,songs:[]})-1;si=pi=0;break
   case 'song':cursor=0;si=show().songs.push({name,parts:[{name:'Intro',sound:capture(),extra:[]}]})-1;pi=0;break
   case 'part':
    if(song().guide){
     const idx=checkSplit()
     song().parts.splice(idx,0,{...copy(song().parts[idx-1]),subsection:false,start:cursor,cueSeconds:null,loopAction:null,name});pi=idx
    }else pi=song().parts.push({...copy(part()),subsection:false,cueSeconds:null,loopAction:null,name})-1
    break
   case 'tempo':song().guide.bpm=+name;for(const p of song().parts)p.sound.params.bpm=+name;break
   case 'renameShow':show().name=name;break
   case 'renameSong':song().name=name;break
   case 'renamePart':part().name=name;break
  }
  save();draw(f.dataset.form==='subsection'?'Subsección guardada: '+name+'.':f.dataset.form==='part'?'Copiamos el sonido anterior. Pulsa «Efectos» para cambiarlo.':'')
 })}
 window.addEventListener("pagehide",stop)
 d.oncancel=e=>{stop();if(stage){e.preventDefault();safe(back)}}
 d.onclick=e=>safe(()=>{
  const b=e.target.closest('[data-act]');if(!b)return
  const [a,i]=b.dataset.act.split(':'),n=+i
  if(subDraft&&!['subStamp','nudge','play','seek','cancelSub'].includes(a))subDraft=null
  if(a==='centerBacking'){part().backing.pan=0;backing.level(part().backing);save();const slider=$('[data-mix=pan]');slider.value=0;slider.dispatchEvent(new Event('input',{bubbles:true}));return}
  const wasPlaying=playing
  stop()
  if(stage&&a==='follow'){follow();return}
  if(stage&&following){manual();draw('Modo manual. Tú cambias de sección.')}
  switch(a){
   case 'nudge':position(Math.max(0,Math.min(song().guide.length,(Math.round(cursor*1000)+n)/1000)));return
   case 'subStamp':{
    if(i==='to'&&(!subDraft.from||Math.round(cursor*1000)<=parseShowTime(subDraft.from)))throw Error('Marca primero el inicio y sitúa la salida después.')
    subDraft[i]=formatShowTime(cursor)
    if(i==='from'&&subDraft.to&&parseShowTime(subDraft.to)<=parseShowTime(subDraft.from)){
     subDraft.to='';$('[data-time="to"]').textContent='Sin marcar'
    }
    $('[data-time="'+i+'"]').textContent=subDraft[i]
    const slider=$('.sh-wave input')
    paintBounds(slider.parentElement,song(),Number(slider.min),Number(slider.max))
    slider.focus({preventScroll:true});return
   }
   case 'cancelSub':subDraft=null;draw();return
   case 'stamp':{const f=$('[data-form="range"]');f.elements[i].value=formatShowTime(cursor);return}
   case 'previewRange':{const r=readRange();run(()=>play(r));return}
   case 'attach':$('#sh-attach').click();return
   case 'sources':addSource();return
   case 'manual':{
    const sound=capture()
    if(!show())db.active=db.shows.push({name:'Mi show',songs:[]})-1
    const songs=show().songs
    si=songs.push({name:'Canción '+(songs.length+1),parts:[{name:'Intro',sound,extra:[]}]})-1
    pi=cursor=0;save();draw();return
   }
   case 'recoverMidi':$('#sh-link').click();return
   case 'audio':case 'score':$('#sh-'+a).click();return
   case 'loadClip':{const p=part(),t=p.backing;run(async()=>{const f=await reference(t.id);if(!f)throw Error('Toma no disponible.');Object.assign(t,await clipMetadata(f));save();draw();if($('.sh-clip'))$('.sh-clip').open=true});return}
   case 'recordBacking':{const p=part();run(async()=>{const {rehearse}=await import('./rehearse.js?v=acomp');const guide=song().guide?.type==='audio'?await getFile():null;const f=await rehearse(audio,fn=>dispose=fn,{name:'Grabar guitarra',commit:'Usar como acompañamiento',guide,from:p.start,to:song().guide?.type==='audio'?end(song(),pi):null});dispose=()=>{};await attachBacking(f,p)});return}
    case 'hearBacking':hearBacking(part());return
    case 'stopBacking':backing.stop();return
    case 'record':run(record);return
   case 'play':if(!wasPlaying)run(play);return
   case 'find':run(findTone);return
   case 'seek':position(n);return
   case 'shift':checkSplit(true);part().start=cursor;break
   case 'tutorial':showTutorial();return
   case 'close':d.close();return
   case 'cancel':draw();return
   case 'new':ask(form('create','Nombre del show','Crear show'));return
   case 'renameShow':case 'renameSong':case 'renamePart':ask(form(a,'Nombre','Guardar',({renameShow:show(),renameSong:song(),renamePart:part()})[a].name));return
   case 'addSub':newSubsection();return
   case 'addPart':if(song().guide)checkSplit();ask(form('part','Nombre de sección','Añadir sección',['Intro','Estrofa','Coro','Puente','Solo','Final'][song().parts.length]||''));return
   case 'removeSong':case 'removePart':ask('¿Quitar '+esc((a==='removeSong'?song():part()).name)+'? '+btn(a+'OK','Sí, quitar'));return
   case 'removeSongOK':{
    const id=song().guide?.id
    show().songs.splice(si,1);si=pi=cursor=0;save();draw()
    if(id)reference(id,null).catch(()=>info('Canción quitada. No se pudo borrar el archivo de referencia.'))
    return
   }
   case 'removePartOK':if(!part().subsection&&song().parts[pi+1]?.subsection)song().parts[pi+1].subsection=false;song().parts.splice(pi,1);pi=cursor=0;if(song().guide)part().start=0;break
   case 'song':si=n;pi=cursor=0;draw();return
   case 'part':if(stage)go(si,n);else{pi=n;cursor=part().start||0;draw();if(b.closest('.sh-region'))$('.sh-wave input')?.focus({preventScroll:true})}return
   case 'up':case 'down':reorder(n,n+(a==='up'?-1:1));return
   case 'use':ask('¿Reemplazar el sonido de '+esc(part().name)+'? '+btn('replace','Guardar aquí'));return
   case 'replace':part().sound=capture();break
   case 'extras':{
    const p=part()
    ask('<span>Disponibles al tocar'+(rack?' · elige tus pedales de entrada':'')+'</span>'+keys(p.sound).filter(k=>!on(k,p.sound)).map(k=>btn('pin:'+k,title(k,p.sound),p.extra.includes(k))).join('')+btn('cancel','Listo',true));return
   }
   case 'pin':{const arr=part().extra;if(arr.includes(i))arr.splice(arr.indexOf(i),1);else arr.push(i);save();b.classList.toggle('lit');return}
   case 'subSound':{const panel=$('.sh-section-sound');panel.scrollIntoView({block:'center'});panel.querySelector('button').focus({preventScroll:true});return}
   case 'edit':edit(i);return
   case 'listen':recall(part().sound);info(audio.running?'Sonando · '+part().name:'Sonido cargado. Cierra y pulsa «Probar toma real» o «Iniciar audio».',true);return
   case 'start':case 'here':
    if(!audio.running){ask('Inicia el audio para tocar.  '+btn('connect','Interfaz de audio')+btn('close','Volver a la pedalera'));return}
    original=capture();go(a==='start'?0:si,a==='start'?0:pi);return
   case 'connect':d.close();document.querySelector('#device-button')?.click();return
   case 'exit':back();return
   case 'prev':go(si-1,0);return
   case 'next':go(si+1,0);return
   case 'restore':go(si,pi);return
   case 'bypass':{const v=copy(live);v.params.bypass=!v.params.bypass;live=recall(v);draw();return}
   case 'fx':if(stage)toggle(i);else edit(i);return
  }
  save();draw()
 })
}
