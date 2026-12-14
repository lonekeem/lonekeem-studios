import { installVehAudio } from './vehAudio.js';
// Procedural audio synthesized at runtime, plus (v1.3.2) a sample layer at the bottom of this file.
export class AudioSys {
  constructor(settings) { this.s = settings; this.ctx = null; }
  /** iOS Safari: Web Audio only starts from a touchend/click. Call from those events until it reports 'running' (state can also be 'interrupted' after a call/lock). `playback` = ignore the silent switch (multiplayer asks for it). */
  unlock(playback) {
    try { this.init(); const c = this.ctx; if (!c) return false; if (this._bgSuspended) return false; if (playback && navigator.audioSession) navigator.audioSession.type = 'playback';
      if (c.state !== 'running') {
        c.resume().then(() => { if (this._wantSting && !this._bgSuspended) this._trySting(); }).catch(() => {});
        const src = c.createBufferSource(); src.buffer = c.createBuffer(1, 1, 22050); src.connect(c.destination); src.start(0);
      }
      if (c.state === 'running' && this._wantSting) this._trySting();
      return c.state === 'running'; } catch (e) { return false; }
  }
  init() {
    if (this.ctx) { if (!this._bgSuspended) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    // reverb + noise buffers are filled in slices so AudioContext creation does not freeze the loader
    this.verb = ctx.createConvolver(); const vg = ctx.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.master);
    // tiny placeholder so wind can start immediately; full IR / noise fill off the critical path
    const nb = this.noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const nd = nb.getChannelData(0); let last = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; nd[i] = last * 3.5; }
    this.white = ctx.createBuffer(1, 4096, ctx.sampleRate); const wd = this.white.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this._fillAudioBuffers();
    // wind bed
    const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true; this._windSrc = src;
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 400;
    this.windG = ctx.createGain(); this.windG.gain.value = 0.15;
    src.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.music); src.start();
    this.padG = ctx.createGain(); this.padG.gain.value = 0; this.padG.connect(this.music); this.padG.connect(this.verb);
    this.mode = this.mode || 'boot'; this.applyVolumes();
    this._tick = setInterval(() => this.ambientTick(), 1000);
    this.chordIdx = 0;
  }
  async _fillAudioBuffers() {
    const ctx = this.ctx; if (!ctx) return;
    const fill = async (data, fn) => {
      const step = 8192;
      for (let i = 0; i < data.length; i += step) {
        fn(data, i, Math.min(data.length, i + step));
        if (i + step < data.length) await new Promise(r => (typeof requestIdleCallback === 'function' ? requestIdleCallback(r, { timeout: 32 }) : requestAnimationFrame(r)));
      }
    };
    const irLen = Math.floor(ctx.sampleRate * 1.2), ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      await fill(d, (arr, a, b) => { for (let i = a; i < b; i++) arr[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3); });
    }
    try { this.verb.buffer = ir; } catch (e) { /* ignore */ }
    const nb = this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = nb.getChannelData(0); let last = 0;
    await fill(d, (arr, a, b) => { for (let i = a; i < b; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; arr[i] = last * 3.5; } });
    this.white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const wd2 = this.white.getChannelData(0);
    await fill(wd2, (arr, a, b) => { for (let i = a; i < b; i++) arr[i] = Math.random() * 2 - 1; });
    if (this.windF && this.noiseBuf) {
      try { if (this._windSrc) this._windSrc.stop(); } catch (e) { /* ignore */ }
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; this._windSrc = src;
      src.connect(this.windF); try { src.start(); } catch (e) { /* ignore */ }
    }
  }
  applyVolumes() { if (!this.ctx) return;
    if (this._bgSuspended) { this._muteBuses && this._muteBuses(); return; }
    this.master.gain.value = this.s.vol; this.music.gain.value = this.s.music;
  }
  setMood(mode) { if (!this.ctx || this._bgSuspended) return; this.mode = mode;
    const t = this.ctx.currentTime;
    const wind = { menu: 0.10, day: 0.07, evening: 0.14, night: 0.3, tense: 0.32, sad: 0.12, loading: 0.08 }[mode] ?? 0.15;
    this.windG.gain.setTargetAtTime(wind, t, 1.5);
    this.windF.frequency.setTargetAtTime(mode === 'day' ? 900 : 380, t, 1.5);
    if (mode === 'menu') this.playMenuTheme();
    else if (mode === 'loading') this.playLoadingLoop();
    else { this._stopTrack('menu', 0.8); this._stopTrack('loading', 0.45); }
  }
  // ---- v1.9.23/v1.9.24 scored tracks (menu theme, studio ident, loading loop). They ride `this.music`, so the Music slider applies.
  async loadTracks() {
    if (this._tracksP) return this._tracksP;
    const base = (import.meta.env && import.meta.env.BASE_URL) || './';
    const files = { menu: 'music/atq-menu-theme.mp3', sting: 'music/atq-studio-sting.mp3', loading: 'music/atq-loading-loop.mp3' }; // v1.9.135: approved original voice + new bed; keep atq-studio-intro.mp3 in the repo
    this._tracksP = Promise.all(Object.entries(files).map(async ([k, rel]) => {
      try {
        const r = await fetch(base + rel);
        if (!r.ok) throw new Error(r.status);
        const ab = await r.arrayBuffer();
        this.init();
        const dec = this.ctx.decodeAudioData(ab.slice(0));
        const buf = dec && dec.then ? await dec : await new Promise((res, rej) => this.ctx.decodeAudioData(ab.slice(0), res, rej));
        this._tbuf = this._tbuf || {}; this._tbuf[k] = buf;
      } catch (e) { console.warn('scored track failed', k, e); }
    })).then(() => {
      if (this.mode === 'menu') this.playMenuTheme();
      else if (this.mode === 'loading') this.playLoadingLoop();
      return this._tbuf || {};
    });
    return this._tracksP;
  }
  _fadeGain(g, to, sec) {
    if (!this.ctx || !g) return;
    const t = this.ctx.currentTime, d = Math.max(0.02, sec);
    try { g.gain.cancelScheduledValues(t); } catch (e) { /* ignore */ }
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(to, t + d);
  }
  _startTrack(key, { loop = false, fade = 0.6, gain = 1 } = {}) {
    if (this._bgSuspended || !this.ctx || !this._tbuf || !this._tbuf[key]) { this._logAud && this._logAud('track-skip', { key, bg: !!this._bgSuspended, has: !!(this._tbuf && this._tbuf[key]) }); return null; }
    this._stopTrack(key, 0.04);
    const src = this.ctx.createBufferSource();
    src.buffer = this._tbuf[key]; src.loop = !!loop;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(this.music);
    try { src.start(); } catch (e) { return null; }
    this._fadeGain(g, gain, fade);
    this._tplay = this._tplay || {};
    const rec = { src, g };
    this._tplay[key] = rec;
    src.onended = () => { if (this._tplay && this._tplay[key] === rec) delete this._tplay[key]; };
    this._logAud && this._logAud('track', { key });
    return rec;
  }
  _stopTrack(key, fade = 0.5) {
    const rec = this._tplay && this._tplay[key]; if (!rec) return;
    delete this._tplay[key];
    this._fadeGain(rec.g, 0, fade);
    try { rec.src.stop(this.ctx.currentTime + Math.max(0.05, fade) + 0.05); } catch (e) { /* already stopped */ }
  }
  playSting() { this._wantSting = true; this._trySting(); }
  // v1.9.135: iOS Safari often leaves AudioContext suspended until a later tap. Keep the ident
  // pending and retry from unlock() / first-tap, but cancel once a chapter starts.
  _trySting() {
    if (!this._wantSting || this._bgSuspended) return false;
    if (this._tplay && this._tplay.sting) { this._wantSting = false; return true; }
    this.init();
    if (!this.ctx || this._bgSuspended) return false;
    if (this.ctx.state !== 'running') {
      try { this.ctx.resume().then(() => { if (this._wantSting && !this._bgSuspended) this._trySting(); }).catch(() => {}); } catch (e) { /* ignore */ }
      if (this.ctx.state !== 'running') return false;
    }
    if (this._tbuf && this._tbuf.sting) {
      const rec = this._startTrack('sting', { loop: false, fade: 0.06, gain: 1 });
      if (rec) { this._wantSting = false; return true; }
      return false;
    }
    this.sting();
    return false;
  }
  cancelSting() { this._wantSting = false; try { this._stopTrack('sting', 0.2); } catch (e) { /* ignore */ } }
  playMenuTheme() { this.init(); if (this._tplay && this._tplay.menu) return; this._stopTrack('loading', 0.5); this._startTrack('menu', { loop: true, fade: 0.9, gain: 0.9 }); }
  playLoadingLoop() { this.init(); if (this._tplay && this._tplay.loading) return; this._stopTrack('menu', 0.45); this._startTrack('loading', { loop: true, fade: 0.5, gain: 0.85 }); }
  stopScored(fade = 0.6) { this._stopTrack('menu', fade); this._stopTrack('loading', fade); this._stopTrack('sting', Math.min(0.35, fade)); }
  // v1.9.132: immediately mute and stop every source. ctx.suspend() is async and can
  // lose the race when iOS/Android fully closes the app, which left a little wind/menu/engine sound.
  _muteBuses() {
    try { if (this.master) { this.master.gain.cancelScheduledValues(0); this.master.gain.value = 0; } } catch (e) { /* ignore */ }
    try { if (this.music) this.music.gain.value = 0; } catch (e) { /* ignore */ }
    try { if (this.sfx) this.sfx.gain.value = 0; } catch (e) { /* ignore */ }
    try { if (this.windG) { this.windG.gain.cancelScheduledValues(0); this.windG.gain.value = 0; } } catch (e) { /* ignore */ }
    try { if (this.padG) { this.padG.gain.cancelScheduledValues(0); this.padG.gain.value = 0; } } catch (e) { /* ignore */ }
  }
  _silenceMedia() {
    try {
      document.querySelectorAll('video, audio').forEach(el => {
        try { if (!el.paused) { el.dataset.atqBg = '1'; el.pause(); } } catch (err) { /* ignore */ }
        try { el.muted = true; el.volume = 0; } catch (err) { /* ignore */ }
      });
    } catch (e) { /* ignore */ }
    try { if (navigator.mediaSession) { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } } catch (e) { /* ignore */ }
    try { if (navigator.audioSession) navigator.audioSession.type = 'none'; } catch (e) { /* ignore */ }
  }
  suspendAll() {
    this._logAud && this._logAud('suspend');
    this._bgSuspended = true;
    this._muteBuses();
    try { this.stopScored && this.stopScored(0.01); } catch (e) { /* ignore */ }
    try { this.stopVoice && this.stopVoice(); } catch (e) { /* ignore */ }
    try { this._stopSrc && this._stopSrc(this.rainSrc); } catch (e) { /* ignore */ }
    try { this._stopSrc && this._stopSrc(this.truckSrc); } catch (e) { /* ignore */ }
    try { this._stopSrc && this._stopSrc(this.revSrc); } catch (e) { /* ignore */ }
    try { this._stopSrc && this._stopSrc(this.tireSrc); } catch (e) { /* ignore */ }
    try { this._stopSrc && this._stopSrc(this.windSrc); } catch (e) { /* ignore */ }
    this.rainSrc = this.truckSrc = this.revSrc = this.tireSrc = this.windSrc = null;
    if (this._en) { try { this._en.o.stop(); } catch (e) { /* ignore */ } this._en = null; }
    try { if (this._loops) { for (const s of [...this._loops]) this._stopSrc(s); this._loops.clear(); } } catch (e) { /* ignore */ }
    try { if (this._held) { for (const s of [...this._held]) this._stopSrc(s); this._held.clear(); } } catch (e) { /* ignore */ }
    try { if (this._windSrc) this._windSrc.stop(); } catch (e) { /* ignore */ }
    this._windSrc = null;
    this._silenceMedia();
    try { if (this.ctx && this.ctx.state !== 'closed') this.ctx.suspend().catch(() => {}); } catch (e) { /* ignore */ }
  }
  resumeAll() {
    if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) return;
    this._bgSuspended = false;
    this._logAud && this._logAud('resume');
    try { this.applyVolumes && this.applyVolumes(); } catch (e) { /* ignore */ }
    try {
      const c = this.ctx;
      // Android/iOS can leave the context 'interrupted' or stuck after suspend().
      // Resume whenever it is not running, not only when state === 'suspended'.
      if (c && c.state !== 'closed' && c.state !== 'running') {
        c.resume().catch(() => {});
        try {
          const src = c.createBufferSource();
          src.buffer = c.createBuffer(1, 1, 22050);
          src.connect(c.destination);
          src.start(0);
        } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }
    try {
      document.querySelectorAll('video, audio').forEach(el => {
        // _silenceMedia muted EVERY media element and zeroed volume; only
        // playing ones were tagged. Restore volume on all, and only auto-play
        // the ones we paused.
        try { if (el.volume === 0) el.volume = 1; } catch (err) { /* ignore */ }
        if (el.dataset.atqBg === '1') {
          delete el.dataset.atqBg;
          try { el.muted = false; } catch (err) { /* ignore */ }
          try { const p = el.play(); p && p.catch && p.catch(() => {}); } catch (err) { /* ignore */ }
        }
      });
    } catch (e) { /* ignore */ }
    // Restart the looping wind bed if init() already created one (stopGameplay/suspend tore it down).
    try {
      if (this.ctx && this.windF && this.noiseBuf && !this._windSrc) {
        const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; this._windSrc = src;
        src.connect(this.windF); src.start();
      }
    } catch (e) { /* ignore */ }
  }
  audSnapshot() {
    const g = (node) => { try { return node && +node.gain.value.toFixed(3); } catch (e) { return null; } };
    return {
      ctx: this.ctx ? this.ctx.state : 'none',
      bg: !!this._bgSuspended,
      master: g(this.master), music: g(this.music), sfx: g(this.sfx),
      log: (this._audLog || []).slice(-24),
    };
  }
  _logAud(kind, extra) {
    try {
      this._audLog = this._audLog || [];
      this._audLog.push({ t: Date.now(), kind, ctx: this.ctx ? this.ctx.state : 'none', bg: !!this._bgSuspended, ...(extra || {}) });
      if (this._audLog.length > 40) this._audLog.shift();
    } catch (e) { /* ignore */ }
  }
  tone(freq, dur, type = 'sine', vol = 0.05, dest, attack = 0.8) { if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(dest || this.padG); o.start(t); o.stop(t + dur + 0.1); return o;
  }
  ambientTick() { if (!this.ctx || this._bgSuspended) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const m = this.mode, t = this.ctx.currentTime;
    this.padG.gain.setTargetAtTime(m === 'tense' ? 0.5 : 0.8, t, 1);
    // music pad every 6s
    if (m === 'menu' && this._tplay && this._tplay.menu) return;
    if (m === 'loading' && this._tplay && this._tplay.loading) return;
    if ((this._n = (this._n || 0) + 1) % 6 === 0) {
      const sets = {
        day: [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]],
        evening: [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 233, 293.7], [164.8, 207.7, 246.9]],
        sad: [[220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [130.8, 196, 261.6, 329.6], [146.8, 174.6, 220, 293.7]],
        night: [[55, 82.4, 116.5], [51.9, 77.8, 110]], tense: [[55, 58.3, 82.4], [49, 51.9, 73.4]], menu: [[55, 82.4, 98], [49, 73.4, 92.5]]
      }[m] || [];
      if (sets.length) { const ch = sets[this.chordIdx++ % sets.length]; ch.forEach(f => this.tone(f, 7, m === 'day' || m === 'sad' ? 'triangle' : 'sawtooth', m === 'day' ? 0.018 : 0.012, null, 2)); }
    }
    if (m === 'day' && Math.random() < 0.35) this.bird();
    if ((m === 'evening' || m === 'night' || m === 'menu') && Math.random() < 0.05) this.siren(0.02);
    if ((m === 'night' || m === 'tense') && Math.random() < 0.08) this.dog();
  }
  bird() { if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    const f = 2500 + Math.random() * 1500; o.frequency.setValueAtTime(f, t);
    for (let i = 0; i < 3; i++) { o.frequency.linearRampToValueAtTime(f * 1.3, t + i * 0.12 + 0.05); o.frequency.linearRampToValueAtTime(f, t + i * 0.12 + 0.1); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.4);
    o.connect(g); g.connect(this.music); g.connect(this.verb); o.start(); o.stop(t + 0.5); }
  siren(vol = 0.03, dur = 8) { if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 900;
    for (let i = 0; i < dur; i++) { o.frequency.setValueAtTime(650, t + i); o.frequency.linearRampToValueAtTime(950, t + i + 0.5); o.frequency.linearRampToValueAtTime(650, t + i + 1); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 2); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.verb); o.start(); o.stop(t + dur); }
  /** AQG-96 horde night: a far-off air-raid wail (two rising/falling sweeps through a low-pass + the room reverb so it sounds distant), then a low horn blast. Pure WebAudio, no sample files. kind: 'warn' | 'start' */
  hordeSiren(kind = 'warn', vol = 0.16) { if (!this.ctx || this._bgSuspended) return; try { const ctx = this.ctx, t = ctx.currentTime, dur = kind === 'start' ? 7 : 9;
      const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 760; f.Q.value = .7;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 1.6); g.gain.setValueAtTime(vol, t + dur - 2.2); g.gain.linearRampToValueAtTime(0, t + dur);
      f.connect(g); g.connect(this.sfx); if (this.verb) g.connect(this.verb);
      for (const [type, mul, det] of [['sawtooth', 1, 0], ['triangle', 2.005, 0]]) { const o = ctx.createOscillator(); o.type = type; const og = ctx.createGain(); og.gain.value = mul > 1 ? .35 : 1; o.detune.value = det;
        const cyc = kind === 'start' ? 3.4 : 4.4; for (let k = 0; k * cyc < dur; k++) { const a = t + k * cyc; o.frequency.setValueAtTime(330 * mul, a); o.frequency.linearRampToValueAtTime(560 * mul, a + cyc * .5); o.frequency.linearRampToValueAtTime(330 * mul, a + cyc); }
        o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + .1); }
      if (kind === 'start') { const h = ctx.createOscillator(), hg = ctx.createGain(), hf = ctx.createBiquadFilter(); h.type = 'sawtooth'; h.frequency.value = 82; hf.type = 'lowpass'; hf.frequency.value = 420; const t2 = t + dur - .4; hg.gain.setValueAtTime(0, t2); hg.gain.linearRampToValueAtTime(.2, t2 + .15); hg.gain.setValueAtTime(.2, t2 + 1.8); hg.gain.linearRampToValueAtTime(0, t2 + 2.6); h.connect(hf); hf.connect(hg); hg.connect(this.sfx); if (this.verb) hg.connect(this.verb); h.start(t2); h.stop(t2 + 2.7); }
    } catch (e) { /* audio */ } }
  dog() { if (!this.ctx) return; for (let i = 0; i < 3; i++) setTimeout(() => this.noise(0.15, 500, 0.02, 'bandpass'), i * 350); }
  noise(dur, freq, vol, type = 'lowpass', q = 1) { if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.white; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.verb); s.start(); s.stop(t + dur + 0.05); }
  glass() { if (!this.ctx) return; for (let i = 0; i < 8; i++) setTimeout(() => { this.noise(0.3, 3000 + Math.random() * 4000, 0.25, 'bandpass', 8); this.tone(2000 + Math.random() * 3000, 0.25, 'sine', 0.04, this.sfx, 0.005); }, i * 40 + Math.random() * 60); }
  hit() { if (!this.ctx) return; this.noise(0.15, 400, 0.6); this.tone(90, 0.2, 'sine', 0.4, this.sfx, 0.005); }
  swing() { if (!this.ctx) return; this.noise(0.18, 1200, 0.15, 'bandpass', 2); }
  hurt() { try { window.__padRumble && window.__padRumble('hurt'); } catch (e) { /* PAD-HOOK: controller rumble */ } if (!this.ctx) return; this.tone(120, 0.4, 'sawtooth', 0.15, this.sfx, 0.01); this.noise(0.3, 300, 0.4); }
  groan(vol = 0.1) { if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; const b = 70 + Math.random() * 50; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * 0.7, t + 1.4);
    f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 300; f.Q.value = 3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.3); g.gain.linearRampToValueAtTime(0, t + 1.5);
    o.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.verb); o.start(); o.stop(t + 1.6); }
  thud() { if (!this.ctx) return; this.tone(55, 0.6, 'sine', 0.6, this.sfx, 0.005); this.noise(0.4, 200, 0.5); }
  crash() { if (!this.ctx) return; this.noise(1.4, 800, 0.9); this.glass(); this.thud(); }
  heartbeat() { if (!this.ctx) return; this.tone(50, 0.15, 'sine', 0.4, this.sfx, 0.01); setTimeout(() => this.tone(45, 0.15, 'sine', 0.3, this.sfx, 0.01), 250); }
  staticBurst(dur = 1.5) { if (!this.ctx) return; this.noise(dur, 2500, 0.08, 'bandpass', 0.5); }
  sting() { if (!this.ctx || this._bgSuspended) return; if (this._tbuf && this._tbuf.sting) { this.playSting(); return; } this.tone(55, 4, 'sawtooth', 0.08, this.sfx, 0.05); [110, 164.8, 220, 329.6].forEach((f, i) => setTimeout(() => this.tone(f, 3.5, 'triangle', 0.05, this.verb, 0.4), 200 + i * 120)); this.noise(2.5, 6000, 0.05, 'highpass'); }
  radioJingle() { if (!this.ctx) return; [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'square', 0.02, this.sfx, 0.01), i * 160)); }
  // narration files
  // trailer score: deep detuned drone + slow swells
  drone(on) { if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    if (on && !this._dr) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.music); g.connect(this.verb);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.connect(g);
      this._dr = { g, os: [36.7, 36.9, 55, 73.4].map(fr => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); return o; }) };
      g.gain.linearRampToValueAtTime(0.09, t + 6); }
    if (!on && this._dr) { const d = this._dr; this._dr = null; d.g.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => d.os.forEach(o => o.stop()), 800); } }
  boom() { if (!this.ctx) return; this.tone(32, 3, 'sine', 0.7, this.sfx, 0.01); this.noise(2.2, 120, 0.6); this.tone(65, 4, 'triangle', 0.06, this.verb, 0.05); }

  // action soundtrack: synthesized drum + bass loop (level 0 off, 1 groove, 2 full fight)
  beat(level) { if (!this.ctx) return; this._bl = level;
    if (level && !this._bt) { let step = 0; const ctx = this.ctx;
      this._bt = setInterval(() => { if (!this._bl || ctx.state !== 'running') return; const s = step++ % 16, L = this._bl;
        if (s % 4 === 0 || (L > 1 && s === 10)) { this.tone(52, 0.25, 'sine', 0.35, this.music, 0.003); }
        if (s === 4 || s === 12) this.noise(0.18, 1800, L > 1 ? 0.28 : 0.16, 'bandpass', 0.7);
        if (L > 1 && s % 2 === 1) this.noise(0.04, 8000, 0.05, 'highpass');
        const bass = [41.2, 41.2, 49, 36.7][Math.floor(step / 16) % 4];
        if (s % 4 === 2 || (L > 1 && s % 4 === 3)) this.tone(bass * 2, 0.14, 'sawtooth', 0.05, this.music, 0.005);
        if (L > 1 && s === 0 && Math.random() < .5) this.tone(bass * 4, 0.9, 'square', 0.015, this.verb, 0.05);
      }, 125); }
    if (!level && this._bt) { clearInterval(this._bt); this._bt = null; } }
  bonk() { if (!this.ctx) return; this.tone(660, 0.35, 'triangle', 0.25, this.sfx, 0.002); this.tone(990, 0.25, 'sine', 0.12, this.sfx, 0.002); this.noise(0.08, 2000, 0.4); }
  explode() { if (!this.ctx) return; this.boom(); this.noise(2.8, 500, 1.0); setTimeout(() => this.noise(1.5, 2500, 0.3, 'bandpass'), 200); }
  pickup() { if (!this.ctx) return; [784, 1175].forEach((f, i) => setTimeout(() => this.tone(f, 0.2, 'triangle', 0.08, this.sfx, 0.005), i * 90)); }
  bark() { if (!this.ctx) return; this.noise(0.12, 700, 0.35, 'bandpass', 3); this.tone(380, 0.1, 'square', 0.05, this.sfx, 0.005); }
  engine(on, rpm = 0) { if (!this.ctx) return; const ctx = this.ctx;
    if (on && !this._en) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0.05; o.connect(f); f.connect(g); g.connect(this.sfx); o.start(); this._en = { o, g }; }
    if (this._en) { if (!on) { this._en.o.stop(); this._en = null; return; } this._en.o.frequency.setTargetAtTime(35 + rpm * 60, ctx.currentTime, 0.1); } }
  scream(vol = 0.12) { if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; const b = 600 + Math.random() * 300; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * 1.5, t + 0.25); o.frequency.linearRampToValueAtTime(b * 0.8, t + 1.3);
    o2.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 40; o2.connect(lg); lg.connect(o.frequency);
    f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.linearRampToValueAtTime(0, t + 1.4);
    o.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.verb); o.start(); o2.start(); o.stop(t + 1.5); o2.stop(t + 1.5); }
  shot(kind = 'pistol') { if (!this.ctx) return; const big = kind === 'shotgun' || kind === 'sniper' || kind === 'revolver';
    this.noise(big ? 0.5 : 0.22, big ? 900 : 1600, big ? 1.0 : 0.7); this.tone(big ? 60 : 110, 0.15, 'square', 0.25, this.sfx, 0.002); }
  click() { if (!this.ctx) return; this.tone(1800, 0.04, 'square', 0.05, this.sfx, 0.001); }
  splat() { if (!this.ctx) return; this.noise(0.25, 350, 0.5, 'lowpass', 2); this.noise(0.12, 900, 0.2, 'bandpass', 4); }
}

// ---------- v1.3.2 sample layer ----------
// Recorded/rendered samples in public/sfx (Kenney CC0, procedurally synthesized SFX, ElevenLabs gunshots / screams / voices — see CREDITS.md).
// Every method falls back to the synthesized version above if its sample has not loaded yet.
export const vhash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
// Bump SFX_VER whenever public/sfx gun/flame/saw files change so phones fetch the new bytes.
export const SFX_VER = '19153qc';
const BASE = (import.meta.env && import.meta.env.BASE_URL || '/') + 'sfx/';
const FAM = { thunder: 3, z_growl: 6, z_moan: 4, z_attack: 3, z_eat: 3, z_chew: 4, z_tear: 3, scream: 4, acid_spit: 2, acid_sizzle: 2, acid_splat: 2, tank_charge: 2, tank_stomp: 2, car_hit_soft: 2, car_hit_mid: 2, car_hit_hard: 2, zed_thud: 2, car_glass: 2,
  step_concrete: 5, step_grass: 5, step_wood: 5, punch: 5, bat: 5, flesh: 5, metal: 5, shell: 5, plank: 5, glass: 5, cloth: 2, step_mud: 5, step_asphalt: 5, z_shuffle: 4, breath: 4, jump: 2, land: 2, squelch: 3 };
// Per-profile ElevenLabs zombie vocals (public/sfx/zvo_{profile}_{kind}{i}.mp3). Missing files fall back to the old synth banks.
const ZVO_CIV = { idle: 3, alert: 2, attack: 3, hurt: 2, death: 2 };
const ZVO_TEEN = { idle: 2, alert: 2, attack: 2, hurt: 2, death: 2 };
const ZVO_BOSS = { idle: 2, alert: 2, attack: 3, hurt: 2, death: 2, roar: 3 };
const ZVO_KIND = { idle: 2, alert: 2, attack: 2, hurt: 2, death: 2 };
const ZVO_VAR = { idle: 1, alert: 1, attack: 1, hurt: 1, death: 1 };
const ZVO_VAR_IDS = ['rasp_m','rasp_f','gut_m','gut_f','moan_m','moan_f','wet_m','wet_f','old_m','old_f','young_m','young_f','shriek_m','shriek_f','hollow_m','hag_m','bark_m','wheeze_f'];
[['male', ZVO_CIV], ['female', ZVO_CIV], ['elder', ZVO_CIV], ['brute', ZVO_CIV], ['gurgler', ZVO_CIV],
  ['teen_m', ZVO_TEEN], ['teen_f', ZVO_TEEN], ['boss_m', ZVO_BOSS], ['boss_f', ZVO_BOSS],
  ['runner', ZVO_KIND], ['tank', Object.assign({}, ZVO_KIND, { roar: 2 })], ['spitter', ZVO_KIND],
  ['feed', { eat: 3, chew: 3 }]].forEach(([p, cats]) => { for (const k in cats) FAM['zvo_' + p + '_' + k] = cats[k]; });
ZVO_VAR_IDS.forEach(p => { for (const k in ZVO_VAR) FAM['zvo_' + p + '_' + k] = ZVO_VAR[k]; });
const ZVO_FALLBACK = { runner: 'teen_m', tank: 'brute', spitter: 'gurgler',
  rasp_m: 'male', rasp_f: 'female', gut_m: 'brute', gut_f: 'female', moan_m: 'male', moan_f: 'female',
  wet_m: 'gurgler', wet_f: 'gurgler', old_m: 'elder', old_f: 'elder', young_m: 'teen_m', young_f: 'teen_f',
  shriek_m: 'teen_m', shriek_f: 'teen_f', hollow_m: 'elder', hag_m: 'brute', bark_m: 'brute', wheeze_f: 'female' };
const ZVO_CD = { idle: 3.4, alert: 3.8, attack: 1.15, hurt: .5, death: 0, eat: 2.2, chew: 1.7, roar: 3.2 };
const ZVO_MAXD = { idle: 36, alert: 46, attack: 26, hurt: 24, death: 42, eat: 16, chew: 16, roar: 70 };
const ZVO_CONCUR = { idle: 3, alert: 2, attack: 3, hurt: 3, death: 3, eat: 2, chew: 2, roar: 2 };
const ZVO_VOL = { idle: 1, alert: 1, attack: 1, hurt: 1, death: 1, eat: 1, chew: 1, roar: 1 };
const GUN_IDS = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'saw', 'lever', 'auto12', 'handcannon', 'harpoon', 'minigun', 'sniper', 'crossbow', 'flamer', 'launcher'];
const GUN_VOL = { pistol: .95, revolver: 1, smg: .72, shotgun: 1, rifle: .75, saw: .82, lever: 1, auto12: .85, handcannon: 1, harpoon: .9, minigun: .68, sniper: 1, crossbow: .85, flamer: .8, launcher: .95 };
const NO_SHELL = { shotgun: 1, auto12: 1, flamer: 1, crossbow: 1, harpoon: 1, launcher: 1, minigun: 1 };
const RELOAD_OF = { pistol: 'pistol', handcannon: 'pistol', revolver: 'revolver', smg: 'smg', shotgun: 'shotgun', auto12: 'shotgun', rifle: 'rifle', sniper: 'rifle', saw: 'heavy', minigun: 'heavy', lever: 'lever', crossbow: 'crossbow', flamer: 'flamer', launcher: 'launcher', harpoon: 'harpoon' };
const CLICK_OF = { pistol: 'pistol', smg: 'pistol', handcannon: 'pistol', revolver: 'revolver', shotgun: 'shotgun', auto12: 'shotgun', rifle: 'rifle', saw: 'rifle', minigun: 'rifle', lever: 'rifle', sniper: 'rifle', crossbow: 'pistol', flamer: 'rifle', launcher: 'shotgun', harpoon: 'rifle' };
const ONE = ['explosion', 'rain_loop', 'truck_loop', 'boss_roar', 'reload_out', 'reload_in', 'door_open', 'creak', 'knife', 'coins', 'chop', 'roll', 'alarm_loop', 'wind_loop', 'tire_loop', 'car_engine_idle', 'car_engine_rev', 'tire_skid', 'car_horn',
  ...GUN_IDS.map(id => 'gun_' + id), 'flame_loop', 'melee_saw', 'reload_pistol', 'reload_revolver', 'reload_smg', 'reload_shotgun', 'reload_rifle', 'reload_lever', 'reload_heavy', 'reload_crossbow', 'reload_flamer', 'reload_launcher', 'reload_harpoon',
  'click_pistol', 'click_revolver', 'click_shotgun', 'click_rifle'];
const P = AudioSys.prototype, O = {};
['init', 'applyVolumes', 'setMood', 'ambientTick', 'shot', 'hit', 'swing', 'hurt', 'groan', 'thud', 'crash', 'explode', 'pickup', 'engine', 'scream', 'click', 'splat', 'glass'].forEach(k => O[k] = P[k]);
P.init = function () { const first = !this.ctx; O.init.call(this); if (!first || !this.ctx) return;
  this.bufs = {}; this.loading = {}; this.voiceBus = this.ctx.createGain(); this.voiceBus.connect(this.master); this.amb = this.ctx.createGain(); this.amb.connect(this.music);
  this.gunBus = this.ctx.createDynamicsCompressor(); this.gunBus.threshold.value = -10; this.gunBus.knee.value = 10; this.gunBus.ratio.value = 5; this.gunBus.attack.value = 0.002; this.gunBus.release.value = 0.15; this.gunBus.connect(this.sfx);
  this.lastBark = 0; this.applyVolumes();
  const names = ONE.slice(); for (const f in FAM) for (let i = 0; i < FAM[f]; i++) names.push(f + i);
  fetch(BASE + 'manifest.json?v=' + SFX_VER).then(r => r.json()).then(m => { this.man = m; }).catch(() => {});
  // Decode a small core set now; the rest pump in idle time so chapter load / shader compile is not fighting 200+ decodes.
  this.SFX_VER = SFX_VER;
  const CORE = new Set(['explosion', 'rain_loop', 'truck_loop', 'boss_roar', 'reload_out', 'reload_in', 'door_open', 'creak', 'knife', 'coins', 'chop', 'roll', 'car_engine_idle', 'car_hit_soft0', 'car_hit_mid0', 'car_hit_hard0', 'car_glass0', 'metal0', 'glass0',
    'gun_pistol', 'gun_rifle', 'gun_shotgun', 'gun_smg', 'gun_flamer', 'gun_saw', 'flame_loop', 'melee_saw', 'reload_pistol', 'reload_rifle', 'reload_shotgun', 'click_pistol', 'click_rifle',
    'step_concrete0', 'step_concrete1', 'step_grass0', 'step_grass1', 'punch0', 'punch1', 'flesh0', 'flesh1', 'bat0',
    'z_growl0', 'z_growl1', 'z_attack0', 'z_moan0', 'scream0', 'scream1']);
  const core = names.filter(n => CORE.has(n));
  // Lazy-load zombie vocals on first use so boot is not fetching 100+ new clips.
  this._sfxRest = names.filter(n => !CORE.has(n) && !n.startsWith('zvo_'));
  let i = 0; const next = () => { if (i < core.length) this.load(core[i++]).finally(next); else if (!MOBILE) this._pumpSfx(); }; for (let k = 0; k < 2; k++) next();
};
P.applyVolumes = function () { O.applyVolumes.call(this); if (!this.ctx) return; this.sfx.gain.value = this.s.sfxVol ?? 1; if (this.voiceBus) this.voiceBus.gain.value = this.s.voices === false ? 0 : (this.s.voiceVol ?? 1); };
P.load = function (name) { if (this.bufs[name]) return Promise.resolve(this.bufs[name]); if (this.loading[name]) return this.loading[name];
  return this.loading[name] = fetch(BASE + name + '.mp3?v=' + SFX_VER).then(r => { if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw 0; return r.arrayBuffer(); })
    .then(a => new Promise((res, rej) => { const q = this.ctx.decodeAudioData(a, res, rej); if (q && q.catch) q.catch(rej); })).then(b => (this.bufs[name] = b)).catch(() => null); };
P._pumpSfx = function () {
  if (this._sfxPump) return;
  const q = this._sfxRest; if (!q || !q.length) return;
  this._sfxPump = true;
  const step = () => {
    if (this._sfxHold) { this._sfxPump = false; return; }
    if (!q.length) { this._sfxPump = false; return; }
    const n = q.shift();
    this.load(n).finally(() => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(step, { timeout: 240 });
      else setTimeout(step, 24);
    });
  };
  step();
};
// play a sample; returns the source node, or null if not loaded (caller then uses the synth fallback)
// v1.4.1 3D audio: audio.at(pos) tags the next sample(s) in this tick with a world position -> PannerNode (equalpower for phones),
// inverse distance falloff, distance low-pass, and a hard cap on simultaneous sounds (far/quiet ones are dropped first).
const DUMMY = { g: { gain: { value: 0, setTargetAtTime() {} } }, playbackRate: { setTargetAtTime() {} }, stop() {}, dummy: true };
const MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent); const MAXV = MOBILE ? 18 : 30;
P.at = function (p) { if (!p) return this; this._at = { x: p.x, y: p.y ?? 1, z: p.z }; if (!this._atQ) { this._atQ = 1; queueMicrotask(() => { this._at = null; this._atQ = 0; }); } return this; };
P.listen = function (cam, indoors) { if (!this.ctx) return; const L = this.ctx.listener, e = cam.matrixWorld.elements, t = this.ctx.currentTime; const x = e[12], y = e[13], z = e[14];
  this.lpos = { x, y, z }; if (L.positionX) { L.positionX.setTargetAtTime(x, t, .02); L.positionY.setTargetAtTime(y, t, .02); L.positionZ.setTargetAtTime(z, t, .02); L.forwardX.setTargetAtTime(-e[8], t, .02); L.forwardY.setTargetAtTime(-e[9], t, .02); L.forwardZ.setTargetAtTime(-e[10], t, .02); L.upX.setTargetAtTime(e[4], t, .02); L.upY.setTargetAtTime(e[5], t, .02); L.upZ.setTargetAtTime(e[6], t, .02); }
  else { L.setPosition(x, y, z); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
  if (indoors !== this.indoors) { this.indoors = indoors; if (this._session === 'story') { this.rain(this.rainOn !== false, indoors ? .05 : .16); this.wind(true, indoors ? .02 : .1); } } };
P.dist = function (p) { const l = this.lpos; if (!l || !p) return 0; const dx = p.x - l.x, dy = (p.y ?? 1) - l.y, dz = p.z - l.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); };
P.play = function (name, o = {}) { if (!this.ctx || this._bgSuspended) { this._logAud && this._logAud('sfx-skip', { name, ctx: this.ctx ? this.ctx.state : 'none' }); return null; } let n = name; if (FAM[name]) n = name + Math.floor(Math.random() * FAM[name]);
  const pos = o.pos || (o.flat ? null : this._at); const d = pos ? this.dist(pos) : 0; const maxD = o.maxD || 70;
  if (pos && d > maxD) return DUMMY; this.nAct = this.nAct || 0;
  if (this.nAct >= MAXV && !o.loop && (pos ? d > 6 : (o.vol ?? 1) < .4)) return DUMMY;
  const b = this.bufs[n]; if (!b) { this.load(n); return null; }
  const impact = /^(car_hit_|car_glass|zed_thud|metal|glass)/.test(n);
  if (impact && !o.loop) { this._impN = this._impN || 0; if (this._impN >= 2) return DUMMY; this._impN++; }
  const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = !!o.loop; s.playbackRate.value = (o.rate || 1) * (1 + (o.jit ?? .06) * (Math.random() * 2 - 1));
  g.gain.value = o.vol ?? 1; s.connect(g); let out = g;
  if (pos && this.ctx.createPanner) { const p = this.ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 2.5; p.maxDistance = maxD; p.rolloffFactor = o.roll ?? 1.1;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y ?? 1, pos.z);
    if (d > 14) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(700, 16000 / (1 + (d - 14) * .25)); out.connect(f); out = f; }
    out.connect(p); out = p; s.panner = p; }
  else if (o.pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
  out.connect(o.bus || this.sfx); if (o.verb || d > 20) g.connect(this.verb); else if (this.indoors && !o.loop && !o.flat && o.bus !== this.voiceBus && this.verb) { if (!this._roomSend) { this._roomSend = this.ctx.createGain(); this._roomSend.gain.value = .45; this._roomSend.connect(this.verb); } g.connect(this._roomSend); } // v1.9.52: interiors get a room reverb send
  if (!o.loop) { this.nAct++; s.onended = () => { this.nAct--; if (impact) this._impN = Math.max(0, (this._impN || 1) - 1); }; }
  s.start(this.ctx.currentTime + (o.delay || 0)); s.g = g; s._atqName = n; s._atqLoop = !!o.loop;
  if (o.loop) { this._loops = this._loops || new Set(); this._loops.add(s); const prev = s.onended; s.onended = () => { this._loops && this._loops.delete(s); if (typeof prev === 'function') prev(); }; }
  this._logAud && this._logAud('sfx', { name: n });
  return s; };
P.move = function (src, p) { if (src && src.panner && p) { const q = src.panner; if (q.positionX) { q.positionX.value = p.x; q.positionY.value = p.y ?? 1; q.positionZ.value = p.z; } else q.setPosition(p.x, p.y ?? 1, p.z); } };
// loop emitter attached to an object (car alarm, burning car, engine of NPC cars)
P.loopAt = function (name, p, vol = .5, o = {}) { const s = this.play(name, Object.assign({ loop: true, pos: p, vol, jit: 0 }, o)); return s && !s.dummy ? s : null; };
P.wind = function (on, vol = .1) { if (!this.ctx) return; if (on && !this.windSrc) { this.windSrc = this.play('wind_loop', { loop: true, vol: 0, bus: this.amb, jit: 0, flat: true }); if (!this.windSrc) return; }
  if (this.windSrc) this.windSrc.g.gain.setTargetAtTime(on ? vol : 0, this.ctx.currentTime, 1.5); };
P.footstep = function (surf, p, vol = .35, who = 'p') { const k = who === 'z' ? (Math.random() < .6 ? 'z_shuffle' : 'step_' + surf) : 'step_' + surf; this.play(k, { pos: p, vol: who === 'z' ? vol * .9 : vol, jit: .12, ref: who === 'p' ? 4 : 2, maxD: 30, rate: who === 'z' ? .85 : 1 }); };
P.breathe = function (vol = .25) { if (this.noKeem) return; this.play('breath', { vol, jit: .08, flat: true }); };
P.jumpS = function () { this.play('jump', { vol: .45, flat: true }); };
P.land = function (vol = .6) { this.play('land', { vol, flat: true }); this.play('cloth', { vol: .25, flat: true }); };
P.rollS = function () { if (!this.play('roll', { vol: .6, flat: true })) this.swing(); this.play('cloth', { vol: .35, rate: .8, flat: true }); };
P.squelch = function (vol = .7) { if (!this.play('squelch', { vol, jit: .12 })) this.splat(); };
P.tires = function (on, amt = 0) { if (!this.ctx) return; const name = this.bufs.tire_skid ? 'tire_skid' : 'tire_loop'; if (on && !this.tireSrc) this.tireSrc = this.play(name, { loop: true, vol: 0, jit: 0, flat: true }); if (this.tireSrc) this.tireSrc.g.gain.setTargetAtTime(on ? Math.min(.55, amt) : 0, this.ctx.currentTime, .08); };
P.shot = function (kind = 'pistol', so) { if (this._bgSuspended) return; const id = kind; const sil = !!(so && so.sil); // AQG-114: suppressed shot = same sample, far quieter, no room tail, a bit lower

  if (id === 'flamer') { this.flame(true); return; }
  const vol = GUN_VOL[id] ?? 1, verb = id !== 'crossbow';
  const opts = sil ? { vol: vol * .3, verb: false, jit: .05, rate: .86, bus: this.gunBus || this.sfx } : { vol, verb, jit: .05, bus: this.gunBus || this.sfx };
  const bang = (name) => this.play(name, opts);
  if (bang('gun_' + id)) { if (!NO_SHELL[id]) this.play('shell', { vol: .35, delay: .35 + Math.random() * .2 }); return; }
  // Family fallback uses another CURRENT gun sample only. Never the oscillator (O.shot) and never
  // the old FAM['gun_'+fam] bug, which always resolved to pistol (or synth) for every missing gun.
  const fam = { saw: 'minigun', lever: 'sniper', auto12: 'shotgun', handcannon: 'revolver', crossbow: 'pistol', launcher: 'shotgun', harpoon: 'sniper', minigun: 'rifle' }[id] || id;
  for (const alt of [fam, 'rifle', 'shotgun', 'smg', 'pistol']) {
    if (alt === id) continue;
    if (bang('gun_' + alt)) { if (!NO_SHELL[id]) this.play('shell', { vol: .35, delay: .35 + Math.random() * .2 }); return; }
  }
  this.load('gun_' + id); };
P.flame = function (on) {
  if (!this.ctx) return;
  if (this._bgSuspended) on = false;
  const vol = GUN_VOL.flamer ?? .8;
  if (on) {
    if (!this.flameSrc || this.flameSrc.dummy) {
      this.flameSrc = this.play('flame_loop', { loop: true, vol: 0, jit: 0, bus: this.gunBus || this.sfx, flat: true });
      if (!this.flameSrc || this.flameSrc.dummy) { this.flameSrc = null; this.load('flame_loop'); return; }
    }
    this.flameSrc.g.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.04);
    return;
  }
  if (!this.flameSrc) return;
  const src = this.flameSrc; this.flameSrc = null;
  src.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.07);
  setTimeout(() => { try { src.stop(); } catch (e) { /* already ended */ } }, 280);
};
P.sawMotor = function (o = {}) {
  if (this._bgSuspended) return;
  if (this.play('melee_saw', { vol: o.vol ?? .95, jit: .04, rate: o.rate || 1, bus: this.sfx, flat: true })) return;
  this.load('melee_saw');
};
P.hit = function () { if (!this.play(Math.random() < .5 ? 'punch' : 'bat', { vol: .9 })) O.hit.call(this); this.play('flesh', { vol: .5 }); };
P.swing = function () { if (!this.play('cloth', { vol: .5, rate: 1.4 })) O.swing.call(this); };
// v1.9.196 combat feel (existing samples only, no new audio files): a weighty melee contact (fist thump / bat crack / blade slice), a weapon-weight whoosh, and a gun-hit confirm
P.impact = function (kind = 'fists', o = {}) { const w = o.w || 0, vol = .8 + w * .2, d = o.delay || 0;
  if (kind === 'blade') { if (!this.play('flesh', { vol: vol * .95, rate: 1.05 - w * .1, delay: d })) O.hit.call(this); this.play('metal', { vol: .2 + w * .1, rate: 1.55, delay: d + .008 }); }
  else if (kind === 'blunt') { if (!this.play('bat', { vol, rate: .96 - w * .16, delay: d })) O.hit.call(this); this.play('flesh', { vol: .45, delay: d }); }
  else { if (!this.play('punch', { vol, rate: 1 - w * .12, delay: d })) O.hit.call(this); this.play('flesh', { vol: .4, delay: d }); }
  if (o.head) this.play('bat', { vol: .55, rate: 1.4, delay: d + .015 }); this.play('squelch', { vol: .22 + (o.head ? .15 : 0), delay: d + .02 }); };
P.whoosh = function (w = 0, delay = 0) { if (!this.play('cloth', { vol: .42 + w * .3, rate: 1.55 - w * .5, delay })) O.swing.call(this); };
P.gunHit = function (head, w = 0) { this.play('flesh', { vol: head ? .85 : .55, rate: head ? 1.12 : .96 - w * .1 }); if (head) this.play('bat', { vol: .5, rate: 1.55, delay: .01 }); try { this.tone(head ? 2300 : 1700, .05, 'square', head ? .06 : .035, this.sfx, .002); } catch (e) { /* tick */ } };

P.hurt = function () { O.hurt.call(this); this.play('punch', { vol: .6, rate: .8 }); if (Math.random() < .4) this.shout('keem_hurt'); };
P._zvoBump = function (kind) { this._zvoN = this._zvoN || {}; this._zvoN[kind] = (this._zvoN[kind] || 0) + 1; };
P._zvoDrop = function (kind) { if (this._zvoN) this._zvoN[kind] = Math.max(0, (this._zvoN[kind] || 1) - 1); };
P._zvoOf = function (z, kind) {
  if (!z) return { profile: kind === 'roar' ? 'boss_m' : 'male', pitch: 1 };
  if (z.boss && z.zvo && z.zvo.profile !== 'boss_m' && z.zvo.profile !== 'boss_f')
    z.zvo.profile = (z.zvo.fem || (z.look && (z.look.fem || z.look.rig === 'zombie_office'))) ? 'boss_f' : 'boss_m';
  return z.zvo || { profile: 'male', pitch: 1 };
};
P._zvoWarm = function (prof) {
  if (!prof || (this._zvoWarmed && this._zvoWarmed[prof])) return;
  (this._zvoWarmed = this._zvoWarmed || {})[prof] = 1;
  for (const k of ['idle', 'alert', 'attack', 'hurt', 'death', 'roar']) {
    const fam = 'zvo_' + prof + '_' + k;
    if (FAM[fam]) for (let i = 0; i < FAM[fam]; i++) this.load(fam + i);
  }
};
P.zVocal = function (kind, z, vol = .5, o = {}) {
  if (!this.ctx) return null;
  const now = this.ctx.currentTime;
  const info = this._zvoOf(z, kind);
  this._zvoWarm(info && info.profile);
  let prof = info.profile, pitch = info.pitch || 1;
  if (kind === 'eat' || kind === 'chew') prof = 'feed';
  if (kind === 'roar' && prof !== 'boss_m' && prof !== 'boss_f' && prof !== 'tank') prof = info.fem ? 'boss_f' : 'boss_m';
  let fam = 'zvo_' + prof + '_' + kind;
  if (z && kind !== 'death') { z._zvoCd = z._zvoCd || {}; if (z._zvoCd[kind] && now < z._zvoCd[kind]) return DUMMY; }
  this._zvoN = this._zvoN || {};
  if ((this._zvoN[kind] || 0) >= (ZVO_CONCUR[kind] || 2)) return DUMMY;
  const maxD = o.maxD || ZVO_MAXD[kind] || 40;
  const opts = { vol: vol * (ZVO_VOL[kind] || 1), verb: kind !== 'idle' && kind !== 'eat', rate: pitch, jit: o.jit ?? .05, maxD, ref: kind === 'roar' ? 6 : 2.5, roll: kind === 'idle' ? 1.3 : 1.1 };
  let s = this.play(fam, opts);
  if (!s && ZVO_FALLBACK[prof]) {
    const fbKind = (kind === 'roar') ? 'attack' : kind;
    s = this.play('zvo_' + ZVO_FALLBACK[prof] + '_' + fbKind, opts);
  }
  if (!s) return null;
  if (s.dummy) return s;
  if (z) (z._zvoCd = z._zvoCd || {})[kind] = now + (ZVO_CD[kind] || 2) * (.8 + Math.random() * .45);
  this._zvoBump(kind);
  const prev = s.onended;
  s.onended = () => { this._zvoDrop(kind); if (typeof prev === 'function') prev(); };
  return s;
};
P.groan = function (vol = .1, z) {
  const kind = vol >= .2 ? ((z && z.boss) ? 'roar' : 'attack') : vol >= .1 ? 'alert' : 'idle';
  const v = Math.min(1, vol * 5);
  if (this.zVocal(kind, z, v)) return;
  const k = vol >= .2 ? 'z_attack' : Math.random() < .5 ? 'z_moan' : 'z_growl';
  const rate = (z && z.zvo && z.zvo.pitch) || .92;
  if (!this.play(k, { vol: v, verb: true, rate, jit: .12 })) O.groan.call(this, vol);
};
P.zAttack = function (vol = .5, z) { if (!this.zVocal('attack', z, vol)) this.play('z_attack', { vol, jit: .12, rate: (z && z.zvo && z.zvo.pitch) || 1 }); };
P.roar = function (z) { if (!this.zVocal('roar', z || (typeof this.bossZ === 'function' ? this.bossZ() : null), 1)) { if (!this.play('boss_roar', { vol: 1, verb: true, rate: (z && z.zvo && z.zvo.pitch) || 1 })) O.groan.call(this, .3); } };
P.acidSpit = function (vol = .8) { if (!this.play('acid_spit', { vol, jit: .1 })) { this.noise && this.noise(.2, 900, .4, 'bandpass'); this.splat && this.splat(); } };
P.acidSizzle = function (vol = .45) { if (!this.play('acid_sizzle', { vol, jit: .12 })) this.squelch && this.squelch(vol); };
P.acidSplat = function (vol = .7) { if (!this.play('acid_splat', { vol, jit: .1 })) this.splat && this.splat(vol); };
P.tankCharge = function (z, vol = .85) { if (!this.play('tank_charge', { vol, jit: .08, verb: true })) this.roar(z); };
P.tankStomp = function (vol = .7) { if (!this.play('tank_stomp', { vol, jit: .1, verb: true })) this.thud && this.thud(); };
P.zHurt = function (z, vol = .55) { return this.zVocal('hurt', z, vol); };
P.zDeath = function (z, vol = .7) { return this.zVocal('death', z, vol); };
P.thud = function () { if (!this.play('plank', { vol: .7, rate: .8 }) && !this.play('zed_thud', { vol: .55 })) O.thud.call(this); };
P.crash = function () {
  const t = performance.now();
  if (this._crashT && t - this._crashT < 500) return;
  this._crashT = t;
  if (this.play('car_hit_hard', { vol: 1, jit: .04 })) { this.play('car_glass', { vol: .7, jit: .06 }); return; }
  if (this.play('metal', { vol: 1, rate: .8 })) { this.play('glass', { vol: .8 }); return; }
  // Never fall back to the synth glass storm (8 delayed noise/tone nodes) — that froze phones when a crash retriggered every frame.
  O.thud.call(this);
};
P.carHit = function (kind = 'mid', pos, killed) {
  const k = kind === 'hard' ? 'car_hit_hard' : kind === 'bump' ? 'car_hit_soft' : 'car_hit_mid';
  const vol = kind === 'hard' ? 1 : kind === 'bump' ? .55 : .85;
  const played = this.play(k, { vol, jit: .04, pos: pos || null, flat: !pos, maxD: 50 });
  if (!played) { if (kind === 'bump') this.play('metal', { vol: .4, rate: 1.15, pos, flat: !pos }); else this.crash(); }
  if (kind === 'hard') { this.play('car_glass', { vol: .7, jit: .06, pos: pos || null, flat: !pos, maxD: 50 }) || this.play('glass', { vol: .7, pos, flat: !pos }); }
  if (killed && kind !== 'bump') this.play('zed_thud', { vol: .7, jit: .08, pos: pos || null, flat: !pos, maxD: 50 });
};
P.zedThud = function (pos) { if (!this.play('zed_thud', { vol: .8, jit: .08, pos: pos || null, flat: !pos, maxD: 50 })) this.thud(); };
P.horn = function (pos) { if (!this.play('car_horn', { vol: .8, jit: .02, pos: pos || null, flat: !pos, maxD: 40 })) this.play('metal', { vol: .35, rate: 1.4, pos, flat: !pos }); };
P.glass = function () { if (!this.play('glass', { vol: .9 })) O.glass.call(this); };
P.explode = function () { if (!this.play('explosion', { vol: 1, verb: true, jit: 0 })) return O.explode.call(this); this.boom(); };
P.splat = function () { if (!this.play('flesh', { vol: .8, rate: .85 })) O.splat.call(this); };
P.click = function (kind) { if (this._bgSuspended) return; const cls = CLICK_OF[kind] || 'pistol'; if (!this.play('click_' + cls, { vol: .7, jit: .05 })) { if (!this.play('reload_in', { vol: .7 })) O.click.call(this); } };
P.reload = function (kind) { if (this._bgSuspended) return; const cls = RELOAD_OF[kind] || 'pistol'; if (!this.play('reload_' + cls, { vol: .85, jit: .03 })) { this.play('reload_out', { vol: .7 }); this.play('cloth', { vol: .3, delay: .2 }); this.play('reload_in', { vol: .8, delay: .55 }); } if (Math.random() < .35) this.shout('keem_reload'); };
P.step = function (surf = 'grass', vol = .35) { this.play('step_' + surf, { vol, jit: .1 }); };
P.knife = function () { this.play('knife', { vol: .8 }); };
P.door = function () { this.play('door_open', { vol: .8 }); };
P.pickup = function () { O.pickup.call(this); this.play('coins', { vol: .35 }); if (Math.random() < .2) this.shout('keem_pickup'); };
P.scream = function (vol = .12) { if (!this.play('scream', { vol: Math.min(1, vol * 6), verb: true })) O.scream.call(this, vol); };
P.victimScream = function (vol = .12) { this.scream(vol); if (Math.random() < .7) setTimeout(() => this.shout(Math.random() < .5 ? 'npcf_help' : 'npcm_help', true), 900); };
P.chew = function (vol = .3, z) { this.zVocal('chew', z, vol * .7); if (!this.play('z_chew', { vol, jit: .12 })) this.eat(vol * .8, z); };
P.tear = function (vol = .3) { if (!this.play('z_tear', { vol, jit: .1 })) this.splat(); };
P.eat = function (vol = .3, z) { this.zVocal('eat', z, vol * .65); this.play('z_eat', { vol, jit: .1 }); };
P.thunder = function (vol = .7) { if (!this.play('thunder', { vol, verb: true, jit: .1, delay: Math.random() * 1.5 })) this.boom(); };
P.rain = function (on, vol = .16) { if (!this.ctx) return;
  if (on && this._session && this._session !== 'story') return;
  this.rainOn = !!on; const t = this.ctx.currentTime; const gen = this._gen || 0;
  if (on && !this.rainSrc) { this.rainSrc = this.play('rain_loop', { loop: true, vol: 0, bus: this.amb, jit: 0, flat: true }); this.wind(true, .1); if (!this.rainSrc) { setTimeout(() => { if ((this._gen || 0) !== gen || this._session !== 'story') return; this.rain(on, vol); }, 800); return; } }
  if (this.rainSrc) this.rainSrc.g.gain.setTargetAtTime(on ? vol : 0, t, 1.2); };
P.engine = function (on, rpm = 0) { if (!this.ctx) return; const t = this.ctx.currentTime; rpm = Math.max(0, Math.min(1, rpm || 0));
  const idleName = this.bufs.car_engine_idle ? 'car_engine_idle' : 'truck_loop';
  if (on && !this.truckSrc) this.truckSrc = this.play(idleName, { loop: true, vol: 0, jit: 0, flat: true });
  if (!this.truckSrc) return O.engine.call(this, on, rpm);
  this.truckSrc.g.gain.setTargetAtTime(on ? .38 + rpm * .22 : 0, t, .15);
  this.truckSrc.playbackRate.setTargetAtTime(this.bufs.car_engine_idle ? (.92 + rpm * .35) : (.8 + rpm * .9), t, .2);
  if (this.bufs.car_engine_rev) {
    if (on && !this.revSrc) this.revSrc = this.play('car_engine_rev', { loop: true, vol: 0, jit: 0, flat: true });
    if (this.revSrc && this.revSrc.g) this.revSrc.g.gain.setTargetAtTime(on ? rpm * .55 : 0, t, .12);
  }
  if (!on) { const s = this.truckSrc, r = this.revSrc; this.truckSrc = null; this.revSrc = null; setTimeout(() => { try { s && s.stop(); } catch {} try { r && r.stop(); } catch {} }, 600); } };
P.ambientTick = function () { O.ambientTick.call(this); if (!this.ctx || this.ctx.state !== 'running') return; if (this._session !== 'story') return; if (this.lpos && Math.random() < .035) { const an = Math.random() * 6.283, d = 45 + Math.random() * 60, p = { x: this.lpos.x + Math.cos(an) * d, y: 2, z: this.lpos.z + Math.sin(an) * d }; if (Math.random() < .5) this.play('scream', { vol: .5, pos: p, maxD: 200 }); else { const n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) setTimeout(() => { if (this._session !== 'story') return; this.play(this.bufs.gun_rifle ? 'gun_rifle' : 'gun_pistol', { vol: .45, pos: p, maxD: 200 }); }, i * (120 + Math.random() * 200)); } }
  if ((this.mode === 'night' || this.mode === 'tense') && Math.random() < .035) this.thunder(.5 + Math.random() * .4); };
// ---- voices ----
P.voice = function (who, text, bleeps) { this._logAud && this._logAud('voice', { who }); this.stopVoice(); if (this.noKeem && /keem/i.test(who)) return Promise.resolve(0); if (!this.ctx || this.s.voices === false || who === 'note') return Promise.resolve(0); if (!/[A-Za-z0-9]/.test(text || '')) return Promise.resolve(0);
  const n = 'v/' + vhash(who + '|' + text); const tok = this.vTok = (this.vTok || 0) + 1;
  return this.load(n).then(b => { if (!b || tok !== this.vTok) return 0; this.vSrc = this.play(n, { bus: this.voiceBus, jit: 0 }); this.lastBark = performance.now(); this.vEnd = this.ctx.currentTime + b.duration;
    if (bleeps && bleeps.length && this.vSrc) { const t0 = this.ctx.currentTime + 0.05, sp = Math.max(.3, b.duration - .15), g0 = this.vSrc.g.gain.value;
      bleeps.forEach(([a, c]) => { const ta = t0 + a * sp - .04, tb = t0 + c * sp + .06; this.vSrc.g.gain.setValueAtTime(0.02, ta); this.vSrc.g.gain.setValueAtTime(g0, tb);
        const o = this.ctx.createOscillator(), og = this.ctx.createGain(); o.frequency.value = 1000; og.gain.value = 0; og.gain.setValueAtTime(.22, ta); og.gain.setValueAtTime(0, tb); o.connect(og); og.connect(this.voiceBus); o.start(ta); o.stop(tb + .05); }); }
    return b.duration; }); };
P.stopVoice = function () { this.vTok = (this.vTok || 0) + 1; if (this.vSrc) { try { this.vSrc.stop(); } catch {} this.vSrc = null; } };
P.shout = function (key, force, pos) { this._logAud && this._logAud('shout', { key }); if (this.noKeem && /^keem/.test(key)) return; if (pos) this.at(pos); const at = this._at; if (!this.ctx || this.s.voices === false) return; const now = performance.now(); if (!force && now - this.lastBark < 4000) return;
  if (!force && this.ctx.currentTime < (this.vEnd || 0)) return; this.lastBark = now;
  if (this.s.lang !== 'clean' && this.s.lang !== 'bleep' && this.man && this.man.barks[key + '_x'] && Math.random() < .5) key = key + '_x';
  const n = (this.man && this.man.barks[key]) || 2; if (!force && /_chat/.test(key)) { this.chatCd = this.chatCd || {}; if (now - (this.chatCd[key] || -1e9) < 45000) return; this.chatCd[key] = now; }
  this.bag = this.bag || {}; let bg = this.bag[key]; if (!bg || !bg.length) { bg = this.bag[key] = [...Array(n).keys()].sort(() => Math.random() - .5); if (bg.length > 1 && bg[bg.length - 1] === this['last_' + key]) bg.unshift(bg.pop()); }
  const idx = bg.pop(); this['last_' + key] = idx; const name = 'v/' + key + idx; const s = this.play(name, { bus: this.voiceBus, jit: .02, vol: key.startsWith('npc') ? .8 : 1, pos: key.startsWith('keem') ? null : at, flat: key.startsWith('keem'), ref: 4, maxD: 60 });
  if (!s) { this.load(name); return; } if (s.dummy) return; const tx = this.man && this.man.texts && this.man.texts[key]; if (tx && this.onBark) { const i = +name.slice(name.lastIndexOf(key) + key.length); this.onBark(tx[0], tx[1][i] || ''); } };

P.holdSrc = function (s) { this._held = this._held || new Set(); if (s) this._held.add(s); return s; };
P.beginSession = function (kind) { this._session = kind || 'story'; };
P._stopSrc = function (s) {
  if (!s || s.dummy) return;
  try { if (s.g && s.g.gain) { s.g.gain.cancelScheduledValues(this.ctx ? this.ctx.currentTime : 0); s.g.gain.value = 0; } } catch (e) { /* ignore */ }
  try { s.stop(); } catch (e) { /* already stopped */ }
  if (this._loops) this._loops.delete(s);
  if (this._held) this._held.delete(s);
};
/** Fully stop story/Survival beds so they cannot leak into the menu or multiplayer. */
P.stopGameplay = function () {
  this._gen = (this._gen || 0) + 1;
  this._session = 'none';
  this.rainOn = false;
  this.lpos = null;
  try { this.stopVoice(); } catch (e) { /* ignore */ }
  try { this.beat && this.beat(0); } catch (e) { /* ignore */ }
  try { this.drone && this.drone(false); } catch (e) { /* ignore */ }
  this._stopSrc(this.rainSrc); this.rainSrc = null;
  this._stopSrc(this.windSrc); this.windSrc = null;
  this._stopSrc(this.truckSrc); this.truckSrc = null;
  this._stopSrc(this.revSrc); this.revSrc = null;
  this._stopSrc(this.tireSrc); this.tireSrc = null;
  if (this._en) { try { this._en.o.stop(); } catch (e) { /* ignore */ } this._en = null; }
  if (this._loops) { for (const s of [...this._loops]) this._stopSrc(s); this._loops.clear(); }
  if (this._held) { for (const s of [...this._held]) this._stopSrc(s); this._held.clear(); }
  try {
    document.querySelectorAll('video, audio').forEach((el) => {
      try { el.pause(); } catch (err) { /* ignore */ }
      try { delete el.dataset.atqBg; } catch (err) { /* ignore */ }
    });
  } catch (e) { /* ignore */ }
};
/** Snapshot of leftover gameplay nodes for smoke tests (no secrets). */
P.audit = function () {
  const listed = [];
  const seen = new Set();
  const add = (name, s) => {
    if (!s || s.dummy || seen.has(s)) return;
    seen.add(s);
    let gain = 0; try { gain = s.g && s.g.gain ? +s.g.gain.value : 0; } catch (e) { gain = 0; }
    listed.push({ name: name || s._atqName || 'loop', gain: +gain.toFixed(4), loop: !!(s.loop || s._atqLoop) });
  };
  add('rain_loop', this.rainSrc);
  add('wind_loop', this.windSrc);
  add('truck_loop', this.truckSrc);
  add('tire_loop', this.tireSrc);
  add('voice', this.vSrc);
  if (this._loops) for (const s of this._loops) add(s._atqName || 'loop', s);
  if (this._held) for (const s of this._held) add(s._atqName || 'held', s);
  return {
    mode: this.mode || null,
    session: this._session || 'none',
    rainOn: !!this.rainOn,
    beatOn: !!this._bt,
    droneOn: !!this._dr,
    engineOn: !!(this._en || this.truckSrc),
    voiceOn: !!this.vSrc,
    loops: listed,
    loopCount: listed.length,
    storyPlaying: !!(this.rainSrc || this._bt || this._dr || this._en || this.truckSrc || this.tireSrc || this.vSrc || (this._loops && this._loops.size) || this.rainOn || (this._held && this._held.size)),
  };
};

// ---- v1.9.52 ambient beds (crickets / distant horde / indoor room tone) on the ambience bus, crossfaded per area ----
const BEDS = { crickets: 'amb_crickets_loop', horde: 'amb_horde_loop', room: 'amb_room_loop' };
P.beds = function (want = {}) { if (!this.ctx) return; this._bedWant = want; this._beds = this._beds || {}; const t = this.ctx.currentTime;
  for (const k in BEDS) { const v = want[k] || 0; let s = this._beds[k]; const alive = s && this._loops && this._loops.has(s);
    if (!alive) { this._beds[k] = s = null; if (v > 0) { const b = this.bufs && this.bufs[BEDS[k]]; if (b) { s = this._beds[k] = this.play(BEDS[k], { loop: true, vol: 0, bus: this.amb, jit: 0, flat: true }); if (s && s.dummy) s = this._beds[k] = null; } else { this.load(BEDS[k]).then(() => { if (this._bedWant === want) this.beds(want); }); } } }
    if (s && s.g) s.g.gain.setTargetAtTime(v, t, 1.6); } };
/** pick beds for a story step / survival: outdoors at night = crickets + far horde, interiors = room tone (+ a muffled horde in tense beats) */
P.bedsFor = function ({ indoor = false, mood = 'night', rain = false, survival = false } = {}) {
  const tense = mood === 'tense' || survival; const day = mood === 'day';
  this.beds(indoor ? { room: .5, horde: tense ? .14 : .05 } : { crickets: rain || tense ? 0 : day ? .08 : .3, horde: tense ? .42 : .2 });
};
P.bedsOff = function () { this.beds({}); };
/** soft UI sounds for menus: kind = tap | confirm | back */
P.ui = function (kind = 'tap') { if (!this.ctx || this.ctx.state !== 'running') return; const now = performance.now(); if (now - (this._uiT || 0) < 45) return; this._uiT = now; this.play('ui_' + kind, { vol: kind === 'tap' ? .35 : .45, jit: .03, flat: true }); };

installVehAudio(P);
export { VEH_KINDS, VEH_CLIPS, vehKind } from './vehAudio.js';
