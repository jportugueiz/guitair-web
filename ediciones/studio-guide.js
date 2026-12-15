import {lessons as overview} from './studio-lessons.js?v=115';
import {instructions} from './studio-instructions.js?v=115';
// Stable matching by title keeps an article paired even after the menu is reordered.
const lessons=[...instructions,...overview];
const topicOf=l=>l?.topic||l?.id;
const videoFor=new Map(instructions.map((v,i)=>[v.name,i]));

// Local topic search. Questions, track names and audio never leave the session.
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').trim();
const stop = new Set('a de el al en es que por se lo un los las con sin una para mi mis no del como quiero puedo me donde necesito hago hacer saber ayuda porfavor mi tu este esta sus su la le hay tengo mas son cual abrir ver'.split(' '));
const words = s => [...new Set(normalize(s).split(/\s+/).filter(w=>w.length>1&&!stop.has(w)))];
const aliases = {preparar:'grabar',consola:'general',suena:'sonido',ruido:'silencio',micro:'microfono',microfonos:'microfono',monitor:'monitorear',monitoreo:'monitorear',metronomos:'metronomo',bucle:'loop',ecualizacion:'eq',reverberacion:'reverb',retardo:'delay',hacerlo:'',exportacion:'exportar',guardado:'guardar',cortar:'cortar',borro:'borrar',gravar:'grabar',cambiar:'cambiar',repito:'repetir',ritmo:'tempo',asistente:'ainstein',mezclas:'mezclar',mezclador:'mezclar',cancion:'sesion',archivo:'archivos',corta:'cortar',silenciar:'mute',calibrar:'entrada',compresion:'comprimir',efecto:'efectos',plugin:'plugins',filtro:'filtros',practicar:'practica',mezclo:'mezclar',mezclando:'mezclar',grabo:'grabar',grava:'grabar',edito:'editar',agrando:'agrandar',subo:'subir',bajo:'bajar',guia:'general',corto:'cortar',comienzo:'comenzar',conecto:'conectar',exporto:'exportar',ecualizo:'ecualizar',automatizo:'automatizar',masterizo:'masterizar',guardo:'guardar',ajusto:'ajustar',comprimo:'comprimir',escucho:'escuchar',cambio:'cambiar',cargo:'cargar',importo:'importar',amplio:'ampliar',pongo:'poner',apagar:'silencio',faders:'fader',niveles:'nivel',auriculares:'monitorear',cascos:'monitorear',audifonos:'monitorear',bpm:'tempo',ritmica:'ritmo',claqueta:'metronomo'};
const index = lessons.map(({name,tags,steps})=>[words(name),words(tags),words(steps.join(' '))]);
function match(query,source=index) {
 const tokens=words(query).map(t=>Object.hasOwn(aliases,t)?aliases[t]:t).filter(Boolean);
 const intent=normalize(query);
 const preferred=[
 [/carg.*base|import.*audio/,'m06'],[/borr.*fragmento|duplic.*clip/,'m23'],
 [/reproducir y detener/,'m02'],[/teclas rapidas|atajos/,'m03'],[/comping/,'m18'],[/crossfade/,'m25'],
 [/\bgrid\b|cuadricula/,'m28'],[/overdrive|distorsion|fuzz/,'m41'],[/tremolo|chorus|flanger|phaser/,'m42'],
 [/principio|volver al inicio|vuelvo al inicio|rebobinar/,'m02'],[/deshag|deshac|rehac/,'m04'],
 [/sesion de demo|carg.*demo|abr.*demo/,'m05'],
 [/(tomas|grabaciones).*(anteriores|guardadas|recuperar)|recuper.*tomas/,'m07'],
 [/(color|nombr).*pista|pista.*color/,'m15'],
 [/recort.*(clip|toma)|mov.*clip/,'m21'],[/cort.*silencio/,'m27'],[/cort.*(clip|toma)|divid.*(clip|toma)/,'m22'],
 [/reorden|orden.*(efectos|plugins)/,'m39'],[/envi.*bus/,'m32'],
 [/(eco|delay|reverb).*por pista/,'m43'],[/\bmono\b|\bdim\b/,'m58'],
 [/referencia/,'m60'],[/formato.*export|export.*formato|techo de entrega/,'m64'],
 [/grab.*(guitarra|bajo).*(efecto|ampli|pedal)/,'m11'],
 [/latencia|retraso|desfase/,'m10'],[/sin sonido|no (suena|escucho|se escucha|entra|hay audio)|monitor|eco doble/,'m09'],
 [/conect.*(interfaz|entrada)|interfaz|microfono|entrada [12]/,'m08'],
 [/pedalera|grabar con (el )?amplificador/,'m11'],[/mezcl.*(a mano|sin (ia|ainstein)|manual)/,'m30'],
 [/cuenta previa|metronomo|claqueta/,'m13'],[/punch/,'m17'],[/grabar.*pasadas|loop|bucle/,'m16'],
 [/zoom|agrand|altura de (la )?onda/,'m20'],[/pantalla completa/,'m19'],
 [/silencios|corta.*silencio/,'m27'],[/marcador/,'m29'],[/pistas separadas|stems/,'m63'],
 [/envio|retornos/,'m32'],[/reverb/,'m33'],[/delay|ping pong/,'m34'],
 [/ecualiz.*puntos|^eq$/,'m35'],[/sidechain|llave/,'m38'],[/compr(e|i).*bus/,'m45'],[/compresor|comprimir/,'m37'],
 [/vst/,'m47'],[/wam/,'m46'],[/vca/,'m49'],[/\bbus\b/,'m48'],[/touch|latch|automatiz.*fader/,'m51'],
 [/compar.*referencia/,'m60'],[/limita.*(final|master)/,'m59'],[/diagnostico/,'m62'],[/ruido/,'m56'],
 [/master.*(asist|ainstein)/,'m61'],[/mezcl.*(asist|con ainstein)/,'m55'],
 [/grabar|grabo|grabacion/,'m14']
 ].find(([rx])=>rx.test(intent))?.[1];
 const priority=[
   [/sin (ia|ainstein)|mezcl(ar|o|a) (a mano|manual)/,'mix'],
   [/sin sonido|no (suena|escucho|se escucha|entra|hay audio)|interfaz|microfono|entrada [12]/,'input'],
   [/pedalera|con (el )?amplificador/,'pedal'],
   [/ecualiz|\beq\b/,'eq'],
   [/pantalla completa|agrand|acercar|alejar|altura de (la )?onda/,'edit'],
   [/automatiz/,'auto'],[/pistas separadas|stems|export/,'export'],
   [/compresor|comprimir/,'comp'],[/practica|partitura|musicxml/,'practice'],
   [/grabar|grabo|grabacion/,'record']
 ].find(([rx])=>rx.test(intent))?.[1];
 const scores=source.map((sources,i)=>{
   const score=tokens.reduce((sum,t)=>{
    const rank=sources.findIndex(list=>list.includes(t));
    if(rank>=0)return sum+[8,6,1][rank];
    if(t.length>=5&&sources.slice(0,2).some(list=>list.some(w=>w.startsWith(t.slice(0,-2)))))return sum+3;
    return sum;
   },0);
   const primary = {sesion:'start',mezcla:'mix',grabacion:'record',grabar:"record",mezclar:"mix",editar:"edit",masterizar:"master",exportar:"export",guardar:"start",tomas:"takes",volumen:"mix",pistas:"edit"};
   const specific=source===index&&lessons[i].topic;
   const exactTitle=normalize(source===index?lessons[i].name:sources[0].join(' '))===intent;
   return {score:score+(preferred===(source===index?lessons[i].id:instructions[i]?.id)?30:0)+(specific&&score>0?4:0)+(exactTitle?100:0)+(source===index&&tokens.some(t=>primary[t]===lessons[i].id)?2:0)+(source===index&&priority===lessons[i].id?5:0),i};
 });
 return scores.filter(v=>v.score>0).sort((a,b)=>b.score-a.score).map(v=>v.i);
}

export function setupGuide(UI){
 const $=id=>document.getElementById('guide-'+id);
 const modal=document.getElementById('studio-guide'), video=modal.querySelector('video');
 const question=$('question'), answer=$('answer'), topics=$('topics'), steps=$('steps');
 const all=lessons.map((_,i)=>i);
 let current=0, part=-1, article=-1, manual=[], manualIndex=[];
 let initialized=false;
 const chat=$('chat');
 const say=(who,text,actions=[])=>{
   const message=document.createElement('div');
   message.className=who==='Tú'?'guide-user':'guide-ai';
   const label=document.createElement('b'),copy=document.createElement('p');
   label.textContent=who;copy.textContent=text;message.append(label,copy);
   for(const [title,fn] of actions){
     const button=document.createElement('button');
     button.textContent=title;button.onclick=fn;
     message.append(button);
   }
   chat.append(message);
   while(chat.children.length>40)chat.firstChild.remove();
   chat.scrollTop=chat.scrollHeight;
 };
 function go(topic,title){
   video.pause();
   import('./studio-guide-targets.js?v=117').then(({goTo})=>goTo(topic,title))
   .catch(()=>{answer.textContent='No pude señalar ese control. Sigue los pasos de la guía.';});
 }
 $('go').onclick=()=>{
   const item=detail.hidden?null:manual[article];
   go(item?.topic||topicOf(lessons[current]),item?.title||lessons[current].name);
 };
 $('engineer').onclick=()=>{
   video.pause();modal.close();
   document.getElementById('ai-open').click();
 };
 say('AInstein','Dime qué quieres hacer. Puedes ver el video, leer el manual o pedirme que te muestre el control en Estudio.');
 const tabs=document.createElement('nav');
 tabs.id='guide-tabs';
 tabs.setAttribute('aria-label','Contenido de la guía');
 tabs.innerHTML='<button type="button" id="guide-videos" aria-pressed="true">Videos</button><button type="button" id="guide-manual" disabled aria-pressed="false">Manual</button>';
 topics.before(tabs);
 const detail=document.createElement('article');
 detail.id='guide-detail';detail.hidden=true;
 $('name').parentElement.after(detail);
 function section(isManual){
   tabs.querySelector('#guide-videos').setAttribute('aria-pressed',String(!isManual));
   tabs.querySelector('#guide-manual').setAttribute('aria-pressed',String(isManual));
   detail.hidden=!isManual;
   if(isManual){video.pause();video.hidden=true;}
   steps.hidden=isManual;
   $('tip').hidden=isManual;
   $('repeat').hidden=isManual;

 }
 const lessonFor=m=>videoFor.get(m.title)??lessons.findIndex(l=>l.id===m.topic);
 const manualIds=()=>manual.map((_,i)=>i);
 function read(i) {
   if(!manual[i])return;
   section(true);article=i;
   const item=manual[i],ol=document.createElement('ol');
   $('name').textContent=item.title;
   for(const text of item.steps){
     const li=document.createElement('li');
     li.textContent=text;ol.append(li);
   }
   detail.replaceChildren(ol);
   const link=lessonFor(item);
   if(link!==-1){
     const b=document.createElement('button');
     b.id='guide-related';
     b.textContent='▶  Ver video · '+lessons[link].name;
     b.onclick=()=>{clear();select(link,true);};
     detail.append(b);
   }
   display(manualIds());scrollToActive();detail.scrollTop=0;
   $('prev').disabled=i===0;$('next').disabled=i===manual.length-1;
 }
 $('manual').onclick=()=>{
   const ids=match(question.value,manualIndex);
   const nearest=manual.findIndex(m=>lessonFor(m)===current||(!lessons[current].topic&&m.topic===lessons[current].id));
   read(ids[0]??Math.max(0,nearest));
   if(ids.length)display(ids);
 };
 $('videos').onclick=()=>{
   if(detail.hidden)return;
   clear();select(Math.max(0,lessonFor(manual[article])));
 };
 fetch(new URL('./studio-manual.json?v=115',import.meta.url)).then(res=>{
   if(!res.ok)throw Error('Manual no disponible');
   return res.json();
 }).then(items=>{
   manual=items.filter(m=>m.title&&Array.isArray(m.steps));
   manualIndex=manual.map(m=>[words(m.title),words([m.keywords].flat().join(' ')),words(m.steps.join(' '))]);
   $('manual').disabled=!manual.length;
   $('manual').textContent='Manual · '+manual.length;
   if(modal.open&&question.value)question.oninput();
 }).catch(()=>{$('manual').title='No se pudo cargar el manual. Vuelve a abrir Estudio.';});

 const scrollToActive=()=>{
   const link=topics.querySelector('[aria-current=true]');
   if(!link)return;
   const a=link.getBoundingClientRect(),b=topics.getBoundingClientRect();
   if(a.bottom>b.bottom||a.top<b.top)topics.scrollTop+=a.top-b.top;
   if(a.right>b.right||a.left<b.left)topics.scrollLeft+=a.left-b.left;
 };
 const display=ids=>{
   topics.replaceChildren();
   ids.forEach(i=>{
     const b=document.createElement('button'),num=document.createElement('span');
     num.textContent=String(i+1).padStart(2,'0');
     b.append(num,detail.hidden?(lessons[i].topic?'':'Resumen · ')+lessons[i].name:manual[i].title);
     b.setAttribute('aria-current',String(i===(detail.hidden?current:article)));
     b.onclick=()=>{clear();if(detail.hidden)select(i,true);else read(i);};
     topics.append(b);
   });
 };
 function clear(){question.value='';answer.textContent='';}
 function seek(n){
   const lesson=lessons[current];
   if(lesson.times){video.currentTime=lesson.times[n];play();}
   highlight(n);
 }
 function play(){
   video.play().catch(error=>{
     if(error.name!=='AbortError'&&modal.open)answer.textContent='Pulsa reproducir en el video. También puedes consultar los pasos.';
   });
 }
 function highlight(n){
   if(n===part)return;
   part=n;
   [...steps.children].forEach((b,i)=>b.setAttribute('aria-current',String(i===n)));
   $('tip').textContent=lessons[current].steps[n];
 }
 function select(i,autoplay=false){
   if(i<0||i>=all.length)return;
   section(false);current=i;part=-1;video.pause();
   const lesson=lessons[i], base=new URL('./studio-guide/'+lesson.id,import.meta.url).href;
   $('name').textContent=lesson.name;
   $('prev').disabled=i===0;$('next').disabled=i===all.length-1;
   steps.replaceChildren();
   lesson.steps.forEach((step,n)=>{
     const b=document.createElement('button');
     b.textContent='Paso '+(n+1);b.title=step;b.onclick=()=>seek(n);
     steps.append(b);
   });
   highlight(0);display(all);scrollToActive();
   video.replaceChildren();
   video.hidden=!lesson.times;
   $('repeat').hidden=video.hidden;
   if(video.hidden){video.removeAttribute('src');video.load();return;}
   const track=document.createElement('track');
   track.kind='captions';track.srclang='es';track.label='Español';track.src=base+'.vtt?v=115';track.default=false;
   video.src=base+'.mp4?v=115';video.append(track);video.load();
   if(autoplay)play();
 }
 // Captions are part of the picture in both windowed and fullscreen playback.
 video.onloadedmetadata=()=>{
   if(video.textTracks[0])video.textTracks[0].mode='hidden';
 };
 video.ontimeupdate=()=>{
   if(!detail.hidden)return;
   const times=lessons[current].times;
   if(times)highlight(Math.max(0,times.filter(t=>t<=video.currentTime+.02).length-1));
 };
 video.onerror=()=>{if(video.hasAttribute('src'))answer.textContent='El video no está disponible. Puedes seguir los pasos por escrito.';};
 modal.onkeydown=e=>e.stopPropagation();
 $('close').onclick=()=>modal.close();
 modal.onclose=()=>{video.pause();};
 $('prev').onclick=()=>{clear();if(detail.hidden)select(current-1,true);else read(article-1);};
 $('next').onclick=()=>{clear();if(detail.hidden)select(current+1,true);else read(article+1);};
 $('repeat').onclick=()=>seek(0);
 question.oninput=()=>{
   const ids=match(question.value,detail.hidden?index:manualIndex);
   display(ids.length?ids:detail.hidden?all:manualIds());
   answer.textContent=question.value.trim()&&!ids.length?'Elige un tema o prueba otra palabra.':'';
 };
 $('search').onsubmit=e=>{
   e.preventDefault();
   const text=question.value.trim();
   if(!text)return;
   say('Tú',text);clear();
   const plain=normalize(text);
   const topic=detail.hidden?topicOf(lessons[current]):manual[article].topic;
   if(/^(mostrar|muestrame|donde esta|llevame|quiero verlo|ir al control)( por favor)?$/.test(plain)){
     say('AInstein','Puedes volver a este paso cuando quieras.');
     $('go').click();return;
   }
   if(/^(siguiente|anterior|volver|repite|repetir|y ahora|y despues)( paso)?$/.test(plain)&&detail.hidden){
     const n=/^(siguiente|y )/.test(plain)?part+1:/^(anterior|volver)/.test(plain)?part-1:part;
     if(n>=0&&n<lessons[current].steps.length){const name=lessons[current].name;seek(n);say('AInstein',lessons[current].steps[n],[['Mostrar en Estudio ↗',()=>go(topic,name)]]);}
     else say('AInstein','Llegaste al límite de este video. Elige otra en la lista.');
     return;
   }
   const ids=match(text),articles=match(text,manualIndex);
   if(!detail.hidden&&/^(siguiente|anterior|repite|volver|repetir)/.test(plain)){
     const n=article+(/siguiente/.test(plain)?1:/anterior|volver/.test(plain)?-1:0);
     if(manual[n]){read(n);say('AInstein',manual[n].title);}
     else say('AInstein','Llegaste al límite del manual. Elige otro tema.');
     return;
   }
   if(!ids.length&&!articles.length){
     say('AInstein','No encontré esa función en la guía. Prueba con el nombre del botón o con una tarea, como «grabar una guitarra».');
     display(detail.hidden?all:manualIds());return;
   }
   const item=manual[articles[0]];
   const first=lessons[ids[0]];
   const fromManual=(!detail.hidden&&!/video|demo/.test(plain))||!first||/leer|escrito|en el manual|ver el manual/.test(plain);
   const related=item?lessonFor(item):-1;
   const i=related>=0&&(fromManual||(!first?.topic&&item?.topic===first?.id&&!plain.includes('resumen')))?related:ids[0];
   const l=lessons[i];
   const exact=manual.findIndex(v=>v.title===l?.name);
   const m=fromManual?articles[0]:exact>=0?exact:articles.find(n=>manual[n].topic===topicOf(l))??manual.findIndex(v=>v.topic===topicOf(l));
   const guide=manual[m];
   if(fromManual&&guide)read(m);
   else if(l)select(i,true);
   const actions=[];
   if(l)actions.push(['▶ '+l.name,()=>select(i,true)]);
   if(guide)actions.push(['Leer · '+guide.title,()=>read(m)]);
   actions.push(['Mostrar en Estudio ↗',()=>go(guide?.topic||topicOf(l)||topic,guide?.title)]);
   const firstStep=guide&&guide.topic===topicOf(l)?guide.steps[0]:l?.steps[0]||guide.steps[0];
   say('AInstein',firstStep,actions);
 };
 return (fromAI=false)=>{
   if(modal.open)return;
   clear();
   modal.showModal();modal.scrollTop=0;
   video.muted=!!(UI.rec||UI.playing);
   if(!initialized||fromAI){
     const mode=document.body.dataset.view;
     const id=fromAI?'ai':mode==='all'?'start':mode;
     select(Math.max(0,lessons.findIndex(l=>topicOf(l)===id)));
     initialized=true;
   }else{
     display(detail.hidden?all:manualIds());scrollToActive();
   }
   chat.scrollTop=chat.scrollHeight;
   if(video.muted)answer.textContent='La sesión sigue activa. El video empieza en silencio.';
 };
}


