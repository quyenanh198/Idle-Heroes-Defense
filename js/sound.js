// Small sounds made on the spot. Each kind waits its turn, so a big fight stays a murmur.

/** @type {AudioContext | null} */
let a = null;
/** @type {AudioBuffer | null} */
let hush = null;
let on = true;
let sfxVol = 0.8;
let bgmVol = 0.35;
let paused = false;
let landId = 'rung';
/** @type {ReturnType<typeof setInterval> | null} */
let bgmTimer = null;
let bgmStep = 0;
/** @type {Record<string, number>} */
const last = {};

/** @type {Record<string, number[]>} */
const SCALES = {
  rung: [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 440.0, 392.0],
  dong: [293.7, 329.6, 370.0, 440.0, 493.9, 587.3, 440.0, 329.6],
  dam: [220.0, 261.6, 293.7, 329.6, 392.0, 329.6, 293.7, 261.6],
  nui: [329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 523.3, 392.0],
  gai: [246.9, 293.7, 329.6, 370.0, 440.0, 370.0, 329.6, 293.7],
  ho: [349.2, 392.0, 440.0, 523.3, 587.3, 698.5, 587.3, 440.0],
  keo: [392.0, 440.0, 493.9, 587.3, 659.3, 784.0, 659.3, 587.3],
  sao: [261.6, 329.6, 392.0, 493.9, 587.3, 659.3, 523.3, 392.0],
};

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

function stopBgm() {
  if (bgmTimer !== null) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

function pluck(f, vol, len) {
  if (!a || a.state !== 'running' || vol <= 0) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = bgmStep % 4 === 0 ? 'triangle' : 'sine';
  o.frequency.setValueAtTime(f, t);
  ramp(g.gain, vol, t, len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len);
}

function syncBgm() {
  const shouldPlay = !!a && on && !paused && bgmVol > 0 && a.state === 'running';
  if (!shouldPlay) {
    stopBgm();
    return;
  }
  if (bgmTimer !== null) return;
  bgmTimer = setInterval(() => {
    if (!a || !on || paused || bgmVol <= 0 || a.state !== 'running') {
      stopBgm();
      return;
    }
    const notes = SCALES[landId] || SCALES.rung;
    const f = notes[bgmStep % notes.length];
    const gentle = bgmStep % 8 === 7 ? 0.014 : 0.026;
    pluck(f, gentle * bgmVol, 0.52);
    if (bgmStep % 4 === 0) pluck(f * 0.5, 0.014 * bgmVol, 0.85);
    bgmStep++;
  }, 560);
}

export function mute(m) {
  on = !m;
  syncBgm();
}

export function setVolumes(sfx, bgm) {
  if (sfx !== undefined) sfxVol = clamp01(Number(sfx));
  if (bgm !== undefined) bgmVol = clamp01(Number(bgm));
  syncBgm();
}

export function setLand(id) {
  if (SCALES[id]) landId = id;
}

export function setPaused(p) {
  paused = !!p;
  if (paused) {
    stopBgm();
    if (a && a.state === 'running') a.suspend().catch(() => {});
  } else if (a && a.state === 'suspended') {
    a.resume().then(syncBgm).catch(() => {});
  } else {
    syncBgm();
  }
}

export function wake() {
  if (a) {
    if (a.state === 'suspended' && !paused) {
      a.resume().then(syncBgm).catch(() => {});
    } else {
      syncBgm();
    }
    return;
  }
  if (typeof AudioContext === 'undefined') return;
  try {
    a = new AudioContext();
    hush = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = hush.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    syncBgm();
  } catch {
    a = null;
    hush = null;
  }
}

function ramp(p, v, t, len) {
  p.setValueAtTime(Math.max(0.0009, v), t);
  p.exponentialRampToValueAtTime(0.0008, t + len);
}

function tone(type, f, to, vol, len, wait = 0) {
  if (!a || sfxVol <= 0) return;
  const t = a.currentTime + wait;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  ramp(g.gain, vol * sfxVol, t, len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len);
}

function puff(f, to, vol, len, wait = 0) {
  if (!a || !hush || sfxVol <= 0) return;
  const t = a.currentTime + wait;
  const s = a.createBufferSource();
  const q = a.createBiquadFilter();
  const g = a.createGain();
  s.buffer = hush;
  q.type = 'lowpass';
  q.frequency.setValueAtTime(f, t);
  q.frequency.exponentialRampToValueAtTime(to, t + len);
  ramp(g.gain, vol * sfxVol, t, len);
  s.connect(q).connect(g).connect(a.destination);
  s.start(t, Math.random() * 0.4, len);
}

function chord(fs, vol, len, gap) {
  fs.forEach((f, i) => tone('triangle', f, f, vol, len, i * gap));
}

/** @type {Record<string, [number, () => void]>} */
const KIND = {
  noi: [0.2, () => tone('triangle', 620, 380, 0.05, 0.12)],
  la: [0.12, () => tone('triangle', 900, 420, 0.03, 0.06)],
  bot: [0.3, () => puff(900, 200, 0.07, 0.14)],
  coc: [0.35, () => tone('sine', 170, 330, 0.07, 0.13)],
  sen: [0.35, () => chord([880, 1175], 0.025, 0.16, 0.05)], hac: [0.3, () => puff(5200, 900, 0.06, 0.12)], kiem: [0.25, () => { puff(7000, 2500, 0.05, 0.08); tone('triangle', 1500, 900, 0.02, 0.07); }],
  no: [0.3, () => { tone('triangle', 300, 140, 0.05, 0.07); puff(3000, 800, 0.04, 0.06); }], thuy: [0.35, () => tone('sine', 260, 620, 0.05, 0.13)], sao: [0.4, () => chord([784, 988, 880], 0.028, 0.18, 0.09)], meo: [0.4, () => { tone('sine', 1320, 1310, 0.035, 0.5); tone('sine', 1985, 1970, 0.015, 0.35); }], ren: [0.4, () => { puff(1200, 200, 0.07, 0.16); tone('triangle', 520, 480, 0.03, 0.14); }],
  thuoc: [0.35, () => tone('sine', 500, 190, 0.05, 0.14)], trong: [0.35, () => tone('sine', 150, 62, 0.14, 0.2)], khi: [0.25, () => puff(2600, 700, 0.05, 0.1)],
  rong: [0.25, () => puff(1500, 400, 0.05, 0.2)],
  slash: [0.06, () => puff(8000, 2200, 0.07, 0.09)], smash: [0.3, () => { puff(1600, 60, 0.3, 0.5); tone('sine', 130, 45, 0.2, 0.35); }], gong: [0.3, () => { tone('sine', 330, 326, 0.12, 1.4); tone('sine', 495, 490, 0.06, 1.1); }],
  hit: [0.09, () => tone('sine', 240, 110, 0.035, 0.06)],
  crit: [0.12, () => tone('triangle', 760, 300, 0.06, 0.1)],
  die: [0.1, () => tone('sine', 420, 760, 0.04, 0.08)],
  boss: [
    1,
    () => {
      puff(1400, 60, 0.35, 0.8);
      chord([392, 523, 659, 784], 0.09, 0.4, 0.09);
    },
  ],
  gate: [
    0.2,
    () => {
      tone('sine', 120, 55, 0.16, 0.14);
      puff(700, 150, 0.08, 0.1);
    },
  ],
  fall: [
    1,
    () => {
      puff(1100, 50, 0.35, 0.9);
      chord([392, 330, 262], 0.08, 0.45, 0.16);
    },
  ],
  cast: [0.1, () => chord([523, 784], 0.07, 0.25, 0.06)],
  buy: [0.04, () => tone('triangle', 520, 780, 0.06, 0.09)],
  deny: [0.1, () => tone('sine', 200, 150, 0.07, 0.1)],
  gift: [0.2, () => chord([523, 659, 784, 1047], 0.07, 0.35, 0.07)],
  bolt: [0.2, () => puff(6000, 200, 0.14, 0.3)],
  alarm: [1, () => chord([196, 185, 196], 0.12, 0.3, 0.2)],
  apple: [0.06, () => tone('sine', 330, 500, 0.05, 0.05)],
  clear: [0.5, () => chord([659, 880], 0.04, 0.18, 0.08)],
};

export function play(k) {
  if (!a || !on || paused || sfxVol <= 0 || a.state !== 'running') return;
  const entry = KIND[k];
  if (!entry) return;
  const [gap, f] = entry;
  if (a.currentTime - (last[k] ?? -9) < gap) return;
  last[k] = a.currentTime;
  f();
}

export function hear(ev) {
  for (const e of ev) {
    if (e.k === 'hit') play(e.crit ? 'crit' : 'hit');
    else if (e.k === 'shoot') play(e.id);
    else if (e.k === 'die') play(e.f.boss ? 'boss' : 'die');
    else if (e.k === 'wave' && e.boss) play('alarm');
    else if (e.k === 'flame') play('rong');
    else play(e.k);
  }
}
