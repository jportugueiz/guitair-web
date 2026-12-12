// Paneles de control de los amplis (imagen ./assets/amp-panels/NN.webp, NN = amp_type).
// Por perilla: [texto pintado, papel (mismo que en amp-editor-layouts.js), centro x, centro y, radio]
// en píxeles del PNG original (1800 × h). Medido con análisis de imagen y comprobado a ojo.
export const PANELS={
 0:{w:1800,h:540,k:[['GAIN','gain',397,313,116],['TONE','character',900,313,116],['MASTER','master',1402,313,116]]},
 1:{w:1800,h:540,k:[['GAIN','gain',397,313,116],['TONE','character',900,313,116],['MASTER','master',1402,313,116]]},
 2:{w:1800,h:540,k:[['GAIN','gain',397,313,116],['TONE','character',900,313,116],['MASTER','master',1402,313,116]]},
 3:{w:1800,h:600,k:[['GAIN','gain',262,321,96],['BASS','bass',517,321,96],['MID','mid',772,321,96],['TREBLE','treble',1029,321,96],['TONE','character',1283,321,96],['MASTER','master',1540,321,96]]},
 4:{w:1800,h:540,k:[['GAIN','gain',186,313,111],['BASS','bass',472,313,111],['MID','mid',757,313,111],['TREBLE','treble',1042,313,111],['PRESENCE','presence',1328,313,111],['MASTER','master',1614,313,111]]},
 5:{w:1800,h:600,k:[['GAIN','gain',238,319,78],['BASS','bass',505,319,78],['MID','mid',769,319,78],['TREBLE','treble',1035,319,78],['TONE','character',1297,319,78],['MASTER','master',1564,319,78]]},
 6:{w:1800,h:540,k:[['GAIN','gain',135,313,71],['BASS','bass',327,313,71],['MID','mid',517,313,71],['TREBLE','treble',709,313,71],['PRESENCE','presence',900,313,71],['REVERB','reverb',1092,313,71],['MASTER','master',1282,313,71],['LOW MID','lowmid',1473,313,71],['HIGH MID','highmid',1665,313,71]]},
 7:{w:1800,h:540,k:[['GAIN','gain',186,313,111],['BASS','bass',472,313,111],['TREBLE','treble',757,313,111],['PRESENCE','presence',1042,313,111],['FAC','fac',1328,313,111],['MASTER','master',1614,313,111]]},
 8:{w:1800,h:600,k:[['GAIN','gain',247,306,110],['BASS','bass',512,306,110],['MID','mid',769,306,110],['TREBLE','treble',1031,306,110],['TONE','character',1293,306,110],['MASTER','master',1557,306,110]]},
 9:{w:1800,h:540,k:[['GAIN','gain',230,296,92],['BASS','bass',565,296,92],['MID','mid',900,296,92],['TREBLE','treble',1235,296,92],['MASTER','master',1570,296,92]]},
 10:{w:1800,h:600,k:[['GAIN','gain',329,299,63],['BASS','bass',558,299,63],['MID','mid',787,299,63],['TREBLE','treble',1016,299,63],['TONE','character',1245,299,63],['MASTER','master',1474,299,63]]},
 11:{w:1800,h:540,k:[['GAIN','gain',230,313,116],['BASS','bass',565,313,116],['TREBLE','b15treble',900,313,116],['PRESENCE','presence',1235,313,116],['MASTER','master',1570,313,116]]},
 12:{w:1800,h:540,k:[['GAIN','gain',230,312,112],['BASS','bass',565,312,112],['MID','mid',900,312,112],['TREBLE','treble',1235,312,112],['MASTER','master',1570,312,112]]},
 13:{w:1800,h:540,k:[['GAIN','gain',233,311,109],['BASS','bass',562,311,109],['LOW MID','lowmid',897,311,109],['HIGH MID','highmid',1232,311,109],['TREBLE','treble',1568,311,109]]},
 14:{w:1800,h:600,k:[['GAIN','gain',247,306,110],['BASS','bass',512,306,110],['MID','mid',769,306,110],['TREBLE','treble',1031,306,110],['TONE','character',1293,306,110],['MASTER','master',1557,306,110]]},
 15:{w:1800,h:540,k:[['GAIN','gain',230,312,112],['BASS','bass',565,312,112],['MID','mid',900,312,112],['TREBLE','treble',1235,312,112],['MASTER','master',1570,312,112]]},
 16:{w:1800,h:540,k:[['GAIN','gain',187,313,106],['BASS','bass',472,313,106],['MID','mid',757,313,106],['TREBLE','treble',1043,313,106],['PRESENCE','presence',1328,313,106],['MASTER','master',1614,313,106]]},
 17:{w:1800,h:540,k:[['GAIN','gain',186,313,106],['BASS','bass',472,313,106],['MID','mid',758,313,106],['TREBLE','treble',1043,313,106],['PRESENCE','presence',1328,313,106],['MASTER','master',1613,313,106]]},
 18:{w:1800,h:540,k:[['GAIN','gain',148,312,81],['BASS','bass',369,312,81],['LOW MID','lowmid',582,312,81],['MID','mid',800,312,81],['HIGH MID','highmid',1009,312,81],['TREBLE','treble',1229,312,81],['PRESENCE','presence',1447,312,81],['MASTER','master',1661,312,81]]},
 19:{w:1800,h:540,k:[['GAIN','gain',186,313,106],['BASS','bass',468,313,106],['MID','mid',762,313,106],['TREBLE','treble',1042,313,106],['PRESENCE','presence',1330,313,106],['MASTER','master',1613,313,106]]},
 20:{w:1800,h:540,k:[['MASTER','master',297,312,112],['TONE','character',699,312,112],['PRESENCE','presence',1101,312,112],['REVERB','reverb',1503,312,112]]},
 21:{w:1800,h:540,k:[['GAIN','gain',164,313,91],['BASS','bass',410,313,91],['LOW MID','lowmid',655,313,91],['HIGH MID','highmid',900,313,91],['TREBLE','treble',1146,313,91],['PRESENCE','presence',1391,313,91],['MASTER','master',1635,313,91]]},
 22:{w:1800,h:540,k:[['GAIN','gain',187,313,106],['BASS','bass',472,313,106],['MID','mid',757,313,106],['TREBLE','treble',1042,313,106],['PRESENCE','presence',1334,313,106],['MASTER','master',1613,313,106]]},
 23:{w:1800,h:540,k:[['GAIN','gain',165,313,91],['BASS','bass',410,313,91],['LOW MID','lowmid',655,313,91],['HIGH MID','highmid',900,313,91],['TREBLE','treble',1145,313,91],['PRESENCE','presence',1390,313,91],['MASTER','master',1636,313,91]]},
 24:{w:1800,h:540,k:[['GAIN','gain',187,312,107],['BASS','bass',472,312,107],['MID','mid',758,312,107],['TREBLE','treble',1042,312,107],['PRESENCE','presence',1328,312,107],['MASTER','master',1613,312,107]]},
 25:{w:1800,h:540,k:[['GAIN','gain',233,311,109],['BASS','bass',562,311,109],['LOW MID','lowmid',897,311,109],['HIGH MID','highmid',1232,311,109],['TREBLE','treble',1568,311,109]]},
 26:{w:1800,h:540,k:[['GAIN','gain',185,313,104],['BASS','bass',466,313,104],['MID','mid',758,313,104],['TREBLE','treble',1047,313,104],['PRESENCE','presence',1335,313,104],['MASTER','master',1614,313,104]]},
 27:{w:1800,h:540,k:[['GAIN','gain',186,313,104],['BASS','bass',466,313,104],['MID','mid',758,313,104],['TREBLE','treble',1047,313,104],['PRESENCE','presence',1337,313,104],['MASTER','master',1614,313,104]]},
 28:{w:1800,h:540,k:[['GAIN','gain',147,312,80],['BASS','bass',362,312,80],['LOW MID','lowmid',580,312,80],['HIGH MID','highmid',793,312,80],['TREBLE','treble',1006,312,80],['TONE','character',1226,312,80],['PRESENCE','presence',1438,312,80],['MASTER','master',1655,312,80]]},
 29:{w:1800,h:540,k:[['MASTER','master',187,310,104],['BASS','bass',473,310,104],['MID','mid',755,310,104],['TREBLE','treble',1040,310,104],['PRESENCE','presence',1326,310,104],['REVERB','reverb',1612,310,104]]}
};
// Panel de control grande bajo la foto del ampli. Cada perilla es un recorte circular de la propia
// imagen que gira con CSS: el puntero pintado gira y las marcas de la escala quedan fijas.
// Controla el mismo parámetro que la perilla equivalente de la foto (mismo store).
const SWEEP=300;
export function mountAmpPanel(after,{store,param,set,status,show:showValue}){
 const box=document.createElement('figure');box.className='ae-panel';box.hidden=true;
 box.setAttribute('aria-label','Panel de control del amplificador');after.after(box);
 const picture=document.createElement('img');picture.alt='';picture.draggable=false;box.append(picture);
 let knobs=[];
 const fmt=(v,s)=>Number(Number(v).toFixed(3))+(s.unit?' '+s.unit:'');
 function refresh(){
  for(const k of knobs){
   if(!k.info)continue;
   const {key,spec}=k.info,v=k.drag??store.params[key];
   k.cap.style.setProperty('--turn',(((v-spec.min)/(spec.max-spec.min))-.5)*SWEEP+'deg');
   k.el.setAttribute('aria-valuenow',store.params[key]);
   k.tip.textContent=k.info.label+' · '+fmt(store.params[key],spec);
  }
 }
 function knob([text,role,x,y,r],geo,src){
  const el=document.createElement('button');el.type='button';el.className='ae-pk';el.dataset.role=role;
  Object.assign(el.style,{left:(x-r)/geo.w*100+'%',top:(y-r)/geo.h*100+'%',width:2*r/geo.w*100+'%',height:2*r/geo.h*100+'%'});
  const cap=document.createElement('span');cap.className='ae-pk-cap';
  Object.assign(cap.style,{backgroundImage:`url("${src}")`,backgroundSize:`${geo.w/(2*r)*100}% ${geo.h/(2*r)*100}%`,
   backgroundPosition:`${(x-r)/(geo.w-2*r)*100}% ${(y-r)/(geo.h-2*r)*100}%`});
  const tip=document.createElement('span');tip.className='ae-pk-tip';tip.setAttribute('aria-hidden','true');
  el.append(cap,tip);
  const k={el,cap,tip,info:null,drag:null};
  try{k.info=param(role);}catch(e){k.info=null;}
  if(!k.info){
   el.setAttribute('aria-disabled','true');el.classList.add('ae-pk-off');
   const why=text+': este ampli no tiene este control en el motor de sonido; la perilla queda fija.';
   el.title=why;el.setAttribute('aria-label',why);tip.textContent=why;return k;
  }
  const {key,label,spec}=k.info;
  el.dataset.parameter=key;el.setAttribute('role','slider');el.setAttribute('aria-label',label+' ('+text+')');
  el.setAttribute('aria-valuemin',spec.min);el.setAttribute('aria-valuemax',spec.max);
  el.title=label+' · arrastra arriba o abajo · Shift para ajuste fino · flechas o rueda para un paso · doble clic: valor por defecto';
  const change=v=>{try{set(k.info,v);}catch(e){status(e.message||String(e));}refresh();showValue(label+' · '+fmt(store.params[key],spec));};
  el.onfocus=el.onmouseenter=()=>{refresh();showValue(label+' · '+fmt(store.params[key],spec));};
  let pointer=null,previousY=0,frame=0;
  const flush=()=>{frame=0;change(k.drag);};
  const stop=()=>{cancelAnimationFrame(frame);frame=0;pointer=null;k.drag=null;el.classList.remove('ae-turning');refresh();};
  el.onpointerdown=e=>{
   if(e.button!==0||pointer!==null)return;
   e.preventDefault();el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);pointer=e.pointerId;previousY=e.clientY;
   k.drag=Number(store.params[key]);el.classList.add('ae-turning');
  };
  const move=e=>{
   if(pointer!==e.pointerId)return;
   // La misma escala que las perillas de la foto: todo el recorrido en 240 px (Shift: 1440 px).
   const travel=e.shiftKey?1440:240;
   k.drag=Math.max(spec.min,Math.min(spec.max,k.drag+(previousY-e.clientY)*(spec.max-spec.min)/travel));previousY=e.clientY;
   refresh();if(!frame)frame=requestAnimationFrame(flush);
  };
  el.onpointermove=move;
  el.onpointerup=e=>{if(pointer!==e.pointerId)return;move(e);cancelAnimationFrame(frame);flush();stop();el.releasePointerCapture(e.pointerId);};
  el.onpointercancel=el.onlostpointercapture=e=>{if(pointer===e.pointerId)stop();};
  el.ondblclick=e=>{e.preventDefault();change(spec.default??spec.min);};
  el.onwheel=e=>{e.preventDefault();change(store.params[key]+(e.deltaY<0?1:-1)*spec.step*(e.shiftKey?1:Math.max(1,Math.round((spec.max-spec.min)/spec.step/100))));};
  el.onkeydown=e=>{
   const steps={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
   if(e.key in steps||['Home','End'].includes(e.key)){e.preventDefault();change(e.key==='Home'?spec.min:e.key==='End'?spec.max:store.params[key]+steps[e.key]*spec.step);}
  };
  return k;
 }
 store.subscribe(()=>{if(!box.hidden)refresh();});
 return {
  element:box,
  show(type,base){
   for(const k of knobs)k.el.remove();knobs=[];
   const geo=PANELS[type];box.hidden=!geo;if(!geo)return;
   const src=new URL('./assets/amp-panels/'+String(type).padStart(2,'0')+'.webp',base).href;
   picture.src=src;box.style.aspectRatio=geo.w+'/'+geo.h;box.dataset.ampType=type;
   knobs=geo.k.map(spec=>knob(spec,geo,src));box.append(...knobs.map(k=>k.el));refresh();
  },
  refresh
 };
}
