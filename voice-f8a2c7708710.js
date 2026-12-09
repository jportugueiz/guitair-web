// Recognition only supplies text. Control still passes through a revision-bound proposal.
export class VoiceRecognition {
  constructor({Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition,onText,onStatus}){
    this.Recognition=Recognition;this.onText=onText;this.onStatus=onStatus;this.recognition=null;this.timer=null;this.epoch=0;
  }
  get supported(){return Boolean(this.Recognition);}
  async installLocal(lang='es-ES'){
    if(!this.supported||typeof this.Recognition.available!=='function'||typeof this.Recognition.install!=='function')throw new Error('Este navegador no permite instalar idiomas locales. Usa un navegador compatible o su servicio en línea.');
    const state=await this.Recognition.available({langs:[lang],processLocally:true});
    if(state==='available')return;
    if(state==='unavailable')throw new Error('El navegador no ofrece ese idioma para descarga local. Prueba otra variante de español.');
    if(!await this.Recognition.install({langs:[lang]}))throw new Error('No se pudo instalar el idioma local.');
  }
  async start({local=false,lang='es-ES'}={}){
    if(!this.supported)throw new Error('Este navegador no ofrece reconocimiento de voz. Prueba Chrome o Edge; puedes seguir usando texto.');
    if(this.recognition)return;
    const epoch=++this.epoch,r=new this.Recognition();
    if(local){
      if(!('processLocally' in r)||typeof this.Recognition.available!=='function')throw new Error('El reconocimiento local no está disponible en este navegador.');
      const availability=await this.Recognition.available({langs:[lang],processLocally:true});
      if(this.epoch!==epoch)return;
      if(availability!=='available')throw new Error('No hay un paquete local de español instalado. Instálalo en el navegador o elige su servicio en línea.');
      r.processLocally=true;
    }
    r.lang=lang;r.continuous=true;r.interimResults=true;r.maxAlternatives=1;this.recognition=r;
    const active=()=>this.epoch===epoch&&this.recognition===r;
    r.onstart=()=>{if(active())this.onStatus('Escuchando · hasta 60 s. Di «detener escucha» para terminar.',true);};
    r.onresult=event=>{
      if(!active())return;
      for(let i=event.resultIndex;i<event.results.length;i++){
        const result=event.results[i],text=String(result[0]?.transcript||'').trim();
        if(!text)continue;
        if(!result.isFinal){this.onStatus('Oyendo: '+text,true);continue;}
        const confidence=result[0]?.confidence;
        if(Number.isFinite(confidence)&&confidence>0&&confidence<.65){this.onStatus('No entendí con suficiente claridad. Repite la orden.',true);continue;}
        this.onText(text);
      }
    };
    r.onerror=event=>{if(!active())return;const reasons={'not-allowed':'Permiso de voz denegado. Revisa los permisos del micrófono.','audio-capture':'No hay micrófono de voz disponible.','network':'El servicio de reconocimiento no está disponible sin conexión.','no-speech':'No se detectó voz. Pulsa Escuchar orden para reintentar.','language-not-supported':'Este servicio no admite el idioma elegido.'};this.stop(reasons[event.error]||'La escucha terminó: '+event.error);};
    r.onend=()=>{if(active())this.stop('Escucha terminada. Pulsa Escuchar orden para volver a hablar.');};
    try{r.start();this.timer=setTimeout(()=>this.stop('Sesión de voz terminada a los 60 s.'),60000);}
    catch(e){this.stop('No se pudo iniciar la escucha.');throw e;}
  }
  stop(message='Voz apagada.'){
    ++this.epoch;clearTimeout(this.timer);this.timer=null;const r=this.recognition;this.recognition=null;
    if(r){r.onresult=r.onstart=r.onerror=r.onend=null;try{r.abort();}catch{}}
    this.onStatus(message,false);
  }
}

const normalize=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[.!?¡¿,]/g,'').replace(/\s+/g,' ');
const sections={estrofa:'Estrofa',verso:'Estrofa',verse:'Estrofa',coro:'Coro',estribillo:'Coro',chorus:'Coro',puente:'Puente',bridge:'Puente',intro:'Intro',solo:'Solo',lead:'Solo',final:'Final'};
export function normalizeSpokenCommand(text){
  const t=normalize(text),fixed={'more body':'más cuerpo','less brightness':'menos brillo','subtle chorus':'chorus sutil','more reverb':'más reverb','less reverb':'menos reverb','more delay':'más delay','less delay':'menos delay','reduce delay feedback':'reduce feedback del delay'};
  if(fixed[t])return fixed[t];
  const enabled=/^(enable|disable|turn on|turn off) (?:the )?(delay|reverb|compressor|equalizer|chorus|flanger|phaser|tremolo|metronome|bypass)$/.exec(t);
  if(enabled){const names={compressor:'compresor',equalizer:'ecualizador',metronome:'metrónomo'};return `${/^(enable|turn on)$/.test(enabled[1])?'activa':'apaga'} ${names[enabled[2]]||enabled[2]}`;}
  const bpm=/^set tempo (?:to )?(\d{2,3})(?: bpm)?$/.exec(t);if(bpm)return 'pon tempo a '+bpm[1];
  return text;
}
export function parsePerformanceCommand(text){
  let t=normalize(text);
  const english={'confirm change':'confirmar cambio','apply change':'confirmar cambio','cancel change':'cancelar cambio','stop listening':'detener escucha','record loop':'grabar loop','play loop':'reproducir loop','stop loop':'detener loop','add layer':'añadir capa','overdub':'añadir capa','undo layer':'deshacer capa','redo layer':'rehacer capa','enable solo':'activa solo','disable solo':'desactiva solo'};
  t=english[t]||t;t=t.replace(/^go to (?:the )?/,'ir a ');
  if(/^(?:detener|apagar|para|deten) (?:la )?escucha$/.test(t))return {action:'listen-stop'};
  if(/^(?:confirmar|confirma|aplicar|aplica) (?:el )?cambio$/.test(t))return {action:'confirm'};
  if(/^(?:cancelar|cancela|descartar|descarta) (?:el )?cambio$/.test(t))return {action:'cancel'};
  const section=/^(?:(?:ir|ve|pasa|pasar|cambia|cambiar) (?:a |al |a la )?)?(estrofa|verso|verse|coro|estribillo|chorus|puente|bridge|intro|solo|lead|final)$/.exec(t);
  if(section)return {action:'section',section:sections[section[1]]};
  for(const [rx,command] of [
    [/^(?:graba|grabar) (?:el |un )?loop$/,'Record'],[/^(?:(?:reproduce|reproducir|pon|poner|pasa al|pasar al|pasa a|pasar a) (?:el )?)?loop$/,'Play'],
    [/^(?:anade|anadir|agrega|agregar) (?:una )?capa(?: al loop)?$/,'Overdub'],[/^(?:deten|detener|para|parar) (?:el )?loop$/,'Stop'],
    [/^(?:deshaz|deshacer) (?:la )?(?:capa|overdub)$/,'Undo'],[/^(?:rehaz|rehacer) (?:la )?(?:capa|overdub)$/,'Redo']])if(rx.test(t))return {action:'loop',command};
  if(/^(?:activa|activar) solo$/.test(t))return {action:'solo',command:'SoloOn'};
  if(/^(?:desactiva|desactivar|apaga|apagar) solo$/.test(t))return {action:'solo',command:'SoloOff'};
  return null;
}

export function createPerformanceOrders({store,audio,getSectionScope=()=>null}){
  let pending=null;
  return {
    prepare(order){
      pending=null;
      if(order.action==='section'){
        const alternatives={Estrofa:['estrofa','verso','verse'],Coro:['coro','estribillo','chorus'],Puente:['puente','bridge'],Intro:['intro'],Solo:['solo','lead'],Final:['final']}[order.section]||[];
        const scope=getSectionScope();let choices=store.listPresets().filter(p=>(!scope||scope.includes(p.id))&&(alternatives.includes(normalize(p.hierarchy.section))||alternatives.includes(normalize(p.name))));
        if(!scope&&choices.some(p=>p.origin==='user'))choices=choices.filter(p=>p.origin==='user');
        if(choices.length!==1)throw new Error(choices.length?'Hay varias coincidencias. Elige el preset en la biblioteca.':`Guarda primero un preset con sección o nombre «${order.section}».`);
        if(store.concert&&!choices[0].verified)throw new Error('Modo concierto: la sección debe estar verificada.');
        pending={...order,revision:store.revision,preset:choices[0],description:`Cargar ${order.section}: ${choices[0].name}`};
      }else if(order.action==='loop'||order.action==='solo'){
        if(!audio.running)throw new Error('Inicia audio antes de controlar SOLO o el looper.');
        pending={...order,revision:store.revision,epoch:audio.epoch,description:`${order.action==='loop'?'Looper':'SOLO'} · ${order.command}`};
      }else throw new Error('Orden de escenario no admitida.');
      return structuredClone(pending);
    },
    approve(){
      const p=pending;pending=null;if(!p)throw new Error('No hay una orden de escenario pendiente.');
      if(store.revision!==p.revision)throw new Error('El sonido cambió. Repite la orden.');
      if(p.action==='section')return store.loadPreset(p.preset.id,p.preset.version,p.revision);
      if(!audio.running||audio.epoch!==p.epoch)throw new Error('La entrada cambió. Repite la orden.');
      return audio.action(p.command);
    },
    cancel(){pending=null;}
  };
}
