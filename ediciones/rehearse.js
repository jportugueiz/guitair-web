export function rehearse(audio,register,options={}){
 const d=document.createElement('dialog')
 d.id='ga-take'
 d.setAttribute('aria-label','Grabar ensayo')
 d.innerHTML=`<style>
 #ga-take{width:min(940px,94vw);box-sizing:border-box;max-height:94dvh;overflow:auto;background:linear-gradient(#222529,#101113);border:1px solid #50555a;border-radius:18px;padding:clamp(12px,3vw,28px);color:#edf4fa;box-shadow:0 24px 80px #000;font:15px system-ui}
 #ga-take::backdrop{background:#000c;backdrop-filter:blur(6px)}
 #ga-take div{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:12px 0}
 #ga-take strong{font-size:24px;flex:1}#ga-take small{color:#83efff;letter-spacing:2px}
 #ga-take :is(button,input,select){background:linear-gradient(#34383e,#141519);border:1px solid #53595e;border-radius:9px;color:white;font:600 15px system-ui;min-height:44px;padding:6px 14px;box-shadow:0 3px 5px #0009}
 #ga-take button{cursor:pointer;flex:auto}#ga-take button:disabled{opacity:.4;cursor:default}
 #ga-take [aria-pressed=true],#ga-take #commit{background:linear-gradient(#16404a,#072026);border-color:#53ecff}
 #ga-take #rec{color:#ff7883;border-color:#a94050}#ga-take output{font:600 26px monospace;color:#89f4ff}
 #ga-take canvas{display:block;width:100%;height:clamp(96px,21vh,205px);background:repeating-linear-gradient(90deg,#14242a 0 1px,transparent 1px 5%),#04090d;border-radius:9px}
 #ga-take input[type=range]{padding:0;width:100%;accent-color:cyan;min-height:24px;box-shadow:none}
 #ga-take meter{flex:1;min-width:90px;height:21px}#ga-take option{background:#15171a}
 #ga-take p{color:#b5c6d2;line-height:1.45}#ga-take #name{flex:1;min-width:110px}
 </style>
 <small>GuitAIr　 /　 PREPARAR SHOW</small>
 <div><strong>Grabar ensayo</strong><output>00:00.0</output></div>
 <div><span id="source">Entrada sin conectar</span><meter min="-60" max="0" low="-12" high="-3" optimum="-18" value="-60"></meter><span id="db">−∞ dB</span></div>
 <canvas width="1200" height="240"></canvas>
 <input type="range" id="seek" aria-label="Posición de escucha" min="0" max="1" step=".001" value="0" disabled>
 <div><button id="click" aria-pressed="false">Clic apagado</button>
 <label><input type="number" min="30" max="280" value="120" id="bpm"> BPM</label>
 <select aria-label="Compás" id="beats"><option>4/4</option><option>3/4</option><option>2/4</option></select>
 <label><input id="count" type="checkbox" checked> Cuenta previa</label></div>
 <div><button id="rec">● Grabar</button><button id="halt" disabled>■ Detener</button><button id="play" disabled>▶ Escuchar</button><button id="back" disabled>⏮ Inicio</button></div>
 <p role="status">Pulsa Grabar cuando estés listo. Usa audífonos para evitar que el micrófono capte el clic.</p>
 <div><input id="name" maxlength="60" aria-label="Nombre de canción" placeholder="Nombre de canción"><button id="cancel">Cancelar</button><button id="commit" disabled>Añadir al show</button></div>`
 document.body.append(d)
 d.showModal()
 const $=s=>d.querySelector(s),ctx=new AudioContext(),g=$('canvas').getContext('2d')
 let stream,an,rec,buffer,file,player,timer,frame,start=0,offset=0,next=0,beat=0,click=false,phase='ready',bars=[],done
 if(options.name){d.setAttribute('aria-label',options.name);$('strong').textContent=options.name;$('#name').placeholder='Nombre de la toma';$('#commit').textContent=options.commit}
 const guideUrl=options.guide?URL.createObjectURL(options.guide):null,guide=guideUrl?new Audio(guideUrl):null
 if(guide){guide.volume=.4;guide.ontimeupdate=()=>{if(phase==='record'&&guide.currentTime>=options.to)halt()};guide.onended=()=>{if(phase==='record')halt()}}
 const result=new Promise(r=>done=r)
 const msg=t=>$('p').textContent=t
 function state(p,t){
  phase=p;msg(t)
  const busy=['count','record','play'].includes(p)
  $('#rec').disabled=!['ready','review'].includes(p)
  $('#rec').textContent=file?'● Repetir':'● Grabar'
  $('#halt').disabled=!busy
  $('#play').disabled=$('#back').disabled=$('#seek').disabled=!buffer||!['review','play'].includes(p)
  $('#play').textContent=p==='play'?'Ⅱ Pausa':'▶ Escuchar'
  $('#commit').disabled=p!=='review'||!file
  for(const el of d.querySelectorAll('#count,#beats,#bpm,#click'))el.disabled=!['review','ready'].includes(p)
 }
 function release(){stream?.getTracks().forEach(t=>t.stop());stream=an=null}
 function silence(){clearInterval(timer);if(player){player.onended=null;player.stop();player=null}}
 function close(value){
  if(!d.open)return
  d.close();guide?.pause();if(guideUrl)URL.revokeObjectURL(guideUrl);silence();cancelAnimationFrame(frame)
  if(rec?.state==='recording'){rec.onstop=null;rec.stop()}
  release();ctx.close();d.remove();done(value)
 }
 register(()=>close())
 function cancel(){if(!(file||phase==='record'||phase==='decode')||confirm('¿Descartar el ensayo y salir?'))close()}
 d.oncancel=e=>{e.preventDefault();cancel()}
 $('#cancel').onclick=cancel
 $('#commit').onclick=()=>close(new File([file],$('#name').value.trim()||'Ensayo '+new Date().toLocaleTimeString('es'),{type:file.type}))
 const bpm=()=>Math.min(280,Math.max(30,+$('#bpm').value||120))
 function pulse(){
  if(ctx.currentTime+.025<next)return
  const o=ctx.createOscillator(),v=ctx.createGain(),at=Math.max(next,ctx.currentTime)
  o.frequency.value=beat%parseInt($('#beats').value)?950:1450
  v.gain.setValueAtTime(.12,at);v.gain.exponentialRampToValueAtTime(.0001,at+.05)
  o.connect(v).connect(ctx.destination);o.start(at);o.stop(at+.055)
  beat++;next=at+60/bpm()
 }
 function metro(){silence();beat=0;next=ctx.currentTime;pulse();timer=setInterval(pulse,12)}
 function toggle(on){
  click=on;$('#click').setAttribute('aria-pressed',on);$('#click').textContent=on?'Clic activo':'Clic apagado'
  if(on)metro();else silence()
 }
 $('#click').onclick=()=>{ctx.resume();toggle(!click)}
 const data=new Float32Array(2048)
 function paint(){
  const t=phase==='record'?ctx.currentTime-start:phase==='play'?offset+ctx.currentTime-start:offset
  const pad=n=>String(Math.floor(n)).padStart(2,'0')
  $('output').textContent=pad(t/60)+':'+pad(t%60)+'.'+Math.floor(t*10)%10
  let peak=0
  if(an){an.getFloatTimeDomainData(data);for(const x of data)peak=Math.max(peak,Math.abs(x))}
  $('meter').value=20*Math.log10(peak||.00001);$('#db').textContent=peak?Math.round(20*Math.log10(peak))+' dB':'−∞ dB'
  if(phase==='record'){bars.push(peak);if(bars.length>600)bars.shift();if(t>=1798)halt()}
  g.clearRect(0,0,1200,240);g.fillStyle='#66ecff';g.fillRect(0,120,1200,1)
  bars.forEach((x,i)=>{const h=115*Math.sqrt(x);g.fillRect(i*2,120-h,1.7,h*2)})
  if(buffer){$('#seek').value=t/buffer.duration;g.fillStyle='white';g.fillRect(1197*t/buffer.duration,0,3,240)}
  frame=requestAnimationFrame(paint)
 }
 paint()
 async function input(){
  const s=audio.stream?.active?audio.stream.clone():await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:false,noiseSuppression:false,echoCancellation:false}})
  if(!d.open){s.getTracks().forEach(t=>t.stop());return}
  stream=s;an=ctx.createAnalyser();ctx.createMediaStreamSource(s).connect(an)
  $('#source').textContent=s.getAudioTracks()[0].label||'Entrada de audio'
 }
 async function prepare(){
  state('connect','Conectando la entrada…')
  try{await ctx.resume();await input();state('ready','Comprueba el nivel y pulsa Grabar. Usa audífonos para que el clic no entre por el micrófono.')}
  catch{release();state('ready','No se pudo conectar. Revisa el permiso de micrófono y pulsa Grabar para reintentar.')}
 }
 function review(){state('review','Escucha la toma o desplázate por la onda. Solo se guardará al añadirla al show.')}
 $('#rec').onclick=async()=>{
  if(file&&!confirm('¿Reemplazar esta toma con una nueva grabación?'))return
  if(!stream)await prepare()
  if(!stream||!d.open)return
  const chunks=[]
  try{
   rec=new MediaRecorder(stream)
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   rec.onstop=async()=>{
    if(!d.open)return
    toggle(false);release();state('decode','Preparando la escucha…')
    try{
     const blob=new Blob(chunks,{type:rec.mimeType})
     const b=await ctx.decodeAudioData(await blob.arrayBuffer())
     if(b.duration<2)throw Error('Graba al menos dos segundos.')
     const peaks=Array(600).fill(0)
     for(let c=0;c<b.numberOfChannels;c++){
      const x=b.getChannelData(c)
      for(let i=0;i<x.length;i++){const k=Math.floor(i*600/x.length);peaks[k]=Math.max(peaks[k],Math.abs(x[i]))}
     }
     bars=peaks;buffer=b;file=blob;offset=0;review()
    }catch(e){state('ready','No se pudo revisar la toma. '+e.message)}
   }
   const keepClick=click
   state('count','Preparando…')
   if($('#count').checked){
    const n=parseInt($('#beats').value)
    toggle(true);clearInterval(timer)
    while(d.open&&phase==='count'&&ctx.currentTime<next){
     msg('Entrada en '+(n-beat+1)+'…')
     await new Promise(r=>setTimeout(r,10))
     if(phase==='count'&&d.open&&beat<n&&ctx.currentTime>=next)pulse()
    }
    if(!d.open||phase!=='count')return
    if(!keepClick)toggle(false)
   }
   if(guide){guide.currentTime=options.from||0;await guide.play()}
   rec.start(1000);start=ctx.currentTime;offset=0;bars=[];buffer=file=null
   if(click)metro()
   state('record','● Grabando ensayo · Pulsa Detener para revisar la toma.')
  }catch(e){toggle(false);state(file?'review':'ready',e.message)}
 }
 function halt(){
  guide?.pause()
  if(phase==='play')offset+=ctx.currentTime-start
  toggle(false)
  if(phase==='record'){state('decode','Procesando…');rec.stop()}
  else if(file)review();else state('ready','Listo para grabar.')
 }
 $('#halt').onclick=halt
 function play(){
  toggle(false);ctx.resume()
  if(offset>=buffer.duration)offset=0
  player=ctx.createBufferSource();player.buffer=buffer;player.connect(ctx.destination)
  player.onended=()=>{player=null;offset=0;review()}
  start=ctx.currentTime;player.start(0,offset);state('play','Reproduciendo la toma de ensayo.')
 }
 $('#play').onclick=()=>phase==='play'?halt():play()
 function seek(f){offset=f*buffer.duration;if(phase==='play')play()}
 $('#seek').oninput=e=>seek(+e.target.value)
 $('canvas').onclick=e=>{if(!$('#seek').disabled)seek(e.offsetX/e.target.clientWidth)}
 $('#back').onclick=()=>seek(0)
 prepare()
 return result
}
