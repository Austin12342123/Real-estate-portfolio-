/* Offline-first service worker: caches the whole app shell; no network needed after first load. */
const CACHE = 'portfolio-v4-2026-11-16-design-v27-' + /*STAMP*/'63c106c0'/*ENDSTAMP*/; /* the stamp ties this cache to one build of app.js + engine.js + info.js + style.css (stamp.py rewrites it) */
const FILES = ['./', './index.html', './fonts.css', './themes.css', './style.css', './engine.js', './info.js', './app.js', './manifest.webmanifest', './fonts/manrope-latin-400-normal.woff2', './fonts/manrope-latin-500-normal.woff2', './fonts/manrope-latin-600-normal.woff2', './fonts/manrope-latin-700-normal.woff2', './fonts/manrope-latin-800-normal.woff2', './fonts/lora-latin-wght-normal.woff2', './fonts/nunito-latin-wght-normal.woff2', './fonts/m-plus-rounded-1c-latin-500-normal.woff2', './fonts/m-plus-rounded-1c-latin-700-normal.woff2', './fonts/recursive-latin-casl-normal.woff2', './fonts/fraunces-latin-soft-normal.woff2', './fonts/baloo-2-latin-wght-normal.woff2', './fonts/young-serif-latin-400-normal.woff2', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
/* Network first, cache as the offline fallback: online you always get the newest files; offline you get the last ones saved. */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url); if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}); } return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
});
