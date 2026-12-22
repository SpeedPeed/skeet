// Gruppe ohne Netz und Oberfläche: Verschlüsselung, Prüfung fremder Daten, Rangliste
const enc = new TextEncoder(), bytes = n => crypto.getRandomValues(new Uint8Array(n));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s));

export const newKey = () => b64(bytes(16)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
export const newId = () => hex(bytes(8));
/** Aus dem Schlüssel im Link entstehen die Kennung in der Datenbank und der AES-Schlüssel. */
export async function open(key) {
  return { gid: hex(await sha('skeet-gruppe:' + key)).slice(0, 32), aes: await crypto.subtle.importKey('raw', await sha('skeet-aes:' + key), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
// Die Geräte-Kennung ist mitgeprüft: Ein Eintrag lässt sich nicht unter eine andere Person kopieren.
export async function seal(aes, id, obj) {
  const iv = bytes(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, aes, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return b64(out);
}
export async function unseal(aes, id, text) {
  const b = unb64(text);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: enc.encode(id) }, aes, b.slice(12))));
}
/** Liest den Schlüssel aus einem ganzen Link oder aus dem Teil hinter #. */
export function readLink(text) {
  const m = /#?gruppe\/([\w-]{22})(?:\/([^\s/]*))?/.exec(text || ''); if (!m) return null;
  let name = ''; try { name = decodeURIComponent(m[2] || '').slice(0, 40); } catch { /* ohne Namen */ }
  return { key: m[1], name: name || 'Gruppe' };
}

export const COLOURS = ['#1f5fbf', '#00796b', '#a34a12', '#6a3fc4', '#566018', '#0b7285', '#8a2f3c', '#4a5568'];
const fin = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi ? v : null;
const KEYS = { down: 60000, max: 45, dist: 1e6, climbed: 20000, runs: 500, days: 366 };
const stats = (o, f = 1) => Object.fromEntries(Object.entries(KEYS).map(([k, hi]) => [k, fin(o?.[k], 0, hi * (k === 'max' ? 1 : f)) ?? 0]));
/** Übernimmt nur bekannte Felder mit gültigen Werten. */
export function clean(id, o, t) {
  if (!o || typeof o.n !== 'string' || !o.n.trim() || !Number.isFinite(t)) return null;
  const p = Array.isArray(o.p) && fin(o.p[0], -180, 180) != null && fin(o.p[1], -90, 90) != null && fin(o.p[3], 0, 1e12) != null ? { at: [o.p[0], o.p[1]], alt: fin(o.p[2], -500, 9000), t: t - o.p[3] } : null;
  return { id, n: o.n.trim().slice(0, 24), c: COLOURS[fin(o.c, 0, COLOURS.length - 1) | 0], ci: fin(o.c, 0, COLOURS.length - 1) | 0, t, p, on: o.on === true, s: ['run', 'lift', 'climb'].includes(o.s) ? o.s : '', day: typeof o.day === 'string' ? o.day : '', today: stats(o.h), season: stats(o.y, 366) };
}
/** Wendet ein Ereignis der Datenbank auf die Einträge an. Gibt den neuen Stand zurück. */
export function patch(all, event, { path, data }) {
  const [id, ...rest] = path.split('/').filter(Boolean), out = { ...all };
  const put = (k, v) => { if (v == null) delete out[k]; else out[k] = v; };
  if (!id) { if (event === 'put') return data || {}; for (const k in data) put(k, data[k]); return out; }
  if (!rest.length) put(id, event === 'patch' ? { ...out[id], ...data } : data);
  else put(id, { ...out[id], [rest[0]]: data });
  return out;
}
/** Zählt Skitage zusammen. */
export const tally = list => ({ ...['down', 'dist', 'climbed', 'runs'].reduce((o, k) => ({ ...o, [k]: Math.round(list.reduce((n, s) => n + (s[k] || 0), 0)) }), {}), max: +Math.max(0, ...list.map(s => s.max || 0)).toFixed(1) });
/** Rangliste. Gleiche Werte teilen sich den Platz, wer 0 hat, fehlt. */
export function rank(crew, span, key, today) {
  const l = crew.map(m => ({ m, v: span === 'today' ? (m.day === today ? m.today[key] : 0) : m.season[key] })).filter(e => e.v > 0).sort((a, b) => b.v - a.v || a.m.n.localeCompare(b.m.n));
  l.forEach((e, i) => { e.no = i && l[i - 1].v === e.v ? l[i - 1].no : i + 1; }); return l;
}
export const initials = n => { const w = n.split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : [...n].slice(0, 2).join('')).toUpperCase(); };
