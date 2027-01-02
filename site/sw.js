// Service worker (step 10): network first, the last copy when offline. Step 29 adds real offline reading.
const CACHE = 'sidereal-shell-v6';
const SHELL = ['./', 'index.html', 'app/main.js', 'app/lib/schedule.mjs', 'app/app.css', 'app/schedule.json', 'app/palettes.json', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('sidereal-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Only the app's own files and today's feed are kept, so the cache stays a fixed, small size (old journal pages are not stored).
const KEEP = new Set([...SHELL, 'data/feed/latest.json'].map(p => new URL(p, self.registration.scope).href));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); url.search = ''; url.hash = '';   // a navigation's URL keeps its #/play part: without this, /#/ missed the saved page offline
  if (e.request.method !== 'GET' || !KEEP.has(url.href)) return;   // everything else goes straight to the network
  // A Wi-Fi login page answers 200 with HTML: only a reply of the expected type may replace the saved copy.
  const p = url.pathname, want = /\.(json|webmanifest)$/.test(p) ? /json/ : p.endsWith('.png') ? /image\/png/ : /\.m?js$/.test(p) ? /javascript/ : p.endsWith('.css') ? /text\/css/ : /text\/html/;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok && !res.redirected && want.test(res.headers.get('content-type') ?? '')) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url.href, copy))); }
    return res;
  }).catch(() => caches.match(url.href).then(r => r ?? Response.error())));
});
