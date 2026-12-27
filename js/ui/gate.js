// Gate, chests and boons tab.
import { BOONS, MAX_LEVEL, short } from '../data.js';
import * as G from '../sim.js';
import * as V from '../scene.js';
import { $, esc, put, COIN } from './dom.js';

let offerKey = '';

const GIFT = (id) =>
  ['cu', 'trum', 'banh'].includes(id)
    ? `<img src="${V.src(`phep-${id}`)}" alt="">`
    : '<div class="medal"><svg><use href="#i-lotus"/></svg></div>';

export function initGate() {
  $('t-gate').innerHTML =
    `<div id="offer"></div>` +
    `<div id="chestbox" class="card chest-card" hidden><div><div class="nm" id="chesttitle"></div><small id="chestinfo"></small></div><div class="chest-actions"><button class="buy" data-chest="1"><span>Mở 1</span></button><button class="buy" data-chest="all"><span>Mở hết</span></button></div></div>` +
    `<div class="row sp"><h3>Cánh cổng</h3><span class="note" id="gatelv"></span></div>` +
    `<div class="card" style="grid-template-columns:minmax(0,1fr) 128px">` +
    `<div><div class="nm" id="gatenow"></div><small>Cổng đầy máu lại ở đầu mỗi đợt. Cổng đổ lùi 1 đợt (thua Trùm lùi 2 đợt).</small></div>` +
    `<button class="buy" id="buygate"><span></span><b>${COIN}<i style="font-style:normal"></i></b></button></div>` +
    `<h3 class="mt">Phép màu đang có</h3>` +
    `<p class="note" id="nogift">Hạ trùm ở mỗi đợt thứ 10 để chọn một trong ba phép. Phép giữ tới khi kể lại câu chuyện.</p>` +
    `<div class="chips" id="boons"></div>`;
}

export function invalidateGate() {
  offerKey = '-';
}

/**
 * Render the gate upgrade card, chest rewards and active/offered boons.
 * @param {any} s
 * @param {(cost: (n: number) => number, maxN?: number) => number} count
 */
export function renderGate(s, count) {
  const chestBox = $('chestbox');
  chestBox.hidden = !(s.chests > 0 || s.chestBuff > 0);
  if (!chestBox.hidden) {
    put($('chesttitle'), `Rương Cổ Tích: ${s.chests || 0}`);
    put(
      $('chestinfo'),
      s.chestBuff > 0
        ? `Đang tăng lực (+50% sát thương & tốc đánh): còn ${Math.ceil(s.chestBuff)} giây`
        : 'Mỗi giờ vắng mặt nhận 1 rương: vàng + 60 giây tăng lực',
    );
    chestBox.querySelectorAll('[data-chest]').forEach((btn) => {
      /** @type {HTMLButtonElement} */ (btn).disabled = !(s.chests > 0);
    });
  }

  const maxed = s.gate >= MAX_LEVEL;
  const n = maxed ? 0 : count((k) => G.gateCost(s.gate, k), Math.max(1, MAX_LEVEL - s.gate));
  const c = maxed ? Infinity : G.gateCost(s.gate, n);
  const q = $('buygate');
  put($('gatelv'), `Cấp ${s.gate}`);
  put(
    $('gatenow'),
    maxed
      ? `Chịu được ${short(G.gateMax(s))} (tối đa)`
      : `Chịu được ${short(G.gateMax(s))}, lên ${short(G.gateMax(s, s.gate + n))}`,
  );
  put(q.querySelector('span'), maxed ? 'Đã tối đa' : `+${n} cấp`);
  put(q.querySelector('i'), maxed ? 'Đủ' : short(c));
  q.disabled = maxed || !Number.isFinite(c) || s.gold < c;

  const key = `${s.offer}|${JSON.stringify(s.boons)}|${s.told}`;
  if (key === offerKey) return;
  offerKey = key;

  const list = G.offers(s);
  $('offer').innerHTML =
    s.offer && list.length
      ? `<h3 class="title">Chọn một phép màu${s.offer > 1 ? ` (còn ${s.offer} lượt)` : ''}</h3>` +
        `<div class="gifts">${list
          .map(
            (x) =>
              `<button class="gift" data-gift="${x.id}">${GIFT(x.id)}<div><b>${esc(x.name)}</b><span>${esc(x.text)}</span></div></button>`,
          )
          .join('')}</div>`
      : '';

  const own = BOONS.filter((x) => s.boons[x.id]);
  $('nogift').hidden = own.length > 0;
  $('boons').innerHTML = own.map((x) => `<span>${esc(x.name)} x${s.boons[x.id]}: ${esc(x.text)}</span>`).join('');
}
