// Glue: state lifecycle, UI orchestration, loop, sleep detection and cross-tab safety.
import { BOONS, MAX_LEVEL, place, short } from './data.js';
import * as G from './sim.js';
import * as V from './scene.js';
import * as A from './sound.js';
import {
  deviceId,
  loadLocal,
  saveLocal,
  clearLocal,
  checkStorage,
  watchExternalSave,
  storageKeyFor,
  fetchMe,
  fetchCloudSave,
  pushCloudSave,
  fetchLeaderboard,
} from './storage.js';
import { $, put } from './ui/dom.js';
import { toast, openLook, openTell, openMenu, openWelcome, openAccountChoice, openLeaderboard } from './ui/dialogs.js';
import { initTeam, renderTeam, resetTeamPortraits } from './ui/team.js';
import { initGate, renderGate, invalidateGate } from './ui/gate.js';
import { initBook, renderBook } from './ui/book.js';
import { skills, syncCrewButtons, resetCrewButtons, renderHud } from './ui/hud.js';

let s = G.revive(loadLocal());
let b = G.begin(s);
let wiped = false;
let externalLock = false;
let warnedExternal = false;
let warnedStorage = false;
let many = 1;
let tab = 'team';
/** @type {{ id: string, username: string, display_name: string, avatar_at: number | null } | null} */
let currentUser = null;
let cloudRev = 0;
let syncing = false;
let dirty = false;
let conflictOpen = false;

A.mute(s.mute);
A.setVolumes(s.sfxVol, s.bgmVol);
A.setLand(place(s.wave).id);

let lastWall = Date.now();

function save() {
  if (wiped || externalLock) return;
  saveLocal(s, currentUser?.id ?? null);
  dirty = true;
}

/** Load a save. With `away`, the time since it was last played is paid out. */
function loadStateObject(raw, rev = 0, away = false) {
  s = G.revive(raw);
  const playedAt = s.last;
  s.rev = rev;
  cloudRev = rev;
  s.last = Date.now();
  lastWall = s.last;
  b = G.begin(s);
  externalLock = false;
  warnedExternal = false;
  dirty = false;
  A.mute(s.mute);
  A.setVolumes(s.sfxVol, s.bgmVol);
  A.setLand(place(s.wave).id);
  put($('speed'), `x${s.speed}`);
  resetCrewButtons();
  resetTeamPortraits();
  invalidateGate();
  saveLocal(s, currentUser?.id ?? null);
  refresh(true);
  if (away) payAway(playedAt);
}

function payAway(playedAt) {
  s.last = playedAt;
  welcome();
}

function promptConflict(serverSave, serverRev, playedAt = 0) {
  if (conflictOpen || !serverSave) return;
  conflictOpen = true;
  openAccountChoice({
    title: 'Xung đột bản lưu',
    onClose: () => {
      conflictOpen = false; // closed without an answer: the next sync asks again
    },
    text: `Máy này đang ở đợt ${s.top} (${s.told} lần kể). Đám mây đang ở đợt ${serverSave.top || 1} (${serverSave.told || 0} lần kể). Bạn muốn giữ bản nào?`,
    primaryLabel: `Giữ bản đám mây (đợt ${serverSave.top || 1})`,
    secondaryLabel: `Ghi đè bằng bản máy này (đợt ${s.top})`,
    onPrimary: () => {
      conflictOpen = false;
      loadStateObject(serverSave, serverRev, true);
      toast('Đã tải bản lưu từ đám mây');
    },
    onSecondary: () => {
      conflictOpen = false;
      cloudRev = serverRev;
      if (playedAt) payAway(playedAt);
      dirty = true;
      syncCloud({ force: true });
    },
  });
}

async function syncCloud({ force = false, keepalive = false } = {}) {
  if (!currentUser || wiped || externalLock || syncing || (!dirty && !force)) return;
  syncing = true;
  try {
    const res = await pushCloudSave({ ...s, rev: cloudRev }, cloudRev, { keepalive });
    if (res.ok) {
      cloudRev = res.rev ?? cloudRev + 1;
      s.rev = cloudRev;
      dirty = false;
      saveLocal(s, currentUser.id);
    } else if (res.status === 409 && res.serverDevice === deviceId()) {
      cloudRev = res.serverRev ?? cloudRev; // our own earlier save, whose answer got lost: the next sync goes on from it
    } else if (res.status === 409 && res.serverSave) {
      promptConflict(res.serverSave, res.serverRev ?? cloudRev);
    }
  } finally {
    syncing = false;
  }
}

async function initCloud() {
  const user = await fetchMe();
  if (!user) return;
  const cloud = await fetchCloudSave();
  // Only now: an autosave during the request would put the guest's game under this account.
  currentUser = user;
  const userLocal = loadLocal(user.id);

  if (cloud?.save && userLocal) {
    const localRev = Number(userLocal.rev) || 0;
    if (cloud.rev !== localRev && cloud.device !== deviceId()) {
      loadStateObject(userLocal, localRev);
      promptConflict(cloud.save, cloud.rev, G.revive(userLocal).last);
      return;
    }
    // This device made the cloud copy, and has saved here every few seconds since: the local one is newer.
    loadStateObject(userLocal, cloud.rev, true);
    dirty = true;
    await syncCloud({ force: true });
    return;
  }
  if (cloud?.save) {
    loadStateObject(cloud.save, cloud.rev, true);
    return;
  }
  if (userLocal) {
    loadStateObject(userLocal, Number(userLocal.rev) || 0, true);
    dirty = true;
    await syncCloud({ force: true });
    return;
  }
  // Signed in for the first time on this device with no cloud save yet.
  if (s.top > 1 || s.kills > 0) {
    openAccountChoice({
      title: 'Liên kết tiến trình khách?',
      text: `Phát hiện bản lưu khách ở đợt ${s.top} trên máy này. Bạn có muốn chép sang tài khoản ${user.display_name || user.username} không?`,
      primaryLabel: 'Mang vào tài khoản Chat',
      secondaryLabel: 'Bắt đầu mới trên tài khoản',
      onPrimary: () => {
        saveLocal(s, user.id);
        cloudRev = 0;
        dirty = true;
        syncCloud({ force: true });
        toast('Đã chuyển tiến trình sang tài khoản Chat');
      },
      onSecondary: () => {
        loadStateObject(G.fresh(), 0);
        dirty = true;
        syncCloud({ force: true });
      },
    });
  } else {
    saveLocal(s, user.id);
    dirty = true;
  }
}

function storageCheck() {
  if (!checkStorage() && !warnedStorage) {
    toast('Trình duyệt chặn lưu, đóng trang là mất tiến trình');
    warnedStorage = true;
  }
}

const count = (cost, maxN = MAX_LEVEL) => (many === 0 ? G.most(cost, s.gold, maxN) : Math.min(many, maxN));

function refresh(all = false) {
  syncCrewButtons(s);
  renderHud(s, b);
  if (all || tab === 'team') renderTeam(s, count);
  if (all || tab === 'gate') renderGate(s, count);
  if (all || tab === 'book') renderBook(s);
}

function applyImported(raw) {
  loadStateObject(raw, cloudRev);
  dirty = true;
  syncCloud({ force: true });
}

function handleTell() {
  G.tell(s);
  b = G.begin(s);
  put($('speed'), `x${s.speed}`);
  invalidateGate();
  resetCrewButtons();
  save();
  syncCloud();
  A.play('gift');
  toast('Tăng tốc x5 để lướt nhanh qua các đợt cũ');
  document.querySelector('[data-tab=book]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function handleWipe() {
  wiped = true;
  clearLocal(currentUser?.id ?? null);
  location.reload();
}

function openChestBatch(how) {
  const qty = how === 'all' ? s.chests : 1;
  const r = G.openChests(s, qty);
  if (!r.opened) return;
  A.play('gift');
  const relicNote = r.newRelics?.length ? ` • Cổ vật: ${r.newRelics.map((x) => x.name).join(', ')}` : '';
  toast(`Mở ${r.opened} rương: +${short(r.gold)} vàng & +${r.buffAdded}s tăng lực${relicNote}`);
  save();
  syncCloud();
  refresh(true);
}

function welcome() {
  const reward = G.away(s);
  lastWall = Date.now();
  s.last = lastWall;
  if (!reward || (reward.gold < 1 && !reward.pushed && !reward.chests)) return;
  G.applyAway(s, reward);
  if (reward.pushed > 0) {
    b = G.begin(s);
  }
  if (reward.sec > 300 || reward.chests > 0 || reward.pushed > 0) {
    openWelcome(reward, G.awayHours(s), () => openChestBatch('all'));
  }
  save();
  refresh(true);
}

// Initialize tab templates once.
initTeam();
initGate();
initBook();

// ---------- input ----------

document.addEventListener('pointerdown', A.wake, { passive: true });
document.addEventListener('keydown', A.wake);

document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const q = /** @type {HTMLButtonElement | null} */ (target?.closest('button') || null);
  if (!q) return;

  const d = q.dataset;
  const got = (ok) => {
    A.play(ok ? 'buy' : 'deny');
    refresh(true);
  };

  if (d.close !== undefined) {
    $('dlg').close();
  } else if (d.many !== undefined) {
    many = +d.many;
    document.querySelectorAll('[data-many]').forEach((x) => x.setAttribute('aria-pressed', String(x === q)));
    refresh(true);
  } else if (d.chest !== undefined) {
    openChestBatch(d.chest);
  } else if (d.buy) {
    const h = G.hero(d.buy);
    const lv = s.levels[h.id] || 0;
    const was = G.stars(lv);
    const qty = lv ? count((n) => G.heroCost(h, lv, n), Math.max(1, MAX_LEVEL - lv)) : 1;
    const ok = G.buyHero(s, h.id, qty);
    got(ok);
    if (ok && !lv) {
      A.play('gift');
      toast(`${h.name} đã về đội`);
    } else if (ok && G.stars(s.levels[h.id]) > was) {
      A.play('gift');
      toast(`${h.name} mạnh gấp đôi!`);
    }
  } else if (q.id === 'buygate') {
    const was = G.gateMax(s);
    const ok = G.buyGate(s, count((n) => G.gateCost(s.gate, n), Math.max(1, MAX_LEVEL - s.gate)));
    if (ok) b.gate += G.gateMax(s) - was;
    got(ok);
  } else if (d.gift) {
    if (G.takeBoon(s, d.gift)) {
      A.play('gift');
      toast(BOONS.find((x) => x.id === d.gift).name);
    }
    refresh(true);
  } else if (d.talent) {
    got(G.buyTalent(s, d.talent));
  } else if (d.look) {
    openLook(d.look, { getState: () => s, refresh });
  } else if (d.cast) {
    if (!G.cast(s, b, d.cast)) A.play('deny');
    refresh();
  } else if (d.tab) {
    tab = d.tab;
    for (const t of ['team', 'gate', 'book']) $(`t-${t}`).hidden = t !== tab;
    document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-current', String(x === q)));
    $('pages-wrap').scrollTop = 0;
    refresh(true);
  } else if (q.id === 'auto') {
    s.auto = !s.auto;
    q.setAttribute('aria-pressed', String(s.auto));
    toast(s.auto ? 'Chiêu tự dùng khi hồi xong' : 'Bạn tự bấm chiêu');
  } else if (q.id === 'autoup') {
    s.autoUp = !s.autoUp;
    q.setAttribute('aria-pressed', String(s.autoUp));
    toast(s.autoUp ? 'Tự nâng tướng đang ra trận' : 'Tắt tự nâng tướng');
  } else if (q.id === 'speed') {
    const sp = G.nextSpeed(s);
    put(q, `x${sp}`);
  } else if (q.id === 'task') {
    const gold = G.claimTask(s);
    if (gold) {
      A.play('gift');
      toast(`+${short(gold)} vàng`);
      refresh(true);
    }
  } else if (q.id === 'tell') {
    openTell({ getState: () => s, onTell: handleTell });
  } else if (q.id === 'rank') {
    openLeaderboard({ user: currentUser, fetchLeaderboard });
  } else if (q.id === 'menu') {
    openMenu({
      getState: () => s,
      onImport: applyImported,
      onWipe: handleWipe,
      onSave: save,
      getUser: () => currentUser,
      onSync: () => syncCloud({ force: true }),
    });
  }
});

$('cv').addEventListener('pointerdown', (e) => {
  const [x, y] = V.toWorld(e.clientX, e.clientY);
  if (b.bug && Math.hypot(b.bug.x - x, b.bug.y - y) < 1.5) {
    const at = [b.bug.x, b.bug.y];
    const r = G.tapBug(s, b);
    V.say(at[0], at[1], r.rush ? 'Cả đội đánh nhanh gấp đôi!' : `+${short(r.gold)}`, '#f2b33d', 0.7);
    A.play('gift');
    return;
  }
  if (G.tapFoe(s, b, x, y)) A.play('apple');
});

addEventListener('keydown', (e) => {
  if ($('dlg').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const target = e.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return;
  }
  const n = +e.key;
  if (n >= 1 && n <= 5 && skills[n - 1]) {
    G.cast(s, b, skills[n - 1].id);
    return;
  }
  const key = e.key.toLowerCase();
  if (key === 's') {
    const sp = G.nextSpeed(s);
    put($('speed'), `x${sp}`);
  } else if (key === 'a') {
    $('auto').click();
  } else if (key === 'u') {
    $('autoup').click();
  } else if (key === 'q') {
    document.querySelector('[data-tab=team]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  } else if (key === 'w') {
    document.querySelector('[data-tab=gate]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  } else if (key === 'e') {
    document.querySelector('[data-tab=book]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
});

// ---------- lifecycle & cross-tab sync ----------

watchExternalSave(
  () => {
    externalLock = true;
    if (!warnedExternal) {
      warnedExternal = true;
      toast('Đã có bản lưu mới ở tab khác — hãy tải lại trang để tránh ghi đè');
    }
  },
  () => storageKeyFor(currentUser?.id ?? null),
);

document.addEventListener('visibilitychange', () => {
  A.setPaused(document.hidden);
  if (document.hidden) {
    save();
    syncCloud({ keepalive: true });
  } else {
    welcome();
  }
});
addEventListener('pagehide', () => {
  save();
  syncCloud({ keepalive: true });
});
setInterval(() => {
  if (document.hidden) return;
  if (Date.now() - lastWall > 60_000) {
    welcome();
    return;
  }
  lastWall = Date.now();
  save();
}, 5000);
setInterval(() => {
  if (!document.hidden && currentUser && dirty && !externalLock) {
    syncCloud();
  }
}, 15_000);

// ---------- boot & loop ----------

V.setup($('cv'));
try {
  await V.load();
} catch (err) {
  $('load').textContent = 'Không tải được hình. Hãy mở lại trang.';
  throw err;
}
$('load').remove();

let lastW = 0;
let lastH = 0;
function onResize(entries) {
  const rect = entries?.[0]?.contentRect ?? $('stage').getBoundingClientRect();
  if (Math.abs(rect.width - lastW) <= 1 && Math.abs(rect.height - lastH) <= 1) return;
  lastW = rect.width;
  lastH = rect.height;
  V.fit();
  resetTeamPortraits();
  refresh(true);
}

new ResizeObserver(onResize).observe($('stage'));
put($('speed'), `x${s.speed}`);
onResize();
storageCheck();
welcome();
initCloud();

if (
  typeof location !== 'undefined' &&
  location.protocol.startsWith('http') &&
  !globalThis.ART &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

let was = performance.now();
let slow = 0;

function frame(now) {
  requestAnimationFrame(frame);

  const nowWall = Date.now();
  if (nowWall - lastWall > 60_000) {
    welcome();
    was = now;
    return;
  }
  lastWall = nowWall;

  const real = Math.min(0.1, (now - was) / 1000);
  was = now;
  G.tickReal(s, real);

  let left = real * s.speed;
  while (left > 1e-4) {
    const dt = Math.min(1 / 30, left);
    left -= dt;
    G.step(s, b, dt);
    if (b.ev.length) {
      for (const ev of b.ev) {
        if (ev.k === 'wave') {
          A.setLand(place(ev.n).id);
        } else if (ev.k === 'speedDrop') {
          put($('speed'), `x${ev.to}`);
          toast(`Đã tới mốc xa nhất — hạ tốc về x${ev.to}`);
        } else if (ev.k === 'star') {
          const h = G.hero(ev.id);
          if (h) toast(`${h.name} mạnh gấp đôi!`);
        } else if (ev.k === 'relic') {
          A.play('gift');
          toast(`Mở khoá cổ vật: ${ev.name}`);
          save();
          syncCloud();
        }
      }
      V.hear(s, b);
      A.hear(b.ev);
      b.ev.length = 0;
    }
  }

  V.draw(s, b, real * s.speed, real);
  if ((slow += real) > 0.12) {
    slow = 0;
    refresh();
  }
}

requestAnimationFrame(frame);

/** @type {any} */ (window).game = {
  get s() {
    return s;
  },
  get b() {
    return b;
  },
  G,
  refresh,
  load(o) {
    s = G.revive({ ...G.fresh(), ...o });
    b = G.begin(s);
    put($('speed'), `x${s.speed}`);
    resetCrewButtons();
    resetTeamPortraits();
    invalidateGate();
    refresh(true);
  },
};
