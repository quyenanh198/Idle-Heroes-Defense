// Story / prestige tab: reset panel, permanent page talents, permanent relics, and stats.
import { TALENTS, RELICS, TELL_AT, short } from '../data.js';
import * as G from '../sim.js';
import { $, esc, put, PAGE } from './dom.js';

/** @type {Record<string, any>} */
const tal = {};
let lastRelicKey = '';

export function initBook() {
  $('t-book').innerHTML =
    `<div class="tell"><h2>Ngày xửa ngày xưa…</h2>` +
    `<p>Kể lại câu chuyện từ đầu: vàng, cấp và phép màu trở về ban đầu. Đổi lại, bạn được những trang sách mạnh lên mãi mãi. Bạn bè đã mời vẫn ở lại.</p>` +
    `<button class="go" id="tell"></button></div>` +
    `<div class="row sp mt"><h3>Trang sách</h3><span class="row" style="font-weight:900">${PAGE.replace('<svg>', '<svg width="20" height="20">')}<b id="havepages"></b></span></div>` +
    `<div id="talents"></div>` +
    `<h3 class="mt">Cổ vật vĩnh viễn</h3><div class="relic-list" id="relics"></div>` +
    `<h3 class="mt">Tới giờ</h3><dl id="stats" style="margin-top:6px"></dl>`;

  for (const t of TALENTS) {
    const d = document.createElement('div');
    d.className = 'card';
    d.style.gridTemplateColumns = 'minmax(0,1fr) 112px';
    d.innerHTML =
      `<div><div class="nm"></div><small>${esc(t.text)}</small></div>` +
      `<button class="buy" data-talent="${t.id}"><b>${PAGE}<i style="font-style:normal"></i></b></button>`;
    $('talents').append(d);
    tal[t.id] = { nm: d.querySelector('.nm'), buy: d.querySelector('.buy'), cost: d.querySelector('i') };
  }
}

/**
 * Render prestige button, talents, permanent relics, and run statistics.
 * @param {any} s
 */
export function renderBook(s) {
  const p = G.pagesNow(s);
  put($('tell'), p ? `Kể lại, nhận ${p} trang` : `Tới đợt ${TELL_AT} để kể lại (đang ${s.best})`);
  $('tell').disabled = !p;
  put($('havepages'), String(s.pages));

  for (const t of TALENTS) {
    const lv = s.talents[t.id] || 0;
    const c = t.cost * (lv + 1);
    const q = tal[t.id];
    put(q.nm, `${t.name}, bậc ${lv}`);
    put(q.cost, lv >= t.max ? 'Đủ' : String(c));
    q.buy.disabled = lv >= t.max || s.pages < c;
  }

  const relicKey = RELICS.map((r) => (s.relics?.[r.id] ? '1' : '0')).join('');
  if (relicKey !== lastRelicKey) {
    lastRelicKey = relicKey;
    $('relics').innerHTML = RELICS.map((r) => {
      const own = !!s.relics?.[r.id];
      return `<div class="relic${own ? '' : ' locked'}"><b>${esc(r.name)}</b><small>${esc(own ? r.text : r.need)}</small></div>`;
    }).join('');
  }

  const offlinePerHour = G.offlineRate(s) * 3600 * (0.5 + 0.1 * (s.talents.ngu || 0));
  const rows = [
    ['Xa nhất', `đợt ${s.top}`],
    ['Quái đã hạ', short(s.kills)],
    ['Bọ cánh vàng', s.bugs],
    ['Rương đã mở', s.chestsOpened || 0],
    ['Số lần kể lại', s.told],
    ['Vàng khi vắng mặt', `${short(offlinePerHour)} mỗi giờ`],
  ];
  const html = rows.map(([a, c]) => `<div><dt>${a}</dt><dd>${c}</dd></div>`).join('');
  if ($('stats').innerHTML !== html) $('stats').innerHTML = html;
}
