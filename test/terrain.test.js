import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/terrain.js';

const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} statt ${b}`);
test('Sonne steht am 22.12. mittags 19,5 Grad hoch im Süden', () => {
  const s = T.sun(Date.parse('2026-12-22T11:19:00Z'), 9.95, 47.1); near(s.alt, 19.5, 0.5); near(s.az, 180, 1.5);
});
test('Sonne steht vormittags im Osten und im Juni hoch', () => {
  near(T.sun(Date.parse('2026-12-22T08:00:00Z'), 9.95, 47.1).az, 135, 8); near(T.sun(Date.parse('2026-06-21T11:22:00Z'), 9.95, 47.1).alt, 66.3, 0.6);
});
test('Südhang bekommt im Dezember viel mehr Sonne als Nordhang', () => {
  assert.equal(T.sunDose('2026-12-22', 30, 0), 0); assert.ok(T.sunDose('2026-12-22', 30, 180) > 4);
});
test('Neigung und Hangrichtung', () => {
  const w = 5, h = new Float32Array(25), e = new Float32Array(25);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { h[j * w + i] = j * 10; e[j * w + i] = -i * 10; } // steigt nach Süden = Nordhang; fällt nach Osten = Osthang
  const a = T.slopes(h, 5, 5, 10), b = T.slopes(e, 5, 5, 10);
  near(a.deg[12], 45, 0.01); near(a.asp[12], 0, 0.01); near(b.asp[12], 90, 0.01);
});
const zones = T.reportZones({ dangerRatings: [{ mainValue: 'low' }, { mainValue: 'considerable' }], avalancheProblems: [
  { problemType: 'persistent_weak_layers', aspects: ['N', 'NE'], elevation: { lowerBound: '2000' } },
  { problemType: 'gliding_snow', elevation: { upperBound: 'treeline' } }, { problemType: 'favourable_situation' }] });
test('Bericht wird mit Neigung, Richtung und Höhe abgeglichen', () => {
  assert.equal(zones.level, 3);
  assert.deepEqual(T.inReport(zones, 35, 20, 2200), ['Altschnee']);
  assert.deepEqual(T.inReport(zones, 35, 350, 2200), ['Altschnee']);
  assert.deepEqual(T.inReport(zones, 35, 180, 2200), []);
  assert.deepEqual(T.inReport(zones, 35, 180, 1500), ['Gleitschnee']);
  assert.deepEqual(T.inReport(zones, 29, 0, 2200), []);
  assert.deepEqual(T.inReport(null, 35, 0, 2200), []);
});
test('Hang-Bewertung: Schatten schlägt Sonne, bei Firn umgekehrt', () => {
  const x = { depth: 90, fresh: 20, t: -4, gust: 20, ele: 2100 };
  assert.ok(T.slopeScore({ ...x, dose: 0 }) > T.slopeScore({ ...x, dose: 5 }) + 8);
  const f = { ...x, fresh: 0, t: 5 }; assert.ok(T.slopeScore({ ...f, dose: 6 }) > T.slopeScore({ ...f, dose: 1 }));
  assert.ok(T.slopeScore({ ...x, dose: 0, gust: 90 }) < T.slopeScore({ ...x, dose: 0 }));
  assert.equal(T.slopeScore({ ...x, dose: 0, depth: 10 }), 0);
});
// 1 km nach Norden mit 300 Höhenmetern, danach denselben Weg zurück
const line = [[9.9, 47], [9.9, 47.009]], up = T.resample(line, 30).map((q, i, a) => [...q, 1500 + 300 * i / (a.length - 1), i > 10 && i < 15 ? 36 : 20, 180]);
const both = [...up, ...up.slice(0, -1).reverse()];
test('Kennzahlen einer Route', () => {
  const s = T.routeStats(both, zones); near(s.dist, 2002, 5); near(s.up, 300, 9); near(s.down, 300, 9); near(s.climbDist, 1001, 3);
  assert.equal(s.steep.length, 2); assert.equal(s.steep[0].deg, 36); assert.deepEqual([...s.steep[0].names], ['Gleitschnee']);
});
test('Route mit Start oben zählt den Gegenanstieg bis zum Ende', () => { const s = T.routeStats([...up].reverse().concat(up.slice(1, 20))); near(s.climb, 170, 12); assert.equal(s.hi, 1800); assert.equal(s.climbDist, s.dist); });
test('Gehzeit', () => near(T.walkTime(1200, 4000, 400), 3.5, 0.001));
test('Fortschritt springt auf Hin- und Rückweg nicht', () => {
  const { cum } = T.routeStats(both); let last = 0; const seen = [];
  for (const q of both) { const r = T.progress(both, cum, q, last); assert.ok(r.off < 1); assert.ok(r.m >= last - 1, `${r.m} nach ${last}`); last = r.m; seen.push(last); }
  near(last, cum.at(-1), 5); near(T.progress(both, cum, [9.9 + 0.00263, 47.004], 400).off, 200, 3);
});
test('Link einer Route hin und zurück, kaputte Links ergeben null', () => {
  const p = [[9.95123, 47.05], [9.94, 47.06001], [10.2, 46.9]]; assert.deepEqual(T.decode(T.encode(p)), p);
  for (const bad of ['', 'abc', '1.2.3', '<b>.1.2.3', 'zzzzzzzz.zzzzzzzz.1.1', undefined]) assert.equal(T.decode(bad), null);
});
test('Vereinfachen behält Ecken', () => assert.deepEqual(T.simplify([[9, 47], [9.005, 47], [9.01, 47], [9.01, 47.01]]), [[9, 47], [9.01, 47], [9.01, 47.01]]));
