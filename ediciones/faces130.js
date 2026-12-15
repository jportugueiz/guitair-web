// Posiciones relativas a cada recorte de 192 × 256.
const faces={
 drive:[[111,183],[111,216],[65,39,0],[114,39,1],[162,39,2]],
 wah:[[95,145],null,[160,32,0],[160,70,1]],
 pitch:[[98,187],[98,222],[54,65,0],[144,65,1]],
 comp:[[98,189],[98,221],[54,65,0],[143,65,1]],
 eq:[[101,188],[101,222]],
 mod:[[111,181],[111,212],[70,19,1],[152,19,2],[110,68,0]],
 delay:[[153,197],[111,176],[61,68,2],[110,68,1],[159,68,0]],
 reverb:[[102,202],[102,176],[56,68,1],[103,68,2],[151,68,0]],
 cab:[[94,202],[94,177],[139,68,0]]
}
export function picture(pic){
 if(pic>=60)return 'background-image:url(../black-6.png);background-size:214% 200%;background-position:'+((pic%2)?92:8)+'% '+(pic>61?100:0)+'%'
 return 'background-image:url(../black-'+Math.floor(pic/10)+'.png);background-position:'+(pic%10*100/3)+'% 100%'
}
function locate(el,[x,y],size){
 el.style.cssText+=';--x:'+x/1.92+'%;--y:'+y/2.56+'%;--size:'+size+'%'
}
export function dress(card,id,item){
 if(!faces[id]||card.querySelector('.bz-face'))return
 const [sw,led,...knobs]=faces[id]
 const face=document.createElement('div')
 face.className='bz-face'
 const mode=Number(window.guitairDesktop.store.params.mod_type)||0
 face.style.cssText=picture(id==='mod'?30+mode:item.pic)
 const main=card.querySelector('.effect-main'),toggle=card.querySelector('.effect-toggle')
 const title=card.querySelector('.effect-name')?.textContent||item.name
 const fields=[...card.querySelectorAll('.quick-parameter')]
 card.classList.add('bz-unit')
 const name=document.createElement('button')
 name.className='bz-name';name.textContent=title;name.title='Ajustar '+title
 name.onclick=()=>main.click()
 card.prepend(name,face)
 if(id==='comp'){
  const gauge=document.createElement('div')
  gauge.className='gr-meter'
  gauge.style.cssText='position:absolute;inset:0;pointer-events:none'
  gauge.innerHTML=`<svg viewBox="0 0 289 385" style="width:100%;height:100%;display:block" aria-hidden="true">
   <defs><radialGradient id="gr-glass" cx="47%" cy="85%" r="86%"><stop stop-color="#ceffff"/><stop offset=".5" stop-color="#53e8f3"/><stop offset="1" stop-color="#103138"/></radialGradient></defs>
   <path d="M73 178 Q145 119 218 178 V224 H192 Q148 199 101 224 H73Z" fill="url(#gr-glass)"/>
   <path d="M91 193 Q146 151 201 193" fill="none" stroke="#08222c"/>
   <path d="M184 182 L201 193" stroke="#ce1028" stroke-width="3"/>
   <g fill="#071820" font-family="system-ui" font-size="9" font-weight="700" text-anchor="middle">
   ${[20,10,6,3,1,0].map((n,i)=>'<g transform="rotate('+(-48+18*i)+' 146 235)"><path d="M146 166v8" stroke="#071820"/><text x="146" y="164">'+n+'</text></g>').join('')}
   <text x="146" y="195">REDUCCIÓN</text><text x="146" y="205">dB</text></g>
   <g class="gr-pointer" style="transform-origin:146px 235px;transform:rotate(42deg);transition:transform 70ms linear"><path d="M144 235 L145.5 170 H146.5 L148 235Z" fill="#071319"/><path d="M146 170v9" stroke="#ff2e31" stroke-width="2"/></g>
   <circle cx="146" cy="235" r="5" stroke="#cbab83" fill="#32251a"/></svg>`
  face.append(gauge)
 }
 function hit(pos,text,fn){
  const button=document.createElement('button')
  button.className='bz-hit';button.title=text;button.setAttribute('aria-label',text)
  locate(button,pos,26);button.onclick=fn;face.append(button)
  return button
 }
 hit(sw,toggle.getAttribute('aria-label')||title,()=>toggle.click()).disabled=toggle.disabled
 if(id==='delay')hit([69,197],'Tap tempo',()=>document.getElementById('tap-button').click())
 if(led){
  const lamp=document.createElement('i')
  lamp.className='bz-lamp';locate(lamp,led,8);face.append(lamp)
 }
 for(const [x,y,i] of knobs){
  let field=fields[i]
  if(id==='drive'&&fields.length===2)field=i===2?fields[1]:i===1?null:field
  if(!field)continue
  field.classList.add('bz-knob')
  locate(field,[x,y],id==='wah'?16:18)
  face.append(field)
 }
 if(['pitch','delay'].includes(id)){
  const lcd=document.createElement('span')
  lcd.className='bz-display'
  const k=fields[id==='pitch'?0:2]?.querySelector('input')
  function draw(){lcd.textContent=id==='delay'&&k?.id==='quick-delay_beats'?Math.round(+k.value*60000/(window.guitairDesktop.store.params.bpm||120)):k?.value||'—'}
  k?.addEventListener('input',draw);draw()
  locate(lcd,id==='pitch'?[99,94]:[111,127],id==='pitch'?20:29);face.append(lcd)
 }
 if(id==='reverb'||id==='delay'){
  const label=document.createElement('span');label.className='bz-legend'
  label.textContent=id==='reverb'?'DECAY     PREDELAY     MIX':'TIEMPO      ECO      MIX'
  face.append(label)
 }
 const remaining=card.querySelector('.effect-knobs')
 if(!remaining?.children.length)remaining?.remove()
 if(id==='eq')face.onclick=e=>{if(e.target===face)main.click()}
}
