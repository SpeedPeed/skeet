// Rechnen mit Gelände, Sonne und Routen. Ohne Browser, damit es testbar bleibt.
// Winkel in Grad, Richtungen im Uhrzeigersinn ab Nord. Ein Routenpunkt ist [lon, lat, Höhe, Hangneigung, Hangrichtung].
const R = Math.PI / 180;
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const dist = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] + b[1]) / 2 * R), b[1] - a[1]) * R * 6371000;
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const DIR_DE = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
export const octant = asp => Math.round(((asp % 360) + 360) % 360 / 45) % 8;

/** Sonnenstand (Näherung, Fehler unter 0,5 Grad). */
export function sun(ms, lon, lat) {
  const d = ms / 864e5 + 2440587.5 - 2451545, M = (357.5291 + 0.98560028 * d) * R;
  const L = M + (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M) + 102.9372 + 180) * R, e = 23.4397 * R;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  const H = (280.16 + 360.9856235 * d + lon) * R - ra, p = lat * R;
  return { alt: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)) / R,
    az: (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(p) - Math.tan(dec) * Math.cos(p)) / R + 540) % 360 };
}
/** Anteil der Sonne, der auf den Hang trifft: 1 = senkrecht, 0 oder weniger = Eigenschatten. */
export const incidence = (s, deg, asp) => Math.sin(s.alt * R) * Math.cos(deg * R) + Math.cos(s.alt * R) * Math.sin(deg * R) * Math.cos((s.az - asp) * R);
/** Sonnenstunden eines Tages auf dem Hang, gewichtet nach Einfallswinkel. Schatten von Nachbarbergen fehlt. */
export function sunDose(day, deg, asp, lon = 9.95, lat = 47.1) {
  const t0 = Date.parse(day + 'T00:00Z'); let sum = 0;
  for (let h = 5; h < 20; h += 0.5) { const s = sun(t0 + h * 36e5, lon, lat); if (s.alt > 5) sum += Math.max(0, incidence(s, deg, asp)) / 2; }
  return sum;
}

/** Neigung und Richtung aus einem Höhenraster. m = Meter pro Pixel. */
export function slopes(h, w, H, m) {
  const deg = new Float32Array(w * H), asp = new Float32Array(w * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) {
    const l = Math.max(0, i - 1), q = Math.min(w - 1, i + 1), o = Math.max(0, j - 1), u = Math.min(H - 1, j + 1), k = j * w + i;
    const dx = (h[j * w + q] - h[j * w + l]) / ((q - l) * m), dy = (h[u * w + i] - h[o * w + i]) / ((u - o) * m);
    deg[k] = Math.atan(Math.hypot(dx, dy)) / R; asp[k] = (Math.atan2(-dx, dy) / R + 360) % 360;
  }
  return { deg, asp };
}

/* ---------- Lawinenbericht ---------- */
const PROBLEM = { new_snow: 'Neuschnee', wind_slab: 'Triebschnee', persistent_weak_layers: 'Altschnee', wet_snow: 'Nassschnee', gliding_snow: 'Gleitschnee', cornices: 'Wechten' };
const LEVEL = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
const bound = (v, none) => v == null ? none : v === 'treeline' ? 1800 : Number.isFinite(+v) ? +v : none; // Waldgrenze in Vorarlberg grob 1800 m
/** Macht aus einem Bericht die Teile, die sich im Gelände abgleichen lassen. */
export const reportZones = b => ({
  level: Math.max(0, ...(b.dangerRatings || []).map(r => LEVEL[r.mainValue] ?? 0)),
  problems: (b.avalancheProblems || []).filter(p => PROBLEM[p.problemType]).map(p => ({
    name: PROBLEM[p.problemType], lo: bound(p.elevation?.lowerBound, 0), hi: bound(p.elevation?.upperBound, 9999),
    dirs: p.aspects?.length ? DIRS.map(d => p.aspects.includes(d)) : Array(8).fill(true),
  })),
});
/** Namen der Lawinenprobleme, die der Bericht für diesen Hang nennt. Unter 30 Grad immer leer. */
export const inReport = (zones, deg, asp, ele) => !zones || deg < 30 ? [] : zones.problems.filter(p => ele >= p.lo && ele <= p.hi && p.dirs[octant(asp)]).map(p => p.name);

/* ---------- Schneequalität eines Hangs ---------- */
/** x: { depth cm, fresh cm 48 h, t Höchsttemperatur °C am Hang, gust km/h, dose Sonnenstunden, ele m }. Ergebnis 0 bis 100. */
export function slopeScore(x) {
  if (x.depth < 25) return 0;
  const warm = clamp((x.t + 6) / 10), firn = x.fresh < 5 && x.t > 1;
  // Kalter Schnee bleibt im Schatten gut. Ohne Neuschnee und bei Wärme gibt es Firn, dann hilft Sonne.
  const keep = firn ? clamp(x.dose / 6) : 1 - clamp(x.dose / 5) * (0.35 + 0.65 * warm) - 0.3 * warm;
  const wind = clamp((x.gust - 35) / 45) * clamp((x.ele - 1600) / 800);
  return clamp(x.depth / 90) * 30 + clamp(x.fresh / 25) * 30 + clamp(keep) * 28 + (1 - wind) * 12;
}

/* ---------- Routen ---------- */
/** Verdichtet eine Linie auf Punkte mit höchstens step Metern Abstand. */
export function resample(line, step = 30) {
  const out = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const n = Math.max(1, Math.ceil(dist(line[i - 1], line[i]) / step));
    for (let k = 1; k <= n; k++) out.push([0, 1].map(c => line[i - 1][c] + (line[i][c] - line[i - 1][c]) * k / n));
  }
  return out;
}
/** Vereinfacht eine Linie (Douglas-Peucker), tol in Metern. */
export function simplify(p, tol = 5) {
  if (p.length < 3) return p;
  const a = p[0], c = Math.cos(a[1] * R), xy = q => [(q[0] - a[0]) * c * R * 6371000, (q[1] - a[1]) * R * 6371000], [dx, dy] = xy(p.at(-1)), L = dx * dx + dy * dy;
  let max = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const [x, y] = xy(p[i]), t = L ? clamp((x * dx + y * dy) / L) : 0, d = Math.hypot(x - t * dx, y - t * dy); if (d > max) { max = d; at = i; } }
  return max < tol ? [a, p.at(-1)] : [...simplify(p.slice(0, at + 1), tol).slice(0, -1), ...simplify(p.slice(at), tol)];
}
/** Kennzahlen einer Route. Aufstiege unter 8 m gelten als Rauschen. */
export function routeStats(p, zones) {
  const cum = [0], upTo = [0]; let up = 0, down = 0, ref = p[0][2], top = 0, max = 0;
  for (let i = 1; i < p.length; i++) {
    cum[i] = cum[i - 1] + dist(p[i - 1], p[i]);
    const d = p[i][2] - ref; if (d > 8) { up += d; ref = p[i][2]; } else if (d < -8) { down -= d; ref = p[i][2]; }
    upTo[i] = up; if (p[i][2] > p[top][2]) top = i;
  }
  // Start oben, etwa eine Querung: dann zählt der Aufstieg bis zum Ende statt bis zum höchsten Punkt
  const hi = p[top][2]; if (upTo[top] < up / 2) top = p.length - 1;
  const steep = []; let cur = null;
  p.forEach((q, i) => {
    max = Math.max(max, q[3]);
    if (q[3] < 30) return;
    if (cur && cum[i] - cum[cur.b] < 60) cur.b = i; else steep.push(cur = { a: i, b: i, deg: 0, dirs: new Set(), names: new Set() });
    cur.deg = Math.max(cur.deg, q[3]); cur.dirs.add(octant(q[4])); inReport(zones, q[3], q[4], q[2]).forEach(n => cur.names.add(n));
  });
  return { cum, upTo, up, down, top, max, steep, dist: cum.at(-1), lo: Math.min(...p.map(q => q[2])), hi, climb: upTo[top], climbDist: cum[top] };
}
/** Gehzeit in Stunden: der größere Teil zählt ganz, der kleinere halb. pace = Höhenmeter pro Stunde. */
export const walkTime = (climb, meters, pace) => { const a = climb / pace, b = meters / 4000; return Math.max(a, b) + Math.min(a, b) / 2; };
/** Wo auf der Route bin ich? last = Fortschritt in m, damit Hin- und Rückweg auf derselben Linie nicht springen. */
export function progress(p, cum, at, last = 0) {
  const c = Math.cos(at[1] * R) * R * 6371000, k = R * 6371000, scan = (from, to) => {
    let best = null;
    for (let i = 1; i < p.length; i++) {
      if (cum[i] < from || cum[i - 1] > to) continue;
      const x = (at[0] - p[i - 1][0]) * c, y = (at[1] - p[i - 1][1]) * k, dx = (p[i][0] - p[i - 1][0]) * c, dy = (p[i][1] - p[i - 1][1]) * k, L = dx * dx + dy * dy;
      const t = L ? clamp((x * dx + y * dy) / L) : 0, off = Math.hypot(x - t * dx, y - t * dy), m = cum[i - 1] + (cum[i] - cum[i - 1]) * t;
      const cost = off + (m < last ? Math.min(20, (last - m) * 0.3) : (m - last) * 0.01);
      if (!best || cost < best.cost) best = { i, off, m, cost };
    }
    return best;
  };
  const near = scan(last - 300, last + 800);
  return near && near.off < 80 ? near : scan(-1, Infinity);
}
/** Kurzform einer Linie für Links: Differenzen zur Basis 36. */
export function encode(line) {
  let x = 0, y = 0;
  return line.map(q => { const a = Math.round(q[0] * 1e5), b = Math.round(q[1] * 1e5), s = `${(a - x).toString(36)}.${(b - y).toString(36)}`; x = a; y = b; return s; }).join('.');
}
export function decode(text) {
  const n = String(text).split('.').map(s => /^-?[0-9a-z]{1,8}$/.test(s) ? parseInt(s, 36) : NaN), out = []; let x = 0, y = 0;
  if (n.length < 4 || n.length % 2 || n.length > 4000 || n.some(Number.isNaN)) return null;
  for (let i = 0; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; if (Math.abs(x) > 18e6 || Math.abs(y) > 85e5) return null; out.push([x / 1e5, y / 1e5]); }
  return out;
}
export { dist };
