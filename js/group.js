// Gruppe: Netz, Karte und Ansicht #gruppe[/Schlüssel/Name]
import * as M from './map.js';
import * as S from './store.js';
import * as C from './crew.js';
import { rec } from './rec.js';
import { analyse } from './track.js';
import { dist } from './terrain.js';
import { $, view, dlg, esc, num, clock, date, GRIP, closeLink, seg, toast, openDlg, dHead, base, shareText, ui, cover, bounds, localDay, seasonStart, app } from './ui.js';

// Adresse der Firebase Realtime Database. Leer = die Gruppe ist ausgeblendet.
const DB = location.hostname === 'localhost' ? 'http://localhost:5178' : 'https://skeet-2f0a4-default-rtdb.europe-west1.firebasedatabase.app';
export const ready = !!DB;

let g = S.pref('group'), keys, raw = (g && S.pref('groupdata')) || {}, crew = [], es, heard = 0, offline = false, dirty = !!g, job = Promise.resolve(), span = 'today', metric = 'down', invite = null;
const seen = new Map(); // Geheimtext -> geprüfter Eintrag
const url = (id = '') => `${DB}/g/${keys.gid}${id && '/' + id}.json`;
const inView = () => view.dataset.v?.startsWith('gruppe');
const HOUR = 36e5, OLD = 5 * 6e4;
const age = t => { const s = Math.max(0, Date.now() - t) / 1000; return s < 45 ? 'gerade eben' : s < 3600 ? `vor ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `vor ${Math.round(s / 3600)} h` : date(t, { day: 'numeric', month: 'numeric' }); };
const metres = m => m < 1000 ? `${num(m)} m` : `${num(m / 1000, 1)} km`;
const placed = m => m.p && Date.now() - m.p.t < 12 * HOUR;
const live = m => m.on && placed(m) && Date.now() - m.p.t < OLD;

/* ---------- Senden ---------- */
async function mine() {
  const a = rec.on && rec.points.length ? analyse(rec.points) : null, last = rec.points.at(-1), from = seasonStart(), today = +new Date(localDay(0) + 'T00:00');
  const all = (await S.days()).filter(d => d.id >= from), now = a ? [a.stats] : [], s = a?.segments.at(-1), old = all.filter(d => d.id >= today), dates = new Set(all.map(d => new Date(d.id).toDateString()));
  if (a) dates.add(new Date().toDateString());
  return { n: g.n, c: g.c, on: rec.on, s: s?.type || '', p: rec.on && g.share && last ? [last[1], last[2], last[3] == null ? null : Math.round(last[3]), Math.max(0, Date.now() - last[0])] : null,
    day: localDay(0), h: { ...C.tally([...old.map(d => d.stats), ...now]) }, y: { ...C.tally([...all.map(d => d.stats), ...now]), days: dates.size } };
}
async function put() {
  if (!g || !ready) return;
  try {
    keys ??= await C.open(g.key);
    const r = await fetch(url(g.id) + '?print=silent', { method: 'PUT', body: JSON.stringify({ d: await C.seal(keys.aes, g.id, await mine()), t: { '.sv': 'timestamp' } }), signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('HTTP ' + r.status); dirty = false;
  } catch { dirty = true; }
}
/** Schickt den eigenen Stand. Aufträge laufen nacheinander, damit kein alter Stand einen neuen überholt. */
export const publish = () => { dirty = true; return job = job.then(put); };

/* ---------- Empfangen ---------- */
async function digest() {
  const me = g, list = []; if (!g) { crew = []; return draw(); }
  keys ??= await C.open(g.key);
  for (const id in raw) {
    const { d, t } = raw[id] || {}, k = id + d + t; if (typeof d !== 'string') continue;
    if (!seen.has(k)) { let m = null; try { m = C.clean(id, await C.unseal(keys.aes, id, d), t); } catch { /* fremder oder kaputter Eintrag */ } if (seen.size > 500) seen.clear(); seen.set(k, m); }
    if (seen.get(k)) list.push(seen.get(k));
  }
  if (me !== g) return;
  crew = list.sort((a, b) => a.n.localeCompare(b.n)); draw();
}
const hear = e => { heard = Date.now(); offline = false; if (e.type === 'keep-alive' || !g) return; try { raw = C.patch(raw, e.type, JSON.parse(e.data)); } catch { return; } try { S.pref('groupdata', raw); } catch { /* Speicher voll */ } digest(); };
function hush() { es?.close(); es = null; }
/** Hört nur zu, solange jemand auf den Bildschirm schaut. */
export async function sync() {
  if (!g || !ready || document.hidden || !$('#pocket').hidden) return hush();
  if (es && (es.readyState === 2 || Date.now() - heard > 80000)) { hush(); offline = true; draw(); }
  if (es) return;
  keys ??= await C.open(g.key); if (es || !g) return;
  heard = Date.now(); es = new EventSource(url());
  for (const t of ['put', 'patch', 'keep-alive']) es.addEventListener(t, hear);
  es.onerror = () => { if (!offline) { offline = true; draw(); } };
}

/* ---------- Karte ---------- */
export function draw() {
  const hide = view.dataset.v?.startsWith('tag') || document.body.classList.contains('flying');
  M.showFriends(hide ? [] : crew.filter(m => m.id !== g?.id && placed(m)).map(m => ({ id: m.id, at: m.p.at, c: m.c, k: C.initials(m.n), n: live(m) ? m.n : `${m.n}, ${age(m.p.t)}`, old: !live(m) })));
  const b = $('#tools [data-act=group]'), n = crew.filter(m => m.id !== g?.id && live(m)).length; b.hidden = !ready; b.dataset.n = n || ''; b.setAttribute('aria-label', n ? `Gruppe, ${n} am Berg` : 'Gruppe');
  const box = $('#g-live'); if (!box || !g) return;
  const html = body(); if (box.dataset.h === html) return;
  const f = box.contains(document.activeElement) && document.activeElement.dataset; box.innerHTML = html; box.dataset.h = html;
  if (f) box.querySelector(`[data-act="${f.act}"][data-v="${f.v}"]`)?.focus();
}
const badge = m => `<i class="who${live(m) || !placed(m) ? '' : ' old'}" style="background:${m.c}">${esc(C.initials(m.n))}</i>`;
const far = m => ui.me && m.id !== g.id ? `${metres(dist(ui.me, m.p.at))} von dir` : '';
const doing = m => ({ run: 'fährt ab', lift: 'im Lift', climb: 'steigt auf' }[m.s] || 'am Berg');
function status(m) {
  if (!placed(m)) return m.on && Date.now() - m.t < OLD ? 'am Berg, zeigt den Standort nicht' : `zuletzt da: ${age(m.t)}`;
  return [live(m) ? doing(m) : `letzter Standort ${age(m.p.t)}`, m.p.alt != null ? `${num(m.p.alt)} m` : '', far(m), live(m) ? age(m.p.t) : ''].filter(Boolean).join(', ');
}

/* ---------- Rangliste als Bergkette: Wer mehr hat, steht höher ---------- */
const METRIC = { down: ['Abfahrt', v => `${num(v)} hm`], max: ['Tempo', v => `${num(v * 3.6)} km/h`], dist: ['Strecke', v => `${num(v / 1000, 1)} km`], climbed: ['Aufstieg', v => `${num(v)} hm`] };
function peaks(list) {
  if (list.length < 2) return '';
  const W = 400, H = 150, n = Math.min(list.length, 8), top = list[0].v, gap = W / n;
  // Der Erste steht in der Mitte, die anderen abwechselnd links und rechts.
  const order = []; list.slice(0, n).forEach((e, i) => i % 2 ? order.push(e) : order.unshift(e));
  const at = order.map((e, i) => ({ e, x: gap * (i + .5), h: 22 + e.v / top * 92 }));
  const hill = ({ e, x, h }) => { const w = gap * .62 + h * .55, y = H - h; return `<path d="M${x - w} ${H}L${x - w * .55} ${y + h * .56}L${x - w * .4} ${y + h * .5}L${x} ${y}L${x + w * .28} ${y + h * .34}L${x + w * .42} ${y + h * .36}L${x + w} ${H}Z" fill="${e.m.c}"/><path d="M${x} ${y}L${x + w * .28} ${y + h * .34}L${x + w * .1} ${y + h * .27}L${x - w * .04} ${y + h * .38}L${x - w * .4 * .56} ${y + h * .28}Z" fill="#fff" opacity=".92"/>`; };
  return `<svg class="peaks" viewBox="0 0 ${W} ${H}" aria-hidden="true">${[...at].sort((a, b) => b.h - a.h).map(hill).join('')}${at.map(({ e, x, h }) => `<text x="${x}" y="${H - h - 8}">${esc(C.initials(e.m.n))}</text>`).join('')}</svg>`;
}
function board() {
  const l = C.rank(crew, span, metric, localDay(0)), show = METRIC[metric][1];
  const sub = m => { const s = span === 'today' ? m.today : m.season; return span === 'today' ? `${num(s.runs)} ${s.runs === 1 ? 'Abfahrt' : 'Abfahrten'}` : `${num(s.days)} ${s.days === 1 ? 'Skitag' : 'Skitage'}`; };
  return `<h2>Rangliste</h2>${seg('gspan', [['today', 'Heute'], ['season', 'Saison']], span)}${seg('gmetric', Object.entries(METRIC).map(([k, [t]]) => [k, t]), metric)}${l.length ? `${peaks(l)}<ol class="board">${l.map(e => `<li${e.m.id === g.id ? ' class="me"' : ''}><span class="no">${e.no}</span>${badge({ ...e.m, on: false, p: null })}<span><b>${esc(e.m.n)}</b>${e.m.id === g.id ? ' (du)' : ''}<br><span class="small soft">${sub(e.m)}</span></span><b>${show(e.v)}</b></li>`).join('')}</ol>` : `<p class="soft">${span === 'today' ? 'Heute hat noch niemand Werte. Drück am Lift auf Start.' : 'In dieser Saison hat noch niemand Werte.'}</p>`}`;
}
function body() {
  const rest = crew.filter(m => m.id !== g.id).sort((a, b) => live(b) - live(a) || !!placed(b) - !!placed(a) || b.t - a.t);
  return `${offline ? `<p class="note warn">Keine Verbindung zur Gruppe. Du siehst den letzten Stand.</p>` : ''}
    ${rest.length ? `<ul class="crew">${rest.map(m => `<li><button data-act="friend" data-v="${m.id}">${badge(m)}<span><b>${esc(m.n)}</b><br><span class="small soft">${status(m)}</span></span></button></li>`).join('')}</ul>` : '<p class="note">Du bist noch allein hier. Schick deinen Kollegen die Einladung.</p>'}${board()}`;
}

/* ---------- Ansicht ---------- */
const nameField = () => `<label class="field">Dein Name<input id="gname" maxlength="24" autocomplete="nickname" value="${esc(g?.n || S.pref('nick') || '')}"></label>`;
const PRIVACY = '<p class="small soft" style="margin-top:14px">Die Gruppe sieht deinen Namen und deine Skiwerte. Deinen Standort sieht sie nur während einer Aufnahme. Alles ist verschlüsselt: Nur wer den Link hat, kann es lesen.</p>';
export function groupView(key, name) {
  if (!ready) return location.replace('#karte');
  const top = (t, s = '') => `${GRIP}<div class="head"><div><h1>${t}</h1>${s}</div>${closeLink('#karte')}</div>`;
  invite = key ? C.readLink(`gruppe/${key}/${name || ''}`) : null;
  if (key && !invite) { toast('Dieser Einladungslink ist unvollständig.'); return location.replace('#gruppe'); }
  if (invite && invite.key === g?.key) return location.replace('#gruppe');
  if (invite) {
    const ios = /iPhone|iPad/.test(navigator.userAgent), other = !app && !navigator.standalone && (ios || /Android/.test(navigator.userAgent));
    view.innerHTML = `${top(esc(invite.name), '<p class="soft">Du bist eingeladen.</p>')}${other ? `<div class="note"><b>${ios ? 'Hast du Skeet als App oder auf dem Home-Bildschirm?' : 'Hast du die Android-App von Skeet?'}</b><p>Dann kopiere den Link. Öffne ${ios ? 'Skeet dort' : 'die App'}, tippe auf der Karte auf das Gruppen-Symbol und füge ihn ein.</p><div class="row"><button class="btn" data-act="gcopy">Link kopieren</button></div></div>` : ''}
      ${g ? `<p class="note warn">Du bist in „${esc(g.name)}“. Beim Beitreten verlässt du diese Gruppe.</p>` : ''}${nameField()}<div class="row"><button class="btn main" data-act="gjoin">Beitreten</button></div>${PRIVACY}`; return;
  }
  if (!g) {
    view.innerHTML = `${top('Gruppe')}<p style="margin:10px 0 16px">Seht euch gegenseitig auf der Karte und vergleicht eure Skitage.</p>${nameField()}<label class="field" style="margin-top:12px">Name der Gruppe<input id="gtitle" maxlength="40"></label><div class="row"><button class="btn main" data-act="gnew">Gruppe gründen</button></div>
      <h2>Du hast eine Einladung?</h2><label class="field">Einladungslink<input id="glink" inputmode="url" autocomplete="off"></label><div class="row"><button class="btn" data-act="gpaste">Link öffnen</button></div>${PRIVACY}`; return;
  }
  view.innerHTML = `${top(esc(g.name))}<div class="row" style="margin-top:12px"><button class="btn main" data-act="ginvite">Einladen</button><button class="btn" data-act="gall">Alle zeigen</button></div><div id="g-live"></div>
    <h2>Dein Standort</h2><label class="opt"><span>Der Gruppe zeigen<br><span class="small soft">Nur während einer Aufnahme</span></span><input type="checkbox" id="gshare" ${g.share ? 'checked' : ''}></label><p class="small soft">${app ? 'Skeet sendet auch bei gesperrtem Handy.' : 'Skeet sendet nur, solange es offen ist oder in der Tasche läuft. Bei gesperrtem Handy bleibt der letzte Standort stehen.'}</p>
    <div class="row"><button class="btn text" data-act="gleave">Gruppe verlassen</button></div>`;
  draw(); sync();
}
async function enter(key, name) {
  const n = $('#gname').value.trim(); if (!n) { $('#gname').focus(); return toast('Gib deinen Namen ein.'); }
  try {
    if (g) await quit();
    const k = await C.open(key), r = await fetch(`${DB}/g/${k.gid}.json`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const old = await r.json() || {}, used = new Set();
    for (const id in old) { try { used.add(C.clean(id, await C.unseal(k.aes, id, old[id].d), old[id].t)?.ci); } catch { /* zählt nicht */ } }
    const free = C.COLOURS.findIndex((_, i) => !used.has(i));
    keys = k; raw = old; g = { key, name, n, id: C.newId(), c: free < 0 ? Object.keys(old).length % C.COLOURS.length : free, share: true };
    S.pref('group', g); S.pref('nick', n); publish(); await digest(); if (location.hash === '#gruppe') groupView(); else location.replace('#gruppe');
  } catch { toast('Die Gruppe ist nicht erreichbar. Prüfe die Verbindung.'); }
}
async function quit() {
  const was = g, k = keys ??= await C.open(g.key); g = null; hush(); await job; // laufende Sendung abwarten, sonst käme der Eintrag zurück
  try { const r = await fetch(`${DB}/g/${k.gid}/${was.id}.json`, { method: 'DELETE', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('HTTP ' + r.status); } catch (e) { g = was; throw e; }
  keys = null; raw = {}; crew = []; S.pref('group', null); S.pref('groupdata', null); draw();
}
const inviteUrl = i => `${base()}#gruppe/${i.key}/${encodeURIComponent(i.name)}`;
export function friend(id) {
  const m = crew.find(x => x.id === id); if (!m) return;
  if (!placed(m)) return openDlg(`${dHead(esc(m.n))}<p>${status(m)}</p>${Date.now() - m.t > 24 * HOUR ? `<div class="row"><button class="btn text" data-act="gdrop" data-v="${m.id}">Aus der Gruppe entfernen</button></div>` : ''}`);
  M.map.easeTo({ center: m.p.at, zoom: Math.max(14, M.map.getZoom()), offset: !inView() ? [0, 0] : innerWidth < 760 ? [0, -innerHeight * cover() / 2] : [210, 0] });
  openDlg(`${dHead(esc(m.n))}<p>${status(m)}</p><p class="soft">Standort von ${clock(m.p.t)} Uhr</p><div class="row"><a class="btn main" href="#punkt/${m.p.at.map(v => v.toFixed(5)).join(',')}" data-act="close">Ort ansehen</a></div>`);
}
export const groupActs = {
  group: () => { location.hash = '#gruppe'; }, friend,
  gnew: () => enter(C.newKey(), $('#gtitle').value.trim() || 'Gruppe'),
  gjoin: () => enter(invite.key, invite.name),
  gpaste: () => { const l = C.readLink($('#glink').value); if (!l) return toast('Das ist kein Einladungslink von Skeet.'); location.hash = `#gruppe/${l.key}/${encodeURIComponent(l.name)}`; },
  gcopy: async () => { try { await navigator.clipboard.writeText(inviteUrl(invite)); toast('Link kopiert'); } catch { openDlg(`${dHead('Link kopieren')}<textarea readonly rows="4">${esc(inviteUrl(invite))}</textarea>`); } },
  ginvite: () => shareText(`Komm in unsere Skeet-Gruppe „${g.name}“: ${inviteUrl(g)}`),
  gall: () => { const p = crew.filter(placed).map(m => m.p.at); if (ui.me) p.push(ui.me); if (!crew.some(m => m.id !== g.id && placed(m))) return toast('Gerade zeigt niemand seinen Standort.'); const [w, s, e, n] = bounds(p, 0), x = (e - w) * .15, y = (n - s) * .15; M.frame([w - x, s - y, e + x, n + y], cover(), true); },
  gspan: v => { span = v; draw(); }, gmetric: v => { metric = v; draw(); },
  gleave: () => openDlg(`<h2>Gruppe verlassen?</h2><p>Skeet löscht deinen Eintrag aus der Gruppe. Deine Skitage bleiben auf dem Handy.</p><div class="row"><button class="btn main" data-act="gquit">Verlassen</button><button class="btn" data-act="close">Bleiben</button></div>`),
  gquit: async () => { dlg.close(); try { await quit(); groupView(); } catch { toast('Das geht nur mit Netz. Du bist noch in der Gruppe.'); sync(); } },
  gdrop: v => { const m = crew.find(x => x.id === v); if (m) openDlg(`<h2>${esc(m.n)} entfernen?</h2><p>Der Eintrag verschwindet für alle. Öffnet ${esc(m.n)} Skeet wieder, erscheint er neu.</p><div class="row"><button class="btn main" data-act="gdropok" data-v="${v}">Entfernen</button><button class="btn" data-act="close">Behalten</button></div>`); },
  gdropok: async v => { dlg.close(); try { const r = await fetch(url(v), { method: 'DELETE', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw 0; } catch { toast('Das hat nicht geklappt. Prüfe die Verbindung.'); } },
};
document.addEventListener('change', e => { if (e.target.id !== 'gshare' || !g) return; g.share = e.target.checked; S.pref('group', g); publish(); });
/** Nach dem Aufbau der Karte aufrufen. */
export function init() {
  if (!ready) return;
  let sent = 0;
  const beat = () => { if (g && Date.now() - sent > 14000) { sent = Date.now(); if (rec.on || dirty) publish(); sync(); draw(); } };
  setInterval(beat, 15000); addEventListener('skeettick', beat);
  document.addEventListener('visibilitychange', sync);
  addEventListener('online', () => { hush(); if (dirty) publish(); sync(); });
  draw(); if (g) { digest(); publish(); sync(); }
}
