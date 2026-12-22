// Nur für Tests im Browser: erzeugt einen Skitag entlang echter Lifte. Aufruf: (await import('./test/fake-day.js')).fakeDay()
export async function fakeDay(start = Date.now() - 5 * 36e5, rounds = 7) {
  const f = (await (await fetch('data/ski.geojson')).json()).features, lift = n => f.find(x => x.properties.k === 'lift' && x.properties.n === n).geometry.coordinates;
  const L = [['Versettla II', 1500, 2010], ['Burg', 1650, 2240], ['Nova', 1410, 2010], ['Schwarzköpfle', 1620, 2250]], pts = []; let t = start;
  const push = (x, y, h, v) => pts.push([t += 1000, +(x + (Math.random() - .5) * 4e-5).toFixed(6), +(y + (Math.random() - .5) * 3e-5).toFixed(6), h + (Math.random() - .5) * 6, v, 6]);
  for (let r = 0; r < rounds; r++) {
    const [n, lo, hi] = L[r % L.length], c = lift(n), a = c[0], b = c.at(-1), len = Math.hypot((a[0] - b[0]) * 75600, (a[1] - b[1]) * 111200);
    for (let i = 0; i < 90; i++) push(...a, lo, 0);
    for (let d = 0; d < len; d += 5) push(a[0] + (b[0] - a[0]) * d / len, a[1] + (b[1] - a[1]) * d / len, lo + (hi - lo) * d / len, 5);
    for (let i = 0; i < 40; i++) push(...b, hi, 0);
    let v = 0; for (let d = 0; d < len;) { v = 9 + 7 * Math.sin(d / 180 + r) + r * .5; d += v * .8; const q = Math.min(1, d / len), s = Math.sin(d / 45) * .0006 * Math.sin(q * Math.PI); push(b[0] + (a[0] - b[0]) * q + s, b[1] + (a[1] - b[1]) * q + s, hi - (hi - lo) * q, v); }
  }
  return pts;
}
