import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, toGpx } from '../js/track.js';

let seed = 1;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
// Baut eine Spur mit 1 Punkt pro Sekunde. Teile: [Sekunden, m/s waagrecht, m/s senkrecht]
function track(parts, { doppler = true, noise = 4 } = {}) {
  let t = 1.77e12, lat = 47.05, alt = 1500, pts = [], dir = 1;
  for (const [s, vh, vz] of parts) {
    dir = -dir;
    for (let i = 0; i < s; i++) { t += 1000; lat += dir * vh / 111195; alt += vz; pts.push([t, 9.98 + rnd() * noise / 1e5, lat + rnd() * noise / 1e5, alt + rnd() * noise * 2, doppler ? Math.hypot(vh, vz) : null, 8]); }
  }
  return pts;
}
const day = [[300, 0, 0], [400, 4, 1.2], [60, 0, 0], [120, 14, -4], [200, 0, 0], [400, 4, 1.2], [120, 14, -4]];
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} statt ${b}`);

test('trennt Lift und Abfahrt', () => {
  const { segments, stats } = analyse(track(day));
  assert.deepEqual(segments.map(s => s.type), ['lift', 'run', 'lift', 'run']);
  near(stats.down, 960, 30); near(stats.lifted, 960, 30);
  assert.equal(stats.climbed, 0);
  near(stats.max, 14.56, 0.5);
});
test('erkennt eine Skitour mit Pause als Aufstieg', () => {
  const { segments, stats } = analyse(track([[2400, 0.9, 0.12], [900, 0, 0], [2400, 0.9, 0.12], [200, 10, -2.8]]));
  assert.deepEqual(segments.map(s => s.type), ['climb', 'run']);
  near(stats.climbed, 576, 25);
});
test('erkennt einen flachen Schlepplift als Lift', () => {
  assert.equal(analyse(track([[300, 2.4, 0.45], [60, 8, -2]])).segments[0].type, 'lift');
});
test('ignoriert GPS-Ausreißer beim Höchsttempo', () => {
  const p = track(day);
  p[850][4] = 44; p[851][4] = 40; p[860][4] = 300;
  near(analyse(p).stats.max, 14.56, 0.5);
});
test('berechnet Tempo ohne Doppler-Werte', () => near(analyse(track(day, { doppler: false })).stats.max, 14.5, 2));
test('zählt im Stand keine Strecke und keine Abfahrt', () => {
  const { stats } = analyse(track([[3600, 0, 0]], { doppler: false }));
  assert.equal(stats.runs, 0); near(stats.dist, 0, 30);
});
test('eine Lücke erzeugt kein falsches Tempo', () => {
  const p = track(day, { doppler: false }).filter((_, i) => i < 800 || i > 1000);
  assert.ok(analyse(p).stats.max < 17);
});
test('verträgt leere Spuren und fehlende Höhen', () => {
  assert.equal(analyse([]).stats.dist, 0);
  const s = analyse(track(day).map(q => [q[0], q[1], q[2], null, q[4], q[5]])).stats;
  assert.equal(s.runs, 0); near(s.max, 14.56, 0.5);
});
test('ein ganzer Skitag bleibt schnell genug für die Live-Anzeige', () => {
  const p = track(Array(22).fill(day.slice(1, 4)).flat()), t = performance.now();
  analyse(p); assert.ok(performance.now() - t < 300);
});
test('GPX maskiert Sonderzeichen', () => assert.match(toGpx('A & <B>', [[0, 9, 47, null, null, 5]]), /A &amp; &lt;B&gt;/));
