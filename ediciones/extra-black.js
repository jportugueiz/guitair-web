// Coordenadas en la mitad inferior del atlas Black Edition.
const dials=[
 [['gate_threshold_db','Umbral',137,626,67,37],['gate_release_ms','Recuperación',311,626,67,0]],
 [['solo_boost_db','Nivel',595,629,112,38]],
 [['loop_level','Volumen',963,604,58,40]]
]
export function bindExtraDials(root,slot,popup=false){
 const knobs=[]
 for(const [key,name,x,y,size,offset] of dials[slot]||[]){
  const el=document.createElement('span'),disc=document.createElement('span')
  el.className='xb-dial';el.dataset.param=key;el.tabIndex=0
  el.setAttribute('role','slider');el.setAttribute('aria-label',['Gate','Boost','Looper'][slot]+' · '+name)
  el.setAttribute('aria-orientation','vertical')
  const cx=popup?(x-[45,419,788][slot])/355:(x-slot*384)/384
  const cy=popup?(y-497)/493:(y-512)/512
  el.style.cssText='position:absolute;z-index:5;left:'+cx*100+'%;top:'+cy*100+'%;width:'+(size+26)/(popup?355:384)*100+'%;aspect-ratio:1;transform:translate(-50%,-50%);cursor:ns-resize;touch-action:none;pointer-events:auto;border-radius:50%;user-select:none'
  disc.style.cssText='position:absolute;inset:'+1300/(size+26)+'%;border-radius:50%;background-image:url('+new URL('./black-5.png',import.meta.url)+');background-size:'+153600/size+'% '+102400/size+'%;background-position:'+(x-size/2)/(1536-size)*100+'% '+(y-size/2)/(1024-size)*100+'%;pointer-events:none'
  el.append(disc);root.append(el)
  const input=()=>document.getElementById('param-'+key)
  const sync=()=>{
   const r=input();if(!r)return
   const unit=document.getElementById('number-'+key)?.nextElementSibling?.textContent||''
   const text=name+' · '+r.value+' '+unit
   el.title=text+' · Arrastra arriba o abajo'
   el.dataset.readout=text
   for(const [k,v] of Object.entries({valuemin:r.min,valuemax:r.max,valuenow:r.value,valuetext:text,disabled:r.disabled}))el.setAttribute('aria-'+k,String(v))
   disc.style.transform='rotate('+((+r.value-r.min)/(r.max-r.min)*270-135-offset)+'deg)'
  }
  const write=v=>{
   const r=input();if(!r||r.disabled)return
   const old=r.value;r.value=String(v)
   if(old!==r.value)for(const event of ['input','change'])r.dispatchEvent(new Event(event,{bubbles:true}))
   sync()
  }
  let drag=null
  el.onpointerdown=e=>{
   const r=input();if(!r||r.disabled||e.button!==0||drag)return
   e.preventDefault();el.focus({preventScroll:true});el.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,y:e.clientY,start:+r.value,scale:(r.max-r.min)/(e.shiftKey?800:160)}
  }
  el.onpointermove=e=>{if(drag?.id===e.pointerId)write(drag.start+(drag.y-e.clientY)*drag.scale)}
  el.onlostpointercapture=()=>{drag=null}
  el.onkeydown=e=>{
   const r=input();if(!r)return
   const delta=+r.step||1,v=+r.value
   const map={ArrowUp:v+delta,ArrowRight:v+delta,ArrowDown:v-delta,ArrowLeft:v-delta,Home:r.min,End:r.max}
   if(Object.hasOwn(map,e.key)){e.preventDefault();e.stopPropagation();write(map[e.key])}
  }
  knobs.push(sync);sync()
 }
 return ()=>knobs.forEach(sync=>sync())
}
export function mountExtras(){
 const bar=document.querySelector('.guitar-bank-controls')
 if(!bar||document.getElementById('black-extras'))return
 const names=['Puerta de ruido','SOLO','Looper','Afinador']
 const titles=['Gate','Boost','Looper','Afinador']
 const origins=[45,419,788,1159]
 const asset=new URL('./black-5.png',import.meta.url)
 const button=document.createElement('button')
 button.type='button';button.className='button subtle';button.textContent='FX EXTRA'
 button.title='Gate · Boost · Looper · Afinador';button.id='black-extras-open'
 button.setAttribute('aria-haspopup','dialog');bar.append(button)
 const dlg=document.createElement('dialog')
 dlg.id='black-extras';dlg.setAttribute('aria-label','Benzai Black Edition')
 dlg.innerHTML='<header><strong>BENZAI　 /　 BLACK EDITION</strong><button class="button primary" autofocus>Listo ×</button></header><nav></nav><main><div class="xb-pedal"><output></output><i></i></div><section><div class="xb-actions"></div><p></p><div class="xb-fields"></div></section></main>'
 const style=document.createElement('style')
 style.textContent=`
 .xb-dial:focus-visible{outline:2px solid #76f6ff}
 .xb-dial:is(:hover,:focus,:active)::after{content:attr(data-readout);position:absolute;left:50%;bottom:101%;transform:translateX(-50%);background:#101012;color:#94f8ff;white-space:nowrap;padding:5px 7px;border:1px solid #49494c;border-radius:5px;font:600 11px system-ui;pointer-events:none}
 #black-extras{background:linear-gradient(155deg,#222224,#101011 70%);padding:16px;color:#f5f5f6;width:min(920px,95vw);max-width:none;max-height:94dvh;overflow:auto;border:1px solid #49494c;border-radius:14px;margin:auto;box-shadow:inset 0 1px #ffffff12,0 22px 70px #000c}
 #black-extras::backdrop{background:#000c;backdrop-filter:blur(5px)}
 #black-extras header,#black-extras nav,#black-extras .xb-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 #black-extras header{justify-content:space-between;font-size:12px;letter-spacing:.1em;color:#e2e2e4}
 #black-extras nav{margin:13px 0}
 #black-extras nav button{flex:1;padding:7px;min-height:38px}
 #black-extras :is(header,nav,.xb-actions) button.button{background:linear-gradient(#323235,#19191b)!important;border:1px solid #454549!important;color:#f4f4f6!important;box-shadow:inset 0 1px #ffffff16,0 3px 6px #0009!important}
 #black-extras :is(header,nav,.xb-actions) button.button:hover:not(:disabled){background:linear-gradient(#404043,#232325)!important}
 #black-extras :is(nav,.xb-actions) button.button[aria-pressed=true]{color:#90f7ff!important;border-bottom-color:#4beefa!important;box-shadow:inset 0 -2px #4beefa,0 3px 6px #0009!important}
 #black-extras :is(button,input,select):focus-visible{outline:2px solid #68f2ff;outline-offset:2px}
 #black-extras main{display:grid;grid-template-columns:minmax(170px,38%) minmax(0,1fr);gap:18px;align-items:center;background:transparent}
 #black-extras main section,#black-extras .parameter-fields{background:transparent}
 #black-extras .parameter-fields :is(input[type=number],select){background:#09090a;border-color:#48484b;color:#f1f1f3;box-shadow:inset 0 2px 4px #000b}
 #black-extras .parameter-fields .parameter-label{color:#e6e6e7}
 #black-extras .xb-pedal{position:relative;background-image:url("${asset}");aspect-ratio:355/493;width:100%;max-width:40dvh;justify-self:center;border-radius:14px;background-size:432.676% 207.708%;box-shadow:0 14px 18px #000a}
 #black-extras .xb-pedal i{position:absolute;left:50%;top:67.5%;transform:translate(-50%,-50%);background:#0a1824dd;border-radius:50%;width:9%;aspect-ratio:1}
 #black-extras .xb-pedal.on i{background:#68fff97a;box-shadow:0 0 20px 6px #22eaffaa}
 #black-extras .xb-pedal output{position:absolute;background:#001119;color:#8ffaff;text-shadow:0 0 7px cyan;text-align:center;font:700 clamp(13px,2.6dvh,25px) monospace;display:grid;place-items:center;border-radius:6px;inset:35% 32% 55%;overflow:hidden}
 #black-extras .xb-pedal[data-slot="3"] output{inset:21% 11% 46%;border-radius:39%;font-size:clamp(15px,3dvh,26px);background:radial-gradient(#0b2934,#000)}
 #black-extras .xb-pedal output[hidden]{display:none}
 #black-extras p{color:#bdbdc1;font-size:13px;margin:10px 0}
 #black-extras .parameter-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:10px;padding:0}
 #black-extras .parameter-fields>*{background:linear-gradient(#202022,#141415);border:1px solid #39393c;border-radius:9px;padding:10px;min-width:0;margin:0;box-shadow:inset 0 1px #ffffff09,0 2px 6px #0004}
 #black-extras .parameter-boolean,#black-extras .parameter-top{display:flex;justify-content:space-between;align-items:center;gap:5px}
 #black-extras .point-fader--knob{height:76px!important;margin:auto}
 #black-extras .parameter-label{font-size:13px}
 @media(max-width:600px){#black-extras main{grid-template-columns:1fr}#black-extras .xb-pedal{max-width:180px}#black-extras header{font-size:10px}}
 `
 document.head.append(style);document.body.append(dlg)
 const q=s=>dlg.querySelector(s),face=q('.xb-pedal'),screen=q('output'),actions=q('.xb-actions')
 let marker,panel,slot=0,metrics={},refreshDials=()=>{}
 function restore(){
  if(marker)marker.replaceWith(panel)
  marker=panel=null
 }
 function sync(){
  if(!dlg.open)return
  const live=!!window.guitairDesktop?.audio.running
  const params=window.guitairDesktop.store.params
  const on=[params.gate_enabled,live&&metrics.solo,live&&['recording','playing','overdubbing'].includes(metrics.loop_state),params.tuner_enabled][slot]
  face.classList.toggle('on',!!on&&live)

  if(slot===3){
   screen.textContent=tunerDisplay(metrics,params,live&&on)
  }
  if(slot===2)screen.textContent=(document.querySelector('#loop-time')?.textContent||'00:00').split('.')[0]
  if(slot===1)actions.firstChild.setAttribute('aria-pressed',String(!!on))
  for(const b of actions.children)b.disabled=!live
  const text=!live?'Audio detenido · puedes ajustar los mandos antes de tocar.':slot===2?document.querySelector('#loop-state')?.textContent:slot===3&&on?'Toca una cuerda al aire.':on?'Activo':'Apagado'
  if(q('p').textContent!==text)q('p').textContent=text
 }
 function select(i){
  restore();slot=i
  face.dataset.slot=i;face.style.backgroundPosition=(origins[i]/1181*100)+'% '+(497/531*100)+'%'
  face.style.setProperty('background-repeat','no-repeat')
  face.querySelector('i').style.top=i===2?'70%':'67.5%'
  screen.hidden=i<2
  Array.from(q('nav').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
  actions.replaceChildren()
  function shortcut(label,selector){
   const b=document.createElement('button');b.type='button';b.className='button subtle';b.textContent=label
   b.onclick=()=>document.querySelector(selector)?.click();actions.append(b)
  }
  if(i===1)shortcut('Solo · Boost','#solo-button')
  if(i===2)for(const [id,title] of [['Record','Grabar'],['Play','Reproducir'],['Overdub','Sobregrabar'],['Stop','Detener']])shortcut(title,'[data-loop="'+id+'"]')
  panel=document.querySelector('#inspector-groups .parameter-group[data-group="'+names[i]+'"] .parameter-fields')
  if(panel){marker=document.createComment('black-extra');panel.before(marker);q('.xb-fields').append(panel)}
  face.querySelectorAll('.xb-dial').forEach(n=>n.remove())
  refreshDials=bindExtraDials(face,i,true)
  sync()
 }
 function show(i){
  if(dlg.open)return
  select(i);dlg.showModal();sync()
 }
 titles.forEach((title,i)=>{
  const b=document.createElement('button');b.className='button subtle';b.type='button';b.textContent=title;b.onclick=()=>select(i);q('nav').append(b)
 })
 button.addEventListener('edit-extra',e=>show(e.detail));button.onclick=()=>show(slot)
 q('header button').onclick=()=>dlg.close()
 dlg.addEventListener('close',()=>{if(!dlg.open)restore()})
 dlg.addEventListener('keydown',e=>e.stopPropagation())
 window.addEventListener('benzai-meters',e=>{metrics=e.detail;sync()})
 window.addEventListener('guitair-audio-state',()=>queueMicrotask(sync))
 window.guitairDesktop?.store.subscribe(()=>{sync();if(dlg.open)queueMicrotask(refreshDials)})
 for(const b of bar.querySelectorAll('.guitar-tool')){
  const t=b.textContent.trim().toUpperCase()
  if(t==='GATE'||t==='AFINADOR')b.addEventListener('click',e=>{e.stopImmediatePropagation();show(t==='GATE'?0:3)},true)
 }
}

export function tunerDisplay(metrics,params,enabled){
 if(!enabled||!(metrics.tuner_hz>0&&metrics.tuner_confidence>.5))return '—'
 const tone=69+12*Math.log2(metrics.tuner_hz/(params.tuner_reference_hz||440))
 const key=Math.round(tone),cents=Math.round((tone-key)*100)
 return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][(key%12+12)%12]+' · '+(cents>0?'+':'')+cents+' ct'
}
