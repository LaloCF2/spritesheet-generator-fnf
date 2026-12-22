// ==========================================================================
//  CONVERSOR ANIMATE ATLAS (v3)
//  Adobe Animate Texture Atlas (Animation.json + spritemap) -> Sparrow / Atlas
//
//  · Lee los dos formatos de Animation.json (comprimido AN/TL/L... y el largo
//    ANIMATION/TIMELINE/LAYERS...), matrices M3D/MX, varios spritemaps,
//    sprites rotados, máscaras (capas recortadas) y efectos de color.
//  · Animaciones por etiquetas, por símbolos o según el character.json.
//  · Editor: mover animaciones completas o partes del personaje (símbolos /
//    sprites), ocultarlas, en una animación o en todas.
//  · Exportación optimizada: resolución, recorte, frames repetidos
//    reutilizados, empaquetado compacto y compresión PNG (PNGOptimizer).
// ==========================================================================

(function () {
    'use strict';

    window.dropHandledByPage = true;   // esta página maneja sola lo que se suelta

    // ---------------------------------------------------------------- utilidades
    const $ = (id) => document.getElementById(id);
    const arr = (v) => v == null ? [] : (Array.isArray(v) ? v : [v]);
    const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const escXml = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const fmtBytes = (b) => b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : (b / 1024).toFixed(1) + ' KB';
    const baseName = (n) => String(n || '').split(/[\\/]/).pop();
    const stripExt = (n) => baseName(n).replace(/\.[^.]+$/, '');

    // Lee una clave probando varios nombres (formato comprimido y largo) y, si no, sin distinguir mayúsculas
    function K(o, ...names) {
        if (!o || typeof o !== 'object') return undefined;
        for (const n of names) if (o[n] !== undefined) return o[n];
        const low = names.map(n => n.toLowerCase());
        for (const k of Object.keys(o)) if (low.includes(k.toLowerCase())) return o[k];
        return undefined;
    }

    // Matrices afines [a, b, c, d, tx, ty]  (x' = a x + c y + tx ; y' = b x + d y + ty)
    const I = [1, 0, 0, 1, 0, 0];
    const mul = (m, n) => [
        m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
        m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
        m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
    ];
    const tr = (x, y) => [1, 0, 0, 1, x, y];
    const sc = (s) => [s, 0, 0, s, 0, 0];
    const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    const inv = (m) => {
        const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
        const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
        return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
    };

    // ------------------------------------------------------------------ estado
    const S = {
        anim: null,           // { name, file, raw }
        maps: [],             // [{ jsonName, json, pngName, png(File), img }]
        looseJson: [],        // spritemap.json sin imagen todavía
        loosePng: [],         // png sin json todavía
        char: null,           // { name, file, json }
        model: null,          // Animation.json normalizado
        sprites: new Map(),   // nombre -> { canvas, w, h }
        anims: [],            // animaciones a exportar
        source: 'auto',
        sel: 0,               // animación en la vista previa
        frame: 0,
        playing: true,
        edits: { parts: {}, anims: {}, frames: {}, offs: {} },  // ediciones guardadas por clave
        editAnim: 0, editFrame: 0, editMode: 'part', selPart: null,
        editView: null,
        lastExport: null
    };
    window.AtlasState = S;   // útil para depurar desde la consola

    // ====================================================================
    //  NORMALIZACIÓN DE Animation.json
    // ====================================================================
    function matrixOf(o) {
        let m = K(o, 'M3D', 'Matrix3D');
        if (m) {
            if (Array.isArray(m)) return [num(m[0], 1), num(m[1], 0), num(m[4], 0), num(m[5], 1), num(m[12], 0), num(m[13], 0)];
            return [num(m.m00, 1), num(m.m01, 0), num(m.m10, 0), num(m.m11, 1), num(m.m30, 0), num(m.m31, 0)];
        }
        m = K(o, 'MX', 'Matrix');
        if (m) {
            if (Array.isArray(m)) return [num(m[0], 1), num(m[1], 0), num(m[2], 0), num(m[3], 1), num(m[4], 0), num(m[5], 0)];
            return [num(m.a, 1), num(m.b, 0), num(m.c, 0), num(m.d, 1), num(m.tx, 0), num(m.ty, 0)];
        }
        return I.slice();
    }

    function hexRgb(h) {
        const s = String(h || '#000000').replace('#', '');
        const v = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s, 16) || 0;
        return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    }

    // Efecto de color -> { m:[r,g,b,a] multiplicadores, o:[r,g,b,a] desplazamientos }
    function colorOf(o) {
        const c = K(o, 'C', 'color');
        if (!c || typeof c !== 'object') return null;
        const mode = String(K(c, 'M', 'mode') || '');
        if (mode === 'CA' || /^alpha$/i.test(mode)) {
            return { m: [1, 1, 1, num(K(c, 'AM', 'alphaMultiplier'), 1)], o: [0, 0, 0, 0] };
        }
        if (mode === 'CBRT' || /^brightness$/i.test(mode)) {
            const b = num(K(c, 'BRT', 'brightness'), 0);
            return b > 0 ? { m: [1 - b, 1 - b, 1 - b, 1], o: [255 * b, 255 * b, 255 * b, 0] } : { m: [1 + b, 1 + b, 1 + b, 1], o: [0, 0, 0, 0] };
        }
        if (mode === 'T' || /^tint$/i.test(mode)) {
            const t = num(K(c, 'TM', 'tintMultiplier'), 0); const rgb = hexRgb(K(c, 'TC', 'tintColor'));
            return { m: [1 - t, 1 - t, 1 - t, 1], o: [rgb[0] * t, rgb[1] * t, rgb[2] * t, 0] };
        }
        if (mode === 'AD' || /^advanced$/i.test(mode)) {
            return {
                m: [num(K(c, 'RM', 'RedMultiplier'), 1), num(K(c, 'GM', 'greenMultiplier'), 1), num(K(c, 'BM', 'blueMultiplier'), 1), num(K(c, 'AM', 'alphaMultiplier'), 1)],
                o: [num(K(c, 'RO', 'redOffset'), 0), num(K(c, 'GO', 'greenOffset'), 0), num(K(c, 'BO', 'blueOffset'), 0), num(K(c, 'AO', 'AlphaOffset'), 0)]
            };
        }
        return null;
    }

    // padre ∘ hijo  (primero se aplica el hijo)
    function mixColor(p, c) {
        if (!c) return p; if (!p) return c;
        return { m: [0, 1, 2, 3].map(i => c.m[i] * p.m[i]), o: [0, 1, 2, 3].map(i => c.o[i] * p.m[i] + p.o[i]) };
    }
    const colorIsAlphaOnly = (c) => !c || (c.m[0] === 1 && c.m[1] === 1 && c.m[2] === 1 && !c.o[0] && !c.o[1] && !c.o[2] && !c.o[3]);

    function normLoop(v) {
        const s = String(v || 'LP').toLowerCase();
        if (s === 'po' || s.startsWith('playonce') || s === 'play once') return 'PO';
        if (s === 'sf' || s.startsWith('singleframe') || s === 'single frame') return 'SF';
        return 'LP';
    }

    function normEl(e) {
        const si = K(e, 'SI', 'SYMBOL_Instance');
        if (si) {
            return {
                k: 'sym', name: String(K(si, 'SN', 'SYMBOL_name') || ''), inst: K(si, 'IN', 'Instance_Name') || '',
                ff: Math.max(0, Math.floor(num(K(si, 'FF', 'firstFrame'), 0))), lp: normLoop(K(si, 'LP', 'loop')),
                m: matrixOf(si), c: colorOf(si)
            };
        }
        const asi = K(e, 'ASI', 'ATLAS_SPRITE_instance');
        if (asi) return { k: 'spr', name: String(K(asi, 'N', 'name')), m: matrixOf(asi) };
        return null;
    }

    function normTimeline(tl) {
        const layers = arr(K(tl, 'L', 'LAYERS')).map(l => {
            const type = String(K(l, 'LT', 'Layer_type') || '');
            return {
                name: String(K(l, 'LN', 'Layer_name') || ''),
                mask: /^(clp|clipper)$/i.test(type),
                clippedBy: K(l, 'Clpb', 'Clipped_by') || null,
                frames: arr(K(l, 'FR', 'Frames')).map(fr => ({
                    i: Math.max(0, Math.floor(num(K(fr, 'I', 'index'), 0))),
                    du: Math.max(1, Math.floor(num(K(fr, 'DU', 'duration'), 1))),
                    label: K(fr, 'N', 'name') || null,
                    els: arr(K(fr, 'E', 'elements')).map(normEl).filter(Boolean)
                })).sort((a, b) => a.i - b.i)
            };
        });
        let dur = 1;
        layers.forEach(l => l.frames.forEach(f => { dur = Math.max(dur, f.i + f.du); }));
        // orden de pintado (de abajo hacia arriba) con las capas recortadas agrupadas en su máscara
        const order = [], groups = new Map();
        for (let i = layers.length - 1; i >= 0; i--) {
            const L = layers[i];
            if (L.clippedBy) { if (!groups.has(L.clippedBy)) groups.set(L.clippedBy, []); groups.get(L.clippedBy).push(L); continue; }
            if (L.mask) { order.push({ mask: L, layers: groups.get(L.name) || [] }); continue; }
            order.push({ layer: L });
        }
        // capas recortadas cuya máscara no existe: se pintan normal
        const masks = new Set(layers.filter(l => l.mask).map(l => l.name));
        groups.forEach((ls, name) => { if (!masks.has(name)) ls.forEach(L => order.push({ layer: L })); });
        return { layers, dur, order };
    }

    function buildModel(raw) {
        const an = K(raw, 'AN', 'ANIMATION');
        if (!an) throw new Error('No es un Animation.json de Adobe Animate.');
        const symbols = new Map();
        const sd = K(raw, 'SD', 'SYMBOL_DICTIONARY');
        arr(sd && K(sd, 'S', 'Symbols')).forEach(s => {
            const name = String(K(s, 'SN', 'SYMBOL_name') || '');
            if (name) symbols.set(name, normTimeline(K(s, 'TL', 'TIMELINE') || {}));
        });
        const md = K(raw, 'MD', 'metadata');
        return {
            name: String(K(an, 'N', 'name') || ''),
            sn: String(K(an, 'SN', 'SYMBOL_name') || ''),
            main: normTimeline(K(an, 'TL', 'TIMELINE') || {}),
            symbols,
            fps: num(md && K(md, 'FRT', 'framerate'), 24)
        };
    }

    // Fotograma clave de una capa que cubre el frame f
    function keyAt(layer, f) {
        const fr = layer.frames;
        for (let i = fr.length - 1; i >= 0; i--) { if (fr[i].i <= f) return (f < fr[i].i + fr[i].du) ? fr[i] : null; }
        return null;
    }

    // ====================================================================
    //  RECORRIDO / RENDER
    //  visit(sprite, matriz, color, cadena de partes) por cada sprite visible
    // ====================================================================
    // ctx: { animId, visit, mask(groupFn) } — la cadena son claves 'S:nombre' / 'B:nombre'
    function walkTimeline(tl, f, M, col, chain, ctx, depth) {
        if (!tl || depth > 64) return;
        for (const item of tl.order) {
            if (item.layer) walkLayer(item.layer, f, M, col, chain, ctx, depth);
            else if (ctx.maskGroup) ctx.maskGroup(
                () => item.layers.forEach(L => walkLayer(L, f, M, col, chain, ctx, depth)),
                () => walkLayer(item.mask, f, M, null, chain, ctx, depth));
            else item.layers.forEach(L => walkLayer(L, f, M, col, chain, ctx, depth));
        }
    }

    function walkLayer(L, f, M, col, chain, ctx, depth) {
        const kf = keyAt(L, f);
        if (!kf) return;
        for (const el of kf.els) {
            const key = (el.k === 'sym' ? 'S:' : 'B:') + el.name;
            const ov = partEdit(ctx.animId, key);
            if (ov && ov.hidden && !ctx.ignoreHidden) continue;
            let Mp = M;
            if (ov && (ov.dx || ov.dy)) Mp = mul(tr(ov.dx || 0, ov.dy || 0), M);   // desplazamiento en coordenadas del personaje
            const Me = mul(Mp, el.m);
            const ch = chain.concat(key);
            if (el.k === 'spr') { ctx.visit(el.name, Me, col, ch); continue; }
            const sym = S.model.symbols.get(el.name);
            if (!sym) continue;
            const t = f - kf.i;
            let inner;
            if (el.lp === 'SF') inner = el.ff;
            else if (el.lp === 'PO') inner = Math.min(el.ff + t, sym.dur - 1);
            else inner = (el.ff + t) % sym.dur;
            walkTimeline(sym, inner, Me, mixColor(col, el.c), ch, ctx, depth + 1);
        }
    }

    // Recorre un frame de una animación (raíz: etiqueta/linea principal o símbolo)
    function walkAnimFrame(anim, k, M, ctx) {
        const off = animEdit(anim.id);
        const fo = ctx.pos !== undefined ? frameOff(anim, ctx.pos) : { dx: 0, dy: 0 };
        const root = mul(M, tr(off.dx + fo.dx, off.dy + fo.dy));
        ctx.animId = anim.id;
        if (anim.src.type === 'symbol') {
            const sym = S.model.symbols.get(anim.src.ref);
            if (sym) walkTimeline(sym, Math.min(sym.dur - 1, anim.src.start + k), root, null, ['S:' + anim.src.ref], ctx, 0);
        } else {
            walkTimeline(S.model.main, anim.src.start + k, root, null, [], ctx, 0);
        }
    }

    // Caja que ocupa un frame (en coordenadas del personaje x escala)
    function frameBounds(anim, k, M, pos) {
        const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        walkAnimFrame(anim, k, M, {
            pos,
            visit: (name, Ms) => {
                const sp = S.sprites.get(name); if (!sp) return;
                for (const [x, y] of [[0, 0], [sp.w, 0], [0, sp.h], [sp.w, sp.h]]) {
                    const p = apply(Ms, x, y);
                    if (p[0] < b.x0) b.x0 = p[0]; if (p[0] > b.x1) b.x1 = p[0];
                    if (p[1] < b.y0) b.y0 = p[1]; if (p[1] > b.y1) b.y1 = p[1];
                }
            }
        });
        return b.x0 === Infinity ? null : b;
    }

    function animBounds(anim, M) {
        let u = null;
        const n = animLength(anim);
        for (let k = 0; k < n; k++) {
            const b = frameBounds(anim, frameIndex(anim, k), M, k);
            if (!b) continue;
            if (!u) u = { ...b };
            else { u.x0 = Math.min(u.x0, b.x0); u.y0 = Math.min(u.y0, b.y0); u.x1 = Math.max(u.x1, b.x1); u.y1 = Math.max(u.y1, b.y1); }
        }
        return u;
    }

    // Sprite con efecto de color (cache)
    const tintCache = new Map();
    function tinted(name, sp, c) {
        const key = name + '|' + c.m.map(v => v.toFixed(3)).join(',') + '|' + c.o.map(v => v.toFixed(1)).join(',');
        let cv = tintCache.get(key);
        if (cv) return cv;
        cv = document.createElement('canvas'); cv.width = sp.w; cv.height = sp.h;
        const x = cv.getContext('2d', { willReadFrequently: true });
        x.drawImage(sp.canvas, 0, 0);
        const id = x.getImageData(0, 0, sp.w, sp.h), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) continue;
            d[i] = d[i] * c.m[0] + c.o[0]; d[i + 1] = d[i + 1] * c.m[1] + c.o[1];
            d[i + 2] = d[i + 2] * c.m[2] + c.o[2]; d[i + 3] = d[i + 3] * c.m[3] + c.o[3];
        }
        x.putImageData(id, 0, 0);
        if (tintCache.size > 600) tintCache.clear();
        tintCache.set(key, cv);
        return cv;
    }

    // Pinta un frame en ctx2d con la matriz base B. Devuelve los sprites pintados (para seleccionar partes)
    function renderFrame(g, anim, k, B, opts = {}) {
        const hits = [];
        const stack = [g];
        const cur = () => stack[stack.length - 1];
        walkAnimFrame(anim, k, B, {
            pos: opts.pos,
            visit: (name, Ms, col, chain) => {
                const sp = S.sprites.get(name); if (!sp) return;
                const c = cur();
                c.setTransform(Ms[0], Ms[1], Ms[2], Ms[3], Ms[4], Ms[5]);
                if (colorIsAlphaOnly(col)) {
                    const a = col ? Math.max(0, Math.min(1, col.m[3])) : 1;
                    if (a <= 0) return;
                    c.globalAlpha = a;
                    c.drawImage(sp.canvas, 0, 0);
                    c.globalAlpha = 1;
                } else {
                    c.drawImage(tinted(name, sp, col), 0, 0);
                }
                if (opts.hits) hits.push({ name, M: Ms, w: sp.w, h: sp.h, chain });
            },
            maskGroup: (drawContent, drawMask) => {
                const base = cur().canvas;
                const mk = () => { const cv = document.createElement('canvas'); cv.width = base.width; cv.height = base.height; const x = cv.getContext('2d'); x.imageSmoothingEnabled = g.imageSmoothingEnabled; x.imageSmoothingQuality = 'high'; return x; };
                const content = mk(); stack.push(content); drawContent(); stack.pop();
                const mask = mk(); stack.push(mask); drawMask(); stack.pop();
                content.setTransform(1, 0, 0, 1, 0, 0);
                content.globalCompositeOperation = 'destination-in';
                content.drawImage(mask.canvas, 0, 0);
                const c = cur(); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(content.canvas, 0, 0); c.restore();
            }
        });
        g.setTransform(1, 0, 0, 1, 0, 0);
        return hits;
    }

    // ====================================================================
    //  ANIMACIONES
    // ====================================================================
    function baseLength(a) { return a.indices && a.indices.length ? a.indices.length : a.src.len; }
    function baseIndex(a, k) {
        if (a.indices && a.indices.length) return Math.max(0, Math.min(a.src.len - 1, a.indices[k] | 0));
        return k;
    }
    function animLength(a) { const seq = frameSeq(a); return seq && seq.length ? seq.length : baseLength(a); }
    function frameIndex(a, k) {
        const seq = frameSeq(a);
        if (seq && seq.length) { const e = seq[Math.max(0, Math.min(seq.length - 1, k))]; return Math.max(0, Math.min(a.src.len - 1, e.f | 0)); }
        return baseIndex(a, k);
    }

    function labelsOf(model) {
        const out = [], seen = new Set();
        model.main.layers.forEach(L => L.frames.forEach(fr => {
            if (!fr.label) return;
            const key = fr.label + '@' + fr.i;
            if (seen.has(key)) return; seen.add(key);
            out.push({ name: String(fr.label), start: fr.i, len: fr.du });
        }));
        return out.sort((a, b) => a.start - b.start);
    }

    function topSymbols(model) {
        const names = [];
        model.main.layers.forEach(L => L.frames.forEach(fr => fr.els.forEach(e => {
            if (e.k === 'sym' && model.symbols.has(e.name) && !names.includes(e.name)) names.push(e.name);
        })));
        return names;
    }

    let animSeq = 0;
    function mkAnim(name, src, extra = {}) {
        return Object.assign({ id: 'a' + (++animSeq), name, src, include: true, fps: S.model.fps || 24, loop: false, indices: null, psych: null }, extra);
    }

    function charAnims() {
        const j = S.char && S.char.json;
        if (!j || !Array.isArray(j.animations)) return [];
        const labels = labelsOf(S.model);
        const out = [];
        j.animations.forEach(a => {
            const vslice = a.prefix !== undefined && a.anim === undefined;
            const ref = String(vslice ? a.prefix : (a.name !== undefined ? a.name : a.anim));
            const gameName = String(vslice ? a.name : a.anim);
            const sym = S.model.symbols.get(ref);
            const lab = labels.find(l => l.name === ref);
            let src = null;
            if (vslice && lab) src = { type: 'label', ref, start: lab.start, len: lab.len };
            else if (sym) src = { type: 'symbol', ref, start: 0, len: sym.dur };
            else if (lab) src = { type: 'label', ref, start: lab.start, len: lab.len };
            if (!src) return;
            const idx = arr(vslice ? a.frameIndices : a.indices).map(n => parseInt(n, 10)).filter(n => Number.isFinite(n));
            out.push(mkAnim(gameName || ref, src, {
                fps: num(vslice ? a.frameRate : a.fps, S.model.fps || 24),
                loop: !!(vslice ? a.looped : a.loop),
                indices: idx.length ? idx : null,
                psych: { raw: a, vslice }
            }));
        });
        return out;
    }

    function buildAnims() {
        const m = S.model;
        let src = S.source;
        const labels = labelsOf(m);
        const fromChar = charAnims();
        if (src === 'auto') src = fromChar.length ? 'char' : (labels.length ? 'labels' : 'symbols');
        let list = [];
        if (src === 'char') list = fromChar;
        else if (src === 'labels') list = labels.map(l => mkAnim(l.name, { type: 'label', ref: l.name, start: l.start, len: l.len }));
        else {
            const tops = topSymbols(m);
            const names = tops.length ? tops.concat([...m.symbols.keys()].filter(n => !tops.includes(n))) : [...m.symbols.keys()];
            list = names.map(n => mkAnim(n, { type: 'symbol', ref: n, start: 0, len: m.symbols.get(n).dur }, { include: tops.length ? tops.includes(n) : true }));
        }
        if (!list.length) list = [mkAnim(m.name || 'anim', { type: 'main', ref: '', start: 0, len: m.main.dur })];
        // conserva lo que el usuario ya cambió en la lista (por nombre de origen)
        const prev = new Map(S.anims.map(a => [a.src.type + ':' + a.src.ref + ':' + (a.psych ? a.name : ''), a]));
        list.forEach(a => {
            const p = prev.get(a.src.type + ':' + a.src.ref + ':' + (a.psych ? a.name : ''));
            if (p) { a.id = p.id; a.include = p.include; a.fps = p.fps; a.loop = p.loop; a.name = p.name; }
        });
        S.anims = list;
        S.sel = Math.min(S.sel, list.length - 1);
        S.editAnim = Math.min(S.editAnim, list.length - 1);
        if (S.sel < 0) S.sel = 0;
        if (S.editAnim < 0) S.editAnim = 0;
    }

    // ---------------------------------------------------------------- ediciones
    function animEdit(id) { const e = S.edits.anims[id] || S.edits.anims[animKeyById(id)]; return e || { dx: 0, dy: 0 }; }
    function animKeyById(id) { const a = S.anims.find(x => x.id === id); return a ? 'n:' + a.src.type + ':' + a.src.ref + ':' + a.name : id; }
    function setAnimEdit(anim, dx, dy) {
        const k = 'n:' + anim.src.type + ':' + anim.src.ref + ':' + anim.name;
        if (!dx && !dy) delete S.edits.anims[k]; else S.edits.anims[k] = { dx, dy };
        delete S.edits.anims[anim.id];
    }
    function partEdit(animId, key) {
        const p = S.edits.parts;
        const local = animId ? p[animKeyById(animId) + '|' + key] : null;
        const all = p['*|' + key];
        if (!local) return all || null;
        if (!all) return local;
        return { dx: (all.dx || 0) + (local.dx || 0), dy: (all.dy || 0) + (local.dy || 0), hidden: all.hidden || local.hidden };
    }
    function partStoreKey(scope, anim, key) { return (scope === 'all' ? '*' : 'n:' + anim.src.type + ':' + anim.src.ref + ':' + anim.name) + '|' + key; }
    function getPartRaw(scope, anim, key) { return S.edits.parts[partStoreKey(scope, anim, key)] || { dx: 0, dy: 0, hidden: false }; }
    function setPartRaw(scope, anim, key, v) {
        const k = partStoreKey(scope, anim, key);
        if (!v.dx && !v.dy && !v.hidden) delete S.edits.parts[k]; else S.edits.parts[k] = { dx: v.dx || 0, dy: v.dy || 0, hidden: !!v.hidden };
    }
    const hasEdits = () => Object.keys(S.edits.parts).length > 0 || Object.keys(S.edits.anims).length > 0 || Object.keys(S.edits.frames || {}).length > 0;
    const animKey = (a) => 'n:' + a.src.type + ':' + a.src.ref + ':' + a.name;
    function normEdits(e) {
        e = e || {};
        return { parts: e.parts || {}, anims: e.anims || {}, frames: e.frames || {}, offs: e.offs || {} };
    }

    // Secuencia de frames editada en el Afinador: [{ f: frame de origen, dx, dy }]
    function frameSeq(a) { return a && S.edits.frames ? S.edits.frames[animKey(a)] || null : null; }
    function ensureSeq(a) {
        let seq = frameSeq(a);
        if (!seq) {
            const n = baseLength(a);
            seq = Array.from({ length: n }, (_, k) => ({ f: baseIndex(a, k), dx: 0, dy: 0 }));
            S.edits.frames[animKey(a)] = seq;
        }
        return seq;
    }
    function frameOff(a, k) {
        const seq = frameSeq(a);
        const e = seq && seq[k];
        return e ? { dx: e.dx || 0, dy: e.dy || 0 } : { dx: 0, dy: 0 };
    }
    // Offset del JSON (Psych "offsets"): el editado o el que traía el character.json
    function jsonOffset(a) {
        const o = S.edits.offs && S.edits.offs[animKey(a)];
        if (o) return [o[0] || 0, o[1] || 0];
        const raw = a.psych && a.psych.raw;
        const v = raw && Array.isArray(raw.offsets) ? raw.offsets : null;
        return v ? [Number(v[0]) || 0, Number(v[1]) || 0] : [0, 0];
    }

    // ====================================================================
    //  CARGA DE ARCHIVOS
    // ====================================================================
    function readText(f) { return f.text ? f.text() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(f); }); }
    async function loadImage(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.decoding = 'async';
            await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('No se pudo leer la imagen ' + file.name)); img.src = url; });
            return img;
        } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    function parseJson(txt) { return JSON.parse(String(txt).replace(/^﻿/, '')); }

    function classifyJson(j) {
        if (K(j, 'AN', 'ANIMATION')) return 'anim';
        if ((j.ATLAS && (j.ATLAS.SPRITES || j.ATLAS.sprites)) || j.frames) return 'map';
        if (Array.isArray(j.animations)) return 'char';
        return null;
    }

    async function expandZip(file) {
        if (typeof JSZip === 'undefined') throw new Error('No se pudo cargar el lector de ZIP (revisa tu conexión).');
        const zip = await JSZip.loadAsync(file);
        const out = [];
        const entries = Object.values(zip.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|\.)/.test(e.name) && /\.(json|png|zip)$/i.test(e.name) && window.Importador.sano(file, e.name));
        for (const e of entries) {
            Carga.avance(entries.indexOf(e), entries.length, { unidad: 'archivos', detalle: 'Sacando ' + e.name });
            const blob = await e.async('blob');
            out.push(new File([blob], baseName(e.name), { type: /\.png$/i.test(e.name) ? 'image/png' : 'application/json' }));
        }
        return out;
    }

    // Recibe cualquier mezcla de archivos y los acomoda. force: 'anim'|'map'|'png'|'char'
    async function ingest(files, force) {
        const list = [];
        for (const f of files) {
            if (/\.zip$/i.test(f.name)) list.push(...await expandZip(f));
            else list.push(f);
        }
        const problems = [];
        for (const f of list) {
            try {
                if (/\.png$/i.test(f.name) || (f.type || '').startsWith('image/')) {
                    if (force && force !== 'png') { problems.push(`${f.name}: se esperaba un .json`); continue; }
                    S.loosePng = S.loosePng.filter(p => p.name !== f.name).concat(f);
                    continue;
                }
                const j = parseJson(await readText(f));
                let kind = classifyJson(j);
                if (force === 'char') kind = 'char';
                if (force && force !== 'char' && kind !== force) { problems.push(`${f.name}: no parece un ${force === 'anim' ? 'Animation.json' : 'spritemap.json'}`); continue; }
                if (kind === 'anim') S.anim = { name: f.name, file: f, raw: j };
                else if (kind === 'map') S.looseJson = S.looseJson.filter(p => p.name !== f.name).concat({ name: f.name, file: f, json: j });
                else if (kind === 'char') S.char = { name: f.name, file: f, json: j };
                else problems.push(`${f.name}: no se reconoce el tipo de JSON`);
            } catch (e) {
                problems.push(`${f.name}: ${e.message}`);
            }
        }
        await pairMaps();
        if (problems.length && window.UI) problems.forEach(p => window.UI.log('warn', 'Atlas · ' + p));
        await rebuild();
        return problems;
    }

    // Empareja cada spritemap.json con su imagen (meta.image, mismo nombre o por orden)
    async function pairMaps() {
        const pngs = S.loosePng.slice();
        const jsons = S.looseJson.slice();
        const take = (pred) => { const i = pngs.findIndex(pred); return i >= 0 ? pngs.splice(i, 1)[0] : null; };
        const pairs = [];
        for (const j of jsons) {
            const meta = j.json.meta || {};
            const want = baseName(meta.image || '').toLowerCase();
            let png = want ? take(p => p.name.toLowerCase() === want) : null;
            if (!png) png = take(p => stripExt(p.name).toLowerCase() === stripExt(j.name).toLowerCase());
            pairs.push({ j, png });
        }
        // los que quedaron sin pareja: por orden
        pairs.filter(p => !p.png).forEach(p => { if (pngs.length) p.png = pngs.shift(); });
        for (const p of pairs) {
            if (!p.png) continue;
            const exists = S.maps.find(m => m.jsonName === p.j.name);
            const img = await loadImage(p.png);
            const entry = { jsonName: p.j.name, json: p.j.json, pngName: p.png.name, png: p.png, jsonFile: p.j.file, img };
            if (exists) Object.assign(exists, entry); else S.maps.push(entry);
            S.looseJson = S.looseJson.filter(x => x !== p.j);
            S.loosePng = S.loosePng.filter(x => x !== p.png);
        }
        // un PNG suelto con un único spritemap ya emparejado = reemplazo de su imagen
        if (S.loosePng.length && !S.looseJson.length && S.maps.length === 1) {
            const p = S.loosePng.pop();
            S.maps[0].png = p; S.maps[0].pngName = p.name; S.maps[0].img = await loadImage(p);
        }
    }

    // Extrae cada sprite a su propio canvas (ya desrotado)
    function buildSprites() {
        S.sprites.clear();
        tintCache.clear();
        for (const m of S.maps) {
            const j = m.json;
            const res = num(j.meta && j.meta.resolution, 1);
            const unscale = (res > 0.01 && res < 1 - 1e-6) ? 1 / res : 1;
            const list = [];
            const sp = j.ATLAS && (j.ATLAS.SPRITES || j.ATLAS.sprites);
            if (sp) {
                arr(sp).forEach(s => {
                    const o = s.SPRITE || s.sprite || s;
                    const rot = !!o.rotated;
                    // Formato de Animate: x,y,w,h es la región en la imagen; rotado = 90° horario
                    list.push({ name: String(o.name), x: +o.x, y: +o.y, rw: +o.w, rh: +o.h, rot, uw: rot ? +o.h : +o.w, uh: rot ? +o.w : +o.h });
                });
            } else if (j.frames) {
                const fr = Array.isArray(j.frames) ? j.frames.map(f => [f.filename, f]) : Object.entries(j.frames);
                fr.forEach(([name, f]) => {
                    const r = f.frame || f; const rot = !!f.rotated;
                    // Formato TexturePacker: w,h son el tamaño sin rotar
                    list.push({ name: String(name).replace(/\.png$/i, ''), x: +r.x, y: +r.y, rw: rot ? +r.h : +r.w, rh: rot ? +r.w : +r.h, rot, uw: +r.w, uh: +r.h });
                });
            }
            list.forEach(s => {
                if (!(s.uw > 0 && s.uh > 0)) return;
                const w = Math.max(1, Math.round(s.uw * unscale)), h = Math.max(1, Math.round(s.uh * unscale));
                const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
                const x = cv.getContext('2d');
                x.imageSmoothingQuality = 'high';
                if (unscale !== 1) x.scale(unscale, unscale);
                if (s.rot) { x.translate(0, s.uh); x.rotate(-Math.PI / 2); }
                x.drawImage(m.img, s.x, s.y, s.rw, s.rh, 0, 0, s.rw, s.rh);
                S.sprites.set(s.name, { canvas: cv, w, h });
            });
        }
    }

    async function rebuild() {
        renderStatus();
        if (!(S.anim && S.maps.length)) { showWork(false); return; }
        try {
            S.model = buildModel(S.anim.raw);
        } catch (e) {
            showWork(false);
            if (window.UI) window.UI.toast(e.message, 'err');
            return;
        }
        buildSprites();
        buildAnims();
        const nameInput = $('txtAtlasExportName');
        if (nameInput && !nameInput.value.trim()) {
            const base = (S.char && S.char.json && (S.char.json.image || S.char.json.assetPath)) ? baseName(S.char.json.image || S.char.json.assetPath) : (S.model.name || stripExt(S.maps[0].pngName));
            nameInput.value = String(base).replace(/[^\w\- .]/g, '_');
        }
        showWork(true);
        renderStatus();
        renderAnimList();
        fillEditSelect();
        selectAnim(S.sel, true);
        markButtons();
        save();
        emit("rebuild");
    }

    // ====================================================================
    //  INTERFAZ
    // ====================================================================
    function setChip(id, ok, text) {
        const c = $(id); if (!c) return;
        c.textContent = text; c.classList.toggle('ok', ok === true); c.classList.toggle('warn', ok === 'warn');
    }

    function renderStatus() {
        setChip('chipAnim', !!S.anim, S.anim ? '✓ ' + S.anim.name : 'Animation.json —');
        const pend = S.looseJson.length + S.loosePng.length;
        setChip('chipMaps', S.maps.length ? (pend ? 'warn' : true) : (pend ? 'warn' : false),
            S.maps.length ? `✓ ${S.maps.length} spritemap${S.maps.length > 1 ? 's' : ''}${pend ? ` · ${pend} sin pareja` : ''}`
                : (S.looseJson.length ? `Falta el PNG de ${S.looseJson[0].name}` : (S.loosePng.length ? `Falta el JSON de ${S.loosePng[0].name}` : 'spritemap —')));
        setChip('chipChar', S.char ? true : false, S.char ? '✓ ' + S.char.name : 'character.json (opcional)');
        const info = $('chipInfo');
        if (info) info.textContent = S.model ? `${S.sprites.size} piezas · ${S.model.symbols.size} símbolos · ${S.model.fps} fps` : '';
    }

    function markButtons() {
        if (typeof window.setImportButtonState !== 'function') return;
        const st = (id, ok) => { const b = $(id); if (b) window.setImportButtonState(b, ok ? 'success' : 'reset'); };
        st('btnAtlasAnim', !!S.anim);
        st('btnAtlasMapJson', S.maps.length > 0);
        st('btnAtlasMapPng', S.maps.length > 0);
        st('btnAtlasCharJson', !!S.char);
        st('btnAtlasAll', !!(S.anim && S.maps.length));
    }

    function showWork(on) {
        $('atlasWork').style.display = on ? '' : 'none';
        $('atlasEmpty').style.display = on ? 'none' : '';
        if (!on) stopLoop();
    }

    function renderAnimList() {
        const box = $('atlasAnimList'); if (!box) return;
        const n = S.anims.filter(a => a.include).length;
        $('atlasAnimCount').textContent = `${S.anims.length} animaciones · ${n} se exportan`;
        box.innerHTML = S.anims.map((a, i) => `
            <div class="at-anim ${i === S.sel ? 'sel' : ''} ${a.include ? '' : 'off'}" data-i="${i}">
                <input type="checkbox" class="at-inc" ${a.include ? 'checked' : ''} title="Exportar esta animación">
                <div class="at-anim-main">
                    <input type="text" class="at-name" value="${esc(a.name)}" spellcheck="false" title="Nombre con el que se exporta">
                    <div class="at-anim-meta">${a.src.type === 'symbol' ? 'Símbolo' : a.src.type === 'label' ? 'Etiqueta' : 'Línea de tiempo'} · ${animLength(a)} frames${a.indices ? ' (índices)' : ''}${hasAnimEdits(a) ? ' · <b>editada</b>' : ''}</div>
                </div>
                <label class="at-mini" title="Frames por segundo">fps <input type="number" class="at-fps" min="1" max="120" value="${a.fps}"></label>
                <label class="at-mini" title="Repetir en bucle"><input type="checkbox" class="at-loop" ${a.loop ? 'checked' : ''}> bucle</label>
            </div>`).join('');
    }

    function hasAnimEdits(a) {
        const k = 'n:' + a.src.type + ':' + a.src.ref + ':' + a.name;
        return !!S.edits.anims[k] || !!(S.edits.frames || {})[k] || !!(S.edits.offs || {})[k] || Object.keys(S.edits.parts).some(p => p.startsWith(k + "|"));
    }

    function fillEditSelect() {
        const s = $('atlasEditAnimSel'); if (!s) return;
        s.innerHTML = S.anims.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join('');
        s.value = String(S.editAnim);
    }

    // ---------------------------------------------------------- reproductor
    let loopTimer = null, lastTick = 0;
    function stopLoop() { if (loopTimer) cancelAnimationFrame(loopTimer); loopTimer = null; }
    function startLoop() {
        stopLoop();
        const tick = (t) => {
            loopTimer = requestAnimationFrame(tick);
            const a = S.anims[S.sel]; if (!a || !S.playing) return;
            if (!$('atlasWork') || $('atlasWork').style.display === 'none') return;
            if (t - lastTick < 1000 / Math.max(1, a.fps)) return;
            lastTick = t;
            const n = animLength(a);
            S.frame = (S.frame + 1) % Math.max(1, n);
            drawPreview();
        };
        loopTimer = requestAnimationFrame(tick);
    }

    const viewCache = new Map();
    function fitView(anim, canvas, pad = 0.08) {
        const key = anim.id + "|" + JSON.stringify(animEdit(anim.id)) + "|" + Object.keys(S.edits.parts).length + "|" + canvas.width + "|" + (frameSeq(anim) || []).map(e => e.f + "," + e.dx + "," + e.dy).join(";");
        let v = viewCache.get(key);
        if (v) return v;
        const b = animBounds(anim, I) || { x0: -50, y0: -50, x1: 50, y1: 50 };
        const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
        const s = Math.min(canvas.width * (1 - pad * 2) / w, canvas.height * (1 - pad * 2) / h);
        v = mul(tr(canvas.width / 2, canvas.height / 2), mul(sc(s), tr(-(b.x0 + b.x1) / 2, -(b.y0 + b.y1) / 2)));
        if (viewCache.size > 200) viewCache.clear();
        viewCache.set(key, v);
        return v;
    }

    function sizeCanvas(cv) {
        const box = cv.parentElement;
        const px = Math.round(Math.min(box.clientWidth, box.clientHeight || box.clientWidth) * Math.min(2, window.devicePixelRatio || 1));
        const size = Math.max(200, Math.min(1400, px || 600));
        if (cv.width !== size || cv.height !== size) { cv.width = size; cv.height = size; viewCache.clear(); }
    }

    function drawPreview() {
        const cv = $('atlasPreviewCanvas'); const a = S.anims[S.sel];
        if (!cv || !a) return;
        sizeCanvas(cv);
        const g = cv.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        const V = fitView(a, cv);
        const n = animLength(a);
        if ($('chkAtlasOnion') && $('chkAtlasOnion').checked && n > 1) {
            g.globalAlpha = 0.3;
            const pk = (S.frame - 1 + n) % n;
            renderFrame(g, a, frameIndex(a, pk), V, { pos: pk });
            g.globalAlpha = 1;
        }
        renderFrame(g, a, frameIndex(a, S.frame), V, { pos: S.frame });
        $('atlasFrameLbl').textContent = `${S.frame + 1} / ${n}`;
        const sl = $('atlasFrameSlider'); sl.max = String(Math.max(0, n - 1)); sl.value = String(S.frame);
    }

    function selectAnim(i, keepFrame) {
        if (!S.anims.length) return;
        S.sel = Math.max(0, Math.min(S.anims.length - 1, i));
        if (!keepFrame) S.frame = 0;
        S.frame = Math.min(S.frame, animLength(S.anims[S.sel]) - 1);
        document.querySelectorAll('#atlasAnimList .at-anim').forEach(el => el.classList.toggle('sel', +el.dataset.i === S.sel));
        $('atlasPlayerTitle').textContent = S.anims[S.sel].name;
        drawPreview();
        if (S.playing) startLoop();
    }

    // ---------------------------------------------------------- editor
    let editHits = [];
    function editAnimObj() { return S.anims[S.editAnim]; }

    function drawEditor() {
        const cv = $('atlasEditCanvas'); const a = editAnimObj();
        if (!cv || !a) return;
        sizeCanvas(cv);
        if (!S.editView || S.editView.anim !== a.id || S.editView.size !== cv.width + 'x' + cv.height) {
            // la vista se calcula sin las ediciones para que no "salte" al arrastrar
            const b = animBounds(a, I) || { x0: -50, y0: -50, x1: 50, y1: 50 };
            const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
            const s = Math.min(cv.width * 0.8 / w, cv.height * 0.8 / h);
            S.editView = { anim: a.id, size: cv.width + 'x' + cv.height, M: mul(tr(cv.width / 2, cv.height / 2), mul(sc(s), tr(-(b.x0 + b.x1) / 2, -(b.y0 + b.y1) / 2))) };
        }
        const V = S.editView.M;
        const g = cv.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        const n = animLength(a);
        S.editFrame = Math.max(0, Math.min(n - 1, S.editFrame));
        if ($('chkAtlasEditOnion') && $('chkAtlasEditOnion').checked && n > 1) {
            g.globalAlpha = 0.3;
            const pk = (S.editFrame - 1 + n) % n;
            renderFrame(g, a, frameIndex(a, pk), V, { pos: pk });
            g.globalAlpha = 1;
        }
        editHits = renderFrame(g, a, frameIndex(a, S.editFrame), V, { hits: true, pos: S.editFrame });
        // origen del personaje
        const o = apply(V, 0, 0);
        g.strokeStyle = 'rgba(255,51,102,0.8)'; g.lineWidth = Math.max(1, cv.width / 600);
        g.beginPath(); g.moveTo(o[0] - 10, o[1]); g.lineTo(o[0] + 10, o[1]); g.moveTo(o[0], o[1] - 10); g.lineTo(o[0], o[1] + 10); g.stroke();
        // contorno de la parte seleccionada
        if (S.selPart) {
            g.strokeStyle = '#00e5ff'; g.lineWidth = Math.max(1.5, cv.width / 450);
            g.setLineDash([6, 4]);
            editHits.filter(h => h.chain.includes(S.selPart)).forEach(h => {
                const pts = [[0, 0], [h.w, 0], [h.w, h.h], [0, h.h]].map(([x, y]) => apply(h.M, x, y));
                g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
            });
            g.setLineDash([]);
        }
        $('atlasEditFrameLbl').textContent = `${S.editFrame + 1} / ${n}`;
        const sl = $('atlasEditSlider'); sl.max = String(Math.max(0, n - 1)); sl.value = String(S.editFrame);
        const off = animEdit(a.id);
        if (document.activeElement !== $('atlasAnimOffX')) $('atlasAnimOffX').value = Math.round(off.dx * 100) / 100;
        if (document.activeElement !== $('atlasAnimOffY')) $('atlasAnimOffY').value = Math.round(off.dy * 100) / 100;
        renderPartPanel();
    }

    const partScope = () => (document.querySelector('input[name="atlasPartScope"]:checked') || {}).value || 'anim';
    const partLabel = (key) => key ? key.slice(2) + (key[0] === 'B' ? ' (pieza)' : '') : '';

    // Partes que aparecen en la animación (con su profundidad)
    function collectParts(a) {
        const found = new Map();
        const n = animLength(a);
        for (let k = 0; k < n; k++) {
            walkAnimFrame(a, frameIndex(a, k), I, {
                ignoreHidden: true,
                visit: (name, M, c, chain) => chain.forEach((key, d) => {
                    if (!found.has(key) || found.get(key) > d) found.set(key, d);
                })
            });
        }
        return [...found.entries()].map(([key, depth]) => ({ key, depth }));
    }

    let partsCacheFor = null, partsCache = [];
    function renderPartPanel() {
        const a = editAnimObj(); if (!a) return;
        const cacheKey = a.id + '|' + Object.keys(S.edits.parts).filter(k => S.edits.parts[k].hidden).join(',');
        if (partsCacheFor !== cacheKey) { partsCache = collectParts(a); partsCacheFor = cacheKey; }
        const scope = partScope();
        const sel = S.selPart;
        const v = sel ? getPartRaw(scope, a, sel) : null;
        $('atlasPartSel').innerHTML = sel ? `Seleccionada: <b>${esc(partLabel(sel))}</b>` : 'Ninguna parte seleccionada';
        ['atlasPartX', 'atlasPartY'].forEach(id => { $(id).disabled = !sel; });
        if (sel) {
            if (document.activeElement !== $('atlasPartX')) $('atlasPartX').value = Math.round(v.dx * 100) / 100;
            if (document.activeElement !== $('atlasPartY')) $('atlasPartY').value = Math.round(v.dy * 100) / 100;
            $('btnAtlasPartHide').innerHTML = `<img src="assets/icons/eye.svg" class="icon-sm icon-black" alt=""> ${v.hidden ? 'Mostrar' : 'Ocultar'}`;
        }
        const list = $('atlasPartList');
        const html = partsCache.map(p => {
            const r = getPartRaw(scope, a, p.key);
            const g = partEdit(a.id, p.key);
            const edited = g && (g.dx || g.dy || g.hidden);
            return `<div class="at-part ${p.key === sel ? 'sel' : ''} ${g && g.hidden ? 'hid' : ''}" data-key="${esc(p.key)}" style="padding-left:${8 + Math.min(p.depth, 8) * 12}px">
                <button class="at-eye" data-eye="1" title="${r.hidden ? 'Mostrar' : 'Ocultar'}">${g && g.hidden ? '◌' : '●'}</button>
                <span class="at-part-name">${esc(partLabel(p.key))}</span>${edited ? '<span class="at-dot" title="Editada"></span>' : ''}
            </div>`;
        }).join('');
        if (list.dataset.html !== html) { list.innerHTML = html; list.dataset.html = html; }
    }

    function selectPartAt(cx, cy) {
        // de arriba hacia abajo: el último pintado es el de encima
        for (let i = editHits.length - 1; i >= 0; i--) {
            const h = editHits[i];
            const p = apply(inv(h.M), cx, cy);
            if (p[0] < 0 || p[1] < 0 || p[0] > h.w || p[1] > h.h) continue;
            const sp = S.sprites.get(h.name);
            if (sp) {
                const px = Math.min(h.w - 1, Math.max(0, Math.floor(p[0]))), py = Math.min(h.h - 1, Math.max(0, Math.floor(p[1])));
                const a = sp.alphaData || (sp.alphaData = sp.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sp.w, sp.h).data);
                if (a[(py * sp.w + px) * 4 + 3] < 16) continue;   // zona transparente: sigue buscando debajo
            }
            // la parte "lógica" es el símbolo más profundo que contiene la pieza (o la pieza misma)
            const syms = h.chain.filter(k => k[0] === 'S');
            const a = editAnimObj();
            const rootKey = a && a.src.type === 'symbol' ? 'S:' + a.src.ref : null;
            const cands = syms.filter(k => k !== rootKey);
            return cands.length ? cands[cands.length - 1] : h.chain[h.chain.length - 1];
        }
        return null;
    }

    function parentPart(key) {
        for (const h of editHits) {
            const i = h.chain.indexOf(key);
            if (i > 0) return h.chain[i - 1];
        }
        return null;
    }

    function afterEdit() {
        viewCache.clear();
        partsCacheFor = null;
        drawEditor();
        renderAnimListMeta();
        save();
        emit("edit");
    }
    function renderAnimListMeta() {
        // refresca solo las etiquetas "editada" sin perder el foco de los inputs
        document.querySelectorAll('#atlasAnimList .at-anim').forEach(el => {
            const a = S.anims[+el.dataset.i]; if (!a) return;
            const meta = el.querySelector('.at-anim-meta');
            if (meta) meta.innerHTML = `${a.src.type === 'symbol' ? 'Símbolo' : a.src.type === 'label' ? 'Etiqueta' : 'Línea de tiempo'} · ${animLength(a)} frames${a.indices ? ' (índices)' : ''}${hasAnimEdits(a) ? ' · <b>editada</b>' : ''}`;
        });
    }

    // ====================================================================
    //  EXPORTACIÓN SPARROW
    // ====================================================================
    function scaleFactor() {
        const v = $('selAtlasResizeFactor').value;
        if (v === 'custom') { const p = num($('inpAtlasResizeCustom').value, 100); return Math.max(0.01, Math.min(2, p / 100)); }
        return Math.max(0.01, num(v, 1));
    }

    // Nombres únicos y sin que uno sea prefijo de otro (addByPrefix toma "idle" también para "idle-alt")
    function exportNames(anims) {
        const names = [];
        anims.forEach(a => {
            let n = String(a.name || 'anim').replace(/[<>&"\r\n\t]/g, '_').trim() || 'anim';
            let base = n, k = 2;
            while (names.includes(n)) n = `${base} ${k++}`;
            names.push(n);
        });
        let changed = true, guard = 0;
        while (changed && guard++ < 20) {
            changed = false;
            for (let i = 0; i < names.length; i++) {
                for (let j = 0; j < names.length; j++) {
                    if (i !== j && names[j].startsWith(names[i])) {
                        // el siguiente carácter de la otra animación nunca será un dígito 0-9 del contador
                        names[i] = names[i] + '_';
                        changed = true;
                    }
                }
            }
        }
        return names;
    }

    // Recorta los bordes transparentes de un canvas
    function trimCanvas(cv) {
        const w = cv.width, h = cv.height;
        const d = new Uint32Array(cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data.buffer);
        let top = 0, bot = h - 1, left = w, right = -1;
        const rowEmpty = (y) => { for (let x = 0, o = y * w; x < w; x++) if (d[o + x] >>> 24) return false; return true; };
        while (top < h && rowEmpty(top)) top++;
        if (top === h) return null;
        while (bot > top && rowEmpty(bot)) bot--;
        for (let y = top; y <= bot; y++) {
            const o = y * w;
            for (let x = 0; x < left; x++) if (d[o + x] >>> 24) { left = x; break; }
            for (let x = w - 1; x > right; x--) if (d[o + x] >>> 24) { right = x; break; }
        }
        const tw = right - left + 1, th = bot - top + 1;
        const out = document.createElement('canvas'); out.width = tw; out.height = th;
        out.getContext('2d').drawImage(cv, left, top, tw, th, 0, 0, tw, th);
        return { canvas: out, left, top, w: tw, h: th };
    }

    function hashCanvas(cv) {
        const d = new Uint32Array(cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data.buffer);
        let h1 = 0x811c9dc5 ^ cv.width, h2 = 0x01000193 ^ cv.height;
        for (let i = 0; i < d.length; i++) {
            const v = d[i] >>> 24 ? d[i] : 0;   // píxeles transparentes cuentan igual sin importar su color
            h1 = Math.imul(h1 ^ v, 16777619); h2 = Math.imul(h2 + v, 2246822519) ^ (h2 >>> 13);
        }
        return { key: cv.width + 'x' + cv.height + ':' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36), data: d };
    }
    function sameData(a, b) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) { const x = a[i] >>> 24 ? a[i] : 0, y = b[i] >>> 24 ? b[i] : 0; if (x !== y) return false; }
        return true;
    }

    // Empaquetado "skyline" (abajo-izquierda con mínimo desperdicio): rápido y compacto
    function skyline(rects, W) {
        let sky = [{ x: 0, y: 0, w: W }];
        const placed = [];
        let usedH = 0;
        for (const r of rects) {
            if (r.w > W) return null;
            let best = null;
            for (let i = 0; i < sky.length; i++) {
                const x = sky[i].x;
                if (x + r.w > W) break;
                let y = 0, left = r.w, j = i;
                while (left > 0 && j < sky.length) { y = Math.max(y, sky[j].y); left -= sky[j].w; j++; }
                let waste = 0; left = r.w;
                for (let k = i; k < j; k++) { const ow = Math.min(sky[k].w, left); waste += (y - sky[k].y) * ow; left -= ow; }
                const top = y + r.h;
                if (!best || top < best.top || (top === best.top && waste < best.waste)) best = { x, y, top, waste };
            }
            if (!best) return null;
            placed.push({ x: best.x, y: best.y, w: r.w, h: r.h });
            usedH = Math.max(usedH, best.top);
            const nx = best.x, nw = r.w, out = [];
            for (const s of sky) {
                const s1 = s.x + s.w;
                if (s1 <= nx || s.x >= nx + nw) { out.push(s); continue; }
                if (s.x < nx) out.push({ x: s.x, y: s.y, w: nx - s.x });
                if (s1 > nx + nw) out.push({ x: nx + nw, y: s.y, w: s1 - nx - nw });
            }
            out.push({ x: nx, y: best.top, w: nw });
            out.sort((a, b) => a.x - b.x);
            sky = [];
            for (const s of out) {
                const last = sky[sky.length - 1];
                if (last && last.y === s.y && last.x + last.w === s.x) last.w += s.w; else sky.push({ ...s });
            }
        }
        return { placed, h: usedH };
    }

    function pack(items, pad) {
        const rects = items.map((it, i) => ({ i, w: it.w + pad, h: it.h + pad })).sort((a, b) => (b.h - a.h) || (b.w - a.w));
        const area = rects.reduce((s, r) => s + r.w * r.h, 0);
        const maxW = Math.max(...rects.map(r => r.w));
        const base = Math.sqrt(area);
        const cands = [...new Set([0.85, 1, 1.15, 1.35, 1.7].map(k => Math.max(maxW, Math.ceil(base * k))).concat([1024, 2048, 4096, 8192].filter(w => w >= maxW)))]
            .filter(w => w <= 16384).sort((a, b) => a - b);
        let best = null;
        for (const W of cands) {
            const r = skyline(rects, W);
            if (!r) continue;
            const realW = Math.max(...r.placed.map(p => p.x + p.w)) - pad;
            const realH = r.h - pad;
            const score = realW * realH + Math.abs(realW - realH) * 4;   // poca área y lo más cuadrada posible
            if (!best || score < best.score) best = { score, W: realW, H: realH, placed: r.placed };
        }
        const pos = new Array(items.length);
        best.placed.forEach((p, k) => { pos[rects[k].i] = { x: p.x, y: p.y }; });
        return { W: Math.max(1, best.W), H: Math.max(1, best.H), pos };
    }

    async function encodePng(canvas, al) {
        const mode = $('selAtlasCompress').value;
        const g = canvas.getContext('2d', { willReadFrequently: true });
        if (typeof PNGOptimizer !== 'undefined' && canvas.width * canvas.height <= 8192 * 8192) {
            try {
                const data = g.getImageData(0, 0, canvas.width, canvas.height);
                if (al) await Carga.ceder();
                const an = PNGOptimizer.analyze(data);
                let level = 0;
                if (mode === 'rec') level = PNGOptimizer.recommend(an).level;
                else if (mode === 'max') level = Math.max(PNGOptimizer.recommend(an).level, 60);
                const r = await PNGOptimizer.compressAsync(an, level, { dither: false }, al);
                const own = await new Promise(res => canvas.toBlob(res, 'image/png'));
                const blob = new Blob([r.bytes], { type: 'image/png' });
                return (own && own.size < blob.size && mode === 'lossless') ? own : blob;
            } catch (e) { console.warn('[Atlas] PNGOptimizer falló, se usa PNG normal', e); }
        }
        return await new Promise(res => canvas.toBlob(res, 'image/png'));
    }

    const avancePng = (p) => Carga.avance(p.hecho, p.total, { detalle: p.texto, dato: `Paso ${p.n}` + (p.de ? ` de ${p.de}` : "") });

    function charPath(orig, base) {
        const s = String(orig || '');
        const i = s.lastIndexOf('/');
        return (i >= 0 ? s.slice(0, i + 1) : 'characters/') + base;
    }

    // Renderiza los frames de las animaciones a la escala f, quita repetidos y arma la hoja.
    // opts: { dedupe, pad, progress(done, total, anim), keepSprites }
    async function buildSheet(list, f, opts = {}) {
        const dedupe = opts.dedupe !== false;
        const pad = opts.pad || 0;
        const total = list.reduce((s, a) => s + animLength(a), 0);
        const B = sc(f);
        const frames = [];
        const uniq = [];
        const byHash = new Map();
        let done = 0, lastYield = performance.now();
        for (let ai = 0; ai < list.length; ai++) {
            const a = list[ai];
            const n = animLength(a);
            for (let k = 0; k < n; k++) {
                const fi = frameIndex(a, k);
                const b = frameBounds(a, fi, B, k);
                let entry = { anim: ai, k, left: 0, top: 0, w: 1, h: 1, u: -1 };
                if (b) {
                    const x0 = Math.floor(b.x0) - 1, y0 = Math.floor(b.y0) - 1;
                    const w = Math.ceil(b.x1) + 1 - x0, h = Math.ceil(b.y1) + 1 - y0;
                    if (w > 0 && h > 0 && w * h < 16384 * 16384) {
                        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
                        const g = cv.getContext('2d', { willReadFrequently: true });
                        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
                        renderFrame(g, a, fi, mul(tr(-x0, -y0), B), { pos: k });
                        const t = trimCanvas(cv);
                        cv.width = cv.height = 0;
                        if (t) {
                            entry = { anim: ai, k, left: x0 + t.left, top: y0 + t.top, w: t.w, h: t.h, u: -1 };
                            let u = -1;
                            if (dedupe) {
                                const hs = hashCanvas(t.canvas);
                                const cands = byHash.get(hs.key) || [];
                                for (const c of cands) if (sameData(uniq[c].data, hs.data)) { u = c; break; }
                                if (u < 0) { u = uniq.length; uniq.push({ canvas: t.canvas, w: t.w, h: t.h, data: hs.data }); cands.push(u); byHash.set(hs.key, cands); }
                            } else { u = uniq.length; uniq.push({ canvas: t.canvas, w: t.w, h: t.h }); }
                            entry.u = u;
                        }
                    }
                }
                frames.push(entry);
                done++;
                if (performance.now() - lastYield > 120) {
                    if (opts.progress) opts.progress(done, total, a);
                    await sleep(1); lastYield = performance.now();
                    if (opts.cancelled && opts.cancelled()) return null;
                }
            }
        }

        // frame vacío (todo transparente): un píxel transparente para que el XML siga siendo válido
        if (frames.some(fr => fr.u < 0)) {
            const cv = document.createElement('canvas'); cv.width = 1; cv.height = 1;
            const u = uniq.length; uniq.push({ canvas: cv, w: 1, h: 1 });
            frames.forEach(fr => { if (fr.u < 0) { fr.u = u; fr.w = 1; fr.h = 1; } });
        }

        // Caja común para TODOS los frames: misma referencia que en Animate -> sin offsets extra
        const real = frames.filter(fr => fr.w > 1 || fr.h > 1);
        const ref = real.length ? real : frames;
        const ux0 = Math.min(...ref.map(fr => fr.left)), uy0 = Math.min(...ref.map(fr => fr.top));
        const ux1 = Math.max(...ref.map(fr => fr.left + fr.w)), uy1 = Math.max(...ref.map(fr => fr.top + fr.h));
        frames.forEach(fr => { if (!(fr.w > 1 || fr.h > 1) && !real.includes(fr)) { fr.left = ux0; fr.top = uy0; } });
        const FW = ux1 - ux0, FH = uy1 - uy0;

        const pk = pack(uniq, pad);
        const sheet = document.createElement('canvas'); sheet.width = pk.W; sheet.height = pk.H;
        const sg = sheet.getContext('2d', { willReadFrequently: true });
        uniq.forEach((u, i) => sg.drawImage(u.canvas, pk.pos[i].x, pk.pos[i].y));
        if (!opts.keepSprites) uniq.forEach(u => { u.canvas.width = u.canvas.height = 0; u.data = null; });
        return { frames, uniq, pk, sheet, ux0, uy0, FW, FH };
    }

    async function exportSparrow() {
        const list = S.anims.filter(a => a.include);
        if (!list.length) return alert('Marca al menos una animación para exportar.');
        const wantPng = $('chkAtlasPng').checked, wantXml = $('chkAtlasXml').checked, wantJson = $('chkAtlasJson').checked;
        if (!wantPng && !wantXml && !wantJson) return alert('Selecciona al menos un archivo para exportar.');
        const f = scaleFactor();
        const pad = parseInt($('selAtlasPadding').value, 10) || 0;
        const dedupe = $('chkAtlasDedupe').checked;
        const base = ($('txtAtlasExportName').value.trim() || stripExt(S.maps[0].pngName) || 'personaje').replace(/[\\/:*?"<>|]/g, '_');
        const names = exportNames(list);
        const total = list.reduce((s, a) => s + animLength(a), 0);

        showLoader('RENDERIZANDO', `Preparando ${total} frames...`);
        await sleep(40);
        const built = await buildSheet(list, f, {
            dedupe, pad,
            progress: (done, tot, a) => Carga.avance(done, tot, { unidad: 'frames', detalle: a.name })
        });
        const { frames, uniq, pk, sheet, ux0, uy0, FW, FH } = built;
        showLoader('EMPAQUETANDO', `Acomodando ${uniq.length} sprites únicos...`);
        await sleep(30);

        // XML Sparrow
        const png = base + '.png';
        let xml = '<?xml version="1.0" encoding="utf-8"?>\n';
        xml += `<TextureAtlas imagePath="${escXml(png)}">\n`;
        xml += '\t<!-- Spritesheet Generator FNF LaloCF -->\n';
        xml += '\t<!-- https://lalocf2.github.io/spritesheet-generator-fnf/ -->\n';
        frames.forEach(fr => {
            const p = pk.pos[fr.u];
            const nm = names[fr.anim] + String(fr.k).padStart(4, '0');
            xml += `\t<SubTexture name="${escXml(nm)}" x="${p.x}" y="${p.y}" width="${fr.w}" height="${fr.h}" frameX="${-(fr.left - ux0)}" frameY="${-(fr.top - uy0)}" frameWidth="${FW}" frameHeight="${FH}"/>\n`;
        });
        xml += '</TextureAtlas>\n';

        // JSON del personaje
        const json = buildCharJson(list, names, base, f);

        showLoader('COMPRIMIENDO', 'Optimizando el PNG...');
        await sleep(40);
        const pngBlob = wantPng ? await encodePng(sheet, avancePng) : null;

        const zip = new JSZip();
        if (wantPng) zip.file(png, pngBlob);
        if (wantXml) zip.file(base + '.xml', xml);
        if (wantJson && json) zip.file(base + '.json', JSON.stringify(json, null, 2));
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        S.lastExport = { blob: zipBlob, name: base + '_Sparrow.zip', meta: { ux0, uy0, FW, FH, names, scale: f } };
        await download(zipBlob, S.lastExport.name);
        ocultarCargaGlobal();

        showResult(sheet, {
            frames: frames.length, unique: uniq.length, w: pk.W, h: pk.H, weight: pngBlob ? pngBlob.size : null,
            info: `Frame común ${FW}×${FH} px · resolución ${Math.round(f * 100)}%${hasEdits() ? ' · con tus ediciones' : ''}${dedupe && uniq.length < frames.length ? ` · ${frames.length - uniq.length} frames repetidos reutilizados` : ''}`
        });
    }

    function buildCharJson(list, names, base, f) {
        const src = S.char && S.char.json ? JSON.parse(JSON.stringify(S.char.json)) : null;
        const vslice = !!(src && (src.renderType !== undefined || src.assetPath !== undefined));
        if (vslice) {
            src.renderType = 'sparrow';
            src.assetPath = charPath(src.assetPath, base);
            if (f !== 1) src.scale = Math.round(num(src.scale, 1) / f * 10000) / 10000;
            src.animations = list.map((a, i) => {
                const o = a.psych && a.psych.raw ? JSON.parse(JSON.stringify(a.psych.raw)) : { name: a.name, offsets: [0, 0] };
                o.name = a.psych && a.psych.vslice ? o.name : a.name;
                o.prefix = names[i];
                delete o.frameIndices;
                o.looped = !!a.loop;
                o.frameRate = a.fps;
                o.offsets = jsonOffset(a);
                return o;
            });
            return src;
        }
        const out = src || { animations: [], no_antialiasing: false, image: 'characters/' + base, position: [0, 0], healthicon: 'face', flip_x: false, healthbar_colors: [161, 161, 161], camera_position: [0, 0], sing_duration: 4, scale: 1 };
        if (src) {
            out.image = charPath(src.image, base);
            if (f !== 1) out.scale = Math.round(num(src.scale, 1) / f * 10000) / 10000;
        }
        out.animations = list.map((a, i) => {
            const raw = a.psych && !a.psych.vslice ? a.psych.raw : null;
            return {
                anim: raw && raw.anim !== undefined ? raw.anim : a.name,
                name: names[i],
                fps: a.fps,
                loop: !!a.loop,
                indices: [],
                offsets: jsonOffset(a)
            };
        });
        return out;
    }

    // ====================================================================
    //  EXPORTACIÓN ATLAS REDIMENSIONADO (mismo formato de Animate)
    // ====================================================================
    function scaleMatrixNode(node, f) {
        if (Array.isArray(node)) { node.forEach(n => scaleMatrixNode(n, f)); return; }
        if (!node || typeof node !== 'object') return;
        for (const key of Object.keys(node)) {
            const v = node[key];
            if ((key === 'M3D' || key === 'Matrix3D') && v) {
                if (Array.isArray(v) && v.length >= 14) { v[12] *= f; v[13] *= f; }
                else if (typeof v === 'object') { if (v.m30 !== undefined) v.m30 *= f; if (v.m31 !== undefined) v.m31 *= f; }
            } else if ((key === 'MX' || key === 'Matrix') && v) {
                if (Array.isArray(v) && v.length >= 6) { v[4] *= f; v[5] *= f; }
                else if (typeof v === 'object') { if (v.tx !== undefined) v.tx *= f; if (v.ty !== undefined) v.ty *= f; }
            } else if ((key === 'TRP' || key === 'transformationPoint') && v && typeof v === 'object') {
                if (v.x !== undefined) v.x *= f; if (v.y !== undefined) v.y *= f;
            } else if (typeof v === 'object') scaleMatrixNode(v, f);
        }
    }

    function scaleRect(o, f, keys) {
        const x0 = Math.round(o[keys[0]] * f), y0 = Math.round(o[keys[1]] * f);
        const x1 = Math.round((o[keys[0]] + o[keys[2]]) * f), y1 = Math.round((o[keys[1]] + o[keys[3]]) * f);
        o[keys[0]] = x0; o[keys[1]] = y0; o[keys[2]] = Math.max(1, x1 - x0); o[keys[3]] = Math.max(1, y1 - y0);
    }

    async function exportRaw() {
        const f = scaleFactor();
        const base = ($('txtAtlasExportName').value.trim() || stripExt(S.maps[0].pngName) || 'atlas').replace(/[\\/:*?"<>|]/g, '_');
        showLoader('ESCALANDO', f === 1 ? 'Preparando los archivos...' : `Redimensionando al ${Math.round(f * 100)}%...`);
        await sleep(40);
        const zip = new JSZip();
        const folder = zip.folder(base);

        const anim = JSON.parse(JSON.stringify(S.anim.raw));
        if (f !== 1) scaleMatrixNode(anim, f);
        folder.file(S.anim.name || 'Animation.json', JSON.stringify(anim));

        let totalPng = 0, preview = null;
        for (const m of S.maps) {
            const j = JSON.parse(JSON.stringify(m.json));
            const W = Math.max(1, Math.round(m.img.naturalWidth * f)), H = Math.max(1, Math.round(m.img.naturalHeight * f));
            if (f !== 1) {
                if (j.meta && j.meta.size) { j.meta.size.w = W; j.meta.size.h = H; }
                const sp = j.ATLAS && (j.ATLAS.SPRITES || j.ATLAS.sprites);
                if (sp) arr(sp).forEach(s => { const o = s.SPRITE || s.sprite || s; scaleRect(o, f, ['x', 'y', 'w', 'h']); });
                else if (j.frames) {
                    const fr = Array.isArray(j.frames) ? j.frames : Object.values(j.frames);
                    fr.forEach(fe => {
                        if (fe.frame) scaleRect(fe.frame, f, ['x', 'y', 'w', 'h']);
                        if (fe.spriteSourceSize) scaleRect(fe.spriteSourceSize, f, ['x', 'y', 'w', 'h']);
                        if (fe.sourceSize) { fe.sourceSize.w = Math.max(1, Math.round(fe.sourceSize.w * f)); fe.sourceSize.h = Math.max(1, Math.round(fe.sourceSize.h * f)); }
                    });
                }
            }
            const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
            const g = cv.getContext('2d', { willReadFrequently: true });
            g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
            g.drawImage(m.img, 0, 0, W, H);
            showLoader('COMPRIMIENDO', `Optimizando ${esc(m.pngName)}...`);
            await sleep(30);
            const blob = await encodePng(cv, avancePng);
            totalPng += blob.size;
            if (!preview) preview = cv;
            folder.file(m.jsonName, JSON.stringify(j));
            folder.file(m.pngName, blob);
        }
        if (S.char) {
            const c = JSON.parse(JSON.stringify(S.char.json));
            // misma apariencia en el juego: la imagen es más chica, la escala del personaje compensa
            if (f !== 1) c.scale = Math.round(num(c.scale, 1) / f * 10000) / 10000;
            folder.file(S.char.name, JSON.stringify(c, null, 2));
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        S.lastExport = { blob: zipBlob, name: base + (f !== 1 ? `_${Math.round(f * 100)}pct` : '') + '_Atlas.zip' };
        await download(zipBlob, S.lastExport.name);
        ocultarCargaGlobal();
        showResult(preview, {
            frames: S.sprites.size + ' piezas', unique: S.maps.length + ' hoja' + (S.maps.length > 1 ? 's' : ''), w: preview.width, h: preview.height, weight: totalPng,
            info: `Animate Atlas al ${Math.round(f * 100)}%${S.char && f !== 1 ? ' · escala del character.json compensada' : ''}${hasEdits() ? ' · (las ediciones solo se aplican al exportar en Sparrow)' : ''}`
        });
    }

    function download(blob, name) {
        return Carga.descargar(blob, name);
    }

    function showResult(canvas, st) {
        $('stAtFrames').textContent = st.frames;
        $('stAtUnique').textContent = st.unique;
        $('stAtSize').textContent = `${st.w}×${st.h}`;
        $('stAtWeight').textContent = st.weight != null ? fmtBytes(st.weight) : '—';
        $('atlasResultInfo').textContent = st.info || '';
        const cv = $('atlasSheetCanvas');
        const s = Math.min(1, 1400 / Math.max(canvas.width, canvas.height));
        cv.width = Math.max(1, Math.round(canvas.width * s)); cv.height = Math.max(1, Math.round(canvas.height * s));
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, 0, 0, cv.width, cv.height);
        cv.style.display = 'block';
        $('atlasSheetHint').style.display = 'none';
        $('btnAtlasDownloadAgain').style.display = '';
    }

    async function ejecutarAtlasBaker() {
        if (!(S.model && S.maps.length)) return alert('Faltan archivos: sube el Animation.json, el spritemap.json y su PNG.');
        try {
            if (isRaw()) await exportRaw(); else await exportSparrow();
        } catch (e) {
            console.error(e);
            ocultarCargaGlobal();
            alert('❌ No se pudo exportar: ' + (e && e.message ? e.message : e));
        }
    }
    window.ejecutarAtlasBaker = ejecutarAtlasBaker;
    window.AtlasDebug = { renderFrame, frameIndex, animLength, exportNames, pack, animBounds, frameBounds };

    // API para los módulos del conversor (resolución, afinador, creador de personajes)
    const bus = new EventTarget();
    const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));
    window.AtlasAPI = {
        S, $, esc, num, sleep, fmtBytes, stripExt, I, mul, tr, sc, apply, inv,
        renderFrame, frameBounds, walkAnimFrame, animBounds, animLength, frameIndex, baseLength, baseIndex,
        animKey, frameSeq, ensureSeq, frameOff, jsonOffset, animEdit, setAnimEdit,
        buildSheet, pack, encodePng, scaleFactor, isRaw: () => isRaw(),
        ingest: (files, force) => ingest(files, force), save: () => save(), afterEdit: () => afterEdit(),
        reset: () => {
            Object.assign(S, { anim: null, maps: [], looseJson: [], loosePng: [], char: null, model: null, anims: [], source: 'auto', sel: 0, frame: 0, editAnim: 0, editFrame: 0, selPart: null, editView: null, lastExport: null });
            S.sprites.clear(); S.edits = normEdits();
            $('atlasSourceSel').value = 'auto'; $('txtAtlasExportName').value = '';
            markButtons();
        },
        drawPreview: () => drawPreview(), drawEditor: () => drawEditor(), switchTab: (t) => switchTab(t),
        renderAnimList: () => renderAnimList(), sizeCanvas: (cv) => sizeCanvas(cv),
        on: (name, fn) => bus.addEventListener(name, (e) => fn(e.detail)), emit
    };

    const isRaw = () => !!($('chkExportAtlasRaw') && $('chkExportAtlasRaw').checked);
    function refreshFormat() {
        $('atlasSparrowConfig').style.display = isRaw() ? 'none' : '';
        $('lblAtlasResizeCustom').style.display = 'none';   // la resolución se elige en el selector de arriba (atlas_res.js)
        $('btnRunAtlas').innerHTML = `<img src="assets/icons/bolt.svg" class="icon" alt=""> ${isRaw() ? 'DESCARGAR ATLAS OPTIMIZADO' : 'GENERAR SPARROW Y DESCARGAR'}`;
        if (typeof emit === 'function') emit('format');
    }
    // compatibilidad con llamadas antiguas
    window.toggleAtlasRawMode = refreshFormat;
    window.checkAtlasCustomResize = refreshFormat;
    window.updateAtlasPreviewCanvas = () => drawPreview();
    window.handleAtlasFileDrop = (file) => ingest([file]);

    // ====================================================================
    //  EVENTOS
    // ====================================================================
    function bindInput(id, force) {
        const inp = $(id); if (!inp) return;
        inp.addEventListener('change', async () => {
            if (!inp.files || !inp.files.length) return;
            const files = [...inp.files];
            mostrarCargaGlobal('ABRIENDO EL ATLAS', 'Armando las animaciones...');
            try {
                const problems = await ingest(files, force);
                if (problems.length) alert({ type: 'warn', title: 'Algunos archivos no se usaron', body: problems.join('\n') });
            } catch (e) { if (window.UI) window.UI.toast(e.message, 'err'); console.error(e); }
            finally { ocultarCargaGlobal(); markButtons(); }
        });
    }

    function switchTab(name) {
        document.querySelectorAll('[data-at-tab]').forEach(b => b.classList.toggle('active', b.dataset.atTab === name));
        document.querySelectorAll('[data-at-pane]').forEach(p => p.classList.toggle('active', p.dataset.atPane === name));
        S.tab = name;
        if (name === 'editor') { S.editView = null; drawEditor(); }
        if (name === "anims") drawPreview();
        emit("tab", name);
    }

    function init() {
        bindInput('atlasAllUpload', null);
        bindInput('atlasAnimUpload', 'anim');
        bindInput('atlasJsonUpload', 'map');
        bindInput('atlasPngUpload', 'png');
        bindInput('atlasCharJsonUpload', 'char');

        // arrastrar y soltar (varios archivos, carpetas en ZIP)
        window.addEventListener('dragover', (e) => { e.preventDefault(); const o = $('dragOverlay'); if (o) o.style.display = 'flex'; });
        window.addEventListener('dragleave', (e) => { if (e.relatedTarget === null) { const o = $('dragOverlay'); if (o) o.style.display = 'none'; } });
        window.addEventListener('drop', async (e) => {
            e.preventDefault();
            const o = $('dragOverlay'); if (o) o.style.display = 'none';
            const files = e.dataTransfer && e.dataTransfer.files ? [...e.dataTransfer.files] : [];
            if (!files.length) return;
            window.Importador.soltarEn('atlasAllUpload', files);
        });

        document.querySelectorAll('[data-at-tab]').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.atTab)));

        $('atlasSourceSel').addEventListener('change', (e) => { S.source = e.target.value; buildAnims(); renderAnimList(); fillEditSelect(); selectAnim(0); S.editView = null; save(); emit("anims"); });
        $('btnAtlasAll1').addEventListener('click', () => { S.anims.forEach(a => a.include = true); renderAnimList(); save(); emit("anims"); });
        $('btnAtlasNone').addEventListener('click', () => { S.anims.forEach(a => a.include = false); renderAnimList(); save(); emit("anims"); });

        const list = $('atlasAnimList');
        list.addEventListener('click', (e) => {
            const row = e.target.closest('.at-anim'); if (!row) return;
            if (e.target.closest('input,label')) { if (!e.target.classList.contains('at-name')) return; }
            selectAnim(+row.dataset.i);
        });
        list.addEventListener('focusin', (e) => { const row = e.target.closest('.at-anim'); if (row && +row.dataset.i !== S.sel) selectAnim(+row.dataset.i); });
        list.addEventListener('change', (e) => {
            const row = e.target.closest('.at-anim'); if (!row) return;
            const a = S.anims[+row.dataset.i]; if (!a) return;
            if (e.target.classList.contains('at-inc')) { a.include = e.target.checked; row.classList.toggle('off', !a.include); $('atlasAnimCount').textContent = `${S.anims.length} animaciones · ${S.anims.filter(x => x.include).length} se exportan`; }
            if (e.target.classList.contains('at-fps')) { a.fps = Math.max(1, Math.min(120, parseInt(e.target.value, 10) || 24)); e.target.value = a.fps; }
            if (e.target.classList.contains('at-loop')) a.loop = e.target.checked;
            if (e.target.classList.contains('at-name')) {
                // las ediciones van ligadas al nombre: se mueven con él
                const oldK = 'n:' + a.src.type + ':' + a.src.ref + ':' + a.name;
                a.name = e.target.value.trim() || a.name;
                const newK = 'n:' + a.src.type + ':' + a.src.ref + ':' + a.name;
                if (oldK !== newK) {
                    if (S.edits.anims[oldK]) { S.edits.anims[newK] = S.edits.anims[oldK]; delete S.edits.anims[oldK]; }
                    Object.keys(S.edits.parts).forEach(k => { if (k.startsWith(oldK + '|')) { S.edits.parts[newK + k.slice(oldK.length)] = S.edits.parts[k]; delete S.edits.parts[k]; } });
                    ['frames', 'offs'].forEach(t => { if (S.edits[t] && S.edits[t][oldK]) { S.edits[t][newK] = S.edits[t][oldK]; delete S.edits[t][oldK]; } });
                }
                $('atlasPlayerTitle').textContent = a.name;
                fillEditSelect();
            }
            save();
            emit("anims");
        });

        $('atlasFrameSlider').addEventListener('input', (e) => { S.frame = +e.target.value; setPlaying(false); drawPreview(); });
        $('btnAtlasPrev').addEventListener('click', () => { const n = animLength(S.anims[S.sel]); S.frame = (S.frame - 1 + n) % n; setPlaying(false); drawPreview(); });
        $('btnAtlasNext').addEventListener('click', () => { const n = animLength(S.anims[S.sel]); S.frame = (S.frame + 1) % n; setPlaying(false); drawPreview(); });
        $('btnAtlasPlay').addEventListener('click', () => setPlaying(!S.playing));
        $('chkAtlasOnion').addEventListener('change', drawPreview);
        $('atlasBgSel').addEventListener('change', (e) => {
            ['atlasPreviewBox', 'atlasEditBox', 'atlasSheetBox'].forEach(id => { const b = $(id); if (!b) return; b.classList.remove('bg-checker', 'bg-dark', 'bg-light', 'bg-green'); b.classList.add(e.target.value); });
        });

        // ---- editor
        $('atlasEditAnimSel').addEventListener('change', (e) => { S.editAnim = +e.target.value; S.editFrame = 0; S.selPart = null; S.editView = null; drawEditor(); });
        $('atlasEditSlider').addEventListener('input', (e) => { S.editFrame = +e.target.value; drawEditor(); });
        $('btnAtlasEditPrev').addEventListener('click', () => { const n = animLength(editAnimObj()); S.editFrame = (S.editFrame - 1 + n) % n; drawEditor(); });
        $('btnAtlasEditNext').addEventListener('click', () => { const n = animLength(editAnimObj()); S.editFrame = (S.editFrame + 1) % n; drawEditor(); });
        $('btnAtlasEditFit').addEventListener('click', () => { S.editView = null; drawEditor(); });
        $('chkAtlasEditOnion').addEventListener('change', drawEditor);
        document.querySelectorAll('[data-at-mode]').forEach(b => b.addEventListener('click', () => {
            S.editMode = b.dataset.atMode;
            document.querySelectorAll('[data-at-mode]').forEach(x => x.classList.toggle('active', x === b));
            $('atlasEditBox').style.cursor = S.editMode === 'view' ? 'grab' : (S.editMode === 'anim' ? 'move' : 'pointer');
            $('atlasEditHint').textContent = S.editMode === 'part' ? 'Toca una parte para seleccionarla y arrástrala. Flechas: mover 1 px (Shift: 10 px).'
                : S.editMode === 'anim' ? 'Arrastra para mover toda la animación. Flechas: 1 px (Shift: 10 px).' : 'Arrastra para desplazar la vista. Rueda o pellizco: zoom.';
        }));
        document.querySelectorAll('input[name="atlasPartScope"]').forEach(r => r.addEventListener('change', () => { partsCacheFor = null; renderPartPanel(); }));

        const onAnimOff = () => {
            const a = editAnimObj(); if (!a) return;
            setAnimEdit(a, num($('atlasAnimOffX').value, 0), num($('atlasAnimOffY').value, 0));
            afterEdit();
        };
        $('atlasAnimOffX').addEventListener('change', onAnimOff);
        $('atlasAnimOffY').addEventListener('change', onAnimOff);
        $('btnAtlasAnimReset').addEventListener('click', () => { const a = editAnimObj(); if (a) { setAnimEdit(a, 0, 0); afterEdit(); } });

        const onPartOff = () => {
            const a = editAnimObj(); if (!a || !S.selPart) return;
            const v = getPartRaw(partScope(), a, S.selPart);
            setPartRaw(partScope(), a, S.selPart, { dx: num($('atlasPartX').value, 0), dy: num($('atlasPartY').value, 0), hidden: v.hidden });
            afterEdit();
        };
        $('atlasPartX').addEventListener('change', onPartOff);
        $('atlasPartY').addEventListener('change', onPartOff);
        $('btnAtlasPartHide').addEventListener('click', () => {
            const a = editAnimObj(); if (!a || !S.selPart) return;
            const v = getPartRaw(partScope(), a, S.selPart);
            setPartRaw(partScope(), a, S.selPart, { ...v, hidden: !v.hidden });
            afterEdit();
        });
        $('btnAtlasPartReset').addEventListener('click', () => {
            const a = editAnimObj(); if (!a || !S.selPart) return;
            setPartRaw(partScope(), a, S.selPart, { dx: 0, dy: 0, hidden: false });
            afterEdit();
        });
        $('btnAtlasPartUp').addEventListener('click', () => {
            if (!S.selPart) return;
            const p = parentPart(S.selPart);
            if (p) { S.selPart = p; drawEditor(); }
        });
        $('btnAtlasResetAll').addEventListener('click', () => {
            if (!hasEdits()) return;
            if (!confirm('¿Deshacer TODAS las ediciones de partes y posiciones?')) return;
            S.edits = normEdits();
            afterEdit();
        });
        $('atlasPartList').addEventListener('click', (e) => {
            const row = e.target.closest('.at-part'); if (!row) return;
            const key = row.dataset.key;
            const a = editAnimObj();
            if (e.target.closest('[data-eye]')) {
                const v = getPartRaw(partScope(), a, key);
                setPartRaw(partScope(), a, key, { ...v, hidden: !v.hidden });
                S.selPart = key;
                afterEdit();
                return;
            }
            S.selPart = key; drawEditor();
        });

        // arrastre en el lienzo del editor
        const cv = $('atlasEditCanvas');
        let drag = null;
        const toCanvas = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
        const pointers = new Map();
        cv.addEventListener('pointerdown', (e) => {
            const a = editAnimObj(); if (!a) return;
            cv.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, toCanvas(e));
            if (pointers.size > 1) { drag = { pinch: true }; return; }
            const p = toCanvas(e);
            if (S.editMode === 'part') {
                const key = selectPartAt(p[0], p[1]);
                S.selPart = key;
                if (key) {
                    const v = getPartRaw(partScope(), a, key);
                    drag = { kind: 'part', key, start: p, v0: { ...v } };
                } else drag = { kind: 'view', start: p, M0: S.editView.M.slice() };
                drawEditor();
            } else if (S.editMode === 'anim') {
                drag = { kind: 'anim', start: p, o0: { ...animEdit(a.id) } };
            } else drag = { kind: 'view', start: p, M0: S.editView.M.slice() };
        });
        cv.addEventListener('pointermove', (e) => {
            if (!pointers.has(e.pointerId)) return;
            const prev = pointers.get(e.pointerId);
            const p = toCanvas(e);
            pointers.set(e.pointerId, p);
            if (pointers.size === 2 && S.editView) {
                const [o] = [...pointers.entries()].filter(([id]) => id !== e.pointerId).map(x => x[1]);
                const d0 = Math.hypot(prev[0] - o[0], prev[1] - o[1]) || 1, d1 = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1;
                const c0 = [(prev[0] + o[0]) / 2, (prev[1] + o[1]) / 2], c1 = [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2];
                const k = d1 / d0;
                S.editView.M = mul(tr(c1[0], c1[1]), mul(sc(k), mul(tr(-c0[0], -c0[1]), S.editView.M)));
                drawEditor();
                return;
            }
            if (!drag || drag.pinch) return;
            const a = editAnimObj();
            const s = Math.hypot(S.editView.M[0], S.editView.M[1]) || 1;   // px de lienzo por unidad del personaje
            const dx = (p[0] - drag.start[0]) / s, dy = (p[1] - drag.start[1]) / s;
            // se mueve en píxeles enteros (como en la hoja final); Alt = movimiento fino de 0.1
            const q = (v) => e.altKey ? Math.round(v * 10) / 10 : Math.round(v);
            if (drag.kind === 'part') {
                setPartRaw(partScope(), a, drag.key, { dx: q(drag.v0.dx + dx), dy: q(drag.v0.dy + dy), hidden: drag.v0.hidden });
                drag.moved = true; drawEditor();
            } else if (drag.kind === 'anim') {
                setAnimEdit(a, q(drag.o0.dx + dx), q(drag.o0.dy + dy));
                drag.moved = true; drawEditor();
            } else if (drag.kind === 'view') {
                S.editView.M = mul(tr(p[0] - drag.start[0], p[1] - drag.start[1]), drag.M0);
                drawEditor();
            }
        });
        const end = (e) => {
            pointers.delete(e.pointerId);
            if (drag && drag.moved) afterEdit();
            if (!pointers.size) drag = null;
        };
        cv.addEventListener('pointerup', end);
        cv.addEventListener('pointercancel', end);
        cv.addEventListener('wheel', (e) => {
            if (!S.editView) return;
            e.preventDefault();
            const p = toCanvas(e);
            const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
            S.editView.M = mul(tr(p[0], p[1]), mul(sc(k), mul(tr(-p[0], -p[1]), S.editView.M)));
            drawEditor();
        }, { passive: false });

        window.addEventListener('keydown', (e) => {
            if (S.tab !== 'editor' || /input|select|textarea/i.test((document.activeElement || {}).tagName || '')) return;
            const step = e.shiftKey ? 10 : 1;
            const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
            if (!d) return;
            const a = editAnimObj(); if (!a) return;
            e.preventDefault();
            if (S.editMode === 'part' && S.selPart) {
                const v = getPartRaw(partScope(), a, S.selPart);
                setPartRaw(partScope(), a, S.selPart, { dx: v.dx + d[0], dy: v.dy + d[1], hidden: v.hidden });
            } else {
                const o = animEdit(a.id);
                setAnimEdit(a, o.dx + d[0], o.dy + d[1]);
            }
            afterEdit();
        });

        // ---- exportación
        document.querySelectorAll('input[name="atlasFormat"]').forEach(r => r.addEventListener('change', refreshFormat));
        $('selAtlasResizeFactor').addEventListener('change', refreshFormat);
        $('btnRunAtlas').addEventListener('click', ejecutarAtlasBaker);
        $('btnAtlasDownloadAgain').addEventListener('click', () => { if (S.lastExport) download(S.lastExport.blob, S.lastExport.name); });
        refreshFormat();

        window.addEventListener('resize', () => { viewCache.clear(); if (S.tab === 'editor') { S.editView = null; drawEditor(); } else drawPreview(); });
        S.tab = 'anims';
    }

    function setPlaying(on) {
        S.playing = on;
        const ic = $('icoAtlasPlay'); if (ic) ic.src = `assets/icons/${on ? 'pause' : 'play'}.svg`;
        if (on) startLoop();
    }

    // ====================================================================
    //  HISTORIAL
    // ====================================================================
    function save() { if (typeof window.autoSaveHistory === 'function') window.autoSaveHistory(); }

    window.HistoryAdapter = {
        capture: async () => {
            if (!S.anim) return null;
            let thumb = null;
            const cv = $('atlasPreviewCanvas');
            if (cv && cv.width > 1 && S.model) thumb = await new Promise(res => cv.toBlob(res, 'image/png'));
            return {
                fileName: S.anim && S.maps.length ? (S.model && S.model.name ? S.model.name : stripExt(S.maps[0].pngName)) : S.anim.name,
                thumb,
                data: {
                    anim: { name: S.anim.name, file: S.anim.file },
                    maps: S.maps.map(m => ({ jsonName: m.jsonName, jsonFile: m.jsonFile || new Blob([JSON.stringify(m.json)], { type: 'application/json' }), pngName: m.pngName, png: m.png })),
                    char: S.char ? { name: S.char.name, file: S.char.file } : null,
                    source: S.source,
                    edits: S.edits,
                    anims: S.anims.map(a => ({ key: a.src.type + ':' + a.src.ref + ':' + a.name, include: a.include, fps: a.fps, loop: a.loop })),
                    sel: S.sel, editAnim: S.editAnim,
                    fields: {
                        name: $('txtAtlasExportName').value, scale: $('selAtlasResizeFactor').value, custom: $('inpAtlasResizeCustom').value,
                        compress: $('selAtlasCompress').value, pad: $('selAtlasPadding').value, raw: isRaw(),
                        dedupe: $('chkAtlasDedupe').checked, png: $('chkAtlasPng').checked, xml: $('chkAtlasXml').checked, json: $('chkAtlasJson').checked
                    }
                }
            };
        },
        restore: async (d) => {
            if (!d || !d.anim) return;
            const asFile = (b, n) => b instanceof File ? b : new File([b], n);
            const files = [asFile(d.anim.file, d.anim.name)];
            (d.maps || []).forEach(m => { files.push(asFile(m.jsonFile, m.jsonName)); files.push(asFile(m.png, m.pngName)); });
            S.source = d.source || 'auto';
            $('atlasSourceSel').value = S.source;
            const fl = d.fields || {};
            $('txtAtlasExportName').value = fl.name || '';
            if (fl.scale) $('selAtlasResizeFactor').value = fl.scale;
            if (fl.custom) $('inpAtlasResizeCustom').value = fl.custom;
            if (fl.compress) $('selAtlasCompress').value = fl.compress;
            if (fl.pad != null) $('selAtlasPadding').value = fl.pad;
            document.querySelector(`input[name="atlasFormat"][value="${fl.raw ? 'raw' : 'sparrow'}"]`).checked = true;
            ['dedupe', 'png', 'xml', 'json'].forEach(k => { const el = $({ dedupe: 'chkAtlasDedupe', png: 'chkAtlasPng', xml: 'chkAtlasXml', json: 'chkAtlasJson' }[k]); if (el && fl[k] !== undefined) el.checked = !!fl[k]; });
            refreshFormat();
            if (d.char) S.char = { name: d.char.name, file: d.char.file, json: parseJson(await readText(d.char.file)) };
            S.edits = normEdits(d.edits);
            await ingest(files);
            if (Array.isArray(d.anims)) {
                const m = new Map(d.anims.map(x => [x.key, x]));
                S.anims.forEach(a => { const x = m.get(a.src.type + ':' + a.src.ref + ':' + a.name); if (x) { a.include = x.include; a.fps = x.fps; a.loop = x.loop; } });
                renderAnimList();
            }
            S.editAnim = Math.min(d.editAnim || 0, S.anims.length - 1);
            fillEditSelect();
            selectAnim(Math.min(d.sel || 0, S.anims.length - 1));
            markButtons();
        }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
