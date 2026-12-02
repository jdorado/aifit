const BUILD_ID = '__AIFIT_BUILD_ID__';
const SHELL_CACHE = `aifit-shell-${BUILD_ID}`;
const ASSET_CACHE = `aifit-assets-${BUILD_ID}`;
const FONT_CACHE = 'aifit-fonts-v1';
const KEEP = [SHELL_CACHE, ASSET_CACHE, FONT_CACHE];
const SHELL = [
    '/',
    '/manifest.json',
    '/aifit-blue-192.png',
    '/aifit-blue-512.png',
    '/aifit-blue-apple-touch.png',
    '/aifit-blue-favicon-32.png',
    '/aifit-blue-favicon-16.png',
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE).then((cache) => Promise.all(
            SHELL.map((url) => cache.add(url).catch(() => undefined))
        ))
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((key) => !KEEP.includes(key)).map((key) => caches.delete(key))
        ))
    );
});

const cacheFirst = async (request, cacheName) => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
    return response;
};

// Answer from cache at once and refresh the cache in the background.
const staleWhileRevalidate = async (request, cacheKey) => {
    const cache = await caches.open(SHELL_CACHE);
    const cached = await cache.match(cacheKey, { ignoreSearch: true });
    const refresh = fetch(request).then((response) => {
        if (response.ok) cache.put(cacheKey, response.clone());
        return response;
    });
    if (cached) {
        refresh.catch(() => undefined);
        return cached;
    }
    return refresh;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (FONT_HOSTS.includes(url.hostname)) {
        event.respondWith(cacheFirst(request, FONT_CACHE));
        return;
    }
    // The API lives on another origin and is never cached.
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith(staleWhileRevalidate(request, '/'));
        return;
    }
    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(cacheFirst(request, ASSET_CACHE));
        return;
    }
    if (SHELL.includes(url.pathname)) {
        event.respondWith(staleWhileRevalidate(request, url.pathname));
    }
});
