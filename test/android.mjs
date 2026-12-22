// Prüft die Android-App auf einem Emulator: Aufnahme bei gesperrtem Handy, Gruppe, Absturz der Seite, Speichern. Aufruf in .github/workflows/android.yml
import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { open, newKey, unseal } from '../js/crew.js';
const PKG = 'io.github.speedpeed.skeet', adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }), sh = (...a) => adb('shell', ...a), wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0; const check = (ok, what, info = '') => { console.log(ok ? 'ok    ' : 'FEHLER', what, info); if (!ok) failed++; };
mkdirSync('shots', { recursive: true }); const shot = n => writeFileSync(`shots/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 }));
const servers = ['tools/serve.mjs', 'tools/fake-db.mjs'].map(f => spawn('node', [f], { stdio: 'inherit' }));

/* Verbindung zur Seite in der App */
let ws, id = 0; const open_ = new Map();
async function attach() {
  for (let i = 0; i < 25; i++) {
    try {
      const pid = sh('pidof', PKG).trim(); adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const page = (await (await fetch('http://localhost:9222/json')).json()).find(t => t.type === 'page' && t.url.includes('5177'));
      ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      ws.onmessage = e => { const m = JSON.parse(e.data); open_.get(m.id)?.(m); };
      // Nach einem Absturz steht die alte Seite kurz noch in der Liste und antwortet nicht.
      if (await Promise.race([cmd('Runtime.evaluate', { expression: '1' }).then(() => true, () => false), wait(8000)])) return; ws.close(); throw 0;
    } catch { await wait(1000); }
  }
  throw new Error('Die Seite in der App ist nicht erreichbar');
}
const cmd = (method, params) => new Promise((ok, no) => { const n = ++id; open_.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(() => no(new Error('Zeit abgelaufen: ' + method)), 90000); });
const js = async expression => { const r = (await cmd('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
const recorded = () => js("const { rec } = await import('./js/rec.js'); return { p: rec.points, on: rec.on, error: rec.error, gap: rec.gap };");
const gaps = p => Math.max(0, ...p.slice(1).map((q, i) => q[0] - p[i][0]));

/* Tippt auf einen Text in einem Android-Dialog */
async function tap(text) {
  for (let i = 0; i < 12; i++) {
    try { sh('uiautomator', 'dump', '/sdcard/ui.xml'); const m = new RegExp(`text="(?:${text})"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(sh('cat', '/sdcard/ui.xml')); if (m) { sh('input', 'tap', String((+m[1] + +m[3]) >> 1), String((+m[2] + +m[4]) >> 1)); return true; } } catch { /* noch nicht bereit */ }
    await wait(1000);
  }
  return false;
}

/* Abfahrt: jede Sekunde ein Punkt */
let k = 0; const gps = setInterval(() => { k++; try { adb('emu', 'geo', 'fix', (9.99 + k * 1e-5).toFixed(6), (47.035 - k * 9e-5).toFixed(6), String(2300 - k * 3), '9', '20'); } catch { /* nächster Punkt folgt */ } }, 1000);
const KEY = newKey(), crew = await open(KEY);
const sent = async () => { const all = await (await fetch(`http://localhost:5178/g/${crew.gid}.json`)).json() || {}, [m] = Object.keys(all); return m && { t: all[m].t, ...await unseal(crew.aes, m, all[m].d) }; };

try {
  sh('settings', 'put', 'secure', 'location_mode', '3');
  adb('install', '-r', 'android/app/build/outputs/apk/debug/app-debug.apk');
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) sh('pm', 'grant', PKG, 'android.permission.' + p);
  sh('dumpsys', 'deviceidle', 'whitelist', '+' + PKG); // der Akku-Dialog würde die App verdecken
  adb('reverse', 'tcp:5177', 'tcp:5177'); adb('reverse', 'tcp:5178', 'tcp:5178');
  sh('am', 'start', '-n', PKG + '/.MainActivity'); await attach(); await wait(6000); shot('1-start');
  check(await js('return !!window.SkeetApp && !!document.querySelector("#go")'), 'Skeet läuft in der App', await js('return navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]'));
  await js(`location.hash='#gruppe/${KEY}/Test'; await new Promise(r=>setTimeout(r,1500)); document.querySelector('#gname').value='Handy'; document.querySelector('[data-act=gjoin]').click(); await new Promise(r=>setTimeout(r,2500)); document.querySelector('#go').click();`);
  await wait(12000); shot('2-aufnahme');
  const a = await recorded(); check(a.on && a.p.length > 5 && !a.error, 'Aufnahme läuft', `${a.p.length} Punkte ${a.error || ''}`);
  check(sh('dumpsys', 'notification', '--noredact').includes('Skeet nimmt auf'), 'Hinweis in der Statusleiste');

  sh('input', 'keyevent', '223'); await wait(2000); const t0 = Date.now();
  check(/mWakefulness=(Asleep|Dozing)/.test(sh('dumpsys', 'power')), 'Bildschirm ist aus');
  await wait(40000); const m1 = await sent();
  sh('dumpsys', 'battery', 'unplug'); const doze = sh('dumpsys', 'deviceidle', 'force-idle').trim(); check(/deep idle/.test(doze), 'Tiefschlaf erzwungen', doze); await wait(40000);
  const m2 = await sent(), hidden = await js('return document.hidden'), t1 = Date.now();
  check(m2.t - m1.t > 20000 && m2.p && m2.on, 'Gruppe bekommt den Standort bei gesperrtem Handy', `letzte Sendung vor ${Math.round((t1 - m2.t) / 1000)} s, Standort ${Math.round(m2.p?.[3] / 1000)} s alt, Seite verborgen: ${hidden}`);
  sh('dumpsys', 'deviceidle', 'unforce'); sh('dumpsys', 'battery', 'reset'); sh('input', 'keyevent', '224'); sh('wm', 'dismiss-keyguard'); await wait(3000);
  const b = await recorded(), locked = b.p.filter(q => q[0] > t0 && q[0] < t1);
  check(locked.length > 60 && gaps(locked) < 5000, 'Aufnahme bei gesperrtem Handy ohne Lücke', `${locked.length} Punkte in ${Math.round((t1 - t0) / 1000)} s, größte Lücke ${gaps(locked)} ms`); shot('3-entsperrt');

  await js("window.SkeetApp.alarm('Testwarnung')"); await wait(800); check(sh('dumpsys', 'notification', '--noredact').includes('Testwarnung'), 'Warnung erscheint'); shot('4-warnung');

  await js('window.vorAbsturz = true'); cmd('Page.crash').catch(() => {}); await wait(5000); ws.close(); await attach(); await wait(5000);
  check(await js('return !window.vorAbsturz'), 'Die Seite ist wirklich neu gestartet'); const c = await recorded(); check(c.on && c.p.length > b.p.length && c.p[0][0] === b.p[0][0] && gaps(c.p) < 6000, 'Nach einem Absturz der Seite ist alles da', `${c.p.length} Punkte, größte Lücke ${gaps(c.p)} ms`);

  await js("location.hash='#live'; await new Promise(r=>setTimeout(r,1500)); document.querySelector('[data-act=stop]').click(); document.querySelector('[data-act=finish]').click();"); await wait(4000); shot('5-tag');
  const d = await js("const S = await import('./js/store.js'); const l = await S.days(); return { n: l.length, s: l[0]?.stats, hash: location.hash }");
  check(d.n === 1 && d.s.down > 100 && d.hash.startsWith('#tag/'), 'Skitag gespeichert', JSON.stringify(d.s));
  check(!sh('dumpsys', 'activity', 'services', PKG).includes('TrackService'), 'GPS-Dienst ist beendet'); check((await sent()).p === null, 'Die Gruppe sieht keinen Standort mehr');
  await js("document.querySelector('[data-act=export]').click()"); await wait(2500); shot('6-teilen'); check(/ChooserActivity|ResolverActivity/i.test(sh('dumpsys', 'activity', 'activities')), 'GPX-Datei teilen');

  /* Erster Start: Android fragt nach Standort, Hinweisen und Akku */
  ws.close(); sh('pm', 'clear', PKG); sh('dumpsys', 'deviceidle', 'whitelist', '-' + PKG);
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) { try { sh('pm', 'revoke', PKG, 'android.permission.' + p); } catch { /* schon weg */ } }
  sh('am', 'start', '-n', PKG + '/.MainActivity'); await attach(); await wait(5000); await js("document.querySelector('#go').click()");
  check(await tap('While using the app'), 'Frage nach dem Standort'); shot('7-frage'); check(await tap('Allow'), 'Frage nach Hinweisen'); await wait(1500); shot('8-akku'); check(await tap('Allow|ALLOW'), 'Frage nach dem Akku'); await wait(6000); shot('9-erste-aufnahme');
  const f = await recorded(); check(f.on && f.p.length > 2 && !f.error && sh('dumpsys', 'deviceidle', 'whitelist').includes(PKG), 'Aufnahme nach dem ersten Start', `${f.p.length} Punkte ${f.error || ''}`);
} catch (e) { check(false, 'Abbruch', e.stack); shot('fehler'); console.log(adb('logcat', '-d', '-t', '300', '*:W').slice(-15000)); }
clearInterval(gps); servers.forEach(s => s.kill()); console.log(failed ? `${failed} Fehler` : 'Alles bestanden'); process.exit(failed ? 1 : 0);
