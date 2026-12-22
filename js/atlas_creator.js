// =====================================================================
//  CONVERSOR ANIMATE ATLAS · CREAR MI PERSONAJE
//  · Proyecto con piezas (imágenes sueltas o .zip) y animaciones hechas a mano.
//  · Cada frame es una lista de piezas con posición, escala, giro, opacidad y volteo
//    (el orden de la lista es el orden de las capas: la primera queda hasta atrás).
//  · "Generar personaje" arma un Texture Atlas de Animate (Animation.json + spritemap)
//    y un character.json de Psych, y los abre en el conversor para exportar a Sparrow.
// =====================================================================
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const A = () => window.AtlasAPI;
    const toast = (m, t, ms) => { if (window.UI) window.UI.toast(m, t || 'info', ms); };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const FNF = ['idle', 'singLEFT', 'singDOWN', 'singUP', 'singRIGHT', 'singLEFTmiss', 'singDOWNmiss', 'singUPmiss', 'singRIGHTmiss',
        'danceLeft', 'danceRight', 'hey', 'hurt', 'scared', 'idle-loop', 'singLEFT-alt', 'singDOWN-alt', 'singUP-alt', 'singRIGHT-alt'];

    const C = {
        on: false,
        name: 'mi_personaje',
        parts: [],          // { id, name, canvas, w, h, cx, cy, blob, alpha }
        anims: [],          // { name, fps, loop, frames: [{ items: [{ p, x, y, sx, sy, r, a, fx }] }] }
        anim: 0, frame: 0,
        selP: null,         // id de la pieza elegida
        scope: 'frame',
        step: clamp(parseInt(localStorage.getItem('cr_step'), 10) || 1, 1, 10),
        playing: false, acc: 0, last: 0,
        view: null,         // { k, ox, oy } en píxeles del canvas
        undo: [],
        seq: 0
    };
    window.AtlasCreator = C;

    const newItem = (p, x, y) => ({ p, x: Math.round(x || 0), y: Math.round(y || 0), sx: 1, sy: 1, r: 0, a: 1, fx: false });
    const newAnim = (name, items) => ({ name, fps: 24, loop: false, frames: [{ items: items || [] }] });
    const partById = (id) => C.parts.find(p => p.id === id) || null;
    const cur = () => C.anims[C.anim] || null;
    const curFrame = () => { const a = cur(); return a ? a.frames[C.frame] || null : null; };
    const itemOf = (fr, p) => (fr && p ? fr.items.find(i => i.p === p) || null : null);
    const busy = () => /input|select|textarea/i.test((document.activeElement || {}).tagName || '');

    function sanitize(s) {
        return String(s || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '') || 'pieza';
    }
    function uniquePart(base, except) {
        let n = base, i = 2;
        while (C.parts.some(p => p !== except && p.name === n)) n = base + '_' + (i++);
        return n;
    }
    function uniqueAnim(base, except) {
        let n = base, i = 2;
        while (C.anims.some(a => a !== except && a.name === n)) n = base + '_' + (i++);
        return n;
    }
    const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

    // ------------------------------------------------------------------ geometría
    // M = T(x,y) · R(r) · S(sx,sy) · T(-w/2,-h/2)   (mismo formato [a,b,c,d,tx,ty] que Animate)
    function itemMatrix(it, p) {
        const r = (it.r || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
        const sx = (it.sx || 1) * (it.fx ? -1 : 1), sy = it.sy || 1;
        const a = c * sx, b = s * sx, cc = -s * sy, d = c * sy;
        return [a, b, cc, d, it.x - a * p.w / 2 - cc * p.h / 2, it.y - b * p.w / 2 - d * p.h / 2];
    }
    function itemCorners(it, p) {
        const M = itemMatrix(it, p);
        return [[0, 0], [p.w, 0], [p.w, p.h], [0, p.h]].map(([x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]);
    }
    function framesBounds(frames) {
        let b = null;
        frames.forEach(fr => fr.items.forEach(it => {
            const p = partById(it.p); if (!p) return;
            itemCorners(it, p).forEach(([x, y]) => {
                if (!b) b = { x0: x, y0: y, x1: x, y1: y };
                else { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); }
            });
        }));
        return b;
    }

    // ------------------------------------------------------------------ deshacer
    function pushUndo() {
        C.undo.push(JSON.stringify({ anims: C.anims, anim: C.anim, frame: C.frame }));
        if (C.undo.length > 100) C.undo.shift();
    }
    function undo() {
        const s = C.undo.pop();
        if (!s) { toast('No hay nada que deshacer.', 'info'); return; }
        const o = JSON.parse(s);
        C.anims = o.anims;
        C.anim = clamp(o.anim, 0, C.anims.length - 1);
        C.frame = clamp(o.frame, 0, cur() ? cur().frames.length - 1 : 0);
        changed();
    }

    // ------------------------------------------------------------------ dibujo
    function drawFrame(g, fr, alpha, v) {
        if (!fr) return;
        for (const it of fr.items) {
            const p = partById(it.p); if (!p) continue;
            const M = itemMatrix(it, p);
            g.setTransform(v.k * M[0], v.k * M[1], v.k * M[2], v.k * M[3], v.k * M[4] + v.ox, v.k * M[5] + v.oy);
            g.globalAlpha = alpha * clamp(it.a, 0, 1);
            g.imageSmoothingEnabled = v.k < 2;
            g.drawImage(p.canvas, 0, 0);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
    }

    function canvas() {
        const cv = $('crCanvas');
        if (A() && A().sizeCanvas) A().sizeCanvas(cv);
        return cv;
    }

    function fit() {
        const cv = $('crCanvas'); const a = cur();
        const W = cv.width || 600, H = cv.height || 600;
        const b = (a && framesBounds(a.frames)) || { x0: -200, y0: -200, x1: 200, y1: 200 };
        const bw = Math.max(40, b.x1 - b.x0), bh = Math.max(40, b.y1 - b.y0);
        const k = clamp(Math.min(W / (bw * 1.18), H / (bh * 1.18)), 0.02, 6);
        C.view = { k, ox: W / 2 - k * (b.x0 + b.x1) / 2, oy: H / 2 - k * (b.y0 + b.y1) / 2 };
    }

    function draw() {
        if (!C.on) return;
        const cv = canvas(); const g = cv.getContext('2d');
        const W = cv.width, H = cv.height;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, W, H);
        $('crEmpty').style.display = C.parts.length ? 'none' : '';
        const a = cur(); if (!a) return;
        if (!C.view) fit();
        const v = C.view;
        // origen del personaje
        g.save();
        g.strokeStyle = 'rgba(255, 51, 102, 0.5)'; g.lineWidth = Math.max(1, W / 600); g.setLineDash([6, 5]);
        g.beginPath(); g.moveTo(v.ox, 0); g.lineTo(v.ox, H); g.moveTo(0, v.oy); g.lineTo(W, v.oy); g.stroke();
        g.restore();
        // papel cebolla
        if ($('crOnion').checked && !C.playing && a.frames.length > 1) {
            const pf = C.frame > 0 ? C.frame - 1 : (a.loop ? a.frames.length - 1 : -1);
            if (pf >= 0 && pf !== C.frame) drawFrame(g, a.frames[pf], 0.28, v);
        }
        drawFrame(g, a.frames[C.frame], 1, v);
        // pieza elegida
        const it = itemOf(curFrame(), C.selP), p = partById(C.selP);
        if (it && p && !C.playing) {
            const pts = itemCorners(it, p).map(([x, y]) => [x * v.k + v.ox, y * v.k + v.oy]);
            g.save();
            g.lineWidth = Math.max(1.5, W / 420);
            g.setLineDash([7, 5]);
            g.strokeStyle = '#ff3366';
            g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
            g.setLineDash([]);
            g.fillStyle = '#ff3366';
            g.beginPath(); g.arc(it.x * v.k + v.ox, it.y * v.k + v.oy, Math.max(3, W / 200), 0, Math.PI * 2); g.fill();
            g.restore();
        }
    }

    let stripTimer = 0;
    function renderStrip() {
        clearTimeout(stripTimer);
        const box = $('crStrip'); const a = cur();
        box.innerHTML = '';
        if (!a) return;
        const b = framesBounds(a.frames) || { x0: -50, y0: -50, x1: 50, y1: 50 };
        const S = 96, k = Math.min((S - 8) / Math.max(1, b.x1 - b.x0), (S - 8) / Math.max(1, b.y1 - b.y0));
        const v = { k, ox: S / 2 - k * (b.x0 + b.x1) / 2, oy: S / 2 - k * (b.y0 + b.y1) / 2 };
        a.frames.forEach((fr, i) => {
            const bt = document.createElement('button');
            bt.type = 'button'; bt.title = 'Frame ' + (i + 1);
            if (i === C.frame) bt.className = 'sel';
            const cv = document.createElement('canvas'); cv.width = cv.height = S;
            drawFrame(cv.getContext('2d'), fr, 1, v);
            const sp = document.createElement('span'); sp.textContent = i + 1;
            bt.append(cv, sp);
            bt.addEventListener('click', () => goFrame(i));
            box.append(bt);
        });
        const add = document.createElement('button');
        add.type = 'button'; add.className = 'at-cr-add'; add.title = 'Duplicar este frame'; add.textContent = '+';
        add.addEventListener('click', () => frameOp('dup'));
        box.append(add);
        const sel = box.querySelector('button.sel');
        if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    const stripLater = () => { clearTimeout(stripTimer); stripTimer = setTimeout(renderStrip, 140); };

    function renderParts() {
        const box = $('crParts'); box.innerHTML = '';
        const fr = curFrame();
        C.parts.forEach(p => {
            const row = document.createElement('div');
            const inFrame = !!itemOf(fr, p.id);
            row.className = 'at-cr-part' + (inFrame ? ' in' : '') + (p.id === C.selP ? ' sel' : '');
            row.title = inFrame ? 'Elegir esta pieza' : 'Agregar al frame';
            if (!p.thumb) {
                p.thumb = document.createElement('canvas'); p.thumb.width = p.thumb.height = 76;
                const g = p.thumb.getContext('2d'); const k = Math.min(70 / p.w, 70 / p.h);
                g.drawImage(p.canvas, (76 - p.w * k) / 2, (76 - p.h * k) / 2, p.w * k, p.h * k);
            }
            const txt = document.createElement('div'); txt.className = 'at-cr-part-txt';
            const n = C.anims.reduce((s, a) => s + a.frames.filter(f => itemOf(f, p.id)).length, 0);
            txt.innerHTML = `<b></b><small>${p.w}×${p.h} px · ${inFrame ? 'en este frame' : 'toca para agregar'}${n ? ' · ' + n + ' frame' + (n > 1 ? 's' : '') : ''}</small>`;
            txt.querySelector('b').textContent = p.name;
            const del = document.createElement('button');
            del.type = 'button'; del.title = 'Borrar la pieza del proyecto';
            del.innerHTML = '<img src="assets/icons/trash.svg" class="icon-black" alt="Borrar">';
            del.addEventListener('click', (e) => { e.stopPropagation(); deletePart(p); });
            row.append(p.thumb, txt, del);
            row.addEventListener('click', () => pickPart(p));
            box.append(row);
        });
    }

    function fillSel() {
        const it = itemOf(curFrame(), C.selP), p = partById(C.selP);
        const lbl = $('crSelLbl');
        if (!p) lbl.textContent = 'Toca una pieza en el lienzo o en la lista.';
        else if (!it) lbl.innerHTML = `<b></b> no está en este frame. Tócala en la lista para agregarla.`;
        else lbl.innerHTML = `<b></b> · capa ${curFrame().items.indexOf(it) + 1} de ${curFrame().items.length}`;
        const b = lbl.querySelector('b'); if (b && p) b.textContent = p.name;
        const set = (id, v) => { const el = $(id); el.disabled = !it; if (document.activeElement !== el) el.value = it ? v : ''; };
        set('crX', it && it.x); set('crY', it && it.y);
        set('crScale', it && Math.round(it.sx * 1000) / 10); set('crScaleY', it && Math.round(it.sy * 1000) / 10);
        set('crRot', it && Math.round(it.r * 10) / 10); set('crAlpha', it && Math.round(it.a * 100));
    }

    function renderPanel() {
        const sel = $('crAnim');
        sel.innerHTML = '';
        C.anims.forEach((a, i) => { const o = document.createElement('option'); o.value = i; o.textContent = `${a.name} (${a.frames.length})`; sel.append(o); });
        sel.value = C.anim;
        const a = cur();
        if (document.activeElement !== $('crAnimName')) $('crAnimName').value = a ? a.name : '';
        if (document.activeElement !== $('crName')) $('crName').value = C.name;
        $('crFps').textContent = (a ? a.fps : 24) + ' FPS';
        $('crLoop').checked = !!(a && a.loop);
        $('crFrameLbl').textContent = a ? `${C.frame + 1} / ${a.frames.length}` : '0 / 0';
        document.querySelectorAll('#crSteps [data-step]').forEach(b => b.classList.toggle('sel', +b.dataset.step === C.step));
        document.querySelectorAll('#crScope [data-scope]').forEach(b => b.classList.toggle('sel', b.dataset.scope === C.scope));
        $('crPlayIco').src = `assets/icons/${C.playing ? 'pause' : 'play'}.svg`;
        renderParts();
        fillSel();
    }

    function changed(light) {
        if (!light) renderPanel(); else { fillSel(); $('crFrameLbl').textContent = cur() ? `${C.frame + 1} / ${cur().frames.length}` : '0 / 0'; }
        draw();
        stripLater();
        save();
    }

    let saveTimer = 0;
    function save() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { if (typeof window.autoSaveHistory === 'function' && C.parts.length) window.autoSaveHistory(); }, 400);
    }

    // ------------------------------------------------------------------ edición
    function goFrame(i) {
        const a = cur(); if (!a) return;
        C.frame = clamp(i, 0, a.frames.length - 1);
        changed();
    }
    function goAnim(i) {
        C.anim = clamp(i, 0, C.anims.length - 1);
        C.frame = 0; C.view = null; setPlay(false);
        changed();
    }

    function targets() {
        const a = cur(); if (!a || !C.selP) return [];
        if (C.scope === 'all') return a.frames.map(f => itemOf(f, C.selP)).filter(Boolean);
        const it = itemOf(curFrame(), C.selP);
        return it ? [it] : [];
    }
    function needSel() {
        if (targets().length) return true;
        toast(C.selP ? 'Esa pieza no está en este frame: tócala en la lista para agregarla.' : 'Primero elige una pieza (tócala en el lienzo o en la lista).', 'warn');
        return false;
    }

    function move(dx, dy) {
        if (!needSel()) return;
        pushUndo();
        targets().forEach(it => { it.x = Math.round(it.x + dx); it.y = Math.round(it.y + dy); });
        changed(true);
    }
    // Valor absoluto desde los campos (en "todos los frames" X/Y se mueven lo mismo que el frame actual)
    function setField(key, raw) {
        const it = itemOf(curFrame(), C.selP);
        const v = parseFloat(raw);
        if (!it || !Number.isFinite(v)) { fillSel(); return; }
        pushUndo();
        const t = targets();
        if (key === 'x' || key === 'y') { const d = Math.round(v) - it[key]; t.forEach(o => { o[key] += d; }); }
        else if (key === 'sx' || key === 'sy') t.forEach(o => { o[key] = clamp(v, 1, 1000) / 100; });
        else if (key === 'r') t.forEach(o => { o.r = ((v % 360) + 360) % 360 > 180 ? ((v % 360) + 360) % 360 - 360 : ((v % 360) + 360) % 360; });
        else if (key === 'a') t.forEach(o => { o.a = clamp(v, 0, 100) / 100; });
        changed(true);
    }

    function partOp(op) {
        const a = cur(); if (!a) return;
        if (!needSel()) return;
        pushUndo();
        const frames = C.scope === 'all' ? a.frames : [curFrame()];
        const it0 = itemOf(curFrame(), C.selP);
        frames.forEach(fr => {
            const it = itemOf(fr, C.selP); if (!it) return;
            const i = fr.items.indexOf(it);
            if (op === 'flip') it.fx = !(it0 ? it0.fx : it.fx);
            else if (op === 'rotl' || op === 'rotr') { let r = it.r + (op === 'rotl' ? -15 : 15); if (r > 180) r -= 360; if (r <= -180) r += 360; it.r = r; }
            else if (op === 'up' && i < fr.items.length - 1) { fr.items.splice(i, 1); fr.items.splice(i + 1, 0, it); }
            else if (op === 'down' && i > 0) { fr.items.splice(i, 1); fr.items.splice(i - 1, 0, it); }
            else if (op === 'remove') fr.items.splice(i, 1);
        });
        changed();
    }

    function pickPart(p) {
        const a = cur(); if (!a) return;
        C.selP = p.id;
        const fr = curFrame();
        if (!itemOf(fr, p.id)) {
            pushUndo();
            const frames = C.scope === 'all' ? a.frames : [fr];
            frames.forEach(f => { if (!itemOf(f, p.id)) f.items.push(newItem(p.id, p.cx, p.cy)); });
            if (framesBounds(a.frames) && a.frames.reduce((s, f) => s + f.items.length, 0) === frames.length) C.view = null;
        }
        changed();
    }

    function deletePart(p) {
        const n = C.anims.reduce((s, a) => s + a.frames.filter(f => itemOf(f, p.id)).length, 0);
        if (n && !confirm(`¿Borrar "${p.name}"? Se quitará de ${n} frame${n > 1 ? 's' : ''}.`)) return;
        pushUndo();
        C.anims.forEach(a => a.frames.forEach(f => { f.items = f.items.filter(i => i.p !== p.id); }));
        C.parts = C.parts.filter(x => x !== p);
        if (C.selP === p.id) C.selP = null;
        changed();
    }

    function frameOp(op) {
        const a = cur(); if (!a) return;
        setPlay(false);
        pushUndo();
        const i = C.frame;
        if (op === 'dup') { a.frames.splice(i + 1, 0, clone(a.frames[i])); C.frame = i + 1; }
        else if (op === 'empty') { a.frames.splice(i + 1, 0, { items: [] }); C.frame = i + 1; }
        else if (op === 'del') {
            if (a.frames.length === 1) a.frames[0].items = [];
            else { a.frames.splice(i, 1); C.frame = Math.min(i, a.frames.length - 1); }
        }
        else if (op === 'left' && i > 0) { const f = a.frames.splice(i, 1)[0]; a.frames.splice(i - 1, 0, f); C.frame = i - 1; }
        else if (op === 'right' && i < a.frames.length - 1) { const f = a.frames.splice(i, 1)[0]; a.frames.splice(i + 1, 0, f); C.frame = i + 1; }
        else { C.undo.pop(); return; }
        changed();
    }

    function animOp(op) {
        const a = cur();
        setPlay(false);
        pushUndo();
        if (op === 'add') {
            const free = FNF.find(n => !C.anims.some(x => x.name === n)) || 'anim';
            const start = curFrame() ? clone(curFrame().items) : [];
            C.anims.push(newAnim(uniqueAnim(free), start));
            C.anim = C.anims.length - 1; C.frame = 0;
            toast(`Animación "${cur().name}" creada con la pose del frame actual. Cámbiale el nombre si quieres.`, 'ok');
        } else if (op === 'dup' && a) {
            const b = clone(a); b.name = uniqueAnim(a.name + '_copia');
            C.anims.splice(C.anim + 1, 0, b); C.anim++; C.frame = 0;
        } else if (op === 'del' && a) {
            const used = a.frames.some(f => f.items.length);
            if (used && !confirm(`¿Borrar la animación "${a.name}"?`)) { C.undo.pop(); return; }
            C.anims.splice(C.anim, 1);
            if (!C.anims.length) C.anims.push(newAnim('idle'));
            C.anim = Math.min(C.anim, C.anims.length - 1); C.frame = 0;
        } else { C.undo.pop(); return; }
        C.view = null;
        changed();
    }

    function renameAnim(raw) {
        const a = cur(); if (!a) return;
        const n = String(raw || '').trim().replace(/[^\w\- .]/g, '_');
        if (!n || n === a.name) { renderPanel(); return; }
        pushUndo();
        a.name = uniqueAnim(n, a);
        changed();
    }

    // ------------------------------------------------------------------ reproducción
    function setPlay(on) {
        const a = cur();
        if (on && a && !a.loop && C.frame >= a.frames.length - 1) C.frame = 0;
        C.playing = !!on && !!a && a.frames.length > 1;
        C.acc = 0; C.last = performance.now();
        $('crPlayIco').src = `assets/icons/${C.playing ? 'pause' : 'play'}.svg`;
        if (C.playing) requestAnimationFrame(tick);
        else draw();
    }
    function tick(t) {
        if (!C.playing || !C.on) return;
        const a = cur(); if (!a) return;
        C.acc += Math.min(250, t - C.last); C.last = t;
        const dt = 1000 / clamp(a.fps || 24, 1, 120);
        let moved = false;
        while (C.acc >= dt) {
            C.acc -= dt; moved = true;
            if (C.frame < a.frames.length - 1) C.frame++;
            else if (a.loop) C.frame = 0;
            else { setPlay(false); break; }
        }
        if (moved) {
            draw();
            $('crFrameLbl').textContent = `${C.frame + 1} / ${a.frames.length}`;
            $('crStrip').querySelectorAll('button').forEach((b, i) => b.classList.toggle('sel', i === C.frame));
        }
        if (C.playing) requestAnimationFrame(tick);
    }

    // ------------------------------------------------------------------ importar piezas
    function nameFromPath(path) {
        const parts = String(path).split(/[\\/]/).filter(Boolean);
        const file = parts.pop() || 'pieza';
        let base = file.replace(/\.[^.]+$/, '');
        if (/^[\d_\-\s]+$/.test(base) && parts.length) base = parts[parts.length - 1] + base;   // carpeta/0001.png -> carpeta0001
        return sanitize(base);
    }

    async function loadBitmap(blob) {
        if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) { /* se intenta con <img> */ } }
        const url = URL.createObjectURL(blob);
        try {
            const img = new Image();
            await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('imagen no válida')); img.src = url; });
            return img;
        } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }

    function makePart(name, img, blob, trim) {
        const W = img.width, H = img.height;
        const full = document.createElement('canvas'); full.width = W; full.height = H;
        const g = full.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        let x0 = 0, y0 = 0, w = W, h = H, cut = false;
        if (trim) {
            const d = g.getImageData(0, 0, W, H).data;
            let minX = W, minY = H, maxX = -1, maxY = -1;
            for (let y = 0; y < H; y++) {
                const o = y * W * 4;
                for (let x = 0; x < W; x++) {
                    if (d[o + x * 4 + 3]) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
                }
            }
            if (maxX >= 0 && (minX > 0 || minY > 0 || maxX < W - 1 || maxY < H - 1)) {
                x0 = minX; y0 = minY; w = maxX - minX + 1; h = maxY - minY + 1; cut = true;
            }
        }
        let cv = full;
        if (cut) {
            cv = document.createElement('canvas'); cv.width = w; cv.height = h;
            cv.getContext('2d').drawImage(full, x0, y0, w, h, 0, 0, w, h);
        }
        return {
            id: 'p' + (++C.seq), name: uniquePart(sanitize(name)), canvas: cv, w, h,
            // centro de la pieza respecto al centro de la imagen original: si todas las capas
            // vienen del mismo lienzo, quedan acomodadas solas
            cx: Math.round(x0 + w / 2 - W / 2), cy: Math.round(y0 + h / 2 - H / 2),
            blob: cut ? null : blob, alpha: null
        };
    }

    const seqPrefix = (n) => { const m = /^(.*?)[_\-\s]*\d+$/.exec(n); return m && m[1] ? m[1] : null; };

    async function importFiles(files) {
        const list = [];
        if (typeof mostrarCargaGlobal === 'function') mostrarCargaGlobal('IMPORTANDO PIEZAS', 'Leyendo las imágenes...');
        try {
            for (const f of files) {
                if (/\.zip$/i.test(f.name)) {
                    if (typeof JSZip === 'undefined') throw new Error('No se pudo cargar el lector de ZIP.');
                    const z = await JSZip.loadAsync(f);
                    const ents = Object.values(z.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|\.)/.test(e.name) && /\.(png|webp|jpe?g)$/i.test(e.name) && window.Importador.sano(f, e.name));
                    for (const e of ents) list.push({ name: nameFromPath(e.name), blob: await e.async('blob') });
                } else if (/\.(png|webp|jpe?g|gif|bmp)$/i.test(f.name) || (f.type || '').startsWith('image/')) {
                    list.push({ name: nameFromPath(f.name), blob: f });
                }
            }
            if (!list.length) { toast('No encontré imágenes (PNG, WEBP, JPG) en lo que subiste.', 'warn'); return; }
            list.sort((a, b) => natural(a.name, b.name));
            const trim = $('crTrim').checked;
            const fresh = !C.anims.some(a => a.frames.some(f => f.items.length));
            const added = [];
            for (const it of list) {
                Carga.avance(list.indexOf(it), list.length, { unidad: 'imágenes', detalle: 'Recortando ' + it.name });
                await Carga.respirar();
                try { added.push(makePart(it.name, await loadBitmap(it.blob), it.blob, trim)); }
                catch (e) { if (window.UI) window.UI.log('warn', `Creador · ${it.name}: ${e.message}`); }
            }
            if (!added.length) { toast('No se pudo leer ninguna imagen.', 'err'); return; }
            pushUndo();
            C.parts.push(...added);
            const groups = groupSeq(added);
            const inSeq = groups.reduce((s, g) => s + g.parts.length, 0);
            if (fresh && groups.length && inSeq >= added.length * 0.6) {
                seqToAnims(added, true);
                toast(`${added.length} imágenes → ${groups.length} animación${groups.length > 1 ? 'es' : ''} (${groups.map(g => g.name).join(', ')}). Revisa los nombres.`, 'ok', 6000);
            } else {
                const fr = curFrame();
                if (fr && !fr.items.length) {
                    added.forEach(p => fr.items.push(newItem(p.id, p.cx, p.cy)));
                    C.selP = added[added.length - 1].id;
                    toast(`${added.length} pieza${added.length > 1 ? 's' : ''} agregada${added.length > 1 ? 's' : ''} al frame. Arrástralas para acomodarlas.`, 'ok');
                } else {
                    toast(`${added.length} pieza${added.length > 1 ? 's' : ''} lista${added.length > 1 ? 's' : ''}: tócala${added.length > 1 ? 's' : ''} en la lista para ponerla${added.length > 1 ? 's' : ''} en el frame.`, 'ok');
                }
            }
            C.view = null;
            changed();
        } catch (e) {
            toast(e.message, 'err');
        } finally {
            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
        }
    }

    function groupSeq(parts) {
        const map = new Map();
        parts.forEach(p => {
            const pre = seqPrefix(p.name); if (!pre) return;
            if (!map.has(pre)) map.set(pre, []);
            map.get(pre).push(p);
        });
        return [...map.entries()].filter(([, ps]) => ps.length >= 2).map(([name, ps]) => ({ name, parts: ps.sort((a, b) => natural(a.name, b.name)) }));
    }

    // idle0000, idle0001... -> animación "idle" con un frame por imagen
    function seqToAnims(parts, noUndo) {
        const groups = groupSeq(parts || C.parts);
        if (!groups.length) { toast('No encontré nombres con número al final (por ejemplo idle0000.png, idle0001.png...).', 'warn'); return false; }
        if (!noUndo) pushUndo();
        // quita las animaciones vacías que estaban de relleno
        C.anims = C.anims.filter(a => a.frames.some(f => f.items.length));
        let first = -1;
        groups.forEach(g => {
            const frames = g.parts.map(p => ({ items: [newItem(p.id, p.cx, p.cy)] }));
            let a = C.anims.find(x => x.name === g.name);
            if (a) a.frames = frames;
            else { a = newAnim(g.name); a.frames = frames; C.anims.push(a); }
            if (first < 0) first = C.anims.indexOf(a);
        });
        if (!C.anims.length) C.anims.push(newAnim('idle'));
        C.anim = Math.max(0, first); C.frame = 0; C.selP = null; C.view = null;
        if (!noUndo) { changed(); toast(`${groups.length} animación${groups.length > 1 ? 'es' : ''} creada${groups.length > 1 ? 's' : ''}: ${groups.map(g => g.name).join(', ')}.`, 'ok'); }
        return true;
    }

    // ------------------------------------------------------------------ lienzo: tocar, arrastrar, zoom
    function bindStage() {
        const cv = $('crCanvas');
        const ptrs = new Map();
        let drag = null;
        const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
        const toWorld = (p) => ({ x: (p.x - C.view.ox) / C.view.k, y: (p.y - C.view.oy) / C.view.k });

        function alphaAt(p, x, y) {
            if (!p.alpha) {
                const d = p.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, p.w, p.h).data;
                p.alpha = new Uint8Array(p.w * p.h);
                for (let i = 0; i < p.alpha.length; i++) p.alpha[i] = d[i * 4 + 3];
            }
            return p.alpha[y * p.w + x];
        }
        function hit(w) {
            const fr = curFrame(); if (!fr) return null;
            const local = (it, p) => { const Mi = A().inv(itemMatrix(it, p)); return A().apply(Mi, w.x, w.y); };
            for (let i = fr.items.length - 1; i >= 0; i--) {
                const it = fr.items[i], p = partById(it.p); if (!p) continue;
                const [lx, ly] = local(it, p);
                if (lx >= 0 && ly >= 0 && lx < p.w && ly < p.h && alphaAt(p, Math.floor(lx), Math.floor(ly)) > 16) return it;
            }
            // la pieza elegida también se puede tomar por sus huecos transparentes
            const s = itemOf(fr, C.selP), sp = partById(C.selP);
            if (s && sp) { const [lx, ly] = local(s, sp); if (lx >= 0 && ly >= 0 && lx < sp.w && ly < sp.h) return s; }
            return null;
        }

        cv.addEventListener('pointerdown', (e) => {
            if (!C.on || !cur()) return;
            if (!C.view) fit();
            try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ }
            ptrs.set(e.pointerId, pt(e));
            if (ptrs.size === 2) {
                if (drag && drag.mode === 'move' && drag.moved === false) C.undo.pop();
                const [a, b] = [...ptrs.values()];
                drag = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, v0: Object.assign({}, C.view) };
                return;
            }
            if (ptrs.size > 2) return;
            setPlay(false);
            const p = pt(e), w = toWorld(p);
            const it = e.shiftKey || e.button === 1 ? null : hit(w);
            if (it) {
                C.selP = it.p;
                pushUndo();
                drag = { mode: 'move', w0: w, orig: targets().map(o => [o, o.x, o.y]), moved: false };
                renderParts(); fillSel(); draw();
            } else {
                drag = { mode: 'pan', p0: p, ox: C.view.ox, oy: C.view.oy, moved: false };
            }
        });
        cv.addEventListener('pointermove', (e) => {
            if (!ptrs.has(e.pointerId) || !drag) return;
            ptrs.set(e.pointerId, pt(e));
            if (drag.mode === 'pinch' && ptrs.size >= 2) {
                const [a, b] = [...ptrs.values()];
                const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                const k = clamp(drag.v0.k * d / drag.d0, 0.02, 40);
                const wx = (drag.mid.x - drag.v0.ox) / drag.v0.k, wy = (drag.mid.y - drag.v0.oy) / drag.v0.k;
                C.view = { k, ox: mid.x - wx * k, oy: mid.y - wy * k };
                draw();
            } else if (drag.mode === 'move') {
                const w = toWorld(pt(e));
                const dx = Math.round(w.x - drag.w0.x), dy = Math.round(w.y - drag.w0.y);
                if (!drag.moved && !dx && !dy) return;
                drag.moved = true;
                drag.orig.forEach(([o, x, y]) => { o.x = x + dx; o.y = y + dy; });
                draw(); fillSel();
            } else if (drag.mode === 'pan') {
                const p = pt(e);
                if (Math.abs(p.x - drag.p0.x) + Math.abs(p.y - drag.p0.y) > 4) drag.moved = true;
                C.view.ox = drag.ox + p.x - drag.p0.x; C.view.oy = drag.oy + p.y - drag.p0.y;
                draw();
            }
        });
        const end = (e) => {
            if (!ptrs.has(e.pointerId)) return;
            ptrs.delete(e.pointerId);
            if (!drag) return;
            if (drag.mode === 'pinch') { if (ptrs.size === 0) drag = null; return; }
            if (drag.mode === 'move') { if (!drag.moved) C.undo.pop(); else changed(); }
            else if (drag.mode === 'pan' && !drag.moved && C.selP) { C.selP = null; renderParts(); fillSel(); draw(); }
            drag = null;
        };
        cv.addEventListener('pointerup', end);
        cv.addEventListener('pointercancel', end);
        cv.addEventListener('wheel', (e) => {
            if (!C.on || !C.view) return;
            e.preventDefault();
            const p = pt(e);
            const k0 = C.view.k, k = clamp(k0 * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), 0.02, 40);
            C.view = { k, ox: p.x - (p.x - C.view.ox) * k / k0, oy: p.y - (p.y - C.view.oy) * k / k0 };
            draw();
        }, { passive: false });
    }

    // ------------------------------------------------------------------ generar el personaje
    const r6 = (v) => Math.round(v * 1e6) / 1e6;

    async function build() {
        const base = sanitize(C.name) || 'mi_personaje';
        const anims = C.anims.filter(a => a.frames.some(f => f.items.some(it => partById(it.p))));
        if (!anims.length) { toast('Pon al menos una pieza en algún frame antes de generar el personaje.', 'warn'); return; }
        if (typeof mostrarCargaGlobal === 'function') mostrarCargaGlobal('ARMANDO EL PERSONAJE', 'Acomodando las piezas...');
        try {
            const used = new Set();
            anims.forEach(a => a.frames.forEach(f => f.items.forEach(it => { if (partById(it.p)) used.add(it.p); })));
            const parts = C.parts.filter(p => used.has(p.id));
            const PAD = 2;
            const pk = A().pack(parts.map(p => ({ w: p.w, h: p.h })), PAD);
            const sheet = document.createElement('canvas'); sheet.width = pk.W; sheet.height = pk.H;
            const g = sheet.getContext('2d');
            parts.forEach((p, i) => g.drawImage(p.canvas, pk.pos[i].x, pk.pos[i].y));
            const png = await new Promise(r => sheet.toBlob(r, 'image/png'));
            const spritemap = {
                ATLAS: { SPRITES: parts.map((p, i) => ({ SPRITE: { name: p.name, x: pk.pos[i].x, y: pk.pos[i].y, w: p.w, h: p.h, rotated: false } })) },
                meta: { app: 'Spritesheet Generator FNF', version: '1.0', image: 'spritemap1.png', format: 'RGBA8888', size: { w: pk.W, h: pk.H }, resolution: '1' }
            };
            // un símbolo por pieza (así el Editor de partes del conversor las reconoce por nombre)
            const symbols = parts.map(p => ({ SN: p.name, TL: { L: [{ LN: 'Layer_1', FR: [{ I: 0, DU: 1, E: [{ ASI: { N: p.name, MX: [1, 0, 0, 1, 0, 0] } }] }] }] } }));
            const names = [];
            const labels = [], content = [];
            let t = 0;
            anims.forEach(a => {
                let n = a.name; let k = 2;
                while (names.includes(n)) n = a.name + '_' + (k++);
                names.push(n);
                labels.push({ I: t, DU: a.frames.length, N: n, E: [] });
                a.frames.forEach(fr => {
                    const E = fr.items.filter(it => partById(it.p)).map(it => {
                        const p = partById(it.p);
                        const si = { SN: p.name, IN: '', FF: 0, LP: 'SF', MX: itemMatrix(it, p).map(r6) };
                        if (it.a < 1) si.C = { M: 'CA', AM: r6(clamp(it.a, 0, 1)) };
                        return { SI: si };
                    });
                    content.push({ I: t, DU: 1, E });
                    t++;
                });
            });
            const animJson = {
                AN: { N: base, SN: base, TL: { L: [{ LN: 'etiquetas', FR: labels }, { LN: 'personaje', FR: content }] } },
                SD: { S: symbols },
                MD: { FRT: anims[0].fps || 24 }
            };
            const charJson = {
                animations: anims.map((a, i) => ({ anim: names[i], name: names[i], fps: a.fps, loop: !!a.loop, indices: [], offsets: [0, 0] })),
                no_antialiasing: false, image: 'characters/' + base, position: [0, 0], healthicon: 'face', flip_x: false,
                healthbar_colors: [161, 161, 161], camera_position: [0, 0], sing_duration: 4, scale: 1
            };
            const api = A();
            api.reset();
            $('txtAtlasExportName').value = base;
            setMode('convert', true);
            await api.ingest([
                new File([JSON.stringify(animJson)], 'Animation.json', { type: 'application/json' }),
                new File([JSON.stringify(spritemap)], 'spritemap1.json', { type: 'application/json' }),
                new File([png], 'spritemap1.png', { type: 'image/png' }),
                new File([JSON.stringify(charJson, null, 2)], base + '.json', { type: 'application/json' })
            ]);
            api.switchTab('export');
            const top = $('atlasStatus'); if (top) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
            toast(`¡Personaje listo! ${anims.length} animación${anims.length > 1 ? 'es' : ''}, ${parts.length} pieza${parts.length > 1 ? 's' : ''}. Elige la resolución y descárgalo. Tu proyecto sigue en "Crear mi personaje".`, 'ok', 7000);
        } catch (e) {
            console.error(e);
            toast('No se pudo generar el personaje: ' + e.message, 'err');
        } finally {
            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
        }
    }

    // ------------------------------------------------------------------ proyecto (.zip) e historial
    const partBlob = async (p) => p.blob || (p.blob = await new Promise(r => p.canvas.toBlob(r, 'image/png')));

    async function serialize() {
        const parts = [];
        for (const p of C.parts) parts.push({ id: p.id, name: p.name, cx: p.cx, cy: p.cy, blob: await partBlob(p) });
        return { v: 1, name: C.name, on: C.on, seq: C.seq, anim: C.anim, anims: clone(C.anims), parts };
    }

    async function loadProject(o) {
        const parts = [];
        for (const q of o.parts || []) {
            try {
                const img = await loadBitmap(q.blob);
                const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
                cv.getContext('2d').drawImage(img, 0, 0);
                parts.push({ id: q.id, name: q.name, canvas: cv, w: cv.width, h: cv.height, cx: q.cx || 0, cy: q.cy || 0, blob: q.blob, alpha: null });
            } catch (e) { if (window.UI) window.UI.log('warn', `Creador · no se pudo leer ${q.name}`); }
        }
        C.parts = parts;
        C.anims = Array.isArray(o.anims) && o.anims.length ? o.anims : [newAnim('idle')];
        C.anims.forEach(a => { a.fps = clamp(+a.fps || 24, 1, 120); a.frames = Array.isArray(a.frames) && a.frames.length ? a.frames : [{ items: [] }]; });
        C.name = o.name || 'mi_personaje';
        C.seq = Math.max(+o.seq || 0, ...parts.map(p => parseInt(String(p.id).slice(1), 10) || 0));
        C.anim = clamp(+o.anim || 0, 0, C.anims.length - 1);
        C.frame = 0; C.selP = null; C.view = null; C.undo = [];
    }

    async function saveZip() {
        if (!C.parts.length) { toast('El proyecto está vacío.', 'warn'); return; }
        if (typeof JSZip === 'undefined') { toast('No se pudo cargar el creador de ZIP.', 'err'); return; }
        const z = new JSZip();
        const data = await serialize();
        const meta = Object.assign({}, data, { app: 'Spritesheet Generator FNF · Crear mi personaje', parts: data.parts.map(p => ({ id: p.id, name: p.name, cx: p.cx, cy: p.cy, file: 'piezas/' + p.id + '_' + p.name + '.png' })) });
        delete meta.on;
        z.file('proyecto.json', JSON.stringify(meta, null, 1));
        for (const p of C.parts) z.file('piezas/' + p.id + '_' + p.name + '.png', await partBlob(p));
        const blob = await z.generateAsync({ type: 'blob', compression: 'DEFLATE' });
        if (!(await Carga.descargar(blob, sanitize(C.name) + '_proyecto.zip'))) return;
        toast('Proyecto guardado. Ábrelo después con "Abrir proyecto".', 'ok');
    }

    async function openZip(file) {
        try {
            const z = await JSZip.loadAsync(file);
            const pj = z.file('proyecto.json');
            if (!pj) {   // no es un proyecto: se toman sus imágenes como piezas
                await importFiles([file]);
                return;
            }
            const meta = JSON.parse(await pj.async('text'));
            for (const p of meta.parts || []) { const f = z.file(p.file); p.blob = f ? await f.async('blob') : null; }
            meta.parts = (meta.parts || []).filter(p => p.blob);
            await loadProject(meta);
            changed();
            toast(`Proyecto "${C.name}" abierto: ${C.parts.length} piezas, ${C.anims.length} animaciones.`, 'ok');
        } catch (e) {
            toast('No se pudo abrir el proyecto: ' + e.message, 'err');
        }
    }

    function newProject() {
        if (C.parts.length && !confirm('¿Empezar un proyecto nuevo? Guarda el actual antes si lo quieres conservar.')) return;
        C.parts = []; C.anims = [newAnim('idle')]; C.anim = 0; C.frame = 0; C.selP = null; C.view = null; C.undo = [];
        C.name = 'mi_personaje';
        setPlay(false);
        changed();
    }

    function wrapHistory() {
        const base = window.HistoryAdapter;
        if (!base || base.__creator) return;
        const thumb = () => new Promise(r => { const cv = $('crCanvas'); if (!cv || cv.width < 2) r(null); else cv.toBlob(r, 'image/png'); });
        window.HistoryAdapter = {
            __creator: true,
            capture: async () => {
                const cr = C.parts.length ? await serialize() : null;
                let b = null;
                try { b = await base.capture(); } catch (e) { b = null; }
                if (C.on && cr) {
                    const data = b ? b.data : {};
                    data.creator = cr;
                    return { fileName: (C.name || 'personaje') + ' (creador)', thumb: await thumb(), data };
                }
                if (!b) return null;
                if (cr) b.data.creator = cr;
                return b;
            },
            restore: async (d) => {
                if (d && d.creator) await loadProject(d.creator);
                if (d && d.anim) await base.restore(d);
                setMode(d && d.creator && (d.creator.on || !d.anim) ? 'create' : 'convert', true);
                if (C.on) changed();
            }
        };
    }

    // ------------------------------------------------------------------ modo
    function setMode(m, quiet) {
        C.on = m === 'create';
        $('win-atlas').classList.toggle('at-creating', C.on);
        document.querySelectorAll('#atModeSwitch [data-mode]').forEach(b => b.classList.toggle('sel', b.dataset.mode === m));
        if (C.on) {
            if (!C.anims.length) C.anims = [newAnim('idle')];
            C.view = null;
            requestAnimationFrame(() => { renderPanel(); draw(); renderStrip(); });
        } else setPlay(false);
        if (!quiet) save();
    }

    // ------------------------------------------------------------------ inicio
    function init() {
        if (!$('atCreator') || !A()) return;
        C.anims = [newAnim('idle')];
        const dl = $('crAnimNames'); FNF.forEach(n => { const o = document.createElement('option'); o.value = n; dl.append(o); });

        document.querySelectorAll('#atModeSwitch [data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
        $('crName').addEventListener('change', () => { C.name = sanitize($('crName').value) || 'mi_personaje'; $('crName').value = C.name; save(); });
        $('crNew').addEventListener('click', newProject);
        $('crOpen').addEventListener('click', () => $('crOpenInput').click());
        $('crOpenInput').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openZip(f); });
        $('crSave').addEventListener('click', saveZip);

        $('crAnim').addEventListener('change', () => goAnim(+$('crAnim').value));
        $('crAnimName').addEventListener('change', () => renameAnim($('crAnimName').value));
        $('crAnimName').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
        $('crAnimAdd').addEventListener('click', () => animOp('add'));
        $('crAnimDup').addEventListener('click', () => animOp('dup'));
        $('crAnimDel').addEventListener('click', () => animOp('del'));

        $('crPrev').addEventListener('click', () => { setPlay(false); const a = cur(); if (a) goFrame((C.frame - 1 + a.frames.length) % a.frames.length); });
        $('crNext').addEventListener('click', () => { setPlay(false); const a = cur(); if (a) goFrame((C.frame + 1) % a.frames.length); });
        $('crPlay').addEventListener('click', () => setPlay(!C.playing));
        $('crFit').addEventListener('click', () => { C.view = null; draw(); });
        $('crUndo').addEventListener('click', undo);
        document.querySelectorAll('[data-cr-frame]').forEach(b => b.addEventListener('click', () => frameOp(b.dataset.crFrame)));
        $('crFpsDown').addEventListener('click', () => { const a = cur(); if (a) { a.fps = clamp(a.fps - 1, 1, 60); changed(true); renderPanel(); } });
        $('crFpsUp').addEventListener('click', () => { const a = cur(); if (a) { a.fps = clamp(a.fps + 1, 1, 60); changed(true); renderPanel(); } });
        $('crLoop').addEventListener('change', () => { const a = cur(); if (a) { a.loop = $('crLoop').checked; save(); draw(); } });
        $('crOnion').addEventListener('change', draw);

        $('crPartsBtn').addEventListener('click', () => $('crPartsInput').click());
        $('crPartsInput').addEventListener('change', (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importFiles(fs); });
        $('crSeqBtn').addEventListener('click', () => seqToAnims());

        document.querySelectorAll('#crScope [data-scope]').forEach(b => b.addEventListener('click', () => { C.scope = b.dataset.scope; renderPanel(); }));
        document.querySelectorAll('#crSteps [data-step]').forEach(b => b.addEventListener('click', () => {
            C.step = +b.dataset.step; localStorage.setItem('cr_step', C.step); renderPanel();
        }));
        // cruceta: un toque = un paso; si se mantiene presionada, se repite
        document.querySelectorAll('#crPad [data-dir]').forEach(b => {
            const dirs = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
            let rep = 0, first = 0;
            const stop = () => { clearTimeout(first); clearInterval(rep); };
            const act = () => {
                const dir = b.dataset.dir;
                if (dir === 'zero') {
                    const it = itemOf(curFrame(), C.selP);
                    if (needSel()) move(-it.x, -it.y);
                    return false;
                }
                move(dirs[dir][0] * C.step, dirs[dir][1] * C.step);
                return true;
            };
            b.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                if (act()) first = setTimeout(() => { rep = setInterval(act, 70); }, 380);
            });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
            b.addEventListener('click', (e) => { if (e.detail === 0) act(); });   // teclado (Enter / espacio)
        });
        [['crX', 'x'], ['crY', 'y'], ['crScale', 'sx'], ['crScaleY', 'sy'], ['crRot', 'r'], ['crAlpha', 'a']].forEach(([id, k]) => {
            $(id).addEventListener('change', () => setField(k, $(id).value));
            $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
        });
        // escala: mantiene la proporción si se cambia la general
        $('crScale').addEventListener('change', () => { const it = itemOf(curFrame(), C.selP); if (it) { targets().forEach(o => { o.sy = o.sx; }); changed(true); } });
        document.querySelectorAll('[data-cr-part]').forEach(b => b.addEventListener('click', () => partOp(b.dataset.crPart)));
        $('crBuild').addEventListener('click', build);

        bindStage();

        // teclado y soltar archivos: solo cuando el creador está a la vista (antes que el conversor)
        window.addEventListener('keydown', (e) => {
            if (!C.on) return;
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !busy()) { e.preventDefault(); e.stopImmediatePropagation(); undo(); return; }
            if (busy() || e.ctrlKey || e.metaKey || e.altKey) return;
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            let done = true;
            if (d) { const s = C.step * (e.shiftKey ? 10 : 1); move(d[0] * s, d[1] * s); }
            else if (e.key === ' ') setPlay(!C.playing);
            else if (e.key === ',' || e.key === 'q') $('crPrev').click();
            else if (e.key === '.' || e.key === 'e') $('crNext').click();
            else if (e.key === 'Delete' || e.key === 'Backspace') partOp('remove');
            else done = false;
            if (done) { e.preventDefault(); e.stopImmediatePropagation(); }
        }, true);
        window.addEventListener('drop', (e) => {
            if (!C.on) return;
            e.preventDefault(); e.stopImmediatePropagation();
            const o = $('dragOverlay'); if (o) { o.style.display = 'none'; o.classList.remove('active'); }
            const files = e.dataTransfer && e.dataTransfer.files ? [...e.dataTransfer.files] : [];
            window.Importador.soltarEn('crPartsInput', files);
        }, true);
        window.addEventListener('resize', () => { if (C.on) { C.view = null; draw(); } });

        wrapHistory();
        renderPanel();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
