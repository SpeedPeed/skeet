import * as maplibregl from '../vendor/maplibre-gl.mjs';
import { cached } from './store.js';
import { DEM, terraTile, sunImage } from './relief.js';

export const DANGER = ['#b9c4d2', '#ccff66', '#ffff00', '#ff9900', '#ff0000', '#1d1d1f'];
export const PISTE = { e: '#1767d2', m: '#d3222a', s: '#1c1c20', f: '#e07b00', u: '#7d8aa0' };
const SNOW = [[1, [214, 236, 255, 90]], [20, [150, 205, 250, 150]], [50, [80, 160, 240, 170]], [100, [40, 105, 220, 185]], [200, [70, 50, 180, 200]], [350, [110, 20, 140, 215]]];
const FRESH = [[2, [205, 240, 250, 110]], [10, [120, 205, 240, 160]], [25, [40, 135, 225, 185]], [50, [70, 50, 180, 205]], [80, [110, 20, 140, 220]]];
const EMPTY = { type: 'FeatureCollection', features: [] };

maplibregl.addProtocol('terra', terraTile);

const text = (size, extra = {}) => ({ 'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...extra });
const halo = { 'text-color': '#22314c', 'text-halo-color': '#ffffffdd', 'text-halo-width': 1.4 };
const ofm = (id, type, layer, rest) => ({ id, type, source: 'ofm', 'source-layer': layer, ...rest });
const kind = (k, ...more) => ['all', ['==', ['get', 'k'], k], ...more];
const width = (a, b) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, a, 16, b];
const diff = ['match', ['get', 'd'], 'e', PISTE.e, 'm', PISTE.m, 's', PISTE.s, 'f', PISTE.f, PISTE.u];

const terra = (mode, minzoom) => ({ type: 'raster', tiles: [`terra://${mode}/{z}/{x}/{y}?0`], tileSize: 256, minzoom, maxzoom: 13 });
const over = id => ({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.8, 'raster-fade-duration': 0 } });

const style = {
  version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    ofm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    dem: { type: 'raster-dem', tiles: [DEM], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'Gelände: Mapzen, data.gv.at' },
    shade: { type: 'raster-dem', tiles: [DEM], encoding: 'terrarium', tileSize: 256, maxzoom: 13 },
    slope: terra('slope', 10), danger: terra('danger', 10), best: terra('best', 9),
    ski: { type: 'geojson', data: 'data/ski.geojson' }, regions: { type: 'geojson', data: 'data/regions.geojson', promoteId: 'id' },
    resorts: { type: 'geojson', data: EMPTY }, stations: { type: 'geojson', data: EMPTY }, track: { type: 'geojson', data: EMPTY }, me: { type: 'geojson', data: EMPTY }, route: { type: 'geojson', data: EMPTY }, pins: { type: 'geojson', data: EMPTY }, friends: { type: 'geojson', data: EMPTY },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#f7f9fc' } },
    ofm('wood', 'fill', 'landcover', { filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#cfdcdc', 'fill-opacity': 0.75 } }),
    ofm('ice', 'fill', 'landcover', { filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': '#dcefff' } }),
    ofm('town', 'fill', 'landuse', { filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial']]], paint: { 'fill-color': '#e6e6ec' } }),
    { id: 'shade', type: 'hillshade', source: 'shade', paint: { 'hillshade-exaggeration': 0.42, 'hillshade-shadow-color': '#4b6a9b', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#8fa8cc' } },
    ofm('water', 'fill', 'water', { paint: { 'fill-color': '#a9cbe8' } }),
    ofm('river', 'line', 'waterway', { minzoom: 10, paint: { 'line-color': '#a9cbe8', 'line-width': width(0.5, 3) } }),
    { id: 'snow', type: 'raster', source: 'snow', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.8, 'raster-fade-duration': 0 } },
    over('slope'), over('danger'), over('best'), over('sun'),
    { id: 'region-fill', type: 'fill', source: 'regions', layout: { visibility: 'none' }, paint: { 'fill-color': '#b9c4d2', 'fill-opacity': 0.55 } },
    { id: 'region-line', type: 'line', source: 'regions', layout: { visibility: 'none' }, paint: { 'line-color': '#14213a', 'line-width': 1 } },
    ofm('border', 'line', 'boundary', { filter: ['==', ['get', 'admin_level'], 2], paint: { 'line-color': '#8b97ab', 'line-width': 1.2, 'line-dasharray': [4, 2] } }),
    ofm('path', 'line', 'transportation', { minzoom: 13, filter: ['in', ['get', 'class'], ['literal', ['path', 'track']]], paint: { 'line-color': '#b3bccb', 'line-width': 1 } }),
    ofm('road-case', 'line', 'transportation', { minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#b7c1d1', 'line-width': width(1.6, 11) } }),
    ofm('road', 'line', 'transportation', { minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': width(0.7, 8.5) } }),
    ofm('rail', 'line', 'transportation', { minzoom: 10, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#9aa6b8', 'line-width': 1.2 } }),
    ofm('house', 'fill', 'building', { minzoom: 14, paint: { 'fill-color': '#d9dde6' } }),
    { id: 'nordic', type: 'line', source: 'ski', filter: ['in', ['get', 'k'], ['literal', ['nordic', 'sled']]], layout: { visibility: 'none', 'line-cap': 'round' }, paint: { 'line-color': ['match', ['get', 'k'], 'sled', '#8a5a2b', '#0a8aa8'], 'line-width': width(1, 4) } },
    { id: 'piste-area', type: 'fill', source: 'ski', filter: kind('piste', ['==', ['geometry-type'], 'Polygon']), paint: { 'fill-color': diff, 'fill-opacity': 0.16 } },
    { id: 'piste-case', type: 'line', source: 'ski', filter: kind('piste', ['!=', ['geometry-type'], 'Polygon']), minzoom: 11, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': width(2.4, 9) } },
    { id: 'piste', type: 'line', source: 'ski', filter: kind('piste', ['!=', ['geometry-type'], 'Polygon'], ['!=', ['get', 'd'], 'f']), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': diff, 'line-width': width(1.1, 5.5) } },
    { id: 'piste-free', type: 'line', source: 'ski', filter: kind('piste', ['==', ['get', 'd'], 'f']), paint: { 'line-color': PISTE.f, 'line-width': width(1.1, 4), 'line-dasharray': [2, 1.4] } },
    { id: 'tour', type: 'line', source: 'ski', filter: kind('tour'), minzoom: 10, layout: { 'line-join': 'round' }, paint: { 'line-color': '#00796b', 'line-width': width(1.6, 5), 'line-dasharray': [2.5, 1.2] } },
    { id: 'lift', type: 'line', source: 'ski', filter: kind('lift'), minzoom: 10, paint: { 'line-color': '#14213a', 'line-width': width(0.8, 2.6) } },
    { id: 'route-case', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } },
    { id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 5 } },
    { id: 'track-case', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 7 } },
    { id: 'track', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 4, 'line-color': ['case', ['==', ['get', 'v'], -1], '#6b7c98', ['interpolate', ['linear'], ['get', 'v'], 0, '#ffa6d2', 0.5, '#d6127c', 1, '#4a0646']] } },
    { id: 'piste-name', type: 'symbol', source: 'ski', minzoom: 13, filter: ['in', ['get', 'k'], ['literal', ['piste', 'tour', 'lift']]], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 11 }, paint: { 'text-color': ['match', ['get', 'k'], 'tour', '#00594f', 'lift', '#14213a', diff], 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
    { id: 'hut', type: 'circle', source: 'ski', filter: kind('hut'), minzoom: 11, paint: { 'circle-radius': 4.5, 'circle-color': '#8a5a2b', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } },
    { id: 'hut-name', type: 'symbol', source: 'ski', filter: kind('hut'), minzoom: 13, layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 0.8], 'text-anchor': 'top' }, paint: { ...halo, 'text-color': '#6d441c' } },
    ofm('peak', 'symbol', 'mountain_peak', { minzoom: 11, filter: ['all', ['has', 'name'], ['has', 'ele']], layout: text(11, { 'text-field': ['concat', ['coalesce', ['get', 'name:de'], ['get', 'name'], ''], '\n', ['to-string', ['get', 'ele']], ' m'] }), paint: halo }),
    ofm('place', 'symbol', 'place', { filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village']]], layout: text(['interpolate', ['linear'], ['zoom'], 8, 11, 14, 15]), paint: halo }),
    { id: 'station', type: 'symbol', source: 'stations', layout: { visibility: 'none', 'text-field': ['get', 'hs'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#14213a', 'text-halo-color': '#fff', 'text-halo-width': 2.5 } },
    { id: 'resort-dot', type: 'circle', source: 'resorts', maxzoom: 12.5, paint: { 'circle-radius': 7, 'circle-color': '#14213a', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } },
    { id: 'resort', type: 'symbol', source: 'resorts', maxzoom: 12.5, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'symbol-sort-key': ['-', 0, ['get', 'lifts']] }, paint: { 'text-color': '#14213a', 'text-halo-color': '#fff', 'text-halo-width': 2 } },
    { id: 'pin', type: 'circle', source: 'pins', paint: { 'circle-radius': ['case', ['get', 'big'], 9, 5], 'circle-color': '#fff', 'circle-stroke-color': '#14213a', 'circle-stroke-width': ['case', ['get', 'big'], 5, 2.5] } },
    { id: 'friend', type: 'circle', source: 'friends', paint: { 'circle-radius': 15, 'circle-color': ['case', ['get', 'old'], '#64748f', ['get', 'c']], 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } },
    { id: 'friend-name', type: 'symbol', source: 'friends', layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-allow-overlap': true }, paint: { 'text-color': '#14213a', 'text-halo-color': '#fff', 'text-halo-width': 2 } },
    { id: 'friend-key', type: 'symbol', source: 'friends', layout: { 'text-field': ['get', 'k'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#fff' } },
    { id: 'me-ring', type: 'circle', source: 'me', paint: { 'circle-radius': 16, 'circle-color': '#d6127c', 'circle-opacity': 0.2 } },
    { id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#d6127c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } },
  ],
};
const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const BOX = [9.5, 46.8, 10.4, 47.65]; // W, S, O, N der Schnee-Ebene
const corners = [[BOX[0], BOX[3]], [BOX[2], BOX[3]], [BOX[2], BOX[1]], [BOX[0], BOX[1]]];
style.sources.snow = { type: 'image', url: BLANK, coordinates: corners }; style.sources.sun = { type: 'image', url: BLANK, coordinates: corners };

export let map;
let ready, painted;
export function initMap(resorts, onPick) {
  map = new maplibregl.Map({ container: 'map', style, center: [9.93, 47.08], zoom: 10.2, pitch: 50, maxPitch: 75, minZoom: 7, maxZoom: 17, attributionControl: false, maxTileCacheSize: 200 });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Pisten: OpenStreetMap, Schnee: GeoSphere Austria (CC BY 4.0), Wetter: Open-Meteo.com, Lawinen: LWD Vorarlberg' }), 'top-left');
  ready = new Promise(ok => map.once('style.load', ok));
  painted = new Promise(ok => { map.once('load', ok); setTimeout(ok, 8000); });
  ready.then(() => {
    document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    set3d(true);
    map.getSource('resorts').setData({ type: 'FeatureCollection', features: resorts.map(r => ({ type: 'Feature', geometry: { type: 'Point', coordinates: r.at }, properties: { id: r.id, name: r.name, lifts: r.lifts } })) });
  });
  map.on('click', e => {
    const b = 9, has = ['friend', 'resort-dot', 'resort', 'station', 'hut', 'lift', 'tour', 'piste', 'piste-free', 'region-fill'].filter(l => map.getLayer(l));
    const f = map.queryRenderedFeatures([[e.point.x - b, e.point.y - b], [e.point.x + b, e.point.y + b]], { layers: has });
    // Regionen nur direkt unter dem Finger werten
    const hit = f.find(q => q.layer.id !== 'region-fill') || map.queryRenderedFeatures(e.point, { layers: ['region-fill'] })[0];
    onPick(hit, e.lngLat);
  });
  return ready;
}
export const set3d = on => { map.setTerrain(on ? { source: 'dem', exaggeration: 1.15 } : null); map.easeTo({ pitch: on ? 50 : 0, bearing: on ? map.getBearing() : 0 }); };
const show = (ids, on) => ids.forEach(id => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
export async function setLayers(o, avalanche) {
  await ready;
  show(['snow', 'station'], !avalanche && (o.over === 'depth' || o.over === 'fresh'));
  for (const id of ['slope', 'danger', 'best', 'sun']) show([id], !avalanche && o.over === id);
  show(['region-fill', 'region-line'], avalanche);
  show(['piste', 'piste-case', 'piste-area', 'piste-free', 'lift'], o.piste && !avalanche);
  show(['tour'], o.tour); show(['nordic'], o.nordic && !avalanche); show(['hut', 'hut-name'], o.hut);
  show(['resort', 'resort-dot'], !avalanche);
}
export async function colourRegions(levels, selected) {
  await ready;
  const pairs = Object.entries(levels).flatMap(([id, l]) => [id, DANGER[l]]);
  map.setPaintProperty('region-fill', 'fill-color', pairs.length ? ['match', ['get', 'id'], ...pairs, DANGER[0]] : DANGER[0]);
  map.setPaintProperty('region-line', 'line-width', ['case', ['==', ['get', 'id'], selected || ''], 4, 1]);
}
export async function hideMe() { await ready; map.getSource('me').setData(EMPTY); }
export async function setMe(lon, lat) { await ready; map.getSource('me').setData({ type: 'Point', coordinates: [lon, lat] }); }

/** Spur nach Tempo gefärbt, Lifte grau. bis zu ca. 4000 Teilstücke. */
export async function showTrack(a) {
  await ready;
  if (!a || a.points.length < 2) return map.getSource('track').setData(EMPTY);
  const lift = new Uint8Array(a.points.length); a.segments.forEach(s => { if (s.type === 'lift') lift.fill(1, s.a, s.b); });
  const step = Math.max(1, Math.ceil(a.points.length / 4000)), features = [];
  for (let i = 0; i < a.points.length - 1; i += step) {
    const j = Math.min(i + step, a.points.length - 1);
    features.push({ type: 'Feature', properties: { v: lift[i] ? -1 : a.v[i] / (a.stats.max || 1) }, geometry: { type: 'LineString', coordinates: a.points.slice(i, j + 1).map(p => [p[1], p[2]]) } });
  }
  map.getSource('track').setData({ type: 'FeatureCollection', features });
}
/** Route, nach Hangneigung gefärbt. */
export const steepColour = d => d >= 40 ? '#c8143c' : d >= 35 ? '#f06e00' : d >= 30 ? '#e0b000' : '#14213a';
export async function showRoute(p) {
  await ready; const f = [];
  for (let i = 1; p && i < p.length; i++) {
    const c = steepColour(Math.max(p[i - 1][3] ?? 0, p[i][3] ?? 0)), last = f.at(-1);
    if (last?.properties.c === c) last.geometry.coordinates.push(p[i].slice(0, 2));
    else f.push({ type: 'Feature', properties: { c }, geometry: { type: 'LineString', coordinates: [p[i - 1].slice(0, 2), p[i].slice(0, 2)] } });
  }
  map.getSource('route').setData({ type: 'FeatureCollection', features: f });
}
export async function showPins(list, big = false) { await ready; map.getSource('pins').setData({ type: 'FeatureCollection', features: list.map(q => ({ type: 'Feature', properties: { big }, geometry: { type: 'Point', coordinates: q.slice(0, 2) } })) }); }
export async function showFriends(list) { await ready; map.getSource('friends').setData({ type: 'FeatureCollection', features: list.map(({ at, ...properties }) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: at } })) }); }
let stamp = 0;
/** Rechnet die Ebene neu, wenn sich Bericht oder Schneedaten geändert haben. */
export async function refresh(mode) { await ready; map.getSource(mode).setTiles([`terra://${mode}/{z}/{x}/{y}?${++stamp}`]); }
export async function paintSun(ms) {
  await ready; const c = map.getCenter(), s = await sunImage([c.lng, c.lat], map.getZoom(), ms);
  map.getSource('sun').updateImage(s); return s;
}

/** Zeigt einen Ausschnitt. cover = Anteil des Bildschirms, den ein Blatt unten verdeckt. */
export async function frame([w, s, e, n], cover = 0, flat = false) {
  await ready;
  // Ausschnitt flach berechnen: mit Neigung zoomt MapLibre viel zu weit heraus.
  const cam = map.cameraForBounds([[w, s], [e, n]], { padding: { top: 60, left: innerWidth < 760 ? 30 : 450, right: 30, bottom: 30 + innerHeight * cover }, maxZoom: 15, pitch: 0, bearing: 0 });
  map.easeTo({ ...cam, bearing: 0, pitch: map.getTerrain() && !flat ? 45 : 0, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900 });
}

const iso = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
let grid;
/** Schneehöhe aus SNOWGRID, letzter Tag und 48 h davor. */
export function snowGrid() {
  return grid ??= (async () => {
    const { data, stale } = await cached(`https://dataset.api.hub.geosphere.at/v1/grid/historical/snowgrid_cl-v2-1d-1km?parameters=snow_depth&start=${iso(-4)}T00:00&end=${iso(-1)}T00:00&bbox=46.8,9.5,47.65,10.4&output_format=geojson`, 180);
    const n = data.timestamps.length, cells = [];
    for (const f of data.features) {
      const v = f.properties.parameters.snow_depth.data, now = v[n - 1];
      if (now != null) cells.push([...f.geometry.coordinates, now * 100, Math.max(0, now - (v[Math.max(0, n - 3)] ?? now)) * 100]);
    }
    if (!cells.length) throw new Error('Keine Schneedaten');
    return { cells, date: data.timestamps[n - 1].slice(0, 10), stale };
  })().catch(e => { grid = null; throw e; });
}
export function depthAt(g, [lon, lat]) {
  let best = 1.2, v = null;
  for (const c of g.cells) { const d = Math.hypot((c[0] - lon) * 75.6, (c[1] - lat) * 111.2); if (d < best) { best = d; v = c[2]; } }
  return v;
}
const W = 180, H = 252;
/** Glattes Raster aus den 1-km-Zellen. col 2 = Schneehöhe, 3 = Neuschnee. NaN = keine Daten. */
function field(g, col) {
  const val = new Float32Array(W * H), wt = new Float32Array(W * H);
  for (const c of g.cells) {
    const x = (c[0] - BOX[0]) / (BOX[2] - BOX[0]) * W, y = (BOX[3] - c[1]) / (BOX[3] - BOX[1]) * H;
    for (let j = Math.floor(y) - 4; j <= y + 4; j++) for (let i = Math.floor(x) - 4; i <= x + 4; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const w = Math.exp(-((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2) / 3); val[j * W + i] += w * c[col]; wt[j * W + i] += w;
    }
  }
  return val.map((v, i) => wt[i] < 0.3 ? NaN : v / wt[i]);
}
/** Liefert eine Funktion (lon, lat) => Schneehöhe in cm oder null. */
export function snowAt(g) {
  const f = field(g, 2);
  return (lon, lat) => {
    const x = (lon - BOX[0]) / (BOX[2] - BOX[0]) * W - 0.5, y = (BOX[3] - lat) / (BOX[3] - BOX[1]) * H - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * W + i;
    if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return null;
    const d = (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + W] * (1 - u) + f[k + W + 1] * u) * v; return Number.isNaN(d) ? null : d;
  };
}
export async function paintSnow(what) {
  const g = await snowGrid(); await ready; await painted;
  const f = field(g, what === 'fresh' ? 3 : 2), ramp = what === 'fresh' ? FRESH : SNOW;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = cv.getContext('2d'), img = ctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const v = f[i]; if (!(v >= ramp[0][0])) continue;
    let k = 1; while (k < ramp.length - 1 && v > ramp[k][0]) k++;
    const [a, p] = ramp[k - 1], [b, q] = ramp[k], t = Math.min(1, (v - a) / (b - a));
    for (let c = 0; c < 4; c++) img.data[4 * i + c] = p[c] + (q[c] - p[c]) * t;
  }
  ctx.putImageData(img, 0, 0);
  map.getSource('snow').updateImage({ url: cv.toDataURL(), coordinates: corners });
  return { date: g.date, stops: ramp.map(([v, c]) => [v, `rgb(${c.slice(0, 3)})`]) };
}
let stationJob;
/** Gemessene Schneehöhen: GeoSphere (TAWES) und LWD Tirol. */
export function stations() {
  return stationJob ??= (async () => {
    const T = { 11301: ['Alberschwende', 715], 11108: ['Gaschurn', 985], 11307: ['Langen am Arlberg', 1221], 11187: ['Mittelberg', 1204], 11303: ['Schoppernau', 839], 11306: ['Schröcken', 1244], 11100: ['Sulzberg', 1016], 11308: ['Warth', 1478], 11304: ['Brand', 1029], 11251: ['Laterns-Gapfohl', 1559] };
    const jobs = await Promise.allSettled([
      cached(`https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min?parameters=SCHNEE&station_ids=${Object.keys(T)}`, 30),
      cached('https://static.avalanche.report/weather_stations/linea.geojson', 30)]);
    const out = [], fresh = t => Date.now() - Date.parse(t) < 864e5;
    const [a, b] = jobs.map(j => j.value?.data);
    if (a && fresh(a.timestamps.at(-1))) for (const f of a.features) { const v = f.properties.parameters.SCHNEE.data.at(-1), t = T[f.properties.station]; if (v != null && t) out.push({ name: t[0], alt: t[1], at: f.geometry.coordinates.slice(0, 2), hs: Math.round(v) }); }
    if (b) for (const f of b.features) { const [x, y, z] = f.geometry.coordinates, p = f.properties; if (p.HS != null && x > 9.5 && x < 10.4 && y > 46.8 && y < 47.65 && fresh(p.date)) out.push({ name: p.name, alt: Math.round(z), at: [x, y], hs: Math.round(p.HS * 100) }); }
    await ready;
    map.getSource('stations').setData({ type: 'FeatureCollection', features: out.map(s => ({ type: 'Feature', geometry: { type: 'Point', coordinates: s.at }, properties: { name: s.name, alt: s.alt, hs: String(s.hs) } })) });
    return out;
  })().catch(e => { stationJob = null; throw e; });
}

/** Lädt alle Kacheln eines Gebiets. Der Service Worker legt sie im Speicher ab. */
export async function saveOffline([w, s, e, n], progress) {
  const { tiles } = await (await fetch('https://tiles.openfreemap.org/planet')).json(), urls = [];
  const X = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), Y = (lat, z) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
  const m = 0.02;
  for (let z = 8; z <= 14; z++) for (let x = X(w - m, z); x <= X(e + m, z); x++) for (let y = Y(n + m, z); y <= Y(s - m, z); y++)
    for (const t of z < 14 ? [tiles[0], DEM] : [tiles[0]]) urls.push(t.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  for (const font of ['Noto Sans Regular', 'Noto Sans Bold']) for (const r of ['0-255', '256-511']) urls.push(`https://tiles.openfreemap.org/fonts/${encodeURIComponent(font)}/${r}.pbf`);
  let done = 0, failed = 0; const all = urls.length;
  await Promise.all(Array.from({ length: 6 }, async () => { for (let u; (u = urls.pop());) { try { const r = await fetch(u); if (!r.ok) failed++; await r.arrayBuffer(); } catch { failed++; } progress(++done / all); } }));
  if (failed > all * 0.05) throw new Error('unvollständig');
}
