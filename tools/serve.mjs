// npm start: the game on http://localhost:4173, nothing to install
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
const root = new URL('..', import.meta.url).pathname, type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }, port = process.env.PORT || 4173;
createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)), file = p === '/' ? '/index.html' : p; if (/\/\./.test(file) || !type[extname(file)]) { r.writeHead(404).end(); return; }
  try { const d = await readFile(join(root, file)); r.writeHead(200, { 'content-type': type[extname(file)], 'cache-control': 'no-cache' }).end(d); } catch { r.writeHead(404).end(); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
