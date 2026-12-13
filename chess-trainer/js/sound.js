// Tiny synthesized sounds (no audio files).
import { load } from './store.js';
let ctx;
function ac() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* none */ } } if (ctx?.state === 'suspended') ctx.resume(); return ctx; }
function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slide = 0) {
  const c = ac(); if (!c || !load().settings.sound) return;
  const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.2, freq = 1200) {
  const c = ac(); if (!c || !load().settings.sound) return;
  const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = gain;
  s.buffer = buf; s.connect(f).connect(g).connect(c.destination); s.start();
}
export const sfx = {
  move() { noise(0.07, 0.35, 900); tone(180, 0.06, 'sine', 0.08, 0, -60); },
  capture() { noise(0.11, 0.5, 700); tone(130, 0.1, 'triangle', 0.14, 0, -50); },
  check() { noise(0.08, 0.3, 1500); tone(660, 0.18, 'triangle', 0.1, 0.02); },
  castle() { sfx.move(); setTimeout(sfx.move, 90); },
  start() { tone(392, 0.12, 'triangle', 0.1); tone(523, 0.2, 'triangle', 0.1, 0.1); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, i * 0.1)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, i * 0.14)); },
  draw() { tone(440, 0.25, 'sine', 0.1); tone(440, 0.25, 'sine', 0.1, 0.18); },
  good() { tone(880, 0.12, 'sine', 0.1); tone(1320, 0.18, 'sine', 0.08, 0.07); },
  bad() { tone(200, 0.25, 'sawtooth', 0.06, 0, -80); },
  tick() { tone(1000, 0.03, 'square', 0.03); },
};
