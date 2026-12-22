// Schreibt eine Prüfsumme aller App-Dateien in sw.js, damit Geräte neue Versionen laden. Mit --check nur prüfen.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const sw = readFileSync('sw.js', 'utf8').replace(/\r\n/g, '\n');
const files = eval(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1]).map(f => f === './' ? 'index.html' : f);
const h = createHash('sha256').update(sw.replace(/const VERSION = '.*?'/, ''));
for (const f of files) h.update(/\.(png|woff2)$/.test(f) ? readFileSync(f) : readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
const next = sw.replace(/const VERSION = '.*?'/, `const VERSION = '${h.digest('hex').slice(0, 10)}'`);
if (process.argv[2] === '--check') { if (next !== sw) { console.error('sw.js ist veraltet: npm run stamp'); process.exit(1); } } else writeFileSync('sw.js', next);
