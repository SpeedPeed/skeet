import * as M from './map.js';
import * as A from './av.js';
import { rate, dayValues } from './snow.js';
import { analyse, toGpx, fromGpx, metres } from './track.js';
import { rec, start, resume, halt, onRec } from './rec.js';
import * as S from './store.js';

const $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (n, d = 0) => (n || 0).toLocaleString('de-AT', { maximumFractionDigits: d, minimumFractionDigits: d });
const date = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(d).toLocaleDateString('de-AT', o);
const clock = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
const dur = ms => { const m = Math.floor(ms / 6e4); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const icon = n => `<svg><use href="#i-${n}"/></svg>`;
const closeLink = to => `<a class="x" href="${to}" aria-label="Schließen">${icon('close')}</a>`;
const GRIP = '<button class="grip" data-act="grip" aria-label="Blatt vergrößern oder verkleinern"></button>';
const localDay = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let toastTimer;
const toast = t => { $('#toast').textContent = t; $('#toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 4500); };

const resorts = await (await fetch('data/resorts.json')).json();
const PASSES = { LM: 'Beide Karten', L: 'Ländle Card', '': 'Alle' };
const ui = {
  layers: { over: 'depth', piste: true, tour: true, nordic: false, hut: true, ...S.pref('layers') },
  pass: S.pref('pass') ?? 'LM', day: new Date().getHours() < 14 ? 0 : 1, is3d: true, me: null, avDay: 0, region: S.pref('region') || 'AT-08-06',
};

/* ---------- Höhenprofil: jeder Skitag ist eine Bergkette ---------- */
function ridge(prof, H = 72) {
  if (!prof || prof.length < 2) return '';
  const a = prof.map(p => p[0]), lo = Math.min(...a), span = Math.max(150, Math.max(...a) - lo), W = 400, n = prof.length - 1;
  const xy = i => `${(i / n * W).toFixed(1)} ${(H - 10 - (a[i] - lo) / span * (H - 16)).toFixed(1)}`;
  let runs = '';
  for (let i = 1; i <= n; i++) if (prof[i][1] === 1) runs += `${prof[i - 1][1] === 1 && i > 1 ? '' : 'M' + xy(i - 1)}L${xy(i)}`;
  const line = a.map((_, i) => xy(i)).join('L');
  return `<svg class="ridge" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Höhenprofil von ${num(lo)} bis ${num(lo + (Math.max(...a) - lo))} Metern"><path d="M0 ${H}L${line}L${W} ${H}Z" fill="#c4d6ea"/><path d="${runs}" fill="none" stroke="#d6127c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function profile(a, N = 140) {
  const p = a.points; if (p.length < 2 || a.alt[0] == null) return null;
  const run = new Uint8Array(p.length); a.segments.forEach(s => { if (s.type === 'run') run.fill(1, s.a, s.b + 1); });
  const out = [], t0 = p[0][0], span = p.at(-1)[0] - t0; let i = 0;
  for (let k = 0; k <= N; k++) { while (i < p.length - 1 && p[i][0] < t0 + span * k / N) i++; out.push([Math.round(a.alt[i]), run[i]]); }
  return out;
}

/* ---------- Schnee ---------- */
let forecastJob;
const forecast = () => forecastJob ??= (async () => {
  const q = k => resorts.map(k).join();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${q(r => r.at[1].toFixed(3))}&longitude=${q(r => r.at[0].toFixed(3))}&elevation=${q(r => r.top)}&hourly=temperature_2m,snowfall,snow_depth,wind_gusts_10m,sunshine_duration&past_days=2&forecast_days=4&timezone=Europe%2FVienna`;
  const [f, g] = await Promise.all([S.cached(url, 60), M.snowGrid().catch(() => null)]);
  return { f: f.data, at: f.at, stale: f.stale, g };
})().catch(e => { forecastJob = null; throw e; });
setInterval(() => { forecastJob = null; }, 36e5);

function evaluate(r, i, day, data) {
  const d = dayValues(data.f[i], day); if (!d) return null;
  const grid = data.g ? M.depthAt(data.g, r.at) : null;
  d.depth = grid ?? d.model; d.measured = grid != null;
  const s = rate(d);
  d.closed = r.opens && day < r.opens;
  return { r, d, ...s };
}
function ranking(day, pass, data) {
  return resorts.map((r, i) => [...pass].every(p => r.pass.includes(p)) && evaluate(r, i, day, data)).filter(Boolean)
    .sort((a, b) => !!a.d.closed - !!b.d.closed || b.score - a.score || b.r.top - a.r.top);
}
const tone = s => s >= 75 ? 's3' : s >= 55 ? 's3' : s >= 35 ? 's2' : 's1';
const reasons = e => [e.d.closed ? `<span class="con">öffnet laut Plan am ${date(e.r.opens, { day: 'numeric', month: 'numeric' })}</span>` : '', ...e.pro.map(esc), ...e.con.map(c => `<span class="con">${esc(c)}</span>`), e.r.varies ? 'kleines Gebiet, Betrieb vorher prüfen' : ''].filter(Boolean).join(', ');
const dayName = n => n === 0 ? 'Heute' : n === 1 ? 'Morgen' : date(Date.now() + n * 864e5, { weekday: 'long' });
const seg = (act, items, on) => `<div class="seg" role="group">${items.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
const offlineNote = (stale, at) => stale ? `<p class="note">Kein Netz. Stand: ${date(at, { day: 'numeric', month: 'numeric' })}, ${clock(at)} Uhr.</p>` : '';
const failNote = what => `<div class="note warn"><p>${what} Prüfe die Verbindung.</p><div class="row"><button class="btn" data-act="retry">Neu laden</button></div></div>`;

async function snowView(alive) {
  const head = `<h1>Wo liegt der beste Schnee?</h1>${seg('day', [0, 1, 2].map(n => [n, dayName(n)]), ui.day)}${seg('pass', Object.entries(PASSES), ui.pass)}`;
  view.innerHTML = head + '<p class="soft">Schneedaten laden …</p>';
  let data; try { data = await forecast(); } catch { if (alive()) view.innerHTML = head + failNote('Die Schneedaten sind nicht erreichbar.'); return; }
  if (!alive()) return;
  const list = ranking(localDay(ui.day), ui.pass, data);
  const far = r => ui.me ? `, ${num(metres([0, ...ui.me], [0, ...r.at]) / 1000)} km Luftlinie` : '';
  view.innerHTML = head + offlineNote(data.stale, data.at) + `<ol class="rank">${list.map((e, i) => `<li><a href="#gebiet/${e.r.id}"><span class="no">${i + 1}</span><span class="nm">${esc(e.r.name)}</span><span class="sc ${tone(e.score)}">${e.label}</span><span class="why">${reasons(e)}${far(e.r)}</span></a></li>`).join('')}</ol>
    ${ui.pass === 'LM' ? '<p class="soft small" style="margin-top:16px">Alle Skigebiete der Montafoner Karte (WildPass) gelten auch mit der Ländle Card.</p>' : ''}<h2>So entsteht die Reihenfolge</h2><p class="soft small">Neuschnee der letzten 48 Stunden zählt am meisten. Danach folgen Schneehöhe, Kälte, Wind und Sonne. Die Schneehöhe kommt aus dem Modell SNOWGRID von GeoSphere Austria${data.g ? ` (Stand ${date(data.g.date, { day: 'numeric', month: 'numeric' })})` : ''}, das Wetter von Open-Meteo. Offene Lifte und Pisten kennt Skeet nicht. Prüfe sie beim Gebiet.</p>`;
}

async function peek(alive) {
  view.innerHTML = '';
  let data; try { data = await forecast(); } catch { return; }
  if (!alive()) return;
  const e = ranking(localDay(ui.day), ui.pass, data).find(x => !x.r.varies); if (!e) return;
  view.innerHTML = `<a class="best" href="#gebiet/${e.r.id}"><span class="soft">Beste Wahl ${dayName(ui.day).toLowerCase()}${ui.pass === 'LM' ? ' mit beiden Karten' : ''}</span><b>${esc(e.r.name)}</b><span>${reasons(e)}</span></a>`;
}

async function resortView(id, alive) {
  const i = resorts.findIndex(r => r.id === id), r = resorts[i]; if (!r) return location.replace('#schnee');
  M.frame(r.box, innerWidth < 760 ? 0.56 : 0);
  const pass = { LM: 'Ländle Card und WildPass Montafon', L: 'Ländle Card', '': 'Weder Ländle Card noch WildPass' }[r.pass];
  const top = `${GRIP}<div class="head"><div><h1>${esc(r.name)}</h1><p class="soft">${r.area}, ${num(r.base)} bis ${num(r.top)} m, ${r.lifts} ${r.lifts === 1 ? 'Lift' : 'Lifte'}</p></div>${closeLink('#schnee')}</div>`;
  const foot = `<h2>Saisonkarte</h2><p>${pass}</p><div class="row"><a class="btn main" href="${esc(r.url)}" target="_blank" rel="noopener">Offene Lifte ansehen</a><button class="btn" data-act="offline" data-v="${r.id}">Karte offline speichern</button></div>`;
  view.innerHTML = top + '<p class="soft">Schneedaten laden …</p>' + foot;
  let data; try { data = await forecast(); } catch { if (alive()) view.innerHTML = top + failNote('Die Schneedaten sind nicht erreichbar.') + foot; return; }
  const st = await M.stations().catch(() => []); if (!alive()) return;
  const near = st.map(s => ({ ...s, km: metres([0, ...s.at], [0, ...r.at]) / 1000 })).filter(s => s.km < 12).sort((a, b) => a.km - b.km)[0];
  const D = [0, 1, 2, 3].map(n => evaluate(r, i, localDay(n), data)), e = D[ui.day] || D[0];
  const line = (h, f) => `<tr><th scope="row">${h}</th>${D.map(x => `<td>${x ? f(x.d) : ''}</td>`).join('')}</tr>`;
  view.innerHTML = top + offlineNote(data.stale, data.at) + `<p style="margin-top:12px"><strong class="${tone(e.score)}">${dayName(D[ui.day] ? ui.day : 0)}: ${e.label}.</strong> ${reasons(e)}</p>
    <table style="margin-top:14px"><thead><tr><th></th>${[0, 1, 2, 3].map(n => `<th scope="col">${n ? date(Date.now() + n * 864e5, { weekday: 'short' }) : 'Heute'}</th>`).join('')}</tr></thead><tbody>
    ${line('Neuschnee 48 h', d => num(d.fresh) + ' cm')}${line('Schneefall tagsüber', d => num(d.falling) + ' cm')}${line('Temperatur', d => `${num(d.tmin)}/${num(d.tmax)}°`)}${line('Böen', d => num(d.gust) + ' km/h')}${line('Sonne', d => num(d.sun) + ' h')}</tbody></table>
    <p class="small soft">Werte für ${num(r.top)} m, 8 bis 16 Uhr. Neuschnee zählt bis 8 Uhr.</p>
    <h2>Schneehöhe</h2><p>${e.d.depth == null ? 'Keine Angabe' : `${num(e.d.depth)} cm auf ${num(r.top)} m`} (Modell)</p>${near ? `<p>${near.hs} cm gemessen in ${esc(near.name)} auf ${num(near.alt)} m, ${num(near.km)} km entfernt</p>` : ''}` + foot;
}

/* ---------- Lawine ---------- */
async function avView(alive) {
  const top = `${GRIP}<div class="head"><h1>Lawinenlage</h1></div>`;
  view.innerHTML = top + '<p class="soft">Bericht laden …</p>';
  const src = `<p class="small soft" style="margin-top:22px">Quelle: Lawinenwarndienst Vorarlberg. Skeet zeigt den Bericht, bewertet aber keinen Hang.</p><div class="row"><a class="btn" href="${A.ORIGINAL}" target="_blank" rel="noopener">Originalbericht öffnen</a></div>`;
  let reps; try { reps = await A.reports(); } catch { if (alive()) { M.colourRegions({}, null); view.innerHTML = top + '<div class="note warn">Für heute ist kein Bericht verfügbar. Geh nicht von einer günstigen Lage aus.</div>' + src; } return; }
  if (!alive()) return;
  const rep = reps[Math.min(ui.avDay, reps.length - 1)];
  const b = rep.list.find(x => x.regions.some(q => q.regionID === ui.region)) || rep.list[0], id = b.regions.some(q => q.regionID === ui.region) ? ui.region : b.regions[0].regionID;
  M.colourRegions(A.levels(rep.list), id);
  const end = new Date(b.validTime.endTime), old = end < Date.now(), full = { weekday: 'short', day: 'numeric', month: 'numeric' };
  view.innerHTML = top + (reps.length > 1 ? seg('avday', reps.map((r, i) => [i, r.day === localDay(0) ? 'Heute' : 'Morgen']), Math.min(ui.avDay, reps.length - 1)) : '') +
    `<label class="small soft" for="region">Region, auch auf der Karte antippbar</label><select id="region">${A.regions(rep.list).map(q => `<option value="${esc(q.id)}" ${q.id === id ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select>
    ${old ? '<div class="note warn"><strong>Dieser Bericht ist abgelaufen.</strong> Lade den neuen, bevor du ins Gelände gehst.</div>' : ''}${rep.stale ? '<div class="note warn">Kein Netz. Du siehst den zuletzt geladenen Bericht.</div>' : ''}
    ${A.render(b, esc, d => date(d, full))}<p class="soft" style="margin-top:20px">Gültig von ${date(b.validTime.startTime, full)} ${clock(b.validTime.startTime)} bis ${date(end, full)} ${clock(end)} Uhr</p>${src}`;
}

/* ---------- Tage ---------- */
const nums = (s, tour) => `<dl class="nums"><div><dt>Höchsttempo</dt><dd>${num(s.max * 3.6)}<small>km/h</small></dd></div><div><dt>Abfahrt</dt><dd>${num(s.down)}<small>hm</small></dd></div><div><dt>Strecke</dt><dd>${num(s.dist / 1000, 1)}<small>km</small></dd></div>${tour || s.climbed > 100 ? `<div><dt>Aufstieg</dt><dd>${num(s.climbed)}<small>hm</small></dd></div>` : `<div><dt>Abfahrten</dt><dd>${s.runs}</dd></div>`}</dl>`;
async function daysView(alive) {
  const all = await S.days(); if (!alive()) return;
  const now = new Date(), y = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1, from = +new Date(y, 8, 1), list = all.filter(d => d.id >= from);
  const imp = '<button class="btn" data-act="import">GPX importieren</button>';
  if (!all.length) { view.innerHTML = `<h1>Deine Skitage</h1><p style="margin-top:12px">Hier erscheint jeder Skitag als Bergkette, mit Tempo, Höhenmetern und allen Abfahrten.</p><p class="soft" style="margin-top:8px">Drück am Lift auf Start. Du kannst auch Spuren aus anderen Apps importieren.</p><div class="row">${imp}</div>${installHint()}`; return; }
  const sum = k => list.reduce((n, d) => n + d.stats[k], 0), best = list.reduce((m, d) => d.stats.max > (m?.stats.max || 0) ? d : m, null);
  view.innerHTML = `<h1>Saison ${y}/${String(y + 1).slice(2)}</h1><dl class="nums"><div><dt>Skitage</dt><dd>${list.length}</dd></div><div><dt>Abfahrt</dt><dd>${num(sum('down'))}<small>hm</small></dd></div><div><dt>Strecke</dt><dd>${num(sum('dist') / 1000)}<small>km</small></dd></div><div><dt>Höchsttempo</dt><dd>${num((best?.stats.max || 0) * 3.6)}<small>km/h</small></dd></div>${sum('climbed') > 100 ? `<div><dt>Aufstieg</dt><dd>${num(sum('climbed'))}<small>hm</small></dd></div>` : ''}</dl>
    ${all.map(d => `<a class="day" href="#tag/${d.id}"><div class="head"><b>${esc(d.name)}</b><span>${num(d.stats.down)} hm</span></div><span class="soft">${date(d.id)}</span>${ridge(d.profile)}</a>`).join('')}<div class="row">${imp}</div>${installHint()}`;
}
let shown;
async function dayView(id, alive) {
  const [d, pts] = await Promise.all([S.day(+id), S.dayPoints(+id)]); if (!alive()) return; if (!d) return location.replace('#tage');
  const a = shown = analyse(pts); a.day = d; M.showTrack(a); M.frame(bounds(a.points), innerWidth < 760 ? 0.56 : 0);
  let n = 0; const T = { run: 'Abfahrt', lift: 'Lift', climb: 'Aufstieg' };
  view.innerHTML = `${GRIP}<div class="head"><div><h1>${esc(d.name)}</h1><p class="soft">${date(d.id)}, ${clock(d.id)} bis ${clock(d.id + d.stats.time)}</p></div>${closeLink('#tage')}</div>
    ${nums(d.stats)}<div style="margin:0 -20px">${ridge(d.profile, 100).replace('class="ridge"', 'class="ridge" style="height:110px"')}</div>
    <div class="row"><button class="btn main" data-act="share">Bild teilen</button><button class="btn" data-act="export">GPX speichern</button></div>
    ${a.segments.length ? `<h2>Abschnitte</h2><ol class="runs">${a.segments.map((s, i) => `<li><button data-act="run" data-v="${i}"><i class="${s.type}"></i><span>${T[s.type]}${s.type === 'run' ? ' ' + ++n : ''}<br><span class="small soft">${clock(s.t0)}, ${num(s.dist / 1000, 1)} km</span></span><span>${num(s.height)} hm</span><b>${s.type === 'run' ? num(s.max * 3.6) + ' km/h' : dur(s.t1 - s.t0) + ' h'}</b></button></li>`).join('')}</ol>` : ''}
    <div class="row"><button class="btn text" data-act="delete" data-v="${d.id}">Skitag löschen</button></div>`;
}
const bounds = p => p.reduce((b, q) => [Math.min(b[0], q[1]), Math.min(b[1], q[2]), Math.max(b[2], q[1]), Math.max(b[3], q[2])], [180, 90, -180, -90]);
async function store(points, live) {
  const a = analyse(points); if (a.points.length < 2) return null;
  const top = a.points.reduce((m, q, i) => (a.alt[i] ?? 0) > (a.alt[m] ?? 0) ? i : m, 0), at = [0, a.points[top][1], a.points[top][2]];
  const inBox = resorts.filter(r => at[1] > r.box[0] - .02 && at[1] < r.box[2] + .02 && at[2] > r.box[1] - .015 && at[2] < r.box[3] + .015).sort((x, y) => metres(at, [0, ...x.at]) - metres(at, [0, ...y.at]))[0];
  const tour = a.stats.climbed > a.stats.lifted, d = { id: a.points[0][0], name: tour ? 'Skitour' : inBox?.name || 'Skitag', stats: a.stats, profile: profile(a) };
  await S.saveDay(d, points, live); return d;
}
async function shareImage() {
  const { day: d } = shown, cv = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 }), g = cv.getContext('2d');
  const F = (w, s) => { g.font = `${w} ${s}px Schibsted`; };
  await document.fonts.load('800 80px Schibsted');
  g.fillStyle = '#e6edf5'; g.fillRect(0, 0, 1080, 1350); g.fillStyle = '#14213a';
  F(800, 96); g.fillText(d.name, 80, 180, 920); F(500, 42); g.fillStyle = '#52617a'; g.fillText(date(d.id, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), 80, 245);
  const s = d.stats, cells = [['Höchsttempo', num(s.max * 3.6), 'km/h'], ['Abfahrt', num(s.down), 'hm'], ['Strecke', num(s.dist / 1000, 1), 'km'], s.climbed > 100 ? ['Aufstieg', num(s.climbed), 'hm'] : ['Abfahrten', String(s.runs), '']];
  cells.forEach(([l, v, u], i) => { const x = 80 + i % 2 * 480, y = 400 + (i >> 1) * 200; F(500, 38); g.fillStyle = '#52617a'; g.fillText(l, x, y); F(800, 100); g.fillStyle = '#14213a'; g.fillText(v, x, y + 100); const w = g.measureText(v).width; F(600, 42); g.fillText(u, x + w + 14, y + 100); });
  if (d.profile) {
    const P = d.profile, a = P.map(p => p[0]), lo = Math.min(...a), sp = Math.max(150, Math.max(...a) - lo), X = i => i / (P.length - 1) * 1080, Y = i => 1230 - (a[i] - lo) / sp * 400;
    g.fillStyle = '#a9c3e0'; g.beginPath(); g.moveTo(0, 1350); P.forEach((_, i) => g.lineTo(X(i), Y(i))); g.lineTo(1080, 1350); g.fill();
    g.strokeStyle = '#d6127c'; g.lineWidth = 9; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = 1; i < P.length; i++) if (P[i][1]) { g.moveTo(X(i - 1), Y(i - 1)); g.lineTo(X(i), Y(i)); } g.stroke();
  }
  F(800, 44); g.fillStyle = '#14213a'; g.fillText('Skeet', 80, 1305);
  give(new File([await new Promise(r => cv.toBlob(r, 'image/png'))], `skeet-${new Date(d.id).toISOString().slice(0, 10)}.png`, { type: 'image/png' }));
}
async function give(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); toast('Datei gespeichert');
}

/* ---------- Aufnahme ---------- */
function liveView() {
  if (!rec.on) return location.replace('#karte');
  view.innerHTML = `<p class="state" id="l-state"></p><div class="speed"><span id="l-v">0</span><small>km/h</small></div><div id="l-note"></div><div id="l-nums"></div><div class="grow" id="l-ridge"></div><div class="bar"><button class="btn main" data-act="pocket">In die Tasche</button><button class="btn" data-act="stop">Beenden</button></div>`;
  drawLive(true);
}
let lastFull = 0, lastRun = '';
function drawLive(force) {
  $('#go').classList.toggle('on', rec.on);
  $('#go span').textContent = rec.on ? dur(Date.now() - (rec.points[0]?.[0] || Date.now())) : 'Start';
  $('#go').setAttribute('aria-label', rec.on ? 'Laufende Aufnahme öffnen' : 'Aufnahme starten');
  const p = rec.points.at(-1);
  if (p) { ui.me = [p[1], p[2]]; if (!document.hidden && $('#pocket').hidden) M.setMe(p[1], p[2]); }
  if (!$('#l-v') || document.hidden) return;
  const old = !p || Date.now() - p[0] > 15000;
  if (force || Date.now() - lastFull > 3000) {
    lastFull = Date.now(); const a = analyse(rec.points), s = a.segments.at(-1), n = a.stats.runs;
    lastRun = !p ? 'GPS wird gesucht' : !s ? 'Aufnahme läuft' : s.type === 'run' ? `Abfahrt ${n}` : s.type === 'lift' ? 'Im Lift' : 'Aufstieg';
    drawLive.v = a.v.at(-1) || 0;
    $('#l-nums').innerHTML = nums(a.stats, s?.type === 'climb'); $('#l-ridge').innerHTML = ridge(profile(a), 120);
  }
  $('#l-state').textContent = p && old ? 'Warte auf GPS' : lastRun;
  $('#l-v').textContent = old ? '–' : num((p[4] != null && p[4] >= 0 ? p[4] : drawLive.v) * 3.6);
  const n = rec.error ? `<p class="note warn">${esc(rec.error)}</p>` : rec.gap ? `<p class="note warn">Die Aufnahme stand ${Math.max(1, Math.round(rec.gap / 6e4))} min still, weil der Bildschirm aus war. Nutze „In die Tasche“.</p>` : '<p class="soft small">Sperre das Handy nicht. Tippe auf „In die Tasche“, damit das GPS aktiv bleibt.</p>';
  if ($('#l-note').innerHTML !== n) $('#l-note').innerHTML = n;
}
onRec(() => drawLive());
setInterval(() => rec.on && drawLive(), 1000);

function pocket() {
  const el = $('#pocket'); el.hidden = false; let t, p = 0;
  el.innerHTML = '<p>Die Aufnahme läuft.</p><button>Halten zum Öffnen</button>';
  const b = el.querySelector('button'), stop = () => { clearInterval(t); t = null; p = 0; b.style.setProperty('--p', '0%'); };
  const go = e => { e.preventDefault(); if (t) return; t = setInterval(() => { p += 5; b.style.setProperty('--p', p + '%'); if (p >= 75) { stop(); el.hidden = true; document.exitFullscreen?.().catch(() => {}); drawLive(true); } }, 80); };
  b.onpointerdown = go; b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
  b.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && go(e); b.onkeyup = stop; b.oncontextmenu = e => e.preventDefault(); b.focus();
  document.documentElement.requestFullscreen?.().catch(() => {});
}

/* ---------- Dialoge ---------- */
const openDlg = html => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); };
const dHead = t => `<div class="head"><h2>${t}</h2><button class="x" data-act="close" aria-label="Schließen">${icon('close')}</button></div>`;
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
function layersDlg() {
  const L = ui.layers, dot = c => `<span class="dot" style="background:${c}"></span>`;
  const o = (k, l, d = '') => `<label class="opt"><span>${l}<br><span class="small soft">${d}</span></span><input type="checkbox" data-layer="${k}" ${L[k] ? 'checked' : ''}></label>`;
  openDlg(`${dHead('Kartenebenen')}<p class="soft">Farbige Ebene</p>${seg('over', [['none', 'Keine'], ['depth', 'Schnee'], ['fresh', 'Neu 48 h'], ['slope', 'Hang']], L.over)}
    ${o('piste', 'Pisten und Lifte', `${dot(M.PISTE.e)}leicht ${dot(M.PISTE.m)}mittel ${dot(M.PISTE.s)}schwer ${dot(M.PISTE.f)}Skiroute`)}${o('tour', 'Skitouren', `${dot('#00796b')}aus OpenStreetMap, nicht vollständig`)}${o('nordic', 'Langlauf und Rodeln', `${dot('#0a8aa8')}Loipe ${dot('#8a5a2b')}Rodelbahn`)}${o('hut', 'Hütten')}`);
}
async function applyLayers() {
  const L = ui.layers, av = location.hash === '#lawine'; S.pref('layers', L); M.setLayers(location.hash.startsWith('#tag/') ? { ...L, over: 'none' } : L, av);
  const box = $('#legend'), v = location.hash.slice(1).split('/')[0], vis = (!v || v === 'karte') && L.over !== 'none';
  box.hidden = true; if (av) return;
  if (L.over === 'slope') { box.innerHTML = `<b>Hangneigung</b><div>${[['#facd00', 'ab 30°'], ['#f06e00', 'ab 35°'], ['#c8143c', 'ab 40°']].map(([c, t]) => `<span style="white-space:nowrap"><span class="dot" style="background:${c}"></span>${t}</span>`).join('<br>')}</div><div class="soft">Grobe Hilfe, kleine Steilhänge fehlen.</div>`; box.hidden = !vis; return; }
  if (L.over === 'none') return;
  try {
    const [s] = await Promise.all([M.paintSnow(L.over), M.stations().catch(() => {})]); if (ui.layers.over !== L.over || location.hash === '#lawine') return;
    box.innerHTML = `<b>${L.over === 'fresh' ? 'Neuschnee 48 h' : 'Schneehöhe'}, Stand ${date(s.date, { day: 'numeric', month: 'numeric' })}</b><div class="bar" style="background:linear-gradient(90deg,${s.stops.map(x => x[1])})"></div><div class="ticks">${s.stops.map(x => `<span>${x[0]}</span>`).join('')}<span>cm</span></div><div class="soft">Zahlen auf der Karte: gemessene Schneehöhe</div>`; box.hidden = !vis;
  } catch { toast('Die Schneekarte ist nicht erreichbar.'); }
}
function locate() {
  return new Promise((ok, no) => navigator.geolocation.getCurrentPosition(({ coords: c }) => { ui.me = [c.longitude, c.latitude]; M.setMe(...ui.me); ok(c); }, e => { toast(e.code === 1 ? 'Erlaube Skeet den Standort in den Einstellungen.' : 'Dein Standort ist gerade nicht verfügbar.'); no(e); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }));
}
async function sos() {
  const body = t => `${dHead('Notruf')}<p>${t}</p><div class="row"><a class="btn main" href="tel:140">140 Bergrettung</a><a class="btn" href="tel:112">112 Euronotruf</a><button class="btn" data-act="sendpos">Standort teilen</button></div><p class="small soft" style="margin-top:14px">140 gilt in Österreich. In Deutschland und der Schweiz wähle 112.</p>`;
  openDlg(body('Dein Standort wird gesucht …'));
  try { const c = await locate(); if (dlg.open) openDlg(body(`Du bist hier: <strong>${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}</strong>${c.altitude != null ? `, ${num(c.altitude)} m` : ''}. Genauigkeit ${num(c.accuracy)} m.`)); } catch { if (dlg.open) openDlg(body('Dein Standort ist nicht bekannt. Beschreibe der Leitstelle den Ort.')); }
}
let installEvent;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
function installHint() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return '';
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  return `<h2>Skeet als App</h2><p>${ios ? 'Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. So bleiben deine Skitage sicher gespeichert.' : 'Installiere Skeet, damit es ohne Netz startet und deine Skitage gespeichert bleiben.'}</p>${ios ? '' : '<div class="row"><button class="btn" data-act="install">Installieren</button></div>'}`;
}

/* ---------- Karte antippen ---------- */
function pick(f) {
  if (!f) return; const p = f.properties, id = f.layer.id;
  if (id === 'region-fill') { ui.region = p.id; S.pref('region', p.id); return route(); }
  if (location.hash === '#lawine' && !['tour', 'hut'].includes(id)) return;
  if (id.startsWith('resort')) return void (location.hash = '#gebiet/' + p.id);
  const D = { e: 'leicht', m: 'mittel', s: 'schwer', f: 'Skiroute' };
  if (id === 'station') return openDlg(`${dHead(esc(p.name))}<p><strong>${p.hs} cm</strong> gemessen auf ${num(p.alt)} m</p>`);
  if (id === 'hut') return openDlg(`${dHead(esc(p.n))}<p>Hütte</p>${/^https?:/.test(p.u || '') ? `<div class="row"><a class="btn" href="${esc(p.u)}" target="_blank" rel="noopener">Website öffnen</a></div>` : ''}`);
  if (id === 'lift') return p.n && openDlg(`${dHead(esc(p.n))}<p>Lift</p>`);
  if (id === 'tour') return openDlg(`${dHead(esc(p.n || 'Skitour ohne Namen'))}<p>${D[p.d] ? `Schwierigkeit: ${D[p.d]}<br>` : ''}${p.hi ? `${num(p.lo)} bis ${num(p.hi)} m, ${num(p.l, 1)} km` : ''}</p><p class="note">Prüfe vor jeder Tour die Lawinenlage und die Hangneigung. Die Linie zeigt keine sichere Route.</p><div class="row"><a class="btn main" href="#lawine" data-act="close">Lawinenlage ansehen</a><button class="btn" data-act="over" data-v="slope">Hangneigung zeigen</button></div>`);
  openDlg(`${dHead(esc(p.n || 'Piste'))}<p>${D[p.d] || 'Ohne Angabe'}</p>`);
}

/* ---------- Navigation ---------- */
let turn = 0;
function route() {
  const [v, id] = (location.hash.slice(1) || 'karte').split('/'), me = ++turn, alive = () => me === turn, same = view.dataset.v === v + id;
  const mode = { karte: 'peek', gebiet: 'half', lawine: 'half', tag: 'half', live: 'live' }[v] || '', tall = same && view.classList.contains('tall');
  view.className = mode + (tall ? ' tall' : ''); view.dataset.v = v + id; if (!same) view.scrollTop = 0;
  $('#tools').hidden = innerWidth < 760 && !['karte', 'gebiet', 'lawine'].includes(v);
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', { karte: '#karte', schnee: '#schnee', gebiet: '#schnee', lawine: '#lawine', tage: '#tage', tag: '#tage' }[v] === a.hash));
  if (v !== 'tag') M.showTrack(rec.on && v === 'karte' ? analyse(rec.points) : null);
  if (!same && v === 'lawine') M.frame([9.53, 46.84, 10.24, 47.6], innerWidth < 760 ? 0.56 : 0, true);
  applyLayers();
  return { karte: () => peek(alive), schnee: () => snowView(alive), gebiet: () => resortView(id, alive), lawine: () => avView(alive), tage: () => daysView(alive), tag: () => dayView(id, alive), live: liveView }[v]?.() ?? undefined;
}
const acts = {
  go: () => { if (!rec.on) { if (!navigator.geolocation) return toast('Dieser Browser hat kein GPS.'); start(); } location.hash = '#live'; if (rec.on) route(); },
  layers: layersDlg, close: () => dlg.close(), me: () => locate().then(() => M.map.flyTo({ center: ui.me, zoom: 14 })).catch(() => {}), sos,
  '3d': () => { ui.is3d = !ui.is3d; $('#b3d').setAttribute('aria-pressed', ui.is3d); M.set3d(ui.is3d); },
  over: v => { ui.layers.over = v; if (dlg.querySelector('[data-layer]')) layersDlg(); else dlg.close(); applyLayers(); },
  day: v => { ui.day = +v; snowView(((t) => () => t === turn)(++turn)); }, pass: v => { ui.pass = v; S.pref('pass', v); snowView(((t) => () => t === turn)(++turn)); },
  avday: v => { ui.avDay = +v; route(); }, retry: () => route(), grip: () => view.classList.toggle('tall'),
  pocket, stop: () => openDlg(`<h2>Skitag beenden?</h2><p>Skeet speichert die Aufnahme unter „Tage“.</p><div class="row"><button class="btn main" data-act="finish">Speichern</button><button class="btn" data-act="close">Weiter aufnehmen</button></div>`),
  finish: async () => {
    dlg.close(); await halt();
    try { const d = await store(rec.points, true); location.replace(d ? '#tag/' + d.id : '#karte'); if (!d) toast('Zu wenige GPS-Punkte. Es gibt nichts zu speichern.'); drawLive(); }
    catch { S.pref('rec', true); give(new File([toGpx('Skeet', rec.points)], 'skeet-sicherung.gpx', { type: 'application/gpx+xml' })); toast('Speichern ging nicht. Sichere die GPX-Datei.'); }
  },
  run: v => { const s = shown.segments[v]; M.frame(bounds(shown.points.slice(s.a, s.b + 1)), innerWidth < 760 ? 0.56 : 0); view.classList.remove('tall'); view.scrollTop = 0; },
  share: shareImage, export: () => give(new File([toGpx(shown.day.name, shown.points)], `skeet-${new Date(shown.day.id).toISOString().slice(0, 10)}.gpx`, { type: 'application/gpx+xml' })),
  delete: v => openDlg(`<h2>Skitag löschen?</h2><p>Die Aufnahme ist danach endgültig weg.</p><div class="row"><button class="btn main" data-act="really" data-v="${v}">Löschen</button><button class="btn" data-act="close">Behalten</button></div>`),
  really: async v => { await S.removeDay(+v); dlg.close(); location.hash = '#tage'; toast('Skitag gelöscht'); },
  import: () => $('#gpx').click(),
  offline: async (v, b) => {
    if (!navigator.serviceWorker?.controller) return toast('Lade Skeet einmal neu und versuche es noch einmal.');
    b.disabled = true; const r = resorts.find(x => x.id === v);
    try { await M.saveOffline(r.box, p => { b.textContent = `Speichern ${Math.round(p * 100)} %`; }); b.textContent = 'Offline gespeichert'; } catch { b.textContent = 'Noch einmal versuchen'; b.disabled = false; toast('Es fehlen Teile der Karte.'); }
  },
  sendpos: async () => {
    const [x, y] = ui.me || []; if (!x) return toast('Dein Standort ist noch nicht bekannt.');
    const text = `Ich bin hier: https://www.google.com/maps?q=${y.toFixed(5)},${x.toFixed(5)} (${clock(Date.now())} Uhr)`;
    if (navigator.share) navigator.share({ text }).catch(() => {}); else { await navigator.clipboard.writeText(text); toast('Standort kopiert'); }
  },
  install: async () => { if (installEvent) { installEvent.prompt(); installEvent = null; } else toast('Öffne das Menü des Browsers und wähle „App installieren“.'); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act]?.(b.dataset.v, b); });
document.addEventListener('change', async e => {
  if (e.target.dataset.layer) { ui.layers[e.target.dataset.layer] = e.target.checked; applyLayers(); }
  if (e.target.id === 'region') { ui.region = e.target.value; S.pref('region', ui.region); route(); }
  if (e.target.id === 'gpx' && e.target.files[0]) {
    try { const d = await store(fromGpx(await e.target.files[0].text())); if (!d) throw 0; location.hash = '#tag/' + d.id; } catch { toast('Diese Datei enthält keine Spur mit Zeiten.'); }
    e.target.value = '';
  }
});
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); route(); });
// Nach einer Pause neu laden, damit Lawinenbericht und Schnee aktuell sind.
let left = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (Date.now() - left > 9e5 && !rec.on) { forecastJob = null; route(); } });

M.initMap(resorts, pick);
if (await resume().catch(() => false)) location.hash = '#live';
route(); drawLive();
S.pruneCache().catch(() => {});
A.reports().catch(() => {}); // beim Start laden, damit der Bericht später ohne Netz da ist
if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) navigator.serviceWorker.register('sw.js');
