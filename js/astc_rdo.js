// =====================================================================
//  COMPRESOR ASTC · OPTIMIZAR SIN CAMBIAR BLOQUES (RDO)
//  Un .astc mide siempre 16 bytes por bloque: con la misma resolución y el mismo bloque,
//  el archivo pesa lo mismo. Lo que sí se puede bajar es lo que ocupa dentro de un ZIP/APK:
//  aquí los bloques casi iguales a uno cercano se vuelven copias exactas (y las zonas lisas o
//  transparentes, bloques de color fijo), así la compresión del ZIP los guarda casi gratis.
//  La resolución, el tamaño de bloque y el XML no cambian.
// =====================================================================
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const toast = (m, t, ms) => { if (window.UI) window.UI.toast(m, t || 'info', ms); };
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const WINDOW = 2047;    // bloques hacia atrás que alcanza el ZIP (32 KB / 16 bytes)

    function fmt(b) {
        if (!b) return '0 B';
        if (b < 1024) return b + ' B';
        if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB';
        return (b / 1024 / 1024).toFixed(2) + ' MB';
    }

    // ------------------------------------------------------------------ motor
    function analyze(bytes) {
        const h = window.ASTCEngine.parseHeader(bytes);
        if ((h.blockZ || 1) > 1 || (h.depth || 1) > 1) throw new Error('Las texturas 3D no se pueden optimizar aquí.');
        const W = h.width, H = h.height, bw = h.blockX, bh = h.blockY;
        const nbx = Math.ceil(W / bw), nby = Math.ceil(H / bh), n = nbx * nby;
        if (bytes.length < 16 + n * 16) throw new Error('El archivo está incompleto: faltan bloques.');
        const rgba = window.ASTCEngine.decodeAstc(bytes).rgba;   // filas invertidas: fila del archivo y -> H-1-y
        const P = bw * bh;
        const full = new Uint8Array(n);
        const mean = new Float32Array(n * 4);
        const maxA = new Uint8Array(n);
        // desplazamiento de cada píxel dentro del bloque (relativo a la esquina del bloque en rgba)
        const rel = new Int32Array(P);
        for (let dy = 0, k = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++, k++) rel[k] = (-dy * W + dx) * 4;
        const base = new Int32Array(n);
        for (let b = 0; b < n; b++) {
            const x0 = (b % nbx) * bw, y0 = Math.floor(b / nbx) * bh;
            full[b] = (x0 + bw <= W && y0 + bh <= H) ? 1 : 0;
            base[b] = ((H - 1 - y0) * W + x0) * 4;
            if (!full[b]) continue;
            let r = 0, g = 0, bl = 0, a = 0, ma = 0;
            for (let k = 0; k < P; k++) {
                const o = base[b] + rel[k], al = rgba[o + 3];
                r += rgba[o] * al; g += rgba[o + 1] * al; bl += rgba[o + 2] * al; a += al;
                if (al > ma) ma = al;
            }
            const inv = a ? 1 / a : 0;
            mean[b * 4] = r * inv; mean[b * 4 + 1] = g * inv; mean[b * 4 + 2] = bl * inv; mean[b * 4 + 3] = a / P;
            maxA[b] = ma;
        }
        return { bytes, h, W, H, bw, bh, nbx, nby, n, P, rgba, full, mean, maxA, rel, base };
    }

    // Umbrales por nivel (0 = sin pérdida visible)
    function limits(level) {
        const L = Math.max(0, Math.min(100, level));
        const rms = L * 0.2;                     // 0 .. 20 de error medio
        return { mse: rms * rms, maxd: L ? 8 + L * 0.7 : 0.5, quant: L >= 25 ? 1 + Math.floor((L - 25) / 15) : 1 };
    }

    function constBlock(r, g, b, a) {
        const v = (x) => Math.round(Math.max(0, Math.min(255, x))) * 257;
        const R = v(r), G = v(g), B = v(b), A = v(a);
        return [0xFC, 0xFD, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, R & 255, R >> 8, G & 255, G >> 8, B & 255, B >> 8, A & 255, A >> 8];
    }

    async function optimize(ctx, level, progress) {
        const { n, P, rgba, full, mean, maxA, rel, base, nbx } = ctx;
        const lim = limits(level);
        const out = new Uint8Array(ctx.bytes);
        const root = new Int32Array(n);              // bloque original cuyos píxeles tiene ahora cada bloque (-1 = color fijo)
        const cst = new Float32Array(n * 4);         // color fijo, si root = -1
        for (let i = 0; i < n; i++) root[i] = i;
        const mru = [];                              // posiciones recientes de patrones distintos
        const lastPos = new Map();                   // patrón (root o 'c'+color) -> última posición donde aparece
        const limSse = lim.mse * P;
        let reused = 0, constant = 0, transparent = 0;

        // error del bloque i (píxeles originales) contra los píxeles efectivos de j
        function errBlock(i, j) {
            const rj = root[j];
            const bi = base[i];
            let sse = 0;
            if (rj < 0) {
                const c0 = cst[j * 4], c1 = cst[j * 4 + 1], c2 = cst[j * 4 + 2], c3 = cst[j * 4 + 3];
                for (let k = 0; k < P; k++) {
                    const o = bi + rel[k], a1 = rgba[o + 3];
                    const w = Math.max(a1, c3) / 255;
                    const dr = (rgba[o] - c0) * w, dg = (rgba[o + 1] - c1) * w, db = (rgba[o + 2] - c2) * w, da = a1 - c3;
                    if (dr > lim.maxd || dr < -lim.maxd || dg > lim.maxd || dg < -lim.maxd || db > lim.maxd || db < -lim.maxd || da > lim.maxd || da < -lim.maxd) return Infinity;
                    sse += dr * dr + dg * dg + db * db + da * da * 1.5;
                    if (sse > limSse) return Infinity;
                }
                return sse;
            }
            const bj = base[rj];
            for (let k = 0; k < P; k++) {
                const o = bi + rel[k], q = bj + rel[k];
                const a1 = rgba[o + 3], a2 = rgba[q + 3];
                const w = (a1 > a2 ? a1 : a2) / 255;
                const dr = (rgba[o] - rgba[q]) * w, dg = (rgba[o + 1] - rgba[q + 1]) * w, db = (rgba[o + 2] - rgba[q + 2]) * w, da = a1 - a2;
                if (dr > lim.maxd || dr < -lim.maxd || dg > lim.maxd || dg < -lim.maxd || db > lim.maxd || db < -lim.maxd || da > lim.maxd || da < -lim.maxd) return Infinity;
                sse += dr * dr + dg * dg + db * db + da * da * 1.5;
                if (sse > limSse) return Infinity;
            }
            return sse;
        }
        // descarte rápido por color medio
        function far(i, j) {
            const rj = root[j];
            const m = rj < 0 ? cst : mean, o = (rj < 0 ? j : rj) * 4, p = i * 4;
            const wa = Math.max(mean[p + 3], m[o + 3]) / 255;
            const dr = (mean[p] - m[o]) * wa, dg = (mean[p + 1] - m[o + 1]) * wa, db = (mean[p + 2] - m[o + 2]) * wa, da = mean[p + 3] - m[o + 3];
            return dr * dr + dg * dg + db * db + da * da > lim.mse * 4 + 6;
        }
        const keyOf = (j) => root[j] >= 0 ? root[j] : 'c' + cst[j * 4] + ',' + cst[j * 4 + 1] + ',' + cst[j * 4 + 2] + ',' + cst[j * 4 + 3];
        function remember(i) {
            const k = keyOf(i);
            const prev = lastPos.get(k);
            lastPos.set(k, i);
            if (prev !== undefined) { const at = mru.indexOf(prev); if (at >= 0) mru.splice(at, 1); }
            mru.unshift(i);
            if (mru.length > 64) mru.pop();
        }
        const orig = ctx.bytes;
        const differs = (i) => { const o = 16 + i * 16; for (let k = 0; k < 16; k++) if (out[o + k] !== orig[o + k]) return true; return false; };
        function copyFrom(i, j) {
            out.copyWithin(16 + i * 16, 16 + j * 16, 16 + j * 16 + 16);
            root[i] = root[j];
            if (root[j] < 0) for (let c = 0; c < 4; c++) cst[i * 4 + c] = cst[j * 4 + c];
        }

        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
            if (full[i]) {
                let best = -1, bestErr = Infinity;
                const x = i % nbx;
                const cand = [];
                if (x > 0) cand.push(i - 1);
                if (i >= nbx) { cand.push(i - nbx); if (x > 0) cand.push(i - nbx - 1); if (x < nbx - 1) cand.push(i - nbx + 1); }
                if (x > 1) cand.push(i - 2);
                for (const j of mru) cand.push(j);
                for (const j of cand) {
                    if (j < 0 || i - j > WINDOW || !full[j]) continue;
                    if (root[j] === i) continue;
                    if (far(i, j)) continue;
                    const e = errBlock(i, j);
                    if (e < bestErr) { bestErr = e; best = j; if (e === 0) break; }
                }
                if (best >= 0) {
                    copyFrom(i, best); if (differs(i)) reused++;
                } else {
                    // ¿bloque liso o transparente? -> color fijo
                    const p = i * 4;
                    let r = mean[p], g = mean[p + 1], b = mean[p + 2], a = mean[p + 3];
                    if (maxA[i] === 0) { r = g = b = a = 0; }
                    else if (lim.quant > 1) { const q = lim.quant; r = Math.round(r / q) * q; g = Math.round(g / q) * q; b = Math.round(b / q) * q; }
                    root[i] = -1;
                    cst[p] = Math.round(Math.min(255, r)); cst[p + 1] = Math.round(Math.min(255, g)); cst[p + 2] = Math.round(Math.min(255, b)); cst[p + 3] = Math.round(Math.min(255, a));
                    if (errBlock(i, i) <= limSse) {
                        out.set(constBlock(cst[p], cst[p + 1], cst[p + 2], cst[p + 3]), 16 + i * 16);
                        if (differs(i)) { if (maxA[i] === 0) transparent++; else constant++; }
                    } else root[i] = i;
                }
                remember(i);
            }
            if ((i & 4095) === 4095) {
                if (progress) progress(i / n);
                if (performance.now() - t0 > 30) await sleep(0);
            }
        }
        return { bytes: out, reused, constant, transparent, changed: reused + constant + transparent };
    }

    async function deflateSize(bytes) {
        if (typeof CompressionStream !== 'undefined') {
            const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
            const buf = await new Response(cs).arrayBuffer();
            return buf.byteLength;
        }
        if (typeof JSZip !== 'undefined') {
            const z = new JSZip(); z.file('t.astc', bytes);
            const b = await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
            return b.length;
        }
        return bytes.length;
    }

    // Calidad del resultado (PSNR ponderado por alpha, contra el original decodificado)
    function quality(ctx, outBytes) {
        const a = ctx.rgba, b = window.ASTCEngine.decodeAstc(outBytes).rgba;
        let sse = 0, cnt = 0;
        for (let o = 0; o < a.length; o += 4) {
            const w = Math.max(a[o + 3], b[o + 3]) / 255;
            if (!w) continue;
            const dr = (a[o] - b[o]) * w, dg = (a[o + 1] - b[o + 1]) * w, db = (a[o + 2] - b[o + 2]) * w, da = a[o + 3] - b[o + 3];
            sse += dr * dr + dg * dg + db * db + da * da; cnt += 4;
        }
        const mse = cnt ? sse / cnt : 0;
        return { psnr: mse ? 10 * Math.log10(255 * 255 / mse) : Infinity, rgba: b };
    }

    window.AstcRDO = { analyze, optimize, deflateSize, quality, limits };

    // ------------------------------------------------------------------ interfaz
    const R = { file: null, ctx: null, zip0: 0, result: null, level: 35, busy: false, prev: null, orig: null };

    function rgbaToCanvas(rgba, W, H) {
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d');
        const id = g.createImageData(W, H); id.data.set(rgba); g.putImageData(id, 0, 0);
        const f = document.createElement('canvas'); f.width = W; f.height = H;
        const fg = f.getContext('2d'); fg.translate(0, H); fg.scale(1, -1); fg.drawImage(c, 0, 0);
        return f;
    }

    function paint(src) {
        const cv = $('rdoPreview'); if (!cv || !src) return;
        const k = Math.min(1, 1024 / Math.max(src.width, src.height));
        cv.width = Math.max(1, Math.round(src.width * k)); cv.height = Math.max(1, Math.round(src.height * k));
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.clearRect(0, 0, cv.width, cv.height); g.drawImage(src, 0, 0, cv.width, cv.height);
    }

    function setLevel(v) {
        R.level = Math.max(0, Math.min(100, Math.round(v)));
        $('rdoLevel').value = R.level;
        $('rdoLevelVal').textContent = R.level;
        const t = R.level === 0 ? 'Sin pérdida visible: solo limpia bloques transparentes y copias idénticas.'
            : R.level <= 25 ? 'Muy suave: la diferencia no se nota.'
                : R.level <= 50 ? 'Recomendado: buen ahorro y se ve igual en el juego.'
                    : R.level <= 75 ? 'Fuerte: más ahorro, puede notarse en degradados.'
                        : 'Máximo: el mayor ahorro, con pérdida visible en detalles finos.';
        $('rdoLevelHint').textContent = t;
        document.querySelectorAll('#rdoPresets [data-lv]').forEach(b => b.classList.toggle('sel', +b.dataset.lv === R.level));
    }

    async function load(file) {
        R.file = file; R.result = null; R.ctx = null;
        $('rdoResults').style.display = 'none';
        $('btnRdoDownload').style.display = 'none'; $('btnRdoZip').style.display = 'none';
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            R.ctx = analyze(bytes);
            $('astcRdoWorkspace').style.display = '';
            R.zip0 = await deflateSize(bytes);
            R.orig = rgbaToCanvas(R.ctx.rgba, R.ctx.W, R.ctx.H);
            paint(R.orig);
            $('rdoAstc0').textContent = fmt(bytes.length);
            $('rdoZip0').textContent = fmt(R.zip0);
            $('rdoInfo').innerHTML = `<b>${R.ctx.W}×${R.ctx.H}</b> · bloque <b>${R.ctx.bw}×${R.ctx.bh}</b> · ${R.ctx.n.toLocaleString()} bloques. Dentro de un ZIP hoy pesa <b>${fmt(R.zip0)}</b>.`;
        } catch (e) {
            R.ctx = null;
            $('rdoInfo').textContent = 'No se pudo analizar: ' + e.message;
        }
    }

    async function run() {
        if (!R.ctx || R.busy) { if (!R.ctx) toast('Primero sube una textura .astc.', 'warn'); return; }
        R.busy = true;
        const btn = $('btnRdoRun'); btn.disabled = true;
        if (typeof mostrarCargaGlobal === 'function') mostrarCargaGlobal('Optimizando bloques...');
        const lt = $('globalLoaderText');
        try {
            await sleep(40);
            const t0 = performance.now();
            const res = await optimize(R.ctx, R.level, (p) => { if (lt) lt.textContent = `Optimizando bloques... ${Math.round(p * 100)}%`; });
            if (lt) lt.textContent = 'Midiendo el peso dentro del ZIP...';
            await sleep(10);
            const zip1 = await deflateSize(res.bytes);
            const q = quality(R.ctx, res.bytes);
            R.result = Object.assign(res, { zip1, psnr: q.psnr });
            R.prev = rgbaToCanvas(q.rgba, R.ctx.W, R.ctx.H);
            paint(R.prev);
            const pct = R.zip0 ? (1 - zip1 / R.zip0) * 100 : 0;
            $('rdoAstc1').textContent = fmt(res.bytes.length);
            $('rdoZip1').textContent = fmt(zip1);
            $('rdoSave').textContent = (pct > 0 ? '-' : '') + Math.abs(pct).toFixed(1) + '%';
            $('rdoBlocks').textContent = `${(res.changed / R.ctx.n * 100).toFixed(1)}%`;
            const ps = q.psnr === Infinity ? '∞' : q.psnr.toFixed(1);
            const qtxt = q.psnr === Infinity ? 'idéntica' : q.psnr >= 45 ? 'excelente' : q.psnr >= 38 ? 'muy buena' : q.psnr >= 32 ? 'buena' : 'se nota';
            $('rdoQuality').textContent = `${ps} dB · ${qtxt}`;
            $('rdoSummary').innerHTML = `Dentro del ZIP/APK: <b>${fmt(R.zip0)} → ${fmt(zip1)}</b> (${pct > 0 ? 'ahorras ' + fmt(R.zip0 - zip1) : 'sin ahorro'}). `
                + `${res.reused.toLocaleString()} bloques reutilizados, ${res.constant.toLocaleString()} lisos, ${res.transparent.toLocaleString()} transparentes. `
                + `El .astc sigue midiendo ${fmt(res.bytes.length)}, con la misma resolución y bloque ${R.ctx.bw}×${R.ctx.bh}: tu XML sirve igual. `
                + `(${((performance.now() - t0) / 1000).toFixed(1)} s)`;
            $('rdoResults').style.display = '';
            $('btnRdoDownload').style.display = ''; $('btnRdoZip').style.display = '';
            if (pct < 3 && R.level < 60) toast('Esta textura ya estaba muy comprimida. Prueba un nivel más alto si quieres más ahorro.', 'info', 6000);
        } catch (e) {
            console.error(e);
            toast('No se pudo optimizar: ' + e.message, 'err');
        } finally {
            R.busy = false; btn.disabled = false;
            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
        }
    }

    function download(asZip) {
        if (!R.result) return;
        const name = (R.file ? R.file.name : 'textura.astc').replace(/\.[^.]+$/, '');
        const go = (blob, fn) => {
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        };
        if (!asZip) { go(new Blob([R.result.bytes], { type: 'application/octet-stream' }), name + '.astc'); return; }
        if (typeof JSZip === 'undefined') { toast('No se pudo cargar el creador de ZIP.', 'err'); return; }
        const z = new JSZip(); z.file(name + '.astc', R.result.bytes);
        z.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 } }).then(b => go(b, name + '_astc.zip'));
    }

    function setMode(m) {
        document.querySelectorAll('#astcModeSwitch [data-mode]').forEach(b => b.classList.toggle('sel', b.dataset.mode === m));
        document.body.classList.toggle('astc-mode-rdo', m === 'rdo');
        try { localStorage.setItem('astc_cmp_mode', m); } catch (e) { /* */ }
    }

    function init() {
        if (!$('astcRdoWorkspace')) return;
        setLevel(R.level);
        $('rdoLevel').addEventListener('input', () => setLevel(+$('rdoLevel').value));
        document.querySelectorAll('#rdoPresets [data-lv]').forEach(b => b.addEventListener('click', () => setLevel(+b.dataset.lv)));
        $('btnRdoRun').addEventListener('click', run);
        $('btnRdoDownload').addEventListener('click', () => download(false));
        $('btnRdoZip').addEventListener('click', () => download(true));
        const hold = $('btnRdoCompare');
        const show = (o) => { if (R.result) paint(o ? R.orig : R.prev); };
        hold.addEventListener('pointerdown', (e) => { e.preventDefault(); show(true); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => hold.addEventListener(ev, () => show(false)));
        document.querySelectorAll('#astcModeSwitch [data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
        let m = 'rdo'; try { m = localStorage.getItem('astc_cmp_mode') || 'rdo'; } catch (e) { /* */ }
        setMode(m);
        // el mismo archivo que sube la página principal
        const inp = $('astcCompressUpload');
        if (inp) inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; if (f) setTimeout(() => load(f), 50); });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
