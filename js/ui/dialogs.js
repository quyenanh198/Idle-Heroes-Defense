// Dialogs and transient toast notifications.
import { SLOTS, short } from '../data.js';
import * as G from '../sim.js';
import * as V from '../scene.js';
import * as A from '../sound.js';
import { encodeSave, decodeSave } from '../storage.js';
import { $, esc, put, COIN, hours } from './dom.js';

let toastTimer = 0;

/** @type {(() => void) | null} */
let afterClose = null;
let dialogWired = false;

function ensureDialog() {
  const dlg = $('dlg');
  if (!dialogWired) {
    dialogWired = true;
    dlg.addEventListener('close', () => {
      const fn = afterClose;
      afterClose = null;
      fn?.();
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }
  return dlg;
}

/**
 * Show a temporary status message over the stage.
 * @param {string} message
 */
export function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('on'), 2200);
}

/**
 * Open the modal dialog with HTML content and an optional close callback.
 * @param {string} html
 * @param {(() => void)} [done]
 */
export function ask(html, done) {
  const dlg = ensureDialog();
  afterClose = done || null;
  dlg.innerHTML = `<button class="close" data-close aria-label="Đóng"><svg><use href="#i-x"/></svg></button><div class="stack">${html}</div>`;
  if (!dlg.open) dlg.showModal();
}

export function closeDialog() {
  const dlg = ensureDialog();
  if (dlg.open) dlg.close();
}

/**
 * Open the hero detail and slot placement dialog.
 * @param {string} id
 * @param {{ getState: () => any, refresh: (all?: boolean) => void }} ctx
 */
export function openLook(id, ctx) {
  const s = ctx.getState();
  const h = G.hero(id);
  const lv = s.levels[id] || 0;
  const slot = s.team.indexOf(id);
  const spotNames = ['Mặt tường', 'Tường giữa', 'Lầu phải', 'Lầu trái', 'Tháp cao'];
  const stats = [
    ['Vai trò', h.job + (h.magic ? ', phép' : '')],
    ['Đòn đánh', `${short(G.damage(s, h, Math.max(1, lv)))} mỗi ${G.pace(s, h).toFixed(2).replace('.', ',')} giây`],
    ['Tầm xa', `${String(h.range).replace('.', ',')} bước`],
    [h.skill, `hồi ${Math.round(G.rest(s, h))} giây`],
  ];

  ask(
    `<canvas class="hero-big"></canvas>` +
      `<h2 class="plate">${esc(h.name)}</h2>` +
      `<p class="say">“${esc(h.say)}”</p>` +
      `<dl>${stats.map(([a, c]) => `<div><dt>${esc(a)}</dt><dd>${esc(c)}</dd></div>`).join('')}</dl>` +
      `<p class="note">${esc(h.does)}.</p>` +
      `<p class="note">${h.magic ? 'Phép xuyên giáp tốt, nhưng yếu với ma, nến và Chúa Mơ.' : 'Đòn thường đánh ma tốt, nhưng yếu với ốc, đá và áo giáp.'}</p>` +
      `${
        lv
          ? `<h3 class="title" style="margin:0">Chỗ đứng</h3><div class="spots">${SLOTS.map(
              (_, i) =>
                `<button data-spot="${i}" aria-pressed="${i === slot}"><svg><use href="#i-fort"/></svg>${spotNames[i]}</button>`,
            ).join('')}</div>`
          : ''
      }` +
      `<div class="two">${slot >= 0 ? '<button data-rest>Cho nghỉ</button>' : ''}<button class="go" data-close>Xong</button></div>`,
  );

  const dlg = ensureDialog();
  V.portrait(dlg.querySelector('canvas'), id, true);

  dlg.querySelectorAll('[data-spot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      G.place2(s, id, +btn.dataset.spot);
      afterClose = null;
      openLook(id, ctx);
      ctx.refresh(true);
    });
  });

  dlg.querySelector('[data-rest]')?.addEventListener('click', () => {
    if (s.team.filter(Boolean).length < 2) {
      toast('Phải có ít nhất một người giữ cổng');
      return;
    }
    G.bench(s, slot);
    closeDialog();
    ctx.refresh(true);
  });
}

/**
 * Open the prestige confirmation dialog.
 * @param {{ getState: () => any, onTell: () => void }} ctx
 */
export function openTell(ctx) {
  const s = ctx.getState();
  const p = G.pagesNow(s);
  if (!p) return;
  ask(
    `<h2>Kể lại từ đầu?</h2>` +
      `<p>Bạn nhận <b>${p} trang sách</b>. Vàng, cấp anh hùng, cấp cổng và phép màu sẽ về ban đầu. Anh hùng đã mời và trang sách vẫn giữ.</p>` +
      `<button class="go" id="yes">Kể lại, nhận ${p} trang</button>` +
      `<button data-close>Để sau</button>`,
  );
  $('yes').addEventListener('click', () => {
    ctx.onTell();
    closeDialog();
  });
}

/**
 * Open the settings dialog (mute, UTF-8 export/import, wipe).
 * @param {{ getState: () => any, onImport: (raw: Record<string, any>) => void, onWipe: () => void }} ctx
 */
export function openMenu(ctx) {
  const s = ctx.getState();
  ask(
    `<h2>Cài đặt</h2>` +
      `<button id="snd">${s.mute ? 'Bật âm thanh' : 'Tắt âm thanh'}</button>` +
      `<h3>Mang tiến trình sang máy khác</h3>` +
      `<p class="note">Chép đoạn chữ này, rồi dán vào ô trên máy kia và bấm Dùng đoạn đã dán.</p>` +
      `<textarea id="code" aria-label="Mã tiến trình" spellcheck="false"></textarea>` +
      `<div class="two"><button id="copy">Chép</button><button id="paste">Dùng đoạn đã dán</button></div>` +
      `<button class="danger" id="wipe">Xoá hết, chơi lại từ đầu</button>` +
      `<button class="go" data-close>Xong</button>`,
  );

  const mine = encodeSave(s);
  $('code').value = mine;

  $('snd').addEventListener('click', () => {
    s.mute = !s.mute;
    A.mute(s.mute);
    put($('snd'), s.mute ? 'Bật âm thanh' : 'Tắt âm thanh');
  });

  $('copy').addEventListener('click', async () => {
    $('code').select();
    try {
      await navigator.clipboard.writeText($('code').value);
      put($('copy'), 'Đã chép');
    } catch {
      put($('copy'), 'Hãy tự chép');
    }
  });

  $('paste').addEventListener('click', () => {
    const v = $('code').value.trim();
    if (v === mine) {
      put($('paste'), 'Dán mã khác vào đã');
      return;
    }
    const parsed = decodeSave(v);
    if (!parsed) {
      put($('paste'), 'Mã không đúng');
      return;
    }
    ctx.onImport(parsed);
    closeDialog();
    toast('Đã nhận tiến trình');
  });

  let sure = false;
  $('wipe').addEventListener('click', () => {
    if (!sure) {
      sure = true;
      put($('wipe'), 'Bấm lần nữa để xoá hẳn');
      return;
    }
    ctx.onWipe();
  });
}

/**
 * Show the welcome-back offline earnings dialog.
 * @param {{ sec: number, gold: number }} reward
 * @param {number} maxHours
 */
export function openWelcome(reward, maxHours) {
  const capped = reward.sec >= maxHours * 3600 ? ' (mức tối đa)' : '';
  ask(
    `<h2>Mừng bạn về</h2>` +
      `<p>Cả đội giữ cổng ${hours(reward.sec)}${capped} và nhặt được:</p>` +
      `<div class="big">${COIN}${short(reward.gold)}</div>` +
      `<button class="go" data-close>Cất vào túi</button>`,
    () => A.play('gift'),
  );
}
