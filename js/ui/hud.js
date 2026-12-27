// Battle stage HUD and hero skill buttons.
import { TALENTS, place, isBoss, short } from '../data.js';
import * as G from '../sim.js';
import * as V from '../scene.js';
import { $, put, width } from './dom.js';

/** @type {{ id: string, q: HTMLButtonElement, i: HTMLElement, b: HTMLElement }[]} */
export const skills = [];
let crewKey = '';

export function resetCrewButtons() {
  crewKey = '';
}

/**
 * Rebuild skill buttons only when the active team composition actually changes.
 * @param {any} s
 */
export function syncCrewButtons(s) {
  const key = s.team.join();
  if (key === crewKey) return;
  crewKey = key;

  const wrap = $('skills');
  wrap.innerHTML = '';
  skills.length = 0;

  s.team.forEach((id) => {
    if (!id) return;
    const h = G.hero(id);
    const q = document.createElement('button');
    q.className = 'skill';
    q.dataset.cast = id;
    q.setAttribute('aria-label', `${h.skill}: ${h.does}`);
    q.innerHTML = '<canvas></canvas><i></i><b></b>';
    wrap.append(q);
    V.portrait(/** @type {HTMLCanvasElement} */ (q.firstChild), id);
    skills.push({
      id,
      q,
      i: /** @type {HTMLElement} */ (q.children[1]),
      b: /** @type {HTMLElement} */ (q.children[2]),
    });
  });

  const autoBtn = document.createElement('button');
  autoBtn.id = 'auto';
  autoBtn.innerHTML = '<svg><use href="#i-auto"/></svg><span>Tự động</span>';
  autoBtn.setAttribute('aria-pressed', String(s.auto));
  wrap.append(autoBtn);
}

/**
 * Update HUD counters, bars, boss header, skill cooldowns, task bar and tab dots.
 * @param {any} s
 * @param {any} b
 */
export function renderHud(s, b) {
  put($('gold'), short(s.gold));
  $('pagebox').hidden = !s.pagesAll;
  put($('pages'), short(s.pages));
  put($('land'), place(s.wave).name);
  put($('wave'), isBoss(s.wave) ? `Đợt ${s.wave}: Trùm` : `Đợt ${s.wave}`);
  width($('prog'), b.total ? b.gone / b.total : 0);

  const boss = b.boss && !b.boss.dead ? b.boss : null;
  $('boss').hidden = !boss;
  if (boss) {
    put($('bossname'), boss.boss.name + (boss.shell > 0 ? ' (thu mai)' : ''));
    width($('bosshp'), boss.hp / boss.max);
  }

  const gateRatio = b.gate / G.gateMax(s);
  width($('gatehp'), gateRatio);
  $('gatebox').classList.toggle('low', gateRatio < 0.35);

  for (const sk of skills) {
    const left = b.ready[sk.id];
    const full = G.rest(s, G.hero(sk.id));
    sk.q.classList.toggle('ok', left <= 0);
    sk.i.style.setProperty('--k', `${Math.max(0, 1 - left / full) * 100}%`);
    put(sk.b, left > 0 ? String(Math.ceil(left)) : '');
  }

  $('dot-gate').hidden = !(s.offer > 0 && G.offers(s).length > 0);
  $('dot-book').hidden = !(
    G.pagesNow(s) >= Math.max(3, s.pagesAll * 0.3) ||
    TALENTS.some((t) => (s.talents[t.id] || 0) < t.max && s.pages >= t.cost * ((s.talents[t.id] || 0) + 1))
  );

  const task = G.taskState(s);
  const taskEl = $('task');
  taskEl.hidden = !task;
  if (task) {
    put($('tasktext'), task.text);
    put($('taskgo'), task.done ? `+${short(task.gold)} vàng` : `${short(task.have)}/${short(task.need)}`);
    taskEl.classList.toggle('done', task.done);
  }
}
