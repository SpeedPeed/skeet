import { appendLive, livePoints, clearLive, pref } from './store.js';

export const rec = { on: false, points: [], error: null, waiting: true };
const app = window.SkeetApp; // nur in der App für Android und iPhone: GPS-Dienst, der auch bei gesperrtem Handy läuft
let from = 0, buf = [], watch, wake, timer, notify = () => {}, hiddenAt = 0;
export const onRec = fn => { notify = fn; };

async function keepAwake() {
  try { wake = await navigator.wakeLock?.request('screen'); rec.awake = !!wake; wake?.addEventListener('release', () => { rec.awake = false; }); } catch { rec.awake = false; }
}
async function flush() {
  if (!buf.length) return;
  const out = buf; buf = [];
  try { await appendLive(out); } catch { buf = out.concat(buf); rec.error = 'Der Speicher ist voll. Beende die Aufnahme, um sie zu sichern.'; notify(); }
}
function fix({ coords: c, timestamp }) {
  rec.error = null;
  // Safari lieferte zeitweise Zeitstempel mit anderem Nullpunkt.
  const t = Math.abs(timestamp - Date.now()) < 6e5 ? timestamp : Date.now();
  if (c.accuracy > 100 || t <= (rec.points.at(-1)?.[0] ?? 0)) return;
  rec.waiting = false;
  const p = [t, +c.longitude.toFixed(6), +c.latitude.toFixed(6), c.altitude, c.speed, Math.round(c.accuracy)];
  rec.points.push(p); buf.push(p); notify();
}
function fail(e) {
  rec.error = e.code === 1 ? 'Skeet darf deinen Standort nicht lesen. Erlaube ihn in den Einstellungen des Browsers.' : 'Kein GPS-Signal. Die Aufnahme läuft weiter, sobald ein Signal da ist.';
  notify();
}
/** Holt neue Punkte aus der Datei des GPS-Dienstes. */
function pull() {
  if (!rec.on) return;
  for (let r; (r = JSON.parse(app.read(from))).p.length; from = r.to) for (const p of r.p) if (p[5] <= 100 && p[0] > (rec.points.at(-1)?.[0] ?? 0)) { rec.points.push(p); rec.waiting = false; }
  rec.error = { erlaubnis: 'Skeet braucht den genauen Standort. Erlaube ihn in den Einstellungen des Handys und starte die Aufnahme neu.', gps: 'Der Standort ist ausgeschaltet. Schalte ihn in den Einstellungen des Handys ein.', voll: 'Der Speicher ist voll. Beende die Aufnahme, um sie zu sichern.', start: 'Das Handy hat die Aufnahme nicht gestartet. Beende sie und starte neu.' }[app.problem()] || null;
  notify();
}
if (app) { addEventListener('skeettick', pull); document.addEventListener('visibilitychange', () => document.hidden || pull()); }
function runApp(fresh) {
  rec.on = true; rec.waiting = true; from = 0; if (!fresh) pull();
  const last = rec.points.at(-1)?.[0]; if (last && !app.running() && Date.now() - last > 30000) rec.gap = Date.now() - last;
  app.start(fresh); timer = setInterval(pull, 1000); notify();
}
function run() {
  rec.on = true; rec.waiting = !rec.points.length;
  watch = navigator.geolocation.watchPosition(fix, fail, { enableHighAccuracy: true, maximumAge: 0 });
  timer = setInterval(flush, 10000);
  keepAwake(); navigator.storage?.persist?.(); notify();
}
export function start() { rec.on = true; rec.points = []; rec.gap = 0; rec.error = null; pref('rec', true); if (app) return runApp(true); clearLive().catch(() => {}).then(run); }
export async function resume() { if (pref('rec')) { if (app) { runApp(false); return true; } rec.points = await livePoints(); run(); return true; } }
export async function halt() {
  if (app) { pull(); clearInterval(timer); app.stop(); rec.on = false; pref('rec', false); return notify(); }
  navigator.geolocation.clearWatch(watch); clearInterval(timer); wake?.release(); await flush();
  rec.on = false; pref('rec', false); notify();
}
document.addEventListener('visibilitychange', () => {
  if (!rec.on || app) return;
  if (document.hidden) { hiddenAt = Date.now(); flush(); return; }
  keepAwake();
  const last = rec.points.at(-1)?.[0] || Date.now();
  if (hiddenAt && Date.now() - last > 30000) { rec.gap = Date.now() - last; notify(); }
});
addEventListener('pagehide', flush);
