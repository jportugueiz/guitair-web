import {PedalKnowledgeReader} from './vendor/ainstein/library-reader.js';
import data, {serialized,expectedHash} from './vendor/ainstein/library-data.js';
import bundledCurriculum, {serialized as lessonText,expectedHash as lessonHash} from './vendor/ainstein/pedal-data.js';

export async function loadPedalLibrary({getContext=null}={}){
  async function verify(text,hash){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  const actual=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==hash)throw new Error('AInstein: la copia integrada no supera la comprobación de integridad.');
  }
  await Promise.all([verify(serialized,expectedHash),verify(lessonText,lessonHash)]);
  const curriculum=structuredClone(bundledCurriculum);
  const edition=window.desktopBridge?.bootstrap.instrument;
  if(edition)curriculum.topics.push({id:'instrument_edition',title:'Consola '+edition.name,keywords:'electrica bajo acustica edicion metal industrial presets sonidos diferencias',category:'GuitAIr',origin:'Edición nativa de GuitAIr',sources:[],text:`Esta ventana es ${edition.title}. Comparte el motor y controles con las otras ediciones, pero guarda presets, loops, IR y sesión por separado. Tiene cinco escenas: Intro, Estrofa, Coro, Puente y Solo. Los sonidos de fábrica son puntos de partida no verificados con tu instrumento. Las marcas de pedales investigadas son referencias, no algoritmos incluidos. En Bajo, el filtro pasa-altos inicial es 25 Hz y las cabinas de guitarra están apagadas. El pitch es de ventana temporal; no anunciar seguimiento polifónico ni cero latencia. Multibanda, bitcrusher, exciter, transient shaper y rutas paralelas de BAP están identificados como candidatos y todavía no integrados en esta edición. El sintetizador de BAP recibe MIDI; no convierte automáticamente guitarra o bajo en notas.`});
  const specs=window.desktopBridge?.bootstrap.catalog.specs||{};
  const caption=(key,spec)=>/^(orange|marshall|vox|fishman|roland|aguilar)_/.test(key)?spec.label:`${spec.label} (${key})`;
  for(const [key,liveSpec] of Object.entries(specs)){
    const spec=structuredClone(liveSpec),existing=curriculum.topics.find(t=>t.parameter===key);
    const text=`${caption(key,spec)}. Rango ${spec.min}–${spec.max} ${spec.unit}. Paso ${spec.step}. Valor inicial ${JSON.stringify(spec.default)}. Configuración del motor de GuitAIr; consulta su guía para saber cómo actúa.`;
    if(existing){if(JSON.stringify(existing.spec)!==JSON.stringify(spec))existing.text=text;existing.spec=spec;existing.title=spec.label;}
    else curriculum.topics.push({id:'param_'+key,title:spec.label,keywords:key+' '+spec.label,category:'Controles',parameter:key,spec,origin:'Catálogo del motor nativo de GuitAIr',sources:[],text});
  }
  curriculum.topics.push(
    {id:'toma_posicion',title:'Colocar el micrófono frente al parlante',keywords:'micrófono micro microfonear toma parlante centro borde distancia ángulo',category:'GuitAIr',origin:'Editor de micrófonos Benzai',sources:[],text:'Abre Micrófono y toma en el editor del ampli y selecciona un modelo. Centro → borde desplaza la cápsula por el cono. Distancia la acerca o aleja del parlante. Ángulo gira el micrófono respecto al eje. Para oír cada movimiento, repite el mismo fragmento, conserva el nivel de escucha y mueve un solo control por vez. Empieza en el eje y desplázate hacia el borde si el ataque resulta demasiado brillante.'},
    {id:'buscar_timbre',title:'Buscar un sonido a partir de una grabación',keywords:'buscar sonido audio WAV MP3 solo identificar ampli ganancia tono efectos delay reverb chorus propuesta referencia igualar copiar probar cargar',category:'GuitAIr',origin:'Buscador de sonido de GuitAIr',sources:[],text:'Abre Buscar sonido por audio (en Amplificadores) y carga un WAV o MP3. Elige de 4 a 30 segundos donde la guitarra o el bajo suenen lo más solos posible. AInstein mide el timbre, la saturación, la ecualización, el gabinete y los efectos de tiempo (delay, reverb y modulación). Después hace sonar el DI de la edición por el motor real de la pedalera con varias cadenas y se queda con las 2 o 3 más parecidas, con un porcentaje de parecido y lo que coincide o no. PROBAR aplica una opción en vivo a igual volumen que tu sonido actual, y Volver al sonido original la deshace. CARGAR la deja aplicada para guardarla como preset. A/B con la referencia alterna el fragmento y la opción a igual sonoridad (LUFS). El parecido es una estimación, nunca del 100 %. Tu instrumento, tu forma de tocar, el micrófono y la sala también influyen. Si el fragmento es una mezcla densa, el buscador avisa y baja la confianza.'}
  );
  curriculum.topics.push({id:'calibrar_instrumento',title:'Cómo calibrar el instrumento de entrada',keywords:'emular guitarra bajo instrumento calibrar perfil Gretsch Epiphone pastilla',category:'GuitAIr',origin:'Editor de instrumento de entrada',sources:[],text:'Abre Instrumento de entrada y elige el objetivo. Carga la misma frase seca tocada con tu instrumento y con el objetivo, con articulación y afinación comparables. Para eléctrica y bajo usa dos tomas directas. Para acústica usa la señal de tu captador y una referencia microfoneada. Pulsa Calibrar y comprobar. El editor ajusta con la primera mitad y mide la desviación espectral en la segunda. Aplicar calibración se habilita cuando la desviación baja más de 0,1 dB. Alterna con Desactivar emulación para escuchar la diferencia. En eléctrica, ProBucker 3 → TV Classic permite probar una transferencia experimental de pastilla de puente sin archivos.'});
  curriculum.topics.push({id:'microfonos_medidos',title:'Qué se ha medido al girar el micrófono',keywords:'microfonía mediciones ángulo respuesta polar M160 C414 SM57 MD421',category:'GuitAIr',origin:'Validación de los diez perfiles Benzai',sources:[{title:'Mediciones de Surrey',url:'https://zenodo.org/records/4633508'}],text:'SM 57, R-121, D112, RE20 y U 87 Ai utilizan mediciones angulares a 50 y 125 cm. Entre posiciones, el motor interpola. MD 421-II, e 609 y e 906 usan curvas polares publicadas. En M 160 y C414 XLII el cambio al girar se estima a partir del patrón nominal. Las mediciones axiales de un ejemplar permiten contrastar su timbre mirando hacia el parlante, pero no determinan cuánto cambia al girarlo.'});
  curriculum.lookupRules = [
    {topic:'microfonos_medidos',pattern:'(?:microfonos?|sm ?57|m ?160|c ?414|md ?421).*(?:medid|medicion|medir|polar|validado)|(?:medid|medicion|validado|polar).*(?:microfonos?|sm ?57|m ?160|c ?414|md ?421)'},
    {topic:'calibrar_instrumento',pattern:'(?:calibrar|emular|emulador|imitar).*(?:guitarra|instrumento|bajo|gretsch)|(?:epiphone|probucker).*(?:gretsch|tv classic)'},
    {topic:'toma_posicion',pattern:'(?:colocar|posici[oó]n|posicionar|mover|distancia|angulo|ubicar).*(?:microfono|micro\\b)|(?:microfono|micro\\b).*(?:parlante|cono|borde|distancia|angulo)'},
    {topic:'buscar_timbre',pattern:'buscar (?:un |el )?sonido por audio|identificar (?:el |un )?ampli.*(?:audio|grabacion)|(?:cargar|subir) (?:un )?(?:wav|mp3)|(?:igualar|copiar|imitar|sacar) (?:el |un )?(?:sonido|tono|timbre).*(?:cancion|grabacion|audio|disco)'},
    ...(curriculum.lookupRules || [])
  ];
  curriculum.topics.push({id:'desktop_native',title:'Motor autónomo, voz continua y archivos locales',keywords:'ASIO WASAPI buffer latencia offline voz continua Whisper IR perfil acústico VST3 loop guardar recuperar escritorio',category:'GuitAIr',origin:'Implementación nativa de escritorio',sources:[],text:'GuitAIr funciona como aplicación independiente con motor C++ ASIO/WASAPI. No necesita Benzai ni BAP abiertos. Activa la escucha continua local una vez y di AInstein antes de la orden. Sigue activa al minimizar. El perfil acústico compara dos WAV y produce una IR tonal, no una captura neural. Los loops se guardan en data/loops con comprobación SHA-256 y se pueden exportar como WAV. La recuperación usa dos checkpoints confirmados con CRC y conserva el respaldo anterior; puede recuperar una grabación parcial y no inicia reproducción. El overdub en curso conserva la última versión estable. El VST3 generado incluye los parámetros y la IR activa. El buffer es solicitado al driver; la latencia analógica necesita medición física.'});
  curriculum.topics.push({id:'desktop_recovery_072',title:'Recuperar loops después de una caída',keywords:'recuperar loop caida crash respaldo checkpoint grabacion parcial corte',category:'GuitAIr',origin:'Implementación de GuitAIr',sources:[],text:'El motor protege los loops en segundo plano con dos archivos alternados e integridad CRC. Al arrancar recupera la última copia válida, sin reproducir. Una grabación interrumpida puede volver parcial; un overdub sin terminar vuelve a su última versión estable. El borrado confirmado no revive audio anterior. Un fallo de escritura se muestra como aviso; todavía pueden perderse cambios posteriores al último checkpoint confirmado.'});
  curriculum.topics.push({id:'desktop_automation_072',title:'Automatización VST3 por muestra',keywords:'VST3 automatizacion muestra sample accurate offset rampa Cubase DAW',category:'GuitAIr',origin:'Implementación de GuitAIr',sources:[],text:'El plugin interpola las curvas continuas en cada muestra siguiendo los puntos del DAW, incluido el punto implícito del bloque anterior. Los conmutadores y selectores cambian en el offset indicado, sin adelantarse. Los suavizados propios del efecto se conservan para evitar clics. Se prueban 32 y 64 bits y bloques internos; falta validar el driver y el proyecto real en Cubase.'});
  curriculum.topics.push({id:'desktop_cpu_072',title:'Picos de CPU e IR larga',keywords:'CPU picos IR FFT latencia buffer rendimiento',category:'GuitAIr',origin:'Implementación de GuitAIr',sources:[],text:'GuitAIr reparte los productos de las particiones de IR a lo largo del bloque, optimiza su parte directa y evita recalcular coeficientes sin cambios. No añade latencia de audio por buffering. Protege el procesamiento de números subnormales y restaura el entorno del DAW. Esto reduce trabajo y picos del algoritmo; no garantiza ausencia de cortes causados por el sistema o el controlador. Mide la MOTU y el buffer real antes de concierto.'});
  // Preserve original glossary, citations and provenance, while describing the source system in current UI terms.
  const historicalText=line=>line.replace(/(ningún|un|el) Genius/g,'$1 asistente')
    .replace(/consulta Genius/g,'consulta el asistente de la consola de origen')
    .replace(/Genius puede/g,'El asistente de la consola de origen puede')
    .replace(/Genius solo/g,'El asistente de la consola de origen solo');
  const saber=Object.fromEntries(Object.entries(data.saber).map(([file,body])=>[file,
    body.split('\n').map(line=>line.startsWith('# ')||line.includes('https://')?line:historicalText(line)).join('\n')]));
  const reader=new PedalKnowledgeReader({...data,saber});
  const owned=new PedalKnowledgeReader({version:curriculum.version,glosario:data.glosario,saber:Object.fromEntries(curriculum.topics.map(t=>[t.id+'.md',`## ${t.id} | ${t.title} | ${t.keywords}\n${t.text}`]))});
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
        `Cadena: ${(p.order||[]).map(i=>names[i]).join(' → ')}.`,...curriculum.topics.filter(t=>t.parameter&&Object.hasOwn(p,t.parameter)).map(t=>`${caption(t.parameter,t.spec)}: ${JSON.stringify(p[t.parameter])} ${t.spec.unit}.`),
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
