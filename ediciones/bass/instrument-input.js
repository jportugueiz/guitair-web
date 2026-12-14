import {centers,calibrate} from './instrument-fit.js';
const targets={
 electric:[[33,'Benzai Vesper'],[34,'Benzai Ion'],[2,'6120 · 1959'],[3,'Stratocaster SSS'],[4,'Les Paul Standard · 1959'],[5,'Telecaster · primeros años 50'],[6,'ES-335']],
 acoustic:[[35,'Benzai Ámbar'],[36,'Benzai Nácar'],[7,'D-28'],[8,'J-45'],[9,'SJ-200'],[10,'D-18'],[11,'814ce']],
 bass:[[43,'Benzai Fulgor IV'],[37,'Benzai Umbral'],[38,'Benzai Vector V'],[12,'Precision Bass'],[13,'Jazz Bass'],[14,'StingRay · 4 cuerdas'],[15,'4001'],[16,'500/1']]
};
// Karoryfer Fashionbass (Killer KB-Simmony, pastilla de mástil, CC0) → Project16 4001 «Fingered1» = pastilla de puente
// (CC BY-NC-SA, solo para medir). 9 alturas comunes, 60 Hz–2,6 kHz; encima las muestras son suelo de ruido.
// Validación cruzada por alturas 4,8/3,7 → 3,4/2,9 dB; tomas no usadas (otras dinámicas): 4,2 → 2,6 dB. Antes [8,7.7,6.5,-5.9,-1.1,-.2,0,0].
const fashionTo4001=[5.5,5.5,5.6,-.8,-4.9,-8,-1.2,-.2];
// Starting voicings, expressed in dB at the eight instrument-filter centres.
// These are design choices; the separately labelled source-pair measurements remain available.
const instrumentReference={
 43:'Benzai Fulgor IV · Cuatro cuerdas y doble barra pasiva de puente. Graves definidos, medios presentes y ataque de púa para rock.',
 38:'Cinco cuerdas. Definición de graves y articulación de doble captador. Conserva las notas de tu bajo.',
 37:'Cuatro cuerdas. Bobina dividida, medios graves redondos y ataque amortiguado.',
 13:"Jazz Bass · Perfil de dos pastillas en paralelo. Medios definidos y brillo centrado en 4 kHz. Ajustado con notas iguales de tomas directas y contrastado con una segunda grabación. El ataque depende de tus cuerdas y de la pulsación.",
 12:"Pastilla Precision Pure Vintage 63 · circuito nominal, 12 kΩ y 7 H. Contrastado con DI reales de una misma sesión (reamping.it: Precision frente a Jazz, 4003 y Thunderbird, mismo intérprete y notas iguales): error espectral en la mitad reservada 2,6–3,6 → 1,9–2,7 dB. En 4–8 kHz el Precision queda de 1 a 13 dB por debajo según el bajo de comparación: ahí mandan las cuerdas y la pulsación más que la pastilla.",
 14:"StingRay de 2 bandas · humbucker en paralelo (1,9 kΩ, ~0,76 H) cargado por el previo original de 1976, con graves y agudos en posición plana (perillas a mediodía; ±0,3 dB). Salida activa: el cable no recorta los agudos. Circuito calculado, sin DI.",
 16:"500/1 · Pastilla de mástil, escala de 30″ y selector en Solo. Medios atenuados entre 250 Hz y 1 kHz tras comparar tres tomas de dedos y pulgar. El resultado depende del bajo de entrada. El perfil aproxima el timbre y conserva la articulación de tus cuerdas.",
 15:"4001 · perfil medido con DI reales: 4003 (misma familia de pastillas que el 4001 de los 70) frente a Precision, Jazz y Thunderbird de la misma sesión y el mismo intérprete (reamping.it). Error espectral en bloques reservados: 1,7 → 1,1 dB (diseño anterior → medido). Notas sueltas de un 4001 de Project16, independientes, también mejoran (9,4 → 8,7 dB), pero ese ejemplar suena mucho más oscuro: las cuerdas y la pastilla elegida pesan más que el modelo.",
 10:"D-18 · base tonal compartida con la D-28. La comparación entre dos D-18 de 1936 y una D-28 de 1935 favoreció retirar la ecualización diferencial.",
 11:"814ce V-Class · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 9:"SJ-200 Deluxe · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 8:"J-45 Vintage · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 7:"D-28 · perfil espectral relativo de la sesión microfoneada Sweetwater.",
 2:'Puente · TV Classic como referencia Filter’Tron moderna. Circuito nominal desde ProBucker 3.',
 3:'Mástil · circuito Pure Vintage 59 y diferencia puente/mástil de una American Strat 2004 (EGFxSet).',
 4:"Les Paul de puente · perfil medido con DI reales: −6 dB en 8 kHz. Mejora el espectro frente al perfil anterior en dos fuentes independientes (FlameStudios Telecaster → Les Paul y IDMT Stratocaster → Les Paul, ~1 dB en notas reservadas) sin cambiar el ataque.",
 5:'Puente · circuito nominal desde ProBucker 3 hacia Pure Vintage 52 Tele.',
 6:"ES-335 A30511, puente: 8,17 kΩ en el jack. Modelo eléctrico parcial; sin transferencia de caja validada."
};
const voicings={
 43:[-1.2,-.1,-.6,-1.3,1.3,1.4,2.5,0],
 38:[-2.1, -1.6, -1.3, -0.5, -1, -0.2, -1.2, -2.4],
 37:[-1.1, 0.1, 0.2, -0.8, -0.8, -1.6, -1.3, -1.3],
 2:[0,0,0,-.1,.3,-3.6,3.2,6.9],3:[0,0,.1,.7,-4.7,-7.2,4.8,6.6],
 4:[0,0,0,0,0,0,0,-6],5:[0,0,0,-.1,.2,-2.3,-.2,4.1],
 6:[0.0,-0.0,0.0,-0.1,0.1,-1.9,3.6,3.8],
 7:[-3.1,0.1,1.5,-0.5,0.7,0.0,0.5,0.5],8:[1.6,-0.8,0.0,0.2,-0.2,0.5,-0.8,-0.4],
 9:[4.7,1.9,-1.5,1.3,-5.0,-0.3,0.0,-0.5],10:[-3.1,0.1,1.5,-0.5,0.7,0.0,0.5,0.5],
 11:[-3.2,-1.2,-0.0,-1.0,4.5,-0.2,0.3,0.4],
 12:[0.0,0.0,0.0,0.0,0.1,0.4,-3.3,-4.0],13:[-1.4,-0.8,-0.1,-1.4,1.4,1.1,4.1,2.5],
 14:[0,-.1,-.2,-.1,.1,-1.5,.1,9],15:[1.1,1,.9,1.1,.3,1.7,-.5,-4],
 16:[3.3,2.6,-4.2,-6.7,-4.9,-4.5,-6.6,-2.5]
};
export function mountInputInstrument(anchor,{edition,store,apply}){
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./instrument-input.css?v=voices82',import.meta.url);document.head.append(css);
 const box=document.createElement('details');box.className='ae-input-instrument';
 const originalLabel=edition==='bass'?'Usar mi bajo original':'Usar mi guitarra original';
 const sources=edition==='acoustic'?'tu captador':'tu instrumento en DI';
 box.innerHTML='<summary>Instrumento de entrada</summary><div class="ae-mic-body">'+
  '<label>Instrumento objetivo <select></select></label><button type="button" class="ii-portrait" aria-haspopup="dialog"><img alt="" decoding="async"><span>Ampliar imagen ↗</span></button><p class="ii-description"></p>'+
  '<button class="ii-nominal" hidden>Activar ProBucker 3 → TV Classic</button>'+
  '<button type="button" class="ii-rick" hidden>Activar Fashionbass → 4001 de 1974</button><small class="ii-rick-note" hidden>Para un bajo como el Fashionbass de Karoryfer (Killer KB, pastilla de mástil). Objetivo: 4001 de Project16, pastilla de puente, tocado con dedos. Medido en 9 notas; en tomas no usadas en el ajuste, el error espectral hasta 2,6 kHz baja de 6,9 dB (directo) a 2,6 dB.</small>'+
  '<label>Tu toma de entrada <input class="ii-source" type="file" accept="audio/*"></label>'+
  '<label>Toma de referencia <input class="ii-target" type="file" accept="audio/*"></label>'+
  '<button class="ii-fit">Calibrar y comprobar</button><button class="ii-apply" disabled>Activar emulación calibrada</button>'+
  '<button class="ii-bypass">'+originalLabel+'</button><span class="ii-status" role="status"></span></div>';
 anchor.before(box);
 const q=s=>box.querySelector(s),select=q('select'),status=s=>q('.ii-status').textContent=s;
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
 const bassInputs={
  13:[['500/1 → Jazz Bass',[-3.5,-2.1,5.2,4.6,7.4,5,-1.9,-3.5]],['StingRay → Jazz Bass',[-1.2,-2.3,-1.2,-2,5.7,5.5,4.9,-2.5]]],
  14:[['500/1 → StingRay',[-1.9,-3.3,5.2,5.9,6.1,-.9,-5.9,3]]],
  15:[['Precision Bass o 4003 → 4001 de 1974',[-1.2,-2.1,4.6,1.8,-3.8,-4.2,-.7,2]]]
 };
 const inputs=bassInputs;
 const capture=document.createElement('div');
 if(edition!=='electric')gallery.append(capture);
 function selectedCapture(v){
  return inputs[v]?.find(([,g])=>centers.every((f,i)=>Math.abs(store.params['instrument_'+f+'_db']-g[i])<.01));
 }
 function showCapture(v,label){
  capture.replaceChildren();
  const options=inputs[v];
  if(!options)return;
  const selected=selectedCapture(v);
  if(selected)signal.textContent='Activo · '+selected[0]+(edition==='bass'?'':' → '+label);
  const choices=options.slice();
  if(!isDesignVoice(v))choices.push(['Volver al perfil general',voicings[v]]);
  for(const choice of choices){
   const button=document.createElement('button');
   button.type='button';
   button.textContent=(options.includes(choice)?'Entrada específica · ':'')+choice[0];
   button.setAttribute('aria-pressed',String(selected===choice));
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
 const choose=document.createElement('button');choose.type='button';select.hidden=true;select.after(choose);
 choose.onclick=openGallery;
 for(const [id,label] of targets[edition]){
  const card=document.createElement('button');card.type='button';card.dataset.id=id;
  const image=new Image();image.src=new URL('./assets/instruments/'+id+(id>=33?'.png':'.webp'),import.meta.url);image.alt='';
  const caption=document.createElement('span');caption.textContent=label;
  if(id>=33)card.dataset.character=id===43?'Rock':id%2?'Vintage':'Tech';
  card.append(image,caption);gallery.querySelector('.ii-gallery-grid').append(card);
  card.onclick=()=>{
   rememberActive();
   const profile=remembered.get(id)||{voice:id,gains:voicings[id]};
   if(!commit(profile.voice,profile.gains,'Perfil de entrada · '+label))return;
   if(Number(select.value)!==id){select.value=String(id);q('.ii-target').value='';show();}
   choose.textContent=label;gallery.close();
   anchor.dispatchEvent(new CustomEvent('benzai-instrument-selected',{bubbles:true,detail:{label}}));
  };
 }
 function openGallery(preview){
  syncActiveTarget();
  const voice=Number(store.params.instrument_voice);
  direct.setAttribute('aria-pressed',String(!voice));
  for(const card of gallery.querySelectorAll('[data-id]'))card.setAttribute('aria-pressed',String(!!voice&&card.dataset.id===select.value));
  const active=voice===1?'ProBucker 3 → TV Classic':targets[edition].find(([id])=>id===voice)?.[1];
  resume.hidden=voice!==0||!previousProfile;
  if(previousProfile)resume.textContent='Reactivar '+(previousProfile.voice===1?'ProBucker 3 → TV Classic':targets[edition].find(([id])=>id===previousProfile.voice)?.[1]||'emulación');
  const isVoicing=isDesignVoice(voice);
  signal.textContent=voice===0?'Señal original · emulación desactivada':(isVoicing&&instrumentReference[voice]?'Perfil de referencia · ':isVoicing?'Perfil tonal de diseño · ':'Emulación activa · ')+(active||voice);
  showCapture(voice,active);
  if(preview?.values){
   const current=String(preview.values.instrument_voice);
   direct.setAttribute('aria-pressed','false');
   for(const card of gallery.querySelectorAll('[data-id]'))card.setAttribute('aria-pressed',String(card.dataset.id===current));
   signal.textContent='Probador · Benzai '+preview.model+' · elige un modelo para comparar.';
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
  q('.ii-description').textContent=Number(select.value)>=33?instrumentReference[select.value]:(instrumentReference[select.value]?instrumentReference[select.value]+' ':'')+'Carga la misma frase seca en '+sources+' y '+(edition==='acoustic'?'en la guitarra objetivo con micrófono.':'en la DI del instrumento objetivo.')+' El ajuste se calcula con la primera mitad y se comprueba con la segunda.';
  const active=Number(store.params.instrument_voice);
  const current=targets[edition].find(([id])=>id===active);
  const inputProfile=selectedCapture(active);
  if(inputProfile){status('Activo · '+inputProfile[0]+(edition==='bass'?'':' → '+current[1]));return;}
  const measuredPair=active===15&&centers.every((frequency,i)=>Math.abs(store.params['instrument_'+frequency+'_db']-fashionTo4001[i])<.01);
  status(active===1?'Activo · transferencia eléctrica experimental de pastilla de puente.':measuredPair?'Activo · Fashionbass hacia 4001 de 1974, ajuste espectral experimental.':current?(isDesignVoice(active)?'Perfil tonal de diseño · ':'Calibración de usuario · ')+current[1]: 'Entrada directa · referencia de fábrica sin validar.');
 }
 select.onchange=()=>gallery.querySelector('[data-id="'+Number(select.value)+'"]')?.click();
 for(const input of box.querySelectorAll('input'))input.onchange=()=>{clearResult();status('Archivos cambiados. Calibra para comprobarlos.');};
 function commit(voice,gains,label){
  const changes={instrument_voice:voice};
  centers.forEach((f,i)=>changes['instrument_'+f+'_db']=gains?.[i]||0);
  if(voice&&store.params.bypass)changes.bypass=false;
  try{apply(changes,label);status(label);return true;}catch(err){status(err.message);signal.textContent=err.message;return false;}
 }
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
   const fit=await calibrate(source,target);
   if(token!==request)return;
   const improved=fit.after+.1<fit.before;
   result=improved?fit:null;q('.ii-apply').disabled=!improved;
   status('Desviación espectral en la mitad reservada: '+fit.before.toFixed(2)+' → '+fit.after.toFixed(2)+' dB. '+(improved?'Calibración lista.':'Sin mejora suficiente para aplicar.'));
  }catch(err){if(token===request)status(err.message);}
 };
 q('.ii-apply').onclick=()=>{if(result)commit(Number(select.value),result.gains,'Activo · calibración personal de '+select.selectedOptions[0].textContent);};
 let lastVoice;
 function syncActiveTarget(){
  const voice=Number(store.params.instrument_voice);
  if(voice===lastVoice)return;
  lastVoice=voice;
  const target=voice===1?2:voice;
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
 return {openGallery,activeLabel,openPanel:()=>{syncActiveTarget();box.open=true;box.scrollIntoView({block:'center'});}};
}
