// Team Deathmatch sounds. Reuses the game's own samples in public/sfx (guns, explosion, zombie growls, UI) and a free WebAudio synth
// for the announcer chimes, hit-marker ticks, killstreak stings and the victory fanfare. No new audio files, no ElevenLabs / Fal.
const REUSE = { boom: 'sfx/explosion.mp3', zgrowl0: 'sfx/z_growl0.mp3', zgrowl1: 'sfx/z_growl2.mp3', zgrowl2: 'sfx/z_growl4.mp3', zatk: 'sfx/z_attack1.mp3', zdie: 'sfx/zed_thud0.mp3',
  coins: 'sfx/coins.mp3', confirm: 'sfx/ui_confirm.mp3', tap: 'sfx/ui_tap.mp3', back: 'sfx/ui_back.mp3' };
export const TDM_SOUNDS = Object.keys(REUSE).concat(['hit', 'kill', 'ready', 'announce', 'enemy', 'drone', 'sentry', 'jet', 'victory', 'defeat', 'spawn', 'tick']);
export function createTdmSfx(getCtx) {
  const buf = new Map(), loading = new Set(); const last = new Map();
  const base = (() => { try { return import.meta.env.BASE_URL || '/'; } catch (e) { return '/'; } })();
  function load(ac, name) { const u = REUSE[name]; if (!u || buf.has(name) || loading.has(name)) return; loading.add(name);
    fetch(base + u).then(r => r.ok ? r.arrayBuffer() : null).then(a => a ? ac.decodeAudioData(a) : null).then(b => { if (b) buf.set(name, b); }).catch(() => {}).finally(() => loading.delete(name)); }
  function out(ac, vol) { const g = ac.createGain(); g.gain.value = vol; g.connect(ac.destination); setTimeout(() => { try { g.disconnect(); } catch (e) { /* audio */ } }, 4000); return g; }
  function tone(ac, dst, type, t0, dur, f0, f1, v = 1) { const o = ac.createOscillator(); o.type = type; const g = ac.createGain(); o.frequency.setValueAtTime(f0, t0); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + .012); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g); g.connect(dst); o.start(t0); o.stop(t0 + dur + .05); o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (e) { /* audio */ } }; }
  function noise(ac, dst, t0, dur, v, f0, f1) { const n = Math.max(1, Math.floor(ac.sampleRate * dur)); const b = ac.createBuffer(1, n, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1 || f0), t0 + dur); const g = ac.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(dst); s.start(t0); s.onended = () => { try { s.disconnect(); f.disconnect(); g.disconnect(); } catch (e) { /* audio */ } }; }
  const SYN = {
    hit: (ac, d, t) => { tone(ac, d, 'square', t, .045, 2400, 1800, .22); },
    kill: (ac, d, t) => { tone(ac, d, 'square', t, .05, 2600, 2000, .25); tone(ac, d, 'triangle', t + .06, .16, 1320, 1320, .35); },
    ready: (ac, d, t) => { [660, 880, 1320].forEach((f, i) => tone(ac, d, 'triangle', t + i * .08, .16, f, f, .4)); },
    announce: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .25, 440, 440, .12); tone(ac, d, 'triangle', t + .22, .4, 660, 660, .3); },
    enemy: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .22, 330, 330, .14); tone(ac, d, 'sawtooth', t + .24, .4, 247, 247, .16); },
    drone: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .6, 180, 260, .08); noise(ac, d, t, .6, .12, 900, 1400); },
    sentry: (ac, d, t) => { tone(ac, d, 'square', t, .04, 900, 600, .12); noise(ac, d, t, .05, .3, 2400, 900); },
    jet: (ac, d, t) => { noise(ac, d, t, 1.6, .55, 300, 2600); tone(ac, d, 'sawtooth', t, 1.6, 120, 60, .06); },
    victory: (ac, d, t) => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(ac, d, i > 4 ? 'triangle' : 'square', t + i * .13, i === 6 ? .8 : .14, f, f, i > 4 ? .4 : .14)); noise(ac, d, t + .9, .5, .2, 6000, 3000); },
    defeat: (ac, d, t) => { [392, 370, 349, 262].forEach((f, i) => tone(ac, d, 'triangle', t + i * .22, i === 3 ? .7 : .2, f, i === 3 ? 196 : f, .35)); },
    spawn: (ac, d, t) => { tone(ac, d, 'sine', t, .2, 300, 900, .25); },
    tick: (ac, d, t) => { tone(ac, d, 'square', t, .04, 1500, 1500, .12); },
  };
  /** play one sound (vol 0..1, already distance-scaled); gap = minimum ms between two plays of the same name */
  function play(name, vol = 1, gap = 40) { try { const ac = getCtx(); if (!ac || ac.state === 'closed' || vol <= .01) return false; const n = performance.now(); if (n - (last.get(name) || -1e9) < gap) return false; last.set(name, n);
      load(ac, name); const b = buf.get(name); const dst = out(ac, Math.min(1, vol) * .75);
      if (b) { const s = ac.createBufferSource(); s.buffer = b; s.connect(dst); s.start(); s.onended = () => { try { s.disconnect(); } catch (e) { /* audio */ } }; return true; }
      const f = SYN[name]; if (!f) return false; f(ac, dst, ac.currentTime + .01); return true; } catch (e) { return false; } }
  function preload() { try { const ac = getCtx(); if (ac) for (const n of Object.keys(REUSE)) load(ac, n); } catch (e) { /* audio */ } }
  return { play, preload, synth: SYN, tone, noise };
}
