export const instructions=[
 {
  "id": "m01",
  "topic": "start",
  "name": "Identificar y guardar la sesión",
  "tags": "proyecto recuperar guardar",
  "steps": [
   "En General, pulsa el nombre junto a + VCA, escribe el título y sal del campo.",
   "Pulsa Ctrl+S para guardar la sesión en tu PC. Comprueba el aviso de guardado en la parte inferior.",
   "Para conservar una copia de tus grabaciones, exporta las pistas por separado y guárdalas en otra carpeta."
  ],
  "times": [
   0,
   6.27,
   15.36
  ]
 },
 {
  "id": "m02",
  "topic": "start",
  "name": "Transporte y posición",
  "tags": "play pausa detener inicio cursor",
  "steps": [
   "Pulsa en la parte baja de la regla para situar el cursor. Espacio reproduce o pausa. El cuadrado detiene.",
   "Intro o Inicio vuelve al comienzo del ciclo o al inicio de la sesión. Ctrl+← y Ctrl+→ mueven el cursor un compás. P retrocede uno."
  ],
  "times": [
   0,
   9.7
  ]
 },
 {
  "id": "m03",
  "topic": "start",
  "name": "Atajos de teclado",
  "tags": "teclas ayuda",
  "steps": [
   "Pulsa ? en la barra de edición para consultar la lista. Cierra el cuadro antes de tocar.",
   "Si estás escribiendo un nombre, sal del campo antes de usar un atajo. Esc quita la selección."
  ],
  "times": [
   0,
   9.15
  ]
 },
 {
  "id": "m04",
  "topic": "start",
  "name": "Deshacer y rehacer",
  "tags": "error recuperar ctrl z",
  "steps": [
   "Después de una edición pulsa ↶ o Ctrl+Z y comprueba el resultado.",
   "Pulsa ↷, Ctrl+Y o Ctrl+Mayús+Z para rehacer. Para comparar ajustes de mezcla utiliza también los interruptores de cada procesador."
  ],
  "times": [
   0,
   7.64
  ]
 },
 {
  "id": "m05",
  "topic": "importar",
  "name": "Abrir la sesión de demostración",
  "tags": "ejemplo cuatro pistas probar",
  "steps": [
   "En General abre Archivos. Guarda o exporta primero el trabajo que quieras conservar.",
   "Pulsa Cargar sesión de demostración. Comprueba que aparecen cuatro pistas y pulsa reproducir."
  ],
  "times": [
   0,
   7.85
  ]
 },
 {
  "id": "m06",
  "topic": "importar",
  "name": "Importar una base o varios audios",
  "tags": "wav mp3 flac aiff m4a ogg",
  "steps": [
   "Sitúa el cursor donde deben empezar. En General abre Archivos y pulsa elige archivos o arrastra los audios al recuadro.",
   "Cada archivo se agrega a una pista nueva. Si Estudio no reconoce el formato, importa una copia en WAV."
  ],
  "times": [
   0,
   12.5
  ]
 },
 {
  "id": "m07",
  "topic": "importar",
  "name": "Recuperar tomas guardadas de la pedalera",
  "tags": "DI seca procesada directo",
  "steps": [
   "En General abre Tomas. Identifica la grabación por nombre, fecha y duración.",
   "Pulsa la toma para añadir las pistas disponibles desde el inicio. Usa S para comprobar cada una y M para silenciar la que no usarás."
  ],
  "times": [
   0,
   7.85
  ]
 },
 {
  "id": "m08",
  "topic": "input",
  "name": "Crear pista y elegir interfaz",
  "tags": "tarjeta entrada audio guitarra micrófono dispositivo",
  "steps": [
   "Pulsa Grabar y + Pista o Ctrl+T. Haz clic en el fondo de la cabecera de la pista.",
   "En el inspector abre Entrada y elige Micrófono / interfaz como Fuente. Elige tu Dispositivo y concede permiso si se solicita.",
   "Para una guitarra conectada al primer conector elige Entrada 1 (mono). Usa Entrada 2 para el segundo y 1–2 estéreo para una fuente estéreo."
  ],
  "times": [
   0,
   8.75,
   20.78
  ]
 },
 {
  "id": "m09",
  "topic": "input",
  "name": "Escuchar la entrada y evitar el eco",
  "tags": "monitor I sin señal doble sonido",
  "steps": [
   "Usa audífonos. Activa I en la pista y toca. Comprueba el medidor y que M esté apagado.",
   "Si se oye dos veces, desactiva la monitorización directa de la interfaz o apaga I para conservar solo la directa.",
   "Si el medidor no reacciona, revisa permiso, dispositivo, canal y ganancia física. El fader de mezcla no corrige una entrada saturada."
  ],
  "times": [
   0,
   9.92,
   19.15
  ]
 },
 {
  "id": "m10",
  "topic": "input",
  "name": "Compensar la latencia al grabar",
  "tags": "desfase retraso milisegundos",
  "steps": [
   "En General pulsa Esc para ver Sesión en el inspector. Graba unos golpes con metrónomo y audífonos.",
   "Compara los ataques con la cuadrícula. Si la nueva toma queda tarde aumenta Latencia por el desfase medido. Si se adelanta reduce el valor.",
   "Graba otra prueba para verificar la alineación. Esta compensación afecta la ubicación de las tomas nuevas."
  ],
  "times": [
   0,
   11.04,
   23.7
  ]
 },
 {
  "id": "m11",
  "topic": "pedal",
  "name": "Grabar con guitarra, amplificador y efectos",
  "tags": "bajo pedalera procesado preset",
  "steps": [
   "Inicia el audio de la pedalera y abre Estudio desde ella. Mantén ambas ventanas abiertas.",
   "En Grabar selecciona una pista de audio y elige Fuente → Pedalera GuitAIr. Usa Elegir guitarra o bajo y Configurar amplificador para volver a sus controles.",
   "Regresa a Estudio, activa I para comprobar la señal si hace falta y arma con R. Si la pedalera se cerró vuelve a abrir Estudio desde ella."
  ],
  "times": [
   0,
   8.04,
   23.87
  ]
 },
 {
  "id": "m12",
  "topic": "tempo",
  "name": "Cambiar tempo y compás",
  "tags": "bpm métrica ritmo",
  "steps": [
   "Edita BPM en la barra superior y elige la métrica en el selector contiguo.",
   "Reproduce con CLIC y verifica que la regla coincide con los acentos. Comprueba el audio importado antes de editar sobre la cuadrícula."
  ],
  "times": [
   0,
   5.91
  ]
 },
 {
  "id": "m13",
  "topic": "tempo",
  "name": "Metrónomo y cuenta previa de grabación",
  "tags": "clic pre 1 claqueta",
  "steps": [
   "Pulsa CLIC o C para activar el metrónomo. Comprueba el pulso al reproducir.",
   "Activa PRE 1 para oír un compás antes de grabar. Apágalo si necesitas comenzar de inmediato."
  ],
  "times": [
   0,
   7.75
  ]
 },
 {
  "id": "m14",
  "topic": "record",
  "name": "Grabar una o varias pistas",
  "tags": "rec armar multipista detener",
  "steps": [
   "En Grabar asigna una entrada a cada pista. Enciende R solo en las pistas que quieras registrar.",
   "Pulsa el círculo rojo superior o la tecla R del teclado. Comprueba el avance del tiempo y el dibujo de la señal.",
   "Detén con el cuadrado, desarma las pistas y escucha la toma. La vista Grabar solo prepara el espacio de trabajo."
  ],
  "times": [
   0,
   9.12,
   18.23
  ]
 },
 {
  "id": "m15",
  "topic": "record",
  "name": "Nombrar y colorear pistas",
  "tags": "nombre color organizar",
  "steps": [
   "En la cabecera de la pista escribe un nombre descriptivo. Pulsa en el fondo de esa cabecera para seleccionarla.",
   "En el inspector pulsa la muestra de color junto al nombre y elige un color para identificar el canal."
  ],
  "times": [
   0,
   9.45
  ]
 },
 {
  "id": "m16",
  "topic": "loop",
  "name": "Repetir una región y grabar pasadas",
  "tags": "ciclo bucle loop",
  "steps": [
   "Arrastra con Mayús sobre la regla para definir la región. También puedes seleccionar un clip y pulsar L para repetir su duración.",
   "Con PUNCH apagado arma una pista y graba varias vueltas. Detén al terminar y abre los carriles T.",
   "Pulsa L con el ciclo activo para quitarlo."
  ],
  "times": [
   0,
   11.56,
   20.97
  ]
 },
 {
  "id": "m17",
  "topic": "loop",
  "name": "Reemplazar solo una frase con PUNCH",
  "tags": "corregir pinchazo entrada salida",
  "steps": [
   "Marca el inicio y final con Mayús y arrastre en la regla. Activa PUNCH y comprueba los límites.",
   "Arma la pista, inicia la grabación y toca la frase. Escucha ambas uniones después de detener.",
   "Apaga PUNCH y desactiva el ciclo si vas a volver a grabar de forma continua."
  ],
  "times": [
   0,
   8.78,
   16.94
  ]
 },
 {
  "id": "m18",
  "topic": "takes",
  "name": "Combinar pasadas con comping",
  "tags": "tomas elegir mejor fragmento",
  "steps": [
   "En Editar pulsa T junto al número de tomas. Aparece después de grabar pasadas.",
   "Pulsa una toma para usarla entera o arrastra sobre el fragmento elegido para llevarlo a la pista principal.",
   "Escucha las uniones. Usa Ctrl+Z para deshacer una elección y vuelve a pulsar T para ocultar los carriles."
  ],
  "times": [
   0,
   6.98,
   15.34
  ]
 },
 {
  "id": "m19",
  "topic": "edit",
  "name": "Editar a pantalla completa",
  "tags": "maximizar ocultar paneles",
  "steps": [
   "Pulsa Editar y luego Pantalla completa. Usa Archivos e Inspector para mostrar u ocultar los laterales.",
   "Para salir usa de nuevo Pantalla completa o Esc. General recupera la vista conjunta."
  ],
  "times": [
   0,
   10.55
  ]
 },
 {
  "id": "m20",
  "topic": "edit",
  "name": "Ampliar pista, onda y tiempo",
  "tags": "zoom altura agrandar ver todo",
  "steps": [
   "En Editar elige Grande, XL o XXL en Pista para dar más altura al carril. Onda amplía solo el dibujo.",
   "Pulsa + o − para cambiar el zoom temporal y Z para ver toda la sesión. Estas vistas conservan el nivel del audio."
  ],
  "times": [
   0,
   10.05
  ]
 },
 {
  "id": "m21",
  "topic": "edit",
  "name": "Mover y recortar un clip",
  "tags": "arrastrar cambiar pista bordes",
  "steps": [
   "Arrastra el centro del clip para moverlo en el tiempo o a otra pista de audio.",
   "Arrastra el borde lateral por debajo de la esquina superior para acortar. Extiéndelo de nuevo para recuperar audio disponible.",
   "Mantén Alt para evitar el ajuste a la cuadrícula durante el movimiento."
  ],
  "times": [
   0,
   5.82,
   15.36
  ]
 },
 {
  "id": "m22",
  "topic": "split",
  "name": "Dividir una toma",
  "tags": "cortar separar tijeras",
  "steps": [
   "Selecciona el clip y pulsa la regla en un punto interior, lejos de sus extremos.",
   "Usa Dividir, S, B o Ctrl+E. Mueve uno de los fragmentos para comprobar el corte."
  ],
  "times": [
   0,
   7.24
  ]
 },
 {
  "id": "m23",
  "topic": "split",
  "name": "Duplicar o borrar fragmentos",
  "tags": "copiar eliminar suprimir",
  "steps": [
   "Selecciona el clip y pulsa Duplicar o Ctrl+D. La copia se coloca después del original siguiendo la cuadrícula.",
   "Selecciona el fragmento que quieres retirar y pulsa Borrar, Supr o Retroceso. Revisa y deshaz con Ctrl+Z si es necesario."
  ],
  "times": [
   0,
   11.24
  ]
 },
 {
  "id": "m24",
  "topic": "fade",
  "name": "Fundidos de entrada y salida",
  "tags": "fade in fade out clic",
  "steps": [
   "Selecciona el clip. Pulsa F para el inicio o Mayús+F para el final. Repite para quitar el fundido.",
   "Arrastra el punto de la esquina superior o usa Fade in y Fade out en el inspector del clip para ajustar segundos."
  ],
  "times": [
   0,
   11.77
  ]
 },
 {
  "id": "m25",
  "topic": "fade",
  "name": "Ajustar el fundido cruzado",
  "tags": "crossfade empalme",
  "steps": [
   "En General pulsa Esc y busca Edición en el inspector de Sesión.",
   "Ajusta Fundido cruzado en milisegundos antes de combinar tomas. Escucha las uniones para detectar cortes o ataques perdidos."
  ],
  "times": [
   0,
   7.02
  ]
 },
 {
  "id": "m26",
  "topic": "fade",
  "name": "Normalizar clip o editar su ganancia",
  "tags": "pico ganancia volumen clip",
  "steps": [
   "Selecciona el clip y pulsa Normalizar o N para ajustar por pico.",
   "Para un cambio manual abre Inspector y mueve Ganancia. Compara el resultado con los demás clips sin tocar el fader del canal."
  ],
  "times": [
   0,
   7.83
  ]
 },
 {
  "id": "m27",
  "topic": "fade",
  "name": "Cortar silencios",
  "tags": "limpieza pausas ruido",
  "steps": [
   "Selecciona un clip y pulsa Silencios. Se separan tramos con señal usando un umbral de −48 dBFS y pausas de al menos 250 ms.",
   "Escucha finales de notas y respiraciones. Si desapareció algo útil pulsa Ctrl+Z y corta a mano."
  ],
  "times": [
   0,
   15.83
  ]
 },
 {
  "id": "m28",
  "topic": "grid",
  "name": "Ajustar la cuadrícula",
  "tags": "grid snap precisión",
  "steps": [
   "Pulsa Grid o G y elige un compás, 1/4, 1/8 o 1/16 en el selector.",
   "Mueve un clip para probar el ajuste. Mantén Alt al arrastrar para ubicarlo entre divisiones."
  ],
  "times": [
   0,
   10.87
  ]
 },
 {
  "id": "m29",
  "topic": "grid",
  "name": "Crear y nombrar marcadores",
  "tags": "marcas regiones saltar",
  "steps": [
   "Ubica el cursor y pulsa M. Repite al inicio de cada sección.",
   "En General abre Marcadores. Haz doble clic en una marca para nombrarla y un clic para ir a ella.",
   "Para generar archivos por sección elige Regiones entre marcadores al exportar."
  ],
  "times": [
   0,
   7.22,
   15.65
  ]
 },
 {
  "id": "m30",
  "topic": "mix",
  "name": "Mezclar a mano sin AInstein",
  "tags": "fader volumen balance niveles",
  "steps": [
   "Pulsa Mezclar y reproduce la sección más intensa. Baja las pistas que tapan a las demás y revisa la salida máster.",
   "Arrastra cada fader en vertical. Mayús afina el ajuste. Doble clic vuelve a 0 dB. Con el fader enfocado usa ↑ o ↓ y añade Mayús para décimas.",
   "Desplázate horizontalmente para ver más canales. Pulsa X para volver a General y otra vez para plegar la consola."
  ],
  "times": [
   0,
   10.27,
   27.14
  ]
 },
 {
  "id": "m31",
  "topic": "mix",
  "name": "Silenciar, escuchar en solo y ubicar una pista",
  "tags": "mute solo M S panorama paneo",
  "steps": [
   "Pulsa S para aislar una pista y vuelve a pulsar para recuperar el conjunto. M silencia el canal.",
   "Arrastra verticalmente la perilla de panorama para desplazar la pista hacia izquierda o derecha. Doble clic vuelve al centro.",
   "Si cambia otra pista, revisa Grupo en el inspector y los botones M y S de los canales enlazados."
  ],
  "times": [
   0,
   8.83,
   19.85
  ]
 },
 {
  "id": "m32",
  "topic": "send",
  "name": "Enviar a reverberación, delay o un bus",
  "tags": "pre post envíos efectos paralelos",
  "steps": [
   "En General selecciona una pista y baja hasta Envíos en el inspector. Aumenta el envío del efecto o bus que necesites.",
   "Usa POST para que siga al fader de la pista o PRE para mandar señal antes del fader.",
   "En Mezclar ajusta el canal de retorno. Para quitar el efecto de una sola pista baja su envío."
  ],
  "times": [
   0,
   11.69,
   20.19
  ]
 },
 {
  "id": "m33",
  "topic": "send",
  "name": "Elegir ambiente y duración de reverb",
  "tags": "hall room plate sala tamaño amortiguación",
  "steps": [
   "Sube el envío de reverb. En Mezclar busca el retorno REVERB y elige Hall, Plate o Room. Ajusta el tiempo de caída en segundos.",
   "En General pulsa Esc. En Retornos Benzai regula Tamaño y Amortiguación. Comprueba la cola al terminar una frase."
  ],
  "times": [
   0,
   13.3
  ]
 },
 {
  "id": "m34",
  "topic": "send",
  "name": "Sincronizar ecos con el tempo",
  "tags": "delay feedback ping pong",
  "steps": [
   "Sube el envío de delay. En el retorno DELAY selecciona la figura rítmica y regula FB para cambiar las repeticiones.",
   "En General pulsa Esc y busca Retornos Benzai. Activa Delay ping-pong para alternar lados y ajusta Tono delay para oscurecer o aclarar el eco."
  ],
  "times": [
   0,
   12.09
  ]
 },
 {
  "id": "m35",
  "topic": "eq",
  "name": "Ecualizar con puntos",
  "tags": "EQ gráfico graves medios agudos frecuencia Q",
  "steps": [
   "En Mezclar pulsa EQ si está apagado. Si ya está activo, abre el inspector de la pista para evitar apagarlo.",
   "Pulsa Ampliar EQ. Mueve un punto a los lados para cambiar la frecuencia y arriba o abajo para cambiar ganancia.",
   "En las bandas medias ajusta Q para estrechar o ensanchar la zona afectada. Compara activo y apagado. Pulsa Listo para regresar."
  ],
  "times": [
   0,
   10.42,
   20.14
  ]
 },
 {
  "id": "m36",
  "topic": "eq",
  "name": "Filtrar graves o agudos extremos",
  "tags": "paso alto paso bajo pendiente ruido",
  "steps": [
   "En el ecualizador activo marca Paso alto y sube Frec. PA hasta reducir el retumbe sin adelgazar el instrumento.",
   "Elige Pendiente para cambiar la intensidad del corte. Activa Paso bajo y ajusta Frec. PB si necesitas atenuar el extremo agudo.",
   "Desmarca cada filtro para comprobar su aporte por separado."
  ],
  "times": [
   0,
   11.53,
   25.5
  ]
 },
 {
  "id": "m37",
  "topic": "comp",
  "name": "Controlar la dinámica de una pista",
  "tags": "DYN compresión reducción umbral ratio",
  "steps": [
   "Activa DYN si está apagado. Reproduce el fragmento más fuerte y baja Umbral hasta ver reducción de ganancia.",
   "Relación controla cuánto se comprime. Ataque cambia el paso del inicio de las notas y Liberación determina cuánto tarda en recuperarse.",
   "Ajusta Rodilla para suavizar la transición y Ganancia para comparar a un volumen parecido con el compresor apagado."
  ],
  "times": [
   0,
   9.28,
   20.46
  ]
 },
 {
  "id": "m38",
  "topic": "comp",
  "name": "Usar otra pista como detector",
  "tags": "sidechain llave RMS PA lateral",
  "steps": [
   "En el compresor de la pista que debe bajar, elige en Sidechain la pista que va a disparar la reducción. Reproduce ambas.",
   "Baja el umbral y observa si la reducción coincide con la llave. PA lateral reduce la influencia de los graves en el detector.",
   "Prueba Detector RMS para responder al nivel medio y Liberación auto para adaptar la recuperación. Vuelve a Interna para usar la propia pista."
  ],
  "times": [
   0,
   10.73,
   21.22
  ]
 },
 {
  "id": "m39",
  "topic": "fx",
  "name": "Añadir, ordenar y retirar plugins",
  "tags": "insertos cadena bypass efectos",
  "steps": [
   "Pulsa FX en Mezclar y luego + Añadir plugin en el inspector. Elige categoría y procesador.",
   "Ajusta sus controles y alterna encendido y apagado para comparar. Usa las flechas para cambiar el orden de procesamiento.",
   "Pulsa × para retirar un plugin. Para procesar la mezcla completa usa la sección Plugins del máster."
  ],
  "times": [
   0,
   6.98,
   19.07
  ]
 },
 {
  "id": "m40",
  "topic": "fx",
  "name": "Reamplificar una guitarra grabada",
  "tags": "DI amplificador pedalera completa",
  "steps": [
   "En la pista directa sin efectos abre FX → Añadir plugin → GuitAIr.",
   "Elige Amplificador para aplicar un ampli o Pedalera completa para procesar con la cadena. Comprueba el sonido comparando con el plugin apagado.",
   "Silencia la pista procesada original si reproduce la misma interpretación."
  ],
  "times": [
   0,
   7.62,
   21.89
  ]
 },
 {
  "id": "m41",
  "topic": "fx",
  "name": "Overdrive, distorsión, fuzz y cinta",
  "tags": "drive saturación calidez",
  "steps": [
   "En FX → Añadir plugin abre Saturación. Elige Overdrive / Distorsión y cambia Tipo para comparar las tres variantes.",
   "Aumenta Drive poco a poco. Para un efecto de cinta elige Saturación de cinta y regula Entrada y Calidez. Revisa el nivel de salida."
  ],
  "times": [
   0,
   13.17
  ]
 },
 {
  "id": "m42",
  "topic": "fx",
  "name": "Chorus, flanger, phaser y trémolo",
  "tags": "modulación movimiento profundidad velocidad",
  "steps": [
   "En FX → Añadir plugin abre Modulación. Usa Chorus para doblar, Flanger para un barrido, Phaser para cambios de fase o Trémolo para pulsos de volumen.",
   "Ajusta Velocidad y Profundidad. En Flanger prueba Realimentación y en Phaser compara Etapas. Escucha el resultado con toda la mezcla."
  ],
  "times": [
   0,
   16.6
  ]
 },
 {
  "id": "m43",
  "topic": "fx",
  "name": "Eco, reverb y ensanchador estéreo por pista",
  "tags": "espacio retardo amplitud",
  "steps": [
   "En FX → Añadir plugin elige Espacio. Ajusta Tiempo y Repeticiones en Eco o Tamaño, Amortiguación y Pre-delay en Reverb.",
   "Para abrir la imagen estéreo elige Ensanchador. Ajusta Ancho y Retardo y revisa con MONO para detectar pérdida de cuerpo."
  ],
  "times": [
   0,
   14.88
  ]
 },
 {
  "id": "m44",
  "topic": "fx",
  "name": "Filtro y EQ de seis bandas",
  "tags": "notch paso banda ecualización",
  "steps": [
   "En FX → Añadir plugin elige Filtro. Selecciona el tipo y mueve Frecuencia. Usa Notch para atenuar una zona estrecha.",
   "Si quieres ajustar varias zonas, añade EQ paramétrico 6 bandas y sube o baja las bandas indicadas en Hz."
  ],
  "times": [
   0,
   13.5
  ]
 },
 {
  "id": "m45",
  "topic": "fx",
  "name": "Compresor de bus, limitador y polaridad",
  "tags": "dinámica ganancia invertir fase",
  "steps": [
   "En el bus abre FX → Añadir plugin → Dinámica. Prueba Compresor de bus y ajusta Umbral y Relación mientras suenan las pistas.",
   "Usa Limitador para controlar picos y ajusta su Liberación. En Utilidad abre Ganancia / Polaridad si necesitas compensar nivel o invertir polaridad.",
   "Compara la suma con las demás pistas en mono antes de conservar la inversión."
  ],
  "times": [
   0,
   12.32,
   30.11
  ]
 },
 {
  "id": "m46",
  "topic": "fx",
  "name": "Plugins externos WAM",
  "tags": "biblioteca comunitaria web audio modules",
  "steps": [
   "En Añadir plugin baja hasta Plugins externos. Elige Biblioteca comunitaria o pega la URL del index.js de un módulo WAM 2.0 de confianza y pulsa Cargar.",
   "Abre la interfaz del plugin si está disponible. Si no carga, comprueba la dirección y que el módulo sea compatible con WAM 2.0."
  ],
  "times": [
   0,
   17.83
  ]
 },
 {
  "id": "m47",
  "topic": "fx",
  "name": "Aplicar VST3 a un clip",
  "tags": "plugin local render sin conexión",
  "steps": [
   "Selecciona un clip y busca VST3 en su inspector. Elige un plugin instalado y pulsa Abrir interfaz del plugin.",
   "Ajusta sus parámetros y pulsa Aplicar al clip. Espera a que termine el procesamiento y escucha el clip. Ctrl+Z revierte la aplicación."
  ],
  "times": [
   0,
   11.33
  ]
 },
 {
  "id": "m48",
  "topic": "bus",
  "name": "Agrupar audio en un bus",
  "tags": "ruteo salida subgrupo master",
  "steps": [
   "Pulsa + Bus o Ctrl+Mayús+T. Ponle un nombre, por ejemplo Guitarras.",
   "En cada pista selecciona ese bus como Salida en el inspector o en el canal de Mezclar. Comprueba que el bus sale al Master.",
   "Mueve su fader para controlar el conjunto. Si quieres mantener la ruta directa usa un envío en vez de cambiar Salida."
  ],
  "times": [
   0,
   6.56,
   18.06
  ]
 },
 {
  "id": "m49",
  "topic": "bus",
  "name": "Control conjunto con VCA o grupo",
  "tags": "enlazar pistas volumen mute solo",
  "steps": [
   "Pulsa + VCA. Selecciona cada pista y asígnala al mismo VCA en Ruteo. Mueve su fader para controlar el nivel conjunto conservando las salidas.",
   "Para enlazar fader, silencio y solo elige el mismo Grupo en varias pistas. Elige Sin grupo o VCA Ninguno para desvincularlas."
  ],
  "times": [
   0,
   14.38
  ]
 },
 {
  "id": "m50",
  "topic": "auto",
  "name": "Dibujar puntos y curvas",
  "tags": "automatización volumen panorama",
  "steps": [
   "Selecciona la pista y pulsa A. Elige el parámetro y Read para reproducir los puntos.",
   "Pulsa el carril para crear puntos y arrástralos. Mayús mantiene el instante mientras cambias el valor. Alt y arrastre entre puntos curva el tramo.",
   "Haz doble clic en un punto para borrarlo. Reproduce desde antes del cambio."
  ],
  "times": [
   0,
   7.32,
   20.17
  ]
 },
 {
  "id": "m51",
  "topic": "auto",
  "name": "Escribir movimientos de fader",
  "tags": "Touch Latch Read Off",
  "steps": [
   "Elige Touch en el modo de automatización, reproduce y mueve el fader. Al soltar dejas de escribir.",
   "Con Latch el valor se sigue escribiendo hasta detener. Vuelve a Read para escuchar lo escrito o usa Off para ignorarlo."
  ],
  "times": [
   0,
   8.74
  ]
 },
 {
  "id": "m52",
  "topic": "auto",
  "name": "Gestionar carriles de automatización",
  "tags": "ocultar borrar parámetros",
  "steps": [
   "Pulsa A y luego + dentro del carril para mostrar otro parámetro. Selecciona el parámetro en el menú.",
   "Pulsa − para ocultar un carril. Usa ⌫ solo si quieres borrar la automatización de ese parámetro."
  ],
  "times": [
   0,
   9.73
  ]
 },
 {
  "id": "m53",
  "topic": "practice",
  "name": "Verificar una toma contra partitura",
  "tags": "DI MIDI Guitar Pro MusicXML",
  "steps": [
   "Abre Práctica y elige una grabación con señal directa. Carga la partitura correspondiente y pulsa Verificar toma.",
   "Abre el informe y usa ▶ para escuchar cada aviso. Revisa por oído las dudas antes de corregir.",
   "Elige el fragmento que quieres repasar. Para repetirlo en la pista, marca la región en la regla con Mayús y arrastra."
  ],
  "times": [
   0,
   11.42,
   21.9
  ]
 },
 {
  "id": "m54",
  "topic": "practice",
  "name": "Ensayar un fragmento y recuperar la sesión",
  "tags": "practicar lento errores dudas",
  "steps": [
   "En el informe de práctica busca el fragmento recomendado y pulsa Practicar. Comprueba el porcentaje de tempo indicado.",
   "Al terminar pulsa Terminar práctica y restaurar la sesión para regresar al proyecto."
  ],
  "times": [
   0,
   9.84
  ]
 },
 {
  "id": "m55",
  "topic": "ai",
  "name": "Probar una mezcla asistida",
  "tags": "ingeniero análisis aprobar descartar",
  "steps": [
   "Desde Ayuda abre el ingeniero de mezcla. En Mezcla pulsa Analizar la sesión y revisa la función asignada a cada pista.",
   "Elige una propuesta y pulsa Probar. Alterna Escuchar ANTES y Volver a DESPUÉS. Pulsa Aprobar o Descartar."
  ],
  "times": [
   0,
   12.62
  ]
 },
 {
  "id": "m56",
  "topic": "ai",
  "name": "Revisar una limpieza de ruido",
  "tags": "original limpia ruido retirado",
  "steps": [
   "En el asistente de mezcla analiza la sesión. Si aparece una propuesta de limpieza escucha Original y Limpia.",
   "Usa Ruido retirado para revisar si también se están quitando notas. Si reconoces partes de la interpretación descarta el cambio."
  ],
  "times": [
   0,
   9.4
  ]
 },
 {
  "id": "m57",
  "topic": "master",
  "name": "Leer el máster y el analizador",
  "tags": "LUFS dBTP fase LRA espectro",
  "steps": [
   "Pulsa Masterizar y reproduce la mezcla. Observa el espectro y los medidores mientras pasan partes suaves y fuertes.",
   "Integrado resume la sonoridad medida. True Peak indica picos reales. LRA muestra el rango de sonoridad. Espera a tener suficiente reproducción para interpretar los valores.",
   "Si la fase permanece negativa comprueba la compatibilidad en mono y revisa las pistas estéreo."
  ],
  "times": [
   0,
   10.69,
   27.41
  ]
 },
 {
  "id": "m58",
  "topic": "master",
  "name": "Escuchar en MONO y DIM",
  "tags": "atenuar escucha nivel fase",
  "steps": [
   "En Masterizar activa MONO y escucha si desaparecen instrumentos. Desactívalo para volver al estéreo.",
   "DIM atenúa la escucha 20 dB. Vuelve a pulsarlo antes de decidir si la mezcla está baja."
  ],
  "times": [
   0,
   8.84
  ]
 },
 {
  "id": "m59",
  "topic": "master",
  "name": "Procesar la salida y usar el limitador final",
  "tags": "TP LIM techo dBTP plugins",
  "steps": [
   "En Masterizar ajusta EQ y compresor en el inspector. Añade plugins al máster solo si necesitas procesar todas las pistas juntas.",
   "Elige Techo del limitador y revisa que TP LIM esté activo. Observa la reducción GR en los pasajes fuertes.",
   "Si pierde ataque, reduce el nivel que llega al limitador. Comprueba también el techo de la ventana Exportar."
  ],
  "times": [
   0,
   12.37,
   24.69
  ]
 },
 {
  "id": "m60",
  "topic": "reference",
  "name": "Comparar con una canción de referencia",
  "tags": "A B Q igualar sonoridad REF",
  "steps": [
   "En Masterizar pulsa Elegir referencia y carga una canción. Reproduce tu mezcla para obtener una lectura y pulsa Volver a igualar.",
   "Alterna MEZCLA y REF con Q. Compara graves, claridad y dinámica. Vuelve a MEZCLA y usa Quitar referencia cuando termines."
  ],
  "times": [
   0,
   13.19
  ]
 },
 {
  "id": "m61",
  "topic": "aimaster",
  "name": "Preparar y verificar un máster asistido",
  "tags": "AInstein destino dinámica render",
  "steps": [
   "Abre el ingeniero y entra en Máster. Selecciona el destino y la dinámica. Pulsa Medir la mezcla y proponer el máster.",
   "Pulsa Probar y espera a que termine la verificación del render. Prepara la escucha A/B igualada.",
   "Compara ANTES, DESPUÉS y la referencia si la cargaste. Usa MONO para revisar compatibilidad. Revisa los resultados antes de aprobar o descartar."
  ],
  "times": [
   0,
   10.91,
   19.97
  ]
 },
 {
  "id": "m62",
  "topic": "aimaster",
  "name": "Consultar el diagnóstico",
  "tags": "estado sesión problemas medición",
  "steps": [
   "Reproduce el pasaje que quieres comprobar y abre Diagnóstico en el ingeniero.",
   "Pulsa Leer de nuevo con la música sonando. Revisa las observaciones y repite después de cada ajuste."
  ],
  "times": [
   0,
   6.47
  ]
 },
 {
  "id": "m63",
  "topic": "export",
  "name": "Exportar mezcla, pistas separadas o ambas",
  "tags": "stems estéreo archivos",
  "steps": [
   "Pulsa Exportar y elige Mezcla estéreo, Pistas por separado o Mezcla y pistas.",
   "En Rango selecciona toda la sesión, solo el ciclo o regiones entre marcadores. Prepara esos límites antes de abrir Exportar.",
   "Elige el formato y pulsa Exportar en la ventana. Al terminar, abre los archivos guardados en tu PC para comprobar el resultado."
  ],
  "times": [
   0,
   8.51,
   20.62
  ]
 },
 {
  "id": "m64",
  "topic": "export",
  "name": "Elegir formato, sonoridad y techo de entrega",
  "tags": "WAV MP3 LUFS dBTP normalización",
  "steps": [
   "En Exportar elige el formato que pide el destino. Para conservar audio sin pérdida puedes usar WAV de 24 bits.",
   "En Sonoridad final selecciona un objetivo o Sin normalizar. Comprueba el techo de pico verdadero y las opciones de metadatos disponibles.",
   "Exporta y escucha el archivo final, incluidos el comienzo y las colas del último efecto."
  ],
  "times": [
   0,
   10.33,
   22.57
  ]
 }
];
