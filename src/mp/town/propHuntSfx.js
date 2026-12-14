// Paint & Prop Hunt sounds. 1) a dedicated MP3 at public/audio/prophunt/<name>.mp3 (picked up at build time, e.g. the ElevenLabs set later);
// 2) else one of the game's existing samples in public/sfx (horn, metal clang, punch, coins, UI taps, cloth swish);
// 3) else a built-in WebAudio synth (the goofy taunts). Nothing is probed at runtime, so no 404s.
// Names: taunt1-6, hunt_start, hide_tick, found, wrong_hit, round_win, round_lose, paint_stroke, disguise_pop.
const FILES = (() => { try { return Object.keys(import.meta.glob('/public/audio/prophunt/*.mp3', { query: '?url', import: 'default' })).map(k => k.replace(/^.*\//, '').replace(/\.mp3$/, '')); } catch (e) { return []; } })();
const REUSE = { hunt_start: 'sfx/veh/police/horn.mp3', hide_tick: 'sfx/ui_tap.mp3', found: 'sfx/punch2.mp3', wrong_hit: 'sfx/metal2.mp3', round_win: 'sfx/coins.mp3', round_lose: 'sfx/ui_back.mp3', paint_stroke: 'sfx/cloth0.mp3', disguise_pop: 'sfx/cloth1.mp3', splat: 'sfx/acid_splat0.mp3', reload: 'sfx/click_pistol.mp3', reload_done: 'sfx/click_revolver.mp3' };
const RATE = { paint_stroke: 1.5, disguise_pop: .8, found: 1.1, splat: 1.35, reload_done: 1.2 };
export const PH_SOUNDS = ['taunt1', 'taunt2', 'taunt3', 'taunt4', 'taunt5', 'taunt6', 'hunt_start', 'hide_tick', 'found', 'wrong_hit', 'round_win', 'round_lose', 'paint_stroke', 'disguise_pop', 'blast', 'splat', 'whoosh', 'dash', 'count', 'hitmark', 'reload', 'reload_done', 'popper', 'boom'];
export function createPhSfx(getCtx) {
  const buf = new Map(), loading = new Set(); let lastSwish = 0;
  const base = (() => { try { return import.meta.env.BASE_URL || '/'; } catch (e) { return '/'; } })();
  const urlOf = name => FILES.includes(name) ? 'audio/prophunt/' + name + '.mp3' : REUSE[name] || null;
  function load(ac, name) { const u = urlOf(name); if (!u || buf.has(name) || loading.has(name)) return; loading.add(name);
    fetch(base + u).then(r => r.ok ? r.arrayBuffer() : null).then(a => a ? ac.decodeAudioData(a) : null).then(b => { if (b) buf.set(name, b); }).catch(() => {}).finally(() => loading.delete(name)); }
  function out(ac, vol) { const g = ac.createGain(); g.gain.value = vol; g.connect(ac.destination); return g; }
  function tone(ac, dst, type, t0, dur, f0, f1, v = 1, curve = 'exp') { const o = ac.createOscillator(); o.type = type; const g = ac.createGain(); o.frequency.setValueAtTime(f0, t0); if (f1 && f1 !== f0) { if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(f1, t0 + dur); else o.frequency.linearRampToValueAtTime(f1, t0 + dur); } g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + .015); g.gain.setValueAtTime(v, t0 + Math.max(.02, dur - .05)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g); g.connect(dst); o.start(t0); o.stop(t0 + dur + .02); o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (e) { /* audio */ } }; return o; }
  function noise(ac, dst, t0, dur, v, lo, hi) { const n = Math.floor(ac.sampleRate * dur); const b = ac.createBuffer(1, n, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(lo, t0); f.frequency.exponentialRampToValueAtTime(hi, t0 + dur); f.Q.value = 1.2; const g = ac.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(dst); s.start(t0); s.onended = () => { try { s.disconnect(); f.disconnect(); g.disconnect(); } catch (e) { /* audio */ } }; }
  const SYN = {
    taunt1: (ac, d, t) => { tone(ac, d, 'sine', t, .18, 900, 1900, .6); tone(ac, d, 'sine', t + .2, .16, 1100, 2100, .6); tone(ac, d, 'sine', t + .38, .3, 2100, 1300, .5); }, // whistle
    taunt2: (ac, d, t) => { for (let i = 0; i < 3; i++) tone(ac, d, 'square', t + i * .11, .09, 1500 + i * 300, 2600 + i * 300, .18); }, // squeak
    taunt3: (ac, d, t) => { tone(ac, d, 'sine', t, .55, 140, 620, .7); tone(ac, d, 'triangle', t, .55, 280, 1240, .25); }, // boing
    taunt4: (ac, d, t) => { [392, 440, 494, 392].forEach((f, i) => tone(ac, d, 'sawtooth', t + i * .16, .15, f, f * 1.03, .16, 'lin')); }, // kazoo-ish
    taunt5: (ac, d, t) => { tone(ac, d, 'triangle', t, .22, 880, 880, .5); tone(ac, d, 'triangle', t + .26, .3, 660, 660, .5); }, // two-tone call
    taunt6: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .5, 300, 520, .22, 'lin'); noise(ac, d, t, .3, .25, 800, 2400); }, // party horn
    hunt_start: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .32, 220, 220, .22); tone(ac, d, 'sawtooth', t + .36, .7, 330, 330, .25); tone(ac, d, 'square', t + .36, .7, 165, 165, .1); },
    hide_tick: (ac, d, t) => { tone(ac, d, 'square', t, .05, 1400, 1400, .15); },
    found: (ac, d, t) => { [523, 659, 784, 1047].forEach((f, i) => tone(ac, d, 'triangle', t + i * .07, .14, f, f, .4)); },
    wrong_hit: (ac, d, t) => { tone(ac, d, 'square', t, .35, 140, 110, .25); tone(ac, d, 'sawtooth', t, .35, 147, 116, .15); },
    round_win: (ac, d, t) => { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(ac, d, 'triangle', t + i * .12, i === 5 ? .45 : .12, f, f, .4)); },
    round_lose: (ac, d, t) => { [392, 370, 349, 262].forEach((f, i) => tone(ac, d, 'triangle', t + i * .2, i === 3 ? .6 : .18, f, i === 3 ? 220 : f, .35)); },
    paint_stroke: (ac, d, t) => { noise(ac, d, t, .16, .35, 1800, 600); },
    blast: (ac, d, t) => { noise(ac, d, t, .09, .7, 1400, 260); tone(ac, d, 'sine', t, .09, 170, 55, .5); },
    splat: (ac, d, t) => { noise(ac, d, t, .12, .5, 900, 300); },
    whoosh: (ac, d, t) => { noise(ac, d, t, .55, .4, 250, 2600); },
    dash: (ac, d, t) => { noise(ac, d, t, .25, .45, 500, 2200); },
    count: (ac, d, t) => { tone(ac, d, 'sine', t, .12, 880, 880, .35); },
    hitmark: (ac, d, t) => { tone(ac, d, 'sine', t, .07, 1900, 1700, .5); tone(ac, d, 'triangle', t, .11, 900, 520, .45); noise(ac, d, t, .04, .4, 3200, 1200); },
    boom: (ac, d, t) => { noise(ac, d, t, .5, 1, 700, 70); tone(ac, d, 'sine', t, .45, 150, 38, .9); noise(ac, d, t + .05, .3, .5, 3500, 600); },
    popper: (ac, d, t) => { noise(ac, d, t, .08, .9, 2500, 700); tone(ac, d, 'sine', t, .12, 420, 140, .5); noise(ac, d, t + .06, .35, .18, 5000, 3000); },
    reload: (ac, d, t) => { noise(ac, d, t, .05, .5, 3000, 2000); noise(ac, d, t + .5, .06, .5, 2500, 1500); },
    reload_done: (ac, d, t) => { noise(ac, d, t, .05, .6, 3500, 1800); },
    disguise_pop: (ac, d, t) => { noise(ac, d, t, .25, .5, 3000, 400); tone(ac, d, 'sine', t, .18, 300, 900, .4); },
  };
  /** play a sound; vol 0..1 (already distance-scaled by the caller) */
  function play(name, vol = 1) { try { const ac = getCtx(); if (!ac || ac.state === 'closed' || vol <= .01) return false; if (name === 'paint_stroke') { const n = performance.now(); if (n - lastSwish < 140) return false; lastSwish = n; }
      load(ac, name); const b = buf.get(name); const dst = out(ac, Math.min(1, vol) * .7); setTimeout(() => { try { dst.disconnect(); } catch (e) { /* audio */ } }, 3000);
      if (b) { const s = ac.createBufferSource(); s.buffer = b; if (RATE[name] && !FILES.includes(name)) s.playbackRate.value = RATE[name]; s.connect(dst); s.start(); s.onended = () => { try { s.disconnect(); } catch (e) { /* audio */ } }; return true; }
      const f = SYN[name]; if (!f) return false; f(ac, dst, ac.currentTime + .01); return true; } catch (e) { return false; } }
  /** decode the sample-backed sounds ahead of time (called when Prop Hunt starts) */
  function preload() { try { const ac = getCtx(); if (ac) for (const n of PH_SOUNDS) load(ac, n); } catch (e) { /* audio */ } }
  return { play, preload, names: PH_SOUNDS, files: FILES, reuse: REUSE };
}
