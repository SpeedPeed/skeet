import { cached } from './store.js';
import { DANGER } from './map.js';

const LEVEL = { no_snow: 0, no_rating: 0, low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
export const NAME = ['keine Angabe', 'gering', 'mäßig', 'erheblich', 'groß', 'sehr groß'];
export const PROBLEM = { new_snow: 'Neuschnee', wind_slab: 'Triebschnee', persistent_weak_layers: 'Altschnee', wet_snow: 'Nassschnee', gliding_snow: 'Gleitschnee', cornices: 'Wechten', no_distinct_avalanche_problem: 'Kein ausgeprägtes Problem', favourable_situation: 'Günstige Situation' };
const PERIOD = { earlier: 'Vormittag', later: 'Nachmittag' };
export const ORIGINAL = 'https://warnung.vorarlberg.at/vtgdb/dist/index.html#//lwd_lagebericht_de.html';

const local = d => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
/** Liefert den Bericht für heute und, ab ca. 17 Uhr, für morgen. */
export async function reports() {
  const one = async d => { const day = local(d), r = await cached(`https://static.avalanche.report/eaws_bulletins/${day}/${day}-AT-08.de.json`, 10); return { list: r.data.bulletins, stale: r.stale, day }; };
  const [a, b] = await Promise.allSettled([one(0), one(1)]);
  const out = [a.value, b.value].filter(r => r?.list?.length);
  if (!out.length) throw a.reason;
  return out;
}
export const levelOf = b => Math.max(0, ...(b.dangerRatings || []).map(r => LEVEL[r.mainValue] ?? 0));
export const levels = list => Object.fromEntries(list.flatMap(b => b.regions.map(r => [r.regionID, levelOf(b)])));
export const regions = list => list.flatMap(b => b.regions.map(r => ({ id: r.regionID, name: r.name }))).sort((a, b) => a.name.localeCompare(b.name, 'de'));

const bound = v => v === 'treeline' ? 'der Waldgrenze' : `${v} m`;
const where = e => !e ? '' : e.lowerBound && e.upperBound ? `von ${bound(e.lowerBound)} bis ${bound(e.upperBound)}` : e.lowerBound ? `oberhalb ${bound(e.lowerBound)}` : e.upperBound ? `unterhalb ${bound(e.upperBound)}` : '';
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], DE = { NE: 'NO', E: 'O', SE: 'SO' };
function rose(aspects = []) {
  const at = (deg, r) => `${(50 + r * Math.sin(deg * Math.PI / 180)).toFixed(1)} ${(50 - r * Math.cos(deg * Math.PI / 180)).toFixed(1)}`;
  const names = DIRS.filter(d => aspects.includes(d)).map(d => DE[d] || d).join(', ');
  return `<svg class="rose" viewBox="0 0 100 100" role="img" aria-label="Hangrichtungen: ${names || 'keine Angabe'}">${DIRS.map((d, i) => `<path d="M50 50L${at(i * 45 - 22.5, 36)}A36 36 0 0 1 ${at(i * 45 + 22.5, 36)}Z" fill="${aspects.includes(d) ? '#14213a' : '#dfe7f0'}"/>`).join('')}<text x="50" y="11">N</text><text x="94" y="54">O</text><text x="50" y="98">S</text><text x="6" y="54">W</text></svg>`;
}
const badge = l => `<span class="n" style="background:${DANGER[l]};color:${l > 3 ? '#fff' : '#14213a'}">${l || '?'}</span>`;

export function render(b, esc, fmt) {
  const l = levelOf(b), sec = (h, t) => t ? `<h2>${h}</h2><p class="text">${esc(t)}</p>` : '';
  const act = b.avalancheActivity || {}, tend = b.tendency?.[0], prog = b.customData?.ALBINA?.tendencyProgression;
  const varied = b.dangerRatings.length > 1 || where(b.dangerRatings[0]?.elevation) || PERIOD[b.dangerRatings[0]?.validTimePeriod];
  return `<div class="level">${badge(l)}<div><b>Stufe ${l || '?'}, ${NAME[l]}</b>${varied ? b.dangerRatings.map(r => `<div>${LEVEL[r.mainValue]} ${NAME[LEVEL[r.mainValue]]} ${where(r.elevation)} ${PERIOD[r.validTimePeriod] || ''}</div>`).join('') : ''}</div></div>
    ${act.highlights ? `<p><strong>${esc(act.highlights)}</strong></p>` : ''}
    <h2>Lawinenprobleme</h2>
    ${(b.avalancheProblems || []).map(p => `<div class="problem">${rose(p.aspects)}<div><b>${PROBLEM[p.problemType] || esc(p.problemType)}</b><div>${where(p.elevation) || 'in allen Höhen'}</div><div class="soft">${PERIOD[p.validTimePeriod] || ''}</div></div></div>`).join('') || '<p class="soft">Der Bericht nennt kein ausgeprägtes Problem.</p>'}
    ${sec('Gefahrenstellen', act.comment)}
    ${sec('Schneedecke', b.snowpackStructure?.comment)}
    ${sec('Wetter', b.weatherForecast?.comment)}
    ${tend ? sec('Tendenz', [tend.highlights, tend.comment].filter(Boolean).join('\n')) : ''}
    ${prog ? week(prog, b, fmt) : ''}`;
}
function week(p, b, fmt) {
  const r = Object.entries(p.dangerRatings || {}).find(([id]) => b.regions.some(x => x.regionID === id))?.[1];
  return r ? `<h2>Letzte Tage</h2><div class="week">${r.map((v, i) => `<span style="background:${DANGER[LEVEL[v] ?? 0]};color:${LEVEL[v] > 3 ? '#fff' : '#14213a'}" aria-label="${fmt(p.dates[i])}: Stufe ${LEVEL[v]}">${LEVEL[v]}</span>`).join('')}</div>` : '';
}
