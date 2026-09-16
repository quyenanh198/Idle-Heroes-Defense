import { GAME, HEROES, PATH, WAVES } from './config.js';
import { Burst, Enemy, Hero } from './entities.js';

const canvas = document.querySelector('#gameCanvas');
const ctx = canvas.getContext('2d');
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));

class DefenseGame {
  constructor() {
    const save = this.load();
    this.gold = save.gold ?? 240;
    this.waveIndex = Math.min(save.waveIndex ?? 0, GAME.totalWaves - 1);
    this.heroes = HEROES.map(spec => new Hero(spec, save.levels?.[spec.id] ?? 1));
    this.selectedHero = this.heroes[0];
    this.enemies = []; this.projectiles = []; this.effects = [];
    this.gateHealth = GAME.gateMaxHealth; this.waveActive = false; this.spawned = 0; this.killed = 0;
    this.spawnTimer = 0; this.elapsed = 0; this.speed = 1; this.paused = false; this.lastTime = performance.now();
    this.meteorReady = 0; this.shieldReady = 0; this.shieldTime = 0; this.messageTimer = 0;
    this.buildRoster(); this.bind(); this.resize(); this.syncUI();
    requestAnimationFrame(time => this.loop(time));
  }

  load() { try { return JSON.parse(localStorage.getItem(GAME.saveKey)) || {}; } catch { return {}; } }
  save() { localStorage.setItem(GAME.saveKey, JSON.stringify({ gold: this.gold, waveIndex: this.waveIndex, levels: Object.fromEntries(this.heroes.map(hero => [hero.id, hero.level])) })); }

  buildRoster() {
    ui.heroRoster.innerHTML = '';
    this.heroes.forEach(hero => {
      const button = document.createElement('button'); button.className = 'hero-card'; button.dataset.hero = hero.id;
      button.innerHTML = `<span class="hero-icon" style="--hero:${hero.color}">${hero.icon}</span><div><strong>${hero.name}</strong><small>${hero.role} · Lv.${hero.level}</small></div>`;
      button.addEventListener('click', () => this.selectHero(hero)); ui.heroRoster.append(button);
    });
  }

  bind() {
    addEventListener('resize', () => this.resize());
    ui.waveButton.addEventListener('click', () => this.startWave());
    ui.pauseButton.addEventListener('click', () => { this.paused = !this.paused; ui.pauseButton.textContent = this.paused ? '▶' : 'Ⅱ'; this.notify(this.paused ? 'Đã tạm dừng' : 'Tiếp tục'); });
    ui.speedButton.addEventListener('click', () => { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1; ui.speedButton.textContent = `×${this.speed}`; });
    ui.upgradeButton.addEventListener('click', () => this.upgradeHero());
    ui.meteorButton.addEventListener('click', () => this.castMeteor());
    ui.shieldButton.addEventListener('click', () => this.castShield());
    ui.resultButton.addEventListener('click', () => { ui.resultModal.hidden = true; this.resetBattle(); });
    canvas.addEventListener('pointerdown', event => this.pickHero(event));
    addEventListener('keydown', event => { if (event.code === 'Space') { event.preventDefault(); this.paused = !this.paused; } if (event.key === '1') this.castMeteor(); if (event.key === '2') this.castShield(); });
  }

  resize() {
    const rect = canvas.getBoundingClientRect(); const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
    this.view = { ratio, scale: Math.min(rect.width / GAME.width, rect.height / GAME.height), x: (rect.width - GAME.width * Math.min(rect.width / GAME.width, rect.height / GAME.height)) / 2, y: (rect.height - GAME.height * Math.min(rect.width / GAME.width, rect.height / GAME.height)) / 2 };
  }

  pointerToWorld(event) { const rect = canvas.getBoundingClientRect(); return { x: (event.clientX - rect.left - this.view.x) / this.view.scale, y: (event.clientY - rect.top - this.view.y) / this.view.scale }; }
  pickHero(event) { const point = this.pointerToWorld(event); const hero = this.heroes.find(item => Math.hypot(item.x - point.x, item.y - point.y) < 42); if (hero) this.selectHero(hero); }
  selectHero(hero) { this.selectedHero = hero; this.syncHeroUI(); document.querySelectorAll('.hero-card').forEach(card => card.classList.toggle('selected', card.dataset.hero === hero.id)); }

  startWave() {
    if (this.waveActive) return;
    this.waveActive = true; this.spawned = 0; this.killed = 0; this.elapsed = 0; this.spawnTimer = 0;
    ui.waveButton.disabled = true; ui.waveButton.innerHTML = `<small>ĐANG CHIẾN</small><strong>ĐỢT ${this.waveIndex + 1}</strong>`;
    this.notify(this.waveIndex === 4 ? 'Boss xuất hiện!' : `Đợt ${this.waveIndex + 1} bắt đầu`);
  }

  spawnEnemy() { const spec = WAVES[this.waveIndex]; this.enemies.push(new Enemy(spec, PATH, this.spawned)); this.spawned += 1; }

  upgradeHero() {
    const hero = this.selectedHero;
    if (this.gold < hero.upgradeCost) { this.notify('Không đủ vàng'); return; }
    this.gold -= hero.upgradeCost; hero.level += 1; this.effects.push(new Burst(hero.x, hero.y, hero.color, 1.5)); this.save(); this.buildRoster(); this.selectHero(hero); this.syncUI(); this.notify(`${hero.name} đạt cấp ${hero.level}`);
  }

  castMeteor() {
    if (this.meteorReady > 0 || !this.waveActive) return;
    this.meteorReady = 12;
    this.enemies.forEach(enemy => { if (!enemy.dead) { enemy.hit(120 + this.waveIndex * 25); this.effects.push(new Burst(enemy.x, enemy.y, '#ff783d', 1.2)); } });
    this.notify('Mưa thiên thạch!');
  }

  castShield() {
    if (this.shieldReady > 0 || !this.waveActive) return;
    this.shieldReady = 18; this.shieldTime = 5; this.notify('Cổng miễn nhiễm 5 giây');
  }

  resetBattle() {
    this.enemies = []; this.projectiles = []; this.effects = []; this.gateHealth = GAME.gateMaxHealth; this.waveActive = false; this.spawned = 0; this.killed = 0; this.elapsed = 0; this.syncUI();
  }

  finishWave() {
    this.waveActive = false;
    if (this.waveIndex >= GAME.totalWaves - 1) { this.save(); this.showResult(true); return; }
    this.gold += 90 + this.waveIndex * 35; this.waveIndex += 1; this.save();
    ui.waveButton.disabled = false; ui.waveButton.innerHTML = `<small>BẮT ĐẦU</small><strong>ĐỢT ${this.waveIndex + 1}</strong>`; this.notify(`Hoàn thành đợt ${this.waveIndex}`); this.syncUI();
  }

  showResult(win) {
    ui.resultBadge.textContent = win ? '★' : '☠'; ui.resultTitle.textContent = win ? 'Chiến thắng!' : 'Cổng đã thất thủ';
    ui.resultText.textContent = win ? 'Bạn đã bảo vệ Rừng Bóng Tối qua 5 đợt.' : 'Nâng cấp anh hùng rồi thử lại.';
    ui.resultButton.textContent = win ? 'CHƠI LẠI' : 'THỬ LẠI'; ui.resultModal.hidden = false;
    if (win) { this.waveIndex = 0; this.gold += 800; this.save(); }
  }

  update(dt) {
    if (this.paused) return;
    dt *= this.speed; this.elapsed += this.waveActive ? dt : 0; this.meteorReady = Math.max(0, this.meteorReady - dt); this.shieldReady = Math.max(0, this.shieldReady - dt); this.shieldTime = Math.max(0, this.shieldTime - dt);
    if (this.waveActive) {
      const spec = WAVES[this.waveIndex]; this.spawnTimer -= dt;
      if (this.spawned < spec.count && this.spawnTimer <= 0) { this.spawnEnemy(); this.spawnTimer = spec.interval; }
    }
    this.enemies.forEach(enemy => enemy.update(dt));
    this.heroes.forEach(hero => hero.update(dt, this.enemies, this.projectiles));
    this.projectiles.forEach(projectile => projectile.update(dt)); this.effects.forEach(effect => effect.update(dt));
    this.enemies.forEach(enemy => {
      if (enemy.reachedGate && !enemy.dead) { enemy.dead = true; if (this.shieldTime <= 0) this.gateHealth -= enemy.boss ? 650 : 95; this.effects.push(new Burst(125, 430, this.shieldTime > 0 ? '#65e3ed' : '#f05c67', 2)); }
      if (enemy.dead && !enemy.rewarded && !enemy.reachedGate) { enemy.rewarded = true; this.gold += enemy.reward; this.killed += 1; this.effects.push(new Burst(enemy.x, enemy.y, '#f7c44a')); }
    });
    this.enemies = this.enemies.filter(enemy => !enemy.dead); this.projectiles = this.projectiles.filter(projectile => !projectile.dead); this.effects = this.effects.filter(effect => effect.life > 0);
    if (this.gateHealth <= 0 && ui.resultModal.hidden) { this.gateHealth = 0; this.waveActive = false; this.showResult(false); }
    const wave = WAVES[this.waveIndex]; if (this.waveActive && this.spawned === wave.count && this.enemies.length === 0) this.finishWave();
    this.syncUI();
  }

  drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, GAME.height); sky.addColorStop(0, '#101931'); sky.addColorStop(.56, '#3f4467'); sky.addColorStop(.57, '#263338'); sky.addColorStop(1, '#17251d'); ctx.fillStyle = sky; ctx.fillRect(0, 0, GAME.width, GAME.height);
    ctx.fillStyle = '#fff0bd'; ctx.shadowColor = '#ffe7a8'; ctx.shadowBlur = 35; ctx.beginPath(); ctx.arc(930, 100, 54, 0, Math.PI * 2); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#2d3551'; ctx.beginPath(); ctx.moveTo(0, 370); [[130,210],[250,340],[400,165],[530,355],[690,210],[825,345],[980,170],[1200,330]].forEach(([x,y]) => ctx.lineTo(x,y)); ctx.lineTo(1200,500); ctx.lineTo(0,500); ctx.fill();
    ctx.strokeStyle = '#8c7554'; ctx.lineWidth = 94; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(PATH[0].x, PATH[0].y); PATH.slice(1).forEach(point => ctx.lineTo(point.x, point.y)); ctx.stroke(); ctx.strokeStyle = '#aa9067'; ctx.lineWidth = 68; ctx.stroke();
    this.drawGate();
  }

  drawGate() {
    ctx.save(); ctx.translate(88, 332); ctx.fillStyle = '#34434c'; ctx.strokeStyle = '#17212b'; ctx.lineWidth = 5; ctx.fillRect(0, 35, 105, 145); ctx.strokeRect(0, 35, 105, 145); ctx.fillRect(-25, 5, 42, 175); ctx.strokeRect(-25, 5, 42, 175); ctx.fillRect(88, 5, 42, 175); ctx.strokeRect(88, 5, 42, 175); ctx.fillStyle = '#10131b'; ctx.beginPath(); ctx.arc(52, 180, 35, Math.PI, 0); ctx.fillRect(17,145,70,35); ctx.fill(); ctx.strokeStyle = this.shieldTime > 0 ? '#64e0eb' : '#f7c44a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(52,35); ctx.lineTo(52,-50); ctx.stroke(); ctx.fillStyle = this.shieldTime > 0 ? '#64e0eb' : '#f7c44a'; ctx.beginPath(); ctx.moveTo(56,-48); ctx.lineTo(105,-35); ctx.lineTo(56,-10); ctx.fill(); if (this.shieldTime > 0) { ctx.strokeStyle = '#65e3edaa'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(52,90,108,0,Math.PI*2); ctx.stroke(); } ctx.restore();
  }

  draw() {
    const { ratio, scale, x, y } = this.view; ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio); ctx.translate(x, y); ctx.scale(scale, scale);
    this.drawBackground(); this.heroes.forEach(hero => hero.draw(ctx, hero === this.selectedHero)); this.enemies.forEach(enemy => enemy.draw(ctx)); this.projectiles.forEach(projectile => projectile.draw(ctx)); this.effects.forEach(effect => effect.draw(ctx));
  }

  syncHeroUI() {
    const hero = this.selectedHero; ui.detailIcon.textContent = hero.icon; ui.detailIcon.style.setProperty('--hero', hero.color); ui.detailRole.textContent = hero.role.toUpperCase(); ui.detailName.textContent = hero.name; ui.detailLevel.textContent = `Cấp ${hero.level}`; ui.damageStat.textContent = hero.currentDamage; ui.speedStat.textContent = `${hero.attackDelay.toFixed(2)}s`; ui.rangeStat.textContent = hero.range; ui.upgradeCost.textContent = hero.upgradeCost; ui.upgradeButton.disabled = this.gold < hero.upgradeCost;
  }

  syncUI() {
    const wave = WAVES[this.waveIndex]; const completed = this.killed + Math.max(0, this.spawned - this.enemies.length - this.killed); ui.goldLabel.textContent = this.gold.toLocaleString('vi-VN'); ui.stageLabel.textContent = `Rừng Bóng Tối · ${this.waveIndex + 1}`; ui.waveLabel.textContent = `${this.waveIndex + 1}/${GAME.totalWaves}`; ui.enemyLabel.textContent = this.waveActive ? `${Math.max(0, wave.count - completed)} kẻ địch còn lại` : 'Sẵn sàng'; ui.waveProgress.style.width = `${this.waveActive ? completed / wave.count * 100 : 0}%`; ui.timerLabel.textContent = `00:${String(Math.floor(this.elapsed)).padStart(2,'0')}`; ui.gateHealth.style.width = `${this.gateHealth / GAME.gateMaxHealth * 100}%`; ui.gateLabel.textContent = `${this.gateHealth} / ${GAME.gateMaxHealth}`; ui.meteorCooldown.style.setProperty('--cooldown', `${this.meteorReady / 12 * 100}%`); ui.shieldCooldown.style.setProperty('--cooldown', `${this.shieldReady / 18 * 100}%`); ui.meteorButton.disabled = this.meteorReady > 0 || !this.waveActive; ui.shieldButton.disabled = this.shieldReady > 0 || !this.waveActive; this.syncHeroUI();
  }

  notify(text) { ui.message.textContent = text; ui.message.classList.add('show'); clearTimeout(this.messageTimer); this.messageTimer = setTimeout(() => ui.message.classList.remove('show'), 1800); }
  loop(time) { const dt = Math.min((time - this.lastTime) / 1000, .035); this.lastTime = time; this.update(dt); this.draw(); requestAnimationFrame(next => this.loop(next)); }
}

new DefenseGame();
