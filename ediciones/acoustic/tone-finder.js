export function mountToneFinder(parent,{edition,ids,apply,getParams,restore,stopDemo,playDemo}){
 const box=document.createElement('details');box.className='tone-find';
 box.innerHTML=`<summary>Buscar sonido por audio</summary><p>Elige un fragmento donde se escuche bien el instrumento. Comparamos su timbre con configuraciones medidas en esta pedalera.</p>
 <div class="ae-tools"><label>Archivo de referencia <input type="file" accept=".wav,.mp3,.mp2,.mpe,.mpeg,.mpg,.m4a,.ogg,.flac,audio/*"></label>
 <label>Desde <input class="tf-start" type="number" min="0" step=".1" value="0"> s</label><label>Duración <select class="tf-length"><option>4</option><option selected>8</option><option>16</option><option>30</option></select> s</label>
 <button class="tf-analyze" disabled>Analizar fragmento</button></div><audio controls preload="none" hidden></audio><p class="tf-status" role="status"></p><button type="button" hidden class="tf-original">Volver al sonido original</button><div class="tf-results"></div>`;
 parent.insertAdjacentElement('beforebegin',box);
 const el=s=>box.querySelector(s),msg=v=>el('.tf-status').textContent=v;
 let buffer=null,url='',worker=null,token=0,filename='',retained=null;
 const player=el('audio'),back=el('.tf-original');
 let snapshot=null;
 back.onclick=async()=>{
  if(!snapshot)return;
  const buttons=[back,...el('.tf-results').querySelectorAll('button')];
  buttons.forEach(v=>v.disabled=true);
  try{
   player.pause();stopDemo();await restore(snapshot);snapshot=null;back.hidden=true;
   msg('Has vuelto a tu sonido original.');await playDemo();
  }catch(e){msg(e.message);}finally{buttons.forEach(v=>v.disabled=false);}
 };
 player.addEventListener('play',()=>stopDemo());
 player.addEventListener('timeupdate',()=>{if(player.currentTime>=Number(el('.tf-start').value)+Number(el('.tf-length').value))player.pause();});
 function reset(){token++;worker?.terminate();worker=null;el('.tf-results').replaceChildren();el('.tf-analyze').disabled=!buffer;}
 el('input[type=file]').onchange=async e=>{
  buffer=null;retained=null;reset();const n=token,file=e.target.files[0];const player=el('audio');player.pause();player.hidden=true;player.removeAttribute('src');if(url)URL.revokeObjectURL(url);
  if(!file)return;
  if(file.size>80*1024*1024){msg('Selecciona un fragmento de menos de 80 MB.');return;}
  msg('Leyendo el audio en este equipo…');filename=file.name.replace(/\.[^.]+$/,'').slice(0,48);
  try{const ctx=new OfflineAudioContext(1,1,48000);const decoded=await ctx.decodeAudioData(await file.arrayBuffer());if(token!==n)return;
   if(decoded.duration<.25)throw Error('Selecciona al menos un cuarto de segundo de audio.');
   buffer=decoded;url=URL.createObjectURL(file);player.src=url;player.hidden=false;
   el('.tf-start').value=0;el('.tf-start').max=Math.max(0,buffer.duration-.25).toFixed(2);el('.tf-analyze').disabled=false;msg('Archivo listo · '+buffer.duration.toFixed(1)+' s.');
  }catch(err){if(token===n)msg('No se pudo decodificar el audio. Prueba con WAV o MP3. '+(err.message||''));}
 };
 el('.tf-start').onchange=()=>{if(buffer){reset();el('audio').currentTime=Math.max(0,Math.min(buffer.duration,Number(el('.tf-start').value)));}};
 el('.tf-length').onchange=reset;
 el('.tf-analyze').onclick=()=>{
  if(!buffer)return;reset();const n=token,start=Math.round(Number(el('.tf-start').value)*48000);
  if(!Number.isFinite(start)||start<0||start>buffer.length-12000){msg('El inicio debe dejar al menos 0,25 s de audio.');return;}
  const count=Math.min(buffer.length-start,Number(el('.tf-length').value)*48000),samples=new Float32Array(count);
  // Preserve a usable reference even if a stereo track contains opposite polarity.
  let best=null,bestPower=-1;for(let c=0;c<buffer.numberOfChannels;c++){const v=buffer.getChannelData(c);let p=0;for(let i=0;i<count;i+=16)p+=v[start+i]**2;if(p>bestPower){bestPower=p;best=v;}}
  samples.set(best.subarray(start,start+count));el('.tf-analyze').disabled=true;msg('Comparando el fragmento con el catálogo de esta edición…');
  const w=new Worker(new URL('./tone-worker.js?v=acoustic-56',import.meta.url),{type:'module'});worker=w;
  const finish=()=>{w.terminate();if(worker===w)worker=null;el('.tf-analyze').disabled=false;};
  w.onerror=()=>{if(n===token){finish();msg('No se pudo abrir el analizador.');}};
  w.onmessage=({data})=>{if(n!==token)return;finish();if(data.error){msg(data.error);return;}
   retained=data.matches;const close=retained.length>1&&retained[1].score-retained[0].score<.45;
   const identification=retained[0]?.identification;
   if(identification?.uncertain)msg('Identificación incierta. '+identification.reasons.join(' ')+' Escucha las alternativas o prueba una frase con más notas.');
   else if(identification)msg('La primera propuesta es compatible con este fragmento. Escucha los tres ajustes para compararlos.');
   else msg((retained[0]?.score>7?'El fragmento difiere bastante de las referencias medidas. ':close?'Hay varios ajustes cercanos. ':'')+'Compara las propuestas al tocar. La interpretación, la mezcla, la pantalla y la microfonía también afectan el resultado.');
   for(const [i,m] of retained.entries()){
    const row=document.createElement('section'),name=document.createElement('strong');
    name.textContent=(i+1)+'. '+m.name;
    row.append(name);
    for(const [index,p] of m.auditions.entries()){
     const option=document.createElement('p'),button=document.createElement('button');
     const letter=String.fromCharCode(65+index);
     button.textContent='Escuchar '+letter;
     button.setAttribute('aria-label',button.textContent+' · '+m.name);
     button.onclick=async()=>{
      const buttons=[back,...el('.tf-results').querySelectorAll('button')];
      buttons.forEach(v=>v.disabled=true);
      try{
       player.pause();stopDemo();snapshot??=getParams();back.hidden=false;await apply(m.id,p,filename);await playDemo();
       msg('Escuchando '+m.name+' · ajuste '+letter+' con la toma real de la pedalera.');
      }catch(e){msg(e.message);}finally{buttons.forEach(v=>v.disabled=false);}
     };
     option.append(button,' · Ganancia '+p.amp_gain+' / 12 · Tono '+Math.round(p.amp_tone*100)+' % · Graves '+p.low_db+' dB · Medios '+p.mid_db+' dB · Agudos '+p.high_db+' dB');
     row.append(option);
    }
    el('.tf-results').append(row);
   }
  };
  w.postMessage({samples,edition,ids},[samples.buffer]);
 };
 return {close(){snapshot=null;back.hidden=true;el('audio').pause();if(worker){reset();msg('Análisis detenido.');}}};
}
