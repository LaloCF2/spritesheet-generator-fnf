// Service Worker · Spritesheet Generator FNF'
// - Páginas (HTML): primero la red (siempre la versión más nueva) y, sin conexión, la copia guardada.
// - Scripts, estilos, iconos y librerías: se sirven de la copia guardada y se actualizan en segundo plano.
// Así la web funciona sin internet después de la primera visita y nunca se queda "pegada" en una versión vieja.
const CACHE_NAME = 'spritegen-1.6.0-r3';
const CORE = [
    './',
    './index.html',
    './manifest.json',
    './logo-192.png',
    './logo-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.all(CORE.map(url => cache.add(url).catch(() => null))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME && k.startsWith('spritegen')).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function cacheable(response) {
    return response && (response.ok || response.type === 'opaque');
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (!/^https?:$/.test(url.protocol)) return;

    // Páginas: red primero
    if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
        event.respondWith(
            fetch(req)
                .then(res => {
                    if (cacheable(res)) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
                    return res;
                })
                .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
        );
        return;
    }

    // Recursos: copia guardada al instante + actualización en segundo plano
    event.respondWith(
        caches.open(CACHE_NAME).then(cache =>
            cache.match(req).then(cached => {
                const network = fetch(req)
                    .then(res => { if (cacheable(res)) cache.put(req, res.clone()); return res; })
                    .catch(() => cached);
                return cached || network;
            })
        )
    );
});
