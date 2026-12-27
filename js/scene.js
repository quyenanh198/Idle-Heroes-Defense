// The stage. Paintings and characters are pictures from art/; light, weather, shots and sparks are drawn here.
// Everything is placed in painting units: the painting is 424 by 480, one rule unit is 26 of them.
import { INK, PAPER, SUN, TOMATO, rr, el, poly, line, curve, at, text, rnd, loaf, star } from './art.js';
import { GATE_X, HEROES, place, short } from './data.js';
import { gateMax, synergies } from './sim.js';
import { ANIM } from './anim-data.js';

const PW = 424;
const PH = 480;
const U = 26;
const ROAD = 366;
const px = (x) => 64 + U * x;
const py = (y) => ROAD - U * y;
const lane = (z) => 351 + 30 * z;

const PIC = {};
// Height of each hero, 74 unless said here.
const HERO = { la: 76, bot: 78, coc: 64, sao: 78, thuoc: 78, meo: 72 };
const tallOf = (id) => HERO[id] || 74;
const TALL = {
  nam: 68, bi: 72, bicon: 72, nhen: 66, qua: 66, oc: 72, cua: 72, soi: 64, da: 66, heo: 66,
  bang: 70, suong: 72, keo: 66, keocon: 52, banhquy: 72, tinhsao: 68, co: 62,
  vuanam: 80, cayda: 80, trau: 74, rua: 74, casau: 72, ho: 68, cao: 72, rongxanh: 78, thuytinh: 82, keocung: 82, dongho: 84,
};
// Heroes are painted facing the field and foes facing the gate, except these.
const TURN = { bang: 1, suong: 1, keo: 1, keocon: 1, banhquy: 1, tinhsao: 1, co: 1, thuytinh: 1, keocung: 1, dongho: 1 };
const isBow = (id) => id === 'la' || id === 'no';
const SPOT = [
  { x: 181, y: 261, k: 0.97 },
  { x: 128, y: 261, k: 0.97 },
  { x: 94, y: 213, k: 0.86 },
  { x: 46, y: 213, k: 0.86 },
  { x: 121, y: 134, k: 0.72 },
];

export const src = (n) => globalThis.ART?.[n] ?? `./art/${n}.webp`;

const get = (n) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error(n));
    i.src = src(n);
  });

export const load = () =>
  Promise.all(
    [
      'nen-rung',
      'nen-dong',
      'thanh',
      ...HEROES.map((h) => h.id),
      ...Object.keys(TALL).filter((x) => x !== 'bicon' && x !== 'keocon'),
      'la-lon',
    ].map(async (n) => {
      PIC[n] = await get(n).catch(() => get(n));
    }),
  ).then(() => {
    PIC.bicon = PIC.bi;
    PIC.keocon = PIC.keo;
  });

const animKey = (id) => (id === 'bicon' ? 'bi' : id === 'keocon' ? 'keo' : id);
const animMeta = (id) => ANIM[animKey(id)] || null;

// Moving pictures are big, so each is fetched when its character first appears; the still one stands in until then.
const SHEETS = {};
function sheetOf(id) {
  const k = animKey(id);
  if (!(k in SHEETS)) {
    SHEETS[k] = null;
    if (ANIM[k]) {
      get(`anim/${k}`).then(
        (im) => (SHEETS[k] = im),
        () => {},
      );
    }
  }
  return SHEETS[k];
}

function drawChar(id, frameIdx, w, h, ox = 0.5) {
  const sheet = sheetOf(id);
  const meta = animMeta(id);
  if (sheet && meta) {
    const f = quiet ? 0 : ((Math.floor(frameIdx) % meta.frames) + meta.frames) % meta.frames;
    const drawH = h * (1 + meta.padTop + meta.padBottom);
    const drawW = (drawH * meta.fw) / meta.fh;
    const drawX = w * (0.5 - ox) - drawW / 2;
    const drawY = -h * (1 + meta.padTop);
    g.drawImage(sheet, f * meta.fw, 0, meta.fw, meta.fh, drawX, drawY, drawW, drawH);
    return;
  }
  const im = PIC[id];
  if (im) g.drawImage(im, -w * ox, -h, w, h);
}

let cv;
let g;
let Z = 1;
let DX = 0;
let DY = 0;
let W = 0;
let H = 0;
let D = 1;
const fx = [];
const notes = [];
const flies = [];
const back = {};
let shake = 0;
let lost = 0;
let cleared = null;
let curLand = null;
let prevLand = null;
let landFade = 0;
const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function setup(canvas) {
  cv = canvas;
  g = cv.getContext('2d');
}

// The painting covers the stage; what does not fit is cut from the sky and the right.
export function fit() {
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  D = Math.min(3, devicePixelRatio || 1);
  cv.width = Math.round(r.width * D);
  cv.height = Math.round(r.height * D);
  W = r.width;
  H = r.height;
  Z = Math.max(W / (PW - 4), H / (PH - 4));
  DX = -2;
  DY = H / Z - PH + 2;
}

export function toWorld(cx, cy) {
  const r = cv.getBoundingClientRect();
  return [((cx - r.left) / Z - DX - 64) / U, (ROAD - (cy - r.top) / Z + DY) / U];
}

// ---------- eight lands out of two paintings ----------

const forts = {};
const TINT = {
  dam: '#8c9cd0',
  gai: '#c09ac0',
  nui: '#dce8f4',
  ho: '#b8e0f0',
  keo: '#f2b8d8',
  sao: '#9098d8',
};

function fort(id) {
  if (!TINT[id]) return PIC.thanh;
  if (forts[id]) return forts[id];
  const c = document.createElement('canvas');
  c.width = PIC.thanh.width;
  c.height = PIC.thanh.height;
  const k = c.getContext('2d');
  k.drawImage(PIC.thanh, 0, 0);
  k.globalCompositeOperation = 'multiply';
  k.fillStyle = TINT[id];
  k.fillRect(0, 0, c.width, c.height);
  k.globalCompositeOperation = 'destination-in';
  k.drawImage(PIC.thanh, 0, 0);
  return (forts[id] = c);
}

function land(id) {
  const c = document.createElement('canvas');
  c.width = PW * 2;
  c.height = PH * 2;
  const k = c.getContext('2d');
  k.scale(2, 2);

  const wash = (mode, col, a = 1) => {
    k.globalCompositeOperation = mode;
    k.globalAlpha = a;
    k.fillStyle = col;
    k.fillRect(0, 0, PW, PH);
    k.globalAlpha = 1;
    k.globalCompositeOperation = 'source-over';
  };
  const down = (...s) => {
    const f = k.createLinearGradient(0, 0, 0, PH);
    s.forEach(([p, q]) => f.addColorStop(p, q));
    return f;
  };
  const glow = (x, y, r, col) => {
    const f = k.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, col);
    f.addColorStop(1, `${col.slice(0, 7)}00`);
    k.globalCompositeOperation = 'screen';
    k.fillStyle = f;
    k.fillRect(x - r, y - r, r * 2, r * 2);
    k.globalCompositeOperation = 'source-over';
  };

  k.drawImage(PIC[id === 'rung' || id === 'dam' || id === 'ho' ? 'nen-rung' : 'nen-dong'], 0, 0, PW, PH);
  if (id === 'dam') {
    wash('color', '#3a62a8', 0.55);
    wash('multiply', '#7c98d8');
    glow(268, 118, 150, '#a8c8ff');
    el(k, 268, 118, 24, 24, '#fff6d8');
    el(k, 262, 112, 6, 5, '#efdfae');
    el(k, 276, 124, 4, 4, '#efdfae');
    el(k, 266, 128, 3, 3, '#efdfae');
  }
  if (id === 'nui') {
    wash('color', '#8fb4cc', 0.72);
    wash('screen', down([0, '#5a7a90'], [0.6, '#48606e'], [1, '#6a7c86']));
    wash('multiply', '#eaf4ff');
    k.globalCompositeOperation = 'screen';
    k.fillStyle = down([0, '#0000'], [0.68, '#0000'], [0.76, '#8fa4b0'], [1, '#6a7c86']);
    k.fillRect(0, 0, PW, PH);
    k.globalCompositeOperation = 'source-over';
  }
  if (id === 'gai') {
    wash('color', '#7a4a9a', 0.5);
    wash('multiply', down([0, '#8a6ab8'], [0.55, '#c88aa8'], [1, '#7a5a90']));
  }
  if (id === 'ho') {
    wash('color', '#6ec4dc', 0.62);
    wash('multiply', down([0, '#a4d8ec'], [0.65, '#c8eef6'], [1, '#7ab8cc']));
    glow(290, 120, 140, '#e8fbff');
  }
  if (id === 'keo') {
    wash('color', '#e87ab0', 0.42);
    wash('multiply', down([0, '#d898c8'], [0.55, '#ffe0c0'], [1, '#c88ab0']));
    glow(250, 145, 130, '#ffe0b0');
    glow(340, 210, 90, '#ffb8d8');
  }
  if (id === 'sao') {
    wash('color', '#2d3b8a', 0.68);
    wash('multiply', down([0, '#4a5a9c'], [0.55, '#7264b0'], [1, '#363c6e']));
    glow(275, 108, 150, '#ffd878');
    el(k, 275, 108, 18, 18, '#fff7d0');
  }

  k.drawImage(fort(id), 0, 45, 230, 332.5);
  if (id === 'dam' || id === 'gai' || id === 'keo' || id === 'sao') {
    glow(52, 172, 60, id === 'sao' ? '#ffe070' : '#ffb040');
    glow(207, 303, 60, id === 'sao' ? '#ffe070' : '#ffb040');
  }
  return c;
}

let now = 'rung';
// A piece of the castle again, in front of whoever stands behind it.
const wall = (x, y, w, h) => g.drawImage(fort(now), x * 4, (y - 45) * 4, w * 4, h * 4, x, y, w, h);

// ---------- what the rules report, turned into sparks ----------

const add = (o) => {
  if (fx.length < 260) fx.push({ t: 0, ...o });
};

function burst(x, y, n, colors, v = 85) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28;
    add({
      k: 'bit',
      x,
      y,
      vx: Math.cos(a) * v * (0.4 + Math.random()),
      vy: Math.sin(a) * v * (0.4 + Math.random()) - 50,
      r: 1.4 + Math.random() * 2.6,
      c: colors[i % colors.length],
      life: 0.5 + Math.random() * 0.4,
      a: Math.random() * 6,
    });
  }
}

export function say(x, y, s, c = PAPER, size = 0.5) {
  if (notes.length < 40) {
    notes.push({ x: px(x), y: py(y), s, c, size: size * U, t: 0 });
  }
}

const COLORS = {
  nam: [TOMATO, PAPER, '#ecdcb8'],
  nhen: ['#8a4aa8', '#c98ae0', '#e8b03a'],
  bi: ['#f08a2c', '#5f7a3a', '#ffe08a'],
  bicon: ['#f08a2c', '#5f7a3a'],
  qua: ['#353b47', '#5a5f80', '#ffd23e'],
  oc: ['#7a559a', '#e8b03a'],
  cua: ['#d8482a', '#ff9a6a', '#e8b03a'],
  soi: ['#5fd8d0', '#c8fff8'],
  da: ['#7f8283', '#a5a8a4', '#6aa04a'],
  heo: ['#7a4b30', '#c84a30', '#e8b03a'],
  cayda: ['#6ab04a', '#8a6038', '#ffb040'],
  trau: ['#ff8a2a', '#4a3a3a', '#ffd060'],
  rua: ['#7a8a4a', '#e8b03a', '#c84a30'],
  casau: ['#2f8a8a', '#e8b03a', '#c84a30'],
  ho: ['#f08a2c', '#3a2a20', '#fff0d0'],
  cao: ['#fff6e8', '#e0604a', '#ffd23e'],
  rongxanh: ['#3aa060', '#ffd23e', '#e0502c'],
  bang: ['#9ad8f0', '#e8faff', '#4c8cb0'],
  suong: ['#b8e8f2', '#e2f8ff', '#7cb0c4'],
  thuytinh: ['#c4f0ff', '#a89cf0', '#fff'],
  keo: ['#ff88b8', '#ffe066', '#fff'],
  keocon: ['#ff9ac2', '#ffe888'],
  banhquy: ['#d49a56', '#8a5428', '#ffe6b8'],
  keocung: ['#ff5a8a', '#ffd23e', '#fff'],
  tinhsao: ['#ffe46a', '#fff8d0', '#88a0ff'],
  co: ['#6e5888', '#d8c4a0', '#ffe088'],
  dongho: ['#f0c050', '#6a5898', '#fff4cc'],
};

const midY = (f, k = 0.55) => lane(f.z) - f.y * U - (TALL[f.type] || TALL.nam) * f.size * k;

export function hear(s, b) {
  for (const e of b.ev) {
    if (e.k === 'hit') {
      const f = { z: e.z ?? 0.5, y: e.y ?? 0, size: e.size ?? 1, type: e.type ?? 'nam' };
      const y = midY(f);
      if ((e.crit || e.resist || Math.random() < 0.3 || e.how === 'apple') && notes.length < 40) {
        notes.push({
          x: px(e.x) + Math.random() * 20 - 10,
          y: y - 26 * f.size,
          s: e.resist ? `${short(e.d)} Kháng` : short(e.d),
          c: e.crit ? '#ffd23e' : e.resist ? '#c8d0d8' : '#fff8e6',
          size: e.crit ? 17 : e.resist ? 10 : 10.5,
          t: 0,
        });
      }
      if (e.how !== 'flame') {
        add({ k: 'pow', x: px(e.x) - 10 * f.size, y, r: e.crit ? 24 : 14, life: 0.17, a: Math.random() * 3 });
      }
    }
    if (e.k === 'die') {
      const f = e.f;
      const x = px(f.x);
      const y = midY(f);
      burst(x, y, f.boss ? 44 : 10, COLORS[f.type] || [TOMATO, SUN, PAPER], f.boss ? 170 : 85);
      add({ k: 'puff', x, y, r: 26 * f.size, life: 0.35 });
      for (let i = 0; i < (f.boss ? 14 : 2); i++) {
        flies.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 80,
          vy: -80 - Math.random() * 50,
          floor: lane(f.z),
          t: -i * 0.03,
        });
      }
      if (f.boss) {
        shake = 0.5;
        notes.push({ x, y: y - 50, s: `+${short(e.g)}`, c: '#ffd23e', size: 24, t: 0 });
      }
    }
    if (e.k === 'pop') {
      burst(px(e.x), py(e.y) - 16, 7, ['#f7d99a', '#e0a052', '#fffaf0'], 80);
      add({ k: 'pow', x: px(e.x), y: py(e.y) - 18, r: 34, life: 0.22, a: 1 });
    }
    if (e.k === 'bolt') {
      add({ k: 'bolt', pts: e.pts.map(([x, y]) => [px(x), py(y)]), life: 0.24, seed: Math.random() * 99 });
    }
    if (e.k === 'flame') {
      add({ k: 'flame', slot: e.slot, x: px(e.x), y: py(e.y) - 8, life: 0.3 });
    }
    if (e.k === 'gate') shake = Math.max(shake, 0.12);
    if (e.k === 'block') add({ k: 'pow', x: px(GATE_X) + 6, y: 320, r: 22, life: 0.2, a: 0 });
    if (e.k === 'fall') {
      shake = 0.6;
      burst(166, 330, 34, ['#a9693c', '#7a4b29', '#d8ccb4'], 150);
      lost = e.backTo ?? e.n;
    }
    if (e.k === 'clear') cleared = { n: e.n, boss: e.boss, t: 0 };
    if (e.k === 'cast') {
      const p = SPOT[e.slot];
      const h = HEROES.find((x) => x.id === e.id);
      if (p && h) {
        notes.push({ x: p.x + 14, y: p.y - 84 * p.k, s: h.skill, c: '#ffd23e', size: 14, t: 0 });
        add({ k: 'ring', x: p.x, y: p.y - 34 * p.k, r: 52, life: 0.5, c: '#ffe48a' });
      }
    }
    if (e.k === 'slash') {
      const f = e.f;
      add({
        k: 'slash',
        x: px(f.x) + (Math.random() - 0.5) * 34 * f.size,
        y: midY(f) + (Math.random() - 0.5) * 30 * f.size,
        r: 24 + 14 * f.size,
        a: Math.random() * 3 - 1.5,
        life: 0.2,
      });
    }
    if (e.k === 'smash') {
      const x = px(e.f.x);
      const y = lane(e.f.z);
      shake = Math.max(shake, 0.3);
      burst(x, y - 14, 26, ['#ffd060', '#f08020', '#c03a10', '#5a4a40'], 170);
      add({ k: 'pow', x, y: y - 26, r: 62, life: 0.3, a: 0.3 });
      add({ k: 'ring', x, y: y - 10, r: 90, life: 0.45, c: '#ffb040' });
    }
    if (e.k === 'gong') {
      for (let i = 0; i < 3; i++) add({ k: 'ring', x: 190, y: 290, r: 260, t: -i * 0.16, life: 0.75, c: '#ffe48a' });
    }
    if (e.k === 'cast' && e.id === 'sen') {
      for (let i = 0; i < 16; i++) {
        add({
          k: 'petal',
          x: 100 + Math.random() * 110,
          y: 380 - Math.random() * 20,
          v: 60 + Math.random() * 70,
          a: Math.random() * 6,
          life: 0.9 + Math.random() * 0.6,
          t: -Math.random() * 0.4,
        });
      }
    }
    if (e.k === 'thud') add({ k: 'pow', x: px(e.x), y: ROAD, r: 8, life: 0.12, a: 0 });
    if (e.k === 'hurl') add({ k: 'rock', x: px(e.x), y: py(e.y), life: 0.5 });
    if (e.k === 'trick') add({ k: 'ring', x: px(e.f.x), y: midY(e.f), r: 90, life: 0.5, c: '#e8d8ff' });
  }
}

function sparks(dt) {
  for (const p of fx) {
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1 || k < 0) continue;
    if (p.k === 'slash') {
      g.globalAlpha = 1 - k * k;
      at(g, p.x, p.y, p.a, () => {
        const n = p.r * (0.5 + k * 0.9);
        poly(g, '#e0402c', -n, 0, 0, -5 * (1 - k) - 1, n, 0, 0, 5 * (1 - k) + 1);
        poly(g, '#fff8e6', -n * 0.86, 0, 0, -2.6 * (1 - k) - 0.6, n * 0.86, 0, 0, 2.6 * (1 - k) + 0.6);
      });
    }
    if (p.k === 'petal') {
      p.y -= p.v * dt;
      g.globalAlpha = Math.min(1, (1 - k) * 2.5);
      at(g, p.x + Math.sin(p.t * 4 + p.a) * 9, p.y, p.a + p.t * 2, () => petal(5.5));
    }
    if (p.k === 'bit') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      if (p.y > 384) {
        p.y = 384;
        p.vy *= -0.4;
        p.vx *= 0.6;
      }
      g.globalAlpha = Math.min(1, (1 - k) * 3);
      at(g, p.x, p.y, p.a + p.t * 6, () => {
        rr(g, -p.r - 0.7, -p.r * 0.7 - 0.7, p.r * 2 + 1.4, p.r * 1.4 + 1.4, 1, '#3a2014');
        rr(g, -p.r, -p.r * 0.7, p.r * 2, p.r * 1.4, 0.7, p.c);
      });
    }
    if (p.k === 'pow') {
      g.globalAlpha = 1 - k * k;
      const r = p.r * (0.55 + k * 0.6);
      star(g, p.x, p.y, r * 1.25, '#ff9a2e', p.a, 8, 0.42);
      star(g, p.x, p.y, r, '#fff0b0', p.a, 8, 0.45);
      el(g, p.x, p.y, r * 0.42, r * 0.42, '#fff');
    }
    if (p.k === 'puff') {
      g.globalAlpha = (1 - k) * 0.75;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05;
        el(
          g,
          p.x + Math.cos(a) * p.r * k,
          p.y + Math.sin(a) * p.r * k * 0.8,
          p.r * 0.42 * (1 - k * 0.5),
          p.r * 0.38 * (1 - k * 0.5),
          '#fff6e2',
        );
      }
    }
    if (p.k === 'ring') {
      g.globalAlpha = (1 - k) * 0.9;
      g.beginPath();
      g.ellipse(p.x, p.y, p.r * k, p.r * k, 0, 0, 7);
      g.strokeStyle = p.c;
      g.lineWidth = 5 * (1 - k) + 0.6;
      g.stroke();
    }
    if (p.k === 'bolt') {
      g.globalAlpha = 1 - k * k;
      const q = [];
      for (let i = 1; i < p.pts.length; i++) {
        const [a, c] = p.pts[i - 1];
        const [u, v] = p.pts[i];
        const n = Math.max(3, Math.round(Math.hypot(u - a, v - c) / 20));
        for (let j = i > 1 ? 1 : 0; j <= n; j++) {
          const m = j / n;
          const w = j && j < n ? (rnd(j + i * 9, p.seed) - 0.5) * 18 : 0;
          q.push(a + (u - a) * m + w * 0.6, c + (v - c) * m + w);
        }
      }
      g.save();
      g.globalCompositeOperation = 'lighter';
      line(g, '#4a5ac855', 14, ...q);
      line(g, '#8a9aff', 6, ...q);
      g.restore();
      line(g, '#fffbe6', 2.4, ...q);
    }
    if (p.k === 'flame') {
      const a = SPOT[p.slot];
      const x0 = a.x + 24 * a.k;
      const y0 = a.y - 46 * a.k;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const m = (i + ((p.t * 9) % 1)) / 12;
        const r = 3 + m * 13;
        const w = Math.sin(i * 2.3 + p.t * 30) * 3 * m;
        g.globalAlpha = (1 - k) * (0.85 - m * 0.4);
        el(
          g,
          x0 + (p.x - x0) * m,
          y0 + (p.y - y0) * m + w,
          r,
          r * 0.8,
          i % 3 === 0 ? '#e8ff9a' : i % 3 === 1 ? '#58c85a' : '#1e8a4a',
        );
      }
      g.restore();
    }
    if (p.k === 'rock') {
      const x = p.x + (222 - p.x) * k;
      const y = p.y + (325 - p.y) * k - Math.sin(k * Math.PI) * 78;
      at(g, x, y, k * 8, () => {
        poly(g, '#2e2622', -15, 6, -11, -13, 6, -16, 17, 0, 7, 14);
        poly(g, '#7a7c7c', -13, 5, -9, -11, 5, -13, 14, 0, 6, 12);
        poly(g, '#a5a8a4', 0, -11, 5, -13, 14, 0, 3, 0);
      });
    }
  }

  g.globalAlpha = 1;
  for (let i = fx.length; i--; ) {
    if (fx[i].t >= fx[i].life) fx.splice(i, 1);
  }

  for (const c of flies) {
    c.t += dt;
    if (c.t < 0) continue;
    if (c.t < 0.45) {
      c.x += c.vx * dt;
      c.y = Math.min(c.floor, c.y + c.vy * dt);
      c.vy += 360 * dt;
    } else {
      const k = Math.min(1, dt * 9);
      c.x += (40 - c.x) * k;
      c.y += (26 - DY - c.y) * k;
    }
    el(g, c.x, c.y, 5.4, 5.4, '#6a3c10');
    el(g, c.x, c.y, 4.5, 4.5, '#e09a1c');
    el(g, c.x - 0.4, c.y - 0.5, 3.3, 3.3, '#ffd23e');
    el(g, c.x - 1.4, c.y - 1.6, 1.1, 0.8, '#fff6c8');
  }
  for (let i = flies.length; i--; ) {
    if (flies[i].t > 0.95) flies.splice(i, 1);
  }
}

// ---------- shots, drawn around (0,0) ----------

function trail(a, c, w, n) {
  at(g, 0, 0, a, () => {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const f = g.createLinearGradient(-n, 0, 0, 0);
    f.addColorStop(0, `${c}00`);
    f.addColorStop(1, c);
    poly(g, f, -n, 0, 0, -w, 0, w);
    g.restore();
  });
}

const petal = (r) => { g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * 0.95, r, 0); g.quadraticCurveTo(0, r * 0.95, -r, 0); g.closePath(); g.fillStyle = '#f58ab4'; g.fill(); g.strokeStyle = '#7a2448'; g.lineWidth = 1.1; g.stroke(); el(g, 0, -r * 0.12, r * 0.45, r * 0.16, '#ffdcea'); };
const note = (c = '#ffd23e') => { for (const [w, q] of /** @type {[number, string][]} */ ([[2.4, INK], [0, c]])) { el(g, -3, 5, 4.2 + w * 0.5, 3.2 + w * 0.5, q, -0.35); line(g, q, 1.9 + w, 0.4, 4.4, 0.4, -7); curve(g, q, 2.2 + w, 0.4, -7, 5, -6, 5.6, -1); } };
const drop = (r) => { el(g, 0, 0, r + 1.2, r + 1.2, '#123a78'); el(g, 0, 0, r, r, '#2f8ae0'); el(g, r * 0.1, r * 0.15, r * 0.68, r * 0.66, '#7accff'); el(g, -r * 0.32, -r * 0.38, r * 0.28, r * 0.2, '#fff'); };
const moon = (x, r, c, thick) => { g.beginPath(); g.moveTo(x - r * 0.35, -r); g.quadraticCurveTo(x + r * 0.75, 0, x - r * 0.35, r); g.quadraticCurveTo(x + r * 0.75 - thick * 2, 0, x - r * 0.35, -r); g.closePath(); g.fillStyle = c; g.fill(); };

const SHOT = {
  noi: (q) =>
    at(g, 0, 0, q.t * 16, () => {
      line(g, INK, 4, -10, 0, 7, 0);
      line(g, '#5a4030', 2.2, -10, 0, 7, 0);
      el(g, 10, 0, 6, 5.4, '#1c1a1c');
      el(g, 10, 0, 4.4, 3.9, '#4a4c54');
    }),
  la: (_q, a) => {
    trail(a, '#7af03a', 3.4, 46);
    at(g, 0, 0, a, () => {
      line(g, '#e8ffb0', 1.6, -12, 0, 5, 0);
      poly(g, '#3a8a1a', 3, -5, 13, 0, 3, 5);
      poly(g, '#d8ff8a', 4, -3, 11, 0, 4, 3);
    });
  },
  bot: (q, a) => {
    trail(a, '#e09a3a', 5, 26);
    at(g, 0, 0, q.t * 9, () => loaf(g, 6));
  },
  coc: (_q, a) => {
    trail(a, '#4ac83a', 6, 30);
    el(g, 0, 0, 7.4, 7.4, '#2a5a1c');
    el(g, 0, 0, 6.3, 6.3, '#78d84a');
    el(g, 0.6, 0.6, 4.4, 4.4, '#a8f07a');
    el(g, -2, -2.4, 1.8, 1.4, '#fff');
  },
  sen: (q, a) => { trail(a, '#ff9ac8', 5, 30); at(g, 0, 0, q.t * 9, () => { for (let i = 0; i < 5; i++) at(g, 0, 0, i * 1.257, () => at(g, 5, 0, 0, () => petal(5))); el(g, 0, 0, 2.6, 2.6, '#ffd23e'); }); }, kiem: (q, a) => { trail(a, '#ff6a4a', 6, 30); at(g, 0, 0, a, () => { g.beginPath(); g.arc(-7, 0, 14, -1.1, 1.1); g.quadraticCurveTo(3, 0, -7 + 14 * Math.cos(1.1), -14 * Math.sin(1.1)); g.closePath(); g.fillStyle = '#fff4dc'; g.fill(); g.strokeStyle = '#c8301c'; g.lineWidth = 1.6; g.stroke(); }); },
  no: (q, a) => { trail(a, '#ffb04a', 4, 40); at(g, 0, 0, a, () => { line(g, INK, 4.4, -13, 0, 6, 0); line(g, '#a8703a', 2.4, -13, 0, 6, 0); poly(g, INK, 3, -6, 15, 0, 3, 6); poly(g, '#d0d8dc', 4.5, -3.8, 12.5, 0, 4.5, 3.8); poly(g, '#d8404a', -14, -4, -7, 0, -14, 4, -11, 0); }); }, thuy: (q, a) => { trail(a, '#5ab8ff', 7, 36); drop(8); },
  sao: (q) => at(g, 0, 0, Math.sin(q.t * 16) * 0.3, () => note()), ren: (q, a) => { trail(a, '#ff7a1a', 9, 40); star(g, 0, 0, 13, '#c03a10', q.t * 20, 9, 0.62); star(g, 0, 0, 10, '#ff9a2a', -q.t * 16, 8, 0.62); el(g, 0, 0, 5, 5, '#fff0a8'); },
  thuoc: (q, a) => { trail(a, '#b06af0', 6, 26); at(g, 0, 0, q.t * 11, () => { rr(g, -3.6, -12, 7.2, 8, 2, INK); rr(g, -2.4, -11, 4.8, 7, 1.5, '#c89a5a'); el(g, 0, 2, 8, 8, INK); el(g, 0, 2, 6.8, 6.8, '#9a4ae0'); el(g, 0, 4, 5, 4, '#d08aff'); el(g, -2.4, -0.6, 1.8, 1.4, '#fff'); }); },
  trong: (q, a) => at(g, 0, 0, a, () => { for (let i = 0; i < 3; i++) for (const [w, c] of [[5, '#5a3a10'], [2.8, '#ffd878']]) { g.beginPath(); g.arc(-14 + i * 6, 0, 7 + i * 4, -0.8, 0.8); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } }), khi: (q) => at(g, 0, 0, q.t * 26, () => { line(g, INK, 6.4, -15, 0, 15, 0); line(g, '#d8402a', 4, -13, 0, 13, 0); for (const e of [-1, 1]) line(g, '#ffd23e', 4.4, e * 9, 0, e * 14.5, 0); }),
  apple: (q) =>
    at(g, 0, 0, q.t * 12, () => {
      el(g, 0, 0, 7, 6.6, '#5a1810');
      el(g, 0, 0, 6, 5.6, '#e0402c');
      el(g, -2, -2, 1.9, 1.5, '#ffb8a0');
      line(g, '#5a3018', 1.4, 0, -5, 1, -8.5);
      el(g, 3.6, -7.5, 3, 1.5, '#6ab04a', -0.4);
    }),
  rain: () => {
    trail(Math.PI / 2, '#7af03a', 2.6, 40);
    line(g, '#e8ffb0', 1.4, 0, -12, 0, 2);
    poly(g, '#d8ff8a', -2.6, 1, 2.6, 1, 0, 8);
  },
};

function person(id, i, s, b, t) {
  const p = SPOT[i];
  const im = PIC[id];
  const h = tallOf(id) * p.k;
  const w = (h * im.width) / im.height;
  const meta = animMeta(id);
  const hit = Math.max(0, 1 - b.swing[i] / 0.22);
  const breathe = Math.sin(t * 2.1 + i * 1.7);
  const actionDur = 0.34;
  const frameIdx =
    b.swing[i] < actionDur
      ? 4 + Math.min(3, Math.floor((b.swing[i] / actionDur) * 4))
      : Math.floor((t + i * 0.37) * (meta?.fps || 6)) % 4;

  g.save();
  g.translate(p.x, p.y);
  if (synergies(s).length > 0) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.16 + 0.04 * Math.sin(t * 2.5 + i);
    el(g, 0, -h * 0.48, w * 0.46, h * 0.52, i % 2 ? '#ffe082' : '#58e2c8');
    g.restore();
  }
  if (b.rush > 0) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.35;
    star(g, 0, -h * 0.5, h * 0.72, '#ffc83a', t * 2, 9, 0.6);
    g.restore();
  }
  if (b.fallen > 0) g.rotate(-0.1);
  if (!sheetOf(id)) {
    g.rotate(breathe * 0.012 + (isBow(id) ? -hit * 0.07 : hit * 0.13));
    g.translate(isBow(id) ? -hit * 3 : hit * 5, 0);
    if (!quiet && hit > 0) g.scale(1 + hit * 0.08, 1 - hit * 0.06);
  }
  drawChar(id, frameIdx, w, h);
  g.restore();

  if (i === 4) {
    // the lookout basket
    const x = p.x - 1;
    const y = p.y;
    poly(g, '#3a2014', x - 23, y - 12, x + 23, y - 12, x + 17, y + 7, x - 17, y + 7);
    poly(g, '#b8803c', x - 21, y - 10, x + 21, y - 10, x + 15.5, y + 5, x - 15.5, y + 5);
    for (let q = 0; q < 6; q++) line(g, '#8a5a28', 1.2, x - 16 + q * 6.4, y - 9, x - 13 + q * 5.1, y + 4);
    line(g, '#e0b060', 2.4, x - 21, y - 10, x + 21, y - 10);
  }
}

// ---------- a picture of now ----------

/**
 * Draw one frame of the battle stage.
 * @param {any} s
 * @param {any} b
 * @param {number} simDt Simulation-scaled delta time in seconds.
 * @param {number} [realDt] Wall-clock delta time in seconds (for screen shake).
 */
export function draw(s, b, simDt, realDt = simDt) {
  if (!W) fit();
  if (!W || !PIC.thanh) return;

  const t = b.t;
  const id = place(s.wave).id;
  if (id !== curLand) {
    prevLand = curLand;
    curLand = id;
    landFade = prevLand && !quiet ? 0.6 : 0;
  }
  landFade = Math.max(0, landFade - realDt);
  shake = Math.max(0, shake - realDt);
  const j = quiet ? 0 : shake * 9;

  g.setTransform(Z * D, 0, 0, Z * D, 0, 0);
  g.imageSmoothingQuality = 'high';
  g.translate(DX + Math.sin(t * 71) * j, DY + Math.cos(t * 83) * j);
  if (landFade > 0 && prevLand) {
    g.drawImage((back[prevLand] ??= land(prevLand)), 0, 0, PW, PH);
    g.globalAlpha = 1 - landFade / 0.6;
    g.drawImage((back[id] ??= land(id)), 0, 0, PW, PH);
    g.globalAlpha = 1;
  } else {
    g.drawImage((back[id] ??= land(id)), 0, 0, PW, PH);
  }

  const T = -DY;
  const R = W / Z - DX;
  const B = PH;

  if (id === 'rung' || id === 'dong') {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.05 + 0.04 * Math.sin(t * 0.7);
    if (id === 'rung') {
      for (const x of [0, 34, 62]) {
        poly(g, '#e8ffb0', 196 + x * 0.4, 60, 214 + x * 0.4, 60, 150 + x * 1.3, 330, 104 + x * 1.3, 330);
      }
    } else {
      el(g, 250, 164, 60 + Math.sin(t) * 3, 60 + Math.sin(t) * 3, '#ffb040');
    }
    g.restore();
  }

  now = id;
  if (s.team[4]) person(s.team[4], 4, s, b, t);
  for (const i of [3, 2]) {
    if (s.team[i] && !(s.team[i] === 'khi' && b.dash)) person(s.team[i], i, s, b, t);
  }
  wall(0, 200, 119, 38);
  for (const i of [1, 0]) {
    if (s.team[i] && !(s.team[i] === 'khi' && b.dash)) person(s.team[i], i, s, b, t);
  }
  wall(100, 248, 126, 28);

  const hurt = t - (b.gateHurt ?? -9) < 0.12;
  const k = b.gate / gateMax(s);
  if (b.fallen > 0) {
    g.save();
    g.beginPath();
    g.moveTo(127, 372);
    g.lineTo(127, 312);
    g.quadraticCurveTo(130, 287, 156, 286);
    g.quadraticCurveTo(184, 287, 187, 312);
    g.lineTo(187, 372);
    g.closePath();
    g.fillStyle = '#1e120c';
    g.fill();
    g.clip();
    for (let i = 0; i < 6; i++) {
      at(g, 134 + i * 10, 362 - (i % 3) * 7, rnd(i, 3) * 2 - 1, () => {
        rr(g, -19, -4.5, 38, 9, 1.5, '#2e1a10');
        rr(g, -18, -3.5, 36, 7, 1, i % 2 ? '#8d5a32' : '#6e4426');
      });
    }
    g.restore();
  } else {
    if (k < 0.75) line(g, '#2e1a10', 1.8, 138, 300, 144, 314, 139, 324);
    if (k < 0.5) line(g, '#2e1a10', 2.2, 171, 366, 166, 346, 174, 330, 168, 318);
    if (k < 0.25) poly(g, '#1e120c', 146, 372, 151, 350, 159, 361, 166, 348, 170, 372);
    if (hurt) {
      g.globalAlpha = 0.35;
      rr(g, 126, 288, 62, 84, [28, 28, 0, 0], '#fff2d0');
      g.globalAlpha = 1;
    }
  }

  if (s.chestBuff > 0) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.14 + 0.05 * Math.sin(t * 4);
    el(g, 118, 290, 140, 165, '#ffda66');
    g.restore();
  }

  if (b.shield > 0) {
    const a = Math.min(1, b.shield);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a * (0.2 + 0.05 * Math.sin(t * 6));
    el(g, 112, 330, 128, 158, '#d89a20');
    g.globalAlpha = a;
    g.beginPath();
    g.ellipse(112, 330, 128, 158, 0, 0, 7);
    g.strokeStyle = '#ffe48a';
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  }

  for (const f of [...b.foes].sort((p, q) => p.z - q.z)) {
    const x = px(f.x);
    const y = lane(f.z);
    const im = PIC[f.type];
    const h = TALL[f.type] * f.size;
    const w = (h * im.width) / im.height;
    if (x > R + w) continue;

    const meta = animMeta(f.type);
    const hasAnim = !!sheetOf(f.type);
    const bump = Math.max(0, 1 - f.hurt / 0.12);
    const since = t - (f.lunge ?? -9);
    const sinceTrick = t - (f.trickT ?? -9);
    const jab = Math.max(0, 1 - since / 0.25);
    const go = f.moving && !(b.stop > 0);
    const st = go ? Math.sin(f.t * (f.boss ? 4 : 8)) : 0;
    const top = y - f.y * U - h;

    let frameIdx;
    if (since < 0.32) {
      frameIdx = 4 + Math.min(3, Math.floor((since / 0.32) * 4));
    } else if (f.boss && sinceTrick < 0.5) {
      frameIdx = 4 + Math.min(3, Math.floor((sinceTrick / 0.5) * 4));
    } else {
      frameIdx = Math.floor(f.t * (meta?.fps || 8)) % 4;
    }

    g.globalAlpha = 0.3;
    el(g, x, y, w * 0.4 * (f.y ? 0.7 : 1), 4 + f.size, '#0c1408');
    g.globalAlpha = f.type === 'soi' ? 0.9 : 1;

    g.save();
    if (hasAnim) {
      g.translate(x - jab * 5 + bump * 3, y - f.y * U);
      const dir = TURN[f.type] ? -1 : 1;
      if (!quiet && bump > 0) g.scale(dir * (1 + bump * 0.1), 1 - bump * 0.08);
      else if (dir < 0) g.scale(-1, 1);
      drawChar(f.type, frameIdx, w, h, 0.5);
      if (bump > 0.35) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.42 * bump;
        drawChar(f.type, frameIdx, w, h, 0.5);
      }
    } else {
      g.translate(x - jab * 9 + bump * 3, y - f.y * U - (f.y ? Math.sin(f.t * 3) * 5 : Math.abs(st) * 3.2));
      g.rotate(st * 0.055 - jab * 0.16 + bump * 0.05);
      const dir = TURN[f.type] ? -1 : 1;
      if (!quiet && bump > 0) g.scale(dir * (1 + bump * 0.12), 1 - bump * 0.09);
      else if (dir < 0) g.scale(-1, 1);
      g.drawImage(im, -w / 2, -h, w, h);
      if (bump > 0.35) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.42 * bump;
        g.drawImage(im, -w / 2, -h, w, h);
      }
    }
    g.restore();
    g.globalAlpha = 1;

    if (f.shell > 0) {
      g.beginPath();
      g.ellipse(x, y - h * 0.45, w * 0.56, h * 0.6, 0, 0, 7);
      g.strokeStyle = '#bfeaff';
      g.lineWidth = 3;
      g.stroke();
      g.globalAlpha = 0.2;
      el(g, x, y - h * 0.45, w * 0.56, h * 0.6, '#bfeaff');
      g.globalAlpha = 1;
    }
    if (f.root > 0 && !f.boss) {
      for (let i = 0; i < 3; i++) {
        curve(g, '#1c3014', 4.4, x - 12 + i * 11, y + 2, x - 17 + i * 13, y - 10, x - 5 + i * 6, y - 15);
        curve(g, '#6aa04a', 2.6, x - 12 + i * 11, y + 2, x - 17 + i * 13, y - 10, x - 5 + i * 6, y - 15);
      }
    }
    if (f.psnT > 0) {
      for (let i = 0; i < 3; i++) {
        const q = (t * 1.3 + i / 3) % 1;
        g.globalAlpha = 1 - q;
        el(g, x - 9 + i * 9, top + 14 - q * 16, 2.8, 2.8, '#8bf04a');
        g.globalAlpha = 1;
      }
    }
    if (f.slow > 0) {
      text(g, 'z', x + w * 0.4, top + 2 + Math.sin(t * 4) * 2, 13, '#fff4c8', { edge: '#2a3a6a' });
    }
    if (!f.boss && f.hp < f.max) {
      rr(g, x - 15, top - 7, 30, 5.6, 2.8, '#1a120c');
      rr(
        g,
        x - 13.8,
        top - 5.8,
        Math.max(2, (27.6 * f.hp) / f.max),
        3.2,
        1.6,
        f.hard ? '#c8d4d8' : f.ghost ? '#8fe8e0' : '#e8502c',
      );
    }
  }

  if (b.fence > 0) { const q = Math.min(1, b.fence * 2, (6 - b.fence) * 4 + 0.05), X = px(b.fenceX); for (let i = 0; i < 6; i++) { const x = X - 26 + i * 7, y = 352 + i * 8, h = (54 + rnd(i, 3) * 14) * q, u = x + h * 0.42, v = y - h; poly(g, '#2a2410', x - 5, y + 2, x + 5, y + 2, u + 6, v + 6, u + 5, v - 12, u - 4, v + 2); poly(g, i % 2 ? '#8aa84a' : '#a4b858', x - 3.4, y, x + 3.4, y, u + 4, v + 6, u - 2.6, v + 3); poly(g, '#fff0c0', u - 2.6, v + 3, u + 4, v + 6, u + 4, v - 9); for (const m of [0.3, 0.62]) line(g, '#4a5a20', 1.3, x + h * 0.42 * m - 3.4, y - h * m, x + h * 0.42 * m + 3.6, y - h * m + 1.5); } }

  if (b.stop > 0) { g.globalAlpha = Math.min(1, b.stop) * 0.22; g.fillStyle = '#ffe9a8'; g.fillRect(-DX, T, R + DX + 4, B - T); for (let i = 0; i < 7; i++) { const m = (t * 0.35 + i / 7) % 1; g.globalAlpha = Math.min(1, b.stop) * Math.sin(m * Math.PI); at(g, 190 + m * 230, 270 - Math.sin(m * 7 + i) * 26 - i * 9, Math.sin(t * 3 + i) * 0.3, () => { g.scale(1.6, 1.6); note(i % 2 ? '#ffd23e' : '#fff0b8'); }); } g.globalAlpha = 1; }

  if (b.loaf) {
    const x = px(b.loaf.x);
    g.globalAlpha = 0.3;
    el(g, x, 384, 36, 6, '#0c1408');
    g.globalAlpha = 1;
    at(g, x, 358 - Math.abs(Math.sin(b.loaf.x * 1.3)) * 8, b.loaf.x * 0.8, () => loaf(g, 26));
  }

  if (b.dive) { const x = px(b.dive.x), y = 300; g.save(); g.translate(x, y); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 4; i++) { g.globalAlpha = 0.3 - i * 0.06; moon(-16 * i - 8, 104 - i * 6, '#2aa050', 24); } g.restore(); g.save(); g.translate(x, y); moon(0, 108, '#0e4a2a', 25); moon(1, 102, '#48c86a', 19); moon(5, 95, '#f0ffc0', 8); g.restore(); if (Math.random() < 0.8) add({ k: 'bit', x, y: y - 80 + Math.random() * 160, vx: -60, vy: -40, r: 2 + Math.random() * 2, c: Math.random() < 0.5 ? '#ffd23e' : '#8af08a', life: 0.5, a: 0 }); }

  if (b.tide) { const x = px(b.tide.x), top = 78 + Math.sin(t * 9) * 4, wave = (d, c) => { g.beginPath(); g.moveTo(-120, 0); g.bezierCurveTo(-70, -8, -46, -top + d, -4, -top + d); g.bezierCurveTo(26 - d, -top + d, 36 - d, -top * 0.6, 14, -top * 0.52); g.bezierCurveTo(16 - d, -top * 0.72, -10, -top * 0.66, 2 - d, -top * 0.3); g.quadraticCurveTo(12 - d, -8, 40 - d, 0); g.closePath(); g.fillStyle = c; g.fill(); }; g.save(); g.translate(x, 392); g.globalAlpha = 0.95; wave(-3, '#103a70'); wave(0, '#2a7ad0'); wave(9, '#5ab4f0'); for (const [q, c] of /** @type {[number, string][]} */ ([[0.86, '#a8dcff'], [0.66, '#2a7ad0'], [0.44, '#a8dcff'], [0.24, '#2a7ad0']])) curve(g, c, 2.6, -96 * q - 8, -3, -44 * q, -top * q * 0.95, 3 - q * 4, -top * q + 12); for (let i = 0; i < 7; i++) el(g, -92 + i * 21 + Math.sin(t * 11 + i * 2) * 3, -3, 13, 5.5, '#dff4ff'); for (let i = 0; i < 9; i++) el(g, -8 + i * 5.4 + Math.sin(t * 13 + i) * 2, -top + 2 + i * i * 0.62, 6 - i * 0.3, 5, '#f2fbff'); g.restore(); }

  if (b.dash) { const im = PIC.khi, h = 82, frame = Math.floor(t * 12) % 8, w = h * im.width / im.height; for (let i = 2; i >= 0; i--) { const x = px(b.dash.x - i * 1.5), y = 392 - (i % 2) * 26 - Math.abs(Math.sin(b.dash.x * 1.4 + i)) * 9; g.globalAlpha = 0.3; el(g, x, y, 26, 5, '#0c1408'); g.globalAlpha = 0.28; at(g, x - 20, y, 0, () => drawChar('khi', frame + i, w, h)); g.globalAlpha = 1; at(g, x, y, 0, () => drawChar('khi', frame + i, w, h)); } }

  if (b.smoke > 0) { for (let i = 0; i < 16; i++) { const m = (t * 0.22 + rnd(i, 5)) % 1, R0 = 16 + m * 24; g.globalAlpha = Math.min(1, b.smoke) * Math.sin(m * Math.PI) * 0.36; el(g, 215 + rnd(i, 2) * 200 + Math.sin(t + i) * 8, 392 - m * 78, R0, R0 * 0.7, i % 3 ? '#a860e0' : '#d8a0ff'); } g.globalAlpha = 1; }

  for (const q of b.shots) {
    if (q.kind === 'smash') { const m = Math.min(1, q.t / q.dur), x = px(q.f.x), y = lane(q.f.z) - 40 - (1 - m * m) * 260; at(g, x, y, m * 0.9 - 0.9, () => { trail(Math.PI / 2 + 0.9 - m * 0.9, '#ff7a1a', 30, 90); rr(g, -5, -78, 10, 60, 4, INK); rr(g, -3, -76, 6, 58, 3, '#9a5a30'); rr(g, -34, -24, 68, 40, 7, INK); rr(g, -31, -21, 62, 34, 5, '#7a6a66'); rr(g, -31, -21, 62, 11, 5, '#a89a92'); star(g, 0, -3, 12, '#ffb040', 0, 8, 0.6); }); continue; }
    if (q.t < 0 || !SHOT[q.kind]) continue;
    const f = q.f;
    const slot = q.kind === 'apple' ? -1 : s.team.indexOf(q.kind);
    const m = Math.min(1, q.t / q.dur);
    let x = px(q.x);
    let y = ROAD - q.y * U;
    let a = 0;
    if (q.from) {
      const p = SPOT[slot];
      const x0 = p ? p.x + 26 * p.k : 190;
      const y0 = p ? p.y - 40 * p.k : 250;
      const tx = f && !f.dead ? f.x : (q.lx ?? q.x);
      const x1 = px(tx);
      const y1 = f && !f.dead ? midY(f) : py(q.ly ?? 0) - 18;
      const arc = isBow(q.kind) ? 14 : 44;
      x = x0 + (x1 - x0) * m;
      y = y0 + (y1 - y0) * m - Math.sin(m * Math.PI) * arc;
      a = Math.atan2(y1 - y0 - Math.cos(m * Math.PI) * Math.PI * arc, x1 - x0);
    }
    g.save();
    g.translate(x, y);
    SHOT[q.kind](q, a);
    g.restore();
  }

  if (b.bug) {
    const x = px(b.bug.x);
    const y = py(b.bug.y);
    const f = Math.sin(t * 40);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5;
    el(g, x, y, 24, 24, '#a87820');
    g.restore();
    for (const e of [-1, 1]) {
      el(g, x + 3, y - 8, 4.4, 11 * Math.abs(f) + 3, '#fffbeecc', e * 0.6);
    }
    el(g, x, y, 12.4, 9.2, '#4a2a08');
    el(g, x, y, 11, 7.8, '#d98a14');
    el(g, x + 1, y - 1.6, 8.6, 5.2, '#ffd23e');
    el(g, x - 1, y - 3.6, 3.4, 1.4, '#fff8d0');
    line(g, '#7a4a0c', 1.2, x - 4.6, y - 6, x - 4.6, y + 6);
    el(g, x - 11, y, 5, 5, '#4a2a08');
    el(g, x - 12.5, y - 1.5, 1.2, 1.4, '#fff');
  }

  sparks(simDt);

  if (b.rain > 0) {
    g.fillStyle = '#1c386044';
    g.fillRect(-DX, T, R + 4, B - T);
    for (let i = 0; i < 80; i++) {
      const x = (i * 97 + t * 80) % (R + 10);
      const y = T + ((i * 61 + t * 520) % (B - T));
      line(g, '#d8f0ff80', 1, x, y, x - 3, y + 15);
    }
  }

  if (id === 'rung' || id === 'dam') {
    for (let i = 0; i < 12; i++) {
      const x = 130 + ((i * 71 + Math.sin(t * 0.5 + i) * 26) % 290);
      const y = 200 + ((i * 47) % 160) + Math.sin(t * 0.9 + i * 3) * 9;
      const q = Math.max(0, Math.sin(t * 1.6 + i * 2));
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = q * 0.5;
      el(g, x, y, 5, 5, '#a8b83a');
      g.globalAlpha = q;
      el(g, x, y, 1.5, 1.5, '#ffffb8');
      g.restore();
    }
  }

  if (id === 'rung' || id === 'dong' || id === 'gai') {
    for (let i = 0; i < 8; i++) {
      const y = T + ((i * 71 + t * (13 + (i % 3) * 3)) % (B - T));
      const x = (i * 107 + Math.sin(t * 0.8 + i) * 30 - t * 9 + 9000) % R;
      at(g, x, y, t * 1.5 + i, () => {
        el(g, 0, 0, 4, 1.9, '#1c2a10');
        el(g, 0, 0, 3.4, 1.4, id === 'gai' ? '#d8607a' : i % 2 ? '#e8c04a' : '#8ac84a');
      });
    }
  }

  if (b.chill > 0) {
    g.globalAlpha = Math.min(1, b.chill) * 0.2;
    g.fillStyle = '#9be8ff';
    g.fillRect(-DX, T, R + DX + 4, B - T);
    g.globalAlpha = 1;
  }

  if (id === 'nui' || id === 'ho') {
    for (let i = 0; i < (id === 'ho' ? 38 : 54); i++) {
      el(
        g,
        (i * 53 + Math.sin(t + i) * 10 + 900) % R,
        T + ((i * 37 + t * (id === 'ho' ? 14 : 24)) % (B - T)),
        1.2 + (i % 3) * (id === 'ho' ? 0.9 : 0.5),
        1.2 + (i % 3) * (id === 'ho' ? 0.9 : 0.5),
        id === 'ho' ? '#e4f8ffbb' : '#fff',
      );
    }
  }

  if (id === 'keo') {
    for (let i = 0; i < 12; i++) {
      const x = (i * 89 + Math.sin(t * 0.6 + i) * 20 + 900) % R;
      const y = T + ((i * 59 + t * 9) % (B - T));
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.45 + 0.25 * Math.sin(t * 2 + i);
      el(g, x, y, 4.5, 4.5, i % 2 ? '#ff9ac8' : '#ffe27a');
      g.restore();
    }
  }

  if (id === 'sao') {
    for (let i = 0; i < 20; i++) {
      const q = (t * (0.25 + (i % 4) * 0.08) + i * 0.31) % 1;
      const x = ((i * 73 + 900) % R) - q * 40;
      const y = T + q * (B - T) * 0.78;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (1 - q) * 0.75;
      if (i % 5 === 0) line(g, '#fff2b0', 1.6, x, y, x + 16, y - 9);
      el(g, x, y, 2.2, 2.2, '#fff8c8');
      g.restore();
    }
  }

  for (const n of notes) {
    n.t += simDt;
    if (n.t < 0.85) {
      g.globalAlpha = Math.max(0.001, Math.min(1, (0.85 - n.t) * 4));
      text(
        g,
        n.s,
        Math.min(R - 20, Math.max(34, n.x)),
        Math.max(T + 60, n.y - n.t * 34),
        n.size * Math.min(1, 0.6 + n.t * 5),
        n.c,
        { edge: '#2a160c' },
      );
    }
  }
  g.globalAlpha = 1;
  for (let i = notes.length; i--; ) {
    if (notes[i].t > 0.85) notes.splice(i, 1);
  }

  const X = (R - DX) / 2;
  const boss = b.boss && !b.boss.dead && b.clock < 3.4 ? b.boss.boss : null;
  if (b.fallen > 0) {
    banner(X, T, 'CỔNG ĐỔ RỒI', `Lùi về đợt ${lost}, dựng lại cổng`, Math.min(1, (2.4 - b.fallen) * 5), '#8c2418');
  } else if (boss) {
    banner(X, T, boss.name.toUpperCase(), `“${boss.say}”`, Math.min(1, b.clock * 4, (3.4 - b.clock) * 4), '#4a2a5e');
  } else if (cleared && (cleared.t += simDt) < (cleared.boss ? 1.8 : 0)) {
    banner(
      X,
      T,
      'THẮNG TRÙM',
      b.pause > 0 && place(cleared.n) !== place(s.wave) ? `Sang ${place(s.wave).name}` : 'Một phép màu đang chờ',
      Math.min(1, cleared.t * 5, (1.8 - cleared.t) * 5),
      '#0d4a3e',
    );
  }
}

function banner(x, T, a, c, k, col) {
  const scale = Math.max(0.001, k);
  const w = Math.min(W / Z - 30, 330) / 2;
  g.save();
  g.translate(x, T + 158);
  g.scale(1, scale);
  const plate = (d, f) =>
    poly(g, f, -w - d, -30 - d, w + d, -30 - d, w - 9 + d, 0, w + d, 30 + d, -w - d, 30 + d, -w + 9 - d, 0);
  g.globalAlpha = 0.4;
  g.translate(0, 4);
  plate(3, '#000');
  g.translate(0, -4);
  g.globalAlpha = 1;
  plate(4, '#4a2e0c');
  plate(2.6, '#f0c860');
  plate(0.6, '#7a5010');
  plate(-0.6, col);
  text(g, a, 0, -9, 25, '#fff3d0', { max: w * 1.7 });
  text(g, c, 0, 14, 12.5, '#ffe08a', { weight: 700, max: w * 1.72 });
  g.restore();
}

// A portrait for buttons and cards; a big one stands in front of a landscape.
export function portrait(canvas, id, big = false) {
  const d = Math.min(3, devicePixelRatio || 1);
  const w = canvas.clientWidth || 56;
  const h = canvas.clientHeight || w;
  const im = PIC[id];
  if (!im) return;
  canvas.width = w * d;
  canvas.height = h * d;
  const k = canvas.getContext('2d');
  k.scale(d, d);
  k.imageSmoothingQuality = 'high';

  if (big && id === 'la') {
    const p = PIC['la-lon'];
    const q = Math.max(w / p.width, h / p.height);
    k.drawImage(p, (w - p.width * q) / 2, 0, p.width * q, p.height * q);
    return;
  }
  if (big) {
    const p = PIC['nen-dong'];
    const q = Math.max(w / 440, h / 330);
    k.drawImage(p, 400, 200, 440, 330, 0, 0, 440 * q, 330 * q);
    k.fillStyle = '#fff4c033';
    k.fillRect(0, 0, w, h);
    const z = Math.min((h * 0.94) / im.height, (w * 0.82) / im.width);
    k.drawImage(im, (w - im.width * z) / 2, h - im.height * z + -h * 0.03, im.width * z, im.height * z);
    return;
  }

  const f = k.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, '#c8dca0');
  f.addColorStop(1, '#5a8a5c');
  k.fillStyle = f;
  k.fillRect(0, 0, w, h);
  const [cx, cy, cw] = {
    noi: [0.54, 0.42, 0.8],
    la: [0.56, 0.4, 0.86],
    bot: [0.55, 0.42, 0.9],
    coc: [0.52, 0.4, 0.72],
    sen: [0.53, 0.37, 0.78],
    hac: [0.5, 0.31, 0.76],
    kiem: [0.59, 0.38, 0.76],
    no: [0.55, 0.39, 0.76],
    thuy: [0.58, 0.37, 0.72],
    sao: [0.55, 0.38, 0.86],
    meo: [0.57, 0.37, 0.76],
    ren: [0.5, 0.39, 0.74],
    thuoc: [0.6, 0.4, 0.84],
    trong: [0.67, 0.4, 0.72],
    khi: [0.64, 0.38, 0.7],
    rong: [0.6, 0.38, 0.72],
  }[id] || [0.5, 0.4, 0.8];
  const z = w / (cw * im.width);
  k.drawImage(im, w / 2 - cx * im.width * z, h / 2 - cy * im.height * z, im.width * z, im.height * z);
}
