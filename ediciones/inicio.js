import {picture} from './faces130.js?v=143'
const $=s=>document.querySelector(s)
const ed=document.documentElement.dataset.edition
const [title,amp,guitar,accent]={
 electric:['Eléctrica','dynamic-drive',42,'#ff5968'],
 acoustic:['Acústica y nylon','natural-body',39,'#53bcff'],
 bass:['Bajo','solid-core',43,'#ff974d']
}[ed]
const css=document.createElement('link')
css.rel='stylesheet';css.href=new URL('./inicio.css?v=225',import.meta.url).href
document.head.append(css)
const panel=document.createElement('div')
panel.id='ga-home';panel.style.setProperty('--edition',accent)
panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true')
panel.setAttribute('aria-label','Inicio de GuitAIr');panel.hidden=true
const ampSrc='./assets/benzai-amps/'+amp+'.webp'
const waves=Array.from({length:3},(_,k)=>'<g transform="translate(0 '+(18+34*k)+')" stroke="'+['#56e6ff','#bf99ff','#6dffca'][k]+'">'+Array.from({length:104},(_,i)=>{
 const h=1+Math.abs(Math.sin(i*.71+k)*Math.cos(i*.154+k)*Math.sin(i*.042+1))*14
 return '<path d="M'+(i*2.5)+' -'+h+'v'+2*h+'"/>'
}).join('')+'</g>').join('')
panel.innerHTML=`<div class="gh-frame">
 <header><img src="./assets/benzai/guitair-logo.svg?v=147" alt="GuitAIr powered by Benzai"><span class="gh-ed">${title}</span>
 <nav><button data-go="device">Interfaz de audio</button><button data-go="phone">Tocar con el móvil</button><button data-go="help">Ayuda</button></nav></header>
 <main>
 <div class="gh-line"><h1>Inicio</h1><span class="gh-state"></span></div>
 <div class="gh-grid">
 <button class="gh-main" data-go="board"><img src="${ampSrc}" alt=""><div><small>TOCAR</small><strong>Mi pedalera</strong><span id="gh-count"></span></div><b>Abrir pedalera →</b></button>
 <button class="gh-studio" data-go="studio"><div><small>GRABAR Y MEZCLAR</small><strong>Estudio</strong><span>Pistas, mezcla y exportación</span></div><svg viewBox="0 0 260 105" aria-hidden="true">${waves}<path d="M95 0v105" stroke="white"/><path d="M90 0h10l-5 7Z" fill="white"/></svg></button>
 <button class="gh-show" data-go="show"><div><small>EN VIVO</small><strong>Preparar show</strong><span>Repertorio y sonidos por sección</span></div><section aria-hidden="true"><i>01　 INTRO</i><i>02　 VERSO</i><i>03　 CORO</i></section></button>
 </div>
 <div class="gh-line"><h2>Arma tu sonido</h2><button data-go="demo">▷　Probar toma real</button></div>
 <div class="gh-tools">
 <button data-go="guitar"><img class="gh-guitar" src="./assets/instruments/${guitar}.png" alt=""><strong>${ed==='bass'?'Bajos':'Guitarras'}</strong><span>Elegir instrumento</span></button>
 <button data-go="amp"><img class="gh-amp" src="./assets/benzai-amps/${ed==='electric'?'ac30':ed==='bass'?'b15n':'alba'}.webp" alt=""><strong>Amplificadores</strong><span>Ampli y micrófono</span></button>
 <button data-go="fx"><section aria-hidden="true">${[10,41,21].map(n=>'<i style="'+picture(n)+'"></i>').join('')}</section><strong>Efectos</strong><span>Elegir pedales</span></button>
 <button data-go="ai"><svg aria-hidden="true" viewBox="0 0 120 96">${Array.from({length:21},(_,i)=>{const h=4+Math.pow(Math.sin(i*.37+1.1),2)*Math.sin(i*Math.PI/20)*36;return '<path d="M'+(10+i*5)+' '+(48-h)+'v'+2*h+'"/>'}).join('')}</svg><strong>AInstein</strong><span>Consultar al asistente</span></button>
 </div>
 </main></div>`
document.body.append(panel)
const links={device:'#device-button',phone:'#touch-tester',help:'#help-button',studio:'#studio-open',show:'#prepare-show',guitar:'.console-navigation .instrument-gallery-button',amp:'.console-navigation .amp-open-editor',fx:'#choose-fx',ai:'#live-ainstein',demo:'#pedal-take'}
const app=$('#app'),brand=$('.app-header .brand')
const find=k=>$(links[k])||$(links[k].split(' ').pop())
function sync(){
 panel.querySelector('.gh-state').textContent=$('#engine-status').textContent
 panel.querySelector('#gh-count').textContent=document.querySelectorAll('#my-board > [data-set-id]:not([hidden])').length+' pedales en tu set'
 for(const k in links){
  const b=panel.querySelector('[data-go="'+k+'"]'),target=find(k)
  b.disabled=!target||target.disabled
  if(k==='demo'&&target)b.textContent='▷　'+target.textContent.trim()
 }
}
function open(){
 if(!panel.hidden)return
 sync();app.inert=true;panel.hidden=false;document.documentElement.classList.add('gh-open')
 panel.scrollTop=0;panel.querySelector('[data-go=board]').focus({preventScroll:true})
}
function close(){
 app.inert=false;panel.hidden=true;document.documentElement.classList.remove('gh-open')
 brand.focus({preventScroll:true})
}
panel.addEventListener('click',e=>{
 const key=e.target.closest('[data-go]')?.dataset.go
 if(!key)return
 const target=key==='board'?null:find(key)
 if(key!=='board'&&(!target||target.disabled))return
 close();window.scrollTo({top:0,behavior:'instant'})
 target?.click()
})
panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}})
brand.title='Volver a Inicio'
brand.addEventListener('click',e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();open()}})
const home=document.createElement('button')
home.type='button';home.className='button subtle';home.textContent='Inicio';home.id='ga-back';home.onclick=open
$('.header-actions').prepend(home)
window.addEventListener('guitair-audio-state',()=>{if(!panel.hidden)queueMicrotask(sync)})
const watch=new MutationObserver(()=>{if(!panel.hidden)sync()})
watch.observe($('#engine-status'),{childList:true,subtree:true,characterData:true})
watch.observe($('#app'),{attributes:true,attributeFilter:['disabled'],subtree:true})
if(new URLSearchParams(location.search).get('vista')==='inicio')open()

import {watchInput} from './flow228.js'
watchInput()
