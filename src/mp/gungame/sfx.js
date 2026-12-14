// Gun Game stingers. WebAudio synth only — no files, no paid audio.
export function createGgSfx(getCtx) {
  function tone(freq, dur, type, gain, delay) {
    let ctx = null; try { ctx = getCtx && getCtx(); } catch (e) { ctx = null; }
    if (!ctx) return;
    try {
      const t = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.06), t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* audio */ }
  }
  return {
    tier() { tone(523, 0.09, 'square', 0.05); tone(784, 0.14, 'square', 0.05, 0.08); },
    hum() { tone(130, 0.22, 'sawtooth', 0.04); },
    hit() { tone(210, 0.05, 'square', 0.035); },
    win() { tone(523, 0.1, 'square', 0.06); tone(659, 0.1, 'square', 0.06, 0.11); tone(784, 0.22, 'square', 0.06, 0.22); },
  };
}
