/**
 * Spritesheet Generator FNF' · Ventana de carga con datos reales (carga.js)
 *
 * Una sola ventana para todas las herramientas (importar, procesar y descargar):
 *  - Porcentaje: SOLO se muestra cuando el paso se puede medir (bytes leídos, bloques, frames, archivos...).
 *    Si el navegador no informa el avance de un paso, el anillo gira y se ve el tiempo real, sin inventar un número.
 *  - Tiempo: el transcurrido desde que empezó la operación, y el restante calculado con la velocidad medida.
 *  - Cargado: lo que ya se procesó y el total, en su unidad.
 *
 * Uso:  Carga.mostrar(titulo, detalle)                      paso nuevo, todavía sin medir
 *       Carga.avance(hecho, total, { unidad, detalle })     avance real del paso actual
 *       await Carga.respirar()                              deja que la pantalla se actualice (en bucles largos)
 *       Carga.ocultar()
 *       await Carga.descargar(blob, nombre)                 comprueba el archivo final y lo descarga
 */
(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const LARGO = 2 * Math.PI * 52;      // perímetro del anillo
    const st = { abierta: false, t0: 0, cerrada: -1e9, p: null, p0: 0, muestras: [], reloj: 0, pintado: 0, dato: '', respiro: 0 };

    function bytes(n) {
        if (n < 1024) return n + ' B';
        if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
        return (n / 1048576).toFixed(n < 104857600 ? 1 : 0) + ' MB';
    }

    function tiempo(ms) {
        const s = ms / 1000;
        if (s < 60) return s.toFixed(1) + ' s';
        return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + ' min';
    }

    // Arma el contenido dentro del cargador que ya trae cada página
    function montar() {
        const caja = document.querySelector('#globalLoader .loader-content');
        if (!caja || $('cargaArco')) return !!caja;
        const antes = $('globalLoaderText');
        const texto = antes ? antes.textContent.trim() : '';
        caja.classList.add('carga-caja');
        caja.innerHTML = `
            <div class="carga-anillo" id="cargaAnillo" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-labelledby="globalLoaderText">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                    <defs><linearGradient id="cargaColor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="c1"/><stop offset="1" class="c2"/></linearGradient></defs>
                    <circle class="pista" cx="60" cy="60" r="52"/>
                    <circle class="arco" id="cargaArco" cx="60" cy="60" r="52" stroke-dasharray="${LARGO}" stroke-dashoffset="${LARGO * 0.72}"/>
                </svg>
                <div class="carga-centro"><b id="loaderPercent"></b></div>
            </div>
            <p id="globalLoaderText"></p>
            <div id="globalLoaderSubtext"></div>
            <div class="carga-barra"><i id="loaderBarFill"></i></div>
            <div class="carga-datos">
                <div><small>Cargado</small><b id="cargaHecho">—</b></div>
                <div><small>Tiempo</small><b id="cargaTiempo">0.0 s</b></div>
                <div><small>Restante</small><b id="cargaResta">—</b></div>
            </div>
            <ul class="carga-lista" id="cargaLista" hidden></ul>`;
        $('globalLoaderText').textContent = texto || 'Cargando...';
        caja.parentNode.classList.add('indet');
        return true;
    }

    function pintarReloj() {
        const ahora = performance.now(), t = $('cargaTiempo');
        if (!t) return;
        t.textContent = tiempo(ahora - st.t0);
        const medido = st.p !== null;
        if (!medido) { $('loaderPercent').textContent = tiempo(ahora - st.t0); $('cargaResta').textContent = '—'; return; }
        // Restante según la velocidad de los últimos 2 segundos: leer es mucho más rápido que comprobar,
        // y con la velocidad media el cálculo saldría corto
        const m = st.muestras;
        if (!m.length || ahora - m[m.length - 1][0] >= 90) m.push([ahora, st.p]);
        while (m.length > 2 && ahora - m[1][0] > 2000) m.shift();
        const van = ahora - m[0][0], hecho = st.p - m[0][1];
        if (st.p >= 1) $('cargaResta').textContent = '0 s';
        else if (hecho > 0 && van > 350) {
            const s = Math.max(1, Math.round(van / hecho * (1 - st.p) / 1000));
            $('cargaResta').textContent = s < 60 ? `~${s} s` : `~${tiempo(s * 1000)}`;
        }
        else $('cargaResta').textContent = '—';
    }

    function pintarAvance() {
        const g = $('globalLoader');
        if (!g || !$('cargaArco')) return;
        const medido = st.p !== null;
        g.classList.toggle('indet', !medido);
        const anillo = $('cargaAnillo');
        $('cargaArco').style.strokeDashoffset = LARGO * (medido ? 1 - st.p : 0.72);
        $('loaderBarFill').style.width = medido ? (st.p * 100).toFixed(1) + '%' : '';
        $('cargaHecho').textContent = st.dato || '—';
        if (medido) {
            const pct = Math.floor(st.p * 100);
            $('loaderPercent').textContent = pct + '%';
            anillo.setAttribute('aria-valuenow', pct);
        } else anillo.removeAttribute('aria-valuenow');
        pintarReloj();
        st.pintado = performance.now();
    }

    function abrir() {
        const g = $('globalLoader');
        if (!g) return false;
        montar();
        g.classList.remove('hidden');
        if (!st.abierta) {
            st.abierta = true;
            // Si la operación sigue enseguida (importar -> procesar), el tiempo no vuelve a cero
            if (performance.now() - st.cerrada > 400) { st.t0 = performance.now(); lista(null); }
            clearInterval(st.reloj);
            st.reloj = setInterval(pintarReloj, 100);
        }
        return true;
    }

    function mostrar(titulo, detalle) {
        if (!abrir()) return;
        st.p = null; st.p0 = 0; st.dato = ''; st.muestras = [];
        $('globalLoaderText').innerHTML = titulo || 'Cargando...';
        $('globalLoaderSubtext').innerHTML = detalle || '';
        pintarAvance();
    }

    // unidad: 'bytes' (se muestra en KB/MB) o una palabra ('frames', 'bloques'...). dato: texto propio.
    function avance(hecho, total, o = {}) {
        if (!st.abierta || !(total > 0)) return;
        const p = Math.max(0, Math.min(1, hecho / total));
        if (st.p === null || p < st.p) { st.p0 = p; st.muestras = []; }   // paso nuevo
        st.p = p;
        if (performance.now() - st.pintado < 45 && p < 1 && p > st.p0) return;
        st.dato = o.dato !== undefined ? o.dato
            : o.unidad === 'bytes' ? `${bytes(hecho)} / ${bytes(total)}`
                : `${Math.floor(hecho).toLocaleString('es-MX')} / ${total.toLocaleString('es-MX')}${o.unidad ? ' ' + o.unidad : ''}`;
        if (o.detalle !== undefined) $('globalLoaderSubtext').textContent = o.detalle;
        pintarAvance();
    }

    function ocultar() {
        const g = $('globalLoader');
        if (g) g.classList.add('hidden');
        if (!st.abierta) return;
        st.abierta = false;
        st.cerrada = performance.now();
        clearInterval(st.reloj);
    }

    // items: [{ nombre, estado: 'espera' | 'leyendo' | 'ok' | 'aviso' | 'mal' }]
    function lista(items) {
        const ul = $('cargaLista');
        if (!ul) return;
        ul.hidden = !items || !items.length;
        if (ul.hidden) { ul.innerHTML = ''; return; }
        const actual = Math.max(0, items.findIndex(i => i.estado === 'leyendo'));
        const desde = Math.max(0, Math.min(actual - 1, items.length - 4));
        const marca = { ok: '✓', aviso: '!', mal: '✕', leyendo: '', espera: '' };
        ul.innerHTML = items.slice(desde, desde + 4).map(() => '<li><i></i><span></span></li>').join('');
        items.slice(desde, desde + 4).forEach((it, k) => {
            const li = ul.children[k];
            li.className = 'e-' + it.estado;
            li.firstChild.textContent = marca[it.estado];
            li.lastChild.textContent = it.nombre;
        });
    }

    // Cede el turno al navegador si ya pasaron más de 40 ms de trabajo seguido
    function ceder() {
        return new Promise(r => {
            if (!document.hidden) { setTimeout(r, 0); return; }
            const c = new MessageChannel();      // en segundo plano setTimeout se frena a 1 por segundo
            c.port1.onmessage = () => { c.port1.close(); r(); };
            c.port2.postMessage(0);
        });
    }
    async function respirar() {
        if (performance.now() - st.respiro < 40) return;
        await ceder();
        st.respiro = performance.now();
    }

    // ------------------------------------------------------------------
    // Descargas
    // ------------------------------------------------------------------
    function guardar(blob, nombre) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);   // en teléfonos lentos el guardado tarda
    }

    // Relee el archivo terminado (avance real en bytes), comprueba que esté íntegro y lo entrega al navegador.
    async function descargar(blob, nombre) {
        const propia = !st.abierta;
        mostrar('PREPARANDO LA DESCARGA', '');
        $('globalLoaderSubtext').textContent = nombre;
        try {
            if (!blob || !blob.size) throw new Error('El archivo quedó vacío.');
            if (window.Importador) {
                const r = await window.Importador.comprobarSalida(blob, nombre, (h, t) => avance(h, t, { unidad: 'bytes' }));
                if (r.error && window.UI) window.UI.toast(`${nombre}: ${r.error} Vuelve a generarlo si no abre bien.`, 'warn', 7000);
            }
            guardar(blob, nombre);
            const dt = tiempo(performance.now() - st.t0);
            if (window.UI) window.UI.toast(`Descarga lista: ${nombre} · ${bytes(blob.size)} · ${dt}`, 'ok', 5000);
            return true;
        } catch (e) {
            console.error(e);
            alert({ type: 'err', title: 'No se pudo descargar', body: `${nombre}\n${e.message || e}` });
            return false;
        } finally {
            if (propia) ocultar();
        }
    }

    // JSZip informa su avance real al comprimir: se muestra siempre, en cualquier herramienta
    function conectarZip() {
        const P = window.JSZip && window.JSZip.prototype;
        if (!P || P.generateAsync._carga) return;
        const original = P.generateAsync;
        P.generateAsync = function (opciones, alAvanzar) {
            const propia = !st.abierta;
            const total = Object.values(this.files).filter(f => !f.dir).length;
            const vistos = new Set();
            mostrar('ARMANDO EL ZIP', '');
            return original.call(this, opciones, (m) => {
                if (m.currentFile) vistos.add(m.currentFile);
                const n = Math.min(total, Math.max(1, [...vistos].filter(f => !f.endsWith('/')).length));
                avance(m.percent, 100, { dato: `${n} / ${total} archivo${total === 1 ? '' : 's'}`, detalle: m.currentFile || undefined });
                if (alAvanzar) alAvanzar(m);
            }).finally(() => { if (propia) ocultar(); });
        };
        P.generateAsync._carga = true;
    }

    function init() { montar(); conectarZip(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

    window.Carga = { mostrar, avance, ocultar, lista, respirar, ceder, descargar, bytes, tiempo, get abierta() { return st.abierta; } };
})();
