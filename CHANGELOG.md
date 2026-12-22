# Spritesheet Generator FNF - Historial de Versiones

## Versión 1.7.0 (Actual)
- **[NUEVO] Revisión de todo lo que importas:** Cada archivo se lee completo y se revisa por dentro antes de usarlo, no solo su extensión: PNG, JPG, WEBP, GIF, XML, JSON, OGG, MP3, WAV, ASTC y cada archivo dentro de un ZIP. Si uno está cortado, dañado, vacío o es de otro tipo, te dice cuál es y por qué; los demás se importan igual.
- **[NUEVO] Ventana de carga con datos reales:** Porcentaje, cantidad cargada, tiempo transcurrido y tiempo restante medidos del trabajo hecho (bytes, bloques, frames o archivos), al importar, procesar y descargar. Cuando el navegador no permite medir un paso, se muestra solo el tiempo, sin inventar un porcentaje.
- **[NUEVO] Aviso si el PNG y el XML no coinciden:** Al subir los dos, avisa si hay frames que quedan fuera de la imagen.
- **[MEJORA] Descargas comprobadas:** El archivo final se vuelve a leer y se comprueba antes de guardarse, y al terminar ves su peso y cuánto tardó.
- **[MEJORA] PNG a ASTC más rápido y sin esperas:** Se quitaron unos 4 segundos de pausas con porcentajes simulados. El avance ahora cuenta los bloques comprimidos y el resultado es idéntico.
- **[MEJORA] Compresor PNG sin congelar la pantalla:** La compresión trabaja en segundo plano.
- **[CORRECCIÓN] Detalles:** Las imágenes sueltas del Creador de GIF ya no se quedan sin responder si una está dañada; el Conversor Atlas explica qué archivos no usó; los archivos XML y JSON guardados en UTF-16 se convierten solos; los errores al crear un ZIP ya no dejan la ventana de carga abierta; y cambiar de sección es inmediato.

## Versión 1.6.0
- **[NUEVO] Animate Atlas - Crear mi personaje:**
  - Proyecto propio: sube imágenes sueltas, partes del personaje o un `.zip`. Si todas las capas vienen del mismo lienzo, se acomodan solas; los nombres tipo `idle0000.png`, `idle0001.png`... se convierten en animaciones.
  - Acomoda cada frame: arrastrar con el dedo o el ratón, cruceta con paso de **1 a 10 px** (se repite al mantenerla), X / Y, escala, alto, giro, opacidad, voltear, capas delante/detrás, "solo este frame" o "todos los frames", deshacer.
  - Animaciones (idle, singLEFT, singDOWN...) con tira de frames, duplicar, mover, borrar, FPS, bucle, papel cebolla y reproducción.
  - **Generar personaje:** arma un Texture Atlas y lo abre en el conversor para elegir la resolución y descargar el **PNG + XML + JSON** listo para `characters/` (Psych Engine). El proyecto se guarda como `.zip` y en el historial.
- **[NUEVO] Animate Atlas - Afinador:** como el del Optimizador. Mueve el offset del JSON, un frame o toda la animación con paso de 1 a 10 px (cruceta, arrastre o flechas), con animación fantasma para alinear, reproducción, y duplicar, borrar o reordenar frames.
- **[NUEVO] Animate Atlas - Resolución de la hoja:** modos Fácil (Original / Grande / Medio / Pequeño), Porcentaje (50% = la mitad), Tamaño de hoja (8192, 4096, 2048...) y Peso, con recomendado según tu atlas y la medida y el peso calculados antes de exportar.
- **[NUEVO] Compresor ASTC - Optimizar sin cambiar bloques:** misma resolución, mismo bloque y el mismo XML. Un `.astc` mide siempre 16 bytes por bloque, así que lo que baja es su peso **dentro del ZIP/APK**: los bloques casi iguales se vuelven copias exactas y los lisos o transparentes, bloques de color fijo (NOTE_assets: 419 KB → 224 KB en ZIP sin diferencia visible; hasta 155 KB al máximo). Nivel 0-100 con recomendado, calidad medida (dB), comparar con el original y descarga en `.astc` o `.zip`.
- **[MEJORA] Escáner de Cero:** detección automática más precisa (separación de 1 a 10 px, une pedacitos sueltos, no mezcla frames pegados), nombres por fila de izquierda a derecha y opción para importar imágenes sueltas o un `.zip` (detecta el nombre de cada archivo y arma la hoja).
- **[CORRECCIÓN] Botones que no respondían al primer toque:** la zona invisible del menú de temas tapaba parte de la pantalla; ahora los botones del Inicio y de las herramientas responden al primer toque.
- **[CORRECCIÓN] Estudio ASTC:** el texto ya no se sale de los recuadros al importar archivos.
- **[CORRECCIÓN] Historial:** al salir de una herramienta se termina de guardar la sesión antes de cambiar de página.
- **[NUEVO] Conversor Animate Atlas renovado:**
  - Sube todo junto (`.zip`, `Animation.json`, uno o varios `spritemap.json` + `.png` y el JSON del personaje) o por separado. Lee los formatos comprimido y largo de Adobe Animate, sprites rotados, varias hojas de sprites, máscaras y efectos de color (tinte, brillo, alfa).
  - **Pestaña Animaciones:** lista de animaciones (por etiquetas, símbolos o las del JSON de Psych / V-Slice) con vista previa, reproducir, deslizador de frames, papel cebolla y fondos.
  - **Pestaña Editor (estilo Estudio ASTC):** mueve la animación completa o **cada parte del personaje** (en toda la animación o en todas), ocúltalas, súbelas de capa o restáuralas. Arrastre con el dedo o el ratón, flechas del teclado, zoom con dos dedos o la rueda.
  - **Pestaña Exportar:** Sparrow (PNG + XML, con JSON de Psych o V-Slice ajustado) o Atlas original reescalado. Reducción de resolución, frames repetidos eliminados, empaquetado compacto y **compresión PNG del Optimizador** (sin pérdida / recomendada / máxima), con estadísticas de frames, peso y tamaño.
- **[CORRECCIÓN] Historial ("Continuar sesión") en todas las herramientas:** ahora guarda y restaura de verdad el trabajo de cada herramienta (archivos, ajustes y ediciones): Optimizador, Escáner de Cero, Compresor PNG, Compresor OGG, Conversor Atlas, Creador de GIF y sus herramientas, y las 4 del Estudio ASTC.
- **[CORRECCIÓN] Compresor OGG - BPM:** nuevo detector de BPM (flujo espectral + autocorrelación y afinado contra toda la canción, con alternativas mitad/doble) que muestra el BPM correcto de cada canción.
- **[MEJORA] Vistas previas cuadradas:** los recuadros de imagen del Escáner de Cero, Compresor PNG, Conversor Atlas, Creador de GIF y Estudio ASTC ahora son cuadrados.
- **[MEJORA] Deslizar y gestos más suaves:** desplazamiento más fluido en celulares (menos efectos pesados en pantallas táctiles), las vistas previas ya no bloquean el desplazamiento de la página y se añadió zoom con dos dedos y con la rueda en el Escáner, el recorte del GIF y ASTC → PNG.
- **[MEJORA] Iconos propios:** todos los botones usan iconos guardados en el proyecto (`assets/icons/`), sin depender de internet; el botón de modo oscuro cambia entre sol y luna.
- **[MEJORA] Estudio ASTC (detalles):**
  - Compresor ASTC: los 4 preajustes (6×6, 8×8, 10×10, 12×12) funcionan, al abrir una textura no propone un bloque más pesado que el que ya tiene y el cálculo de peso avisa cuando el resultado pesaría más.
  - ASTC → PNG: visor cuadrado con zoom hacia el punto señalado, botón "Ajustar", arrastrar para moverse y doble clic para ajustar.
- **[NUEVO] Funciona sin internet:** después de la primera visita la web se guarda en el navegador y abre sin conexión, sin quedarse en versiones viejas.
- **[ELIMINADO] Psych Character Builder (BETA):** se quitó la herramienta.
- **[NUEVO] Estudio de Texturas ASTC (Móviles / Android):**
  - **1. Optimizador ASTC + XML:** Permite importar texturas `.astc` junto a su `.xml` (Sparrow) para visualizar y reproducir animaciones, recortar y deduplicar frames, modificar la resolución/escala de la imagen, alinear automáticamente la posición y la cámara del personaje en Psych Engine y exportar paquetes `.zip` con la textura optimizada, el XML y el JSON.
  - **2. Convertir ASTC a PNG:** Decodificación WebAssembly 100% offline y ultrarrápida de texturas `.astc` a imágenes `.png` nítidas, con visor interactivo (zoom, fondos ajedrez/negro/blanco), estadísticas de bloque (bpp, dimensiones, total de bloques) y descarga inmediata.
  - **3. Convertir PNG a ASTC:** Compresión de imágenes `.png` al formato nativo `.astc` (cabecera estándar de 16 bytes, orientación de pie igual que las texturas originales del juego), navegación entre carpetas en Android (`accept="*/*"`) e importación opcional de `.xml` y `.json` del personaje.
    - **Reempaquetado de atlas:** con el XML, quita el espacio vacío y los frames repetidos y alinea cada recorte a los bloques ASTC (ej. `soul.png` de 8192×8192 pasó de 16 MB a 2 MB sin perder resolución).
    - **JSON del personaje (Psych Engine):** al reducir la escala ajusta automáticamente `scale`, `position` y `camera_position` con el mismo cálculo del Optimizador.
    - **Descarga única:** solo PNG → `.astc`; PNG + XML (+ JSON) → `.zip` con el `.astc`, el XML nuevo, el JSON ajustado y un informe `.txt` de qué cambió y qué sigue igual.
  - **4. Modo "Fiel al original" estilo Arm astcenc (Cero residuos):** no borra ni recolorea nada del dibujo (conserva suavizado, sombras y auras). Perfil LDR lineal (`-cl`), calidad Thorough, peso del canal alfa `-cw 1 1 1 8` y **pulido de bordes bloque por bloque** (recomprime con calidad Exhaustive los bloques del borde que dejaban residuos). El modo "Quitar halos de Flash" queda como opción.
  - **5. Prioridades de calidad (siempre al 100% de resolución):**
    - `💎 Calidad Máxima (5×5)`: casi idéntico al PNG.
    - `⭐ Equilibrio (6×6 · Recomendado)`: opción por defecto.
    - `🚀 Ligero (8×8)`: 44% menos peso que 6×6, con algo de manchas de color.
    - La escala solo se reduce si el atlas pasa de 4096 px (límite de muchos celulares): bajar la resolución se ve peor que usar bloques grandes.
  - **6. Compresor de Texturas ASTC:** Herramienta estilo 'Compresor PNG' para recomprimir texturas `.astc` pesadas a bloques más ligeros conservando 100% la resolución y la distribución (el XML original sigue siendo válido), con vista previa del resultado real decodificado.
  - **7. Motor ASTC WebAssembly 100% Offline:** Adaptación completa del compilador Arm ASTC con binario WASM embebido en Base64, funcionando sin errores de CORS ni bloqueos en cualquier navegador o al abrir el archivo directamente con `file:///`.
- **[CORRECCIÓN] Estudio ASTC:**
  - El Optimizador ASTC + XML exporta los archivos con su nombre original dentro del ZIP (antes `_opt`, lo que hacía que el juego mezclara la textura nueva con el XML viejo).
  - Se eliminaron los puntos de color y los bordes escalonados que dejaba la limpieza de halos alrededor del personaje.
  - El Compresor ASTC y el Optimizador ya no borran brillos ni sombras semitransparentes del personaje.
- **[NUEVO] Diseño unificado en todas las herramientas:**
  - Todas las herramientas comparten la misma estructura: **cabecera con icono, título, descripción y pasos** (1 Sube → 2 Ajusta → 3 Descarga), los mismos paneles, botones, campos y **zonas para subir archivos**. Cada herramienta conserva su color propio.
  - **Modo claro y oscuro corregidos en todas las páginas:** se acabaron los textos ilegibles en modo claro (Estudio ASTC, Generador GIF y sus herramientas) y los botones blancos en modo oscuro. El modo oscuro y el tema se aplican al instante al abrir la página.
  - La página se muestra en cuanto está lista, sin esperar a que terminen de cargar los iconos externos.
- **[NUEVO] Sistema de Logs:**
  - **Tarjetas de mensaje animadas** en lugar de las alertas del navegador: etiqueta de tipo (ÉXITO / AVISO / ERROR / INFO), hora, explicación, detalle técnico y botón para copiar.
  - **Avisos flotantes** apilados con barra de tiempo.
  - **Consola "Registro de actividad"** (botón `Registro >_` abajo a la izquierda): todo lo que pasa en las herramientas con hora y etiquetas de color, filtros, copiar y limpiar. Se conserva al pasar de una herramienta a otra durante la sesión.
- **[MEJORA] Compresor PNG (nuevo motor estilo pngquant/TinyPNG):**
  - Paleta de colores de alta calidad (median cut + k-means) que **protege los colores de zonas pequeñas** (ej. el micrófono verde no se vuelve gris) y comprime con codificador PNG propio (paleta de 1/2/4/8 bits, transparencia mínima, deflate nivel 9).
  - **Más reducción con mejor calidad:** BOYFRIEND.png de 2.08 MB → 415 KB (−81%) y soul.png de 5.20 MB → 664 KB (−88%), entre 19% y 26% más ligeros que antes.
  - **Nivel de compresión 0-100** (más alto = menos peso; 0 = sin pérdida) con **nivel recomendado automático** al importar, que detecta brillos/degradados grandes para que no salgan bandas, y calidad estimada en vivo al mover la barra.
  - Vista previa del resultado real con botón para comparar con el original, y difuminado (dithering) opcional para degradados.
- **[CORRECCIÓN] Compresor de Audio OGG:** Ya comprime correctamente (el motor FFmpeg fallaba al iniciar). Si ocurre un error, ahora se muestra la causa real.
- **[CORRECCIÓN] Optimizador - JSON del personaje (Psych Engine):**
  - Al reducir la resolución, la **posición y la cámara** ya quedan idénticas al original. Antes el XML se ordenaba alfabéticamente al exportar y eso cambiaba el **primer frame**, que Psych Engine usa como centro del personaje (para la escala) y como caja que sigue la cámara. Con `bf-night` el personaje quedaba 152 px movido y la cámara 313 px desviada; ahora la diferencia es de menos de 2 px.
  - El XML se exporta siempre en el mismo orden de la lista y el cálculo de `scale`, `position` y `camera_position` usa el primer frame real del XML (aunque muevas o borres frames).
  - Nuevo selector **"Lugar en la canción"** (Automático / Jugador / Oponente / GF): la cámara se calcula distinto según dónde se use el personaje.
  - **Verificación automática:** simula todos los frames en Psych Engine antes y después y muestra cuántos píxeles se mueven el personaje y la cámara.
  - Avisos si el JSON es de pixel art (`no_antialiasing`) o si su campo `image` no coincide con la imagen subida.
- **[MEJORA] Optimizador:**
  - Panel en pasos: **1 Reducir resolución** (con vista previa del tamaño final y de la nueva escala), **2 JSON del personaje** (tabla antes → después) y **3 Descargar ZIP**.
  - Reducir varias veces ya no acumula errores de redondeo: la imagen se reescala siempre desde la original en una sola pasada (más nítida).
  - El atlas reempaquetado deja 2 px entre frames para que el suavizado del juego no tome píxeles del frame vecino.
  - El ZIP conserva los nombres originales (el campo `image` del JSON los encuentra sin renombrar) e incluye `informe_optimizacion.txt` con lo que cambió y lo que sigue igual.
  - Corregido: en el Optimizador ASTC + XML el aviso "exportar sin JSON" se quedaba colgado y no descargaba nada.
  - Corregido: las flechas ↑↓, borrar y "Renombrar Marcados" del Secuenciador fallaban antes de actualizar la lista.
- **[NUEVO] Optimizador - Reducir resolución con 5 modos** (también en el Escáner y en el Optimizador ASTC + XML):
  - **⚡ Fácil:** tres tarjetas, Grande (75%), Medio (50%) y Pequeño (35%), con la resolución final y el peso de cada una; se marca la recomendada para tu imagen.
  - **% Porcentaje:** recomendados según la imagen (que quepa en 4096 o 2048 px, la mitad exacta, reducción ligera...), **Ver más** (del 90% al 10%) y **Personalizado**.
  - **⇲ Alto × Ancho:** resoluciones recomendadas, **Ver más** con todas las medidas comunes que caben en tu imagen y **Personalizado** (al escribir el ancho se calcula el alto para no deformar al personaje).
  - **💾 Peso:** elige cuánto quieres que pese (recomendados, Ver más o Personalizado en MB/KB) y se calcula la resolución midiendo el PNG real que se va a descargar. En el Optimizador ASTC el peso del `.astc` es exacto.
  - **🎯 Resolución + Peso:** límites de ancho, alto y peso juntos; se usa el tamaño más grande que cumpla todos.
  - Resumen antes de aplicar (resolución final, peso y nueva escala del JSON), aviso si pasa de 4096 px y botón **Volver al tamaño original** sin pérdida de calidad.
  - Detección de frames repetidos más rápida (compara píxeles en lugar de convertir cada frame a PNG).
- **[NUEVO] Compresor de Audio por lotes:**
  - Sube **hasta 3 audios** a la vez (.ogg, .mp3, .wav) o un **.zip con carpetas** de canciones; se comprimen **uno por uno** con barra de progreso.
  - Reconoce **Inst** y **Voices** sin importar mayúsculas o minúsculas (`INST.ogg`, `voices_player.ogg`, `Voices-bf.ogg`...). Si son dos Voices se guardan como **Voices-Player** y **Voices-Opponent** (puedes cambiar el tipo de cada audio en la lista).
  - **Pregunta el nombre de la canción** y descarga un `.zip` con su carpeta (por ejemplo `dad-battle/Inst.ogg`), con opción de formato de carpeta de Psych Engine (minúsculas y guiones). En un `.zip` se usa el nombre de cada carpeta.
  - Si un audio ya pesaba menos que comprimido, se deja el original para no perder calidad. Los `.mp3` con portada ya no fallan.
  - Avisos y errores para cada caso (más de 3 audios, archivos que no son audio, `.zip` dañado, nombres repetidos, errores del motor), también en el Registro de actividad.

## Versión 1.5.3
- **[CORRECCIÓN] Transparencia Nativa 100% en Exportación de GIFs:**
  - Se eliminó el fondo verde indeseado (`#00fe0b`) que aparecía al exportar GIFs con fondo transparente.
  - Implementación de un codificador GIF nativo de alta precisión (`gifenc`) que configura el índice de transparencia directamente en la tabla de colores y encabezados gráficos GIF89a.
- **[CORRECCIÓN] Eliminación de Frames Pegados/Congelados en Fondo Sólido:**
  - Se solucionó el problema donde frames anteriores quedaban pegados o superpuestos debajo de la animación al usar fondos de color sólido.
  - Se configuró el método de descarte de fotogramas (`disposal: 2` / Restore to background) y aislamiento de lienzos independientes por frame, garantizando animaciones limpias, nítidas y sin residuos visuales.

## Versión 1.5.2
- **[NUEVO] Feedback Visual y Diagnóstico en Botones de Importación:**
  - **Color Verde al Importar con Éxito:** Al seleccionar un archivo válido (.PNG, .XML, .JSON, Audio), el botón de importación se ilumina en color verde con confirmación visual de carga, igual que en el creador de GIFs.
  - **Cobertura Completa:** Aplicado de forma unificada en el Optimizador, Escáner de Cero, Compresor PNG, Compresor de Audio OGG, Conversor Atlas y Creador de GIF.
  - **Nuevo Botón Interactivo de JSON:** Renovación del campo de importación de `.json` en Optimizador y Escáner con botón estilo píldora sincronizado al sistema de estados.
- **[CORRECCIÓN] Renderizado Limpio en Rueda de Carga:** Se eliminó la visualización de etiquetas HTML crudas (como `<br>` y `<span style=...>`) en los mensajes de la rueda de carga. Ahora todos los títulos, avisos de congelamiento y advertencias se renderizan con saltos de línea reales y colores estéticos en todas las herramientas.

## Versión 1.5.1
- **[MEJORA] (Optimizador) Alineación Automática Psych Engine:** Cálculo matemático automático de posición y escala al optimizar la resolución de texturas y XML junto al archivo `.json` del personaje. Se compensa exactamente la contracción del centro de transformación HaxeFlixel (ΔX, ΔY), asegurando que el personaje conserve su posición original en el escenario sin flotar ni desfasarse.
- **[MEJORA] (Optimizador) Proceso con Rueda de Carga:** Animación de carga y fases matemáticas detalladas durante la optimización, con confirmación visual interactiva en el badge del JSON importado.
- **[MEJORA] (Optimizador) Arquitectura:** Separación de herramientas en múltiples archivos HTML para carga más rápida y mejor rendimiento en dispositivos móviles.
- **[MEJORA] (Generador GIF Animado) Sincronización Musical BPM:** Mejora el ajuste de delays por frame en centisegundos para que los GIFs encajen perfectamente con cualquier canción sin repetir frames innecesariamente.
- **[NUEVO] (Generador GIF Animado) Control de Fondo para GIFs:** Opción para exportar y previsualizar GIFs con fondo transparente o con color sólido, incluyendo paleta de colores rápidos (negro, blanco, verde, azul, magenta, etc.) y selector de color personalizado.
- **[MEJORA] (Generador GIF Animado) Sistema de recortes:** Mejoras al realizar cajas o recortes para mejor facilidad.
- **[CORRECCION]** Corrección de errores y mejoras generales de rendimiento.

## Versión 1.5.0
- **[NUEVO] Generador de GIF Animado:** Crea GIFs a partir de archivos sueltos, spritesheets solos, o combinaciones de XML+PNG sincronizados a los BPM de Friday Night Funkin'.
- **[MEJORA] Autoguardado:** Sistema de guardado automático en caché periódico y al minimizar la aplicación para evitar pérdida de progreso.
- **[MEJORA] Arquitectura:** Separación de herramientas en múltiples archivos HTML para carga más rápida y mejor rendimiento en dispositivos móviles.
- **[MEJORA] Sincronización Musical BPM Precisa:** Eliminado el redondeo forzado a FPS enteros que provocaba velocidades idénticas en BPMs cercanos (105 vs 106). Nuevo motor de tiempo musical continuo basado en milisegundos exactos de beat (60,000 / BPM), selector de compás (1 Beat, 2 Beats, 4 Beats, 1/2 Beat, 1 Step por frame), pulso LED visual, claqueta/metrónomo auditivo opcional y ajuste de centisegundos en el GIF exportado para sincronización perfecta con cualquier canción.
- **[NUEVO] Política de Privacidad:** Se añadió una sección de política de privacidad clara al pie de la página principal.

## Versión 1.4.3
- **[CORRECCIÓN]** Corrección de errores y mejoras generales de rendimiento.

## Versión 1.4.2
- **[CORRECCIÓN]** Corrección de errores y optimización de memoria.

## Versión 1.4.1
- **[CORRECCIÓN]** Corrección de errores en la carga de archivos.

## Versión 1.4.0
- **[NUEVO] Conversor Animate Atlas:** Importación de archivos .json con su imagen .png para optimizarlos y reducir su resolución de imagen.
- **[MEJORA] Optimizador:** Ahora además de modificar la escala del personaje, puedes modificar y optimizar la resolución de la imagen .png para reducir su peso drásticamente.
- **[NUEVO] Compresor Audio OGG:** Herramienta añadida para comprimir archivos de audio.

## Versión 1.3.0
- **[NUEVO] Psych Live Editor:** Modo de previsualización en vivo para ajustar offsets visualmente.
- **[MEJORA]** Corrección de errores y mejoras generales en la interfaz de usuario.

## Versión 1.2.0
- **[MEJORA]** Corrección de errores y mejoras.

## Versión 1.1.0
- **[MEJORA]** Corrección de errores y soporte inicial para exportar archivos individuales.

## Versión 1.0.0
- **[LANZAMIENTO]** Lanzamiento inicial de Spritesheet Generator FNF con funciones básicas de escaneo y optimización de XML.
