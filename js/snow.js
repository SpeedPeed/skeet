// Bewertung eines Skitags von 0 bis 100. Alle Teile sind sichtbar begründet.
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));

/** d: { fresh cm in 48 h bis 8 Uhr, falling cm 8 bis 16 Uhr, depth cm|null, tmax °C, gust km/h, sun h } */
export function rate(d) {
  let score = clamp(d.fresh / 25) * 35 + clamp((d.depth ?? 40) / 80) * 25 + clamp((5 - d.tmax) / 7) * 20 + clamp((75 - d.gust) / 40) * 10 + clamp(d.sun / 6) * 10;
  if (d.gust > 75) score -= 15;
  if (d.falling > 15) score -= 10;
  if (d.depth != null && d.depth < 20) score = Math.min(score, 30);
  score = Math.round(clamp(score, 0, 100));
  const label = score >= 75 ? 'Sehr gut' : score >= 55 ? 'Gut' : score >= 35 ? 'Mittel' : 'Schwach';

  const pro = [], con = [];
  if (d.fresh >= 5) pro.push(`${Math.round(d.fresh)} cm Neuschnee`);
  if (d.depth != null) (d.depth >= 40 ? pro : con).push(d.depth >= 40 ? `${Math.round(d.depth)} cm Schnee oben` : `nur ${Math.round(d.depth)} cm Schnee oben`);
  if (d.tmax <= -2) pro.push('bleibt kalt'); else if (d.tmax > 2) con.push('Schnee wird weich');
  if (d.sun >= 4) pro.push(`${Math.round(d.sun)} h Sonne`);
  if (d.gust > 75) con.push('Sturm, Lifte können stehen'); else if (d.gust > 50) con.push('windig');
  if (d.falling > 5) con.push(`${Math.round(d.falling)} cm Schneefall tagsüber, schlechte Sicht`);
  return { score, label, pro, con };
}

/** Macht aus einer Open-Meteo-Antwort die Werte für einen Tag (YYYY-MM-DD, Ortszeit). */
export function dayValues(f, day) {
  const h = f.hourly, at = h.time.indexOf(`${day}T08:00`);
  const sum = (key, a, b) => h[key].slice(Math.max(0, a), b).reduce((n, x) => n + (x || 0), 0);
  const part = key => h[key].slice(at, at + 9).filter(x => x != null);
  if (at < 0 || !part('temperature_2m').length) return null;
  return {
    fresh: sum('snowfall', at - 47, at + 1), falling: sum('snowfall', at + 1, at + 9),
    model: h.snow_depth[at] == null ? null : h.snow_depth[at] * 100,
    tmax: Math.max(...part('temperature_2m')), tmin: Math.min(...part('temperature_2m')),
    gust: Math.max(...part('wind_gusts_10m')), sun: sum('sunshine_duration', at + 1, at + 9) / 3600,
  };
}
