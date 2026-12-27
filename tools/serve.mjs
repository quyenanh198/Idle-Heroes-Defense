// npm start: the game on http://localhost:4173, nothing to install.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, normalize, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

/**
 * Create a hardened static HTTP server for the game directory.
 * @param {string} [rootDir]
 */
export function createGameServer(rootDir = resolve(new URL('..', import.meta.url).pathname)) {
  const root = resolve(rootDir);
  const rootPrefix = root.endsWith(sep) ? root : root + sep;

  return createServer(async (req, res) => {
    let rawPath;
    try {
      rawPath = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname);
    } catch {
      res.writeHead(400).end('Bad Request');
      return;
    }

    const normalized = normalize(rawPath);
    const rel = normalized === '/' ? '/index.html' : normalized;
    if (/\/\./.test(rel) || !MIME[extname(rel)]) {
      res.writeHead(404).end();
      return;
    }

    const abs = resolve(root, '.' + rel);
    if (!abs.startsWith(rootPrefix)) {
      res.writeHead(404).end();
      return;
    }

    try {
      const data = await readFile(abs);
      res
        .writeHead(200, {
          'content-type': MIME[extname(rel)],
          'cache-control': 'no-cache',
        })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4173);
  createGameServer().listen(port, '127.0.0.1', () => {
    console.log(`http://localhost:${port}`);
  });
}
