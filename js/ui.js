// Gemeinsame Helfer für alle Ansichten
import * as S from './store.js';

export const $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const num = (n, d = 0) => (n || 0).toLocaleString('de-AT', { maximumFractionDigits: d, minimumFractionDigits: d });
export const date = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(d).toLocaleDateString('de-AT', o);
export const clock = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
export const dur = ms => { const m = Math.floor(ms / 6e4); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const icon = n => `<svg><use href="#i-${n}"/></svg>`;
export const closeLink = to => `<a class="x" href="${to}" aria-label="Schließen">${icon('close')}</a>`;
export const GRIP = '<button class="grip" data-act="grip" aria-label="Blatt vergrößern oder verkleinern"></button>';
export const localDay = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** 1. September der laufenden Saison */
export const seasonStart = () => { const n = new Date(); return +new Date(n.getFullYear() - (n.getMonth() < 8), 8, 1); };
let toastTimer;
export const toast = t => { $('#toast').textContent = t; $('#toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 4500); };
export const dayName = n => n === 0 ? 'Heute' : n === 1 ? 'Morgen' : date(Date.now() + n * 864e5, { weekday: 'long' });
export const seg = (act, items, on) => `<div class="seg" role="group">${items.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
export const offlineNote = (stale, at) => stale ? `<p class="note">Kein Netz. Stand: ${date(at, { day: 'numeric', month: 'numeric' })}, ${clock(at)} Uhr.</p>` : '';
export const failNote = what => `<div class="note warn"><p>${what} Prüfe die Verbindung.</p><div class="row"><button class="btn" data-act="retry">Neu laden</button></div></div>`;
export const openDlg = html => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); };
export const dHead = t => `<div class="head"><h2>${t}</h2><button class="x" data-act="close" aria-label="Schließen">${icon('close')}</button></div>`;
export const DIFF = { e: 'leicht', m: 'mittel', s: 'schwer', f: 'Skiroute' };
export const cover = () => innerWidth < 760 ? 0.56 : 0;
export const bounds = (p, x = 1) => p.reduce((b, q) => [Math.min(b[0], q[x]), Math.min(b[1], q[x + 1]), Math.max(b[2], q[x]), Math.max(b[3], q[x + 1])], [180, 90, -180, -90]);
export const base = () => location.origin + location.pathname;

export const app = window.SkeetApp; // App für Android und iPhone
export async function give(file) {
  if (app) { const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); }); if (!app.shareFile(file.name, file.type, url.split(',')[1])) toast('Die Datei ließ sich nicht speichern.'); return; }
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); toast('Datei gespeichert');
}
export async function shareText(text) {
  if (app) return app.shareText(text);
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  try { await navigator.clipboard.writeText(text); toast('Text kopiert'); } catch { openDlg(`${dHead('Text kopieren')}<textarea readonly rows="6">${esc(text)}</textarea>`); }
}

export const ui = {
  layers: { over: 'depth', piste: true, tour: true, nordic: false, hut: true, ...S.pref('layers') }, tourOver: 'danger',
  pass: S.pref('pass') ?? 'LM', day: new Date().getHours() < 14 ? 0 : 1, is3d: true, me: null, avDay: 0, region: S.pref('region') || 'AT-08-06', snowTab: 'gebiete',
};
