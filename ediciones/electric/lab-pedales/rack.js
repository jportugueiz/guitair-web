// Black Edition. Coordinates in the original 1536 × 1024 sprite.
// Each physical row follows the DSP order (drive, tone, level).
const artwork=new URL('../../black-1.png',import.meta.url)
const models=[
  ['Overdrive','TS808',405,[[492,'Gain'],[590,'Tone'],[687,'Level']],587,945],
  ['Distortion','RAT 2',772,[[865,'Dist'],[959,'Filter'],[1055,'Volume']],956,945],
  ['Fuzz','Big Muff Pi',1139,[[1227,'Sustain'],[1325,'Tone'],[1421,'Level']],1324,945]
]
let bypass=false
export function bypassPedals(value){
 if(bypass!==!!value){bypass=!!value;send()}
}
let selected=-1,nodes=[],status
const controls=models.map(()=>[.5,.5,.5])
function send(){
 for(const n of nodes)n.port.postMessage({selected:bypass?-1:selected,controls,level:1})
}
export function disconnectPedals(){
 for(const n of nodes){n.disconnect();n.port.close()}
 nodes=[]
 status?.('Inicia el probador o la interfaz')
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
   for(const file of ['circuitos','audio'])await ctx.audioWorklet.addModule(new URL('./'+file+'.js?v=fx98',import.meta.url))
   src.connect(split)
   for(const i of channel===2?[0,1]:[channel]){
     const n=new AudioWorkletNode(ctx,'guitair-pedals-01',{outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'})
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
 const open=document.createElement('button')
 open.className='button subtle'
 open.id='pedals-open'
 open.setAttribute('aria-haspopup','dialog')
 open.title='Black Edition · Referencias TS808, RAT 2 y Big Muff Pi'
 document.querySelector('[data-bank=guitar]').after(open)
 const dialog=document.createElement('dialog')
 dialog.id='pedals-panel'
 dialog.setAttribute('aria-label','Pedales de eléctrica')
 dialog.style.cssText='background:#0a1119;color:#eefaff;box-sizing:border-box;width:min(1120px,96vw);max-width:none;max-height:96dvh;overflow:auto;border:1px solid #395669;border-radius:16px;padding:0 16px 16px;margin:auto'
 const host=document.createElement('div')
 const root=host.attachShadow({mode:'open'})
 dialog.append(host)
 document.body.append(dialog)
 const $=s=>root.querySelector(s)
 root.innerHTML=`<style>*{box-sizing:border-box}h2{margin:2px 0}header,footer,nav,.bar,.cap,aside{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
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
.cap{padding:8px 12px;font-size:20px;letter-spacing:-.025em;font-weight:700;gap:4px}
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
.toggle{width:calc(100% - 26px);margin:0 13px 13px}
footer{line-height:1.5;letter-spacing:.035em;text-transform:none;font-size:12px}
#file{position:absolute;width:1px;height:1px;opacity:0}
@media(max-width:850px){.rack{gap:5px}.cap{font-size:16px;padding:9px}.vals div{font-size:9px}.well{height:min(42vw,max(185px,calc(94dvh - 355px)))}.type{font-size:10px}}
@media(max-width:650px){.rack{display:block}article{margin-bottom:16px}.well{height:min(105vw,440px)}.bar{gap:4px}nav{gap:5px}button,.button{font-size:13px;padding:11px}.vals div{font-size:11px}.type{font-size:11px}header small{font-size:9px}aside{position:sticky;top:0;z-index:3;background:#0a121a}.cap{font-size:20px}}
</style><header><div><small>BENZAI · BLACK EDITION</small><h2>Pedales de eléctrica</h2></div><button id="exit">Listo ×</button></header>
<aside><strong id="active"></strong><span id="state" role="status"></span><button id="off">Bypass de pedales</button></aside>
<section class="rack"></section><footer>Elige un pedal a la vez. Arrastra en vertical · Mayús para ajuste fino · Doble clic para centrar. El Drive de la pedalera es independiente.</footer>`
 status=text=>$('#state').textContent=text
 status('Inicia el probador o la interfaz')
 open.onclick=()=>dialog.showModal()
 $('#exit').onclick=()=>dialog.close()
 $('#off').onclick=()=>choose(-1)
 dialog.addEventListener('keydown',event=>event.stopPropagation())
function choose(id){
  selected=selected===id?-1:id
  root.querySelectorAll('article').forEach((card,i)=>{
    const on=selected===i
    card.classList.toggle('on',on)
    card.querySelectorAll('.toggle,.foot').forEach(b=>b.setAttribute('aria-pressed',String(on)))
    card.querySelector('.toggle').textContent=on?'●　Activo · pasar a limpio':'Activar '+models[i][0]
  })
  $('#active').textContent=selected<0?'Señal limpia':models[selected][0]
  open.textContent=selected<0?'PEDALES FX':'FX · '+models[selected][0]
  open.setAttribute('aria-pressed',String(selected>=0))
  send()
}
models.forEach(([name,reference,left,knobs,xLed,yLed],id)=>{
  const w=366,h=511,top=513
  const card=document.createElement('article')
  card.innerHTML='<div class="cap">'+name+'<span class="type">0'+(id+1)+'</span></div><div class="well"><div class="pedal"><span class="led"></span><button class="foot"></button></div></div><div class="vals"></div><button class="toggle"></button>'
  card.querySelector('.cap').title='Referencia · '+reference
  $('.rack').append(card)
  const face=card.querySelector('.pedal')
  face.style.setProperty('--r',w/h)
  face.style.backgroundImage='url("'+artwork.href+'")'
  face.style.backgroundSize=1536/w*100+'% '+1024/h*100+'%'
  face.style.backgroundPosition=left/(1536-w)*100+'% 100%'
  const place=(el,x,y,r)=>Object.assign(el.style,{left:(x-left)/w*100+'%',top:(y-top)/h*100+'%',width:2*r/w*100+'%'})
  place(face.querySelector('.led'),xLed,yLed,15)
  const sw=face.querySelector('.foot')
  place(sw,xLed,879,41)
  sw.setAttribute('aria-label','Interruptor de '+name)
  card.querySelector('.toggle').onclick=sw.onclick=()=>choose(id)
  knobs.forEach(([x,label],i)=>{
    const which=i,b=document.createElement('button'),cell=document.createElement('div')
    cell.innerHTML=label+'<output></output>'
    card.querySelector('.vals').append(cell)
    b.className='knob';b.setAttribute('role','slider');b.setAttribute('aria-label',name+' '+label)
    b.setAttribute('aria-valuemin',0);b.setAttribute('aria-valuemax',100);b.setAttribute('aria-orientation','vertical')
    face.append(b);place(b,x,586,28)
    let value=.5,last,pid
    function set(v){
      value=Math.min(1,Math.max(0,v))
      b.style.rotate=(270*value-135)+'deg'
      const shown=(value*100).toFixed(1)
      b.setAttribute('aria-valuenow',shown);b.title=label+' '+shown+' %'
      cell.lastChild.value=shown.replace('.',',')+' %'
      controls[id][which]=value
      send()
    }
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
      const q=e.shiftKey?.001:.01
      const v={ArrowUp:value+q,ArrowRight:value+q,ArrowDown:value-q,ArrowLeft:value-q,Home:0,End:1}[e.key]
      if(v!==undefined){e.preventDefault();set(v)}
    }
    b.ondblclick=()=>set(.5)
    set(.5)
  })
})
choose(-1)
}
