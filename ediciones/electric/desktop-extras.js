// Versión web de los complementos nativos: afinador, avisos y controles que solo existen en escritorio.
import {mountNativeVoice as nativeVoice} from './desktop-extras-nativo.js';
const $=id=>document.getElementById(id);
const NOTE=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
function note(parent,text,id){if(!parent)return null;const p=document.createElement('p');p.className='parameter-note';if(id)p.id=id;p.textContent=text;parent.prepend(p);return p;}
export function mountNativeExtras({store}){
  const tuner=note(document.querySelector('[data-group="Afinador"] .parameter-fields'),'Afinador · apagado','native-tuner-readout');
  note(document.querySelector('[data-group="IR acústica / cabina"] .parameter-fields'),'Cargar IR propias está disponible en la app de escritorio. Las cabinas analíticas sí funcionan aquí.');
  const device=$('device-dialog');const intro=device?.querySelector('.modal-intro');if(intro)intro.textContent='Elige tu interfaz de audio. El navegador pedirá permiso para usar la entrada; usa audífonos o monitores a volumen bajo.';
  const hint=device?.querySelector('.form-hint');if(hint)hint.textContent='Versión web: el navegador decide el buffer. Para tocar en vivo con la menor latencia usa la app de escritorio.';
  const midiIntro=document.querySelector('#midi-dialog .modal-intro');if(midiIntro)midiIntro.textContent='El control MIDI con pedalera física está disponible en la app de escritorio de GuitAIr.';
  window.addEventListener('guitair-web-metrics',e=>{if(!tuner)return;const s=e.detail;
    if(store.params.tuner_enabled&&s.tuner_hz>0&&s.tuner_confidence>.5){const midi=69+12*Math.log2(s.tuner_hz/store.params.tuner_reference_hz),n=Math.round(midi);tuner.textContent=NOTE[((n%12)+12)%12]+(Math.floor(n/12)-1)+' · '+((midi-n)*100).toFixed(1)+' cents · '+s.tuner_hz.toFixed(1)+' Hz';}
    else tuner.textContent=store.params.tuner_enabled?'Toca una cuerda para afinar':'Afinador · apagado';});
}
export function mountNativeVoice(options){
  // Mismo procesador de órdenes escritas que escritorio; la escucha por micrófono queda solo en escritorio.
  const panel=nativeVoice(options);
  for(const id of ['voice-listen','voice-install'])if($(id))$(id).hidden=true;
  const field=$('native-voice-device')?.closest('.form-columns');if(field)field.hidden=true;
  const s=$('voice-status');if(s)s.textContent='Escribe tus órdenes a Super Genius. La escucha por voz funciona en la app de escritorio.';
  return panel;
}
export function mountNativePluginLab(){
  const s=$('plugin-status');if(s)s.textContent='Generar el plugin VST3 requiere la app de escritorio para Windows.';
  for(const id of ['plugin-build','plugin-export'])if($(id))$(id).disabled=true;
}
