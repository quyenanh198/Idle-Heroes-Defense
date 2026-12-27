// npm test: rules that must hold, then a bot that plays for hours in seconds and reports the pace.
import assert from 'node:assert/strict';
import { HEROES, BOONS, PLACES, FOES, TASKS, short } from '../js/data.js';
import * as G from '../js/sim.js';
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

ok('a new game starts and is won by itself', () => { const s = G.fresh(), b = G.begin(s); for (let i = 0; i < 60 * 40; i++) G.step(s, b, 1 / 30); assert(s.best > 1 && s.gold > 0); });
ok('buying takes the exact price', () => { const s = G.fresh(); s.gold = 1e6; const c = G.heroCost(G.hero('noi'), 1, 10); assert(G.buyHero(s, 'noi', 10)); assert.equal(s.levels.noi, 11); assert(Math.abs(s.gold - (1e6 - c)) < 1e-6); });
ok('no gold, no level', () => { const s = G.fresh(); assert(!G.buyHero(s, 'noi')); assert(!G.buyGate(s)); assert(!G.buyTalent(s, 'suc')); });
ok('ten at once costs the same as ten times one', () => { let a = 0; for (let i = 0; i < 10; i++) a += G.heroCost(G.hero('la'), 3 + i); assert(Math.abs(a / G.heroCost(G.hero('la'), 3, 10) - 1) < 1e-9); });
ok('a hero needs the right wave', () => { const s = G.fresh(); s.gold = 1e9; assert(!G.buyHero(s, 'rong')); s.top = 55; assert(G.buyHero(s, 'rong')); assert(s.team.includes('rong')); });
ok('moving heroes never doubles or loses one', () => { const s = G.fresh(); for (const h of HEROES) s.levels[h.id] = 1; s.team = ['noi', 'la', 'bot', null, null]; G.place2(s, 'la', 0); assert.deepEqual(s.team, ['la', 'noi', 'bot', null, null]); G.place2(s, 'may', 0); assert.deepEqual(s.team, ['may', 'noi', 'bot', null, null]); G.bench(s, 0); G.bench(s, 1); G.bench(s, 2); assert.equal(s.team.filter(Boolean).length, 1); });
ok('gifts: only what is offered, one per boss', () => { const s = G.fresh(); assert(!G.takeBoon(s, G.offers(s)[0].id)); s.offer = 1; const o = G.offers(s); assert.equal(new Set(o.map((x) => x.id)).size, 3); assert(!G.takeBoon(s, BOONS.find((x) => !o.includes(x)).id)); assert(G.takeBoon(s, o[1].id)); assert.equal(s.offer, 0); });
ok('telling again keeps pages, talents and friends', () => { const s = G.fresh(); assert.equal(G.tell(s), 0); s.best = s.wave = 45; s.levels = { noi: 60, la: 30 }; s.talents.dau = 2; const p = G.pagesNow(s); assert.equal(G.tell(s), p); assert.equal(s.pages, p); assert.equal(s.wave, 11); assert.deepEqual(s.levels, { noi: 1, la: 1 }); assert.equal(s.talents.dau, 2); });
ok('away: nothing under a minute, never more than the limit', () => { const s = G.fresh(); s.rate = 10; s.last = 0; assert.equal(G.away(s, 30e3), null); assert.equal(G.away(s, 3600e3).gold, 18000); assert.equal(G.away(s, 1e12).sec, 8 * 3600); });
ok('a broken save is repaired', () => { for (const bad of [null, 5, 'x', {}, { gold: NaN, wave: -4, levels: { noi: 'a', hack: 9 }, team: ['hack', 'noi', 'noi'], boons: { sac: 1e9 }, last: 9e15 }]) { const s = G.revive(bad), b = G.begin(s); for (let i = 0; i < 60; i++) G.step(s, b, 1 / 30); assert(s.wave >= 1 && Number.isFinite(s.gold) && s.team.filter((x) => x === 'noi').length === 1 && (s.boons.sac || 0) <= 9 && s.last <= Date.now()); } const s = G.fresh(); s.gold = 77; s.levels.la = 4; assert.deepEqual(G.revive(JSON.parse(JSON.stringify(s))), s); });
ok('the gate falls, the story steps back, the fight goes on', () => { const s = G.fresh(); s.wave = s.best = 40; const b = G.begin(s); let fell = 0; for (let i = 0; i < 30 * 90; i++) { b.ev.length = 0; G.step(s, b, 1 / 30); fell += b.ev.some((e) => e.k === 'fall'); } assert(fell >= 1 && s.wave < 40); });
ok('every skill works on every boss', () => { for (let p = 0; p < 5; p++) for (const h of HEROES) { const s = G.fresh(); s.auto = false; s.levels[h.id] = 1; s.team = [h.id, null, null, null, null]; s.wave = s.best = (p + 1) * 10; s.gate = 90; const b = G.begin(s); b.ready[h.id] = 0; for (let i = 0; i < 30 * 5; i++) G.step(s, b, 1 / 30); const hp = b.foes.reduce((a, f) => a + f.hp, 0); assert(G.cast(s, b, h.id), h.id); for (let i = 0; i < 90; i++) G.step(s, b, 1 / 30); assert(Number.isFinite(hp)); } });
ok('words and lists fit together', () => { for (const p of PLACES) { for (const f of p.foes) assert(FOES[f]); if (p.boss.call) assert(FOES[p.boss.call]); } for (const t of TASKS) assert.equal(t.at(G.fresh()).length, 2); assert.equal(short(999), '999'); assert.equal(short(1234), '1,23K'); assert.equal(short(1e6), '1,00M'); });

// ---------- the pace: a player who looks in every few seconds and buys the best value ----------
export function play(hours, { tell = true, taps = 0.6, log } = {}) {
  const s = G.fresh(), b = G.begin(s), dt = 1 / 20, marks = {}, tells = []; let falls = 0;
  for (let i = 0; i < hours * 3600 / dt; i++) {
    G.step(s, b, dt); for (const e of b.ev) if (e.k === 'fall') falls++; b.ev.length = 0; const t = i * dt; if (!s.told && s.best % 5 === 0) marks[s.best] ??= +(t / 60).toFixed(1); if (b.bug && b.bug.x < 9 && taps) G.tapBug(s, b); if (taps && i % 40 === 0 && b.foes[0] && (t % 60) < 60 * taps) G.tapFoe(s, b, b.foes[0].x, b.foes[0].y + 1);
    if (i % 60) continue; G.claimTask(s); if (s.offer) { const o = G.offers(s), want = ['sac', 'gio', 'doi', 'tui', 'cu', 'trum', 'phep', 'set', 'gach', 'bun', 'banh']; G.takeBoon(s, o.sort((x, y) => want.indexOf(x.id) - want.indexOf(y.id))[0].id); }
    for (const h of HEROES) if (!s.levels[h.id]) G.buyHero(s, h.id); const owned = HEROES.filter((h) => s.levels[h.id]).sort((x, y) => G.damage(s, y) / y.every - G.damage(s, x) / x.every); s.team = [0, 1, 2, 3, 4].map((k) => owned[k]?.id ?? null);
    for (let k = 0; k < 30; k++) { if (G.gateCost(s.gate) < s.gold * 0.12) { G.buyGate(s); continue; } const c = owned.slice(0, 5).map((h) => ({ h, v: (G.power(h, s.levels[h.id] + 1) - G.power(h, s.levels[h.id])) / h.every / G.heroCost(h, s.levels[h.id]) })).sort((x, y) => y.v - x.v)[0]; if (!G.buyHero(s, c.h.id)) break; }
    s.since = (s.since || 0) + 3; if (s.best > (s.was || 0)) { s.was = s.best; s.since = 0; } if (tell && s.since > 420 && G.pagesNow(s) >= Math.max(3, s.pagesAll * 0.35)) { tells.push(`${(t / 60).toFixed(0)}p: đợt ${s.best}, +${G.pagesNow(s)} trang`); G.tell(s); s.was = 0; s.since = 0; Object.assign(b, G.begin(s)); for (let k = 0; k < 200; k++) if (!['suc', 'vang', 'suc', 'chieu', 'dau'].some((id) => G.buyTalent(s, id))) break; }
  }
  return { marks, tells, best: s.best, top: s.top, falls, heroes: Object.keys(s.levels).length };
}
if (process.argv[2] !== 'quick') { const r = play(6); console.log(r); assert(r.marks[10] >= 2 && r.marks[10] <= 9, `wave 10 at ${r.marks[10]} min`); assert(r.tells.length >= 2 && r.top > 60); }
console.log(`${n} checks passed`);
