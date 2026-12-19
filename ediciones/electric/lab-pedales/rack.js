import {intervals,migrateTarget} from './afinacion.js?v=307'
// Black Edition. Common mechanical layout for all seven pedals.
// Each physical row follows the DSP order (drive, tone, level).

const models=[
  ['Overdrive','TS808',['Fuerza','Tono','Volumen']],
  ['Distorsión','RAT 2',['Fuerza','Filtro','Volumen']],
  ['Fuzz','Big Muff Pi',['Sostén','Tono','Volumen']],
  ['Metal','Alta ganancia',['Fuerza','Tono','Volumen']],
  ['Barrido','Wah manual',['Posición','Resonancia','Volumen']],
  ['Drop','Afinación grave',['Bajar','Mezcla','Volumen']],
  ['Expresión','Cambio de altura',['Pedal','Destino','Volumen']]
]
const tips=['Añade un toque de saturación','Dale más fuerza al riff','Engrosa las notas con grano','Ataque potente para riffs pesados','Mueve Posición para abrir el wah','Baja la afinación sin cambiar cuerdas','Mueve Pedal para deslizar la nota']
const defaults=models.map((_,i)=>i===3?Array(7).fill(.5):i===5?[0,1,.5]:i===6?[.5,8/9,.5]:[.5,.5,.5])
let bypass=false
export function bypassPedals(value){
 if(bypass!==!!value){bypass=!!value;send()}
}
// Solo probador eléctrico. El bit y la fila de mandos de Metal quedan
// reservados para las memorias anteriores y para el motor de Windows.
const unavailableMask=8
let mask=0,nodes=[],status
// La misma decisión pasa por el interruptor, el pedal momentáneo, las
// memorias y el show. No se alteran la biblioteca ni los mandos guardados.
let heavy=false,recheck,notice='',rateNote=''
const namesOf=m=>models.filter((_,i)=>m&(1<<i)).map(m=>m[0]).join(', ')
function refreshNotice(){
 const panel=globalThis.document?.getElementById('rack-limit')
 if(!panel)return
 const message=[rateNote,notice].filter(Boolean).join(' ')
 panel.hidden=!message
 if(panel.textContent!==message)panel.textContent=message
}
export function rackRateNotice(message){
 rateNote=message
 refreshNotice()
}
export function heavyChain(p){
 return !!(p.amp_enabled&&p.amp_type===26&&p.pitch_enabled&&p.wah_enabled&&
   p.saturation_enabled&&p.comp_enabled&&p.reverb_enabled&&p.delay_enabled&&
   p.mod_enabled&&(p.eq_enabled||p.eq8_enabled))
}
export function rackLoad(p){
 const next=heavyChain(p)
 if(next===heavy)return
 heavy=next
 recheck?.()
}
function allowed(requested){
 requested&=~unavailableMask
 if(!heavy)return requested
 // Con el E2 y las ocho etapas activas, conservar solo las ramas
 // probadas de barrido y afinación. Los ajustes de saturación se guardan.
 return requested&112
}
const controls=defaults.map(row=>row.slice())
// Exceso RMS con Barrido detrás de saturaciones, indexado por los
// cuatro bits inferiores (DI eléctrica 48 kHz, 0–4 s, niveles al centro).
// Solo recortar aumentos. Se aplica con la rampa del procesador, sin AGC.
const sweepExcess=[0,0,3,5,0,0,0,.24,1.89,3.86,4.72,5.38,0,1.58,2.57,3.95]
const maskObservers=new Set()
export function watchPedalMask(callback){
  maskObservers.add(callback)
  return ()=>maskObservers.delete(callback)
}
export function pedalMask(){return bypass||!nodes.length?0:mask}
let lastMask=0
function send(){
 const current=pedalMask()
 if(current!==lastMask){
   lastMask=current
   for(const callback of maskObservers)callback()
 }
 const trim=bypass?0:(mask&16)?sweepExcess[mask&15]:(mask&15)===12?.78:0
 for(const n of nodes)n.port.postMessage({mask:bypass?0:mask,controls,level:10**(-trim/20)})
}
export function disconnectPedals(){
 for(const n of nodes){n.disconnect();n.port.close()}
 nodes=[];send()
 status?.('Pulsa «Probar toma real» o inicia el audio')
}
export async function wirePedals(ctx,src,dst,channel){
 const split=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(2)
 function fallback(){
   merge.disconnect()
   disconnectPedals()
   src.connect(dst)
   status?.('Error de pedales · señal directa')
 }
 try{
   for(const file of ['circuitos','audio'])await ctx.audioWorklet.addModule(new URL('./'+file+'.js?v=331c',import.meta.url))
   // Si el navegador no admite el módulo, conservar el procesador JS.
   const optionalModule=async file=>{
     try{
       const response=await fetch(new URL(file,import.meta.url))
       if(response.ok)return await WebAssembly.compile(await response.arrayBuffer())
     }catch{}
   }
   const [stack,pitch]=await Promise.all([optionalModule('./stack-331c.wasm?v=331c'),optionalModule('./pitch.wasm?v=184')])
   src.connect(split)
   for(const i of channel===2?[0,1]:[channel]){
     const n=new AudioWorkletNode(ctx,'guitair-pedals-01',{processorOptions:{stack,pitch,unavailableMask},outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'})
     nodes.push(n)
     split.connect(n,i)
     n.connect(merge,0,i)
     n.onprocessorerror=()=>{if(nodes.includes(n))fallback()}
   }
   send()
   merge.connect(dst)
   status?.('Conectados a la entrada')
 }catch(e){
   if(ctx.state==='closed')throw e
   console.warn(e);fallback()
 }
}
export function mountPedals(){
 const cards=[]
 const panel=document.createElement('div')
 panel.id='rack-limit';panel.setAttribute('role','status');panel.hidden=true
 panel.style.cssText='margin:.5rem 0;padding:.7rem .9rem;border-inline-start:3px solid #ffc067;color:#ffe1ae;background:#241f1b;border-radius:6px;font-size:.9rem;line-height:1.45;overflow-wrap:anywhere'
 const board=document.querySelector('#families')
 if(board)board.before(panel)
 else document.querySelector('.chain-section').prepend(panel)
 refreshNotice()
 const sheet=document.createElement('style')
 sheet.textContent=`*{box-sizing:border-box}h2{margin:2px 0}header,footer,nav,.bar,.cap,aside{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{padding:8px 0;border-bottom:1px solid #33434e}
.logo{letter-spacing:.32em;font-size:15px;font-weight:900}
small,.type,footer{font:600 11px ui-monospace,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:#9db6c7}
h1{font-size:clamp(24px,3vw,37px);font-weight:620;letter-spacing:-.04em;margin:.35em 0}
.bar{margin:12px 0}
button,.button{font-size:14px;font-family:inherit;font-weight:650;padding:12px 16px;color:#e5f5ff;background:linear-gradient(#203343,#101b24);border:1px solid #395261;box-shadow:inset 0 1px #fff1,0 3px 8px #0004;border-radius:8px;cursor:pointer;transition:border-color .16s}
button:hover,.button:hover{border-color:#9ceafc}
button:focus-visible,.button:focus-within{outline:2px solid #7deafd;outline-offset:3px}
button:active{transform:translateY(1px)}
#play,button[aria-pressed=true]:not(.foot){background:linear-gradient(#a4faf7,#4ed6ec);color:#082733;border-color:#73e4ff}
#play[aria-pressed=true],#live[aria-pressed=true]{background:#e48a7f;border-color:#f9bcae;color:#31100a}
aside{background:#0a121acc;padding:5px 10px;border:1px solid #33454f;border-radius:10px;font-size:14px}
#status{color:#b3d0dd;max-width:100%;overflow-wrap:anywhere}
meter{width:105px;accent-color:#44d8ed}input[type=range]{accent-color:#62d9ed;vertical-align:middle;width:125px}
.rack{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:9px auto}
article{background:linear-gradient(170deg,#16232d,#090e13 55%);border:1px solid #2d3a45;border-radius:14px;overflow:hidden}
article.on{border-color:#74c8d5;box-shadow:0 0 22px #00deff0c}
.cap:before{content:"";width:17px;height:15px;flex:none;background:url(./assets/amp-editor/benzai-b-relieve.webp) center/contain no-repeat;opacity:.76;pointer-events:none}.cap{padding:8px 12px;font-size:20px;letter-spacing:-.025em;font-weight:700;gap:4px}
.on .type,#active{color:#76e9ef}
.well{height:clamp(185px,calc(94dvh - 342px),488px);background:#080a0d;display:grid;place-items:center;overflow:hidden;container-type:size}
.pedal{position:relative;width:min(100cqw,calc(100cqh * var(--r)));aspect-ratio:var(--r);isolation:isolate;user-select:none}
.pedal{background-repeat:no-repeat;--lit:#84faff}
.knob,.foot,.led{position:absolute;translate:-50% -50%;border-radius:50%;padding:0;border:0;aspect-ratio:1;box-shadow:none;background:transparent}
.knob{touch-action:none;cursor:ns-resize;background:repeating-conic-gradient(#fff1 0deg,#fff0 1deg,#0001 2deg),conic-gradient(from -20deg,#181617,#9ea2a8 18%,#242327 30%,#605b5b 49%,#1e1b1a 67%,#777370 82%,#181617);box-shadow:inset 0 0 0 1px #d6c6ad66}
.knob:after{content:"";position:absolute;top:1%;left:46%;width:8%;height:47%;border-radius:4px;background:white;box-shadow:0 0 1px 1px #000a,0 0 4px var(--lit)}
.knob:hover,.knob:focus-visible,.foot:hover{box-shadow:0 0 10px 1px #65eaff99}
.led{pointer-events:none;background:radial-gradient(circle at 35% 30%,#70392b 0%,#39130b 25%,#160606 67%,#170804 75%);box-shadow:0 0 3px 1px #190808}
.on .led{background:radial-gradient(circle at 35% 30%,white 7%,#fff9c3 19%,#ff874a 43%,#ff361b 71%,#db1400 85%);box-shadow:0 0 6px 2px #ff641fcc,0 0 18px #f10}
.foot:active{background:#1115;box-shadow:inset 0 3px 5px 1px #000a}
.foot:active:after{content:"";position:absolute;inset:24%;background:linear-gradient(120deg,#9c9692,#524d49);border-radius:50%;box-shadow:inset 0 3px 6px black;transform:translateY(4%)}
.vals{display:flex;text-align:center;padding:11px 0}
.vals div{flex:1;font:11px ui-monospace,Consolas,monospace;letter-spacing:.04em;text-transform:uppercase;color:#abbfc9}
.vals div+div{border-left:1px solid #27353d}
output{color:#9eeefb;font:600 14px ui-monospace,Consolas,monospace}
.vals output{display:block;margin-top:4px}
article.new .vals.expression{container-type:inline-size}
article.new .vals.expression div{min-width:0;white-space:nowrap;font-size:clamp(8px,3.2cqw,10px);letter-spacing:0}
article.new .vals.expression output{font-size:clamp(9px,4.1cqw,12px)}
article.new .vals.expression div:nth-child(3){flex:1.35}
.toggle{width:calc(100% - 26px);margin:0 13px 13px}
footer{line-height:1.5;letter-spacing:.035em;text-transform:none;font-size:12px}
#file{position:absolute;width:1px;height:1px;opacity:0}
@media(max-width:850px){.rack{gap:5px}.cap{font-size:16px;padding:9px}.vals div{font-size:9px}.well{height:min(42vw,max(185px,calc(94dvh - 355px)))}.type{font-size:10px}}
@media(max-width:650px){.rack{display:block}article{margin-bottom:16px}.well{height:min(105vw,440px)}.bar{gap:4px}nav{gap:5px}button,.button{font-size:13px;padding:11px}.vals div{font-size:11px}.type{font-size:11px}header small{font-size:9px}aside{position:sticky;top:0;z-index:3;background:#0a121a}.cap{font-size:20px}}

.rack{grid-template-columns:repeat(var(--count,4),minmax(0,1fr))}
article[hidden]{display:none}
nav{padding:8px 0;justify-content:flex-start;gap:5px}
nav button{padding:8px 12px}
.tip{font-size:13px;color:#bdd4dc;padding:0 10px 8px;min-height:37px}
.new .pedal{container-type:inline-size}
.new .knob{box-shadow:0 0 0 1cqw #18191c,0 0 0 1.3cqw #8a9095,0 0 0 3cqw #111,0 0 0 3.3cqw #41545c,0 3cqw 6cqw #000}
.new .foot{background:linear-gradient(145deg,#eee,#393a3c 36%,#ccc 58%,#161717 76%,#999);box-shadow:0 0 0 .9cqw #060808,0 0 0 1.4cqw #666,0 2cqw 4cqw black}
.new .foot:after{content:"";position:absolute;inset:17%;border-radius:50%;background:linear-gradient(122deg,#444,#e4e8e9 32%,#6f7378 75%,#ccc);box-shadow:0 0 0 1cqw #151719,0 1cqw 2cqw black}
.new .foot:active:after{transform:translateY(6%)}
.new .led{box-shadow:0 0 0 .8cqw #707579,0 1cqw 3cqw black;background:radial-gradient(circle at 32% 25%,#56646c,#0b1016 50%)}
.on .led{background:radial-gradient(circle at 38% 33%,white 9%,#66fbff 28%,#0085ce 70%);box-shadow:0 0 14px #00eaff}
.badge{position:absolute;top:41%;left:14%;width:72%;border:1px solid #72777c;background:linear-gradient(#292d34,#121316);border-radius:1.6cqw;box-shadow:0 1cqw 3cqw black,inset 0 1px #ffffff36;text-align:center;font:bold italic 7cqw/2 Arial;letter-spacing:.06em;text-transform:uppercase}
.engrave{position:absolute;top:12%;translate:-50%;font:700 3.5cqw Arial;text-transform:uppercase}
@media(max-width:850px){.rack{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-height:780px) and (min-width:851px){.well{height:clamp(178px,calc(94dvh - 380px),345px)}}
header,.vals,.vals div+div{border-color:#37383a}
aside,.well{background:#0b0c0e;border-color:#343538}
article{background:linear-gradient(#222326,#111214);border-color:#323336}
button:not(.knob,.foot){background:var(--bz-key);box-shadow:var(--bz-rim);border-color:#101113}
button[aria-pressed=true]:not(.foot){background:var(--bz-on);box-shadow:var(--bz-lit);color:#bdfbff;border-color:#15181a}
.tip,.vals div,small,.type,footer{color:#c8c9cc}

 .new .foot,.new .foot:after{box-shadow:none!important;background:none!important;border:none!important}
 .new .foot:active{background:#0004!important}
 .new .knob{box-shadow:0 0 0 1px #101215!important}
 :host{display:block;min-width:0;color:#eefaff}
 article{display:flex;height:100%;flex-direction:column}
 .well{height:auto;min-height:170px;flex:1}
 .tip{min-height:34px}
 .toggle{font-size:13px;padding:10px}
 `
 const setters=models.map(()=>[])
 let momentary=false,held=null,dropHost
 const stableMask=()=>held===null?mask:(mask&~32)|held.base
 function releaseDrop(){
   if(held===null)return
   const next=stableMask()
   held=null
   choose(next,false)
 }
 function setMomentary(on){
   releaseDrop()
   momentary=on
   dropHost.dataset.momentary=String(on)
   dropHost.dispatchEvent(new Event('drop-mode'))
 }
 function bindDrop(button){
   button.style.touchAction='none'
   const press=key=>{
     if(held!==null)return
     held={key,base:mask&32}
     choose(5)
   }
   const end=key=>{if(held?.key===key)releaseDrop()}
   button.onpointerdown=e=>{
     if(!momentary||e.button!==0||held!==null)return
     button.setPointerCapture(e.pointerId)
     press(e.pointerId)
   }
   button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>end(e.pointerId)
   button.onkeydown=e=>{
     if(!momentary||![' ','Enter'].includes(e.key))return
     e.preventDefault()
     if(!e.repeat)press(e.key)
   }
   button.onkeyup=e=>end(e.key)
   button.addEventListener('blur',releaseDrop)
   button.addEventListener('click',e=>{
     if(momentary){e.preventDefault();e.stopImmediatePropagation()}
   },true)
 }
function choose(id,toggle=true){
  const requested=toggle?(id<0?0:mask^(1<<id)):id&127
  const safe=allowed(requested)
  mask=safe===requested||!toggle?safe:mask
  panel.dataset.requestedMask=String(requested)
  panel.dataset.activeMask=String(mask)
  const off=requested&~mask
  const excluded=off&unavailableMask
  const blocked=off&~unavailableMask
  notice=(excluded?'Metal no está disponible en el probador eléctrico.':'')
  if(blocked)notice+=(notice?' ':'')+('E2 con la cadena completa admite Barrido, Drop y Expresión. En uso en el rack · '+(namesOf(mask)||'ninguno')+'. Sin activar · '+namesOf(blocked)+'. Para combinar más pedales, apaga el EQ o cambia de ampli.')
  refreshNotice()
  cards.forEach((card,i)=>{
    const on=!!(mask&(1<<i))
    card.classList.toggle('on',on);card.getRootNode().host.dataset.on=String(on)
    card.querySelectorAll('.toggle,.foot').forEach(b=>b.setAttribute('aria-pressed',String(on)))
    card.querySelector('.toggle').textContent=on?'●　Activo · apagar':'Activar '+models[i][0]
  })
  document.dispatchEvent(new Event('rack-change'))
  send()
}
models.forEach(([name,reference,labels],id)=>{
  const w=192,h=256,top=0
  const layout=[[54,102,151,39,102,184,216],[46,94,145,39,94,184,216],[37,87,135,39,86,184,216],[48,97,146,43,97,181,213],[48,98,147,43,98,181,213],[48,97,146,43,97,181,213],[48,98,147,43,98,181,213]][id]
  const left=0,xLed=layout[4],yLed=layout[6],knobs=labels.map((label,i)=>[layout[i],label])
  const card=document.createElement('article')
  card.innerHTML='<div class="cap">'+name+'<span class="type">0'+(id+1)+'</span></div><div class="well"><div class="pedal"><span class="led"></span><button class="foot"></button></div></div><div class="vals"></div><button class="toggle"></button>'
  card.querySelector('.cap').title='Referencia · '+reference
  const tip=document.createElement('div')
  tip.className='tip';tip.textContent=tips[id]
  card.querySelector('.cap').after(tip)
  const host=document.createElement('div')
  host.dataset.rack='r'+id
  host.dataset.name=name
  const shadow=host.attachShadow({mode:'open'})
  shadow.append(sheet.cloneNode(true),card)
  cards.push(card)
  if(!(unavailableMask&(1<<id)))document.querySelector('.chain-section').append(host)
  const face=card.querySelector('.pedal')
  face.style.setProperty('--r',w/h)

  {
    card.classList.add('new')
    face.style.backgroundImage='url("'+new URL('../../black-'+(id<3?1:6)+'.png',import.meta.url).href+'")'
    face.style.backgroundSize=id<3?'400% 200%':'214% 200%'
    face.style.backgroundPosition=id<3?((id+1)*100/3)+'% 100%':(id%2?8:92)+'% '+(id>=5?100:0)+'%'
  }
  const place=(el,x,y,r)=>Object.assign(el.style,{left:(x-left)/w*100+'%',top:(y-top)/h*100+'%',width:2*r/w*100+'%'})
  place(face.querySelector('.led'),xLed,yLed,8)
  const sw=face.querySelector('.foot')
  place(sw,xLed,layout[5],22)
  sw.setAttribute('aria-label','Interruptor de '+name)
  card.querySelector('.toggle').onclick=sw.onclick=()=>choose(id)
  if(id===5){
    dropHost=host
    bindDrop(sw)
    host.bindDrop=bindDrop
    host.toggleDropMode=()=>{setMomentary(!momentary);document.dispatchEvent(new Event('rack-change'))}
    window.addEventListener('blur',releaseDrop)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseDrop()})
  }
  const expressionTarget=()=>intervals[Math.round((intervals.length-1)*controls[6][1])]
  const signedSteps=n=>(n>0?'+':'')+Number(n.toFixed(2)).toString().replace('.',',')+' st'
  let actual
  if(id===6){
    const meters=card.querySelector('.vals')
    meters.classList.add('expression')
    actual=document.createElement('div')
    actual.innerHTML='Actual<output aria-live="off"></output>'
    actual.title='Transposición con el pedal en esta posición, en semitonos'
    meters.append(actual)
  }
  knobs.forEach(([x,label],i)=>{
    let which=i
    const b=document.createElement('button'),cell=document.createElement('div')
    cell.innerHTML=label+'<output></output>'
    if(actual&&i<2)actual.before(cell)
    else card.querySelector('.vals').append(cell)
    b.className='knob';b.setAttribute('role','slider');b.setAttribute('aria-label',name+' '+label)
    b.setAttribute('aria-valuemin',0);b.setAttribute('aria-valuemax',100);b.setAttribute('aria-orientation','vertical')
    {
      const text=document.createElement('span')
      text.className='engrave';text.textContent=label;text.style.left=x/w*100+'%';
    }
    face.append(b);place(b,x,layout[3],15)
    let value=.5,last,pid
    function set(v,quiet=false){
      value=Math.min(1,Math.max(0,v))
      b.style.rotate=(270*value-135)+'deg'
      const shown=(value*100).toFixed(1)
      b.setAttribute('aria-valuenow',shown);b.title=label+' '+shown+' %'
      controls[id][which]=value
      const display=id===3&&which>=3?(which===5?Math.round(200*25**value)+' Hz':(30*value-15).toFixed(1).replace('.',',')+' dB'):id===5&&i===0?'−'+(1+Math.round(value*11))+' st':id===6&&i===1?signedSteps(expressionTarget()):shown.replace('.',',')+' %'
      cell.lastChild.value=display;b.setAttribute('aria-valuetext',display);b.title=label+' '+display+(id===3&&which===5&&controls[3][4]===.5?' · Ajusta Medios fuera de 0 dB para oír el cambio.':'')
      if(actual&&i<2)actual.lastChild.value=signedSteps(expressionTarget()*controls[6][0])
      if(!quiet)send()
    }
    if(id===3&&i===1){
      const menu=document.createElement('select')
      menu.setAttribute('aria-label','Metal · Banda de tono')
      menu.style.cssText='font:600 10px system-ui;color:#b8f9ff;background:#101417;border:1px solid #395963;border-radius:4px;max-width:100%;padding:1px;cursor:pointer'
      for(const [key,text] of [[3,'Graves'],[4,'Medios'],[5,'Hz medios'],[6,'Agudos'],[1,'Tono clásico']]){
        menu.add(new Option(text,String(key)))
      }
      cell.firstChild.replaceWith(menu)
      const selectBand=()=>{
        which=Number(menu.value)
        label=menu.selectedOptions[0].text
        b.setAttribute('aria-label','Metal '+label)
        set(controls[3][which],true)
        const hint=which===5&&controls[3][4]===.5?'Medios está en 0 dB. Sube o baja Medios para oír el cambio de frecuencia.':''
        menu.title=hint
        if(hint){
          b.setAttribute('aria-description',hint)
          menu.setAttribute('aria-description',hint)
        }else{
          b.removeAttribute('aria-description')
          menu.removeAttribute('aria-description')
        }
      }
      menu.onchange=selectBand
      setters[id].push(v=>{controls[3][1]=v;menu.value=v===.5?'3':'1';selectBand()})
      selectBand()
    }else setters[id].push(set)
    b.onpointerdown=e=>{
      if(e.button!==0||pid!=null)return
      pid=e.pointerId;b.setPointerCapture(pid);last=e.clientY
    }
    b.onpointermove=e=>{
      if(e.pointerId!==pid)return
      set(value+(last-e.clientY)/(e.shiftKey?1600:240));last=e.clientY
    }
    b.onlostpointercapture=()=>{pid=null}
    b.onkeydown=e=>{
      // One keypress per musical detent, even after a partial mouse drag.
      const steps=id===5&&i===0?11:id===6&&i===1?intervals.length-1:0
      const q=e.shiftKey?.001:.01
      const next=steps?(Math.round(value*steps)+1)/steps:value+q
      const prev=steps?(Math.round(value*steps)-1)/steps:value-q
      const v={ArrowUp:next,ArrowRight:next,ArrowDown:prev,ArrowLeft:prev,Home:0,End:1}[e.key]
      if(v!==undefined){e.preventDefault();set(v)}
    }
    b.ondblclick=()=>set(defaults[id][i])
    set(defaults[id][i])
  })
})
recheck=()=>{if(held!==null)releaseDrop();if(mask!==allowed(mask)||notice)choose(mask,false)}
choose(-1)
 return {
  unavailableMask,
  limitNotice:()=>notice,
  toggleAt(i){
   if(!Number.isInteger(i)||i<0||i>=models.length)return
   releaseDrop()
   choose(i,true)
  },
  names:models.map(m=>m[0]),
  read:()=>({mask:stableMask(),dropMomentary:momentary,expressionSteps:intervals.length,selected:31-Math.clz32(stableMask()),controls:controls.map(row=>row.slice())}),
  write(v){
   held=null
   setMomentary(v.dropMomentary===true)
   for(let j=3;j<7;j++)controls[3][j]=Number.isFinite(v.controls[3][j])?Math.max(0,Math.min(1,v.controls[3][j])):.5
   setters.forEach((row,i)=>row.forEach((set,j)=>set(i===6&&j===1?migrateTarget(v.controls[i][j],v.expressionSteps):v.controls[i][j],true)))
   choose(v.mask??(v.selected>=0?1<<v.selected:0),false)
  }
 }
}
