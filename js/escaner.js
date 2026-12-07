// ==========================================
// MODO ESCANER Y CÁMARA
// ==========================================

function changeScannerBg(bgClass) {
    let wrapper = document.getElementById('scanWrapper');
    wrapper.className = 'canvas-wrapper ' + bgClass;
    if (typeof actualizarTouchScan === 'function') actualizarTouchScan();
}

function setGlobalMode(mode) {
    globalMode = mode;
    if (typeof actualizarTouchScan === 'function') actualizarTouchScan();
    document.getElementById('btnNavegar').classList.remove('active'); document.getElementById('btnEditar').classList.remove('active-edit');
    if (mode === 'VIEW') {
        document.getElementById('btnNavegar').classList.add('active');
        document.getElementById('manualToolsDiv').style.opacity = '0.3'; document.getElementById('manualToolsDiv').style.pointerEvents = 'none';
    } else {
        document.getElementById('btnEditar').classList.add('active-edit');
        document.getElementById('manualToolsDiv').style.opacity = '1'; document.getElementById('manualToolsDiv').style.pointerEvents = 'auto';
    }
}

const SCAN_ZOOM_MIN = 0.05, SCAN_ZOOM_MAX = 6.0;

// Zoom anclado en un punto del visor (px relativos al wrapper): ese punto no se mueve
function zoomScanEn(nuevoZoom, cx, cy) {
    if (!scanWrapper) return;
    if (cx === undefined) { const r = scanWrapper.getBoundingClientRect(); cx = r.width / 2; cy = r.height / 2; }
    const oldZoom = zoomActual;
    zoomActual = Math.max(SCAN_ZOOM_MIN, Math.min(SCAN_ZOOM_MAX, nuevoZoom));
    panX = cx - (cx - panX) * (zoomActual / oldZoom); panY = cy - (cy - panY) * (zoomActual / oldZoom);
    actualizarCSSCamera();
}

document.getElementById('btnZoomIn')?.addEventListener('click', () => zoomScanEn(zoomActual * 1.2));
document.getElementById('btnZoomOut')?.addEventListener('click', () => zoomScanEn(zoomActual / 1.2));

// Rueda del ratón / pinch del touchpad (llega como wheel + ctrlKey): zoom suave hacia el cursor
scanWrapper?.addEventListener('wheel', (e) => {
    if (!imgOriginal.src) return;
    e.preventDefault();
    const r = scanWrapper.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    zoomScanEn(zoomActual * factor, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

// En pantallas táctiles, en modo Navegar un dedo desplaza la página y dos dedos mueven/zoom la imagen
function actualizarTouchScan() {
    if (scanWrapper) scanWrapper.classList.toggle('touch-scroll', globalMode !== 'EDIT');
}
document.addEventListener('DOMContentLoaded', actualizarTouchScan);

function actualizarCSSCamera() {
    if (!imgOriginal.src) return; canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomActual})`;
    document.getElementById('txtZoom').textContent = `${Math.round(zoomActual * 100)}%`; dibujarContornos();
}

let activePointers = {}; let scanToolMode = 'SELECT'; let selScanIdx = -1; let isDragging = false; let dragAction = null;

function setScanTool(tool) {
    scanToolMode = tool; document.getElementById('btnToolSelect').classList.remove('active'); document.getElementById('btnToolDraw').classList.remove('active'); document.getElementById('btnToolDelete').classList.remove('active');
    if (tool === 'SELECT') document.getElementById('btnToolSelect').classList.add('active'); if (tool === 'DRAW') document.getElementById('btnToolDraw').classList.add('active'); if (tool === 'DELETE') document.getElementById('btnToolDelete').classList.add('active');
    canvas.style.cursor = tool === 'DRAW' ? 'crosshair' : (tool === 'DELETE' ? 'not-allowed' : 'default'); dibujarContornos();
}

function getRealCanvasPos(e) {
    let rect = scanWrapper.getBoundingClientRect(); let xWrapper = e.clientX - rect.left; let yWrapper = e.clientY - rect.top;
    return { x: (xWrapper - panX) / zoomActual, y: (yWrapper - panY) / zoomActual };
}

function getHandleAt(p, box) {
    if (!box) return null; let hs = 30 / zoomActual; let h_half = hs / 2;
    let handles = [{ n: 'tl', x: box.x, y: box.y }, { n: 'tr', x: box.x + box.w, y: box.y }, { n: 'bl', x: box.x, y: box.y + box.h }, { n: 'br', x: box.x + box.w, y: box.y + box.h }, { n: 't', x: box.x + box.w / 2, y: box.y }, { n: 'b', x: box.x + box.w / 2, y: box.y + box.h }, { n: 'l', x: box.x, y: box.y + box.h / 2 }, { n: 'r', x: box.x + box.w, y: box.y + box.h / 2 }];
    for (let h of handles) { if (p.x >= h.x - h_half && p.x <= h.x + h_half && p.y >= h.y - h_half && p.y <= h.y + h_half) return h.n; } return null;
}

window.addEventListener('keydown', (e) => {
    if (appMode !== 'SCAN' || globalMode !== 'EDIT' || selScanIdx === -1) return;
    let b = spritesDetectados[selScanIdx]; if (!b) return;
    let step = e.shiftKey ? 10 : 1; let handled = true;

    if (e.ctrlKey) {
        if (e.key === 'ArrowUp') b.h = Math.max(1, b.h - step);
        else if (e.key === 'ArrowDown') b.h += step;
        else if (e.key === 'ArrowLeft') b.w = Math.max(1, b.w - step);
        else if (e.key === 'ArrowRight') b.w += step;
        else handled = false;
    } else {
        if (e.key === 'ArrowUp') b.y -= step;
        else if (e.key === 'ArrowDown') b.y += step;
        else if (e.key === 'ArrowLeft') b.x -= step;
        else if (e.key === 'ArrowRight') b.x += step;
        else handled = false;
    }

    if (handled) { e.preventDefault(); b.frameWidth = b.w; b.frameHeight = b.h; dibujarContornos(); }
});

scanWrapper?.addEventListener('pointerdown', (e) => {
    if (!imgOriginal.src) return;
    scanWrapper.setPointerCapture(e.pointerId); activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    // Segundo dedo: se convierte en gesto de cámara (mover + zoom) y se deshace lo que el primero empezó
    if (Object.keys(activePointers).length >= 2) { cancelarArrastreScan(); return; }
    if (globalMode === 'EDIT') {
        let p = getRealCanvasPos(e);
        if (scanToolMode === 'DELETE') {
            for (let i = spritesDetectados.length - 1; i >= 0; i--) { let b = spritesDetectados[i]; if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { spritesDetectados.splice(i, 1); selScanIdx = -1; autoRenumerar(); dibujarContornos(); return; } }
        } else if (scanToolMode === 'DRAW') {
            isDragging = true; spritesDetectados.push({ name: `custom_0000`, x: Math.round(p.x), y: Math.round(p.y), w: 150, h: 150, frameX: 0, frameY: 0, frameWidth: 150, frameHeight: 150, angle: 0 });
            selScanIdx = spritesDetectados.length - 1; dragAction = { type: 'DRAW', startX: p.x, startY: p.y }; autoRenumerar(); dibujarContornos();
        } else if (scanToolMode === 'SELECT') {
            if (selScanIdx !== -1) { let h = getHandleAt(p, spritesDetectados[selScanIdx]); if (h) { isDragging = true; let b = spritesDetectados[selScanIdx]; dragAction = { type: 'RESIZE', handle: h, startX: p.x, startY: p.y, origX: b.x, origY: b.y, origW: b.w, origH: b.h }; return; } }
            let found = -1;
            for (let i = spritesDetectados.length - 1; i >= 0; i--) { let b = spritesDetectados[i]; if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { found = i; break; } }
            selScanIdx = found;
            if (found !== -1) { isDragging = true; let b = spritesDetectados[selScanIdx]; dragAction = { type: 'MOVE', startX: p.x, startY: p.y, origX: b.x, origY: b.y }; }
            dibujarContornos();
        }
    }
});

scanWrapper?.addEventListener('pointermove', (e) => {
    if (!activePointers[e.pointerId]) return;
    const keys = Object.keys(activePointers);
    if (keys.length >= 2) {
        // Dos dedos (cualquier modo): zoom proporcional a la separación + desplazamiento con el punto medio
        const otherId = keys.find(k => k != e.pointerId); const prev = activePointers[e.pointerId]; const other = activePointers[otherId];
        const oldDist = Math.max(1, Math.hypot(prev.x - other.x, prev.y - other.y));
        const ocx = (prev.x + other.x) / 2, ocy = (prev.y + other.y) / 2;
        activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        const newDist = Math.max(1, Math.hypot(e.clientX - other.x, e.clientY - other.y));
        const ncx = (e.clientX + other.x) / 2, ncy = (e.clientY + other.y) / 2;
        const rect = scanWrapper.getBoundingClientRect(); const oldZoom = zoomActual;
        zoomActual = Math.max(SCAN_ZOOM_MIN, Math.min(SCAN_ZOOM_MAX, zoomActual * (newDist / oldDist)));
        const k = zoomActual / oldZoom;
        panX = (ncx - rect.left) - ((ocx - rect.left) - panX) * k; panY = (ncy - rect.top) - ((ocy - rect.top) - panY) * k;
        actualizarCSSCamera();
        return;
    }
    if (globalMode === 'VIEW') {
        // Con el dedo, un solo toque deja desplazar la página (touch-action: pan-y); con ratón se arrastra la imagen
        if (e.pointerType === 'touch') { activePointers[e.pointerId] = { x: e.clientX, y: e.clientY }; return; }
        let dx = e.clientX - activePointers[e.pointerId].x; let dy = e.clientY - activePointers[e.pointerId].y; panX += dx; panY += dy; activePointers[e.pointerId] = { x: e.clientX, y: e.clientY }; actualizarCSSCamera();
    } else if (globalMode === 'EDIT' && isDragging && dragAction) {
        let p = getRealCanvasPos(e); let b = spritesDetectados[selScanIdx]; if (!b) return;
        if (dragAction.type === 'DRAW') {
            let newW = Math.round(p.x - dragAction.startX); let newH = Math.round(p.y - dragAction.startY);
            if (newW > 10) b.w = newW; if (newH > 10) b.h = newH; b.frameWidth = b.w; b.frameHeight = b.h;
        } else if (dragAction.type === 'MOVE') { b.x = Math.round(dragAction.origX + (p.x - dragAction.startX)); b.y = Math.round(dragAction.origY + (p.y - dragAction.startY)); }
        else if (dragAction.type === 'RESIZE') {
            let dx = p.x - dragAction.startX; let dy = p.y - dragAction.startY;
            if (dragAction.handle.includes('r')) { b.w = Math.max(1, Math.round(dragAction.origW + dx)); } if (dragAction.handle.includes('b')) { b.h = Math.max(1, Math.round(dragAction.origH + dy)); }
            if (dragAction.handle.includes('l')) { b.x = Math.round(dragAction.origX + dx); b.w = Math.max(1, Math.round(dragAction.origW - dx)); } if (dragAction.handle.includes('t')) { b.y = Math.round(dragAction.origY + dy); b.h = Math.max(1, Math.round(dragAction.origH - dy)); }
            b.frameWidth = b.w; b.frameHeight = b.h;
        } dibujarContornos();
    }
});

// Deshace la acción a medias del primer dedo cuando entra un segundo (para hacer zoom sin estropear cajas)
function cancelarArrastreScan() {
    if (!isDragging || !dragAction) { isDragging = false; dragAction = null; return; }
    const b = spritesDetectados[selScanIdx];
    if (b) {
        if (dragAction.type === 'DRAW') { spritesDetectados.splice(selScanIdx, 1); selScanIdx = -1; autoRenumerar(); }
        else if (dragAction.origX !== undefined) {
            b.x = dragAction.origX; b.y = dragAction.origY;
            if (dragAction.origW !== undefined) { b.w = dragAction.origW; b.h = dragAction.origH; b.frameWidth = b.w; b.frameHeight = b.h; }
        }
    }
    isDragging = false; dragAction = null; dibujarContornos();
}

function removePointer(e) { delete activePointers[e.pointerId]; if (isDragging) { isDragging = false; dragAction = null; if (typeof actualizarDropdownFiltros === 'function') actualizarDropdownFiltros(); if (typeof window.autoSaveHistory === 'function') window.autoSaveHistory(); } }
scanWrapper?.addEventListener('pointerup', removePointer); scanWrapper?.addEventListener('pointercancel', removePointer);

function dibujarContornos() {
    if (!imgOriginal.src) return;
    try {
        const _styles = getComputedStyle(document.body);
        const _accent = _styles.getPropertyValue('--accent').trim() || '#00e5ff';
        const _accentPink = _styles.getPropertyValue('--accent-pink').trim() || '#ff0055';

        ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(imgOriginal, 0, 0); ctx.lineWidth = Math.max(1, 2 / zoomActual);
        spritesDetectados.forEach((s, idx) => {
            let isSel = (idx === selScanIdx && globalMode === 'EDIT'); ctx.strokeStyle = isSel ? _accent : (s.angle > 0 ? _accentPink : 'rgba(0, 229, 255, 0.5)');
            if (isSel) ctx.setLineDash([4 / zoomActual, 2 / zoomActual]); else ctx.setLineDash([]); ctx.strokeRect(s.x, s.y, s.w, s.h);
            if (isSel && scanToolMode === 'SELECT') {
                ctx.fillStyle = "white"; ctx.setLineDash([]); let hs = 16 / zoomActual; let hh = hs / 2;
                ctx.fillRect(s.x - hh, s.y - hh, hs, hs); ctx.fillRect(s.x + s.w - hh, s.y - hh, hs, hs); ctx.fillRect(s.x - hh, s.y + s.h - hh, hs, hs); ctx.fillRect(s.x + s.w - hh, s.y + s.h - hh, hs, hs);
                ctx.fillRect(s.x + s.w / 2 - hh, s.y - hh, hs, hs); ctx.fillRect(s.x + s.w / 2 - hh, s.y + s.h - hh, hs, hs); ctx.fillRect(s.x - hh, s.y + s.h / 2 - hh, hs, hs); ctx.fillRect(s.x + s.w - hh, s.y + s.h / 2 - hh, hs, hs);
            }
            ctx.fillStyle = isSel ? _accent : '#ffffff'; let fontSize = Math.max(12, 16 / zoomActual); ctx.font = `bold ${fontSize}px monospace`; ctx.fillText(s.name, s.x + (4 / zoomActual), s.y + fontSize);
        }); ctx.setLineDash([]);
    } catch (e) { console.error("Error al dibujar:", e); }
}

function clearAllScan() { spritesDetectados = []; selScanIdx = -1; dibujarContornos(); if (typeof renderFilasScan === "function") renderFilasScan(); }

// ==========================================
// ESCÁNER AUTOMÁTICO (preciso)
//  1. Máscara de píxeles visibles (alfa ≥ "Cortador de sombras").
//  2. Une las piezas que están a N px o menos (1-10, o el magnetismo avanzado) midiendo
//     píxel contra píxel, no cajas: dos frames vecinos cuyas cajas se enciman ya no se mezclan.
//  3. Pedacitos sueltos (brillos, gotas, chispas) se pegan al frame más cercano.
//  4. Ordena por filas (arriba → abajo) y cada fila de izquierda a derecha, con nombre por fila.
// ==========================================
const SCAN_FILA_NOMBRES = ['idle', 'singLEFT', 'singDOWN', 'singUP', 'singRIGHT', 'singLEFTmiss', 'singDOWNmiss', 'singUPmiss', 'singRIGHTmiss', 'hey', 'danceLeft', 'danceRight', 'hurt', 'dodge', 'pre-attack', 'attack'];

function scanSeparacion() {
    const s = document.getElementById('sliderUnion');
    return Math.max(0, parseInt(s && s.value, 10) || 0);
}

function marcarChipsSeparacion() {
    const n = scanSeparacion();
    document.querySelectorAll('#scanSepChips [data-sep]').forEach(b => b.classList.toggle('sel', +b.dataset.sep === n));
}

function marcarChipsMargen() {
    const p = document.getElementById('sliderPad');
    const n = parseInt(p && p.value, 10) || 0;
    document.querySelectorAll('#scanPadChips [data-pad]').forEach(b => b.classList.toggle('sel', +b.dataset.pad === n));
}

// Componentes conectados con tolerancia N: se dilata la máscara N px hacia la derecha y hacia abajo
// (dos piezas con un hueco de g ≤ N píxeles quedan unidas) y se etiqueta con 8 vecinos.
async function detectarIslasPrecisas(pixeles, w, h, umbral, N, progreso) {
    const opaco = new Uint8Array(w * h);
    for (let i = 0, j = 3; i < opaco.length; i++, j += 4) if (pixeles[j] >= umbral) opaco[i] = 1;

    let mask = opaco;
    if (N > 0) {
        // dilatación horizontal (derecha N) con ventana deslizante
        const tmp = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) {
            const o = y * w; let ultimo = -1e9;
            for (let x = 0; x < w; x++) {
                if (opaco[o + x]) ultimo = x;
                if (x - ultimo <= N) tmp[o + x] = 1;
            }
        }
        // dilatación vertical (abajo N)
        mask = new Uint8Array(w * h);
        for (let x = 0; x < w; x++) {
            let ultimo = -1e9;
            for (let y = 0, o = x; y < h; y++, o += w) {
                if (tmp[o]) ultimo = y;
                if (y - ultimo <= N) mask[o] = 1;
            }
        }
    }

    const islas = [];
    let cola = new Int32Array(1 << 16);
    let t0 = performance.now();
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i0 = y * w + x;
            if (mask[i0] !== 1) continue;
            mask[i0] = 2;
            let head = 0, tail = 0;
            cola[tail++] = i0;
            let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1, px = 0;
            while (head < tail) {
                const i = cola[head++];
                const cx = i % w, cy = (i - cx) / w;
                if (opaco[i]) {
                    px++;
                    if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
                    if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
                }
                for (let dy = -1; dy <= 1; dy++) {
                    const ny = cy + dy; if (ny < 0 || ny >= h) continue;
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = cx + dx; if (nx < 0 || nx >= w) continue;
                        const ni = ny * w + nx;
                        if (mask[ni] === 1) {
                            mask[ni] = 2;
                            if (tail >= cola.length) { const c2 = new Int32Array(cola.length * 2); c2.set(cola); cola = c2; }
                            cola[tail++] = ni;
                        }
                    }
                }
            }
            if (px > 0) islas.push({ minX, minY, maxX, maxY, px });
        }
        if (performance.now() - t0 > 60) {
            if (progreso) progreso(y / h);
            await new Promise(r => requestAnimationFrame(r));
            t0 = performance.now();
        }
    }
    return islas;
}

// Une cajas que casi se tapan por completo (una pieza dentro de otra) — no las que solo se rozan
function unirContenidas(cajas) {
    let cambio = true, guard = 0;
    while (cambio && guard++ < 20) {
        cambio = false;
        cajas.sort((a, b) => a.minX - b.minX);
        for (let i = 0; i < cajas.length; i++) {
            const a = cajas[i]; if (!a) continue;
            for (let j = i + 1; j < cajas.length; j++) {
                const b = cajas[j]; if (!b) continue;
                if (b.minX > a.maxX) break;
                const ix = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) + 1;
                const iy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) + 1;
                if (ix <= 0 || iy <= 0) continue;
                const areaA = (a.maxX - a.minX + 1) * (a.maxY - a.minY + 1);
                const areaB = (b.maxX - b.minX + 1) * (b.maxY - b.minY + 1);
                if (ix * iy >= 0.6 * Math.min(areaA, areaB)) {
                    a.minX = Math.min(a.minX, b.minX); a.maxX = Math.max(a.maxX, b.maxX);
                    a.minY = Math.min(a.minY, b.minY); a.maxY = Math.max(a.maxY, b.maxY);
                    a.px += b.px; cajas[j] = null; cambio = true;
                }
            }
        }
        cajas = cajas.filter(Boolean);
    }
    return cajas;
}

// Pedacitos (mucho más chicos que un frame normal) se pegan al frame más cercano
function pegarPedacitos(cajas, N) {
    if (cajas.length < 3) return cajas;
    const pxs = cajas.map(c => c.px).sort((a, b) => a - b);
    const med = pxs[Math.floor(pxs.length / 2)];
    const areaDe = (c) => (c.maxX - c.minX + 1) * (c.maxY - c.minY + 1);
    const areas = cajas.map(areaDe).sort((a, b) => a - b);
    const medArea = areas[Math.floor(areas.length / 2)];
    const esPedacito = (c) => c.px < med * 0.015 && areaDe(c) < medArea * 0.05;
    const grandes = cajas.filter(c => !esPedacito(c));
    if (!grandes.length) return cajas;
    const radio = Math.max(16, N * 4);
    const sueltos = [];
    for (const c of cajas) {
        if (!esPedacito(c)) continue;
        let mejor = null, md = Infinity;
        for (const g of grandes) {
            const dx = Math.max(0, g.minX - c.maxX, c.minX - g.maxX);
            const dy = Math.max(0, g.minY - c.maxY, c.minY - g.maxY);
            const d = Math.max(dx, dy);
            if (d < md) { md = d; mejor = g; }
        }
        if (mejor && md <= radio) {
            mejor.minX = Math.min(mejor.minX, c.minX); mejor.maxX = Math.max(mejor.maxX, c.maxX);
            mejor.minY = Math.min(mejor.minY, c.minY); mejor.maxY = Math.max(mejor.maxY, c.maxY);
            mejor.px += c.px;
        } else if (c.px >= 4 && c.maxX - c.minX >= 2 && c.maxY - c.minY >= 2) sueltos.push(c);
    }
    return grandes.concat(sueltos);
}

// Agrupa en filas: un frame entra a una fila si comparte al menos la mitad de su alto con ella
function agruparFilas(cajas) {
    const orden = cajas.slice().sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
    const filas = [];
    for (const c of orden) {
        let mejor = null, mejorSol = 0;
        for (const f of filas) {
            const sol = Math.min(f.y1, c.y + c.h) - Math.max(f.y0, c.y);
            const ref = Math.min(c.h, f.hMed);
            if (sol >= ref * 0.5 && sol > mejorSol) { mejor = f; mejorSol = sol; }
        }
        if (mejor) {
            mejor.items.push(c);
            mejor.y0 = Math.min(mejor.y0, c.y); mejor.y1 = Math.max(mejor.y1, c.y + c.h);
            const hs = mejor.items.map(i => i.h).sort((a, b) => a - b);
            mejor.hMed = hs[Math.floor(hs.length / 2)];
        } else filas.push({ items: [c], y0: c.y, y1: c.y + c.h, hMed: c.h });
    }
    filas.sort((a, b) => a.y0 - b.y0);
    filas.forEach(f => f.items.sort((a, b) => a.x - b.x));
    return filas;
}

function nombreFilaPorDefecto(i, total) {
    const base = (document.getElementById('txtScanPrefix') || {}).value;
    const pref = (base || '').trim();
    if (pref) return total > 1 ? `${pref}${i + 1}` : pref;
    return `fila${i + 1}`;
}

function aplicarNombresScan() {
    const modo = (document.getElementById('selScanNaming') || {}).value || 'rows';
    const filas = Math.max(0, ...spritesDetectados.map(s => (s._fila || 0) + 1));
    if (!window.scanFilaNombres) window.scanFilaNombres = [];
    spritesDetectados.forEach(s => {
        const f = s._fila || 0;
        const nom = modo === 'single'
            ? (((document.getElementById('txtScanPrefix') || {}).value || '').trim() || 'frame_')
            : (window.scanFilaNombres[f] || nombreFilaPorDefecto(f, filas));
        let limpio = nom.replace(/[<>&"]/g, '_');
        if (/\d$/.test(limpio)) limpio += '_';   // "fila1" -> "fila1_0000" (el número de fila no se confunde con el del frame)
        s.name = limpio + '0000';
    });
    autoRenumerar();
    renderFilasScan();
    dibujarContornos();
    if (typeof actualizarDropdownFiltros === 'function') actualizarDropdownFiltros();
    if (typeof renderTimelineSecuenciador === 'function') renderTimelineSecuenciador();
    if (typeof window.autoSaveHistory === 'function') window.autoSaveHistory();
}

function renderFilasScan() {
    const box = document.getElementById('scanRowsPanel');
    if (!box) return;
    const modo = (document.getElementById('selScanNaming') || {}).value || 'rows';
    const conFila = spritesDetectados.filter(s => s._fila !== undefined);
    if (!conFila.length || modo !== 'rows') { box.style.display = 'none'; box.innerHTML = ''; return; }
    const n = Math.max(...conFila.map(s => s._fila)) + 1;
    const cuenta = new Array(n).fill(0);
    conFila.forEach(s => cuenta[s._fila]++);
    if (!window.scanFilaNombres) window.scanFilaNombres = [];
    const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const nombreDeFila = (i) => { const s = conFila.find(q => q._fila === i); return s ? s.name.replace(/\d+$/, '').replace(/(\d)_$/, '$1') : nombreFilaPorDefecto(i, n); };
    box.style.display = '';
    box.innerHTML = `<div class="scan-rows-head"><b>${n} fila${n > 1 ? 's' : ''} detectada${n > 1 ? 's' : ''}</b><small>Cada fila es una animación (de izquierda a derecha). Ponle su nombre:</small></div>` +
        `<datalist id="scanNombresFNF">${SCAN_FILA_NOMBRES.map(x => `<option value="${x}">`).join('')}</datalist>` +
        Array.from({ length: n }, (_, i) => `<label class="scan-row"><span class="scan-row-n">${i + 1}</span>` +
            `<input type="text" list="scanNombresFNF" data-fila="${i}" value="${esc(nombreDeFila(i))}" spellcheck="false">` +
            `<small>${cuenta[i]} frame${cuenta[i] === 1 ? '' : 's'}</small></label>`).join('');
}

document.getElementById('btnProcesar')?.addEventListener('click', () => {
    showLoader("EJECUTANDO ESCANER", "Iniciando escaner...");

    setTimeout(async () => {
        try {
            ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(imgOriginal, 0, 0);
            const w = canvas.width, h = canvas.height;
            const pixeles = ctx.getImageData(0, 0, w, h).data;
            const umbralAlpha = parseInt(document.getElementById('sliderCorte').value, 10) || 1;
            const N = scanSeparacion();
            const txt = document.getElementById('globalLoaderText');
            const progreso = (p) => {
                if (txt) txt.innerHTML = `<div style="font-size:0.9rem; color:#aaa; margin-bottom:5px;">Analizando Imagen...</div><div style="font-size:2.5rem; font-weight:900; color:var(--accent); text-shadow: 0 0 10px rgba(0,229,255,0.5);">${Math.floor(p * 100)}%</div><div style="font-size:0.8rem; color:#ff4d88; margin-top:5px;">Separando frames (une piezas a ${N} px o menos).</div>`;
            };
            progreso(0);
            let cajas = await detectarIslasPrecisas(pixeles, w, h, umbralAlpha, N, progreso);
            cajas = unirContenidas(cajas);
            const chkPed = document.getElementById('chkScanSpecks');
            if (!chkPed || chkPed.checked) cajas = pegarPedacitos(cajas, N);
            cajas = unirContenidas(cajas);
            cajas = cajas.filter(c => c.px >= 4 && (c.maxX - c.minX) >= 2 && (c.maxY - c.minY) >= 2);

            const pad = parseInt(document.getElementById('sliderPad').value, 10) || 0;
            const frames = cajas.map(isla => {
                const x0 = Math.max(0, isla.minX - pad), x1 = Math.min(w - 1, isla.maxX + pad);
                const y0 = Math.max(0, isla.minY - pad), y1 = Math.min(h - 1, isla.maxY + pad);
                const fw = x1 - x0 + 1, fh = y1 - y0 + 1;
                return { name: 'frame_0000', x: x0, y: y0, w: fw, h: fh, frameX: 0, frameY: 0, frameWidth: fw, frameHeight: fh, angle: 0 };
            });
            const filas = agruparFilas(frames);
            spritesDetectados = [];
            filas.forEach((f, i) => f.items.forEach(s => { s._fila = i; spritesDetectados.push(s); }));
            window.scanFilaNombres = [];
            selScanIdx = -1;
            aplicarNombresScan();
            if (window.UI) window.UI.log('ok', `Escáner: ${spritesDetectados.length} frames en ${filas.length} fila${filas.length === 1 ? '' : 's'} (piezas unidas a ${N} px o menos, margen ${pad} px).`);
            finalizarCargaGeneral('SCAN');
        } catch (error) {
            console.error("Error en el motor:", error);
            ocultarCargaGlobal();
            alert("❌ Hubo un error de cálculo procesando los datos. Detalle: " + error.message);
        }
    }, 150);
});

// ==========================================
// IMPORTAR IMÁGENES SUELTAS O UN .ZIP
//  Cada imagen es un frame; su nombre de archivo es el nombre del frame
//  (idle0003.png -> idle0003; carpeta "idle/0003.png" -> idle0003).
//  Se recorta el espacio vacío guardando frameX/frameY para que la animación no se mueva,
//  los frames idénticos se reutilizan y se arma un spritesheet listo para el XML.
// ==========================================
function ordenNatural(a, b) { return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }

async function leerSueltas(files) {
    const out = [];
    const esImg = (n) => /\.(png|jpe?g|webp|gif|bmp)$/i.test(n);
    for (const f of files) {
        if (/\.zip$/i.test(f.name)) {
            if (typeof JSZip === 'undefined') throw new Error('No se pudo abrir el .zip (falta JSZip).');
            const zip = await JSZip.loadAsync(f);
            const entries = Object.values(zip.files).filter(e => !e.dir && esImg(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name));
            for (const e of entries) out.push({ ruta: e.name, blob: await e.async('blob') });
        } else if (esImg(f.name)) out.push({ ruta: f.webkitRelativePath || f.name, blob: f });
    }
    out.sort((a, b) => ordenNatural(a.ruta, b.ruta));
    return out;
}

function nombreDeRuta(ruta) {
    const partes = ruta.split('/');
    let base = partes.pop().replace(/\.[^.]+$/, '');
    const carpeta = partes.length ? partes[partes.length - 1] : '';
    if (/^\d+$/.test(base) && carpeta) base = carpeta + base;   // idle/0001.png -> idle0001
    return base.replace(/[<>&"]/g, '_').trim() || 'frame';
}

async function importarSueltas(files) {
    mostrarCargaGlobal('Leyendo imágenes...');
    try {
        const lista = await leerSueltas(files);
        if (!lista.length) { ocultarCargaGlobal(); alert('❌ No encontré imágenes (PNG/JPG/WEBP) en lo que subiste.'); return; }
        const frames = [];
        const unicos = [];
        const porHash = new Map();
        for (let i = 0; i < lista.length; i++) {
            if (i % 8 === 0) { showLoader('IMPORTANDO', `Recortando ${i + 1} / ${lista.length}...`); await new Promise(r => setTimeout(r, 0)); }
            const bmp = await createImageBitmap(lista[i].blob);
            const W = bmp.width, H = bmp.height;
            const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
            const g = cv.getContext('2d', { willReadFrequently: true });
            g.drawImage(bmp, 0, 0); bmp.close && bmp.close();
            const d = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer);
            let x0 = W, y0 = H, x1 = -1, y1 = -1;
            for (let y = 0; y < H; y++) for (let x = 0, o = y * W; x < W; x++) if (d[o + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
            const tw = x1 - x0 + 1, th = y1 - y0 + 1;
            const t = document.createElement('canvas'); t.width = tw; t.height = th;
            const tg = t.getContext('2d', { willReadFrequently: true });
            tg.drawImage(cv, x0, y0, tw, th, 0, 0, tw, th);
            const td = new Uint32Array(tg.getImageData(0, 0, tw, th).data.buffer);
            let h1 = 0x811c9dc5 ^ tw, h2 = th;
            for (let k = 0; k < td.length; k++) { const v = td[k] >>> 24 ? td[k] : 0; h1 = Math.imul(h1 ^ v, 16777619); h2 = (Math.imul(h2 + v, 2246822519) ^ (h2 >>> 13)) >>> 0; }
            const clave = tw + 'x' + th + ':' + (h1 >>> 0) + ':' + h2;
            let u = -1;
            for (const c of (porHash.get(clave) || [])) {
                const o = unicos[c].data; let igual = o.length === td.length;
                for (let k = 0; igual && k < td.length; k++) if ((o[k] >>> 24 ? o[k] : 0) !== (td[k] >>> 24 ? td[k] : 0)) igual = false;
                if (igual) { u = c; break; }
            }
            if (u < 0) { u = unicos.length; unicos.push({ canvas: t, w: tw, h: th, data: td }); porHash.set(clave, (porHash.get(clave) || []).concat(u)); }
            frames.push({ name: nombreDeRuta(lista[i].ruta), u, left: x0, top: y0, w: tw, h: th, W, H });
        }

        // Empaquetado por estantes (de mayor a menor alto) en una hoja casi cuadrada
        const PAD = 2;
        const area = unicos.reduce((s, q) => s + (q.w + PAD) * (q.h + PAD), 0);
        const ancho = Math.max(Math.max(...unicos.map(q => q.w)), Math.ceil(Math.sqrt(area) * 1.1));
        const orden = unicos.map((q, i) => i).sort((a, b) => unicos[b].h - unicos[a].h);
        let x = 0, y = 0, altoFila = 0, W = 0;
        const pos = new Array(unicos.length);
        for (const i of orden) {
            const q = unicos[i];
            if (x > 0 && x + q.w > ancho) { x = 0; y += altoFila + PAD; altoFila = 0; }
            pos[i] = { x, y };
            x += q.w + PAD; altoFila = Math.max(altoFila, q.h); W = Math.max(W, x - PAD);
        }
        const H = y + altoFila;
        if (W > 16384 || H > 16384) throw new Error(`La hoja quedaría de ${W}×${H} px (máximo 16384). Sube menos imágenes o más pequeñas.`);
        const hoja = document.createElement('canvas'); hoja.width = Math.max(1, W); hoja.height = Math.max(1, H);
        const hg = hoja.getContext('2d');
        unicos.forEach((q, i) => hg.drawImage(q.canvas, pos[i].x, pos[i].y));
        const blob = await new Promise(r => hoja.toBlob(r, 'image/png'));
        const nombreZip = files.length === 1 && /\.zip$/i.test(files[0].name) ? files[0].name.replace(/\.zip$/i, '') : (frames[0].name.replace(/\d+$/, '') || 'sueltas');
        const file = new File([blob], nombreZip + '.png', { type: 'image/png' });

        loadMainImage(file, () => {
            spritesDetectados = frames.map(f => ({
                name: f.name, x: pos[f.u].x, y: pos[f.u].y, w: f.w, h: f.h,
                frameX: -f.left, frameY: -f.top, frameWidth: f.W, frameHeight: f.H, angle: 0
            }));
            // Nombres al estilo Sparrow: prefijo + 4 dígitos (idle1 -> idle0000 en orden)
            autoRenumerar();
            window.spritesOriginales = spritesDetectados.map(s => ({ ...s }));
            let btn = document.getElementById('btnProcesar'); if (btn) btn.style.display = 'flex';
            renderFilasScan();
            const anims = new Set(spritesDetectados.map(s => s.name.replace(/\d+$/, ''))).size;
            if (window.UI) window.UI.log('ok', `Imágenes sueltas: ${frames.length} frames (${anims} animación${anims === 1 ? '' : 'es'}), ${unicos.length} únicos, hoja de ${hoja.width}×${hoja.height} px.`);
            if (window.UI) window.UI.toast(`✓ ${frames.length} imágenes importadas como frames`, 'ok');
            finalizarCargaGeneral('SCAN');
        });
    } catch (e) {
        console.error(e);
        ocultarCargaGlobal();
        alert('❌ No se pudieron importar las imágenes: ' + (e && e.message ? e.message : e));
    }
}

(function initScanExtras() {
    const chips = document.getElementById('scanSepChips');
    if (chips) chips.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sep]'); if (!b) return;
        const s = document.getElementById('sliderUnion'); s.value = b.dataset.sep;
        document.getElementById('valUnion').textContent = s.value;
        marcarChipsSeparacion();
    });
    const padChips = document.getElementById('scanPadChips');
    if (padChips) padChips.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pad]'); if (!b) return;
        const s = document.getElementById('sliderPad'); s.value = b.dataset.pad;
        document.getElementById('valPad').textContent = s.value;
        marcarChipsMargen();
    });
    document.getElementById('sliderUnion')?.addEventListener('input', marcarChipsSeparacion);
    document.getElementById('sliderPad')?.addEventListener('input', marcarChipsMargen);
    document.getElementById('selScanNaming')?.addEventListener('change', () => { if (spritesDetectados.some(s => s._fila !== undefined)) aplicarNombresScan(); else renderFilasScan(); });
    document.getElementById('txtScanPrefix')?.addEventListener('change', () => { window.scanFilaNombres = []; if (spritesDetectados.some(s => s._fila !== undefined)) aplicarNombresScan(); });
    document.getElementById('scanRowsPanel')?.addEventListener('change', (e) => {
        const inp = e.target.closest('[data-fila]'); if (!inp) return;
        if (!window.scanFilaNombres) window.scanFilaNombres = [];
        window.scanFilaNombres[+inp.dataset.fila] = inp.value.trim() || nombreFilaPorDefecto(+inp.dataset.fila, 2);
        aplicarNombresScan();
    });
    document.getElementById('scanLooseInput')?.addEventListener('change', (e) => {
        const files = [...(e.target.files || [])];
        e.target.value = '';
        if (files.length) importarSueltas(files);
    });
    marcarChipsSeparacion();
    marcarChipsMargen();
})();

function autoFitSelected() {
    if (selScanIdx === -1 || !imgOriginal.src) { alert("❌ Primero usa el botón Seleccionar y toca un cuadro."); return; }
    let b = spritesDetectados[selScanIdx]; let umbralAlpha = parseInt(document.getElementById('sliderCorte').value);
    ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(imgOriginal, 0, 0);
    const w = canvas.width; const h = canvas.height; const imgData = ctx.getImageData(0, 0, w, h).data;
    let minX = b.x + b.w, maxX = b.x, minY = b.y + b.h, maxY = b.y; let found = false;
    let startX = Math.max(0, b.x - 2); let endX = Math.min(w, b.x + b.w + 2); let startY = Math.max(0, b.y - 2); let endY = Math.min(h, b.y + b.h + 2);
    for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) { let alpha = imgData[(y * w + x) * 4 + 3]; if (alpha >= umbralAlpha) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; found = true; } }
    }
    if (found) { b.x = minX; b.y = minY; b.w = maxX - minX + 1; b.h = maxY - minY + 1; b.frameWidth = b.w; b.frameHeight = b.h; dibujarContornos(); }
    else { alert("❌ No se encontró ningun dibujo dentro."); dibujarContornos(); }
}
