// Beste Hänge: verbindet Schneeraster, Wetter, Sonne und Lawinenbericht mit dem Gelände.
import * as M from './map.js';
import * as A from './av.js';
import { setReport, setBest, scoreAt, bestNow } from './relief.js';
import { reportZones, sunDose, slopeScore, dist, octant } from './terrain.js';
import { dayValues } from './snow.js';
import { localDay } from './ui.js';

let regionJob, pisteJob;
const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
/** Legt den gültigen Bericht auf das Gelände. Liefert { day, level, stale } oder null. */
export async function loadReport(day = localDay(0)) {
  let reps, geo;
  try { [reps, geo] = await Promise.all([A.reports(), regionJob ??= json('data/regions.geojson').catch(e => { regionJob = null; throw e; })]); } catch { setReport([]); return null; }
  const ok = reps.filter(r => r.list.some(b => Date.parse(b.validTime.endTime) > Date.now())), rep = ok.find(r => r.day === day) || ok[0];
  if (!rep) { setReport([]); return null; }
  const poly = Object.fromEntries(geo.features.map(f => [f.properties.id, f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates]));
  const areas = rep.list.map(b => ({ polygons: b.regions.flatMap(r => poly[r.regionID] || []), zones: reportZones(b) }));
  setReport(areas);
  return { day: rep.day, stale: rep.stale, level: Math.max(...areas.map(a => a.zones.level)), min: Math.min(...areas.map(a => a.zones.level)), names: [...new Set(areas.flatMap(a => a.zones.problems.map(p => p.name)))] };
}

/** Wetter eines Tages für das ganze Gebiet: Temperatur auf 2000 m, Böen und Neuschnee je Ort. */
function weather(resorts, data, day) {
  const v = resorts.map((r, i) => ({ r, d: dayValues(data.f[i], day) })).filter(x => x.d); if (!v.length) return null;
  const avg = f => v.reduce((s, x) => s + f(x), 0) / v.length;
  const near = (lon, lat) => { let a = 0, w = 0; for (const x of v) { const k = 1 / (((x.r.at[0] - lon) * 75.6) ** 2 + ((x.r.at[1] - lat) * 111.2) ** 2 + 4); a += k * x.d.fresh; w += k; } return a / w; };
  // Vorberechnet auf ein grobes Raster, weil die Karte jeden Bildpunkt abfragt
  const X = 46, Y = 86, t = Float32Array.from({ length: X * Y }, (_, i) => near(9.5 + (i % X) * 0.02, 46.8 + (i / X | 0) * 0.01));
  const fresh = (lon, lat) => {
    const x = Math.max(0, Math.min(X - 1.001, (lon - 9.5) * 50)), y = Math.max(0, Math.min(Y - 1.001, (lat - 46.8) * 100)), i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * X + i;
    return (t[k] * (1 - u) + t[k + 1] * u) * (1 - v) + (t[k + X] * (1 - u) + t[k + X + 1] * u) * v;
  };
  return { t2000: avg(x => x.d.tmax + (x.r.top - 2000) * 0.0065), gust: avg(x => x.d.gust), fresh };
}
/** Bereitet die Ebene „Beste Hänge“ vor. Liefert den Bericht oder null, wenn etwas fehlt. */
export async function prepareBest(resorts, data, day) {
  const rep = await loadReport(day), w = weather(resorts, data, day);
  if (!rep || !w || !data.g) { setBest(null); return { rep, ok: false }; }
  const depth = M.snowAt(data.g);
  setBest({ day, t2000: w.t2000, gust: w.gust, ref: 1, snow: (lon, lat) => { const d = depth(lon, lat); return d == null ? null : { depth: d, fresh: w.fresh(lon, lat) }; } });
  // Maßstab: was ein schattiger Hang auf 2200 m bei der heutigen Schneelage erreicht
  const s = data.g.cells.filter(c => c[2] > 25).map(c => scoreAt(bestNow(), 25, 0, 2200, { depth: c[2], fresh: w.fresh(c[0], c[1]) })).sort((a, b) => a - b);
  bestNow().ref = s[Math.floor(s.length * 0.9)] || 1;
  return { rep, ok: s.length > 0, score: bestNow().ref };
}

const FACE = ['Nordhang', 'Nordosthang', 'Osthang', 'Südosthang', 'Südhang', 'Südwesthang', 'Westhang', 'Nordwesthang'];
export const faceName = asp => FACE[octant(asp)];
/** Pisten nach Schneelage. Je Gebiet höchstens max. */
export async function bestPistes(resorts, data, day, pass, max = 3) {
  const all = await (pisteJob ??= json('data/pistes.json').catch(e => { pisteJob = null; throw e; })), w = weather(resorts, data, day); if (!w) return [];
  const depth = data.g ? M.snowAt(data.g) : () => null, ok = new Map(resorts.filter(r => [...pass].every(p => r.pass.includes(p)) && !(r.opens && day < r.opens) && !r.varies).map(r => [r.id, r])), n = {};
  return all.filter(p => ok.has(p.r)).map(p => {
    const ele = (p.lo + p.hi) / 2, x = { depth: depth(...p.at) ?? 0, fresh: w.fresh(...p.at), ele, t: w.t2000 - (ele - 2000) * 0.0065, gust: w.gust, dose: sunDose(day, p.deg, p.asp) };
    const why = [`${faceName(p.asp)}, ${Math.round(p.lo / 10) * 10} bis ${Math.round(p.hi / 10) * 10} m`, `${Math.round(x.depth)} cm Schnee`];
    if (x.fresh >= 3) why.push(`${Math.round(x.fresh)} cm neu`);
    why.push(x.dose < 1 ? 'bleibt schattig' : x.dose > 3 ? 'viel Sonne' : 'etwas Sonne');
    return { p, r: ok.get(p.r), score: slopeScore(x), x, why };
  }).filter(e => e.score > 0).sort((a, b) => b.score - a.score || b.p.hi - a.p.hi).filter(e => (n[e.p.r] = (n[e.p.r] || 0) + 1) <= max);
}
