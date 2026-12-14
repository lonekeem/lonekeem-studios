// Free-for-all UI sounds. WebAudio synth only (gunshots stay on the town weapon audio).
export function createFfaSfx(getCtx) {
  const tone = (freq, dur, type, gain) => {
    try {
      const ctx = getCtx && getCtx(); if (!ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur + 0.02);
    } catch (e) { /* audio */ }
  };
  return {
    hit() { tone(880, 0.05, 'square', 0.035); },
    kill() { tone(520, 0.07, 'sawtooth', 0.05); setTimeout(() => tone(780, 0.09, 'square', 0.04), 60); },
    win() { tone(523, 0.1, 'triangle', 0.05); setTimeout(() => tone(659, 0.12, 'triangle', 0.05), 90); setTimeout(() => tone(784, 0.16, 'triangle', 0.05), 180); },
    down() { tone(140, 0.12, 'sawtooth', 0.05); },
  };
}
