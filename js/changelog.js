const CHANGELOG_DATA = [
    {
        version: "1.7.0",
        date: "Actual",
        changes: [
            "<b><span style='color: #ff3366;'>[NUEVO] Revisión de todo lo que importas:</span></b> Cada archivo se lee completo y se revisa por dentro antes de usarlo, no solo su extensión: PNG, JPG, WEBP, GIF, XML, JSON, OGG, MP3, WAV, ASTC y cada archivo dentro de un ZIP. Si uno está cortado, dañado, vacío o es de otro tipo, te dice cuál es y por qué; los demás se importan igual.",
            "<b><span style='color: #00e5ff;'>[NUEVO] Ventana de carga con datos reales:</span></b> Porcentaje, cantidad cargada, tiempo transcurrido y tiempo restante medidos del trabajo hecho (bytes, bloques, frames o archivos), al importar, procesar y descargar. Cuando el navegador no permite medir un paso, se muestra solo el tiempo, sin inventar un porcentaje.",
            "<b><span style='color: #ff9f1a;'>[NUEVO] Aviso si el PNG y el XML no coinciden:</span></b> Al subir los dos, avisa si hay frames que quedan fuera de la imagen.",
            "<b><span style='color: #00ff88;'>[MEJORA] Descargas comprobadas:</span></b> El archivo final se vuelve a leer y se comprueba antes de guardarse, y al terminar ves su peso y cuánto tardó.",
            "<b><span style='color: #b57cff;'>[MEJORA] PNG a ASTC más rápido y sin esperas:</span></b> Se quitaron unos 4 segundos de pausas con porcentajes simulados. El avance ahora cuenta los bloques comprimidos y el resultado es idéntico.",
            "<b><span style='color: #ff7eb3;'>[MEJORA] Compresor PNG sin congelar la pantalla:</span></b> La compresión trabaja en segundo plano.",
            "<b><span style='color: #00ff88;'>[CORRECCIÓN] Detalles:</span></b> Las imágenes sueltas del Creador de GIF ya no se quedan sin responder si una está dañada; el Conversor Atlas explica qué archivos no usó; los archivos XML y JSON guardados en UTF-16 se convierten solos; los errores al crear un ZIP ya no dejan la ventana de carga abierta; y cambiar de sección es inmediato."
        ]
    },
    {
        version: "1.6.0",
        date: "Anterior",
        changes: [
            "<b><span style='color: #ff3366;'>[NUEVO] Animate Atlas - Crear mi personaje:</span></b> Haz tu propio personaje: sube imágenes sueltas, partes del personaje o un .zip, acomódalas en cada frame (arrastrar, cruceta con paso de 1 a 10 px, escala, giro, opacidad, voltear, capas), crea sus animaciones (idle, singLEFT...) con papel cebolla y reproducción, y genera el PNG + XML + JSON para characters/. Las capas exportadas con el mismo lienzo se acomodan solas, idle0000.png, idle0001.png... se vuelven animaciones, y el proyecto se guarda en .zip y en el historial.",
            "<b><span style='color: #ff3366;'>[NUEVO] Animate Atlas - Afinador y Resolución:</span></b> Pestaña Afinador (como la del Optimizador): mueve el offset del JSON, un frame o toda la animación con paso de 1 a 10 px, animación fantasma para alinear, duplicar, borrar y reordenar frames. Opciones de resolución al exportar: Fácil (Original / Grande / Medio / Pequeño), Porcentaje (50% = la mitad), Tamaño de hoja (4096, 2048...) y Peso, con recomendado según tu atlas y la medida y peso calculados antes de exportar.",
            "<b><span style='color: #00b8d4;'>[NUEVO] Compresor ASTC - Optimizar sin cambiar bloques:</span></b> Misma resolución, mismo bloque y el mismo XML. Un .astc mide siempre 16 bytes por bloque, así que lo que baja es su peso dentro del ZIP/APK: los bloques casi iguales se vuelven idénticos y los transparentes se limpian (NOTE_assets: 419 KB → 224 KB en ZIP sin diferencia visible). Nivel 0-100 con recomendado, calidad medida y vista para comparar con el original.",
            "<b><span style='color: #00ff88;'>[MEJORA] Escáner de Cero:</span></b> Detección automática más precisa (separación de 1 a 10 px, une pedacitos sueltos y no mezcla frames pegados), nombres por fila de izquierda a derecha y nueva opción para importar imágenes sueltas o un .zip, que se acomodan en una hoja con el nombre de cada archivo.",
            "<b><span style='color: #00e5ff;'>[CORRECCIÓN] Botones que no respondían:</span></b> El botón invisible del menú de temas tapaba parte de la pantalla y había que tocar dos veces o deslizar; ahora los botones del Inicio y de las herramientas responden al primer toque. También se corrigió el texto que se salía de los recuadros del Estudio ASTC.",
            "<b><span style='color: #ff7eb3;'>[NUEVO] Conversor Animate Atlas renovado:</span></b> Sube todo junto (.zip, Animation.json, spritemaps y JSON del personaje). Pestañas Animaciones (vista previa, frames, papel cebolla), Editor estilo Estudio ASTC (mueve la animación o cada parte del personaje, ocúltalas o súbelas de capa, con arrastre, flechas, zoom con dos dedos) y Exportar (Sparrow PNG + XML con JSON de Psych / V-Slice, o Atlas original reescalado; sin frames repetidos y con la compresión PNG del Optimizador).",
            "<b><span style='color: #00ff88;'>[CORRECCIÓN] Historial en todas las herramientas:</span></b> 'Continuar sesión' ahora guarda y restaura archivos, ajustes y ediciones en todas las herramientas, incluidas las 4 del Estudio ASTC.",
            "<b><span style='color: #ff9f1a;'>[CORRECCIÓN] Compresor OGG - BPM:</span></b> Nuevo detector de BPM que muestra el BPM correcto de cada canción.",
            "<b><span style='color: #00e5ff;'>[MEJORA] Vistas previas cuadradas y gestos:</span></b> Los recuadros de imagen ahora son cuadrados, el desplazamiento en celulares es más fluido y se añadió zoom con dos dedos y con la rueda en el Escáner, el recorte del GIF y ASTC → PNG.",
            "<b><span style='color: #b57cff;'>[MEJORA] Iconos propios y Estudio ASTC:</span></b> Iconos guardados en el proyecto (sin internet). Compresor ASTC: los 4 preajustes funcionan y el cálculo avisa si el resultado pesaría más. ASTC → PNG: visor cuadrado con zoom al punto, 'Ajustar' y arrastre.",
            "<b><span style='color: #00ff88;'>[NUEVO] Funciona sin internet:</span></b> Después de la primera visita la web abre sin conexión y sin quedarse en versiones viejas.",
            "<b><span style='color: #ff5e5e;'>[ELIMINADO] Psych Character Builder (BETA):</span></b> Se quitó la herramienta.",
            "<b><span style='color: #00ff88;'>[NUEVO] Estudio de Texturas ASTC (Móviles / Android):</span></b> Suite completa con 4 herramientas especializadas para texturas .ASTC de Friday Night Funkin' en móviles.",
            "<b><span style='color: #00e5ff;'>1. Optimizador ASTC + XML:</span></b> Carga texturas .astc con su archivo .xml (Sparrow) para reproducir animaciones, deduplicar frames, ajustar resolución/escala y sincronizar automáticamente offsets de posición y cámara en Psych Engine.",
            "<b><span style='color: #00ff88;'>2. Convertir ASTC a PNG:</span></b> Decodificador WebAssembly ultrarrápido 100% offline para ver e inspeccionar texturas .astc y descargarlas en PNG con visor de zoom y fondo intercambiable.",
            "<b><span style='color: #ffaa00;'>3. Convertir PNG a ASTC:</span></b> Textura .astc de pie igual que las originales del juego, con XML y JSON del personaje opcionales. Reempaqueta el atlas quitando espacio vacío y frames repetidos (soul.png: de 16 MB a 2 MB sin perder resolución) y ajusta solo la escala, posición y cámara del JSON al reducir la escala.",
            "<b><span style='color: #00ff88;'>4. Modo Fiel al Original (estilo Arm astcenc):</span></b> No borra ni recolorea nada del dibujo (conserva suavizado, sombras y auras). Perfil lineal, calidad Thorough, peso alfa -cw 1 1 1 8 y pulido de bordes bloque por bloque: sin residuos de color alrededor del personaje.",
            "<b><span style='color: #00e5ff;'>Prioridades de Calidad:</span></b> 💎 Calidad Máxima (5x5), ⭐ Equilibrio (6x6, recomendado) y 🚀 Ligero (8x8), siempre al 100% de resolución (solo se reduce si pasa de 4096 px).",
            "<b><span style='color: #ffaa00;'>Descarga Única:</span></b> Solo PNG → .astc. Con XML (y JSON) → .zip con el .astc, el XML nuevo, el JSON ajustado y un informe .txt de qué cambió y qué sigue igual.",
            "<b><span style='color: #b57cff;'>5. Compresor de Texturas ASTC:</span></b> Recomprime texturas ASTC pesadas a bloques más ligeros conservando 100% la resolución y la distribución (el XML original sigue siendo válido), con vista previa del resultado real.",
            "<b><span style='color: #00e5ff;'>6. Motor ASTC WebAssembly 100% Offline:</span></b> Compilador Arm ASTC oficial con binario WASM embebido, permitiendo comprimir y decodificar directamente en el navegador sin errores de CORS ni bloqueos locales (file:///).",
            "<b><span style='color: #00ff88;'>[CORRECCIÓN] Estudio ASTC:</span></b> El Optimizador ASTC + XML conserva el nombre original de los archivos en el ZIP (antes _opt mezclaba la textura nueva con el XML viejo en el juego). Se eliminaron los puntos de color y bordes escalonados alrededor del personaje, y ya no se borran brillos ni sombras semitransparentes.",
            "<b><span style='color: #ff7eb3;'>[NUEVO] Diseño unificado:</span></b> Todas las herramientas comparten la misma estructura (cabecera con icono, título y pasos; paneles, botones y zonas para subir archivos iguales) conservando su color propio. Modo claro y oscuro corregidos en todas las páginas, y la página se muestra al instante sin esperar a los iconos externos.",
            "<b><span style='color: #00e5ff;'>[NUEVO] Sistema de Logs:</span></b> Tarjetas de mensaje animadas en lugar de las alertas del navegador (ÉXITO / AVISO / ERROR / INFO, con hora, detalle y botón copiar), avisos flotantes y la consola 'Registro de actividad' (botón Registro >_) con todo lo que pasa en las herramientas, filtros y copiar.",
            "<b><span style='color: #b57cff;'>[MEJORA] Compresor PNG (estilo pngquant/TinyPNG):</span></b> Nuevo motor con paleta de alta calidad que protege los colores de zonas pequeñas. Reduce más y con mejor calidad (BOYFRIEND: 2.08 MB → 415 KB; soul: 5.20 MB → 664 KB). Nivel de compresión 0-100 con nivel recomendado automático al importar, calidad estimada en vivo y vista previa para comparar con el original.",
            "<b><span style='color: #00e5ff;'>[CORRECCIÓN] Compresor de Audio OGG:</span></b> Ya comprime correctamente (el motor FFmpeg fallaba al iniciar) y, si ocurre un error, muestra la causa real.",
            "<b><span style='color: #a29bfe;'>[CORRECCIÓN] Optimizador - JSON del personaje (Psych Engine):</span></b> La posición y la cámara ya quedan idénticas al original al reducir la resolución. El XML se ordenaba alfabéticamente al exportar y eso cambiaba el primer frame, que Psych usa como centro del personaje y como caja que sigue la cámara (bf-night quedaba 152 px movido y la cámara 313 px desviada; ahora menos de 2 px). Nuevo selector 'Lugar en la canción' (Jugador / Oponente / GF) y verificación automática que simula todos los frames en Psych antes y después.",
            "<b><span style='color: #6c5ce7;'>[MEJORA] Optimizador:</span></b> Panel en pasos (1 Reducir resolución, 2 JSON del personaje, 3 Descargar ZIP) con vista previa del tamaño final y tabla antes/después. Reducir varias veces ya no acumula errores, los frames llevan 2 px de separación, el ZIP conserva los nombres originales e incluye un informe .txt. Corregidos el aviso 'exportar sin JSON' que se quedaba colgado en el Optimizador ASTC y las flechas, borrar y 'Renombrar Marcados' del Secuenciador.",
            "<b><span style='color: #6c5ce7;'>[NUEVO] Optimizador - Reducir resolución con 5 modos:</span></b> ⚡ Fácil (Grande / Medio / Pequeño), % Porcentaje, ⇲ Alto × Ancho, 💾 Peso y 🎯 Resolución + Peso. Cada uno con recomendados según tu imagen, 'Ver más' y Personalizado. El modo Peso mide el archivo real que se va a descargar (en el Optimizador ASTC el peso del .astc es exacto) y el botón 'Volver al tamaño original' deshace la reducción sin perder calidad.",
            "<b><span style='color: #ff9f1a;'>[NUEVO] Compresor de Audio por lotes:</span></b> Hasta 3 audios a la vez o un .zip con carpetas de canciones, comprimidos uno por uno. Reconoce Inst y Voices sin importar mayúsculas, pregunta el nombre de la canción y descarga un .zip con su carpeta (Inst.ogg, Voices.ogg o Voices-Player.ogg + Voices-Opponent.ogg). Si un audio ya pesaba menos se deja el original, y cada error o aviso queda en el registro."
        ]
    },
    {
        version: "1.5.3",
        date: "Reciente",
        changes: [
            "<b><span style='color: #00ff88;'>[CORRECCIÓN] Transparencia Nativa 100% en GIFs:</span></b> Solucionado el fondo verde que aparecía al exportar GIFs transparentes. Se integró un motor GIF de alta fidelidad que graba directamente la transparencia en los encabezados GIF89a.",
            "<b><span style='color: #00e5ff;'>[CORRECCIÓN] Animaciones Limpias sin Frames Pegados:</span></b> Al exportar con fondo de color sólido, se configuró el descarte de frames (disposal method 2) y lienzos aislados por frame, eliminando por completo cualquier fotograma congelado o superpuesto."
        ]
    },
    {
        version: "1.5.2",
        date: "Reciente",
        changes: [
            "<b><span style='color: #00ff88;'>[NUEVO] Botones de Importación Interactivos (Verde / Rojo):</span></b> Al importar cualquier archivo válido (.PNG, .XML, .JSON, Audio), los botones se iluminan en color verde para confirmar la carga exitosa.",
            "<b><span style='color: #00e5ff;'>[MEJORA] Integración Global:</span></b> Activado en Optimizador, Escáner de Cero, Compresor PNG, Compresor de Audio OGG, Conversor Atlas y Creador de GIF.",
            "<b><span style='color: #b57cff;'>[MEJORA] (Optimizador) Selector de JSON Rediseñado:</span></b> Botón interactivo tipo píldora para importar .JSON en Optimizador y Escáner de Cero.",
            "<b><span style='color: #00ff88;'>[CORRECCIÓN] Renderizado Limpio de Rueda de Carga:</span></b> Se eliminó la visualización de etiquetas HTML sin procesar (como &lt;br&gt; y &lt;span&gt;). Ahora todos los avisos de exportación, compresión y optimización se formatean limpiamente."
        ]
    },
    {
        version: "1.5.1",
        changes: [
            "<b><span style='color: #00e5ff;'>[MEJORA] (Optimizador) Alineación de Posición y Cámara Psych Engine:</span></b> Cálculo matemático automático de posición [X, Y], cámara [X, Y] y escala en el .JSON. Evita desfasar o que el personaje flote en el escenario y mantiene el enfoque de la cámara perfecto.",
            "<b><span style='color: #aaff00;'>[MEJORA] (Optimizador) Rueda de Carga:</span></b> Proceso guiado con fases matemáticas detalladas y confirmación interactiva en el badge del JSON importado.",
            "<b><span style='color: #ffaa00;'>[MEJORA] (Optimizador) Arquitectura:</span></b> Separación de herramientas en múltiples páginas para una carga drásticamente más rápida en móviles.",
            "<b><span style='color: #00ff88;'>[MEJORA] (Generador GIF Animado) Sincronización Musical BPM:</span></b> Mejora el ajuste de delays por frame en centisegundos para que los GIFs encajen perfectamente con cualquier canción sin repetir frames innecesariamente.",
            "<b><span style='color: #00e5ff;'>[NUEVO] (Generador GIF Animado) Control de Fondo para GIFs:</span></b> Opción de fondo transparente o fondo de color sólido con paleta interactiva y selector personalizado.",
            "<b><span style='color: #00ff88;'>[MEJORA] (Generador GIF Animado) Sistema de recortes:</span></b> Mejoras al realizar cajas o recortes para mejor facilidad.",
            "<b><span style='color: #aaa;'>[CORRECCIÓN]</span></b> Corrección de errores y mejoras de visualización."
        ]
    },
    {
        version: "1.5.0",
        changes: [
            "<b><span style='color: #00e5ff;'>[NUEVO]</span> Generador de GIF Animado:</b> Crea GIFs a partir de archivos sueltos, spritesheets solos, o combinaciones de XML+PNG sincronizados a los BPM de Friday Night Funkin'.",
            "<b><span style='color: #4caf50;'>[MEJORA]</span> Autoguardado:</b> Sistema de guardado automático en caché periódico y al minimizar la aplicación para evitar pérdida de progreso.",
            "<b><span style='color: #b57cff;'>[NUEVO]</span> Política de Privacidad:</b> Claridad total sobre el procesamiento 100% local sin servidores."
        ]
    },
    {
        version: "1.4.3",
        changes: ["<b><span style='color: #aaa;'>[CORRECCIÓN]</span></b> Corrección de errores y mejoras de rendimiento."]
    },
    {
        version: "1.4.2",
        changes: ["<b><span style='color: #aaa;'>[CORRECCIÓN]</span></b> Corrección de errores y optimización de memoria."]
    },
    {
        version: "1.4.1",
        changes: ["<b><span style='color: #aaa;'>[CORRECCIÓN]</span></b> Corrección de errores en la carga de archivos."]
    },
    {
        version: "1.4.0",
        changes: [
            "<b><span style='color: #ffaa00;'>[NUEVO]</span> Conversor Animate Atlas:</b> Importación de archivos .json y su imagen .png para optimizarlos.",
            "<b><span style='color: #b57cff;'>[MEJORA]</span> Optimizador:</b> Edita la escala y reduce la resolución conservando el peso bajo.",
            "<b><span style='color: #ff3366;'>[NUEVO]</span> Compresor Audio OGG:</b> Reduce el tamaño de instrumentales y voces al instante."
        ]
    },
    {
        version: "1.3.0",
        changes: [
            "<b><span style='color: #ffaa00;'>[NUEVO]</span> Psych Live Editor:</b> Interfaz beta para alinear animaciones en tiempo real para Psych Engine.",
            "<b><span style='color: #aaa;'>[MEJORA]</span></b> Corrección de errores y mejoras en la interfaz de usuario."
        ]
    },
    {
        version: "1.2.0",
        changes: ["<b><span style='color: #aaa;'>[MEJORA]</span></b> Corrección de errores y mejoras de estabilidad."]
    },
    {
        version: "1.1.0",
        changes: ["<b><span style='color: #aaa;'>[MEJORA]</span></b> Corrección de errores y soporte inicial para exportar archivos individuales."]
    },
    {
        version: "1.0.0",
        changes: ["<b><span style='color: #4caf50;'>[LANZAMIENTO]</span></b> Lanzamiento de Spritesheet Generator FNF con Escáner y Optimizador XML."]
    }
];
