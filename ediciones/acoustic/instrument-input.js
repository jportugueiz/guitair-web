import {centers,calibrate} from './instrument-fit.js?v=acoustic-56';
// Captador magnético → micrófono medido en GuitarSet (CC BY 4.0): 1986 notas aisladas, 6 intérpretes, misma guitarra
// acústica con captador hexafónico Ubertar y Neumann U87 simultáneos. Sesgo en notas reservadas 4,59 → 2,07 dB
// (oráculo 2,03); intérpretes no vistos 4,87 → 1,80 dB. Se suma al perfil del modelo elegido (opcional).
const magneticToMicGuitarSet=[0.2,1.0,2.7,-2.4,-0.3,3.7,6.1,7.1];
const targets={
 electric:[[33,'GuitAIr Vesper'],[34,'GuitAIr Ion'],[2,'6120 · 1959'],[3,'Stratocaster SSS'],[4,'Les Paul Standard · 1959'],[5,'Telecaster · primeros años 50'],[6,'ES-335']],
 acoustic:[[39,'GuitAIr Lumbre'],[40,'Concierto · 1937'],[41,'Negra · 1975'],[35,'GuitAIr Ámbar'],[36,'GuitAIr Nácar'],[7,'D-28'],[8,'J-45'],[9,'SJ-200'],[10,'D-18'],[11,'814ce']],
 bass:[[37,'GuitAIr Umbral'],[38,'GuitAIr Vector V'],[12,'Precision Bass'],[13,'Jazz Bass'],[14,'StingRay · 4 cuerdas'],[15,'4001'],[16,'500/1']]
};
// Karoryfer Fashionbass (Killer KB-Simmony, pastilla de mástil, CC0) → Project16 4001 «Fingered1» = pastilla de puente
// (CC BY-NC-SA, solo para medir). 9 alturas comunes, 60 Hz–2,6 kHz; encima las muestras son suelo de ruido.
// Validación cruzada por alturas 4,8/3,7 → 3,4/2,9 dB; tomas no usadas (otras dinámicas): 4,2 → 2,6 dB. Antes [8,7.7,6.5,-5.9,-1.1,-.2,0,0].
const fashionTo4001=[5.5,5.5,5.6,-.8,-4.9,-8,-1.2,-.2];
// Starting voicings, expressed in dB at the eight instrument-filter centres.
// These are design choices; the separately labelled source-pair measurements remain available.
const instrumentReference={
 39:'GuitAIr Lumbre · Desde cuerdas de acero a nylon de concierto con tapa de cedro. Graves redondos, agudos de caída suave y cuerpo en 91, 205 y 225 Hz.',
 40:"Concierto 1937 · Inspirado en la Hauser de Segovia. El perfil usa resonancias estimadas y una respuesta que cambia con el ataque. Falta una medición directa del ejemplar de 1937.",
 41:"Negra 1975 · Inspirado en la Conde de Paco de Lucía. El modelo toma como referencia instrumentos de la misma familia de 1964 y 1984. Falta una medición directa del ejemplar de 1975.",
 36:'Arpegios nítidos, bajo contenido y resonancia abierta en los medios.',
 35:'Caja de hombros redondeados. Graves de madera y rasgueo suave para acompañar la voz.',
 15:"4001 · perfil medido con DI reales: 4003 (misma familia de pastillas que el 4001 de los 70) frente a Precision, Jazz y Thunderbird de la misma sesión y el mismo intérprete (reamping.it). Error espectral en bloques reservados: 1,7 → 1,1 dB (diseño anterior → medido). Notas sueltas de un 4001 de Project16, independientes, también mejoran (9,4 → 8,7 dB), pero ese ejemplar suena mucho más oscuro: las cuerdas y la pastilla elegida pesan más que el modelo.",
 13:"Pastilla de puente Jazz Pure Vintage 62 · circuito nominal, 7,5 kΩ y 3,35 H.",
 14:"StingRay de 2 bandas · humbucker en paralelo (1,9 kΩ, ~0,76 H) cargado por el previo original de 1976, con graves y agudos en posición plana (perillas a mediodía; ±0,3 dB). Salida activa: el cable no recorta los agudos. Circuito calculado, sin DI.",
 12:"Pastilla Precision Pure Vintage 63 · circuito nominal, 12 kΩ y 7 H.",
 10:"D-18 · Perfil experimental basado en grabaciones y mediciones de varios ejemplares. La diferencia con la D-28 es sutil. Abre de nuevo Guitarras para recuperar el perfil anterior. Si usas una D-28 con micrófono, puedes elegir la entrada específica. Esa opción no se ha probado con piezo.",
 11:"814ce V-Class · perfil espectral relativo de la sesión microfoneada Sweetwater (KM 184, sonido acústico; no es la salida del previo ES2). Ganancias reajustadas para que los 8 picos solapados reproduzcan ese perfil por octavas: error en tomas acústicas reales no usadas en el ajuste 0,69 → 0,26 dB.",
 9:"SJ-200 Deluxe (fondo y aros de palo de rosa) · perfil relativo a la media de las cuatro guitarras de la sesión microfoneada Sweetwater (D-28, J-45, SJ-200 y 814ce). En graves coincide con un modelo físico del cuerpo jumbo, con la resonancia de aire unos 4 Hz por debajo de la D-28: error de forma 0,7 dB. Medios y agudos salen de una sola toma, sin una segunda que los confirme.",
 8:"J-45 Vintage · perfil espectral relativo de la sesión microfoneada Sweetwater: diferencia frente a la media de sus cuatro guitarras (D-28, J-45, SJ-200 y 814ce), dentro de ±1,5 dB. El grave (+1,4 dB en 63 Hz, −0,5 dB en 125 Hz) es compatible con los modos medidos en una J-45 de 1968 (90 y 180 Hz); por encima de 500 Hz no hay medida pública que lo confirme.",
 7:"D-28 · perfil espectral relativo (frente a la media de D-28, J-45, SJ-200 y 814ce) de la sesión microfoneada Sweetwater. Cuerpo contrastado con los modos publicados de la D-28 (102 y 204 Hz).",
 2:'Puente · TV Classic como referencia Filter’Tron moderna. Circuito nominal desde ProBucker 3.',
 3:'Mástil · circuito Pure Vintage 59 y diferencia puente/mástil de una American Strat 2004 (EGFxSet).',
 4:"Les Paul de puente · perfil medido con DI reales: −6 dB en 8 kHz. Mejora el espectro frente al perfil anterior en dos fuentes independientes (FlameStudios Telecaster → Les Paul y IDMT Stratocaster → Les Paul, ~1 dB en notas reservadas) sin cambiar el ataque.",
 5:'Puente · circuito nominal desde ProBucker 3 hacia Pure Vintage 52 Tele.',
 6:"ES-335 A30511, puente: 8,17 kΩ en el jack. Modelo eléctrico parcial; sin transferencia de caja validada."
};
const voicings={
 39:[-2.9, 1.6, -0.0, -0.2, -0.7, -2.2, -0.0, -0.8],
 40:[0.5, -0.8, -0.6, 0.2, -0.2, -0.1, 0.2, -1.3],
 41:[-0.0, 0.6, 0.2, -0.2, -0.1, -0.7, 0.9, 1.2],

 36:[-1.8, -1, -0.7, -0.8, 0.6, 1.3, 0.4, -0.4],
 35:[-1.5, 0.8, 0.6, -0.6, 0.1, -0.4, -1.3, -0.6],
 2:[0,0,0,-.1,.3,-3.6,3.2,6.9],3:[0,0,.1,.7,-4.7,-7.2,4.8,6.6],
 4:[0,0,0,0,0,0,0,-6],5:[0,0,0,-.1,.2,-2.3,-.2,4.1],
 6:[0.0,-0.0,0.0,-0.1,0.1,-1.9,3.6,3.8],
 // 7, 8 y 9: ganancias de los 8 picos (que se solapan) reajustadas para que la huella por octavas
 // realizada reproduzca el perfil Sweetwater; ridge hacia las anteriores con el λ mayor cuyo error de desarrollo
 // (GuitarSet 00–02) es ≤ 0,30 dB; verificación con 03–05 (método de inst11): D-28 λ 0,5 (inst07); J-45 λ 1,0,
 // 0,30 → 0,24 dB; SJ-200 λ 0,2, 0,89 → 0,33 dB.
 7:[-3.6,0.6,1.9,-0.9,1.0,-0.1,0.6,0.6],8:[1.8,-1.0,0.0,0.2,-0.3,0.6,-0.9,-0.4],
 9:[5.4,1.4,-2.9,3.5,-7.2,1.3,0.2,-0.6],
 // D-18 experimental. Contraste 209 de cuerdas e impactos sumado a la referencia D-28.
 // Solo al elegir el perfil general. Los presets conservan sus ocho ganancias.
 10:[-3.6,0.3,2.1,-1.7,1.3,-0.3,0,0.6],
 11:[-3.6,-0.5,0.7,-2.2,6.0,-1.6,0.5,0.5],
 12:[0.0,0.0,0.0,0.0,0.1,0.4,-3.3,-4.0],13:[-0.0,-0.0,-0.0,-0.0,-0.1,-0.4,3.3,4.0],
 14:[0,-.1,-.2,-.1,.1,-1.5,.1,9],15:[1.1,1,.9,1.1,.3,1.7,-.5,-4],
 16:[1.7,2.6,1.3,-.6,-1.4,-2.5,-3.2,-2]
};
// Curva de la D-18 anterior a 285, conservada aunque se revise la D-28.
const previousD18=['Perfil anterior · base D-28',[-3.6,0.6,1.9,-0.9,1.0,-0.1,0.6,0.6]];
// Edición acústica: no hay selector de pastilla (no hay conversión de pastilla eléctrica).
// Un preset con instrument_source>0 (por ejemplo, importado de la eléctrica) se devuelve a 0 al
// cargarse, para que no aplique una conversión que el usuario no ve. El motor 202v tampoco la
// aplica en las voces acústicas 7–11.
export function acousticSourceFix(edition,params){
 return edition==='acoustic'&&Number(params?.instrument_source||0)!==0?{instrument_source:0}:null;
}
export function mountInputInstrument(anchor,{edition,store,apply}){
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./instrument-input.css?v=voices82',import.meta.url);document.head.append(css);
 const box=document.createElement('details');box.className='ae-input-instrument';
 const originalLabel=edition==='bass'?'Usar mi bajo original':'Usar mi guitarra original';
 const sources=edition==='acoustic'?'tu captador':'tu instrumento en DI';
 box.innerHTML='<summary>Instrumento de entrada</summary><div class="ae-mic-body">'+
  '<label>Instrumento objetivo <select></select></label><button type="button" class="ii-portrait" aria-haspopup="dialog"><img alt="" decoding="async"><span>Ampliar imagen ↗</span></button><p class="ii-description"></p>'+
  '<button class="ii-nominal" hidden>Activar ProBucker 3 → TV Classic</button>'+
  '<button type="button" class="ii-rick" hidden>Activar Fashionbass → 4001 de 1974</button><small class="ii-rick-note" hidden>Para un bajo como el Fashionbass de Karoryfer (Killer KB, pastilla de mástil). Objetivo: 4001 de Project16, pastilla de puente, tocado con dedos. Medido en 9 notas; en tomas no usadas en el ajuste, el error espectral hasta 2,6 kHz baja de 6,9 dB (directo) a 2,6 dB.</small>'+
  '<button type="button" class="ii-gs" hidden>Mi acústica tiene captador magnético: añadir paso captador → micro</button><small class="ii-gs-note" hidden>Perfil medido con captador magnético y micrófono simultáneos (GuitarSet, CC BY 4.0). En notas reservadas, la desviación baja de 4,6 a 2,1 dB; con intérpretes no usados en el ajuste, de 4,9 a 1,8 dB. No es para piezo bajo el puente.</small>'+
  '<label>Tu toma de entrada <input class="ii-source" type="file" accept="audio/*"></label>'+
  '<label>Toma de referencia <input class="ii-target" type="file" accept="audio/*"></label>'+
  '<button class="ii-fit">Calibrar y comprobar</button><button class="ii-apply" disabled>Activar emulación calibrada</button>'+
  '<button class="ii-bypass">'+originalLabel+'</button><span class="ii-status" role="status"></span></div>';
 anchor.before(box);
 const q=s=>box.querySelector(s),select=q('select'),status=s=>q('.ii-status').textContent=s;
 let fixingSource=false;
 const enforceAcousticSource=()=>{
  const fix=acousticSourceFix(edition,store.params);
  if(!fix||fixingSource)return;
  fixingSource=true;
  queueMicrotask(()=>{try{apply(fix,'Acústica · entrada de captador (sin conversión de pastilla)');}catch(err){status(err.message);}finally{fixingSource=false;}});
 };
 enforceAcousticSource();
 if(edition==='acoustic')store.subscribe?.(enforceAcousticSource);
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
  return voicings[voice]?.every((g,i)=>Math.abs(store.params['instrument_'+centers[i]+'_db']-g)<.01);
 }
 function rememberActive(){
  const voice=Number(store.params.instrument_voice);
  if(voice)remembered.set(voice===1?2:voice,{voice,gains:centers.map(f=>store.params['instrument_'+f+'_db'])});
 }
 const resume=document.createElement('button');resume.type='button';resume.hidden=true;
 resume.onclick=()=>{if(previousProfile&&commit(previousProfile.voice,previousProfile.gains,'Emulación activada'))gallery.close();};
 gallery.append(signal,direct,resume,setup);
 // Optional capture-specific EQ. Preserve the general profile unless explicitly selected.
 const acousticInputs={
  7:[['Micrófono · GuitarSet',[-1.3,4.6,2.6,.6,1.3,-3.6,-3.2,-1.2]],['814ce microfoneada (experimental)',[-1.2,1.8,.9,.2,-.2,-.3,-.4,0]]],
  8:[['Captador magnético · sin piezo',[-.6,.5,.4,-2.4,-.5,-.5,.1,1.2]]],
  9:[['Captador magnético · sin piezo',[1.4,4.4,-2.2,.5,-5.8,-.5,.6,2.1]]],
  10:[['D-28 microfoneada · experimental',[0,0,0,-.2,.7,0,-.2,0]]],
  11:[['Micrófono · GuitarSet',[-2.1,2.9,2.3,-1.4,4.9,-4.7,-2.1,-.8]]]
 };
 const capture=document.createElement('div');
 if(edition==='acoustic')gallery.append(capture);
 function selectedCapture(v){
  return edition==='acoustic'&&acousticInputs[v]?.find(([,g])=>centers.every((f,i)=>Math.abs(store.params['instrument_'+f+'_db']-g[i])<.01));
 }
 function d18Profile(v,gains){
  if(edition!=='acoustic'||v!==10)return null;
  const values=gains||centers.map(f=>store.params['instrument_'+f+'_db']);
  const matches=bands=>bands.every((g,i)=>Math.abs(values[i]-g)<.01);
  if(matches(previousD18[1]))return {caption:'Perfil anterior',status:'D-18 · '+previousD18[0],choice:previousD18};
  if(matches(voicings[10]))return {caption:'Perfil experimental',status:'D-18 · EQ de 8 bandas experimental'};
  const input=acousticInputs[10].find(([,bands])=>matches(bands));
  if(input)return {caption:'D-28 con micrófono',status:'Activo · '+input[0]+' → D-18',choice:input};
  return {caption:'Ajuste personal'};
 }
 function showCapture(v,label){
  capture.replaceChildren();
  const options=acousticInputs[v];
  if(!options)return;
  const d18=d18Profile(v);
  const selected=d18?.choice||selectedCapture(v);
  if(d18?.status)signal.textContent=d18.status;
  else if(selected)signal.textContent='Activo · '+selected[0]+' → '+label;
  const choices=options.slice();
  if(v===10)choices.push(previousD18);
  if(!isDesignVoice(v))choices.push(['Volver al perfil general',voicings[v]]);
  for(const choice of choices){
   const button=document.createElement('button');
   button.type='button';
   button.textContent=(options.includes(choice)?'Entrada específica · ':'')+choice[0];
   button.setAttribute('aria-pressed',String(selected===choice));
   if(choice===previousD18&&selected===choice)button.disabled=true;
   button.onclick=()=>{
    if(Number(store.params.instrument_voice)!==v)return;
    if(commit(v,choice[1],choice[0]+' · '+label)){rememberActive();gallery.close();}
   };
   capture.append(button);
  }
 }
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
 let d18Note;
 const choose=document.createElement('button');choose.type='button';select.hidden=true;select.after(choose);
 choose.onclick=openGallery;
 for(const [id,label] of targets[edition]){
  const card=document.createElement('button');card.type='button';card.dataset.id=id;
  const image=new Image();image.src=new URL('./assets/instruments/'+id+(id>=33?'.png':'.webp'),import.meta.url);image.alt='';
  const caption=document.createElement('span');caption.textContent=label;
  if(id>=33)card.dataset.character=id>=39?'Nylon':id%2?'Vintage':'Tech';
  if(edition==='acoustic'&&id===10){
   d18Note=document.createElement('small');d18Note.style.display='block';caption.append(d18Note);
  }
  card.append(image,caption);gallery.querySelector('.ii-gallery-grid').append(card);
  card.onclick=()=>{
   rememberActive();
   const profile=remembered.get(id)||{voice:id,gains:voicings[id]};
   if(!commit(profile.voice,profile.gains,'Perfil de entrada · '+label))return;
   syncActiveTarget();gallery.close();
   anchor.dispatchEvent(new CustomEvent('benzai-instrument-selected',{bubbles:true,detail:{label}}));
  };
 }
 function openGallery(preview){
  syncActiveTarget();
  const voice=Number(store.params.instrument_voice);
  if(d18Note){
   // The card describes the profile it will restore, even after switching to another guitar.
   const saved=voice===10?null:remembered.get(10)?.gains||voicings[10];
   d18Note.textContent=d18Profile(10,saved).caption;
  }
  direct.setAttribute('aria-pressed',String(!voice));
  for(const card of gallery.querySelectorAll('[data-id]'))card.setAttribute('aria-pressed',String(!!voice&&card.dataset.id===select.value));
  const active=voice===1?'ProBucker 3 → TV Classic':targets[edition].find(([id])=>id===voice)?.[1];
  resume.hidden=voice!==0||!previousProfile;
  if(previousProfile)resume.textContent='Reactivar '+(previousProfile.voice===1?'ProBucker 3 → TV Classic':targets[edition].find(([id])=>id===previousProfile.voice)?.[1]||'emulación');
  const isVoicing=isDesignVoice(voice);
  signal.textContent=voice===0?'Señal original · emulación desactivada':(voice>=7&&voice<=16?'EQ de 8 bandas · ':voice===40||voice===41?'Recreación tonal · ':voice>=33?'Diseño propio · ':isVoicing?'Perfil tonal · ':'Emulación activa · ')+(active||voice);
  if(edition==='acoustic')showCapture(voice,active);
  if(preview?.values){
   const v=Number(preview.values.instrument_voice);
   const current=String(v>16&&v<=32?v-16:v);
   direct.setAttribute('aria-pressed','false');
   for(const card of gallery.querySelectorAll('[data-id]'))card.setAttribute('aria-pressed',String(card.dataset.id===current));
   signal.textContent='Probador · '+(preview.label||'GuitAIr '+preview.model)+' · elige un modelo para comparar.';
   resume.hidden=true;
   showCapture(0,'');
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
  q('.ii-nominal').hidden=Number(select.value)!==2;
  q('.ii-rick').hidden=q('.ii-rick-note').hidden=Number(select.value)!==15;
  q('.ii-gs').hidden=q('.ii-gs-note').hidden=edition!=='acoustic';
  q('.ii-description').textContent=Number(select.value)>=33?instrumentReference[select.value]:(instrumentReference[select.value]?instrumentReference[select.value]+' ':'')+'Carga la misma frase seca en '+sources+' y '+(edition==='acoustic'?'en la guitarra objetivo con micrófono.':'en la DI del instrumento objetivo.')+' El ajuste se calcula con la primera mitad y se comprueba con la segunda.';
  if([39,40,41].includes(Number(select.value))){
   const source=document.createElement('a');
   source.href=new URL('./assets/instruments/nylon-208.txt',import.meta.url).href;
   source.textContent='Mediciones y fuentes del nylon';
   source.target='_blank';source.rel='noopener';source.style.color='#87eaff';
   q('.ii-description').append(' ',source);
  }
  const active=Number(store.params.instrument_voice);
  const current=targets[edition].find(([id])=>id===active);
  const d18=d18Profile(active);
  if(d18?.status){status(d18.status);return;}
  const inputProfile=selectedCapture(active);
  if(inputProfile){status('Activo · '+inputProfile[0]+' → '+current[1]);return;}
  const measuredPair=active===15&&centers.every((frequency,i)=>Math.abs(store.params['instrument_'+frequency+'_db']-fashionTo4001[i])<.01);
  status(active===1?'Activo · transferencia eléctrica experimental de pastilla de puente.':measuredPair?'Activo · Fashionbass hacia 4001 de 1974, ajuste espectral experimental.':current?(isDesignVoice(active)?'Perfil tonal de diseño · ':'Calibración de usuario · ')+current[1]: 'Entrada directa · referencia de fábrica sin validar.');
 }
 select.onchange=()=>gallery.querySelector('[data-id="'+Number(select.value)+'"]')?.click();
 for(const input of box.querySelectorAll('input'))input.onchange=()=>{clearResult();status('Archivos cambiados. Calibra para comprobarlos.');};
 function commit(voice,gains,label){
  const changes={instrument_voice:voice};
  centers.forEach((f,i)=>changes['instrument_'+f+'_db']=gains?.[i]||0);
  if(voice&&store.params.bypass)changes.bypass=false;
  try{apply(changes,label);status(d18Profile(voice,gains)?.status||label);return true;}catch(err){status(err.message);signal.textContent=err.message;return false;}
 }
 q('.ii-gs').onclick=()=>{const v=Number(select.value),base=voicings[v]||centers.map(()=>0);
  commit(v,base.map((g,i)=>Math.max(-9,Math.min(9,Math.round((g+magneticToMicGuitarSet[i])*10)/10))),'Activo · '+select.selectedOptions[0].textContent+' + captador magnético → micro (GuitarSet).');};
 q('.ii-bypass').onclick=useOriginal;
 q('.ii-nominal').onclick=()=>commit(1,null,'ProBucker 3 → TV Classic · transferencia eléctrica experimental');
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
   const fit=await calibrate(source,target,edition==='acoustic');
   if(token!==request)return;
   const improved=fit.accepted??(fit.after+.1<fit.before);
   const detail=fit.fineBefore==null?'':'Tercios de octava '+fit.fineBefore.toFixed(2)+' → '+fit.fineAfter.toFixed(2)+' dB. ';
   result=improved?fit:null;q('.ii-apply').disabled=!improved;
   status('Desviación espectral en la mitad reservada: '+fit.before.toFixed(2)+' → '+fit.after.toFixed(2)+' dB. '+detail+(improved?'Calibración lista.':'Sin mejora suficiente para aplicar.'));
  }catch(err){if(token===request)status(err.message);}
 };
 q('.ii-apply').onclick=()=>{if(result)commit(Number(select.value),result.gains,'Activo · calibración personal de '+select.selectedOptions[0].textContent);};
 let lastVoice;
 function syncActiveTarget(){
  const voice=Number(store.params.instrument_voice);
  const target=voice===1?2:voice>16&&voice<=32?voice-16:voice;
  if(voice===lastVoice&&(!voice||Number(select.value)===target))return;
  lastVoice=voice;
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
 // La prueba temporal reutiliza las ocho bandas del modelo sin grabar un preset.
 function comparisonVoice(id){
  if(!targets[edition].some(([n])=>n===id))throw Error('Instrumento no disponible.');
  const values={instrument_voice:id,instrument_source:0};
  centers.forEach((hz,i)=>values['instrument_'+hz+'_db']=voicings[id][i]);
  return values;
 }
 return {comparisonVoice,choices:targets[edition],openGallery,activeLabel,openPanel:()=>{syncActiveTarget();box.open=true;box.scrollIntoView({block:'center'});}};
}
