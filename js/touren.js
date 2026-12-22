// Touren: Liste, Detail, Planer, Vorbereitung und Tour-Modus
import * as M from './map.js';
import * as S from './store.js';
import { $, view, dlg, esc, num, date, clock, dur, closeLink, GRIP, localDay, toast, seg, openDlg, dHead, DIFF, cover, bounds, base, shareText, ui, give } from './ui.js';
import { terrainLine, statsFor, zonesAt } from './relief.js';
import { walkTime, progress, encode, decode, simplify, dist, octant, DIR_DE } from './terrain.js';
import { loadReport } from './slopes.js';
import { dayValues } from './snow.js';
import { rec } from './rec.js';

let listJob;
const builtin = () => listJob ??= fetch('data/tours.json').then(r => r.json()).catch(e => { listJob = null; throw e; });
const own = () => S.pref('routes') || [];
const pace = () => S.pref('pace') || 400;
const nameOf = t => t.n || `Tour auf ${num(Math.max(...t.p.map(q => q[2])))} m`;
const hours = h => dur(h * 36e5) + ' h';
const boxOf = p => bounds(p, 0);
const dirs = s => [...s].sort().map(i => DIR_DE[i]).join(', ');
export let current = null; // geöffnete Tour { id, n, d, p, w? }

/** Profil über die Strecke. Steile Teile tragen die Farbe der Hangneigung. */
function skyline(p, s, H = 72, mark) {
  const span = Math.max(150, s.hi - s.lo), W = 400, xy = i => `${(s.cum[i] / s.dist * W).toFixed(1)} ${(H - 8 - (p[i][2] - s.lo) / span * (H - 16)).toFixed(1)}`, by = {};
  for (let i = 1; i < p.length; i++) { const c = M.steepColour(Math.max(p[i - 1][3], p[i][3])); if (c !== '#14213a') (by[c] ??= []).push(`M${xy(i - 1)}L${xy(i)}`); }
  const line = p.map((_, i) => xy(i)).join('L'), m = mark == null ? '' : `<path d="M${(mark / s.dist * W).toFixed(1)} 0V${H}" stroke="#d6127c" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
  return `<svg class="ridge" style="height:${H}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Höhenprofil von ${num(s.lo)} bis ${num(s.hi)} Metern"><path d="M0 ${H}L${line}L${W} ${H}Z" fill="#c4d6ea"/><path d="M${line}" fill="none" stroke="#14213a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>${Object.entries(by).map(([c, d]) => `<path d="${d.join('')}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}${m}</svg>`;
}

/* ---------- Übersicht ---------- */
const F = { up: 'Aufstieg', km: 'Länge', d: 'Schwierigkeit', max: 'Steilste Stelle' };
const OPT = {
  up: [['', 'egal'], ['0-600', 'bis 600 hm'], ['600-1000', '600 bis 1000 hm'], ['1000-9999', 'über 1000 hm']],
  km: [['', 'egal'], ['0-3', 'bis 3 km'], ['3-6', '3 bis 6 km'], ['6-99', 'über 6 km']],
  d: [['', 'egal'], ['e', 'leicht'], ['m', 'mittel'], ['s', 'schwer'], ['f', 'Skiroute'], ['u', 'ohne Angabe']],
  max: [['', 'egal'], ['0-29', 'unter 30°'], ['0-34', 'unter 35°'], ['0-39', 'unter 40°']],
};
const filter = {};
const within = (r, v) => { if (!r) return true; const [a, b] = r.split('-').map(Number); return v >= a && v <= b; };
function rows(all) {
  const list = all.filter(({ t, s }) => within(filter.up, s.climb) && within(filter.km, s.dist / 1000) && (!filter.d || t.d === filter.d) && within(filter.max, s.max));
  if (!list.length) return '<p class="note">Keine Tour passt zu dieser Auswahl.</p>';
  return `<p class="soft small">${list.length === 1 ? '1 Tour' : list.length + ' Touren'}</p>` + list.map(({ t, s }) => {
    const names = [...new Set(s.steep.flatMap(x => [...x.names]))], away = ui.me ? `, ${num(dist(ui.me, t.p[0]) / 1000)} km entfernt` : '';
    return `<a class="day" href="#tour/${t.id}"><div class="head"><b>${esc(nameOf(t))}</b><span>${num(s.climb)} hm</span></div><span class="soft">${hours(walkTime(s.climb, s.climbDist, pace()))} Aufstieg, ${num(s.dist / 1000, 1)} km${DIFF[t.d] ? ', ' + DIFF[t.d] : ''}, bis ${s.max}° steil${away}</span>${names.length ? `<span class="con small"><br>Bericht nennt an Steilstellen: ${names.join(', ')}</span>` : ''}${skyline(t.p, s)}</a>`;
  }).join('');
}
let listed = [];
export async function toursView(alive, card) {
  view.innerHTML = `<h1>Touren</h1><div id="av-card"><p class="soft">Lawinenbericht laden …</p></div><div class="row"><button class="btn main" data-act="plan">Route planen</button><button class="btn" data-act="routefile">GPX laden</button></div><div id="own"></div><h2>Touren in der Nähe von Vorarlberg</h2><div class="filters">${Object.entries(F).map(([k, l]) => `<label>${l}<select data-filter="${k}">${OPT[k].map(([v, x]) => `<option value="${v}" ${filter[k] === v ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`).join('')}</div><div id="tours"><p class="soft">Touren laden …</p></div>`;
  const [c, all] = await Promise.all([card(), builtin().catch(() => null), loadReport()]); if (!alive()) return;
  $('#av-card').innerHTML = c;
  const mine = own().map(t => ({ t, s: statsFor(t.p) }));
  if (mine.length) $('#own').innerHTML = `<h2>Deine Routen</h2>${mine.map(({ t, s }) => `<a class="day" href="#tour/${t.id}"><div class="head"><b>${esc(nameOf(t))}</b><span>${num(s.climb)} hm</span></div><span class="soft">${num(s.dist / 1000, 1)} km, bis ${s.max}° steil</span>${skyline(t.p, s)}</a>`).join('')}`;
  if (!all) return void ($('#tours').innerHTML = '<p class="note warn">Die Touren sind nicht erreichbar.</p>');
  listed = all.map(t => ({ t, s: statsFor(t.p) })).sort((a, b) => !a.t.n - !b.t.n || a.s.climb - b.s.climb);
  $('#tours').innerHTML = rows(listed) + '<p class="soft small" style="margin-top:20px">Die Touren kommen aus OpenStreetMap. Die Liste ist nicht vollständig und niemand prüft die Linien. Eine Linie ist keine Empfehlung.</p>';
}
export function setFilter(k, v) { filter[k] = v; const el = $('#tours'); if (el && listed.length) el.innerHTML = rows(listed); }

/* ---------- Detail ---------- */
async function find(id) { return own().find(t => t.id === id) || (await builtin()).find(t => t.id === id); }
export async function tourView(id, alive) {
  let t; try { t = await find(id); } catch { /* unten */ }
  if (!alive()) return; if (!t) { toast('Diese Tour gibt es auf diesem Handy nicht.'); return location.replace('#touren'); }
  await detail(t, alive);
}
/** Geteilte Route aus einem Link: #route/<Punkte>/<Name> */
export async function sharedView(code, name, alive) {
  const w = decode(code), bad = () => { toast('Dieser Link enthält keine gültige Route.'); location.replace('#touren'); };
  if (!w || w.slice(1).reduce((s, q, i) => s + dist(w[i], q), 0) > 1e5) return bad();
  view.innerHTML = `${GRIP}<p class="soft">Route laden …</p>`; let n = 'Geteilte Route'; try { n = decodeURIComponent(name || '').slice(0, 60) || n; } catch { /* Name bleibt */ }
  let p; try { p = await terrainLine(w); } catch { if (alive()) { toast('Die Höhendaten sind nicht erreichbar.'); location.replace('#touren'); } return; }
  if (alive()) await detail({ id: 'link', n, d: 'u', p, w }, alive);
}
async function detail(t, alive) {
  current = t; M.showRoute(t.p); M.showPins([t.p[0]], true); M.frame(boxOf(t.p), cover());
  const rep = await loadReport(localDay(ui.day)); if (!alive()) return;
  const s = statsFor(t.p), z = zonesAt(t.p[t.p.length >> 1]), mine = t.id.startsWith('own-');
  const draw = extra => {
    view.innerHTML = `${GRIP}<div class="head"><div><h1>${esc(nameOf(t))}</h1><p class="soft">${num(s.lo)} bis ${num(s.hi)} m${DIFF[t.d] ? ', ' + DIFF[t.d] : ''}</p></div>${closeLink('#touren')}</div>
      <dl class="nums"><div><dt>Aufstieg</dt><dd>${num(s.climb)}<small>hm</small></dd></div><div><dt>Gehzeit bis oben</dt><dd>${dur(walkTime(s.climb, s.climbDist, pace()) * 36e5)}<small>h</small></dd></div><div><dt>Strecke</dt><dd>${num(s.dist / 1000, 1)}<small>km</small></dd></div><div><dt>Steilste Stelle</dt><dd>${s.max}<small>Grad</small></dd></div></dl>
      <div style="margin:0 -20px">${skyline(t.p, s, 110)}</div><p class="small soft">${[['#e0b000', 'ab 30°'], ['#f06e00', 'ab 35°'], ['#c8143c', 'ab 40°']].map(([c, x]) => `<span class="dot" style="background:${c}"></span>${x} `).join(' ')}</p>
      <div class="row"><button class="btn main" data-act="prepare">Tour vorbereiten</button><button class="btn" data-act="flytour">Route abfliegen</button></div>
      <h2>Steile Stellen</h2>${!rep ? '<p class="note warn">Es gibt keinen gültigen Lawinenbericht. Geh nicht von einer günstigen Lage aus.</p>' : !z ? '<p class="note warn">Diese Tour liegt außerhalb von Vorarlberg. Lies den Bericht der Region.</p>' : `<p>Gefahrenstufe ${z.level || '?'} in dieser Region. <a href="#lawine">Bericht lesen</a></p>`}
      ${s.steep.length ? `<ol class="runs">${s.steep.map((x, i) => `<li><button data-act="steep" data-v="${i}"><i style="background:${M.steepColour(x.deg)}"></i><span>nach ${num(s.cum[x.a] / 1000, 1)} km, Hang ${dirs(x.dirs)}<br><span class="small ${x.names.size ? 'con' : 'soft'}">${x.names.size ? 'Bericht nennt: ' + [...x.names].join(', ') : z ? 'im Bericht nicht genannt' : 'kein Bericht hinterlegt'}</span></span><span>${num(t.p[x.a][2])} m</span><b>${x.deg}°</b></button></li>`).join('')}</ol>` : '<p>Das Geländemodell zeigt auf der Linie keine Stelle ab 30 Grad.</p>'}
      <p class="small soft" style="margin-top:10px">Skeet prüft nur die Linie im Umkreis von etwa 15 m. Hänge darüber und kleine Steilhänge fehlen. „Nicht genannt“ heißt nicht sicher.</p>
      ${extra}
      <h2>Dein Tempo im Aufstieg</h2>${seg('pace', [[300, 'gemütlich'], [400, 'normal'], [550, 'sportlich']], pace())}<p class="small soft">${pace()} Höhenmeter pro Stunde. Pausen und Abfahrt sind nicht enthalten.</p>
      <div class="row">${t.id === 'link' ? '<button class="btn" data-act="keeproute">Bei mir speichern</button>' : ''}<button class="btn" data-act="linkroute">Link teilen</button><button class="btn" data-act="gpxroute">GPX speichern</button><button class="btn" data-act="offline" data-v="tour">Karte offline speichern</button></div>
      ${mine ? '<div class="row"><button class="btn text" data-act="editroute">Route ändern</button><button class="btn text" data-act="delroute">Route löschen</button></div>' : ''}`;
  };
  draw('<h2>Wetter oben</h2><p class="soft">Wetter laden …</p>');
  const top = t.p[s.top], url = `https://api.open-meteo.com/v1/forecast?latitude=${top[1].toFixed(3)}&longitude=${top[0].toFixed(3)}&elevation=${top[2]}&hourly=temperature_2m,snowfall,snow_depth,wind_gusts_10m,sunshine_duration&past_days=2&forecast_days=4&timezone=Europe%2FVienna`;
  const [w, g] = await Promise.all([S.cached(url, 60).catch(() => null), M.snowGrid().catch(() => null)]); if (!alive()) return;
  const D = w && [0, 1, 2, 3].map(n => dayValues(w.data, localDay(n))), line = (h, f) => `<tr><th scope="row">${h}</th>${D.map(x => `<td>${x ? f(x) : ''}</td>`).join('')}</tr>`;
  const lo = g && M.depthAt(g, t.p[0]), hi = g && M.depthAt(g, top), y = view.scrollTop;
  draw(`<h2>Wetter auf ${num(top[2])} m</h2>${D ? `<table><thead><tr><th></th>${[0, 1, 2, 3].map(n => `<th scope="col">${n ? date(Date.now() + n * 864e5, { weekday: 'short' }) : 'Heute'}</th>`).join('')}</tr></thead><tbody>${line('Neuschnee 48 h', d => num(d.fresh) + ' cm')}${line('Schneefall tagsüber', d => num(d.falling) + ' cm')}${line('Temperatur', d => `${num(d.tmin)}/${num(d.tmax)}°`)}${line('Böen', d => num(d.gust) + ' km/h')}${line('Sonne', d => num(d.sun) + ' h')}</tbody></table>` : '<p class="note">Das Wetter ist gerade nicht erreichbar.</p>'}
    ${hi != null ? `<h2>Schneehöhe</h2><p>${lo != null ? `${num(lo)} cm am Start, ` : ''}${num(hi)} cm oben (Modell)</p>` : ''}`);
  view.scrollTop = y;
}

/* ---------- Planer ---------- */
let plan = { w: [], p: null, id: null, n: '' }, job = 0;
export function planView() {
  const s = plan.p && statsFor(plan.p);
  M.showPins(plan.w);
  view.innerHTML = `<div class="best"><div class="head"><b>${plan.w.length < 2 ? 'Route planen' : `${num(s?.climb)} hm, ${s ? num(s.dist / 1000, 1) : '…'} km`}</b>${closeLink('#touren')}</div>
    ${plan.w.length < 2 ? `<span>${plan.w.length ? 'Tippe den nächsten Punkt an.' : 'Tippe auf der Karte den Startpunkt an und dann Punkt für Punkt den Weg.'}</span>` : s ? `<span>${hours(walkTime(s.climb, s.climbDist, pace()))} bis oben, bis ${s.max}° steil${s.steep.length ? `, ${s.steep.length === 1 ? '1 steile Stelle' : s.steep.length + ' steile Stellen'}` : ''}</span><div style="margin:8px -18px 0">${skyline(plan.p, s, 56)}</div>` : '<span>Höhen berechnen …</span>'}
    ${plan.w.length ? `<div class="row" style="margin-top:12px"><button class="btn" data-act="undo">Punkt zurück</button>${s ? '<button class="btn main" data-act="saveroute">Speichern</button>' : ''}</div>` : ''}</div>`;
}
async function recount() {
  const me = ++job; plan.p = null; const w = plan.w;
  M.showRoute(w.length > 1 ? w : null); planView(); if (w.length < 2) return;
  try { await loadReport(); const p = await terrainLine(w); if (me !== job) return; plan.p = p; M.showRoute(p); if (location.hash === '#planen') planView(); } catch { if (me === job) toast('Die Höhendaten sind nicht erreichbar.'); }
}
export function planTap(at) {
  if (plan.w.length && dist(plan.w.at(-1), at) > 15000) return toast('Dieser Punkt ist zu weit weg.');
  plan.w = [...plan.w, [+at[0].toFixed(5), +at[1].toFixed(5)]]; recount();
}
export const planRoute = () => plan.p || (plan.w.length > 1 ? plan.w : null);

function keep(t) {
  const list = own().filter(x => x.id !== t.id);
  try { S.pref('routes', [t, ...list]); return true; } catch { toast('Der Speicher ist voll. Lösche eine alte Route.'); return false; }
}
/** Route ohne Zeiten aus einer GPX-Datei */
export async function loadRouteFile(file) {
  const doc = new DOMParser().parseFromString(await file.text(), 'application/xml'), pts = tag => [...doc.getElementsByTagNameNS('*', tag)].map(e => [+e.getAttribute('lon'), +e.getAttribute('lat')]).filter(q => q.every(Number.isFinite) && (q[0] || q[1]) && Math.abs(q[0]) <= 180 && Math.abs(q[1]) <= 85);
  const trk = pts('trkpt'), line = trk.length > 1 ? trk : pts('rtept');
  if (line.length < 2) return toast('Diese Datei enthält keine Route.');
  const w = simplify(line, 8).map(q => q.map(v => +v.toFixed(5)));
  if (w.slice(1).reduce((s, q, i) => s + dist(w[i], q), 0) > 1e5) return toast('Diese Route ist länger als 100 km.');
  toast('Route laden …');
  let p; try { p = await terrainLine(w); } catch { return toast('Die Höhendaten sind nicht erreichbar.'); }
  const t = { id: 'own-' + Date.now(), n: ([...doc.getElementsByTagNameNS('*', 'name')].at(-1)?.textContent || file.name.replace(/\.gpx$/i, '')).trim().slice(0, 60), d: 'u', p: round(p), w };
  if (keep(t)) location.hash = '#tour/' + t.id;
}
const round = p => p.map(q => [+q[0].toFixed(5), +q[1].toFixed(5), ...q.slice(2)]);

/* ---------- Vorbereitung ---------- */
const CHECK = ['Lawinenbericht für heute gelesen', 'LVS-Gerät an jeder Person geprüft', 'Schaufel und Sonde in jedem Rucksack', 'Akku voll, Karte offline gespeichert', 'Alternative geplant, falls etwas nicht passt'];
const at = hm => { const [h, m] = (hm || '').split(':').map(Number), d = new Date(); if (!Number.isFinite(h)) return null; d.setHours(h, m, 0, 0); return +d; };
export function prepare() {
  const t = current, s = statsFor(t.p), need = walkTime(s.climb, s.climbDist, pace()) * 36e5, q = 9e5, turn = Math.ceil((Date.now() + need * 1.25) / q) * q, home = turn + Math.max(36e5, need / 2), hm = ms => new Date(ms).toTimeString().slice(0, 5);
  openDlg(`${dHead('Vor dem Start')}${CHECK.map(c => `<label class="opt"><span>${c}</span><input type="checkbox"></label>`).join('')}
    <div class="filters" style="margin-top:14px"><label>Spätestens umkehren<input type="time" id="turn" value="${hm(turn)}"></label><label>Zurück bis<input type="time" id="home" value="${hm(home)}"></label></div>
    <p class="small soft">Der Vorschlag rechnet mit einem Start jetzt. Passe die Zeiten an.</p>
    <div class="row"><button class="btn main" data-act="starttour">Tour starten</button><button class="btn" data-act="tellhome">Nachricht für daheim</button></div>`);
}
const linkOf = t => t.id === 'link' || t.id.startsWith('own-') ? `${base()}#route/${encode(simplify(t.w || t.p.map(q => q.slice(0, 2)), 8))}/${encodeURIComponent(nameOf(t))}` : `${base()}#tour/${t.id}`;

/* ---------- Tour-Modus ---------- */
let tour = S.pref('tour'), stats = tour && statsFor(tour.p), audio, live = null;
export const activeTour = () => rec.on ? tour : null;
document.addEventListener('pointerdown', () => { if (tour && !audio) try { audio = new AudioContext(); } catch { /* ohne Ton */ } audio?.resume?.(); });
function alarm(text) {
  toast(text); live = { ...live, text, t: Date.now() }; if (window.SkeetApp) window.SkeetApp.alarm(text); else navigator.vibrate?.([300, 150, 300]);
  const p = $('#pocket p'); if (p) p.textContent = text;
  if (audio) for (const [f, d] of [[880, 0], [660, 0.25], [880, 0.5]]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.value = 0.25; o.connect(g).connect(audio.destination); o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.2); }
}
export function endTour() { const n = tour && nameOf(tour); tour = stats = live = null; S.pref('tour', null); return n; }
/** Prüft Fortschritt, Umkehrzeit, Abweichung und die nächste steile Stelle. a = analyse(rec.points) */
export function tick(a) {
  if (!tour || !rec.on || !a.points.length) return null;
  const i = a.points.length - 1, q = a.points[i], r = progress(tour.p, stats.cum, [q[1], q[2]], tour.m || 0), now = q[0], on = r.off < 80;
  if (on) tour.m = r.m;
  let j = i; while (j > 0 && now - a.points[j][0] < 6e5) j--;
  const span = (now - a.points[j][0]) / 36e5, gain = a.alt[i] - a.alt[j], rate = span > 0.08 && gain > 15 ? gain / span : null;
  const done = stats.upTo[Math.min(stats.top, r.i)], left = Math.max(0, stats.climb - done), way = Math.max(0, stats.climbDist - (tour.m || 0)), top = way < 40, eta = top ? null : now + walkTime(left, way, Math.max(120, Math.min(1500, rate || pace()))) * 36e5;
  if (top) tour.topped = true;
  if (q[5] <= 40 && r.off > 80) { tour.out = (tour.out || 0) + 1; if (tour.out === 3) alarm(`Du bist ${num(r.off)} m neben der Route.`); } else if (r.off < 40) tour.out = 0;
  if (tour.turn && now > tour.turn && !tour.turned) { tour.turned = true; if (!tour.topped) alarm(`Es ist ${clock(tour.turn)} Uhr. Deine Umkehrzeit ist erreicht.`); }
  // Nur ab 35 Grad und mit Abstand, sonst überhört man die Warnungen
  const next = on && stats.steep.findIndex((x, k) => x.deg >= 35 && !tour.warned.includes(k) && stats.cum[x.a] - (tour.lastWarn ?? -1e9) > 300 && stats.cum[x.a] > tour.m - 20 && stats.cum[x.a] - tour.m < 150);
  if (next !== false && next >= 0) { const x = stats.steep[next]; tour.warned.push(next); tour.lastWarn = stats.cum[x.a]; alarm(`Steile Stelle voraus: bis ${x.deg}°, Hang ${dirs(x.dirs)}.${x.names.size ? ` Der Bericht nennt ${[...x.names].join(', ')}.` : ''}`); }
  S.pref('tourstate', { m: tour.m, warned: tour.warned, lastWarn: tour.lastWarn, turned: tour.turned, topped: tour.topped });
  return { off: r.off, left, eta, rate, m: tour.m || 0, top: tour.topped, late: eta && tour.turn && eta > tour.turn && !tour.topped };
}
export function tourPanel(k) {
  if (!tour || !k) return '';
  const cell = (l, v, u = '') => `<div><dt>${l}</dt><dd>${v}<small>${u}</small></dd></div>`;
  return `<dl class="nums">${k.top ? cell('Ziel', 'oben') : cell('Noch bis oben', num(k.left), 'hm')}${k.top ? '' : cell('Ankunft', clock(k.eta), 'Uhr')}${cell('Steigrate', k.rate ? num(k.rate) : '–', 'hm/h')}${cell('Umkehren bis', tour.turn ? clock(tour.turn) : '–', tour.turn ? 'Uhr' : '')}</dl>
    ${k.off > 80 ? `<p class="note warn">Du bist ${num(k.off)} m neben der Route.</p>` : k.late ? '<p class="note warn">Bei diesem Tempo kommst du erst nach deiner Umkehrzeit oben an.</p>' : live && Date.now() - live.t < 9e4 ? `<p class="note warn">${esc(live.text)}</p>` : ''}
    <div style="margin:0 -20px">${skyline(tour.p, stats, 90, k.m)}</div>`;
}
if (tour) Object.assign(tour, S.pref('tourstate') || {});

export const tourActs = {
  plan: () => { plan = { w: [], p: null, id: null, n: '' }; M.showRoute(null); location.hash = '#planen'; },
  undo: () => { plan.w = plan.w.slice(0, -1); recount(); },
  saveroute: () => openDlg(`${dHead('Route speichern')}<label class="field">Name<input id="rname" maxlength="60" value="${esc(plan.n)}" placeholder="zum Beispiel Madrisa mit Papa"></label><div class="row"><button class="btn main" data-act="savenow">Speichern</button></div>`),
  savenow: () => { const t = { id: plan.id || 'own-' + Date.now(), n: $('#rname').value.trim() || null, d: 'u', p: round(plan.p), w: plan.w }; if (keep(t)) { dlg.close(); location.hash = '#tour/' + t.id; } },
  editroute: () => { plan = { w: current.w, p: current.p, id: current.id, n: current.n || '' }; location.hash = '#planen'; },
  keeproute: () => { const t = { ...current, id: 'own-' + Date.now(), p: round(current.p) }; if (keep(t)) { toast('Route gespeichert'); location.replace('#tour/' + t.id); } },
  delroute: () => openDlg(`<h2>Route löschen?</h2><p>Die Route ist danach endgültig weg.</p><div class="row"><button class="btn main" data-act="delnow">Löschen</button><button class="btn" data-act="close">Behalten</button></div>`),
  delnow: () => { S.pref('routes', own().filter(t => t.id !== current.id)); dlg.close(); location.hash = '#touren'; toast('Route gelöscht'); },
  routefile: () => $('#gpxroute').click(),
  linkroute: () => shareText(`Skitour „${nameOf(current)}“ in Skeet: ${linkOf(current)}`),
  gpxroute: () => give(new File([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Skeet" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(nameOf(current))}</name><trkseg>\n${current.p.map(q => `<trkpt lat="${q[1]}" lon="${q[0]}"><ele>${q[2]}</ele></trkpt>`).join('\n')}\n</trkseg></trk></gpx>`], `${nameOf(current).replace(/[^\wäöüÄÖÜß-]+/g, '-')}.gpx`, { type: 'application/gpx+xml' })),
  steep: v => { const s = statsFor(current.p), x = s.steep[v]; M.frame(boxOf(current.p.slice(Math.max(0, x.a - 3), x.b + 4)), cover()); view.classList.remove('tall'); view.scrollTop = 0; },
  prepare, tellhome: () => shareText(`Ich gehe heute auf Skitour: ${nameOf(current)}.\nUmkehr spätestens um ${$('#turn').value} Uhr, zurück bis ${$('#home').value} Uhr.\nRoute: ${linkOf(current)}\nWenn ich mich bis dahin nicht melde, ruf mich an. Bergrettung in Österreich: 140.`),
  /** begin startet die Aufnahme (kommt aus app.js) */
  starttour: begin => {
    if (rec.on) return toast('Es läuft schon eine Aufnahme. Beende sie zuerst.');
    tour = { id: current.id, n: nameOf(current), p: current.p, turn: at($('#turn').value), m: 0, warned: [] }; stats = statsFor(tour.p); live = null;
    try { S.pref('tour', tour); S.pref('tourstate', null); } catch { /* läuft ohne Sicherung weiter */ }
    dlg.close(); begin();
  },
};
