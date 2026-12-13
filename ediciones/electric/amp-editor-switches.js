// Interruptores y perillas propios de cada ampli en el editor (Twin Reverb AB763 y Bassman 5F6-A).
// Cada control lleva una explicación corta. Las perillas se giran arrastrando en vertical
// (Shift: ajuste fino) o con las flechas; se muestran en la escala 0–10 del panel original.
export const AMP_SWITCHES={
 6:{title:'Twin Reverb · AB763',controls:[
  {kind:'choice',key:'twin_channel',label:'Canal',options:[[0,'Normal'],[1,'Vibrato']],help:'Vibrato activa la reverb y el vibrato.'},
  {kind:'switch',key:'twin_bright_normal',label:'Bright · Normal',help:'Realza los agudos a bajo volumen.'},
  {kind:'switch',key:'twin_bright_vibrato',label:'Bright · Vibrato',help:'Realza los agudos a bajo volumen.'},
  {kind:'knob',key:'twin_reverb',label:'Reverb',channel:['twin_channel',1],help:'Muelle Accutronics del propio Twin (canal Vibrato).'},
  {kind:'knob',key:'twin_speed',label:'Speed',channel:['twin_channel',1],help:'Velocidad del vibrato, de 3 a 11 Hz.'},
  {kind:'knob',key:'twin_intensity',label:'Intensity',channel:['twin_channel',1],help:'Profundidad del vibrato óptico; en 0 está apagado.'}
 ]},
 3:{title:'Bassman 5F6-A · canales',controls:[
  {kind:'choice',key:'bassman_channel',label:'Entrada',options:[[0,'Ajuste anterior'],[1,'Normal'],[2,'Bright'],[3,'Puenteados']],help:'Puenteados: los dos canales a la vez, mezclados con sus volúmenes.'},
  {kind:'knob',key:'bassman_normal_volume',label:'Volumen Normal',channel:['bassman_channel',1],help:'Canal Normal: más cuerpo y graves.'},
  {kind:'knob',key:'bassman_bright_volume',label:'Volumen Bright',channel:['bassman_channel',2],help:'Canal Bright: más brillo con el volumen bajo; al máximo suena como el Normal.'}
 ]}
};
// Perilla de la cara del ampli («Ganancia») que pasa a ser el volumen del canal elegido.
export function switchedGainKey(type,params){
 if(type===3&&params.bassman_channel>0)return params.bassman_channel===1?'bassman_normal_volume':'bassman_bright_volume';
 return null;
}
export function mountAmpSwitches(host,{store,catalog,apply,status,onRelayout}){
 const box=document.createElement('section');box.className='ae-switches';box.hidden=true;
 box.setAttribute('aria-label','Interruptores y perillas del ampli');host.append(box);
 let type=-1,controls=[],refreshers=[];
 const fmt=v=>(Math.round(v*100)/10).toLocaleString('es',{minimumFractionDigits:1,maximumFractionDigits:1});
 function needsChannel(def,changes){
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
  if(def.kind==='knob')needsChannel(def,changes);
  if(Object.keys(changes).every(k=>store.params[k]===changes[k]))return;
  const relayout=Object.keys(changes).some(k=>k==='bassman_channel');
  apply(changes,catalog.specs[def.key].label);
  if(relayout)onRelayout?.();
 }
 function knob(def){
  const spec=catalog.specs[def.key],wrap=document.createElement('div');wrap.className='ae-sw-knob';
  const dial=document.createElement('button');dial.type='button';dial.className='ae-mini-knob';dial.setAttribute('role','slider');
  dial.setAttribute('aria-label',def.label);dial.setAttribute('aria-valuemin','0');dial.setAttribute('aria-valuemax','10');
  dial.dataset.parameter=def.key;
  dial.title=def.label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas o rueda para un paso · doble clic para restablecer';
  const value=document.createElement('output'),name=document.createElement('span');name.textContent=def.label;
  let pointer=null,previous=0,target=0,frame=0;
  const flush=()=>{frame=0;try{set(def,target);}catch(e){status(e.message);}};
  dial.onpointerdown=e=>{if(e.button!==0||pointer!==null)return;e.preventDefault();dial.focus({preventScroll:true});dial.setPointerCapture(e.pointerId);pointer=e.pointerId;previous=e.clientY;target=Number(store.params[def.key]);dial.classList.add('ae-turning');
   window.addEventListener('pointerup',outside,true);
   window.addEventListener('pointercancel',outside,true);
   window.addEventListener('blur',blur);
  };
  const turn=v=>dial.style.setProperty('--turn',((v-spec.min)/(spec.max-spec.min)*270-135)+'deg');
  dial.onpointermove=e=>{if(pointer!==e.pointerId)return;const travel=e.shiftKey?1440:240;target=Math.max(spec.min,Math.min(spec.max,target+(previous-e.clientY)*(spec.max-spec.min)/travel));previous=e.clientY;turn(target);if(!frame)frame=requestAnimationFrame(flush);};
  const stop=e=>{if(pointer!==e.pointerId)return;cancelAnimationFrame(frame);pointer=null;flush();turn(Number(store.params[def.key]));dial.classList.remove('ae-turning');
   window.removeEventListener('pointerup',outside,true);
   window.removeEventListener('pointercancel',outside,true);
   window.removeEventListener('blur',blur);
  };
  const outside=e=>{if(!dial.contains(e.target))stop(e);};
  const blur=()=>stop({pointerId:pointer});
  dial.onpointerup=e=>{dial.onpointermove(e);stop(e);};
  dial.onpointercancel=dial.onlostpointercapture=stop;
  const adjust=v=>{try{set(def,v);}catch(e){status(e.message);}};
  dial.onwheel=e=>{if(!e.deltaY)return;e.preventDefault();adjust(Number(store.params[def.key])-Math.sign(e.deltaY)*spec.step);};
  dial.ondblclick=e=>{e.preventDefault();adjust(def.key.startsWith('twin_')?0:(spec.min+spec.max)/2);};
  dial.onkeydown=e=>{const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
   if(e.key in steps){e.preventDefault();adjust(Number(store.params[def.key])+steps[e.key]*spec.step);}
   else if(e.key==='Home'||e.key==='End'){e.preventDefault();adjust(e.key==='Home'?spec.min:spec.max);}};
  wrap.append(dial,name,value);
  const help=document.createElement('small');help.textContent=def.help;wrap.append(help);
  refreshers.push(()=>{const v=Number(store.params[def.key]);if(pointer===null)turn(v);
   dial.setAttribute('aria-valuenow',String(Math.round(v*100)/10));dial.setAttribute('aria-valuetext',fmt(v));value.textContent=fmt(v);
   const [key,want]=def.channel||[];wrap.classList.toggle('ae-sw-idle',Boolean(def.channel)&&key==='twin_channel'&&store.params[key]!==want);});
  return wrap;
 }
 function toggle(def){
  const wrap=document.createElement('label');wrap.className='ae-sw-switch';
  const input=document.createElement('input');input.type='checkbox';input.setAttribute('role','switch');
  const name=document.createElement('span');name.textContent=def.label;
  const help=document.createElement('small');help.textContent=def.help;
  input.onchange=()=>{try{set(def,input.checked);}catch(e){status(e.message);input.checked=Boolean(store.params[def.key]);}};
  const pivot=document.createElement('i');pivot.className='ae-pivot';pivot.innerHTML='<b><i></i></b>';pivot.setAttribute('aria-hidden','true');
  wrap.append(input,pivot,name,help);
  refreshers.push(()=>{input.checked=Boolean(store.params[def.key]);
   if(def.key.startsWith('twin_bright_')){
    const vibrato=def.key==='twin_bright_vibrato',inactive=store.params.twin_channel!==(vibrato?1:0);
    wrap.classList.toggle('ae-sw-idle',inactive);
    help.textContent=inactive?'Se escucha al elegir el canal '+(vibrato?'Vibrato':'Normal')+'.':def.help;
   }});
  return wrap;
 }
 function choice(def){
  const wrap=document.createElement('div');wrap.className='ae-sw-choice';wrap.setAttribute('role','radiogroup');wrap.setAttribute('aria-label',def.label);
  const name=document.createElement('span');name.textContent=def.label;wrap.append(name);
  const row=document.createElement('div');row.className='ae-sw-options';
  const buttons=def.options.map(([value,text])=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('role','radio');
   b.onclick=()=>{try{set(def,value);}catch(e){status(e.message);}};row.append(b);return [value,b];});
  const help=document.createElement('small');help.textContent=def.help;wrap.append(row,help);
  refreshers.push(()=>{for(const [value,b] of buttons)b.setAttribute('aria-checked',String(store.params[def.key]===value));});
  return wrap;
 }
 function show(nextType){
  type=nextType;box.dataset.model=String(type);refreshers=[];box.replaceChildren();
  const table=AMP_SWITCHES[type];
  controls=(table?.controls||[]).filter(def=>catalog.specs[def.key]);
  box.hidden=!controls.length;if(!controls.length)return;
  const title=document.createElement('h3');title.textContent=table.title;box.append(title);
  const grid=document.createElement('div');grid.className='ae-sw-grid';
  for(const def of controls)grid.append(def.kind==='knob'?knob(def):def.kind==='switch'?toggle(def):choice(def));
  box.append(grid);refresh();
 }
 function refresh(){for(const r of refreshers)r();}
 store.subscribe?.(()=>{if(!box.hidden)refresh();});
 return {show,refresh};
}
