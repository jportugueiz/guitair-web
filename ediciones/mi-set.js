import {uniform} from './uniform.js?v=314'
import {bindExtraDials,tunerDisplay} from './extra-black.js?v=310'
import {picture,dress} from './faces130.js?v=143'
const groups=[
 ['Saturación','#ff8977','drive:Drive:10 r0:Overdrive:11 r1:Distorsión:12 r2:Fuzz:13 r3:Metal:60'],
 ['Dinámica','#6df0be','gate:Gate:50 comp:Compresor:23 boost:Boost:51'],
 ['Wah y afinación','#71dbff','wah:Wah:20 r4:Barrido:61 pitch:Pitch:21 r5:Drop:62 r6:Expresión:63'],
 ['Modulación','#bb9aff','mod:Modulación:30'],
 ['Ambiente','#78a9ff','delay:Delay:40 reverb:Reverb:41'],
 ['Tono y equipo','#e5c083','eq:Ecualizador:22 amp:Ampli:42 cab:Cabina:42 loop:Looper:52 tuner:Afinador:53']
]
const initial=['delay','reverb','wah','pitch']
export function mountFamilies(nav){
 const storage='guitair.set.v1.'+document.documentElement.dataset.edition
 const electric=!!document.querySelector('[data-rack]')
 const catalog=new Map()
 for(const [family,color,items] of groups)for(const item of items.split(' ')){
  const [id,name,pic]=item.split(':')
  if(!electric&&/^r\d/.test(id))continue
  if(/^r\d/.test(id)&&!document.querySelector('[data-rack="'+id+'"]'))continue
  catalog.set(id,{name,family,color,pic:+pic})
 }
 let chosen=initial.slice()
 try{const saved=JSON.parse(localStorage.getItem(storage));if(Array.isArray(saved))chosen=[...new Set(saved.filter(k=>catalog.has(k)))]}catch{}
 const board=document.createElement('div')
 board.id='families'
 board.innerHTML='<div class="family-grid" id="my-board"></div>'
 const grid=board.firstChild
 nav.after(board)
 const launch=document.createElement('button')
 launch.id='choose-fx';launch.type='button';launch.setAttribute('aria-haspopup','dialog')
 nav.prepend(launch)
 const dlg=document.createElement('dialog')
 dlg.id='fx-catalog';dlg.setAttribute('aria-label','Elige tus efectos')
 dlg.innerHTML=`<header><div><small>BENZAI　/　BLACK EDITION</small><h2>Elige tus efectos</h2></div><button id="all-fx">Añadir todos</button><button id="classic-fx">Volver a los 4 clásicos</button><button id="finish-fx">Listo ✓</button></header>
 <div class="set-current"></div><p>Selecciona para añadir o quitar. Los interruptores de la pedalera controlan el sonido.</p>
 <div class="all-pedals"></div><p>Modulación incluye Chorus, Flanger, Phaser y Trémolo. Elige un modo en el pedal.</p>`
 document.body.append(dlg)
 const list=dlg.querySelector('.all-pedals')
 const preview=dlg.querySelector('.set-current')
 const keys=new Map()
 for(const [id,{name,family,color,pic}] of catalog){
  const b=document.createElement('button')
  b.dataset.choice=id;b.style.setProperty('--family',color)
  b.innerHTML='<small>'+family+'</small><span style="'+picture(pic)+'"></span><strong>'+name+'</strong><i></i>'
  b.onclick=()=>{chosen=chosen.includes(id)?chosen.filter(k=>k!==id):[...chosen,id];save()}
  list.append(b);keys.set(id,b)
 }
 const extras=new Map()
 let loopState='empty',loopPending=false
 function loopCommand(stop=false){
  const op=stop?'Stop':loopPending?null:({empty:'Record',recording:'Play',playing:'Overdub',overdubbing:'Play',stopped:'Play'})[loopState]
  if(op)document.querySelector('[data-loop="'+op+'"]')?.click()
 }
 for(const [i,id,action] of [[0,'gate','#param-gate_enabled'],[1,'boost','#solo-button'],[2,'loop','[data-loop="Record"]'],[3,'tuner','#param-tuner_enabled']]){
  const el=document.createElement('article')
  const {name,pic}=catalog.get(id)
  el.className='set-extra'
  el.innerHTML='<button class="set-art" style="'+picture(pic)+'" aria-label="Accionar '+name+'"></button><div><button class="set-switch">'+(i===2?'Grabar':name)+'</button>'+(i===2?'<button class="set-stop">Stop</button>':'')+'<button class="set-edit">Ajustar</button></div>'
  el.querySelector('.set-switch').onclick=el.firstChild.onclick=()=>document.querySelector(action)?.click()
  if(i===3){
   const screen=document.createElement('span')
   screen.className='tuner-screen'
   screen.style.cssText='position:absolute;inset:22% 14% 47%;display:grid;place-items:center;pointer-events:none;color:#8ffcff;background:radial-gradient(ellipse,#0b2529 0%,#030808 68%,transparent 72%);font:bold calc(var(--face)*.052) monospace;text-shadow:0 0 7px #00ceea;z-index:3'
   screen.textContent='—'
   el.firstChild.append(screen)
  }
  if(i===2){
   const art=el.firstChild,clock=document.createElement('span')
   clock.className='loop-clock'
   clock.style.cssText='position:absolute;left:31%;top:23.7%;width:38%;height:7%;background:#070909;color:#8ffcff;display:grid;place-items:center;pointer-events:none;font:700 calc(var(--face)*.047) monospace;z-index:3;border-radius:4px;text-shadow:0 0 7px cyan'
   clock.textContent='00:00';art.append(clock)
   art.onclick=e=>loopCommand(e.detail>0&&e.clientX>art.getBoundingClientRect().left+art.clientWidth/2)
   el.querySelector('.set-switch').onclick=()=>loopCommand()
   el.querySelector('.set-stop').onclick=()=>loopCommand(true)
   el.querySelector('.set-stop').textContent='Detener'
  }
  el.querySelector('.set-edit').onclick=()=>document.getElementById('black-extras-open').dispatchEvent(new CustomEvent('edit-extra',{detail:i}))
  if(i<3){
   const layer=document.createElement('span')
   layer.style.cssText='position:absolute;top:var(--top);left:50%;transform:translateX(-50%);width:calc(var(--face)*.75);height:var(--face);pointer-events:none;z-index:4'
   el.append(layer)
   const refresh=bindExtraDials(layer,i)
   el.querySelector('.set-edit').textContent='Más controles'
   queueMicrotask(()=>{refresh();window.guitairDesktop?.store.subscribe(()=>queueMicrotask(refresh))})
  }
  extras.set(id,el)
 }
 function syncExtras(event){
  const host=window.guitairDesktop
  if(host?.store){
   const screen=extras.get('tuner').querySelector('.tuner-screen')
   const text=tunerDisplay(event?.detail||{},host.store.params,host.audio?.running&&host.store.params.tuner_enabled)
   if(screen.textContent!==text)screen.textContent=text
  }
  if(event?.detail?.loop_state){
   loopState=event.detail.loop_state
   loopPending=!!event.detail.loop_pending
   const secs=Math.floor(loopState==='recording'||loopState==='stopped'?event.detail.loop_seconds||0:(event.detail.loop_seconds||0)*Math.max(0,Math.min(1,event.detail.loop_position||0)))
   const text=[Math.floor(secs/60),secs%60].map(x=>String(x).padStart(2,'0')).join(':')
   const clock=extras.get('loop').querySelector('.loop-clock')
   if(clock.textContent!==text)clock.textContent=text
  }
  for(const [id,el] of extras){
   const query={gate:'#param-gate_enabled',tuner:'#param-tuner_enabled',boost:'#solo-button',loop:'[data-loop="Record"]'}[id]
   const source=document.querySelector(query)
   const btn=el.querySelector('.set-switch')
   if(id==='loop'){
    const label=loopPending?'Esperando compás':({empty:'Grabar',recording:'Grabando · Reproducir',playing:'Reproduciendo · Añadir capa',overdubbing:'Grabando capa · Finalizar',stopped:'Reproducir'})[loopState]||'Grabar'
    if(btn.dataset.next!==label)btn.dataset.next=label
    el.querySelector('.set-stop').disabled=!loopPending&&['empty','stopped'].includes(loopState)
   }
   const pressed=String(id==='loop'?['recording','playing','overdubbing'].includes(loopState):!!(source?.checked||source?.getAttribute('aria-pressed')==='true'))
   if(btn.getAttribute('aria-pressed')!==pressed)btn.setAttribute('aria-pressed',pressed)
   btn.disabled=el.firstChild.disabled=!source||source.disabled
   if(btn.disabled)el.title='Inicia el audio para activar este pedal'
   else el.title=''
  }
 }
 function render(){
  for(const [id] of catalog){
   const card=extras.get(id)||document.querySelector(id==='orbit'?'#orbit':/^r\d/.test(id)?'[data-rack="'+id+'"]':'.effect-card[data-pedal="'+id+'"]')
   if(!card)continue
   if(card.parentNode!==grid)grid.append(card)
   card.dataset.setId=id;dress(card,id,catalog.get(id));uniform(card,id,catalog.get(id))
   const pos=chosen.indexOf(id)
   card.hidden=pos<0;card.style.order=pos
  }
  syncExtras()
  grid.classList.toggle('empty',!chosen.length)
 }
 function update(){
  launch.textContent='＋ Elige tus efectos　· '+chosen.length
  preview.textContent='Mi set　'+(chosen.map(id=>catalog.get(id).name).join('　·　')||'Sin pedales')
  for(const [id,b] of keys){
   const included=chosen.includes(id)
   b.setAttribute('aria-pressed',String(included))
   b.lastChild.textContent=included?'✓':'＋'
  }
  render()
 }
 // A show owns a copy of the visible pedal order. Preserve the user's main set.
 window.guitairPedalLayout={
  artwork(id,params){
   const item=catalog.get(id)
   return item ? picture(id==="mod" ? 30+Number(params.mod_type||0) : item.pic) : ""
  },
  read:()=>chosen.slice(),
  apply(ids){
   if(!Array.isArray(ids))return
   const next=[...new Set(ids.filter(id=>catalog.has(id)))]
   if(next.length===chosen.length&&next.every((id,i)=>chosen[i]===id))return
   chosen=next
   update()
  }
 }
 function save(){
  update()
  if(document.getElementById('sh-return'))return
  try{localStorage.setItem(storage,JSON.stringify(chosen))}catch{preview.textContent+=' · Solo esta sesión'}
 }
 dlg.querySelector('#all-fx').onclick=()=>{chosen=[...new Set([...chosen,...catalog.keys()])];save()}
 dlg.querySelector('#classic-fx').onclick=()=>{chosen=initial.slice();save()}
 dlg.querySelector('#finish-fx').onclick=()=>dlg.close()
 launch.onclick=()=>dlg.showModal()
 dlg.addEventListener('keydown',e=>e.stopPropagation())
 document.addEventListener('guitair-bank-rendered',render)
 window.addEventListener('guitair-audio-state',()=>queueMicrotask(syncExtras))
 window.addEventListener('benzai-meters',syncExtras)
 window.showPedalFamily=key=>{
  if(!catalog.has(key))return
  if(!chosen.includes(key)){chosen.push(key);save()}
  grid.querySelector('[data-set-id="'+key+'"]')?.scrollIntoView({block:'center'})
 }
 update()
}
