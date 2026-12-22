/**
 * Spritesheet Generator FNF' · Revisión de archivos importados (importador.js)
 *
 * Antes de que una herramienta reciba un archivo, se lee completo y se revisa SU CONTENIDO, no solo la extensión:
 *  - PNG: firma, medidas, suma de control (CRC) de cada bloque y que no esté cortado.
 *  - JPG / WEBP / GIF / BMP: firma, tamaño y que el navegador pueda abrirlos.
 *  - XML (Sparrow): sintaxis y coordenadas de cada <SubTexture>.   - JSON: sintaxis (con línea y columna) y tipo.
 *  - OGG: suma de control de cada página, códec y final.           - MP3 / WAV: frames y duración.
 *  - ASTC: cabecera, bloque y que estén todos los bloques.         - ZIP: cada archivo de adentro.
 *
 * Funciona en todas las páginas: intercepta el "change" de los <input type="file">, revisa y solo entonces
 * se lo pasa a la herramienta (únicamente los archivos sanos).
 */
(function () {
    'use strict';

    const IMG = ['png', 'jpg', 'jpeg', 'webp'];
    const AUD = ['ogg', 'mp3', 'wav'];
    // Qué acepta cada botón de subida
    const ENTRADAS = {
        imageInputScan: { ext: ['png'] },
        scanLooseInput: { ext: [...IMG, 'gif', 'bmp', 'zip'], zip: [...IMG, 'gif', 'bmp'] },
        modImage: { ext: ['png'] },
        modXML: { ext: ['xml'] },
        modAstc: { ext: ['astc'] },
        jsonUpdateUpload: { ext: ['json'], json: 'personaje' },
        imgCompresorUpload: { ext: ['png'] },
        astcCompressUpload: { ext: ['astc'] },
        astcFileInput: { ext: ['astc'] },
        audioUpload: { ext: [...AUD, 'zip'], zip: AUD },
        gifXmlUpload: { ext: ['xml'] },
        gifPngUpload: { ext: ['png'] },
        gifPngUnicoUpload: { ext: ['png'] },
        gifSueltasUpload: { ext: IMG },
        pngFileInput: { ext: ['png'] },
        xmlFileInput: { ext: ['xml'] },
        jsonFileInput: { ext: ['json'], json: 'personaje' },
        atlasAllUpload: { ext: ['zip', 'json', 'png'], zip: ['json', 'png', 'zip'] },
        atlasAnimUpload: { ext: ['json'], json: 'animacion' },
        atlasJsonUpload: { ext: ['json'], json: 'spritemap' },
        atlasPngUpload: { ext: ['png'] },
        atlasCharJsonUpload: { ext: ['json'], json: 'personaje' },
        crOpenInput: { ext: ['zip'], zip: [...IMG, 'json'] },
        crPartsInput: { ext: [...IMG, 'zip'], zip: IMG }
    };
    const NOMBRE_JSON = { personaje: 'el JSON del personaje', animacion: 'el Animation.json', spritemap: 'el spritemap.json', cancion: 'el JSON de una canción (chart)' };
    const ZIP_MAX = 700 * 1048576;       // más grande que esto no se descomprime entero para revisarlo

    const Mal = class extends Error { };
    const mal = (m) => { throw new Mal(m); };
    const extDe = (n) => { const m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : ''; };
    const mb = (n) => window.Carga.bytes(n);
    const min = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const plural = (n, uno, varios) => `${n.toLocaleString('es-MX')} ${n === 1 ? uno : varios}`;
    const revisados = new WeakMap();     // File -> { info, malas: Set de rutas dañadas dentro del zip }

    // ------------------------------------------------------------------
    // Sumas de control
    // ------------------------------------------------------------------
    const T32 = new Uint32Array(256), TOGG = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n, d = n << 24;
        for (let k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; d = d & 0x80000000 ? (d << 1) ^ 0x04C11DB7 : d << 1; }
        T32[n] = c >>> 0; TOGG[n] = d >>> 0;
    }
    // CRC-32 por tramos: avisa del avance y no congela la pantalla
    async function crc32(b, ini, fin, avisar) {
        let c = 0xFFFFFFFF;
        for (let i = ini; i < fin;) {
            const hasta = Math.min(fin, i + 2097152);
            for (; i < hasta; i++) c = T32[(c ^ b[i]) & 255] ^ (c >>> 8);
            if (avisar) await avisar(i);
        }
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    // ------------------------------------------------------------------
    // Tipo real, por el contenido
    // ------------------------------------------------------------------
    const txt = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));
    function tipoReal(b) {
        if (b[0] === 0x89 && txt(b, 1, 3) === 'PNG') return 'png';
        if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
        if (txt(b, 0, 4) === 'RIFF') return { WEBP: 'webp', WAVE: 'wav' }[txt(b, 8, 4)] || null;
        if (/^GIF8[79]a/.test(txt(b, 0, 6))) return 'gif';
        if (txt(b, 0, 2) === 'BM' && b.length > 26 && (b[14] | b[15] << 8) >= 12 && b[6] === 0 && b[7] === 0) return 'bmp';
        if (b[0] === 0x13 && b[1] === 0xAB && b[2] === 0xA1 && b[3] === 0x5C) return 'astc';
        if (txt(b, 0, 4) === 'OggS') return 'ogg';
        if (b[0] === 0x50 && b[1] === 0x4B && (b[2] === 3 || b[2] === 5) && (b[3] === 4 || b[3] === 6)) return 'zip';
        if (txt(b, 0, 3) === 'ID3') return 'mp3';
        if (txt(b, 4, 4) === 'ftyp') return 'mp4';
        if (txt(b, 1, 3) === 'KTX') return 'ktx';
        const t = decodificar(b.subarray(0, 4096)).texto.trimStart();
        if (/^<!doctype html|^<html/i.test(t)) return 'html';
        if (/^<(\?xml|!--|[A-Za-z])/.test(t)) return 'xml';
        if (/^[[{]/.test(t) && !/[\0-\x08]/.test(t.slice(0, 200))) return 'json';
        if (cabeceraMp3(b, 0) && cabeceraMp3(b, cabeceraMp3(b, 0).largo)) return 'mp3';
        return null;
    }

    function decodificar(b) {
        if (b[0] === 0xFF && b[1] === 0xFE) return { texto: new TextDecoder('utf-16le').decode(b), utf16: true };
        if (b[0] === 0xFE && b[1] === 0xFF) return { texto: new TextDecoder('utf-16be').decode(b), utf16: true };
        return { texto: new TextDecoder('utf-8').decode(b), utf16: false };
    }

    // ------------------------------------------------------------------
    // Revisión por formato. Devuelven { info, avisos?, texto? } o lanzan Mal con el motivo.
    // paso(bytesRevisados) actualiza el avance y cede el turno al navegador.
    // ------------------------------------------------------------------
    async function revisarPng(b, paso) {
        const dv = new DataView(b.buffer, b.byteOffset, b.length);
        if (b.length < 33 || dv.getUint32(0) !== 0x89504E47 || dv.getUint32(4) !== 0x0D0A1A0A) mal('la firma del PNG está dañada.');
        const w = dv.getUint32(16), h = dv.getUint32(20);
        if (txt(b, 12, 4) !== 'IHDR' || !w || !h) mal('no tiene medidas válidas (cabecera PNG dañada).');
        let o = 8, datos = 0, fin = false, menores = 0;
        while (o < b.length) {
            if (o + 12 > b.length) break;
            const n = dv.getUint32(o), tipo = txt(b, o + 4, 4);
            if (!/^[A-Za-z]{4}$/.test(tipo)) mal(`los datos se rompen en el byte ${o.toLocaleString('es-MX')}.`);
            if (o + 12 + n > b.length) break;
            const crc = await crc32(b, o + 4, o + 8 + n, paso);
            if (crc !== dv.getUint32(o + 8 + n)) {
                if (tipo[0] === tipo[0].toUpperCase()) mal(`la imagen está dañada: el bloque ${tipo} no coincide con su suma de control.`);
                menores++;
            }
            if (tipo === 'IDAT') datos += n;
            o += 12 + n;
            if (tipo === 'IEND') { fin = true; break; }
        }
        if (!fin) mal(`está incompleto: la imagen se corta antes de terminar (${mb(b.length)} recibidos). Vuelve a descargarlo o copiarlo.`);
        if (!datos) mal('no contiene datos de imagen.');
        return { info: `PNG ${w}×${h}`, avisos: menores ? ['tiene datos extra dañados (la imagen está bien).'] : [] };
    }

    async function abreImagen(b, tipo) {
        const url = URL.createObjectURL(new Blob([b], { type: 'image/' + (tipo === 'jpg' ? 'jpeg' : tipo) }));
        try {
            return await new Promise((ok, no) => {
                const i = new Image();
                i.onload = () => (i.naturalWidth ? ok({ w: i.naturalWidth, h: i.naturalHeight }) : no());
                i.onerror = no;
                i.src = url;
            });
        } catch (e) { mal('el navegador no pudo abrir la imagen: está dañada.'); } finally { URL.revokeObjectURL(url); }
    }

    async function revisarImagen(b, tipo) {
        const avisos = [];
        const dv = new DataView(b.buffer, b.byteOffset, b.length);
        if (tipo === 'webp' && dv.getUint32(4, true) + 8 > b.length) mal('está incompleto: faltan datos al final.');
        if (tipo === 'bmp' && dv.getUint32(2, true) > b.length) mal('está incompleto: faltan datos al final.');
        if (tipo === 'jpg') {
            let k = b.length - 2, visto = false;
            for (const lim = Math.max(0, b.length - 65536); k >= lim; k--) if (b[k] === 0xFF && b[k + 1] === 0xD9) { visto = true; break; }
            if (!visto) mal('está incompleto: la imagen se corta antes de terminar.');
        }
        const m = await abreImagen(b, tipo);
        return { info: `${tipo.toUpperCase()} ${m.w}×${m.h}`, avisos };
    }

    const BLOQUES = ['4x4', '5x4', '5x5', '6x5', '6x6', '8x5', '8x6', '8x8', '10x5', '10x6', '10x8', '10x10', '12x10', '12x12'];
    function revisarAstc(b) {
        if (b.length < 16) mal('es demasiado pequeño para ser una textura ASTC.');
        const bx = b[4], by = b[5], w = b[7] | b[8] << 8 | b[9] << 16, h = b[10] | b[11] << 8 | b[12] << 16;
        if (!BLOQUES.includes(bx + 'x' + by) || b[6] > 1) mal(`usa un tamaño de bloque no válido (${bx}×${by}×${b[6]}).`);
        if (!w || !h) mal('no tiene medidas válidas (0 px).');
        const debe = 16 + Math.ceil(w / bx) * Math.ceil(h / by) * 16;
        if (b.length < debe) mal(`está incompleto: tiene ${mb(b.length)} y debería tener ${mb(debe)} para ${w}×${h} px.`);
        return { info: `ASTC ${w}×${h}, bloque ${bx}×${by}`, avisos: b.length > debe ? [`trae ${mb(b.length - debe)} de más al final; se ignoran.`] : [] };
    }

    async function revisarXml(b, paso) {
        const d = decodificar(b);
        const doc = new DOMParser().parseFromString(d.utf16 ? d.texto.replace(/(<\?xml[^>]*encoding=["'])[^"']+/i, '$1utf-8') : d.texto, 'text/xml');
        const err = doc.getElementsByTagName('parsererror')[0];
        if (err) {
            const m = /line (\d+) at column (\d+): ([^\n]*)/i.exec(err.textContent) || /(\d+)[^\d]+(\d+)/.exec(err.textContent);
            const raiz = /<([A-Za-z][\w:.-]*)/.exec(d.texto);
            const cortado = raiz && !new RegExp(`</${raiz[1]}\\s*>`).test(d.texto);
            mal(cortado ? 'está incompleto: el XML se corta antes de cerrar sus etiquetas.' : `tiene un error de escritura${m ? ` en la línea ${m[1]}, columna ${m[2]}` : ''}.`);
        }
        const subs = doc.getElementsByTagName('SubTexture');
        if (!subs.length) mal(doc.getElementsByTagName('TextureAtlas').length ? 'el XML está vacío: no tiene ningún frame (<SubTexture>).' : 'no es un XML de sprites Sparrow (no tiene <TextureAtlas> con <SubTexture>).');
        let malos = 0, primero = '';
        const num = (s, a) => { const v = s.getAttribute(a); return v !== null && v.trim() !== '' && isFinite(v) ? +v : NaN; };
        for (let i = 0; i < subs.length; i++) {
            const s = subs[i];
            if (!s.getAttribute('name') || !(num(s, 'x') >= 0) || !(num(s, 'y') >= 0) || !(num(s, 'width') > 0) || !(num(s, 'height') > 0)) {
                malos++;
                if (!primero) primero = s.getAttribute('name') || `n.º ${i + 1}`;
            }
            if ((i & 255) === 255) await paso(Math.floor(b.length * i / subs.length));
        }
        if (malos === subs.length) mal('ningún frame tiene coordenadas válidas (x, y, width, height).');
        const avisos = malos ? [`${plural(malos, 'frame tiene', 'frames tienen')} nombre o medidas no válidas (el primero: ${primero}).`] : [];
        return { info: `XML con ${plural(subs.length, 'frame', 'frames')}`, avisos, texto: d.utf16 ? new XMLSerializer().serializeToString(doc) : null };
    }

    function tipoJson(j) {
        if (!j || typeof j !== 'object') return null;
        if (j.AN || j.ANIMATION) return 'animacion';
        if ((j.ATLAS && (j.ATLAS.SPRITES || j.ATLAS.sprites)) || j.frames) return 'spritemap';
        if (Array.isArray(j.animations)) return 'personaje';
        if (j.song || j.notes) return 'cancion';
        return null;
    }
    function revisarJson(b, espera) {
        const d = decodificar(b);
        const t = d.texto.replace(/^\uFEFF/, '');
        let j;
        try { j = JSON.parse(t); } catch (e) {
            let donde = /line (\d+) column (\d+)/i.exec(e.message);
            const p = /position (\d+)/i.exec(e.message);
            if (!donde && p) { const antes = t.slice(0, +p[1]).split('\n'); donde = [0, antes.length, antes[antes.length - 1].length + 1]; }
            if (!/[}\]]\s*$/.test(t)) mal('está incompleto: el JSON se corta antes de cerrarse.');
            mal(`tiene un error de escritura${donde ? ` cerca de la línea ${donde[1]}, columna ${donde[2]}` : ''} (suele ser una coma o comilla que falta o sobra).`);
        }
        if (!j || typeof j !== 'object') mal('no contiene datos de un objeto JSON.');
        const tipo = tipoJson(j), avisos = [];
        if (espera && tipo !== espera) {
            if (tipo) mal(`es ${NOMBRE_JSON[tipo]}, y aquí va ${NOMBRE_JSON[espera]}.`);
            if (espera !== 'personaje') mal(`no parece ${NOMBRE_JSON[espera]}.`);
            avisos.push('no parece el JSON de un personaje (le falta la lista "animations"). Revisa el resultado.');
        }
        const n = tipo === 'personaje' ? ` de personaje, ${plural(j.animations.length, 'animación', 'animaciones')}` : tipo ? ` (${tipo === 'animacion' ? 'animación' : tipo})` : '';
        return { info: 'JSON' + n, avisos, texto: d.utf16 ? t : null };
    }

    async function revisarOgg(b, paso) {
        const dv = new DataView(b.buffer, b.byteOffset, b.length);
        let o = 0, paginas = 0, danadas = 0, saltos = 0, hz = 0, codec = '', fin = false, grano = 0, salto0 = 0;
        while (o + 27 <= b.length) {
            if (dv.getUint32(o) !== 0x4F676753) {
                // Se perdió la secuencia: se busca la siguiente página
                let k = o + 1;
                while (k + 4 <= b.length && dv.getUint32(k) !== 0x4F676753) { k++; if (!(k & 1048575)) await paso(k); }
                if (k + 4 > b.length) break;
                saltos++; o = k; continue;
            }
            const segs = b[o + 26];
            let cuerpo = 0;
            if (o + 27 + segs > b.length) break;
            for (let i = 0; i < segs; i++) cuerpo += b[o + 27 + i];
            const largo = 27 + segs + cuerpo;
            if (o + largo > b.length) break;
            let c = 0;
            for (let i = 0; i < largo; i++) c = (c << 8) ^ TOGG[((c >>> 24) ^ (i > 21 && i < 26 ? 0 : b[o + i])) & 255];
            if ((c >>> 0) !== dv.getUint32(o + 22, true)) danadas++;
            const p = o + 27 + segs;
            if (!paginas) {
                if (txt(b, p + 1, 6) === 'vorbis') { codec = 'Vorbis'; hz = dv.getUint32(p + 12, true); }
                else if (txt(b, p, 8) === 'OpusHead') { codec = 'Opus'; hz = 48000; salto0 = dv.getUint16(p + 10, true); }
                else if (txt(b, p + 1, 4) === 'FLAC') codec = 'FLAC';
            }
            const alto = dv.getUint32(o + 10, true), bajo = dv.getUint32(o + 6, true);
            if (alto !== 0xFFFFFFFF && alto < 0x100000) grano = alto * 4294967296 + bajo;
            fin = !!(b[o + 5] & 4);
            paginas++;
            o += largo;
            if (!(paginas & 31)) await paso(o);
        }
        if (!paginas) mal('no contiene audio OGG legible.');
        if (!codec) mal('es un OGG, pero no trae audio Vorbis ni Opus.');
        if (o < b.length && !fin) mal('está incompleto: el audio se corta antes de terminar. Vuelve a descargarlo o copiarlo.');
        if (danadas + saltos > paginas * 0.1) mal(`está dañado: ${danadas + saltos} de ${paginas} partes del audio no se pueden leer.`);
        const avisos = [];
        if (danadas + saltos) avisos.push(`${plural(danadas + saltos, 'parte dañada', 'partes dañadas')}: puede oírse un corte.`);
        if (codec !== 'Vorbis') avisos.push(`usa el códec ${codec}. El juego necesita OGG Vorbis: comprímelo aquí y saldrá en ese formato.`);
        const s = hz ? Math.max(0, grano - salto0) / hz : 0;
        return { info: `OGG ${codec}${s ? ' ' + min(s) : ''}`, avisos };
    }

    const KBPS = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
    function cabeceraMp3(b, o) {
        if (o + 4 > b.length || b[o] !== 0xFF || (b[o + 1] & 0xE0) !== 0xE0) return null;
        const v = (b[o + 1] >> 3) & 3, capa = (b[o + 1] >> 1) & 3, ib = b[o + 2] >> 4, ih = (b[o + 2] >> 2) & 3;
        if (v === 1 || capa !== 1 || !ib || ib === 15 || ih === 3) return null;
        const hz = [44100, 48000, 32000][ih] / (v === 3 ? 1 : v === 2 ? 2 : 4), muestras = v === 3 ? 1152 : 576;
        return { hz, muestras, largo: Math.floor(muestras / 8 * KBPS[v === 3 ? 1 : 2][ib] * 1000 / hz) + ((b[o + 2] >> 1) & 1) };
    }
    async function revisarMp3(b, paso) {
        let o = 0;
        if (txt(b, 0, 3) === 'ID3') o = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
        let n = 0, s = 0, perdidos = 0;
        while (o < b.length - 4) {
            const c = cabeceraMp3(b, o);
            if (c && (n || cabeceraMp3(b, o + c.largo))) { n++; s += c.muestras / c.hz; o += c.largo; } else {
                if (txt(b, o, 3) === 'TAG' || txt(b, o, 8) === 'APETAGEX') break;
                perdidos++; o++;
            }
            if (!((n + perdidos) & 4095)) await paso(o);
        }
        if (n < 3) mal('no contiene audio MP3 legible.');
        return { info: `MP3 ${min(s)}`, avisos: perdidos > b.length * 0.1 ? ['tiene partes dañadas: puede oírse un corte.'] : [] };
    }

    function revisarWav(b) {
        const dv = new DataView(b.buffer, b.byteOffset, b.length);
        let o = 12, porSeg = 0, avisos = [];
        while (o + 8 <= b.length) {
            const id = txt(b, o, 4), n = dv.getUint32(o + 4, true);
            if (id === 'fmt ') porSeg = dv.getUint32(o + 16, true);
            if (id === 'data') {
                if (!porSeg) mal('la cabecera WAV está dañada.');
                const hay = b.length - o - 8;
                if (n && n < 0xFFFFFF00 && n > hay + 1) mal('está incompleto: el audio se corta antes de terminar.');
                return { info: `WAV ${min(Math.min(n || hay, hay) / porSeg)}`, avisos };
            }
            o += 8 + n + (n & 1);
        }
        mal('no contiene datos de audio.');
    }

    async function revisarZip(b, conf, paso, malas, dentro) {
        if (typeof JSZip === 'undefined') mal('no se pudo cargar el lector de ZIP. Revisa tu conexión y recarga la página.');
        let zip;
        try { zip = await JSZip.loadAsync(b); } catch (e) {
            mal(/encrypt/i.test(e.message) ? 'tiene contraseña. Sube uno sin contraseña.' : 'el ZIP está incompleto o dañado y no se puede abrir.');
        }
        const quiero = conf.zip || conf.ext;
        const todas = Object.values(zip.files).filter(f => !f.dir && !/(^|\/)(__MACOSX|\.)/.test(f.name));
        const utiles = todas.filter(f => quiero.includes(extDe(f.name)));
        if (!utiles.length) mal(`no trae archivos ${quiero.map(x => '.' + x).join(', ')} adentro.`);
        const peso = (f) => (f._data && f._data.uncompressedSize) || 0;
        const total = utiles.reduce((s, f) => s + peso(f), 0) || 1;
        const info = `ZIP con ${plural(utiles.length, 'archivo', 'archivos')}`;
        if (total > ZIP_MAX) return { info, avisos: [`es muy grande (${mb(total)} descomprimido): no se revisó cada archivo de adentro.`] };
        let hecho = 0;
        const avisos = [];
        for (const f of utiles) {
            const n = peso(f);
            try {
                const d = await f.async('uint8array');
                if (!d.length) mal('está vacío (0 bytes).');
                if (f._data && typeof f._data.crc32 === 'number' && await crc32(d, 0, d.length) !== (f._data.crc32 >>> 0)) mal('se dañó dentro del ZIP.');
                const ext = extDe(f.name);
                if (ext === 'zip' && dentro) { hecho += n; continue; }
                const r = await revisarBytes(d, ext, conf, (k) => paso(Math.floor(b.length * (hecho + Math.min(n, k)) / total)), malas, true);
                r.avisos.forEach(a => avisos.push(`${f.name}: ${a}`));
            } catch (e) {
                malas.set(f.name, e instanceof Mal ? e.message : 'no se pudo descomprimir: está dañado.');
            }
            hecho += n;
            await paso(Math.floor(b.length * hecho / total));
        }
        if (utiles.every(f => malas.has(f.name))) mal(`todos los archivos de adentro están dañados (${utiles[0].name}: ${malas.get(utiles[0].name)})`);
        return { info, avisos };
    }

    async function revisarBytes(b, ext, conf, paso, malas, dentro) {
        const real = tipoReal(b);
        let tipo = ext === 'jpeg' ? 'jpg' : ext;
        const avisos = [];
        if (real !== tipo) {
            const imagenes = ['png', 'jpg', 'webp', 'gif', 'bmp'];
            const parecidos = (imagenes.includes(real) && imagenes.includes(tipo)) || (AUD.includes(real) && AUD.includes(tipo));
            if (parecidos) {
                avisos.push(`dice .${ext}, pero por dentro es ${real.toUpperCase()}. Se puede usar igual.`);
                tipo = real;
            } else if (real === 'html') mal('no es el archivo: es una página web guardada con ese nombre (la descarga falló).');
            else if (real && !(tipo === 'mp3' && real === null)) mal(`dice .${ext}, pero por dentro es un archivo ${real.toUpperCase()}.`);
            else if (tipo !== 'mp3' && tipo !== 'xml' && tipo !== 'json') mal(`el contenido no es ${tipo.toUpperCase()}: está dañado o tiene otra extensión.`);
        }
        const r = tipo === 'png' ? await revisarPng(b, paso)
            : tipo === 'astc' ? revisarAstc(b)
                : tipo === 'xml' ? await revisarXml(b, paso)
                    : tipo === 'json' ? revisarJson(b, dentro ? null : conf.json)
                        : tipo === 'ogg' ? await revisarOgg(b, paso)
                            : tipo === 'mp3' ? await revisarMp3(b, paso)
                                : tipo === 'wav' ? revisarWav(b)
                                    : tipo === 'zip' ? await revisarZip(b, conf, paso, malas, dentro)
                                        : await revisarImagen(b, tipo);
        return { info: r.info, texto: r.texto || null, avisos: avisos.concat(r.avisos || []) };
    }

    // ------------------------------------------------------------------
    // Lectura con avance real en bytes
    // ------------------------------------------------------------------
    async function leer(f, avisar) {
        const out = new Uint8Array(f.size);
        let o = 0;
        try {
            if (f.stream) {
                const r = f.stream().getReader();
                for (;;) {
                    const { done, value } = await r.read();
                    if (done) break;
                    out.set(value, o);
                    o += value.length;
                    await avisar(o);
                }
            } else {
                const PARTE = 1048576;
                for (; o < f.size; o = Math.min(f.size, o + PARTE)) {
                    out.set(new Uint8Array(await new Response(f.slice(o, o + PARTE)).arrayBuffer()), o);
                    await avisar(o);
                }
            }
        } catch (e) {
            mal('el teléfono o el navegador no dejó leerlo completo. Si está en la nube, descárgalo primero al dispositivo.');
        }
        if (o < f.size) mal(`solo se pudieron leer ${mb(o)} de ${mb(f.size)}.`);
        return out;
    }

    // ------------------------------------------------------------------
    // Revisión de un grupo de archivos
    // ------------------------------------------------------------------
    async function revisar(files, conf) {
        const buenos = [], malos = [], avisos = [];
        const total = files.reduce((s, f) => s + f.size, 0) * 2 || 1;   // cada byte se lee y luego se comprueba
        const items = files.map(f => ({ nombre: f.name, estado: 'espera' }));
        let base = 0;
        const C = window.Carga;
        C.mostrar(files.length > 1 ? `REVISANDO ${files.length} ARCHIVOS` : 'REVISANDO EL ARCHIVO', '');
        for (let i = 0; i < files.length; i++) {
            let f = files[i];
            items[i].estado = 'leyendo';
            C.lista(items);
            const ver = async (n, que) => {
                const h = base + n;
                C.avance(h, total, { dato: `${mb(h / 2)} / ${mb(total / 2)}`, detalle: `${que} ${f.name}` });
                await C.respirar();
            };
            try {
                if (!f.size) mal('está vacío (0 bytes).');
                let ext = extDe(f.name);
                const aceptado = conf.ext.includes(ext);
                if (!aceptado) {
                    // Sin extensión o con otra: si por dentro es lo que se necesita, se acepta
                    const real = tipoReal(new Uint8Array(await f.slice(0, 65536).arrayBuffer()));
                    if (!real || !conf.ext.includes(real) || IMG.includes(ext)) mal(`aquí va un archivo ${conf.ext.map(x => '.' + x).join(', ')}${real && real !== ext ? ` (este es ${real.toUpperCase()})` : ''}.`);
                    avisos.push({ nombre: f.name, texto: `no terminaba en .${real}, pero sí es ${real.toUpperCase()}: se importó como .${real}.` });
                    f = new File([f], f.name.replace(/\.(txt|bin|dat)$/i, '') + (extDe(f.name.replace(/\.(txt|bin|dat)$/i, '')) === real ? '' : '.' + real), { type: f.type });
                    ext = real;
                }
                const b = await leer(f, (n) => ver(n, 'Leyendo'));
                const malas = new Map();
                const r = await revisarBytes(b, ext, conf, (n) => ver(f.size + n, 'Comprobando'), malas, false);
                if (r.texto) {
                    // Guardado en UTF-16: las herramientas y el juego leen UTF-8
                    f = new File([r.texto], f.name, { type: f.type });
                    avisos.push({ nombre: f.name, texto: 'estaba en UTF-16 y se convirtió a UTF-8 para poder usarlo.' });
                }
                r.avisos.forEach(texto => avisos.push({ nombre: f.name, texto }));
                malas.forEach((m, n) => avisos.push({ nombre: `${f.name} → ${n}`, texto: `${m} Se dejó fuera.` }));
                revisados.set(f, { info: r.info, malas });
                buenos.push(f);
                items[i].estado = r.avisos.length || malas.size ? 'aviso' : 'ok';
                if (window.UI) window.UI.log('ok', `Revisado: ${f.name} · ${r.info} · ${mb(f.size)}`);
            } catch (e) {
                if (!(e instanceof Mal)) console.error(e);
                malos.push({ nombre: f.name, texto: e instanceof Mal ? e.message : 'no se pudo revisar: ' + (e && e.message || e) });
                items[i].estado = 'mal';
            }
            base += files[i].size * 2;
            C.avance(base, total, { dato: `${mb(base / 2)} / ${mb(total / 2)}` });
            await C.respirar();
        }
        C.lista(items);
        return { buenos, malos, avisos };
    }

    function informar({ buenos, malos, avisos }) {
        if (!window.UI) return;
        const linea = (x) => `• ${x.nombre}: ${x.texto}`;
        const tope = (l) => l.slice(0, 8).map(linea).join('\n') + (l.length > 8 ? `\n• ...y ${l.length - 8} más (están en el Registro).` : '');
        [...malos.map(x => ['err', x]), ...avisos.map(x => ['warn', x])].slice(8).forEach(([t, x]) => window.UI.log(t, `${x.nombre}: ${x.texto}`));
        if (malos.length || avisos.some(a => a.nombre.includes(' → '))) {
            const n = malos.length;
            window.UI.message({
                type: buenos.length ? 'warn' : 'err', tag: 'REVISIÓN DE ARCHIVOS',
                title: !n ? 'Hay archivos dañados dentro del ZIP'
                    : buenos.length ? `${plural(n, 'archivo no se importó', 'archivos no se importaron')}`
                        : n === 1 ? 'Este archivo no se importó' : 'Ningún archivo se importó',
                body: [n ? tope(malos) : '', avisos.length ? tope(avisos) : '', buenos.length ? `${plural(buenos.length, 'archivo sí se importó', 'archivos sí se importaron')}.` : ''].filter(Boolean).join('\n\n')
            });
        } else if (avisos.length) {
            avisos.slice(0, 3).forEach(a => window.UI.toast(`${a.nombre}: ${a.texto}`, 'warn', 7000));
        }
        if (buenos.length && !malos.length && !avisos.some(a => a.nombre.includes(' → '))) {
            const f = buenos[0];
            window.UI.toast(buenos.length === 1 ? `Archivo revisado: ${f.name} · ${revisados.get(f).info} · ${mb(f.size)}` : `${buenos.length} archivos revisados y completos · ${mb(buenos.reduce((s, x) => s + x.size, 0))}`, 'ok');
        }
    }

    // ------------------------------------------------------------------
    // Conexión con los botones de subida
    // ------------------------------------------------------------------
    function confDe(inp) {
        if (ENTRADAS[inp.id]) return ENTRADAS[inp.id];
        const ext = (inp.accept || '').split(',').map(s => s.trim()).filter(s => s[0] === '.').map(s => s.slice(1).toLowerCase());
        return ext.length ? { ext } : null;
    }
    const restaurando = () => !!(window.HistorySession && window.HistorySession.isRestoring && window.HistorySession.isRestoring());

    async function procesar(inp, files, conf) {
        let r;
        try { r = await revisar(files, conf); } catch (e) {
            console.error(e);
            r = { buenos: files, malos: [], avisos: [] };   // un fallo de la revisión nunca bloquea la herramienta
            files.forEach(f => revisados.set(f, { info: 'sin revisar', malas: new Map() }));
        }
        informar(r);
        window.Carga.ocultar();
        if (!r.buenos.length) {
            inp.value = '';
            if (inp._alFallar) inp._alFallar('sintaxis_corrupto', r.malos[0].texto);
            if (window.setImportButtonState) window.setImportButtonState(inp, 'error');
            return;
        }
        if (r.buenos.length !== files.length || r.buenos.some((f, i) => f !== files[i])) {
            const dt = new DataTransfer();
            r.buenos.forEach(f => dt.items.add(f));
            const info = r.buenos.map(f => revisados.get(f));
            inp.files = dt.files;
            [...inp.files].forEach((f, i) => revisados.set(f, info[i]));
        }
        const ev = new Event('change', { bubbles: true });
        ev.archivosRevisados = true;
        inp.dispatchEvent(ev);
    }

    let cola = Promise.resolve();
    window.addEventListener('change', (e) => {
        const inp = e.target;
        if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file' || e.archivosRevisados || restaurando()) return;
        const files = [...(inp.files || [])], conf = confDe(inp);
        if (!files.length || !conf) return;
        e.stopImmediatePropagation();
        window.Carga.mostrar('REVISANDO ARCHIVOS', '');
        cola = cola.then(() => procesar(inp, files, conf)).catch(err => { console.error(err); window.Carga.ocultar(); });
    }, true);

    // Archivos soltados con arrastrar y soltar: pasan por la misma revisión
    function soltarEn(id, files) {
        const inp = document.getElementById(id);
        if (!inp || !files.length) return false;
        const dt = new DataTransfer();
        (inp.multiple ? files : files.slice(0, 1)).forEach(f => dt.items.add(f));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }

    // ¿El XML corresponde a esta imagen? Avisa si hay frames fuera de sus bordes.
    function cotejarAtlas(xml, w, h) {
        try {
            const doc = typeof xml === 'string' ? new DOMParser().parseFromString(xml, 'text/xml') : xml;
            const subs = [...doc.getElementsByTagName('SubTexture')], n = (s, a) => parseInt(s.getAttribute(a), 10) || 0;
            const fuera = subs.filter(s => n(s, 'x') + n(s, 'width') > w + 1 || n(s, 'y') + n(s, 'height') > h + 1);
            if (fuera.length && window.UI) {
                window.UI.message({
                    type: 'warn', tag: 'REVISIÓN DE ARCHIVOS', title: 'La imagen y el XML no coinciden',
                    body: `${fuera.length} de ${subs.length} frames quedan fuera de la imagen de ${w}×${h} px (el primero: ${fuera[0].getAttribute('name')}).\nRevisa que los dos archivos sean del mismo personaje y del mismo tamaño.`
                });
            }
            return fuera.length;
        } catch (e) { return 0; }
    }

    // Comprobación del archivo que se va a descargar
    async function comprobarSalida(blob, nombre, avisar) {
        const ext = extDe(nombre), total = blob.size * 2;
        try {
            const b = await leer(blob, async (n) => { avisar(n / 2, blob.size); await window.Carga.respirar(); });
            const paso = async (n) => { avisar((blob.size + Math.min(n, blob.size)) / 2, total / 2); await window.Carga.respirar(); };
            if (ext === 'zip') await JSZip.loadAsync(b);
            else if (['png', 'gif', 'astc', 'ogg', 'xml', 'json'].includes(ext)) await revisarBytes(b, ext, { ext: [ext] }, paso, new Map(), true);
            avisar(blob.size, blob.size);
            return { error: null };
        } catch (e) { return { error: e instanceof Mal ? e.message : 'no se pudo comprobar el archivo.' }; }
    }

    window.Importador = {
        soltarEn, cotejarAtlas, comprobarSalida,
        libre: () => cola,
        info: (f) => { const r = revisados.get(f); return r ? r.info : null; },
        // Los lectores de .zip preguntan por cada archivo de adentro para saltarse los dañados
        sano: (zip, ruta) => { const r = revisados.get(zip); return !(r && r.malas.has(ruta)); }
    };
})();
