// Kleiner Server für die Entwicklung: http://localhost:5177
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^([\\/]|\.\.)+/, '') || 'index.html';
  try { const b = await readFile(join(process.cwd(), p)); r.writeHead(200, { 'Content-Type': TYPE[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(5177, '127.0.0.1');
