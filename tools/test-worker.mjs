// Unit tests for cloud/worker.js using in-memory D1, CHAT binding, and ASSETS mocks.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import worker from '../cloud/worker.js';
import * as G from '../js/sim.js';

const root = resolve(new URL('..', import.meta.url).pathname);

function makeMockEnv(usersByCookie = {}) {
  const rows = new Map();
  let lastAssetPath = '';

  const DB = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes('WHERE user_id = ?')) {
                return rows.get(String(args[0])) ?? null;
              }
              return null;
            },
            async run() {
              if (sql.includes('INSERT INTO saves')) {
                const [user_id, username, display_name, avatar_at, save_json, rev, top_wave, told, updated_at, device] = args;
                rows.set(String(user_id), {
                  user_id: String(user_id),
                  username,
                  display_name,
                  avatar_at,
                  save_json,
                  rev,
                  top_wave,
                  told,
                  updated_at,
                  device,
                });
              }
              return { success: true };
            },
            async all() {
              return { results: [...rows.values()] };
            },
          };
        },
        async all() {
          if (sql.includes('ORDER BY top_wave DESC')) {
            const sorted = [...rows.values()].sort(
              (a, b) => b.top_wave - a.top_wave || b.told - a.told || a.updated_at - b.updated_at,
            );
            return { results: sorted.slice(0, 20) };
          }
          return { results: [...rows.values()] };
        },
      };
    },
  };

  const CHAT = {
    async fetch(url, init) {
      const cookie = init?.headers?.cookie || '';
      const user = usersByCookie[cookie];
      if (!user) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
      // Mirrors quyenanh198/Chat GET /api/me returning the raw user object.
      return new Response(JSON.stringify(user), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  };

  const ASSETS = {
    async fetch(req) {
      lastAssetPath = new URL(req.url).pathname;
      return new Response(`asset:${lastAssetPath}`, { status: 200 });
    },
  };

  return { DB, CHAT, ASSETS, rows, getLastAssetPath: () => lastAssetPath };
}

let passed = 0;
async function ok(name, fn) {
  await fn();
  console.log(`ok ${name}`);
  passed++;
}

const alice = { id: 'u-alice', username: 'alice', display_name: 'Alice', avatar_at: 100, is_admin: 0 };
const bob = { id: 'u-bob', username: 'bob', display_name: 'Bob', avatar_at: null, is_admin: 0 };
const cookies = {
  'lb_session=alice': alice,
  'lb_session=bob': bob,
};

await ok('redirects /defense to /defense/ with 301', async () => {
  const env = makeMockEnv(cookies);
  const res = await worker.fetch(new Request('https://chat.lazybutts.com/defense?x=1'), env);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://chat.lazybutts.com/defense/?x=1');
});

await ok('/defense/index.html leads to the game, not to Chat, and is not precached', async () => {
  const res = await worker.fetch(new Request('https://chat.lazybutts.com/defense/index.html'), makeMockEnv(cookies));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://chat.lazybutts.com/defense/');
  assert(!readFileSync(resolve(root, 'sw.js'), 'utf8').includes("'./index.html'"));
});

await ok('strips /defense prefix when forwarding static assets', async () => {
  const env = makeMockEnv(cookies);
  const res = await worker.fetch(new Request('https://chat.lazybutts.com/defense/app.js'), env);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'asset:/app.js');
  assert.equal(env.getLastAssetPath(), '/app.js');
});

await ok('GET /defense/api/me handles guest and raw Chat user object', async () => {
  const env = makeMockEnv(cookies);
  const guest = await worker.fetch(new Request('https://chat.lazybutts.com/defense/api/me'), env);
  assert.equal(guest.status, 200);
  assert.deepEqual(await guest.json(), { user: null });

  const authed = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/me', {
      headers: { cookie: 'lb_session=alice' },
    }),
    env,
  );
  assert.equal(authed.status, 200);
  assert.deepEqual(await authed.json(), {
    user: { id: 'u-alice', username: 'alice', display_name: 'Alice', avatar_at: 100 },
  });
});

await ok('save API enforces 401, 403 origin, 413 size, sanitizes, and locks rev with 409', async () => {
  const env = makeMockEnv(cookies);

  const unauthGet = await worker.fetch(new Request('https://chat.lazybutts.com/defense/api/save'), env);
  assert.equal(unauthGet.status, 401);

  const badOrigin = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/save', {
      method: 'PUT',
      headers: {
        cookie: 'lb_session=alice',
        origin: 'https://evil.example',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ save: G.fresh(), baseRev: 0 }),
    }),
    env,
  );
  assert.equal(badOrigin.status, 403);

  const tooBig = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/save', {
      method: 'PUT',
      headers: {
        cookie: 'lb_session=alice',
        origin: 'https://chat.lazybutts.com',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ pad: 'a'.repeat(70_000), save: G.fresh(), baseRev: 0 }),
    }),
    env,
  );
  assert.equal(tooBig.status, 413);

  const dirtySave = { ...G.fresh(), top: 999999, wave: 42, told: 2, gold: -50, evilKey: 'drop' };
  const put1 = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/save', {
      method: 'PUT',
      headers: {
        cookie: 'lb_session=alice',
        origin: 'https://chat.lazybutts.com',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ save: dirtySave, baseRev: 0, device: 'phone' }),
    }),
    env,
  );
  assert.equal(put1.status, 200);
  const put1Data = await put1.json();
  assert.equal(put1Data.rev, 1);

  const got = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/save', {
      headers: { cookie: 'lb_session=alice' },
    }),
    env,
  );
  const gotData = await got.json();
  assert.equal(gotData.rev, 1);
  assert.equal(gotData.save.top, 5000);
  assert.equal(gotData.save.gold, 0);
  assert.equal(gotData.save.evilKey, undefined);

  const stale = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/save', {
      method: 'PUT',
      headers: {
        cookie: 'lb_session=alice',
        origin: 'https://chat.lazybutts.com',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ save: G.fresh(), baseRev: 0 }),
    }),
    env,
  );
  assert.equal(stale.status, 409);
  const staleData = await stale.json();
  assert.equal(staleData.serverRev, 1);
  assert.equal(staleData.serverDevice, 'phone');
  assert.equal(gotData.device, 'phone');
  assert.equal(staleData.serverSave.wave, 42);
});

await ok('a page of the older game cannot overwrite a newer save', async () => {
  const env = makeMockEnv(cookies);
  const put = (save, baseRev) =>
    worker.fetch(
      new Request('https://chat.lazybutts.com/defense/api/save', {
        method: 'PUT',
        headers: { cookie: 'lb_session=alice', origin: 'https://chat.lazybutts.com' },
        body: JSON.stringify({ save, baseRev }),
      }),
      env,
    );
  assert.equal((await put({ ...G.fresh(), levels: { noi: 1, kiem: 9 } }, 0)).status, 200);
  assert.equal((await put({ v: 2, levels: { noi: 1 } }, 1)).status, 426);
  assert.equal(JSON.parse(env.rows.get('u-alice').save_json).levels.kiem, 9);
});

await ok('leaderboard requires auth and sorts top players with isMe flag', async () => {
  const env = makeMockEnv(cookies);
  const unauth = await worker.fetch(new Request('https://chat.lazybutts.com/defense/api/leaderboard'), env);
  assert.equal(unauth.status, 401);

  for (const row of [
    { cookie: 'lb_session=alice', wave: 45, told: 2 },
    { cookie: 'lb_session=bob', wave: 80, told: 4 },
  ]) {
    await worker.fetch(
      new Request('https://chat.lazybutts.com/defense/api/save', {
        method: 'PUT',
        headers: {
          cookie: row.cookie,
          origin: 'https://chat.lazybutts.com',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          save: { ...G.fresh(), wave: row.wave, best: row.wave, top: row.wave, told: row.told },
          baseRev: 0,
        }),
      }),
      env,
    );
  }

  const lbRes = await worker.fetch(
    new Request('https://chat.lazybutts.com/defense/api/leaderboard', {
      headers: { cookie: 'lb_session=alice' },
    }),
    env,
  );
  assert.equal(lbRes.status, 200);
  const lb = await lbRes.json();
  assert.equal(lb.entries.length, 2);
  assert.equal(lb.entries[0].user_id, 'u-bob');
  assert.equal(lb.entries[0].isMe, false);
  assert.equal(lb.entries[1].user_id, 'u-alice');
  assert.equal(lb.entries[1].isMe, true);
});

await ok('PWA manifest and sw.js are copied into dist/site/', async () => {
  assert(existsSync(resolve(root, 'dist/site/manifest.webmanifest')), 'missing dist/site/manifest.webmanifest');
  assert(existsSync(resolve(root, 'dist/site/sw.js')), 'missing dist/site/sw.js');
});

console.log(`${passed} worker checks passed`);
