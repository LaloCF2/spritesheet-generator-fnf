// ==========================================================================
// history.js · Historial / Autoguardado de sesiones
//
// Cada herramienta guarda sola tu trabajo (en IndexedDB, dentro de tu navegador) para que puedas
// "Continuar sesión" justo donde te quedaste, aunque cierres la pestaña.
//
//  · Genérico: guarda los archivos que subiste (en el orden en que los subiste) y los ajustes de la
//    página (barras, casillas, listas...). Al continuar, vuelve a cargar esos archivos y ajustes.
//  · Adaptadores: las herramientas con edición a mano definen window.HistoryAdapter para guardar su
//    estado exacto (frames editados, cajas, reducciones, audios ya comprimidos...).
//      { capture: async () => ({ fileName, data, thumb }) | null,  restore: async (data) => {} }
//    o, para complementar el modo genérico:
//      { captureExtra: () => obj,  restoreExtra: async (obj) => {} }
//  · Solo se guarda si de verdad hay trabajo (abrir una herramienta ya no crea sesiones vacías).
// ==========================================================================

const HISTORY_VERSION = 2;
const HISTORY_MAX_SESSIONS = 12;

const HISTORY_PAGES = {
    escaner: { name: 'Escáner de Cero', icon: '🔍' },
    optimizador: { name: 'Optimizador', icon: '🛠️' },
    compresor: { name: 'Compresor PNG', icon: '🗜️' },
    audio: { name: 'Compresor de Audio', icon: '🎵' },
    atlas: { name: 'Conversor Animate Atlas', icon: '🧩' },
    gif_png: { name: 'GIF desde hoja PNG', icon: '🖼️' },
    gif_sueltas: { name: 'GIF desde imágenes', icon: '🗂️' },
    gif_xml: { name: 'GIF desde XML', icon: '📜' },
    astc_xml: { name: 'Optimizador ASTC + XML', icon: '🧬' },
    astc_to_png: { name: 'ASTC a PNG', icon: '🔓' },
    png_to_astc: { name: 'PNG a ASTC', icon: '⚡' },
    compresor_astc: { name: 'Compresor ASTC', icon: '📦' }
};

const HISTORY_PAGE = (location.pathname.split('/').pop() || 'index.html').replace(/\.html?$/i, '') || 'index';

const HistoryDB = {
    db: null,
    init: function () {
        return new Promise((resolve, reject) => {
            let request;
            try { request = indexedDB.open('SpriteGenHistoryDB', 1); } catch (e) { return reject(e); }
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id' });
            };
            request.onsuccess = (e) => { this.db = e.target.result; resolve(); };
            request.onerror = (e) => reject(e);
        });
    },
    put: function (data) {
        return new Promise((resolve, reject) => {
            if (!this.db) return resolve(false);
            try {
                const tx = this.db.transaction('sessions', 'readwrite');
                tx.objectStore('sessions').put(data);
                tx.oncomplete = () => resolve(true);
                tx.onerror = (e) => reject(e.target.error || e);
                tx.onabort = (e) => reject(e.target.error || e);
            } catch (e) { reject(e); }
        });
    },
    loadAllSessions: function () {
        return new Promise((resolve, reject) => {
            if (!this.db) return resolve([]);
            const tx = this.db.transaction('sessions', 'readonly');
            const request = tx.objectStore('sessions').getAll();
            request.onsuccess = (e) => resolve(e.target.result || []);
            request.onerror = (e) => reject(e);
        });
    },
    loadSessionById: function (id) {
        return new Promise((resolve, reject) => {
            if (!this.db) return resolve(null);
            const tx = this.db.transaction('sessions', 'readonly');
            const request = tx.objectStore('sessions').get(id);
            request.onsuccess = (e) => resolve(e.target.result || null);
            request.onerror = (e) => reject(e);
        });
    },
    deleteSession: function (id) {
        return new Promise((resolve, reject) => {
            if (!this.db) return resolve();
            const tx = this.db.transaction('sessions', 'readwrite');
            tx.objectStore('sessions').delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e);
        });
    }
};

(function () {
    'use strict';

    const state = {
        restoring: false,
        saveTimer: null,
        saving: false,
        pendingSave: false,
        files: new Map(),       // inputId -> { order, files: [File] }
        order: 0,
        lastSaved: 0
    };

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const adapter = () => window.HistoryAdapter || null;
    const pageInfo = () => HISTORY_PAGES[HISTORY_PAGE] || null;

    // ------------------------------------------------------------------
    // Seguimiento de archivos subidos (fase de captura: antes de que la herramienta vacíe el input)
    // ------------------------------------------------------------------
    document.addEventListener('change', (e) => {
        const t = e.target;
        if (!t || t.tagName !== 'INPUT' || t.type !== 'file' || !t.id) return;
        if (state.restoring) return;
        const files = t.files ? Array.from(t.files) : [];
        if (!files.length) return;
        state.files.set(t.id, { order: ++state.order, files });
        scheduleSave(3500);   // da tiempo a que la herramienta procese el archivo
    }, true);

    // ------------------------------------------------------------------
    // Ajustes de la página (genérico)
    // ------------------------------------------------------------------
    function workspace() { return document.querySelector('.main-workspace') || document.body; }

    function captureFields() {
        const fields = {}, radios = {};
        workspace().querySelectorAll('input, select, textarea').forEach(el => {
            if (el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.disabled && !el.id) return;
            if (el.closest('.overlay-modal, .ui-log-overlay, #uiConsole')) return;
            if (el.dataset && el.dataset.noHistory !== undefined) return;
            if (el.type === 'radio') {
                if (el.name && el.checked) radios[el.name] = el.value;
                return;
            }
            if (!el.id) return;
            fields[el.id] = (el.type === 'checkbox') ? !!el.checked : el.value;
        });
        return { fields, radios };
    }

    function fire(el) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function applyFields(saved) {
        if (!saved) return;
        const { fields = {}, radios = {} } = saved;
        Object.keys(fields).forEach(id => {
            const el = document.getElementById(id);
            if (!el || el.type === 'file') return;
            const v = fields[id];
            if (el.type === 'checkbox') {
                if (el.checked !== !!v) { el.checked = !!v; fire(el); }
            } else if (el.tagName === 'SELECT') {
                if ([...el.options].some(o => o.value === v) && el.value !== v) { el.value = v; fire(el); }
            } else if (el.value !== v) {
                el.value = v; fire(el);
            }
        });
        Object.keys(radios).forEach(name => {
            const el = [...document.getElementsByName(name)].find(r => r.value === radios[name]);
            if (el && !el.checked) { el.checked = true; fire(el); if (el.onclick) try { el.onclick(); } catch (e) { } }
        });
    }

    function activeWindowId() {
        const w = document.querySelector('.window-content.active');
        return w ? w.id : null;
    }

    // ------------------------------------------------------------------
    // Miniatura (para reconocer la sesión en la lista)
    // ------------------------------------------------------------------
    async function makeThumb(source) {
        try {
            if (!source) return null;
            let bmp = source;
            if (source instanceof Blob) {
                if (!/^image\/(png|jpe?g|webp|gif)/.test(source.type) && !/\.(png|jpe?g|webp|gif)$/i.test(source.name || '')) return null;
                bmp = await createImageBitmap(source);
            }
            const w = bmp.naturalWidth || bmp.width, h = bmp.naturalHeight || bmp.height;
            if (!w || !h) return null;
            const s = Math.min(1, 112 / Math.max(w, h));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(w * s));
            c.height = Math.max(1, Math.round(h * s));
            const x = c.getContext('2d');
            x.imageSmoothingQuality = 'high';
            x.drawImage(bmp, 0, 0, c.width, c.height);
            if (bmp.close) bmp.close();
            return c.toDataURL('image/png');
        } catch (e) { return null; }
    }

    // ------------------------------------------------------------------
    // Guardar
    // ------------------------------------------------------------------
    function scheduleSave(ms) {
        if (state.restoring || !HistoryDB.db || !pageInfo()) return;
        clearTimeout(state.saveTimer);
        state.saveTimer = setTimeout(saveNow, ms == null ? 1800 : ms);
    }

    async function saveNow() {
        clearTimeout(state.saveTimer);
        state.saveTimer = null;
        if (state.restoring || !HistoryDB.db || !pageInfo()) return;
        if (state.saving) { state.pendingSave = true; return; }
        // Si una herramienta está trabajando (cargador visible), se espera a que termine
        const gl = document.getElementById('globalLoader');
        if (gl && !gl.classList.contains('hidden')) { scheduleSave(1500); return; }
        state.saving = true;
        try {
            const info = pageInfo();
            const ad = adapter();
            const rec = {
                v: HISTORY_VERSION,
                page: HISTORY_PAGE + '.html',
                tool: info.name,
                timestamp: Date.now(),
                dateString: new Date().toLocaleString()
            };
            let fileName = null, thumbSrc = null;

            if (ad && typeof ad.capture === 'function') {
                const c = await ad.capture();
                if (!c) return;
                rec.kind = 'custom';
                rec.data = c.data;
                fileName = c.fileName;
                thumbSrc = c.thumb || null;
            } else {
                const entries = [...state.files.entries()].sort((a, b) => a[1].order - b[1].order);
                if (!entries.length) return;   // nada subido: no hay sesión que guardar
                rec.kind = 'generic';
                rec.files = entries.map(([id, v]) => ({ inputId: id, files: v.files }));
                rec.fields = captureFields();
                rec.win = activeWindowId();
                if (ad && typeof ad.captureExtra === 'function') {
                    try { rec.extra = ad.captureExtra(); } catch (e) { rec.extra = null; }
                }
                const all = entries.flatMap(([, v]) => v.files);
                fileName = (all.find(f => /\.(png|jpe?g|webp|astc|json|zip|ogg|mp3|wav)$/i.test(f.name)) || all[0]).name;
                if (all.length > 1) fileName += ` (+${all.length - 1})`;
                thumbSrc = all.find(f => /\.(png|jpe?g|webp)$/i.test(f.name)) || null;
            }
            rec.fileName = fileName || 'Sesión';
            rec.id = HISTORY_PAGE + '|' + rec.fileName.replace(/\s*\(\+\d+\)$/, '');
            rec.thumb = typeof thumbSrc === 'string' ? thumbSrc : await makeThumb(thumbSrc);
            await HistoryDB.put(rec);
            state.lastSaved = Date.now();
            await prune();
        } catch (e) {
            console.warn('[Historial] No se pudo guardar la sesión:', e);
            if (e && /quota/i.test(String(e.name || e.message))) {
                window.UI && window.UI.log('warn', 'Historial: el navegador no tiene espacio para guardar esta sesión. Borra sesiones viejas desde el botón de Historial.');
            }
        } finally {
            state.saving = false;
            if (state.pendingSave) { state.pendingSave = false; scheduleSave(800); }
        }
    }

    async function prune() {
        const all = await HistoryDB.loadAllSessions();
        const valid = all.filter(s => s.v === HISTORY_VERSION).sort((a, b) => b.timestamp - a.timestamp);
        for (const s of valid.slice(HISTORY_MAX_SESSIONS)) await HistoryDB.deleteSession(s.id);
    }

    // Sesiones del formato anterior: las que tenían imagen + frames se convierten; las vacías se borran
    async function migrateLegacy() {
        const all = await HistoryDB.loadAllSessions();
        for (const s of all) {
            if (s.v === HISTORY_VERSION) continue;
            await HistoryDB.deleteSession(s.id);
            if ((s.appMode === 'SCAN' || s.appMode === 'EDIT') && s.imgSrc && s.sprites && s.sprites.length) {
                try {
                    const blob = await (await fetch(s.imgSrc)).blob();
                    const page = s.appMode === 'SCAN' ? 'escaner' : 'optimizador';
                    await HistoryDB.put({
                        v: HISTORY_VERSION, id: page + '|' + (s.fileName || 'Sesión'), page: page + '.html',
                        tool: HISTORY_PAGES[page].name, timestamp: s.timestamp || Date.now(), dateString: s.dateString || '',
                        fileName: s.fileName || 'Sesión', kind: 'custom', thumb: await makeThumb(blob),
                        data: {
                            appMode: s.appMode, nombreArchivo: s.fileName, img: blob, sprites: s.sprites,
                            totalResizeFactor: (s.optState && s.optState.totalResizeFactor) || 1,
                            atlasFrame0Original: s.optState && s.optState.atlasFrame0Original,
                            spritesOriginales: s.optState && s.optState.spritesOriginales
                        }
                    });
                } catch (e) { /* sesión antigua ilegible: se descarta */ }
            }
        }
    }

    // ------------------------------------------------------------------
    // Restaurar
    // ------------------------------------------------------------------
    // Espera a que la herramienta termine de procesar (cargador oculto un rato seguido)
    async function settle(maxMs = 45000) {
        const t0 = Date.now();
        let quietSince = 0;
        await sleep(120);
        while (Date.now() - t0 < maxMs) {
            const gl = document.getElementById('globalLoader');
            const busy = gl && !gl.classList.contains('hidden');
            if (!busy) {
                if (!quietSince) quietSince = Date.now();
                if (Date.now() - quietSince > 450) return;
            } else quietSince = 0;
            await sleep(100);
        }
    }

    async function restoreGeneric(s) {
        for (const entry of s.files || []) {
            const inp = document.getElementById(entry.inputId);
            if (!inp || !entry.files || !entry.files.length) continue;
            const dt = new DataTransfer();
            entry.files.forEach(f => {
                const file = f instanceof File ? f : new File([f], f.name || 'archivo', { type: f.type || '' });
                dt.items.add(file);
            });
            inp.files = dt.files;
            state.files.set(entry.inputId, { order: ++state.order, files: Array.from(dt.files) });
            inp.dispatchEvent(new Event('change', { bubbles: true }));
            await settle();
        }
        applyFields(s.fields);
        await settle(15000);
        const ad = adapter();
        if (s.extra && ad && typeof ad.restoreExtra === 'function') {
            await ad.restoreExtra(s.extra);
            await settle(15000);
        }
        if (s.win && document.getElementById(s.win) && typeof openWindow === 'function' && activeWindowId() !== s.win) {
            await openWindow(s.win);
        }
    }

    window.restoreHistorySession = async function (id) {
        closeHistoryModal();
        const session = await HistoryDB.loadSessionById(id);
        if (!session) {
            window.UI ? window.UI.toast('Esa sesión ya no existe.', 'warn') : alert('Esa sesión ya no existe.');
            return;
        }
        const target = session.page || '';
        const current = (location.pathname.split('/').pop() || 'index.html');
        if (target && current !== target) {
            // Antes de salir se guarda lo que haya en esta página
            await saveNow();
            location.href = target + '?loadSession=' + encodeURIComponent(id);
            return;
        }

        state.restoring = true;
        if (typeof showLoader === 'function') showLoader('RESTAURANDO SESIÓN', `Cargando «${esc(session.fileName)}»...`);
        try {
            await sleep(150);
            const ad = adapter();
            if (session.kind === 'custom') {
                if (!ad || typeof ad.restore !== 'function') throw new Error('Esta herramienta no puede restaurar esta sesión.');
                await ad.restore(session.data);
            } else {
                if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
                await restoreGeneric(session);
            }
            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
            window.UI && window.UI.toast(`Sesión restaurada: ${session.fileName}`, 'ok');
        } catch (e) {
            console.error(e);
            if (typeof ocultarCargaGlobal === 'function') ocultarCargaGlobal();
            alert({ type: 'err', title: 'No se pudo restaurar la sesión', body: 'Vuelve a subir tus archivos. Si pasa seguido, borra esta sesión del historial.', detail: String(e && e.message || e) });
        } finally {
            state.restoring = false;
            scheduleSave(2500);
        }
    };

    // ------------------------------------------------------------------
    // Ventana del historial
    // ------------------------------------------------------------------
    function hace(ts) {
        const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
        if (s < 60) return 'hace un momento';
        const m = Math.round(s / 60);
        if (m < 60) return `hace ${m} min`;
        const h = Math.round(m / 60);
        if (h < 24) return `hace ${h} h`;
        const d = Math.round(h / 24);
        return d === 1 ? 'ayer' : `hace ${d} días`;
    }

    window.showHistoryModal = async function () {
        const mod = document.getElementById('historyModal');
        const content = document.getElementById('historyModalContent');
        if (!mod || !content) return;
        // Lo que estés haciendo ahora también aparece en la lista
        if (!state.restoring) await saveNow();
        content.innerHTML = '<div style="text-align:center"><div class="ia-spinner" style="margin: 20px auto; width: 40px; height: 40px;"></div> Buscando sesiones...</div>';
        mod.style.display = 'flex';

        let sessions = [];
        try { sessions = await HistoryDB.loadAllSessions(); } catch (e) { sessions = []; }
        sessions = sessions.filter(s => s.v === HISTORY_VERSION).sort((a, b) => b.timestamp - a.timestamp);

        if (!sessions.length) {
            content.innerHTML = `<div class="hist-empty"><div style="font-size:2rem;">🗂️</div><b>Aún no hay sesiones guardadas.</b><br>
                Cuando uses una herramienta (subir archivos, editar, reducir...), tu trabajo se guarda solo y aparecerá aquí para continuarlo.</div>`;
            return;
        }

        content.innerHTML = `<div class="hist-list">${sessions.map(s => {
            const info = HISTORY_PAGES[(s.page || '').replace(/\.html$/, '')] || { name: s.tool || 'Herramienta', icon: '📄' };
            const actual = (s.page === HISTORY_PAGE + '.html');
            return `<div class="hist-item${actual ? ' hist-here' : ''}">
                <div class="hist-thumb">${s.thumb ? `<img src="${esc(s.thumb)}" alt="">` : `<span>${info.icon}</span>`}</div>
                <div class="hist-info">
                    <div class="hist-tool">${info.icon} ${esc(info.name)}${actual ? ' <span class="hist-badge">esta herramienta</span>' : ''}</div>
                    <div class="hist-file" title="${esc(s.fileName)}">${esc(s.fileName)}</div>
                    <div class="hist-date" title="${esc(s.dateString)}">${hace(s.timestamp)} · ${esc(s.dateString)}</div>
                </div>
                <div class="hist-actions">
                    <button type="button" class="btn-pildora hist-go" data-hist-go="${esc(s.id)}">Continuar</button>
                    <button type="button" class="hist-del" data-hist-del="${esc(s.id)}" title="Eliminar esta sesión" aria-label="Eliminar">✕</button>
                </div>
            </div>`;
        }).join('')}</div>
        <button type="button" class="hist-del-all" data-hist-delall="1">Borrar todo el historial</button>
        <p class="hist-note">Se guarda solo en este navegador (nada se sube a internet). Máximo ${HISTORY_MAX_SESSIONS} sesiones: las más viejas se borran solas.</p>`;
    };

    document.addEventListener('click', async (e) => {
        const go = e.target.closest && e.target.closest('[data-hist-go]');
        if (go) { window.restoreHistorySession(go.getAttribute('data-hist-go')); return; }
        const del = e.target.closest && e.target.closest('[data-hist-del]');
        if (del) { await window.deleteHistorySession(del.getAttribute('data-hist-del')); return; }
        const all = e.target.closest && e.target.closest('[data-hist-delall]');
        if (all) { await window.deleteAllHistorySessions(); return; }
        const mod = document.getElementById('historyModal');
        if (mod && e.target === mod) closeHistoryModal();
    });

    window.closeHistoryModal = function () {
        const mod = document.getElementById('historyModal');
        if (mod) mod.style.display = 'none';
    };

    window.deleteHistorySession = async function (id) {
        await HistoryDB.deleteSession(id);
        window.UI && window.UI.toast('Sesión eliminada del historial.', 'info');
        window.showHistoryModal();
    };

    window.deleteAllHistorySessions = async function () {
        if (!confirm('¿Borrar TODAS las sesiones guardadas?\n\nNo se puede deshacer.')) return;
        const sessions = await HistoryDB.loadAllSessions();
        for (const s of sessions) await HistoryDB.deleteSession(s.id);
        window.showHistoryModal();
    };

    // API para las herramientas: avisar de un cambio importante (se guarda en unos segundos)
    window.autoSaveHistory = function () { scheduleSave(1200); };
    window.HistorySession = { save: saveNow, schedule: scheduleSave, isRestoring: () => state.restoring };

    // ------------------------------------------------------------------
    // Arranque
    // ------------------------------------------------------------------
    window.addEventListener('DOMContentLoaded', () => {
        HistoryDB.init().then(async () => {
            try { await migrateLegacy(); } catch (e) { /* sin migración */ }
            const params = new URLSearchParams(location.search);
            const sessionId = params.get('loadSession');
            if (sessionId) {
                history.replaceState({}, document.title, location.pathname);
                // Se espera a que la herramienta termine de iniciarse (scripts diferidos y su preparación)
                const go = async () => { await sleep(700); await settle(8000); window.restoreHistorySession(sessionId); };
                if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
            }
        }).catch((e) => console.warn('[Historial] IndexedDB no disponible:', e));

        // Cualquier cambio en la herramienta programa un guardado (con espera, para no guardar a cada tecla)
        const ws = workspace();
        ['input', 'change'].forEach(ev => ws.addEventListener(ev, (e) => {
            if (e.target && e.target.type === 'file') return;
            scheduleSave();
        }));
        ws.addEventListener('pointerup', () => scheduleSave(2500));
        ws.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button')) scheduleSave(2500); });

        // Ir a otra página (Inicio, otra herramienta) con un guardado pendiente: primero se termina de guardar
        document.addEventListener('click', async (e) => {
            const el = e.target.closest && e.target.closest('a[href$=".html"], [onclick*="location.href"]');
            if (!el || state.restoring || el.closest('[data-hist-go]')) return;
            if (!state.saveTimer && !state.saving && !state.pendingSave) return;
            const m = el.tagName === 'A' ? null : String(el.getAttribute('onclick') || '').match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
            const url = el.tagName === 'A' ? el.href : (m && m[1]);
            if (!url || (el.tagName === 'A' && el.target === '_blank')) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            const t0 = Date.now();
            try {
                if (state.saveTimer) await saveNow();
                while ((state.saving || state.pendingSave) && Date.now() - t0 < 4000) {
                    if (!state.saving && state.pendingSave) { state.pendingSave = false; await saveNow(); }
                    else await sleep(60);
                }
            } catch (err) { /* se navega igual */ }
            window.location.href = url;
        }, true);

        // Al salir o cambiar de pestaña se guarda de inmediato
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
        window.addEventListener('pagehide', () => { saveNow(); });
    });
})();
