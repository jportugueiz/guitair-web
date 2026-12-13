import {centers,calibrate} from './instrument-fit.js?v=pickup-41';
const targets={
 electric:[[33,'Benzai Vesper'],[34,'Benzai Ion'],[2,'6120 · 1959'],[3,'Stratocaster SSS'],[4,'Les Paul Standard · 1959'],[5,'Telecaster · primeros años 50'],[6,'ES-335']],
 acoustic:[[35,'Benzai Ámbar'],[36,'Benzai Nácar'],[7,'D-28'],[8,'J-45'],[9,'SJ-200'],[10,'D-18'],[11,'814ce']],
 bass:[[37,'Benzai Umbral'],[38,'Benzai Vector V'],[12,'Precision Bass'],[13,'Jazz Bass'],[14,'StingRay · 4 cuerdas'],[15,'4001'],[16,'500/1']]
};
// Shared source residuals fitted to DI notes. Keep the two target profiles distinct.
const previousTeleLP=[0,0,0,0,0,0,0,-6];
const pickupResiduals={2:[-.1,-.8,-1.2,1.5,1.5,-.4,-1.5,-.4],3:[.5,1.5,1.5,1.5,1.5,-1.5,-1.5,.6]};
const offsetBands=(base,delta)=>base.map((g,i)=>Math.round(10*(g+delta[i]))/10);
const teleBridgeToLesPaul=offsetBands(previousTeleLP,pickupResiduals[3]);
// Voices 17–32 are the physical-circuit versions of 1–16 (pickup R, L and pots, from the
// ProBucker 3 reference source) with the eight peaks as residual. Calibrations stay on 1–16.
const physical={2:18,3:19,5:21};
// Residual de las ocho bandas para las voces físicas cuyo perfil de diseño (voicings) no es el residual.
// 18 · Gretsch 6120 de 1959: la curva medida de la Filter'Tron (4,4 kHz, Q 0,94, carga 200 kΩ y 470 pF)
// ya está en el circuito; las ocho bandas de la voz 2 quedan para la voz simple y las tomas guardadas.
const physicalResidual={18:[0,0,0,0,0,0,0,0]};
const plain=voice=>voice>16&&voice<=32?voice-16:voice;
// Karoryfer Fashionbass (Killer KB-Simmony, pastilla de mástil, CC0) → Project16 4001 «Fingered1» = pastilla de puente
// (CC BY-NC-SA, solo para medir). 9 alturas comunes, 60 Hz–2,6 kHz; encima las muestras son suelo de ruido.
// Validación cruzada por alturas 4,8/3,7 → 3,4/2,9 dB; tomas no usadas (otras dinámicas): 4,2 → 2,6 dB. Antes [8,7.7,6.5,-5.9,-1.1,-.2,0,0].
const fashionTo4001=[5.5,5.5,5.6,-.8,-4.9,-8,-1.2,-.2];
// Starting voicings, expressed in dB at the eight instrument-filter centres.
// These are design choices; the separately labelled source-pair measurements remain available.
const instrumentReference={
 34:'Graves tensos, ataque articulado y separación en acordes abiertos.',
 33:'Medios con cuerpo y ataque redondo. Doble bobina de salida moderada.',
 15:"4001 · perfil medido con DI reales: 4003 (misma familia de pastillas que el 4001 de los 70) frente a Precision, Jazz y Thunderbird de la misma sesión y el mismo intérprete (reamping.it). Error espectral en bloques reservados: 1,7 → 1,1 dB (diseño anterior → medido). Notas sueltas de un 4001 de Project16, independientes, también mejoran (9,4 → 8,7 dB), pero ese ejemplar suena mucho más oscuro: las cuerdas y la pastilla elegida pesan más que el modelo.",
 13:"Pastilla de puente Jazz Pure Vintage 62 · circuito nominal, 7,5 kΩ y 3,35 H.",
 14:"StingRay de 2 bandas · humbucker en paralelo (1,9 kΩ, ~0,76 H) cargado por el previo original de 1976, con graves y agudos en posición plana (perillas a mediodía; ±0,3 dB). Salida activa: el cable no recorta los agudos. Circuito calculado, sin DI.",
 12:"Pastilla Precision Pure Vintage 63 · circuito nominal, 12 kΩ y 7 H.",
 10:"D-18 · base tonal compartida con la D-28. La comparación entre dos D-18 de 1936 y una D-28 de 1935 favoreció retirar la ecualización diferencial.",
 11:"814ce V-Class · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 9:"SJ-200 Deluxe · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 8:"J-45 Vintage · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 7:"D-28 · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 2:'Puente · Filter’Tron con su curva medida: resonancia de 4,4 kHz y Q de 0,94 con la carga del 6120 (volúmenes de 500 kΩ, tono en posición neutra). Medidas publicadas de una Filter’Tron de puente (4,46 kHz, −1,7 dB) y de una TV Jones Classic (4,36 kHz, +0,7 dB); entre ambas, ±0,4 dB de media. El perfil anterior de ocho bandas se desviaba de esa curva 1,6 dB de media y 5,2 dB como máximo. Sin DI del original: verificado contra la pastilla medida, no contra una grabación.',
 3:'Mástil · bobina ’57/’62 medida: +5,0 dB en 4,25 kHz con 200 kΩ y 470 pF. Modelo: 5,6 kΩ, 1,98 H, 120 pF propios y pérdidas por corrientes de Foucault. Se aplica con la carga de la Strat (volumen y tono de 250 kΩ, 1 MΩ y 470 pF) desde ProBucker 3: pico de +2,6 dB en 3,9 kHz. Contraste independiente con una SSL-1 medida y con el circuito Strat de Meiser (GITEC): 1,0 dB de media (el RLC sin pérdidas anterior, 1,9 dB). Con DI reales de IDMT (tres fuentes → Strat de mástil, notas reservadas): 2,9, 2,9 y 1,9 dB, igual que antes. Solo mástil: el puente sin tono resuena más (+5 dB en 4,25 kHz).',
 4:"Les Paul de puente · PAF de 1959. El selector adapta el perfil a la cápsula de entrada. Con single coil tipo Strat, la desviación armónica medida en notas reservadas de IDMT bajó de 3,10 a 2,78 dB.",
 5:'Telecaster de puente · 6,6 kΩ y 3,8 H con potenciómetros de 250 kΩ. Para humbuckers y single coil tipo Strat, el circuito incluye un ajuste medido de hasta 1,5 dB por banda. Con 45 notas de Les Paul de puente, la desviación de los armónicos bajó de 4,0 a 3,1 dB. Si tu entrada es una Telecaster de puente, se conserva su señal.',
 6:"ES-335 · puente de 8,17 kΩ. Se conservan el perfil de la caja y el carácter de la cápsula. La compensación de entrada para single coil y Telecaster se contrastó con una Les Paul con PAF como referencia indirecta. Falta una toma directa comparable de ES-335.",
};
const voicings={
 34:[-2.2, -1.9, -1.3, -0.6, 0.8, 0.8, 0.4, -0.8],
 33:[-1.5, -0.7, 1.3, 1, 0.3, -0.4, -0.6, -1],
 2:[0,0,0,-.1,.3,-3.6,3.2,6.9],3:[0,0,0,0,0,0,0,0],
 // 4 · PAF de puente de 1959 frente al ProBucker 3 con la carga de referencia (200 kΩ y 470 pF): curvas cargadas de réplicas
 // medidas (57 Classic, Antiquity y Pearly Gates de puente; GuitarNutz2) sobre el pico del PB3 en 2,6 kHz. Parámetros elegidos
 // dentro de lo medido con notas de entrenamiento de tres pares DI (inst04): L 4,8 H, Q 1,2, PB3 +1,8 dB. Error frente a la curva ≤ 0,15 dB.
 4:[0,0,0,0,0,.2,.9,.3],5:[0,0,0,0,0,0,0,0],
 6:[0.0,-0.0,0.0,-0.1,0.1,-1.9,3.6,3.8],
 7:[-3.1,0.1,1.5,-0.5,0.7,0.0,0.5,0.5],8:[1.6,-0.8,0.0,0.2,-0.2,0.5,-0.8,-0.4],
 9:[4.7,1.9,-1.5,1.3,-5.0,-0.3,0.0,-0.5],10:[-3.1,0.1,1.5,-0.5,0.7,0.0,0.5,0.5],
 11:[-3.2,-1.2,-0.0,-1.0,4.5,-0.2,0.3,0.4],
 12:[0.0,0.0,0.0,0.0,0.1,0.4,-3.3,-4.0],13:[-0.0,-0.0,-0.0,-0.0,-0.1,-0.4,3.3,4.0],
 14:[0,-.1,-.2,-.1,.1,-1.5,.1,9],15:[1.1,1,.9,1.1,.3,1.7,-.5,-4],
 16:[1.7,2.6,1.3,-.6,-1.4,-2.5,-3.2,-2]
};
export function mountInputInstrument(anchor,{edition,store,apply}){
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./instrument-input.css?v=203v',import.meta.url);document.head.append(css);
 const box=document.createElement('details');box.className='ae-input-instrument';
 const originalLabel=edition==='bass'?'Usar mi bajo original':'Usar mi guitarra original';
 const sources=edition==='acoustic'?'tu captador':'tu instrumento en DI';
 box.innerHTML='<summary>Instrumento de entrada</summary><div class="ae-mic-body">'+
  '<label class="ii-pickup">Tu pastilla <select class="ii-src"><option value="0">Humbucker de puente</option><option value="1">Humbucker de mástil</option><option value="2">Single coil (tipo Strat)</option><option value="3">Telecaster de puente</option><option value="4">P-90</option><option value="5">Activa (EMG y similares)</option></select></label><small class="ii-src-note"></small>'+
  '<label>Instrumento objetivo <select></select></label><button type="button" class="ii-portrait" aria-haspopup="dialog"><img alt="" decoding="async"><span>Ampliar imagen ↗</span></button><p class="ii-description"></p>'+
  '<button type="button" class="ii-tele-lp" hidden>Uso una Telecaster de puente → Les Paul de puente</button><small class="ii-tele-note" hidden>Selecciona la pastilla de puente de Telecaster y aplica el perfil Les Paul. En 45 notas reservadas de FlameStudios, la desviación armónica bajó de 3,98 a 2,36 dB.</small>'+
  '<button class="ii-nominal" hidden>Activar ProBucker 3 → TV Classic</button>'+
  '<button type="button" class="ii-rick" hidden>Activar Fashionbass → 4001 de 1974</button><small class="ii-rick-note" hidden>Para un bajo como el Fashionbass de Karoryfer (Killer KB, pastilla de mástil). Objetivo: 4001 de Project16, pastilla de puente, tocado con dedos. Medido en 9 notas; en tomas no usadas en el ajuste, el error espectral hasta 2,6 kHz baja de 6,9 dB (directo) a 2,6 dB.</small>'+
  '<label>Tu toma de entrada <input class="ii-source" type="file" accept="audio/*"></label>'+
  '<label>Toma de referencia <input class="ii-target" type="file" accept="audio/*"></label>'+
  '<button class="ii-fit">Calibrar y comprobar</button><button class="ii-apply" disabled>Activar emulación calibrada</button>'+
  '<button class="ii-bypass">'+originalLabel+'</button><span class="ii-status" role="status"></span></div>';
 anchor.before(box);
 const q=s=>box.querySelector(s),select=q('select:not(.ii-src)'),status=s=>q('.ii-status').textContent=s;
 // Pastilla de la guitarra del usuario: convierte su circuito al de la referencia o del instrumento objetivo.
 const sourceNotes=['Referencia de las emulaciones (ProBucker 3, datos del fabricante).','Humbucker de mástil tipo PAF · calculado con datos publicados (Antiquity: 7,8 kΩ, 4,22 H).','Single coil tipo Strat · bobina ’57/’62 medida (5,6 kΩ, 1,98 H, 120 pF y pérdidas; +5,0 dB en 4,25 kHz con 200 kΩ y 470 pF), con potes de 250 kΩ.','Telecaster de puente · calculado con datos publicados (Pure Vintage 52: 6,6 kΩ, 3,8 H).','P-90 · calculado con datos publicados (Antiquity: 8,6 kΩ, 7,41 H).','Activa · salida con preamplificador, sin resonancia de pastilla.'];
 const srcSelect=q('.ii-src');q('.ii-pickup').hidden=q('.ii-src-note').hidden=edition!=='electric';
 const showSource=()=>{const v=Number(store.params.instrument_source||0);srcSelect.value=String(v);q('.ii-src-note').textContent=sourceNotes[v]+' Se aplica a las emulaciones de guitarra; la 6120, la Strat y la Telecaster tienen además el circuito medido del instrumento objetivo.';};
 // Solo alternar perfiles de fábrica. Las calibraciones personales conservan sus bandas.
 // Voice 21 uses a measured residual only for the three tested source circuits.
 const teleResidual=[-.6,-1.5,-1.5,-1.5,.4,1.5,1.5,-.3];
 function factoryTele(gains,source=store.params.instrument_source){
  if(![voicings[5],teleResidual].some(v=>v.every((g,i)=>Math.abs(g-gains[i])<.01)))return gains;
  return [0,1,2].includes(Number(source??0))?teleResidual:voicings[5];
 }
 const powerBridge=v=>offsetBands(voicings[v],[0,-1,-2,-1,3,2,-1,-1]);
 const matchesPower=(v,gains)=>[4,6].includes(v)&&powerBridge(v).every((g,i)=>Math.abs(g-gains[i])<.01);
 function factoryPAF(voice,gains,source=store.params.instrument_source){
  if(voice!==4&&voice!==6)return null;
  const base=voicings[voice];
  const single=offsetBands(base,pickupResiduals[2]);
  const bridge=voice===4?teleBridgeToLesPaul:offsetBands(base,pickupResiduals[3]);
  if(matchesPower(voice,gains)&&Number(source??0)===0)return gains;
  const profiles=[base,single,bridge,powerBridge(voice)];
  if(voice===4)profiles.push(previousTeleLP);
  if(!profiles.some(v=>v.every((g,i)=>Math.abs(g-gains[i])<.01)))return null;
  return Number(source)===3?bridge:Number(source)===2?single:base;
 }
 srcSelect.onchange=()=>{
  const source=Number(srcSelect.value),changes={instrument_source:source};
  const voice=Number(store.params.instrument_voice);
  const current=centers.map(f=>store.params['instrument_'+f+'_db']);
  const gains=voice===21?factoryTele(current,source):factoryPAF(voice,current,source);
  if(gains)centers.forEach((f,i)=>changes['instrument_'+f+'_db']=gains[i]);
  try{apply(changes,'Pastilla de entrada · '+srcSelect.selectedOptions[0].text);show();}catch(err){status(err.message);showSource();}
 };
 showSource();
 for(const [id,label] of targets[edition])select.add(new Option(label,id));
 const portrait=q('.ii-portrait'),thumb=portrait.querySelector('img');
 const gallery=document.createElement('dialog');
 gallery.className='ii-gallery';gallery.setAttribute('aria-labelledby','ii-gallery-name');
 gallery.innerHTML='<header><h2 id="ii-gallery-name"></h2><button type="button">Cerrar</button></header><div class="ii-gallery-grid"></div>';
 gallery.querySelector('h2').textContent=edition==='bass'?'Elige tu bajo':'Elige tu guitarra';
 const direct=document.createElement('button');direct.type='button';direct.textContent=originalLabel;
 const signal=document.createElement('p');signal.setAttribute('role','status');
 const setup=document.createElement('button');setup.type='button';setup.textContent='Configurar emulación';
 let previousProfile=null;
 const remembered=new Map();
 function isDesignVoice(voice){
  const id=plain(voice);
  if(physical[id]&&voice!==physical[id])return false;
  return (voice===21?factoryTele(voicings[5]):physicalResidual[voice]||factoryPAF(voice,voicings[id])||voicings[id])?.every((g,i)=>Math.abs(store.params['instrument_'+centers[i]+'_db']-g)<.01);
 }
 function rememberActive(){
  const voice=Number(store.params.instrument_voice);
  if(voice)remembered.set(plain(voice)===1?2:plain(voice),{voice,gains:centers.map(f=>store.params['instrument_'+f+'_db'])});
 }
 const resume=document.createElement('button');resume.type='button';resume.hidden=true;
 resume.onclick=()=>{if(previousProfile&&commit(previousProfile.voice,previousProfile.gains,'Emulación activada'))gallery.close();};
 gallery.append(signal,direct,resume,setup);
 const powerButton=document.createElement('button');
 powerButton.type='button';
 if(edition==='electric')gallery.append(powerButton);
 const usingPower=v=>matchesPower(v,centers.map(f=>store.params['instrument_'+f+'_db']));
 powerButton.onclick=()=>{
  const v=Number(store.params.instrument_voice);
  if(![4,6].includes(v)||edition!=='electric')return;
  const reset=usingPower(v);
  if(commit(v,reset?voicings[v]:powerBridge(v),reset?'Perfil general · humbucker de puente':'Power Strat · humbucker de puente → PAF',{instrument_source:0})){
   rememberActive();showSource();gallery.close();
  }
 };
 const settings=document.createElement('dialog');settings.className='ii-gallery';
 const done=document.createElement('button');done.type='button';done.textContent='Cerrar';settings.append(done);document.body.append(settings);
 done.onclick=()=>settings.close();
 settings.onclose=()=>anchor.before(box);
 setup.onclick=()=>{
  gallery.close();
  if(!anchor.closest('dialog')?.open){settings.append(box);settings.showModal();}
  box.open=true;box.scrollIntoView({block:'center'});
 };
 function useOriginal(){
  rememberActive();
  const voice=Number(store.params.instrument_voice);
  if(voice)previousProfile={voice,gains:centers.map(f=>store.params['instrument_'+f+'_db'])};
  return commit(0,previousProfile?.gains,'Entrada directa');
 }
 direct.onclick=()=>{if(useOriginal())gallery.close();};
 gallery.querySelector('header button').onclick=()=>gallery.close();
 document.body.append(gallery);
 const choose=document.createElement('button');choose.type='button';select.hidden=true;select.after(choose);
 choose.onclick=openGallery;
 for(const [id,label] of targets[edition]){
  const card=document.createElement('button');card.type='button';card.dataset.id=id;
  const image=new Image();image.src=new URL('./assets/instruments/'+id+(id>=33?'.png':'.webp'),import.meta.url);image.alt='';
  const caption=document.createElement('span');caption.textContent=label;
  if(id>=33)card.dataset.character=id%2?'Vintage':'Tech';
  card.append(image,caption);gallery.querySelector('.ii-gallery-grid').append(card);
  card.onclick=()=>{
   rememberActive();
   const teleSource=id===4&&Number(store.params.instrument_source)===3;
   const profile=remembered.get(id)||{voice:physical[id]||id,gains:teleSource?teleBridgeToLesPaul:physicalResidual[physical[id]]||voicings[id]};
   if(!commit(profile.voice,profile.gains,'Perfil de entrada · '+label))return;
   if(Number(select.value)!==id){select.value=String(id);q('.ii-target').value='';show();}
   choose.textContent=label;gallery.close();
   anchor.dispatchEvent(new CustomEvent('benzai-instrument-selected',{bubbles:true,detail:{label}}));
  };
 }
 function openGallery(){
  syncActiveTarget();
  const voice=Number(store.params.instrument_voice);
  direct.setAttribute('aria-pressed',String(!voice));
  for(const card of gallery.querySelectorAll('[data-id]'))card.setAttribute('aria-pressed',String(!!voice&&card.dataset.id===select.value));
  const active=plain(voice)===1?'ProBucker 3 → TV Classic':targets[edition].find(([id])=>id===plain(voice))?.[1];
  resume.hidden=voice!==0||!previousProfile;
  if(previousProfile)resume.textContent='Reactivar '+(plain(previousProfile.voice)===1?'ProBucker 3 → TV Classic':targets[edition].find(([id])=>id===plain(previousProfile.voice))?.[1]||'emulación');
  const isVoicing=isDesignVoice(voice);
  signal.textContent=voice===0?'Señal original · emulación desactivada':(isVoicing&&instrumentReference[plain(voice)]?'Perfil de referencia · ':isVoicing?'Perfil tonal de diseño · ':'Emulación activa · ')+(active||voice);
  powerButton.hidden=![4,6].includes(voice);
  if(!powerButton.hidden){
   const enabled=usingPower(voice);
   powerButton.textContent=enabled?'Volver al perfil general de puente':'Entrada específica · Power Strat · humbucker de puente'+(voice===6?' (referencia PAF indirecta)':'');
   if(enabled)signal.textContent='Activo · Power Strat → '+active;
  }
  if(!gallery.open)gallery.showModal();
  gallery.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
 }
 const photo=document.createElement('dialog');photo.className='ii-photo';photo.setAttribute('aria-labelledby','ii-photo-name');
 photo.innerHTML='<header><h2 id="ii-photo-name"></h2><button type="button" autofocus>Cerrar</button></header><img alt="">';
 document.body.append(photo);
 const name=photo.querySelector('h2'),large=photo.querySelector('img');
 portrait.onclick=()=>{
  name.textContent=select.selectedOptions[0].textContent;large.src=thumb.src;large.alt=name.textContent+' · vista completa';
  photo.showModal();
 };
 photo.querySelector('button').onclick=()=>photo.close();
 photo.addEventListener('close',()=>portrait.focus({preventScroll:true}));
 photo.addEventListener('click',event=>{
  if(event.target!==photo)return;
  const bounds=photo.getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)photo.close();
 });
 thumb.onload=()=>{portrait.hidden=false;};
 thumb.onerror=()=>{portrait.hidden=true;};
 let result=null,request=0;
 function clearResult(){request++;result=null;q('.ii-apply').disabled=true;}
 function show(){
  clearResult();
  for(const c of box.querySelectorAll('label:has(input[type=file]),.ii-fit,.ii-apply'))c.hidden=Number(select.value)>=33;
  const target=select.selectedOptions[0];choose.textContent=target.textContent;
  const next=new URL('./assets/instruments/'+target.value+(Number(target.value)>=33?'.png':'.webp'),import.meta.url).href;
  if(thumb.src!==next){portrait.hidden=true;thumb.src=next;}
  portrait.setAttribute('aria-label','Ampliar imagen de '+target.textContent);
  q('.ii-tele-lp').hidden=q('.ii-tele-note').hidden=Number(select.value)!==4;
  q('.ii-nominal').hidden=Number(select.value)!==2;
  q('.ii-rick').hidden=q('.ii-rick-note').hidden=Number(select.value)!==15;
  q('.ii-description').textContent=Number(select.value)>=33?instrumentReference[select.value]:(instrumentReference[select.value]?instrumentReference[select.value]+' ':'')+'Carga la misma frase seca en '+sources+' y '+(edition==='acoustic'?'en la guitarra objetivo con micrófono.':'en la DI del instrumento objetivo.')+' El ajuste se calcula con la primera mitad y se comprueba con la segunda.';
  showSource();
  const active=Number(store.params.instrument_voice);
  const current=targets[edition].find(([id])=>id===plain(active));
  const telePair=active===4&&centers.every((frequency,i)=>Math.abs(store.params['instrument_'+frequency+'_db']-teleBridgeToLesPaul[i])<.01);
  if(edition==='electric'&&usingPower(active)){status('Activo · Power Strat → '+current[1]);return;}
  const measuredPair=active===15&&centers.every((frequency,i)=>Math.abs(store.params['instrument_'+frequency+'_db']-fashionTo4001[i])<.01);
  status(plain(active)===1?'Activo · transferencia eléctrica experimental de pastilla de puente.':telePair?'Activo · Les Paul desde Telecaster de puente · perfil medido con DI reales (FlameStudios)'+(Number(store.params.instrument_source)===3?'.':'. Solo es válido con el selector en «Telecaster de puente».'):measuredPair?'Activo · Fashionbass hacia 4001 de 1974, ajuste espectral experimental.':current?(isDesignVoice(active)?'Perfil tonal de diseño · ':'Calibración de usuario · ')+current[1]: 'Entrada directa · referencia de fábrica sin validar.');
 }
 select.onchange=()=>gallery.querySelector('[data-id="'+Number(select.value)+'"]')?.click();
 for(const input of box.querySelectorAll('input'))input.onchange=()=>{clearResult();status('Archivos cambiados. Calibra para comprobarlos.');};
 function commit(voice,gains,label,extra){
  if(voice===21&&gains)gains=factoryTele(gains,extra?.instrument_source);
  if(gains)gains=factoryPAF(voice,gains,extra?.instrument_source)||gains;
  const changes={...extra,instrument_voice:voice};
  centers.forEach((f,i)=>changes['instrument_'+f+'_db']=gains?.[i]||0);
  if(voice&&store.params.bypass)changes.bypass=false;
  try{apply(changes,label);status(label);return true;}catch(err){status(err.message);signal.textContent=err.message;return false;}
 }
 q('.ii-bypass').onclick=useOriginal;
 q('.ii-nominal').onclick=()=>commit(1,null,'ProBucker 3 → TV Classic · transferencia eléctrica con las pérdidas medidas de una Filter’Tron');
 q('.ii-tele-lp').onclick=()=>{if(commit(4,teleBridgeToLesPaul,'Activo · Les Paul desde Telecaster de puente · perfil medido con DI reales (FlameStudios).',{instrument_source:3}))showSource();};
 q('.ii-rick').onclick=()=>commit(15,fashionTo4001,'Activo · Fashionbass hacia 4001 de 1974, ajuste espectral experimental.');
 async function read(file){
  if(!file||file.size>60*1024*1024)throw Error('Selecciona dos archivos de audio de hasta 60 MB.');
  const ctx=new OfflineAudioContext(1,1,48000),audio=await ctx.decodeAudioData(await file.arrayBuffer());
  const n=Math.min(audio.length,48000*20),mono=new Float32Array(n);
  for(let ch=0;ch<audio.numberOfChannels;ch++){const data=audio.getChannelData(ch);for(let i=0;i<n;i++)mono[i]+=data[i]/audio.numberOfChannels;}
  return mono;
 }
 q('.ii-fit').onclick=async()=>{
  clearResult();const token=request;
  try{
   status('Analizando archivos en este equipo…');
   const [source,target]=await Promise.all([read(q('.ii-source').files[0]),read(q('.ii-target').files[0])]);
   if(token!==request)return;
   const pickup=edition==='electric'?Number(store.params.instrument_source||0):0;
   const fit=await calibrate(source,target,edition==='acoustic',pickup);
   if(token!==request)return;
   if(edition==='electric'&&pickup!==Number(store.params.instrument_source||0)){clearResult();status('Cambió la pastilla. Vuelve a calibrar.');return;}
   fit.pickup=pickup;
   const improved=fit.after+.1<fit.before;
   result=improved?fit:null;q('.ii-apply').disabled=!improved;
   status('Desviación espectral en la mitad reservada: '+fit.before.toFixed(2)+' → '+fit.after.toFixed(2)+' dB. '+(improved?'Calibración lista.':'Sin mejora suficiente para aplicar.'));
  }catch(err){if(token===request)status(err.message);}
 };
 q('.ii-apply').onclick=()=>{
  if(edition==='electric'&&result&&result.pickup!==Number(store.params.instrument_source||0)){
   clearResult();showSource();status('Cambió la pastilla. Vuelve a calibrar.');return;
  }
  if(result)commit(Number(select.value),result.gains,'Activo · calibración personal de '+select.selectedOptions[0].textContent);};
 let lastVoice;
 function syncActiveTarget(){
  const voice=Number(store.params.instrument_voice);
  if(voice===lastVoice)return;
  lastVoice=voice;
  const target=plain(voice)===1?2:plain(voice);
  if(targets[edition].some(([id])=>id===target)&&Number(select.value)!==target){
   select.value=String(target);
   q('.ii-target').value='';
  }
  show();
 }
 box.addEventListener('toggle',()=>{if(box.open)syncActiveTarget();});
 syncActiveTarget();
 function activeLabel(){
  const voice=Number(store.params.instrument_voice);
  const id=voice===1?2:voice>16&&voice<=32?voice-16:voice;
  return targets[edition].find(([key])=>key===id)?.[1]||'Original';
 }
 // Audition the exact factory controls without writing to the user's rig.
 function comparisonVoice(id){
  if(!id)return {instrument_voice:0};
  if(!targets[edition].some(([n])=>n===id))throw Error('Guitarra no disponible.');
  const voice=physical[id]||id;
  const gains=voice===21?factoryTele(voicings[id],0):physicalResidual[voice]||voicings[id];
  const values={instrument_voice:voice,instrument_source:0};
  centers.forEach((hz,i)=>values['instrument_'+hz+'_db']=gains[i]);
  return values;
 }
 return {comparisonVoice,choices:targets[edition],openGallery,activeLabel,openPanel:()=>{syncActiveTarget();box.open=true;box.scrollIntoView({block:'center'});}};
}
