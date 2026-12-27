// Dialogs and transient toast notifications.
import { SLOTS, GATE_X, SEEN_X, TARGET_MODES, short } from '../data.js';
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

function slotCoverage(slotX, range) {
  const field = SEEN_X - GATE_X;
  const covered = Math.max(0, Math.min(field, Math.min(slotX + range, SEEN_X) - GATE_X));
  return Math.round((covered / field) * 100);
}

/**
 * Open the hero detail, target priority, and slot range preview dialog.
 * @param {string} id
 * @param {{ getState: () => any, refresh: (all?: boolean) => void }} ctx
 */
export function openLook(id, ctx) {
  const s = ctx.getState();
  const h = G.hero(id);
  const lv = s.levels[id] || 0;
  const slot = s.team.indexOf(id);
  const curTarget = s.targets?.[id] || 'front';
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
      `<p class="note">${h.magic ? 'Phép xuyên giáp tốt, nhưng yếu với sói ma, ma sương, tinh linh sao và hồ ly.' : 'Đòn thường đánh ma tốt, nhưng yếu với ốc, cua, người đá, khối băng và bánh quy.'}</p>` +
      `${
        lv
          ? `<h3 class="title" style="margin:0">Ưu tiên mục tiêu</h3>` +
            `<div class="targets">${TARGET_MODES.map(
              (m) => `<button data-target="${m.id}" aria-pressed="${m.id === curTarget}">${esc(m.name)}</button>`,
            ).join('')}</div>` +
            `<h3 class="title" style="margin:0">Chỗ đứng (% sân phủ)</h3>` +
            `<div class="spots">${SLOTS.map((sl, i) => {
              const pct = slotCoverage(sl.x, h.range);
              return `<button data-spot="${i}" aria-pressed="${i === slot}" class="${pct < 60 ? 'spot-low' : ''}"><svg><use href="#i-fort"/></svg>${spotNames[i]}<small>${pct}%</small></button>`;
            }).join('')}</div>`
          : ''
      }` +
      `<div class="two">${slot >= 0 ? '<button data-rest>Cho nghỉ</button>' : ''}<button class="go" data-close>Xong</button></div>`,
  );

  const dlg = ensureDialog();
  V.portrait(dlg.querySelector('canvas'), id, true);

  dlg.querySelectorAll('[data-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.target;
      s.targets ||= {};
      if (mode === 'front') delete s.targets[id];
      else s.targets[id] = mode;
      afterClose = null;
      openLook(id, ctx);
      ctx.refresh(true);
    });
  });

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
      `<p>Bạn nhận <b>${p} trang sách</b>. Vàng, cấp anh hùng, cấp cổng và phép màu sẽ về ban đầu. Sau khi kể lại, game tự bật tốc độ <b>x5</b> tới khi gặp mốc cũ.</p>` +
      `<button class="go" id="yes">Kể lại, nhận ${p} trang</button>` +
      `<button data-close>Để sau</button>`,
  );
  $('yes').addEventListener('click', () => {
    ctx.onTell();
    closeDialog();
  });
}

/**
 * Open the settings dialog (account status, mute, volume sliders, UTF-8 export/import, wipe).
 * @param {{
 *   getState: () => any,
 *   onImport: (raw: Record<string, any>) => void,
 *   onWipe: () => void,
 *   onSave?: () => void,
 *   getUser?: () => { id: string, username: string, display_name: string } | null,
 *   onSync?: () => Promise<void> | void,
 * }} ctx
 */
export function openMenu(ctx) {
  const s = ctx.getState();
  const user = ctx.getUser?.() ?? null;
  const sfxPct = Math.round((s.sfxVol ?? 0.8) * 100);
  const bgmPct = Math.round((s.bgmVol ?? 0.35) * 100);
  const acctHtml = user
    ? `<div class="acct-box"><div class="row sp"><span>Tài khoản: <b>${esc(user.display_name || user.username)}</b></span></div><button id="sync-now">Đồng bộ ngay</button></div>`
    : `<div class="acct-box"><p class="note">Đang chơi chế độ khách (lưu trên máy này).</p><a class="acct-link" href="/">Đăng nhập Chat để lưu đám mây</a></div>`;
  ask(
    `<h2>Cài đặt</h2>` +
      acctHtml +
      `<button id="snd">${s.mute ? 'Bật âm thanh' : 'Tắt âm thanh'}</button>` +
      `<div class="vol-box">` +
      `<label class="vol-row"><span>Hiệu ứng <b id="sfxval">${sfxPct}%</b></span><input id="sfxvol" type="range" min="0" max="100" value="${sfxPct}"></label>` +
      `<label class="vol-row"><span>Nhạc nền <b id="bgmval">${bgmPct}%</b></span><input id="bgmvol" type="range" min="0" max="100" value="${bgmPct}"></label>` +
      `</div>` +
      `<h3>Mang tiến trình sang máy khác</h3>` +
      `<p class="note">Chép đoạn chữ này, rồi dán vào ô trên máy kia và bấm Dùng đoạn đã dán.</p>` +
      `<textarea id="code" aria-label="Mã tiến trình" spellcheck="false"></textarea>` +
      `<div class="two"><button id="copy">Chép</button><button id="paste">Dùng đoạn đã dán</button></div>` +
      `<button class="danger" id="wipe">Xoá hết, chơi lại từ đầu</button>` +
      `<button class="go" data-close>Xong</button>`,
  );

  const mine = encodeSave(s);
  $('code').value = mine;

  if (user && ctx.onSync) {
    $('sync-now').addEventListener('click', async () => {
      put($('sync-now'), 'Đang đồng bộ…');
      await ctx.onSync?.();
      if ($('sync-now')) put($('sync-now'), 'Đã đồng bộ');
    });
  }

  $('snd').addEventListener('click', () => {
    s.mute = !s.mute;
    A.mute(s.mute);
    put($('snd'), s.mute ? 'Bật âm thanh' : 'Tắt âm thanh');
    ctx.onSave?.();
  });

  const sfxEl = /** @type {HTMLInputElement} */ ($('sfxvol'));
  const bgmEl = /** @type {HTMLInputElement} */ ($('bgmvol'));
  sfxEl.addEventListener('input', () => {
    const pct = +sfxEl.value;
    s.sfxVol = pct / 100;
    put($('sfxval'), `${pct}%`);
    A.setVolumes(s.sfxVol, s.bgmVol);
  });
  sfxEl.addEventListener('change', () => ctx.onSave?.());

  bgmEl.addEventListener('input', () => {
    const pct = +bgmEl.value;
    s.bgmVol = pct / 100;
    put($('bgmval'), `${pct}%`);
    A.setVolumes(s.sfxVol, s.bgmVol);
  });
  bgmEl.addEventListener('change', () => ctx.onSave?.());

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
 * Show a binary choice dialog for guest-to-account import or cloud save conflict.
 * @param {{ title: string, text: string, primaryLabel: string, secondaryLabel: string, onPrimary: () => void, onSecondary: () => void, onClose?: () => void }} opts
 */
export function openAccountChoice(opts) {
  ask(
    `<h2>${esc(opts.title)}</h2>` +
      `<p class="note" style="text-align:center">${esc(opts.text)}</p>` +
      `<button class="go" id="acct-primary">${esc(opts.primaryLabel)}</button>` +
      `<button id="acct-secondary">${esc(opts.secondaryLabel)}</button>`,
    opts.onClose,
  );
  $('acct-primary').addEventListener('click', () => {
    closeDialog();
    opts.onPrimary();
  });
  $('acct-secondary').addEventListener('click', () => {
    closeDialog();
    opts.onSecondary();
  });
}

/**
 * Show the top-20 leaderboard for signed-in Chat users, or a login prompt for guests.
 * @param {{ user: { id: string } | null, fetchLeaderboard: () => Promise<Array<any> | null> }} ctx
 */
export async function openLeaderboard(ctx) {
  if (!ctx.user) {
    ask(
      `<h2>Bảng xếp hạng</h2>` +
        `<p class="note" style="text-align:center">Đăng nhập tài khoản Chat để lưu tiến trình lên đám mây và đua top cùng bạn bè.</p>` +
        `<a class="acct-link" href="/">Đăng nhập Chat</a>` +
        `<button class="go" data-close>Đóng</button>`,
    );
    return;
  }

  ask(`<h2>Bảng xếp hạng</h2><p class="note" style="text-align:center">Đang tải…</p><button class="go" data-close>Đóng</button>`);
  const entries = await ctx.fetchLeaderboard();
  if (!entries) {
    ask(
      `<h2>Bảng xếp hạng</h2>` +
        `<p class="note" style="text-align:center">Chưa tải được bảng xếp hạng. Hãy thử lại sau.</p>` +
        `<button class="go" data-close>Đóng</button>`,
    );
    return;
  }
  const rowsHtml = entries.length
    ? entries
        .map((e, idx) => {
          const name = String(e.display_name || e.username || 'Người chơi');
          const initial = esc(name.slice(0, 1).toUpperCase());
          const avatarUrl = `/api/users/${encodeURIComponent(e.user_id)}/avatar${e.avatar_at ? `?t=${encodeURIComponent(e.avatar_at)}` : ''}`;
          return (
            `<div class="rank-row${e.isMe ? ' me' : ''}">` +
            `<b>#${idx + 1}</b>` +
            `<img class="rank-avatar" src="${avatarUrl}" alt="" data-init="${initial}">` +
            `<span class="rank-name">${esc(name)}</span>` +
            `<span class="rank-score"><b>Đợt ${e.top_wave}</b><small>${e.told} lần kể</small></span>` +
            `</div>`
          );
        })
        .join('')
    : `<p class="note" style="text-align:center">Chưa có ai trên bảng xếp hạng.</p>`;

  ask(`<h2>Bảng xếp hạng</h2><div class="rank-list">${rowsHtml}</div><button class="go" data-close>Đóng</button>`);
  ensureDialog()
    .querySelectorAll('img.rank-avatar')
    .forEach((node) => {
      const img = /** @type {HTMLImageElement} */ (node);
      img.addEventListener('error', () => {
        const badge = document.createElement('span');
        badge.className = 'rank-avatar';
        badge.textContent = img.dataset.init || '?';
        img.replaceWith(badge);
      });
    });
}

/**
 * Show the welcome-back offline earnings dialog with wave push and chests.
 * @param {{ sec: number, gold: number, pushed?: number, fromWave?: number, toWave?: number, chests?: number }} reward
 * @param {number} maxHours
 * @param {() => void} [onOpenChests]
 */
export function openWelcome(reward, maxHours, onOpenChests) {
  const capped = reward.sec >= maxHours * 3600 ? ' (mức tối đa)' : '';
  const pushLine =
    reward.pushed && reward.pushed > 0
      ? `<p class="note" style="text-align:center">Tự đẩy đợt: <b>${reward.fromWave} → ${reward.toWave}</b> (+${reward.pushed} đợt)</p>`
      : '';
  const chestLine =
    reward.chests && reward.chests > 0
      ? `<p class="note" style="text-align:center">Nhận thêm <b>${reward.chests} Rương Cổ Tích</b> (vàng + tăng lực 60 giây/rương).</p>`
      : '';
  const openBtn =
    reward.chests && reward.chests > 0 && onOpenChests
      ? `<button id="open-away-chests">Mở ${reward.chests} rương ngay</button>`
      : '';

  ask(
    `<h2>Mừng bạn về</h2>` +
      `<p>Cả đội giữ cổng ${hours(reward.sec)}${capped} và nhặt được:</p>` +
      `<div class="big">${COIN}${short(reward.gold)}</div>` +
      pushLine +
      chestLine +
      openBtn +
      `<button class="go" data-close>Cất vào túi</button>`,
    () => A.play('gift'),
  );

  if (openBtn) {
    $('open-away-chests').addEventListener('click', () => {
      onOpenChests?.();
      closeDialog();
    });
  }
}
