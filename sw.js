// Slipline service worker: keeps the game playable offline once installed.
// The page itself (the game, with three.js built in) comes from the network first, so an update shows on the next load (netplay lane,
// 2026-11-30: a friend on an older cached copy cannot join a newer host); the cached copy answers when there is no network within 3 s.
// Icons, the manifest and fonts are served from the cache and refreshed in the background; fonts are cached on first use.
// v4: three.js r187; v5: the page network-first; v6: page revalidated (no HTTP-cache hit), late update reloads the page;
// v7: "newer" means a different build stamp, never different headers (GitHub Pages hands out two ETags for one file, which reloaded
// the page over and over, 2027-01-01), and the page no longer waits for its own 14 MB copy to be stored before it is shown
const CACHE = 'slipline-v7';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// The build stamp of a page (build.js writes it into a <meta> in the <head>): read from the first 64 KB only, '' when it has none.
const buildOf = async res => {
  try { const rd = res.body.getReader(), td = new TextDecoder(); let s = '', n = 0;
    while (n < 65536) {
      const { done, value } = await rd.read(); if (done) break;
      n += value.length; s += td.decode(value, { stream: true });
      const m = /name="?slipline-build"? content="?([0-9a-f]{6,})/.exec(s); if (m) { rd.cancel().catch(() => { }); return m[1]; } }
    rd.cancel().catch(() => { });
  } catch (_) { } return ''; };
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const url = new URL(r.url), cdn = /fonts\.(googleapis|gstatic)\.com/.test(url.host);
  if (url.origin !== location.origin && !cdn) return;
  const page = r.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  if (page && !cdn) return e.respondWith(caches.open(CACHE).then(async c => {
    // cache: 'no-cache' revalidates with the server, so GitHub Pages' max-age=600 cannot hand back a copy up to 10 minutes old
    const net = fetch(r, { cache: 'no-cache' }).then(res => {
      if (!res.ok) return res;
      // store the copy in the background, then tell the open pages which build it is: a page showing another build (the cached
      // one, served because the network took over 3 s) reloads into it once; a page already on that build ignores the message
      const a = res.clone(), b = res.clone();
      e.waitUntil(Promise.all([buildOf(a), c.put(r, b)]).then(([build]) => build && self.clients.matchAll()
        .then(cs => cs.forEach(cl => cl.postMessage({ slipline: 'newer-page', build })))).catch(() => { }));
      return res; });
    const late = new Promise(res => setTimeout(res, 3000)).then(() => c.match(r));
    try { return await Promise.race([net, late.then(h => h || net)]); }
    catch (_) { return (await c.match(r)) || (await c.match('index.html')) || Response.error(); }
  }));
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net; // cached copy first (instant, offline); the network copy updates the cache for next launch
  }));
});
