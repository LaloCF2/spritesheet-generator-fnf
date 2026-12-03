/**
 * ASTC to PNG Converter & Inspector
 * Spritesheet Generator FNF'
 */

(function () {
    'use strict';

    let currentAstcFile = null;
    let currentDecoded = null;
    let currentZoom = 1.0;
    let bgMode = 'checker'; // 'checker', 'black', 'white'

    const fileInput = document.getElementById('astcFileInput');
    const uploadBtn = document.getElementById('btnUploadAstc');
    const previewContainer = document.getElementById('astcPreviewContainer');
    const previewBox = document.getElementById('previewBox');
    const previewCanvas = document.getElementById('previewCanvas');
    const statsContainer = document.getElementById('astcStatsContainer');
    const btnDownloadPng = document.getElementById('btnDownloadPng');
    const btnZoomIn = document.getElementById('btnZoomIn');
    const btnZoomOut = document.getElementById('btnZoomOut');
    const btnZoomReset = document.getElementById('btnZoomReset');
    const zoomLabel = document.getElementById('zoomLabel');
    const btnBgChecker = document.getElementById('btnBgChecker');
    const btnBgBlack = document.getElementById('btnBgBlack');
    const btnBgWhite = document.getElementById('btnBgWhite');

    function formatBytes(bytes) {
        if (!bytes || bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    function setZoom(newZoom) {
        currentZoom = Math.max(0.02, Math.min(8.0, newZoom));
        if (previewCanvas && previewCanvas.width) {
            // Tamaño real en layout (no transform) para que el scroll del visor sea correcto
            previewCanvas.style.transform = 'none';
            previewCanvas.style.width = Math.max(1, Math.round(previewCanvas.width * currentZoom)) + 'px';
            previewCanvas.style.height = Math.max(1, Math.round(previewCanvas.height * currentZoom)) + 'px';
            previewCanvas.style.imageRendering = currentZoom >= 1 ? 'pixelated' : 'auto';
        }
        if (zoomLabel) {
            zoomLabel.textContent = `${Math.round(currentZoom * 100)}%`;
        }
    }

    // Zoom que hace caber la textura completa (ancho y alto) en el visor cuadrado
    function zoomParaAjustar() {
        if (!previewCanvas || !previewCanvas.width || !previewBox) return 1;
        const cs = getComputedStyle(previewBox);
        const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
        const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const w = (previewBox.clientWidth || 600) - padX;
        const h = (previewBox.clientHeight || 600) - padY;
        const z = Math.min(1, w / previewCanvas.width, h / previewCanvas.height);
        return z > 0 ? z : 1;
    }

    // Zoom manteniendo fijo el punto (cx, cy) del visor
    function zoomEnPunto(nuevo, cx, cy) {
        if (!previewBox) return setZoom(nuevo);
        const antes = currentZoom;
        const sx = previewBox.scrollLeft + cx, sy = previewBox.scrollTop + cy;
        setZoom(nuevo);
        const k = currentZoom / antes;
        previewBox.scrollLeft = sx * k - cx;
        previewBox.scrollTop = sy * k - cy;
    }

    function setBgMode(mode) {
        bgMode = mode;
        if (!previewBox) return;
        previewBox.classList.remove('bg-checker', 'bg-black', 'bg-white');
        if (mode === 'black') {
            previewBox.classList.add('bg-black');
        } else if (mode === 'white') {
            previewBox.classList.add('bg-white');
        } else {
            previewBox.classList.add('bg-checker');
        }

        [btnBgChecker, btnBgBlack, btnBgWhite].forEach(btn => {
            if (btn) btn.classList.remove('active');
        });
        if (mode === 'checker' && btnBgChecker) btnBgChecker.classList.add('active');
        if (mode === 'black' && btnBgBlack) btnBgBlack.classList.add('active');
        if (mode === 'white' && btnBgWhite) btnBgWhite.classList.add('active');
    }

    async function processAstcFile(file, data) {
        if (typeof mostrarCargaGlobal === 'function') {
            mostrarCargaGlobal("Decodificando textura ASTC con WebAssembly...");
        }

        try {
            await new Promise(r => setTimeout(r, 60)); // Yield to paint loader

            const bytes = data.bytes;
            const decoded = window.ASTCEngine.astcToCanvas(bytes);
            currentDecoded = decoded;
            currentAstcFile = file;

            // Render to preview canvas
            previewCanvas.width = decoded.width;
            previewCanvas.height = decoded.height;
            const ctx = previewCanvas.getContext('2d');
            ctx.clearRect(0, 0, decoded.width, decoded.height);
            ctx.drawImage(decoded.canvas, 0, 0);

            // Calculate auto zoom to fit nicely
            if (previewContainer) previewContainer.style.display = 'block';
            setZoom(zoomParaAjustar());

            // Populate metadata stats
            const header = decoded.header;
            const bpp = (128 / (header.blockX * header.blockY)).toFixed(2);

            document.getElementById('statResolution').textContent = `${decoded.width} × ${decoded.height} px`;
            document.getElementById('statBlockSize').textContent = `${header.blockX} × ${header.blockY}`;
            document.getElementById('statBitrate').textContent = `${bpp} bpp`;
            document.getElementById('statFileSize').textContent = formatBytes(file.size);
            document.getElementById('statBlocksCount').textContent = `${header.totalBlocks || Math.ceil(decoded.width / header.blockX) * Math.ceil(decoded.height / header.blockY)}`;

            if (previewContainer) previewContainer.style.display = 'block';
            if (statsContainer) statsContainer.style.display = 'grid';

            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
        } catch (err) {
            console.error("Error decodificando ASTC:", err);
            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
            alert("❌ Ocurrió un error al decodificar el archivo ASTC: " + err.message);
        }
    }

    if (fileInput) {
        fileInput.addEventListener('change', async (e) => {
            await window.validateAndProcessFile(e.target, 'astc', {
                onSuccess: (file, data) => {
                    processAstcFile(file, data);
                },
                onError: () => {
                    if (previewContainer) previewContainer.style.display = 'none';
                    if (statsContainer) statsContainer.style.display = 'none';
                    currentDecoded = null;
                    currentAstcFile = null;
                }
            });
        });
    }

    if (btnDownloadPng) {
        btnDownloadPng.addEventListener('click', () => {
            if (!currentDecoded || !currentDecoded.canvas) {
                alert("❌ No hay ninguna imagen decodificada para descargar.");
                return;
            }
            const baseName = currentAstcFile ? currentAstcFile.name.replace(/\.[^/.]+$/, "") : "textura_astc";
            const downloadName = baseName + ".png";

            currentDecoded.canvas.toBlob((blob) => {
                if (!blob) {
                    alert("Error al generar PNG.");
                    return;
                }
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = downloadName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 4000);
            }, 'image/png');
        });
    }

    // Zoom controls
    const centro = () => [previewBox ? previewBox.clientWidth / 2 : 0, previewBox ? previewBox.clientHeight / 2 : 0];
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => zoomEnPunto(currentZoom * 1.25, ...centro()));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => zoomEnPunto(currentZoom / 1.25, ...centro()));
    // "Ajustar": cabe completa en la caja; si ya está ajustada, alterna a 100% (pixel real)
    if (btnZoomReset) btnZoomReset.addEventListener('click', () => {
        const fit = zoomParaAjustar();
        setZoom(Math.abs(currentZoom - fit) < 0.001 ? 1.0 : fit);
    });

    if (previewBox) {
        // Rueda del ratón / pinch del touchpad: zoom suave hacia el cursor
        previewBox.addEventListener('wheel', (e) => {
            if (!currentDecoded) return;
            e.preventDefault();
            const r = previewBox.getBoundingClientRect();
            const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
            zoomEnPunto(currentZoom * factor, e.clientX - r.left, e.clientY - r.top);
        }, { passive: false });
        previewBox.addEventListener('dblclick', () => { if (currentDecoded) setZoom(zoomParaAjustar()); });

        // Arrastrar para desplazarse por la textura
        let pan = null;
        previewBox.addEventListener('pointerdown', (e) => {
            if (!currentDecoded || e.pointerType === 'touch') return;
            pan = { x: e.clientX, y: e.clientY, sl: previewBox.scrollLeft, st: previewBox.scrollTop };
            previewBox.setPointerCapture(e.pointerId);
            previewBox.style.cursor = 'grabbing';
        });
        previewBox.addEventListener('pointermove', (e) => {
            if (!pan) return;
            previewBox.scrollLeft = pan.sl - (e.clientX - pan.x);
            previewBox.scrollTop = pan.st - (e.clientY - pan.y);
        });
        const finPan = () => { pan = null; previewBox.style.cursor = ''; };
        previewBox.addEventListener('pointerup', finPan);
        previewBox.addEventListener('pointercancel', finPan);
    }

    // Background toggle controls
    if (btnBgChecker) btnBgChecker.addEventListener('click', () => setBgMode('checker'));
    if (btnBgBlack) btnBgBlack.addEventListener('click', () => setBgMode('black'));
    if (btnBgWhite) btnBgWhite.addEventListener('click', () => setBgMode('white'));

    // Manual orientation flip controls
    const btnFlipV = document.getElementById('btnFlipV');
    const btnFlipH = document.getElementById('btnFlipH');
    if (btnFlipV) {
        btnFlipV.addEventListener('click', () => {
            if (!currentDecoded || !currentDecoded.canvas) return;
            currentDecoded.canvas = window.ASTCEngine.flipCanvasVertical(currentDecoded.canvas);
            const ctx = previewCanvas.getContext('2d');
            ctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
            ctx.drawImage(currentDecoded.canvas, 0, 0);
        });
    }
    if (btnFlipH) {
        btnFlipH.addEventListener('click', () => {
            if (!currentDecoded || !currentDecoded.canvas) return;
            currentDecoded.canvas = window.ASTCEngine.flipCanvasHorizontal(currentDecoded.canvas);
            const ctx = previewCanvas.getContext('2d');
            ctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
            ctx.drawImage(currentDecoded.canvas, 0, 0);
        });
    }

    // Drag and drop support
    window.addEventListener('dragover', (e) => {
        e.preventDefault();
        const overlay = document.getElementById('dragOverlay');
        if (overlay) overlay.style.display = 'flex';
    });

    window.addEventListener('dragleave', (e) => {
        if (e.relatedTarget === null) {
            const overlay = document.getElementById('dragOverlay');
            if (overlay) overlay.style.display = 'none';
        }
    });

    window.dropHandledByPage = true;   // esta página maneja sola lo que se suelta
    window.addEventListener('drop', (e) => {
        e.preventDefault();
        const overlay = document.getElementById('dragOverlay');
        if (overlay) overlay.style.display = 'none';

        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const file = e.dataTransfer.files[0];
            fileInput.files = e.dataTransfer.files;
            fileInput.dispatchEvent(new Event('change'));
        }
    });

})();
