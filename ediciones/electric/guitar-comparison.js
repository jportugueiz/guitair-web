import {micChain,profiles} from './amp-editor-mic.js?v=export-55';

// Both passes use the same four seconds and independent instances of the
// production processor. Previewing a pair never changes a saved or live rig.
export function mountComparison(host,{inputInstrument,bridge,stopPlayback,status,context,getParams,getMic,level}){
 const row=document.createElement('details');
 row.className='ae-compare';
 row.innerHTML='<summary>Comparar guitarras A/B</summary><div class="ab-pair"><label>A<select aria-label="Guitarra A"></select></label><label>B<select aria-label="Guitarra B"></select></label></div><div class="ab-line"><label><input type="checkbox"> Con este ampli y micrófono</label><button type="button">Escuchar A/B</button></div><p role="status"></p><small>DI · <a href="https://zenodo.org/records/14963133" target="_blank" rel="noopener">Guitar-TECHS</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · <a href="./assets/amp-editor/electric-di-78.json" target="_blank" rel="noopener">Créditos y edición</a></small>';
 host.after(row);
 const [a,b]=row.querySelectorAll('select'),withAmp=row.querySelector('input'),button=row.querySelector('button'),info=row.querySelector('p');
 for(const sel of [a,b]){
  for(const [id,name] of [...inputInstrument.choices,[0,'Original']])sel.add(new Option(name,id));
  sel.onchange=()=>{stop();reset();};
 }
 a.value='5';b.value='2';
 let epoch=0,running=false,timer=0,active=null;
 function reset(){
  const same=a.value===b.value;
  button.disabled=same;
  info.textContent=same?'Elige dos guitarras distintas.':'Misma frase · 4 s por guitarra · nivel RMS igualado · perfiles de fábrica';
 }
 reset();
 function stop(){
  if(!running)return;
  running=false;++epoch;clearInterval(timer);
  if(active){
   const {src,g,ctx}=active,t=ctx.currentTime;
   g.gain.cancelAndHoldAtTime(t);g.gain.linearRampToValueAtTime(0,t+.025);
   src.stop(t+.03);active=null;
  }
  button.textContent='Escuchar A/B';delete row.dataset.side;status('Comparación detenida');reset();
 }
 function updateVolume(){
  if(!active)return;
  const {ctx,g,max}=active;
  g.gain.setTargetAtTime(Math.min(max,(active.amp?2:1)*10**(level()/20)),ctx.currentTime,.015);
 }
 async function start(){
  if(a.value===b.value)return;
  stopPlayback();
  const id=++epoch;running=true;
  status('Preparando A/B…');button.textContent='Detener A/B';info.textContent='Preparando la misma frase en las dos guitarras…';
  try{
   const ctx=await context();
   if(id!==epoch)return;
   const amp=withAmp.checked,params={...getParams(),bypass:false,metro_enabled:false,tuner_enabled:false,tuner_mute:false};
   const mic=getMic();
   const chain=mic.model==='direct'?'Ampli directo':('Ampli + '+(profiles[mic.model]?.name||'micrófono'));
   if(amp&&!params.amp_enabled)throw Error('Enciende el amplificador para comparar con él.');
   if(!amp){
    for(const key of Object.keys(params))if(key.endsWith('_enabled'))params[key]=false;
    Object.assign(params,{input_gain_db:0,output_gain_db:0,solo_boost_db:0,solo_delay_mix:0,solo_presence_db:0});
   }
   const pair=[a,b].map(s=>inputInstrument.comparisonVoice(+s.value));
   const buffers=await Promise.all(pair.map(async voice=>{
    const buffer=await bridge.comparePhrase({...params,...voice});
    if(!amp||mic.model==='direct')return buffer;
    const offline=new OfflineAudioContext(2,buffer.length,buffer.sampleRate),src=offline.createBufferSource();
    src.buffer=buffer;micChain(offline,src,offline.destination,mic);src.start();return offline.startRendering();
   }));
   if(id!==epoch)return;
   const frames=buffers[0].length,rate=buffers[0].sampleRate,fade=Math.round(rate*.018);
   const loop=ctx.createBuffer(2,frames*2,rate);
   let peak=0;
   for(let i=0;i<2;i++){
    let sum=0;
    for(let c=0;c<2;c++){
     const data=buffers[i].getChannelData(c);
     for(let j=0;j<fade;j++){
      const w=.5-.5*Math.cos(Math.PI*j/(fade-1));
      data[j]*=w;data[frames-1-j]*=w;
     }
     for(const x of data)sum+=x*x;
    }
    const rms=Math.sqrt(sum/(frames*2));
    if(!Number.isFinite(rms)||rms<1e-6)throw Error('Sin señal suficiente para comparar.');
    const factor=10**(-27/20)/rms;
    for(let c=0;c<2;c++){
     const data=buffers[i].getChannelData(c),out=loop.getChannelData(c);
     for(let j=0;j<frames;j++){const v=data[j]*factor;peak=Math.max(peak,Math.abs(v));out[i*frames+j]=v;}
    }
   }
   const src=ctx.createBufferSource(),g=ctx.createGain(),meter=amp?ctx.createAnalyser():null;
   src.buffer=loop;src.loop=true;g.gain.value=0;src.connect(g).connect(ctx.destination);if(meter)src.connect(meter);
   src.onended=()=>{src.disconnect();g.disconnect();meter?.disconnect();};
   const t=ctx.currentTime+.03;
   active={ctx,src,g,meter,amp,max:.8/peak};updateVolume();src.start(t);
   const tick=()=>{
    const second=Math.max(0,ctx.currentTime-t),isB=second%8>=4,side=isB?'B':'A';
    if(side===row.dataset.side)return;
    row.dataset.side=side;
    status('Comparando · '+side+' · '+(isB?b:a).selectedOptions[0].text);
    info.textContent=side+' · '+(isB?b:a).selectedOptions[0].text+' · '+(amp?chain:'Solo guitarra')+' · 4 s';
   };
   tick();timer=setInterval(tick,50);
  }catch(err){
   if(id!==epoch)return;
   stop();info.textContent=err.message||'No se pudo preparar la comparación.';
  }
 }
 button.onclick=()=>running?stop():start();
 withAmp.onchange=()=>stop();
 row.ontoggle=()=>{if(!row.open)stop();};
 return {stop,updateVolume,meter:()=>active?.meter,reveal(pair){
  stop();
  if(pair){a.value=String(pair[0]);b.value=String(pair[1]);withAmp.checked=true;reset();}
  row.open=true;row.scrollIntoView({block:'nearest'});
 }};
}
