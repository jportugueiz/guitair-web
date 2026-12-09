import {SuperGenius} from './vendor/supergenius/reader.js';
import data, {serialized,expectedHash} from './vendor/supergenius/data.js';
import bundledCurriculum, {serialized as lessonText,expectedHash as lessonHash} from './guitair-knowledge.js';

export async function createSuperGenius({getContext=null}={}){
  async function verify(text,hash){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  const actual=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==hash)throw new Error('Super Genius: la copia integrada no supera la comprobación de integridad.');
  }
  await Promise.all([verify(serialized,expectedHash),verify(lessonText,lessonHash)]);
  const curriculum=structuredClone(bundledCurriculum);
  const edition=window.desktopBridge?.bootstrap.instrument;
  if(edition)curriculum.topics.push({id:'instrument_edition',title:'Consola '+edition.name,keywords:'electrica bajo acustica edicion metal industrial presets sonidos diferencias',category:'GuitAIr',origin:'Edición nativa de GuitAIr',sources:[],text:`Esta ventana es ${edition.title}. Comparte el motor y controles con las otras ediciones, pero guarda presets, loops, IR y sesión por separado. Tiene cinco escenas: Intro, Estrofa, Coro, Puente y Solo. Los sonidos de fábrica son puntos de partida no verificados con tu instrumento. Las marcas de pedales investigadas son referencias, no algoritmos incluidos. En Bajo, el filtro pasa-altos inicial es 25 Hz y las cabinas de guitarra están apagadas. El pitch es de ventana temporal; no anunciar seguimiento polifónico ni cero latencia. Multibanda, bitcrusher, exciter, transient shaper y rutas paralelas de BAP están identificados como candidatos y todavía no integrados en esta edición. El sintetizador de BAP recibe MIDI; no convierte automáticamente guitarra o bajo en notas.`});
  const specs=window.desktopBridge?.bootstrap.catalog.specs||{};
  for(const [key,liveSpec] of Object.entries(specs)){
    const spec=structuredClone(liveSpec),existing=curriculum.topics.find(t=>t.parameter===key);
    const text=`Control nativo ${key}. Rango ${spec.min}–${spec.max} ${spec.unit}. Paso ${spec.step}. Valor inicial ${JSON.stringify(spec.default)}. Configuración del motor de GuitAIr; consulta su guía para saber cómo actúa.`;
    if(existing){if(JSON.stringify(existing.spec)!==JSON.stringify(spec))existing.text=text;existing.spec=spec;existing.title=spec.label;}
    else curriculum.topics.push({id:'param_'+key,title:spec.label,keywords:key+' '+spec.label,category:'Controles',parameter:key,spec,origin:'Catálogo del motor nativo de GuitAIr',sources:[],text});
  }
  curriculum.topics.push({id:'desktop_native',title:'Motor autónomo, voz continua y archivos locales',keywords:'ASIO WASAPI buffer latencia offline voz continua Whisper IR perfil acústico VST3 loop guardar recuperar escritorio',category:'GuitAIr',origin:'Implementación nativa de escritorio',sources:[],text:'GuitAIr funciona como aplicación independiente con motor C++ ASIO/WASAPI. No necesita Benzai ni BAP abiertos. Activa la escucha continua local una vez y di Genius antes de la orden. Sigue activa al minimizar. El perfil acústico compara dos WAV y produce una IR tonal, no una captura neural. Los loops se guardan en data/loops con comprobación SHA-256 y se pueden exportar como WAV. La recuperación usa dos checkpoints confirmados con CRC y conserva el respaldo anterior; puede recuperar una grabación parcial y no inicia reproducción. El overdub en curso conserva la última versión estable. El VST3 generado incluye los parámetros y la IR activa. El buffer es solicitado al driver; la latencia analógica necesita medición física.'});
  curriculum.topics.push({id:'desktop_recovery_072',title:'Recuperar loops después de una caída',keywords:'recuperar loop caida crash respaldo checkpoint grabacion parcial corte',category:'GuitAIr',origin:'Implementación de GuitAIr',sources:[],text:'El motor protege los loops en segundo plano con dos archivos alternados e integridad CRC. Al arrancar recupera la última copia válida, sin reproducir. Una grabación interrumpida puede volver parcial; un overdub sin terminar vuelve a su última versión estable. El borrado confirmado no revive audio anterior. Un fallo de escritura se muestra como aviso; todavía pueden perderse cambios posteriores al último checkpoint confirmado.'});
  curriculum.topics.push({id:'desktop_automation_072',title:'Automatización VST3 por muestra',keywords:'VST3 automatizacion muestra sample accurate offset rampa Cubase DAW',category:'GuitAIr',origin:'Implementación de GuitAIr',sources:[],text:'El plugin interpola las curvas continuas en cada muestra siguiendo los puntos del DAW, incluido el punto implícito del bloque anterior. Los conmutadores y selectores cambian en el offset indicado, sin adelantarse. Los suavizados propios del efecto se conservan para evitar clics. Se prueban 32 y 64 bits y bloques internos; falta validar el driver y el proyecto real en Cubase.'});
  curriculum.topics.push({id:'desktop_cpu_072',title:'Picos de CPU e IR larga',keywords:'CPU picos IR FFT latencia buffer rendimiento',category:'GuitAIr',origin:'Implementación de GuitAIr',sources:[],text:'GuitAIr reparte los productos de las particiones de IR a lo largo del bloque, optimiza su parte directa y evita recalcular coeficientes sin cambios. No añade latencia de audio por buffering. Protege el procesamiento de números subnormales y restaura el entorno del DAW. Esto reduce trabajo y picos del algoritmo; no garantiza ausencia de cortes causados por el sistema o el controlador. Mide la MOTU y el buffer real antes de concierto.'});
  const reader=new SuperGenius(data);
  const owned=new SuperGenius({version:curriculum.version,glosario:data.glosario,saber:Object.fromEntries(curriculum.topics.map(t=>[t.id+'.md',`## ${t.id} | ${t.title} | ${t.keywords}\n${t.text}`]))});
  const byId=new Map(curriculum.topics.map(t=>[t.id,t]));
  const result=t=>({clave:t.id,titulo:t.title,archivo:t.origin,text:t.text,category:t.category,sources:structuredClone(t.sources),authority:t.category==='Controles'||t.category==='GuitAIr'?'Implementación de GuitAIr; consultar no modifica audio':'Referencia didáctica; no implica que el efecto esté implementado'});
  const clean=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/^[¿¡]\s*|\s*[?.!]+$/g,'');
  return {version:reader.version,knowledgeVersion:curriculum.version,stats:{topics:byId.size,terms:curriculum.lexicon?.length||0,parameters:curriculum.topics.filter(t=>t.parameter).length,operations:Object.keys(curriculum.nativeMethods||{}).length,reviewed:curriculum.reviewed},
    categories:[...new Set(curriculum.topics.map(t=>t.category))],
    topics(category=''){return curriculum.topics.filter(t=>!category||t.category===category).map(t=>({id:t.id,title:t.title,category:t.category}));},
    lookupTerm(term){return (curriculum.lexicon||[]).filter(t=>[t.es,t.en,...t.aliases].some(alias=>clean(alias)===clean(term))).map(t=>result(byId.get(t.id)));},
    read(id){const t=byId.get(id);if(!t)throw new Error('Tema no encontrado.');return result(t);},
    inspect(){
      if(!getContext)throw new Error('No hay contexto de una pedalera conectada a esta vista.');
      const c=getContext(),p=c.params||{},names=['EQ','Compresor','Modulación','Delay','Reverb'];
      const lines=[`Consola: ${edition?.title||'GuitAIr'}.`,`Audio: ${c.running?'iniciado':'detenido'}. Fuente: ${c.demo?'demo':'entrada seleccionada'}.`,`Preset: ${c.preset||'sin preset seleccionado'}. Sección: ${c.section||'sin sección seleccionada'}.`,`Modo concierto: ${c.concert?'activo':'apagado'}. Bypass: ${p.bypass?'activo':'apagado'}. SOLO: ${c.solo?'activo':'apagado'}.`,
        `Cadena: ${(p.order||[]).map(i=>names[i]).join(' → ')}.`,...curriculum.topics.filter(t=>t.parameter&&Object.hasOwn(p,t.parameter)).map(t=>`${t.title} (${t.parameter}): ${JSON.stringify(p[t.parameter])} ${t.spec.unit}.`),
        'Lectura de controles, no diagnóstico acústico. No he escuchado ni medido tu guitarra.'];
      const n=c.native||{};
      if(c.confirmed===false)lines.unshift('Telemetría no confirmada: no se puede asegurar el estado del dispositivo en esta consulta.');
      else if(Object.keys(n).length)lines.splice(1,0,
        `Motor: ${n.engine_version||'sin versión confirmada'}. Backend: ${n.backend||'sin confirmar'}. Frecuencia: ${n.sample_rate??'sin dato'} Hz.`,
        `Periodos del dispositivo, entrada/salida: ${n.buffer_input_frames??'sin dato'}/${n.buffer_output_frames??'sin dato'} muestras; no equivalen a latencia analógica.`,
        `Looper: ${n.loop_state??'sin dato'}; ${n.loop_seconds??'sin dato'} s. Voz continua: ${n.voice_active?'activa':'inactiva'}.`,
        `Callbacks: ${n.callbacks??'sin dato'}. Excesos de presupuesto: ${n.missed_budgets??'sin dato'}. Muestras no finitas: ${n.nonfinite_samples??'sin dato'}.`,
        `IR: ${n.ir_frames??'sin dato'} muestras. Recuperación: ${n.recovery_error?'error':n.recovery_pending?'pendiente':'sin error informado'}.`,
        'Los controles listados son parámetros base; SOLO puede aplicar ajustes efectivos temporales.');
      return {clave:'estado_actual',titulo:'Estado actual de GuitAIr',archivo:'Estado local en este instante',text:lines.join('\n'),category:'GuitAIr',sources:[],authority:'Sólo lectura; sin cambios'};
    },
    normalize:text=>reader.normalizar(text),query(text,{category=''}={}){
    if(typeof text!=='string'||!text.trim()||text.length>500)throw new Error('Escribe una consulta de 1 a 500 caracteres.');
    if(getContext&&new RegExp('^(?:'+curriculum.stateQueryPattern+')$','i').test(clean(text)))return [this.inspect()];
    if(category==='General'&&/\bguitair\b/i.test(clean(text)))category='';
    const explicit=curriculum.topics.filter(t=>t.parameter&&new RegExp(`(^|[^a-z0-9_])${t.parameter}($|[^a-z0-9_])`).test(clean(text))&&(!category||t.category===category));
    if(explicit.length){const ids=new Set(),selected=[];for(const t of explicit.slice(0,3)){for(const topic of [t,byId.get(t.guide)])if(topic&&(!category||topic.category===category)&&!ids.has(topic.id)){ids.add(topic.id);selected.push(topic);}}return selected.slice(0,6).map(result);}
    if(category==='General')return reader.buscar(text,3).map(hit=>({...hit,text:reader.temas.find(t=>t.clave===hit.clave&&t.archivo===hit.archivo)?.texto||'',sources:[],category:'General',authority:'Referencia del snapshot original; no describe funciones de GuitAIr'}));
    // Scope to the owned curriculum: another console's capabilities must never masquerade as this app.
    const query=text.replace(/\bguitair\b/ig,'').replace(/\bir\s+(?=a(?:l| la)?\b)/ig,'');
    for(const rule of curriculum.lookupRules||[]){const topic=byId.get(rule.topic);if(topic&&(!category||topic.category===category)&&new RegExp(rule.pattern,'i').test(clean(query)))return [result(topic)];}
    const hits=owned.buscar(query,byId.size).filter(h=>!category||byId.get(h.clave).category===category);
    return hits.filter(h=>h.puntaje>=hits[0].puntaje*.55).slice(0,3).map(h=>result(byId.get(h.clave)));
  }};
}
