// Additional native stages. The bank changes only the view, never the sound.
import {ampFace} from './amp-faces.js';
export const GUITAR_MODULES=[
 {name:'Drive',enable:'saturation_enabled',type:'saturation_type',choices:['SUAVE','OVERDRIVE','DISTORSIÓN','FUZZ'],controls:[['saturation_drive','DRIVE'],['saturation_tone','TONO'],['saturation_level_db','NIVEL']]},
 {name:'Wah',enable:'wah_enabled',type:'wah_auto',choices:['MANUAL','AUTO-WAH'],controls:[['wah_position','POSICIÓN'],['wah_depth','SENSIB.'],['wah_mix','MEZCLA']]},
 {name:'Pitch / octavador',short:'PITCH',enable:'pitch_enabled',controls:[['pitch_semitones','SEMITONOS'],['pitch_mix','MEZCLA']]},
 {name:'Amplificador',short:'AMPLI',enable:'amp_enabled',type:'amp_type',choices:['CLEAN','CRUNCH','LEAD'],controls:[['amp_gain','GANANCIA'],['amp_tone','TONO'],['amp_level_db','NIVEL']]},
 {name:'Cabina',enable:'cab_enabled',type:'cab_type',choices:['1×12 ABIERTA','2×12','4×12 CERRADA'],controls:[['cab_mix','MEZCLA']]}
];
export function renderGuitarModules({params,catalog,locked,commit,edit,hardware,format}){
 const original=document.getElementById('effect-chain');
 let extra=document.getElementById('guitar-effect-chain');
 if(!extra){
  extra=document.createElement('div');extra.id='guitar-effect-chain';extra.className='effect-chain';original.after(extra);
  const nav=document.createElement('div');nav.className='guitar-bank-controls';nav.setAttribute('aria-label','Bancos de efectos');
  for(const [id,label]of [['space','ESPACIO Y DINÁMICA'],['guitar','DRIVE · WAH · PITCH · AMPLI']]){
   const button=document.createElement('button');button.type='button';button.className='button subtle';button.dataset.bank=id;button.textContent=label;
   button.addEventListener('click',()=>{document.body.dataset.guitarBank=id;syncBanks();});nav.append(button);
  }
  for(const name of ['Afinador','Puerta de ruido','IR acústica / cabina']){
   const button=document.createElement('button');button.type='button';button.className='button subtle guitar-tool';button.textContent=name==='Puerta de ruido'?'GATE':name==='IR acústica / cabina'?'CARGAR IR':'AFINADOR';button.addEventListener('click',()=>edit(name));nav.append(button);
  }
  original.closest('section').querySelector('.section-title').after(nav);
  document.body.dataset.guitarBank='space';
 }
 const focused=document.activeElement?.id;
 extra.replaceChildren();
 for(const [i,mod]of GUITAR_MODULES.entries()){
  const active=params[mod.enable],card=document.createElement('article');card.className=`effect-card ${active?'enabled':'disabled'}`;card.dataset.pedal=['drive','wah','pitch','amp','cab'][i];
  const main=document.createElement('button');main.type='button';main.className='effect-main';main.setAttribute('aria-label','Editar '+mod.name);
  const brand=document.createElement('span');brand.className='pedal-brand';brand.textContent='BENZAI';
  const title=document.createElement('span');title.className='effect-name';title.textContent=mod.short||mod.name.toUpperCase();
  const choices=catalog.specs[mod.type]?.choices ?? mod.choices;
  const ids=catalog.specs[mod.type]?.choice_ids;
  const value=Number(params[mod.type]), choiceIndex=ids?ids.indexOf(value):value;
  const legacy=mod.type==='amp_type'&&[1,2].includes(value)?(value===1?'Crunch · preset':'Lead · preset'):null;
  const lcd=document.createElement('span');lcd.className='effect-value';lcd.textContent=choices?legacy||choices[choiceIndex]:`${params.pitch_semitones>0?'+':''}${params.pitch_semitones} st · ${Math.round(params.pitch_mix*100)}%`;
  const face=mod.type==='amp_type'?ampFace(value,true):null;
  if(face){
   card.dataset.ampModel=face.dataset.ampModel;card.style.setProperty('--amp-accent',face.style.getPropertyValue('--amp-accent'));
   main.append(face,lcd);
  }else main.append(brand,title,lcd);
  main.addEventListener('click',()=>{
   if(mod.type==='amp_type')window.dispatchEvent(new CustomEvent('benzai-open-amplifier',{detail:{id:value}}));
   else edit(mod.name);
  });card.append(main);
  if(choices){
   const select=document.createElement('select');select.className='guitar-type';select.id='quick-type-'+mod.type;select.setAttribute('aria-label','Tipo de '+mod.name);select.disabled=locked;
   choices.forEach((label,i)=>{const option=new Option(label,String(ids?.[i]??i));option.selected=i===choiceIndex;select.add(option);});
   if(legacy)select.add(new Option(legacy,String(value),true,true));
   select.addEventListener('change',()=>commit({[mod.type]:mod.type==='wah_auto'?select.value==='1':Number(select.value)},mod.name));card.append(select);
  }
  const knobs=document.createElement('div');knobs.className='effect-knobs';
  const modelControls=mod.type==='amp_type'&&[3,4,5,6,8,9,10,13,14,16,17,18].includes(params.amp_type)&&params.amp_eq3_enabled
   ? [['amp_gain','GANANCIA'],['amp_eq3_bass','GRAVES'],['amp_eq3_mid','MEDIOS'],['amp_eq3_treble','AGUDOS'],['amp_level_db','NIVEL']]
   : mod.type==='amp_type'&&params.amp_type===11&&params.b15_controls_enabled
   ? [['amp_gain','GANANCIA'],['b15_bass','GRAVES'],['b15_treble','AGUDOS'],['amp_level_db','NIVEL']]
   : mod.type==='amp_type'&&params.amp_type===7&&params.orange_controls_enabled
   ? [['orange_volume','VOLUMEN'],['orange_bass','GRAVES'],['orange_treble','AGUDOS'],['amp_level_db','NIVEL']]
   : mod.type==='amp_type'&&[12,15].includes(params.amp_type)&&params.svt_controls_enabled
   ? [['amp_gain','GANANCIA'],['svt_bass','GRAVES'],['svt_mid','MEDIOS'],['svt_treble','AGUDOS'],['amp_level_db','NIVEL']] : mod.controls;
  const controls=modelControls.filter(([key])=>!(key==='amp_eq3_mid'&&params.amp_type===5)&&!(key==='saturation_tone'&&params.saturation_type===0)&&!(key==='wah_position'&&params.wah_auto)&&!(key==='wah_depth'&&!params.wah_auto));
  knobs.style.setProperty('grid-template-columns',`repeat(${controls.length},minmax(0,1fr))`,'important');
  for(const [key,label]of controls){
   const spec=catalog.specs[key],field=document.createElement('div');field.className='quick-parameter';
   const name=document.createElement('label');name.htmlFor='quick-'+key;name.textContent=label;
   const range=document.createElement('input');range.type='range';range.id='quick-'+key;range.dataset.hardwareKey=key;range.min=spec.min;range.max=spec.max;range.step=spec.step;range.value=params[key];range.disabled=locked;range.setAttribute('aria-label',spec.label+' · '+mod.name);
   const out=document.createElement('output');out.htmlFor=range.id;out.textContent=format(key,params[key],spec);
   range.addEventListener('change',()=>commit({[key]:Number(range.value)},spec.label));field.append(name,range,out);knobs.append(field);
  }
  card.append(knobs);const bottom=document.createElement('div');bottom.className='effect-bottom';
  const button=document.createElement('button');button.type='button';button.className='effect-toggle';button.id='guitar-toggle-'+mod.enable;button.disabled=locked;button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',(active?'Desactivar ':'Activar ')+mod.name);button.textContent=active?'● ACTIVO':'○ APAGADO';button.addEventListener('click',()=>commit({[mod.enable]:!params[mod.enable]},mod.name));bottom.append(button);card.append(bottom);extra.append(card);
 }
 hardware?.mount(extra);if(focused?.startsWith('quick-')||focused?.startsWith('guitar-toggle-'))document.getElementById(focused)?.focus({preventScroll:true});syncBanks();
}
function syncBanks(){
 const isGuitar=document.body.dataset.guitarBank==='guitar';
 document.getElementById('effect-chain').hidden=isGuitar;document.getElementById('guitar-effect-chain').hidden=!isGuitar;
 for(const b of document.querySelectorAll('[data-bank]'))b.setAttribute('aria-pressed',String((b.dataset.bank==='guitar')===isGuitar));
}
