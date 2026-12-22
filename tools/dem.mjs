// Gemeinsam für build-data.mjs und build-terrain.mjs
import { inflateSync } from 'node:zlib';

export const get = async (url, opt, as = 'json') => {
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(url, opt); if (r.ok) return await r[as](); } catch { /* neuer Versuch */ }
    await new Promise(f => setTimeout(f, 500 * 2 ** i));
  }
  throw new Error('Abruf fehlgeschlagen: ' + url.slice(0, 80));
};
// Höhen aus den Terrarium-Kacheln (dieselbe Quelle wie das 3D-Gelände der App)
const tiles = new Map();
function decodePng(buf) { // nur 8-Bit RGB/RGBA ohne Interlacing
  const idat = []; let w, h, ch;
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = { 2: 3, 6: 4 }[d[9]]; if (d[8] !== 8 || !ch || d[12]) throw new Error('PNG-Format nicht unterstützt'); }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), n = w * ch, out = new Uint8Array(n * h);
  for (let y = 0; y < h; y++) for (let x = 0, f = raw[y * (n + 1)]; x < n; x++) {
    const A = x >= ch ? out[y * n + x - ch] : 0, B = y ? out[(y - 1) * n + x] : 0, C = x >= ch && y ? out[(y - 1) * n + x - ch] : 0, q = A + B - C;
    const pa = Math.abs(q - A), pb = Math.abs(q - B), pc = Math.abs(q - C);
    out[y * n + x] = raw[y * (n + 1) + 1 + x] + [0, A, B, (A + B) >> 1, pa <= pb && pa <= pc ? A : pb <= pc ? B : C][f];
  }
  return (x, y) => { const i = (y * w + x) * ch; return out[i] * 256 + out[i + 1] + out[i + 2] / 256 - 32768; };
}
export async function elevations(points, Z = 12, sample = (at, x, y) => at(x, y)) {
  const pos = points.map(([lon, lat]) => {
    const n = 2 ** Z, x = (lon + 180) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
    return { k: `${Z}/${Math.floor(x)}/${Math.floor(y)}`, px: Math.floor(x % 1 * 256), py: Math.floor(y % 1 * 256) };
  });
  const need = [...new Set(pos.map(p => p.k))].filter(k => !tiles.has(k));
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let k; (k = need.pop());) {
      tiles.set(k, decodePng(Buffer.from(await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`, {}, 'arrayBuffer'))));
    }
  }));
  return pos.map(p => sample(tiles.get(p.k), p.px, p.py));
}

