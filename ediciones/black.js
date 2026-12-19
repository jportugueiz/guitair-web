import {mountFamilies} from './mi-set.js?v=314'
export function blackCards(){
 for(const card of document.querySelectorAll('.effect-card[data-pedal]')){
  const toggle=card.querySelector('.effect-toggle')
  toggle.title=toggle.getAttribute('aria-label')
  const help={drive:'Añade saturación',wah:'Filtra como una vocal',pitch:'Sube o baja las notas',amp:'Define el sonido base',cab:'Cambia el altavoz',eq:'Ajusta graves y agudos',comp:'Equilibra el volumen',mod:'Añade movimiento',delay:'Repite las notas',reverb:'Simula una sala'}
  const name=card.querySelector('.effect-name')
  if(name) name.dataset.help=help[card.dataset.pedal]||''
  toggle.textContent=toggle.getAttribute('aria-pressed')==='true'?'Encendido':'Apagado'
  card.querySelector('.effect-main').title=card.querySelector('.effect-main').getAttribute('aria-label')
  if(card.dataset.pedal==='mod' && card.querySelector('.effect-name').textContent==='CORUS')card.querySelector('.effect-name').textContent='CHORUS'
 }
}

export function organizeBanks(){
 const nav=document.querySelector('.guitar-bank-controls')
 if(!nav||nav.dataset.ready)return
 nav.dataset.ready='1'
 const find=id=>document.getElementById(id)
 const guitar=nav.querySelector('[data-bank=guitar]'),space=nav.querySelector('[data-bank=space]')
 guitar.textContent='Ampli y pedales'
 space.textContent='Tono, eco y ambiente'
 const rack=document.querySelector('[data-rack]'),orbit=find('orbit-open'),extras=find('black-extras-open')
 const add=(label,items)=>{
  const group=document.createElement('div')
  group.className='bank-section'
  group.setAttribute('role','group')
  group.setAttribute('aria-label',label)
  const tag=document.createElement('span')
  tag.textContent=label
  group.append(tag,...items.filter(Boolean))
  nav.append(group)
 }
 orbit.setAttribute('aria-controls','orbit')
 orbit.title='Después del ampli · eco, armonía y ambiente'
 if(extras)extras.textContent='Más herramientas'
 const tools=[...nav.querySelectorAll('.guitar-tool')]
 if(extras)for(const tool of tools)tool.hidden=['AFINADOR','GATE'].includes(tool.textContent)

 const take=find('pedal-take')
 const help=document.createElement('button')
 help.type='button';help.className='button subtle';help.textContent='Cómo empezar'
 help.setAttribute('aria-haspopup','dialog')
 const dlg=document.createElement('dialog')
 dlg.id='quick-start';dlg.setAttribute('aria-label','Cómo empezar')
 dlg.innerHTML='<form method="dialog"><button class="button">Cerrar ×</button></form><h2>Prueba tu primer sonido</h2>'+
 '<p><b>1 · Escucha</b> Pulsa «Probar toma real» para escuchar sin instrumento. Si ya tienes uno conectado, selecciona «Interfaz de audio» e «Iniciar audio».</p>'+
 '<p><b>2 · Elige un pedal</b> Añade Drive desde «Elige tus efectos» y pulsa el interruptor redondo de Drive para darle fuerza. Prueba Delay para repetir las notas.</p>'+
 '<p><b>3 · Ajusta y compara</b> Arrastra una perilla hacia arriba o abajo. Pulsa el nombre para ver más ajustes. Vuelve a pulsar el interruptor para apagar el efecto. BYPASS te permite comparar con la señal sin procesar.</p>'+
 (rack?'<p><b>Pedales de entrada</b> Puedes combinarlos antes del ampli. Overdrive da un toque de saturación, Distorsión aporta más intensidad y Fuzz da una textura áspera. Metal añade alta ganancia. En «Wah y afinación» puedes mover el filtro, bajar la afinación o deslizar una nota. Para comparar, apaga primero Drive.</p>':'')+
 '<p><b>Órbita</b> Combina eco, ambiente y armonías después del ampli. Actívalo y pulsa «Sostener» para tocar encima del eco.</p>'+
 '<p><b>Elige tus efectos</b> Afinador, puerta de ruido, refuerzo de volumen y grabador de bucles.</p>'
 document.body.append(dlg)
 help.onclick=()=>dlg.showModal()
 const ir=tools.find(b=>!b.hidden)
 if(ir){ir.classList.add('advanced-ir');ir.textContent='Cargar IR';ir.title='Cargar la respuesta de una cabina o instrumento'}
 add('Escucha',[take,help])
 add('Elige',[guitar,space,orbit])
 add('Opciones',[extras,ir]);extras.hidden=false
 nav.querySelectorAll('button[hidden]').forEach(b=>b.remove());guitar.parentElement.hidden=true
 const hint=document.createElement('span')
 hint.className='start-hint'
 hint.textContent='Pulsa el interruptor para activar · Arrastra las perillas para ajustar'
 nav.append(hint);mountFamilies(nav)
}
