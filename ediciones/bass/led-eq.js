// Shared LED editor: fixed-frequency band settings, not a spectrum analyser.
let serial=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const hzText=f=>f>=1000?`${f/1000} kHz`:`${f} Hz`;
export const dbText=v=>`${v>0?'+':''}${Number(v).toLocaleString('es',{maximumFractionDigits:1})} dB`;
export function createLedFrame(count,compact=false){
 const uid=`led-eq-${++serial}`,ns='http://www.w3.org/2000/svg',root=document.createElement('div');root.className=`led-eq${compact?' led-eq--compact':''}`;
 root.innerHTML=`<div class="led-eq-hud"><span class="led-eq-badge">${count} BANDAS <i></i></span><output></output><span class="led-eq-hint">ARRASTRA LOS PUNTOS</span></div><svg class="led-eq-screen" viewBox="0 0 1000 350" role="group" aria-label="EQ de ${count} puntos interactivos"><defs><pattern id="${uid}-dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#56ddf3" opacity=".2"/></pattern><linearGradient id="${uid}-fill" x2="0" y2="1"><stop stop-color="#39e8ff" stop-opacity=".28"/><stop offset="1" stop-color="#4285ff" stop-opacity=".01"/></linearGradient><linearGradient id="${uid}-line"><stop stop-color="#7ff7ec"/><stop offset=".55" stop-color="#47dfff"/><stop offset="1" stop-color="#a7a1ff"/></linearGradient></defs><rect x="48" y="23" width="926" height="280" fill="url(#${uid}-dots)"/><g class="led-eq-grid"></g><path class="led-eq-area" fill="url(#${uid}-fill)"/><g class="led-eq-columns"></g><path class="led-eq-aura"/><path class="led-eq-line" stroke="url(#${uid}-line)"/><g class="led-eq-nodes"></g><g class="led-eq-labels"></g><g class="led-eq-cursor"><line y1="23" y2="303"/><rect width="126" height="27" rx="5"/><text text-anchor="middle"></text></g></svg><div class="led-eq-footer"><span>GRAVES</span><span>CURVA DE AJUSTES</span><span>AGUDOS</span></div>`;
 const svg=root.querySelector('svg'),readout=root.querySelector('output');
 const make=(tag,attrs,parent)=>{const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));parent.append(el);return el;};
 const addNode=(i,label,min,max)=>{
  const node=make('g',{'data-band':i,class:'led-eq-node',role:'slider',tabindex:0,'aria-label':label,'aria-valuemin':min,'aria-valuemax':max,'aria-orientation':'vertical'},root.querySelector('.led-eq-nodes'));
  make('circle',{r:17,class:'led-eq-hit'},node);
  make('circle',{r:9,class:'led-eq-halo'},node);
  make('circle',{r:4.5,class:'led-eq-dot'},node);
  return node;
 };
 return {root,svg,readout,make,addNode};
}
export function createLedEQ({frequencies,values={},keyFor,min=-15,max=15,step=.5,compact=false,onChange=()=>{},disabledBands=()=>false}){
 const {root,svg,readout,make,addNode}=createLedFrame(frequencies.length,compact);
 const first=frequencies[0],last=frequencies.at(-1),x=f=>48+926*Math.log(f/first)/Math.log(last/first),y=v=>23+(max-v)/(max-min)*280;
 const grid=root.querySelector('.led-eq-grid'),labels=root.querySelector('.led-eq-labels');
 for(const v of [min,min/2,0,max/2,max]){make('line',{x1:48,x2:974,y1:y(v),y2:y(v),class:v===0?'zero':''},grid);make('text',{x:37,y:y(v)+4,'text-anchor':'end'},labels).textContent=v>0?'+'+v:v;}
 frequencies.forEach((f,i)=>{make('line',{x1:x(f),x2:x(f),y1:23,y2:303},grid);if(!compact||i%2===0||i===frequencies.length-1)make('text',{x:x(f),y:328,'text-anchor':'middle',class:'freq'},labels).textContent=f>=1000?f/1000+'k':f;});
 const gains=frequencies.map(f=>Number(values[keyFor(f)])||0),nodes=[],columns=[];let selected=Math.floor(frequencies.length/2),locked=false,drag=null;
 frequencies.forEach((f,i)=>{
  columns.push(make('line',{x1:x(f),x2:x(f),y1:y(0),y2:y(gains[i]),class:'led-eq-column'},root.querySelector('.led-eq-columns')));
  const node=addNode(i,`EQ ${hzText(f)}`,min,max);nodes.push(node);
  node.addEventListener('focus',()=>{selected=i;draw();});
  node.addEventListener('keydown',e=>{if(locked||disabledBands(f))return;let v=gains[i];if(['ArrowUp','ArrowRight'].includes(e.key))v+=step*(e.shiftKey?4:1);else if(['ArrowDown','ArrowLeft'].includes(e.key))v-=step*(e.shiftKey?4:1);else if(['Home','Delete','Backspace'].includes(e.key))v=0;else return;e.preventDefault();e.stopPropagation();setGain(i,v);onChange(keyFor(f),gains[i]);});
  node.addEventListener('dblclick',e=>{e.preventDefault();if(locked||disabledBands(f))return;setGain(i,0);onChange(keyFor(f),0);});
 });
 function setGain(i,v){gains[i]=Number(clamp(Math.round(v/step)*step,min,max).toFixed(4));selected=i;draw();}
 function draw(){
  const points=frequencies.map((f,i)=>[x(f),y(gains[i])]);let line=`M${points[0].join(',')}`;
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],m=(a[0]+b[0])/2;line+=` C${m},${a[1]} ${m},${b[1]} ${b.join(',')}`;}
  root.querySelector('.led-eq-line').setAttribute('d',line);root.querySelector('.led-eq-aura').setAttribute('d',line);root.querySelector('.led-eq-area').setAttribute('d',`${line} L974,${y(0)} L48,${y(0)} Z`);
  nodes.forEach((node,i)=>{const off=locked||disabledBands(frequencies[i]);node.setAttribute('transform',`translate(${points[i].join(',')})`);node.setAttribute('aria-valuenow',gains[i]);node.setAttribute('aria-valuetext',dbText(gains[i]));node.setAttribute('aria-disabled',off);node.classList.toggle('selected',selected===i);node.classList.toggle('unavailable',off);node.tabIndex=off?-1:0;columns[i].setAttribute('y2',points[i][1]);});
  readout.textContent=`${hzText(frequencies[selected])} / ${dbText(gains[selected])}`;
  const cursor=root.querySelector('.led-eq-cursor'),cx=x(frequencies[selected]),bx=clamp(cx-63,50,846);cursor.querySelector('line').setAttribute('x1',cx);cursor.querySelector('line').setAttribute('x2',cx);cursor.querySelector('rect').setAttribute('x',bx);cursor.querySelector('rect').setAttribute('y',4);cursor.querySelector('text').setAttribute('x',bx+63);cursor.querySelector('text').setAttribute('y',22);cursor.querySelector('text').textContent=hzText(frequencies[selected])+' / '+dbText(gains[selected]);
 }
 function local(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
 svg.addEventListener('pointerdown',e=>{if(locked||e.button!==0)return;const p=local(e);if(p.y<20||p.y>310||p.x<35||p.x>990)return;const i=frequencies.reduce((best,f,j)=>Math.abs(x(f)-p.x)<Math.abs(x(frequencies[best])-p.x)?j:best,0);if(disabledBands(frequencies[i]))return;e.preventDefault();e.stopPropagation();selected=i;nodes[i].focus({preventScroll:true});drag={id:e.pointerId,index:i,y:p.y,gain:gains[i]};svg.setPointerCapture(e.pointerId);root.classList.add('is-dragging');draw();});
 svg.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();const p=local(e);setGain(drag.index,drag.gain+(drag.y-p.y)/280*(max-min)*(e.shiftKey?.15:1));});
 function finish(e,cancel=false){if(!drag||drag.id!==e.pointerId)return;const old=drag;drag=null;root.classList.remove('is-dragging');if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);if(cancel)setGain(old.index,old.gain);else if(gains[old.index]!==old.gain)onChange(keyFor(frequencies[old.index]),gains[old.index]);}
 svg.addEventListener('pointerup',e=>finish(e));svg.addEventListener('pointercancel',e=>finish(e,true));svg.addEventListener('lostpointercapture',e=>finish(e,true));draw();
 return {element:root,sync(params,isLocked=false){if(drag&&isLocked){setGain(drag.index,drag.gain);drag=null;root.classList.remove('is-dragging');}locked=isLocked;if(!drag)frequencies.forEach((f,i)=>gains[i]=Number(params[keyFor(f)])||0);root.classList.toggle('is-locked',locked);draw();}};
}
