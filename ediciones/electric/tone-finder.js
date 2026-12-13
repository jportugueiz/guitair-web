// Panel «Buscar sonido por audio». Analiza un fragmento con el motor real de la pedalera
// (Workers + WebAssembly) y propone 2–3 cadenas con PROBAR (A/B en vivo, reversible) y CARGAR.
const CSS=`#amp-editor .tf-bar{display:flex;align-items:center;gap:10px;margin:6px 0}#amp-editor .tf-bar progress{flex:1;height:10px}
#amp-editor .tf-results section.tf-probing{border-color:#e0b25a;box-shadow:0 0 0 1px #e0b25a inset}
#amp-editor .tf-score{float:right;font-weight:700;color:#9fe0b8}#amp-editor .tf-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#amp-editor .tf-actions button{font-weight:700}#amp-editor .tf-warn{color:#e0b25a}#amp-editor .tf-results ul{margin:4px 0 0 16px;padding:0;font-size:12.5px;line-height:1.45}
#amp-editor .tf-chain{color:#c5d4db}#amp-editor .tf-differ li{color:#f0c9a0}#amp-editor .tf-match li{color:#a8d8bd}
#amp-editor .tf-calib{border-top:1px solid #33454f;margin-top:10px;padding-top:8px}#amp-editor .tf-calib ul{margin:4px 0 0 16px;padding:0;font-size:12.5px;line-height:1.45}`;
const CAB={ref:'gabinete nominal del modelo',sim0:'gabinete 1×12 abierto',sim1:'gabinete 2×12',sim2:'gabinete 4×12 cerrado',none:'sin gabinete (directo)'};
const fmt=(v,d=1)=>Number(v).toFixed(d).replace('.',',');
export function mountToneFinder(parent,{edition,ids,names={},apply,stopDemo,playDemo,getParams,restore,engine=null}){
 if(!document.getElementById('tf-style')){const s=document.createElement('style');s.id='tf-style';s.textContent=CSS;document.head.append(s);}
 const box=document.createElement('details');box.className='tone-find';
 box.innerHTML=`<summary>Buscar sonido por audio</summary><p>Elige un fragmento donde se escuche bien el instrumento. AInstein lo analiza y busca en el motor real de esta pedalera el ampli, los ajustes y los efectos que más se le parecen. Todo se procesa en este equipo.</p>
 <div class="ae-tools"><label>Archivo de referencia <input type="file" accept=".wav,.mp3,.mp2,.mpe,.mpeg,.mpg,.m4a,.ogg,.flac,audio/*"></label>
 <label>Desde <input class="tf-start" type="number" min="0" step=".1" value="0"> s</label><label>Duración <select class="tf-length"><option>4</option><option selected>8</option><option>16</option><option>30</option></select> s</label>
 <button class="tf-analyze" disabled>Analizar fragmento</button></div><audio controls preload="none" hidden></audio>
 <div class="tf-bar" hidden><progress max="1" value="0"></progress><button type="button" class="tf-cancel">Cancelar</button></div>
 <p class="tf-status" role="status"></p><div class="tf-warnings"></div><div class="tf-results"></div>
 <div class="tf-calib" hidden><strong>Calibra con tu guitarra</strong><p>Toca 10–20 s con tu guitarra conectada directa (DI, sin efectos, con la pastilla que vas a usar). AInstein ajusta el nivel de entrada (máximo +6 dB), la EQ y, si tu toma tiene ruido, una puerta de ruido suave, para que el preset suene igual con tu guitarra.</p>
 <div class="ae-tools"><label>Tu toma DI <input class="tf-di" type="file" accept=".wav,.mp3,.m4a,.ogg,.flac,audio/*"></label><label>Opción <select class="tf-calopt"></select></label><button type="button" class="tf-calrun" disabled>Calibrar</button></div>
 <div class="tf-calout"></div></div>
 <div class="tf-revert" hidden><button type="button" class="tf-original">Volver al sonido original</button></div>`;
 parent.insertAdjacentElement('beforebegin',box);
 const el=s=>box.querySelector(s),msg=v=>el('.tf-status').textContent=v;
 let buffer=null,url='',worker=null,token=0,filename='',results=null,refAudio=null,snapshot=null,probing=-1,ab=null,actx=null,userDI=null,calibrated=null;
 const player=el('audio');
 player.addEventListener('play',()=>{stopDemo();stopAB();});
 player.addEventListener('timeupdate',()=>{if(player.currentTime>=Number(el('.tf-start').value)+Number(el('.tf-length').value))player.pause();});
 function busy(on){el('.tf-bar').hidden=!on;el('.tf-analyze').disabled=on||!buffer;}
 function reset(){token++;worker?.terminate();worker=null;busy(false);el('.tf-results').replaceChildren();el('.tf-warnings').replaceChildren();stopAB();results=null;calibrated=null;el('.tf-calout').replaceChildren();el('.tf-calib').hidden=true;publish();}
 el('.tf-cancel').onclick=()=>{if(worker){reset();msg('Análisis cancelado.');}};
 el('input[type=file]').onchange=async e=>{
  buffer=null;reset();const n=token,file=e.target.files[0];player.pause();player.hidden=true;player.removeAttribute('src');if(url)URL.revokeObjectURL(url);
  if(!file)return;
  if(file.size>80*1024*1024){msg('Selecciona un fragmento de menos de 80 MB.');return;}
  msg('Leyendo el audio en este equipo…');filename=file.name.replace(/\.[^.]+$/,'').slice(0,48);
  try{const ctx=new OfflineAudioContext(1,1,48000);const decoded=await ctx.decodeAudioData(await file.arrayBuffer());if(token!==n)return;
   if(decoded.duration<2)throw Error('Selecciona al menos dos segundos de audio.');
   buffer=decoded;url=URL.createObjectURL(file);player.src=url;player.hidden=false;
   el('.tf-start').value=0;el('.tf-start').max=Math.max(0,buffer.duration-2).toFixed(2);el('.tf-analyze').disabled=false;msg('Archivo listo · '+fmt(buffer.duration)+' s.');
  }catch(err){if(token===n)msg('No se pudo decodificar el audio. Prueba con WAV o MP3. '+(err.message||''));}
 };
 el('.tf-start').onchange=()=>{if(buffer){reset();player.currentTime=Math.max(0,Math.min(buffer.duration,Number(el('.tf-start').value)));}};
 el('.tf-length').onchange=reset;
 // Mono: suma media; si los canales están en contrafase, el canal más fuerte.
 function takeFragment(){
  const start=Math.round(Number(el('.tf-start').value)*48000);
  if(!Number.isFinite(start)||start<0||start>buffer.length-96000)throw Error('El inicio debe dejar al menos 2 s de audio.');
  const count=Math.min(buffer.length-start,Number(el('.tf-length').value)*48000),x=new Float32Array(count);
  const ch=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c).subarray(start,start+count));
  let side=null,stereo=null;
  if(ch.length>1){stereo=[ch[0].slice(),ch[1].slice()];let m=0,s=0,pl=0,pr=0;for(let i=0;i<count;i++){const a=ch[0][i],b=ch[1][i];m+=(a+b)**2;s+=(a-b)**2;pl+=a*a;pr+=b*b;}
   side=10*Math.log10((s+1e-12)/(m+1e-12));
   if(side>0){x.set(pl>=pr?ch[0]:ch[1]);}else for(let i=0;i<count;i++)x[i]=.5*(ch[0][i]+ch[1][i]);}
  else x.set(ch[0]);
  return {x,side,stereo};
 }
 el('.tf-analyze').onclick=()=>{
  if(!buffer)return;reset();const n=token;let frag;
  try{frag=takeFragment();}catch(e){msg(e.message);return;}
  refAudio=frag.x.slice();busy(true);el('.tf-bar progress').value=0;msg('Preparando el análisis…');
  const w=new Worker(new URL('./tone-worker.js?v=pickup-79',import.meta.url),{type:'module'});worker=w;
  const finish=()=>{w.terminate();if(worker===w)worker=null;busy(false);};
  w.onerror=e=>{if(n===token){finish();msg('No se pudo abrir el analizador. '+(e.message||''));}};
  w.onmessage=({data})=>{if(n!==token)return;
   if(data.type==='progress'){el('.tf-bar progress').value=data.value;msg(data.text+' '+Math.round(data.value*100)+' %');return;}
   finish();
   if(data.type==='error'){msg(data.error);return;}
   show(data);
  };
  const current=getParams?.()||null;
  w.postMessage({type:'analyze',samples:frag.x,side:frag.side,stereo:frag.stereo,edition,ids,names,current,engine},[frag.x.buffer,...(frag.stereo?frag.stereo.map(c=>c.buffer):[])]);
 };
 function chainText(o){
  const p=o.params,eq=[['Graves',p.low_db],['Medios',p.mid_db],['Agudos',p.high_db]].filter(([,v])=>v).map(([k,v])=>k+' '+(v>0?'+':'')+fmt(v)+' dB');
  return `Ganancia ${fmt(p.amp_gain)} / 12 · Tono ${Math.round(p.amp_tone*100)} % · ${CAB[o.cab]||CAB.none}`+(eq.length?' · EQ: '+eq.join(', '):'')+(p.input_gain_db?` · Entrada ${p.input_gain_db>0?'+':''}${fmt(p.input_gain_db)} dB`:'')+(p.gate_enabled?' · Puerta de ruido':'')+(p.lp_hz&&p.lp_hz<12000?` · Corte ${fmt(p.lp_hz/1000)} kHz`:'');
 }
 function show(data){
  results=data;
  const warn=el('.tf-warnings');warn.replaceChildren();
  for(const w of data.warnings){const p=document.createElement('p');p.className='tf-warn';p.textContent='Aviso: '+w.text;warn.append(p);}
  if(data.mixture&&data.mode!=='mix'){const p=document.createElement('p');p.className='tf-warn';p.textContent='El fragmento parece una mezcla densa: la confianza baja. Si puedes, elige un pasaje donde la guitarra o el bajo suenen solos.';warn.append(p);}
  if(data.mode==='mix'){const p=document.createElement('p');p.className='tf-warn';p.textContent='Con una canción completa la estimación es menos segura que con la guitarra sola. Después, calibra el preset con tu guitarra (abajo).';warn.append(p);}
  msg(`Listo en ${fmt(data.ms/1000)} s. Pulsa PROBAR para oír cada opción con el nivel compensado. CARGAR la deja aplicada para guardarla como preset. El parecido es una estimación: tu instrumento y tu forma de tocar también cuentan.`);
  const sc=data.options.map(o=>o.score);
  if(sc.length>1&&Math.abs(sc[0]-sc[1])<=2){const p=document.createElement('p');p.className='tf-same';p.textContent=sc.length>2&&Math.abs(sc[0]-sc[2])<=2?'Las tres opciones suenan prácticamente igual con este fragmento: elige por el carácter (cómo responde al tocar fuerte o suave).':'Las opciones 1 y 2 suenan prácticamente igual con este fragmento: elige por el carácter (cómo responde al tocar fuerte o suave).';warn.append(p);}
  const list=el('.tf-results');list.replaceChildren();
  data.options.forEach((o,i)=>{
   const s=document.createElement('section');s.dataset.option=String(i);
   const h=document.createElement('strong');h.textContent=`${i+1}. ${o.name}`;
   const sc=document.createElement('span');sc.className='tf-score';sc.textContent=o.score+' % de parecido';sc.title='Estimación de parecido; nunca es una garantía.';
   const chain=document.createElement('p');chain.className='tf-chain';chain.textContent=chainText(o)+(o.effects.length?' · Efectos: '+o.effects.join(' · '):' · Sin efectos de tiempo');
   const m=document.createElement('ul');m.className='tf-match';if(o.explain.match.length){const li=document.createElement('li');li.textContent='Coincide: '+o.explain.match.join(', ')+'.';m.append(li);}
   const d=document.createElement('ul');d.className='tf-differ';for(const t of o.explain.differ){const li=document.createElement('li');li.textContent=t;d.append(li);}
   const act=document.createElement('div');act.className='tf-actions';
   const probe=document.createElement('button');probe.type='button';probe.className='tf-probe';probe.textContent='PROBAR';probe.setAttribute('aria-label','Probar opción '+(i+1)+' · '+o.name);
   const load=document.createElement('button');load.type='button';load.className='tf-load';load.textContent='CARGAR';load.setAttribute('aria-label','Cargar opción '+(i+1)+' · '+o.name);
   const abb=document.createElement('button');abb.type='button';abb.className='tf-ab';abb.textContent='A/B con la referencia';
   probe.onclick=()=>api.probe(i);load.onclick=()=>api.load(i);abb.onclick=()=>toggleAB(i,abb);
   act.append(probe,load,abb);s.append(sc,h,chain,m,d,act);list.append(s);
  });
  const sel=el('.tf-calopt');sel.replaceChildren(...data.options.map((o,i)=>{const op=document.createElement('option');op.value=String(i);op.textContent=`${i+1}. ${o.name}`;return op;}));
  el('.tf-calib').hidden=edition!=='electric';el('.tf-calrun').disabled=!userDI;
  publish();
 }
 // ---------- calibra con tu guitarra ----------
 el('.tf-di').onchange=async e=>{
  userDI=null;el('.tf-calrun').disabled=true;const file=e.target.files[0];if(!file)return;
  try{const ctx=new OfflineAudioContext(1,1,48000),dec=await ctx.decodeAudioData(await file.arrayBuffer());
   if(dec.duration<6)throw Error('Toca al menos 6 s (mejor 10–20 s).');
   const n=Math.min(dec.length,20*48000),x=new Float32Array(n),c0=dec.getChannelData(0);x.set(c0.subarray(0,n));
   userDI=x;el('.tf-calrun').disabled=!results;msg(`Tu toma está lista · ${fmt(n/48000)} s${dec.duration>20?' (se usan los primeros 20 s)':''}.`);
  }catch(err){msg('No se pudo leer tu toma. '+(err.message||''));}
 };
 el('.tf-calrun').onclick=()=>api.calibrate(Number(el('.tf-calopt').value)).catch(()=>{});
 function calibrate(i){
  const o=results?.options[i];if(!o||!userDI)return Promise.reject(Error('Falta la opción o tu toma DI.'));
  return new Promise((ok,fail)=>{
   const n=++token;busy(true);el('.tf-bar progress').value=0;msg('Midiendo tu guitarra…');
   const w=new Worker(new URL('./tone-worker.js?v=pickup-79',import.meta.url),{type:'module'});worker=w;
   const finish=()=>{w.terminate();if(worker===w)worker=null;busy(false);};
   w.onerror=e=>{finish();msg('No se pudo abrir el analizador. '+(e.message||''));fail(e);};
   w.onmessage=({data})=>{if(n!==token)return;
    if(data.type==='progress'){el('.tf-bar progress').value=data.value;msg(data.text);return;}
    finish();
    if(data.type==='error'){msg(data.error);fail(Error(data.error));return;}
    calibrated={index:i,id:o.id,name:o.name+' · calibrado a tu guitarra',params:data.params,effects:o.effects,cab:o.cab,report:data};showCalib();publish();ok(calibrated);
   };
   w.postMessage({type:'calibrate',edition,params:o.params,samples:userDI.slice(),engine});
  });
 }
 function showCalib(){
  const c=calibrated,r=c.report,out=el('.tf-calout');out.replaceChildren();
  const h=document.createElement('p');h.className='tf-chain';h.textContent=`${c.name}: `+chainText(c);
  const ul=document.createElement('ul');
  const items=[`Entrada ${r.inGain>0?'+':''}${fmt(r.inGain)} dB (tu toma: ${fmt(r.stats.user.level)} dBFS de nivel, ${r.stats.user.snr===null?'sin pausas para medir el ruido':'ruido a '+fmt(r.stats.user.snr,0)+' dB de la señal'}).`,
   r.gate?`Puerta de ruido suave: umbral ${r.gate.gate_threshold_db} dBFS, atenuación máxima ${r.gate.gate_range_db} dB.`:'Sin puerta de ruido: tu toma está limpia.',
   `EQ: graves ${fmt(r.params.low_db)} · medios ${fmt(r.params.mid_db)} · agudos ${fmt(r.params.high_db)} dB · corte de agudos ${fmt(r.lp/1000)} kHz.`,
   `Diferencia con el sonido buscado: ${fmt(r.distance.before,2)} → ${r.distance.after===null?'–':fmt(r.distance.after,2)} dB. Energía por encima de 6 kHz: ${fmt(r.high.before)} → ${r.high.after===null?'–':fmt(r.high.after)} dB (objetivo ${fmt(r.high.edition)}).`,...r.notes];
  for(const t of items){const li=document.createElement('li');li.textContent=t;ul.append(li);}
  const act=document.createElement('div');act.className='tf-actions';
  const probe=document.createElement('button');probe.type='button';probe.className='tf-calprobe';probe.textContent='PROBAR calibrado';probe.onclick=()=>api.probeCalibrated().catch(()=>{});
  const load=document.createElement('button');load.type='button';load.className='tf-calload';load.textContent='CARGAR calibrado';load.onclick=()=>api.loadCalibrated().catch(()=>{});
  act.append(probe,load);out.append(h,ul,act);
  msg('Preset calibrado a tu guitarra. Pulsa PROBAR para oírlo o CARGAR para dejarlo aplicado.');
 }
 function mark(){el('.tf-results').querySelectorAll('section').forEach(s=>s.classList.toggle('tf-probing',Number(s.dataset.option)===probing));el('.tf-revert').hidden=probing<0;}
 async function guard(fn){const buttons=[...box.querySelectorAll('.tf-actions button,.tf-original,.tf-calrun')];buttons.forEach(b=>b.disabled=true);try{return await fn();}catch(e){msg(e.message||String(e));throw e;}finally{buttons.forEach(b=>b.disabled=false);}}
 const api={
  get results(){return results;},
  async probe(i){const o=results?.options[i];if(!o)throw Error('No hay una opción '+(i+1)+'.');
   return guard(async()=>{player.pause();stopAB();
    if(probing<0)snapshot=getParams?.()||null;
    await apply(o.id,snapshot?{...o.params,input_gain_db:snapshot.input_gain_db}:o.params,filename,{probe:true});probing=i;mark();publish();
    try{await playDemo();}catch{}
    msg(`Probando la opción ${i+1} (${o.name}) con el nivel compensado. Pulsa «Volver al sonido original» para deshacer.`);});},
  async restore(){if(probing<0||!snapshot)return;return guard(async()=>{await restore(snapshot);probing=-1;snapshot=null;mark();publish();try{await playDemo();}catch{}msg('Has vuelto a tu sonido original.');});},
  async load(i){const o=results?.options[i];if(!o)throw Error('No hay una opción '+(i+1)+'.');
   return guard(async()=>{player.pause();stopAB();await apply(o.id,snapshot?{...o.params,input_gain_db:snapshot.input_gain_db}:o.params,filename,{probe:false});probing=-1;snapshot=null;mark();publish();
    msg(`Opción ${i+1} cargada: ${o.name}. Ya puedes guardarla como preset con «Guardar y cerrar».`);});},
  get probing(){return probing;},
  get calibrated(){return calibrated;},
  calibrate(i,samples){if(samples)userDI=samples instanceof Float32Array?samples:Float32Array.from(samples);return calibrate(i);},
  async probeCalibrated(){const c=calibrated;if(!c)throw Error('Primero calibra una opción.');
   return guard(async()=>{player.pause();stopAB();if(probing<0)snapshot=getParams?.()||null;await apply(c.id,c.params,filename,{probe:true});probing=c.index;mark();publish();try{await playDemo();}catch{}
    msg(`Probando ${c.name}. Pulsa «Volver al sonido original» para deshacer.`);});},
  async loadCalibrated(){const c=calibrated;if(!c)throw Error('Primero calibra una opción.');
   return guard(async()=>{player.pause();stopAB();await apply(c.id,c.params,filename,{probe:false});probing=-1;snapshot=null;mark();publish();
    msg(`${c.name} cargado. Ya puedes guardarlo como preset con «Guardar y cerrar».`);});},
 };
 el('.tf-original').onclick=()=>api.restore().catch(()=>{});
 function publish(){window.guitairToneFinder=api;window.dispatchEvent(new CustomEvent('guitair-tone-results',{detail:{results,probing,calibrated}}));}
 // A/B a igual sonoridad (LUFS) entre la referencia y la opción renderizada por el motor.
 function stopAB(){if(ab){for(const s of ab.src)try{s.stop();}catch{}ab.btn.textContent='A/B con la referencia';ab=null;}}
 async function toggleAB(i,btn){
  if(ab&&ab.i===i){ab.side=1-ab.side;const t=actx.currentTime;ab.g[0].gain.setTargetAtTime(ab.side?0:ab.k[0],t,.02);ab.g[1].gain.setTargetAtTime(ab.side?ab.k[1]:0,t,.02);btn.textContent=ab.side?'Oyendo B: opción · pulsa para A':'Oyendo A: referencia · pulsa para B';return;}
  stopAB();stopDemo();player.pause();actx??=new AudioContext();await actx.resume();
  const o=results.options[i],target=-20,mk=(x)=>{const b=actx.createBuffer(1,x.length,48000);b.copyToChannel(x,0);return b;};
  const bufs=[mk(refAudio),mk(o.audio)],k=[10**((target-results.refLufs)/20),10**((target-o.audioLufs)/20)];
  const g=k.map(()=>actx.createGain()),src=bufs.map((b,j)=>{const s=actx.createBufferSource();s.buffer=b;s.loop=true;s.connect(g[j]).connect(actx.destination);return s;});
  g[0].gain.value=k[0];g[1].gain.value=0;src.forEach(s=>s.start());ab={i,btn,src,g,k,side:0};btn.textContent='Oyendo A: referencia · pulsa para B';
 }
 publish();
 return {close(){probing=-1;snapshot=null;mark();player.pause();stopAB();if(worker){reset();msg('Análisis detenido.');}},api};
}
