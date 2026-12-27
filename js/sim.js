// The rules. S is what is saved, B is the fight going on. No screen access: node runs the same code to test balance.
import {
  MAX_LEVEL,
  SLOTS,
  GATE_X,
  SPAWN_X,
  SEEN_X,
  HEROES,
  FOES,
  BOONS,
  TALENTS,
  TASKS,
  RELICS,
  SYNERGIES,
  TARGET_MODES,
  TELL_AT,
  foeHp,
  foeGold,
  foeHit,
  place,
  isBoss,
  bossOf,
  RENAMED,
  OLD_DMG,
} from './data.js';

export const hero = (id) => HEROES.find((h) => h.id === id);

const VALID_TARGETS = new Set(TARGET_MODES.map((m) => m.id));
export const MAX_CHESTS = 24;
export const MAX_CHEST_BUFF = 600;

// ---------- the save ----------

export const fresh = () => ({
  v: 3,
  gold: 0,
  pages: 0,
  pagesAll: 0,
  wave: 1,
  best: 1,
  top: 1,
  levels: { noi: 1 },
  team: ['noi', null, null, null, null],
  gate: 1,
  boons: {},
  talents: {},
  offer: 0,
  told: 0,
  task: 0,
  taps: 0,
  casts: 0,
  bugs: 0,
  kills: 0,
  rate: 0,
  auto: true,
  autoUp: false,
  chests: 0,
  chestsOpened: 0,
  chestBuff: 0,
  speed: 1,
  autoSpeedReturn: false,
  targets: {},
  mute: false,
  sfxVol: 0.8,
  bgmVol: 0.35,
  relics: {},
  rev: 0,
  last: Date.now(),
});

/** The highest level at which a hero hits no harder than `p`; at least 1. */
function sameStrength(h, p) {
  let lo = 1;
  let hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (power(h, mid) <= p) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Upgrade older save objects to v3 before sanitization.
 * @param {any} raw
 */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const out = { ...raw };
  if (!out.v || out.v < 2) {
    out.v = 2;
    out.autoUp ??= false;
    out.chests ??= 0;
    out.chestsOpened ??= 0;
    out.chestBuff ??= 0;
    out.autoSpeedReturn ??= false;
    out.targets ??= {};
    out.sfxVol ??= out.mute ? 0 : 0.8;
    out.bgmVol ??= 0.35;
    out.relics ??= {};
    out.rev ??= 0;
  }
  if (out.v < 3) {
    // Sixteen heroes: some took a new name and most hit harder, so levels go down to keep the strength they had.
    out.v = 3;
    const now = (id) => RENAMED[id] || id;
    const renamed = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [now(k), v]));
    const levels = {};
    for (const [id, v] of Object.entries(out.levels || {})) {
      const h = hero(now(id));
      const lv = Math.min(MAX_LEVEL, Math.floor(Number(v)));
      if (!h || !(lv > 0)) continue;
      levels[h.id] = OLD_DMG[id] ? sameStrength(h, power({ dmg: OLD_DMG[id] }, lv)) : lv;
    }
    out.levels = levels;
    out.targets = renamed(out.targets);
    if (Array.isArray(out.team)) out.team = out.team.map(now);
    if (out.task >= 23) out.task += 2; // two more tasks in the story
  }
  return out;
}

/**
 * Sanitize a save from storage or import so only valid fields survive.
 * @param {any} raw
 */
export function revive(raw) {
  const s = fresh();
  const src = migrate(raw);
  if (!src || typeof src !== 'object') return s;

  const num = (k, lo = 0, hi = 1e300) => {
    const v = Number(src[k]);
    if (Number.isFinite(v)) s[k] = Math.min(hi, Math.max(lo, v));
  };
  const whole = (k, lo, hi = 1e9) => {
    num(k, lo, hi);
    s[k] = Math.floor(s[k]);
  };

  for (const k of ['gold', 'rate', 'last']) num(k);
  for (const k of ['pages', 'pagesAll', 'offer', 'told', 'taps', 'casts', 'bugs', 'kills', 'chestsOpened', 'rev']) {
    whole(k, 0);
  }
  for (const k of ['wave', 'best', 'top', 'gate']) whole(k, 1, MAX_LEVEL);
  whole('task', 0);
  whole('chests', 0, MAX_CHESTS);
  num('chestBuff', 0, MAX_CHEST_BUFF);
  num('sfxVol', 0, 1);
  num('bgmVol', 0, 1);

  s.best = Math.max(s.best, s.wave);
  s.top = Math.max(s.top, s.best);
  s.last = Math.min(s.last, Date.now());

  for (const h of HEROES) {
    const v = Math.floor(Number(src.levels?.[h.id]));
    if (v > 0) s.levels[h.id] = Math.min(v, MAX_LEVEL);
    const mode = src.targets?.[h.id];
    if (typeof mode === 'string' && VALID_TARGETS.has(mode) && mode !== 'front') {
      s.targets[h.id] = mode;
    }
  }
  for (const b of BOONS) {
    const v = Math.floor(Number(src.boons?.[b.id]));
    if (v > 0) s.boons[b.id] = Math.min(v, b.max);
  }
  for (const t of TALENTS) {
    const v = Math.floor(Number(src.talents?.[t.id]));
    if (v > 0) s.talents[t.id] = Math.min(v, t.max);
  }
  if (src.relics && typeof src.relics === 'object' && !Array.isArray(src.relics)) {
    const validRelics = new Set(RELICS.map((r) => r.id));
    for (const [k, v] of Object.entries(src.relics)) {
      if (v && validRelics.has(k)) s.relics[k] = true;
    }
  }

  if (Array.isArray(src.team)) {
    const seen = new Set();
    s.team = SLOTS.map((_, i) => {
      const id = src.team[i];
      if (!s.levels[id] || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
  }
  if (!s.team.some(Boolean)) s.team[0] = 'noi';
  if (offers(s).length === 0) s.offer = 0;

  s.auto = src.auto !== false;
  s.autoUp = !!src.autoUp;
  s.mute = !!src.mute;
  if (src.speed === 5 && s.told >= 1) s.speed = 5;
  else if (src.speed === 2 || (src.speed === 5 && s.told < 1)) s.speed = 2;
  else s.speed = 1;
  s.autoSpeedReturn = s.told >= 1 && s.speed === 5 && !!src.autoSpeedReturn;
  checkRelics(s);
  return s;
}

// ---------- relics ----------

/**
 * Unlock any newly earned permanent relics and emit a `relic` event if `b` is provided.
 * @param {any} s
 * @param {any} [b]
 */
export function checkRelics(s, b) {
  s.relics ||= {};
  const unlocked = [];
  for (const r of RELICS) {
    if (!s.relics[r.id] && r.at(s)) {
      s.relics[r.id] = true;
      unlocked.push(r);
      if (b?.ev) b.ev.push({ k: 'relic', id: r.id, name: r.name });
    }
  }
  return unlocked;
}

// ---------- synergies ----------

/**
 * Compute active team synergies for the current roster.
 * @param {any} s
 */
export function synergies(s) {
  const active = s.team.filter(Boolean).map(hero).filter(Boolean);
  const phys = active.filter((h) => !h.magic).length;
  const mag = active.filter((h) => h.magic).length;
  const ctrl = active.filter((h) => h.hit === 'poison' || h.hit === 'root' || h.hit === 'slow').length;
  const ids = new Set();
  if (phys >= 2) ids.add('thep');
  if (mag >= 2) ids.add('phap');
  if (active.length === 5 && phys >= 2 && mag >= 2) ids.add('canbang');
  if (ctrl >= 2) ids.add('khongche');
  return SYNERGIES.filter((x) => ids.has(x.id));
}

const hasSyn = (s, id) => synergies(s).some((x) => x.id === id);

// ---------- sums ----------

const boon = (s, id) => s.boons[id] || 0;
const talent = (s, id) => s.talents[id] || 0;

// Each star doubles the blow.
export const stars = (lv) => (lv >= 10 ? 1 : 0) + Math.floor(lv / 25);
export const nextStar = (lv) => (lv < 10 ? 10 : (Math.floor(lv / 25) + 1) * 25);
export const power = (h, lv) => h.dmg * lv * 2 ** stars(lv);

export function damage(s, h, lv = s.levels[h.id]) {
  const synMul = h.magic ? (hasSyn(s, 'phap') ? 1.12 : 1) : hasSyn(s, 'thep') ? 1.12 : 1;
  const chestMul = s.chestBuff > 0 ? 1.5 : 1;
  const relicMul = s.relics?.vong50 ? 1.15 : 1;
  return power(h, lv) * (1 + 0.35 * boon(s, 'sac')) * 1.3 ** talent(s, 'suc') * synMul * chestMul * relicMul;
}

export function pace(s, h) {
  const synMul = hasSyn(s, 'canbang') ? 1.1 : 1;
  const chestMul = s.chestBuff > 0 ? 1.5 : 1;
  return h.every / ((1 + 0.18 * boon(s, 'gio')) * synMul * chestMul);
}

export function rest(s, h) {
  const synMul = hasSyn(s, 'phap') ? 0.9 : 1;
  return h.cd * (1 - 0.14 * boon(s, 'phep')) * (1 - 0.05 * talent(s, 'chieu')) * synMul;
}

export function goldMul(s) {
  const synMul = hasSyn(s, 'canbang') ? 1.15 : 1;
  return (1 + 0.4 * boon(s, 'tui')) * 1.25 ** talent(s, 'vang') * synMul;
}

export const gateMax = (s, lv = s.gate) =>
  60 * lv * 1.09 ** (lv - 1) * (1 + 0.6 * boon(s, 'gach')) * (1 + 0.3 * talent(s, 'tuong'));

const MANY = { one: 1, splash: 1.8, poison: 1.6, chain: 2, root: 1.1, slow: 1.1, flame: 1.7, mend: 1, crit: 1.5 };
export const dps = (s) =>
  s.team.reduce((a, id) => {
    if (!id) return a;
    const h = hero(id);
    return a + (damage(s, h) / pace(s, h)) * MANY[h.hit];
  }, 0);

const GROW = 1.105;
const sum = (first, r, n) => (first * (r ** n - 1)) / (r - 1);

export const heroCost = (h, lv, n = 1) =>
  sum((lv ? h.price * 0.55 : h.price) * GROW ** Math.max(0, lv - 1), GROW, n);
export const gateCost = (lv, n = 1) => sum(14 * 1.16 ** (lv - 1), 1.16, n);

/**
 * Find the maximum purchasable count within [1, maxN] using binary search.
 * @param {(n: number) => number} cost
 * @param {number} gold
 * @param {number} [maxN]
 */
export function most(cost, gold, maxN = MAX_LEVEL) {
  const cap = Math.max(1, Math.min(MAX_LEVEL, Math.floor(maxN)));
  const canAfford = (n) => {
    const c = cost(n);
    return Number.isFinite(c) && c <= gold;
  };
  let lo = 1;
  let hi = cap;
  let best = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (canAfford(mid)) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

export const pagesNow = (s) =>
  s.best < TELL_AT ? 0 : Math.floor(((s.best - 20) / 4.5) ** 1.55 * (s.relics?.vong80 ? 1.2 : 1));
export const awayHours = (s) => 8 + talent(s, 'ngu');

export function offlineRate(s) {
  const hp = foeHp(s.wave);
  const floor = Number.isFinite(hp) ? Math.min(dps(s) / Math.max(1, hp), 1.5) * foeGold(s.wave) * goldMul(s) : 0;
  return Math.max(s.rate || 0, Number.isFinite(floor) ? floor : 0);
}

function waveTotalHp(w) {
  if (isBoss(w)) return foeHp(w) * (15 + 5);
  const c = 7 + Math.min(9, Math.floor(w / 5));
  return foeHp(w) * c;
}

function waveTotalGold(s, w) {
  const mul = goldMul(s);
  if (isBoss(w)) return foeGold(w) * (16 + 5 + 3) * mul;
  const c = 7 + Math.min(9, Math.floor(w / 5));
  return foeGold(w) * (c + 3) * mul;
}

export function away(s, now = Date.now()) {
  const sec = Math.min(awayHours(s) * 3600, (now - s.last) / 1000);
  if (sec < 60) return null;

  const baseRate = offlineRate(s);
  const maxPushWave = Math.max(s.wave, s.top - 1);
  let curWave = s.wave;
  let remSec = sec;
  let pushGold = 0;
  let pushed = 0;
  let offersGained = 0;
  const effDps = Math.max(1, dps(s) * 0.75);

  while (curWave < maxPushWave && remSec > 0) {
    const need = waveTotalHp(curWave) / effDps;
    if (!Number.isFinite(need) || need > 180 || remSec < need) break;
    remSec -= need;
    pushGold += waveTotalGold(s, curWave);
    const clearedBoss = isBoss(curWave);
    const wasNewBest = curWave + 1 > s.best;
    if (clearedBoss && wasNewBest) {
      if (offers(s).length > 0) offersGained++;
      else pushGold += foeGold(curWave) * goldMul(s) * 25;
    }
    curWave++;
    pushed++;
  }

  const passiveGold = Math.floor(baseRate * remSec * (0.5 + 0.1 * talent(s, 'ngu')));
  const chests = Math.min(awayHours(s), Math.floor(sec / 3600));
  const relicMul = s.relics?.ruong10 ? 1.15 : 1;
  return {
    sec,
    gold: Math.floor((Math.floor(pushGold) + passiveGold) * relicMul),
    pushed,
    fromWave: s.wave,
    toWave: curWave,
    offersGained,
    chests,
  };
}

export function applyAway(s, reward) {
  if (!reward) return;
  s.gold += reward.gold || 0;
  if (reward.pushed > 0 && reward.toWave > s.wave) {
    s.wave = Math.min(Math.max(s.wave, s.top - 1), reward.toWave);
    s.best = Math.max(s.best, s.wave);
  }
  if (reward.offersGained > 0 && offers(s).length > 0) {
    s.offer += reward.offersGained;
  }
  if (reward.chests > 0) {
    s.chests = Math.min(MAX_CHESTS, (s.chests || 0) + reward.chests);
  }
}

export function openChests(s, count = 1) {
  const n = Math.min(s.chests || 0, Math.max(0, Math.floor(count)));
  if (n <= 0) return { opened: 0, gold: 0, buffAdded: 0 };
  const relicMul = s.relics?.ruong10 ? 1.15 : 1;
  const gold = Math.ceil(35 * foeGold(s.best) * goldMul(s) * relicMul * n);
  const prevBuff = s.chestBuff || 0;
  s.chests -= n;
  s.chestsOpened = (s.chestsOpened || 0) + n;
  s.gold += gold;
  s.chestBuff = Math.min(MAX_CHEST_BUFF, prevBuff + 60 * n);
  const newRelics = checkRelics(s);
  return { opened: n, gold, buffAdded: s.chestBuff - prevBuff, newRelics };
}

/**
 * Tick real-time timers (independent of game speed x2/x5).
 * @param {any} s
 * @param {number} realDt
 */
export function tickReal(s, realDt) {
  if (s.chestBuff > 0) {
    s.chestBuff = Math.max(0, s.chestBuff - realDt);
  }
}

// ---------- choices ----------

export function nextSpeed(s) {
  s.autoSpeedReturn = false;
  if (s.told >= 1) {
    s.speed = s.speed === 1 ? 2 : s.speed === 2 ? 5 : 1;
  } else {
    s.speed = s.speed === 1 ? 2 : 1;
  }
  return s.speed;
}

export function buyHero(s, id, n = 1) {
  const h = hero(id);
  if (!h) return false;
  const lv = s.levels[id] || 0;
  if (!lv) {
    if (s.top < h.wave || s.gold < h.price) return false;
    s.gold -= h.price;
    s.levels[id] = 1;
    const free = s.team.indexOf(null);
    if (free >= 0) s.team[free] = id;
    return true;
  }
  if (!Number.isFinite(n) || n < 1 || lv + n > MAX_LEVEL) return false;
  const c = heroCost(h, lv, n);
  if (!Number.isFinite(c) || s.gold < c) return false;
  s.gold -= c;
  s.levels[id] += n;
  return true;
}

export function buyGate(s, n = 1) {
  if (!Number.isFinite(n) || n < 1 || s.gate + n > MAX_LEVEL) return false;
  const c = gateCost(s.gate, n);
  if (!Number.isFinite(c) || s.gold < c) return false;
  s.gold -= c;
  s.gate += n;
  return true;
}

export function buyTalent(s, id) {
  const t = TALENTS.find((x) => x.id === id);
  if (!t) return false;
  const lv = talent(s, id);
  const c = t.cost * (lv + 1);
  if (lv >= t.max || s.pages < c) return false;
  s.pages -= c;
  s.talents[id] = lv + 1;
  return true;
}

export function place2(s, id, slot) {
  const was = s.team.indexOf(id);
  const there = s.team[slot];
  if (was === slot) return;
  s.team[slot] = id;
  if (was >= 0) s.team[was] = there;
}

export function bench(s, slot) {
  if (s.team.filter(Boolean).length > 1) s.team[slot] = null;
}

// The same three until one is taken.
export function offers(s) {
  let q = s.told * 977 + Object.values(s.boons).reduce((a, b) => a + b, 0) * 131 + 7;
  const left = BOONS.filter((b) => boon(s, b.id) < b.max);
  const out = [];
  while (out.length < 3 && left.length) {
    q = (q * 1103515245 + 12345) & 0x7fffffff;
    out.push(left.splice((q >> 8) % left.length, 1)[0]);
  }
  return out;
}

export function takeBoon(s, id) {
  if (s.offer < 1 || !offers(s).some((b) => b.id === id)) return false;
  s.offer--;
  s.boons[id] = boon(s, id) + 1;
  return true;
}

export function tell(s) {
  const p = pagesNow(s);
  if (!p) return 0;
  const start = 1 + 5 * talent(s, 'dau');
  const startGoldMul = s.relics?.ke5 ? 1.05 : 1;
  Object.assign(s, {
    pages: s.pages + p,
    pagesAll: s.pagesAll + p,
    told: s.told + 1,
    gold: Math.floor(foeGold(start) * (start > 1 ? 160 : 0) * startGoldMul),
    wave: start,
    best: start,
    gate: 1 + Math.floor(start / 3),
    boons: {},
    offer: Math.floor((start - 1) / 10),
    rate: 0,
    speed: 5,
    autoSpeedReturn: true,
  });
  for (const k in s.levels) s.levels[k] = 1;
  checkRelics(s);
  return p;
}

export function taskState(s) {
  const t = TASKS[s.task];
  if (t) {
    const [have, need] = t.at(s);
    return {
      text: t.text,
      have: Math.min(have, need),
      need,
      gold: Math.ceil(foeGold(s.best) * goldMul(s) * 45),
      done: have >= need,
    };
  }
  const extra = s.task - TASKS.length;
  const round = Math.floor(extra / 4) + 1;
  const kind = extra % 4;
  let text;
  let have;
  let need;
  if (kind === 0) {
    text = `Hạ quái (vòng ${round})`;
    have = s.kills;
    need = 1200 + round * 400;
  } else if (kind === 1) {
    text = `Chinh phục đợt mới (vòng ${round})`;
    have = s.best;
    need = 40 + round * 10;
  } else if (kind === 2) {
    text = `Dùng phép thuật (vòng ${round})`;
    have = s.casts;
    need = 200 + round * 80;
  } else {
    text = `Bắt bọ & mở rương (vòng ${round})`;
    have = s.bugs + (s.chestsOpened || 0);
    need = 10 + round * 5;
  }
  return {
    text,
    have: Math.min(have, need),
    need,
    gold: Math.ceil(foeGold(s.best) * goldMul(s) * 55),
    done: have >= need,
  };
}

export function claimTask(s) {
  const t = taskState(s);
  if (!t?.done) return 0;
  s.gold += t.gold;
  s.task++;
  return t.gold;
}

// ---------- the fight ----------

export function begin(s) {
  const b = {
    t: 0,
    foes: [],
    shots: [],
    ev: [],
    queue: [],
    cool: SLOTS.map((_, i) => 0.3 + i * 0.13),
    swing: SLOTS.map(() => 9),
    ready: Object.fromEntries(HEROES.map((h) => [h.id, h.cd * 0.35])),
    shield: 0,
    rain: 0,
    stop: 0,
    fence: 0,
    smoke: 0,
    chill: 0,
    foeHaste: 0,
    chillUsed: false,
    hasteUsed: false,
    loaf: null,
    dive: null,
    tide: null,
    dash: null,
    bolt: 8,
    fallen: 0,
    pause: 1,
    id: 1,
    bug: null,
    bugIn: 40 * (s.relics?.bo20 ? 0.8 : 1),
    rush: 0,
    earned: 0,
    clock: 0,
    autoUpT: 0,
    gate: gateMax(s),
  };
  muster(s, b);
  return b;
}

function muster(s, b) {
  const n = s.wave;
  const p = place(n);
  const q = (b.queue = []);
  let at = 0.6;
  b.boss = null;
  b.total = 0;

  if (isBoss(n)) {
    q.push({ at, boss: bossOf(n) });
    for (let i = 0; i < 5; i++) {
      q.push({ at: at + 3 + i * 2.6, type: p.foes[i % 3] });
    }
  } else {
    const c = 7 + Math.min(9, Math.floor(n / 5));
    for (let i = 0; i < c; i++) {
      const type = p.foes[(i * 7 + n) % (n % 10 < 3 ? 2 : 3)];
      q.push({ at, type });
      if (type === 'nhen') q.push({ at: at + 0.35, type });
      at += Math.max(0.55, 1.35 - n * 0.008) * (i % 4 === 3 ? 1.9 : 0.8);
    }
  }

  q.sort((x, y) => x.at - y.at);
  b.total = q.length;
  b.gone = 0;
  b.clock = 0;
  b.gate = gateMax(s);
  b.ev.push({ k: 'wave', n, boss: isBoss(n) ? bossOf(n) : null });
}

function spawn(s, b, type, x = SPAWN_X, spec) {
  const n = s.wave;
  const d = spec
    ? { hp: 15, speed: 0.27, gold: 16, size: 2.5, hard: spec.hard, ghost: spec.ghost }
    : FOES[type];
  const hp = foeHp(n) * d.hp;
  const f = {
    id: b.id++,
    type: spec ? spec.id : type,
    x,
    z: (b.id * 0.618) % 1,
    y: d.fly || 0,
    hp,
    max: hp,
    speed: d.speed,
    size: d.size,
    gold: foeGold(n) * d.gold,
    hit: foeHit(n) * (spec ? 5 : d.hp ** 0.5),
    hard: d.hard,
    ghost: d.ghost,
    split: d.split,
    boss: spec || null,
    slow: 0,
    root: 0,
    psn: 0,
    psnT: 0,
    hurt: 9,
    bite: 0.6,
    t: (b.id * 1.7) % 6,
    trick: 5,
  };
  if (spec) {
    f.z = 0.5;
    f.x = 13.6;
    b.boss = f;
  }
  b.foes.push(f);
  return f;
}

export function hurt(s, b, f, d, how = {}) {
  if (f.dead) return;
  b.rnd ||= roll;
  const resist = !!((f.hard && !how.magic) || (f.ghost && how.magic));
  if (resist) d *= 0.55;
  if (f.boss) d *= 1 + 0.7 * boon(s, 'trum');
  if (f.shell > 0) d *= 0.2;
  if (b.smoke > 0) d *= 1.5;

  let crit = false;
  if (!how.dot && b.rnd() < 0.05 + 0.08 * boon(s, 'cu') + (how.crit ? 0.25 : 0)) {
    d *= s.relics?.sat5k ? 3.3 : 3;
    crit = true;
  }

  f.hp -= d;
  f.hurt = 0;
  if (!how.dot || how.show) {
    b.ev.push({
      k: 'hit',
      x: f.x,
      y: f.y,
      z: f.z,
      size: f.size,
      type: f.type,
      d,
      crit,
      resist,
      how: how.kind,
    });
  }
  if (f.hp > 0) return;

  f.dead = true;
  b.gone += f.extra ? 0 : 1;
  s.kills++;
  const g = f.gold * goldMul(s);
  s.gold += g;
  b.earned += g;
  b.ev.push({ k: 'die', f, g });

  if (f.split) {
    for (const e of [-0.5, 0.5]) {
      const c = spawn(s, b, f.split, f.x + e);
      if (b.fence > 0 && f.x >= b.fenceX) {
        c.x = Math.max(c.x, b.fenceX + 0.35);
      }
      c.extra = true;
      c.z = Math.min(1, Math.max(0, f.z + e * 0.5));
    }
  }
}

const alive = (b) => b.foes.filter((f) => !f.dead);
const seen = (b) => alive(b).filter((f) => f.x < SEEN_X);

function nearestAlive(b, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const f of alive(b)) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d <= bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

// An apple from the player.
export function tapFoe(s, b, x, y) {
  if (b.fallen > 0 || b.t < (b.nextApple || 0)) return false;
  let best = null;
  const far = 1.7;
  for (const f of alive(b)) {
    const d = Math.hypot(f.x - x, f.y + f.size * 0.9 - y);
    if (d < far + f.size * 0.4 && (!best || d < best.d)) {
      best = { f, d };
    }
  }
  if (!best) return false;
  b.nextApple = b.t + 0.12;
  s.taps++;
  b.shots.push({
    kind: 'apple',
    x: GATE_X - 1,
    y: 4.4,
    lx: best.f.x,
    ly: best.f.y,
    from: [GATE_X - 1, 4.4],
    f: best.f,
    t: 0,
    dur: 0.28,
    d: 2 + s.levels.noi * 0.5 + dps(s) * 0.22,
    hit: 'one',
  });
  return true;
}

export function tapBug(s, b) {
  if (!b.bug) return null;
  b.bug = null;
  s.bugs++;
  checkRelics(s, b);
  const g = foeGold(s.best) * goldMul(s) * 28;
  if (s.bugs % 3 === 0) {
    b.rush = 20;
    return { rush: 20 };
  }
  s.gold += g;
  return { gold: g };
}

export function cast(s, b, id) {
  const slot = s.team.indexOf(id);
  const h = hero(id);
  if (slot < 0 || b.ready[id] > 0 || b.fallen > 0 || !seen(b).length) return false;
  const d = damage(s, h);
  b.ready[id] = rest(s, h);
  s.casts++;
  b.swing[slot] = 0;
  b.ev.push({ k: 'cast', id, slot });

  if (id === 'noi') {
    b.shield = 6;
    b.gate = Math.min(gateMax(s), b.gate + gateMax(s) * 0.25);
  }
  if (id === 'la') {
    for (let i = 0; i < 24; i++) {
      b.shots.push({ kind: 'rain', x: 6.8 + b.rnd() * 6.2, y: 12, t: -i * 0.07, dur: 0.4, d: d * 1.6 });
    }
  }
  if (id === 'bot') b.loaf = { x: GATE_X, d: d * 6, hit: new Set() };
  if (id === 'coc') {
    b.rain = 7;
    b.rainD = d * 1.1;
  }
  if (id === 'no') {
    b.fence = 6;
    b.fenceX = Math.max(GATE_X + 1.6, Math.min(11, Math.min(...seen(b).map((f) => f.x)) - 0.5));
    b.fenceD = d * 1.2;
  }
  if (id === 'sao') {
    b.stop = 5;
    for (const f of seen(b)) hurt(s, b, f, d * 3, { magic: 1 });
  }
  if (id === 'rong') b.dive = { x: 2, d: d * 9, hit: new Set() };
  const l = seen(b).sort((x, y) => y.hp - x.hp);
  if (id === 'hac') {
    for (let i = 0; i < 7; i++) {
      const target = l[i % l.length];
      b.shots.push({ kind: 'strike', f: target, lx: target.x, ly: target.y, t: -i * 0.16, dur: 0.05, d: d * 4.5, x: 0, y: 0 });
    }
  }
  const aim = (f) => ({ f, lx: f.x, ly: f.y, x: 0, y: 0 });
  if (id === 'kiem') {
    for (let i = 0; i < 10; i++) b.shots.push({ kind: 'slash', ...aim(l[0]), t: -i * 0.09, dur: 0.05, d: d * 3 });
  }
  if (id === 'ren') b.shots.push({ kind: 'smash', ...aim(l[0]), t: 0, dur: 0.45, d: d * 22 });
  if (id === 'sen') b.gate = Math.min(gateMax(s), b.gate + gateMax(s) * 0.45);
  if (id === 'thuy') b.tide = { x: GATE_X, d: d * 5, hit: new Set() };
  if (id === 'khi') b.dash = { x: 4, d: d * 7, hit: new Set() };
  if (id === 'trong') b.rush = Math.max(b.rush, 8);
  if (id === 'thuoc') {
    b.smoke = 8;
    for (const f of l) {
      f.psn = Math.max(f.psn, d * 0.5);
      f.psnT = Math.max(f.psnT, 4);
    }
  }
  if (id === 'meo') {
    b.ev.push({ k: 'gong' });
    for (const f of l) {
      f.slow = Math.max(f.slow, 4);
      hurt(s, b, f, d * 5, { magic: 1 });
    }
  }
  return true;
}

function land(s, b, q) {
  const how = { magic: q.magic, kind: q.kind, crit: q.hit === 'crit' };
  const ctrlMul = hasSyn(s, 'khongche') ? 1.25 : 1;

  if (q.kind === 'rain') {
    const l = alive(b).filter((f) => Math.abs(f.x - q.x) < 1);
    for (const f of l.slice(0, 2)) hurt(s, b, f, q.d);
    b.ev.push({ k: 'thud', x: q.x });
    return;
  }

  let f = q.f;
  const lx = q.lx ?? f?.x ?? q.x;
  const ly = q.ly ?? f?.y ?? q.y;

  if (q.kind === 'strike') {
    if (!f || f.dead) f = seen(b).sort((x, y) => y.hp - x.hp)[0];
    if (!f || f.dead) return;
    b.ev.push({ k: 'bolt', pts: [[f.x + 0.5, 12], [f.x, f.y + f.size]] });
    hurt(s, b, f, q.d, { magic: 1 });
    return;
  }

  if (q.kind === 'slash' || q.kind === 'smash') {
    if (!f || f.dead) f = seen(b).sort((x, y) => y.hp - x.hp)[0];
    if (!f || f.dead) return;
    b.ev.push({ k: q.kind, f });
    if (q.kind === 'slash') {
      hurt(s, b, f, q.d);
      return;
    }
    for (const o of alive(b)) {
      if (o === f || Math.abs(o.x - f.x) < 2.2) hurt(s, b, o, o === f ? q.d : q.d * 0.3, { magic: 1 });
    }
    return;
  }

  if (!f || f.dead) {
    if (q.hit === 'splash') {
      b.ev.push({ k: 'pop', x: lx, y: ly });
      for (const o of alive(b)) {
        if (Math.hypot(o.x - lx, o.y - ly) < 1.6) hurt(s, b, o, q.d * 0.65, how);
      }
      return;
    }
    const radius = q.hit === 'poison' ? 1.8 : q.hit === 'chain' ? 3.4 : 1.4;
    f = nearestAlive(b, lx, ly, radius);
    if (!f) return;
  }

  hurt(s, b, f, q.d, how);

  if (q.hit === 'mend' && b.fallen <= 0) b.gate = Math.min(gateMax(s), b.gate + gateMax(s) * 0.004);
  if (q.hit === 'splash') {
    b.ev.push({ k: 'pop', x: f.x, y: f.y });
    for (const o of alive(b)) {
      if (o !== f && Math.hypot(o.x - f.x, o.y - f.y) < 1.6) hurt(s, b, o, q.d * 0.65, how);
    }
  }
  if (q.hit === 'poison') {
    const dur = 3 * ctrlMul;
    f.psn = Math.max(f.psn, q.d * 0.5);
    f.psnT = Math.max(f.psnT, dur);
    for (const o of alive(b)) {
      if (o !== f && Math.abs(o.x - f.x) < 1.2 && Math.abs(o.y - f.y) < 1.5) {
        o.psn = Math.max(o.psn, q.d * 0.35);
        o.psnT = Math.max(o.psnT, dur);
      }
    }
  }
  if (q.hit === 'root' && !f.fly) f.root = (f.boss ? 0.25 : 0.9) * ctrlMul;
  if (q.hit === 'slow') f.slow = Math.max(f.slow, 2.2 * ctrlMul);
  if (q.hit === 'chain') {
    let from = f;
    let d = q.d;
    const pts = [[q.x, q.y], [f.x, f.y + f.size]];
    const done = new Set([f]);
    for (let i = 0; i < 3; i++) {
      const o = alive(b)
        .filter((e) => !done.has(e) && Math.hypot(e.x - from.x, e.y - from.y) < 3.4)
        .sort((x, y) => Math.abs(x.x - from.x) - Math.abs(y.x - from.x))[0];
      if (!o) break;
      d *= 0.72;
      hurt(s, b, o, d, how);
      done.add(o);
      pts.push([o.x, o.y + o.size]);
      from = o;
    }
    b.ev.push({ k: 'bolt', pts });
  }
}

function pickTarget(s, b, h, l) {
  const mode = s.targets?.[h.id] || 'front';
  if (mode === 'boss') {
    const boss = l.find((o) => o.boss);
    if (boss) return boss;
  }
  if (mode === 'air') {
    const flying = l.filter((o) => o.y > 0);
    if (flying.length) return flying[0];
  }
  if (mode === 'strong') {
    return [...l].sort((x, y) => y.hp - x.hp)[0];
  }

  let f = l[0];
  if (h.hit === 'chain') f = l[Math.floor(b.rnd() * Math.min(3, l.length))];
  if (h.hit === 'poison') f = l.find((o) => !(o.psnT > 0.5)) || f;
  if (h.hit === 'root') f = l.find((o) => !(o.root > 0) && !o.y) || f;
  if (h.hit === 'slow') f = l.find((o) => !(o.slow > 0.5)) || f;
  if (h.magic) f = l.slice(0, 4).find((o) => o.hard) || f;
  else f = l.slice(0, 3).find((o) => o.ghost) || f;
  return f;
}

function strike(s, b, slot, h, extra) {
  const at = SLOTS[slot];
  const l = alive(b).filter((f) => f.x - at.x < h.range && f.x < SEEN_X);
  if (!l.length) return false;
  const d = damage(s, h);
  l.sort((x, y) => x.x - y.x);

  const f = pickTarget(s, b, h, l);

  if (h.hit === 'flame') {
    b.ev.push({ k: 'flame', slot, x: f.x, y: f.y + f.size * 0.6 });
    for (const o of l) {
      if (Math.abs(o.x - f.x) < 1.3 && Math.abs(o.y - f.y) < 2) {
        hurt(s, b, o, d, { magic: 1, kind: 'flame' });
      }
    }
  } else {
    b.shots.push({
      kind: h.id,
      x: at.x + 0.6,
      y: at.y + 1.3,
      lx: f.x,
      ly: f.y,
      from: [at.x + 0.6, at.y + 1.3],
      f,
      t: extra ? -0.09 : 0,
      dur: h.hit === 'chain' ? 0.06 : 0.16 + (f.x - at.x) * (h.id === 'la' || h.id === 'no' ? 0.026 : 0.045),
      d,
      hit: h.hit,
      magic: h.magic,
    });
  }

  b.swing[slot] = 0;
  if (!extra) b.ev.push({ k: 'shoot', id: h.id });
  return true;
}

function autoUpgradeTick(s, b) {
  if (!s.autoUp || b.fallen > 0) return;
  const active = s.team.filter(Boolean).map(hero).filter((h) => h && (s.levels[h.id] || 0) < MAX_LEVEL);
  if (!active.length) return;

  let best = null;
  let bestVal = -1;
  for (const h of active) {
    const lv = s.levels[h.id];
    const cost = heroCost(h, lv, 1);
    if (!Number.isFinite(cost) || cost <= 0) continue;
    let val = (power(h, lv + 1) - power(h, lv)) / h.every / cost;
    if (lv + 1 === nextStar(lv)) val *= 1.5;
    if (val > bestVal) {
      bestVal = val;
      best = { h, cost };
    }
  }
  if (best && s.gold >= best.cost) {
    const was = stars(s.levels[best.h.id]);
    if (buyHero(s, best.h.id, 1) && stars(s.levels[best.h.id]) > was) {
      b.ev.push({ k: 'star', id: best.h.id });
    }
  }
}

let seed = 1;
function roll() {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
  return (seed >>> 0) / 4294967296;
}

function tickBug(s, b, dt) {
  if (b.bug) {
    b.bug.t += dt;
    b.bug.x -= dt * 1.2;
    b.bug.y = 8.6 + Math.sin(b.bug.t * 1.6) * 0.9;
    if (b.bug.x < -2) b.bug = null;
  } else if ((b.bugIn -= dt) <= 0) {
    b.bug = { x: 15, y: 8.6, t: 0 };
    b.bugIn = (55 + b.rnd() * 45) * (s.relics?.bo20 ? 0.8 : 1);
  }
}

export function step(s, b, dt) {
  b.rnd ||= roll;
  b.t += dt;

  if (b.fallen > 0) {
    for (const k in b.ready) if (b.ready[k] > 0) b.ready[k] = Math.max(0, b.ready[k] - dt);
    tickBug(s, b, dt);
    b.fallen -= dt;
    if (b.fallen <= 0) {
      b.foes = [];
      b.shots = [];
      b.loaf = b.dive = b.tide = b.dash = null;
      b.smoke = 0;
      s.wave = Math.max(1, s.wave - (isBoss(s.wave) ? 2 : 1));
      b.pause = 0.8;
      muster(s, b);
    }
    return;
  }

  b.autoUpT = (b.autoUpT || 0) + dt;
  if (b.autoUpT >= 0.5) {
    b.autoUpT = 0;
    autoUpgradeTick(s, b);
    checkRelics(s, b);
  }

  for (const k of ['shield', 'rain', 'stop', 'fence', 'rush', 'smoke', 'chill', 'foeHaste']) {
    if (b[k] > 0) b[k] -= dt;
  }
  for (const k in b.ready) {
    if (b.ready[k] > 0) b.ready[k] -= dt;
  }
  if (boon(s, 'banh')) {
    b.gate = Math.min(gateMax(s), b.gate + gateMax(s) * 0.015 * boon(s, 'banh') * dt);
  }

  b.rateT = (b.rateT || 0) + dt;
  if (b.rateT > 5) {
    const r = b.earned / b.rateT;
    s.rate = s.rate ? s.rate * 0.65 + r * 0.35 : r;
    b.rateT = b.earned = 0;
  }

  if (b.pause > 0) {
    b.pause -= dt;
  } else {
    b.clock += dt;
    while (b.queue.length && b.queue[0].at <= b.clock) {
      const q = b.queue.shift();
      spawn(s, b, q.type, SPAWN_X, q.boss);
    }
  }

  tickBug(s, b, dt);

  // heroes
  const quick = b.rush > 0 ? 2 : 1;
  const chillMul = b.chill > 0 ? 0.75 : 1;
  const hasSeen = seen(b).length > 0;
  s.team.forEach((id, i) => {
    b.swing[i] += dt;
    if (!id) return;
    const h = hero(id);
    if (s.auto && b.ready[id] <= 0 && hasSeen) {
      if ((id !== 'noi' && id !== 'sen') || b.gate < gateMax(s) * 0.7) cast(s, b, id);
    }
    if ((b.cool[i] -= dt * quick * chillMul) <= 0) {
      if (strike(s, b, i, h)) {
        b.cool[i] = pace(s, h);
        if (boon(s, 'doi') && b.rnd() < 0.12 * boon(s, 'doi')) strike(s, b, i, h, true);
      } else {
        b.cool[i] = 0.1;
      }
    }
  });

  if (boon(s, 'set') && (b.bolt -= dt) <= 0) {
    b.bolt = 8;
    const l = seen(b);
    if (l.length) {
      const target = l[Math.floor(b.rnd() * l.length)];
      b.shots.push({
        kind: 'strike',
        f: target,
        lx: target.x,
        ly: target.y,
        t: 0,
        dur: 0.05,
        d: dps(s) * 1.6 * boon(s, 'set'),
        x: 0,
        y: 0,
      });
    }
  }

  for (const q of b.shots) {
    if (q.f && !q.f.dead) {
      q.lx = q.f.x;
      q.ly = q.f.y;
    }
    q.t += dt;
    if (q.t < 0) continue;
    const k = Math.min(1, q.t / q.dur);
    if (q.from) {
      const tx = q.f && !q.f.dead ? q.f.x : (q.lx ?? q.x);
      const tyBase = q.f && !q.f.dead ? q.f.y : (q.ly ?? 0);
      const ty = tyBase + (q.f?.size ?? 1) * 0.8;
      q.px = q.x;
      q.py = q.y;
      q.x = q.from[0] + (tx - q.from[0]) * k;
      q.y =
        q.from[1] +
        (ty - q.from[1]) * k +
        Math.sin(k * Math.PI) * (q.kind === 'la' || q.kind === 'no' ? 0.5 : q.hit === 'chain' ? 0 : 1.7);
    } else if (q.kind === 'rain') {
      q.y = 12 * (1 - k);
    }
    if (k >= 1) {
      q.done = true;
      land(s, b, q);
    }
  }
  b.shots = b.shots.filter((q) => !q.done);

  if (b.loaf) {
    const l = b.loaf;
    l.x += dt * 5.5;
    for (const f of alive(b)) {
      if (f.y < 2 && Math.abs(f.x - l.x) < 1.3 && !l.hit.has(f)) {
        l.hit.add(f);
        hurt(s, b, f, l.d);
        if (!f.boss) f.x += 1;
      }
    }
    if (l.x > 16) b.loaf = null;
  }

  if (b.dive) {
    const l = b.dive;
    l.x += dt * 8;
    for (const f of alive(b)) {
      if (f.x < l.x && !l.hit.has(f)) {
        l.hit.add(f);
        hurt(s, b, f, l.d, { magic: 1, kind: 'flame' });
      }
    }
    if (l.x > 17) b.dive = null;
  }

  if (b.tide) {
    const l = b.tide;
    l.x += dt * 6;
    for (const f of alive(b)) {
      if (f.y < 3 && f.x < l.x && !l.hit.has(f)) {
        l.hit.add(f);
        hurt(s, b, f, l.d, { magic: 1 });
        if (!f.boss) f.x += 2.2;
      }
    }
    if (l.x > 16) b.tide = null;
  }

  if (b.dash) {
    const l = b.dash;
    l.x += dt * 9;
    for (const f of alive(b)) {
      if (f.x < l.x && !l.hit.has(f)) {
        l.hit.add(f);
        hurt(s, b, f, l.d);
      }
    }
    if (l.x > 20) b.dash = null;
  }

  // foes
  const slowAll = 1 - 0.09 * boon(s, 'bun');
  for (const f of b.foes) {
    f.hurt += dt;
    if (f.dead) continue;
    if (f.slow > 0) f.slow -= dt;
    if (f.root > 0) f.root -= dt;
    if (f.psnT > 0) {
      f.psnT -= dt;
      hurt(s, b, f, f.psn * dt, { magic: 1, dot: 1 });
      if (f.dead) continue;
    }
    if (b.rain > 0 && f.x < SEEN_X) {
      hurt(s, b, f, b.rainD * dt, { magic: 1, dot: 1 });
      if (f.dead) continue;
    }
    if (b.stop > 0) continue;

    f.t += dt;
    const hasteMul = b.foeHaste > 0 ? 1.35 : 1;
    let v = f.speed * slowAll * hasteMul * (f.slow > 0 ? 0.5 : 1) * (b.rain > 0 ? 0.6 : 1) * (f.root > 0 ? 0 : 1);
    if (b.fence > 0 && !f.y && f.x > b.fenceX && f.x - v * dt <= b.fenceX + 0.3) {
      v = 0;
      hurt(s, b, f, b.fenceD * dt, { dot: 1 });
      if (f.dead) continue;
    }

    const stopAt = GATE_X + 0.35 + f.size * 0.45 + f.z * 0.5;
    f.moving = v > 0 && f.x > stopAt;
    if (f.x > stopAt) {
      f.x -= v * dt;
    } else if (v > 0 || f.root > 0) {
      f.x = stopAt;
      if ((f.bite -= dt) <= 0) {
        f.bite = 1.1;
        f.lunge = b.t;
        gateHit(s, b, f.hit);
      }
    }

    if (f.shell > 0) f.shell -= dt;
    if (f.boss && f.x < SEEN_X && (f.trick -= dt) <= 0) {
      const k = f.boss.trick;
      f.trick = k === 'shell' ? 9 : 6.5;
      f.trickT = b.t;
      if (k === 'call' || k === 'sweetSplit') {
        const spawnType = f.boss.call || 'keocon';
        for (let i = 0; i < 3; i++) {
          const c = spawn(s, b, spawnType, f.x + 0.7 + i * 0.6);
          c.extra = true;
          c.gold *= 0.3;
        }
      }
      if (k === 'shell') f.shell = 3;
      if (k === 'heal') f.hp = Math.min(f.max, f.hp + f.max * 0.06);
      if (k === 'frost') {
        b.chill = 3;
        b.chillUsed = true;
      }
      if (k === 'haste') {
        b.foeHaste = 3;
        b.hasteUsed = true;
      }
      if (k === 'hurl') {
        b.ev.push({ k: 'hurl', x: f.x, y: 3 });
        gateHit(s, b, f.hit * 1.6);
      }
      b.ev.push({ k: 'trick', f });
    }
    if (b.fallen > 0) return;
  }

  b.foes = b.foes.filter((f) => !f.dead);
  if (!b.queue.length && !b.foes.length) {
    const was = s.wave;
    const boss = isBoss(was);
    s.gold += foeGold(was) * goldMul(s) * 3;
    s.wave = Math.min(MAX_LEVEL, s.wave + 1);
    if (s.wave > s.best) {
      s.best = s.wave;
      if (boss) {
        if (offers(s).length > 0) s.offer++;
        else s.gold += foeGold(was) * goldMul(s) * 25;
      }
    }
    s.top = Math.max(s.top, s.best);
    checkRelics(s, b);
    if (s.autoSpeedReturn && s.wave >= s.top) {
      s.speed = 2;
      s.autoSpeedReturn = false;
      b.ev.push({ k: 'speedDrop', to: 2 });
    }
    b.ev.push({ k: 'clear', n: was, boss });
    b.pause = boss ? 1.8 : 0.7;
    muster(s, b);
  }
}

function gateHit(s, b, d) {
  if (b.shield > 0) {
    b.ev.push({ k: 'block' });
    return;
  }
  b.gate -= d;
  b.gateHurt = b.t;
  b.ev.push({ k: 'gate', d });
  if (b.gate <= 0 && b.fallen <= 0) {
    b.gate = 0;
    b.fallen = 2.4;
    const backTo = Math.max(1, s.wave - (isBoss(s.wave) ? 2 : 1));
    b.ev.push({ k: 'fall', n: s.wave, backTo });
  }
}
