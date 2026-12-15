import {createLedEQ} from './led-eq.js?v=eq81';
// Live layout is presentation only: the existing StateStore and DSP stay authoritative.
export const PEDAL_NAMES=['ECUALIZADOR','COMPRESOR','CORUS','DELAY','REVERB'];
export function decoratePedal(card,id,params,catalog,commit){
 card.dataset.pedal=['eq','comp','mod','delay','reverb'][id];
 const face=card.querySelector('.effect-main');
 const brand=document.createElement('span');brand.className='pedal-brand';brand.textContent='BENZAI';face.prepend(brand);
 card.querySelector('.effect-name').textContent=id===2?['CORUS','FLANGER','PHASER','TREMOLO'][params.mod_type]:PEDAL_NAMES[id];
 card.querySelector('.effect-graph')?.remove();
 card.querySelector('.effect-subtitle').textContent=['CLASSIC + GRAPHIC EQ','DYNAMICS','MODULATION','STEREO ECHO','SPACE'][id];
 const value=card.querySelector('.effect-value');
 if(id===3){const ms=params.delay_sync?60000*params.delay_beats/params.bpm:params.delay_ms;value.textContent=`${Math.round(ms)} ms · ${catalog.specs.delay_color.choices[params.delay_color].toUpperCase()}`;}
 if(id===4)value.textContent=`${catalog.specs.reverb_type.choices[params.reverb_type].toUpperCase()} · MIX ${Math.round(params.reverb_mix*100)}%`;
 if(id===0){
  const chart=createLedEQ({frequencies:[63,125,250,500,1000,2000,4000,8000],values:params,keyFor:f=>`eq8_${f}_db`,min:-12,max:12,compact:true,disabledBands:f=>params[`eq8_${f}_type`]>=3,onChange:(key,value)=>commit({[key]:value,eq8_enabled:true},'EQ de 8 puntos')});
  chart.sync(params,card.querySelector('.effect-toggle').disabled);const strip=chart.element;strip.classList.add('pedal-geq-graph');card.querySelector('.effect-knobs').before(strip);
  const mode=document.createElement('button');mode.type='button';mode.className='pedal-option';mode.textContent=params.eq8_enabled?'GRÁFICO · ON':'GRÁFICO · OFF';mode.setAttribute('aria-pressed',String(params.eq8_enabled));mode.disabled=card.querySelector('.effect-toggle').disabled;
  mode.addEventListener('click',()=>commit({eq8_enabled:!params.eq8_enabled},'EQ gráfico'));strip.after(mode);
 }
 if(id===3){
  const sync=document.createElement('button');sync.type='button';sync.className='pedal-option';sync.textContent=params.delay_sync?'SYNC · '+params.bpm+' BPM':'TIEMPO EN ms';sync.disabled=card.querySelector('.effect-toggle').disabled;
  sync.setAttribute('aria-pressed',String(params.delay_sync));sync.addEventListener('click',()=>commit({delay_sync:!params.delay_sync},'Sincronía de delay'));card.querySelector('.effect-knobs').before(sync);
 }
}

export function mountLiveWorkspace(){
 const main=document.querySelector('.main-stage'),board=document.getElementById('effect-chain').closest('section'),meters=main.querySelector('.meter-panel');
 meters.after(board);
 board.after(document.getElementById('graphic-eq-panel'),document.getElementById('master-eq31-panel'));
 const scenes=document.getElementById('scene-switches').closest('section'),performance=document.getElementById('performance-deck'),looper=document.getElementById('looper-deck');
 const dock=document.createElement('section');dock.id='live-dock';dock.setAttribute('aria-label','Controles de directo');dock.append(scenes,performance,looper);document.getElementById('app').append(dock);
 for(const child of main.children)if(child!==board&&child!==meters&&!child.classList.contains('scene-header'))child.classList.add('live-advanced');
 const toggle=document.createElement('button');toggle.id='live-view-toggle';toggle.type='button';toggle.className='button subtle';toggle.title='Cambiar entre vista de directo y edición completa';document.querySelector('.console-tools').prepend(toggle);
 const ainsteinButton=document.createElement('button');ainsteinButton.id='live-ainstein';ainsteinButton.type='button';ainsteinButton.className='button subtle';ainsteinButton.textContent='AInstein';document.querySelector('.console-tools').append(ainsteinButton);
 function setView(live){
  main.querySelectorAll('.desk-active').forEach(el=>el.classList.remove('desk-active'))
  document.body.classList.remove('section-focus');document.querySelectorAll('.workspace-selected').forEach(p=>p.classList.remove('workspace-selected'));document.body.classList.remove('master31-focus');document.body.classList.toggle('guitair-live',live);toggle.textContent=live?'CONSOLA':'VISTA EN VIVO';toggle.setAttribute('aria-pressed',String(live));toggle.setAttribute('aria-label',live?'Abrir edición completa del sonido':'Volver a los controles de directo');return live;}
 toggle.addEventListener('click',()=>setView(!document.body.classList.contains('guitair-live')));
 ainsteinButton.addEventListener('click',()=>{showSection(document.getElementById('assistant-deck'));});
 for(const name of ['library','inspector']){
  document.getElementById(name+'-toggle')?.addEventListener('click',()=>{
   if(document.body.matches('.guitair-live,.section-focus,.master31-focus'))setView(false)
   if(matchMedia('(max-width:1099px)').matches){
    setTimeout(()=>{
     if(document.body.classList.contains(name+'-open'))document.getElementById(name==='library'?'preset-search':'desk-group')?.focus({preventScroll:true})
    },200)
    return
   }
   const library=name==='library'
   const groups=[...document.querySelectorAll('#inspector-groups .parameter-group')]
   const group=groups.find(g=>g.dataset.group===document.getElementById('inspector-title')?.textContent)||groups.find(g=>g.open)||groups[0]
   if(!library && group)group.open=true
   const target=library?document.getElementById('preset-search'):(document.getElementById('desk-group')||group?.querySelector('summary'))
   if(!target)return
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
   target.animate?.([{boxShadow:'inset 0 0 0 2px #71efff'},{boxShadow:'inset 0 0 0 2px transparent'}],{duration:1100})
  })
 }
 const eqTab=document.querySelector('a[href="#graphic-eq-panel"]');
 // La pestaña y el menú llevan al mismo ecualizador dentro de la cadena.
 document.querySelectorAll('.console-tab').forEach(tab=>{if(!tab.classList.contains('master31-tab'))tab.addEventListener('click',()=>document.body.classList.remove('master31-focus'));});
 const navigation=document.createElement('details');navigation.className='workspace-menu';navigation.id='workspace-menu';navigation.innerHTML='<summary>SECCIONES ▾</summary><div class="workspace-menu-list"></div>';document.querySelector('.console-tools').prepend(navigation);
 navigation.querySelector('summary').addEventListener('click',event=>{event.preventDefault();navigation.open=!navigation.open;});
 const assistant=document.getElementById('assistant-deck')
 const meta=document.getElementById('ainstein-version')?.closest('.soundcheck-actions')
 if(meta){
  const details=document.createElement('details')
  details.innerHTML='<summary>Glosario y versión de AInstein</summary>'
  assistant.append(details);details.append(meta)
 }
 for(const item of main.querySelectorAll('.soundcheck,.metronome,.loop-library,#assistant-deck'))if(!item.hidden)item.classList.add('section-tool')
 document.getElementById('library-toggle')?.childNodes.forEach(n=>{if(n.nodeType===3 && n.textContent.trim())n.textContent=' PRESETS'})
 document.querySelector('.console-tabs').addEventListener('click',e=>{
  const a=e.target.closest('a.console-tab')
  if(!a||!['#graphic-eq-panel','#master-eq31-panel'].includes(a.hash))return
  const panel=document.querySelector(a.hash)
  panel.classList.add('desk-active')
  document.querySelector('.console-navigation').scrollIntoView({block:'start',behavior:'instant'})
 })
 const targets=[['EFECTOS · VISTA DE VIVO',()=>{setView(true);document.querySelector('.workspace').scrollTop=0;}],['EQ DE 8 BANDAS',()=>eqTab.click()],['EQ MAESTRO · 31 BANDAS',()=>document.querySelector('.master31-tab').click()],['PRUEBA DE SONIDO',()=>showSection(document.getElementById('soundcheck-title').closest('section'))],['METRÓNOMO',()=>showSection(main.querySelector('.metronome'))],['MIS LOOPS',()=>showSection(main.querySelector('.loop-library'))],['AInstein + VOZ',()=>showSection(document.getElementById('assistant-deck'))],['TALLER DE PLUGINS VST3',()=>showSection(document.getElementById('plugin-lab-title').closest('section'))]];
 function showSection(panel){setView(false);document.querySelectorAll('.console-tab').forEach(tab=>{const active=tab.getAttribute('href')==='#'+panel.id;tab.classList.toggle('selected',active);if(active)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');});document.body.classList.add('section-focus');panel.classList.add('workspace-selected');panel.scrollIntoView({block:'start',behavior:'instant'});}
 for(const [label,show]of targets){const button=document.createElement('button');button.type='button';button.textContent=label;button.addEventListener('click',()=>{navigation.open=false;show();});navigation.querySelector('div').append(button);}
 document.addEventListener('pointerdown',event=>{if(navigation.open&&!navigation.contains(event.target))navigation.open=false;});
 setView(new URLSearchParams(location.search).get('vista')==='vivo');return {setView,isLive:()=>document.body.classList.contains('guitair-live')};
}
