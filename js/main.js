// Glue: the save, the clock, the buttons.
import { HEROES, BOONS, TALENTS, SLOTS, TELL_AT, place, isBoss, short } from './data.js';
import * as G from './sim.js';
import * as V from './scene.js';
import * as A from './sound.js';
const $ = (id) => document.getElementById(id), KEY = 'cong-co-tich-1', esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), COIN = '<svg><use href="#i-coin"/></svg>', PAGE = '<svg><use href="#i-page"/></svg>';
const put = (el, t) => { if (el.textContent !== t) el.textContent = t; }, width = (el, k) => { el.style.width = `${Math.max(0, Math.min(1, k)) * 100}%`; };

// ---------- save ----------
let raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage closed or broken: start fresh */ }
let s = G.revive(raw), b = G.begin(s), wiped = false; A.mute(s.mute);
function save() { if (wiped) return; s.last = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: play without saving */ } }
let warned = false; function storageCheck() { try { localStorage.setItem(`${KEY}?`, '1'); localStorage.removeItem(`${KEY}?`); } catch { if (!warned) toast('Trình duyệt chặn lưu, đóng trang là mất tiến trình'); warned = true; } }

// ---------- words on screen ----------
let toastT; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2200); }
const dlg = $('dlg'); let after = null; function ask(html, done) { after = done || null; dlg.innerHTML = `<button class="close" data-close aria-label="Đóng"><svg><use href="#i-x"/></svg></button><div class="stack">${html}</div>`; if (!dlg.open) dlg.showModal(); } dlg.addEventListener('close', () => { const f = after; after = null; f?.(); }); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
const hours = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60; return h ? `${h} giờ ${m} phút` : `${m} phút`; };

// ---------- team tab ----------
let many = 1, tab = 'team'; const cards = {}, count = (cost) => (many === 0 ? G.most(cost, s.gold) : many);
$('t-team').innerHTML = `<div class="row sp"><h3 id="force"></h3><div class="buys" role="group" aria-label="Mua mỗi lần">${[[1, 'x1'], [10, 'x10'], [0, 'Tối đa']].map(([n, t]) => `<button data-many="${n}" aria-pressed="${n === 1}">${t}</button>`).join('')}</div></div><div id="cards"></div>`;
for (const h of HEROES) { const d = document.createElement('div'); d.className = 'card'; d.innerHTML = `<button class="face" data-look="${h.id}" aria-label="Xem ${esc(h.name)}"><canvas></canvas><span class="tag"></span></button><div><div class="nm">${esc(h.name)}</div><small></small><i class="bar"><em></em></i></div><button class="buy" data-buy="${h.id}"><span></span><b>${COIN}<i style="font-style:normal"></i></b></button>`; $('cards').append(d); const q = (x) => d.querySelector(x); cards[h.id] = { d, face: q('.face'), tag: q('.tag'), info: q('small'), bar: q('.bar'), fill: q('.bar em'), buy: q('.buy'), what: q('.buy span'), cost: q('.buy b i') }; }
function team() {
  put($('force'), `Sức mạnh ${short(G.dps(s))}/giây`); let hidden = 0;
  for (const h of HEROES) {
    const c = cards[h.id], lv = s.levels[h.id] || 0; if (!lv && s.top < h.wave && ++hidden > 2) { c.d.hidden = true; continue; } c.d.hidden = false; c.d.classList.toggle('lock', !lv); const slot = s.team.indexOf(h.id); c.face.classList.toggle('out', slot < 0); c.bar.hidden = !lv;
    if (!lv) { const open = s.top >= h.wave; put(c.tag, ''); put(c.info, open ? `${h.job}. ${h.skill}: ${h.does.toLowerCase()}` : `Gặp ở đợt ${h.wave}`); put(c.what, open ? 'Mời về đội' : 'Chưa gặp'); put(c.cost, short(h.price)); c.buy.disabled = !open || s.gold < h.price; continue; }
    const cost = (n) => G.heroCost(h, lv, n), n = count(cost), star = G.nextStar(lv), from = lv < 10 ? 0 : lv < 25 ? 10 : star - 25; put(c.tag, slot < 0 ? 'Nghỉ' : `Cấp ${lv}`); put(c.info, `${slot < 0 ? `Cấp ${lv}. ` : ''}Đòn ${short(G.damage(s, h))}, cấp ${star} mạnh x2`); width(c.fill, (lv - from) / (star - from)); put(c.what, `+${n} cấp`); put(c.cost, short(cost(n))); c.buy.disabled = s.gold < cost(n);
  }
}
function look(id) {
  const h = G.hero(id), lv = s.levels[id] || 0, slot = s.team.indexOf(id), SPOT = ['Mặt tường', 'Tường giữa', 'Lầu phải', 'Lầu trái', 'Tháp cao'];
  ask(`<canvas class="hero-big"></canvas><h2 class="plate">${esc(h.name)}</h2><p class="say">“${esc(h.say)}”</p><dl>${[['Vai trò', h.job + (h.magic ? ', phép' : '')], ['Đòn đánh', `${short(G.damage(s, h, Math.max(1, lv)))} mỗi ${G.pace(s, h).toFixed(2).replace('.', ',')} giây`], ['Tầm xa', `${String(h.range).replace('.', ',')} bước`], [h.skill, `hồi ${Math.round(G.rest(s, h))} giây`]].map(([a, c]) => `<div><dt>${esc(a)}</dt><dd>${esc(c)}</dd></div>`).join('')}</dl><p class="note">${esc(h.does)}.</p>
  <p class="note">${h.magic ? 'Phép xuyên giáp tốt, nhưng yếu với ma, nến và Chúa Mơ.' : 'Đòn thường đánh ma tốt, nhưng yếu với ốc, đá và áo giáp.'}</p>${lv ? `<h3 class="title" style="margin:0">Chỗ đứng</h3><div class="spots">${SLOTS.map((_, i) => `<button data-spot="${i}" aria-pressed="${i === slot}"><svg><use href="#i-fort"/></svg>${SPOT[i]}</button>`).join('')}</div>` : ''}<div class="two">${slot >= 0 ? '<button data-rest>Cho nghỉ</button>' : ''}<button class="go" data-close>Xong</button></div>`); V.portrait(dlg.querySelector('canvas'), id, true);
  dlg.querySelectorAll('[data-spot]').forEach((x) => x.addEventListener('click', () => { G.place2(s, id, +x.dataset.spot); after = null; look(id); refresh(true); })); dlg.querySelector('[data-rest]')?.addEventListener('click', () => { if (s.team.filter(Boolean).length < 2) return toast('Phải có ít nhất một người giữ cổng'); G.bench(s, slot); dlg.close(); refresh(true); });
}
// ---------- gate and gifts tab ----------
$('t-gate').innerHTML = `<div id="offer"></div><div class="row sp"><h3>Cánh cổng</h3><span class="note" id="gatelv"></span></div><div class="card" style="grid-template-columns:minmax(0,1fr) 128px"><div><div class="nm" id="gatenow"></div><small>Cổng đầy máu lại ở đầu mỗi đợt. Cổng đổ thì lùi một đợt rồi đánh tiếp.</small></div><button class="buy" id="buygate"><span></span><b>${COIN}<i style="font-style:normal"></i></b></button></div><h3 class="mt">Phép màu đang có</h3><p class="note" id="nogift">Hạ trùm ở mỗi đợt thứ 10 để chọn một trong ba phép. Phép giữ tới khi kể lại câu chuyện.</p><div class="chips" id="boons"></div>`;
let offerKey = ''; const GIFT = (id) => (['cu', 'trum', 'banh'].includes(id) ? `<img src="${V.src(`phep-${id}`)}" alt="">` : '<div class="medal"><svg><use href="#i-lotus"/></svg></div>');
function gate() {
  const n = count((k) => G.gateCost(s.gate, k)), c = G.gateCost(s.gate, n), q = $('buygate'); put($('gatelv'), `Cấp ${s.gate}`); put($('gatenow'), `Chịu được ${short(G.gateMax(s))}, lên ${short(G.gateMax(s, s.gate + n))}`); put(q.querySelector('span'), `+${n} cấp`); put(q.querySelector('i'), short(c)); q.disabled = s.gold < c;
  const key = `${s.offer}|${JSON.stringify(s.boons)}|${s.told}`; if (key === offerKey) return; offerKey = key; $('offer').innerHTML = s.offer ? `<h3 class="title">Chọn một phép màu${s.offer > 1 ? ` (còn ${s.offer} lượt)` : ''}</h3><div class="gifts">${G.offers(s).map((x) => `<button class="gift" data-gift="${x.id}">${GIFT(x.id)}<div><b>${esc(x.name)}</b><span>${esc(x.text)}</span></div></button>`).join('')}</div>` : '';
  const own = BOONS.filter((x) => s.boons[x.id]); $('nogift').hidden = own.length > 0; $('boons').innerHTML = own.map((x) => `<span>${esc(x.name)} x${s.boons[x.id]}: ${esc(x.text)}</span>`).join('');
}
// ---------- story tab ----------
$('t-book').innerHTML = `<div class="tell"><h2>Ngày xửa ngày xưa…</h2><p>Kể lại câu chuyện từ đầu: vàng, cấp và phép màu trở về ban đầu. Đổi lại, bạn được những trang sách mạnh lên mãi mãi. Bạn bè đã mời vẫn ở lại.</p><button class="go" id="tell"></button></div><div class="row sp mt"><h3>Trang sách</h3><span class="row" style="font-weight:900">${PAGE.replace('<svg>', '<svg width="20" height="20">')}<b id="havepages"></b></span></div><div id="talents"></div><h3 class="mt">Tới giờ</h3><dl id="stats" style="margin-top:6px"></dl>`;
const tal = {}; for (const t of TALENTS) { const d = document.createElement('div'); d.className = 'card'; d.style.gridTemplateColumns = 'minmax(0,1fr) 112px'; d.innerHTML = `<div><div class="nm"></div><small>${esc(t.text)}</small></div><button class="buy" data-talent="${t.id}"><b>${PAGE}<i style="font-style:normal"></i></b></button>`; $('talents').append(d); tal[t.id] = { nm: d.querySelector('.nm'), buy: d.querySelector('.buy'), cost: d.querySelector('i') }; }
function book() {
  const p = G.pagesNow(s); put($('tell'), p ? `Kể lại, nhận ${p} trang` : `Tới đợt ${TELL_AT} để kể lại (đang ${s.best})`); $('tell').disabled = !p; put($('havepages'), String(s.pages));
  for (const t of TALENTS) { const lv = s.talents[t.id] || 0, c = t.cost * (lv + 1), q = tal[t.id]; put(q.nm, `${t.name}, bậc ${lv}`); put(q.cost, lv >= t.max ? 'Đủ' : String(c)); q.buy.disabled = lv >= t.max || s.pages < c; }
  const rows = [['Xa nhất', `đợt ${s.top}`], ['Quái đã hạ', short(s.kills)], ['Bọ cánh vàng', s.bugs], ['Số lần kể lại', s.told], ['Vàng khi vắng mặt', `${short(s.rate * 3600 * (0.5 + 0.1 * (s.talents.ngu || 0)))} mỗi giờ`]], html = rows.map(([a, c]) => `<div><dt>${a}</dt><dd>${c}</dd></div>`).join(''); if ($('stats').innerHTML !== html) $('stats').innerHTML = html;
}
// ---------- over the fight ----------
const skills = []; let crew = ''; function crewButtons() { const key = s.team.join(); if (key === crew) return; crew = key; const w = $('skills'); w.innerHTML = ''; skills.length = 0; s.team.forEach((id) => { if (!id) return; const h = G.hero(id), q = document.createElement('button'); q.className = 'skill'; q.dataset.cast = id; q.setAttribute('aria-label', `${h.skill}: ${h.does}`); q.innerHTML = '<canvas></canvas><i></i><b></b>'; w.append(q); V.portrait(q.firstChild, id); skills.push({ id, q, i: q.children[1], b: q.children[2] }); }); const a = document.createElement('button'); a.id = 'auto'; a.innerHTML = '<svg><use href="#i-auto"/></svg><span>Tự động</span>'; a.setAttribute('aria-pressed', s.auto); w.append(a); }
function hud() {
  put($('gold'), short(s.gold)); $('pagebox').hidden = !s.pagesAll; put($('pages'), short(s.pages)); put($('land'), place(s.wave).name); put($('wave'), isBoss(s.wave) ? `Đợt ${s.wave}: Trùm` : `Đợt ${s.wave}`); width($('prog'), b.total ? b.gone / b.total : 0); const f = b.boss && !b.boss.dead ? b.boss : null; $('boss').hidden = !f; if (f) { put($('bossname'), f.boss.name + (f.shell > 0 ? ' (thu mai)' : '')); width($('bosshp'), f.hp / f.max); }
  const k = b.gate / G.gateMax(s); width($('gatehp'), k); $('gatebox').classList.toggle('low', k < 0.35); for (const q of skills) { const left = b.ready[q.id], full = G.rest(s, G.hero(q.id)); q.q.classList.toggle('ok', left <= 0); q.i.style.setProperty('--k', `${Math.max(0, 1 - left / full) * 100}%`); put(q.b, left > 0 ? String(Math.ceil(left)) : ''); }
  $('dot-gate').hidden = !s.offer; $('dot-book').hidden = !(G.pagesNow(s) >= Math.max(3, s.pagesAll * 0.3) || TALENTS.some((t) => (s.talents[t.id] || 0) < t.max && s.pages >= t.cost * ((s.talents[t.id] || 0) + 1)));
  const t = G.taskState(s), e = $('task'); e.hidden = !t; if (t) { put($('tasktext'), t.text); put($('taskgo'), t.done ? `+${short(t.gold)} vàng` : `${short(t.have)}/${short(t.need)}`); e.classList.toggle('done', t.done); }
}
function refresh(all) { crewButtons(); hud(); if (all || tab === 'team') team(); if (all || tab === 'gate') gate(); if (all || tab === 'book') book(); }

// ---------- buttons ----------
document.addEventListener('pointerdown', A.wake, { passive: true }); document.addEventListener('keydown', A.wake);
document.addEventListener('click', (e) => {
  const q = e.target.closest('button'); if (!q) return; const d = q.dataset, got = (ok) => { A.play(ok ? 'buy' : 'no'); refresh(true); };
  if (d.close !== undefined) dlg.close(); else if (d.many !== undefined) { many = +d.many; document.querySelectorAll('[data-many]').forEach((x) => x.setAttribute('aria-pressed', x === q)); refresh(true); }
  else if (d.buy) { const h = G.hero(d.buy), lv = s.levels[h.id] || 0, was = G.stars(lv), ok = G.buyHero(s, h.id, lv ? count((n) => G.heroCost(h, lv, n)) : 1); got(ok); if (ok && !lv) { A.play('gift'); toast(`${h.name} đã về đội`); } else if (ok && G.stars(s.levels[h.id]) > was) { A.play('gift'); toast(`${h.name} mạnh gấp đôi!`); } }
  else if (q.id === 'buygate') { const was = G.gateMax(s), ok = G.buyGate(s, count((n) => G.gateCost(s.gate, n))); if (ok) b.gate += G.gateMax(s) - was; got(ok); } else if (d.gift) { if (G.takeBoon(s, d.gift)) { A.play('gift'); toast(BOONS.find((x) => x.id === d.gift).name); } refresh(true); } else if (d.talent) got(G.buyTalent(s, d.talent)); else if (d.look) look(d.look); else if (d.cast) { if (!G.cast(s, b, d.cast)) A.play('no'); refresh(); }
  else if (d.tab) { tab = d.tab; for (const t of ['team', 'gate', 'book']) $(`t-${t}`).hidden = t !== tab; document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-current', x === q)); $('pages-wrap').scrollTop = 0; refresh(true); } else if (q.id === 'auto') { s.auto = !s.auto; q.setAttribute('aria-pressed', s.auto); toast(s.auto ? 'Chiêu tự dùng khi hồi xong' : 'Bạn tự bấm chiêu'); } else if (q.id === 'speed') { s.speed = s.speed === 1 ? 2 : 1; put(q, `x${s.speed}`); }
  else if (q.id === 'task') { const n = G.claimTask(s); if (n) { A.play('gift'); toast(`+${short(n)} vàng`); refresh(true); } } else if (q.id === 'tell') tellAgain(); else if (q.id === 'menu') menu();
});
$('cv').addEventListener('pointerdown', (e) => { const [x, y] = V.toWorld(e.clientX, e.clientY); if (b.bug && Math.hypot(b.bug.x - x, b.bug.y - y) < 1.5) { const at = [b.bug.x, b.bug.y], r = G.tapBug(s, b); V.say(...at, r.rush ? 'Cả đội đánh nhanh gấp đôi!' : `+${short(r.gold)}`, '#f2b33d', 0.7); A.play('gift'); return; } if (G.tapFoe(s, b, x, y)) A.play('apple'); });
addEventListener('keydown', (e) => { if (dlg.open || e.ctrlKey || e.metaKey) return; const n = +e.key; if (n >= 1 && n <= 5 && skills[n - 1]) G.cast(s, b, skills[n - 1].id); });
function tellAgain() { const p = G.pagesNow(s); if (!p) return; ask(`<h2>Kể lại từ đầu?</h2><p>Bạn nhận <b>${p} trang sách</b>. Vàng, cấp anh hùng, cấp cổng và phép màu sẽ về ban đầu. Anh hùng đã mời và trang sách vẫn giữ.</p><button class="go" id="yes">Kể lại, nhận ${p} trang</button><button data-close>Để sau</button>`); $('yes').addEventListener('click', () => { G.tell(s); b = G.begin(s); save(); dlg.close(); A.play('gift'); toast('Ngày xửa ngày xưa…'); document.querySelector('[data-tab=book]').click(); }); }
function menu() {
  ask(`<h2>Cài đặt</h2><button id="snd">${s.mute ? 'Bật âm thanh' : 'Tắt âm thanh'}</button><h3>Mang tiến trình sang máy khác</h3><p class="note">Chép đoạn chữ này, rồi dán vào ô trên máy kia và bấm Dùng đoạn đã dán.</p><textarea id="code" aria-label="Mã tiến trình" spellcheck="false"></textarea><div class="two"><button id="copy">Chép</button><button id="paste">Dùng đoạn đã dán</button></div><button class="danger" id="wipe">Xoá hết, chơi lại từ đầu</button><button class="go" data-close>Xong</button>`);
  const mine = btoa(JSON.stringify(s)); $('code').value = mine; $('snd').addEventListener('click', () => { s.mute = !s.mute; A.mute(s.mute); put($('snd'), s.mute ? 'Bật âm thanh' : 'Tắt âm thanh'); });
  $('copy').addEventListener('click', async () => { $('code').select(); try { await navigator.clipboard.writeText($('code').value); put($('copy'), 'Đã chép'); } catch { put($('copy'), 'Hãy tự chép'); } });
  $('paste').addEventListener('click', () => { const v = $('code').value.trim(); if (v === mine) return put($('paste'), 'Dán mã khác vào đã'); let o; try { o = JSON.parse(atob(v)); if (o?.v !== 1 || !o.levels) throw 0; } catch { return put($('paste'), 'Mã không đúng'); } s = G.revive(o); s.last = Date.now(); b = G.begin(s); A.mute(s.mute); crew = ''; offerKey = '-'; save(); dlg.close(); refresh(true); toast('Đã nhận tiến trình'); });
  let sure = false; $('wipe').addEventListener('click', () => { if (!sure) { sure = true; return put($('wipe'), 'Bấm lần nữa để xoá hẳn'); } wiped = true; try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } location.reload(); });
}

// ---------- time ----------
function welcome() { const a = G.away(s); s.last = Date.now(); if (!a || a.gold < 1) return; s.gold += a.gold; if (a.sec > 300) ask(`<h2>Mừng bạn về</h2><p>Cả đội giữ cổng ${hours(a.sec)}${a.sec >= G.awayHours(s) * 3600 ? ' (mức tối đa)' : ''} và nhặt được:</p><div class="big">${COIN}${short(a.gold)}</div><button class="go" data-close>Cất vào túi</button>`, () => A.play('gift')); save(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else welcome(); }); addEventListener('pagehide', save); setInterval(() => { if (!document.hidden) save(); }, 5000);
V.setup($('cv')); try { await V.load(); } catch (e) { $('load').textContent = 'Không tải được hình. Hãy mở lại trang.'; throw e; } $('load').remove(); const size = () => { V.fit(); crew = ''; for (const h of HEROES) V.portrait(cards[h.id].face.firstChild, h.id); refresh(true); }; new ResizeObserver(size).observe($('stage')); put($('speed'), `x${s.speed}`); size(); storageCheck(); welcome();
let was = performance.now(), slow = 0;
function frame(now) { requestAnimationFrame(frame); const real = Math.min(0.1, (now - was) / 1000); was = now; let left = real * s.speed; while (left > 1e-4) { const dt = Math.min(1 / 30, left); left -= dt; G.step(s, b, dt); if (b.ev.length) { V.hear(s, b); A.hear(b.ev); b.ev.length = 0; } } V.draw(s, b, real); if ((slow += real) > 0.12) { slow = 0; refresh(); } }
requestAnimationFrame(frame); window.game = { get s() { return s; }, get b() { return b; }, G, refresh, load(o) { s = G.revive({ ...G.fresh(), ...o }); b = G.begin(s); refresh(true); } };
