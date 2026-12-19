import {mountShow} from '../show.js?v=331c';
import {blackCards,organizeBanks} from '../black.js?v=331c';import {mountExtras} from '../extra-black.js?v=310';
import {mountPedals} from './lab-pedales/rack.js?v=331c';
import {captureError} from './capture-io.js?v=154';
import {inputCheck} from './input-check.js?v=231';
import {setupRouting} from './fx-routing.js?v=route146';
import {fxPanel} from './fx-panel.js?v=fx90';
let fxDetails;
import {createLedEQ} from './led-eq.js?v=eq81';
import {mountMaster31} from './master-geq31.js?v=fx96';
import {renderGuitarModules} from './guitar-modules.js?v=pedales86';
import {ampFace} from './amp-faces.js';
import { StateStore, loadCatalog } from './state.js?v=331';
import { PedalAudio } from './desktop-audio.js?v=331c';
import {mountNativeExtras,mountNativeVoice,mountNativePluginLab} from './desktop-extras.js';
import { createHardwareControls, formatHardwareValue } from './hardware.js?v=230';
import { mountSoundcheck } from './soundcheck-ui.js?v=0.4.0';
import { mountPluginLab } from './plugin-lab.js?v=web-studio-24';
import { mountDemo } from './demo.js';
import { mountDemoAccess } from './demo-access.js';
import {decoratePedal,mountLiveWorkspace} from './live-workspace.js?v=210';
import { AInsteinPedalera } from './ainstein.js?v=web-studio-24';
import { mountKnowledgePanel, mountVoicePanel } from './assistant-panels.js';
import { sectionPresets } from './sections.js';
import { applyEdition } from './instrument-editions.js';
import { mountSectionDemo } from './section-demo.js';
import { mountSceneControls } from './scene-controls.js';
import { mountLoopLibrary } from './loop-library.js?v=164';
import { mountStudio } from './studio-panel.js?v=voices82';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const ICONS = {
  sliders:'<path d="M4 7h16M4 17h16"/><path d="M8 4v6m8 4v6"/>',play:'<path d="m8 5 11 7-11 7Z"/>',stop:'<rect x="6" y="6" width="12" height="12" rx="1"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',upload:'<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',plus:'<path d="M12 5v14M5 12h14"/>','check-circle':'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',undo:'<path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12"/>',redo:'<path d="m15 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12"/>','arrow-right':'<path d="M4 12h16m-5-5 5 5-5 5"/>','arrow-up-right':'<path d="M6 18 18 6M6 6h12v12"/>','arrow-up':'<path d="M12 20V4m-6 6 6-6 6 6"/>',move:'<path d="M4 8h16M4 16h16m-3-11 3 3-3 3M7 13l-3 3 3 3"/>',record:'<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',layers:'<path d="m3 8 9-5 9 5-9 5Zm0 5 9 5 9-5M3 18l9 5 9-5"/>',trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',sparkles:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/>',shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',midi:'<circle cx="12" cy="12" r="9"/><path d="M6 11h.01M8 7h.01M12 6h.01M16 7h.01M18 11h.01M8 17h8" stroke-width="2.5"/>',mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 10v2a6 6 0 0 0 12 0v-2m-6 8v3m-3 0h6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/>',save:'<path d="M4 3h13l4 4v14H3V3Zm3 0v6h10V3M7 21v-8h10v8"/>',folder:'<path d="M3 7V5h7l2 3h9v12H3Z"/>',music:'<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.sliders}</svg>`;
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    if (el.tagName === 'BUTTON') el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
    else el.innerHTML = icon(el.dataset.icon);
    el.removeAttribute('data-icon');
  });
}
hydrateIcons();

const EFFECTS = [
  {name:'Ecualizador',short:'Ecualizador',subtitle:'CUERPO Y PRESENCIA',enable:'eq_enabled',color:'#85b5cc',graph:'M0 27 C9 27 10 10 24 11S43 27 56 23 71 8 90 10',summary:p=>p.eq8_enabled?'8 bandas · gráfico':`${signed(p.low_db)} / ${signed(p.mid_db)} / ${signed(p.high_db)} dB`},
  {name:'Compresor',short:'Compresor',subtitle:'DINÁMICA NATURAL',enable:'comp_enabled',color:'#b4a2d6',graph:'M0 31 36 14 90 5 M36 14V32',summary:p=>`${p.comp_ratio}:1 · ${p.comp_threshold_db} dB`},
  {name:'Modulación',short:'Modulación',subtitle:'MOVIMIENTO SUTIL',enable:'mod_enabled',color:'#82b9ad',graph:'M0 19C8 2 15 2 23 19S38 36 46 19 61 2 69 19 83 35 90 19',summary:p=>`${['Chorus','Flanger','Phaser','Tremolo'][p.mod_type]} · ${percent(p.mod_mix)}`},
  {name:'Smart Delay',short:'Smart Delay',subtitle:'ESPACIO Y RITMO',enable:'delay_enabled',color:'#d0ac71',graph:'M4 30V5m15 25V12m15 18V17m15 13V21m15 9V24m15 6V27',summary:p=>`${Math.round(p.delay_sync?60000*p.delay_beats/p.bpm:p.delay_ms)} ms · ${percent(p.delay_mix)}`},
  {name:'Reverb',short:'Reverb',subtitle:'PROFUNDIDAD Y AIRE',enable:'reverb_enabled',color:'#a2a7d4',graph:'M0 28C5 4 7 2 11 28 16 8 18 8 22 28 27 12 29 14 33 28 38 17 40 18 44 28 49 20 51 21 55 28 60 23 62 24 66 28 71 25 73 26 78 28L90 28',summary:p=>`${REVERB_TYPES[p.reverb_type]??'Classic'}${p.fx_routing?' ∥':''} · ${percent(p.reverb_mix)}`}
];
const REVERB_TYPES = ['Classic','Room','Hall','Plate','Hall 480','Spring','Bloom'];
const DELAY_COLORS = ['Digital','Tape','Radio','Space Echo','BBD · Memory','Reverse'];
const QUICK_CONTROLS = [
  [['low_db','GRAVES'],['mid_db','MEDIOS'],['high_db','AGUDOS']],
  [['comp_threshold_db','UMBRAL'],['comp_ratio','RATIO'],['comp_makeup_db','SALIDA']],
  [['mod_mix','MEZCLA'],['mod_rate_hz','RATE'],['mod_depth_ms','DEPTH']],
  [['delay_mix','DRY/WET'],['delay_feedback','FEEDBACK']],
  [['reverb_mix','MEZCLA'],['reverb_decay','DECAY'],['reverb_predelay_ms','PREDELAY']]
];
const EQ_FREQUENCIES = [63,125,250,500,1000,2000,4000,8000];
const FILTER_TYPES = ['Bell','Low shelf','High shelf','Low cut','High cut'];
const NOTE_VALUES = [[2,'1/2 · blanca'],[1,'1/4 · negra'],[.5,'1/8 · corchea'],[.25,'1/16 · semicorchea'],[.125,'1/32 · fusa'],[.0625,'1/64 · semifusa']];
const SELECT_OPTIONS = {
  saturation_type:['Suave','Overdrive','Distorsión','Fuzz'].map((label,value)=>[value,label]),
  amp_type:['Clean','Crunch','Lead'].map((label,value)=>[value,label]),
  cab_type:['1×12 abierta','2×12','4×12 cerrada'].map((label,value)=>[value,label]),
  mod_type:['Chorus','Flanger','Phaser','Tremolo'].map((label,value)=>[value,label]),
  reverb_type:REVERB_TYPES.map((label,value)=>[value,label]),
  delay_color:DELAY_COLORS.map((label,value)=>[value,label]),
  fx_routing:[[0,'En serie · según el orden de la cadena'],[1,'En paralelo · delay ∥ reverb']],
  delay_sync:[[0,'Milisegundos (ms)'],[1,'Figuras · sincronizar con BPM']],
  delay_beats:NOTE_VALUES.flatMap(([value,label])=>[[value,label],[value*1.5,`${label} · puntillo`],[value*2/3,`${label} · tresillo`]]),
  twin_channel:[[0,'Normal'],[1,'Vibrato · reverb y vibrato']],
  bassman_channel:[[0,'Ajuste anterior'],[1,'Normal'],[2,'Bright'],[3,'Puenteados · Normal + Bright']],
  metro_division:[[1,'Negras · 1 clic por pulso'],[2,'Corcheas · 2 clics por pulso'],[3,'Tresillos · 3 clics por pulso'],[4,'Semicorcheas · 4 clics por pulso']]
};
const GROUPS = {
  'Drive':['saturation_enabled','saturation_type','saturation_drive','saturation_tone','saturation_level_db'],
  'Wah':['wah_enabled','wah_auto','wah_position','wah_depth','wah_mix'],
  'Pitch / octavador':['pitch_enabled','pitch_semitones','pitch_mix'],
  'Amplificador':['amp_enabled','amp_type','amp_gain','amp_tone','amp_level_db','reference_cab_enabled','svt_controls_enabled','svt_bass','svt_mid','svt_treble','svt_mid_frequency','svt_ultra_hi','orange_fac_enabled','orange_fac_position','orange_controls_enabled','orange_bass','orange_treble','orange_volume','b15_controls_enabled','b15_bass','b15_treble','b15_interstage_enabled','b15_volume','b15_ultra_hi','b15_ultra_lo','amp_eq3_enabled','amp_eq3_bass','amp_eq3_mid','amp_eq3_treble','aguilar_deep','aguilar_bright','vox_tremolo','marshall_channel','amp_input_pad','roland_space','fishman_phase','twin_channel','twin_bright_normal','twin_bright_vibrato','twin_reverb','twin_speed','twin_intensity','bassman_channel','bassman_normal_volume','bassman_bright_volume'],
  'Cabina':['cab_enabled','cab_type','cab_mix'],
  'Afinador':['tuner_enabled','tuner_mute','tuner_reference_hz'],
  'Puerta de ruido':['gate_enabled','gate_threshold_db','gate_attack_ms','gate_hold_ms','gate_release_ms','gate_range_db'],
  'IR acústica / cabina':['ir_enabled','ir_mix','ir_gain_db'],
  'Ecualizador':['eq_enabled','hp_hz','lp_hz','low_db','low_hz','mid_db','mid_hz','mid_q','high_db','high_hz','notch_hz','notch_q','notch_db'],
  'Compresor':['comp_enabled','comp_rms','comp_threshold_db','comp_ratio','comp_attack_ms','comp_release_ms','comp_knee_db','comp_makeup_db'],
  'Modulación':['mod_enabled','mod_type','mod_mix','mod_rate_hz','mod_depth_ms','mod_feedback'],
  'Smart Delay':['delay_enabled','delay_sync','bpm','delay_beats','delay_ms','delay_ping_pong','delay_mix','delay_feedback','delay_color','delay_drive','delay_mod','delay_hp_hz','delay_lp_hz'],
  'Reverb':['reverb_enabled','reverb_fdn_enabled','reverb_type','reverb_mix','reverb_decay','reverb_damping','reverb_predelay_ms','reverb_shimmer','reverb_hp_hz','reverb_lp_hz','fx_routing'],
  'Metrónomo':['metro_enabled','metro_beats','metro_division','metro_level_db','metro_tone_hz','metro_accent'],
  'SOLO':['solo_boost_db','solo_presence_db','solo_delay_mix'],
  'Looper':['loop_quantize','loop_beats','loop_level','loop_feedback'],
  'Entrada y salida':['input_gain_db','output_gain_db','polarity','bypass']
};
const DESCRIPTIONS = {'factory-neutral':'Un punto de partida limpio. Hazlo tuyo.','factory-warm':'Cuerpo, calidez y una dinámica que respira.','factory-ambient':'Cada arpegio encuentra su espacio.','factory-solo':'Presencia y repeticiones que siguen tu pulso.'};
const signed = n => `${n>0?'+':''}${Number(n).toLocaleString('es',{maximumFractionDigits:1})}`;
const percent = n => `${Math.round(n*100)} %`;
let eq8Graph, master31, store, assistant, catalog, hardware, selectedPreset = null, selectedVersion = null, selectedEffect = 'Ecualizador';
let pendingProposal = null, toastTimer, busyAudio = false, metrics = null, taps = [], midiAccess = null, midiTicks = [], midiClockCounter = 0, lastCurrentPreset = null, ainsteinLibrary = null, voicePanel=null;
const midiCC = new Map();
const audio = new PedalAudio({onMetrics:updateMetrics,onStatus:updateAudioStatus});
const run = fn => { try { return fn(); } catch(error) { notify(error.message, 'error'); render(); return null; } };
function notify(message, kind = '') {
  const el = $('#toast'); el.textContent = message; el.className = `toast ${kind}`; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>el.hidden=true,kind==='error'?6500:3800);
}
function showDialog(id) { const dialog=$(`#${id}`); if(!dialog.open)dialog.showModal(); }
const compactWorkspace=window.matchMedia('(max-width:1099px)');
let activeMobilePanel=null, panelReturnFocus=null, panelReturnId=null, panelReturnKey=null;
const inertBeforePanel=new Map(), panelAttributes=new Map();
function closeMobilePanel(name,restore=true){
  if(!activeMobilePanel||name&&name!==activeMobilePanel)return;
  const closingPanel=activeMobilePanel, panel=$(`.${activeMobilePanel}`);
  document.body.classList.remove('inspector-open','library-open');
  for(const [element,wasInert] of inertBeforePanel)element.inert=wasInert;
  inertBeforePanel.clear();
  if(panel){
    for(const [attribute,value] of panelAttributes){if(value===null)panel.removeAttribute(attribute);else panel.setAttribute(attribute,value);}
  }
  panelAttributes.clear();
  $('#inspector-toggle')?.setAttribute('aria-expanded','false');$('#library-toggle')?.setAttribute('aria-expanded','false');
  activeMobilePanel=null;
  const returnTarget=panelReturnFocus?.isConnected?panelReturnFocus:
    panelReturnId?document.getElementById(panelReturnId):
    panelReturnKey?$$('[data-focus-key]').find(element=>element.dataset.focusKey===panelReturnKey):null;
  if(restore)(returnTarget||$(`#${closingPanel}-toggle`))?.focus({preventScroll:true});
  panelReturnFocus=null;panelReturnId=null;panelReturnKey=null;
}
function openMobilePanel(name){
  if(!compactWorkspace.matches||activeMobilePanel===name||$$('dialog').some(dialog=>dialog.open))return;
  const panel=$(`.${name}`);if(!panel)return;
  const returnFocus=document.activeElement;
  closeMobilePanel(null,false);activeMobilePanel=name;panelReturnFocus=returnFocus;
  panelReturnId=returnFocus?.id||null;panelReturnKey=returnFocus?.dataset?.focusKey||null;
  for(const attribute of ['role','aria-modal','tabindex','aria-label'])panelAttributes.set(attribute,panel.getAttribute(attribute));
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('tabindex','-1');
  panel.setAttribute('aria-label',name==='inspector'?'Controles del sonido':'Biblioteca de presets');
  document.body.classList.add(`${name}-open`);
  $(`#${name}-toggle`)?.setAttribute('aria-expanded','true');
  $$('.main-stage,.engine-bar,.app-header,.library,.inspector').forEach(element=>{
    if(element!==panel&&!element.contains(panel)){inertBeforePanel.set(element,element.inert);element.inert=true;}
  });
  panel.focus({preventScroll:true});
}
for(const name of ['inspector','library']){
  $(`#${name}-toggle`)?.addEventListener('click',()=>activeMobilePanel===name?closeMobilePanel(name):openMobilePanel(name));
  $(`#${name}-close`)?.addEventListener('click',()=>closeMobilePanel(name));
  $(`#${name}-backdrop`)?.addEventListener('click',()=>closeMobilePanel(name));
  $(`#${name}-toggle`)?.setAttribute('aria-expanded','false');
}
compactWorkspace.addEventListener('change',()=>{if(!compactWorkspace.matches)closeMobilePanel(null,false);});
document.addEventListener('keydown',event=>{
  if(!activeMobilePanel||!compactWorkspace.matches)return;
  const panel=$(`.${activeMobilePanel}`);if(!panel)return;
  if(event.key==='Escape'){event.preventDefault();closeMobilePanel(null);return;}
  if(event.key!=='Tab')return;
  const focusable=[...panel.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(element=>element.getClientRects().length);
  const first=focusable[0],last=focusable.at(-1),current=document.activeElement;
  if(!first){event.preventDefault();panel.focus();return;}
  if(event.shiftKey&&(current===panel||current===first||!panel.contains(current))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(current===panel||current===last||!panel.contains(current))){event.preventDefault();first.focus();}
});
$$('[data-close]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.close).close()));
$$('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}));
$('#help-button').addEventListener('click',()=>showDialog('help-dialog'));

// The console navigation follows its actual section instead of a fixed EFECTOS state.
const consoleTabs=$$('.console-tab[href^="#"]');
let navigationGestureUntil=0;
function selectConsoleTab(selected){
  if(!selected)return;
  consoleTabs.forEach(tab=>{
    const current=tab===selected;tab.classList.toggle('selected',current);
    if(current)tab.setAttribute('aria-current','location');else tab.removeAttribute('aria-current');
  });
}
function consoleTabForHash(hash){return consoleTabs.find(tab=>tab.getAttribute('href')===hash);}
consoleTabs.forEach(tab=>tab.addEventListener('click',()=>{
  navigationGestureUntil=performance.now()+700;selectConsoleTab(tab);
}));
window.addEventListener('hashchange',()=>selectConsoleTab(consoleTabForHash(window.location.hash)));
selectConsoleTab(consoleTabForHash(window.location.hash)||consoleTabs.find(tab=>tab.classList.contains('selected'))||consoleTabs[0]);
if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    if(performance.now()<navigationGestureUntil)return;
    const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>Math.abs(a.boundingClientRect.top-100)-Math.abs(b.boundingClientRect.top-100));
    if(visible[0])selectConsoleTab(consoleTabForHash(`#${visible[0].target.id}`));
  },{rootMargin:'-80px 0px -65% 0px',threshold:0});
  consoleTabs.forEach(tab=>{const section=document.getElementById(tab.getAttribute('href').slice(1));if(section)observer.observe(section);});
}

function renderLibrary() {
  const presets=store.listPresets(), query=$('#preset-search').value.toLocaleLowerCase('es');
  const list=$('#preset-list'); list.replaceChildren();
  $('#preset-count').textContent=String(presets.length).padStart(2,'0');
  let index=0;
  for(const [origin,title,iconName] of [['factory','BIBLIOTECA DE FÁBRICA','folder'],['user','MIS SONIDOS','music']]) {
    const heading=document.createElement('div');heading.className=`preset-group-heading ${origin}`;heading.innerHTML=`${icon(iconName)}<span>${title}</span>`;list.append(heading);
    const filtered=presets.filter(p=>p.origin===origin&&`${p.name} ${Object.values(p.hierarchy).join(' ')}`.toLocaleLowerCase('es').includes(query));
    for(const preset of filtered) {
      index++;
      const wrap=document.createElement('div');
      const button=document.createElement('button');button.type='button';button.className=`preset-button${selectedPreset===preset.id?' active':''}`;button.setAttribute('aria-pressed',String(selectedPreset===preset.id));
      const editionName=(window.desktopBridge.bootstrap.instrument?.name||'Acústica').toLocaleUpperCase('es');
      button.innerHTML=`<span class="preset-index">${String(index).padStart(2,'0')}</span><span class="preset-button-content"><strong>${escape(preset.name)}</strong><small>${escape(origin==='factory'?`${editionName} · FÁBRICA`:`${preset.hierarchy.song} · v${preset.version}`)}</small></span>${preset.verified?`<span class="preset-check" title="Verificado">${icon('check-circle')}</span>`:''}`;
      button.addEventListener('click',()=>{
        selectedVersion=selectedPreset===preset.id ? selectedVersion??preset.version : preset.version;
        selectedPreset=preset.id;
        loadSelected();
      });wrap.append(button);
      if(preset.id===selectedPreset&&preset.versions.length>1){
        const label=document.createElement('label');label.className='version-label';label.style.cssText='display:flex;justify-content:flex-end;gap:6px;align-items:center;font-size:8px;color:#7c90a7;margin:-3px 8px 7px';label.textContent='Versión';
        const select=document.createElement('select');select.className='version-picker';select.setAttribute('aria-label',`Versión de ${preset.name}`);
        preset.versions.forEach(v=>{const option=new Option(`v${v}`,String(v));option.selected=v===(selectedVersion??preset.version);select.add(option);});select.addEventListener('change',()=>{selectedVersion=Number(select.value);loadSelected();});label.append(select);wrap.append(label);
      }
      list.append(wrap);
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='empty-library';empty.textContent=query?'Sin resultados.':'Tus ideas tienen un lugar aquí. Guarda tu primer sonido.';list.append(empty);}
  }
  $('#load-preset').disabled=!selectedPreset;
  $('#verify-preset').disabled=!selectedPreset||store.concert;
  $('#verify-preset').title=store.concert?'Desactiva modo concierto para verificar.':'Marca el preset después de probarlo con tu equipo.';
  const hint=$('.library-bottom p');
  hint.classList.toggle('library-warning',store.persistence!=='local');
  hint.innerHTML=store.persistence==='local'?'<span class="small-dot"></span> Tus presets se guardan dentro de GuitAIr.':'Almacenamiento no disponible. Exporta tus presets antes de cerrar.';
}
function loadSelected(){
  if(!selectedPreset)return;
  const previous=store.currentPreset;
  try{
    store.loadPreset(selectedPreset,selectedVersion);
    const preset=store.currentPreset,p=store.params;
    if(p.saturation_enabled||p.wah_enabled||p.pitch_enabled||[1,2].includes(p.amp_type)){
      $('[data-bank="guitar"]')?.click();
    }
    notify(preset.name+(audio.running?' · Activo':' · Listo. Inicia audio o pulsa «Probar toma real».'),'success');
    closeMobilePanel('library');
  }catch(error){
    selectedPreset=previous?.id;selectedVersion=previous?.version;
    renderLibrary();notify(error.message,'error');
  }
}
$('#preset-search').addEventListener('input',renderLibrary);
$('#load-preset').addEventListener('click',loadSelected);
$('#verify-preset').addEventListener('click',()=>run(()=>{store.markVerified(selectedPreset,selectedVersion,true);notify('Preset marcado como verificado para tu prueba de sonido.','success');}));

function renderChain() {
  const focused = document.activeElement;
  const focusId = focused?.id;
  const focusKey = focused?.dataset?.focusKey;
  const params=store.params, chain=$('#effect-chain');document.querySelectorAll('#families .effect-card').forEach(c=>c.remove());chain.replaceChildren();
  params.order.forEach((id,position)=>{
    const effect=EFFECTS[id],enabled=id===0?(params.eq_enabled||params.eq8_enabled):params[effect.enable],card=document.createElement('article');card.className=`effect-card ${enabled?'enabled':'disabled'}${selectedEffect===effect.name?' selected':''}`;card.style.setProperty('--effect-color',effect.color);
    card.innerHTML=`<button class="effect-main" type="button" aria-label="Editar ${escape(effect.name)}" aria-pressed="${selectedEffect===effect.name}"><span class="effect-card-top"><span class="effect-number">0${position+1}</span><span class="effect-led"></span></span><span class="effect-name">${effect.short}</span><span class="effect-subtitle">${effect.subtitle}</span><span class="effect-graph" aria-hidden="true"><svg viewBox="0 0 90 36"><path d="${effect.graph}"/></svg></span><span class="effect-value">${escape(effect.summary(params))}</span></button><div class="effect-bottom"><button class="effect-toggle" aria-label="${enabled?'Desactivar':'Activar'} ${effect.name}" aria-pressed="${enabled}">${enabled?'● ACTIVO':'○ APAGADO'}</button><span class="effect-order"><button class="order-prev" aria-label="Mover ${effect.name} antes" title="Mover antes">←</button><button class="order-next" aria-label="Mover ${effect.name} después" title="Mover después">→</button></span></div>`;
    card.querySelector('.effect-main').dataset.focusKey=`effect-${id}`;
    card.querySelector('.effect-toggle').dataset.focusKey=`effect-toggle-${id}`;
    const knobs=document.createElement('div');knobs.className='effect-knobs';
    const frontControls=id===3?[...QUICK_CONTROLS[id],[params.delay_sync?'delay_beats':'delay_ms',params.delay_sync?'PULSO':'TIEMPO']]:QUICK_CONTROLS[id];
    knobs.innerHTML=frontControls.map(([key,title])=>{
      const spec=catalog.specs[key];
      return `<div class="quick-parameter"><label for="quick-${key}">${title}</label><input id="quick-${key}" data-hardware-key="${key}" type="range" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${params[key]}" aria-label="${escape(spec.label)} · ${escape(effect.name)}"${store.concert?' disabled':''}><output for="quick-${key}">${escape(formatHardwareValue(key,params[key],spec))}</output></div>`;
    }).join('');
    card.querySelector('.effect-bottom').before(knobs);
    knobs.querySelectorAll('input').forEach(range=>range.addEventListener('change',()=>commit({[range.dataset.hardwareKey]:Number(range.value)},catalog.specs[range.dataset.hardwareKey].label)));
    card.querySelector('.effect-main').addEventListener('click',()=>id===0?consoleTabForHash('#graphic-eq-panel').click():fxDetails.open(effect.name));
    card.querySelector('.effect-toggle').disabled=store.concert;
    decoratePedal(card,id,params,catalog,commit);
    card.querySelector('.effect-toggle').addEventListener('click',()=>commit(id===0&&enabled?{eq_enabled:false,eq8_enabled:false}:{[effect.enable]:!store.params[effect.enable]},effect.name));
    card.querySelector('.order-prev').disabled=position===0||store.concert;
    card.querySelector('.order-next').disabled=position===4||store.concert;
    const move=offset=>{const order=store.params.order;[order[position],order[position+offset]]=[order[position+offset],order[position]];commit({order},'Reordenar cadena');};
    card.querySelector('.order-prev').dataset.focusKey=`effect-prev-${id}`;
    card.querySelector('.order-next').dataset.focusKey=`effect-next-${id}`;
    card.querySelector('.order-prev').addEventListener('click',()=>move(-1));card.querySelector('.order-next').addEventListener('click',()=>move(1));chain.append(card);
  });
  hardware?.mount(chain);
  renderGuitarModules({params,catalog,locked:store.concert,commit,edit:name=>['Drive','Wah','Cabina','Pitch / octavador'].includes(name)?fxDetails.open(name):(window.guitairLiveWorkspace?.setView(false),selectGroup(name)),hardware,format:formatHardwareValue});blackCards(params);document.dispatchEvent(new Event('guitair-bank-rendered'));
  const restore=focusId?document.getElementById(focusId):focusKey?[...document.querySelectorAll('[data-focus-key]')].find(button=>button.dataset.focusKey===focusKey):null;
  if(restore&&restore!==focused&&restore.isConnected)restore.focus({preventScroll:true});
  $('.chain-route>span:nth-of-type(2)').textContent=params.order.map(i=>['EQ','COMP','MOD','DELAY','REVERB'][i]).join(' · ');
}

function createGraphicEQ() {
  eq8Graph=createLedEQ({frequencies:EQ_FREQUENCIES,keyFor:f=>`eq8_${f}_db`,min:-12,max:12,disabledBands:f=>store.params[`eq8_${f}_type`]>=3,onChange:(key,value)=>commit({[key]:value,eq8_enabled:true},'EQ de 8 puntos')});
  eq8Graph.element.querySelector('svg').setAttribute('preserveAspectRatio','none');
  document.getElementById('graphic-eq-panel').querySelector('.graphic-eq-header').after(eq8Graph.element);
  const container=$('#graphic-eq-bands');container.replaceChildren();
  EQ_FREQUENCIES.forEach(frequency=>{
    const key=`eq8_${frequency}_db`,typeKey=`eq8_${frequency}_type`,spec=catalog.specs[key],label=frequency>=1000?`${frequency/1000}k`:`${frequency}`;
    const band=document.createElement('div');band.className='eq-band';band.dataset.frequency=frequency;
    band.innerHTML=`<label for="param-${key}">${label}<small>Hz</small></label><select id="param-${typeKey}" aria-label="Tipo de filtro ${frequency} Hz">${FILTER_TYPES.map((type,index)=>`<option value="${index}">${type}</option>`).join('')}</select><div class="eq-fader"><span class="eq-zero" aria-hidden="true"></span><input type="range" id="param-${key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" aria-label="Ganancia ${frequency} Hz" aria-describedby="eq-gain-hint"></div><span class="eq-band-value"><input type="number" id="number-${key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" aria-label="Ganancia ${frequency} Hz, dB"><small>dB</small></span>`;
    const range=band.querySelector('[type=range]'),number=band.querySelector('[type=number]');
    range.setAttribute('aria-orientation','vertical');
    range.addEventListener('input',()=>number.value=range.value);
    range.addEventListener('change',()=>commit({[key]:Number(range.value)},`EQ gráfico ${frequency} Hz`));
    number.addEventListener('change',()=>commit({[key]:Number(number.value)},`EQ gráfico ${frequency} Hz`));
    band.querySelector('select').addEventListener('change',event=>commit({[typeKey]:Number(event.target.value)},`Filtro EQ ${frequency} Hz`));
    container.append(band);
  });
}
function alignEqScale(){
  const panel=$('#graphic-eq-panel'),fader=panel?.querySelector('.eq-fader'),scale=panel?.querySelector('.eq-scale-labels');
  if(!fader||!scale)return;
  const frame=panel.getBoundingClientRect(),track=fader.getBoundingClientRect();
  scale.style.top=`${track.top-frame.top+13}px`;
  scale.style.height=`${Math.max(0,track.height-26)}px`;
  scale.style.bottom='auto';
}
if('ResizeObserver'in window)new ResizeObserver(()=>requestAnimationFrame(alignEqScale)).observe($('#graphic-eq-panel'));
else window.addEventListener('resize',alignEqScale);
document.fonts?.ready.then(alignEqScale);
$('#graphic-eq-toggle').addEventListener('click',()=>commit({eq8_enabled:!store.params.eq8_enabled},'EQ gráfico de 8 bandas'));
$('#graphic-eq-reset').addEventListener('click',()=>commit(Object.fromEntries(EQ_FREQUENCIES.flatMap(frequency=>[[`eq8_${frequency}_db`,0],[`eq8_${frequency}_type`,0]])),'Restablecer EQ gráfico'));
$('#legacy-eq-button').addEventListener('click',()=>{const dlg=$('#fx-details');if(dlg?.open){dlg.addEventListener('close',()=>fxDetails.open('Ecualizador'),{once:true});dlg.close();}else fxDetails.open('Ecualizador');});
$('#metro-toggle').addEventListener('click',()=>commit({metro_enabled:!store.params.metro_enabled},'Metrónomo'));
$('#metro-settings').addEventListener('click',()=>selectGroup('Metrónomo'));
$('#metro-tempo').addEventListener('change',event=>commit({bpm:Number(event.target.value)},'Tempo del metrónomo'));

function createInspector() {
  const container=$('#inspector-groups');container.replaceChildren();
  for(const [group,keys] of Object.entries(GROUPS)){
    const details=document.createElement('details');details.className='parameter-group';details.dataset.group=group;details.open=group===selectedEffect;
    const summary=document.createElement('summary');summary.textContent=group;details.append(summary);
    summary.addEventListener('click',()=>{if(!details.open){selectedEffect=group;$('#inspector-title').textContent=group;renderChain();}});
    const fields=document.createElement('div');fields.className='parameter-fields';
    if(group==='Amplificador'){
      const face=document.createElement('div');face.id='selected-amp-face';face.hidden=true;fields.append(face);
    }
    const notes={'Ecualizador':'Ajusta el EQ de 3 bandas aquí y el gráfico de 8 en el centro. Si el realce total con el compresor supera +6 dB, se reduce el nivel conservando la curva.','Compresor':'La salida compensa hasta +6 dB. Comparte ese margen con el realce de los dos ecualizadores del pedal.','Smart Delay':'Dry / wet: 0 = señal seca, 1 = sólo repeticiones. Las figuras usan el BPM de TAP TEMPO.','Reverb':'Los cortes filtran la cola de reverb; la señal seca conserva su sonido.','Metrónomo':'Comparte el BPM de TAP TEMPO y del delay. Pulsos por compás, subdivisión, acento, tono y volumen independientes.'};
    if(group==='Amplificador'&&catalog.specs.amp_type.choices)notes[group]='Los modelos de referencia de esta edición están pendientes de calibración con equipos físicos.';
    if(notes[group]){const note=document.createElement('p');note.className='parameter-note';note.textContent=notes[group];fields.append(note);}
    keys.filter(key=>key in catalog.specs).forEach(key=>{
      const spec=catalog.specs[key], row=document.createElement('div');row.dataset.param=key;
      const choices=spec.choices?.map((label,i)=>[spec.choice_ids?.[i]??i,label]) ?? SELECT_OPTIONS[key];
      if(choices){
        const options=choices.filter(([value])=>key==='delay_sync'||value>=spec.min&&value<=spec.max);
        row.className='parameter-row';row.innerHTML=`<div class="parameter-top"><label class="parameter-label" for="param-${key}">${escape(key==='delay_sync'?'Unidad del tiempo':spec.label)}</label></div><select id="param-${key}">${options.map(([value,label])=>`<option value="${value}">${escape(label)}</option>`).join('')}</select>`;
        row.querySelector('select').addEventListener('change',event=>commit({[key]:key==='delay_sync'?event.target.value==='1':Number(event.target.value)},spec.label));
      }else if(spec.kind==='boolean'){
        row.className='parameter-boolean';row.innerHTML=`<label class="parameter-label" for="param-${key}">${escape(spec.label)}</label><input id="param-${key}" type="checkbox" aria-label="${escape(spec.label)}">`;
        row.querySelector('input').addEventListener('change',e=>commit({[key]:e.target.checked},spec.label));
      }else{
        row.className='parameter-row';row.innerHTML=`<div class="parameter-top"><label class="parameter-label" for="param-${key}">${escape(spec.label)}</label><span class="parameter-value"><input type="number" id="number-${key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" aria-label="${escape(spec.label)}, valor"><small>${escape(spec.unit)}</small></span></div><input type="range" id="param-${key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" aria-label="${escape(spec.label)}"><div class="parameter-scale"><span>${spec.min}</span><span>${spec.max}</span></div>`;
        const range=row.querySelector('[type=range]'), number=row.querySelector('[type=number]');
        range.addEventListener('input',()=>{number.value=range.value;range.style.setProperty('--fill',`${(Number(range.value)-spec.min)/(spec.max-spec.min)*100}%`);});
        range.addEventListener('change',()=>commit({[key]:Number(range.value)},spec.label));
        number.addEventListener('change',()=>commit({[key]:Number(number.value)},spec.label));
      }
      fields.append(row);
    });details.append(fields);container.append(details);
  }
}
function selectGroup(name){
  selectedEffect=name;$('#inspector-title').textContent=name;
  $$('.parameter-group').forEach(details=>details.open=details.dataset.group===name);
  renderChain();
  const group=$$('.parameter-group').find(d=>d.dataset.group===name), scroller=$('#inspector-groups');
  if(group)scroller.scrollTop=group.offsetTop-scroller.offsetTop;
  openMobilePanel('inspector');
}
function updateInspector(){
  const params=store.params;
  const slot=document.getElementById('selected-amp-face');
  if(slot && slot.dataset.type!==String(params.amp_type)){
    const face=ampFace(params.amp_type);
    slot.replaceChildren(...(face?[face]:[]));slot.hidden=!face;slot.dataset.type=String(params.amp_type);
  }
  for(const [key,spec] of Object.entries(catalog.specs)){
    if(key==='order')continue;
    const input=$(`#param-${key}`),number=$(`#number-${key}`);if(!input)continue;
    if(input.tagName==='SELECT'){
      if(key==='amp_type'){
        input.querySelector('[data-legacy]')?.remove();
        if([1,2].includes(params.amp_type)){
          const opt=new Option(params.amp_type===1?'Crunch · preset':'Lead · preset',params.amp_type);
          opt.dataset.legacy='';input.add(opt);
        }
      }
      const value=String(typeof params[key]==='boolean'?Number(params[key]):params[key]);
      if(![...input.options].some(option=>option.value===value)&&key==='delay_beats'){
        input.querySelector('[data-custom]')?.remove();const option=new Option(`${Number(params[key]).toLocaleString('es',{maximumFractionDigits:4})} negras · personalizado`,value);option.dataset.custom='true';input.add(option);
      }
      input.value=value;
    }else if(spec.kind==='boolean')input.checked=params[key];else input.value=params[key];
    input.disabled=store.concert&&!['bpm','tuner_enabled','tuner_reference_hz'].includes(key);
    if(number){number.value=params[key];number.disabled=input.disabled;input.style.setProperty('--fill',`${(params[key]-spec.min)/(spec.max-spec.min)*100}%`);}
  }
  $('[data-param="delay_ms"]').hidden=params.delay_sync;
  $('[data-param="delay_beats"]').hidden=!params.delay_sync;
  $('[data-param="delay_drive"]').hidden=params.delay_color===0;
  $('[data-param="saturation_tone"]').hidden=params.saturation_type===0;
  $('[data-param="wah_position"]').hidden=params.wah_auto;
  $('[data-param="wah_depth"]').hidden=!params.wah_auto;
  const modFeedback=$('[data-param="mod_feedback"]');
  if(modFeedback)modFeedback.hidden=![1,2].includes(Number(params.mod_type));
  const svt=[12,15].includes(params.amp_type);
  const supportsEq3=[3,4,5,6,8,9,10,13,14,16,17,18].includes(params.amp_type);
  const eq3=supportsEq3&&params.amp_eq3_enabled;
  for(const key of ['amp_eq3_enabled','amp_eq3_bass','amp_eq3_mid','amp_eq3_treble','aguilar_deep','aguilar_bright']){
    const row=document.querySelector('[data-param="'+key+'"]');
    if(row) row.hidden=!supportsEq3 || (key!=='amp_eq3_enabled'&&!eq3) ||
      (key==='amp_eq3_mid'&&params.amp_type===5) || (key.startsWith('aguilar_')&&params.amp_type!==13);
  }
  const padRow=document.querySelector('[data-param="amp_input_pad"]');
  if(padRow) {
    const db={3:6,4:6,6:6,7:6,8:10,12:15,13:6,14:10,15:15}[params.amp_type];
    padRow.hidden=db===undefined;
    if(db!==undefined) {
      const label='Entrada de baja sensibilidad (−'+db+' dB)';
      padRow.querySelector('label').textContent=label;
      padRow.querySelector('input').setAttribute('aria-label',label);
    }
  }
  const marshallChannel=document.querySelector('[data-param="marshall_channel"]');
  if(marshallChannel) marshallChannel.hidden=params.amp_type!==4;
  const voxTrem=document.querySelector('[data-param="vox_tremolo"]');
  if(voxTrem) voxTrem.hidden=params.amp_type!==5;
  const rolandSpace=document.querySelector('[data-param="roland_space"]');
  if(rolandSpace) rolandSpace.hidden=params.amp_type!==10;
  const fishmanPhase=document.querySelector('[data-param="fishman_phase"]');
  if(fishmanPhase) fishmanPhase.hidden=params.amp_type!==9;
  for(const key of ['b15_interstage_enabled','b15_volume','b15_ultra_hi','b15_ultra_lo']){
    const row=document.querySelector('[data-param="'+key+'"]');
    if(row) row.hidden=params.amp_type!==11 || (key!=='b15_interstage_enabled'&&!params.b15_interstage_enabled);
  }
  const portaflex=params.amp_type===11&&params.b15_controls_enabled;
  for(const key of ['b15_controls_enabled','b15_bass','b15_treble']){
    const row=document.querySelector('[data-param="'+key+'"]');
    if(row) row.hidden=params.amp_type!==11 || (key!=='b15_controls_enabled'&&!portaflex);
  }
  const orange=params.amp_type===7&&params.orange_controls_enabled;
  for(const key of ['orange_controls_enabled','orange_bass','orange_treble','orange_volume']){
    const row=$(`[data-param="${key}"]`);
    if(row)row.hidden=params.amp_type!==7||(key!=='orange_controls_enabled'&&!orange);
  }
  for(const key of ['orange_fac_enabled','orange_fac_position']){
    const row=$(`[data-param="${key}"]`);
    if(row)row.hidden=params.amp_type!==7||(key==='orange_fac_position'&&!params.orange_fac_enabled);
  }
  for(const key of ['svt_controls_enabled','svt_bass','svt_mid','svt_treble','svt_mid_frequency','svt_ultra_hi']){
    const row=$(`[data-param="${key}"]`);
    if(row)row.hidden=!svt||(key!=='svt_controls_enabled'&&!params.svt_controls_enabled);
  }
  $('[data-param="amp_tone"]').hidden=(svt&&params.svt_controls_enabled)||orange||portaflex||eq3;
  $('[data-param="amp_gain"]').hidden=orange;
  EQ_FREQUENCIES.forEach(frequency=>{
    const cut=params[`eq8_${frequency}_type`]>=3,range=$(`#param-eq8_${frequency}_db`),number=$(`#number-eq8_${frequency}_db`);
    range.disabled=number.disabled=store.concert||cut;
    $(`[data-frequency="${frequency}"]`).classList.toggle('is-cut',cut);
  });
}
// Only a manual edit activates a pedal. Presets and explicit OFF stay exact.
function pedalEdit(key,value,p){
  const stage=pedalStage(key), changes={[key]:value};
  if(key===stage+'_enabled'&&!value)return changes;
  changes[stage+'_enabled']=true;
  // Respect an explicit dry setting. Restore the catalog mix only for a
  // deliberate activation or a different control when the pedal was silent.
  if(['reverb','mod','delay'].includes(stage)){
    const mix=stage+'_mix';
    if(key!==mix&&!p[mix])changes[mix]=catalog.specs[mix].default;
  }
  return changes;
}
const pedalStage=key=>key.startsWith('eq8_')?'eq8':GROUPS.Ecualizador.includes(key)?'eq':key.split('_')[0];
const pedalKey=key=>key.startsWith('eq8_')||GROUPS.Ecualizador.includes(key)||/^(saturation|pitch|wah|cab|mod|comp|delay|reverb)_/.test(key);
// Stream edits without replacing the DOM under the pointer. 'change' commits once.
document.addEventListener('input',event=>{
  const el=event.target;
  if(!store||store.concert||!audio.running||el.type!=='range')return;
  const key=el.dataset.hardwareKey||el.id.replace(/^param-/,'');
  if(!pedalKey(key)||!catalog.specs[key])return;
  const p=store.params,v=Number(el.value);
  audio.set(v===p[key]?p:{...p,...pedalEdit(key,v,p)});
});
function commit(changes,reason){
  return run(()=>{
    if(Object.keys(changes).length===1 && Object.hasOwn(changes,'amp_type')){
      const setup=window.guitairDesktop?.ampControls?.start(changes.amp_type);
      if(changes.amp_type===store.params.amp_type)return;
      if(setup)changes={...setup,...changes,amp_enabled:true};
    }
    const keys=Object.keys(changes);
    if(keys.length===1&&pedalKey(keys[0])){
      changes=pedalEdit(keys[0],changes[keys[0]],store.params);
      if(store.params.bypass)notify('BYPASS activo. Desactívalo para escuchar los efectos.');
    }
    return store.apply(changes,reason);
  });
}
function render(){
  if(!store)return;
  const params=store.params, current=store.currentPreset;
  const currentKey=current?`${current.id}:${current.version}`:null;
  if(currentKey&&currentKey!==lastCurrentPreset){selectedPreset=current.id;selectedVersion=current.version;}lastCurrentPreset=currentKey;
  const match=current||store.listPresets().find(p=>JSON.stringify(p.params)===JSON.stringify(params));
  const modified=current&&Object.keys(params).some(k=>!k.startsWith('master_eq31_')&&JSON.stringify(params[k])!==JSON.stringify(current.params[k]));
  $('#scene-title').textContent=current?.name||match?.name||'Mi sonido';
  $('#scene-status').textContent=store.concert?'CONCIERTO':modified?'AJUSTADO':current?.verified?'VERIFICADO':current?`VERSIÓN ${current.version}`:match?'DE FÁBRICA':'SIN GUARDAR';
  $('#scene-description').textContent=modified?'Ajustes nuevos listos para guardar en tu repertorio.':DESCRIPTIONS[match?.id]||(current?`${current.hierarchy.song} · ${current.hierarchy.section}`:'Un sonido propio, a tu manera.');
  const breadcrumb=$('#scene-breadcrumb');breadcrumb.replaceChildren();
  const h=current?.hierarchy;breadcrumb.append(document.createTextNode(h?`${h.artist} `:'MI ESPACIO '));const separator=document.createElement('span');separator.textContent='/';breadcrumb.append(separator,document.createTextNode(h?` ${h.guitar}`:' '+(window.desktopBridge.bootstrap.instrument?.name||'GUITARRA ACÚSTICA')));
  $('#undo-button').disabled=!store.canUndo||store.concert;$('#redo-button').disabled=!store.canRedo||store.concert;
  $('#bypass-button').setAttribute('aria-pressed',String(params.bypass));$('#bypass-button').disabled=store.concert;
  $('#concert-button').setAttribute('aria-pressed',String(store.concert));document.body.classList.toggle('is-concert',store.concert);
  $('#tempo-number').textContent=Math.round(params.bpm);$('#solo-summary').innerHTML=`+${Number(params.solo_boost_db).toLocaleString('es')} dB <span>BOOST</span>`;
  $('#quantize-button').setAttribute('aria-pressed',String(params.loop_quantize));$('#quantize-button').disabled=store.concert;$('#loop-beats-value').textContent=`${params.loop_beats}/4`;
  $('#graphic-eq-toggle').setAttribute('aria-pressed',String(params.eq8_enabled));$('#graphic-eq-toggle').textContent=params.eq8_enabled?'● 8 bandas activo':'○ Activar 8 bandas';$('#graphic-eq-toggle').disabled=store.concert;$('#graphic-eq-reset').disabled=store.concert;
  $('#graphic-eq-panel').classList.toggle('eq-inactive',!params.eq8_enabled);$('#graphic-eq-status').textContent=params.eq8_enabled?'En la cadena de sonido':'Actívalo para añadirlo al EQ clásico';
  $('#metro-toggle').setAttribute('aria-pressed',String(params.metro_enabled));$('#metro-toggle').textContent=params.metro_enabled?'● Metrónomo activo':'○ Activar metrónomo';$('#metro-toggle').disabled=store.concert;
  $('#metro-summary').textContent=`${Math.round(params.bpm)} BPM · ${params.metro_beats} pulsos · ${params.metro_division} clic${params.metro_division===1?'':'s'} / pulso`;
  $('#metro-tempo').value=params.bpm;
  if(!audio.running||!params.metro_enabled)$('#metro-beat').textContent=params.metro_enabled?'Sonará al iniciar audio':'Apagado';
  $('[data-loop="Clear"]').disabled=store.concert;
  renderLibrary();renderChain();updateInspector();hardware?.sync(params);master31?.sync(params,store.concert);eq8Graph?.sync(params,store.concert);
  if(pendingProposal&&pendingProposal.revision!==store.revision){assistant.reject(pendingProposal);pendingProposal=null;$('#assistant-result').hidden=true;}
}
$('#undo-button').addEventListener('click',()=>run(()=>store.undo()));$('#redo-button').addEventListener('click',()=>run(()=>store.redo()));
$('#concert-button').addEventListener('click',()=>run(()=>{store.setConcert(!store.concert);notify(store.concert?'Modo concierto: ajustes bloqueados; presets verificados, SOLO y looper disponibles.':'Modo edición activado.');}));
$('#bypass-button').addEventListener('click',()=>commit({bypass:!store.params.bypass},'Bypass'));
$('#quantize-button').addEventListener('click',()=>commit({loop_quantize:!store.params.loop_quantize},'Cuantización del looper'));
function tapTempo(){
  const now=performance.now();if(taps.length&&now-taps.at(-1)>2200)taps=[];taps.push(now);taps=taps.slice(-6);
  if(taps.length>=2){const intervals=taps.slice(1).map((t,i)=>t-taps[i]);const average=intervals.reduce((a,b)=>a+b,0)/intervals.length;commit({bpm:Math.max(30,Math.min(300,Math.round(60000/average)))},'Tap tempo');}
  $('#tap-button').classList.add('tapped');setTimeout(()=>$('#tap-button').classList.remove('tapped'),120);
}
$('#tap-button').addEventListener('click',tapTempo);
function action(name){run(()=>{if(name==='Clear'&&store.concert)throw new Error('Modo concierto: desactívalo antes de borrar el loop.');audio.action(name);});}
$('#solo-button').addEventListener('click',()=>action('SoloToggle'));
$$('[data-loop]').forEach(button=>button.addEventListener('click',()=>action(button.dataset.loop)));

function formatTime(seconds){const safe=Math.round(Math.max(0,Number(seconds)||0)*10)/10;return `${String(Math.floor(safe/60)).padStart(2,'0')}:${(safe%60).toFixed(1).padStart(4,'0')}`;}
function updateMetrics(next){
  metrics=next;
  $('#scene-transition-status').textContent=next.scene_remaining_ms>0?`Transición a ${store?.currentPreset?.hierarchy.section||'sonido'} · ${Math.ceil(next.scene_remaining_ms)} ms restantes`:`${store?.currentPreset?.hierarchy.section||'Sonido actual'} · listo`;
  hardware?.updateMeters(next);
  for(const side of ['input','output']){
    const peak=Math.max(0,Number(next[`${side}_peak`])||0),db=20*Math.log10(Math.max(peak,1e-9));
    $(`#${side}-db`).innerHTML=`${db> -90?db.toFixed(1):'−∞'} <small>dBFS</small>`;$(`#${side}-db`).style.color=db>=-1?'var(--red)':'';$(`#${side}-meter`).style.width=`${Math.max(0,Math.min(100,(db+60)/60*100))}%`;
  }
  const reduction=Math.max(0,Number(next.compressor_reduction_db)||0);
  const pointer=document.querySelector('#my-board .gr-pointer')
  if(pointer){
    const db=store?.params.comp_enabled&&!store.params.bypass?Math.min(20,reduction):0
    const scale=[0,1,3,6,10,20]
    const i=scale.findIndex(v=>v>=db)
    const step=i>0?i-1+(db-scale[i-1])/(scale[i]-scale[i-1]):0
    pointer.style.transform='rotate('+(42-18*step)+'deg)'
  }
  $('#comp-reduction-db').textContent=`${reduction.toFixed(1)} dB`;
  $('#comp-reduction-meter').style.width=`${Math.min(100,reduction/24*100)}%`;
  $('#comp-reduction-track').setAttribute('aria-valuenow',Math.min(24,reduction).toFixed(1));
  const compDb=value=>Number.isFinite(Number(value))&&Number(value)>-120?`${Number(value).toFixed(1)} dBFS`:'−∞ dBFS';
  $('#comp-levels').textContent=`Entrada ${compDb(next.compressor_input_db)} · salida ${compDb(next.compressor_output_db)}`;
  $('#metro-beat').textContent=store?.params.metro_enabled?(audio.running?`Pulso ${Math.max(1,Number(next.metro_beat)||1)}`:'Sonará al iniciar audio'):'Apagado';
  $('#solo-button').setAttribute('aria-pressed',String(Boolean(next.solo)));
  window.dispatchEvent(new CustomEvent("benzai-meters",{detail:next}));
  const state=next.loop_state||'empty', labels={empty:'LISTO PARA GRABAR',recording:'GRABANDO',playing:'REPRODUCIENDO',overdubbing:'AÑADIENDO CAPA',stopped:'DETENIDO'};
  $('#loop-state').textContent=next.loop_pending?'ESPERANDO COMPÁS':labels[state]||state.toUpperCase();$('#loop-state').className=`loop-state ${state}`;
  $('.looper').className=`looper panel ${state}`;$('#loop-time').textContent=formatTime((state==='recording'||state==='stopped'?1:Math.max(0,Math.min(1,Number(next.loop_position)||0)))*(Number(next.loop_seconds)||0));$('#loop-total').textContent=`/ ${formatTime(next.loop_seconds)}`;
  $('#loop-progress').style.width=next.loop_seconds>0?`${Math.min(100,Math.max(0,Math.min(1,Number(next.loop_position)||0))*100)}%`:'0%';
  $('#loop-empty-label').hidden=state!=='empty';
  $$('[data-loop]').forEach(button=>button.classList.toggle('active',({Record:'recording',Play:'playing',Overdub:'overdubbing'})[button.dataset.loop]===state));
  if(next.sample_rate)$('#sample-rate-label').textContent=`${Number(next.sample_rate)/1000} kHz`;
  updateLatency();
}
function clearMetrics(){updateMetrics({input_peak:0,output_peak:0,solo:false,loop_state:'empty',loop_seconds:0,loop_position:0});$('#sample-rate-label').textContent='— kHz';}
function updateLatency(){
  const l=audio.latency;
  $('#latency-value').textContent=l.totalEstimatedMs===null?(audio.running?'No informada por este controlador':'Disponible al iniciar'):`${l.totalEstimatedMs.toFixed(1)} ms declarados`;
  $('#render-quantum').textContent=l.quantumFrames?`${l.quantumFrames} frames · ${(1000*l.quantumFrames/(audio.context?.sampleRate||48000)).toFixed(2)} ms`:'Disponible al iniciar';
}
// Play a real DI through the pedalboard's live processor without opening an input.
let pedalTake=false;
function mountPedalTake(){
  const button=document.createElement('button');
  button.id='pedal-take';button.type='button';button.className='button subtle';
  $('[data-bank="guitar"]').after(button);
  function sync(){
    const active=pedalTake&&audio.demoMode&&audio.running;
    button.textContent=active?'Detener toma':'Probar toma real';
    button.setAttribute('aria-pressed',String(!!active));
    button.disabled=busyAudio||audio.starting||!!(audio.running&&!active);
    button.title=button.disabled?'Detén el audio antes de probar la toma':'Guitarra eléctrica · 60 s en bucle por los pedales actuales';
  }
  window.addEventListener('guitair-audio-state',()=>queueMicrotask(sync));
  button.onclick=async()=>{
    if(busyAudio||audio.starting)return;
    if(pedalTake&&audio.demoMode){await audio.stop();return;}
    if(audio.running)return;
    busyAudio=pedalTake=true;sync();button.textContent='Preparando toma…';
    try{
      audio.set(store.params);
      await audio.start({demoUrl:'./assets/amp-editor/electric-di-78.wav',channel:0,latencyHint:$('#audio-latency').value});
    }catch(error){pedalTake=false;notify(error.message,'error');}
    finally{busyAudio=false;sync();}
  };
  sync();
}
function updateAudioStatus(status){
  if(status.state==='stopped'&&!audio.starting)pedalTake=false;
  window.dispatchEvent(new Event('guitair-audio-state'));
  const running=status.state==='running', error=status.state==='error';
  $('#engine-dot').className=`status-dot${running?' running':error?' error':''}`;$('#header-dot').className=`live-dot${running?' running':''}`;
  const labels={running:'Motor de audio activo',starting:'Preparando audio…',stopped:'Motor preparado',suspended:'Audio suspendido',interrupted:'Audio interrumpido',error:'Revisa tu conexión de audio'};
  $('#engine-status').textContent=labels[status.state]||status.message;
  $('#engine-detail').textContent=running?(audio.demoMode?(pedalTake?'Pulsa el interruptor de un pedal para escuchar el cambio. Vuelve a pulsarlo para apagarlo.':'Toma de prueba · electric'):audio.stream&&audio.inputInfo?[
      audio.inputInfo.label||$('#input-device').selectedOptions[0]?.text||'Entrada',
      audio.inputChannel===2?'Estéreo':'C'+(audio.inputChannel+1),
      audio.playbackPlayer?'Salida 7/8':null,
      audio.inputInfo.sampleRate&&audio.inputInfo.sampleRate!==audio.context.sampleRate?audio.inputInfo.sampleRate+' → '+audio.context.sampleRate+' Hz':audio.context.sampleRate+' Hz'
    ].filter(Boolean).join(' · '):(audio.nativeStatus?.backend||'Audio activo')):status.state==='stopped'?'Sin instrumento, pulsa «Probar toma real». Con instrumento, usa «Interfaz de audio».':status.message;
  $('#header-status').textContent=running?'CADA NOTA, EN SU LUGAR':(window.desktopBridge.bootstrap.instrument?.id==='bass'?'BAJO':'GUITARRA')+' · MOTOR NATIVO';
  $('#audio-button').innerHTML=`${icon(running?'stop':'play')}${running?'Detener audio':'Iniciar audio'}`;
  $('#audio-button').disabled=status.state==='starting';
  $('#device-start').textContent=running?'Reiniciar con esta configuración':'Iniciar audio';
  if(!running&&status.state!=='starting')clearMetrics();
  if(error){$('#device-message').textContent=status.message;$('#device-message').hidden=false;}
}
const deviceDialog=$('#device-dialog'), deviceMessage=$('#device-message');
let discovery=0,awaitingDeviceGesture=false;
function deviceNotice(text,loading=false){
  deviceMessage.textContent=text;
  deviceMessage.toggleAttribute('data-loading',loading);
  deviceMessage.hidden=!text;
}
async function refreshDevices({signal,step}={}){
  awaitingDeviceGesture=false;
  const ticket=++discovery;
  if(!navigator.mediaDevices?.getUserMedia){
    deviceNotice('Este navegador no ofrece entrada de audio. Abre el enlace HTTPS directamente en Chrome, Edge o Safari y permite el micrófono.');
    return;
  }
  if(!navigator.mediaDevices.enumerateDevices){
    deviceNotice('El navegador solo permite usar el dispositivo predeterminado.');
    return;
  }
  deviceNotice('Buscando dispositivos… Si el navegador pide acceso al micrófono, permite la entrada para ver tu interfaz.',true);
  try{
    const devices=await audio.devices({signal,step});
    if(ticket!==discovery||signal?.aborted)return;
    deviceNotice(devices.inputs.length?'':'No se detectó ninguna entrada. Conecta tu interfaz y pulsa «Actualizar dispositivos».');
    for(const [selector,kind,label] of [['#input-device','inputs','Entrada'],['#output-device','outputs','Salida']]){
      const select=$(selector), previous=select.value, priorLabel=select.selectedOptions[0]?.text;select.replaceChildren(new Option('Dispositivo predeterminado',''));
      devices[kind].filter(d=>d.deviceId&&d.deviceId!=='default'&&d.deviceId!=='communications').forEach((d,index)=>select.add(new Option(d.label||`${label} ${index+1} · nombre disponible con permiso`,d.deviceId)));
      if(previous && ![...select.options].some(o=>o.value===previous)){
        const missing=new Option((priorLabel||label).replace(/ · desconectado$/,'')+' · desconectado',previous);
        missing.disabled=true;select.add(missing);
      }
      select.value=previous;
    }
    return true;
  }catch(error){
    if(ticket===discovery)deviceNotice(signal?'':captureError(error));
    if(signal)throw error;
  }
}
function openDevices(direct=false){
  if(window.guitairOpenDevices)window.guitairOpenDevices(deviceDialog);
  else showDialog('device-dialog');
  deviceDialog.scrollTop=0;
  updateLatency();
  // Following a shared URL must never trigger a microphone request on its own.
  if(direct && navigator.mediaDevices?.getUserMedia){
    awaitingDeviceGesture=true;
    deviceNotice(new URLSearchParams(location.search).get('entrada')==='1818'
      ?'Para tocar en vivo, baja los audífonos y pulsa «Conectar C1 a 7/8». Toca hasta que se abra la pedalera.'
      :'Pulsa «Actualizar dispositivos» y permite el micrófono para elegir tu interfaz.');
  }else refreshDevices();
}
function directDevices(){
  if(location.hash!=='#device-dialog')return false;
  openDevices(true);
  // replaceState can leave :target active after the dialog closes.
  deviceDialog.classList.add('device-managed');
  try { history.replaceState(history.state,'',location.pathname+location.search); } catch {}
  return true;
}
window.addEventListener('hashchange',directDevices);
// An early click already opened the dialog. Never reopen one the user closed.
window.addEventListener('guitair-console-ready',()=>{
  $('#device-start').disabled=false;
  $('#refresh-devices').disabled=false;
  deviceNotice('');
  if(!directDevices()&&deviceDialog.hasAttribute('open'))openDevices();
},{once:true});
deviceDialog.addEventListener('close',()=>{++discovery;});
$('#device-button').addEventListener('click',event=>{
  openDevices();
  event.preventDefault();
});
$('#device-button').addEventListener('keydown',event=>{
  if(event.key===' '){event.preventDefault();event.currentTarget.click();}
});
$('#refresh-devices').addEventListener('click',refreshDevices);
async function startAudio({liveInput}={}){
  if(busyAudio)return;
  if(['#input-device','#output-device'].some(k=>$(k).selectedOptions[0]?.disabled)){
    deviceNotice('El dispositivo elegido se desconectó. Actualiza la lista y vuelve a elegirlo.');return;
  }
  awaitingDeviceGesture=false;busyAudio=true;$('#device-start').disabled=true;$('#audio-button').disabled=true;++discovery;deviceNotice('');
  try{
    audio.set(store.params);
    if(audio.running)await audio.stop();
    await audio.start({liveInput,pair:$('#fx-pair').value,inputId:$('#input-device').value,outputId:$('#output-device').value,channel:Number($('#input-channel').value),rate:Number($('#audio-rate').value)||undefined,latencyHint:$('#audio-latency').value});
    if(liveInput?.signal.aborted){await audio.stop();return false}
    liveInput?.accept()
    updateLatency();
    if(deviceDialog.classList.contains('device-overlay'))deviceDialog.querySelector('.device-exit').click();
    else deviceDialog.close();
    notify(audio.outputNote||'Audio activo. Los medidores muestran la señal real.',audio.outputNote?'warning':'success');
    return true;
  }catch(error){
    if(liveInput?.signal.aborted)return false;
    if(!deviceDialog.hasAttribute('open'))openDevices(true);
    deviceNotice(error.message);deviceDialog.scrollTop=0;
    return false;
  }
  finally{busyAudio=false;$('#device-start').disabled=false;$('#audio-button').disabled=false;window.dispatchEvent(new Event('guitair-audio-state'));}
}
$('#device-start').addEventListener('click',startAudio);
$('#audio-button').addEventListener('click',async()=>{if(busyAudio)return;if(audio.running){await audio.stop();notify('Audio detenido. Tu sonido sigue guardado.');}else openDevices();});
navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(deviceDialog.hasAttribute('open')&&!awaitingDeviceGesture&&!busyAudio&&!$('#input-device').disabled&&window.guitairDesktop)refreshDevices();});

$('#save-preset').addEventListener('click',()=>{
  const form=$('#save-form'), current=store.currentPreset, select=form.elements.presetId;select.replaceChildren(new Option('Crear un nuevo preset',''));
  store.listPresets().filter(p=>p.origin==='user').forEach(p=>select.add(new Option(`Nueva versión de ${p.name}`,p.id)));
  form.elements.name.value=current?.origin==='user'?current.name:'';
  const hierarchy=current?.origin==='user'?current.hierarchy:catalog.hierarchy;
  for(const key of ['artist','guitar','show','song','section'])form.elements[key].value=hierarchy[key];
  if(current?.origin==='user')select.value=current.id;
  showDialog('save-dialog');setTimeout(()=>form.elements.name.focus(),30);
});
$('#save-form').elements.presetId.addEventListener('change',event=>{if(!event.target.value)return;const preset=store.getPreset(event.target.value),form=$('#save-form');form.elements.name.value=preset.name;for(const key of ['artist','guitar','show','song','section'])form.elements[key].value=preset.hierarchy[key];});
$('#save-form').addEventListener('submit',event=>{
  event.preventDefault();run(()=>{const data=new FormData(event.currentTarget),hierarchy=Object.fromEntries(['artist','guitar','show','song','section'].map(key=>[key,data.get(key)]));const preset=store.savePreset(data.get('name'),hierarchy,{presetId:data.get('presetId')||null,verified:false});selectedPreset=preset.id;selectedVersion=preset.version;render();$('#save-dialog').close();notify(`«${preset.name}» guardado · versión ${preset.version}.`,'success');});
});
$('#export-button').addEventListener('click',()=>run(()=>{
  const blob=new Blob([JSON.stringify(store.exportPresets(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`GuitAIr-presets-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);notify('Copia de tu biblioteca exportada.','success');
}));
$('#import-button').addEventListener('click',()=>$('#import-file').click());
$('#import-file').addEventListener('change',async event=>{
  const file=event.target.files[0];if(!file)return;
  try{if(file.size>8*1024*1024)throw new Error('El archivo supera el máximo de 8 MiB.');const count=store.importPresets(await file.text());notify(`${count} presets importados. Verifícalos antes del concierto.`,'success');}catch(error){notify(error.message,'error');}finally{event.target.value='';}
});

// AInstein y el buscador de sonido por audio: las opciones del panel también se ofrecen en el chat.
function toneFinderIntent(text){
  const t=String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  return /buscar (un |el )?sonido por audio|(buscar|encontrar|igualar|sacar|copiar|clonar|imitar|conseguir)[^.]{0,40}(sonido|tono|timbre)[^.]{0,40}(audio|grabacion|cancion|wav|mp3|archivo|toma|tema|disco)|(subir|cargar|analizar) (un |una |el |la )?(wav|mp3|audio|grabacion)/.test(t);
}
function showToneFinderCard(){
  const target=$('#assistant-result'),finder=window.guitairToneFinder,r=finder?.results;
  target.replaceChildren();target.hidden=false;
  const title=document.createElement('h3');title.textContent='AInstein · Buscar sonido por audio';target.append(title);
  const text=document.createElement('p');target.append(text);
  if(!r){
    text.textContent='Carga un WAV o MP3 de la guitarra o el bajo que quieres imitar. Lo analizo con el motor de esta pedalera y te propongo 2 o 3 opciones: PROBAR las escucha a igual volumen sin perder tu sonido y CARGAR deja la elegida lista para guardar como preset.';
    const open=document.createElement('button');open.type='button';open.className='button primary';open.textContent='Abrir el buscador';
    open.addEventListener('click',()=>{if(location.hash==='#buscar-sonido')window.dispatchEvent(new HashChangeEvent('hashchange'));else location.hash='#buscar-sonido';});
    const actions=document.createElement('div');actions.className='proposal-actions';actions.append(open);target.append(actions);return;
  }
  text.textContent=(r.mixture?'El fragmento parece una mezcla densa, así que la confianza es menor. ':'')+'Estas son las opciones más parecidas. PROBAR las oyes en vivo a igual volumen; CARGAR deja la opción aplicada.';
  for(const w of r.warnings||[]){const p=document.createElement('p');p.textContent='Aviso: '+w.text;p.style.color='var(--amber)';target.append(p);}
  r.options.forEach((o,i)=>{
    const row=document.createElement('div');row.className='proposal-diff';
    const p=document.createElement('p');p.textContent=`${i+1}. ${o.name} · ${o.score} % de parecido · ganancia ${Number(o.params.amp_gain).toLocaleString('es')} / 12`+(o.effects.length?' · '+o.effects.join(' · '):'');
    const actions=document.createElement('div');actions.className='proposal-actions';
    const probe=document.createElement('button');probe.type='button';probe.className='button'+(finder.probing===i?' primary':'');probe.textContent=finder.probing===i?'PROBANDO':'PROBAR';
    probe.addEventListener('click',()=>finder.probe(i).catch(e=>notify(e.message,'error')));
    const load=document.createElement('button');load.type='button';load.className='button primary';load.textContent='CARGAR';
    load.addEventListener('click',()=>finder.load(i).then(()=>notify(`Opción ${i+1} cargada. Puedes guardarla como preset.`,'success')).catch(e=>notify(e.message,'error')));
    actions.append(probe,load);row.append(p,actions);target.append(row);
  });
  if(finder.probing>=0){const back=document.createElement('button');back.type='button';back.className='button subtle';back.textContent='Volver al sonido original';back.addEventListener('click',()=>finder.restore().catch(e=>notify(e.message,'error')));const actions=document.createElement('div');actions.className='proposal-actions';actions.append(back);target.append(actions);}
}
window.addEventListener('guitair-tone-results',({detail})=>{if(detail.results)showToneFinderCard();});
function propose(text){
  voicePanel?.cancelPending();
  cancelPendingProposal();
  if(toneFinderIntent(text)){showToneFinderCard();return;}
  run(()=>{
    const understood=ainsteinLibrary&&$('#ainstein-normalize').checked?ainsteinLibrary.normalize(text):text;
    const proposal=assistant.propose(understood,store.params.bpm);
    if(pendingProposal)assistant.reject(pendingProposal);pendingProposal=proposal;
    const target=$('#assistant-result');target.replaceChildren();target.hidden=false;
    const title=document.createElement('h3');title.textContent='Una propuesta para tu sonido';const description=document.createElement('p');description.textContent=proposal.description;target.append(title,description);
    if(Object.keys(proposal.diff).length){const diff=document.createElement('div');diff.className='proposal-diff';for(const [key,pair]of Object.entries(proposal.diff)){const row=document.createElement('div');row.innerHTML=`<span>${escape(catalog.specs[key]?.label||key)}</span><span><span class="before">${escape(formatValue(key,pair[0]))}</span> → <span class="after">${escape(formatValue(key,pair[1]))}</span></span>`;diff.append(row);}target.append(diff);}
    if(proposal.blocked_reason){const message=document.createElement('p');message.textContent=proposal.blocked_reason;message.style.color='var(--amber)';target.append(message);}
    const actions=document.createElement('div');actions.className='proposal-actions';const approve=document.createElement('button');approve.className='button primary';approve.type='button';approve.innerHTML=`${icon('check-circle')}Aprobar y aplicar`;approve.disabled=Boolean(proposal.blocked_reason);
    approve.addEventListener('click',()=>run(()=>approvePendingProposal()));
    const reject=document.createElement('button');reject.type='button';reject.className='button subtle';reject.textContent='Descartar';reject.addEventListener('click',()=>{assistant.reject(proposal);pendingProposal=null;target.hidden=true;});actions.append(approve,reject);target.append(actions);
  });
}
function approvePendingProposal(){
  if(!pendingProposal)throw new Error('No hay una propuesta pendiente. Repite la orden.');
  assistant.approve(pendingProposal);pendingProposal=null;$('#assistant-result').hidden=true;$('#assistant-text').value='';notify('Propuesta aplicada. Puedes deshacer el ajuste.','success');
}
function cancelPendingProposal(){if(pendingProposal)assistant.reject(pendingProposal);pendingProposal=null;$('#assistant-result').hidden=true;}
function formatValue(key,value){if(typeof value==='boolean')return value?'Activado':'Apagado';if(Array.isArray(value))return value.map(i=>EFFECTS[i].short).join(' → ');return `${Number(value).toLocaleString('es',{maximumFractionDigits:4})}${catalog.specs[key]?.unit?' '+catalog.specs[key].unit:''}`;}
$('#assistant-form').addEventListener('submit',event=>{event.preventDefault();if(voicePanel)voicePanel.handle($('#assistant-text').value);else propose($('#assistant-text').value);});
$$('[data-suggestion]').forEach(button=>button.addEventListener('click',()=>{$('#assistant-text').value=button.dataset.suggestion;propose(button.dataset.suggestion);}));

$('#midi-button').addEventListener('click',()=>showDialog('midi-dialog'));
$('#midi-connect').addEventListener('click',async()=>{
  try{const index=Number($('#native-midi-device').value);await window.desktopBridge.call('midi',{index,clock:$('#midi-clock').checked});$('#midi-status').textContent=index<0?'MIDI desconectado.':'Control MIDI nativo conectado.';}catch(e){notify(e.message,'error');}
});
$('#midi-clock').addEventListener('change',()=>window.desktopBridge.call('midi_clock',{enabled:$('#midi-clock').checked}).catch(e=>notify(e.message,'error')));
function handleMIDI(event){
  const [status,data1,data2]=event.data;
  if(status===0xf8){
    if(!$('#midi-clock').checked)return;
    const time=event.timeStamp||performance.now();if(midiTicks.length&&time-midiTicks.at(-1)>500){midiTicks=[];midiClockCounter=0;}midiTicks.push(time);midiTicks=midiTicks.slice(-97);midiClockCounter++;
    if(midiTicks.length>=25&&(midiClockCounter-1)%24===0){const bpm=Math.round(60000/(24*(time-midiTicks[0])/(midiTicks.length-1)));if(bpm>=30&&bpm<=300&&bpm!==Math.round(store.params.bpm))commit({bpm},'MIDI Clock');}return;
  }
  const kind=status&0xf0;
  if(kind===0xc0){const preset=store.listPresets()[data1];if(preset)run(()=>store.loadPreset(preset.id));return;}
  if(kind!==0xb0)return;
  const ccKey=`${status}:${data1}`,previous=midiCC.get(ccKey)||0;midiCC.set(ccKey,data2);
  if(data1===7){commit({output_gain_db:Math.round((-60+data2/127*66)*2)/2},'Volumen MIDI');return;}
  if(data2<64||previous>=64)return;
  if(data1===20)action('SoloToggle');
  else if(data1===21)commit({bypass:!store.params.bypass},'Bypass MIDI');
  else if(data1===22){const state=metrics?.loop_state||'empty';action(state==='empty'?'Record':state==='playing'?'Overdub':'Play');}
  else if(data1===23)tapTempo();
  else if(data1===24)action('Stop');
  else if(data1===25)action('Undo');
}
$('#midi-clock').addEventListener('change',()=>{midiTicks=[];midiClockCounter=0;});
document.addEventListener('keydown',event=>{
  if(event.repeat||event.altKey||event.target.closest('input,select,textarea,[contenteditable=true]')||$$('dialog').some(d=>d.open)||activeMobilePanel)return;
  if(event.key===' '&&event.target.closest('button,[role="button"],[role="slider"]'))return;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();run(()=>event.shiftKey?store.redo():store.undo());return;}
  if(event.ctrlKey||event.metaKey)return;
  const key=event.key.toLowerCase();
  if(event.defaultPrevented)return;
  if(key===' '){event.preventDefault();action('SoloToggle');}else if(key==='t')tapTempo();else if(key==='b')commit({bypass:!store.params.bypass},'Bypass');else if({r:'Record',p:'Play',o:'Overdub',s:'Stop'}[key])action({r:'Record',p:'Play',o:'Overdub',s:'Stop'}[key]);
});


let recallingShow=false;
async function initialize(){
  try{
    catalog=await loadCatalog();
    store=new StateStore(catalog,{key:'guitair-desktop-state',storage:window.desktopBridge.storage(),beforeCommit:(next,old,context)=>audio.set(next.params,{transitionMs:typeof recallingShow==='number'?recallingShow:(context.kind==='load'||recallingShow)?Math.max(recallingShow?10:0,Number($('#scene-transition-ms').value)):0})});
    store.installBundledPresets(window.desktopBridge.bootstrap.section_presets?.length?window.desktopBridge.bootstrap.section_presets:sectionPresets(catalog));
    store.installReferencePresets(catalog.factory);
    assistant=new AInsteinPedalera(store);audio.set(store.params);
    selectedPreset=store.currentPreset?.id||store.listPresets()[0]?.id||null;selectedVersion=store.currentPreset?.version||1;
    master31=mountMaster31({commit});createGraphicEQ();createInspector();
    const chooser=document.createElement('select');
    chooser.id='desk-group';chooser.setAttribute('aria-label','Ajustar procesador');
    const groups=$$('#inspector-groups .parameter-group');
    for(const item of groups)chooser.add(new Option(item.dataset.group,item.dataset.group));
    if(groups.length){
      $('#inspector-title').after(chooser);
      const syncGroup=()=>{
        const match=groups.find(item=>item.dataset.group===$('#inspector-title').textContent)||groups.find(item=>item.open)||groups[0];
        chooser.value=match.dataset.group;
        groups.forEach(item=>item.open=item===match);
        $('#inspector-groups').scrollTop=0;
      };
      chooser.onchange=()=>selectGroup(chooser.value);
      new MutationObserver(syncGroup).observe($('#inspector-title'),{childList:true,characterData:true,subtree:true});
      syncGroup();
    }
    hardware=createHardwareControls(catalog);store.subscribe(render);render();clearMetrics();
    mountPedalTake();const rack=mountPedals();
    const soundcheck=mountSoundcheck({store,audio,notify});
    mountDemoAccess();mountDemo({store,audio,catalog,notify,soundcheck});
    mountNativePluginLab({store,notify});
    mountNativeExtras({store,audio,catalog,notify,selectGroup,showDialog});
    mountSceneControls({store,audio,notify});mountLoopLibrary({store,audio,notify});window.guitairLiveWorkspace=mountLiveWorkspace();
    fxDetails=fxPanel({store,audio,commit});setupRouting(audio,store);inputCheck(audio,refreshDevices,startAudio);
    $('a[href="#graphic-eq-panel"]').addEventListener('click',e=>{
      e.preventDefault();
      window.guitairLiveWorkspace.setView(false);
      $('[data-bank="space"]').click();
      if(!compactWorkspace.matches)selectGroup('Ecualizador');
      $('#graphic-eq-panel').scrollIntoView({block:'start',behavior:'instant'});
    },true);
    $('a[href="#effect-chain"]').addEventListener('click',e=>{
      e.preventDefault();window.guitairLiveWorkspace.setView(false);$('.console-navigation').scrollIntoView({block:'start',behavior:'instant'});
    });
    $('a[href="#performance-deck"]').addEventListener('click',e=>{
      e.preventDefault();window.guitairLiveWorkspace.setView(true);$('[data-bank="guitar"]').click();
    });
    try{window.guitairStudio=mountStudio({store,audio,notify});}catch(e){window.guitairStudioError=String(e);notify('Estudio no disponible: '+e.message,'error');}
    assistant.learn({getContext:()=>({params:store.params,concert:store.concert,running:audio.running,demo:audio.demoMode,solo:Boolean(metrics?.solo),preset:store.currentPreset?.name,section:store.currentPreset?.hierarchy.section,native:metrics||{},confirmed:Boolean(metrics)&&!audio._connectionFailed})}).then(sg=>{
      ainsteinLibrary=sg;window.guitairAInstein=sg;const panel=mountKnowledgePanel({sg,notify});
      voicePanel=mountNativeVoice({store,audio,propose,approveProposal:approvePendingProposal,cancelProposal:cancelPendingProposal,query:panel.query,notify});
      mountSectionDemo({store,audio,catalog,voice:voicePanel,getMetrics:()=>metrics,notify});$('#section-demo-start').disabled=false;
    }).catch(error=>{window.guitairKnowledgeError=String(error);$('#ainstein-version').textContent='AInstein no disponible';notify(error.message,'error');});
    if(store.recoveryWarning)notify(store.recoveryWarning,'error');else if(store.persistenceWarning)notify(store.persistenceWarning,'error');
    applyEdition(window.desktopBridge.bootstrap.instrument);
    if(window.desktopBridge.bootstrap.notice)notify(window.desktopBridge.bootstrap.notice,window.desktopBridge.bootstrap.notice_kind||'error');
    window.guitairDesktop={store,audio,catalog,render,selectGroup};mountExtras();organizeBanks();
    store.board={
      read(){
        const saved=rack?.read();
        const {model,position,distance,angle}=audio.micSettings();
        return {mic:{model,position,distance,angle},layout:window.guitairPedalLayout?.read()||[],rack:saved?{mask:saved.mask,controls:saved.controls,expressionSteps:saved.expressionSteps,dropMomentary:saved.dropMomentary}:null};
      },
      write(board){
        if(board.rack)rack?.write(board.rack);
        if(board.mic)audio.setAmpMic(board.mic);
        window.guitairPedalLayout?.apply(board.layout);
      }
    };
    mountShow({store,audio,apply(params,transitionMs){recallingShow=transitionMs||true;try{store.apply(params,"Sección del show")}finally{recallingShow=false}},rack:rack,notify});
    // El probador es opcional. Si falta, la pedalera física sigue operativa.
    import('../../telefono/probador.js?v=vector321').then(({mountTester})=>mountTester({audio,store,updateLatency,notify}))
      .catch(()=>notify('El probador táctil no pudo cargar. Recarga para volver a intentarlo.','warning'));
    window.dispatchEvent(new Event('guitair-console-ready'));
    
  }catch(error){window.desktopStartupError=error.stack||String(error);const panel=document.createElement('div');panel.className='error-screen';const title=document.createElement('h1');title.textContent='No se pudo preparar GuitAIr';const detail=document.createElement('p');detail.textContent=error.message;const hint=document.createElement('p');hint.textContent='Consulta data/startup-error.txt o reinicia GuitAIr. Esta aplicación no necesita conexión a Internet.';panel.append(title,detail,hint);$('#app').replaceChildren(panel);console.error(error);}
}
window.addEventListener('guitair-native-message',e=>notify(e.detail,'success'));window.addEventListener('guitair-native-error',e=>notify(e.detail,'error'));
initialize();
