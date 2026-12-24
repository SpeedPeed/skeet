// Prüft die iPhone-App im Simulator: Aufnahme im Hintergrund, Gruppe, Neustart, Speichern, echte Seite ohne Netz. Aufruf mit test oder live in .github/workflows/ios.yml
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { open, newKey, unseal } from '../js/crew.js';
const PKG = 'io.github.speedpeed.skeet', sim = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8' }), wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0; const check = (ok, what, info = '') => { console.log(ok ? 'ok    ' : 'FEHLER', what, info); if (!ok) failed++; };
mkdirSync('shots', { recursive: true }); const shot = n => sim('io', 'booted', 'screenshot', `shots/${n}.png`);
const servers = ['tools/serve.mjs', 'tools/fake-db.mjs'].map(f => spawn('node', [f], { stdio: 'inherit' }));

/* Die Test-App holt Befehle hier ab und schickt das Ergebnis zurück */
let job;
const hub = createServer(async (q, r) => {
  if (q.method === 'POST') { let b = ''; for await (const c of q) b += c; r.end(); const j = job; job = null; return j?.done(b); }
  r.end(job && !job.sent ? (job.sent = true, job.code) : '');
}).listen(5179);
const send = code => new Promise((ok, no) => {
  const t = setTimeout(() => { job = null; no(new Error('Zeit abgelaufen: ' + code)); }, 60000);
  job = { code, done: b => { clearTimeout(t); if (b.startsWith('FEHLER')) no(new Error(b)); else ok(b); } };
});
// Die Seite legt das Ergebnis ab und der Test fragt nach. So kommen auch Fehler der Seite lesbar an.
async function js(code) {
  await send(`window.testErgebnis = ''; (async () => { ${code} })().then(v => { testErgebnis = JSON.stringify({ v }); }, e => { testErgebnis = JSON.stringify({ e: e + ' ' + e?.stack }); }); return 'ok'`);
  for (let i = 0; i < 60; i++) { const r = await send("return window.testErgebnis || 'offen'"); if (r !== 'offen') { const { v, e } = JSON.parse(r); if (e) throw new Error(e); return v; } await wait(500); }
  throw new Error('Kein Ergebnis: ' + code);
}
const until = async what => { for (let i = 0; i < 40; i++) { if (await js(`return !!(${what})`).catch(() => false)) return; await wait(1000); } shot('wartet'); throw new Error('Nicht erreicht: ' + what + ' ' + await js('return location.hash + " " + document.body.innerText.slice(0, 400)')); };
const launch = home => execFileSync('xcrun', ['simctl', 'launch', '--terminate-running-process', 'booted', PKG], { env: { ...process.env, SIMCTL_CHILD_SKEET_HOME: home } });
const recorded = () => js("const { rec } = await import('./js/rec.js'); return { p: rec.points, on: rec.on, error: rec.error, gap: rec.gap };");
const gaps = p => Math.max(0, ...p.slice(1).map((q, i) => q[0] - p[i][0]));
const KEY = newKey(), crew = await open(KEY);
const sent = async () => { const all = await (await fetch(`http://localhost:5178/g/${crew.gid}.json`)).json() || {}, [m] = Object.keys(all); return m && { t: all[m].t, ...await unseal(crew.aes, m, all[m].d) }; };

try {
  if (process.argv[2] === 'test') {
  sim('install', 'booted', 'build/test/Skeet.app'); sim('privacy', 'booted', 'grant', 'location', PKG);
  sim('location', 'booted', 'start', '--speed=12', '--interval=1', '47.0350,9.9900', '46.9500,10.0000');
  launch('http://localhost:5177/?nosw'); await until('document.querySelector("#go")'); await wait(3000); shot('1-start');
  console.log(await js('return JSON.stringify({ laden: Math.round(performance.now()), text: document.body.innerText.slice(0, 200), hash: location.hash, groesse: [innerWidth, innerHeight] })'));
  check(await js('return !!window.SkeetApp && !!document.querySelector("#go")'), 'Skeet läuft in der App');
  await js(`location.hash='#gruppe/${KEY}/Test'; `); await until('document.querySelector("#gname")');
  await js("document.querySelector('#gname').value='Handy'; document.querySelector('[data-act=gjoin]').click();"); await until('location.hash === "#gruppe"'); await wait(2000); shot('1b-gruppe');
  check(!!await sent(), 'Gruppe beigetreten'); await js("document.querySelector('#go').click()");
  await wait(12000); shot('2-aufnahme');
  const a = await recorded(); check(a.on && a.p.length > 5 && !a.error, 'Aufnahme läuft', `${a.p.length} Punkte ${a.error || ''}`);

  sim('launch', 'booted', 'com.apple.Preferences'); await wait(3000); const t0 = Date.now();
  await wait(30000); const m1 = await sent(); await wait(40000); const m2 = await sent(), hidden = await js('return document.hidden'), t1 = Date.now(); shot('3-hintergrund');
  check(hidden, 'Skeet ist im Hintergrund'); check(m2.t - m1.t > 20000 && m2.p && m2.on, 'Gruppe bekommt den Standort im Hintergrund', `letzte Sendung vor ${Math.round((t1 - m2.t) / 1000)} s`);
  sim('launch', 'booted', PKG); await wait(3000);
  const b = await recorded(), back = b.p.filter(q => q[0] > t0 && q[0] < t1);
  check(back.length > 60 && gaps(back) < 5000, 'Aufnahme im Hintergrund ohne Lücke', `${back.length} Punkte in ${Math.round((t1 - t0) / 1000)} s, größte Lücke ${gaps(back)} ms`);
  await js("window.SkeetApp.alarm('Testwarnung')");

  launch('http://localhost:5177/?nosw'); await wait(3000); await until('document.querySelector("#go")'); await wait(9000);
  const c = await recorded(); check(c.on && c.p.length > b.p.length && c.p[0][0] === b.p[0][0], 'Nach einem Neustart der App ist alles da', `${c.p.length} Punkte`);

  await js("location.hash='#live'; await new Promise(r=>setTimeout(r,1500)); document.querySelector('[data-act=stop]').click(); document.querySelector('[data-act=finish]').click();"); await wait(4000); shot('4-tag');
  const d = await js("const S = await import('./js/store.js'); const l = await S.days(); return { n: l.length, hash: location.hash, on: window.SkeetApp.running() }");
  check(d.n === 1 && d.hash.startsWith('#tag/') && !d.on, 'Skitag gespeichert, GPS beendet', JSON.stringify(d)); check((await sent()).p === null, 'Die Gruppe sieht keinen Standort mehr');
  await js("document.querySelector('[data-act=export]').click()"); await wait(3000); shot('5-teilen');

  } else {
  /* Echte Seite mit der echten Info.plist: Brücke und Offline-Speicher */
  sim('install', 'booted', 'build/live/Skeet.app'); sim('privacy', 'booted', 'grant', 'location', PKG);
  launch('https://speedpeed.github.io/skeet/'); await until("document.querySelector('#go') && navigator.serviceWorker.controller"); shot('6-echte-seite');
  const e = await js("return { app: window.SkeetApp.running(), sw: !!(await navigator.serviceWorker?.ready)?.active, files: (await (await caches.open((await caches.keys()).find(k => /^skeet-[0-9a-f]{10}$/.test(k)))).keys()).length }");
  check(e.app === false && e.sw && e.files > 20, 'Echte Seite: Brücke und Offline-Speicher', JSON.stringify(e));
  }
} catch (e) { check(false, 'Abbruch', e.stack); shot('fehler'); }
servers.forEach(s => s.kill()); hub.close(); console.log(failed ? `${failed} Fehler` : 'Alles bestanden'); process.exit(failed ? 1 : 0);
