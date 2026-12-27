// Small sounds made on the spot. Each kind waits its turn, so a big fight stays a murmur.

/** @type {AudioContext | null} */
let a = null;
/** @type {AudioBuffer | null} */
let hush = null;
let on = true;
/** @type {Record<string, number>} */
const last = {};

export function mute(m) {
  on = !m;
}

export function wake() {
  if (a) {
    if (a.state === 'suspended') {
      a.resume().catch(() => {});
    }
    return;
  }
  try {
    a = new AudioContext();
    hush = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = hush.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }
  } catch {
    a = null;
    hush = null;
  }
}

function ramp(p, v, t, len) {
  p.setValueAtTime(v, t);
  p.exponentialRampToValueAtTime(0.0008, t + len);
}

function tone(type, f, to, vol, len, wait = 0) {
  if (!a) return;
  const t = a.currentTime + wait;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  ramp(g.gain, vol, t, len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len);
}

function puff(f, to, vol, len, wait = 0) {
  if (!a || !hush) return;
  const t = a.currentTime + wait;
  const s = a.createBufferSource();
  const q = a.createBiquadFilter();
  const g = a.createGain();
  s.buffer = hush;
  q.type = 'lowpass';
  q.frequency.setValueAtTime(f, t);
  q.frequency.exponentialRampToValueAtTime(to, t + len);
  ramp(g.gain, vol, t, len);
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
  may: [0.3, () => puff(5200, 900, 0.06, 0.12)],
  gai: [0.35, () => tone('sine', 420, 620, 0.04, 0.09)],
  tic: [0.35, () => tone('square', 1300, 1300, 0.012, 0.03)],
  rong: [0.25, () => puff(1500, 400, 0.05, 0.2)],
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
  no: [0.1, () => tone('sine', 200, 150, 0.07, 0.1)],
  gift: [0.2, () => chord([523, 659, 784, 1047], 0.07, 0.35, 0.07)],
  bolt: [0.2, () => puff(6000, 200, 0.14, 0.3)],
  alarm: [1, () => chord([196, 185, 196], 0.12, 0.3, 0.2)],
  apple: [0.06, () => tone('sine', 330, 500, 0.05, 0.05)],
  clear: [0.5, () => chord([659, 880], 0.04, 0.18, 0.08)],
};

export function play(k) {
  if (!a || !on || a.state !== 'running') return;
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
