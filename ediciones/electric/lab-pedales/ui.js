'use strict'
const $=s=>document.querySelector(s)
const models=[
  ['TS808','Overdrive','ts808',1024,1536,[[273,274,115,'Overdrive'],[512,457,79,'Tone'],[755,274,115,'Level']],[513,155,24],[513,1207,110]],
  ['RAT 2','Distorsión','rat2',1122,1402,[[232,387,110,'Distortion'],[560,387,110,'Filter'],[890,387,110,'Volume']],[478,730,20],[560,1070,94]],
  ['Big Muff Pi','Fuzz','pi',1122,1402,[[262,276,92,'Volume',2],[560,276,92,'Tone',1],[860,276,92,'Sustain',0]],[556,969,22],[558,1166,84]]
]
let selected=-1,ctx,node,amp,raw,wet,source,stream,serial=0,ready,example
const controls=models.map(()=>[.5,.5,.5])
const local=window.package01
function send(){
  if(node)node.port.postMessage({selected,controls,level:10**(+$('#gain').value/20)})
}
function choose(id){
  selected=selected===id?-1:id
  document.querySelectorAll('article').forEach((card,i)=>{
    const on=selected===i
    card.classList.toggle('on',on)
    card.querySelectorAll('.toggle,.foot').forEach(b=>b.setAttribute('aria-pressed',String(on)))
    card.querySelector('.toggle').textContent=on?'●　Activo · pasar a limpio':'Activar '+models[i][0]
  })
  $('#active').textContent=selected<0?'Señal limpia':models[selected][0]
  send()
}
models.forEach(([name,type,pic,w,h,knobs,light,foot],id)=>{
  const card=document.createElement('article')
  card.innerHTML='<div class="cap">'+name+'<span class="type">'+type+'</span></div><div class="well"><div class="pedal"><img alt=""><span class="led"></span><button class="foot"></button></div></div><div class="vals"></div><button class="toggle"></button>'
  $('.rack').append(card)
  const face=card.querySelector('.pedal')
  face.style.setProperty('--r',w/h)
  face.querySelector('img').src=local?local[pic]:'../assets/pedals/'+pic+'.png'
  const place=(el,[x,y,r])=>Object.assign(el.style,{left:x/w*100+'%',top:y/h*100+'%',width:2*r/w*100+'%'})
  place(face.querySelector('.led'),light)
  const sw=face.querySelector('.foot')
  place(sw,foot)
  if(id===0)Object.assign(sw.style,{borderRadius:'6%',aspectRatio:'1.48'})
  sw.setAttribute('aria-label','Interruptor de '+name)
  card.querySelector('.toggle').onclick=sw.onclick=()=>choose(id)
  knobs.forEach(([x,y,r,label,k],i)=>{
    const which=k??i,b=document.createElement('button'),cell=document.createElement('div')
    cell.innerHTML=label+'<output></output>'
    card.querySelector('.vals').append(cell)
    b.className='knob';b.setAttribute('role','slider');b.setAttribute('aria-label',name+' '+label)
    b.setAttribute('aria-valuemin',0);b.setAttribute('aria-valuemax',100);b.setAttribute('aria-orientation','vertical')
    face.append(b);place(b,[x,y,r])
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
choose(0)
function level(){
  const db=Number($('#gain').value)
  $('#db').value=db+' dB'
  send()
}
$('#gain').oninput=level
$('#amp').onchange=()=>{
  if(!wet)return
  const mix=$('#amp').checked?1:0
  raw.gain.setTargetAtTime(1-mix,ctx.currentTime,.012)
  wet.gain.setTargetAtTime(mix,ctx.currentTime,.012)
}
async function init(){
  if(!ctx)ctx=new AudioContext({latencyHint:'interactive'})
  await ctx.resume()
  if(!ready)ready=(async()=>{
    if(!ctx.audioWorklet)throw Error('Abre el archivo en Edge o Chrome actualizado.')
    const url=local?'data:text/javascript;charset=utf-8,'+encodeURIComponent(local.dsp):null
    if(url){
      await ctx.audioWorklet.addModule(url)
    }else{
      await ctx.audioWorklet.addModule('circuitos.js?v=292')
      await ctx.audioWorklet.addModule('audio.js?v=292')
    }
    node=new AudioWorkletNode(ctx,'guitair-pedals-01',{outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'})
    node.onprocessorerror=()=>stop('Se detuvo el procesador. Vuelve a abrir el banco.')
    node.port.onmessage=e=>{$('#vu').value=Math.max(e.data,$('#vu').value*.84)}
    const config=local?local.clean:(await (await fetch('../ediciones/electric-208v.json')).json()).document.presets.find(p=>p.name==='Cristal limpio').versions[0].params
    const params={...config,reverb_enabled:false,eq_enabled:false,cab_enabled:true,cab_type:2,cab_mix:1}
    await ctx.audioWorklet.addModule(local?'data:text/javascript;charset=utf-8,'+encodeURIComponent(local.wk):'../worklet-208-led83.js')
    const bytes=local?Uint8Array.from(atob(local.wasm),c=>c.charCodeAt(0)).buffer:await (await fetch('../pedal-dsp-208v.wasm')).arrayBuffer()
    const module=await WebAssembly.compile(bytes)
    amp=new AudioWorkletNode(ctx,'pedalera-dsp',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{module,params,channel:0,loopSeconds:1}})
    amp.onprocessorerror=()=>stop('El amplificador se detuvo. Vuelve a abrir el banco.')
    raw=ctx.createGain();wet=ctx.createGain()
    raw.gain.value=$('#amp').checked?0:1
    wet.gain.value=1-raw.gain.value
    node.connect(raw).connect(ctx.destination)
    node.connect(amp).connect(wet).connect(ctx.destination)
    send()
  })().catch(e=>{ready=null;throw e})
  return ready
}
function stop(text='Detenido'){
  serial++
  if(source){source.disconnect();source.stop?.();source=null}
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
  if(ctx)ctx.suspend().catch(()=>{})
  $('#status').textContent=text;$('#vu').value=0
  for(const s of ['#play','#live'])$(s).setAttribute('aria-pressed','false')
}
async function start(kind,file){
  stop('Preparando audio…')
  const token=serial
  try{
    await init()
    if(token!==serial)return
    if(kind==='live'){
      $('#status').textContent='Usa audífonos y permite la entrada de audio.'
      const s=await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:false,echoCancellation:false,noiseSuppression:false}})
      if(serial!==token){s.getTracks().forEach(t=>t.stop());return}
      stream=s
      s.getAudioTracks()[0].onended=()=>{if(token===serial)stop('Entrada desconectada')}
      source=ctx.createMediaStreamSource(s)
      $('#status').textContent='En vivo · '+s.getAudioTracks()[0].label
      $('#live').setAttribute('aria-pressed','true')
    }else{
      let buffer=example
      if(file)buffer=await ctx.decodeAudioData(await file.arrayBuffer())
      else if(!buffer){
        const bytes=local?Uint8Array.from(atob(local.di),c=>c.charCodeAt(0)).buffer:await (await fetch('../assets/amp-editor/electric-di-78.wav')).arrayBuffer()
        example=buffer=await ctx.decodeAudioData(bytes)
      }
      if(token!==serial)return
      source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.start()
      $('#status').textContent=(file?file.name:'Guitarra limpia')+' · '+Math.round(buffer.duration)+' s en bucle'
      if(!file)$('#play').setAttribute('aria-pressed','true')
    }
    source.connect(node)
  }catch(e){if(serial===token)stop('Audio no disponible · '+e.message)}
}
$('#play').onclick=()=>start('example')
$('#stop').onclick=()=>stop()
$('#live').onclick=()=>stream?stop():start('live')
$('#file').onchange=e=>{const f=e.target.files[0];if(f)start('file',f);e.target.value=''}
window.addEventListener('pagehide',()=>stop())
