import {createLedFrame,dbText,hzText} from './led-eq.js?v=eq81';

import {stripParams} from './studio-benzai.js?v=ain-50';
import {fft} from './studio-ainstein-core.js?v=eq81';

// The Studio processor does not follow an ideal, pre-warped analogue curve
// at the top of the spectrum. Measure the same binary in an isolated instance.
// Reuse one analyser per page. No audio connection, project writes or mic access.
let probe;
function newProbe(module,fs){
 const zero=()=>0;
 const e=new WebAssembly.Instance(module,{wasi_snapshot_preview1:{fd_close:zero,fd_seek:zero,fd_write:zero,proc_exit:zero}}).exports;
 e._initialize?.();
 const size=2**Math.ceil(Math.log2(fs*.60)),re=new Float64Array(size),im=new Float64Array(size);
 function measure(params){
  e.bz_strip_init(fs);
  const par=new Float64Array(e.memory.buffer,e.bz_par(),64);
  par.fill(0);par.set(params);par[29]=1;e.bz_strip_set();
  const left=new Float32Array(e.memory.buffer,e.bz_io(0),128);
  const right=new Float32Array(e.memory.buffer,e.bz_io(1),128);
  for(let i=0;i<size;i+=128){
   left.fill(0);right.fill(0);
   if(i===0)left[0]=right[0]=1;
   e.bz_strip_process(128);
   re.set(left,i);
  }
  im.fill(0);fft(re,im);
  for(let i=0;i<=size/2;i++)re[i]=10*Math.log10(Math.max(1e-20,re[i]*re[i]+im[i]*im[i]));
 }
 function at(f){
  const bin=clamp(f*size/fs,1,size/2-2),k=Math.floor(bin),u=bin-k;
  const a=re[k-1],b=re[k],c=re[k+1],d=re[k+2];
  return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
 }
 return {module,fs,measure,at};
}
export function monitorEQ(module,fs){
 let last='',response;
 return eq=>{
  const params=stripParams({...eq,on:true});
  const key=params.slice(0,16).join('/');
  if(last===key&&response)return response;
  if(!probe||probe.module!==module||probe.fs!==fs)probe=newProbe(module,fs);
  probe.measure(params);
  const samples=Float64Array.from({length:641},(_,i)=>probe.at(20*1000**(i/640)));
  // Each visible strip owns its snapshot so a second editor cannot change it.
  last=key;
  return response=f=>{
   const p=clamp(Math.log10(f/20)*640/3,0,640),k=Math.min(639,Math.floor(p));
   return samples[k]+(samples[k+1]-samples[k])*(p-k);
  };
 };
}

// Keep the same screen and controls as the fixed-band EQ. Studio shows the
// response of the SVF, including Q and cut filters, rather than interpolating gains.
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const bands=[['low',1,'Graves'],['mid',3,'Medios graves'],['hmid',6,'Medios agudos'],['high',9,'Agudos']];
export function createStudioEQ({panel,eq,module,sampleRate,analyser,isPlaying,commit}){
 const curveFor=monitorEQ(module,sampleRate);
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
  const response=curveFor(eq);
  let curve='';
  for(let i=0;i<=640;i++){
   const f=20*1000**(i/640);
   curve+=(i?' L':'M')+X(f).toFixed(2)+','+Y(response(f)).toFixed(2);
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
   attr(guide,{x1:x,x2:x,y1:Y(response(f)),y2:y});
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
