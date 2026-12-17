# GuitAIr · Consola para guitarra y bajo

GuitAIr es una aplicación de escritorio para preparar el sonido del instrumento, grabar en Estudio y programar cambios de sonido para un show. Este repositorio reúne las tres ediciones de prueba que puedes abrir en el navegador.

**Probar una edición**　[Eléctrica](https://jportugueiz.github.io/guitair-web/electrica.html) · [Acústica](https://jportugueiz.github.io/guitair-web/acustica.html) · [Bajo](https://jportugueiz.github.io/guitair-web/bajo.html)

Para escuchar la prueba pública, usa una versión reciente de Chrome, Edge o Safari. Si conectas un instrumento, selecciona la entrada de audio y concede permiso para usarla. La latencia de esta prueba depende del navegador y del dispositivo.

## Validación del motor en Windows y macOS

El 16 de diciembre de 2026, GitHub Actions compiló el motor desde la rama principal y ejecutó las pruebas automáticas con estos resultados.

| Plataforma | Componentes verificados | Resultado |
| --- | --- | --- |
| Windows | Compilación del ejecutable nativo. Pruebas de procesamiento de audio (DSP), grabación de sesión y complemento VST3. | **3 de 3 aprobadas** |
| macOS | Compilación del núcleo de audio. Pruebas de procesamiento de audio (DSP) y grabación de sesión. | **2 de 2 aprobadas** |

**Prueba de uso en Mac.** El equipo de GuitAIr probó la aplicación de escritorio en un Mac y confirmó que funcionó.

**Verificaciones pendientes.** Quedan por comprobar los instaladores de Windows y macOS, completar los recorridos de navegación y probar la consola con guitarra e interfaz de audio físicas.

El informe de la ejecución en `main` (commit `a12aac8`) está disponible para quienes tengan acceso al repositorio privado del motor. [Ver ejecución n.º 5 en GitHub Actions](https://github.com/jportugueiz/guitair/actions/runs/49936399936)

## Qué puede hacer un músico en escritorio

| Espacio | Recorrido |
| --- | --- |
| Pedalera | Escoger un amplificador, armar una cadena de efectos y guardar el sonido para volver a tocarlo. |
| Estudio | Grabar una toma, revisar las pistas y mezclarlas. |
| Preparar Show | Ordenar canciones, dividirlas en secciones y asignar un sonido a cada cambio. Se puede empezar sin partitura y usar una secuencia como referencia. |

La revisión más reciente de **Preparar Show** añade acceso directo sin archivo, mandos Black Edition y transiciones de sonido al cambiar de escena. Está publicada en una rama de revisión. [Ver el cambio y sus archivos](https://github.com/jportugueiz/guitair-web/commit/92abc2a60b501022f570ec441c1cb82c0011ce2f)

## Mediciones del banco de escritorio

| Prueba de banco | Resultado observado |
| --- | --- |
| Procesamiento de audio | 320 comprobaciones DSP completadas con cero fallos. |
| Cambios de escena a 48 kHz | 27 cambios con entrada silenciosa produjeron salida cero. Otros 27 con señal continua alcanzaron un pico de −8,3 dBFS. |
| Aplicaciones instaladas en Windows | Eléctrica, Acústica y Bajo arrancaron con el motor nativo, abrieron Preparar Show y detectaron la pérdida del reloj de sincronización en la prueba de red local. |

## Mapa del repositorio

- [Ediciones](ediciones/) contiene los recursos específicos de Eléctrica, Acústica y Bajo.
- [Teléfono](telefono/) contiene el probador móvil. [Recursos](assets/) reúne imágenes y otros archivos compartidos.
- La raíz contiene la distribución que sirve GitHub Pages, con sus páginas de entrada, módulos JavaScript, estilos y el motor C++ compilado a WebAssembly.
- El código fuente del motor y de la aplicación de escritorio se mantiene en el [repositorio de escritorio](https://github.com/jportugueiz/guitair), con acceso por invitación. La distribución pública se genera con `scripts/build_web_editions.py`.
