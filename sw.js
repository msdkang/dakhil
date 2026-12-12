/* Service worker: makes the app work offline and installable.
 * It only caches the app's own files. It never sees statement data, which
 * is read from local files in the page and stored in IndexedDB / a local file.
 * Bump CACHE when releasing so users get the new files. */
const CACHE = 'dakhil-v1.2.0';
const ASSETS = [
    './',
    './index.html',
    './styles.css',
    './manifest.webmanifest',
    './js/theme.js',
    './js/rules.js',
    './js/formats.js',
    './js/storage.js',
    './js/app.js',
    './js/settings.js',
    './vendor/chart.umd.min.js',
    './vendor/xlsx.full.min.js',
    './img/logo light.png',
    './img/favicon-32.png',
    './img/apple-touch-icon.png',
    './img/icon-192.png',
    './img/icon-512.png',
    './img/icon-maskable-512.png',
];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

// Network first (so updates show up), cache as the offline fallback.
// 'no-cache' makes the browser check the server instead of reusing a stale
// HTTP-cached copy, so Refresh always gets the newest files when online.
self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
    const network = request.mode === 'navigate'
        ? fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' })
        : fetch(request, { cache: 'no-cache' });
    event.respondWith(
        network
            .then(response => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE).then(cache => cache.put(request, copy));
                }
                return response;
            })
            .catch(() => caches.match(request, { ignoreSearch: true })
                .then(hit => hit || (request.mode === 'navigate' ? caches.match('./index.html') : undefined))),
    );
});
