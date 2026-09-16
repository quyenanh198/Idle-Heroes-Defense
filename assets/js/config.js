export const GAME = Object.freeze({
  width: 1200,
  height: 720,
  gateMaxHealth: 1000,
  totalWaves: 5,
  saveKey: 'idle-heroes-defense-save-v1',
});

export const PATH = Object.freeze([
  { x: 1180, y: 180 }, { x: 980, y: 250 }, { x: 850, y: 430 },
  { x: 620, y: 520 }, { x: 410, y: 430 }, { x: 235, y: 505 }, { x: 125, y: 430 },
]);

export const HEROES = Object.freeze([
  { id: 'aelric', name: 'Aelric', role: 'Chiến binh', icon: '⚔', x: 355, y: 350, color: '#f29b48', damage: 32, range: 170, attackDelay: 0.85, projectileSpeed: 620 },
  { id: 'lyra', name: 'Lyra', role: 'Pháp sư', icon: '✦', x: 575, y: 360, color: '#b47cff', damage: 46, range: 205, attackDelay: 1.25, projectileSpeed: 510 },
  { id: 'thorne', name: 'Thorne', role: 'Xạ thủ', icon: '➹', x: 760, y: 275, color: '#61ddb1', damage: 25, range: 230, attackDelay: 0.65, projectileSpeed: 760 },
  { id: 'mira', name: 'Mira', role: 'Hộ vệ', icon: '✚', x: 500, y: 555, color: '#e7df72', damage: 18, range: 145, attackDelay: 1.0, projectileSpeed: 560 },
]);

export const WAVES = Object.freeze([
  { count: 7, health: 90, speed: 62, reward: 18, interval: 0.9 },
  { count: 10, health: 125, speed: 69, reward: 21, interval: 0.82 },
  { count: 13, health: 175, speed: 74, reward: 24, interval: 0.75 },
  { count: 16, health: 235, speed: 80, reward: 27, interval: 0.69 },
  { count: 1, health: 2400, speed: 43, reward: 600, interval: 1, boss: true },
]);
