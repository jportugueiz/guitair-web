import {mountInputInstrument} from './instrument-input.js?v=web-studio-23';
import {mountAmpSwitches,switchedGainKey} from './amp-editor-switches.js?v=web-studio-23';
import {mountToneFinder} from './tone-finder.js?v=tone-3';
import {layouts,assets} from './amp-editor-layouts.js';
import {profiles,micChain,printMic,wavBlob,micDefaults} from './amp-editor-mic.js?v=mic-2';
if(!window.guitairDesktop)await new Promise(resolve=>window.addEventListener("guitair-console-ready",resolve,{once:true}));
const api=window.guitairDesktop,bridge=window.desktopBridge;
const {store,catalog}=api;
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./amp-editor.css?v=web-studio-23',import.meta.url);document.head.append(css);
const opener=document.createElement('button');opener.className='amp-open-editor';opener.textContent='Amplificadores';
const guitars=document.createElement('button');guitars.type='button';guitars.textContent=bridge.bootstrap.instrument.id==='bass'?'Bajos':'Guitarras';
opener.type='button';
opener.classList.add('console-tab');
guitars.classList.add('console-tab','instrument-gallery-button');
document.querySelector('.console-tabs').append(opener,guitars);
const dialog=document.createElement('dialog');dialog.id='amp-editor';dialog.setAttribute('aria-label','Editor de amplificador Benzai');
dialog.innerHTML=`<header class="ae-head"><div class="ae-brand"><b>GuitAIr</b><i>AMPLIS</i></div>
<label class="ae-model-pick"><span>Amplificador</span><select class="ae-model"></select></label>
<div class="ae-head-actions"><button type="button" class="ae-instruments">Guitarras</button><button type="button" class="ae-finder-open" aria-haspopup="dialog">Buscar sonido por audio</button><button type="button" class="ae-power"></button></div></header>
<div class="ae-workbench"><section class="ae-bay" aria-label="Amplificador"><div class="ae-titlebar"><h2 class="ae-title"></h2><output class="ae-readout" aria-live="polite"></output></div><div class="ae-mount"><div class="ae-stage"><canvas></canvas></div></div></section>
<nav class="ae-chain" role="tablist" aria-label="Cadena de señal"><button type="button" role="tab" id="ae-tab-guitar" aria-controls="ae-panel-guitar" data-panel="guitar"><i aria-hidden="true"></i><span>Guitarra</span><small></small></button><b aria-hidden="true">›</b><button type="button" role="tab" id="ae-tab-amp" aria-controls="ae-panel-amp" data-panel="amp"><i aria-hidden="true"></i><span>Ampli</span><small></small></button><b aria-hidden="true">›</b><button type="button" role="tab" id="ae-tab-mic" aria-controls="ae-panel-mic" data-panel="mic"><i aria-hidden="true"></i><span>Gabinete y micrófono</span><small></small></button><b aria-hidden="true">›</b><button type="button" role="tab" id="ae-tab-room" aria-controls="ae-panel-room" data-panel="room"><i aria-hidden="true"></i><span>Sala</span><small></small></button></nav>
<section class="ae-panel ae-guitar" role="tabpanel" id="ae-panel-guitar" aria-labelledby="ae-tab-guitar" hidden><div class="ae-gtr-cards" role="group" aria-label="Instrumento"></div><div class="ae-gtr-side"><div class="ae-pickup-slot"></div><div class="ae-instrument-anchor"></div></div></section>
<section class="ae-panel ae-amp" role="tabpanel" id="ae-panel-amp" aria-labelledby="ae-tab-amp" hidden><div class="ae-amp-panel"></div></section>
<section class="ae-panel ae-capture" role="tabpanel" id="ae-panel-mic" aria-labelledby="ae-tab-mic" hidden>
<div class="ae-mic-stage"><div class="ae-speaker" tabindex="0" role="group" aria-roledescription="micrófono sobre el parlante" aria-describedby="ae-mic-how"><svg viewBox="0 0 200 200" aria-hidden="true"></svg><span class="ae-mic-direct">Directo · sin micrófono<br><small>Elige un micrófono en las tarjetas</small></span></div>
<p id="ae-mic-how" class="ae-mic-how">Arrastra el micrófono sobre el cono: arriba o abajo para ir del centro al borde. Rueda o pellizco: distancia. Giro con dos dedos, Mayús + rueda o el tirador cian: ángulo. Teclado: flechas, + y −, [ y ].</p>
<div class="ae-mic-fine"><label>Altura en el cono <input type="range" min="-100" max="100" data-m="position"><span></span></label><label>Distancia <input type="range" min="2" max="100" data-m="distance"><span></span></label><label>Ángulo <input type="range" min="0" max="75" data-m="angle"><span></span></label></div></div>
<div class="ae-mic-side"><h3>Micrófono</h3><div class="ae-mic-cards" role="group" aria-label="Elegir micrófono"></div><p class="ae-cab-info"></p><div class="ae-mic-actions"><button type="button" class="ae-export">Exportar toma de 60 s</button><button type="button" class="ae-rec">Grabar salida en vivo</button></div></div></section>
<section class="ae-panel ae-room" role="tabpanel" id="ae-panel-room" aria-labelledby="ae-tab-room" hidden></section></div>
<footer class="ae-listen"><div class="ae-listen-l"><button type="button" class="ae-play" aria-pressed="false"><i aria-hidden="true"></i><span>Escuchar toma real</span></button><label><span class="ae-lbl-t">Duración</span><select class="ae-duration"><option value="60">1 minuto</option><option value="8">8 segundos</option></select></label><label><span class="ae-lbl-t">Volumen</span><select class="ae-level"><option value="-6">−6 dB</option><option value="0">0 dB</option><option value="6">+6 dB</option><option value="12" selected>+12 dB</option><option value="18">+18 dB</option><option value="24">+24 dB</option></select></label><span class="ae-status" role="status"></span></div>
<div class="ae-listen-r"><label class="ae-preset-l"><span class="ae-lbl-t">Preset</span><input class="ae-preset" maxlength="80"></label><button type="button" class="ae-cancel">Cancelar</button><button type="button" class="ae-save">Guardar y cerrar</button></div></footer>
<dialog class="ae-finder-dlg" aria-labelledby="ae-finder-title"><header><h2 id="ae-finder-title">Buscar sonido por audio</h2><button type="button" class="ae-finder-close">Cerrar</button></header><div class="ae-finder-body"><div class="ae-finder-anchor"></div></div></dialog>`;
document.body.append(dialog);
const q=s=>dialog.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d'),stage=q('.ae-stage'),status=t=>q('.ae-status').textContent=t;
// Interruptores y perillas propios del ampli (Bright, canal, reverb y vibrato del Twin; canales del Bassman).
const readout=t=>q('.ae-readout').textContent=t;
const switches=mountAmpSwitches(q('.ae-amp-panel'),{store,catalog,status,stage,hint:readout,apply:(changes,label)=>{apply(changes,label);schedulePreview();},onRelayout:()=>relayoutDials()});
const choices=catalog.specs.amp_type,edition=bridge.bootstrap.instrument.id;
const sourceIds=choices.choice_ids||[0,1,2,...({electric:[26,27],bass:[28],acoustic:[29]}[edition])];
const sourceNames=choices.choices||['Clean','Crunch','Lead',...({electric:['Dynamic Drive E2','Dynamic Drive E4m'],bass:['Solid Core'],acoustic:['Natural Body']}[edition])];
const ids=sourceIds.filter(id=>id!==1&&id!==2);
const names=ids.map(id=>sourceNames[sourceIds.indexOf(id)]);
ids.forEach((id,i)=>q('.ae-model').add(new Option(names[i],id)));
// Carrusel de amplificadores: una fila que se desplaza, sin tapar el título ni cortar tarjetas.
const ampChoices=document.createElement('div');ampChoices.className='ae-model-library ae-carousel';ampChoices.setAttribute('role','group');ampChoices.setAttribute('aria-label','Elegir amplificador');
const cards=document.createElement('div');cards.className='ae-model-cards';
const carPrev=document.createElement('button'),carNext=document.createElement('button');
carPrev.type=carNext.type='button';carPrev.className=carNext.className='ae-car-btn';
carPrev.setAttribute('aria-label','Amplificadores anteriores');carNext.setAttribute('aria-label','Más amplificadores');carPrev.textContent='‹';carNext.textContent='›';
for(const [i,id] of ids.entries()){
 const card=document.createElement('button');card.type='button';card.dataset.ampId=String(id);
 const picture=document.createElement('img');picture.alt='';picture.loading='lazy';
 picture.src=new URL(layouts[assets[id]]?.file||'./assets/benzai-amps/'+assets[id]+'.webp',import.meta.url);
 const label=document.createElement('span');label.textContent=names[i].replace(/^Benzai /i,'');
 card.setAttribute('aria-label',names[i]);
 card.append(picture,label);card.onclick=protect(async()=>{await model(id);});
 cards.append(card);
}
// Las tarjetas se reparten el ancho exacto: cada página muestra tarjetas enteras, nunca cortadas.
let perPage=1,cardStride=142;
function fitCards(){const w=cards.clientWidth,gap=10,min=innerHeight<820?112:124;if(!w)return;
 perPage=Math.max(1,Math.floor((w+gap)/(min+gap)));const cw=(w-gap*(perPage-1))/perPage;cardStride=cw+gap;
 cards.style.setProperty('--card-w',cw+'px');carEdges();}
const carStep=dir=>{const page=Math.round(cards.scrollLeft/cardStride/perPage)+dir;cards.scrollTo({left:Math.max(0,page*perPage*cardStride),behavior:'smooth'});};
carPrev.onclick=()=>carStep(-1);carNext.onclick=()=>carStep(1);
function carEdges(){carPrev.disabled=cards.scrollLeft<4;carNext.disabled=cards.scrollLeft+cards.clientWidth>=cards.scrollWidth-4;}
cards.addEventListener('scroll',carEdges,{passive:true});
cards.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&cards.scrollWidth>cards.clientWidth){cards.scrollLeft+=e.deltaY;e.preventDefault();}},{passive:false});
function showCard(id){fitCards();const index=[...cards.children].findIndex(c=>Number(c.dataset.ampId)===id);if(index<0)return;
 const page=Math.floor(index/perPage),first=Math.round(cards.scrollLeft/cardStride);
 if(index<first||index>=first+perPage)cards.scrollTo({left:page*perPage*cardStride});requestAnimationFrame(carEdges);}
ampChoices.append(carPrev,cards,carNext);q('.ae-bay').prepend(ampChoices);

let type=0,layout={},pic=null,aspect=2,imageGeneration=0,frame=0,heat=0,needleIn=0,needleOut=0,lastTime=0;
let original={},touched=new Set(),mic={...micDefaults},initialPreset=null,micGeneration=0;
let audio=null,playing=false,stream=null,source=null,analyser=null,monitor=null,request=0,replayTimer=0,rec=false,exporting=false,hasPreview=false;
let drySource=null,dryMeter=null,dryBuffer=null;
let samples=new Float32Array(1024),lastNative={input_rms:0,output_rms:0},nativeTick=0;
window.addEventListener('benzai-meters',e=>{lastNative=e.detail;nativeTick=performance.now();});
const map={gain:['Ganancia','amp_gain'],master:['Volumen','amp_level_db'],character:['Tono','amp_tone'],bass:['Graves','low_db','eq_enabled'],mid:['Medios','mid_db','eq_enabled'],treble:['Agudos','high_db','eq_enabled'],lowmid:['Medios graves · 250 Hz','eq8_250_db','eq8_enabled'],highmid:['Medios altos · 2 kHz','eq8_2000_db','eq8_enabled'],presence:['Presencia · 4 kHz','eq8_4000_db','eq8_enabled'],reverb:['Reverberación','reverb_mix','reverb_enabled'],fac:['FAC','orange_fac_position','orange_fac_enabled'],b15treble:['Agudos','b15_treble','b15_controls_enabled']};
function param(role){
 let [label,key,on]=map[role];
 const switched=role==='gain'?switchedGainKey(type,store.params):null;
 if(switched){key=switched;on=null;label=catalog.specs[switched]?.label.replace(/^Bassman · /,'')||label;}
 else if(type===7 && ['bass','treble'].includes(role)){key='orange_'+role;on='orange_controls_enabled';}
 else if(type===7 && role==='gain'){key='orange_volume';on='orange_controls_enabled';}
 else if(type===11 && role==='gain'){key='b15_volume';on='b15_interstage_enabled';}
 // These models bypass their linked tone macro when their individual EQ is active.
 else if([3,5,8,10,14].includes(type)&&role==='character'){key='eq8_4000_db';on='eq8_enabled';}
 else if(type===5&&role==='mid'){key='mid_db';on='eq_enabled';}
 else if(type===11 && role==='bass'){key='b15_bass';on='b15_controls_enabled';}
 else if([12,15].includes(type)&&['bass','mid','treble'].includes(role)){key='svt_'+role;on='svt_controls_enabled';}
 else if(type>=3 && type<=25 && ![7,11,12,15].includes(type)&&['bass','mid','treble'].includes(role)&&catalog.specs.amp_eq3_enabled){key='amp_eq3_'+role;on='amp_eq3_enabled';}
 if(!catalog.specs[key])throw Error('El motor no expone el control '+key+' de '+currentName());
 return {label,key,on,spec:catalog.specs[key]};
}
function apply(changes,label){if(store.concert)throw Error('Sal del modo concierto para ajustar el amplificador.');
 for(const k of Object.keys(changes))touched.add(k);store.apply(changes,label);}
function protect(fn){return async (...args)=>{try{await fn(...args);}catch(e){status(e.message||String(e));}};}
function currentName(){return names[ids.indexOf(type)];}
function refreshPower(){q('.ae-power').textContent=store.params.amp_enabled?'Amplificador encendido':'Amplificador apagado';q('.ae-power').setAttribute('aria-pressed',String(store.params.amp_enabled));}
function dimension(){
 // El ampli ocupa como mucho ~40 % del alto (25 % si se ve también el gabinete completo).
 const tall=Math.max(170,Math.min(560,innerHeight*(layout.cabinet?.25:innerHeight<850?.3:.4)));
 const width=Math.max(240,Math.min(q('.ae-mount').clientWidth-16,tall*aspect));
 stage.style.width=width+'px';stage.style.height=width/aspect+'px';
 canvas.width=Math.round(width*Math.min(2,devicePixelRatio));canvas.height=Math.round(width/aspect*Math.min(2,devicePixelRatio));
}
let livePreview=null;
let previewBus=null,activeVoice=null,previewEpoch=0,previewLength=0;
function fadeOutVoice(voice,when){
 if(!voice)return;
 voice.level.gain.cancelAndHoldAtTime(when);
 voice.level.gain.linearRampToValueAtTime(0,when+.065);
 voice.node.stop(when+.07);
}
function playLabel(on){q('.ae-play span').textContent=on?'Detener escucha':'Escuchar toma real';q('.ae-play').setAttribute('aria-pressed',String(on));}
function stopPlayback(){
 clearTimeout(replayTimer);request++;playing=false;
 if(activeVoice)fadeOutVoice(activeVoice,audio.currentTime);
 if(drySource){try{drySource.stop();}catch{}drySource.disconnect();drySource=null;}
 const oldBus=previewBus,oldStream=stream,oldPreview=livePreview;livePreview=null;
 if(oldStream)setTimeout(()=>{oldBus?.disconnect();oldStream.disconnect();oldPreview?.close();},160);
 previewBus=null;stream=null;activeVoice=null;source=null;previewLength=0;
 playLabel(false);if(dialog.open)status('Escucha detenida');
}
let refreshing=false,refreshAgain=false;
async function refreshRenderedTake(){
 if(refreshing){refreshAgain=true;return;}
 refreshing=true;
 try{
  do{refreshAgain=false;if(playing)await play();}while(refreshAgain&&playing);
 }finally{refreshing=false;}
}
function schedulePreview(){
 if(bridge.makeAmpPreview){livePreview?.update(store.params);return;}
 if(playing){clearTimeout(replayTimer);replayTimer=setTimeout(protect(refreshRenderedTake),160);}
}
async function getBuffer(seconds){const a=await bridge.call('amp_preview',{seconds});const r=await fetch(a.url);if(!r.ok)throw Error('No se pudo leer la toma.');return audio.decodeAudioData(await r.arrayBuffer());}
async function ensureAudio(){if(!audio)audio=new AudioContext();await audio.resume();}
async function play(){await ensureAudio();const generation=++request;playing=true;playLabel(true);status('Procesando la toma con el ampli…');
 const seconds=Number(q('.ae-duration').value),offset=seconds===8?12:0;
 try{const [buf,di]=await Promise.all([bridge.makeAmpPreview?null:getBuffer(seconds),dryBuffer||audio.decodeAudioData(await(await fetch('./assets/amp-editor/'+edition+'-di.wav')).arrayBuffer())]);dryBuffer=di;if(request!==generation||!dialog.open)return;
 if(bridge.makeAmpPreview&&!livePreview){
  const preview=await bridge.makeAmpPreview(audio,store.params);
  if(request!==generation||!dialog.open){preview.close();return;}
  livePreview=preview;livePreview.update(store.params);
 }
 if(!previewBus){
  previewBus=audio.createGain();analyser=audio.createAnalyser();analyser.fftSize=2048;
  stream=audio.createGain();stream.gain.value=10**(Number(q('.ae-level').value)/20);
  const limiter=audio.createDynamicsCompressor();limiter.threshold.value=-4;limiter.knee.value=3;limiter.ratio.value=20;limiter.attack.value=.002;limiter.release.value=.1;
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
  limiter.connect(headroom).connect(ceiling).connect(audio.destination);
  if(livePreview)previewBus.connect(livePreview.node);
  monitor=micChain(audio,livePreview?.node||previewBus,analyser,mic);analyser.connect(stream).connect(limiter);
 }
 const start=audio.currentTime+.025;
 if(previewLength!==seconds){
  previewEpoch=start;previewLength=seconds;
  if(drySource){drySource.stop(start);drySource.onended=()=>{};drySource.disconnect();}
  drySource=audio.createBufferSource();drySource.buffer=di;drySource.loop=true;
  drySource.loopStart=offset;drySource.loopEnd=offset+seconds;dryMeter=audio.createAnalyser();dryMeter.fftSize=2048;
  const muted=audio.createGain();muted.gain.value=0;drySource.connect(dryMeter).connect(muted).connect(stream);drySource.start(start,offset);
 }
 const next=audio.createBufferSource(),level=audio.createGain();
 next.buffer=livePreview?di:buf;next.loop=true;next.loopStart=livePreview?offset:0;next.loopEnd=next.loopStart+seconds;next.connect(level).connect(previewBus);
 level.gain.setValueAtTime(0,start);level.gain.linearRampToValueAtTime(1,start+.065);
 next.onended=()=>{next.disconnect();level.disconnect();};
 next.start(start,next.loopStart+(start-previewEpoch)%seconds);
 fadeOutVoice(activeVoice,start);activeVoice={node:next,level};source=next;
 hasPreview=true;status('Toma real en bucle · '+seconds+' s');}
 catch(e){if(generation===request){if(!activeVoice)stopPlayback();throw e;}}
}
let originalMic={...micDefaults},loadedMicPreset;
// ---- Gabinete y micrófono: el parlante de frente con el micrófono encima ----
// Mismos parámetros que antes (amp-editor-mic.js): posición −100…100 (centro → borde, + arriba),
// distancia 2…100 cm y ángulo 0…75°. Solo cambia la forma de ajustarlos.
const micKinds={direct:['Directo','Sin micrófono: la salida tal cual.'],dynamic:['Dinámico cardioide','Genérico · medios presentes.'],ribbon:['Cinta bidireccional','Genérico · suave y redondo.'],condenser:['Condensador cardioide','Genérico · detallado y abierto.']};
const micName=id=>profiles[id]?.name||micKinds[id]?.[0]||id;
const micCards=q('.ae-mic-cards'),speaker=q('.ae-speaker'),speakerSvg=speaker.querySelector('svg');
for(const id of ['direct',...Object.keys(profiles),'dynamic','ribbon','condenser']){
 const b=document.createElement('button');b.type='button';b.dataset.mic=id;
 const pic=document.createElement('span');pic.className='ae-mic-pic';pic.setAttribute('aria-hidden','true');
 if(profiles[id]){const im=new Image();im.alt='';im.loading='lazy';im.src=new URL('./assets/amp-editor/mic-'+id+'.webp',import.meta.url);pic.append(im);}else pic.dataset.kind=id;
 const name=document.createElement('b');name.textContent=micName(id);
 const sub=document.createElement('small');sub.textContent=profiles[id]?'Curva del fabricante':micKinds[id][1];
 b.append(pic,name,sub);b.onclick=()=>setMic({model:id});
 micCards.append(b);
}
const micClamp={position:[-100,100],distance:[2,100],angle:[0,75]};
function setMic(changes){
 ++micGeneration;
 for(const [k,v] of Object.entries(changes))mic[k]=k==='model'?v:Math.round(Math.max(micClamp[k][0],Math.min(micClamp[k][1],v)));
 updateMic();
}
function micText(key){
 const v=mic[key];
 if(key==='position')return v===0?'centro':Math.abs(v)+' % '+(v>0?'arriba':'abajo');
 return v+(key==='distance'?' cm':'°');
}
// Geometría del dibujo (viewBox 200 × 200): el cono va del centro (100,100) al borde (r ≈ 76).
const micY=()=>100-mic.position/100*74;
const micR=()=>7+20*(1-Math.log(mic.distance/2)/Math.log(50));
function handlePos(){const r=micR()+11,a=mic.angle*Math.PI/180;return [100+r*Math.sin(a),micY()-r*Math.cos(a)];}
function drawSpeaker(){
 const direct=mic.model==='direct',y=micY(),r=micR(),a=mic.angle*Math.PI/180,[hx,hy]=handlePos();
 const shadow=3+mic.distance*.16,squash=Math.max(.3,Math.cos(a));
 const bolts=Array.from({length:8},(_,i)=>{const t=i/8*Math.PI*2+Math.PI/8;return `<circle cx="${(100+91*Math.cos(t)).toFixed(1)}" cy="${(100+91*Math.sin(t)).toFixed(1)}" r="2.2" fill="#05070a" stroke="#3a4352" stroke-width=".8"/>`;}).join('');
 speakerSvg.innerHTML=`<defs><radialGradient id="ae-cone" cx="50%" cy="46%" r="55%"><stop offset="0" stop-color="#2a313c"/><stop offset=".55" stop-color="#12161d"/><stop offset="1" stop-color="#07090c"/></radialGradient>
 <radialGradient id="ae-cap" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#4a5464"/><stop offset="1" stop-color="#0d1015"/></radialGradient>
 <radialGradient id="ae-mic-body" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#f2f5f8"/><stop offset=".45" stop-color="#9aa3ad"/><stop offset="1" stop-color="#3b424b"/></radialGradient>
 <pattern id="ae-grille" width="2.6" height="2.6" patternUnits="userSpaceOnUse"><rect width="2.6" height="2.6" fill="#1a1f26"/><circle cx="1.3" cy="1.3" r=".75" fill="#7d8794"/></pattern></defs>
 <circle cx="100" cy="100" r="97" fill="#0b0e13" stroke="#2a3240" stroke-width="1.5"/>${bolts}
 <circle cx="100" cy="100" r="85" fill="#0a0c10" stroke="#1c222d" stroke-width="6"/>
 <circle cx="100" cy="100" r="78" fill="url(#ae-cone)"/>
 ${[66,54,42].map(k=>`<circle cx="100" cy="100" r="${k}" fill="none" stroke="#ffffff08" stroke-width="1"/>`).join('')}
 <circle cx="100" cy="100" r="22" fill="url(#ae-cap)" stroke="#000" stroke-width="1"/>
 <line x1="100" y1="22" x2="100" y2="178" stroke="#38E1FF" stroke-opacity=".35" stroke-width="1" stroke-dasharray="3 3"/>
 <text x="104" y="29" class="ae-svg-t">BORDE</text><text x="126" y="103" class="ae-svg-t">CENTRO</text><text x="104" y="176" class="ae-svg-t">BORDE</text>
 ${direct?'':`<g class="ae-mic-g">
  <line x1="${100+r*.4}" y1="${y+r*.6}" x2="196" y2="196" stroke="#5b6472" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="${100+shadow}" cy="${y+shadow}" rx="${r*squash}" ry="${r}" fill="#000" opacity="${(.55-mic.distance*.003).toFixed(2)}"/>
  <ellipse cx="100" cy="${y}" rx="${(r*squash+2).toFixed(2)}" ry="${r+2}" fill="url(#ae-mic-body)"/>
  <ellipse cx="100" cy="${y}" rx="${(r*squash*.78).toFixed(2)}" ry="${r*.78}" fill="url(#ae-grille)" stroke="#B8FF3C" stroke-opacity=".9" stroke-width="1.2"/>
  <line x1="100" y1="${y}" x2="${(100+Math.sin(a)*r*1.1).toFixed(2)}" y2="${y}" stroke="#B8FF3C" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="100" cy="${y}" r="${r+11}" fill="none" stroke="#38E1FF" stroke-opacity=".25" stroke-dasharray="2 3"/>
  <circle class="ae-mic-handle" cx="${hx.toFixed(2)}" cy="${hy.toFixed(2)}" r="6" fill="#38E1FF" stroke="#06070A" stroke-width="2"/></g>`}`;
 speaker.classList.toggle('ae-direct',direct);
 speaker.setAttribute('aria-label',direct?'Sin micrófono (directo)':'Micrófono '+micName(mic.model)+': '+micText('position')+', '+micText('distance')+', ángulo '+micText('angle'));
}
function updateMic(){
 api.audio.setAmpMic?.(mic);
 const direct=mic.model==='direct';
 for(const el of dialog.querySelectorAll('[data-m]')){const key=el.dataset.m;el.value=mic[key];el.disabled=direct;el.nextElementSibling.textContent=micText(key);}
 for(const b of micCards.children)b.setAttribute('aria-pressed',String(b.dataset.mic===mic.model));
 drawSpeaker();refreshChain();
 if(playing&&monitor)monitor(mic);
}
for(const el of dialog.querySelectorAll('[data-m]'))el.oninput=()=>setMic({[el.dataset.m]:Number(el.value)});
const micPointers=new Map();let micGesture=null;
function svgPoint(x,y){const r=speakerSvg.getBoundingClientRect();return [(x-r.left)/r.width*200,(y-r.top)/r.height*200];}
function twoFinger(){const [p,o]=[...micPointers.values()];return {kind:'pinch',d0:Math.hypot(o[0]-p[0],o[1]-p[1])||1,a0:Math.atan2(o[1]-p[1],o[0]-p[0]),distance:mic.distance,angle:mic.angle};}
speaker.addEventListener('pointerdown',e=>{
 if(mic.model==='direct'||e.button>0)return;
 e.preventDefault();speaker.focus({preventScroll:true});speaker.setPointerCapture(e.pointerId);micPointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(micPointers.size===2){micGesture=twoFinger();return;}
 const [x,y]=svgPoint(e.clientX,e.clientY),[hx,hy]=handlePos();
 micGesture={kind:Math.hypot(x-hx,y-hy)<15?'angle':'move'};speaker.classList.add('ae-dragging');micMove(e);
});
function micMove(e){
 if(!micPointers.has(e.pointerId)||!micGesture)return;
 micPointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(micGesture.kind==='pinch'){
  if(micPointers.size<2)return;
  const [p,o]=[...micPointers.values()],d=Math.hypot(o[0]-p[0],o[1]-p[1])||1,turn=(Math.atan2(o[1]-p[1],o[0]-p[0])-micGesture.a0)*180/Math.PI;
  // Separar los dedos acerca el micrófono (se ve más grande); girarlos cambia el ángulo.
  setMic({distance:micGesture.distance*micGesture.d0/d,angle:micGesture.angle+turn});return;
 }
 const [x,y]=svgPoint(e.clientX,e.clientY);
 if(micGesture.kind==='angle'){const deg=Math.atan2(x-100,micY()-y)*180/Math.PI;setMic({angle:deg});}
 else setMic({position:(100-y)/74*100});
}
speaker.addEventListener('pointermove',micMove);
const micUp=e=>{micPointers.delete(e.pointerId);if(!micPointers.size){micGesture=null;speaker.classList.remove('ae-dragging');}else if(micGesture?.kind==='pinch')micGesture={kind:'move'};};
speaker.addEventListener('pointerup',micUp);speaker.addEventListener('pointercancel',micUp);
speaker.addEventListener('wheel',e=>{
 if(mic.model==='direct')return;
 e.preventDefault();const dir=Math.sign(e.deltaY||e.deltaX);
 if(e.shiftKey||e.altKey)setMic({angle:mic.angle+dir*3});
 else if(e.ctrlKey)setMic({distance:mic.distance*Math.exp(e.deltaY*.01)});
 else setMic({distance:mic.distance+dir*(mic.distance<20?1:3)});
},{passive:false});
speaker.addEventListener('keydown',e=>{
 if(mic.model==='direct')return;
 const fine=e.shiftKey?1:5,map={ArrowUp:{position:mic.position+fine},ArrowDown:{position:mic.position-fine},ArrowRight:{angle:mic.angle+fine},ArrowLeft:{angle:mic.angle-fine},
  ']':{angle:mic.angle+fine},'[':{angle:mic.angle-fine},'+':{distance:mic.distance+1},'=':{distance:mic.distance+1},'-':{distance:mic.distance-1},PageUp:{distance:mic.distance+5},PageDown:{distance:mic.distance-5},Home:{position:0}};
 if(map[e.key]){e.preventDefault();setMic(map[e.key]);}
});
function fmt(v,s){return Number(v.toFixed(3))+(s.unit?' '+s.unit:'');}
const gestures=new Map(), angles=new Map();
function attachDial([x,y,r,role]){
 const {key,on,label,spec}=param(role),btn=document.createElement('button');btn.className='ae-dial';btn.setAttribute('role','slider');btn.setAttribute('aria-label',label);
 btn.setAttribute('aria-valuemin',spec.min);btn.setAttribute('aria-valuemax',spec.max);
 btn.dataset.parameter=key;
 Object.assign(btn.style,{left:x/3.6+'%',top:y/1.8+'%',width:Math.max(2*r,10)/3.6+'%',height:Math.max(2*r,10)*aspect/3.6+'%'});
 const read=()=>{const v=store.params[key];btn.setAttribute('aria-valuenow',v);readout(label+' · '+fmt(v,spec));};
 function change(v){
  v=Number(Math.max(spec.min,Math.min(spec.max,spec.min+Math.round((v-spec.min)/spec.step)*spec.step)).toFixed(4));
  if(store.params[key]!==v){apply({...on&&{[on]:true},[key]:v},label);schedulePreview();}read();
 }
 btn.onfocus=btn.onmouseenter=read;btn.setAttribute('aria-valuenow',store.params[key]);btn.title=label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas para un paso';
 let pointer=null, previousY=0, target=0, pendingFrame=0;
 function flush(){pendingFrame=0;try{change(target);}catch(err){status(err.message);}}
 function stop(){
  cancelAnimationFrame(pendingFrame);pendingFrame=0;pointer=null;
  gestures.delete(key);btn.classList.remove('ae-turning');
 }
 btn.onpointerdown=e=>{
  if(e.button!==0||pointer!==null)return;
  e.preventDefault();btn.focus({preventScroll:true});
  btn.setPointerCapture(e.pointerId);pointer=e.pointerId;previousY=e.clientY;
  target=Number(store.params[key]);gestures.set(key,target);btn.classList.add('ae-turning');read();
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
 btn.onpointerup=e=>{
  if(pointer!==e.pointerId)return;
  move(e);cancelAnimationFrame(pendingFrame);flush();stop();btn.releasePointerCapture(e.pointerId);
 };
 btn.onpointercancel=btn.onlostpointercapture=e=>{if(pointer===e.pointerId)stop();};
 btn.onkeydown=e=>{const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};if(e.key in steps||['Home','End'].includes(e.key)){e.preventDefault();protect(()=>change(e.key==='Home'?spec.min:e.key==='End'?spec.max:store.params[key]+steps[e.key]*spec.step))();}};
 stage.append(btn);
}
// Starting points for auditioning a different amplifier. Opening an existing preset retains its settings.
const auditionLevels={
 electric:{0:[3,-3],3:[2,-7],4:[2,-7],7:[2,-7],16:[3,-3],17:[3.5,-4],18:[4,-6]},
 bass:{0:[2,-5],11:[2,-3],12:[2,-7],13:[2,-7],15:[2,-6],22:[2,-4],23:[2,-6],24:[2.5,-6],25:[2,-6]}
};
async function model(id,change=true){
 if(!ids.includes(id))throw Error('Este modelo pertenece a otra pedalera.');
 if(change&&id!==store.params.amp_type){
  const [gain,level]=auditionLevels[edition]?.[id]||(edition==='acoustic'?[2,-6]:[6.5,0]);
  apply({amp_type:id,amp_enabled:true,amp_gain:gain,amp_level_db:level,...(id===4&&!store.params.marshall_channel?{marshall_channel:1}:{})},'Abrir '+names[ids.indexOf(id)]);
 }
 type=id;for(const button of cards.children)button.setAttribute('aria-pressed',String(Number(button.dataset.ampId)===id));showCard(id);refreshChain();q('.ae-title').textContent=currentName().replace(/^Benzai /i,'');q('.ae-model').value=id;refreshPower();if(!initialPreset||initialPreset.origin==='factory')q('.ae-preset').value=currentName()+' · Mi ajuste';
 pic=null;layout=layouts[assets[id]]||{k:rowsGeneric(),lights:[[318,36,4,4]],meters:[[180,49,70,29,'out']]};
 const mount=stage.parentElement;
 mount.querySelector('.ae-full-cabinet')?.remove();
 mount.classList.toggle('ae-with-deck',Boolean(layout.cabinet));
 if(layout.cabinet){
  const cabinet=new Image();cabinet.className='ae-full-cabinet';cabinet.alt=currentName()+' · vista completa';
  cabinet.src=new URL(layout.cabinet,import.meta.url);mount.insertBefore(cabinet,stage);
 }
 const g=++imageGeneration;stage.querySelectorAll('.ae-dial').forEach(el=>el.remove());
 if(assets[id]){const i=new Image();i.src=new URL(layout.file||'./assets/benzai-amps/'+assets[id]+'.webp',import.meta.url);await i.decode();if(g!==imageGeneration)return;pic=i;aspect=i.naturalWidth/i.naturalHeight;}else aspect=2.7;
 dimension();gestures.clear();angles.clear();layout.k.forEach(attachDial);switches.show(id);faceKnobs();schedulePreview();
}
function relayoutDials(){stage.querySelectorAll('.ae-dial').forEach(el=>el.remove());gestures.clear();angles.clear();(layout.k||[]).forEach(attachDial);faceKnobs();}
function rowsGeneric(){return [[78,112,16,'gain'],[180,112,16,'character'],[282,112,16,'master']];}
function drawMeter(x,y,w,h,value,color){
 ctx.save();ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,Math.min(3,h/3));ctx.clip();
 const glass=ctx.createLinearGradient(0,y-h/2,0,y+h/2);glass.addColorStop(0,'#10191c');glass.addColorStop(.6,color);glass.addColorStop(1,'#122026');ctx.fillStyle=glass;ctx.fillRect(x-w/2,y-h/2,w,h);
 for(let j=0;j<11;j++){const nx=x+w*(j/12-.42);const ny=y-h*.25+Math.abs(j-5)*h*.022;ctx.beginPath();ctx.moveTo(nx,ny);ctx.lineTo(nx+(5-j)*.12,ny+h*.14);ctx.strokeStyle=j>8?'#bb532d':'#08242e';ctx.lineWidth=.45;ctx.stroke();}
 const t=Math.max(0,Math.min(1,(20*Math.log10(Math.max(value,1e-6))+54)/54));
 ctx.beginPath();ctx.moveTo(x,y+h*.6);ctx.lineTo(x+(t-.5)*w*.85,y-h*.28+Math.abs(t-.5)*h*.2);ctx.strokeStyle='#fff3c4';ctx.lineWidth=.75;ctx.stroke();
 ctx.restore();
}
function paint(now){
 if(!dialog.open)return;
 const dt=Math.min(.1,(now-lastTime)/1000||.016);lastTime=now;
 let input=0,output=0;
 if(playing&&source){analyser.getFloatTimeDomainData(samples);let sum=0;for(const v of samples)sum+=v*v;output=Math.sqrt(sum/samples.length);
 // Only one measured bus is available from the rendered WAV.
 if(dryMeter){dryMeter.getFloatTimeDomainData(samples);let energy=0;for(const v of samples)energy+=v*v;input=Math.sqrt(energy/samples.length);}
 }else if(now-nativeTick<700){input=lastNative.input_rms||0;output=lastNative.output_rms||0;}
 const smooth=(v,t,attack,release)=>v+(t-v)*(1-Math.exp(-dt/(t>v?attack:release)));
 needleIn=smooth(needleIn,input,.18,.32);needleOut=smooth(needleOut,output,.18,.32);
 const params=store.params,powered=!!params.amp_enabled;
 heat=smooth(heat,powered?1:0,1.05,1.7);
 ctx.setTransform(canvas.width/360,0,0,canvas.height/180,0,0);
 if(pic)ctx.drawImage(pic,0,0,360,180);
 else{const grad=ctx.createLinearGradient(0,0,0,180);grad.addColorStop(0,'#333c42');grad.addColorStop(.45,'#11181c');grad.addColorStop(1,'#30383e');ctx.fillStyle=grad;ctx.fillRect(0,0,360,180);ctx.fillStyle='#c6dce5';ctx.font='bold 9px system-ui';ctx.fillText(currentName(),13,24);}
 for(const [x,y,r,role] of layout.k||[]){
  const {key,spec,label}=param(role),desired=gestures.get(key)??params[key];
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
  ctx.fillStyle='#e5f5ff';ctx.fillRect(-marker*.39,-r*.82,marker*.78,r*.41);ctx.restore();
  if(!pic){ctx.fillStyle='#d4e0e5';ctx.textAlign='center';ctx.font='5px system-ui';ctx.fillText(label,x,150);ctx.textAlign='left';}
 }
 for(const [x,y,rx,ry,kind] of layout.lights||[]){
  ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
  let strength=kind==='heat'?heat:powered?1:0;
  const grad=ctx.createRadialGradient(0,0,0,0,0,1.25);
  grad.addColorStop(0,'rgba(0,0,0,'+(1-strength)*.91+')');grad.addColorStop(.78,'rgba(0,0,0,'+(1-strength)*.78+')');grad.addColorStop(1,'transparent');
  ctx.fillStyle=grad;ctx.fillRect(-1.25,-1.25,2.5,2.5);
  const halo=ctx.createRadialGradient(0,0,0,0,0,1.4);halo.addColorStop(0,kind==='heat'?'#ffaf4d':'#82eafa');halo.addColorStop(1,'transparent');
  ctx.globalCompositeOperation='screen';ctx.globalAlpha=strength*(kind==='heat'?.18:.1)+Math.min(.12,needleOut*.22)*strength;ctx.fillStyle=halo;ctx.fillRect(-1.4,-1.4,2.8,2.8);ctx.restore();
 }
 for(const [x,y,w,h,bus] of layout.meters||[])drawMeter(x,y,w,h,powered?(bus==='in'?needleIn:needleOut):0,type===28?'#7b4998':'#62aebe');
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
 if(!dialog.open&&!ids.includes(wanted)&&!ids.includes(store.params.amp_type)){
  wanted=await chooseReplacement();if(wanted===null)return;
 }
 if(dialog.open){if(ids.includes(wanted)&&type!==wanted)await model(wanted);return;}original={...store.params};touched=new Set();initialPreset=store.currentPreset;
 originalMic={...(api.audio.ampMic||micDefaults)};mic={...originalMic};updateMic();status('Perillas: arrastra en vertical · Shift ajuste fino · flechas un paso');readout('');
 q('.ae-preset').value=initialPreset?.name||'';dialog.showModal();selectTab('amp',false);q('.ae-workbench').scrollTop=0;
 const selected=ids.includes(wanted)?wanted:store.params.amp_type;
 await model(selected,selected!==store.params.amp_type);lastTime=performance.now();heat=0;cancelAnimationFrame(frame);frame=requestAnimationFrame(paint);
 const gen=++micGeneration;
 if(initialPreset)try{const data=await bridge.call('amp_preset_mic',{id:initialPreset.id,version:initialPreset.version});if(data&&gen===micGeneration&&dialog.open){mic=data;updateMic();}}catch(e){status(e.message);}
}
// A preset selected from the pedalboard must restore the live microphone even with the editor closed.
if(api.audio.setAmpMic){
 const loadLivePreset=async()=>{
  const preset=store.currentPreset;
  const key=JSON.stringify([preset?.id,preset?.version]);
  if(dialog.open||loadedMicPreset===key)return;
  loadedMicPreset=key;
  const generation=++micGeneration;
  const saved=preset?await bridge.call('amp_preset_mic',{id:preset.id,version:preset.version}):null;
  if(!dialog.open&&micGeneration===generation){mic={...micDefaults,...saved};updateMic();}
 };
 store.subscribe(()=>loadLivePreset().catch(e=>status(e.message)));
 loadLivePreset().catch(e=>status(e.message));
}
function close(){finder.close();if(finderDialog.open)finderDialog.close();++micGeneration;++imageGeneration;stopPlayback();cancelAnimationFrame(frame);dialog.close();}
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
q('.ae-power').onclick=protect(()=>{apply({amp_enabled:!store.params.amp_enabled},'Encendido del amplificador');refreshPower();schedulePreview();});
q('.ae-level').onchange=()=>{if(stream)stream.gain.setTargetAtTime(10**(Number(q('.ae-level').value)/20),audio.currentTime,.03);};
q('.ae-duration').onchange=()=>{if(playing)protect(play)();};
q('.ae-play').onclick=protect(()=>playing?stopPlayback():play());
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.dispatchEvent(new MouseEvent("click",{bubbles:true}));a.remove();setTimeout(()=>URL.revokeObjectURL(u),120000);}
q('.ae-export').onclick=protect(async()=>{if(exporting||rec)return;exporting=true;q('.ae-export').disabled=true;
 try{await ensureAudio();const settings={...mic},title=currentName();status('Renderizando un minuto con el ajuste actual…');const buf=await getBuffer(60);
 download(await printMic(buf,settings),title+'-'+settings.model+'.wav');status('Toma de un minuto preparada.');}
 finally{exporting=false;q('.ae-export').disabled=false;}
});
q('.ae-rec').onclick=protect(async()=>{if(exporting)return;
 if(!rec){if(!lastNative.running||performance.now()-nativeTick>800)throw Error('Inicia primero el audio en la pedalera para grabar su salida.');
 await ensureAudio();await bridge.call('record_start');rec=true;q('.ae-rec').textContent='Terminar y exportar';status('Grabando la salida de la pedalera…');return;}
 const file=await bridge.call('record_stop');rec=false;q('.ae-rec').textContent='Grabar salida en vivo';
 const buf=await audio.decodeAudioData(await (await fetch(file.url)).arrayBuffer());download(file.micApplied?wavBlob(buf):await printMic(buf,mic),currentName()+'-toma.wav');status('Toma preparada.');
});
// ---- Guitarra: tarjetas de instrumento y «Tu pastilla» ----
const inputInstrument=mountInputInstrument(q('.ae-instrument-anchor'),{
 edition,store,apply:(changes,label)=>{apply(changes,label);schedulePreview();}
});
const instrumentButton=q('.ae-instruments'),instrumentWord=edition==='bass'?'Bajos':'Guitarras';
instrumentButton.textContent=instrumentWord;
guitars.onclick=()=>inputInstrument.openGallery();
instrumentButton.onclick=()=>selectTab('guitar');
const advanced=q('.ae-input-instrument');
if(advanced?.querySelector('summary'))advanced.querySelector('summary').textContent='Calibración y opciones avanzadas';
advanced?.addEventListener('toggle',()=>{if(advanced.open&&dialog.open&&dialog.contains(advanced))selectTab('guitar',false);});
if(inputInstrument.pickup&&edition==='electric'){q('.ae-pickup-slot').append(inputInstrument.pickup,inputInstrument.pickupNote);}
const gtrCards=q('.ae-gtr-cards'),gtrTargets=inputInstrument.targets||[...document.querySelectorAll('.ii-gallery .ii-gallery-grid [data-id]')].map(b=>[Number(b.dataset.id),b.textContent.trim()]);
const plainVoice=v=>v>16?v-16:v;
const activeGuitar=()=>inputInstrument.activeTarget?inputInstrument.activeTarget():(v=>v?(plainVoice(v)===1?2:plainVoice(v)):0)(Number(store.params.instrument_voice));
function gtrCard(id,label,image){
 const b=document.createElement('button');b.type='button';b.dataset.target=String(id);
 const pic=document.createElement('span');pic.className='ae-gtr-pic';pic.setAttribute('aria-hidden','true');
 if(image){const im=new Image();im.alt='';im.loading='lazy';im.src=image;pic.append(im);}else pic.textContent='DI';
 const name=document.createElement('b');name.textContent=label;
 b.append(pic,name);gtrCards.append(b);return b;
}
const originalCard=gtrCard(0,inputInstrument.originalLabel||(edition==='bass'?'Usar mi bajo original':'Usar mi guitarra original'),null);
originalCard.onclick=protect(()=>{if(inputInstrument.useOriginal)inputInstrument.useOriginal();else advanced?.querySelector('.ii-bypass')?.click();refreshGuitar();});
for(const [id,label] of gtrTargets){
 const card=gtrCard(id,label,inputInstrument.imageUrl?.(id)||new URL('./assets/instruments/'+id+'.webp',import.meta.url).href);
 card.onclick=protect(()=>{if(inputInstrument.choose)inputInstrument.choose(id);else document.querySelector('.ii-gallery [data-id="'+id+'"]')?.click();refreshGuitar();});
}
function refreshGuitar(){const active=activeGuitar();for(const b of gtrCards.children)b.setAttribute('aria-pressed',String(Number(b.dataset.target)===active));refreshChain();}
store.subscribe(()=>{refreshGuitar();refreshRoom();});
dialog.addEventListener('benzai-instrument-selected',e=>{
 guitars.textContent=instrumentButton.textContent=instrumentWord+' · '+e.detail.label;
 refreshGuitar();if(dialog.open&&!e.detail.original)selectTab('guitar',false);
});

// ---- Sala: la reverb de la pedalera, con los mismos parámetros que la cadena principal ----
const roomPanel=q('.ae-room'),roomSpecs=catalog.specs;
const roomSliders=[['reverb_mix','Mezcla'],['reverb_decay','Decaimiento'],['reverb_predelay_ms','Predelay'],['reverb_damping','Amortiguación']].filter(([k])=>roomSpecs[k]);
const roomFmt=(key,v)=>{const s=roomSpecs[key];return s.unit?Math.round(v)+' '+s.unit:Math.round((v-s.min)/(s.max-s.min)*100)+' %';};
roomPanel.innerHTML=`<div class="ae-room-head"><button type="button" class="ae-room-power" role="switch" aria-checked="false"><i aria-hidden="true"></i><span>Sala</span></button><p>La sala es la reverb de la pedalera, la misma de la cadena principal. Se aplica después del micrófono.</p></div><div class="ae-room-types" role="radiogroup" aria-label="Tipo de sala"></div><div class="ae-room-sliders"></div>`;
const roomPower=roomPanel.querySelector('.ae-room-power'),roomTypes=roomPanel.querySelector('.ae-room-types'),roomGrid=roomPanel.querySelector('.ae-room-sliders');
const roomApply=(changes,label)=>protect(()=>{apply(changes,label);schedulePreview();refreshRoom();})();
if(roomSpecs.reverb_enabled)roomPower.onclick=()=>roomApply({reverb_enabled:!store.params.reverb_enabled},'Sala · encendido');else roomPower.hidden=true;
for(const [i,name] of (roomSpecs.reverb_type?.choices||[]).entries()){
 const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.dataset.value=String(i);b.textContent=name;
 b.onclick=()=>roomApply({reverb_enabled:true,reverb_type:i},'Sala · '+name);roomTypes.append(b);
}
for(const [key,label] of roomSliders){
 const s=roomSpecs[key],row=document.createElement('label');row.className='ae-room-row';
 row.innerHTML=`<span>${label}</span><input type="range" min="${s.min}" max="${s.max}" step="${s.step||.01}" data-room="${key}"><output></output>`;
 row.querySelector('input').oninput=e=>roomApply({reverb_enabled:true,[key]:Number(e.target.value)},'Sala · '+label);
 roomGrid.append(row);
}
function refreshRoom(){
 const p=store.params,on=Boolean(p.reverb_enabled);
 roomPower.setAttribute('aria-checked',String(on));roomPower.querySelector('span').textContent=on?'Sala encendida':'Sala apagada';
 for(const b of roomTypes.children)b.setAttribute('aria-checked',String(Number(b.dataset.value)===Number(p.reverb_type)));
 for(const input of roomGrid.querySelectorAll('input')){const key=input.dataset.room;if(document.activeElement!==input)input.value=p[key];input.nextElementSibling.textContent=roomFmt(key,p[key]);}
 roomPanel.classList.toggle('ae-room-off',!on);refreshChain();
}

// ---- Ampli: las perillas de la cara también como perillas grandes (44 px) con su valor ----
const knobList=document.createElement('section');knobList.className='ae-face-knobs';knobList.setAttribute('aria-label','Perillas de la cara del ampli');
q('.ae-amp-panel').prepend(knobList);
let faceRefresh=[];
function faceKnobs(){
 knobList.replaceChildren();faceRefresh=[];
 const h=document.createElement('h3');h.textContent='Perillas de la cara';const grid=document.createElement('div');grid.className='ae-fk-grid';knobList.append(h,grid);
 for(const [,, ,role] of layout.k||[]){
  let info;try{info=param(role);}catch{continue;}
  const {key,on,label,spec}=info,wrap=document.createElement('div');wrap.className='ae-sw-knob';
  const dial=document.createElement('button');dial.type='button';dial.className='ae-mini-knob';dial.setAttribute('role','slider');dial.setAttribute('aria-label',label);
  dial.setAttribute('aria-valuemin',spec.min);dial.setAttribute('aria-valuemax',spec.max);dial.title=label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas para un paso';
  const name=document.createElement('span');name.textContent=label;const out=document.createElement('output');
  const change=v=>protect(()=>{v=Number(Math.max(spec.min,Math.min(spec.max,spec.min+Math.round((v-spec.min)/spec.step)*spec.step)).toFixed(4));
   if(store.params[key]!==v){apply({...on&&{[on]:true},[key]:v},label);schedulePreview();}readout(label+' · '+fmt(v,spec));})();
  let pointer=null,previous=0,target=0;
  dial.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();dial.setPointerCapture(e.pointerId);pointer=e.pointerId;previous=e.clientY;target=Number(store.params[key]);dial.classList.add('ae-turning');};
  dial.onpointermove=e=>{if(pointer!==e.pointerId)return;target=Math.max(spec.min,Math.min(spec.max,target+(previous-e.clientY)*(spec.max-spec.min)/(e.shiftKey?1440:240)));previous=e.clientY;change(target);};
  dial.onpointerup=dial.onpointercancel=e=>{if(pointer===e.pointerId){pointer=null;dial.classList.remove('ae-turning');}};
  dial.onkeydown=e=>{const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
   if(e.key in steps){e.preventDefault();change(Number(store.params[key])+steps[e.key]*spec.step);}
   else if(e.key==='Home'||e.key==='End'){e.preventDefault();change(e.key==='Home'?spec.min:spec.max);}};
  dial.onfocus=()=>readout(label+' · '+fmt(Number(store.params[key]),spec));
  wrap.append(dial,name,out);grid.append(wrap);
  faceRefresh.push(()=>{const v=Number(store.params[key]);dial.style.setProperty('--turn',((v-spec.min)/(spec.max-spec.min)*270-135)+'deg');dial.setAttribute('aria-valuenow',String(v));out.textContent=fmt(v,spec);});
 }
 for(const r of faceRefresh)r();
}
store.subscribe(()=>{for(const r of faceRefresh)r();});

// ---- Cadena de señal: Guitarra › Ampli › Gabinete y micrófono › Sala ----
const chainTabs=[...dialog.querySelectorAll('.ae-chain [role=tab]')];
function selectTab(name,scroll=true){
 for(const t of chainTabs){const on=t.dataset.panel===name;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;q('#ae-panel-'+t.dataset.panel).hidden=!on;}
 if(name==='mic')requestAnimationFrame(drawSpeaker);
 if(!scroll)return;
 // Desplaza lo justo para ver el panel entero (o su comienzo si es más alto que la vista);
 // la cadena de señal queda fija arriba.
 const bench=q('.ae-workbench'),panel=q('#ae-panel-'+name),chainH=q('.ae-chain').offsetHeight+14;
 const top=panel.offsetTop,bottom=top+panel.offsetHeight,view=bench.clientHeight;
 let target=bench.scrollTop;
 if(bottom>target+view)target=Math.min(bottom-view+16,top-chainH);
 if(top-chainH<target)target=top-chainH;
 bench.scrollTo({top:Math.max(0,target),behavior:'smooth'});
}
for(const t of chainTabs){
 t.onclick=()=>selectTab(t.dataset.panel);
 t.onkeydown=e=>{const i=chainTabs.indexOf(t),next={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:chainTabs.length-1}[e.key];
  if(next===undefined)return;e.preventDefault();const tab=chainTabs[(next+chainTabs.length)%chainTabs.length];tab.focus();selectTab(tab.dataset.panel);};
}
function cabText(){const p=store.params;
 if(p.reference_cab_enabled)return 'Gabinete: el nominal de este ampli (se cambia en la pedalera).';
 if(!p.cab_enabled)return 'Sin gabinete simulado: el micrófono capta el parlante del ampli (se cambia en la pedalera).';
 return 'Gabinete de la pedalera: '+(['1×12 abierto','2×12','4×12 cerrado'][p.cab_type]||'simulado')+'.';}
function refreshChain(){
 const tab=name=>q('#ae-tab-'+name+' small'),p=store.params;
 tab('guitar').textContent=q('.ae-gtr-cards [aria-pressed=true] b')?.textContent||'Entrada directa';
 tab('amp').textContent=(currentName()||'').replace(/^Benzai /i,'')+(p.amp_enabled?'':' · apagado');
 tab('mic').textContent=mic.model==='direct'?'Directo':micName(mic.model)+' · '+mic.distance+' cm';
 const types=catalog.specs.reverb_type?.choices||[];
 tab('room').textContent=p.reverb_enabled?(types[p.reverb_type]||'Reverb')+' · '+roomFmt('reverb_mix',p.reverb_mix):'Apagada';
 q('.ae-cab-info').textContent=cabText();
}

// ---- Buscar sonido por audio: diálogo amplio propio ----

const finderDialog=q('.ae-finder-dlg');
const finder=mountToneFinder(q('.ae-finder-anchor'),{edition,ids,names:Object.fromEntries(ids.map((id,i)=>[id,names[i]])),stopDemo:stopPlayback,playDemo:play,
 // Instantánea completa para que PROBAR sea reversible (parámetros + micrófono virtual del editor).
 getParams:()=>({...store.params,__mic:{...mic}}),
 restore:async values=>{
  const {__mic,...rest}=values;
  const params=Object.fromEntries(Object.entries(rest).filter(([key])=>catalog.specs[key]));
  apply(params,'Buscar sonido · volver al sonido original');
  if(__mic){mic={...__mic};updateMic();}
  await model(params.amp_type,false);
 },
 apply:async(id,recipe,name,{probe=false}={})=>{
 const params=Object.fromEntries(Object.entries(recipe).filter(([key])=>catalog.specs[key]));
 // Reset optional amp circuit switches to the same defaults used for the reference render.
 for(const key of Object.keys(catalog.specs)){
  if(/^(orange_|amp_eq3_|svt_|b15_|marshall_|vox_|aguilar_|roland_|fishman_|twin_|bassman_)/.test(key))params[key]=catalog.specs[key].default;
 }
 apply(params,(probe?'Probar sonido · ':'Buscar sonido · ')+name);
 mic={...micDefaults};updateMic();await model(id,false);if(!probe)q('.ae-preset').value=(name+' · '+currentName()).slice(0,78);
}});
const finderBox=finderDialog.querySelector('.tone-find');if(finderBox)finderBox.open=true;
function openFinder(){if(!finderDialog.open)finderDialog.showModal();}
q('.ae-finder-open').onclick=openFinder;q('.ae-finder-close').onclick=()=>finderDialog.close();
finderDialog.addEventListener('click',e=>{if(e.target===finderDialog)finderDialog.close();});

opener.onclick=protect(async()=>{await open();});
window.addEventListener('resize',()=>{if(dialog.open){dimension();fitCards();showCard(type);drawSpeaker();}});
window.addEventListener('benzai-open-amplifier',e=>protect(()=>open(e.detail.id))());
document.addEventListener('click',e=>{
 const face=e.target.closest('#r04-amp-face');
 if(face){e.preventDefault();protect(()=>open(face.dataset.ampId===undefined?undefined:Number(face.dataset.ampId)))();}
});
function deepLink(){if(location.hash==='#instrumento'){inputInstrument.openGallery();return;}if(location.hash==='#microfonos'){protect(async()=>{
 await open();
 if(mic.model==='direct'){mic.model='shure-sm57';updateMic();}
 selectTab('mic');
 })();return;}if(location.hash==='#buscar-sonido'){protect(async()=>{await open();openFinder();})();return;}const m=location.hash.match(/^#amplificador(?:-(\d+))?$/);if(m)protect(()=>open(m[1]?Number(m[1]):undefined))();}
selectTab("amp",false);refreshGuitar();refreshRoom();drawSpeaker();
window.addEventListener('hashchange',deepLink);deepLink();
