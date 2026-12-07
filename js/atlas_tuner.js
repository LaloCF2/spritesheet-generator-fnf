/* ======================================================================
   Conversor Animate Atlas · AFINADOR (atlas_tuner.js)
   Como el Afinador del Optimizador y el editor de personajes de Psych:
   - Offset del JSON de cada animación con "fantasma" de otra animación (ej. idle) para alinearlas.
   - Mover un frame suelto o toda la animación, con pasos de 1 a 10 px (botones y flechas).
   - Duplicar, borrar y reordenar frames; FPS y bucle.
   Todo se guarda en las ediciones del conversor (historial) y se aplica al exportar.
   ====================================================================== */
(function () {
    'use strict';

    const A = () => window.AtlasAPI;
    const $ = (id) => document.getElementById(id);
    const T = {
        anim: 0, frame: 0, playing: false, target: 'json', step: 1,
        ghost: '', ghostAlpha: 0.35, view: null, loop: null, last: 0
    };
    try {
        const s = parseInt(localStorage.getItem('at_tun_step'), 10); if (s >= 1 && s <= 10) T.step = s;
        const t = localStorage.getItem('at_tun_target'); if (['json', 'frame', 'anim'].includes(t)) T.target = t;
    } catch (e) { }

    const anims = () => (A() && A().S.anims) || [];
    const cur = () => anims()[T.anim];

    // ---------------------------------------------------------- datos
    function getOff(a) { return A().jsonOffset(a); }
    function setOff(a, x, y) {
        const S = A().S, k = A().animKey(a);
        const raw = a.psych && a.psych.raw && Array.isArray(a.psych.raw.offsets) ? a.psych.raw.offsets.map(Number) : [0, 0];
        if (x === (raw[0] || 0) && y === (raw[1] || 0)) delete S.edits.offs[k]; else S.edits.offs[k] = [x, y];
    }
    // Quita la secuencia editada si quedó igual a la original
    function limpiarSeq(a) {
        const S = A().S, k = A().animKey(a), seq = S.edits.frames[k];
        if (!seq) return;
        const n = A().baseLength(a);
        const igual = seq.length === n && seq.every((e, i) => e.f === A().baseIndex(a, i) && !e.dx && !e.dy);
        if (igual) delete S.edits.frames[k];
    }
    function valores(a) {
        if (T.target === 'json') { const o = getOff(a); return { x: o[0], y: o[1] }; }
        if (T.target === 'frame') { const o = A().frameOff(a, T.frame); return { x: o.dx, y: o.dy }; }
        const o = A().animEdit(a.id); return { x: o.dx, y: o.dy };
    }
    function poner(a, x, y) {
        x = Math.round(x * 100) / 100; y = Math.round(y * 100) / 100;
        if (T.target === 'json') setOff(a, x, y);
        else if (T.target === 'frame') {
            const seq = A().ensureSeq(a);
            const e = seq[Math.min(T.frame, seq.length - 1)];
            e.dx = x; e.dy = y;
            limpiarSeq(a);
        } else A().setAnimEdit(a, x, y);
        cambio();
    }
    // Flechas en sentido visual: "←" siempre mueve al personaje a la izquierda.
    // (En Psych el offset se RESTA a la posición: offset +X = el sprite va a la izquierda.)
    function mover(dx, dy) {
        const a = cur(); if (!a) return;
        const v = valores(a);
        if (T.target === 'json') poner(a, v.x - dx * T.step, v.y - dy * T.step);
        else poner(a, v.x + dx * T.step, v.y + dy * T.step);
    }

    function cambio() {
        T.view = T.view && T.view.fixed ? T.view : null;
        A().afterEdit();   // guarda en el historial, redibuja el editor y avisa al resto
        pintarPanel();
        dibujar();
    }

    // ---------------------------------------------------------- dibujo
    function vista(cv, a, ga) {
        const api = A();
        const key = cv.width + 'x' + cv.height + '|' + a.id + '|' + (ga ? ga.id : '');
        if (T.view && T.view.key === key) return T.view.M;
        let b = api.animBounds(a, api.I) || { x0: -50, y0: -50, x1: 50, y1: 50 };
        const o = getOff(a);
        b = { x0: b.x0 - o[0], x1: b.x1 - o[0], y0: b.y0 - o[1], y1: b.y1 - o[1] };
        if (ga) {
            const gb = api.animBounds(ga, api.I);
            const go = getOff(ga);
            if (gb) b = { x0: Math.min(b.x0, gb.x0 - go[0]), y0: Math.min(b.y0, gb.y0 - go[1]), x1: Math.max(b.x1, gb.x1 - go[0]), y1: Math.max(b.y1, gb.y1 - go[1]) };
        }
        const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
        const s = Math.min(cv.width * 0.8 / w, cv.height * 0.8 / h);
        const M = api.mul(api.tr(cv.width / 2, cv.height / 2), api.mul(api.sc(s), api.tr(-(b.x0 + b.x1) / 2, -(b.y0 + b.y1) / 2)));
        T.view = { key, M };
        return M;
    }

    function dibujar() {
        const cv = $('atTunCanvas'), a = cur();
        if (!cv || !a || A().S.tab !== 'tuner') return;
        const api = A();
        api.sizeCanvas(cv);
        const ga = T.ghost !== '' ? anims()[+T.ghost] : null;
        const V = vista(cv, a, ga && ga !== a ? ga : null);
        const g = cv.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        const n = api.animLength(a);
        T.frame = Math.max(0, Math.min(n - 1, T.frame));
        if (ga && ga !== a) {
            const go = getOff(ga);
            g.globalAlpha = T.ghostAlpha;
            api.renderFrame(g, ga, api.frameIndex(ga, 0), api.mul(V, api.tr(-go[0], -go[1])), { pos: 0 });
            g.globalAlpha = 1;
        }
        const o = getOff(a);
        api.renderFrame(g, a, api.frameIndex(a, T.frame), api.mul(V, api.tr(-o[0], -o[1])), { pos: T.frame });
        // posición del personaje (0,0)
        const p = api.apply(V, 0, 0);
        g.strokeStyle = 'rgba(255,51,102,0.85)'; g.lineWidth = Math.max(1, cv.width / 600);
        g.beginPath(); g.moveTo(p[0] - 12, p[1]); g.lineTo(p[0] + 12, p[1]); g.moveTo(p[0], p[1] - 12); g.lineTo(p[0], p[1] + 12); g.stroke();
        $('atTunFrameLbl').textContent = `${T.frame + 1} / ${n}`;
        const sl = $('atTunSlider'); sl.max = String(Math.max(0, n - 1)); sl.value = String(T.frame);
    }

    // ---------------------------------------------------------- panel
    function pintarPanel() {
        const a = cur(); if (!a) return;
        const sel = $('atTunAnim');
        const html = anims().map((x, i) => `<option value="${i}">${A().esc(x.name)}${x.include ? '' : ' (no se exporta)'}</option>`).join('');
        if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html; }
        sel.value = String(T.anim);
        const gs = $('atTunGhost');
        const ghtml = '<option value="">Sin fantasma</option>' + anims().map((x, i) => `<option value="${i}">👻 ${A().esc(x.name)}</option>`).join('');
        if (gs.dataset.html !== ghtml) { gs.innerHTML = ghtml; gs.dataset.html = ghtml; }
        gs.value = T.ghost;
        $('atTunFps').textContent = a.fps + ' FPS';
        $('atTunLoop').checked = !!a.loop;
        document.querySelectorAll('#atTunTargets [data-target]').forEach(b => b.classList.toggle('sel', b.dataset.target === T.target));
        document.querySelectorAll('#atTunSteps [data-step]').forEach(b => b.classList.toggle('sel', +b.dataset.step === T.step));
        const v = valores(a);
        if (document.activeElement !== $('atTunX')) $('atTunX').value = v.x;
        if (document.activeElement !== $('atTunY')) $('atTunY').value = v.y;
        const lbl = { json: 'Offset del JSON (como en Psych: se resta a la posición)', frame: `Desplazamiento del frame ${T.frame + 1}`, anim: 'Desplazamiento de toda la animación (se guarda en la imagen)' }[T.target];
        $('atTunTargetLbl').textContent = lbl;
        const seq = A().frameSeq(a);
        $('atTunSeqInfo').textContent = seq ? `Secuencia editada: ${seq.length} frames (original ${A().baseLength(a)})` : `${A().animLength(a)} frames originales`;
        $('btnAtTunSeqReset').disabled = !seq;
        $('atTunPlay').querySelector('img').src = `assets/icons/${T.playing ? 'pause' : 'play'}.svg`;
    }

    function irA(k) { const n = A().animLength(cur()); T.frame = ((k % n) + n) % n; pintarPanel(); dibujar(); }

    function tick(t) {
        T.loop = requestAnimationFrame(tick);
        const a = cur();
        if (!T.playing || !a || A().S.tab !== 'tuner') return;
        if (t - T.last < 1000 / Math.max(1, a.fps)) return;
        T.last = t;
        const n = A().animLength(a);
        if (!a.loop && T.frame >= n - 1) { T.frame = 0; } else T.frame = (T.frame + 1) % n;
        dibujar();
        $('atTunFrameLbl').textContent = `${T.frame + 1} / ${n}`;
        if (T.target === 'frame') pintarPanel();
    }
    function setPlay(on) {
        T.playing = on;
        if (on && !T.loop) T.loop = requestAnimationFrame(tick);
        pintarPanel();
    }

    // ---------------------------------------------------------- frames
    function opFrame(op) {
        const a = cur(); if (!a) return;
        const seq = A().ensureSeq(a);
        const k = Math.min(T.frame, seq.length - 1);
        if (op === 'dup') { seq.splice(k + 1, 0, { ...seq[k] }); T.frame = k + 1; }
        else if (op === 'del') {
            if (seq.length <= 1) { alert('La animación necesita al menos un frame.'); return; }
            seq.splice(k, 1); T.frame = Math.min(k, seq.length - 1);
        } else if (op === 'left' && k > 0) { [seq[k - 1], seq[k]] = [seq[k], seq[k - 1]]; T.frame = k - 1; }
        else if (op === 'right' && k < seq.length - 1) { [seq[k + 1], seq[k]] = [seq[k], seq[k + 1]]; T.frame = k + 1; }
        else if (op === 'reset') { delete A().S.edits.frames[A().animKey(a)]; T.frame = 0; }
        limpiarSeq(a);
        A().renderAnimList();
        cambio();
    }

    // ---------------------------------------------------------- eventos
    function init() {
        if (!$('atTunCanvas') || !A()) return;
        $('atTunAnim').addEventListener('change', (e) => { T.anim = +e.target.value; T.frame = 0; T.view = null; pintarPanel(); dibujar(); });
        $('atTunGhost').addEventListener('change', (e) => { T.ghost = e.target.value; T.view = null; dibujar(); });
        $('atTunGhostAlpha').addEventListener('input', (e) => { T.ghostAlpha = (+e.target.value) / 100; dibujar(); });
        $('atTunSlider').addEventListener('input', (e) => { setPlay(false); irA(+e.target.value); });
        $('atTunPrev').addEventListener('click', () => { setPlay(false); irA(T.frame - 1); });
        $('atTunNext').addEventListener('click', () => { setPlay(false); irA(T.frame + 1); });
        $('atTunPlay').addEventListener('click', () => setPlay(!T.playing));
        $('atTunFit').addEventListener('click', () => { T.view = null; dibujar(); });
        $('atTunFpsDown').addEventListener('click', () => { const a = cur(); if (!a) return; a.fps = Math.max(1, a.fps - 1); A().renderAnimList(); A().save(); pintarPanel(); });
        $('atTunFpsUp').addEventListener('click', () => { const a = cur(); if (!a) return; a.fps = Math.min(120, a.fps + 1); A().renderAnimList(); A().save(); pintarPanel(); });
        $('atTunLoop').addEventListener('change', (e) => { const a = cur(); if (!a) return; a.loop = e.target.checked; A().renderAnimList(); A().save(); });
        $('atTunTargets').addEventListener('click', (e) => {
            const b = e.target.closest('[data-target]'); if (!b) return;
            T.target = b.dataset.target; try { localStorage.setItem('at_tun_target', T.target); } catch (er) { }
            pintarPanel();
        });
        $('atTunSteps').addEventListener('click', (e) => {
            const b = e.target.closest('[data-step]'); if (!b) return;
            T.step = +b.dataset.step; try { localStorage.setItem('at_tun_step', T.step); } catch (er) { }
            pintarPanel();
        });
        $('atTunPad').addEventListener('click', (e) => {
            const b = e.target.closest('[data-dir]'); if (!b) return;
            const d = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[b.dataset.dir];
            if (d) mover(d[0], d[1]);
            else if (b.dataset.dir === 'zero') { const a = cur(); if (a) poner(a, 0, 0); }
        });
        const onXY = () => { const a = cur(); if (a) poner(a, parseFloat($('atTunX').value) || 0, parseFloat($('atTunY').value) || 0); };
        $('atTunX').addEventListener('change', onXY);
        $('atTunY').addEventListener('change', onXY);
        document.querySelectorAll('[data-tun-frame]').forEach(b => b.addEventListener('click', () => opFrame(b.dataset.tunFrame)));
        $('btnAtTunSeqReset').addEventListener('click', () => { if (confirm('¿Volver a los frames originales de esta animación? (se pierden los frames duplicados, borrados y movidos)')) opFrame('reset'); });

        // arrastrar en el lienzo = mover lo elegido; 2 dedos = zoom; rueda = zoom
        const cv = $('atTunCanvas');
        const ptr = new Map();
        let drag = null;
        const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
        cv.addEventListener('pointerdown', (e) => {
            const a = cur(); if (!a || !T.view) return;
            cv.setPointerCapture(e.pointerId);
            ptr.set(e.pointerId, pos(e));
            if (ptr.size > 1) { drag = null; return; }
            setPlay(false);
            drag = { start: pos(e), v0: valores(a), pan: e.button === 1 || e.shiftKey, M0: T.view.M.slice() };
        });
        cv.addEventListener('pointermove', (e) => {
            if (!ptr.has(e.pointerId)) return;
            const prev = ptr.get(e.pointerId), p = pos(e);
            ptr.set(e.pointerId, p);
            const api = A();
            if (ptr.size === 2 && T.view) {
                const o = [...ptr.entries()].find(([id]) => id !== e.pointerId)[1];
                const d0 = Math.hypot(prev[0] - o[0], prev[1] - o[1]) || 1, d1 = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1;
                const c0 = [(prev[0] + o[0]) / 2, (prev[1] + o[1]) / 2], c1 = [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2];
                T.view.M = api.mul(api.tr(c1[0], c1[1]), api.mul(api.sc(d1 / d0), api.mul(api.tr(-c0[0], -c0[1]), T.view.M)));
                dibujar(); return;
            }
            if (!drag) return;
            if (drag.pan) { T.view.M = api.mul(api.tr(p[0] - drag.start[0], p[1] - drag.start[1]), drag.M0); dibujar(); return; }
            const s = Math.hypot(T.view.M[0], T.view.M[1]) || 1;
            const dx = Math.round((p[0] - drag.start[0]) / s), dy = Math.round((p[1] - drag.start[1]) / s);
            const a = cur();
            // arrastre visual: el personaje sigue al dedo
            if (T.target === 'json') { setOff(a, drag.v0.x - dx, drag.v0.y - dy); }
            else if (T.target === 'frame') { const seq = api.ensureSeq(a); const f = seq[Math.min(T.frame, seq.length - 1)]; f.dx = drag.v0.x + dx; f.dy = drag.v0.y + dy; }
            else api.setAnimEdit(a, drag.v0.x + dx, drag.v0.y + dy);
            drag.moved = true;
            T.view.fixed = true;
            dibujar(); pintarPanel();
        });
        const fin = (e) => {
            ptr.delete(e.pointerId);
            if (drag && drag.moved) { const a = cur(); if (a) limpiarSeq(a); cambio(); }
            if (!ptr.size) drag = null;
        };
        cv.addEventListener('pointerup', fin);
        cv.addEventListener('pointercancel', fin);
        cv.addEventListener('wheel', (e) => {
            if (!T.view) return;
            e.preventDefault();
            const p = pos(e), api = A();
            const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
            T.view.M = api.mul(api.tr(p[0], p[1]), api.mul(api.sc(k), api.mul(api.tr(-p[0], -p[1]), T.view.M)));
            T.view.fixed = true;
            dibujar();
        }, { passive: false });

        window.addEventListener('keydown', (e) => {
            if (!A() || A().S.tab !== 'tuner' || /input|select|textarea/i.test((document.activeElement || {}).tagName || '')) return;
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (d) { e.preventDefault(); const s0 = T.step; if (e.shiftKey) T.step = Math.min(100, T.step * 10); mover(d[0], d[1]); T.step = s0; return; }
            if (e.key === ' ') { e.preventDefault(); setPlay(!T.playing); }
            else if (e.key === ',' || e.key === 'q') irA(T.frame - 1);
            else if (e.key === '.' || e.key === 'e') irA(T.frame + 1);
        });

        A().on('tab', (name) => {
            if (name === 'tuner') {
                // empieza en la animación que se ve en la vista previa
                if (A().S.sel !== undefined && T.anim >= anims().length) T.anim = 0;
                if (!T.loop) T.loop = requestAnimationFrame(tick);
                T.view = null; pintarPanel(); dibujar();
            } else setPlay(false);
        });
        A().on('rebuild', () => {
            T.anim = Math.min(T.anim, Math.max(0, anims().length - 1));
            T.view = null;
            if (T.ghost !== '' && +T.ghost >= anims().length) T.ghost = '';
            if (T.ghost === '' ) { const i = anims().findIndex(x => /^idle|dance/i.test(x.name)); if (i >= 0 && anims().length > 1) T.ghost = String(i); }
            if (A().S.tab === 'tuner') { pintarPanel(); dibujar(); }
        });
        A().on('anims', () => { if (A().S.tab === 'tuner') pintarPanel(); });
        A().on('edit', () => { if (A().S.tab === 'tuner') { pintarPanel(); dibujar(); } });
        window.addEventListener('resize', () => { T.view = null; dibujar(); });
    }

    window.AtlasTuner = { T, dibujar, pintarPanel, mover, opFrame };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else setTimeout(init, 0);
})();
