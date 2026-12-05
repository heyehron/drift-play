// Slipline service worker: keeps the game playable offline once installed.
// The page itself (the game, with three.js built in) comes from the network first, so an update shows on the next load (netplay lane,
// 2026-11-30: a friend on an older cached copy cannot join a newer host); the cached copy answers when there is no network within 3 s.
// Icons, the manifest and fonts are served from the cache and refreshed in the background; fonts are cached on first use.
const CACHE = 'slipline-v6'; // v4: three.js r187; v5: the page network-first; v6: page revalidated (no HTTP-cache hit), late update reloads the page
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const url = new URL(r.url), cdn = /fonts\.(googleapis|gstatic)\.com/.test(url.host);
  if (url.origin !== location.origin && !cdn) return;
  const page = r.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  if (page && !cdn) return e.respondWith(caches.open(CACHE).then(async c => {
    // cache: 'no-cache' revalidates with the server, so GitHub Pages' max-age=600 cannot hand back a copy up to 10 minutes old
    const old = await c.match(r), tag = x => x && (x.headers.get('etag') || x.headers.get('last-modified') || x.headers.get('content-length'));
    const net = fetch(r, { cache: 'no-cache' }).then(async res => {
      if (res.ok) { const changed = old && tag(old) !== tag(res); await c.put(r, res.clone());
        // the network answered after the 3 s wait, so the cached (older) page was shown: tell the open page to reload into the new one
        if (changed) self.clients.matchAll().then(cs => cs.forEach(cl => cl.postMessage({ slipline: 'newer-page' }))); }
      return res; });
    const late = new Promise(res => setTimeout(res, 3000)).then(() => c.match(r));
    try { return await Promise.race([net, late.then(h => h || net)]); } catch (_) { return (await c.match(r)) || (await c.match('index.html')) || Response.error(); }
  }));
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net; // cached copy first (instant, offline); the network copy updates the cache for next launch
  }));
});
