/* ======================================================================
   Conversor Animate Atlas · RESOLUCIÓN DE LA HOJA (atlas_res.js)
   Igual que el Optimizador: eliges el tamaño final con recomendaciones.
     ⚡ Fácil (Original / Grande / Medio / Pequeño) · % Porcentaje
     ⇲ Tamaño de hoja (4096, 2048...) · 💾 Peso
   - El tamaño de la hoja se calcula al instante sin renderizar: cada frame tiene una "firma"
     (qué piezas dibuja y dónde) y los frames repetidos cuentan una sola vez, igual que al exportar.
   - El peso se mide de verdad generando la hoja a dos tamaños pequeños con la compresión elegida
     y se estima el resto (≈). Al exportar se muestra el peso real.
   ====================================================================== */
(function () {
    'use strict';

    const A = () => window.AtlasAPI;
    const MB = 1048576;
    const MODOS = [
        { id: 'facil', icono: '⚡', nombre: 'Fácil', ayuda: 'Elige un tamaño y listo.' },
        { id: 'pct', icono: '%', nombre: 'Porcentaje', ayuda: 'Reduce a un porcentaje de la resolución original de Animate.' },
        { id: 'hoja', icono: '⇲', nombre: 'Tamaño de hoja', ayuda: 'Elige el tamaño máximo de la imagen final (por ejemplo 4096 × 4096 o 2048 × 2048).' },
        { id: 'peso', icono: '💾', nombre: 'Peso', ayuda: 'Elige cuánto quieres que pese el PNG y se calcula la resolución.' }
    ];
    const PCT_MAS = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2];
    const LADOS = [8192, 6144, 4096, 3072, 2048, 1536, 1024, 768, 512];

    const st = { modo: 'facil', key: null, verMas: {}, geo: null, dims: new Map(), opciones: new Map(), calculando: null };
    try { const m = localStorage.getItem('at_rs_modo'); if (MODOS.some(x => x.id === m)) st.modo = m; } catch (e) { }

    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const pctTxt = (f) => (Math.round(f * 1000) / 10) + '%';
    function fmtB(b) {
        if (b == null || !isFinite(b)) return '—';
        if (b >= MB) return (b / MB).toFixed(b >= 10 * MB ? 1 : 2) + ' MB';
        return Math.max(1, Math.round(b / 1024)) + ' KB';
    }
    const log = (t, m) => { if (window.UI) window.UI.log(t, m); };

    function listo() { const S = A() && A().S; return !!(S && S.model && S.maps.length && S.anims.length); }
    const lista = () => A().S.anims.filter(a => a.include);
    const pad = () => parseInt(($('selAtlasPadding') || {}).value, 10) || 0;
    const dedupe = () => !!($('chkAtlasDedupe') || {}).checked;
    const compresion = () => ($('selAtlasCompress') || {}).value || 'rec';

    // ------------------------------------------------------------------
    // GEOMETRÍA (sin renderizar)
    // ------------------------------------------------------------------
    function firmaGeo() {
        const S = A().S;
        return [A().isRaw() ? 'raw' : 'spr', pad(), dedupe(), lista().map(a => A().animKey(a)).join(','),
            JSON.stringify(S.edits), S.maps.map(m => m.pngName + m.img.naturalWidth).join(','), S.sprites.size].join('|');
    }

    function geometria() {
        const firma = firmaGeo();
        if (st.geo && st.geo.firma === firma) return st.geo;
        st.dims = new Map();
        const api = A(), S = api.S;
        if (api.isRaw()) {
            st.geo = { firma, raw: true, maps: S.maps.map(m => ({ w: m.img.naturalWidth, h: m.img.naturalHeight })), frames: 0, unicos: S.maps.length };
            return st.geo;
        }
        const unicos = new Map();
        const items = [];
        let frames = 0;
        const r2 = (v) => Math.round(v * 100) / 100;
        for (const a of lista()) {
            const n = api.animLength(a);
            for (let k = 0; k < n; k++) {
                const fi = api.frameIndex(a, k);
                const ops = [];
                let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
                api.walkAnimFrame(a, fi, api.I, {
                    pos: k,
                    visit: (name, M, col) => {
                        const sp = S.sprites.get(name); if (!sp) return;
                        for (const [x, y] of [[0, 0], [sp.w, 0], [0, sp.h], [sp.w, sp.h]]) {
                            const p = api.apply(M, x, y);
                            if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
                            if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
                        }
                        ops.push([name, M, col]);
                    },
                    maskGroup: (content, mask) => { ops.push('['); content(); ops.push('|'); mask(); ops.push(']'); }
                });
                frames++;
                if (!ops.length || x0 === Infinity) continue;
                const bw = x1 - x0, bh = y1 - y0;
                if (dedupe()) {
                    const sig = ops.map(o => typeof o === 'string' ? o : o[0] + ':' + [r2(o[1][0]), r2(o[1][1]), r2(o[1][2]), r2(o[1][3]), r2(o[1][4] - x0), r2(o[1][5] - y0)].join(',') + (o[2] ? ':' + JSON.stringify(o[2]) : '')).join(';');
                    if (!unicos.has(sig)) unicos.set(sig, { bw, bh });
                } else items.push({ bw, bh });
            }
        }
        st.geo = { firma, raw: false, items: dedupe() ? [...unicos.values()] : items, frames };
        st.geo.unicos = st.geo.items.length;
        return st.geo;
    }

    // Tamaño de la hoja a la escala f
    function dims(f) {
        const g = geometria();
        const k = f.toFixed(4);
        let d = st.dims.get(k);
        if (d) return d;
        if (g.raw) {
            const ms = g.maps.map(m => [Math.max(1, Math.round(m.w * f)), Math.max(1, Math.round(m.h * f))]);
            const big = ms.reduce((a, b) => (b[0] * b[1] > a[0] * a[1] ? b : a), ms[0] || [1, 1]);
            d = { W: big[0], H: big[1], hojas: ms.length };
        } else if (!g.items.length) d = { W: 1, H: 1, hojas: 1 };
        else {
            const pk = A().pack(g.items.map(i => ({ w: Math.ceil(i.bw * f) + 1, h: Math.ceil(i.bh * f) + 1 })), pad());
            d = { W: pk.W, H: pk.H, hojas: 1 };
        }
        if (st.dims.size > 400) st.dims.clear();
        st.dims.set(k, d);
        return d;
    }
    const lado = (f) => { const d = dims(f); return Math.max(d.W, d.H); };
    const dimsTxt = (f) => { const d = dims(f); return `${d.W} × ${d.H} px${d.hojas > 1 ? ` (${d.hojas} hojas)` : ''}`; };

    // Mayor escala cuya hoja cabe en L px de lado
    function factorParaLado(L) {
        if (lado(1) <= L) return 1;
        let lo = 0.01, hi = 1;
        for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (lado(mid) <= L) lo = mid; else hi = mid; }
        let f = Math.floor(lo * 1000) / 1000;
        while (f > 0.01 && lado(f) > L) f = Math.round((f - 0.001) * 1000) / 1000;
        return Math.max(0.01, f);
    }

    function recomendado() {
        const S1 = lado(1);
        if (S1 > 4096) return factorParaLado(4096);
        if (S1 > 2048) return factorParaLado(2048);
        if (S1 > 1024) return 0.75;
        return null;
    }

    // ------------------------------------------------------------------
    // PESO (PNG real a dos tamaños + modelo  peso ≈ s1 · (f / f1)^k)
    // ------------------------------------------------------------------
    const Peso = {
        firma: '', modelo: null, medidas: new Map(), preparando: null, error: null,
        revisar() {
            const f = firmaGeo() + '|' + compresion();
            if (f === this.firma) return false;
            this.firma = f; this.modelo = null; this.medidas = new Map(); this.preparando = null; this.error = null;
            return true;
        },
        async medir(f) {
            const k = f.toFixed(4);
            if (this.medidas.has(k)) return this.medidas.get(k);
            const api = A();
            let bytes = 0;
            if (api.isRaw()) {
                for (const m of api.S.maps) {
                    const cv = document.createElement('canvas');
                    cv.width = Math.max(1, Math.round(m.img.naturalWidth * f)); cv.height = Math.max(1, Math.round(m.img.naturalHeight * f));
                    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
                    g.drawImage(m.img, 0, 0, cv.width, cv.height);
                    bytes += (await api.encodePng(cv)).size;
                    cv.width = cv.height = 0;
                }
            } else {
                const firma = this.firma;
                const b = await api.buildSheet(lista(), f, { dedupe: dedupe(), pad: pad(), cancelled: () => firma !== this.firma });
                if (!b) throw new Error('cancelado');
                bytes = (await api.encodePng(b.sheet)).size;
                b.sheet.width = b.sheet.height = 0;
            }
            this.medidas.set(k, bytes);
            return bytes;
        },
        rapido(f) {
            const k = f.toFixed(4);
            if (this.medidas.has(k)) return this.medidas.get(k);
            const m = this.modelo;
            return m ? m.s1 * Math.pow(f / m.f1, m.k) : null;
        },
        factorAprox(T) { const m = this.modelo; return m ? Math.min(1, m.f1 * Math.pow(T / m.s1, 1 / m.k)) : null; },
        preparar() {
            if (this.modelo) return Promise.resolve(true);
            if (this.preparando) return this.preparando;
            const firma = this.firma;
            this.preparando = (async () => {
                await new Promise(r => setTimeout(r, 60));
                const L = lado(1);
                const f1 = Math.min(0.93, Math.max(0.05, 1400 / L)), f2 = Math.max(0.03, Math.round(f1 * 0.62 * 1000) / 1000);
                const s1 = await this.medir(f1);
                if (firma !== this.firma) return false;
                const s2 = await this.medir(f2);
                if (firma !== this.firma) return false;
                let k = Math.log(s1 / s2) / Math.log(f1 / f2);
                if (!isFinite(k) || k < 1 || k > 2.4) k = 1.8;
                this.modelo = { f1, s1, k };
                log('info', `Atlas: peso estimado del PNG al 100% ≈ ${fmtB(this.rapido(1))} (${dimsTxt(1)})`);
                return true;
            })().catch(err => {
                if (firma === this.firma && String(err && err.message) !== 'cancelado') { this.error = (err && err.message) || String(err); log('warn', 'Atlas: no se pudo medir el peso: ' + this.error); }
                return false;
            }).finally(() => { if (firma === this.firma) { this.preparando = null; pintar(); } });
            return this.preparando;
        },
        async factorParaPeso(T) {
            await this.preparar();
            if (!this.modelo) throw new Error(this.error || 'No se pudo medir el peso.');
            let f = Math.min(1, this.factorAprox(T));
            let mejor = null;
            for (let i = 0; i < 5; i++) {
                f = Math.min(1, Math.max(0.02, Math.floor(f * 1000) / 1000));
                const s = await this.medir(f);
                if (s <= T && (!mejor || f > mejor.factor)) mejor = { factor: f, bytes: s };
                if (s <= T && (s >= T * 0.9 || f >= 1)) break;
                f = f * Math.pow((T * 0.96) / s, 1 / this.modelo.k);
            }
            if (!mejor) { const s = await this.medir(0.02); return { factor: 0.02, bytes: s, alcanzado: s <= T }; }
            return { factor: mejor.factor, bytes: mejor.bytes, alcanzado: true };
        }
    };
    const pesoTxt = (f) => {
        const b = Peso.rapido(f);
        if (b == null) return Peso.error ? 'peso no disponible' : '<span class="rs-spin"></span> midiendo peso…';
        return (Peso.medidas.has(f.toFixed(4)) ? '' : '≈ ') + fmtB(b);
    };

    // ------------------------------------------------------------------
    // FACTOR ELEGIDO (se guarda en los campos del conversor -> historial)
    // ------------------------------------------------------------------
    function factorActual() { return A().scaleFactor(); }
    function ponerFactor(f, key) {
        f = Math.max(0.01, Math.min(1, f));
        const sel = $('selAtlasResizeFactor'), inp = $('inpAtlasResizeCustom');
        if (f >= 0.9995) { sel.value = '1'; inp.value = '100'; }
        else { sel.value = 'custom'; inp.value = String(Math.round(f * 100000) / 1000); }
        st.key = key;
        A().save();
        pintar();
    }

    // ------------------------------------------------------------------
    // VISTAS
    // ------------------------------------------------------------------
    function registrar(o) { st.opciones.set(o.key, o); return o; }
    const selCls = (o) => (st.key === o.key || (!st.key && Math.abs(factorActual() - o.factor) < 0.0006)) ? ' sel' : '';

    function chip(o) {
        return `<button type="button" class="rs-opt${selCls(o)}" data-key="${esc(o.key)}"${o.disabled ? ' disabled' : ''}>` +
            (o.badge ? `<span class="rs-badge">${o.badge}</span>` : '') +
            `<b>${esc(o.titulo)}</b><small>${o.sub}</small>` +
            (o.nota ? `<span class="rs-why">${esc(o.nota)}</span>` : '') +
            (o.aviso ? `<span class="rs-warn">⚠ ${esc(o.aviso)}</span>` : '') + `</button>`;
    }
    function opcion(key, f, titulo, extra = {}) {
        const d = dims(f);
        const o = Object.assign({ key, factor: f, titulo }, extra);
        if (!o.sub) o.sub = `${dimsTxt(f)} · ${pesoTxt(f)}`;
        if (!o.aviso && Math.max(d.W, d.H) > 4096) o.aviso = 'Más de 4096 px: algunos celulares no la cargan';
        o.disabled = o.disabled || Math.min(d.W, d.H) < 8;
        return registrar(o);
    }
    function verMas(id, n) {
        const abierto = !!st.verMas[id];
        return `<button type="button" class="rs-more" data-vermas="${id}" aria-expanded="${abierto}">${abierto ? '▲ Ver menos' : `▼ Ver más (${n})`}</button>`;
    }
    const cercano = (lst, f) => (f == null || !lst.length) ? null : lst.reduce((a, b) => Math.abs(b.f - f) < Math.abs(a.f - f) ? b : a);

    function vistaFacil() {
        const rec = recomendado();
        const defs = [
            { key: 'f-o', f: 1, t: 'Original', ico: '💎', desc: 'La resolución de Animate, sin reducir.' },
            { key: 'f-g', f: 0.75, t: 'Grande', ico: '🖼️', desc: 'Calidad alta: reduce un poco.' },
            { key: 'f-m', f: 0.5, t: 'Medio', ico: '⚖️', desc: 'La mitad: equilibrio entre calidad y peso.' },
            { key: 'f-p', f: 0.35, t: 'Pequeño', ico: '🪶', desc: 'Lo más ligero posible.' }
        ];
        const recDef = cercano(defs, rec == null ? 1 : rec);
        return '<div class="rs-cards">' + defs.map(d => {
            const o = opcion(d.key, d.f, d.t);
            const dd = dims(d.f);
            return `<button type="button" class="rs-card${selCls(o)}" data-key="${o.key}"${o.disabled ? ' disabled' : ''}>` +
                (recDef === d ? '<span class="rs-badge">⭐ Recomendado</span>' : '') +
                `<span class="rs-card-ico">${d.ico}</span>` +
                `<span class="rs-card-title"><b>${d.t}</b><span class="rs-card-pct">${pctTxt(d.f)}</span></span>` +
                `<small>${d.desc}</small>` +
                `<span class="rs-card-dims">${dd.W} × ${dd.H} px</span>` +
                `<span class="rs-card-peso">${pesoTxt(d.f)}</span>` +
                (o.aviso ? `<span class="rs-warn">⚠ ${esc(o.aviso)}</span>` : '') + '</button>';
        }).join('') + '</div>';
    }

    function vistaPct() {
        const S1 = lado(1);
        let c = [];
        if (S1 > 4096) c.push({ f: factorParaLado(4096), nota: 'Cabe en 4096 px: carga en casi cualquier celular' });
        if (S1 > 2048) c.push({ f: factorParaLado(2048), nota: 'Cabe en 2048 px: máxima compatibilidad' });
        c.push({ f: 0.75, nota: 'Reducción ligera: casi no se nota' });
        c.push({ f: 0.5, nota: 'La mitad: la escala del JSON queda exacta (×2)' });
        c.push({ f: 0.4, nota: 'Muy ligera, para celulares con poca memoria' });
        c = c.filter(x => x.f < 0.999).sort((a, b) => b.f - a.f);
        const out = [];
        for (const x of c) if (!out.some(y => Math.abs(y.f - x.f) < 0.03)) out.push(x);
        const recIt = cercano(out, recomendado());
        let html = '<div class="rs-sec">Recomendados para tu atlas</div><div class="rs-grid">' +
            out.slice(0, 5).map(x => chip(opcion('p-' + x.f.toFixed(4), x.f, pctTxt(x.f), { nota: x.nota, badge: x === recIt ? '⭐ Recomendado' : '' }))).join('') +
            chip(opcion('p-1', 1, '100%', { nota: 'Sin reducir' })) + '</div>';
        html += verMas('pct', PCT_MAS.length);
        if (st.verMas.pct) html += '<div class="rs-grid rs-grid-sm">' + PCT_MAS.map(f => chip(opcion('pm-' + f, f, pctTxt(f)))).join('') + '</div>';
        const v = st.key === 'p-custom' ? Math.round(factorActual() * 1000) / 10 : '';
        html += '<div class="rs-sec">Personalizado</div>' +
            `<div class="rs-custom${st.key === 'p-custom' ? ' sel' : ''}" data-keybox="p-custom"><input type="number" id="atRsPct" min="1" max="100" step="0.1" inputmode="decimal" placeholder="Ej. 65" value="${v}" aria-label="Porcentaje"><span class="rs-unit">%</span><span class="rs-custom-res" id="atRsPctRes">${st.key === 'p-custom' ? dimsTxt(factorActual()) : ''}</span></div>`;
        return html;
    }

    function vistaHoja() {
        const S1 = lado(1);
        const d1 = dims(1);
        let html = `<div class="rs-peso-actual">Hoja al 100%: <b>${dimsTxt(1)}</b></div>`;
        const lados = LADOS.filter(L => L < S1);
        const rec = recomendado();
        const recL = rec == null ? null : (S1 > 4096 ? 4096 : S1 > 2048 ? 2048 : null);
        if (!lados.length) html += '<div class="opt-hint">Tu hoja ya mide menos de 512 px: no hace falta reducirla.</div>';
        else {
            const top = lados.slice(0, 4), resto = lados.slice(4);
            const ch = (L) => {
                const f = factorParaLado(L);
                return chip(opcion('h-' + L, f, `Máx. ${L} × ${L}`, {
                    sub: `${dimsTxt(f)} · ${pctTxt(f)} · ${pesoTxt(f)}`,
                    nota: L === 4096 ? 'Límite de muchos celulares' : L === 2048 ? 'Compatible con casi todos' : '',
                    badge: L === recL ? '⭐ Recomendado' : ''
                }));
            };
            html += '<div class="rs-sec">Que la hoja no pase de…</div><div class="rs-grid">' + top.map(ch).join('') + '</div>';
            if (resto.length) {
                html += verMas('hoja', resto.length);
                if (st.verMas.hoja) html += '<div class="rs-grid rs-grid-sm">' + resto.map(ch).join('') + '</div>';
            }
        }
        html += '<div class="rs-sec">Personalizado</div>' +
            `<div class="rs-custom${st.key === 'h-custom' ? ' sel' : ''}" data-keybox="h-custom"><span class="rs-unit">Lado máximo</span><input type="number" id="atRsLado" min="16" max="${Math.max(d1.W, d1.H)}" inputmode="numeric" placeholder="Ej. 3000"><span class="rs-unit">px</span>` +
            `<button type="button" class="btn-pildora btn-secundario rs-calc" data-accion="lado">Calcular</button><span class="rs-custom-res" id="atRsLadoRes"></span></div>`;
        return html;
    }

    function vistaPeso() {
        const actual = Peso.rapido(1);
        let html = `<div class="rs-peso-actual">Peso del PNG al 100% (compresión elegida): <b>${actual == null ? (Peso.error ? 'no disponible' : '<span class="rs-spin"></span> midiendo…') : '≈ ' + fmtB(actual)}</b></div>`;
        if (actual != null) {
            let obj = [];
            const rec = recomendado();
            if (rec) obj.push({ b: Peso.rapido(rec), nota: 'Equivale al tamaño recomendado', rec: true });
            obj.push({ b: actual * 0.5, nota: 'La mitad del peso' });
            obj.push({ b: actual * 0.25, nota: 'Una cuarta parte' });
            [5, 2, 1].forEach(mb => obj.push({ b: mb * MB, nota: mb <= 2 ? 'Ideal para celulares' : 'Ligero para mods' }));
            [500, 250].forEach(kb => obj.push({ b: kb * 1024, nota: '' }));
            obj = obj.filter(x => x.b < actual * 0.95 && x.b > 0).map(x => ({ ...x, b: x.b >= MB ? Math.round(x.b / MB * 10) / 10 * MB : Math.max(10, Math.round(x.b / 10240) * 10) * 1024 }));
            const out = [];
            for (const x of obj) { const i = out.findIndex(y => Math.abs(y.b - x.b) / x.b < 0.08); if (i < 0) out.push(x); else if (x.rec) out[i] = x; }
            out.sort((a, b) => b.b - a.b);
            html += '<div class="rs-sec">Recomendados</div><div class="rs-grid">' + out.slice(0, 6).map(x => {
                const f = Peso.factorAprox(x.b);
                return chip(registrar({ key: 'w-' + Math.round(x.b), titulo: '≤ ' + fmtB(x.b), sub: f ? `≈ ${pctTxt(f)} · ${dimsTxt(f)}` : '', nota: x.nota, badge: x.rec ? '⭐ Recomendado' : '', pesoObjetivo: x.b, factor: f || 0, disabled: f != null && f < 0.02 }));
            }).join('') + '</div>';
        } else if (Peso.error) html += `<div class="opt-hint">No se pudo medir el peso (${esc(Peso.error)}). Usa «Porcentaje» o «Tamaño de hoja».</div>`;
        html += '<div class="rs-sec">Personalizado</div>' +
            `<div class="rs-custom${st.key === 'w-custom' ? ' sel' : ''}" data-keybox="w-custom"><span class="rs-unit">Que pese máximo</span>` +
            `<input type="number" id="atRsPeso" min="0.01" step="0.01" inputmode="decimal" placeholder="Ej. 1.5">` +
            `<select id="atRsPesoU" aria-label="Unidad"><option value="MB">MB</option><option value="KB">KB</option></select>` +
            `<button type="button" class="btn-pildora btn-secundario rs-calc" data-accion="peso">Calcular</button></div>`;
        return html;
    }

    function resumen() {
        if (st.calculando) return `<div class="rs-sum-txt"><span class="rs-spin"></span> ${esc(st.calculando)}</div>`;
        const f = factorActual();
        const d = dims(f);
        let txt = `Se exportará al <b>${pctTxt(f)}</b> → hoja de <b>${dimsTxt(f)}</b> · ${pesoTxt(f)}`;
        const g = geometria();
        if (!g.raw) txt += ` · ${g.frames} frames (${g.unicos} distintos)`;
        if (f < 0.9995) txt += A().S.char ? ' · la escala del JSON se compensa (×' + Number((1 / f).toFixed(4)) + ')' : ' · el JSON generado lleva la escala para que se vea igual';
        let html = `<div class="rs-sum-txt">${txt}</div>`;
        if (Math.max(d.W, d.H) > 4096) html += '<div class="rs-warn">⚠ Pasa de 4096 px: algunos celulares no cargan texturas tan grandes.</div>';
        if (Math.min(d.W, d.H) < 64) html += '<div class="rs-warn">⚠ Quedará muy pequeña: se verá borrosa en el juego.</div>';
        return html;
    }

    function pintar() {
        const c = $('atlasResTool');
        if (!c || !A()) return;
        if (!listo()) { c.innerHTML = '<div class="opt-hint">Sube el atlas para ver los tamaños.</div>'; actualizarChip(); return; }
        if (!lista().length) { c.innerHTML = '<div class="opt-hint">Marca al menos una animación para calcular la hoja.</div>'; return; }
        Peso.revisar();
        const visible = A().S.tab === 'export';
        if (visible && !Peso.modelo && !Peso.preparando && !Peso.error) Peso.preparar();
        const foco = document.activeElement;
        if (foco && c.contains(foco) && /INPUT|SELECT/.test(foco.tagName) && c.querySelector('.rs-body')) {
            const s = c.querySelector('.rs-summary'); if (s) s.innerHTML = resumen();
            return;
        }
        st.opciones = new Map();
        const modo = MODOS.find(m => m.id === st.modo) || MODOS[0];
        const cuerpo = { facil: vistaFacil, pct: vistaPct, hoja: vistaHoja, peso: vistaPeso }[modo.id]();
        c.innerHTML = '<div class="rs-tabs" role="tablist">' + MODOS.map(m =>
            `<button type="button" role="tab" aria-selected="${m.id === modo.id}" class="rs-tab${m.id === modo.id ? ' sel' : ''}" data-modo="${m.id}"><span class="rs-tab-ico">${m.icono}</span>${m.nombre}</button>`).join('') + '</div>' +
            `<div class="rs-help">${esc(modo.ayuda)}</div><div class="rs-body">${cuerpo}</div><div class="rs-summary">${resumen()}</div>`;
        actualizarChip();
    }

    // Chip en la barra de estado: tamaño al 100% y recomendación (toca para ir a exportar)
    function actualizarChip() {
        const ch = $('chipRes');
        if (!ch) return;
        if (!listo() || !lista().length) { ch.style.display = 'none'; return; }
        const rec = recomendado();
        ch.style.display = '';
        ch.innerHTML = `📐 Hoja al 100%: ${dimsTxt(1)}${rec ? ` · <b>⭐ recomendado ${pctTxt(rec)}</b>` : ''}`;
        ch.classList.toggle('warn', lado(1) > 4096);
    }

    // ------------------------------------------------------------------
    // ACCIONES
    // ------------------------------------------------------------------
    async function porPeso(T, key, titulo) {
        st.calculando = `Midiendo la resolución para que pese ${titulo}…`;
        st.key = key; pintar();
        try {
            const r = await Peso.factorParaPeso(T);
            st.calculando = null;
            if (!r.alcanzado) { pintar(); return alert(`⚠️ No se puede llegar a ${titulo}: aun al 2% pesaría ${fmtB(r.bytes)}.`); }
            log('info', `Atlas: para pesar ${titulo} → ${pctTxt(r.factor)} (${dimsTxt(r.factor)}), medido ${fmtB(r.bytes)}`);
            ponerFactor(r.factor, key);
        } catch (e) {
            st.calculando = null; pintar();
            alert('⚠️ No se pudo calcular el peso: ' + (e.message || e));
        }
    }

    function init() {
        const c = $('atlasResTool');
        if (!c) return;
        c.addEventListener('click', (e) => {
            const t = e.target.closest('[data-modo]');
            if (t) { st.modo = t.dataset.modo; try { localStorage.setItem('at_rs_modo', st.modo); } catch (err) { } pintar(); return; }
            const vm = e.target.closest('[data-vermas]');
            if (vm) { st.verMas[vm.dataset.vermas] = !st.verMas[vm.dataset.vermas]; pintar(); return; }
            const ac = e.target.closest('[data-accion]');
            if (ac) {
                if (ac.dataset.accion === 'lado') {
                    const L = parseInt(($('atRsLado') || {}).value, 10);
                    if (!(L >= 16)) return alert('⚠️ Escribe el lado máximo en píxeles (por ejemplo 3000).');
                    ponerFactor(factorParaLado(L), 'h-custom');
                } else if (ac.dataset.accion === 'peso') {
                    const v = parseFloat(($('atRsPeso') || {}).value); const u = ($('atRsPesoU') || {}).value;
                    if (!(v > 0)) return alert('⚠️ Escribe cuánto quieres que pese (por ejemplo 1.5 MB).');
                    const T = v * (u === 'KB' ? 1024 : MB);
                    porPeso(T, 'w-custom', '≤ ' + fmtB(T));
                }
                return;
            }
            const b = e.target.closest('[data-key]');
            if (!b || b.disabled) return;
            const o = st.opciones.get(b.dataset.key);
            if (!o) return;
            if (o.pesoObjetivo) return porPeso(o.pesoObjetivo, o.key, o.titulo);
            ponerFactor(o.factor, o.key);
        });
        c.addEventListener('change', (e) => {
            if (e.target.id === 'atRsPct') {
                const v = parseFloat(e.target.value);
                if (v > 0 && v <= 100) ponerFactor(v / 100, 'p-custom');
            }
        });
        c.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            if (e.target.id === 'atRsLado') c.querySelector('[data-accion="lado"]').click();
            if (e.target.id === 'atRsPeso') c.querySelector('[data-accion="peso"]').click();
        });
        const chipEl = $('chipRes');
        if (chipEl) chipEl.addEventListener('click', () => A().switchTab('export'));
        ['selAtlasCompress', 'selAtlasPadding', 'chkAtlasDedupe'].forEach(id => { const el = $(id); if (el) el.addEventListener('change', () => setTimeout(pintar, 0)); });
        let t = null;
        const luego = () => { clearTimeout(t); t = setTimeout(pintar, 120); };
        A().on('rebuild', () => { st.key = null; st.geo = null; luego(); });
        A().on('anims', luego);
        A().on('edit', luego);
        A().on('format', luego);
        A().on('tab', (name) => { if (name === 'export') pintar(); });
        pintar();
    }

    window.AtlasResTool = { pintar, dims, recomendado, factorParaLado, Peso };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else setTimeout(init, 0);
})();
