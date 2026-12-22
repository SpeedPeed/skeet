// Ergänzt Höhe, Neigung und Richtung: data/tours.json (Touren mit Profil) und data/pistes.json (Pisten mit Hangrichtung). Läuft nach build-data.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { elevations } from './dem.mjs';
import { dist, resample, routeStats, simplify } from '../js/terrain.js';

const Z = 13, features = JSON.parse(readFileSync('data/ski.geojson', 'utf8')).features, resorts = JSON.parse(readFileSync('data/resorts.json', 'utf8'));
// Höhe, größte Neigung im Umkreis von 1 Pixel und Richtung am Punkt. Am Kachelrand einseitig gerechnet.
async function terrain(points) {
  let i = 0;
  return elevations(points, Z, (at, x, y) => {
    const m = 40075016 * Math.cos(points[i++][1] * Math.PI / 180) / 2 ** Z / 256, X = v => Math.max(1, Math.min(254, v)), cx = X(x), cy = X(y);
    const grad = (a, b) => [(at(a + 1, b) - at(a - 1, b)) / 2 / m, (at(a, b + 1) - at(a, b - 1)) / 2 / m];
    let deg = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) deg = Math.max(deg, Math.atan(Math.hypot(...grad(X(cx + a), X(cy + b)))) * 57.2958);
    const [dx, dy] = grad(cx, cy);
    return [Math.round(at(x, y)), Math.round(deg), Math.round((Math.atan2(-dx, dy) * 57.2958 + 360) % 360)];
  });
}
const r5 = n => Math.round(n * 1e5) / 1e5;
// Teilstücke zu einer Linie verbinden, solange die Lücke klein ist. Es bleibt die längste Kette.
function chain(parts) {
  const left = parts.map(p => [...p]), len = p => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0); let best = [];
  while (left.length) {
    let c = left.shift();
    for (let hit = true; hit;) {
      hit = false;
      for (let i = 0; i < left.length; i++) {
        const o = left[i], r = [...o].reverse(), j = [[c.at(-1), o[0], () => [...c, ...o]], [c.at(-1), r[0], () => [...c, ...r]], [c[0], o.at(-1), () => [...o, ...c]], [c[0], r.at(-1), () => [...r, ...c]]].find(([a, b]) => dist(a, b) < 40);
        if (j) { c = j[2](); left.splice(i, 1); hit = true; break; }
      }
    }
    if (len(c) > len(best)) best = c;
  }
  return best;
}
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.charCodeAt()) >>> 0; return h.toString(36); };
const inBox = ([x, y]) => x > 9.53 && x < 10.27 && y > 46.84 && y < 47.6;

const tours = [];
for (const f of features.filter(f => f.properties.k === 'tour')) {
  let line = chain(f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates);
  if (line.length < 2 || !line.some(inBox)) continue;
  const pts = resample(simplify(line), 40), t = await terrain(pts);
  let p = pts.map((q, i) => [r5(q[0]), r5(q[1]), ...t[i]]);
  if (p[0][2] > p.at(-1)[2] + 30) p.reverse(); // Start liegt unten
  const s = routeStats(p); if (s.climb < 200 || s.dist < 800) continue;
  tours.push({ id: hash(JSON.stringify([f.properties.n, p[0], p.at(-1)])), n: f.properties.n?.replace(/^\d+ - /, '').replace(/^Skitour /, '') || null, d: f.properties.d, p });
}
// Namenlose Touren nach dem nächsten Gipfel oder der nächsten Hütte zu benennen ginge nur ungenau, sie heißen in der App „Tour auf 2100 m“.
writeFileSync('data/tours.json', JSON.stringify(tours));

const groups = new Map();
for (const f of features.filter(f => f.properties.k === 'piste' && f.properties.n && f.properties.d !== 'f' && f.geometry.type !== 'Polygon')) {
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates, at = parts[0][0];
  const r = resorts.filter(r => at[0] > r.box[0] - .01 && at[0] < r.box[2] + .01 && at[1] > r.box[1] - .008 && at[1] < r.box[3] + .008).sort((a, b) => dist(at, a.at) - dist(at, b.at))[0];
  if (r) { const k = r.id + '|' + f.properties.n; if (!groups.has(k)) groups.set(k, { r: r.id, n: f.properties.n, d: f.properties.d, parts: [] }); groups.get(k).parts.push(...parts); }
}
const pistes = [];
for (const g of groups.values()) {
  const pts = g.parts.flatMap(p => resample(p, 60)), t = await terrain(pts), len = g.parts.reduce((s, p) => s + p.slice(1).reduce((q, x, i) => q + dist(p[i], x), 0), 0);
  if (len < 400) continue;
  const e = t.map(x => x[0]), lo = Math.min(...e), hi = Math.max(...e); if (hi - lo < 80) continue;
  let x = 0, y = 0; for (const q of t) { const w = Math.sin(q[1] / 57.2958); x += Math.sin(q[2] / 57.2958) * w; y += Math.cos(q[2] / 57.2958) * w; }
  const mid = pts[e.indexOf([...e].sort((a, b) => a - b)[e.length >> 1])], deg = t.map(q => q[1]).sort((a, b) => a - b)[t.length >> 1];
  pistes.push({ r: g.r, n: g.n, d: g.d, lo, hi, m: Math.round(len), deg, asp: Math.round((Math.atan2(x, y) * 57.2958 + 360) % 360), at: mid.map(r5) });
}
writeFileSync('data/pistes.json', JSON.stringify(pistes));
console.log(tours.length, 'Touren,', tours.filter(t => t.n).length, 'mit Namen,', new Set(tours.map(t => t.id)).size, 'Kennungen;', pistes.length, 'Pisten');
for (const t of tours) { const s = routeStats(t.p); console.log((t.n || '-').padEnd(45), t.d, Math.round(s.climb), 'hm', (s.dist / 1000).toFixed(1), 'km', s.max + '°', s.steep.length); }
for (const p of pistes.slice(0, 12)) console.log(p.r, p.n, p.lo, p.hi, p.deg, p.asp);
