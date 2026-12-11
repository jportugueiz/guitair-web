/** BENZAI engineering knowledge + deterministic tools. No model weights are trained here.
 * Educational knowledge cannot itself authorise a hardware or DSP command. */
export const SCHOOL_VERSION='1.0.0';
export const ENGINEERING_SOURCES=Object.freeze([
 ['mit','MIT OCW','https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/pages/lecture-notes/','Fundamentos, grabación, EQ, dinámica y escucha; curso de 2016, no plan vigente.'],
 ['w3c','W3C Audio EQ Cookbook','https://www.w3.org/TR/audio-eq-cookbook/','Ecuaciones de filtros biquad; no es certificación del DSP de BENZAI.'],
 ['jaes','Giannoulis, Massberg y Reiss · JAES 2012','https://eecs.qmul.ac.uk/~josh/documents/2012/GiannoulisMassbergReiss-dynamicrangecompression-JAES2012.pdf','Diseño y análisis de compresores; artículo, no especificación de un plugin concreto.'],
 ['itu','ITU-R BS.1770-5','https://www.itu.int/rec/r-rec-bs.1770/_page.print','Algoritmos de loudness y true peak; no confundir con RMS o sample peak.'],
 ['ebu','EBU R128','https://tech.ebu.ch/publications/r128','Referencia de loudness de programa; no objetivo universal de streaming o PA.'],
 ['niosh','NIOSH · exposición al ruido','https://www.cdc.gov/niosh/noise/prevent/understand.html','Recomendación de exposición; requiere medición acústica calibrada.'],
 ['osha','OSHA 1910.95','https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.95','Marco estadounidense distinto del criterio NIOSH; no universalizar jurisdicciones.'],
 ['aes','AES · estándares','https://aes.org/standards/?id=aes67','AES3, AES10 y AES67 son interfaces diferentes; catálogo público, textos completos no adquiridos.'],
 ['dante','Audinate · PTPv2','https://support.getdante.com/hc/en-gb/articles/5508285410847-PTPv2-clocking-options-for-AES67-SMPTE-Interoperability-with-Dante','La interoperabilidad depende de perfiles y dispositivos, no de compartir Ethernet.'],
 ['shure','Shure · coordinación RF','https://content-files.shure.com/Pubs/WWB/en-US/en-US/frequency-coordination-and-calculation.html','Coordinar con escaneo e inventario; no deducir frecuencias libres del audio.'],
 ['yamaha','Yamaha Audioversity','https://audioversity.yamaha.com/course/pa-beginners-guide','Flujo de señal y funciones del sistema de refuerzo.'],
 ['allen','Allen & Heath · dLive V2.0','https://www.allen-heath.com/content/uploads/2024/06/dLive-Firmware-Reference-Guide-V2.0.pdf','Referencia de firmware concreta; no afirmar equivalencia de funciones con BENZAI.']
].map(([id,title,url,scope])=>Object.freeze({id,title,url,scope,consulted:'2026-10-16',licence:'Consultar condiciones del titular; resumen original, sin redistribuir manuales.'})));
const lesson=(id,title,tags,principle,formula,sources,practical)=>Object.freeze({id,title,tags,principle,formula,sources,practical});
export const ENGINEERING_LESSONS=Object.freeze([
 lesson('levels','Ganancia y referencias','ganancia nivel dbfs dbu dbv headroom clipping','dBFS describe una señal digital. No determina dBu ni SPL sin una referencia y una calibración. Reducir el fader no repara clipping que ocurrió antes.','G = 10^(dB/20); dB = 20 log10(|G|)',['mit'],'Medir un seno conocido antes/después de ganancia; documentar punto de medida y margen.'),
 lesson('rms','Pico, RMS y crest factor','pico rms crest factor transitorio','El RMS mide energía media de muestras; el pico de muestra mide el máximo absoluto. Una ventana silenciosa no justifica subir ganancia.','RMS = sqrt(sum(x²)/N); crest dB = 20 log10(peak/RMS)',['mit'],'Comparar seno, impulso y silencio con soluciones analíticas; rechazar NaN y ventanas vacías.'),
 lesson('phase','Polaridad, fase y retardo','fase polaridad delay peine cancelacion','Invertir polaridad no equivale a compensar un retardo. Micrófonos correlacionados pueden generar filtrado de peine al sumarse.','phi = 360 f tau; primer nulo ideal f = 1/(2 tau)',['mit'],'Sumar dos señales conocidas, después invertir una; medir residuo y documentar causalidad.'),
 lesson('eq','Ecualización y diagnóstico','eq ecualizador filtro resonancia frecuencia q','El nombre de un instrumento no prueba una resonancia. Usar señal suficiente y medidas; una curva de filtro calculada no es una medición de sala.','f0 = Fs*w0/(2*pi); Q y ganancia dependen del tipo de filtro',['w3c','mit'],'Contrastar ganancia de filtro a frecuencias conocidas, estabilidad e identidad en bypass.'),
 lesson('dynamics','Compresión, gate y de-esser','compresor compresion dinamica threshold ataque release gate deesser','La curva estática no reproduce detector, rodilla ni envolvente. No aplicar de-esser por el nombre de la pista; evaluar señal y reducción real.','y = T + (x-T)/R para x>T en modelo ideal hard-knee',['jaes','allen'],'Medir escalones, seno, transitorios y sibilancia; comparar nivel y artefactos con bypass.'),
 lesson('monitor','Monitores personales','monitor monitores iem wedge aux prefader click p16 p24','Cada músico controla solo su mezcla asignada. Click es una fuente independiente, no sinónimo de batería. El teléfono controla envíos; no sustituye una salida de audio.','Cambio por paso = 0,5 dB; repetir solo después del ACK',['yamaha','allen'],'Verificar aislamiento entre dos mezclas, mantener/soltar, pérdida de foco y límites del ingeniero.'),
 lesson('feedback','Realimentación y evidencia','feedback acople realimentacion ringing','Un pico espectral único no demuestra feedback. Detener aumentos, comprobar rutas y obtener evidencia temporal; no hacer ring-out autónomo a alto nivel.','Condición de oscilación: ganancia de lazo y fase; medir antes de inferir',['mit','yamaha'],'Caso simulado de tono musical frente a crecimiento sostenido; exigir revisión antes de salidas críticas.'),
 lesson('timing','Tiempo real y diagnóstico','cpu xrun buffer ruido latencia callback mmcss','CPU media baja no garantiza todos los bloques a tiempo. Una alerta estimada no prueba por sí sola un dropout físico. Conservar mediciones por bloque y captura de salida.','Presupuesto ms = 1000*N/Fs; round trip incluye toda la cadena',['mit'],'Comparar render por bloque contra presupuesto; separar render offline, reproducción y loopback físico.'),
 lesson('network','Redes, reloj y protocolos','dante aes67 madi aes3 ptp red reloj clock','Tener red de control no implica audio de red. Antes de enrutar, confirmar implementación, perfil PTP, frecuencia, latencia y compatibilidad exactas.','Carga PCM nominal = canales*Fs*bits; no incluye overhead',['aes','dante'],'Simular pérdida de reloj y pérdida de control por separado; operación real exige dispositivos compatibles.'),
 lesson('loudness','Loudness y entregas','lufs lkra loudness broadcast mastering truepeak streaming','RMS y sample peak no son LUFS ni true peak. El destino define el requisito de entrega; no usar un objetivo universal para todos los formatos.','BS.1770 requiere ponderación y reglas de integración; EBU R128 referencia -23 LUFS',['itu','ebu'],'Validar con señales de conformidad y medidor de referencia antes de declarar cumplimiento.'),
 lesson('hearing','Exposición acústica','spl dbspl dba exposicion ruido audicion','No calcular exposición acústica a partir de dBFS. Se requiere cadena acústica calibrada y criterio declarado. NIOSH y OSHA no son intercambiables.','NIOSH: T horas = 8*2^((85-LA)/3), bajo condiciones del criterio',['niosh','osha'],'Comparar cálculos de dosis con dosímetro calibrado; supervisión humana y jurisdicción explícita.'),
 lesson('rf','Radiofrecuencia','rf wireless inalambrico frecuencia intermodulacion','Un fader no resuelve una coordinación RF. No cambiar transmisores sin inventario, banda/región, escaneo y autorización del responsable.','Evaluar intermodulación con herramienta e inventario compatibles',['shure'],'Preparar coordinación offline con escaneo autorizado; ninguna transmisión automática.'),
 lesson('pa','Diseño y alineamiento de PA','pa subwoofer subs alineacion cobertura distancia sala rt60','Una predicción no prueba cobertura ni seguridad. La velocidad del sonido depende del medio y temperatura; el modelo de campo libre no describe cualquier recinto.','tau = d/c; variación ideal de punto en campo libre = -20 log10(r2/r1)',['yamaha','mit'],'Comparar modelo con medición de transferencia calibrada; no controlar amplificadores a partir de teoría sola.'),
 lesson('safety','Permisos y alcance operativo','seguridad electricidad rigging amplificador limitador phantom calibracion','El asistente no debe interpretar conocimiento documental como autorización. Electricidad, rigging, RF, protección y salidas de alto nivel necesitan responsables competentes y permisos específicos.','Capacidad implementada + evidencia válida + autorización específica',['yamaha','niosh'],'Inyectar solicitudes ambiguas y capacidades falsas; preservar estado sin emitir comandos.'),
 lesson('research','Método científico y escucha','ab prueba ciega ciencia investigacion calidad tesis','Una preferencia artística no se demuestra con un pico menor. Separar test interno, material no visto, evaluación ciega externa y reproducibilidad.','Declarar hipótesis, baseline, métricas, incertidumbre y criterio antes del ensayo',['jaes','mit'],'Comparación A/B aleatorizada con niveles igualados, expertos independientes y protocolo congelado.')
]);
const normalise=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function retrieveEngineeringKnowledge(query,{limit=3}={}){
 if(typeof query!=='string'||query.length>4000)throw new TypeError('Consulta inválida');
 if(!Number.isInteger(limit)||limit<1||limit>10)throw new RangeError('Límite inválido');
 const words=[...new Set(normalise(query).match(/[a-z0-9]+/g)||[])].filter(w=>w.length>=3);
 return ENGINEERING_LESSONS.map(item=>({item,score:words.reduce((n,w)=>n+(normalise(item.tags).split(' ').includes(w)?3:normalise(item.title).includes(w)?1:0),0)}))
  .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.item.id.localeCompare(b.item.id)).slice(0,limit)
  .map(({item})=>({...item,citations:item.sources.map(id=>ENGINEERING_SOURCES.find(s=>s.id===id))}));
}
const LIGHTS = 'Benzai Luces/laboratorio-benzai-ainstein-operativo';
const ORBITAL = 'Orbital/jorge_soundhealing';
const lessons = [
  {
    id: 'rider-y-patch',
    source: LIGHTS + '/reports/show-understanding/rider-100-results.json',
    terms: /\b(rider|inventario|listado de canales|lista de entradas|plano de montaje)\b/,
    title: 'Rider y estado real del show',
    explanation: 'Extrae cantidad, fuente, posición y destino por separado. Compara el rider con el patch leído del motor y deja en revisión lo ambiguo. Una entrada cargada en el show no confirma un conector ni una señal física.',
  },
  {
    id: 'aprobacion-y-revision',
    source: LIGHTS + '/crates/bl-app/src/console_ainstein.rs',
    terms: /\b(aprobacion|confirmar cambios|revision obsoleta|caducidad|previsualizar)\b/,
    title: 'Previsualización y revisión del show',
    explanation: 'Describe la acción y su alcance antes de aprobarla. Vincula la aprobación a la sesión y revisión leídas. Si cambian, descarta la propuesta y vuelve a consultar. La comprobación final es el estado confirmado por el motor.',
  },
  {
    id: 'memoria-por-show',
    source: LIGHTS + '/tests_ainstein.py',
    terms: /\b(memoria|preferencia|preferencias|recuerda)\b/,
    title: 'Preferencias con alcance de show',
    explanation: 'Registra solo preferencias explícitas y con su contexto. Conserva su procedencia y permite corregirlas o quitarlas. Una preferencia guardada no concede permiso para cambiar salidas o aplicar acciones en otro show.',
  },
  {
    id: 'traduccion-mono',
    source: ORBITAL + '/docs/ainstein-orbital.md',
    terms: /\b(mono|correlacion|plegado|cancelacion)\b/,
    title: 'Compatibilidad mono',
    explanation: 'Compara el estéreo con (L+R)/2 en el mismo pasaje. Si la correlación es menor que −0,5 y la pérdida supera 6 dB, revisa si desaparece una fuente esencial. Son umbrales de diagnóstico de ORBITAL. Cualquier cambio de polaridad o anchura requiere escucha y revisión.',
  },
  {
    id: 'medicion-y-dinamica',
    source: ORBITAL + '/docs/ainstein-orbital.md',
    terms: /\b(rms|lufs|dbtp|pico de muestra|transitorios|reduccion de ganancia)\b/,
    title: 'Punto de medida y preservación de dinámica',
    explanation: 'Etiqueta el punto de medida y la duración de la ventana. Distingue pico de muestra, true peak, RMS y loudness integrado. Comprueba si la reducción se sostiene antes de recomendar compresión y preserva los pasajes suaves intencionales.',
  },
  {
    id: 'enmascaramiento-y-ab',
    source: ORBITAL + '/docs/ainstein-orbital.md',
    terms: /\b(enmascaramiento|enmascara|tapa la voz|prueba ab|comparacion ab|inteligibilidad)\b/,
    title: 'Escucha A/B de un conflicto de mezcla',
    explanation: 'Iguala niveles y compara el mismo pasaje completo, con la capa sospechosa atenuada y con la fuente principal sola. Cambia una variable por vez. Registra pasaje, ajuste y motivo. Un RMS por canal no identifica qué frecuencias se tapan.',
  },
  {
    id: 'plan-de-cues',
    source: ORBITAL + '/docs/IAH_PRODUCTOR_SOUND_HEALING.md',
    terms: /\b(cue|cues|transicion|fundido|arco|cierre|climax)\b/,
    title: 'Cues con intención y secuencia',
    explanation: 'Convierte el pedido en una secuencia con entrada, desarrollo y cierre. Indica quién tiene el foco, qué cambia, cuándo y durante cuánto tiempo. Conserva exclusiones explícitas y prepara una salida gradual cuando el arreglo la pide.',
  },
  {
    id: 'duracion-de-fuentes',
    source: ORBITAL + '/_src/iah_nucleo.md',
    terms: /\b(cama|cola|gong|gaviota|ambiente sostenido|marca espacial|sonido breve)\b/,
    title: 'Fuentes sostenidas y marcas breves',
    explanation: 'Elige una toma con duración suficiente o un bucle comprobado para una cama. Usa un golpe o una llamada breve como acento o marca espacial. Conserva la cola y comprueba la transición en el pasaje completo.',
  },
  {
    id: 'validar-plan-antes-de-ejecutar',
    source: ORBITAL + '/_src/test_iah_music_1000.browser.js',
    terms: /\b(validar plan|planificar|ensayo silencioso|capacidades|preparar un show)\b/,
    title: 'Validación del plan antes del ensayo',
    explanation: 'Comprueba duración, fuentes, destinos, límites y funciones disponibles antes de aceptar un plan. Un plan válido se puede ensayar en banco. La escucha y la ejecución con equipos reales requieren su propia evidencia.',
  },
];
export function escuelaAudio(consulta) {
  const texto = normalise(consulta);
  return [
    ...retrieveEngineeringKnowledge(consulta).map(f => f.title + ". " + f.principle),
    ...lessons.filter(l => l.terms.test(texto)).map(l => l.title + ". " + l.explanation),
  ];
}
