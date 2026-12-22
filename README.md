# 🎬 Spritesheet Generator FNF

¡La herramienta definitiva en la web para creadores y optimizadores de mods de **Friday Night Funkin' (FNF)**! Diseñada específicamente para agilizar el flujo de trabajo con spritesheets (Sparrow XML) y configuraciones de personajes para **Psych Engine**. 

Esta aplicación funciona al 100% del lado del cliente.

## 🚀 En Vivo
👉 **[¡Prueba usando la web!]
[https://lalocf2.github.io/spritesheet-generator-fnf/]**

---

## ✨ Características Clave

### 🖼️ 1. Escáner de Cero Inteligente (Anti-Fragmentos)
* **Mapeo:** Detecta islas de píxeles automáticamente mediante el canal Alfa.
* **Algoritmo de Fusión:** Evita la creación de "mini-contornos" basura dentro de cajas grandes fusionando automáticamente bloques superpuestos o internos.
* **Auto-Encuadre:** Ajuste automático y centrado de cámara según el tamaño del lienzo de forma nativa.

### 📋 2. Secuenciador y Auto-Renumeración Perfecta
* **Reorganización en Tiempo Real:** Al mover o eliminar frames en la línea de tiempo, la herramienta recalcula de forma automática los índices numéricos (`Idle0000`, `Idle0001`, `Idle0002`) de arriba a abajo. ¡Se acabaron los desórdenes visuales y los errores de carga en el juego!
* **Renombrado por Lotes:** Aplica prefijos personalizados a múltiples frames seleccionados de un solo golpe.

### 🛠️ 3. Optimizador (Desduplicación de Texturas)
* **Comparación Píxel por Píxel:** Analiza el contenido exacto de cada frame. Si detecta imágenes idénticas (como animaciones estáticas repetidas), conserva una sola copia en el PNG para ahorrar peso de forma masiva.
* **Coordenadas Inteligentes:** En el XML final se generan todas las entradas originales que espera el juego, pero apuntando al mismo frame maestro optimizado.
* **Cuadrado Perfecto (Perfect Square Pack):** Organiza los sprites únicos en una cuadrícula cuadrada compacta para mejorar el rendimiento de memoria en dispositivos móviles y PC de bajos recursos.

### 💾 4. Exportación Dual de Flujo de Trabajo
* **Optimizar (PNG + XML):** Procesa la imagen completa, comprime, desduplica y descarga ambos archivos listos para tu mod.
* **Solo Guardar XML:** Si solo quieres ajustar posiciones (Offsets) o nombres rápidamente, descarga el archivo XML actualizado manteniendo intacto tu PNG original sin alterar sus coordenadas base.

### 🧩 5. Conversor Animate Atlas
* **Importa todo junto:** `.zip`, `Animation.json`, uno o varios spritemaps y el JSON del personaje (Psych o V-Slice).
* **Editor:** mueve la animación completa o cada parte del personaje, ocúltalas o cámbialas de capa, con vista previa y papel cebolla.
* **Exporta:** Sparrow (PNG + XML + JSON ajustado) o el Atlas original reescalado, sin frames repetidos y con la compresión PNG del Optimizador.

### 📱 6. Estudio de Texturas ASTC
* Optimizador ASTC + XML, ASTC → PNG, PNG → ASTC y Compresor ASTC, con motor WebAssembly 100% offline.

### 🎵 7. Compresor de Audio OGG y Creador de GIF
* Comprime canciones (con detección de BPM) y crea GIFs desde spritesheets, XML o imágenes sueltas.

### 🛡️ 8. Importación y carga con datos reales
* Cada archivo se revisa por dentro (PNG, XML, JSON, OGG, ASTC, ZIP...) y te avisa cuál está dañado y por qué.
* La ventana de carga muestra porcentaje, tiempo y cantidad medidos del trabajo real.

---

## 📱 Compatibilidad Móvil Avanzada
El motor gráfico ha sido optimizado con soporte completo para eventos de puntero (`PointerEvents`), permitiendo navegación táctil fluida:
* **Modo Vista:** Desliza la página con 1 dedo; mueve el lienzo y haz zoom de pellizco con 2 dedos.
* **Modo Edición:** Bloquea la cámara para redimensionar, dibujar o seleccionar cajas de colisión con total precisión milimétrica.
