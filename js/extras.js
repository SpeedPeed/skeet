// Punkt und Treffpunkt, Rückflug, Saison
import * as M from './map.js';

import { $, view, esc, num, date, closeLink, toast, openDlg, dHead, base, shareText, ui, give } from './ui.js';
import { terrainAt, zonesAt } from './relief.js';
import { inReport, dist, sun, incidence } from './terrain.js';
import { faceName, loadReport } from './slopes.js';

/* ---------- Punkt und Treffpunkt: #punkt/lon,lat[/JJJJ-MM-TT/HHMM/Name] ---------- */
let point;
const way = to => { if (!ui.me) return ''; const m = dist(ui.me, to); return m < 1000 ? `${num(m)} m von dir entfernt` : `${num(m / 1000, 1)} km von dir entfernt`; };
export async function pointView([at, day, hm, name], alive) {
  const p = (at || '').split(',').map(Number), meet = /^\d{4}-\d\d-\d\d$/.test(day || '') && /^([01]\d|2[0-3])[0-5]\d$/.test(hm || '');
  if (p.length !== 2 || !(p[0] > 5 && p[0] < 18 && p[1] > 44 && p[1] < 50)) { toast('Dieser Link enthält keinen gültigen Ort.'); return location.replace('#karte'); }
  point = p; M.showPins([p], true); let n = ''; try { n = decodeURIComponent(name || '').slice(0, 60); } catch { /* ohne Namen */ }
  if (meet) M.map.easeTo({ center: p, zoom: 14 });
  const head = t => `<div class="best"><div class="head"><b>${t}</b>${closeLink('#karte')}</div>`, title = meet ? `${n ? esc(n) + ', ' : 'Treffpunkt, '}${hm.slice(0, 2)}:${hm.slice(2)} Uhr` : 'Dieser Punkt';
  view.innerHTML = head(title) + '<span>Gelände laden …</span></div>';
  const [t, g] = await Promise.all([terrainAt(p).catch(() => null), M.snowGrid().catch(() => null), loadReport()]); if (!alive()) return;
  const depth = g && M.depthAt(g, p), z = zonesAt(p), names = t ? inReport(z, t[3], t[4], t[2]) : [], s = sun(Date.now(), ...p);
  view.innerHTML = head(meet || !t ? title : `${num(t[2])} m`) + (meet ? `<span>${date(day + 'T12:00')}${t ? `, auf ${num(t[2])} m` : ''}${way(p) ? ', ' + way(p) : ''}</span>` : '') +
    (t ? `<span class="line">${t[3] < 5 ? 'Flach' : `${faceName(t[4])}, bis ${t[3]}° steil`}${depth != null ? `, ${num(depth)} cm Schnee (Modell)` : ''}${!meet && way(p) ? `, ${way(p)}` : ''}</span>${names.length ? `<span class="line con">Der Lawinenbericht nennt hier: ${names.join(', ')}</span>` : t[3] >= 30 ? `<span class="line con">${z ? 'Steilhang. Der Bericht nennt ihn nicht, das heißt nicht sicher.' : 'Steilhang. Für diesen Ort liegt kein Bericht vor.'}</span>` : ''}${s.alt > 0 && t[3] >= 5 && incidence(s, t[3], t[4]) <= 0 ? '<span class="line">Der Hang liegt gerade im eigenen Schatten.</span>' : ''}` : '<span>Die Geländedaten sind nicht erreichbar.</span>') +
    `<div class="row" style="margin-top:12px">${meet ? `<button class="btn main" data-act="me">Mein Standort</button><button class="btn" data-act="meetagain">Weiterschicken</button>` : '<button class="btn main" data-act="meet">Hier treffen</button>'}</div></div>`;
}
export const extraActs = {
  meet: () => { const d = new Date(Math.ceil((Date.now() + 9e5) / 9e5) * 9e5); openDlg(`${dHead('Treffpunkt')}<div class="filters"><label>Uhrzeit<input type="time" id="mtime" value="${d.toTimeString().slice(0, 5)}"></label><label>Name<input id="mname" maxlength="40" placeholder="Talstation"></label></div><div class="row"><button class="btn main" data-act="sendmeet">Link schicken</button></div><p class="small soft" style="margin-top:12px">Deine Kollegen öffnen den Link und sehen den Ort auf ihrer Karte.</p>`); },
  sendmeet: () => {
    const hm = $('#mtime').value; if (!hm) return toast('Wähle eine Uhrzeit.');
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, n = $('#mname').value.trim(), hash = `#punkt/${point.map(v => v.toFixed(5)).join(',')}/${day}/${hm.replace(':', '')}${n ? '/' + encodeURIComponent(n) : ''}`;
    shareText(`Treffpunkt${n ? ' ' + n : ''} um ${hm} Uhr: ${base()}${hash}`); location.hash = hash;
  },
  meetagain: () => shareText(`Treffpunkt: ${location.href}`),
  land: () => land(),
};

/* ---------- Rückflug ---------- */
let frameId, landing;
/** path: [[lon, lat], …]; label(i) liefert den Text zur Stelle i; back = was danach passiert. */
export function fly(path, label, back) {
  land(); const keep = [0]; // Pausen und GPS-Rauschen überspringen
  for (let i = 1; i < path.length; i++) if (dist(path[keep.at(-1)], path[i]) > 12) keep.push(i);
  if (keep.length < 3) return toast('Diese Spur ist zu kurz für einen Flug.');
  const p = keep.map(i => path[i]), cum = [0]; for (let i = 1; i < p.length; i++) cum[i] = cum[i - 1] + dist(p[i - 1], p[i]);
  const total = cum.at(-1), time = Math.max(20, Math.min(75, total / 320)) * 1000, was = { center: M.map.getCenter(), zoom: M.map.getZoom(), pitch: M.map.getPitch(), bearing: M.map.getBearing() };
  let k = 1; const pos = m => { m = Math.max(0, Math.min(total, m)); while (k > 1 && cum[k - 1] > m) k--; while (k < p.length - 1 && cum[k] < m) k++; const t = (m - cum[k - 1]) / (cum[k] - cum[k - 1] || 1); return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t]; };
  const mean = (m, r) => { let x = 0, y = 0; for (let i = -3; i <= 3; i++) { const q = pos(m + i * r / 3); x += q[0] / 7; y += q[1] / 7; } return [x, y]; }; // ruhige Kamera
  const look = m => { const a = mean(m - 150, 300), b = mean(m + 350, 300); return Math.atan2((b[0] - a[0]) * 0.68, b[1] - a[1]) * 57.2958; };
  document.body.classList.add('flying'); $('#flight').hidden = false; M.set3d(true); M.map.stop();
  let bearing = look(0), t0, last;
  landing = () => { cancelAnimationFrame(frameId); landing = null; document.body.classList.remove('flying'); $('#flight').hidden = true; M.map.jumpTo(was); if (!ui.is3d) M.set3d(false); if (ui.me) M.setMe(...ui.me); else M.hideMe(); back?.(); };
  const step = t => {
    t0 ??= t; const f = Math.min(1, (t - t0) / time), m = f * total, at = pos(m), i = keep[k];
    let d = (look(m) - bearing + 540) % 360 - 180; bearing += d * Math.min(1, (t - (last ?? t)) / 900); last = t;
    M.map.jumpTo({ center: mean(m, 200), zoom: 14.2, pitch: 66, bearing }); M.setMe(...at);
    $('#flight b').textContent = label(i); $('#flight i').style.width = f * 100 + '%';
    if (f < 1) frameId = requestAnimationFrame(step); else frameId = setTimeout(land, 1200);
  };
  frameId = requestAnimationFrame(step);
}
export function land() { landing?.(); }

/* ---------- Saison ---------- */
export function records(list) {
  if (list.length < 2) return '';
  const best = (l, f, show) => { const d = list.reduce((m, x) => f(x) > f(m) ? x : m); return f(d) > 0 && Number.isFinite(f(d)) ? `<li><a href="#tag/${d.id}"><span>${l}<br><span class="small soft">${esc(d.name)}, ${date(d.id, { day: 'numeric', month: 'long' })}</span></span><b>${show(f(d))}</b></a></li>` : ''; };
  return `<h2>Rekorde</h2><ul class="recs">${best('Schnellste Abfahrt', d => d.stats.max, v => num(v * 3.6) + ' km/h')}${best('Meiste Höhenmeter', d => d.stats.down, v => num(v) + ' hm')}${best('Meiste Abfahrten', d => d.stats.runs, v => num(v))}${best('Längster Aufstieg zu Fuß', d => d.stats.climbed, v => num(v) + ' hm')}${best('Höchster Punkt', d => d.stats.hi ?? 0, v => num(v) + ' m')}</ul><div class="row"><button class="btn" data-act="season">Saison als Bild teilen</button></div>`;
}
/** Alle Skitage als hintereinander liegende Bergketten. */
export async function seasonImage(list, title) {
  const cv = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 }), g = cv.getContext('2d'), F = (w, s) => { g.font = `${w} ${s}px Schibsted`; };
  await document.fonts.load('800 80px Schibsted');
  g.fillStyle = '#e6edf5'; g.fillRect(0, 0, 1080, 1350); g.fillStyle = '#14213a'; F(800, 96); g.fillText(title, 80, 180, 920);
  const sum = k => list.reduce((n, d) => n + d.stats[k], 0);
  [['Skitage', String(list.length), ''], ['Abfahrt', num(sum('down')), 'hm'], ['Strecke', num(sum('dist') / 1000), 'km'], ['Höchsttempo', num(Math.max(...list.map(d => d.stats.max)) * 3.6), 'km/h']].forEach(([l, v, u], i) => {
    const x = 80 + i % 2 * 480, y = 300 + (i >> 1) * 180; F(500, 38); g.fillStyle = '#52617a'; g.fillText(l, x, y); F(800, 84); g.fillStyle = '#14213a'; g.fillText(v, x, y + 86); const w = g.measureText(v).width; F(600, 38); g.fillText(u, x + w + 14, y + 86);
  });
  const R = [...list].reverse().filter(d => d.profile), n = R.length, gap = Math.min(110, 470 / Math.max(1, n));
  R.forEach((d, r) => {
    const P = d.profile, a = P.map(q => q[0]), lo = Math.min(...a), sp = Math.max(300, Math.max(...a) - lo), y0 = 1240 - (n - 1 - r) * gap, X = i => i / (P.length - 1) * 1080, Y = i => y0 - (a[i] - lo) / sp * 170, k = n > 1 ? r / (n - 1) : 1;
    g.fillStyle = `rgb(${212 - 70 * k},${224 - 52 * k},${238 - 22 * k})`; g.beginPath(); g.moveTo(0, 1350); P.forEach((_, i) => g.lineTo(X(i), Y(i))); g.lineTo(1080, 1350); g.fill();
    g.strokeStyle = '#d6127c'; g.globalAlpha = 0.35 + 0.65 * k; g.lineWidth = 3 + 4 * k; g.lineCap = 'round'; g.beginPath(); for (let i = 1; i < P.length; i++) if (P[i][1]) { g.moveTo(X(i - 1), Y(i - 1)); g.lineTo(X(i), Y(i)); } g.stroke(); g.globalAlpha = 1;
  });
  F(800, 44); g.fillStyle = '#14213a'; g.fillText('Skeet', 80, 1305);
  give(new File([await new Promise(r => cv.toBlob(r, 'image/png'))], 'skeet-saison.png', { type: 'image/png' }));
}

