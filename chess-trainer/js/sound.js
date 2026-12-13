// Synthesized sound effects (no audio files). Wood-style piece sounds, chimes and alerts.
import { load } from './store.js';
let ctx, master;
function ac() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); master = ctx.createGain();
      master.connect(comp); comp.connect(ctx.destination);
    } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  master.gain.value = Math.max(0, Math.min(1, load().settings.volume ?? 0.9));
  return ctx;
}
const on = () => load().settings.sound !== false;
// browsers (especially phones) only allow audio after a tap: unlock on the first one
['pointerdown', 'keydown', 'touchend'].forEach(ev => window.addEventListener(ev, () => { if (on()) ac(); }, { once: false, passive: true }));

function tone(freq, dur, type = 'sine', gain = 0.2, when = 0, slide = 0) {
  const c = ac(); if (!c || !on()) return;
  const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, gain = 0.4, freq = 1800, q = 0.9, when = 0) {
  const c = ac(); if (!c || !on()) return;
  const n = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  s.buffer = buf; s.connect(f).connect(g).connect(master); s.start(c.currentTime + when);
}
// a wooden "tock": short body resonance + click
const tock = (pitch = 1, vol = 1, when = 0) => { tone(190 * pitch, 0.09, 'sine', 0.7 * vol, when, -90 * pitch); tone(520 * pitch, 0.04, 'triangle', 0.25 * vol, when, -200); noise(0.045, 0.9 * vol, 2300, 1.2, when); };

export const sfx = {
  move() { tock(1, 1); },
  capture() { tock(0.8, 1.3); noise(0.12, 0.8, 900, 0.7, 0.01); tone(95, 0.16, 'sine', 0.5, 0.01, -30); },
  check() { tock(1, 1); tone(740, 0.14, 'triangle', 0.3, 0.09); tone(988, 0.2, 'triangle', 0.3, 0.17); },
  castle() { tock(1, 0.9); tock(0.85, 0.9, 0.11); },
  promote() { tock(1, 1); [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.25, 0.08 + i * 0.07)); },
  start() { [392, 523, 659].forEach((f, i) => tone(f, 0.22, 'triangle', 0.25, i * 0.09)); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.28, i * 0.11)); tone(262, 0.9, 'sine', 0.25, 0); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.3, i * 0.17)); },
  draw() { tone(440, 0.3, 'sine', 0.28); tone(440, 0.3, 'sine', 0.28, 0.22); },
  good() { tone(880, 0.14, 'sine', 0.3); tone(1320, 0.24, 'sine', 0.26, 0.08); },
  great() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, 'sine', 0.26, i * 0.06)); },
  brilliant() { [659, 880, 1109, 1319, 1760].forEach((f, i) => tone(f, 0.3, 'sine', 0.26, i * 0.07)); noise(0.3, 0.12, 6000, 2, 0.1); },
  bad() { tone(220, 0.28, 'sawtooth', 0.14, 0, -90); },
  blunder() { tone(330, 0.5, 'sawtooth', 0.16, 0, -230); tone(165, 0.5, 'square', 0.08, 0.05, -80); },
  pop() { tone(660, 0.07, 'sine', 0.2, 0, 220); },
  tick() { tone(1200, 0.035, 'square', 0.08); },
  lowtime() { tone(1400, 0.06, 'square', 0.14); tone(1400, 0.06, 'square', 0.14, 0.12); },
  click() { tone(900, 0.03, 'sine', 0.12); },
};
/** pick the right piece sound for a SAN move string */
export function moveSound(san) {
  if (/#/.test(san)) return sfx.check();
  if (/\+/.test(san)) return sfx.check();
  if (/=/.test(san)) return sfx.promote();
  if (/^O-O/.test(san)) return sfx.castle();
  if (/x/.test(san)) return sfx.capture();
  return sfx.move();
}
