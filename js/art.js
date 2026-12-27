// Brushes: warm flat shapes, two tones each, no outlines. One unit is about knee height of a grown person.

export const INK = '#2b2420';
export const PAPER = '#fbf1dc';
export const SUN = '#f2b33d';
export const TOMATO = '#d9512c';
export const LEAF = '#4f7a4a';
export const TEAL = '#2f6d68';
export const WOOD = '#a9693c';
export const STEEL = '#8d9ba0';
export const PALE = '#c3ccce';

const TWO_PI = Math.PI * 2;

/**
 * Draw a filled rounded rectangle.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number | number[]} r
 * @param {string | CanvasGradient | CanvasPattern} c
 */
export function rr(g, x, y, w, h, r, c) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = c;
  g.fill();
}

/**
 * Draw a filled ellipse.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} y
 * @param {number} a
 * @param {number} b
 * @param {string | CanvasGradient | CanvasPattern} c
 * @param {number} [rot]
 */
export function el(g, x, y, a, b, c, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TWO_PI);
  g.fillStyle = c;
  g.fill();
}

/**
 * Draw a filled polygon from flat x,y coordinate pairs.
 * @param {CanvasRenderingContext2D} g
 * @param {string | CanvasGradient | CanvasPattern} c
 * @param {...number} p
 */
export function poly(g, c, ...p) {
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    g.lineTo(p[i], p[i + 1]);
  }
  g.closePath();
  g.fillStyle = c;
  g.fill();
}

/**
 * Draw a rounded polyline stroke from flat x,y coordinate pairs.
 * @param {CanvasRenderingContext2D} g
 * @param {string | CanvasGradient | CanvasPattern} c
 * @param {number} w
 * @param {...number} p
 */
export function line(g, c, w, ...p) {
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    g.lineTo(p[i], p[i + 1]);
  }
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

/**
 * Draw a quadratic Bézier stroke.
 * @param {CanvasRenderingContext2D} g
 * @param {string | CanvasGradient | CanvasPattern} c
 * @param {number} w
 * @param {number} x
 * @param {number} y
 * @param {number} a
 * @param {number} b
 * @param {number} u
 * @param {number} v
 */
export function curve(g, c, w, x, y, a, b, u, v) {
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(a, b, u, v);
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.stroke();
}

/**
 * Draw a filled half-ellipse (upper half unless angles are given).
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} y
 * @param {number} a
 * @param {number} b
 * @param {string | CanvasGradient | CanvasPattern} c
 * @param {number} [from]
 * @param {number} [to]
 */
export function half(g, x, y, a, b, c, from = Math.PI, to = TWO_PI) {
  g.beginPath();
  g.ellipse(x, y, a, b, 0, from, to);
  g.closePath();
  g.fillStyle = c;
  g.fill();
}

/**
 * Draw a smooth closed shape through flat x,y control points.
 * @param {CanvasRenderingContext2D} g
 * @param {string | CanvasGradient | CanvasPattern} c
 * @param {...number} p
 */
export function blob(g, c, ...p) {
  const n = p.length / 2;
  const X = (i) => p[((i + n) % n) * 2];
  const Y = (i) => p[((i + n) % n) * 2 + 1];
  g.beginPath();
  g.moveTo((X(0) + X(1)) / 2, (Y(0) + Y(1)) / 2);
  for (let i = 1; i <= n; i++) {
    g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
  }
  g.fillStyle = c;
  g.fill();
}

/**
 * Execute a drawing callback under a local transform.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} y
 * @param {number} rot
 * @param {() => void} f
 * @param {number} [sx]
 * @param {number} [sy]
 */
export function at(g, x, y, rot, f, sx = 1, sy = sx) {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (sx !== 1 || sy !== 1) g.scale(sx, sy);
  f();
  g.restore();
}

/**
 * Draw centered rounded text with optional max width and stroke edge.
 * @param {CanvasRenderingContext2D} g
 * @param {string} s
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {string} c
 * @param {{ weight?: number, max?: number, edge?: string }} [opts]
 */
export function text(g, s, x, y, size, c, { weight = 900, max = 0, edge } = {}) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.font = `${weight} 100px ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (max) {
    const w = (g.measureText(s).width * size) / 100;
    if (w > max) g.scale(max / w, max / w);
  }
  if (edge) {
    g.lineWidth = 26;
    g.lineJoin = 'round';
    g.strokeStyle = edge;
    g.strokeText(s, 0, 0);
  }
  g.fillStyle = c;
  g.fillText(s, 0, 0);
  g.restore();
}

/**
 * Deterministic hash-based pseudo-random number in [0, 1).
 * @param {number} a
 * @param {number} [b]
 */
export function rnd(a, b = 0) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Draw an open or closed eye.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} y
 * @param {number} [r]
 * @param {boolean} [shut]
 */
export function eye(g, x, y, r = 0.05, shut = false) {
  if (shut) {
    line(g, INK, 0.035, x - r, y, x + r, y);
  } else {
    el(g, x, y, r, r * 1.25, INK);
  }
}

/**
 * Draw a scored loaf of bread.
 * @param {CanvasRenderingContext2D} g
 * @param {number} r
 */
export function loaf(g, r) {
  el(g, 0, 0.04 * r, r * 1.62, r * 1.12, '#5a3018');
  el(g, 0, 0.06 * r, r * 1.5, r, '#b9723a');
  el(g, 0, -0.08 * r, r * 1.42, r * 0.84, '#e0a052');
  el(g, -0.3 * r, -0.4 * r, r * 0.8, r * 0.3, '#f0c078');
  for (const x of [-0.7, 0, 0.7]) {
    line(g, '#f7d99a', r * 0.2, (x - 0.16) * r, -0.5 * r, (x + 0.16) * r, 0.1 * r);
  }
}

/**
 * Draw a multi-pointed star polygon.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {string} c
 * @param {number} [rot]
 * @param {number} [n]
 * @param {number} [deep]
 */
export function star(g, x, y, r, c, rot = 0, n = 5, deep = 0.45) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n + rot;
    const q = i % 2 ? r * deep : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  g.fillStyle = c;
  g.fill();
}
