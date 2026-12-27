// Local persistence and UTF-8 safe save export/import codec.

export const STORAGE_KEY = 'cong-co-tich-1';

const SUPPORTED_VERSIONS = new Set([1, 2]);
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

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
 * Read the raw save object from localStorage.
 * @returns {Record<string, any> | null}
 */
export function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Persist save with updated timestamp without mutating save.last on failure.
 * @param {Record<string, any>} save
 * @returns {boolean}
 */
export function saveLocal(save) {
  const now = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...save, last: now }));
    save.last = now;
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove the local save entry.
 */
export function clearLocal() {
  try {
    localStorage.removeItem(STORAGE_KEY);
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
 * Listen for writes to STORAGE_KEY made by another tab.
 * @param {(newValue: string) => void} onChange
 * @returns {() => void}
 */
export function watchExternalSave(onChange) {
  const win = globalThis.window;
  if (!win || typeof win.addEventListener !== 'function') return () => {};
  const handler = (event) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      onChange(event.newValue);
    }
  };
  win.addEventListener('storage', handler);
  return () => win.removeEventListener('storage', handler);
}
