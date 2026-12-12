// Tiny WebAudio synth: bleeps, zaps and a finish arpeggio. No audio files.
let ctx = null;
function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}
function tone(freq, dur, type = "square", gain = 0.05, slideTo = null, delay = 0) {
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination); osc.start(t0); osc.stop(t0 + dur + 0.02);
}
export const sfx = {
  step() { tone(520, 0.05, "square", 0.015); },
  bump() { tone(140, 0.09, "sawtooth", 0.04, 90); },
  cell() { tone(880, 0.1, "sine", 0.07); tone(1320, 0.14, "sine", 0.06, null, 0.07); },
  pad() { tone(440, 0.22, "sawtooth", 0.045, 1180); },
  zap() { tone(1600, 0.2, "sawtooth", 0.07, 120); },
  short() { tone(900, 0.16, "square", 0.05, 180); tone(700, 0.12, "square", 0.04, 140, 0.06); },
  unlock() { [660, 880, 1100].forEach((f, i) => tone(f, 0.14, "triangle", 0.07, null, i * 0.09)); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.24, "triangle", 0.08, null, i * 0.11)); },
  click() { tone(700, 0.05, "square", 0.03); },
};
export function unlockAudio() { ensure(); }
