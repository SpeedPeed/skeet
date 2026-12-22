const VERSION = '6f789f7d81'; // setzt tools/stamp.mjs
const SHELL = ['./', 'app.css', 'manifest.webmanifest', 'fonts/schibsted.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png', 'vendor/maplibre-gl.css', 'vendor/maplibre-gl.mjs', 'vendor/maplibre-gl-worker.mjs',
  'js/app.js', 'js/av.js', 'js/crew.js', 'js/extras.js', 'js/group.js', 'js/map.js', 'js/rec.js', 'js/relief.js', 'js/slopes.js', 'js/snow.js', 'js/store.js', 'js/terrain.js', 'js/touren.js', 'js/track.js', 'js/ui.js', 'data/ski.geojson', 'data/resorts.json', 'data/regions.geojson', 'data/tours.json', 'data/pistes.json'];
const TILES = ['tiles.openfreemap.org', 's3.amazonaws.com'];

self.addEventListener('install', e => e.waitUntil(caches.open('skeet-' + VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('skeet-') && !['skeet-' + VERSION, 'skeet-api', 'skeet-tiles'].includes(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true, cacheName: 'skeet-' + VERSION }).then(r => r || fetch(e.request)));
  else if (TILES.includes(u.hostname)) e.respondWith(tile(e, u));
});
// shortcut: der Kachelspeicher wird nie geleert; bei Platzproblemen alte Einträge löschen
async function tile(e, u) {
  const c = await caches.open('skeet-tiles');
  if (u.pathname === '/planet') return fetch(e.request).then(r => { if (r.ok) c.put(u.href, r.clone()); return r; }).catch(() => c.match(u.href).then(r => r || Response.error()));
  // Die Kartenversion steckt im Pfad. Ohne sie bleiben gespeicherte Gebiete auch nach einem Kartenupdate nutzbar.
  const key = u.href.replace(/planet\/[^/]+\//, 'planet/'), old = await c.match(key);
  if (old) return old;
  const r = await fetch(e.request);
  if (r.ok) e.waitUntil(c.put(key, r.clone()).catch(() => {}));
  return r;
}
