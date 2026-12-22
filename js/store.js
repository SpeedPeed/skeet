const open = new Promise((ok, no) => {
  const r = indexedDB.open('skeet', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('days', { keyPath: 'id' }); r.result.createObjectStore('points'); r.result.createObjectStore('live', { autoIncrement: true }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function tx(stores, mode, fn) {
  const t = (await open).transaction(stores, mode);
  return new Promise((ok, no) => { const r = fn(t); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
}
export const days = () => tx(['days'], 'readonly', t => t.objectStore('days').getAll()).then(d => d.sort((a, b) => b.id - a.id));
export const day = id => tx(['days'], 'readonly', t => t.objectStore('days').get(id));
export const dayPoints = id => tx(['points'], 'readonly', t => t.objectStore('points').get(id));
export const removeDay = id => tx(['days', 'points'], 'readwrite', t => { t.objectStore('days').delete(id); t.objectStore('points').delete(id); });
export const appendLive = pts => tx(['live'], 'readwrite', t => t.objectStore('live').add(pts));
export const livePoints = () => tx(['live'], 'readonly', t => t.objectStore('live').getAll()).then(c => c.flat());
export const clearLive = () => tx(['live'], 'readwrite', t => t.objectStore('live').clear());
/** Speichert den Tag. Mit live=true wird die laufende Aufnahme im selben Schritt geleert, damit nichts verloren geht. */
export const saveDay = (d, pts, live) => tx(['days', 'points', 'live'], 'readwrite', t => {
  t.objectStore('days').put(d); t.objectStore('points').put(pts, d.id); if (live) t.objectStore('live').clear();
});

export const pref = (k, v) => {
  if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  localStorage.setItem(k, JSON.stringify(v));
};

/** Lädt JSON, merkt es sich und liefert ohne Netz den letzten Stand. */
export async function cached(url, maxMinutes) {
  const c = await caches.open('skeet-api'), old = await c.match(url), at = +old?.headers.get('x-at') || 0;
  if (old && Date.now() - at < maxMinutes * 6e4) return { data: await old.json(), at };
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    const body = await r.text(), now = Date.now(), data = JSON.parse(body);
    await c.put(url, new Response(body, { headers: { 'x-at': now } }));
    return { data, at: now };
  } catch (e) {
    if (old && !e.status) return { data: await old.json(), at, stale: true };
    throw e;
  }
}
/** Entfernt Antworten, die älter als 3 Tage sind. */
export async function pruneCache() {
  const c = await caches.open('skeet-api');
  for (const k of await c.keys()) if (Date.now() - +(await c.match(k)).headers.get('x-at') > 2592e5) await c.delete(k);
}
