// Move the real controls, retaining their store, audio callbacks and keyboard handling.
export function fxPanel({store,audio,commit}){
 const dialog=document.createElement('dialog')
 dialog.id='fx-details';dialog.setAttribute('aria-labelledby','fx-details-title')
 dialog.innerHTML='<header><div><small>GUITAIR　 /　 CONTROL DE EFECTOS</small><h2 id="fx-details-title"></h2></div><button class="button subtle" id="fx-state"></button><button class="button primary" id="fx-close" autofocus>Listo　×</button></header><div id="fx-status" role="status"></div><section id="fx-controls"></section>'
 const css=document.createElement('style')
 css.textContent=[
 '#fx-details{width:min(970px,96vw);max-height:93dvh;padding:0;border:1px solid #52798c;border-radius:13px;background:radial-gradient(ellipse at top,#182a37,#080e14 82%);color:#effaff;box-shadow:0 18px 60px #000c;overflow:auto;scrollbar-color:#416073 #080e14;color-scheme:dark}',
 '#fx-details::backdrop{background:#03070ccd;backdrop-filter:blur(5px)}',
 '#fx-details header{display:flex;gap:12px;align-items:center;flex-wrap:wrap;position:sticky;top:0;z-index:5;padding:16px 21px;background:linear-gradient(#20333e,#0e1921);border-bottom:1px solid #405b69}',
 '#fx-details header div{margin-right:auto}#fx-details h2{margin:3px 0 0;font-size:23px;color:#f2fbff}#fx-details small{color:#9db5c4;font-size:10px;letter-spacing:.1em}',
 '#fx-status{padding:10px 21px;color:#99e6f9;font-size:13px}#fx-controls{padding:4px 20px 20px}',
 '#fx-controls .parameter-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:9px;padding:0}',
 '#fx-details[data-group=Drive] #param-saturation_drive{cursor:ns-resize}#fx-controls .parameter-note{grid-column:1/-1;margin:0;color:#abc2d0}#fx-controls .parameter-row:not([hidden]){padding:14px;border-radius:9px;border:1px solid #294450;background:linear-gradient(155deg,#172833,#0b141a);min-width:0;margin:0}',
 '#fx-controls .parameter-fields>.parameter-boolean:first-child,#fx-controls .parameter-row[hidden]{display:none!important}#fx-controls .parameter-label{color:#e8f5fb;font-size:14px}#fx-controls .parameter-row select{width:100%;max-width:100%;height:39px}',
 '#fx-controls .point-fader--knob{height:82px!important;min-height:82px;width:100%;margin:5px auto 0}#fx-controls .parameter-top{gap:7px;display:flex;align-items:center;justify-content:space-between}',
 '#fx-controls .eq-fader{display:flex!important}#fx-controls .graphic-eq-bands{height:auto!important}#fx-controls #graphic-eq-panel{display:block!important;margin:0;width:100%;max-height:none;overflow:auto}#fx-controls #graphic-eq-panel .graphic-eq-header button{display:none}',
 '#fx-state[aria-pressed=true]{color:#7fffd6;background:#0d392f;border-color:#3cb994}#fx-details button{min-height:40px}',
 '@media(max-width:550px){#fx-details header{padding:9px;gap:7px}#fx-details header div{width:100%}#fx-controls{padding:6px}#fx-status{padding:9px}#fx-details small{display:none}#fx-details h2{font-size:18px}}'
 ].join('\n')
 css.textContent += `
 #fx-details{background:#111214;border-color:#49494b;scrollbar-color:#56585a #141517}
 #fx-details header{background:linear-gradient(#303133,#17181a);border-color:#48494c}
 #fx-details #fx-status{background:#191a1c;color:#c0edef}
 #fx-details #fx-controls{background:#111214}
 #fx-details #fx-controls .parameter-row:not([hidden]){background:linear-gradient(150deg,#252628,#151618);border-color:#414245}
 #fx-details :is(button,select,input[type=number]){background:linear-gradient(#303134,#17181a);color:#f3f3f2;border:1px solid #515355;border-radius:7px;box-shadow:inset 0 1px #ffffff14,0 2px 4px #0008}
 #fx-details #fx-close,#fx-details #fx-state[aria-pressed=true]{border-bottom:2px solid #24d7e5}
 #fx-details :focus-visible{outline:2px solid #58e2e9;outline-offset:2px}
 `
 document.head.append(css);document.body.append(dialog)
 const state=dialog.querySelector('#fx-state'),slot=dialog.querySelector('#fx-controls')
 let moved,marker,enable,back
 function sync(){
  if(!dialog.open)return
  const p=store.params,on=Boolean(p[enable])
  state.disabled=store.concert
  state.setAttribute('aria-pressed',String(on))
  state.textContent=on?'● Activo · apagar':'○ Apagado · activar'
  dialog.querySelector('#fx-status').textContent=store.concert?'Modo concierto · edición bloqueada':p.bypass?'BYPASS activo. Desactívalo en la pedalera para escuchar los efectos.':!audio.running?'Audio detenido · puedes ajustar y luego iniciar el audio.':!on?'Al mover un control se activa este efecto.':enable==='cab_enabled'?'Elige una cabina y ajusta la mezcla. A 0 % se oye la señal sin cabina.':'Ajusta en vivo · arrastra las perillas hacia arriba o abajo · Mayús para afinar'
 }
 state.onclick=()=>{if(enable)commit({[enable]:!store.params[enable]},'Interruptor del efecto')}
 function finish(){
  if(!marker)return
  marker.replaceWith(moved);marker=moved=null
  if(back?.isConnected)back.focus({preventScroll:true})
 }
 dialog.addEventListener('close',()=>{if(!dialog.open)finish()})
 dialog.querySelector('#fx-close').onclick=()=>dialog.close()
 dialog.addEventListener('click',e=>{if(e.target===dialog){
   const b=dialog.getBoundingClientRect()
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()
 }})
 store.subscribe(sync)
 window.addEventListener('guitair-audio-state',()=>queueMicrotask(sync))
 function open(name){
  const graphic=name==='EQ8'
  const group=[...document.querySelectorAll('#inspector-groups .parameter-group')].find(el=>el.dataset.group===name)
  const panel=graphic?document.querySelector('#graphic-eq-panel'):group?.querySelector('.parameter-fields')
  if(!panel||dialog.open)return
  finish()
  back=document.activeElement
  enable=graphic?'eq8_enabled':panel.querySelector('[data-param$="_enabled"]').dataset.param
  marker=document.createComment('fx-origin');moved=panel
  panel.before(marker);slot.append(panel);dialog.dataset.group=name
  dialog.querySelector('h2').textContent=graphic?'Ecualizador gráfico':name
  try{dialog.showModal()}catch(e){finish();throw e}
  dialog.scrollTop=0;sync()
 }
 return {open}
}
