import test from 'node:test';
import assert from 'node:assert/strict';
import { newKey, newId, open, seal, unseal, readLink, clean, patch, tally, rank, initials } from '../js/crew.js';

test('nur der richtige Schlüssel und die richtige Kennung öffnen einen Eintrag', async () => {
  const k = newKey(), a = await open(k), b = await open(newKey()), id = newId(), text = await seal(a.aes, id, { n: 'Jörg ⛷' });
  assert.match(a.gid, /^[0-9a-f]{32}$/); assert.match(id, /^[0-9a-f]{16}$/); assert.equal((await open(k)).gid, a.gid); assert.notEqual(a.gid, b.gid);
  assert.deepEqual(await unseal(a.aes, id, text), { n: 'Jörg ⛷' });
  await assert.rejects(unseal(b.aes, id, text)); await assert.rejects(unseal(a.aes, newId(), text)); await assert.rejects(unseal(a.aes, id, 'kaputt'));
});
test('ein großer Eintrag bleibt unter der Grenze der Regeln', async () => {
  const big = { n: 'Ü'.repeat(24), c: 7, on: true, s: 'climb', p: [10.123456, 47.123456, 2345, 123456], day: '2026-12-23', h: { down: 12345, max: 33.3, dist: 123456, climbed: 1234, runs: 33, days: 1 }, y: { down: 1234567, max: 33.3, dist: 12345678, climbed: 12345, runs: 1234, days: 99 } };
  assert.ok((await seal((await open(newKey())).aes, newId(), big)).length < 1000);
});
test('Link lesen', () => {
  const k = newKey();
  assert.deepEqual(readLink(`Komm dazu: https://x.io/skeet/#gruppe/${k}/Die%20Wilden`), { key: k, name: 'Die Wilden' });
  assert.equal(readLink(`gruppe/${k}`).name, 'Gruppe'); assert.equal(readLink(`#gruppe/${k}/%E0%A4%A`).name, 'Gruppe');
  assert.equal(readLink('#gruppe/kurz'), null); assert.equal(readLink(''), null);
});
test('fremde Daten: falsche Werte fallen weg', () => {
  assert.equal(clean('a', null, 1), null); assert.equal(clean('a', { n: '  ' }, 1), null); assert.equal(clean('a', { n: 'X' }, undefined), null);
  const m = clean('a', { n: 'X'.repeat(99), c: 'rot', p: [10, 'y', 1, 0], s: '<b>', h: { max: 9999, down: '5', runs: 3 } }, 1000);
  assert.equal(m.n.length, 24); assert.equal(m.p, null); assert.equal(m.s, ''); assert.equal(m.today.max, 0); assert.equal(m.today.down, 0); assert.equal(m.today.runs, 3); assert.equal(m.c, '#1f5fbf');
  assert.deepEqual(clean('a', { n: 'X', p: [10, 47, null, 400] }, 1000).p, { at: [10, 47], alt: null, t: 600 });
});
test('Ereignisse der Datenbank', () => {
  let s = patch({}, 'put', { path: '/', data: { a: { d: 1 } } });
  s = patch(s, 'put', { path: '/b', data: { d: 2 } }); assert.deepEqual(Object.keys(s), ['a', 'b']);
  s = patch(s, 'put', { path: '/b/d', data: 3 }); assert.equal(s.b.d, 3);
  s = patch(s, 'patch', { path: '/', data: { a: null, c: { d: 4 } } }); assert.deepEqual(Object.keys(s), ['b', 'c']);
  s = patch(s, 'put', { path: '/b', data: null }); assert.deepEqual(Object.keys(s), ['c']);
  assert.deepEqual(patch(s, 'put', { path: '/', data: null }), {});
});
test('Rangliste: heute zählt nur der heutige Tag, Gleichstand teilt den Platz', () => {
  const M = (n, day, d, y) => clean(n, { n, day, h: { down: d }, y: { down: y } }, 1), c = [M('A', '1', 500, 900), M('B', '2', 800, 800), M('C', '2', 800, 0), M('D', '2', 300, 5000)];
  assert.deepEqual(rank(c, 'today', 'down', '2').map(e => [e.no, e.m.n]), [[1, 'B'], [1, 'C'], [3, 'D']]);
  assert.deepEqual(rank(c, 'season', 'down', '2').map(e => e.m.n), ['D', 'A', 'B']);
});
test('Summen und Kürzel', () => {
  assert.deepEqual(tally([{ down: 10.4, dist: 5, climbed: 0, runs: 1, max: 12.34 }, { down: 10, dist: 5, climbed: 2, runs: 2, max: 20 }]), { down: 20, dist: 10, climbed: 2, runs: 3, max: 20 });
  assert.equal(tally([]).max, 0); assert.equal(initials('Max Muster'), 'MM'); assert.equal(initials('jörg'), 'JÖ');
});
