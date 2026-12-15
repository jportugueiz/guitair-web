import {reference,readAudio,readScore,excerpt,timeline,time} from './show-reference.js?v=midi327'
import {followShow} from './show-follow.js?v=pausa325'
// Manual shows run in the pedalboard's own audio graph, without a score or second input.
const fx={
 gate:'Puerta', saturation:'Drive',wah:'Wah',pitch:'Pitch',amp:'Ampli',cab:'Cabina',
 eq:'EQ',comp:'Compresor',mod:'Chorus',delay:'Delay',reverb:'Reverb',orbit:'Órbita',solo:'Boost'
}
const sequence=['eq','comp','mod','delay','reverb']
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t,on=false,attrs='')=>'<button type="button" data-act="'+a+'" '+(on?'class="lit" ':'')+attrs+'>'+esc(t)+'</button>'
const num=i=>String(i+1).padStart(2,'0')
const move=(arr,i,j)=>{if(i>=0&&j>=0&&j<arr.length)arr.splice(j,0,arr.splice(i,1)[0])}
const copy=v=>JSON.parse(JSON.stringify(v))
export function mountShow({store,audio,orbit,rack,apply,notify}){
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
 const info=t=>{$('.sh-info').textContent=t}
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
 function capture(){
  const params=store.params
  // Master correction belongs to the room, not to the song.
  for(const k of Object.keys(params))if(k.startsWith('master_eq31_'))delete params[k]
  return {params,layout:window.guitairPedalLayout?.read(),orbit:orbit.read(),rack:rack?.read(),mic:audio.micSettings?.(),solo:audio.running&&document.querySelector('#solo-button')?.getAttribute('aria-pressed')==='true',
   amp:document.querySelector('[data-pedal="amp"] select option:checked')?.textContent||document.querySelector('[data-pedal="amp"] .effect-value')?.textContent||'Amplificador'}
 }
 function recall(v,transitionMs){
  if(store.concert)throw Error('Desactiva «Modo concierto» antes de cambiar de sonido. El escenario del show protege tus secciones guardadas.')
  if(audio.loopBusy)throw Error('Espera a que termine la carga del loop.')
  if(rack&&(!v.rack||v.rack.controls.length!==rack.names.length))throw Error('Pedales incompatibles con esta edición.')
  if(transitionMs)apply(rack?.toParams?{...v.params,...rack.toParams(v.rack)}:v.params,transitionMs)
  else {
   apply(v.params)
  }
  if(v.mic&&JSON.stringify(audio.micSettings?.())!==JSON.stringify(v.mic))audio.setAmpMic?.(v.mic)
  orbit.write(v.orbit);rack?.write(v.rack)
  window.guitairPedalLayout?.apply(v.layout)
  if(audio.running)audio.action(v.solo?'SoloOn':'SoloOff')
 }
 function keys(v){
  return ['gate',...(rack?rack.names.map((_,i)=>'r'+i):[]),'saturation','wah','pitch','amp','cab',...v.params.order.map(i=>sequence[i]),'orbit','solo']
 }
 const special=k=>/^r\d+$/.test(k)
 const title=(k,v)=>special(k)?rack.names[+k.slice(1)]:k==='mod'?['Chorus','Flanger','Phaser','Tremolo'][v.params.mod_type]||'Modulación':fx[k]
 const on=(k,v)=>special(k)?!!((v.rack.mask??(v.rack.selected>=0?1<<v.rack.selected:0))&(1<<+k.slice(1))):k==='orbit'?v.orbit.enabled:k==='solo'?v.solo:k==='eq'?v.params.eq_enabled||v.params.eq8_enabled:v.params[k+'_enabled']
 const included=(p,k)=>on(k,p.sound)||p.extra.includes(k)
 const list=p=>keys(p.sound).filter(k=>included(p,k))
 function pedal(k,v){
  const pos={gate:1,saturation:0,wah:1,pitch:2,amp:3,cab:4,eq:5,comp:6,mod:7,delay:8,reverb:9,orbit:9,solo:0,r0:0,r1:6,r2:2,r3:3,r4:1,r5:7,r6:9}
  const i=pos[k],active=!!on(k,v)
  const controls={
   gate:['gate_threshold_db'],saturation:['saturation_drive','saturation_tone','saturation_level_db'],wah:[v.params.wah_auto?'wah_depth':'wah_position','wah_mix'],pitch:['pitch_semitones','pitch_mix'],amp:['amp_gain','amp_tone','amp_level_db'],cab:['cab_mix'],eq:['low_db','mid_db','high_db'],comp:['comp_threshold_db','comp_ratio','comp_makeup_db'],mod:['mod_mix','mod_rate_hz','mod_depth_ms'],delay:['delay_mix','delay_feedback',v.params.delay_sync?'delay_beats':'delay_ms'],reverb:['reverb_mix','reverb_decay','reverb_predelay_ms'],solo:['solo_boost_db']
  }
  const values=special(k)?v.rack.controls[+k.slice(1)]:k==='orbit'?[v.orbit.mix,v.orbit.drive,v.orbit.pitch,v.orbit.space,v.orbit.feedback]:
    controls[k].filter(id=>store.specs[id]).map(id=>{const {min,max}=store.specs[id];return (v.params[id]-min)/(max-min)})
  const knobs=values.filter(Number.isFinite).map(x=>'<em style="rotate:'+Math.round(Math.max(0,Math.min(1,x))*270-135)+'deg"></em>').join('')
  return '<button type="button" class="sh-fx" style="--slice:'+25*(i%5)+'%;--skin:url('+ (i>=5?'espacio99.png':'entrada99.png')+')" aria-pressed="'+active+'" data-act="fx:'+k+'"><span class="sh-knobs">'+knobs+'</span><strong>'+esc(title(k,v))+'</strong><i></i><span>'+(active?'Encendido':'Apagado')+'</span><b></b></button>'
 }

 let cursor=0,job=0,dispose=()=>{},playing=false
 const stop=()=>{job++;dispose();dispose=()=>{};if($('#sh-recording'))info('Grabación descartada.');if($('.sh-grid'))$('.sh-grid').inert=false;if(playing){info('');d.querySelectorAll('.playing').forEach(t=>t.classList.remove('playing'))}playing=false;const button=$('[data-act="play"]');if(button)button.textContent='▶ Ensayar'}
 const clock=(g,t)=>g.type==='audio'?time(t):'Compás '+(1+t)
 const end=(s,i)=>s.parts[i+1]?.start??s.guide.length
 function position(t){
  cursor=t
  if(!$('.sh-wave'))return
  $('.sh-wave input').value=t
  $('.sh-wave b').style.left=100*t/song().guide.length+'%'
  $('.sh-read').textContent=clock(song().guide,t)
 }
 function tools(s){
  const g=s.guide
  if(!g)return ''
  const wav=g.type==='audio',pos=clock(g,cursor)
  return '<div class="sh-guide"><div class="sh-line"><small>'+(wav?'REFERENCIA · SOLO ENSAYO':'PARTITURA · '+esc(g.track||'Compases'))+'</small><output class="sh-read">'+pos+'</output> / '+(wav?time(g.length):g.length)+
   (wav?btn('play','▶ Ensayar')+'<select id="sh-mode" aria-label="Reproducir"><option value="part">Esta sección</option><option value="loop">Repetir sección</option><option value="all">Desde aquí hasta el final</option></select>':'')+
   '</div>'+(!wav&&!g.score?.notes?.length?'<label>Vuelve a vincular la partitura original para usar el seguimiento en escena <input type="file" id="sh-link" accept=".gp,.gpx,.gp3,.gp4,.gp5,.musicxml,.xml,.mxl,.mid,.midi"></label>':'')+timeline(s,cursor)+'<div class="sh-line">'+btn('addPart','Dividir aquí',true)+btn('shift','Mover inicio aquí',false,pi?'':'disabled')+
   (wav?btn('find','Buscar sonido'):'')+'</div><details><summary>'+(g.bpm?g.bpm+' BPM '+(wav?'estimados':'iniciales'):'Tempo sin confirmar')+' · Ajustar guía</summary>'+
   '<p>'+(wav?'El tempo y los cambios de intensidad son aproximados. Escucha antes de decidir. La búsqueda usa hasta 30 s de la sección.':'Las marcas de ensayo se importan al abrir la partitura. En MIDI, una marca a mitad de compás se aplica desde el inicio de ese compás.')+
   ' El tempo se aplica a los sonidos de esta canción solo al confirmar.</p><form data-form="tempo"><input type="number" aria-label="BPM" min="30" max="300" name="name" value="'+(g.bpm||'')+'" placeholder="BPM" required><button>Aplicar tempo</button></form>'+
   (g.suggestions?.length?'<p>Posibles cambios de intensidad. Pulsa para situar el cursor.</p>'+g.suggestions.map(t=>btn('seek:'+t,time(t))).join(' '):'')+'</details></div>'
 }
 function options(){
  return '<div class="sh-options">'+btn('audio','Cargar audio')+btn('score','Cargar partitura')+btn('record','Grabar ensayo')+(song()?btn('manual','Sin archivo'):'')+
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
 async function play(){
  const id=job,s=song(),mode=$('#sh-mode').value,from=mode==='all'?cursor:part().start
  const file=await getFile()
  if(job!==id)return
  const url=URL.createObjectURL(file),player=new Audio(url)
  let raf,active=-1
  playing=true
  $('[data-act="play"]').textContent='■ Detener'
  const saved=audio.running?capture():null
  dispose=()=>{
   player.pause();player.onended=player.onerror=null;player.removeAttribute('src');player.load();URL.revokeObjectURL(url);cancelAnimationFrame(raf)
   if(saved)safe(()=>recall(saved))
  }
  const advance=()=>{
   if(id!==job)return
   const t=player.currentTime
   if(mode!=='all'&&t>=end(s,pi)){
    if(mode==='loop')player.currentTime=from
    else{stop();position(from);return}
   }
   const i=mode==='all'?Math.max(0,s.parts.filter(p=>p.start<=t).length-1):pi
   if(i!==active){
    active=i
    if(saved)try{recall(s.parts[i].sound)}catch(e){stop();info(e.message);return}
    info((saved?'Ensayando · ':'Solo referencia · ')+s.parts[i].name)
    for(const tab of d.querySelectorAll('[data-act^="part:"]'))tab.classList.toggle('playing',tab.dataset.act==='part:'+i)
   }
   position(player.currentTime);raf=requestAnimationFrame(advance)
  }
  player.volume=.45
  player.currentTime=from
  player.onended=()=>{if(mode==='loop'){player.currentTime=from;player.play().catch(()=>stop())}else{stop();position(from)}}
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
  else html+=(sh?'<select aria-label="Mis shows" id="sh-list">'+db.shows.map((x,i)=>'<option value="'+i+'" '+(db.active===i?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>'+btn('new','+ Show'):'')+btn('close','Cerrar ×')
  html+='</header><div class="sh-info" role="status"></div>'
  if(!sh)html+='<div class="sh-welcome"><small>01　/　REPERTORIO</small><h2>¿Cómo se llama tu show?</h2><p>Agrega tus canciones y guarda un sonido para cada parte. Puedes tocar sin partitura.</p>'+form('create','Nombre del show','Crear show')+'</div>'
  else if(stage){
   const next=sh.songs[si+1]
   html+='<div class="sh-playing"><span>'+num(si)+' / '+sh.songs.length+'　 ·　'+esc(p.name)+'</span><span>'+esc(live.params.amp_enabled?live.amp:'Ampli apagado')+'　 ·　'+Math.round(live.params.bpm)+' BPM</span></div>'
   html+='<nav class="sh-tabs">'+tabs(s)+'</nav><div class="sh-board">'+list(p).map(k=>pedal(k,live)).join('')+'</div>'
   html+='<footer>'+btn('prev','‹ Anterior',false,si?'':'disabled')+btn('restore','Restaurar sección')+btn('bypass',live.params.bypass?'Volver al sonido':'Bypass',live.params.bypass)+btn('next',next?'Siguiente › '+next.name:'Fin del show',true,next?'':'disabled')+'</footer>'
  }else{

   html+='<div class="sh-grid"><aside><small>01　/　REPERTORIO</small>'+(s?btn('sources','+ Añadir canción',true):'<p>¿Ya sabes qué tocar? Escribe el nombre y añade tus secciones a mano.</p>')+
   '<div class="sh-songs">'+sh.songs.map((x,i)=>'<div draggable="true" data-index="'+i+'">'+btn('song:'+i,num(i)+'　'+x.name,i===si)+btn('up:'+i,'↑',false,'aria-label="Subir canción" '+(i?'':'disabled'))+btn('down:'+i,'↓',false,'aria-label="Bajar canción" '+(i+1===sh.songs.length?'disabled':''))+'</div>').join('')+'</div>'+
   form('song','Canción sin archivo','Añadir')+
   (s?'<div class="sh-go"><small>EN ESCENA</small><p>'+(s.guide?.score?.notes?.length?(edition==='bass'?'Bajo manual. Para seguir la partitura, calibra el bajo en Más opciones.':'Prueba «Seguir mi guitarra» en ensayo. Para el concierto, usa el modo manual.'):'Tú cambias de sección. La referencia queda en silencio.')+'</p>'+btn('start','Empezar show',true)+btn('here','Tocar desde aquí')+'</div>':'')+
   '<details><summary>Más opciones</summary><p>El repertorio se guarda automáticamente en este equipo.</p>'+btn('renameShow','Renombrar show')+
   (s?.guide?.score?.format==='midi'&&s.guide.score.notes?.length?'<p>Vuelve a elegir el archivo original para añadir las secciones que faltan sin cambiar tus sonidos.</p>'+btn('recoverMidi','Recuperar secciones del MIDI')+'<input hidden type="file" id="sh-link" accept=".mid,.midi">':'')+
   '<p>Para calibrar el bajo o grabar un ensayo de referencia, abre el seguimiento avanzado. Conserva sus propios ajustes.</p><a href="./vivo.html" target="_blank" rel="noopener">Seguimiento con partitura ↗</a></details></aside><section>'
   if(!s)html+='<h2>Añade tu primera canción</h2><p>Elige una guía para preparar las secciones o crea la canción sin archivo.</p>'+options()+'<p>Admite audio WAV o MP3 y partituras Guitar Pro, MusicXML o MIDI. La grabación usa la entrada activa o el micrófono predeterminado.</p>'
   else{
    html+='<div class="sh-line"><h2>'+esc(s.name)+'</h2>'+btn('renameSong','Renombrar')+btn('removeSong','Quitar canción')+'</div>'+tools(s)+'<nav class="sh-tabs">'+tabs(s)+(s.guide?'':btn('addPart','+ Sección'))+'</nav>'
    html+='<div class="sh-line"><h3>'+esc(p.name)+'</h3>'+btn('renamePart','Renombrar')+btn('removePart','Quitar',false,s.parts.length===1?'disabled':'')+'</div>'
    html+='<small>02　/　SONIDO　 ·　'+esc(p.sound.params.amp_enabled?p.sound.amp:'Ampli apagado')+'</small>'
    html+='<div class="sh-line">'+btn('edit:instrument',edition==='bass'?'Bajo':'Guitarra')+btn('edit:amp','Amplificador')+btn('edit','Efectos',true)+btn('listen','Probar sección')+'</div>'
    html+='<div class="sh-board">'+list(p).map(k=>pedal(k,p.sound)).join('')+'</div>'
    html+='<div class="sh-line">'+btn('extras','+ Pedales apagados')+btn('use','Guardar sonido actual')+'</div>'
   }
   html+='</section></div>'
  }
  d.innerHTML=html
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
  if(slider)slider.oninput=()=>{stop();position(+slider.value)}
  const board=$('.sh-board')
  if(board)board.style.setProperty('--count',Math.max(1,board.childElementCount))
  info(message||(stage?(live.params.bypass?'Bypass activo · efectos en pausa':'Los cambios al tocar son temporales. Selecciona una sección para cargar su sonido.'):''))
 }
 function tabs(s){return s.parts.map((x,i)=>btn('part:'+i,(s.guide&&!stage?(i+1)+' · ':'')+x.name,i===pi)).join('')}
 function form(id,placeholder,action,value=''){
  return '<form data-form="'+id+'"><input name="name" aria-label="'+placeholder+'" placeholder="'+placeholder+'" maxlength="60" required value="'+esc(value)+'"><button class="lit">'+action+'</button></form>'
 }
 function ask(html){
  $('.sh-info').innerHTML=html+(html.includes('data-act="cancel"')?'':btn('cancel','Cancelar'));d.scrollTop=0
  $('.sh-info input')?.focus()
 }
 function trails(on){audio.node?.port.postMessage({type:'trails',on})}
 let following=null
 function manual(){
  following?.abort()
  following=null
 }
 function follow(){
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
    recall(v,ms)
    pi=i;live=v;draw('Seguimiento · '+s.parts[i].name)
   },
   onState(st){
    if(!valid())return
    const message=st.silent?'En pausa · se mantiene el sonido':st.state==='siguiendo'?
     'Siguiendo · compás '+(st.measure+1)+' de '+s.guide.length:'Buscando la posición · se mantiene el sonido'
    if($('.sh-info').textContent!==message)info(message)
   }
  }).catch(e=>onError(e.message))
 }
 d.addEventListener('close',()=>{manual();if(stage)trails(false)})
 window.addEventListener('pagehide',manual)
 function go(i,j){
  const target=show().songs[i].parts[j]
  const v=copy(target.sound)
  trails(true)
  try{recall(v)}catch(e){if(!stage)trails(false);throw e}
  si=i;pi=j;live=v;stage=true;draw();d.scrollTop=0
 }
 function back(){
  manual()
  trails(false)
  if(stage&&original&&!store.concert)recall(original)
  cursor=part()?.start||0;stage=false;original=null;live=null;draw()
 }
 function toggle(k){
  const v=copy(live),enable=!on(k,v)
  if(special(k)){const r=v.rack,bit=1<<+k.slice(1);r.mask??=r.selected>=0?1<<r.selected:0;r.mask=enable?r.mask|bit:r.mask&~bit;r.selected=31-Math.clz32(r.mask)}
  else if(k==='orbit')v.orbit.enabled=enable
  else if(k==='solo')v.solo=enable
  else if(k==='eq'){
   const prev=part().sound.params
   v.params.eq8_enabled=enable&&prev.eq8_enabled
   v.params.eq_enabled=enable&&(prev.eq_enabled||!prev.eq8_enabled)
  }else v.params[k+'_enabled']=enable
  recall(v);live=v;draw()
 }
 function finish(){
  editing=false;launch.textContent='PREPARAR SHOW'
  document.querySelector('#sh-return')?.remove()
 }
 function edit(target){
  original=capture();recall(part().sound);editing=true;d.close()
  launch.textContent='GUARDAR SECCIÓN'
  const cancel=document.createElement('button')
  cancel.type='button';cancel.id='sh-return';cancel.className='button';cancel.textContent='Cancelar'
  launch.after(cancel)
  cancel.onclick=()=>safe(()=>{recall(original);finish();d.showModal();draw('Edición cancelada.')})
  const shortcuts={amp:'.amp-open-editor',instrument:'.instrument-gallery-button',rack:'#pedals-open',orbit:'#orbit-open'}
  if(window.showPedalFamily && (special(target)||target==='rack'||target==='orbit'||['saturation','pitch','wah','cab',...sequence].includes(target))){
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
 d.onchange=e=>safe(()=>{
  if(e.target.id==='sh-link'){const file=e.target.files[0];e.target.value='';stop();run(()=>linkScore(file));return}
  if(e.target.id==='sh-mode'){stop();return}
  if(e.target.files){stop();run(()=>loadFile(e.target.files[0],e.target.id==='sh-score'));return}
  if(e.target.id==='sh-list'){stop();cursor=0;db.active=+e.target.value;si=pi=0;save();draw()}
 })
 d.onsubmit=e=>{e.preventDefault();safe(()=>{
  stop();const f=e.target,name=f.elements.name.value.trim()
  if(!name){f.elements.name.focus();return}
  switch(f.dataset.form){
   case 'create':cursor=0;db.active=db.shows.push({name,songs:[]})-1;si=pi=0;break
   case 'song':cursor=0;si=show().songs.push({name,parts:[{name:'Intro',sound:capture(),extra:[]}]})-1;pi=0;break
   case 'part':
    if(song().guide){
     const idx=checkSplit()
     song().parts.splice(idx,0,{...copy(song().parts[idx-1]),start:cursor,name});pi=idx
    }else pi=song().parts.push({...copy(part()),name})-1
    break
   case 'tempo':song().guide.bpm=+name;for(const p of song().parts)p.sound.params.bpm=+name;break
   case 'renameShow':show().name=name;break
   case 'renameSong':song().name=name;break
   case 'renamePart':part().name=name;break
  }
  save();draw(f.dataset.form==='part'?'Copiamos el sonido anterior. Pulsa «Efectos» para cambiarlo.':'')
 })}
 window.addEventListener("pagehide",stop)
 d.oncancel=e=>{stop();if(stage){e.preventDefault();safe(back)}}
 d.onclick=e=>safe(()=>{
  const b=e.target.closest('[data-act]');if(!b)return
  const [a,i]=b.dataset.act.split(':'),n=+i
  const wasPlaying=playing
  stop()
  if(stage&&a==='follow'){follow();return}
  if(stage&&following){manual();draw('Modo manual. Tú cambias de sección.')}
  switch(a){
   case 'sources':addSource();return
   case 'manual':draw();$('form[data-form=song] input').focus();return
   case 'recoverMidi':$('#sh-link').click();return
   case 'audio':case 'score':$('#sh-'+a).click();return
   case 'record':run(record);return
   case 'play':if(!wasPlaying)run(play);return
   case 'find':run(findTone);return
   case 'seek':position(n);return
   case 'shift':checkSplit(true);part().start=cursor;break
   case 'close':d.close();return
   case 'cancel':draw();return
   case 'new':ask(form('create','Nombre del show','Crear show'));return
   case 'renameShow':case 'renameSong':case 'renamePart':ask(form(a,'Nombre','Guardar',({renameShow:show(),renameSong:song(),renamePart:part()})[a].name));return
   case 'addPart':if(song().guide)checkSplit();ask(form('part','Nombre de sección','Añadir sección',['Intro','Estrofa','Coro','Puente','Solo','Final'][song().parts.length]||''));return
   case 'removeSong':case 'removePart':ask('¿Quitar '+esc((a==='removeSong'?song():part()).name)+'? '+btn(a+'OK','Sí, quitar'));return
   case 'removeSongOK':{
    const id=song().guide?.id
    show().songs.splice(si,1);si=pi=cursor=0;save();draw()
    if(id)reference(id,null).catch(()=>info('Canción quitada. No se pudo borrar el archivo de referencia.'))
    return
   }
   case 'removePartOK':song().parts.splice(pi,1);pi=cursor=0;if(song().guide)part().start=0;break
   case 'song':si=n;pi=cursor=0;draw();return
   case 'part':if(stage)go(si,n);else{pi=n;cursor=part().start||0;draw()}return
   case 'up':case 'down':reorder(n,n+(a==='up'?-1:1));return
   case 'use':ask('¿Reemplazar el sonido de '+esc(part().name)+'? '+btn('replace','Guardar aquí'));return
   case 'replace':part().sound=capture();break
   case 'extras':{
    const p=part()
    ask('<span>Disponibles al tocar'+(rack?' · puedes combinar los siete pedales de entrada':'')+'</span>'+keys(p.sound).filter(k=>!on(k,p.sound)).map(k=>btn('pin:'+k,title(k,p.sound),p.extra.includes(k))).join('')+btn('cancel','Listo',true));return
   }
   case 'pin':{const arr=part().extra;if(arr.includes(i))arr.splice(arr.indexOf(i),1);else arr.push(i);save();b.classList.toggle('lit');return}
   case 'edit':edit(i);return
   case 'listen':recall(part().sound);info(audio.running?'Sonando · '+part().name:'Sonido cargado. Cierra y pulsa «Probar toma real» o «Iniciar audio».');return
   case 'start':case 'here':
    if(!audio.running){ask('Inicia el audio para tocar.  '+btn('connect','Interfaz de audio')+btn('close','Volver a la pedalera'));return}
    original=capture();go(a==='start'?0:si,a==='start'?0:pi);return
   case 'connect':d.close();document.querySelector('#device-button')?.click();return
   case 'exit':back();return
   case 'prev':go(si-1,0);return
   case 'next':go(si+1,0);return
   case 'restore':go(si,pi);return
   case 'bypass':{const v=copy(live);v.params.bypass=!v.params.bypass;recall(v);live=v;draw();return}
   case 'fx':if(stage)toggle(i);else edit(i);return
  }
  save();draw()
 })
}
