const keys=['instrument_voice','instrument_source','bypass',...[63,125,250,500,1000,2000,4000,8000].map(hz=>'instrument_'+hz+'_db')];
export const instrumentKey=params=>keys.map(key=>params[key]).join('|');

const messages={
 idle:'Seleccionado · audio detenido', pending:'Cambiando instrumento…',
 ready:'Instrumento activo', bypass:'Emulación en bypass', error:'Cambio sin confirmar · revisa el audio'
};

// A watch travels on the same FIFO as the parameter update, after it.
// Closing the preview hands monitoring back to the live input, if running.
export function instrumentLed(buttons,getRoute){
 let previous,serial=0,cancel=()=>{};
 function show(state){
  for(const button of buttons){
   button.dataset.voiceState=state;
   button.setAttribute('aria-busy',String(state==='pending'));
   button.title=button.textContent+' · '+messages[state];
   button.setAttribute('aria-label',button.title);
  }
 }
 function refresh(){
  const {node,params,loading}=getRoute(),ctx=node?.context;
  const key=instrumentKey(params)+'|'+loading+'|'+ctx?.state;
  if(previous?.key===key&&previous.node===node)return;
  previous={key,node};
  cancel();
  const token=++serial;
  if(loading)return show('pending');
  if(!node)return show('idle');
  const events=new AbortController(),options={signal:events.signal};
  let timeout,outputTimer;
  cancel=()=>{events.abort();clearTimeout(timeout);clearTimeout(outputTimer);};
  ctx.addEventListener('statechange',refresh,options);
  const fail=()=>{cancel();show('error');};
  node.addEventListener('processorerror',fail,options);
  if(ctx.state!=='running')return show('idle');
  if(params.bypass)return show('bypass');
  show('pending');
  timeout=setTimeout(fail,5000);
  const voice=Number(params.instrument_voice||0);
  function waitForOutput(end){
   if(ctx.state!=='running')return refresh();
   const clock=ctx.getOutputTimestamp?.();
   const heard=clock?.performanceTime>0 ? clock.contextTime :
      ctx.currentTime-(ctx.baseLatency||0)-(ctx.outputLatency||0);
   if(heard<end){
    outputTimer=setTimeout(()=>waitForOutput(end),Math.max(10,Math.min(100,(end-heard)*1000)));
    return;
   }
   clearTimeout(timeout);
   show('ready');
  }
  node.port.addEventListener('message',({data})=>{
   if(data.type!=='instrument-ready'||data.token!==token)return;
   if(data.voice!==voice||!Number.isFinite(data.end))return fail();
   waitForOutput(data.end);
  },options);
  node.port.postMessage({type:'watch-instrument',token});
 }
 window.addEventListener('guitair-audio-state',refresh);
 return refresh;
}
