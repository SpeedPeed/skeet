// Höhenkacheln im Browser: Ebenen für Hangneigung, Lawinenbericht, beste Hänge und Sonne.
import { slopes, inReport, sun, incidence, sunDose, slopeScore, resample, routeStats } from './terrain.js';

export const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const N = 256, tiles = new Map();
const lonX = (lon, z) => (lon + 180) / 360 * 2 ** z, latY = (lat, z) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z;
const xLon = (x, z) => x / 2 ** z * 360 - 180, yLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
const perPx = (y, z) => 40075016 * Math.cos(yLat(y + 0.5, z) * Math.PI / 180) / 2 ** z / N;

/** Höhenraster einer Kachel, 256 x 256. */
function dem(z, x, y) {
  const k = `${z}/${x}/${y}`; let t = tiles.get(k);
  if (t) { tiles.delete(k); tiles.set(k, t); return t; }
  t = (async () => {
    const r = await fetch(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!r.ok) throw new Error('Höhenkachel fehlt');
    const g = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true }); g.drawImage(await createImageBitmap(await r.blob()), 0, 0);
    const d = g.getImageData(0, 0, N, N).data, h = new Float32Array(N * N);
    for (let i = 0; i < h.length; i++) h[i] = d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256 - 32768;
    return h;
  })();
  t.catch(() => tiles.delete(k)); tiles.set(k, t);
  if (tiles.size > 90) tiles.delete(tiles.keys().next().value);
  return t;
}

/* ---------- Ebenen als Kacheln ---------- */
let areas = [], best = null;
/** list: [{ polygons, zones }], zones aus reportZones. */
export const setReport = list => { areas = list; };
/** b: { day, t2000, gust, snow(lon, lat) => { depth, fresh }, ref } oder null. */
export function setBest(b) { best = b && { ...b, dose: [15, 20, 25, 30].map(d => Array.from({ length: 36 }, (_, a) => sunDose(b.day, d, a * 10))) }; }
const doseAt = (b, deg, asp) => b.dose[Math.max(0, Math.min(3, Math.round(deg / 5) - 3))][Math.round(asp / 10) % 36];
export const scoreAt = (b, deg, asp, ele, s) => slopeScore({ depth: s.depth, fresh: s.fresh, ele, t: b.t2000 - (ele - 2000) * 0.0065, gust: b.gust, dose: doseAt(b, deg, asp) });
export const bestNow = () => best;

function mask(polygons, z, x, y) {
  const g = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true }); g.beginPath();
  for (const poly of polygons) for (const ring of poly) { ring.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((lonX(q[0], z) - x) * N, (latY(q[1], z) - y) * N)); g.closePath(); }
  g.fill('evenodd'); return g.getImageData(0, 0, N, N).data;
}
const RAMP = d => d >= 40 ? [200, 20, 60, 165] : d >= 35 ? [240, 110, 0, 155] : d >= 30 ? [250, 205, 0, 150] : null;
const paint = {
  slope: d => RAMP(d),
  danger: (d, a, h, zones) => d < 30 || !zones ? null : inReport(zones, d, a, h).length ? (d >= 35 ? [196, 18, 58, 185] : [240, 110, 0, 175]) : [70, 84, 110, 95],
  // Nur 15 bis unter 30 Grad, über 1700 m und bis Stufe 3. Steilere Hänge empfiehlt Skeet nie.
  best: (d, a, h, zones, lon, lat) => {
    if (!best || d < 15 || d >= 30 || h < 1700 || !zones || zones.level > 3) return null;
    const s = best.snow(lon, lat); if (!s) return null;
    const v = scoreAt(best, d, a, h, s) / best.ref;
    return v >= 0.95 ? [84, 34, 190, 200] : v >= 0.86 ? [150, 120, 232, 165] : null;
  },
};
/** Antwortet auf terra://ebene/z/x/y?version */
export async function terraTile({ url }) {
  const [mode, zs, xs, ys] = url.slice(8).split('?')[0].split('/'), [z, x, y] = [+zs, +xs, +ys];
  const h = await dem(z, x, y), { deg, asp } = slopes(h, N, N, perPx(y, z)), img = new ImageData(N, N), d = img.data, fn = paint[mode];
  const masks = mode === 'slope' ? [] : areas.map(a => [mask(a.polygons, z, x, y), a.zones]).filter(([m]) => { for (let i = 3; i < m.length; i += 4) if (m[i]) return true; });
  if (mode === 'slope' || masks.length) for (let i = 0; i < h.length; i++) {
    if (deg[i] < 15) continue;
    const zones = masks.find(([m]) => m[4 * i + 3] > 127)?.[1];
    const c = fn(deg[i], asp[i], h[i], zones, xLon(x + (i % N + 0.5) / N, z), yLat(y + ((i / N | 0) + 0.5) / N, z));
    if (c) { d[4 * i] = c[0]; d[4 * i + 1] = c[1]; d[4 * i + 2] = c[2]; d[4 * i + 3] = c[3]; }
  }
  const cv = new OffscreenCanvas(N, N); cv.getContext('2d').putImageData(img, 0, 0);
  return { data: await (await cv.convertToBlob()).arrayBuffer() };
}

/* ---------- Punkte und Linien ---------- */
const inside = (polygons, [lon, lat]) => polygons.some(poly => poly.reduce((on, r) => {
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > lat) !== (r[j][1] > lat) && lon < (r[j][0] - r[i][0]) * (lat - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on;
  return on;
}, false));
export const zonesAt = at => areas.find(a => inside(a.polygons, at))?.zones || null;
/** [lon, lat, Höhe, größte Neigung im Umkreis von 15 m, Richtung] */
export async function terrainAt([lon, lat]) {
  const z = 13, x = lonX(lon, z), y = latY(lat, z), h = await dem(z, x | 0, y | 0), m = perPx(y | 0, z);
  const cl = v => Math.max(1, Math.min(N - 2, v)), i = cl(x % 1 * N | 0), j = cl(y % 1 * N | 0), g = (a, b) => [(h[b * N + a + 1] - h[b * N + a - 1]) / 2 / m, (h[(b + 1) * N + a] - h[(b - 1) * N + a]) / 2 / m];
  let deg = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) deg = Math.max(deg, Math.atan(Math.hypot(...g(cl(i + a), cl(j + b)))) * 57.2958);
  const [dx, dy] = g(i, j);
  return [lon, lat, Math.round(h[j * N + i]), Math.round(deg), Math.round((Math.atan2(-dx, dy) * 57.2958 + 360) % 360)];
}
export const terrainLine = line => Promise.all(resample(line, 30).map(terrainAt));
export const statsFor = p => routeStats(p, zonesAt(p[p.length >> 1]));

/* ---------- Sonne und Schatten ---------- */
let mosaic, mosaicKey;
/** Bild mit Sonne und Schatten rund um die Kartenmitte. */
export async function sunImage([lon, lat], zoom, ms) {
  const z = Math.max(9, Math.min(13, Math.floor(zoom) + 1)), core = innerWidth < 760 ? 3 : 4, n = core + 2, x0 = Math.round(lonX(lon, z) - core / 2) - 1, y0 = Math.round(latY(lat, z) - core / 2) - 1, W = n * N, key = `${z}/${x0}/${y0}`;
  if (mosaicKey !== key) {
    const big = new Float32Array(W * W);
    await Promise.all(Array.from({ length: n * n }, async (_, k) => { const i = k % n, j = k / n | 0, h = await dem(z, x0 + i, y0 + j).catch(() => null); if (h) for (let r = 0; r < N; r++) big.set(h.subarray(r * N, r * N + N), (j * N + r) * W + i * N); }));
    mosaic = big; mosaicKey = key;
  }
  const H = mosaic, m = perPx(y0 + n / 2, z), s = sun(ms, lon, lat), S = core * N / 2, img = new ImageData(S, S), d = img.data;
  const dx = Math.sin(s.az * Math.PI / 180), dy = -Math.cos(s.az * Math.PI / 180), rise = Math.tan(s.alt * Math.PI / 180) * m;
  for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
    const i = N + u * 2, j = N + v * 2, k = j * W + i, h = H[k]; let lit = 0;
    if (s.alt > 0) {
      const gx = (H[k + 2] - H[k - 2]) / (4 * m), gy = (H[k + 2 * W] - H[k - 2 * W]) / (4 * m);
      lit = Math.max(0, incidence(s, Math.atan(Math.hypot(gx, gy)) * 57.2958, Math.atan2(-gx, gy) * 57.2958));
      for (let t = 3; lit; t += 1 + t * 0.04) {
        const a = i + dx * t | 0, b = j + dy * t | 0, ray = h + t * rise; if (a < 0 || b < 0 || a >= W || b >= W || ray > 3400) break;
        if (H[b * W + a] > ray + 4) lit = 0;
      }
    }
    const o = 4 * (v * S + u), c = lit ? [255, 186, 40, 50 + 120 * lit] : [28, 44, 92, 130];
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = c[3];
  }
  const cv = Object.assign(document.createElement('canvas'), { width: S, height: S }); cv.getContext('2d').putImageData(img, 0, 0);
  const a = [xLon(x0 + 1, z), yLat(y0 + 1, z)], b = [xLon(x0 + 1 + core, z), yLat(y0 + 1 + core, z)];
  return { url: cv.toDataURL(), coordinates: [a, [b[0], a[1]], b, [a[0], b[1]]], alt: s.alt };
}
