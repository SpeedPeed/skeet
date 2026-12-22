// Erzeugt data/ski.geojson, data/resorts.json und data/regions.geojson.
// Aufruf: node tools/build-data.mjs [osm.json]   (ohne Datei wird Overpass abgefragt)
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const BBOX = '46.83,9.5,47.62,10.35';
const QUERY = `[out:json][timeout:80];(way["piste:type"~"downhill|skitour|nordic|sled"](${BBOX});way["aerialway"](${BBOX});relation["piste:type"~"downhill|skitour"](${BBOX});nwr["tourism"="alpine_hut"]["name"](${BBOX}););out geom;`;

// L = Ländle Card, M = Montafon Brandnertal WildPass. Stand Winter 2026/27:
// laendle-card.at/de/inkludierte-skigebiete.html, golm.at (season-pass)
const RESORTS = [
  ['silvretta-montafon', 'Silvretta Montafon', 'Montafon', 'LM', 47.035, 9.98, 8, 'https://www.silvretta-montafon.at/', /Kristberg|Bergrettung|Vermunt/],
  ['golm', 'Golm', 'Montafon', 'LM', 47.075, 9.855, 3, 'https://www.golm.at/'],
  ['gargellen', 'Gargellen', 'Montafon', 'LM', 46.963, 9.908, 1.8, 'https://www.montafon.at/bergbahnen-gargellen/de'],
  ['kristberg', 'Kristberg', 'Montafon', 'LM', 47.104, 9.983, 1.2, 'https://www.kristberg.at/'],
  ['bielerhoehe', 'Silvretta-Bielerhöhe', 'Montafon', 'LM', 46.945, 10.08, 4.2, 'https://www.silvretta-bielerhoehe.at/de', /Breitspitz|Liftinar/],
  ['brandnertal', 'Brandnertal', 'Brandnertal', 'LM', 47.118, 9.74, 4.2, 'https://www.brandnertal.at/', /Lünersee/],
  ['bazora', 'Bazora', 'Walgau', 'LM', 47.195, 9.621, 0.6, 'https://www.gurtis.info/lifte'],
  ['gurtis', 'Gurtis', 'Walgau', 'LM', 47.193, 9.64, 0.6, 'https://www.gurtis.info/lifte'],
  ['damuels-mellau', 'Damüls-Mellau', 'Bregenzerwald', 'L', 47.305, 9.88, 4.6, 'https://www.damuels-mellau.at/', /Faschina|Stafelalpe|Glatthorn|Guggern/],
  ['faschina', 'Faschina', 'Großes Walsertal', 'L', 47.27, 9.903, 1.1, 'https://www.seilbahnen-faschina.at/'],
  ['bezau', 'Bezau-Baumgarten', 'Bregenzerwald', 'L', 47.378, 9.935, 2, 'https://www.seilbahn-bezau.at/'],
  ['schetteregg', 'Egg-Schetteregg', 'Bregenzerwald', 'L', 47.417, 9.981, 1.5, 'https://www.schetteregg.at/'],
  ['boedele', 'Bödele', 'Bregenzerwald', 'L', 47.415, 9.822, 2.6, 'https://www.boedele.info/'],
  ['hochhaederich', 'Hochhäderich', 'Bregenzerwald', 'L', 47.489, 9.988, 0.7, 'https://www.alpenarena.com/de'],
  ['hochlitten', 'Hochlitten', 'Bregenzerwald', 'L', 47.509, 9.984, 0.5, 'https://www.skilifte-hochlitten.com/'],
  ['kraehenberg', 'Krähenberg', 'Bregenzerwald', 'L', 47.418, 10.041, 0.5, 'https://www.kraehenberg.at/'],
  ['hagenberg', 'Hagenberg Sulzberg-Thal', 'Bregenzerwald', 'L', 47.536, 9.884, 0.6, 'https://www.kraehenberg.at/'],
  ['buch', 'Schneiderkopf Buch', 'Bregenzerwald', 'L', 47.481, 9.814, 0.5, 'https://www.vorarlberg.travel/'],
  ['sonntag-stein', 'Sonntag-Stein', 'Großes Walsertal', 'L', 47.236, 9.914, 1.2, 'https://www.vorarlberg-alpenregion.at/'],
  ['raggal', 'Raggal', 'Großes Walsertal', 'L', 47.208, 9.84, 1, 'http://www.skilifte-raggal.com/'],
  ['laterns', 'Laterns-Gapfohl', 'Laternsertal', 'L', 47.27, 9.757, 2, 'https://www.laterns.net/winter', /rodel/],
  ['groellerkopf', 'Gröllerkopf Übersaxen', 'Rheintal', 'L', 47.257, 9.683, 0.4, 'https://www.uebersaxen.at/'],
  ['heumoeser', 'Heumöser Ebnit', 'Rheintal', 'L', 47.344, 9.745, 0.5, 'https://www.heumoeserlift.at/'],
  ['furx', 'Furx', 'Rheintal', 'L', 47.276, 9.69, 0.5, 'https://www.vorarlberg.travel/'],
  ['sonnenkopf', 'Sonnenkopf', 'Klostertal', 'L', 47.112, 10.06, 2.2, 'https://www.sonnenkopf.com/de/'],
  ['nebelhorn', 'Nebelhorn', 'Oberstdorf', 'L', 47.411, 10.325, 3.2, 'https://www.ok-bergbahnen.com/'],
  ['fellhorn-kanzelwand', 'Fellhorn/Kanzelwand', 'Kleinwalsertal', 'L', 47.345, 10.215, 3.8, 'https://www.ok-bergbahnen.com/', /Heuberg|Schöntal|Gaisbühl|Zaferna|Wildental|Schlössle|Ochsen|Schratten/],
  ['soellereck', 'Söllereck', 'Oberstdorf', 'L', 47.394, 10.243, 1.6, 'https://www.ok-bergbahnen.com/'],
  ['heuberg', 'Heuberg', 'Kleinwalsertal', 'L', 47.344, 10.16, 0.9, 'https://www.ok-bergbahnen.com/', /Kanzelwand|Hubertus/],
  ['walmendingerhorn', 'Walmendingerhorn', 'Kleinwalsertal', 'L', 47.321, 10.138, 1.6, 'https://www.ok-bergbahnen.com/'],
  ['ifen', 'Ifen', 'Kleinwalsertal', 'L', 47.345, 10.133, 0.8, 'https://www.ok-bergbahnen.com/', /Gaisbühl/],
  ['balderschwang', 'Balderschwang', 'Allgäu', 'L', 47.458, 10.11, 2.4, 'https://www.skigebiet-balderschwang.de/'],
  ['lech-zuers', 'Lech Zürs', 'Arlberg', '', 47.19, 10.145, 5.5, 'https://www.lechzuers.com/', /Rüfikopf II$|Alpe Rauz|Valfagehr/],
  ['warth-schroecken', 'Warth-Schröcken', 'Bregenzerwald', '', 47.262, 10.165, 2.8, 'https://www.warth-schroecken.at/'],
];

// Geplanter Saisonstart laut VOL.AT vom 22.11.2026, nur Gebiete, die nach dem 22.12. öffnen
const OPENS = { schetteregg: '2026-12-24', bielerhoehe: '2026-12-25', bezau: '2026-12-25' };
// Kleine Gebiete ohne festen Betrieb: vor der Fahrt prüfen
const VARIES = ['raggal', 'kraehenberg', 'hagenberg', 'hochhaederich', 'hochlitten', 'bazora', 'gurtis', 'boedele', 'buch', 'groellerkopf', 'heumoeser', 'furx'];

const get = async (url, opt, as = 'json') => {
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(url, opt); if (r.ok) return await r[as](); } catch { /* neuer Versuch */ }
    await new Promise(f => setTimeout(f, 500 * 2 ** i));
  }
  throw new Error('Abruf fehlgeschlagen: ' + url.slice(0, 80));
};
const km = (a, b) => Math.hypot((a[1] - b[1]) * 111.2, (a[0] - b[0]) * 75.6);
const r5 = n => Math.round(n * 1e5) / 1e5;
const line = g => g.map(p => [r5(p.lon), r5(p.lat)]);
function simplify(pts, tol = 0.003) { // Douglas-Peucker, Toleranz in km
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)], ax = a[0] * 75.6, ay = a[1] * 111.2, dx = b[0] * 75.6 - ax, dy = b[1] * 111.2 - ay, L = dx * dx + dy * dy;
  let max = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const px = pts[i][0] * 75.6 - ax, py = pts[i][1] * 111.2 - ay;
    const t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0;
    const d = Math.hypot(px - t * dx, py - t * dy);
    if (d > max) { max = d; at = i; }
  }
  return max < tol ? [a, b] : [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}
// Höhen aus den Terrarium-Kacheln (dieselbe Quelle wie das 3D-Gelände der App)
const Z = 12, tiles = new Map();
function decodePng(buf) { // nur 8-Bit RGB/RGBA ohne Interlacing
  const idat = []; let w, h, ch;
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = { 2: 3, 6: 4 }[d[9]]; if (d[8] !== 8 || !ch || d[12]) throw new Error('PNG-Format nicht unterstützt'); }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), n = w * ch, out = new Uint8Array(n * h);
  for (let y = 0; y < h; y++) for (let x = 0, f = raw[y * (n + 1)]; x < n; x++) {
    const A = x >= ch ? out[y * n + x - ch] : 0, B = y ? out[(y - 1) * n + x] : 0, C = x >= ch && y ? out[(y - 1) * n + x - ch] : 0, q = A + B - C;
    const pa = Math.abs(q - A), pb = Math.abs(q - B), pc = Math.abs(q - C);
    out[y * n + x] = raw[y * (n + 1) + 1 + x] + [0, A, B, (A + B) >> 1, pa <= pb && pa <= pc ? A : pb <= pc ? B : C][f];
  }
  return (x, y) => { const i = (y * w + x) * ch; return out[i] * 256 + out[i + 1] + out[i + 2] / 256 - 32768; };
}
async function elevations(points) {
  const pos = points.map(([lon, lat]) => {
    const n = 2 ** Z, x = (lon + 180) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
    return { k: `${Z}/${Math.floor(x)}/${Math.floor(y)}`, px: Math.floor(x % 1 * 256), py: Math.floor(y % 1 * 256) };
  });
  const need = [...new Set(pos.map(p => p.k))].filter(k => !tiles.has(k));
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let k; (k = need.pop());) {
      tiles.set(k, decodePng(Buffer.from(await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`, {}, 'arrayBuffer'))));
    }
  }));
  return pos.map(p => tiles.get(p.k)(p.px, p.py));
}

const osm = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
  : await get('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'ski-app-build' }, body: new URLSearchParams({ data: QUERY }) });

const LIFT = /^(gondola|chair_lift|cable_car|t-bar|platter|drag_lift|mixed_lift|j-bar|rope_tow|magic_carpet)$/;
const DIFF = { novice: 'e', easy: 'e', intermediate: 'm', advanced: 's', expert: 's', extreme: 's', freeride: 'f' };
const features = [], tours = [], lifts = [];
const add = (geometry, properties) => { const f = { type: 'Feature', geometry, properties }; features.push(f); return f; };
const ways = osm.elements.filter(e => e.type === 'way' && e.geometry), done = new Set();

for (const rel of osm.elements.filter(e => e.type === 'relation' && e.tags?.['piste:type'])) {
  const t = rel.tags, members = (rel.members || []).filter(m => m.type === 'way' && m.geometry?.length > 1);
  if (!members.length) continue;
  const kind = /skitour/.test(t['piste:type']) ? 'tour' : 'piste';
  if (kind === 'piste' && t.type === 'site') continue;
  members.forEach(m => done.add(kind + m.ref));
  const f = add({ type: 'MultiLineString', coordinates: members.map(m => simplify(line(m.geometry))) }, { k: kind, d: DIFF[t['piste:difficulty']] || 'u', n: t.name || t['piste:name'] || t.ref });
  if (kind === 'tour') tours.push(f);
}
for (const w of ways) {
  const t = w.tags || {}, type = t['piste:type'] || '', g = w.geometry;
  if (LIFT.test(t.aerialway)) { lifts.push({ n: t.name, a: line([g[0]])[0], b: line([g.at(-1)])[0] }); add({ type: 'LineString', coordinates: simplify(line(g)) }, { k: 'lift', n: t.name }); continue; }
  const kind = /downhill/.test(type) ? 'piste' : /skitour/.test(type) ? 'tour' : type === 'sled' ? 'sled' : /nordic/.test(type) ? 'nordic' : null;
  if (!kind || done.has(kind + w.id)) continue;
  const closed = g.length > 3 && g[0].lat === g.at(-1).lat && g[0].lon === g.at(-1).lon;
  const area = closed && (t.area === 'yes' || (kind === 'piste' && t.area !== 'no'));
  const c = simplify(line(g));
  if (area && c.length < 4) continue;
  const f = add(area ? { type: 'Polygon', coordinates: [c] } : { type: 'LineString', coordinates: c }, { k: kind, d: DIFF[t['piste:difficulty']] || 'u', n: t['piste:name'] || t.name || t['piste:ref'] || t.ref });
  if (kind === 'tour') tours.push(f);
}
for (const h of osm.elements.filter(e => e.tags?.tourism === 'alpine_hut')) {
  const p = h.type === 'node' ? h : h.geometry?.[0] || (h.bounds && { lat: h.bounds.minlat, lon: h.bounds.minlon });
  if (p) add({ type: 'Point', coordinates: line([p])[0] }, { k: 'hut', n: h.tags.name, u: h.tags.website || h.tags['contact:website'] });
}

const liftEle = await elevations(lifts.flatMap(l => [l.a, l.b]));
lifts.forEach((l, i) => { l.ea = liftEle[2 * i]; l.eb = liftEle[2 * i + 1]; });
const resorts = RESORTS.map(([id, name, area, pass, lat, lon, radius, url, not]) => {
  const own = lifts.filter(l => km(l.a, [lon, lat]) < radius && !not?.test(l.n || ''));
  if (!own.length) throw new Error('Keine Lifte gefunden: ' + id);
  const ends = own.flatMap(l => [[l.a, l.ea], [l.b, l.eb]]).sort((x, y) => x[1] - y[1]);
  const lons = ends.map(e => e[0][0]), lats = ends.map(e => e[0][1]);
  const top = ends.at(-1);
  return { id, name, area, pass, url, base: Math.round(ends[0][1]), top: Math.round(top[1]), at: top[0], lifts: own.length, opens: OPENS[id], varies: VARIES.includes(id) || undefined, box: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] };
});

// Höhenbereich und Länge für Touren mit Namen oder mehr als 1 km
const big = tours.map(f => {
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates;
  f.properties.l = Math.round(parts.reduce((s, p) => s + p.slice(1).reduce((q, x, i) => q + km(p[i], x), 0), 0) * 10) / 10;
  const all = parts.flat(), step = Math.max(1, Math.floor(all.length / 12));
  return { f, s: all.filter((_, i) => i % step === 0 || i === all.length - 1) };
}).filter(x => x.f.properties.l > 0.3);
const te = await elevations(big.flatMap(x => x.s));
let o = 0;
for (const x of big) { const e = te.slice(o, o += x.s.length); x.f.properties.lo = Math.round(Math.min(...e)); x.f.properties.hi = Math.round(Math.max(...e)); }

const reg = await get('https://regions.avalanches.org/micro-regions/AT-08_micro-regions.geojson.json');
reg.features = reg.features.filter(f => f.properties.start_date === '2022-10-01' && !f.properties.end_date).map(f => ({ type: 'Feature', properties: { id: f.properties.id }, geometry: f.geometry }));
writeFileSync('data/regions.geojson', JSON.stringify({ type: 'FeatureCollection', features: reg.features }));
writeFileSync('data/ski.geojson', JSON.stringify({ type: 'FeatureCollection', features }));
writeFileSync('data/resorts.json', JSON.stringify(resorts, null, 1));
console.log(features.length, 'Objekte,', tours.length, 'Touren,', reg.features.length, 'Regionen');
for (const r of resorts) console.log(r.name.padEnd(26), r.pass.padEnd(3), r.base, r.top, r.lifts);
