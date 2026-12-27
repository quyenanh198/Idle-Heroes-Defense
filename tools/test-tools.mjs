import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGameServer } from './serve.mjs';

const root = resolve(new URL('..', import.meta.url).pathname);

function rawGet(port, path) {
  return new Promise((ok, no) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => ok({ status: res.statusCode, body }));
    });
    req.on('error', no);
    req.end();
  });
}

const server = createGameServer(root);
await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(undefined)));
const addr = server.address();
const port = typeof addr === 'object' && addr ? addr.port : 0;

let passed = 0;
async function ok(name, f) {
  await f();
  passed++;
  console.log('ok', name);
}

try {
  await ok('serve returns 200 for / with title', async () => {
    const res = await rawGet(port, '/');
    assert.equal(res.status, 200);
    assert(res.body.includes('Cổng Cổ Tích'));
  });

  await ok('serve returns 400 for malformed URI without crashing', async () => {
    const res = await rawGet(port, '/%E0%A4%A');
    assert.equal(res.status, 400);
  });

  await ok('serve blocks path traversal attempts with 404', async () => {
    const r1 = await rawGet(port, '/../package.json');
    const r2 = await rawGet(port, '/%2e%2e/package.json');
    assert.equal(r1.status, 404);
    assert.equal(r2.status, 404);
  });

  await ok('serve remains alive for subsequent /index.html requests', async () => {
    const res = await rawGet(port, '/index.html');
    assert.equal(res.status, 200);
  });

  await ok('build outputs both dist/site/ and dist/cong-co-tich.html with relative paths', async () => {
    const { execFileSync } = await import('node:child_process');
    execFileSync(process.execPath, [resolve(root, 'tools/build.mjs')], { cwd: root });
    const required = [
      'dist/site/index.html',
      'dist/site/app.js',
      'dist/site/style.css',
      'dist/site/icon.svg',
      'dist/site/art/noi.webp',
      'dist/site/art/anim/noi.webp',
      'dist/site/art/anim/dongho.webp',
      'dist/cong-co-tich.html',
    ];
    for (const rel of required) {
      assert(existsSync(resolve(root, rel)), `missing build output: ${rel}`);
    }
    const siteHtml = readFileSync(resolve(root, 'dist/site/index.html'), 'utf8');
    assert(siteHtml.includes('./app.js'), 'dist/site/index.html must reference ./app.js');
    assert(siteHtml.includes('./style.css'), 'dist/site/index.html must reference ./style.css');
  });
} finally {
  server.close();
}

console.log(`${passed} tools checks passed`);
