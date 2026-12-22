import test from 'node:test';
import assert from 'node:assert/strict';
import { rate, dayValues } from '../js/snow.js';

const good = { fresh: 25, falling: 0, depth: 120, tmax: -6, gust: 20, sun: 6 };
test('Pulver, Kälte und Sonne ergeben die Bestnote', () => assert.equal(rate(good).score, 100));
test('Sturm und Schneefall senken die Note', () => {
  const r = rate({ ...good, gust: 90, falling: 30, sun: 0 });
  assert.ok(r.score < 65); assert.ok(r.con.some(c => c.includes('Sturm')));
});
test('wenig Schnee deckelt die Note', () => { const r = rate({ ...good, depth: 10 }); assert.equal(r.score, 30); assert.equal(r.label, 'Schwach'); });
test('unbekannte Schneehöhe wird nicht als Grund genannt', () => assert.ok(!rate({ ...good, depth: null }).pro.join().includes('Schnee oben')));
test('Neuschnee zählt 48 h bis 8 Uhr', () => {
  const time = [], n = 96;
  for (let i = 0; i < n; i++) time.push(new Date(Date.UTC(2026, 11, 20, i)).toISOString().slice(0, 16));
  const fill = v => Array(n).fill(v);
  const f = { hourly: { time, snowfall: fill(1), snow_depth: fill(0.8), temperature_2m: fill(-5), wind_gusts_10m: fill(30), sunshine_duration: fill(1800) } };
  const d = dayValues(f, '2026-12-22');
  assert.equal(d.fresh, 48); assert.equal(d.falling, 8); assert.equal(d.sun, 4); assert.equal(d.model, 80);
  assert.equal(dayValues(f, '2027-01-01'), null);
});
