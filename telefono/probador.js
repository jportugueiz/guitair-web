import {receivePhone} from './conexion.js?v=312';
import {createInstrument} from './instrumento.js?v=vector321';
import qrcode from './vendor/qrcode-2.0.4.mjs';

// Los mismos ocho centros y ganancias de las fichas de fábrica de cada edición.
// El código de voz selecciona además la respuesta del instrumento en el motor.
function preset(model,voice,gains){
  const values={instrument_voice:voice,instrument_source:0};
  [63,125,250,500,1000,2000,4000,8000].forEach((hz,i)=>values['instrument_'+hz+'_db']=gains[i]);
  return {model,values};
}
const models={
  electric:preset('Fulgor 6',42,[-.4,-.6,-.5,-.4,.1,.8,1.6,-.3]),
  acoustic:preset('Ámbar',35,[-1.5,.8,.6,-.6,.1,-.4,-1.3,-.6]),
  nylon:preset('Lumbre',39,[-2.9,1.6,0,-.2,-.7,-2.2,0,-.8]),
  bass:preset('Fulgor IV',43,[-1.2,-.1,-.6,-1.3,1.3,1.4,2.5,0])
};
const defaults=new Set(Object.values(models).map(m=>m.values.instrument_voice));
const cardId=v=>v===1?2:v>16&&v<=32?v-16:v;
const family=(id,edition)=>[39,40,41].includes(id)?'nylon':edition;
const stringCount=(type,id)=>type==='bass'?(id===38?5:4):6;
function drawCode(canvas,url){
  // Actualiza la versión del cliente sin sacar la clave privada del fragmento.
  const link=new URL(url);
  link.searchParams.set('v','vector321');
  const qr=qrcode(0,'M');
  qr.addData(link.href);
  qr.make();
  const n=qr.getModuleCount(), scale=8;
  canvas.width=canvas.height=(n+8)*scale;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#030d15';
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    if(qr.isDark(i,j))ctx.fillRect((j+4)*scale,(i+4)*scale,scale,scale);
  }
}

export function mountTester({audio,store,updateLatency,notify}){
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=new URL('./probador.css?v=226',import.meta.url);document.head.append(css);
  const button=document.getElementById('touch-tester')||document.createElement('button');button.disabled=false;
  button.id='touch-tester';button.type='button';button.className='button subtle';
  button.setAttribute('aria-haspopup','dialog');
  button.title='Probar con el móvil o en este PC';
  button.innerHTML='<svg viewBox="0 0 18 24" width="15" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2" y="1" width="14" height="22" rx="3"/><path d="M7 19h4M6 5h6"/></svg><span>Probar con el móvil</span>';
  const label=button.querySelector('span');
  const header=document.querySelector('.header-actions');
  header.querySelector('.web-tag')?.remove();
  header.prepend(button);
  const dialog=document.createElement('dialog');
  dialog.dataset.edition=location.pathname.split('/').filter(Boolean).find(x=>['electric','bass','acoustic'].includes(x))||'electric';
  dialog.id='phone-panel';dialog.setAttribute('aria-labelledby','phone-title');
  dialog.innerHTML='<header><div><small>GuitAIr  /  BLACK EDITION</small><h2 id="phone-title">Probador de instrumentos</h2></div><button type="button" aria-label="Cerrar" id="phone-hide">×</button></header>'+
    '<p id="phone-state" role="status"></p>'+
    '<div class="phone-connect"><canvas id="phone-qr" role="img" aria-label="Código QR privado para enlazar el móvil" hidden></canvas>'+
    '<div><p>Conecta el móvil y el PC a la misma Wi-Fi. Escanea el QR y espera la luz verde <b>En PC</b>.</p>'+
    '<p>Elige una de las cuatro familias o un modelo de la pedalera en el selector del móvil. También puedes elegirlo en el PC. Pisa los trastes a la izquierda y rasguea a la derecha.</p>'+
    '<p class="phone-fine">Usa Internet para enlazar mediante PeerJS. Viajan gestos y nombres de modelos. El audio se procesa aquí, sin micrófono. No compartas el QR.</p></div></div>'+
    '<label class="phone-volume" for="phone-level">Volumen de escucha <input type="range" id="phone-level" min="-12" max="12" step="1" value="6"><output id="phone-db">+6 dB</output></label><div id="phone-local"></div><footer><button type="button" class="button primary" id="phone-start">Generar QR</button>'+
    '<button type="button" class="button subtle" id="phone-keys">Tocar en este PC</button>'+
    '<button type="button" class="button subtle" id="phone-stop" hidden>Desconectar</button></footer>';
  document.body.append(dialog);
  const find=id=>dialog.querySelector('#phone-'+id);
  find('level').oninput=e=>{
    const db=audio.testerDb=Number(e.target.value)
    e.target.style.setProperty('--fill',((db+12)/24*100)+'%');
    find('db').textContent=(db>0?'+':'')+db+' dB'
    if(audio.testerLevel&&audio.context)audio.testerLevel.gain.setTargetAtTime(10**(db/20),audio.context.currentTime,.02)
  }
  const start=find('start'),stop=find('stop'),local=find('keys'),canvas=find('qr'),info=find('state');
  const initial=document.documentElement.dataset.edition||'electric';
  // Monitor the electric tester at unity before the final peak guard.
  if(initial==='electric'){
    find('level').value=String(audio.testerDb??0)
    find('level').dispatchEvent(new Event('input'))
  }
  let synth,session,source,frame,launching=false,mode='idle',type=initial,closeTimer;
  const isActive=()=>source&&source===audio.source&&audio.running;
  let appliedType=null,firstAnnouncement=false;
  function syncProfile(){
    if(!isActive())return;
    const profile=audio.touchProfile, gallery=audio.testerGallery;
    const id=cardId(Number((profile?.values||store.params).instrument_voice));
    const model=profile?.model||gallery?.activeLabel?.().replace(/^GuitAIr /,'');
    const next=profile?.type||family(id,initial);
    if(next!==type)type=appliedType=next;
    // Cambiar de modelo dentro de la misma familia también puede cambiar la afinación.
    synth.setType(type,id);
    const choices=(gallery?.choices||[]).filter(([n])=>!defaults.has(n)).map(([n,name])=>{
      const kind=family(n,initial);
      return {id:n,name,type:kind,strings:stringCount(kind,n)};
    });
    const message={kind:'instruments',type,id,choices};
    if(mode==='local'){
      info.textContent='Toca las cuerdas o usa las teclas 1 a '+stringCount(type,id)+' y las flechas ↑ ↓.';
      frame?.contentWindow?.postMessage(message,location.origin);
    }
    if(mode==='connected')session?.send?.(message);
    if(mode==='connected')label.textContent=model?'Móvil · '+model:'Móvil conectado';
    document.getElementById('engine-detail').textContent='Probador · '+(model||'Selección del PC')+' → DSP GuitAIr';
  }
  window.addEventListener('guitair-touch-profile',syncProfile);
  window.addEventListener('guitair-gallery-state',syncProfile);
  function state(next,text,url){
    mode=next;
    dialog.dataset.mode=button.dataset.mode=next;
    info.textContent=text;
    label.textContent=next==='connected'?'Móvil · '+models[type].model:next==='local'?'Tocar en PC':next==='waiting'?'Ver QR':'Probar con el móvil';
    if(url)drawCode(canvas,url);
    canvas.hidden=!url;
    start.hidden=['waiting','connected','starting'].includes(next);
    start.textContent=next==='error'?'Reintentar QR':'Generar QR';
    local.hidden=next==='local'||next==='starting';
    stop.hidden=!source;
    find('local').hidden=next!=='local';
    if(next==='connected'){
      firstAnnouncement=true;
      syncProfile();
      notify('Móvil conectado. Toca una cuerda para probar los efectos.','success');
      clearTimeout(closeTimer);
      closeTimer=setTimeout(()=>{if(mode==='connected')dialog.close();},900);
    }
    if(next==='waiting'&&url&&!dialog.open)notify('Pulsa Ver QR para enlazar el móvil.','warning');
  }
  function reset(){
    appliedType=null;
    firstAnnouncement=false;
    clearTimeout(closeTimer);
    session?.close();session=null;
    frame?.remove();frame=null;
    synth?.dispose();synth=null;source=null;
    if(audio.touchProfile)audio.setTouchProfile(null,store.params);
    canvas.width=0;
    state('idle','Toca sin conectar una guitarra ni una interfaz de audio.');
  }
  function handle(event){
    if(!isActive()||!event||typeof event!=='object')return;
    if(event.kind==='model'){
      // Only IDs advertised by this PC. Never accept gains or labels from a client.
      const gallery=audio.testerGallery;
      const target=gallery?.choices.find(([id])=>id===event.id);
      if(!target)return;
      firstAnnouncement=false;
      const [id,name]=target;
      const profile={model:name.replace(/^GuitAIr /,''),label:name,type:family(id,initial),values:gallery.comparisonVoice(id)};
      audio.setTouchProfile(profile,store.params);
      return;
    }
    if(event.kind==='type'&&typeof event.type==='string'&&Object.hasOwn(models,event.type)){
      // A reconnect announces the string layout again. Keep the PC's selected voice.
      const hello=firstAnnouncement;
      firstAnnouncement=false;
      if(event.query||(!event.chosen&&(hello||appliedType===event.type))){syncProfile();return;}
      const keepPC=appliedType===null&&event.type===initial&&Number(store.params.instrument_voice)>0;
      appliedType=type=event.type;
      synth.setType(type);
      const profile=keepPC?null:{...models[type],type};
      if(audio.touchProfile!==profile)audio.setTouchProfile(profile,store.params);
      else syncProfile();
    }
    if(event.kind==='play')synth.play(event.string,event.fret,event.velocity);
    if(event.kind==='mute'&&Number.isInteger(event.string))synth.mute(event.string);
    if(event.kind==='stop')synth.stop();
  }
  async function launch(onPC){
    if(launching||audio.starting||audio.stopping)return;
    launching=true;
    try{
      const latencyHint=document.getElementById('audio-latency')?.value||'interactive';
      const selectedOutput=document.getElementById('output-device');
      if(selectedOutput?.selectedOptions[0]?.disabled)throw Error('La salida elegida se desconectó. Elige otra en Interfaz de audio.');
      const outputId=selectedOutput?.value||'';
      const pair=document.getElementById('fx-pair')?.value||'stereo';
      const rate=Number(document.getElementById('audio-rate')?.value)||undefined;
      const reuse=isActive()&&audio.latency?.hint===latencyHint&&audio.requestedOut===outputId&&
        audio.pair===pair&&(rate===undefined||audio.context.sampleRate===rate);
      const previous=isActive()?audio.touchProfile:null;
      reset();
      state('starting','Preparando el motor de audio…');
      if(!reuse){
        if(audio.context)await audio.stop();
        audio.set(store.params);
        await audio.start({touchInstrument:true,channel:0,latencyHint,outputId,pair,rate});
        updateLatency();
      }
      if(!audio.running)throw Error('No se pudo iniciar el audio del PC.');
      source=audio.source;
      synth=createInstrument(audio.context,source);
      if(previous){
        appliedType=type=previous.type||type;
        synth.setType(type);
        audio.setTouchProfile(previous,store.params);
      }else handle({kind:'type',type:initial});
      if(onPC){
        state('local','Toca las cuerdas o usa las flechas ↑ ↓.');
        frame=document.createElement('iframe');
        frame.title='Instrumento táctil';
        frame.src=new URL('./?tipo='+type+'&v=vector321#teclado',import.meta.url);
        find('local').append(frame);
        frame.onload=()=>frame?.focus();
      }else{
        info.textContent='Creando el enlace privado con el móvil…';
        session=receivePhone({type,status:state,handle});
      }
    }catch(error){
      const ours=source&&source===audio.source;
      reset();
      if(ours)await audio.stop();
      state('error',error.message);
    }finally{launching=false;}
  }
  window.addEventListener('message',e=>{
    if(frame && e.source===frame.contentWindow && e.origin===location.origin)handle(e.data?.gesture);
  });
  window.addEventListener('guitair-audio-state',()=>{
    if(source && !isActive())reset();
  });
  window.addEventListener('pagehide',reset);
  function show(){
    if(!source&&audio.running)info.textContent='Al activar el probador se sustituye la entrada actual por las cuerdas virtuales.';
    if(!dialog.open)dialog.showModal();
  }
  button.addEventListener('click',()=>{
    show();
    if(mode==='idle'&&!audio.context)launch(false);
  });
  start.addEventListener('click',()=>launch(false));
  local.addEventListener('click',()=>launch(true));
  stop.addEventListener('click',async()=>{
    const ours=isActive();
    reset();
    if(ours)await audio.stop();
    dialog.close();
  });
  find('hide').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{if(mode==='local')synth?.stop();});
  reset();
  if(new URLSearchParams(location.search).get('probador')==='1'&&!document.querySelector('dialog[open]'))show();
}
