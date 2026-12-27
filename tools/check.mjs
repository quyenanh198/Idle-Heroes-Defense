// npm test: rules that must hold, then a bot that plays for hours in seconds and reports the pace.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEROES, BOONS, PLACES, FOES, bossOf, TASKS, RELICS, MAX_LEVEL, foeGold, short } from '../js/data.js';
import { ANIM } from '../js/anim-data.js';
import * as G from '../js/sim.js';

let passed = 0;
function ok(name, f) {
  f();
  passed++;
  console.log('ok', name);
}

ok('a new game starts and is won by itself', () => {
  const s = G.fresh();
  const b = G.begin(s);
  for (let i = 0; i < 60 * 40; i++) G.step(s, b, 1 / 30);
  assert(s.best > 1 && s.gold > 0);
});

ok('buying takes the exact price', () => {
  const s = G.fresh();
  s.gold = 1e6;
  const c = G.heroCost(G.hero('noi'), 1, 10);
  assert(G.buyHero(s, 'noi', 10));
  assert.equal(s.levels.noi, 11);
  assert(Math.abs(s.gold - (1e6 - c)) < 1e-6);
});

ok('no gold, no level', () => {
  const s = G.fresh();
  assert(!G.buyHero(s, 'noi'));
  assert(!G.buyGate(s));
  assert(!G.buyTalent(s, 'suc'));
});

ok('ten at once costs the same as ten times one', () => {
  let a = 0;
  for (let i = 0; i < 10; i++) a += G.heroCost(G.hero('la'), 3 + i);
  assert(Math.abs(a / G.heroCost(G.hero('la'), 3, 10) - 1) < 1e-9);
});

ok('a hero needs the right wave', () => {
  const s = G.fresh();
  s.gold = 1e9;
  assert(!G.buyHero(s, 'rong'));
  s.top = 78;
  assert(G.buyHero(s, 'rong'));
  assert(s.team.includes('rong'));
});

ok('moving heroes never doubles or loses one', () => {
  const s = G.fresh();
  for (const h of HEROES) s.levels[h.id] = 1;
  s.team = ['noi', 'la', 'bot', null, null];
  G.place2(s, 'la', 0);
  assert.deepEqual(s.team, ['la', 'noi', 'bot', null, null]);
  G.place2(s, 'hac', 0);
  assert.deepEqual(s.team, ['hac', 'noi', 'bot', null, null]);
  G.bench(s, 0);
  G.bench(s, 1);
  G.bench(s, 2);
  assert.equal(s.team.filter(Boolean).length, 1);
});

ok('gifts: only what is offered, one per boss', () => {
  const s = G.fresh();
  assert(!G.takeBoon(s, G.offers(s)[0].id));
  s.offer = 1;
  const o = G.offers(s);
  assert.equal(new Set(o.map((x) => x.id)).size, 3);
  assert(!G.takeBoon(s, BOONS.find((x) => !o.includes(x)).id));
  assert(G.takeBoon(s, o[1].id));
  assert.equal(s.offer, 0);
});

ok('telling again keeps pages, talents and friends', () => {
  const s = G.fresh();
  assert.equal(G.tell(s), 0);
  s.best = s.wave = 45;
  s.levels = { noi: 60, la: 30 };
  s.talents.dau = 2;
  const p = G.pagesNow(s);
  assert.equal(G.tell(s), p);
  assert.equal(s.pages, p);
  assert.equal(s.wave, 11);
  assert.deepEqual(s.levels, { noi: 1, la: 1 });
  assert.equal(s.talents.dau, 2);
});

ok('away: nothing under a minute, never more than the limit', () => {
  const s = G.fresh();
  s.rate = 10;
  s.last = 0;
  assert.equal(G.away(s, 30e3), null);
  assert.equal(G.away(s, 3600e3).gold, 18000);
  assert.equal(G.away(s, 1e12).sec, 8 * 3600);
});

ok('a broken save is repaired', () => {
  const badSaves = [
    null,
    5,
    'x',
    {},
    { gold: NaN, wave: -4, levels: { noi: 'a', hack: 9 }, team: ['hack', 'noi', 'noi'], boons: { sac: 1e9 }, last: 9e15 },
  ];
  for (const bad of badSaves) {
    const s = G.revive(bad);
    const b = G.begin(s);
    for (let i = 0; i < 60; i++) G.step(s, b, 1 / 30);
    assert(s.wave >= 1 && Number.isFinite(s.gold));
    assert.equal(s.team.filter((x) => x === 'noi').length, 1);
    assert((s.boons.sac || 0) <= 9 && s.last <= Date.now());
  }
  const s = G.fresh();
  s.gold = 77;
  s.levels.la = 4;
  assert.deepEqual(G.revive(JSON.parse(JSON.stringify(s))), s);
});

ok('the gate falls, the story steps back, the fight goes on', () => {
  const s = G.fresh();
  s.wave = s.best = 40;
  const b = G.begin(s);
  let fell = 0;
  for (let i = 0; i < 30 * 90; i++) {
    b.ev.length = 0;
    G.step(s, b, 1 / 30);
    fell += b.ev.some((e) => e.k === 'fall') ? 1 : 0;
  }
  assert(fell >= 1 && s.wave < 40);
});

ok('every skill works on every boss', () => {
  for (let p = 0; p < 16; p++) {
    for (const h of HEROES) {
      const s = G.fresh();
      s.auto = false;
      s.levels[h.id] = 1;
      s.team = [h.id, null, null, null, null];
      s.wave = s.best = 160 + (p + 1) * 10; // strong enough to outlive the blow, each boss of each land
      s.gate = 700;
      const b = G.begin(s);
      b.ready[h.id] = 0;
      for (let i = 0; i < 30 * 5; i++) G.step(s, b, 1 / 30);
      const hp = b.foes.reduce((a, f) => a + f.hp, 0);
      assert(G.cast(s, b, h.id), h.id);
      for (let i = 0; i < 90; i++) G.step(s, b, 1 / 30);
      assert(Number.isFinite(hp));
    }
  }
});

ok('words and lists fit together', () => {
  for (const p of PLACES) {
    for (const f of p.foes) assert(FOES[f]);
    for (const q of p.bosses) if (q.call) assert(FOES[q.call]);
  }
  assert.deepEqual([10, 90, 170, 20, 100, 130].map((n) => bossOf(n).id), ['vuanam', 'cayda', 'vuanam', 'trau', 'trau', 'rongxanh']);
  for (const t of TASKS) assert.equal(t.at(G.fresh()).length, 2);
  assert.equal(short(999), '999');
  assert.equal(short(1234), '1,23K');
  assert.equal(short(1e6), '1,00M');
  assert.equal(short(Infinity), '∞');
  assert.equal(short(NaN), '0');
});

// ---------- Phase 1 regression checks ----------

ok('overkill splash explodes at last position and poison retargets', () => {
  const s = G.fresh();
  s.auto = false;
  s.levels = { bot: 1, coc: 1, noi: 1 };
  s.team = ['bot', null, null, null, null];
  const b = G.begin(s);
  b.queue = [];
  b.pause = 0;
  const f0 = { id: 1, type: 'nam', x: 8.0, z: 0.2, y: 0, hp: 50, max: 50, speed: 0, size: 1, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  const f1 = { id: 2, type: 'nam', x: 8.8, z: 0.6, y: 0, hp: 50, max: 50, speed: 0, size: 1, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  b.foes = [f0, f1];
  b.shots = [{ kind: 'bot', x: 5, y: 5, from: [5, 5], f: f0, t: 0, dur: 0.2, d: 20, hit: 'splash' }];
  f0.dead = true;
  for (let i = 0; i < 15; i++) G.step(s, b, 1 / 30);
  assert(f1.hp < 50, `expected splash damage on f1, got hp=${f1.hp}`);

  const s2 = G.fresh();
  s2.auto = false;
  s2.levels = { coc: 1, noi: 1 };
  s2.team = ['coc', null, null, null, null];
  const b2 = G.begin(s2);
  b2.queue = [];
  b2.pause = 0;
  const p0 = { id: 1, type: 'nam', x: 8.0, z: 0.2, y: 0, hp: 50, max: 50, speed: 0, size: 1, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  const p1 = { id: 2, type: 'nam', x: 8.9, z: 0.6, y: 0, hp: 50, max: 50, speed: 0, size: 1, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  b2.foes = [p0, p1];
  b2.shots = [{ kind: 'coc', x: 5, y: 5, from: [5, 5], f: p0, t: 0, dur: 0.2, d: 15, hit: 'poison', magic: 1 }];
  p0.dead = true;
  for (let i = 0; i < 15; i++) G.step(s2, b2, 1 / 30);
  assert(p1.psnT > 0, `expected poison retarget on p1, got psnT=${p1.psnT}`);
});

ok('maxed boons award bonus gold instead of sticking offer', () => {
  const s = G.fresh();
  for (const boon of BOONS) s.boons[boon.id] = boon.max;
  s.offer = 3;
  assert.equal(G.revive(s).offer, 0);

  s.offer = 0;
  s.wave = 10;
  s.best = 10;
  const b = G.begin(s);
  b.queue = [];
  b.foes = [];
  const goldBefore = s.gold;
  const expectedBonus = foeGold(10) * G.goldMul(s) * 25;
  G.step(s, b, 1 / 30);
  assert.equal(s.offer, 0);
  assert(s.gold - goldBefore >= expectedBonus, `expected boss bonus >= ${expectedBonus}, got ${s.gold - goldBefore}`);
});

ok('MAX_LEVEL caps buying and most() avoids Infinity', () => {
  const s = G.fresh();
  s.gold = 1e300;
  s.gate = 4780;
  const n = G.most((k) => G.gateCost(s.gate, k), s.gold, MAX_LEVEL - s.gate);
  assert(Number.isFinite(n) && n >= 1 && s.gate + n <= MAX_LEVEL);
  assert(!G.buyGate(s, MAX_LEVEL));
  s.gate = MAX_LEVEL;
  assert.equal(G.buyGate(s, 1), false);
  assert(Number.isFinite(s.gold));
  s.levels.noi = MAX_LEVEL;
  assert.equal(G.buyHero(s, 'noi', 1), false);
  assert(Number.isFinite(s.gold));
});

ok('bicon split never spawns behind active fence', () => {
  const s = G.fresh();
  const b = G.begin(s);
  b.queue = [];
  b.fence = 6;
  b.fenceX = 9.0;
  const bi = {
    id: 99,
    type: 'bi',
    x: 9.1,
    z: 0.5,
    y: 0,
    hp: 10,
    max: 10,
    speed: 0.5,
    size: 1.1,
    gold: 1,
    hit: 1,
    split: 'bicon',
    slow: 0,
    root: 0,
    psn: 0,
    psnT: 0,
    hurt: 9,
    bite: 9,
    t: 0,
  };
  b.foes = [bi];
  G.hurt(s, b, bi, 1e9);
  const children = b.foes.filter((f) => f.type === 'bicon');
  assert.equal(children.length, 2);
  for (const c of children) {
    assert(c.x >= b.fenceX + 0.35, `bicon spawned behind fence: x=${c.x}, fenceX=${b.fenceX}`);
  }
});

ok('hit event carries foe type and fall event carries backTo', () => {
  const s = G.fresh();
  const b = G.begin(s);
  const qua = { id: 5, type: 'qua', x: 8, z: 0.4, y: 5.2, hp: 100, max: 100, speed: 0.8, size: 0.9, gold: 1, hit: 1, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  b.foes = [qua];
  b.ev.length = 0;
  G.hurt(s, b, qua, 5);
  assert.equal(b.ev.find((e) => e.k === 'hit')?.type, 'qua');

  const s2 = G.fresh();
  s2.wave = s2.best = 20;
  const b2 = G.begin(s2);
  b2.queue = [];
  b2.gate = 1;
  b2.bug = { x: 10, y: 8.6, t: 0 };
  b2.ready.noi = 10;
  b2.foes = [{ id: 6, type: 'nam', x: 6.5, z: 0.5, y: 0, hp: 999, max: 999, speed: 0.5, size: 1, gold: 1, hit: 500, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 0.01, t: 0 }];
  b2.ev.length = 0;
  G.step(s2, b2, 0.05);
  const fallEv = b2.ev.find((e) => e.k === 'fall');
  assert(fallEv, 'expected fall event');
  assert.equal(fallEv.backTo, 18);
  const bugXBefore = b2.bug.x;
  const readyBefore = b2.ready.noi;
  G.step(s2, b2, 0.5);
  assert(b2.ready.noi < readyBefore, 'expected skill cooldown to tick during fallen');
  assert(b2.bug && b2.bug.x < bugXBefore, 'expected golden bug to keep moving during fallen');
});

ok('rate updates within 5 seconds and offlineRate has a floor', () => {
  const s = G.fresh();
  s.levels.noi = 15;
  const b = G.begin(s);
  b.queue = [];
  b.pause = 0;
  b.foes = [{ id: 1, type: 'nam', x: 7.5, z: 0.5, y: 0, hp: 10, max: 10, speed: 0, size: 1, gold: 12, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 }];
  for (let i = 0; i < 30 * 6; i++) G.step(s, b, 1 / 30);
  assert(s.rate > 0, `expected s.rate > 0 after 6s, got ${s.rate}`);

  s.best = s.wave = 35;
  G.tell(s);
  assert.equal(s.rate, 0);
  assert(G.offlineRate(s) > 0, 'expected offlineRate floor > 0 after tell()');
  const a = G.away(s, s.last + 3600_000);
  assert(a && a.gold > 0, 'expected away() gold > 0 right after tell()');
});

ok('migrate handles legacy v1 and missing v', () => {
  const m1 = G.migrate({ gold: 42, wave: 5, levels: { noi: 3 } });
  const r1 = G.revive(m1);
  assert.equal(r1.gold, 42);
  assert.equal(r1.wave, 5);
  assert.equal(r1.levels.noi, 3);

  const m2 = G.migrate({ v: 1, gold: 100, best: 12 });
  const r2 = G.revive(m2);
  assert.equal(r2.gold, 100);
  assert.equal(r2.best, 12);
});

ok('auto-cast skips empty field and casts when seen', () => {
  const s = G.fresh();
  s.auto = true;
  s.levels = { la: 1, noi: 1 };
  s.team = ['la', null, null, null, null];
  const b = G.begin(s);
  b.queue = [];
  b.foes = [];
  b.ready.la = 0;
  G.step(s, b, 1 / 30);
  assert.equal(s.casts, 0);

  b.foes = [{ id: 1, type: 'nam', x: 9, z: 0.5, y: 0, hp: 50, max: 50, speed: 0, size: 1, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 }];
  G.step(s, b, 1 / 30);
  assert.equal(s.casts, 1);
});

// ---------- Phase 2 checks ----------

ok('an eight-hero save keeps its heroes, their places and their strength', () => {
  const old = { v: 2, levels: { noi: 30, bot: 40, may: 120, gai: 90, tic: 60, rong: 50 }, team: ['may', 'noi', 'gai', 'tic', 'rong'], targets: { may: 'air' }, task: 24 };
  const s = G.revive(old);
  assert.equal(s.v, 3);
  assert.deepEqual(s.team, ['hac', 'noi', 'no', 'sao', 'rong']);
  assert.deepEqual(s.targets, { hac: 'air' });
  assert.equal(s.task, 26);
  assert.equal(s.levels.noi, 30);
  const was = 15 * 120 * 2 ** G.stars(120);
  const is = G.power(G.hero('hac'), s.levels.hac);
  assert(is <= was && G.power(G.hero('hac'), s.levels.hac + 1) > was, `${is} against ${was}`);
  assert.deepEqual(G.revive(s).levels, s.levels, 'a second look changes nothing');
});

ok('each new hero is worth its price', () => {
  for (let i = 1; i < HEROES.length; i++) {
    const [p, q] = [HEROES[i - 1], HEROES[i]];
    assert(q.price > p.price && q.wave > p.wave && (q.dmg / q.every) * 10 > p.dmg / p.every, q.id);
  }
});

ok('v1 save migrates cleanly to v3', () => {
  const r = G.revive(G.migrate({ v: 1, gold: 50, wave: 12, levels: { noi: 5 } }));
  assert.equal(r.v, 3);
  assert.equal(r.gold, 50);
  assert.equal(r.wave, 12);
  assert.equal(r.levels.noi, 5);
  assert.equal(r.autoUp, false);
  assert.equal(r.chests, 0);
  assert.equal(r.chestsOpened, 0);
  assert.equal(r.chestBuff, 0);
  assert.equal(r.autoSpeedReturn, false);
  assert.deepEqual(r.targets, {});
  assert.equal(r.sfxVol, 0.8);
  assert.equal(r.bgmVol, 0.35);
  assert.deepEqual(r.relics, {});
  assert.equal(r.rev, 0);
});

ok('offline wave push stops at s.top - 1 and awards chests', () => {
  const s = G.fresh();
  s.levels = { noi: 30, la: 20 };
  s.team = ['noi', 'la', null, null, null];
  s.top = 15;
  s.wave = 5;
  s.best = 5;
  s.rate = 0;
  const now = Date.now();
  s.last = now - 3 * 3600_000;
  const reward = G.away(s, now);
  assert(reward && reward.pushed > 0, `expected pushed > 0, got ${JSON.stringify(reward)}`);
  assert(reward.toWave <= 14, `offline push must not reach s.top: toWave=${reward.toWave}`);
  assert.equal(reward.chests, 3);
  assert(reward.gold > 0);
  const goldBefore = s.gold;
  G.applyAway(s, reward);
  assert.equal(s.wave, reward.toWave);
  assert.equal(s.chests, 3);
  assert(s.gold > goldBefore);
});

ok('openChests grants gold, increments chestsOpened and caps chestBuff at 600s', () => {
  const s = G.fresh();
  s.best = 10;
  s.chests = 15;
  const goldBefore = s.gold;
  const r1 = G.openChests(s, 1);
  assert.equal(r1.opened, 1);
  assert.equal(s.chests, 14);
  assert.equal(s.chestsOpened, 1);
  assert.equal(s.chestBuff, 60);
  assert(s.gold - goldBefore >= 35 * foeGold(10) * G.goldMul(s));

  const rAll = G.openChests(s, 14);
  assert.equal(rAll.opened, 14);
  assert.equal(s.chests, 0);
  assert.equal(s.chestsOpened, 15);
  assert.equal(s.chestBuff, 600);

  G.tickReal(s, 10);
  assert.equal(s.chestBuff, 590);
});

ok('5x speed unlocks after first tell, auto-enables on tell, and drops to 2x at s.top', () => {
  const s = G.fresh();
  assert.equal(G.nextSpeed(s), 2);
  assert.equal(G.nextSpeed(s), 1);

  s.best = s.wave = 40;
  s.top = 40;
  G.tell(s);
  assert.equal(s.speed, 5);
  assert.equal(s.autoSpeedReturn, true);

  s.wave = 39;
  const b = G.begin(s);
  b.queue = [];
  b.foes = [];
  b.ev.length = 0;
  G.step(s, b, 1 / 30);
  assert.equal(s.speed, 2);
  assert.equal(s.autoSpeedReturn, false);
  assert(b.ev.some((e) => e.k === 'speedDrop' && e.to === 2));

  s.autoSpeedReturn = true;
  assert.equal(G.nextSpeed(s), 5);
  assert.equal(s.autoSpeedReturn, false);
});

ok('autoUp upgrades best active hero only and never buys gate or new heroes', () => {
  const s = G.fresh();
  s.autoUp = true;
  s.top = 10;
  s.gold = 500;
  s.levels = { noi: 1 };
  s.team = ['noi', null, null, null, null];
  const b = G.begin(s);
  b.queue = [];
  b.foes = [];
  for (let i = 0; i < 30; i++) G.step(s, b, 1 / 30);
  assert(s.levels.noi > 1, 'expected autoUp to level active noi');
  assert.equal(s.gate, 1);
  assert.equal(s.levels.la || 0, 0);
});

ok('synergies activate correctly', () => {
  const s = G.fresh();
  s.levels = { noi: 1, la: 1, bot: 1, coc: 1, hac: 1, no: 1 };
  s.team = ['noi', 'la', null, null, null];
  assert(G.synergies(s).some((x) => x.id === 'thep'));

  s.team = ['coc', 'hac', null, null, null];
  assert(G.synergies(s).some((x) => x.id === 'phap'));

  s.team = ['noi', 'la', 'bot', 'coc', 'hac'];
  assert(G.synergies(s).some((x) => x.id === 'canbang'));

  s.team = ['coc', 'no', null, null, null];
  assert(G.synergies(s).some((x) => x.id === 'khongche'));
});

ok('target priority selects boss, air, or strong foes', () => {
  const s = G.fresh();
  s.auto = false;
  s.levels = { la: 1, noi: 1 };
  s.team = ['la', null, null, null, null];
  s.targets = { la: 'air' };
  const b = G.begin(s);
  b.queue = [];
  b.pause = 0;
  b.cool = [0, 9, 9, 9, 9];
  const ground = { id: 1, type: 'nam', x: 7, z: 0.5, y: 0, hp: 100, max: 100, speed: 0, size: 1, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  const air = { id: 2, type: 'qua', x: 10, z: 0.5, y: 5.2, hp: 50, max: 50, speed: 0, size: 0.9, gold: 1, hit: 0, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  b.foes = [ground, air];
  G.step(s, b, 0.05);
  assert.equal(b.shots[0]?.f?.id, 2);

  s.targets.la = 'strong';
  b.shots = [];
  b.cool[0] = 0;
  air.hp = 500;
  G.step(s, b, 0.05);
  assert.equal(b.shots[0]?.f?.id, 2);

  s.targets.la = 'boss';
  b.shots = [];
  b.cool[0] = 0;
  const boss = { id: 3, type: 'vuanam', x: 11, z: 0.5, y: 0, hp: 20, max: 20, speed: 0, size: 2.5, gold: 1, hit: 0, boss: { id: 'vuanam' }, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  b.foes = [ground, boss];
  G.step(s, b, 0.05);
  assert.equal(b.shots[0]?.f?.id, 3);
});

ok('resist flag emitted on mismatched damage type', () => {
  const s = G.fresh();
  const b = G.begin(s);
  const oc = { id: 1, type: 'oc', x: 8, z: 0.5, y: 0, hp: 100, max: 100, speed: 0, size: 1.1, gold: 1, hit: 0, hard: 1, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  const ma = { id: 2, type: 'soi', x: 8, z: 0.5, y: 1.4, hp: 100, max: 100, speed: 0, size: 0.95, gold: 1, hit: 0, ghost: 1, slow: 0, root: 0, psn: 0, psnT: 0, hurt: 9, bite: 9, t: 0 };
  b.foes = [oc, ma];
  b.ev.length = 0;
  G.hurt(s, b, oc, 10, { magic: 0 });
  G.hurt(s, b, ma, 10, { magic: 1 });
  const hits = b.ev.filter((e) => e.k === 'hit');
  assert.equal(hits[0]?.resist, true);
  assert.equal(hits[1]?.resist, true);
});

// ---------- Phase 3 checks ----------

ok('8 lands exist and all foe, boss, and boon art files exist on disk', () => {
  assert.equal(PLACES.length, 8);
  assert.equal(RELICS.length, 6);
  for (const p of PLACES) {
    for (const f of p.foes) {
      assert(FOES[f], `missing foe definition ${f}`);
      assert(existsSync(`art/${f}.webp`), `missing foe art art/${f}.webp`);
    }
    for (const q of p.bosses) assert(existsSync(`art/${q.id}.webp`), `missing boss art art/${q.id}.webp`);
  }
  for (const b of BOONS) {
    assert(existsSync(`art/phep-${b.id}.webp`), `missing boon art art/phep-${b.id}.webp`);
  }
});

ok('new boss tricks (frost, haste, and sweet split) work cleanly', () => {
  for (const wave of [60, 70, 80]) {
    const s = G.fresh();
    s.wave = s.best = s.top = wave;
    s.gate = 120;
    const b = G.begin(s);
    for (let i = 0; i < 30 * 18; i++) G.step(s, b, 1 / 30);
    assert(Number.isFinite(b.gate));
    if (wave === 60) assert(b.chill > 0 || b.chillUsed, 'expected frost trick on wave 60');
    if (wave === 80) assert(b.foeHaste > 0 || b.hasteUsed, 'expected haste trick on wave 80');
  }
});

ok('6 permanent Relics unlock, apply bonuses and survive tell()', () => {
  const s = G.fresh();
  const baseDmg = G.damage(s, G.hero('noi'));
  s.top = 81;
  s.best = 40;
  s.kills = 5000;
  s.told = 5;
  s.bugs = 20;
  s.chestsOpened = 10;
  const basePagesNoRelic = G.pagesNow({ ...s, relics: {} });
  G.checkRelics(s);
  for (const r of RELICS) assert.equal(s.relics[r.id], true, `expected relic ${r.id} unlocked`);
  assert(G.damage(s, G.hero('noi')) > baseDmg * 1.14, 'vong50 should boost damage +15%');
  assert(G.pagesNow(s) > basePagesNoRelic, 'vong80 should boost pagesNow +20%');

  const beforeChest = s.gold;
  s.chests = 1;
  const withoutRelic = { ...s, relics: {}, gold: 0, chests: 1 };
  const rNo = G.openChests(withoutRelic, 1);
  const rWith = G.openChests(s, 1);
  assert(rWith.gold > rNo.gold, 'ruong10 should boost chest gold');
  assert(s.gold > beforeChest);

  G.tell(s);
  for (const r of RELICS) assert.equal(s.relics[r.id], true, `relic ${r.id} must survive tell()`);
});

ok('infinite repeating tasks continue after the story tasks', () => {
  const s = G.fresh();
  s.task = TASKS.length;
  for (let i = 0; i < 4; i++) {
    const t = G.taskState(s);
    assert(t && t.text && t.need > 0 && t.gold > 0, `expected repeating task at index ${s.task}`);
    s.kills += 100000;
    s.best += 100;
    s.casts += 10000;
    s.bugs += 1000;
    s.chestsOpened += 1000;
    const claimed = G.claimTask(s);
    assert(claimed > 0, `expected repeating task ${s.task} claimable`);
  }
});

ok('Blender animation sprite sheets and metadata exist for all 42 characters', () => {
  const expected = new Set([
    ...HEROES.map((h) => h.id),
    ...Object.keys(FOES).filter((id) => id !== 'bicon' && id !== 'keocon'),
    ...PLACES.flatMap((p) => p.bosses.map((q) => q.id)),
  ]);
  assert.equal(expected.size, 42);
  for (const id of expected) {
    const meta = ANIM[id];
    assert(meta, `missing ANIM metadata for ${id}`);
    assert.equal(meta.frames, 8, `expected 8 frames for ${id}`);
    assert(meta.fw > 0 && meta.fh > 0 && meta.fps > 0, `invalid dims/fps for ${id}`);
    assert(existsSync(`art/anim/${id}.webp`), `missing Blender sprite sheet art/anim/${id}.webp`);
  }
});

// ---------- the pace: a player who looks in every few seconds and buys the best value ----------

export function play(hours, { tell = true, taps = 0.6 } = {}) {
  const s = G.fresh();
  const b = G.begin(s);
  const dt = 1 / 20;
  const marks = {};
  const tells = [];
  let falls = 0;

  for (let i = 0; i < (hours * 3600) / dt; i++) {
    G.step(s, b, dt);
    for (const e of b.ev) if (e.k === 'fall') falls++;
    b.ev.length = 0;
    const t = i * dt;
    if (!s.told && s.best % 5 === 0) marks[s.best] ??= +(t / 60).toFixed(1);
    if (b.bug && b.bug.x < 9 && taps) G.tapBug(s, b);
    if (taps && i % 40 === 0 && b.foes[0] && (t % 60) < 60 * taps) {
      G.tapFoe(s, b, b.foes[0].x, b.foes[0].y + 1);
    }
    if (i % 60) continue;

    G.claimTask(s);
    if (s.offer) {
      const o = G.offers(s);
      const want = ['sac', 'gio', 'doi', 'tui', 'cu', 'trum', 'phep', 'set', 'gach', 'bun', 'banh'];
      G.takeBoon(s, o.sort((x, y) => want.indexOf(x.id) - want.indexOf(y.id))[0].id);
    }
    for (const h of HEROES) if (!s.levels[h.id]) G.buyHero(s, h.id);
    const owned = HEROES.filter((h) => s.levels[h.id]).sort(
      (x, y) => G.damage(s, y) / y.every - G.damage(s, x) / x.every,
    );
    s.team = [0, 1, 2, 3, 4].map((k) => owned[k]?.id ?? null);

    for (let k = 0; k < 30; k++) {
      if (G.gateCost(s.gate) < s.gold * 0.12) {
        G.buyGate(s);
        continue;
      }
      const c = owned
        .slice(0, 5)
        .map((h) => ({
          h,
          v: (G.power(h, s.levels[h.id] + 1) - G.power(h, s.levels[h.id])) / h.every / G.heroCost(h, s.levels[h.id]),
        }))
        .sort((x, y) => y.v - x.v)[0];
      if (!G.buyHero(s, c.h.id)) break;
    }

    s.since = (s.since || 0) + 3;
    if (s.best > (s.was || 0)) {
      s.was = s.best;
      s.since = 0;
    }
    if (tell && s.since > 420 && G.pagesNow(s) >= Math.max(3, s.pagesAll * 0.35)) {
      tells.push(`${(t / 60).toFixed(0)}p: đợt ${s.best}, +${G.pagesNow(s)} trang`);
      G.tell(s);
      s.was = 0;
      s.since = 0;
      Object.assign(b, G.begin(s));
      for (let k = 0; k < 200; k++) {
        if (!['suc', 'vang', 'suc', 'chieu', 'dau'].some((id) => G.buyTalent(s, id))) break;
      }
    }
  }
  return { marks, tells, best: s.best, top: s.top, falls, heroes: Object.keys(s.levels).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== 'quick') {
    const r = play(6);
    console.log(r);
    assert(r.marks[10] >= 2 && r.marks[10] <= 9, `wave 10 at ${r.marks[10]} min`);
    assert(r.tells.length >= 2 && r.top >= 110, `expected top >= 110, got ${r.top}`);
  }
  console.log(`${passed} checks passed`);
}
