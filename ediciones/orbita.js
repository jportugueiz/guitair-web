const edition=document.documentElement.dataset.edition
const initial={mix:.42,drive:.28,pitch:.45,space:.62,feedback:.46}
const state={...initial,enabled:false,hold:false,edition,bpm:120}
let node,failed=false,bypass=false,draw=()=>{}
function sync(){
 node?.port.postMessage({...state,enabled:state.enabled&&!bypass,hold:state.hold&&!bypass})
 draw()
}
export function tempo(params){
 if(state.bpm===params.bpm&&bypass===!!params.bypass)return
 state.bpm=params.bpm||120
 bypass=!!params.bypass
 if(bypass)state.hold=false
 sync()
}
export function stopOrbit(){
 node?.disconnect();node?.port.close();node=null;state.hold=false
 draw()
}
export async function connectOrbit(ctx,src,dest){
 function direct(){
  stopOrbit();failed=true
  src.disconnect();src.connect(dest);draw()
 }
 try{
  await ctx.audioWorklet.addModule(new URL('./orbita-worklet.js?v=orbit307',import.meta.url))
  if(ctx.state==='closed')return
  failed=false
  const current=node=new AudioWorkletNode(ctx,'benzai-orbita',{outputChannelCount:[2],processorOptions:{...state,enabled:state.enabled&&!bypass}})
  current.onprocessorerror=()=>{if(node===current)direct()}
  src.connect(current).connect(dest)
  sync()
 }catch(e){console.warn(e);direct()}
}
export function mountOrbit(){
 const tab=document.createElement('button')
 tab.id='orbit-open';tab.type='button';tab.className='button subtle'
 document.querySelector('.guitar-bank-controls').prepend(tab)
 const d=document.createElement('article')
 d.tabIndex=-1;d.className='orbit-inline'
 d.id='orbit';d.setAttribute('aria-label','Benzai Órbita')
 d.innerHTML=`<div id="orb-pedal">
  <div id="orb-params"></div>
  <button id="orb-active" type="button"></button><button id="orb-hold" type="button"></button>
 </div>
 <div id="orb-panel">

  <h2>ÓRBITA</h2><output id="orb-tempo"></output>
  <div id="orb-values"></div>
  <div id="orb-indicators"><span>ON</span><span>HOLD</span></div>
  <p id="orb-message" role="status"></p>
  <p id="orb-tips">Arrastra en vertical · Mayús para afinar · Doble clic para restablecer</p>
  <button id="orb-reset">Restablecer controles</button>
 </div>`
 function attach(){
  if(d.closest('#families'))return
  const chain=document.getElementById(document.body.dataset.guitarBank==='guitar'?'guitar-effect-chain':'effect-chain')
  if(chain&&d.parentElement!==chain)chain.append(d)
 }
 attach()
 document.addEventListener('guitair-bank-rendered',attach)
 document.querySelector('.guitar-bank-controls').addEventListener('click',attach)
 const $=id=>d.querySelector('#orb-'+id)
 // Coordenadas de los centros del metal, relativas a la hoja de 1536 × 1024.
 const refresh=[]
 const controls=[
   ['mix','Mezcla',1238,628],['drive','Drive',1337,628],['pitch','Armonía',1439,628],
   ['space','Espacio',1261,728],['feedback','Ecos',1418,728]
 ]
 for(const [key,name,x,y] of controls){
  const label=document.createElement('label')
  label.style.left=(x-1148)/388*100+'%'
  label.style.top=(y-490)/534*100+'%'
  label.innerHTML='<i></i><input type="range" min="0" max="100" id="orb-'+key+'" aria-label="'+name+'">'
  // El disco gira en el interior del bisel fijo y cubre la marca impresa.
  label.firstChild.style.backgroundPosition=(x-26)/(1536-52)*100+'% '+(y-26)/(1024-52)*100+'%'
  $('params').append(label)
  const row=document.createElement('label')
  row.htmlFor='orb-'+key
  row.innerHTML=name+'<output></output>'
  $('values').append(row)
  const input=label.querySelector('input')
  function update(){
   const v=state[key]*100
   input.value=Math.round(v)
   label.style.setProperty('--turn',(v*2.7-135)+'deg')
   const text=Math.round(v)+' %'
   row.lastChild.textContent=text
   input.setAttribute('aria-valuetext',text)
   input.title=name+' · '+text
  }
  refresh.push(update)
  input.onfocus=()=>row.classList.add('selected')
  input.onblur=()=>row.classList.remove('selected')
  input.oninput=()=>{state[key]=+input.value/100;state.enabled=true;update();sync()}
  let start
  input.onpointerdown=e=>{
   e.preventDefault();input.focus();input.setPointerCapture(e.pointerId)
   start={y:e.clientY,v:+input.value}
  }
  input.onpointermove=e=>{
   if(!start||!input.hasPointerCapture(e.pointerId))return
   start.v=Math.max(0,Math.min(100,start.v+(start.y-e.clientY)/(e.shiftKey?10:2)))
   start.y=e.clientY;input.value=Math.round(start.v);input.oninput()
  }
  input.onlostpointercapture=()=>start=null
  input.ondblclick=()=>{state[key]=initial[key];update();sync()}
  $('reset').addEventListener('click',()=>{state[key]=initial[key];update()})
  update()
 }
 $('reset').addEventListener('click',()=>{state.hold=false;sync()})
 draw=()=>{
  const on=state.enabled&&!bypass&&!failed
  tab.textContent=on?'● ÓRBITA':'ÓRBITA'
  tab.setAttribute('aria-pressed',String(on))
  $('tempo').textContent=Math.round(45000/state.bpm)+' ms   /   '+state.bpm+' BPM'
  $('active').textContent=state.enabled?'Desactivar':'Activar'
  $('active').setAttribute('aria-pressed',String(on))
  $('hold').disabled=!on||!node
  $('hold').setAttribute('aria-pressed',String(state.hold))
  $('hold').textContent=state.hold?'Soltar':'Sostener'
  $('message').textContent=failed?'Órbita no cargó. Señal directa.':bypass?'Desactiva el bypass general para escuchar.':!node?'Inicia el audio o el probador para escuchar.':state.hold?'Eco sostenido. Toca encima o pulsa Soltar.':'Toca un acorde y pulsa Sostener para repetir su eco.'
  d.classList.toggle('lit',on)
  d.classList.toggle('holding',state.hold)
  $('active').title=state.enabled?'Desactivar Órbita':'Activar Órbita'
  $('hold').title=state.hold?'Soltar eco':'Sostener eco'
 }
 $('active').onclick=()=>{state.enabled=!state.enabled;state.hold=false;sync()}
 $('hold').onclick=()=>{state.hold=!state.hold;sync()}

 d.onkeydown=e=>e.stopPropagation()
 tab.onclick=()=>{
  window.guitairLiveWorkspace?.setView(true)
  attach()
  d.closest('details')?.setAttribute('open','');d.scrollIntoView({block:'center',inline:'center'})
  d.focus({preventScroll:true})
 }
 draw()
 return {
  read:()=>Object.fromEntries([...Object.keys(initial),'enabled'].map(k=>[k,state[k]])),
  write(v){
   for(const key of Object.keys(initial)){
    const value=v?.[key]
    state[key]=Number.isFinite(value)?Math.max(0,Math.min(1,value)):initial[key]
   }
   state.enabled=v?.enabled===true
   state.hold=false
   refresh.forEach(fn=>fn());sync()
  }
 }
}
