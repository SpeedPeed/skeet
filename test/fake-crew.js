// Nur für Tests: 4 erfundene Kollegen fahren in der Silvretta Montafon. Aufruf: node test/fake-crew.js <Schlüssel> [Datenbank]
import { open, seal } from '../js/crew.js';
const [key, db = 'http://localhost:5178'] = process.argv.slice(2), k = await open(key), day = new Date().toLocaleDateString('sv');
const P = [['Anna', 'run', 0], ['Ben Berger', 'lift', 0], ['Çelik', 'climb', 40 * 6e4], ['<b>Dora</b>', '', null]];
let i = 0;
async function tick() {
  for (const [j, [n, s, a]] of P.entries()) {
    const id = `fa4e${j}`.padEnd(16, '0'), h = { down: 5200 - j * 1300, max: 15 + j * 2.5, dist: 41000 - j * 9000, climbed: j === 2 ? 640 : 0, runs: 14 - j * 3 };
    const o = { n, c: j, on: j < 3, s, day, p: a == null ? null : [9.98 + j * .012 + i * .0004, 47.03 + j * .008, 1900 + j * 130, a], h, y: { ...h, down: h.down * (j + 2), days: j + 2 } };
    const r = await fetch(`${db}/g/${k.gid}/${id}.json?print=silent`, { method: 'PUT', body: JSON.stringify({ d: await seal(k.aes, id, o), t: { '.sv': 'timestamp' } }) }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  }
  i++;
}
await tick(); setInterval(tick, 4000); setTimeout(() => process.exit(), 9e5);
