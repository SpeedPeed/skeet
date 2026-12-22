// Auswertung einer Aufnahme. Ein Punkt ist [Zeit ms, lon, lat, Höhe m|null, Tempo m/s|null, Genauigkeit m].
const LEG = 20;          // Höhenwechsel in m, ab dem ein neuer Abschnitt beginnt (GPS-Rauschen liegt darunter)
const LIFT_RATE = 0.35;  // m Höhe pro s: schneller steigt niemand zu Fuß, auch Schlepplifte liegen darüber
const GAP = 30_000;      // Lücke in ms, ab der kein Tempo mehr berechnet wird
const V_MAX = 45;        // m/s, darüber ist es ein GPS-Fehler

const RAD = Math.PI / 180;
export function metres(a, b) {
  const x = (b[1] - a[1]) * Math.cos((a[2] + b[2]) / 2 * RAD), y = b[2] - a[2];
  return Math.hypot(x, y) * RAD * 6371000;
}

function smoothAltitude(p) {
  const out = new Array(p.length).fill(null);
  let lo = 0, hi = 0, sum = 0, n = 0;
  for (let i = 0; i < p.length; i++) {
    while (hi < p.length && p[hi][0] <= p[i][0] + 8000) { if (p[hi][3] != null) { sum += p[hi][3]; n++; } hi++; }
    while (p[lo][0] < p[i][0] - 8000) { if (p[lo][3] != null) { sum -= p[lo][3]; n--; } lo++; }
    out[i] = n ? sum / n : out[i - 1] ?? null;
  }
  return out;
}

function speeds(p) {
  const raw = p.map((q, i) => {
    if (q[4] != null && q[4] >= 0) return q[5] <= 25 ? q[4] : 0;
    let j = i;
    while (j > 0 && q[0] - p[j][0] < 3000) j--;
    const dt = q[0] - p[j][0];
    return dt >= 1000 && dt <= GAP ? metres(p[j], q) / dt * 1000 : 0;
  }).map(v => v <= V_MAX ? v : 0);
  // Der Median über 5 Punkte entfernt einzelne Ausreißer.
  return raw.map((_, i) => { const w = raw.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b); return w[w.length >> 1]; });
}

function legs(alt) {
  const cuts = [];
  let dir = 0, lo = 0, hi = 0, start = alt.findIndex(a => a != null);
  if (start < 0) return cuts;
  lo = hi = start;
  for (let i = start; i < alt.length; i++) {
    if (alt[i] > alt[hi]) hi = i;
    if (alt[i] < alt[lo]) lo = i;
    if (dir <= 0 && alt[i] - alt[lo] > LEG) { if (lo > start) cuts.push([start, lo, dir]); start = lo; dir = 1; hi = i; }
    else if (dir >= 0 && alt[hi] - alt[i] > LEG) { if (hi > start) cuts.push([start, hi, dir]); start = hi; dir = -1; lo = i; }
  }
  if (dir) cuts.push([start, dir > 0 ? hi : lo, dir]);
  return cuts.filter(c => c[2]);
}

// Steigrate im mittleren Teil. So zählen die Wartezeiten am Anfang und am Ende nicht mit.
function climbRate(p, alt, a, b) {
  const h = alt[b] - alt[a];
  let i = a, j = b;
  while (alt[i] < alt[a] + h * 0.2) i++;
  while (alt[j] > alt[a] + h * 0.8) j--;
  return p[j][0] > p[i][0] ? (alt[j] - alt[i]) / (p[j][0] - p[i][0]) * 1000 : 0;
}

export function analyse(points) {
  const p = points.filter((q, i) => q[5] <= 60 && (i === 0 || q[0] > points[i - 1][0]));
  const alt = smoothAltitude(p), v = speeds(p);
  const cum = [0];
  let anchor = 0, moving = 0;
  for (let i = 1; i < p.length; i++) {
    const d = metres(p[anchor], p[i]);
    if (d > Math.max(6, p[i][5] / 2)) { cum[i] = cum[i - 1] + d; anchor = i; } else cum[i] = cum[i - 1];
    const dt = p[i][0] - p[i - 1][0];
    if (dt <= GAP && v[i] > 0.8) moving += dt;
  }
  const segments = legs(alt).map(([a, b, dir]) => {
    let max = 0;
    for (let i = a; i <= b; i++) if (v[i] > max) max = v[i];
    // shortcut: Talfahrt mit der Gondel zählt als Abfahrt; bei Bedarf mit den Lifttrassen aus ski.geojson abgleichen
    return { type: dir < 0 ? 'run' : climbRate(p, alt, a, b) > LIFT_RATE ? 'lift' : 'climb', a, b, t0: p[a][0], t1: p[b][0], dist: cum[b] - cum[a], height: Math.abs(alt[b] - alt[a]), max };
  });
  const total = (type, key) => segments.filter(s => s.type === type).reduce((n, s) => n + s[key], 0);
  const runs = segments.filter(s => s.type === 'run');
  return {
    points: p, alt, v, cum, segments,
    stats: {
      runs: runs.length, lifts: segments.filter(s => s.type === 'lift').length,
      down: total('run', 'height'), climbed: total('climb', 'height'), lifted: total('lift', 'height'),
      dist: cum.at(-1) || 0, runDist: total('run', 'dist'),
      // Tempo im Lift zählt nicht. Ohne Höhendaten gilt die ganze Spur.
      max: segments.length ? Math.max(0, ...segments.filter(s => s.type !== 'lift').map(s => s.max)) : v.reduce((m, x) => Math.max(m, x), 0),
      moving, time: p.length ? p.at(-1)[0] - p[0][0] : 0,
      hi: alt.reduce((m, x) => x != null && x > m ? x : m, -Infinity),
    },
  };
}

const x = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
export function toGpx(name, points) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Skeet" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${x(name)}</name><trkseg>\n` +
    points.map(q => `<trkpt lat="${q[2]}" lon="${q[1]}">${q[3] == null ? '' : `<ele>${q[3].toFixed(1)}</ele>`}<time>${new Date(q[0]).toISOString()}</time></trkpt>`).join('\n') +
    '\n</trkseg></trk></gpx>';
}
export function fromGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const val = (el, tag) => el.getElementsByTagNameNS('*', tag)[0]?.textContent;
  const pts = [...doc.getElementsByTagNameNS('*', 'trkpt')].map(el => {
    const ele = parseFloat(val(el, 'ele'));
    return [Date.parse(val(el, 'time')), +el.getAttribute('lon'), +el.getAttribute('lat'), Number.isFinite(ele) ? ele : null, null, 5];
  }).filter(q => Number.isFinite(q[0]) && Math.abs(q[2]) <= 90 && Math.abs(q[1]) <= 180);
  return pts.sort((a, b) => a[0] - b[0]);
}
