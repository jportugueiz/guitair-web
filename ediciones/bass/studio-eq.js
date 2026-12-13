import {createLedFrame,dbText,hzText} from './led-eq.js?v=eq81';

// Keep the same screen and controls as the fixed-band EQ. Studio shows the
// response of the SVF, including Q and cut filters, rather than interpolating gains.
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const bands=[['low',1,'Graves'],['mid',3,'Medios graves'],['hmid',6,'Medios agudos'],['high',9,'Agudos']];
export function createStudioEQ({panel,eq,response,sampleRate,analyser,isPlaying,commit}){
 const {root,svg,readout,make,addNode}=createLedFrame(4);
 root.classList.add('studio-led');
 const q=s=>root.querySelector(s),attr=(el,values)=>{
  for(const [k,v] of Object.entries(values))el.setAttribute(k,v);
 };
 const inputs=[...panel.querySelectorAll('input[type=range]')];
 const grid=q('.led-eq-grid'),labels=q('.led-eq-labels'),cursor=q('.led-eq-cursor');
 const hint=q('.led-eq-hint'),badge=q('.led-eq-badge'),foot=q('.led-eq-footer span:nth-child(2)');
 const spectrum=make('path',{fill:'#64dcff',opacity:'.12'},svg);
 grid.before(spectrum);
 const buf=analyser?new Float32Array(analyser.frequencyBinCount):null;
 let selected=1,drag=null,box,timer,pending=false;
 const X=f=>box.left+box.width*Math.log10(f/20)/3;
 const Y=db=>box.top+box.height*(18-clamp(db,-18,18))/36;
 const points=bands.map(([key,index,name],i)=>{
  const gain=inputs[index],freq=inputs[index+1];
  const node=addNode(i,name,+gain.min,+gain.max);
  const guide=make('line',{stroke:'#8aeafa',opacity:'.6','stroke-dasharray':'2 3','stroke-width':1.5},q('.led-eq-columns'));
  const column=make('line',{class:'led-eq-column'},q('.led-eq-columns'));
  const title=make('title',{},node);
  const select=()=>{selected=i;draw();};
  node.addEventListener('focus',select);
  for(const control of inputs.slice(index,index+(i===1||i===2?3:2))){
   control.addEventListener('input',()=>{selected=i;},{capture:true});
   control.addEventListener('focus',select);
  }
  node.addEventListener('keydown',e=>{
   const dir={ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,ArrowRight:1}[e.key];
   if(!dir&&!['Home','Delete','Backspace'].includes(e.key))return;
   e.preventDefault();e.stopPropagation();
   const input=['ArrowLeft','ArrowRight'].includes(e.key)?freq:gain;
   commit();
   update(input,dir?+input.value+dir*Number(input.step)*(e.shiftKey?4:1):0);
   input.dispatchEvent(new Event('change'));
  });
  node.addEventListener('dblclick',e=>{
   e.preventDefault();commit();update(gain,0);gain.dispatchEvent(new Event('change'));
  });
  return {node,key,gain,freq,column,guide,title,name};
 });
 function update(input,value){
  const old=input.value;
  input.value=value;
  if(input.value!==old)input.dispatchEvent(new Event('input'));
 }
 function layout(w,h){
  const small=w<500,left=small?25:44,top=small?10:30;
  box={w,h,left,top,width:w-left-(small?14:29),height:h-top-(small?20:29)};
  attr(svg,{viewBox:'0 0 '+w+' '+h});
  attr(svg.querySelector(':scope > rect'),{x:left,y:top,width:box.width,height:box.height});
  grid.replaceChildren();labels.replaceChildren();
  for(const db of small?[-12,0,12]:[-18,-12,-6,0,6,12,18]){
   make('line',{x1:left,x2:X(20000),y1:Y(db),y2:Y(db),class:db===0?'zero':''},grid);
   make('text',{x:left-6,y:Y(db)+4,'text-anchor':'end'},labels).textContent=(db>0?'+':'')+db;
  }
  for(const f of small?[50,200,1000,5000,15000]:[20,50,100,200,500,1000,2000,5000,10000,20000]){
   make('line',{x1:X(f),x2:X(f),y1:top,y2:Y(-18)},grid);
   make('text',{x:X(f),y:h-(small?5:8),'text-anchor':'middle',class:'freq'},labels).textContent=f>=1000?f/1000+'k':f;
  }
  cursor.style.display=small?'none':'';
  for(const {node} of points){
   attr(node.querySelector('.led-eq-hit'),{r:small?11:20});
   attr(node.querySelector('.led-eq-dot'),{r:small?4:5.5});
  }
 }
 function draw(){
  if(pending)return;
  clearTimeout(timer);
  if(!root.isConnected)return;
  const w=svg.clientWidth,h=svg.clientHeight;
  if(w<80||h<50)return;
  if(!box||w!==box.w||h!==box.h)layout(w,h);
  // Visual preview never switches the processor on or writes into the session.
  const preview=eq.on?eq:{...eq,on:true};
  let curve='';
  for(let i=0;i<=320;i++){
   const f=20*1000**(i/320);
   curve+=(i?' L':'M')+X(f).toFixed(2)+','+Y(response(preview,f,sampleRate)).toFixed(2);
  }
  attr(q('.led-eq-line'),{d:curve});attr(q('.led-eq-aura'),{d:curve});
  attr(q('.led-eq-area'),{d:curve+' L'+X(20000)+','+Y(0)+' L'+X(20)+','+Y(0)+' Z'});
  root.classList.toggle('preview',!eq.on);
  badge.firstChild.textContent=eq.on?'4 BANDAS ':'VISTA PREVIA ';
  hint.textContent='ARRASTRA LOS PUNTOS';
  foot.textContent=eq.on?'RESPUESTA DEL EQ':'EQ APAGADO · SIN CAMBIOS EN EL AUDIO';
  for(const [i,{key,node,column,guide,title,name}] of points.entries()){
   const f=eq[key+'f'],gain=eq[key],x=X(f),y=Y(gain),label=hzText(f)+' / '+dbText(gain);
   node.classList.toggle('selected',selected===i);
   attr(node,{transform:'translate('+x+','+y+')','aria-valuenow':gain,'aria-valuetext':label});
   // Shelves and neighbouring bands can move the summed curve away from the gain handle.
   attr(guide,{x1:x,x2:x,y1:Y(response(preview,f,sampleRate)),y2:y});
   attr(column,{x1:x,x2:x,y1:Y(0),y2:y});
   title.textContent=name+' · '+label+' · Mayús para precisión · Doble clic para 0 dB';
   if(i===selected){
    const bx=clamp(x-76,box.left,X(20000)-152);
    readout.textContent=label;
    attr(cursor.querySelector('line'),{x1:x,x2:x,y1:box.top,y2:Y(-18)});
    attr(cursor.querySelector('rect'),{x:bx,y:1,width:152,height:24});
    const text=cursor.querySelector('text');attr(text,{x:bx+76,y:17});text.textContent=label;
   }
  }
  if(analyser&&isPlaying()){
   analyser.getFloatFrequencyData(buf);
   let path='M'+X(20)+','+Y(-18);
   for(let i=0;i<=360;i++){
    const f=20*1000**(i/360),bin=Math.min(buf.length-1,Math.round(f*analyser.fftSize/sampleRate));
    path+=' L'+X(f)+','+(Y(-18)-box.height*clamp((buf[bin]+100)/90,0,1));
   }
   attr(spectrum,{d:path+' L'+X(20000)+','+Y(-18)+' Z'});
   timer=setTimeout(draw,120);
  }else spectrum.removeAttribute('d');
 }
 svg.addEventListener('pointerdown',e=>{
  const node=e.target.closest('.led-eq-node');
  if(!node||!box||drag||e.button!==0)return;
  e.preventDefault();e.stopPropagation();
  selected=Number(node.dataset.band);
  const {freq,gain}=points[selected];
  node.focus({preventScroll:true});
  commit();
  drag={id:e.pointerId,freq,gain,hz:+freq.value,db:+gain.value,x:e.clientX,y:e.clientY};
  node.setPointerCapture(e.pointerId);
  root.classList.add('is-dragging');draw();
 });
 svg.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  e.preventDefault();
  const scale=e.shiftKey?.15:1;
  drag.hz=clamp(drag.hz*1000**((e.clientX-drag.x)*scale/box.width),+drag.freq.min,+drag.freq.max);
  drag.db=clamp(drag.db+(drag.y-e.clientY)*36*scale/box.height,+drag.gain.min,+drag.gain.max);
  drag.x=e.clientX;drag.y=e.clientY;
  pending=true;
  try{update(drag.freq,drag.hz);update(drag.gain,drag.db);}finally{pending=false;}
  draw();
 });
 function finish(e){
  if(!drag||drag.id!==e.pointerId)return;
  const {gain,freq}=drag;drag=null;root.classList.remove('is-dragging');
  for(const input of [gain,freq])input.dispatchEvent(new Event('change'));
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,finish);
 const resize=new ResizeObserver(draw);resize.observe(svg);
 return {element:root,draw};
}
