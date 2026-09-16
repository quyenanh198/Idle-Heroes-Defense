export class Enemy {
  constructor(spec, path, index) {
    this.path = path;
    this.pathIndex = 0;
    this.x = path[0].x + Math.sin(index * 2.1) * 18;
    this.y = path[0].y + Math.cos(index * 1.7) * 18;
    this.maxHealth = spec.health;
    this.health = spec.health;
    this.speed = spec.speed;
    this.reward = spec.reward;
    this.radius = spec.boss ? 34 : 20;
    this.boss = Boolean(spec.boss);
    this.dead = false;
    this.reachedGate = false;
    this.distance = 0;
  }

  update(dt) {
    const target = this.path[this.pathIndex + 1];
    if (!target) { this.reachedGate = true; return; }
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const distance = Math.hypot(dx, dy);
    const move = this.speed * dt;
    if (distance <= move) { this.x = target.x; this.y = target.y; this.pathIndex += 1; }
    else { this.x += dx / distance * move; this.y += dy / distance * move; }
    this.distance += move;
  }

  hit(damage) {
    this.health -= damage;
    if (this.health <= 0) this.dead = true;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.shadowColor = '#000a'; ctx.shadowBlur = 15; ctx.shadowOffsetY = 8;
    const gradient = ctx.createRadialGradient(-5, -8, 3, 0, 0, this.radius);
    gradient.addColorStop(0, this.boss ? '#f07879' : '#bd6a78');
    gradient.addColorStop(1, this.boss ? '#521c31' : '#2d1625');
    ctx.fillStyle = gradient; ctx.strokeStyle = this.boss ? '#ffb256' : '#ef7183'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, this.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.fillStyle = '#fff1e4'; ctx.font = `${this.boss ? 30 : 20}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(this.boss ? '♛' : '☠', 0, 1);
    const width = this.radius * 2.1; ctx.fillStyle = '#230d18'; ctx.fillRect(-width / 2, this.radius + 8, width, 6); ctx.fillStyle = '#f05c67'; ctx.fillRect(-width / 2, this.radius + 8, width * Math.max(0, this.health / this.maxHealth), 6);
    ctx.restore();
  }
}

export class Hero {
  constructor(spec, level = 1) { Object.assign(this, spec); this.level = level; this.cooldown = 0; this.pulse = 0; }
  get currentDamage() { return Math.round(this.damage * (1 + (this.level - 1) * 0.32)); }
  get upgradeCost() { return Math.round(80 * Math.pow(1.55, this.level - 1)); }

  update(dt, enemies, projectiles) {
    this.cooldown -= dt;
    this.pulse = Math.max(0, this.pulse - dt * 3);
    if (this.cooldown > 0) return;
    const target = enemies.filter(enemy => !enemy.dead && Math.hypot(enemy.x - this.x, enemy.y - this.y) <= this.range).sort((a, b) => b.distance - a.distance)[0];
    if (!target) return;
    projectiles.push(new Projectile(this, target));
    this.cooldown = this.attackDelay;
    this.pulse = 1;
  }

  draw(ctx, selected) {
    ctx.save(); ctx.translate(this.x, this.y);
    if (selected) { ctx.strokeStyle = '#f7c44a66'; ctx.lineWidth = 2; ctx.setLineDash([10, 10]); ctx.beginPath(); ctx.arc(0, 0, this.range, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    ctx.shadowColor = this.color; ctx.shadowBlur = 18 + this.pulse * 15;
    const gradient = ctx.createRadialGradient(-8, -12, 4, 0, 0, 30); gradient.addColorStop(0, '#f9f4e8'); gradient.addColorStop(.12, this.color); gradient.addColorStop(1, '#152039');
    ctx.fillStyle = gradient; ctx.strokeStyle = selected ? '#f7c44a' : this.color; ctx.lineWidth = selected ? 5 : 3; ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.fillStyle = '#fff'; ctx.font = 'bold 25px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(this.icon, 0, 0);
    ctx.fillStyle = '#10172a'; ctx.strokeStyle = this.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(24, 23, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui'; ctx.fillText(this.level, 24, 23);
    ctx.restore();
  }
}

export class Projectile {
  constructor(hero, target) { this.x = hero.x; this.y = hero.y; this.target = target; this.speed = hero.projectileSpeed; this.damage = hero.currentDamage; this.color = hero.color; this.dead = false; }
  update(dt) {
    if (this.target.dead) { this.dead = true; return; }
    const dx = this.target.x - this.x; const dy = this.target.y - this.y; const distance = Math.hypot(dx, dy);
    if (distance < this.speed * dt + this.target.radius) { this.target.hit(this.damage); this.dead = true; return; }
    this.x += dx / distance * this.speed * dt; this.y += dy / distance * this.speed * dt;
  }
  draw(ctx) { ctx.save(); ctx.shadowColor = this.color; ctx.shadowBlur = 12; ctx.fillStyle = this.color; ctx.beginPath(); ctx.arc(this.x, this.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
}

export class Burst {
  constructor(x, y, color, size = 1) { this.x = x; this.y = y; this.color = color; this.life = 1; this.size = size; }
  update(dt) { this.life -= dt * 1.6; }
  draw(ctx) { ctx.save(); ctx.globalAlpha = Math.max(0, this.life); ctx.strokeStyle = this.color; ctx.lineWidth = 5 * this.life; ctx.beginPath(); ctx.arc(this.x, this.y, (1 - this.life) * 48 * this.size, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
}
