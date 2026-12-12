// Interruptores y perillas propios de cada ampli en el editor.
// Cada control tiene una explicación corta. Los que llevan «at» (o «spots») se dibujan como
// interruptores físicos sobre la imagen del ampli, en el marco de referencia 360 × 180 de
// amp-editor-layouts.js; todos aparecen además en la lista del panel «Ampli».
// Las perillas se giran arrastrando en vertical (Shift: ajuste fino) o con las flechas y se
// muestran en la escala 0–10 del panel original. Ningún control cambia el motor: solo escriben
// los parámetros que el motor ya expone.
export const AMP_SWITCHES={
 6:{title:'Twin Reverb AB763',controls:[
  {kind:'choice',key:'twin_channel',label:'Canal',short:'CANAL',at:[180,63],options:[[0,'Normal'],[1,'Vibrato']],help:'Vibrato: el canal con reverb y vibrato; un poco más fuerte y brillante.'},
  {kind:'switch',key:'twin_bright_normal',label:'Bright · Normal',short:'BRIGHT',at:[150,37],help:'Bright del canal Normal: más brillo, sobre todo con el volumen bajo.'},
  {kind:'switch',key:'twin_bright_vibrato',label:'Bright · Vibrato',short:'BRIGHT',at:[232,37],help:'Bright del canal Vibrato: más brillo, sobre todo con el volumen bajo.'},
  {kind:'knob',key:'twin_reverb',label:'Reverb',channel:['twin_channel',1],help:'Muelle Accutronics del propio Twin (canal Vibrato).'},
  {kind:'knob',key:'twin_speed',label:'Speed',channel:['twin_channel',1],help:'Velocidad del vibrato, de 3 a 11 Hz.'},
  {kind:'knob',key:'twin_intensity',label:'Intensity',channel:['twin_channel',1],help:'Profundidad del vibrato óptico; en 0 está apagado.'}
 ]},
 3:{title:'Bassman 5F6-A',controls:[
  {kind:'choice',key:'bassman_channel',label:'Entrada',short:'ENTRADA',at:[180,17],options:[[0,'Ajuste anterior'],[1,'Normal'],[2,'Bright'],[3,'Puenteados']],help:'Puenteados: los dos canales a la vez, mezclados con sus volúmenes.'},
  {kind:'knob',key:'bassman_normal_volume',label:'Volumen Normal',channel:['bassman_channel',1],help:'Canal Normal: más cuerpo y graves.'},
  {kind:'knob',key:'bassman_bright_volume',label:'Volumen Bright',channel:['bassman_channel',2],help:'Canal Bright: más brillo con el volumen bajo; al máximo suena como el Normal.'}
 ]},
 4:{title:'1959 Super Lead',controls:[
  {kind:'choice',key:'marshall_channel',label:'Canal',short:'CANAL',at:[318,86],jacks:{1:[310,120],2:[325,120]},options:[[0,'Ajuste anterior'],[1,'I · High Treble'],[2,'II · Normal']],help:'Enchufa en I (High Treble) para más brillo y mordida, o en II (Normal) para un sonido más grave y redondo.'}
 ]},
 5:{title:'AC30 Top Boost',controls:[
  {kind:'choice',key:'vox_tremolo',label:'Vibrato y trémolo',short:'VIB · TREM',at:[215,22],options:[[0,'Apagado'],[1,'Trémolo 1'],[2,'Trémolo 2'],[3,'Trémolo 3'],[4,'Vibrato 1'],[5,'Vibrato 2'],[6,'Vibrato 3']],help:'Selector de seis posiciones: trémolo (sube y baja el volumen) o vibrato (ondula la afinación), en tres velocidades.'}
 ]},
 7:{title:'OR120',controls:[
  {kind:'switch',key:'orange_fac_enabled',label:'FAC',short:'FAC',at:[300,70],help:'Control FAC de 1974: recorta graves en seis pasos; la perilla FAC elige el paso.'}
 ]},
 9:{title:'Loudbox Mini BT',controls:[
  {kind:'switch',key:'fishman_phase',label:'Fase',short:'FASE',at:[78,58],help:'Invierte la fase para reducir acoples con el ampli cerca.'}
 ]},
 10:{title:'AC-60',controls:[
  {kind:'switch',key:'roland_space',label:'SPACE',short:'SPACE',at:[329,92],help:'Chorus estéreo SPACE: abre la acústica a los lados.'}
 ]},
 11:{title:'B-15N',controls:[
  {kind:'switch',key:'b15_interstage_enabled',label:'Previo 1968',short:'1968',at:[255,42],help:'Previo de 1968 con los conmutadores Ultra.'},
  {kind:'switch',key:'b15_ultra_lo',label:'Ultra Lo',short:'ULTRA LO',at:[168,70],requires:['b15_interstage_enabled',true,'Ultra Lo actúa con el previo de 1968: se ha encendido el previo.'],help:'Ultra Lo: graves más profundos con los medios recortados.'},
  {kind:'switch',key:'b15_ultra_hi',label:'Ultra Hi',short:'ULTRA HI',at:[222,70],requires:['b15_interstage_enabled',true,'Ultra Hi actúa con el previo de 1968: se ha encendido el previo.'],help:'Ultra Hi: realza los agudos para más definición.'}
 ]},
 12:{title:'SVT-CL',controls:[
  {kind:'switch',key:'svt_ultra_hi',label:'Ultra Hi',short:'ULTRA HI',at:[103,72],requires:['svt_controls_enabled',true,'Ultra Hi actúa con los controles del SVT-CL: se han activado.'],help:'Ultra Hi: realza los agudos para más definición.'},
  {kind:'choice',key:'svt_mid_frequency',label:'Frecuencia de medios',short:'MID FREQ',at:[40,116],requires:['svt_controls_enabled',true,'La frecuencia de medios actúa con los controles del SVT-CL: se han activado.'],options:[[0,'220 Hz'],[1,'450 Hz'],[2,'800 Hz'],[3,'1600 Hz'],[4,'3000 Hz']],help:'Elige dónde actúa la perilla de medios, de 220 Hz a 3 kHz.'}
 ]},
 13:{title:'DB 751',controls:[
  {kind:'switch',key:'aguilar_deep',label:'Deep',short:'DEEP',at:[150,63],help:'Deep: más graves profundos.'},
  {kind:'switch',key:'aguilar_bright',label:'Bright',short:'BRIGHT',at:[186,63],help:'Bright: más brillo y ataque.'}
 ]}
};
AMP_SWITCHES[15]=AMP_SWITCHES[12];AMP_SWITCHES[25]=AMP_SWITCHES[13];
// Perilla de la cara del ampli («Ganancia») que pasa a ser el volumen del canal elegido.
export function switchedGainKey(type,params){
 if(type===3&&params.bassman_channel>0)return params.bassman_channel===1?'bassman_normal_volume':'bassman_bright_volume';
 return null;
}
const pct=([x,y])=>({left:x/3.6+'%',top:y/1.8+'%'});
export function mountAmpSwitches(host,{store,catalog,apply,status,onRelayout,stage=null,hint=null}){
 const box=document.createElement('section');box.className='ae-switches';box.hidden=true;
 box.setAttribute('aria-label','Interruptores y perillas del ampli');host.append(box);
 const empty=document.createElement('p');empty.className='ae-sw-empty';host.append(empty);
 let type=-1,controls=[],refreshers=[];
 const fmt=v=>(Math.round(v*100)/10).toLocaleString('es',{minimumFractionDigits:1,maximumFractionDigits:1});
 const say=def=>{if(hint)hint(def.label+' · '+def.help);};
 function needsChannel(def,changes){
  if(def.requires){const [key,value,msg]=def.requires;if(store.params[key]!==value){changes[key]=value;status(msg);}}
  if(!def.channel)return;
  const [key,value]=def.channel,current=store.params[key];
  // Reverb, Speed e Intensity solo existen en el canal Vibrato; los volúmenes eligen su canal
  // si el Bassman está en el ajuste anterior (en puenteados se mantiene).
  if(key==='twin_channel'&&current!==value){changes[key]=value;status('Reverb y vibrato están en el canal Vibrato: se ha elegido ese canal.');}
  if(key==='bassman_channel'&&current===0){changes[key]=value;}
 }
 function set(def,value){
  const spec=catalog.specs[def.key];if(!spec)return;
  if(def.kind==='knob')value=Math.max(spec.min,Math.min(spec.max,Math.round(value/spec.step)*spec.step));
  const changes={[def.key]:def.kind==='switch'?Boolean(value):Number(Number(value).toFixed(4))};
  // Encender un conmutador que depende de otra etapa la enciende; apagarlo no toca la etapa.
  if(def.kind==='knob'||def.kind==='choice'||changes[def.key]===true)needsChannel(def,changes);
  if(Object.keys(changes).every(k=>store.params[k]===changes[k]))return;
  const relayout=Object.keys(changes).some(k=>k==='bassman_channel');
  apply(changes,catalog.specs[def.key].label);
  if(relayout)onRelayout?.();
 }
 const guard=(def,fn)=>(...a)=>{try{fn(...a);}catch(e){status(e.message);}refresh();};
 function knob(def){
  const spec=catalog.specs[def.key],wrap=document.createElement('div');wrap.className='ae-sw-knob';
  const dial=document.createElement('button');dial.type='button';dial.className='ae-mini-knob';dial.setAttribute('role','slider');
  dial.setAttribute('aria-label',def.label);dial.setAttribute('aria-valuemin','0');dial.setAttribute('aria-valuemax','10');
  dial.title=def.label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas para un paso';
  const value=document.createElement('output'),name=document.createElement('span');name.textContent=def.label;
  let pointer=null,previous=0,target=0,frame=0;
  const flush=()=>{frame=0;try{set(def,target);}catch(e){status(e.message);}};
  dial.onpointerdown=e=>{if(e.button!==0||pointer!==null)return;e.preventDefault();dial.setPointerCapture(e.pointerId);pointer=e.pointerId;previous=e.clientY;target=Number(store.params[def.key]);dial.classList.add('ae-turning');};
  dial.onpointermove=e=>{if(pointer!==e.pointerId)return;const travel=e.shiftKey?1440:240;target=Math.max(spec.min,Math.min(spec.max,target+(previous-e.clientY)*(spec.max-spec.min)/travel));previous=e.clientY;if(!frame)frame=requestAnimationFrame(flush);};
  const stop=e=>{if(pointer!==e.pointerId)return;cancelAnimationFrame(frame);flush();pointer=null;dial.classList.remove('ae-turning');};
  dial.onpointerup=stop;dial.onpointercancel=stop;
  dial.onfocus=dial.onmouseenter=()=>say(def);
  dial.onkeydown=e=>{const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
   if(e.key in steps){e.preventDefault();set(def,Number(store.params[def.key])+steps[e.key]*spec.step);}
   else if(e.key==='Home'||e.key==='End'){e.preventDefault();set(def,e.key==='Home'?spec.min:spec.max);}};
  wrap.append(dial,name,value);
  const help=document.createElement('small');help.textContent=def.help;wrap.append(help);
  refreshers.push(()=>{const v=Number(store.params[def.key]);dial.style.setProperty('--turn',((v-spec.min)/(spec.max-spec.min)*270-135)+'deg');
   dial.setAttribute('aria-valuenow',fmt(v));value.textContent=fmt(v);
   const [key,want]=def.channel||[];wrap.classList.toggle('ae-sw-idle',Boolean(def.channel)&&key==='twin_channel'&&store.params[key]!==want);});
  return wrap;
 }
 const idleOf=def=>def.key.startsWith('twin_bright_')?store.params.twin_channel!==(def.key==='twin_bright_vibrato'?1:0)
  :def.requires?store.params[def.requires[0]]!==def.requires[1]:false;
 function toggle(def){
  const wrap=document.createElement('label');wrap.className='ae-sw-switch';
  const input=document.createElement('input');input.type='checkbox';input.setAttribute('role','switch');
  const name=document.createElement('span');name.textContent=def.label;
  const help=document.createElement('small');help.textContent=def.help;
  input.onchange=()=>{try{set(def,input.checked);}catch(e){status(e.message);input.checked=Boolean(store.params[def.key]);}};
  input.onfocus=()=>say(def);
  wrap.append(input,name,help);
  refreshers.push(()=>{input.checked=Boolean(store.params[def.key]);wrap.classList.toggle('ae-sw-idle',idleOf(def));});
  return wrap;
 }
 function choice(def){
  const wrap=document.createElement('div');wrap.className='ae-sw-choice';wrap.setAttribute('role','radiogroup');wrap.setAttribute('aria-label',def.label);
  const name=document.createElement('span');name.textContent=def.label;wrap.append(name);
  const row=document.createElement('div');row.className='ae-sw-options';
  const buttons=def.options.map(([value,text])=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('role','radio');
   b.onclick=()=>{try{set(def,value);}catch(e){status(e.message);}};b.onfocus=()=>say(def);row.append(b);return [value,b];});
  const help=document.createElement('small');help.textContent=def.help;wrap.append(row,help);
  refreshers.push(()=>{for(const [value,b] of buttons)b.setAttribute('aria-checked',String(store.params[def.key]===value));});
  return wrap;
 }
 // ---- interruptores físicos sobre la imagen del ampli ----
 let layer=null;
 function physical(def){
  if(def.kind==='switch'){
   const b=document.createElement('button');b.type='button';b.className='ae-phys ae-phys-toggle';b.setAttribute('role','switch');
   b.setAttribute('aria-label',def.label);b.dataset.help=def.help;b.title=def.label+' · '+def.help;Object.assign(b.style,pct(def.at));
   b.innerHTML='<span class="ae-phys-plate" aria-hidden="true"><i class="ae-phys-lever"></i><i class="ae-phys-led"></i></span><span class="ae-phys-cap" aria-hidden="true"></span>';
   b.querySelector('.ae-phys-cap').textContent=def.short||def.label;
   b.onclick=guard(def,()=>set(def,!store.params[def.key]));b.onfocus=b.onmouseenter=()=>say(def);
   refreshers.push(()=>{const on=Boolean(store.params[def.key]);b.setAttribute('aria-checked',String(on));b.classList.toggle('ae-sw-idle',idleOf(def));});
   return [b];
  }
  if(def.spots){
   const out=[];
   for(const [value,text] of def.options){
    const spot=def.spots[value];if(!spot)continue;
    const b=document.createElement('button');b.type='button';b.className='ae-phys ae-phys-jack';b.setAttribute('role','radio');
    b.setAttribute('aria-label',def.label+' · '+text);b.dataset.help=def.help;b.title=text+' · '+def.help;Object.assign(b.style,pct(spot));
    b.innerHTML='<span class="ae-phys-plate" aria-hidden="true"><i class="ae-phys-plug"></i></span><span class="ae-phys-cap" aria-hidden="true"></span>';
    b.querySelector('.ae-phys-cap').textContent=spot[2]||text;
    b.onclick=guard(def,()=>set(def,value));b.onfocus=b.onmouseenter=()=>say(def);
    refreshers.push(()=>b.setAttribute('aria-checked',String(store.params[def.key]===value)));
    out.push(b);
   }
   return out;
  }
  // Selector giratorio: clic avanza una posición, Mayús+clic retrocede; flechas, Inicio y Fin.
  const n=def.options.length,b=document.createElement('button');b.type='button';b.className='ae-phys ae-phys-rotary';b.setAttribute('role','slider');
  b.setAttribute('aria-label',def.label);b.setAttribute('aria-valuemin','0');b.setAttribute('aria-valuemax',String(n-1));
  b.dataset.help=def.help;b.title=def.label+' · '+def.help+' · clic: siguiente posición, Mayús+clic: anterior';Object.assign(b.style,pct(def.at));
  b.innerHTML='<span class="ae-phys-plate" aria-hidden="true"><i class="ae-phys-head"></i></span><span class="ae-phys-cap" aria-hidden="true"><b></b><em></em></span>';
  b.querySelector('b').textContent=def.short||def.label;
  const lamps=Object.entries(def.jacks||{}).map(([value,spot])=>{const i=document.createElement('i');i.className='ae-phys-jacklamp';i.setAttribute('aria-hidden','true');Object.assign(i.style,pct(spot));i.dataset.value=value;return i;});
  const index=()=>Math.max(0,def.options.findIndex(([v])=>v===store.params[def.key]));
  const go=i=>set(def,def.options[(i+n)%n][0]);
  b.onclick=guard(def,e=>go(index()+(e.shiftKey?-1:1)));b.onfocus=b.onmouseenter=()=>say(def);
  b.onkeydown=e=>{const step={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];
   if(step){e.preventDefault();guard(def,()=>set(def,def.options[Math.max(0,Math.min(n-1,index()+step))][0]))();}
   else if(e.key==='Home'||e.key==='End'){e.preventDefault();guard(def,()=>go(e.key==='Home'?0:n-1))();}};
  refreshers.push(()=>{const i=index();b.setAttribute('aria-valuenow',String(i));b.setAttribute('aria-valuetext',def.options[i][1]);
   b.style.setProperty('--turn',(n>1?-120+240*i/(n-1):0)+'deg');b.querySelector('em').textContent=def.options[i][1];b.classList.toggle('ae-sw-idle',idleOf(def));
   for(const lamp of lamps)lamp.classList.toggle('on',Number(lamp.dataset.value)===store.params[def.key]);});
  return [b,...lamps];
 }
 function show(nextType){
  type=nextType;refreshers=[];box.replaceChildren();layer?.remove();layer=null;
  const table=AMP_SWITCHES[type];
  controls=(table?.controls||[]).filter(def=>catalog.specs[def.key]);
  box.hidden=!controls.length;
  empty.hidden=Boolean(controls.length);empty.textContent='Este ampli no tiene interruptores propios: ajusta su sonido con las perillas de la imagen.';
  if(!controls.length)return;
  const title=document.createElement('h3');title.textContent=table.title+' · interruptores y controles';box.append(title);
  const grid=document.createElement('div');grid.className='ae-sw-grid';
  for(const def of controls)grid.append(def.kind==='knob'?knob(def):def.kind==='switch'?toggle(def):choice(def));
  box.append(grid);
  const onFace=controls.filter(def=>def.at||def.spots);
  if(stage&&onFace.length){
   layer=document.createElement('div');layer.className='ae-phys-layer';
   for(const def of onFace)layer.append(...physical(def));
   stage.append(layer);
  }
  refresh();
 }
 function refresh(){for(const r of refreshers)r();}
 store.subscribe?.(()=>{if(!box.hidden)refresh();});
 return {show,refresh,get physicalCount(){return layer?layer.children.length:0;}};
}
