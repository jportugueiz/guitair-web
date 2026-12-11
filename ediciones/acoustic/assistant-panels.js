import {VoiceRecognition,parsePerformanceCommand,createPerformanceOrders,normalizeSpokenCommand} from './voice.js';

export function mountKnowledgePanel({sg,notify}){
  const $=id=>document.getElementById(id),scope=$('ainstein-scope'),topics=$('ainstein-topic');
  $('ainstein-version').textContent=`AInstein ${sg.version} · guitarra ${sg.knowledgeVersion} · ${sg.stats.topics} fichas / ${sg.stats.parameters} controles / ${sg.stats.terms} términos ES–EN`;
  for(const category of [...sg.categories,'General'])scope.add(new Option(category==='General'?'Biblioteca general':category,category));
  function render(hits){
    const target=$('ainstein-result');target.replaceChildren();target.hidden=false;
    const notice=document.createElement('p');notice.textContent='Consulta local · sin modificar audio. Biblioteca revisada '+sg.stats.reviewed+'.';target.append(notice);
    if(!hits.length){const p=document.createElement('p');p.textContent='No tengo una ficha pertinente. Prueba una palabra técnica o explora los temas; no voy a inventar la respuesta.';target.append(p);}
    for(const hit of hits){
      const entry=document.createElement('article'),title=document.createElement('h3'),text=document.createElement('p'),source=document.createElement('small');
      title.textContent=hit.titulo;text.textContent=hit.text.replace(/\[([^\]]+)\]\(https:\/\/[^)]+\)/g,'$1');source.textContent=`${hit.category||'Referencia'} · ${hit.archivo}. ${hit.authority}`;
      entry.append(title,text,source);
      const editorLinks = {
        toma_posicion: ['#microfonos', 'Abrir micrófonos y toma'],
        buscar_timbre: ['#buscar-sonido', 'Abrir buscador de sonido'],
        calibrar_instrumento: ['#instrumento', 'Abrir instrumento de entrada'],
      };
      const destination = editorLinks[hit.clave];
      if (destination) {
        const link = document.createElement('a');
        [link.href, link.textContent] = destination;
        link.onclick = event => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && location.hash === destination[0]) {
            event.preventDefault();
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          }
        };
        entry.append(link);
      }
      if(hit.sources?.length){const links=document.createElement('p');links.className='knowledge-sources';for(const item of hit.sources){const a=document.createElement('a');a.textContent=item.title;a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}entry.append(links);}
      target.append(entry);
    }
  }
  function refresh(){topics.replaceChildren();for(const topic of sg.topics(scope.value==='General'?'':scope.value))topics.add(new Option(topic.category+' · '+topic.title,topic.id));}
  refresh();scope.addEventListener('change',refresh);
  const query=text=>{try{render(sg.query(text,{category:scope.value}));}catch(e){notify(e.message,'error');}};
  $('ainstein-query').addEventListener('click',()=>query($('assistant-text').value));
  $('ainstein-read').addEventListener('click',()=>{try{render([sg.read(topics.value)]);}catch(e){notify(e.message,'error');}});
  $('ainstein-state').addEventListener('click',()=>{try{render([sg.inspect()]);}catch(e){notify(e.message,'error');}});
  return {query};
}

export function mountVoicePanel({store,audio,propose,approveProposal,cancelProposal,query,notify}){
  const $=id=>document.getElementById(id);let pending=false,sectionScope=null;
  const orders=createPerformanceOrders({store,audio,getSectionScope:()=>sectionScope});
  const status=(text,listening)=>{if(!listening){orders.cancel();pending=false;$('voice-proposal').hidden=true;}$('voice-status').textContent=text;$('voice-listen').textContent=listening?'Detener escucha':'Escuchar orden';$('voice-listen').setAttribute('aria-pressed',String(listening));};
  const cancelPending=()=>{orders.cancel();pending=false;$('voice-proposal').hidden=true;};
  const approve=()=>{if(pending){orders.approve();cancelPending();notify('Orden de escenario aplicada.','success');}else approveProposal();};
  function heard(text){
    $('voice-transcript').textContent='Entendí: '+text;
    try{
      const order=parsePerformanceCommand(text);
      if(order?.action==='listen-stop'){recognition.stop();return {ok:true,action:'listen-stop'};}
      if(order?.action==='confirm'){approve();return {ok:true,action:'confirm'};}
      if(order?.action==='cancel'){cancelPending();cancelProposal();status('Orden descartada.',Boolean(recognition.recognition));return {ok:true,action:'cancel'};}
      cancelPending();cancelProposal();
      if(order){cancelProposal();cancelPending();const proposal=orders.prepare(order);pending=true;$('voice-controls').open=true;$('voice-proposal-text').textContent=proposal.description+' · di «confirmar cambio» o aprueba aquí.';$('voice-proposal').hidden=false;return {ok:true,action:'prepared'};}
      $('assistant-text').value=text;
      if(/^(?:[¿¡]?\s*)?(?:que|qué|como|cómo|cual|cuál|explica|ensena|enseña|estado|what|how|explain)(?:\s|$)/iu.test(text)){query(text);return;}
      propose(normalizeSpokenCommand(text));
    }catch(e){notify(e.message,'error');$('voice-status').textContent=e.message;return {ok:false,error:e.message};}
  }
  const recognition=new VoiceRecognition({onText:heard,onStatus:status});
  if(!recognition.supported){$('voice-listen').disabled=true;status('Reconocimiento no disponible aquí. Usa Chrome/Edge compatible o las órdenes por texto.',false);}
  $('voice-listen').addEventListener('click',async()=>{
    if(recognition.recognition){recognition.stop();return;}
    try{
      const local=$('voice-mode').value==='local';
      if(!local&&!$('voice-consent').checked)throw new Error('Autoriza el servicio del navegador o elige reconocimiento local.');
      await recognition.start({local,lang:$('voice-language').value});
    }catch(e){status(e.message,false);notify(e.message,'error');}
  });
  $('voice-install').addEventListener('click',async()=>{
    recognition.stop();const button=$('voice-install');button.disabled=true;
    try{status('Preparando el paquete de español del navegador…',false);await recognition.installLocal($('voice-language').value);status('Español local preparado. Pulsa Escuchar orden.',false);}
    catch(e){status(e.message,false);notify(e.message,'error');}finally{button.disabled=false;}
  });
  $('voice-approve').addEventListener('click',()=>{try{approve();}catch(e){cancelPending();notify(e.message,'error');}});
  $('voice-cancel').addEventListener('click',cancelPending);
  const stop=()=>{recognition.stop();cancelPending();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);
  for(const id of ['voice-mode','voice-language','voice-consent'])$(id).addEventListener('change',stop);
  return {cancelPending,handle:heard,beginDemo(ids){recognition.stop();cancelPending();cancelProposal();sectionScope=[...ids];$('voice-listen').disabled=true;},endDemo(){cancelPending();sectionScope=null;$('voice-listen').disabled=!recognition.supported;}};
}
