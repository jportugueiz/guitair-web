// Local layout only. Transport, audio graph, session and undo history stay in studio-daw.
export function studioViews({UI, render, status, drawAll}) {
 const $ = id => document.getElementById(id);
 const body = document.body, nav = $('studio-views'), tracks = $('arrange'), strips = $('strips');
 const mode = () => body.dataset.view;
 const base = UI.lh;
 let mixScroll = 0, timeline = [0,0];
 const heights = {edit: Math.max(144,base), record:base, all:base};
 const buttons = [...nav.querySelectorAll('[data-mode]')];
 const redraw = () => {
   const x = tracks.scrollLeft, y = tracks.scrollTop;
   render();
   tracks.scrollTo(x,y);
 };
 const divider=document.createElement('div');
 divider.id='mix-divider';
 divider.tabIndex=0;
 divider.setAttribute('role','separator');
 divider.setAttribute('aria-label','Espacio para pistas');
 divider.setAttribute('aria-orientation','horizontal');
 divider.setAttribute('aria-valuemin','20');
 divider.setAttribute('aria-valuemax','80');
 divider.title='Arrastra para repartir el espacio · Doble clic para volver a 60 / 40';
 const head=$('console').querySelector('.console-head');
 head.insertBefore(divider,$('console-toggle'));
 let percent=60;
 function split(value){
   percent=Math.max(20,Math.min(80,Math.round(value)));
   body.style.setProperty('--track-space',percent+'fr');
   body.style.setProperty('--mix-space',(100-percent)+'fr');
   divider.setAttribute('aria-valuenow',percent);
   divider.setAttribute('aria-valuetext',percent+' % pistas, '+(100-percent)+' % mezclador');
   divider.textContent='PISTAS '+percent+' %   /   MEZCLA '+(100-percent)+' %';
 }
 split(60);
 let drag;
 divider.onpointerdown=e=>{
   if(e.button!==0)return;
   divider.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,y:e.clientY,initial:percent,height:tracks.offsetHeight+$('console').offsetHeight};
 };
 divider.onpointermove=e=>{
   if(drag?.id===e.pointerId)split(drag.initial+100*(e.clientY-drag.y)/drag.height);
 };
 divider.onlostpointercapture=()=>{drag=null;drawAll();};
 divider.ondblclick=()=>split(60);
 divider.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown','Home','End','Enter'].includes(e.key))return;
   e.preventDefault();e.stopPropagation();
   split(e.key==='Home'?20:e.key==='End'?80:e.key==='Enter'?60:percent+(e.key==='ArrowUp'?-5:5));
 };
 function mixOnly(on){
   body.classList.toggle('mix-only',on);
   const toggle=$('console-toggle');
   toggle.title=mode()==='mix'?(on?'Mostrar pistas':'Ampliar mezclador'):'Mostrar / ocultar mezclador · X';
   toggle.setAttribute('aria-label',toggle.title);
   if(mode()==='mix')toggle.textContent=toggle.title;
 }
 function show(next) {
   if(mode()==='mix') mixScroll = strips.scrollLeft;
   if(tracks.clientWidth)timeline=[tracks.scrollLeft,tracks.scrollTop];
   body.dataset.view = next;
   buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.mode===next)));
   UI.lh = heights[next] || heights.all;
   $('lane-size').value = String(UI.lh);
   $('mixer-label').textContent = next==='master'?'MÁSTER · SALIDA ESTÉREO':'MEZCLADOR';
   redraw();
   if(tracks.clientWidth){
     tracks.scrollTo(...timeline);
     drawAll();
   }
   $('console-toggle').textContent=next==='all'&&body.classList.contains('compact-mix')?'▴':'▾';
   mixOnly(false);
   strips.scrollLeft = next==='mix'?mixScroll:0;
   $('inspector').scrollTop = 0;
   if(next==='edit') $('tools-row').scrollLeft=0;
 }
 buttons.forEach(b => b.onclick=()=>show(b.dataset.mode));
 $('lane-size').options[0].value=String(base);
 $('lane-size').onchange=e=>{
   heights[mode()]=UI.lh=Number(e.target.value);
   redraw();
 };
 for(const [id,flag] of [['show-browser','files'],['show-inspector','details']]){
   const button=$(id);
   button.onclick=()=>{
     const on=body.classList.toggle(flag);
     button.setAttribute('aria-pressed',String(on));
     if(on&&innerWidth<761){
       body.classList.remove(flag==='details'?'files':'details');
       $(flag==='details'?'show-browser':'show-inspector').setAttribute('aria-pressed','false');
     }
     redraw();
   };
 }
 $('console-toggle').onclick=()=>{
   if(mode()==='mix'){
     if(tracks.clientWidth)timeline=[tracks.scrollLeft,tracks.scrollTop];
     mixOnly(!body.classList.contains('mix-only'));
     if(tracks.clientWidth){tracks.scrollTo(...timeline);drawAll();}
     return;
   }
   if(mode()!=='all')return show('all');
   const collapsed=body.classList.toggle('compact-mix');
   $('console-toggle').textContent=collapsed?'▴':'▾';
   redraw();
 };
 $('fullscreen').onclick=async()=>{
   try{
     if(document.fullscreenElement)await document.exitFullscreen();
     else await document.documentElement.requestFullscreen();
   }catch{status('No se pudo activar la pantalla completa. Prueba con F11.');}
 };
 document.addEventListener('fullscreenchange',()=>{
   const full=!!document.fullscreenElement;
   $('fullscreen').setAttribute('aria-pressed',String(full));
   $('fullscreen').title=full?'Salir de pantalla completa':'Pantalla completa';
   $('fullscreen').setAttribute('aria-label',$('fullscreen').title);
   $('fullscreen').querySelector('span').textContent=$('fullscreen').title;
   redraw();
 });
 nav.addEventListener('keydown',e=>{
   if([' ','Enter'].includes(e.key))e.stopPropagation();
 });
 show('all');
 let guide;
 const openGuide=async(fromAI)=>{
   try{
     guide??=(await import('./studio-guide.js?v=117')).setupGuide(UI);
     guide(fromAI);
   }catch(error){console.error(error);status('No se pudo abrir la guía. Comprueba la conexión y vuelve a intentarlo.');}
 };
 $('guide-open').onclick=()=>openGuide(false);
 const ai=document.querySelector('.ai-tabs');
 if(ai){
   const button=document.createElement('button');
   button.textContent='Videoguía';
   button.onclick=()=>{ai.closest('dialog').querySelector('.ai-x').click();openGuide(true);};
   ai.append(button);
 }
}



