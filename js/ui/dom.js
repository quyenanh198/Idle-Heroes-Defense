// Shared DOM helpers and inline SVG fragments.

/**
 * Get an element by id.
 * @param {string} id
 * @returns {any}
 */
export const $ = (id) => document.getElementById(id);

export const COIN = '<svg><use href="#i-coin"/></svg>';
export const PAGE = '<svg><use href="#i-page"/></svg>';

/**
 * Escape HTML special characters.
 * @param {unknown} s
 */
export function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Update textContent only when changed to avoid unnecessary DOM mutations.
 * @param {Element} el
 * @param {string} text
 */
export function put(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

/**
 * Set an element's percentage width clamped to [0, 1].
 * @param {HTMLElement} el
 * @param {number} ratio
 */
export function width(el, ratio) {
  el.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
}

/**
 * Format seconds into a Vietnamese hours/minutes string.
 * @param {number} sec
 */
export function hours(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor(sec / 60) % 60;
  return h ? `${h} giờ ${m} phút` : `${m} phút`;
}
