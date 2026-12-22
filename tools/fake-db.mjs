// Nachbau der Firebase Realtime Database für die Entwicklung: nur was js/group.js nutzt, mit den Regeln aus database.rules.json. Port 5178
import { createServer } from 'node:http';
const all = {}, live = new Set();
const send = (r, ev, data) => r.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
createServer(async (q, r) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,DELETE' };
  if (q.method === 'OPTIONS') return r.writeHead(200, cors).end();
  const m = /^\/g\/([^/]{32})(?:\/([^/]{16}))?\.json$/.exec(new URL(q.url, 'http://x').pathname), no = (c, e) => r.writeHead(c, cors).end(JSON.stringify({ error: e }));
  if (!m) return no(401, 'Permission denied');
  const [, g, id] = m, group = all[g] ??= {};
  if (q.method === 'GET') {
    if (!q.headers.accept?.includes('text/event-stream')) return r.writeHead(200, cors).end(JSON.stringify(id ? group[id] ?? null : Object.keys(group).length ? group : null));
    r.writeHead(200, { ...cors, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    send(r, 'put', { path: '/', data: Object.keys(group).length ? group : null });
    const l = { g, r }, t = setInterval(() => send(r, 'keep-alive', null), 30000); live.add(l);
    return q.on('close', () => { live.delete(l); clearInterval(t); });
  }
  if (!id) return no(401, 'Permission denied');
  if (q.method === 'DELETE') delete group[id];
  else {
    let body = ''; for await (const c of q) body += c;
    const o = JSON.parse(body); if (typeof o.d !== 'string' || o.d.length > 1500 || o.t?.['.sv'] !== 'timestamp' || Object.keys(o).length !== 2) return no(401, 'Permission denied');
    group[id] = { d: o.d, t: Date.now() };
  }
  for (const l of live) if (l.g === g) send(l.r, 'put', { path: '/' + id, data: group[id] ?? null });
  r.writeHead(204, cors).end();
}).listen(5178, '127.0.0.1');
