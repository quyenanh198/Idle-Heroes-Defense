// Glue: state lifecycle, UI orchestration, loop, sleep detection and cross-tab safety.
import { BOONS, MAX_LEVEL, place, short } from './data.js';
import * as G from './sim.js';
import * as V from './scene.js';
import * as A from './sound.js';
import { loadLocal, saveLocal, clearLocal, checkStorage, watchExternalSave } from './storage.js';
import { $, put } from './ui/dom.js';
import { toast, openLook, openTell, openMenu, openWelcome } from './ui/dialogs.js';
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

A.mute(s.mute);
A.setVolumes(s.sfxVol, s.bgmVol);
A.setLand(place(s.wave).id);

let lastWall = Date.now();

function save() {
  if (wiped || externalLock) return;
  saveLocal(s);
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
  s = G.revive(raw);
  s.last = Date.now();
  lastWall = s.last;
  b = G.begin(s);
  externalLock = false;
  warnedExternal = false;
  A.mute(s.mute);
  A.setVolumes(s.sfxVol, s.bgmVol);
  A.setLand(place(s.wave).id);
  put($('speed'), `x${s.speed}`);
  resetCrewButtons();
  resetTeamPortraits();
  invalidateGate();
  save();
  refresh(true);
}

function handleTell() {
  G.tell(s);
  b = G.begin(s);
  put($('speed'), `x${s.speed}`);
  invalidateGate();
  resetCrewButtons();
  save();
  A.play('gift');
  toast('Tăng tốc x5 để lướt nhanh qua các đợt cũ');
  document.querySelector('[data-tab=book]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function handleWipe() {
  wiped = true;
  clearLocal();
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
    A.play(ok ? 'buy' : 'no');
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
    if (!G.cast(s, b, d.cast)) A.play('no');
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
  } else if (q.id === 'menu') {
    openMenu({ getState: () => s, onImport: applyImported, onWipe: handleWipe, onSave: save });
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

watchExternalSave(() => {
  externalLock = true;
  if (!warnedExternal) {
    warnedExternal = true;
    toast('Đã có bản lưu mới ở tab khác — hãy tải lại trang để tránh ghi đè');
  }
});

document.addEventListener('visibilitychange', () => {
  A.setPaused(document.hidden);
  if (document.hidden) save();
  else welcome();
});
addEventListener('pagehide', save);
setInterval(() => {
  if (document.hidden) return;
  if (Date.now() - lastWall > 60_000) {
    welcome();
    return;
  }
  lastWall = Date.now();
  save();
}, 5000);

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
