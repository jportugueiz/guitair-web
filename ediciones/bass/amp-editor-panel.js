// Paneles de control de los amplis (./assets/amp-panels/NN.webp, NN = amp_type; 1 y 2 usan el de Clean).
// Medidas en píxeles de cada imagen (w × h). Medido con análisis de imagen y comprobado girando cada perilla.
//  k: perillas [texto pintado ('' si no lo hay), papel (el mismo que en amp-editor-layouts.js, por orden), x, y, radio, ángulo pintado del puntero (°, 0 = arriba)]
//  t: palancas [texto, parámetro, x, y, semiancho, semialto, la palanca pintada indica «sí»]
//  p: pulsadores de encendido [texto, parámetro, x, y, radio]
//  c: selectores (entradas) [texto, parámetro, valor, x, y, radio]
//  e: pilotos que son interruptores [texto, parámetro, x, y, radio] (encendido o atenuado según el valor)
//  l: luces [x, y, radio x, radio y] (se apagan con el ampli apagado)
//  m: medidores animados: solo la columna de LED del DB 751 (bar: x, y, ancho, alto, segmentos), con su propia imagen.
//     Agujas de los VU en frontVU y panelVU.
export const PANELS={
 0:{"w":1254,"h":190,"k":[["GAIN","gain",442,78,50,-111],["TONE","character",664,78,50,0],["MASTER","master",887,78,50,28]],"t":[],"p":[],"c":[],"e":[],"l":[[1139,85,14,14]],"m":[]},
 3:{"w":911,"h":305,"k":[["GAIN","gain",137,163,49,-105],["BASS","bass",264,163,49,0],["MID","mid",392,163,49,0],["TREBLE","treble",521,163,49,0],["TONE","character",648,163,49,0],["MASTER","master",776,163,49,20]],"t":[],"p":[],"c":[],"e":[],"l":[[836,42,33,13]],"m":[]},
 4:{"w":1254,"h":192,"k":[["","gain",409,90,27,-115],["","bass",525,88,29,0],["","mid",643,88,30,0],["","treble",758,88,29,0],["","presence",875,88,30,0],["","master",991,88,30,20]],"t":[],"p":[],"c":[["INPUT I · High Treble","marshall_channel",1,1115,90,22],["INPUT II · Normal","marshall_channel",2,1172,90,22]],"e":[],"l":[[286,91,21,20]],"m":[]},
 5:{"w":910,"h":306,"k":[["GAIN","gain",124,164,40,0],["BASS","bass",257,164,40,0],["MID","mid",390,164,39,0],["TREBLE","treble",522,164,40,0],["TONE","character",655,165,40,0],["MASTER","master",788,164,39,95]],"t":[],"p":[],"c":[],"e":[],"l":[[814,58,23,12]],"m":[]},
 6:{"w":1254,"h":228,"k":[["","gain",207,84,19,0],["","bass",282,84,19,0],["","mid",355,84,19,0],["","treble",427,84,19,0],["","presence",589,85,19,0],["","reverb",664,84,19,-58],["","master",734,84,19,108],["","lowmid",915,84,19,0],["","highmid",992,83,19,0]],"t":[["BRIGHT · NORMAL","twin_bright_normal",512,95,21,47,true],["BRIGHT · VIBRATO","twin_bright_vibrato",830,92,21,47,true]],"p":[],"c":[],"e":[],"l":[[1070,84,20,20]],"m":[]},
 7:{"w":1246,"h":286,"k":[["","gain",163,162,56,0],["","bass",352,160,55,0],["","treble",536,161,55,0],["","presence",722,161,55,0],["","fac",906,161,55,-142],["","master",1092,162,55,17]],"t":[],"p":[],"c":[],"e":[],"l":[[165,40,22,14],[270,40,22,14],[388,40,26,14],[563,40,22,14]],"m":[]},
 8:{"w":1000,"h":299,"k":[["GAIN","gain",146,154,59,-110],["BASS","bass",293,154,58,0],["MID","mid",435,154,58,0],["TREBLE","treble",575,154,58,0],["TONE","character",716,154,58,0],["MASTER","master",861,154,58,32]],"t":[],"p":[],"c":[],"e":[],"l":[[833,52,16,14]],"m":[]},
 9:{"w":1246,"h":246,"k":[["","gain",374,139,43,-120],["","bass",515,130,36,0],["","mid",659,130,36,0],["","treble",807,130,36,0],["","master",955,131,36,30]],"t":[],"p":[],"c":[],"e":[],"l":[[1163,130,30,30],[221,152,10,11]],"m":[]},
 10:{"w":1165,"h":305,"k":[["GAIN","gain",345,166,47,-95],["BASS","bass",469,164,48,0],["MID","mid",593,164,48,0],["TREBLE","treble",718,166,47,0],["TONE","character",844,164,48,0],["MASTER","master",972,164,48,27]],"t":[],"p":[],"c":[],"e":[],"l":[[1067,56,25,13],[1069,161,24,6]],"m":[]},
 11:{"w":1248,"h":155,"k":[["","gain",240,84,24,-110],["","bass",371,81,25,0],["","b15treble",502,81,24,0],["","presence",634,81,24,0],["","master",765,81,24,50]],"t":[["POWER","amp_enabled",1018,93,15,34,true]],"p":[],"c":[],"e":[],"l":[[943,81,19,18]],"m":[]},
 12:{"w":1249,"h":234,"k":[["","gain",460,134,53,-112],["","bass",624,135,53,0],["","mid",788,134,53,0],["","treble",955,134,54,0],["","master",1123,134,54,15]],"t":[],"p":[],"c":[],"e":[],"l":[[340,92,14,14],[341,133,14,14],[340,173,15,14]],"m":[]},
 13:{"w":1600,"h":449,"k":[["GAIN","gain",470,251,39,-103],["TREBLE","treble",672,251,45,0],["MIDRANGE","lowmid",834,251,45,0],["BASS","bass",999,253,44,0],["MASTER","master",1161,251,45,0]],"t":[],"p":[],"c":[],"e":[["BRIGHT","aguilar_bright",323,217,12],["DEEP","aguilar_deep",323,276,12]],"l":[],"m":[{"kind":"bar","x":1304,"y":177,"w":30,"h":134,"n":13}]},
 14:{"w":1000,"h":298,"k":[["GAIN","gain",147,154,58,-110],["BASS","bass",293,153,58,0],["MID","mid",435,153,60,0],["TREBLE","treble",575,154,58,0],["TONE","character",716,154,58,0],["MASTER","master",861,153,58,32]],"t":[],"p":[],"c":[],"e":[],"l":[[834,51,15,14]],"m":[]},
 15:{"w":1249,"h":234,"k":[["","gain",460,134,53,-112],["","bass",624,134,53,0],["","mid",788,134,53,0],["","treble",956,134,54,0],["","master",1123,134,54,18]],"t":[],"p":[],"c":[],"e":[],"l":[[341,91,14,13],[340,133,16,14],[340,173,16,14]],"m":[]},
 16:{"w":1247,"h":294,"k":[["VOLUME","master",184,206,23,-50],["TREBLE","treble",298,207,25,0],["MIDDLE","mid",412,206,25,0],["BASS","bass",515,207,25,0],["PRESENCE","presence",824,207,25,0],["REVERB","reverb",937,208,25,40]],"t":[["ON / OFF","amp_enabled",1166,214,15,35,true]],"p":[],"c":[],"e":[],"l":[[464,136,16,21],[426,140,13,16],[393,145,10,11],[783,137,15,21],[818,141,13,16],[854,146,11,12],[1067,211,22,22]],"m":[]},
 17:{"w":1247,"h":200,"k":[["","gain",343,100,35,-60],["","bass",503,100,35,0],["","mid",648,99,36,0],["","treble",793,99,36,0],["","presence",934,99,36,0],["","master",1077,99,35,45]],"t":[["POWER","amp_enabled",149,102,14,31,true]],"p":[],"c":[],"e":[],"l":[[217,101,20,20]],"m":[]},
 18:{"w":1242,"h":175,"k":[["","gain",245,85,28,-55],["","bass",348,85,28,0],["","lowmid",451,85,28,0],["","mid",554,85,28,0],["","highmid",656,85,27,0],["","treble",752,85,27,0],["","presence",846,85,27,0],["","master",940,85,27,30]],"t":[["POWER","amp_enabled",146,86,12,24,true]],"p":[],"c":[],"e":[],"l":[[147,41,15,14],[1160,83,28,29],[1019,89,22,12]],"m":[]},
 19:{"w":1250,"h":247,"k":[["GAIN","gain",187,135,41,0],["BASS","bass",311,137,33,0],["MID","mid",423,137,32,0],["TREBLE","treble",845,138,32,0],["REVERB","reverb",974,136,34,0],["MASTER","master",1115,132,45,30]],"t":[],"p":[],"c":[],"e":[],"l":[],"m":[]},
 20:{"w":234,"h":310,"k":[["VOLUME","master",98,51,22,0],["TONE","character",129,122,19,0],["PRESENCE","presence",159,183,20,0],["REVERB","reverb",182,251,20,0]],"t":[["I / O","amp_enabled",174,77,12,26,true]],"p":[],"c":[],"e":[],"l":[[167,36,11,10]],"m":[]},
 21:{"w":1254,"h":180,"k":[["GAIN","gain",243,79,31,0],["BASS","bass",378,79,31,0],["MID","mid",513,79,31,0],["TREBLE","treble",645,79,31,0],["PRESENCE","presence",778,79,31,0],["REVERB","reverb",912,78,31,0],["MASTER","master",1042,76,32,25]],"t":[["POWER","amp_enabled",1176,99,13,29,true]],"p":[],"c":[],"e":[],"l":[[1176,50,13,13]],"m":[]},
 22:{"w":519,"h":305,"k":[["GAIN","gain",59,82,24,0],["BASS","bass",150,80,25,0],["LOW MID","lowmid",233,79,24,0],["HIGH MID","highmid",313,79,24,0],["TREBLE","treble",389,80,25,0],["MASTER","master",470,80,24,0]],"t":[],"p":[],"c":[],"e":[],"l":[[463,220,16,16]],"m":[]},
 23:{"w":1244,"h":249,"k":[["GAIN","gain",212,137,42,-68],["BASS","bass",377,142,38,28],["LOW MID","lowmid",503,142,38,28],["HIGH MID","highmid",627,142,38,29],["TREBLE","treble",750,142,39,29],["BLEND","blend",901,141,39,33],["MASTER","master",1063,138,55,57]],"t":[["POWER","amp_enabled",1185,143,14,31,true]],"p":[],"c":[],"e":[],"l":[[1187,71,16,16]],"m":[]},
 24:{"w":1254,"h":243,"k":[["GAIN","gain",234,122,40,-81],["BASS","bass",394,121,40,0],["LOW MID","lowmid",552,119,42,0],["HIGH MID","highmid",711,119,43,0],["TREBLE","treble",869,119,43,0],["MASTER","master",1028,122,41,29]],"t":[["POWER","amp_enabled",1173,120,14,31,true]],"p":[],"c":[],"e":[],"l":[],"m":[]},
 25:{"w":1600,"h":449,"k":[["GAIN","gain",470,251,39,-103],["TREBLE","treble",672,251,45,0],["MIDRANGE","lowmid",834,251,45,0],["BASS","bass",999,253,44,0],["MASTER","master",1161,251,45,0]],"t":[],"p":[],"c":[],"e":[["BRIGHT","aguilar_bright",323,217,12],["DEEP","aguilar_deep",323,276,12]],"l":[],"m":[{"kind":"bar","x":1304,"y":177,"w":30,"h":134,"n":13}]},
 26:{"w":1254,"h":168,"k":[["DRIVE","gain",336,74,30,0],["BASS","bass",470,74,30,0],["MID","mid",602,74,30,0],["TREBLE","treble",734,74,30,0],["PRESENCE","presence",876,74,30,0],["MASTER","master",1018,73,30,77]],"t":[],"p":[["POWER","amp_enabled",220,78,18]],"c":[],"e":[],"l":[[221,41,7,7],[220,77,16,16],[1142,55,18,8]],"m":[]},
 27:{"w":1254,"h":168,"k":[["DRIVE","gain",336,74,30,0],["BASS","bass",470,74,30,0],["MID","mid",602,74,30,0],["TREBLE","treble",734,74,30,0],["PRESENCE","presence",876,74,30,0],["MASTER","master",1017,74,30,77]],"t":[],"p":[["POWER","amp_enabled",220,78,18]],"c":[],"e":[],"l":[[221,41,7,7],[220,77,16,16],[1142,55,18,8]],"m":[]},
 28:{"w":1248,"h":274,"k":[["GAIN","gain",123,136,25,0],["BASS","bass",203,136,25,0],["LOW MID","lowmid",279,135,26,0],["HIGH MID","highmid",356,131,29,0],["TREBLE","treble",432,131,29,0],["CONTOUR","character",821,134,26,-69],["PRESENCE","presence",904,137,25,0],["MASTER","master",1060,131,68,78]],"t":[],"p":[],"c":[],"e":[],"l":[[233,11,90,9],[1016,11,95,9],[1171,103,12,12],[1171,135,12,12],[1171,168,12,13]],"m":[]},
 29:{"w":1254,"h":179,"k":[["VOLUME","master",238,76,38,30],["BASS","bass",400,78,36,0],["MID","mid",558,78,36,0],["TREBLE","treble",718,78,36,0],["PRESENCE","presence",878,78,36,0],["REVERB","reverb",1039,76,38,-54]],"t":[],"p":[["POWER","amp_enabled",1172,98,18]],"c":[],"e":[],"l":[[132,92,8,8],[1172,98,16,16],[1172,59,8,7]],"m":[]}
};
PANELS[1]=PANELS[2]=PANELS[0];
// El DB 751 R3 usa el mismo panel que el DB 751 (imagen corregida por el usuario).
// Panel de control bajo la foto del ampli; mide de ancho lo mismo que la foto que tiene encima.
// Perillas: recorte circular de la propia imagen que gira con CSS (el puntero gira, la escala queda fija).
// Palancas, pulsadores y entradas pintados manejan su parámetro; las luces se apagan con el ampli.

// Calibración de las caras a 540 × 270 y de los paneles a 540 px de ancho.
// Eje, punta impresa, semirrecorrido, altura en el centro, color, bus.
const ice='#86ffff', ivory='#ffe9a8', ink='#17222d';
const drive=[[231,122,246,101,25,23,ice,'in'],[326,122,341,101,25,23,ice]];
const frontVU={
 16:[[270,65,289,43,25,23,ink]],
 19:[[257,92,245,76,24,19,ink]],
 21:[[211,60,194,46,16,17,ink,'in'],[323,60,305,46,16,17,ink]],
 22:[[431,86,442,67,29,18,ink]],
 26:drive,27:drive,
 28:[[285,181,301,144,39,39,ice]]
};
const panelVU={
 10:[[74,91,62,68,28,22,'#bc3527']],
 16:[[268,80,238,41,31,43,ivory]],
 19:[[265,81,232,53,32,34,ivory]],
 28:[[265,76,227,46,39,33,ivory]]
};
export function drawAmpMeters(ctx,picture,type,width,height,levels,powered,panel=false){
 const meters=(panel?panelVU:frontVU)[type];
 if(!meters||!picture?.naturalWidth||!picture.complete)return;
 const h=panel?540*height/width:270;
 ctx.save();ctx.scale(width/540,height/h);
 for(const [x,y,tx,ty,sweep,rise,color,bus='out'] of meters){
  // Tapar únicamente la aguja impresa con el cristal contiguo, sin sustituir la escala.
  const dx=tx-x,dy=ty-y,length=Math.hypot(dx,dy),pad=color===ice?2.7:1.6;
  const nx=-dy/length*pad,ny=dx/length*pad;
  ctx.save();ctx.beginPath();
  ctx.moveTo(x+nx,y+ny);ctx.lineTo(tx+nx,ty+ny-1);
  ctx.lineTo(tx-nx,ty-ny-1);ctx.lineTo(x-nx,y-ny);ctx.closePath();ctx.clip();
  ctx.drawImage(picture,2.2*nx,2.2*ny,540,h);
  ctx.globalAlpha=.5;ctx.drawImage(picture,-2.2*nx,-2.2*ny,540,h);ctx.restore();
  const db=20*Math.log10(Math.max(1e-6,levels[bus]||0));
  const u=powered?Math.max(0,Math.min(1,(db+60)/54)):0;
  const offset=(2*u-1)*sweep;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+offset,y-rise+rise*.24*(2*u-1)**2);
  ctx.lineWidth=2.2;ctx.strokeStyle=color===ink?'#ffffff55':'#04081299';ctx.stroke();
  ctx.lineWidth=1.35;ctx.strokeStyle=color;ctx.stroke();
 }
 ctx.restore();
}

const SWEEP=300;
// La captura puede perderse antes del primer movimiento, sin lostpointercapture.
export function guardDialDrag(el,id,stop){
 const ac=new AbortController();
 const outside=e=>{if(e.pointerId===id&&!e.composedPath().includes(el))stop();};
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,outside,{capture:true,signal:ac.signal});
 window.addEventListener('blur',stop,{signal:ac.signal});
 return ()=>ac.abort();
}

export function mountAmpPanel(after,{store,catalog,param,set,setRaw,status,show:showValue,level}){
 const box=document.createElement('figure');box.className='ae-panel';box.hidden=true;
 box.setAttribute('aria-label','Panel de control del amplificador');after.after(box);
 const picture=document.createElement('img');picture.alt='';picture.draggable=false;
 const fx=document.createElement('canvas');fx.className='ae-panel-fx';fx.setAttribute('aria-hidden','true');
 box.append(picture,fx);
 let knobs=[],others=[],bars=[],geo=null,frame=0,last=0,heat=1,observer=null;
 const fmt=(v,s)=>Number(Number(v).toFixed(3))+(s.unit?' '+s.unit:'');
 const pct=(v,total)=>v/total*100+'%';
 function crop(el,x,y,hw,hh,src){
  Object.assign(el.style,{backgroundImage:`url("${src}")`,backgroundSize:`${geo.w/(2*hw)*100}% ${geo.h/(2*hh)*100}%`,
   backgroundPosition:`${(x-hw)/(geo.w-2*hw)*100}% ${(y-hh)/(geo.h-2*hh)*100}%`});
 }
 function place(el,x,y,hw,hh){el.dataset.tipSide=x>geo.w*.70?'right':x<geo.w*.30?'left':'center';Object.assign(el.style,{left:pct(x-hw,geo.w),top:pct(y-hh,geo.h),width:pct(2*hw,geo.w),height:pct(2*hh,geo.h)});}
 // Los filtros de corte del EQ de 8 bandas no tienen ganancia ajustable.
 function mareaEq(){
  const el=document.createElement('figcaption');el.className='ae-marea-eq';
  el.innerHTML='<b>EQ compartido de 8 bandas</b><span>LOW MID<small></small></span><span>HIGH MID<small></small></span>';
  const bands=[250,2000].map((hz,i)=>{
   const key='eq8_'+hz+'_db',freq=i?'2 kHz':'250 Hz';
   const text=el.querySelectorAll('small')[i];
   const controls=[after.querySelector('[data-parameter="'+key+'"]'),knobs.find(k=>k.info?.key===key)?.el].filter(Boolean);
   return ()=>{
    const cut=store.params['eq8_'+hz+'_type']>=3;
    text.textContent=freq+(cut?' · Corte':'');
    text.classList.toggle('cut',cut);
    for(const dial of controls)dial.disabled=cut;
   };
  });
  return {el,refresh(){for(const update of bands)update();}};
 }
 function refresh(){
  const params=store.params;
  for(const k of knobs){
   if(!k.info)continue;
   const {key,spec}=k.info,value=k.info.read(params[key],params),v=k.drag??value;
   const angle=((v-spec.min)/(spec.max-spec.min)-.5)*SWEEP;
   k.cap.style.setProperty('--turn',(angle-k.painted)+'deg');
   k.el.style.setProperty('--led-angle',angle+'deg');
   k.el.setAttribute('aria-valuenow',value);
   k.tip.textContent=k.info.label+' · '+fmt(value,spec);
  }
  for(const o of others)o.refresh?.();
 }
 function disabled(el,tip,text){
  const why=(text||'Este control')+': este ampli no tiene este control en el motor de sonido; queda fijo.';
  el.setAttribute('aria-disabled','true');el.classList.add('ae-pk-off');el.title=why;el.setAttribute('aria-label',why);tip.textContent=why;
 }
 function knob([text,role,x,y,r,painted],src){
  const el=document.createElement('button');el.type='button';el.className='ae-pk';el.dataset.role=role;place(el,x,y,r,r);
  const cap=document.createElement('span');cap.className='ae-pk-cap';crop(cap,x,y,r,r,src);
  const tip=document.createElement('span');tip.className='ae-pk-tip';tip.setAttribute('aria-hidden','true');
  el.append(cap,tip);
  const k={el,cap,tip,info:null,drag:null,painted};
  try{k.info=param(role);}catch{k.info=null;}
  if(!k.info){disabled(el,tip,text);return k;}
  const {key,label,spec}=k.info;
  el.dataset.parameter=key;el.setAttribute('role','slider');el.setAttribute('aria-label',label+(text?' ('+text+')':''));
  el.setAttribute('aria-valuemin',spec.min);el.setAttribute('aria-valuemax',spec.max);
  el.title=label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas o rueda para un paso · doble clic: valor por defecto';
  const change=v=>{try{set(k.info,v);}catch(e){status(e.message||String(e));}refresh();showValue(label+' · '+fmt(k.info.read(),spec));};
  el.onfocus=el.onmouseenter=()=>{refresh();showValue(label+' · '+fmt(k.info.read(),spec));};
  let pointer=null,previousY=0,pending=0;
  const flush=()=>{pending=0;change(k.drag);};
  let dispose;
  const stop=()=>{dispose?.();dispose=null;cancelAnimationFrame(pending);pending=0;pointer=null;k.drag=null;el.classList.remove('ae-turning');refresh();};
  el.onpointerdown=e=>{
   if(e.button!==0||pointer!==null)return;
   e.preventDefault();el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);pointer=e.pointerId;dispose=guardDialDrag(el,pointer,stop);previousY=e.clientY;
   k.drag=Number(k.info.read());el.classList.add('ae-turning');
  };
  const move=e=>{
   if(pointer!==e.pointerId)return;
   // La misma escala que las perillas de la foto: todo el recorrido en 240 px (Shift: 1440 px).
   const travel=e.shiftKey?1440:240;
   k.drag=Math.max(spec.min,Math.min(spec.max,k.drag+(previousY-e.clientY)*(spec.max-spec.min)/travel));previousY=e.clientY;
   refresh();if(!pending)pending=requestAnimationFrame(flush);
  };
  el.onpointermove=move;
  el.onpointerup=e=>{if(pointer!==e.pointerId)return;move(e);cancelAnimationFrame(pending);flush();stop();el.releasePointerCapture(e.pointerId);};
  el.onpointercancel=el.onlostpointercapture=e=>{if(pointer===e.pointerId)stop();};
  el.ondblclick=e=>{e.preventDefault();change(spec.default??spec.min);};
  el.onwheel=e=>{e.preventDefault();change(k.info.read()+(e.deltaY<0?1:-1)*spec.step);};
  el.onkeydown=e=>{
   const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
   if(e.key in steps||['Home','End'].includes(e.key)){e.preventDefault();change(e.key==='Home'?spec.min:e.key==='End'?spec.max:k.info.read()+steps[e.key]*spec.step);}
  };
  return k;
 }
 const onOff=(key,v)=>key==='amp_enabled'?(v?'encendido':'apagado'):(v?'sí':'no');
 // Palanca (t) o pulsador (p): cambia un parámetro de sí/no con clic, Espacio o Intro.
 function lever([text,key,x,y,hw,hh,paintedOn],src,push){
  const el=document.createElement('button');el.type='button';el.className=push?'ae-pp':'ae-pt';place(el,x,y,hw,hh);
  const face=document.createElement('span');face.className='ae-pt-face';if(push)crop(face,x,y,hw,hh,src);
  else face.innerHTML='<i class="ae-nut"></i><i class="ae-stem"></i>';
  const tip=document.createElement('span');tip.className='ae-pk-tip';tip.setAttribute('aria-hidden','true');el.append(face,tip);
  const spec=catalog.specs[key];
  if(!spec){
   disabled(el,tip,text);
   return {el};
  }
  const name=(key==='amp_enabled'?'Encendido del amplificador':spec.label)+(text?' ('+text+')':'');
  el.dataset.parameter=key;el.setAttribute('role','switch');el.setAttribute('aria-label',name);
  const o={el,refresh(){const v=Boolean(store.params[key]);el.setAttribute('aria-checked',String(v));
   if(!push)face.dataset.up=String(v===paintedOn);
   tip.textContent=name+' · '+onOff(key,v);el.title=name+' · '+onOff(key,v)+' · clic o Espacio para cambiar';}};
  el.onclick=()=>{try{setRaw({[key]:!store.params[key]},name);}catch(e){status(e.message||String(e));}o.refresh();showValue(name+' · '+onOff(key,store.params[key]));};
  el.onmouseenter=el.onfocus=()=>{o.refresh();showValue(tip.textContent);};
  return o;
 }
 // Piloto pintado que es un interruptor (Bright y Deep del DB 751): se ve encendido o atenuado
 // con un recorte del propio LED; no se dibuja nada encima.
 function led([text,key,x,y,r],src){
  const el=document.createElement('button');el.type='button';el.className='ae-pl';place(el,x,y,r,r);
  const face=document.createElement('span');face.className='ae-pt-face';crop(face,x,y,r,r,src);
  const tip=document.createElement('span');tip.className='ae-pk-tip';tip.setAttribute('aria-hidden','true');el.append(face,tip);
  const spec=catalog.specs[key];
  if(!spec){disabled(el,tip,text);return {el};}
  const name=spec.label.replace(/^DB 751 · /,'')+' ('+text+')';
  el.dataset.parameter=key;el.setAttribute('role','switch');el.setAttribute('aria-label',name);
  const o={el,refresh(){const v=Boolean(store.params[key]);el.setAttribute('aria-checked',String(v));el.classList.toggle('ae-pl-off',!v);
   tip.textContent=name+' · '+(v?'encendido':'apagado');el.title=tip.textContent+' · clic o Espacio para cambiar';}};
  el.onclick=()=>{try{setRaw({[key]:!store.params[key]},name);}catch(e){status(e.message||String(e));}o.refresh();showValue(tip.textContent);};
  el.onmouseenter=el.onfocus=()=>{o.refresh();showValue(tip.textContent);};
  return o;
 }
 // Segmentos de abajo hacia arriba, alimentados por el RMS del ampli.
 function bar(m){
  const el=document.createElement('span');el.className='ae-pbar';el.setAttribute('aria-hidden','true');
  place(el,m.x+m.w/2,m.y+m.h/2,m.w*.70,m.h/2);
  const segments=Array.from({length:m.n},(_,i)=>{
   const led=document.createElement('i');
   led.style.setProperty('--light',i>=m.n-2?'#ff3024':i>=m.n-5?'#ffb000':'#00ff82');
   el.append(led);return led;
  });
  let lit=-1;
  return {el,m,set(t){
   const n=Math.round(Math.max(0,Math.min(1,t))*m.n);
   if(n===lit)return;
   lit=n;el.dataset.lit=n;
   segments.forEach((led,i)=>led.classList.toggle('lit',i<n));
  }};
 }
 // Entrada pintada que elige canal (por ejemplo, las dos entradas del 1959).
 function input([text,key,value,x,y,r]){
  const el=document.createElement('button');el.type='button';el.className='ae-pc';place(el,x,y,r,r);
  const tip=document.createElement('span');tip.className='ae-pk-tip';tip.setAttribute('aria-hidden','true');el.append(tip);
  const spec=catalog.specs[key];
  if(!spec){disabled(el,tip,text);return {el};}
  const name=spec.label+' · '+(spec.choices?.[value]??text);
  el.dataset.parameter=key;el.setAttribute('role','radio');el.setAttribute('aria-label',name);
  const o={el,refresh(){const on=store.params[key]===value;el.setAttribute('aria-checked',String(on));el.classList.toggle('ae-pc-on',on);
   tip.textContent=text+(on?' · elegida':' · clic para elegir');el.title=name+(on?' (elegida)':' · clic para elegir');}};
  el.onclick=()=>{try{setRaw({[key]:value},name);}catch(e){status(e.message||String(e));}o.refresh();showValue(name);};
  el.onmouseenter=el.onfocus=()=>{o.refresh();showValue(name);};
  return o;
 }
  function paint(now){
  frame=0;
  if(box.hidden||!box.isConnected||!box.offsetWidth||!geo)return;
  const dt=Math.min(.1,Math.max(.001,(now-last)/1000));last=Math.max(now,last);
  const powered=Boolean(store.params.amp_enabled);
  heat+=((powered?1:0)-heat)*(1-Math.exp(-dt/(powered?.35:.5)));
  const dpr=Math.min(2,devicePixelRatio||1),cw=Math.round(box.clientWidth*dpr),ch=Math.round(box.clientHeight*dpr);
  if(fx.width!==cw||fx.height!==ch){fx.width=cw;fx.height=ch;}
  const ctx=fx.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cw,ch);ctx.setTransform(cw/geo.w,0,0,ch/geo.h,0,0);
  const type=Number(box.dataset.ampType);
  if(panelVU[type])drawAmpMeters(ctx,picture,type,geo.w,geo.h,level(),powered,true);
  if(bars.length){
   const {out=0}=level?.()||{};
   const t=powered?Math.max(0,Math.min(1,(20*Math.log10(Math.max(out,1e-6))+54)/54)):0;
   for(const b of bars)b.set(t);
  }
  const dark=(1-heat)*.85;
  if(dark>.01)for(const [x,y,rx,ry] of geo.l){
   ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
   const g=ctx.createRadialGradient(0,0,0,0,0,1.3);g.addColorStop(0,`rgba(0,0,0,${dark})`);g.addColorStop(.75,`rgba(0,0,0,${dark*.9})`);g.addColorStop(1,'rgba(0,0,0,0)');
   ctx.fillStyle=g;ctx.fillRect(-1.3,-1.3,2.6,2.6);ctx.restore();
  }
  if(panelVU[type]||bars.length||Math.abs((powered?1:0)-heat)>.003)frame=requestAnimationFrame(paint);
 }
 const wake=()=>{if(!frame&&!box.hidden){last=performance.now();frame=requestAnimationFrame(paint);}};
 store.subscribe(()=>{if(!box.hidden){refresh();wake();}});
 return {
  element:box,
  show(type,base){
   for(const k of [...knobs,...others,...bars])k.el.remove();knobs=[];others=[];bars=[];
   geo=PANELS[type]||null;box.hidden=!geo;if(!geo)return;
   const src=new URL('./assets/amp-panels/'+String(type===1||type===2?0:type).padStart(2,'0')+'.webp',base).href;
   picture.src=src;box.style.aspectRatio=geo.w+'/'+geo.h;box.dataset.ampType=type;
   heat=store.params.amp_enabled?1:0;
   knobs=geo.k.map(spec=>knob(spec,src));
   others=[...geo.t.map(s=>lever(s,src,false)),...geo.p.map(([text,key,x,y,r])=>lever([text,key,x,y,r,r,true],src,true)),...geo.c.map(s=>input(s)),...geo.e.map(s=>led(s,src))];
   if(type===22)others.push(mareaEq());
   bars=geo.m.filter(m=>m.kind==='bar').map(m=>bar(m,src));
   box.append(...bars.map(b=>b.el),...knobs.map(k=>k.el),...others.map(o=>o.el));refresh();wake();
  },
  // El panel mide de ancho exactamente lo mismo que la foto que tiene encima.
  follow(el){
   observer?.disconnect();if(!el)return;
   const fit=()=>{const w=el.getBoundingClientRect().width;if(w>0)box.style.width=w+'px';};
   observer=new ResizeObserver(()=>{fit();wake();});observer.observe(el);fit();
  },
  wake,refresh
 };
}
