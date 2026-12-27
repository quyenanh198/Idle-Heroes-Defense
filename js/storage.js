// Local persistence and UTF-8 safe save export/import codec.

export const STORAGE_KEY = 'cong-co-tich-1';
const SYNC_CHANNEL = 'cong-co-tich-sync';

const SUPPORTED_VERSIONS = new Set([1, 2, 3]);
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

/**
 * Resolve the localStorage key for a guest or signed-in user.
 * @param {string | null} [userId]
 */
export function storageKeyFor(userId = null) {
  return userId ? `${STORAGE_KEY}:u:${userId}` : STORAGE_KEY;
}

/**
 * Encode a save object to a UTF-8 safe Base64 string.
 * @param {Record<string, any>} save
 * @returns {string}
 */
export function encodeSave(save) {
  const bytes = encoder.encode(JSON.stringify(save));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Decode a UTF-8 or legacy ASCII Base64 save string. Returns null on any error.
 * @param {string} text
 * @returns {Record<string, any> | null}
 */
export function decodeSave(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const binary = atob(trimmed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(decoder.decode(bytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (
      !SUPPORTED_VERSIONS.has(parsed.v) ||
      !parsed.levels ||
      typeof parsed.levels !== 'object' ||
      Array.isArray(parsed.levels)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Create a BroadcastChannel when supported by the browser.
 * @returns {BroadcastChannel | null}
 */
function openChannel() {
  try {
    if (typeof BroadcastChannel === 'function') {
      return new BroadcastChannel(SYNC_CHANNEL);
    }
  } catch {
    // Ignore unsupported environments.
  }
  return null;
}

// A page hears its own messages, because it writes and listens on two channel objects.
const PAGE = `${Date.now()}-${Math.random()}`;

/** @type {BroadcastChannel | null} */
let writeChannel = null;

/**
 * Read the raw save object from localStorage.
 * @param {string | null} [userId]
 * @returns {Record<string, any> | null}
 */
export function loadLocal(userId = null) {
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Persist save with updated timestamp without mutating save.last on failure.
 * @param {Record<string, any>} save
 * @param {string | null} [userId]
 * @returns {boolean}
 */
export function saveLocal(save, userId = null) {
  const now = Date.now();
  const key = storageKeyFor(userId);
  try {
    const payload = JSON.stringify({ ...save, last: now });
    localStorage.setItem(key, payload);
    save.last = now;
    writeChannel ??= openChannel();
    writeChannel?.postMessage({ key, payload, page: PAGE });
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove the local save entry.
 * @param {string | null} [userId]
 */
export function clearLocal(userId = null) {
  try {
    localStorage.removeItem(storageKeyFor(userId));
  } catch {
    // Nothing kept or storage blocked.
  }
}

/**
 * Test whether localStorage writes are allowed in this browser context.
 * @returns {boolean}
 */
export function checkStorage() {
  try {
    const probe = `${STORAGE_KEY}?`;
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/**
 * Listen for writes to the active storage key made by another tab.
 * @param {(newValue: string) => void} onChange
 * @param {() => string} [getKey]
 * @returns {() => void}
 */
export function watchExternalSave(onChange, getKey = () => STORAGE_KEY) {
  const win = globalThis.window;
  const cleanups = [];
  if (win && typeof win.addEventListener === 'function') {
    const handler = (event) => {
      if (event.key === getKey() && event.newValue) {
        onChange(event.newValue);
      }
    };
    win.addEventListener('storage', handler);
    cleanups.push(() => win.removeEventListener('storage', handler));
  }
  const ch = openChannel();
  if (ch) {
    const onMsg = (event) => {
      const msg = event?.data;
      if (msg && msg.page !== PAGE && msg.key === getKey() && typeof msg.payload === 'string' && msg.payload) {
        onChange(msg.payload);
      }
    };
    ch.addEventListener('message', onMsg);
    cleanups.push(() => {
      ch.removeEventListener('message', onMsg);
      ch.close();
    });
  }
  return () => {
    for (const fn of cleanups) fn();
  };
}

// ---------- Cloudflare / Chat cloud sync ----------

let device = '';

/**
 * A random name for this browser. It tells a save this device sent, but never heard back about, from one made elsewhere.
 * @returns {string}
 */
export function deviceId() {
  if (device) return device;
  const key = `${STORAGE_KEY}:device`;
  try {
    device = localStorage.getItem(key) || '';
    if (!device) {
      device = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      localStorage.setItem(key, device);
    }
  } catch {
    device ||= PAGE;
  }
  return device;
}

const canCloud = () =>
  typeof fetch === 'function' &&
  typeof location !== 'undefined' &&
  location.protocol.startsWith('http') &&
  !globalThis.ART;

/**
 * Fetch the signed-in Chat user via `./api/me`. Returns null when guest/offline.
 * @returns {Promise<{ id: string, username: string, display_name: string, avatar_at: number | null } | null>}
 */
export async function fetchMe() {
  if (!canCloud()) return null;
  try {
    const res = await fetch('./api/me', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.user?.id ? data.user : null;
  } catch {
    return null;
  }
}

/**
 * Fetch the signed-in user's cloud save and revision.
 * @returns {Promise<{ save: Record<string, any> | null, rev: number, updatedAt: number | null, device: string } | null>}
 */
export async function fetchCloudSave() {
  if (!canCloud()) return null;
  try {
    const res = await fetch('./api/save', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      save: data?.save ?? null,
      rev: Number(data?.rev) || 0,
      updatedAt: data?.updatedAt ?? null,
      device: String(data?.device ?? ''),
    };
  } catch {
    return null;
  }
}

/**
 * Push a save snapshot with optimistic locking (`baseRev`).
 * @param {Record<string, any>} save
 * @param {number} baseRev
 * @param {{ keepalive?: boolean }} [opts]
 * @returns {Promise<{ ok: boolean, status: number, rev?: number, updatedAt?: number, serverSave?: Record<string, any>, serverRev?: number, serverDevice?: string }>}
 */
export async function pushCloudSave(save, baseRev, opts = {}) {
  if (!canCloud()) return { ok: false, status: 0 };
  try {
    const res = await fetch('./api/save', {
      method: 'PUT',
      credentials: 'include',
      keepalive: !!opts.keepalive,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ save, baseRev, device: deviceId() }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) {
      return {
        ok: false,
        status: 409,
        serverSave: data?.serverSave,
        serverRev: Number(data?.serverRev) || 0,
        serverDevice: String(data?.serverDevice ?? ''),
      };
    }
    if (!res.ok) return { ok: false, status: res.status };
    return {
      ok: true,
      status: res.status,
      rev: Number(data?.rev) || baseRev + 1,
      updatedAt: Number(data?.updatedAt) || Date.now(),
    };
  } catch {
    return { ok: false, status: 0 };
  }
}

/**
 * Fetch the top-20 leaderboard for signed-in Chat users.
 * @returns {Promise<Array<{ user_id: string, username: string, display_name: string, avatar_at: number | null, top_wave: number, told: number, updated_at: number, isMe: boolean }> | null>}
 */
export async function fetchLeaderboard() {
  if (!canCloud()) return null;
  try {
    const res = await fetch('./api/leaderboard', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.entries) ? data.entries : [];
  } catch {
    return null;
  }
}
