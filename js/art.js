// Brushes: warm flat shapes, two tones each, no outlines. One unit is about knee height of a grown person.
export const INK = '#2b2420', PAPER = '#fbf1dc', SUN = '#f2b33d', TOMATO = '#d9512c', LEAF = '#4f7a4a', TEAL = '#2f6d68', WOOD = '#a9693c', STEEL = '#8d9ba0', PALE = '#c3ccce';
const T = Math.PI * 2;
export const rr = (g, x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); };
export const el = (g, x, y, a, b, c, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, T); g.fillStyle = c; g.fill(); };
export const poly = (g, c, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillStyle = c; g.fill(); };
export const line = (g, c, w, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
export const curve = (g, c, w, x, y, a, b, u, v) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(a, b, u, v); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
export const half = (g, x, y, a, b, c, from = Math.PI, to = T) => { g.beginPath(); g.ellipse(x, y, a, b, 0, from, to); g.closePath(); g.fillStyle = c; g.fill(); }; // upper half unless told otherwise
export const blob = (g, c, ...p) => { // smooth closed shape through the points
  const n = p.length / 2, X = (i) => p[((i + n) % n) * 2], Y = (i) => p[((i + n) % n) * 2 + 1]; g.beginPath(); g.moveTo((X(0) + X(1)) / 2, (Y(0) + Y(1)) / 2); for (let i = 1; i <= n; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2); g.fillStyle = c; g.fill();
};
export const at = (g, x, y, rot, f, sx = 1, sy = sx) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (sx !== 1 || sy !== 1) g.scale(sx, sy); f(); g.restore(); };
export function text(g, s, x, y, size, c, { weight = 900, max = 0, edge } = {}) { g.save(); g.translate(x, y); g.scale(size / 100, size / 100); g.font = `${weight} 100px ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (max) { const w = g.measureText(s).width * size / 100; if (w > max) g.scale(max / w, max / w); } if (edge) { g.lineWidth = 26; g.lineJoin = 'round'; g.strokeStyle = edge; g.strokeText(s, 0, 0); } g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); }
export const rnd = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
export const eye = (g, x, y, r = 0.05, shut = false) => (shut ? line(g, INK, 0.035, x - r, y, x + r, y) : el(g, x, y, r, r * 1.25, INK));
export function loaf(g, r) { el(g, 0, 0.04 * r, r * 1.62, r * 1.12, '#5a3018'); el(g, 0, 0.06 * r, r * 1.5, r, '#b9723a'); el(g, 0, -0.08 * r, r * 1.42, r * 0.84, '#e0a052'); el(g, -0.3 * r, -0.4 * r, r * 0.8, r * 0.3, '#f0c078'); for (const x of [-0.7, 0, 0.7]) line(g, '#f7d99a', r * 0.2, (x - 0.16) * r, -0.5 * r, (x + 0.16) * r, 0.1 * r); }
export function star(g, x, y, r, c, rot = 0, n = 5, deep = 0.45) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n + rot, q = i % 2 ? r * deep : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = c; g.fill(); }
