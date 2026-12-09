/* Tinna Tynes — keeps the heavy, unchanging parts in the visitor's browser, so a second visit
   opens almost at once.
   - the libraries (versioned links on jsdelivr), the type (fonts/) and the Drive pictures
     (img/drive, named by their Drive id): from the browser's copy, fetched only the first time
   - other pictures (img/): the copy at once, and a fresh one fetched behind it for next time
   - the page itself, its code and its content (html, css, js, data/): always fresh from the
     site; the copy is used only when there is no network
   The editor (/admin/) and its preview are never touched; Baksviðs works offline once opened. Bump VERSION to drop every copy. */
const VERSION = 'tt-2';
const KEEP = VERSION + '-keep', PAGE = VERSION + '-page';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (!k.startsWith(VERSION + '-')) await caches.delete(k);
  await self.clients.claim();
})()));

const put = (name, req, res) => { if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(name).then(x => x.put(req, c)).catch(() => { }); } return res; };

async function kept(req) {
  const hit = await caches.match(req);
  return hit || put(KEEP, req, await fetch(req));
}
async function keptFresh(e) {
  const hit = await caches.match(e.request);
  const fresh = fetch(e.request).then(res => put(KEEP, e.request, res));
  if (hit) { e.waitUntil(fresh.catch(() => { })); return hit; }
  return fresh;
}
async function fresh(req) {
  // ask the site every time (a quick 'not changed' when nothing did): never yesterday's look on a first visit
  try { return put(PAGE, req, await fetch(req, req.mode === 'navigate' ? undefined : { cache: 'no-cache' })); }
  catch (err) { const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' }); if (hit) return hit; throw err; }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === 'https://cdn.jsdelivr.net' && /@\d/.test(url.pathname)) return e.respondWith(kept(req));
  // the script editor's library (Baksviðs), pinned to exact versions: kept, so she can write offline
  if (url.origin === 'https://esm.sh' && /@\d+\.\d+\.\d+/.test(url.pathname)) return e.respondWith(kept(req));
  if (url.origin !== location.origin) return;                       // Google, the booking calendar…: untouched
  const base = new URL(self.registration.scope).pathname;
  const p = url.pathname.slice(base.length - 1);
  if (p.startsWith('/admin') || url.searchParams.has('preview') || req.headers.has('range')) return;
  if (p.startsWith('/fonts/') || p.startsWith('/img/drive/')) return e.respondWith(kept(req));
  if (p.startsWith('/img/')) return e.respondWith(keptFresh(e));
  e.respondWith(fresh(req));
});
