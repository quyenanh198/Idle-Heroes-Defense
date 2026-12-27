// Cloudflare Worker for Cổng Cổ Tích mounted at chat.lazybutts.com/defense/.
// Authenticates via the sibling `chat` Worker's Service Binding (`CHAT`) calling /api/me.
import { revive, migrate } from '../js/sim.js';

const MAX_SAVE_BYTES = 65_536;
const BASE_PATH = '/defense';
const encoder = new TextEncoder();

/**
 * Return a JSON response with no-store caching.
 * @param {any} data
 * @param {number} [status]
 */
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

/**
 * Resolve the signed-in Chat user from forwarded Cookie header via Service Binding `CHAT`.
 * Note: Chat's GET /api/me returns the raw user object, not `{ user: ... }`.
 * @param {Request} request
 * @param {any} env
 */
async function resolveUser(request, env) {
  const cookie = request.headers.get('cookie') || '';
  if (!cookie || !env?.CHAT) return null;
  // Chat counts requests per client address; without it all players would share one allowance.
  const ip = request.headers.get('cf-connecting-ip');
  try {
    const res = await env.CHAT.fetch('https://chat.lazybutts.com/api/me', {
      headers: ip ? { cookie, 'cf-connecting-ip': ip } : { cookie },
    });
    if (!res.ok) return null;
    const raw = await res.json();
    const u = raw?.user ?? raw;
    if (!u || !u.id) return null;
    return {
      id: String(u.id),
      username: String(u.username || ''),
      display_name: String(u.display_name || u.username || ''),
      avatar_at: u.avatar_at ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Reject cross-site state-changing requests.
 * @param {Request} request
 * @param {URL} url
 */
function isSameOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return false;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  return true;
}

export default {
  /**
   * @param {Request} request
   * @param {any} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Assets answers /index.html with a redirect to /, which on this host is Chat itself.
    if (path === BASE_PATH || path === `${BASE_PATH}/index.html`) {
      return Response.redirect(`${url.origin}${BASE_PATH}/${url.search}`, 301);
    }

    if (path === `${BASE_PATH}/api/me` && request.method === 'GET') {
      const user = await resolveUser(request, env);
      return json({ user });
    }

    if (path === `${BASE_PATH}/api/save` && request.method === 'GET') {
      const user = await resolveUser(request, env);
      if (!user) return json({ error: 'unauthorized' }, 401);
      const row = await env.DB.prepare('SELECT save_json, rev, updated_at, device FROM saves WHERE user_id = ?')
        .bind(user.id)
        .first();
      if (!row) return json({ save: null, rev: 0, updatedAt: null });
      return json({
        save: JSON.parse(row.save_json),
        rev: Number(row.rev) || 0,
        updatedAt: Number(row.updated_at) || null,
        device: row.device || '',
      });
    }

    if (path === `${BASE_PATH}/api/save` && request.method === 'PUT') {
      if (!isSameOrigin(request, url)) return json({ error: 'forbidden' }, 403);
      const user = await resolveUser(request, env);
      if (!user) return json({ error: 'unauthorized' }, 401);

      const rawText = await request.text();
      if (encoder.encode(rawText).byteLength > MAX_SAVE_BYTES) {
        return json({ error: 'payload_too_large' }, 413);
      }

      let body;
      try {
        body = JSON.parse(rawText);
      } catch {
        return json({ error: 'invalid_json' }, 400);
      }
      if (!body || typeof body !== 'object' || !body.save || typeof body.save !== 'object') {
        return json({ error: 'invalid_save' }, 400);
      }

      const existing = await env.DB.prepare('SELECT save_json, rev, updated_at, device FROM saves WHERE user_id = ?')
        .bind(user.id)
        .first();
      const baseRev = Number(body.baseRev ?? 0);
      if (existing && Number(existing.rev) !== baseRev) {
        return json(
          {
            error: 'conflict',
            serverSave: JSON.parse(existing.save_json),
            serverRev: Number(existing.rev),
            serverUpdatedAt: Number(existing.updated_at),
            serverDevice: existing.device || '',
          },
          409,
        );
      }

      // A page still running the older game does not know the newer heroes and would drop them.
      if (existing && (Number(body.save.v) || 1) < (Number(JSON.parse(existing.save_json).v) || 1)) {
        return json({ error: 'outdated' }, 426);
      }

      const device = typeof body.device === 'string' ? body.device.slice(0, 40) : '';
      const clean = revive(migrate(body.save));
      const newRev = (existing ? Number(existing.rev) : 0) + 1;
      const updatedAt = Date.now();
      clean.rev = newRev;
      const saveJson = JSON.stringify(clean);

      await env.DB.prepare(
        `INSERT INTO saves (user_id, username, display_name, avatar_at, save_json, rev, top_wave, told, updated_at, device)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           username = excluded.username,
           display_name = excluded.display_name,
           avatar_at = excluded.avatar_at,
           save_json = excluded.save_json,
           rev = excluded.rev,
           top_wave = excluded.top_wave,
           told = excluded.told,
           updated_at = excluded.updated_at,
           device = excluded.device`,
      )
        .bind(user.id, user.username, user.display_name, user.avatar_at, saveJson, newRev, clean.top, clean.told, updatedAt, device)
        .run();

      return json({ rev: newRev, updatedAt });
    }

    if (path === `${BASE_PATH}/api/leaderboard` && request.method === 'GET') {
      const user = await resolveUser(request, env);
      if (!user) return json({ error: 'unauthorized' }, 401);
      const result = await env.DB.prepare(
        `SELECT user_id, username, display_name, avatar_at, top_wave, told, updated_at
         FROM saves
         ORDER BY top_wave DESC, told DESC, updated_at ASC
         LIMIT 20`,
      ).all();
      const rows = result?.results || [];
      return json({
        entries: rows.map((r) => ({
          user_id: r.user_id,
          username: r.username,
          display_name: r.display_name,
          avatar_at: r.avatar_at ?? null,
          top_wave: Number(r.top_wave) || 1,
          told: Number(r.told) || 0,
          updated_at: Number(r.updated_at) || 0,
          isMe: String(r.user_id) === user.id,
        })),
      });
    }

    if (path.startsWith(`${BASE_PATH}/api/`)) {
      return json({ error: 'not_found' }, 404);
    }

    // Strip /defense prefix before delegating to Workers Static Assets.
    const assetPath = path.startsWith(`${BASE_PATH}/`) ? path.slice(BASE_PATH.length) : path;
    const assetUrl = new URL(url.toString());
    assetUrl.pathname = assetPath || '/';
    return env.ASSETS.fetch(new Request(assetUrl.toString(), request));
  },
};
