import {ampLevel,ampMonitor} from '../amp-levels.js?v=329';
import {instrumentLed,instrumentKey} from './instrument-led.js?v=led83';
import {mountComparison} from './guitar-comparison.js?v=level110';
import {previewLoop} from './amp-preview-loop.js';
import {mountInputInstrument} from './instrument-input.js?v=317';
import {mountAmpSwitches,switchedGainKey} from './amp-editor-switches.js?v=amp148';
import {mountToneFinder} from './tone-finder.js?v=324';
import {layouts,assets} from './amp-editor-layouts.js?v=294';
import {PANELS,mountAmpPanel,drawAmpMeters,guardDialDrag} from './amp-editor-panel.js?v=236';
import {profiles,micChain,printMic,wavBlob,micDefaults} from './amp-editor-mic.js?v=export-55';
if(!window.guitairDesktop)await new Promise(resolve=>window.addEventListener("guitair-console-ready",resolve,{once:true}));
const api=window.guitairDesktop,bridge=window.desktopBridge;
const {store,catalog}=api;
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./amp-editor.css?v=236',import.meta.url);document.head.append(css);
const opener=document.createElement('button');opener.className='amp-open-editor';opener.textContent='Amplificadores';
const guitars=document.createElement('button');guitars.type='button';guitars.textContent=bridge.bootstrap.instrument.id==='bass'?'Bajos':'Guitarras';
opener.type='button';
opener.classList.add('console-tab');
guitars.classList.add('console-tab','instrument-gallery-button');
document.querySelector('.console-tabs').append(opener,guitars);
const dialog=document.createElement('dialog');dialog.id='amp-editor';dialog.setAttribute('aria-label','Editor de amplificador Benzai');
dialog.innerHTML=`<header><label>Amplificador <select class="ae-model"></select></label><button type="button" class="ae-instruments">Guitarras</button><button class="ae-play">Escuchar toma real</button><button class="ae-power"></button></header>
<div class="ae-workbench"><section class="ae-bay"><div class="ae-mount"><div class="ae-stage"><canvas></canvas></div></div></section><aside class="ae-strip"><div class="ae-tools ae-listen"><label>Duración <select class="ae-duration"><option value="60">1 minuto</option><option value="8">8 segundos</option></select></label><label>Volumen de escucha <select class="ae-level"><option value="-6">−6 dB</option><option value="0">0 dB</option><option value="6" selected>+6 dB</option><option value="12">+12 dB</option><option value="18">+18 dB</option><option value="24">+24 dB</option></select></label><output aria-live="polite"></output><span class="ae-status" role="status"></span></div>
<details class="ae-capture"><summary>Micrófono y toma</summary><div class="ae-mic-body"><label>Micrófono virtual <select data-m="model"><option value="direct">Directo</option><option value="dynamic">Dinámico cardioide</option><option value="ribbon">Cinta bidireccional</option><option value="condenser">Condensador cardioide</option></select></label>
<div class="ae-placement" title="Arrastra horizontalmente para distancia y verticalmente para centro o borde"><span class="ae-capsule"></span><span class="ae-axis">↑ Arriba · ↓ Abajo<br>← Acercar · Alejar →</span></div>
<label>Altura en el cono <input type="range" min="-100" max="100" data-m="position"><span></span></label><label>Distancia <input type="range" min="2" max="100" data-m="distance"><span></span></label><label>Ángulo <input type="range" min="0" max="75" data-m="angle"><span></span></label>
<button class="ae-export">Exportar toma de 60 s</button><button class="ae-rec">Grabar salida en vivo</button></div></details><div class="ae-finder-anchor"></div></aside></div>
<footer><label>Preset <input class="ae-preset" maxlength="80"></label><button class="ae-cancel">Cancelar</button><button class="ae-save">Guardar y cerrar</button></footer>`;
document.body.append(dialog);
const q=s=>dialog.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d'),stage=q('.ae-stage'),status=t=>q('.ae-status').textContent=t;
// Interruptores y perillas propios del ampli (Bright, canal, reverb y vibrato del Twin; canales del Bassman).
const switches=mountAmpSwitches(q('.ae-bay'),{store,catalog,status,apply:setRaw,onRelayout:()=>relayoutDials()});
// Panel de control grande bajo la foto: sus perillas mueven los mismos parámetros que las de la foto.
const panel=mountAmpPanel(q('.ae-mount'),{store,catalog,param,set:setParam,setRaw,status,show:t=>q('.ae-listen > output').textContent=t,level:()=>({out:needleOut})});
for(const [id,profile] of Object.entries(profiles))q('[data-m=model]').add(new Option(profile.name,id));
const choices=catalog.specs.amp_type,edition=bridge.bootstrap.instrument.id;
const sourceIds=choices.choice_ids||[0,1,2,...({electric:[26,27],bass:[28],acoustic:[29]}[edition])];
const sourceNames=choices.choices||['Clean','Crunch','Lead',...({electric:['Dynamic Drive E2','Dynamic Drive E4m'],bass:['Solid Core'],acoustic:['Natural Body']}[edition])];
const classic=id=>id===1||id===2;
const supported=id=>classic(id)||ids.includes(id);
const ids=sourceIds.filter(id=>id!==1&&id!==2);
const names=ids.map(id=>sourceNames[sourceIds.indexOf(id)]);
ids.forEach((id,i)=>q('.ae-model').add(new Option(names[i],id)));
let type=0,layout={},pic=null,aspect=2,imageGeneration=0,frame=0,heat=0,needleIn=0,needleOut=0,lastTime=0;
let original={},touched=new Set(),mic={...micDefaults},initialPreset=null,micGeneration=0;
let audio=null,playing=false,stream=null,source=null,analyser=null,monitor=null,request=0,replayTimer=0,rec=false,exporting=false,hasPreview=false;
let drySource=null,dryMeter=null,dryBuffer=null;
let samples=new Float32Array(1024),lastNative={input_rms:0,output_rms:0},nativeTick=0;
window.addEventListener('benzai-meters',e=>{lastNative=e.detail;nativeTick=performance.now();});
const map={gain:['Ganancia','amp_gain'],master:['Volumen','amp_level_db'],character:['Tono','amp_tone'],bass:['Graves','low_db','eq_enabled'],mid:['Medios','mid_db','eq_enabled'],treble:['Agudos','high_db','eq_enabled'],lowmid:['Medios graves · 250 Hz','eq8_250_db','eq8_enabled'],highmid:['Medios altos · 2 kHz','eq8_2000_db','eq8_enabled'],presence:['Presencia · 4 kHz','eq8_4000_db','eq8_enabled'],reverb:['Reverberación','reverb_mix','reverb_enabled'],fac:['FAC','orange_fac_position','orange_fac_enabled'],b15treble:['Agudos','b15_treble','b15_controls_enabled']};
function param(role,modelId=type,params=store.params){
 const type=modelId;
 let [label,key,on]=map[role];
 const switched=role==='gain'?switchedGainKey(type,params):null;
 if(switched){key=switched;on=null;label=catalog.specs[switched]?.label.replace(/^Bassman · /,'')||label;}
 else if(type===7 && ['bass','treble'].includes(role)){key='orange_'+role;on='orange_controls_enabled';}
 else if(type===6 && role==='reverb'){key='twin_reverb';on=null;label='Reverb de muelle';}
 else if(type===7 && role==='gain'){key='orange_volume';on='orange_controls_enabled';}
 else if(type===11 && role==='gain'){key='b15_volume';on='b15_interstage_enabled';}
 // These models bypass their linked tone macro when their individual EQ is active.
 // AC30: la perilla de tono es el Cut real (250 kΩ + 4,7 nF entre rejillas de las EL84), activo con los controles del ampli.
 else if(type===5&&role==='character'){key='amp_tone';on='amp_eq3_enabled';label='Cut';}
 else if([3,8,10,14].includes(type)&&role==='character'){key='eq8_4000_db';on='eq8_enabled';}
 else if(type===5&&role==='mid'){key='mid_db';on='eq_enabled';}
 else if(type===11 && role==='bass'){key='b15_bass';on='b15_controls_enabled';}
 else if([12,15].includes(type)&&['bass','mid','treble'].includes(role)){key='svt_'+role;on='svt_controls_enabled';}
 // DB 751: una sola perilla de medios (+12/-12 dB a 750 Hz); la cara la rotula «LOW MID».
 else if([13,25].includes(type)&&role==='lowmid'&&catalog.specs.amp_eq3_mid){key='amp_eq3_mid';on='amp_eq3_enabled';label='Medios · 750 Hz';}
 else if(type>=3 && type<=25 && ![7,11,12,15].includes(type)&&['bass','mid','treble'].includes(role)&&catalog.specs.amp_eq3_enabled){key='amp_eq3_'+role;on='amp_eq3_enabled';}
 if(!catalog.specs[key])throw Error('El motor no expone el control '+key+' de '+currentName());
 if(key==='amp_gain')return {label,key,on,...gainDial(type)};
 const spec=catalog.specs[key];
 const reset=role==='fac'?spec.default:['reverb','blend'].includes(role)?0:(spec.min+spec.max)/2;
 return {label,key,on,spec:{...spec,default:reset},read:(v=store.params[key],p=store.params)=>((key==='cab_mix'&&!p.cab_enabled)||(key==='reverb_mix'&&!p.reverb_enabled))?0:v};
}
function setRaw(changes,label){
 // Igual que el muelle y el vibrato, Bright debe escucharse al tocar su mando.
 if(type===6){
  const channel='twin_bright_normal' in changes?0:'twin_bright_vibrato' in changes?1:null;
  if(channel!==null&&store.params.twin_channel!==channel){
   changes={...changes,twin_channel:channel};
   status(channel?'Bright · canal Vibrato activo':'Bright · canal Normal activo');
  }
 }
 if(changes.amp_enabled&&store.params.bypass)changes={...changes,bypass:false};apply(changes,label);refreshPower();schedulePreview();}
function setParam({key,on,label,spec,encode},v){
 v=Number(Math.max(spec.min,Math.min(spec.max,spec.min+Math.round((v-spec.min)/spec.step)*spec.step)).toFixed(4));
 const raw=encode?encode(v):v, enable=!['cab_mix','reverb_mix'].includes(key)||v>0;
 const vibrato=key==='twin_reverb' && v>0 && store.params.twin_channel!==1;
 if(vibrato || store.params[key]!==raw || (on && store.params[on]!==enable)){
  apply({...vibrato&&{twin_channel:1},...on&&{[on]:enable},[key]:raw},label);schedulePreview();
 }
}
function apply(changes,label){if(store.concert)throw Error('Sal del modo concierto para ajustar el amplificador.');
 for(const k of Object.keys(changes))touched.add(k);store.apply(changes,label);
 if(api.audio.touchProfile && Object.keys(changes).some(k=>k.startsWith('instrument_')))api.audio.setTouchProfile(null,store.params);}
function protect(fn){return async (...args)=>{try{await fn(...args);}catch(e){status(e.message||String(e));}};}
function currentName(){return classic(type)?(type===1?'Crunch · preset':'Lead · preset'):names[ids.indexOf(type)];}
function refreshPower(){q('.ae-power').textContent=store.params.amp_enabled?'Amplificador encendido':'Amplificador apagado';q('.ae-power').setAttribute('aria-pressed',String(store.params.amp_enabled));}
function dimension(){
 const bench=q('.ae-workbench'),bay=q('.ae-bay'),mount=stage.parentElement;
 const stacked=matchMedia('(max-width:760px)').matches;
 const col=stacked?bench.clientWidth:Math.min(bench.clientWidth-280,Math.round(bench.clientWidth*.49));
 dialog.style.setProperty('--ae-bay-w',col+'px');
 const width=Math.max(1,mount.clientWidth),geo=PANELS[type];
 const extras=q('.ae-switches');
 // El Twin usa una fila de tamaño lógico fijo. No realimentar el ajuste con su ancho anterior.
 const twin=type===6;
 const zoom=Math.min(1,width/650,bench.clientHeight/(stacked?720:900));
 if(!twin){extras.style.width='';extras.style.zoom=String(zoom);}
 const available=bench.clientHeight-(stacked?Math.min(90,bench.clientHeight*.21):0)-36;
 const space=Math.max(20,available-(twin?0:extras.getBoundingClientRect().height));
 const rack=type===13||type===25;
 const controlRatio=geo?geo.h/geo.w:0;
 const photoRatio=rack?0:layout.cabinet?2/3:1/aspect;
 const fit=Math.min(width,space/(controlRatio+photoRatio+(twin?120/800:0)||1));
 if(twin){extras.style.width='800px';extras.style.zoom=String(fit/800);}
 const panelWidth=fit;
 const deck=q('.ae-panel');
 if(deck)deck.style.width=panelWidth+'px';
 const cabinet=mount.querySelector('.ae-full-cabinet');
 if(cabinet){cabinet.style.width=fit+'px';cabinet.style.height=(fit*photoRatio)+'px';}
 mount.style.setProperty('--bz-cab-width',fit+'px');
 stage.style.width=fit+'px';stage.style.height=fit/aspect+'px';
 const scale=Math.min(2,devicePixelRatio);
 const w=Math.max(1,Math.round(fit*scale)),h=Math.max(1,Math.round(fit/aspect*scale));
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
}
const fitObserver=new ResizeObserver(()=>{if(dialog.open&&pic)dimension();});
fitObserver.observe(q('.ae-workbench'));
fitObserver.observe(q('.ae-switches'));
let livePreview=null,comparison=null;
let previewBus=null,activeVoice=null,previewEpoch=0,previewLength=0;
function fadeOutVoice(voice,when){
 if(!voice)return;
 voice.level.gain.cancelAndHoldAtTime(when);
 voice.level.gain.linearRampToValueAtTime(0,when+.065);
 voice.node.stop(when+.07);
}
function stopPlayback(){
 comparison?.stop();
 clearTimeout(replayTimer);request++;playing=false;
 if(activeVoice)fadeOutVoice(activeVoice,audio.currentTime);
 if(drySource){try{drySource.stop();}catch{}drySource.disconnect();drySource=null;}
 const oldBus=previewBus,oldStream=stream,oldPreview=livePreview;livePreview=null;refreshLed();
 if(oldStream)setTimeout(()=>{oldBus?.disconnect();oldStream.disconnect();oldPreview?.close();if(!playing)previewGuard?.disconnect();},160);
 updateListeningLevel=null;previewBus=null;stream=null;activeVoice=null;source=null;previewLength=0;
 q('.ae-play').textContent='Escuchar toma real';if(dialog.open)status('Escucha detenida');
}
let updateListeningLevel=null;
let refreshing=false,refreshAgain=false;
async function refreshRenderedTake(){
 if(refreshing){refreshAgain=true;return;}
 refreshing=true;
 try{
  do{refreshAgain=false;if(playing)await play();}while(refreshAgain&&playing);
 }finally{refreshing=false;}
}
// Compensación de monitor solamente. Nunca se almacena en el preset.
// Audition only. Keep the stored Master and the live/recording path independent.
// The fixed DI needs room above its loudest transient before the engine limiter.
// Values are the maximum audition levels in dB, measured with all seven profiles.
const previewMax={
 electric:{3:-5,17:1,27:-2},
 acoustic:{8:-4,9:-5,10:-4,14:-4,19:-2,20:-2,21:-3,29:0},
 bass:{11:2,12:-2,13:-7,15:0,22:-2,23:-5,24:-10,25:-7}
};
function previewParams(params,edition){
 const id=Number(params.amp_type), db=Number(params.amp_level_db);
 const top=previewMax[edition]?.[id];
 if(!params.amp_enabled||params.bypass||top===undefined||!Number.isFinite(db))return params;
 // El punto medio de la toma y del directo debe llegar idéntico al motor.
 const start=-9;
 if(db<=start)return params;
 // En el único modelo cuyo tope histórico era inferior al centro, conserva recorrido positivo.
 return {...params,amp_level_db:start+(db-start)*(Math.max(-8,top)-start)/(6-start)};
}
function listenGain(){
 updateListeningLevel?.(store.params);
 return 10**(Number(q('.ae-level').value)/20)*(bridge.makeAmpPreview?1:ampLevel(store.params,edition));
}
function schedulePreview(){
 comparison?.stop();
 if(stream)stream.gain.setTargetAtTime(listenGain(),audio.currentTime,.018);
 if(bridge.makeAmpPreview){livePreview?.update(previewParams(store.params,edition));return;}
 if(playing){clearTimeout(replayTimer);replayTimer=setTimeout(protect(refreshRenderedTake),160);}
}
async function getBuffer(seconds){const a=await bridge.call('amp_preview',{seconds,audition_level:previewParams(store.params,edition).amp_level_db});const r=await fetch(a.url);if(!r.ok)throw Error('No se pudo leer la toma.');return audio.decodeAudioData(await r.arrayBuffer());}
async function ensureAudio(){if(!audio)audio=new AudioContext();await audio.resume();}
let previewGuard=null,guardReady;
async function ensurePreviewGuard(){
 if(!audio.audioWorklet)return;
 if(!guardReady)guardReady=audio.audioWorklet.addModule(new URL('../monitor-199.js?v=318',import.meta.url).href).then(()=>{
  previewGuard=new AudioWorkletNode(audio,'guitair-monitor-199',{outputChannelCount:[2]});

 }).catch(error=>console.warn('Protección de escucha alternativa',error));
 await guardReady;
}
async function play(){comparison?.stop();if(api.audio.demoMode&&document.querySelector('#pedal-take[aria-pressed="true"]'))await api.audio.stop();await ensureAudio();const generation=++request;playing=true;refreshLed();q('.ae-play').textContent='Detener escucha';status('Procesando la toma con el ampli…');
 const seconds=Number(q('.ae-duration').value);
 try{const [buf,di]=await Promise.all([bridge.makeAmpPreview?null:getBuffer(seconds),dryBuffer||audio.decodeAudioData(await(await fetch('./assets/amp-editor/'+edition+'-di-78.wav')).arrayBuffer())]);dryBuffer=di;if(request!==generation||!dialog.open)return;
 if(bridge.makeAmpPreview&&!livePreview){
  const preview=await bridge.makeAmpPreview(audio,previewParams(store.params,edition));
  if(request!==generation||!dialog.open){preview.close();return;}
  livePreview=preview;livePreview.update(previewParams(store.params,edition));
 }
 if(!previewBus){
  await ensurePreviewGuard();
  if(request!==generation||!dialog.open)return;
  previewBus=audio.createGain();analyser=audio.createAnalyser();analyser.fftSize=2048;
  stream=audio.createGain();stream.gain.value=listenGain();
  // Mantener una sola protección estéreo tras el volumen de escucha.
  // La ruta anterior se reserva para hosts sin soporte AudioWorklet.
  let limiter;
  if(previewGuard){
   limiter=audio.createGain();
   const gain=p=>p.amp_enabled&&!p.bypass?2:1;
   limiter.gain.value=gain(store.params);
   limiter.connect(previewGuard);previewGuard.connect(audio.destination);
   updateListeningLevel=p=>limiter.gain.setTargetAtTime(gain(p),audio.currentTime,.008);
  }else{
  limiter=audio.createDynamicsCompressor();limiter.threshold.value=-4;limiter.knee.value=3;limiter.ratio.value=20;limiter.attack.value=.002;limiter.release.value=.1;
  // Web Audio compressors can overshoot and add makeup gain. Reserve headroom;
  // the final smooth knee catches only peaks, leaving ordinary samples linear.
  const headroom=audio.createGain(),ceiling=audio.createWaveShaper();
  headroom.gain.value=.84/4;
  const curve=new Float32Array(8193),knee=.78,limit=.93;
  for(let i=0;i<curve.length;i++){
   const input=4*(2*i/(curve.length-1)-1),magnitude=Math.abs(input);
   curve[i]=magnitude<=knee?input:Math.sign(input)*(knee+(limit-knee)*Math.tanh((magnitude-knee)/(limit-knee)));
  }
  ceiling.curve=curve;
  limiter.connect(headroom).connect(ceiling);
  updateListeningLevel=ampMonitor(audio,ceiling,audio.destination,store.params);
  }
  if(livePreview)previewBus.connect(livePreview.node);
  monitor=micChain(audio,livePreview?.node||previewBus,analyser,mic);analyser.connect(stream).connect(limiter);
 }
 const loopDI=previewLength===seconds&&drySource?drySource.buffer:previewLoop(audio,di,seconds,0);
 const heard=livePreview?loopDI:previewLoop(audio,buf,seconds,0);
 const start=audio.currentTime+.025;
 if(previewLength!==seconds){
  previewEpoch=start;previewLength=seconds;
  if(drySource){drySource.stop(start);drySource.onended=()=>{};drySource.disconnect();}
  drySource=audio.createBufferSource();drySource.buffer=loopDI;drySource.loop=true;
  drySource.loopStart=0;drySource.loopEnd=seconds;dryMeter=audio.createAnalyser();dryMeter.fftSize=2048;
  const muted=audio.createGain();muted.gain.value=0;drySource.connect(dryMeter).connect(muted).connect(stream);drySource.start(start);
 }
 const next=audio.createBufferSource(),level=audio.createGain();
 next.buffer=heard;next.loop=true;next.loopStart=0;next.loopEnd=next.loopStart+seconds;next.connect(level).connect(previewBus);
 level.gain.setValueAtTime(0,start);level.gain.linearRampToValueAtTime(1,start+.065);
 next.onended=()=>{next.disconnect();level.disconnect();};
 next.start(start,next.loopStart+(start-previewEpoch)%seconds);
 fadeOutVoice(activeVoice,start);activeVoice={node:next,level};source=next;
 hasPreview=true;refreshLed();status('Toma real en bucle · '+seconds+' s');}
 catch(e){if(generation===request){if(!activeVoice)stopPlayback();throw e;}}
}
let originalMic={...micDefaults},loadedMicPreset;
function updateMic(){
 comparison?.stop();
 api.audio.setAmpMic?.(mic);
 for(const el of dialog.querySelectorAll('[data-m]')){const key=el.dataset.m;el.value=mic[key];if(key!=='model'){el.disabled=mic.model==='direct';el.nextElementSibling.textContent=mic[key]+({position:' %',distance:' cm',angle:'°'}[key]);}}
 const position=q('.ae-placement');position.hidden=mic.model==='direct';
 const capsule=q('.ae-capsule');
 capsule.classList.toggle('ae-profile-mic',Object.hasOwn(profiles,mic.model));
 if(Object.hasOwn(profiles,mic.model)){
  capsule.style.backgroundImage='url("./assets/amp-editor/mic-'+mic.model+'.webp")';
 }else capsule.style.removeProperty('background-image');
 position.style.setProperty('--mic-x',(31+.31*(mic.distance-2))+'%');position.style.setProperty('--mic-y',(50-.22*mic.position)+'%');position.style.setProperty('--mic-a',mic.angle+'deg');
 if(playing&&monitor)monitor(mic);
}
const placement=q('.ae-placement');
function place(e){++micGeneration;const r=placement.getBoundingClientRect();mic.position=Math.round(Math.max(-100,Math.min(100,(50-(e.clientY-r.top)/r.height*100)/.22)));mic.distance=Math.round(Math.max(2,Math.min(100,2+((e.clientX-r.left)/r.width*100-31)/.31)));updateMic();}
placement.onpointerdown=e=>{placement.setPointerCapture(e.pointerId);place(e);};
placement.onpointermove=e=>{if(placement.hasPointerCapture(e.pointerId))place(e);};
for(const el of dialog.querySelectorAll('[data-m]'))el.oninput=()=>{++micGeneration;mic[el.dataset.m]=el.dataset.m==='model'?el.value:Number(el.value);updateMic();};
function fmt(v,s){return Number(v.toFixed(3))+(s.unit?' '+s.unit:'');}
const gestures=new Map(), angles=new Map();
// Perilla pintada sin parámetro en el motor (p. ej. BLEND del Vector): se queda como imagen, sin mando.
function usable(role){try{param(role);return true;}catch{return false;}}
function attachDial([x,y,r,role]){
 if(!usable(role))return;
 const info=param(role),{key,label,spec}=info,btn=document.createElement('button');btn.className='ae-dial';btn.setAttribute('role','slider');btn.setAttribute('aria-label',label);
 btn.setAttribute('aria-valuemin',spec.min);btn.setAttribute('aria-valuemax',spec.max);
 btn.dataset.parameter=key;
 Object.assign(btn.style,{left:x/3.6+'%',top:y/1.8+'%',width:Math.max(2*r,10)/3.6+'%',height:Math.max(2*r,10)*aspect/3.6+'%'});
 const read=()=>{const v=info.read();btn.setAttribute('aria-valuenow',v);q('.ae-listen > output').textContent=label+' · '+fmt(v,spec);};
 function change(v){setParam(info,v);read();}
 btn.onfocus=btn.onmouseenter=read;btn.setAttribute('aria-valuenow',info.read());btn.title=label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas para un paso';
 let dispose, pointer=null, previousY=0, target=0, pendingFrame=0;
 function flush(){pendingFrame=0;try{change(target);}catch(err){status(err.message);}}
 function stop(){
  dispose?.();dispose=null;cancelAnimationFrame(pendingFrame);pendingFrame=0;pointer=null;
  gestures.delete(key);btn.classList.remove('ae-turning');
 }
 btn.onpointerdown=e=>{
  if(e.button!==0||pointer!==null)return;
  e.preventDefault();btn.focus({preventScroll:true});
  btn.setPointerCapture(e.pointerId);pointer=e.pointerId;dispose=guardDialDrag(btn,pointer,stop);previousY=e.clientY;
  target=Number(info.read());gestures.set(key,target);btn.classList.add('ae-turning');read();
 };
 function move(e){
  if(pointer!==e.pointerId)return;
  // A normal stroke spans 270 degrees over 240 CSS pixels on every face.
  const travel=e.shiftKey?1440:240;
  target=Math.max(spec.min,Math.min(spec.max,target+(previousY-e.clientY)*(spec.max-spec.min)/travel));
  gestures.set(key,target);previousY=e.clientY;
  if(!pendingFrame)pendingFrame=requestAnimationFrame(flush);
 }
 btn.onpointermove=move;
  btn.onwheel=e=>{if(!e.deltaY)return;e.preventDefault();protect(()=>change(info.read()-Math.sign(e.deltaY)*spec.step))();};
  btn.ondblclick=e=>{e.preventDefault();protect(()=>change(spec.default??spec.min))();};
 btn.onpointerup=e=>{
  if(pointer!==e.pointerId)return;
  move(e);cancelAnimationFrame(pendingFrame);flush();stop();btn.releasePointerCapture(e.pointerId);
 };
 btn.onpointercancel=btn.onlostpointercapture=e=>{if(pointer===e.pointerId)stop();};
 btn.onkeydown=e=>{const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};if(e.key in steps||['Home','End'].includes(e.key)){e.preventDefault();protect(()=>change(e.key==='Home'?spec.min:e.key==='End'?spec.max:info.read()+steps[e.key]*spec.step))();}};
 stage.append(btn);
}
// The panel shows mechanical travel. Store and DSP keep physical parameters.
// A two-section taper puts the calibrated operating point at noon. Pulsar
// leaves one native step below noon so that the lower half also works.
const gainCenters={
 electric:{0:2,1:3,2:3,3:2,4:2,5:6.5,6:6.5,7:2,16:3,17:1.7,18:1.1,26:4.3,27:6.5},
 acoustic:{0:2,8:2,9:2,10:2,14:2,19:2,20:2,21:2,29:2},
 bass:{0:2,11:2,12:2,13:2,15:2,22:2,23:2,24:2.5,25:2,28:6.5}
};
function gainDial(id){
 const {min,max}=catalog.specs.amp_gain;
 const mid=gainCenters[edition][id]??(min+max)/2;
 const above=max-mid,below=mid-min,bend=above-below;
 return {
  spec:{min:0,max:100,default:50,step:0.1,unit:'%'},
  encode(percent){
   const t=(percent-50)/50;
   return Number((mid+below*t+bend*Math.max(0,t)**2).toFixed(7));
  },
  read(value=store.params.amp_gain){
   const d=value-mid;
   const t=d<=0?d/below:2*d/(below+Math.sqrt(below*below+4*bend*d));
   return Number((50+50*t).toFixed(4));
  }
 };
}
function centeredLevels(id){
 const out={},specs=catalog.specs,current=store.params;
 const put=(key,value)=>{if(specs[key])out[key]=value;};
 const middle=key=>{if(specs[key])put(key,(specs[key].min+specs[key].max)/2);};
 // Resolve only the knobs actually mounted on this amplifier. Discrete
 // selectors (FAC, channels, pickup, etc.) have no continuous midpoint.
 const roles=new Set([...(layouts[assets[id]]?.k||rowsGeneric()).map(k=>k[3]),
                      ...(PANELS[id]?.k||[]).map(k=>k[1])]);
 const previous=Number(current.amp_type);
 if(previous!==id){
  // Input attenuation belongs to the selected amplifier, not the whole rig.
  put('amp_input_pad',false);
  const oldRoles=new Set([...(layouts[assets[previous]]?.k||[]).map(k=>k[3]),
                          ...(PANELS[previous]?.k||[]).map(k=>k[1])]);
  for(const role of oldRoles){
   if(!map[role])continue;
   const {key}=param(role,previous);
   if(/^(low|mid|high|eq8_(250|2000|4000))_db$/.test(key))middle(key);
  }
 }
 // Match the DSP topology to the visible dials before the first gesture.
 // Keep pedal EQ, cabinet and effects independent of amp tone circuits.
 const circuits=new Set(['amp_eq3_enabled','orange_controls_enabled','svt_controls_enabled','b15_controls_enabled','b15_interstage_enabled']);
 for(const flag of circuits)put(flag,false);
 for(const role of roles){
  if(!map[role]||role==='fac'||role==='reverb'||role==='blend')continue;
  const {key,on}=param(role,id);
  if(circuits.has(on))put(on,true);
  middle(key);
 }
 // The preamp and tone macro may also be internal (no extra knobs).
 put('amp_gain',gainDial(id).encode(50));
 middle('amp_level_db');middle('amp_tone');
 if(id===3){middle('bassman_normal_volume');middle('bassman_bright_volume');}
 if(id===5)put('vox_tremolo',0);
 if(id===6){put('twin_speed',0);put('twin_intensity',0);put('twin_reverb',0);}
 if(id===10)put('roland_space',false);
 // Los medios y la presencia de algunos amplis comparten bandas de los
 // pedales EQ. No centrar una banda que ya forma parte de la mezcla activa.
 if(current.eq_enabled)for(const key of ['low_db','mid_db','high_db'])delete out[key];
 if(current.eq8_enabled)for(const key of ['eq8_250_db','eq8_2000_db','eq8_4000_db'])delete out[key];
 // Cambiar de ampli conserva los pedales incluso apagados. Al volver a
 // encenderlos deben recuperar su mezcla, intervalo y nivel anteriores.
 return out;
}
// Quick selector and inspector use exactly the same initial state as the editor.
api.ampControls={
 gain:()=>gainDial(store.params.amp_type),
 start(id){
  if(!ids.includes(id)&&id!==1&&id!==2)return {};
  const values=centeredLevels(id);
  if(id===4&&!store.params.marshall_channel)values.marshall_channel=1;
  return values;
 }
};
api.render();
async function model(id,change=true,center=change){
 if(!supported(id))throw Error('Este modelo pertenece a otra pedalera.');
 if(store.concert&&id!==store.params.amp_type)throw Error('Sal del modo concierto para cambiar de amplificador.');
 const nextLayout=layouts[assets[classic(id)?0:id]]||{k:rowsGeneric(),lights:[[318,36,4,4]],meters:[[180,49,70,29,'out']]};
 const g=++imageGeneration;
 const load=src=>{const i=new Image();i.src=new URL(src,import.meta.url);return i.decode().then(()=>i);};
 const [nextPic]=await Promise.all([
  assets[id]||classic(id)?load(nextLayout.file||'./assets/benzai-amps/'+assets[id]+'.webp'):null,
  nextLayout.cabinet?load(nextLayout.cabinet):null,
  PANELS[id]?load('./assets/amp-panels/'+String(classic(id)?0:id).padStart(2,'0')+'.webp'):null
 ]);
 if(g!==imageGeneration)return;
 if(center&&!store.concert){
  const levels=api.ampControls.start(id);
  if(change&&id!==store.params.amp_type){
   Object.assign(levels,{amp_type:id,bypass:false,amp_enabled:true});
  }
  const current=store.params;
  const diff=Object.fromEntries(Object.entries(levels).filter(([k,v])=>current[k]!==v));
  if(Object.keys(diff).length)apply(diff,'Abrir '+names[ids.indexOf(id)]);
 }
 type=id;
 q('.ae-model [data-legacy]')?.remove();
 if(classic(id)){
  const entry=new Option(currentName(),String(id));entry.dataset.legacy='';q('.ae-model').add(entry);
 }
 if(change)schedulePreview();if(stream)stream.gain.setTargetAtTime(listenGain(),audio.currentTime,.018);q('.ae-model').value=id;refreshPower();if(!initialPreset||initialPreset.origin==='factory')q('.ae-preset').value=currentName()+' · Mi ajuste';
 layout=nextLayout;pic=nextPic;aspect=pic?pic.naturalWidth/pic.naturalHeight:2.7;
 const mount=stage.parentElement;
 mount.classList.toggle('bz-original', [0,1,2,16,17,18,19,20,21,22,23,24,26,27,28,29].includes(Number(id)));
 mount.querySelector('.ae-full-cabinet')?.remove();
 mount.classList.toggle('ae-with-deck',Boolean(layout.cabinet));
 if(layout.cabinet){
  const cabinet=new Image();cabinet.className='ae-full-cabinet';cabinet.alt=currentName()+' · vista completa';
  cabinet.src=new URL(layout.cabinet,import.meta.url);mount.insertBefore(cabinet,stage);
 }
 stage.querySelectorAll('.ae-dial,.ae-photo-toggle').forEach(el=>el.remove());
 // Las zonas de clic coinciden con las palancas que dibuja la foto.
 for(const [x,y,,,key] of layout.toggles||[]){
  if(!catalog.specs[key])continue;
  const b=document.createElement('button'),name=key==='cab_enabled'?'Simulación de pantalla':key==='amp_enabled'?'Encendido':catalog.specs[key].label;
  b.type='button';b.className='ae-photo-toggle';if(id===18)b.classList.add('ae-pulsar-toggle');
  b.dataset.key=key;b.dataset.parameter=key;b.title=name;b.setAttribute('role','switch');b.setAttribute('aria-label',name);
  b.setAttribute('aria-checked',String(!!store.params[key]));
  b.style.cssText='position:absolute;transform:translate(-50%,-50%);background:transparent;border:0;padding:0;width:5%;height:10%;left:'+x/3.6+'%;top:'+y/1.8+'%';
  b.onclick=protect(()=>{
   setRaw({[key]:!store.params[key]},name);
   status(name+' · '+(store.params[key]?'ON':'OFF'));
  });
  stage.append(b);
 }
 dimension();gestures.clear();angles.clear();layout.k.forEach(attachDial);panel.show(id,import.meta.url);panel.follow(null);switches.show(id);dimension();if(!change)schedulePreview();
}
function relayoutDials(){stage.querySelectorAll('.ae-dial').forEach(el=>el.remove());gestures.clear();angles.clear();(layout.k||[]).forEach(attachDial);panel.show(type,import.meta.url);}
function rowsGeneric(){return [[78,112,16,'gain'],[180,112,16,'character'],[282,112,16,'master']];}
function paint(now){
 if(!dialog.open)return;
 const dt=Math.min(.1,(now-lastTime)/1000||.016);lastTime=now;
 let input=0,output=0;
 if(playing&&source){analyser.getFloatTimeDomainData(samples);let sum=0;for(const v of samples)sum+=v*v;output=Math.sqrt(sum/samples.length);
 // Only one measured bus is available from the rendered WAV.
 if(dryMeter){dryMeter.getFloatTimeDomainData(samples);let energy=0;for(const v of samples)energy+=v*v;input=Math.sqrt(energy/samples.length);}
 }else if(comparison?.meter()){
  comparison.meter().getFloatTimeDomainData(samples);
  let sum=0;for(const v of samples)sum+=v*v;
  output=Math.sqrt(sum/samples.length);
 }else if(now-nativeTick<700){input=lastNative.input_rms||0;output=lastNative.output_rms||0;}
 const smooth=(v,t,attack,release)=>v+(t-v)*(1-Math.exp(-dt/(t>v?attack:release)));
 needleIn=smooth(needleIn,input,.075,.22);needleOut=smooth(needleOut,output,.075,.22);
 const params=store.params,powered=!!params.amp_enabled;
 for(const b of stage.querySelectorAll('.ae-photo-toggle')){
  const state=String(!!params[b.dataset.key]);
  if(b.getAttribute('aria-checked')!==state)b.setAttribute('aria-checked',state);
 }
 heat=smooth(heat,powered?1:0,1.05,1.7);
 ctx.setTransform(canvas.width/360,0,0,canvas.height/180,0,0);
 if(pic)ctx.drawImage(pic,0,0,360,180);
 else{const grad=ctx.createLinearGradient(0,0,0,180);grad.addColorStop(0,'#333c42');grad.addColorStop(.45,'#11181c');grad.addColorStop(1,'#30383e');ctx.fillStyle=grad;ctx.fillRect(0,0,360,180);ctx.fillStyle='#c6dce5';ctx.font='bold 9px system-ui';ctx.fillText(currentName(),13,24);}
 for(const [x,y,r,role] of layout.k||[]){
  if(!map[role])continue;
  const {key,spec,label,read}=param(role,type,params),desired=gestures.get(key)??read(params[key],params);
  const previous=angles.get(key)??desired;
  const position=previous+(desired-previous)*(-Math.expm1(-dt/.025));
  angles.set(key,position);
  const a=((position-spec.min)/(spec.max-spec.min)-.5)*Math.PI*1.5;
  ctx.save();ctx.translate(x,y);ctx.scale(1,aspect/2);ctx.beginPath();ctx.arc(0,0,r*.86,0,2*Math.PI);ctx.clip();ctx.rotate(a);
  if(pic){
   
   ctx.drawImage(pic,(x-r)*pic.naturalWidth/360,y*pic.naturalHeight/180-r*pic.naturalWidth/360,r*2*pic.naturalWidth/360,r*2*pic.naturalWidth/360,-r,-r,2*r,2*r);
  }else{let g=ctx.createRadialGradient(-r*.4,-r*.5,0,0,0,r);g.addColorStop(0,'#80909a');g.addColorStop(.55,'#303940');g.addColorStop(1,'#101416');ctx.fillStyle=g;ctx.fillRect(-r,-r,2*r,2*r);}
  // The two-tone inlay remains legible on polished brass and dark bakelite.
  const marker=Math.max(.42,r*.087);
  ctx.fillStyle='#102028';ctx.fillRect(-marker*.8,-r*.83,marker*1.6,r*.46);
  ctx.shadowColor='#00dfff';ctx.shadowBlur=3;ctx.fillStyle='#a3fbff';ctx.fillRect(-marker*.5,-r*.82,marker,r*.41);ctx.restore();
  if(!pic){ctx.fillStyle='#d4e0e5';ctx.textAlign='center';ctx.font='5px system-ui';ctx.fillText(label,x,150);ctx.textAlign='left';}
 }
 for(const [x,y,hw,hh,key,on] of layout.toggles||[]){
  if(!pic||!catalog.specs[key]||Boolean(params[key])===on)continue;
  const sx=pic.naturalWidth/360,sy=pic.naturalHeight/180;
  ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.ellipse(0,0,hw,hh,0,0,2*Math.PI);ctx.clip();ctx.scale(1,-1);ctx.drawImage(pic,(x-hw)*sx,(y-hh)*sy,2*hw*sx,2*hh*sy,-hw,-hh,2*hw,2*hh);ctx.restore();
 }
 for(const [x,y,rx,ry,kind] of layout.lights||[]){
  ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
  let strength=kind==='heat'?heat:powered&&(kind!=='cab'||params.cab_enabled)?1:0;
  const grad=ctx.createRadialGradient(0,0,0,0,0,1.25);
  grad.addColorStop(0,'rgba(0,0,0,'+(1-strength)*.91+')');grad.addColorStop(.78,'rgba(0,0,0,'+(1-strength)*.78+')');grad.addColorStop(1,'transparent');
  ctx.fillStyle=grad;ctx.fillRect(-1.25,-1.25,2.5,2.5);
  const halo=ctx.createRadialGradient(0,0,0,0,0,1.4);halo.addColorStop(0,kind==='heat'?'#ffaf4d':'#82eafa');halo.addColorStop(1,'transparent');
  ctx.globalCompositeOperation='screen';ctx.globalAlpha=strength*(kind==='heat'?.18:.1)+Math.min(.12,needleOut*.22)*strength;ctx.fillStyle=halo;ctx.fillRect(-1.4,-1.4,2.8,2.8);ctx.restore();
 }
 if(pic)drawAmpMeters(ctx,pic,type,360,180,{in:needleIn,out:needleOut},powered);
 for(const [x,y,w,h] of layout.bars||[]){
  const v=powered?Math.max(0,(20*Math.log10(Math.max(needleOut,1e-6))+54)/54):0;
  ctx.fillStyle='#151918';ctx.fillRect(x-w/2,y-h/2,w,h);
  for(let i=0;i<14;i++){ctx.fillStyle=i/14<v?(i>11?'#f27e3b':'#72e3ce'):'#29322e';
   if(w>h)ctx.fillRect(x-w/2+i*w/14,y-h/2,w/18,h);else ctx.fillRect(x-w/2,y+h/2-(i+1)*h/14,w,h/18);}
 }
 frame=requestAnimationFrame(paint);
}
async function chooseReplacement(){
 const picker=document.createElement('dialog');picker.id='ae-archive-picker';
 const label=document.createElement('label');label.textContent='Este preset usa un ampli clásico. Elige un amplificador para editar ';
 const select=document.createElement('select');ids.forEach((id,i)=>select.add(new Option(names[i],id)));label.append(select);
 select.onchange=()=>picker.close(select.value);
 const start=document.createElement('button');start.textContent='Abrir amplificador';start.onclick=()=>picker.close(select.value);
 const cancel=document.createElement('button');cancel.textContent='Cancelar';cancel.onclick=()=>picker.close();
 picker.append(label,start,cancel);document.body.append(picker);
 const choice=new Promise(resolve=>picker.addEventListener('close',()=>{const value=picker.returnValue;picker.remove();resolve(value===''?null:Number(value));},{once:true}));
 picker.showModal();return choice;
}
async function open(wanted){
 if(!dialog.open&&!supported(wanted)&&!supported(store.params.amp_type)){
  wanted=await chooseReplacement();if(wanted===null)return;
 }
 if(dialog.open){if(ids.includes(wanted)&&type!==wanted)await model(wanted);return;}original={...store.params};touched=new Set();initialPreset=store.currentPreset;
 originalMic={...(api.audio.ampMic||micDefaults)};mic={...originalMic};updateMic();status('Arrastra verticalmente · Shift para ajuste fino · Flechas para un paso');q('.ae-listen > output').textContent='';
 q('.ae-preset').value=initialPreset?.name||'';dialog.showModal();
 const selected=supported(wanted)?wanted:store.params.amp_type;
 await model(selected,selected!==store.params.amp_type,true);lastTime=performance.now();heat=0;cancelAnimationFrame(frame);frame=requestAnimationFrame(paint);
 const gen=++micGeneration;
 if(initialPreset&&!initialPreset.board?.mic)try{const data=await bridge.call('amp_preset_mic',{id:initialPreset.id,version:initialPreset.version});if(data&&gen===micGeneration&&dialog.open){mic=data;updateMic();}}catch(e){status(e.message);}
}
// A preset selected from the pedalboard must restore the live microphone even with the editor closed.
if(api.audio.setAmpMic){
 const loadLivePreset=async()=>{
  const preset=store.currentPreset;
  const key=JSON.stringify([preset?.id,preset?.version]);
  if(dialog.open||loadedMicPreset===key)return;
  loadedMicPreset=key;
  const generation=++micGeneration;
  const saved=preset?.board?.mic|| (preset?await bridge.call('amp_preset_mic',{id:preset.id,version:preset.version}):null);
  if(!dialog.open&&micGeneration===generation){mic={...micDefaults,...saved};updateMic();}
 };
 store.subscribe(()=>loadLivePreset().catch(e=>status(e.message)));
 loadLivePreset().catch(e=>status(e.message));
}
function close(){finder.close();++micGeneration;++imageGeneration;stopPlayback();cancelAnimationFrame(frame);dialog.close();}
function cancel(){if(rec||exporting){status('Termina la toma antes de cerrar.');return;}
 if(api.audio.setAmpMic){mic={...originalMic};updateMic();}
 const rollback={};for(const k of touched)rollback[k]=original[k];if(Object.keys(rollback).length)store.apply(rollback,'Cancelar ajuste del amplificador');close();}
q('.ae-cancel').onclick=protect(cancel);dialog.addEventListener('cancel',e=>{if(e.target!==dialog)return;e.preventDefault();protect(cancel)();});
q('.ae-save').onclick=protect(async()=>{if(rec||exporting)throw Error('Termina la toma antes de guardar.');
 const name=q('.ae-preset').value.trim();if(!name)throw Error('Escribe un nombre para el preset.');
 const existing=initialPreset?.origin==='user'&&initialPreset.name===name?initialPreset.id:null;
 const preset=store.savePreset(name,initialPreset?.hierarchy||null,{presetId:existing});
 await bridge.call('amp_preset_mic',{id:preset.id,version:preset.version,mic});
 loadedMicPreset=JSON.stringify([preset.id,preset.version]);
 close();
});
q('.ae-model').onchange=protect(e=>model(Number(e.target.value)));
q('.ae-power').onclick=protect(()=>{setRaw({amp_enabled:!store.params.amp_enabled},'Encendido del amplificador');});
q('.ae-level').onchange=()=>{comparison?.updateVolume();if(stream)stream.gain.setTargetAtTime(listenGain(),audio.currentTime,.03);};
q('.ae-duration').onchange=()=>{if(playing)protect(play)();};
q('.ae-play').onclick=protect(()=>playing?stopPlayback():play());
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.dispatchEvent(new MouseEvent("click",{bubbles:true}));a.remove();setTimeout(()=>URL.revokeObjectURL(u),120000);}
q('.ae-export').onclick=protect(async()=>{if(exporting||rec)return;exporting=true;q('.ae-export').disabled=true;
 try{await ensureAudio();const settings={...mic},title=currentName();status('Renderizando un minuto con el ajuste actual…');const buf=await getBuffer(60);
 download(await printMic(buf,settings,true),title+'-'+(profiles[settings.model]?.name||settings.model).replace(/[\\/:*?"<>|]/g,'-')+'.wav');status('Toma de un minuto preparada.');}
 finally{exporting=false;q('.ae-export').disabled=false;}
});
q('.ae-rec').onclick=protect(async()=>{if(exporting)return;
 if(!rec){if(!lastNative.running||performance.now()-nativeTick>800)throw Error('Inicia primero el audio en la pedalera para grabar su salida.');
 await ensureAudio();await bridge.call('record_start');rec=true;q('.ae-rec').textContent='Terminar y exportar';status('Grabando la salida de la pedalera…');return;}
 const file=await bridge.call('record_stop');rec=false;q('.ae-rec').textContent='Grabar salida en vivo';
 const buf=await audio.decodeAudioData(await (await fetch(file.url)).arrayBuffer());download(file.micApplied?wavBlob(buf):await printMic(buf,mic),currentName()+'-toma.wav');status('Toma preparada.');
});
const inputInstrument=mountInputInstrument(q('.ae-finder-anchor'),{
 edition,store,apply
});
api.audio.testerGallery=inputInstrument;
comparison=mountComparison(q('.ae-listen'),{
 inputInstrument,bridge,stopPlayback,status,context:async()=>{await ensureAudio();return audio;},
 getParams:()=>previewParams(store.params,edition),getMic:()=>({...mic}),level:()=>Number(q('.ae-level').value)
});
const instrumentButton=q('.ae-instruments');
const refreshLed=instrumentLed([guitars,instrumentButton],()=>({
 node:playing?livePreview?.node:api.audio.node,
 loading:playing&&!livePreview,
 params:playing?store.params:api.audio.params
}));
instrumentButton.textContent=edition==='bass'?'Elegir bajo':'Elegir guitarra';
guitars.onclick=instrumentButton.onclick=()=>inputInstrument.openGallery(api.audio.touchProfile);
// The preview has its own worklet. A preset or an external control can
// replace the voice or its calibration without clicking a gallery card.
let heardInstrument;
function syncInstrumentLabel(){
 const profile=api.audio.touchProfile;
 const label=(edition==='bass'?'Bajos':'Guitarras')+' · '+(profile?.label||(profile?.model?'GuitAIr '+profile.model:inputInstrument.activeLabel()));
 if(instrumentButton.textContent!==label)guitars.textContent=instrumentButton.textContent=label;
 const id=store.params.amp_type;
 if(dialog.open&&type!==id&&supported(id))queueMicrotask(()=>{
  if(dialog.open&&type!==id&&store.params.amp_type===id)protect(()=>model(id,false))();
 });
 const signature=instrumentKey(profile?api.audio.params:store.params);
 if(signature===heardInstrument)return;
 heardInstrument=signature;
 if(profile&&document.querySelector('.ii-gallery[aria-labelledby="ii-gallery-name"][open]'))inputInstrument.openGallery(profile);
 window.dispatchEvent(new Event('guitair-gallery-state'));
 schedulePreview();
 refreshLed();
}
window.addEventListener('guitair-touch-profile',syncInstrumentLabel);
store.subscribe(syncInstrumentLabel);
syncInstrumentLabel();
const finder=mountToneFinder(q('.ae-finder-anchor'),{edition,ids,engine:{wasm:'./pedal-dsp-208v.wasm',worklet:'./worklet-202-or1.js'},names:Object.fromEntries(ids.map((id,i)=>[id,names[i]])),stopDemo:stopPlayback,playDemo:play,
 // Instantánea completa para que PROBAR sea reversible (parámetros + micrófono virtual del editor).
 getParams:()=>({...store.params,__mic:{...mic}}),
 restore:async values=>{
  const {__mic,...rest}=values;
  const params=Object.fromEntries(Object.entries(rest).filter(([key])=>catalog.specs[key]&&key!=='output_gain_db'));
  apply(params,'Buscar sonido · volver al sonido original');
  if(__mic){mic={...__mic};updateMic();}
  await model(params.amp_type,false);
 },
 apply:async(id,recipe,name,{probe=false}={})=>{
 // Audition the proposed chain without stacking the previous pedal effects.
 // Keep the instrument, output trim, tuner and performance controls.
 const params={};
 for(const [key,spec] of Object.entries(catalog.specs)){
  if(/^(orange_|amp_eq3_|svt_|b15_|marshall_|vox_|aguilar_|roland_|fishman_|twin_|bassman_|notch_|delay_|reverb_|mod_)/.test(key)||
     ['order','fx_routing','amp_input_pad','low_hz','mid_hz','high_hz','mid_q'].includes(key))params[key]=spec.default;
  if(key.endsWith('_enabled')&&!['metro_enabled','tuner_enabled'].includes(key))params[key]=false;
 }
 for(const [key,value] of Object.entries(recipe)){
  if(catalog.specs[key]&&key!=='output_gain_db'&&!(key==='input_gain_db'&&value===0&&edition==='acoustic'))params[key]=value;
 }
 params.bypass=false;
 apply(params,(probe?'Probar sonido · ':'Buscar sonido · ')+name);
 mic={...micDefaults};updateMic();await model(id,false);if(!probe)q('.ae-preset').value=(name+' · '+currentName()).slice(0,78);
}});
opener.onclick=protect(async()=>{await open();});window.addEventListener('resize',()=>{if(dialog.open)dimension();});
window.addEventListener('benzai-open-amplifier',e=>protect(()=>open(e.detail.id))());
document.addEventListener('click',e=>{
 const face=e.target.closest('#r04-amp-face');
 if(face){e.preventDefault();protect(()=>open(face.dataset.ampId===undefined?undefined:Number(face.dataset.ampId)))();}
});
function deepLink(){
 const pair=location.hash.match(/^#comparar-(tele-6120|strat-lp)-e2-sm57$/);
 if(pair){
  protect(async()=>{
   await open(26);
   if(!dialog.open)return;
   setRaw({amp_enabled:true},'Comparar con E2');
   mic={...micDefaults,model:'shure-sm57'};updateMic();
   comparison.reveal(pair[1]==='tele-6120'?[5,2]:[3,4]);
  })();return;
 }
 if(location.hash==='#comparar-guitarras'){protect(async()=>{await open();comparison.reveal();})();return;}if(location.hash==='#instrumento'){inputInstrument.openGallery(api.audio.touchProfile);return;}if(location.hash==='#microfonos'){protect(async()=>{
 await open();const box=q('.ae-capture');box.open=true;
 if(mic.model==='direct'){mic.model='shure-sm57';updateMic();}
 q('.ae-placement').scrollIntoView({block:'center'});
 })();return;}if(location.hash==='#buscar-sonido'){protect(async()=>{await open();const box=q('.tone-find');box.open=true;box.scrollIntoView({block:'center'});})();return;}const m=location.hash.match(/^#amplificador(?:-(\d+))?$/);if(m)protect(()=>open(m[1]?Number(m[1]):undefined))();}
window.addEventListener('hashchange',deepLink);deepLink();
