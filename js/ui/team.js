// Team tab: hero cards, bulk buy selector, auto-upgrade toggle, synergies and lazy portrait rendering.
import { HEROES, MAX_LEVEL, short } from '../data.js';
import * as G from '../sim.js';
import * as V from '../scene.js';
import { $, esc, put, width, COIN } from './dom.js';

/** @type {Record<string, any>} */
const cards = {};
let lastSynKey = '';

export function initTeam() {
  const buttons = [
    [1, 'x1'],
    [10, 'x10'],
    [0, 'Tối đa'],
  ]
    .map(([n, t]) => `<button data-many="${n}" aria-pressed="${n === 1}">${t}</button>`)
    .join('');
  $('t-team').innerHTML =
    `<div class="row sp team-bar"><h3 id="force"></h3><button id="autoup" aria-pressed="false" title="Tự nâng cấp tướng đang ra trận khi đủ vàng">Tự nâng</button></div>` +
    `<div class="row sp" style="margin-top:6px"><span class="note">Mua mỗi lần</span><div class="buys" role="group" aria-label="Mua mỗi lần">${buttons}</div></div>` +
    `<div class="chips syn-row" id="synergies" hidden></div>` +
    `<div id="cards"></div>`;

  for (const h of HEROES) {
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML =
      `<button class="face" data-look="${h.id}" aria-label="Xem ${esc(h.name)}"><canvas></canvas><span class="tag"></span></button>` +
      `<div><div class="nm">${esc(h.name)}</div><small></small><i class="bar"><em></em></i></div>` +
      `<button class="buy" data-buy="${h.id}"><span></span><b>${COIN}<i style="font-style:normal"></i></b></button>`;
    $('cards').append(d);
    const q = (sel) => d.querySelector(sel);
    cards[h.id] = {
      d,
      face: q('.face'),
      tag: q('.tag'),
      info: q('small'),
      bar: q('.bar'),
      fill: q('.bar em'),
      buy: q('.buy'),
      what: q('.buy span'),
      cost: q('.buy b i'),
    };
  }
}

export function resetTeamPortraits() {
  for (const h of HEROES) {
    const c = cards[h.id];
    if (c) delete c.face.dataset.painted;
  }
}

/**
 * Render the team tab and lazily paint portraits only for visible cards.
 * @param {any} s
 * @param {(cost: (n: number) => number, maxN?: number) => number} count
 */
export function renderTeam(s, count) {
  put($('force'), `Sức mạnh ${short(G.dps(s))}/giây`);
  $('autoup').setAttribute('aria-pressed', String(!!s.autoUp));

  const syns = G.synergies(s);
  const synKey = syns.map((x) => x.id).join(',');
  if (synKey !== lastSynKey) {
    lastSynKey = synKey;
    const synEl = $('synergies');
    synEl.hidden = syns.length === 0;
    synEl.innerHTML = syns.map((x) => `<span class="syn">${esc(x.name)}: ${esc(x.text)}</span>`).join('');
  }

  let hidden = 0;
  for (const h of HEROES) {
    const c = cards[h.id];
    const lv = s.levels[h.id] || 0;
    if (!lv && s.top < h.wave && ++hidden > 2) {
      c.d.hidden = true;
      continue;
    }

    c.d.hidden = false;
    c.d.classList.toggle('lock', !lv);
    const slot = s.team.indexOf(h.id);
    c.face.classList.toggle('out', slot < 0);
    c.bar.hidden = !lv;

    if (c.face.dataset.painted !== '1' && c.face.clientWidth > 0) {
      V.portrait(c.face.firstChild, h.id);
      c.face.dataset.painted = '1';
    }

    if (!lv) {
      const open = s.top >= h.wave;
      put(c.tag, '');
      put(c.info, open ? `${h.job}. ${h.skill}: ${h.does.toLowerCase()}` : `Gặp ở đợt ${h.wave}`);
      put(c.what, open ? 'Mời về đội' : 'Chưa gặp');
      put(c.cost, short(h.price));
      c.buy.disabled = !open || s.gold < h.price;
      continue;
    }

    const maxed = lv >= MAX_LEVEL;
    const cost = (n) => G.heroCost(h, lv, n);
    const n = maxed ? 0 : count(cost, Math.max(1, MAX_LEVEL - lv));
    const total = maxed ? Infinity : cost(n);
    const star = G.nextStar(lv);
    const from = lv < 10 ? 0 : lv < 25 ? 10 : star - 25;
    put(c.tag, slot < 0 ? 'Nghỉ' : `Cấp ${lv}`);
    put(
      c.info,
      maxed
        ? `${slot < 0 ? `Cấp ${lv}. ` : ''}Đòn ${short(G.damage(s, h))} (tối đa)`
        : `${slot < 0 ? `Cấp ${lv}. ` : ''}Đòn ${short(G.damage(s, h))}, cấp ${star} mạnh x2`,
    );
    width(c.fill, maxed ? 1 : (lv - from) / (star - from));
    put(c.what, maxed ? 'Đã tối đa' : `+${n} cấp`);
    put(c.cost, maxed ? 'Đủ' : short(total));
    c.buy.disabled = maxed || !Number.isFinite(total) || s.gold < total;
  }
}
