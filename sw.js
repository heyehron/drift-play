// Slipline Drift service worker: keeps the game playable offline once installed.
// Same-origin files (the game, with three.js built in) are served from the cache and refreshed in the background; fonts are cached on first use.
const CACHE = 'slipline-v4'; // v4: three.js r187
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const url = new URL(r.url), cdn = /fonts\.(googleapis|gstatic)\.com/.test(url.host);
  if (url.origin !== location.origin && !cdn) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net; // cached copy first (instant, offline); the network copy updates the cache for next launch
  }));
});
