/**
 * Spritesheet Generator FNF' · Detector de BPM (bpm.js)
 *
 * Detecta el tempo de una canción en el navegador, sin servidores:
 *  1. Mezcla a mono y remuestrea a 11025 Hz (OfflineAudioContext).
 *  2. Envolvente de ataques por flujo espectral logarítmico (FFT de 512, salto de 128 ≈ 11.6 ms).
 *  3. Autocorrelación de la envolvente con preferencia suave por los tempos de FNF (≈ 130 BPM).
 *  4. Afinado fino: prueba BPM en pasos de 0.01 contra TODA la canción (peine de pulsos con fase),
 *     así un error de 0.05 BPM se nota tras cientos de beats. Se redondea a entero / .5 si encaja igual.
 *  Devuelve el BPM, la confianza, el primer beat y las alternativas (mitad / doble).
 *
 * Uso: const r = await BPMDetector.detect(audioBuffer)  ó  await BPMDetector.detectFromBlob(file)
 */
(function () {
    'use strict';

    const SR = 11025;          // frecuencia de análisis
    const FRAME = 512;         // tamaño de la FFT
    const HOP = 128;           // salto entre ventanas
    const MAX_SECONDS = 300;   // con 5 minutos sobra para encontrar el tempo
    const MIN_BPM = 55, MAX_BPM = 270;

    // ------------------------------------------------------------------
    // Núcleo del análisis (se ejecuta dentro de un Worker; sin acceso al DOM)
    // ------------------------------------------------------------------
    function analyze(samples, sr, frame, hop, minBpm, maxBpm) {
        const envRate = sr / hop;

        // --- FFT radix-2 ---
        const N = frame, half = N >> 1;
        const levels = Math.log2(N) | 0;
        const rev = new Uint32Array(N);
        for (let i = 0; i < N; i++) {
            let x = i, r = 0;
            for (let b = 0; b < levels; b++) { r = (r << 1) | (x & 1); x >>= 1; }
            rev[i] = r;
        }
        const cosT = new Float64Array(half), sinT = new Float64Array(half);
        for (let i = 0; i < half; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = Math.sin(2 * Math.PI * i / N); }
        const win = new Float64Array(N);
        for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
        const re = new Float64Array(N), im = new Float64Array(N);

        function fft() {
            for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
            for (let size = 2; size <= N; size <<= 1) {
                const hs = size >> 1, step = N / size;
                for (let i = 0; i < N; i += size) {
                    for (let j = 0, k = 0; j < hs; j++, k += step) {
                        const a = i + j, b = a + hs;
                        const tr = re[b] * cosT[k] + im[b] * sinT[k];
                        const ti = -re[b] * sinT[k] + im[b] * cosT[k];
                        re[b] = re[a] - tr; im[b] = im[a] - ti;
                        re[a] += tr; im[a] += ti;
                    }
                }
            }
        }

        // --- Envolvente de ataques (flujo espectral logarítmico) ---
        const nFrames = Math.max(0, Math.floor((samples.length - N) / hop) + 1);
        if (nFrames < envRate * 6) return { error: 'El audio es demasiado corto para calcular el BPM (mínimo ~6 segundos).' };
        const bins = half;
        const prev = new Float64Array(bins);
        const env = new Float64Array(nFrames);      // todas las frecuencias
        const envLow = new Float64Array(nFrames);   // graves (< ~200 Hz: bombo y bajo)
        const lowBins = Math.max(2, Math.round(200 / (sr / N)));
        let loud = 0;
        for (let f = 0; f < nFrames; f++) {
            const off = f * hop;
            for (let i = 0; i < N; i++) { re[i] = samples[off + i] * win[i]; im[i] = 0; }
            fft();
            let flux = 0, fluxLow = 0;
            for (let k = 1; k < bins; k++) {
                const mag = Math.log(1 + 100 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
                const d = mag - prev[k];
                if (d > 0) { flux += d; if (k <= lowBins) fluxLow += d; }
                prev[k] = mag;
            }
            env[f] = flux;
            envLow[f] = fluxLow;
            loud += flux;
        }
        if (loud <= 1e-6) return { error: 'El audio está en silencio: no hay ritmo que medir.' };

        // Quitar la tendencia lenta (media móvil de ~0.4 s), dejar solo los ataques y normalizar
        function onsets(src) {
            const w = Math.max(1, Math.round(envRate * 0.2));
            const pre = new Float64Array(nFrames + 1);
            for (let i = 0; i < nFrames; i++) pre[i + 1] = pre[i] + src[i];
            const o = new Float64Array(nFrames);
            let mean = 0;
            for (let i = 0; i < nFrames; i++) {
                const a = Math.max(0, i - w), b = Math.min(nFrames, i + w + 1);
                const v = src[i] - (pre[b] - pre[a]) / (b - a);
                o[i] = v > 0 ? v : 0;
                mean += o[i];
            }
            mean /= nFrames;
            let sd = 0;
            for (let i = 0; i < nFrames; i++) sd += (o[i] - mean) * (o[i] - mean);
            sd = Math.sqrt(sd / nFrames) || 1;
            for (let i = 0; i < nFrames; i++) o[i] = (o[i] - mean) / sd;
            return o;
        }
        const on = onsets(env);
        const onLow = onsets(envLow);

        // --- Autocorrelación en el rango de tempos ---
        const minLag = Math.floor(envRate * 60 / maxBpm), maxLag = Math.ceil(envRate * 60 / minBpm);
        const ac = new Float64Array(maxLag * 4 + 2);
        const acLimit = Math.min(ac.length - 1, nFrames - 1);
        for (let lag = 1; lag <= acLimit; lag++) {
            let s = 0;
            for (let i = lag; i < nFrames; i++) s += on[i] * on[i - lag];
            ac[lag] = s / (nFrames - lag);
        }
        const acAt = (x) => {   // interpolación lineal
            if (x < 1 || x >= acLimit) return 0;
            const i = Math.floor(x), t = x - i;
            return ac[i] * (1 - t) + ac[i + 1] * t;
        };

        // Puntaje por tempo: la autocorrelación del beat + la de sus divisiones (corcheas) y compases,
        // con una preferencia suave (log-normal) centrada en ~130 BPM, el rango típico de FNF.
        const prior = (bpm) => Math.exp(-0.5 * Math.pow(Math.log2(bpm / 130) / 1.1, 2));
        const scoreLag = (lag) => acAt(lag) + 0.5 * acAt(lag * 2) + 0.25 * acAt(lag * 4) + 0.35 * acAt(lag / 2);
        const cand = [];
        for (let lag = minLag; lag <= maxLag; lag++) {
            const s = scoreLag(lag);
            const sL = scoreLag(lag - 1), sR = scoreLag(lag + 1);
            if (s >= sL && s >= sR && s > 0) {
                // interpolación parabólica del pico
                const den = sL - 2 * s + sR;
                const dl = den !== 0 ? 0.5 * (sL - sR) / den : 0;
                const exact = lag + Math.max(-0.5, Math.min(0.5, dl));
                const bpm = 60 * envRate / exact;
                if (bpm >= minBpm && bpm <= maxBpm) cand.push({ bpm, raw: s, score: s * prior(bpm) });
            }
        }
        if (!cand.length) return { error: 'No se encontró un ritmo claro en el audio.' };
        cand.sort((a, b) => b.score - a.score);

        // --- Afinado fino contra toda la canción (peine de pulsos con la mejor fase) ---
        const onAt = (x) => {
            const i = Math.floor(x), t = x - i;
            if (i < 0 || i + 1 >= nFrames) return 0;
            return on[i] * (1 - t) + on[i + 1] * t;
        };
        // Peine de pulsos: fuerza media de los ataques justo en cada beat (con la mejor fase).
        // Con suavizado de ±1 ventana para tolerar pequeñas imprecisiones del ataque.
        const smooth = (o) => {
            const s = new Float64Array(nFrames);
            for (let i = 0; i < nFrames; i++) s[i] = Math.max(o[i], 0.6 * (o[i - 1] || 0), 0.6 * (o[i + 1] || 0));
            return s;
        };
        const sm = smooth(on), smLow = smooth(onLow);
        const interp = (arr, x) => {
            const i = Math.floor(x), t = x - i;
            if (i < 0 || i + 1 >= nFrames) return 0;
            return arr[i] * (1 - t) + arr[i + 1] * t;
        };
        const smAt = (x) => interp(sm, x);
        function combScore(bpm, wantPhase) {
            const period = 60 * envRate / bpm;
            const nPh = Math.max(16, Math.ceil(period * 3));
            let best = -Infinity, bestPh = 0;
            for (let p = 0; p < nPh; p++) {
                const ph = p * period / nPh;
                let s = 0, n = 0;
                for (let x = ph; x < nFrames - 1; x += period) { s += smAt(x); n++; }
                s /= Math.max(1, n);
                if (s > best) { best = s; bestPh = ph; }
            }
            return wantPhase ? { s: best, ph: bestPh } : best;
        }
        // Fuerza en los beats contra la fuerza a mitad de cada beat (los contratiempos)
        function pulseStats(bpm) {
            const period = 60 * envRate / bpm;
            const ph = combScore(bpm, true).ph;
            let sOn = 0, sOff = 0, lOn = 0, lOff = 0, n = 0;
            for (let x = ph; x + period / 2 < nFrames - 1; x += period) {
                sOn += smAt(x); sOff += smAt(x + period / 2);
                lOn += interp(smLow, x); lOff += interp(smLow, x + period / 2);
                n++;
            }
            n = Math.max(1, n);
            return { on: sOn / n, off: sOff / n, lowOn: lOn / n, lowOff: lOff / n, ph };
        }
        function refine(bpm0) {
            let best = bpm0, bestS = -Infinity;
            // de grueso a fino: ±3 BPM en pasos de 0.1, luego ±0.12 en pasos de 0.01
            for (let b = bpm0 - 3; b <= bpm0 + 3; b += 0.1) { const s = combScore(b); if (s > bestS) { bestS = s; best = b; } }
            const c = best;
            for (let b = c - 0.12; b <= c + 0.12; b += 0.01) { const s = combScore(b); if (s > bestS) { bestS = s; best = b; } }
            // Las canciones de FNF casi siempre usan BPM enteros (a veces .5): si encaja igual de bien, se redondea
            const ent = Math.round(best), med = Math.round(best * 2) / 2;
            const sEnt = combScore(ent), sMed = combScore(med);
            if (Math.abs(ent - best) <= 0.35 && sEnt >= bestS * 0.95) return { bpm: ent, s: sEnt };
            if (Math.abs(med - best) <= 0.3 && sMed >= bestS * 0.95) return { bpm: med, s: sMed };
            return { bpm: Math.round(best * 100) / 100, s: bestS };
        }

        // Se afinan los 3 mejores candidatos y gana el que mejor encaja con toda la canción
        const top = [];
        for (const c of cand) {
            if (top.length >= 3) break;
            if (top.some(t => Math.abs(t.bpm - c.bpm) / c.bpm < 0.03)) continue;
            top.push(c);
        }
        let winner = null;
        for (const c of top) {
            const r = refine(c.bpm);
            const total = r.s * prior(r.bpm);
            if (!winner || total > winner.total) winner = { bpm: r.bpm, total, s: r.s };
        }
        let bpm = winner.bpm;

        // --- Octava: ¿el tempo real es el doble o la mitad? ---
        // Si a mitad de cada beat hay golpes casi tan fuertes como en el beat (bombo en cada tiempo,
        // caja en 2 y 4...), el pulso real va al doble. Si los beats impares casi no suenan, va a la mitad.
        const OCT_MAX = 250, OCT_MIN = 70;
        for (let guard = 0; guard < 2; guard++) {
            const st = pulseStats(bpm);
            const lowRatio = st.lowOn > 0.2 ? st.lowOff / st.lowOn : 0;
            const fullRatio = st.on > 0 ? st.off / st.on : 0;
            if (bpm * 2 <= OCT_MAX && (lowRatio > 0.55 || fullRatio > 0.85)) { bpm = refine(bpm * 2).bpm; continue; }
            if (bpm / 2 >= OCT_MIN) {
                const lo = pulseStats(bpm / 2);
                if (lo.on > 0 && lo.off / lo.on < 0.35 && bpm > 190) { bpm = refine(bpm / 2).bpm; continue; }
            }
            break;
        }
        // El ataque se registra al final de la ventana de la FFT: se compensa media ventana
        const ph = combScore(bpm, true).ph + (frame / 2) / hop;

        // Confianza: qué tan destacado es el pico frente al resto de tempos
        const scores = cand.map(c => c.score);
        const second = cand.find(c => Math.abs(c.bpm - bpm) / bpm > 0.03 && Math.abs(c.bpm * 2 - bpm) / bpm > 0.03 && Math.abs(c.bpm / 2 - bpm) / bpm > 0.03);
        const top1 = scores[0] || 1;
        let conf = second ? 1 - (second.score / top1) : 1;
        conf = Math.max(0, Math.min(1, 0.35 + conf * 0.9));

        const alts = [];
        if (bpm / 2 >= 50) alts.push(Math.round(bpm / 2 * 100) / 100);
        if (bpm * 2 <= 400) alts.push(Math.round(bpm * 2 * 100) / 100);
        if (bpm * 1.5 <= 300 && cand.some(c => Math.abs(c.bpm - bpm * 1.5) / bpm < 0.04)) alts.push(Math.round(bpm * 1.5 * 100) / 100);
        if (cand.some(c => Math.abs(c.bpm - bpm * 2 / 3) / bpm < 0.04)) alts.push(Math.round(bpm * 2 / 3 * 100) / 100);

        return {
            bpm,
            confidence: Math.round(conf * 100) / 100,
            firstBeat: Math.round((ph / envRate) * 1000) / 1000,
            alternatives: alts,
            analyzedSeconds: Math.round(samples.length / sr)
        };
    }

    // ------------------------------------------------------------------
    // Worker (se crea una sola vez, desde el propio código de analyze)
    // ------------------------------------------------------------------
    let worker = null, nextId = 1;
    const pending = new Map();
    function getWorker() {
        if (worker !== null) return worker;
        try {
            const src = `const analyze = ${analyze.toString()};
                self.onmessage = (e) => {
                    const d = e.data;
                    let r;
                    try { r = analyze(d.samples, d.sr, d.frame, d.hop, d.minBpm, d.maxBpm); }
                    catch (err) { r = { error: String(err && err.message || err) }; }
                    self.postMessage({ id: d.id, r });
                };`;
            worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
            worker.onmessage = (e) => {
                const p = pending.get(e.data.id);
                if (p) { pending.delete(e.data.id); p(e.data.r); }
            };
            worker.onerror = () => { worker = false; };
        } catch (e) {
            worker = false;   // sin Workers (p. ej. algunas vistas file://): se analiza en el hilo principal
        }
        return worker;
    }

    async function toMono(buffer) {
        const secs = Math.min(buffer.duration, MAX_SECONDS);
        const len = Math.max(1, Math.floor(secs * SR));
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (Offline) {
            try {
                const oc = new Offline(1, len, SR);
                const src = oc.createBufferSource();
                src.buffer = buffer;
                src.connect(oc.destination);
                src.start(0);
                const out = await oc.startRendering();
                return out.getChannelData(0).slice(0);
            } catch (e) { /* se usa el método manual */ }
        }
        // Remuestreo manual (promedio de canales + interpolación lineal)
        const out = new Float32Array(len);
        const ratio = buffer.sampleRate / SR;
        const chs = [];
        for (let c = 0; c < buffer.numberOfChannels; c++) chs.push(buffer.getChannelData(c));
        for (let i = 0; i < len; i++) {
            const x = i * ratio, j = Math.floor(x), t = x - j;
            let v = 0;
            for (const ch of chs) v += (ch[j] || 0) * (1 - t) + (ch[j + 1] || 0) * t;
            out[i] = v / chs.length;
        }
        return out;
    }

    async function detect(buffer) {
        if (!buffer || !buffer.length) return { error: 'Audio vacío.' };
        const samples = await toMono(buffer);
        const w = getWorker();
        if (w) {
            const id = nextId++;
            const res = await new Promise((resolve) => {
                pending.set(id, resolve);
                try {
                    w.postMessage({ id, samples, sr: SR, frame: FRAME, hop: HOP, minBpm: MIN_BPM, maxBpm: MAX_BPM }, [samples.buffer]);
                } catch (e) { pending.delete(id); resolve(null); }
            });
            if (res) return res;
        }
        return analyze(samples, SR, FRAME, HOP, MIN_BPM, MAX_BPM);
    }

    async function detectFromBlob(blob) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        try {
            const ab = await blob.arrayBuffer();
            const buf = await new Promise((res, rej) => ctx.decodeAudioData(ab, res, () => rej(new Error('No se pudo decodificar el audio.'))));
            return await detect(buf);
        } finally {
            if (ctx.close) ctx.close().catch(() => { });
        }
    }

    function format(bpm) {
        if (bpm == null || !isFinite(bpm)) return '---';
        return (Math.abs(bpm - Math.round(bpm)) < 0.005 ? String(Math.round(bpm)) : String(Math.round(bpm * 100) / 100));
    }

    window.BPMDetector = { detect, detectFromBlob, format, _analyze: analyze };
})();
