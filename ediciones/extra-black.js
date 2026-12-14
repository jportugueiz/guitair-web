// Black Edition · utiliza los mandos originales y la sesión de audio activa.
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
 #black-extras{background:linear-gradient(145deg,#172530,#080e14 70%);padding:16px;color:#e7f7ff;width:min(920px,95vw);max-width:none;max-height:94dvh;overflow:auto;border:1px solid #41667b;border-radius:14px;margin:auto}
 #black-extras::backdrop{background:#010407cf;backdrop-filter:blur(5px)}
 #black-extras header,#black-extras nav,#black-extras .xb-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 #black-extras header{justify-content:space-between;font-size:12px;letter-spacing:.1em;color:#a2d8e7}
 #black-extras nav{margin:13px 0}
 #black-extras nav button{flex:1;padding:7px;min-height:38px}
 #black-extras button[aria-pressed=true]{border-color:#57f6ff;background:#12394b;color:#bcfbff}
 #black-extras main{display:grid;grid-template-columns:minmax(170px,38%) minmax(0,1fr);gap:18px;align-items:center}
 #black-extras .xb-pedal{position:relative;background-image:url("${asset}");aspect-ratio:355/493;width:100%;max-width:40dvh;justify-self:center;border-radius:14px;background-size:432.676% 207.708%;box-shadow:0 14px 18px #000a}
 #black-extras .xb-pedal i{position:absolute;left:50%;top:67.5%;transform:translate(-50%,-50%);background:#0a1824dd;border-radius:50%;width:9%;aspect-ratio:1}
 #black-extras .xb-pedal.on i{background:#68fff97a;box-shadow:0 0 20px 6px #22eaffaa}
 #black-extras .xb-pedal output{position:absolute;background:#001119;color:#8ffaff;text-shadow:0 0 7px cyan;text-align:center;font:700 clamp(13px,2.6dvh,25px) monospace;display:grid;place-items:center;border-radius:6px;inset:35% 32% 55%;overflow:hidden}
 #black-extras .xb-pedal[data-slot="3"] output{inset:21% 11% 46%;border-radius:39%;font-size:clamp(15px,3dvh,26px);background:radial-gradient(#0b2934,#000)}
 #black-extras .xb-pedal output[hidden]{display:none}
 #black-extras p{color:#a2c7d7;font-size:13px;margin:10px 0}
 #black-extras .parameter-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:10px;padding:0}
 #black-extras .parameter-fields>*{background:#0b151c;border:1px solid #2a444f;border-radius:9px;padding:10px;min-width:0;margin:0}
 #black-extras .parameter-boolean,#black-extras .parameter-top{display:flex;justify-content:space-between;align-items:center;gap:5px}
 #black-extras .point-fader--knob{height:76px!important;margin:auto}
 #black-extras .parameter-label{font-size:13px}
 @media(max-width:600px){#black-extras main{grid-template-columns:1fr}#black-extras .xb-pedal{max-width:180px}#black-extras header{font-size:10px}}
 `
 document.head.append(style);document.body.append(dlg)
 const q=s=>dlg.querySelector(s),face=q('.xb-pedal'),screen=q('output'),actions=q('.xb-actions')
 let marker,panel,slot=0,metrics={}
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
  const note=live&&on&&metrics.tuner_hz>0&&metrics.tuner_confidence>.4
  if(slot===3){
   const tone=69+12*Math.log2(metrics.tuner_hz/(params.tuner_reference_hz||440)),key=Math.round(tone)
   screen.textContent=note?['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][(key%12+12)%12]+' · '+Math.round((tone-key)*100)+' ct':'—'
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
  sync()
 }
 function show(i){
  if(dlg.open)return
  select(i);dlg.showModal();sync()
 }
 titles.forEach((title,i)=>{
  const b=document.createElement('button');b.className='button subtle';b.type='button';b.textContent=title;b.onclick=()=>select(i);q('nav').append(b)
 })
 button.onclick=()=>show(slot)
 q('header button').onclick=()=>dlg.close()
 dlg.addEventListener('close',()=>{if(!dlg.open)restore()})
 dlg.addEventListener('keydown',e=>e.stopPropagation())
 window.addEventListener('benzai-meters',e=>{metrics=e.detail;sync()})
 window.addEventListener('guitair-audio-state',()=>queueMicrotask(sync))
 window.guitairDesktop?.store.subscribe(sync)
 for(const b of bar.querySelectorAll('.guitar-tool')){
  const t=b.textContent.trim().toUpperCase()
  if(t==='GATE'||t==='AFINADOR')b.addEventListener('click',e=>{e.stopImmediatePropagation();show(t==='GATE'?0:3)},true)
 }
}
