// INFECTION mode visuals + sounds (Lone Keem Studios, original code).
// Zombie skin: a cached tinted copy of each avatar material (green-grey rotting skin, glowing green drip streaks as an emissive map),
// a soft green glow sprite riding on every infected body, a pooled green burst when someone turns. No lights are ever added.
// Sounds: the game's own samples in public/sfx (growls, screams, coins) or a tiny WebAudio synth. Nothing from ElevenLabs / Fal.
import * as THREE from 'three';

let S = null; // shared textures + materials (one set per Infection visit, freed on exit)
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export function infShared() {
  if (S) return S;
  const drip = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 26; i++) { const px = r() * w, len = 6 + r() * 34, wd = 1 + r() * 2.6; const g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(120,255,90,.95)'); g.addColorStop(1, 'rgba(40,160,30,0)'); x.fillStyle = g; x.fillRect(px, r() * h * .6, wd, len); x.beginPath(); x.arc(px + wd / 2, r() * h, wd * 1.2, 0, 6.3); x.fill(); }
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(70,200,60,' + (.2 + r() * .4) + ')'; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); } });
  drip.wrapS = drip.wrapT = THREE.RepeatWrapping;
  const glowT = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(150,255,110,.9)'); g.addColorStop(.4, 'rgba(70,230,60,.35)'); g.addColorStop(1, 'rgba(40,200,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const glow = new THREE.SpriteMaterial({ map: glowT, color: '#7dff5a', transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const burst = new THREE.SpriteMaterial({ map: glowT, color: '#b6ff6a', transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const tracer = new THREE.LineBasicMaterial({ color: '#ffe08a', transparent: true, opacity: .85 });
  const wall = new THREE.MeshBasicMaterial({ color: '#59ff4a', transparent: true, opacity: .11, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const wallG = new THREE.PlaneGeometry(1, 1);
  S = { drip, glowT, glow, burst, tracer, wall, wallG, zc: new Map() };
  return S;
}
export function freeInfShared() { if (!S) return; for (const m of S.zc.values()) try { m.dispose(); } catch (e) { /* gl */ } S.zc.clear(); for (const k of ['drip', 'glowT', 'glow', 'burst', 'tracer', 'wall', 'wallG', 'warmG']) try { if (S[k]) S[k].dispose(); } catch (e) { /* gl */ } S = null; }
const ZSKIN = new THREE.Color('#7f9a6a'), ZDARK = new THREE.Color('#3e4a33');
function zMat(m) {
  if (!m || !m.isMaterial || (m.userData && m.userData.infZ)) return m; const sh = infShared(); let z = sh.zc.get(m); if (z) return z;
  z = m.clone(); if (m.onBeforeCompile) { z.onBeforeCompile = m.onBeforeCompile; if (m.customProgramCacheKey) z.customProgramCacheKey = m.customProgramCacheKey; }
  if (z.color) { const l = z.color.getHSL({ h: 0, s: 0, l: 0 }).l; z.color.lerp(l > .45 ? ZSKIN : ZDARK, .62); }
  if (z.emissive) { z.emissive.set('#46ff3a'); z.emissiveIntensity = .5; z.emissiveMap = sh.drip; }
  if ('roughness' in z) z.roughness = Math.min(1, (z.roughness || .6) * .8);
  z.userData = Object.assign({}, m.userData, { infZ: 1 }); z.needsUpdate = true; sh.zc.set(m, z); return z;
}
function warmScene(mats, renderer, camera) {
  const sh = infShared(); if (!sh.warmG) sh.warmG = new THREE.PlaneGeometry(0.02, 0.02);
  const tmp = new THREE.Scene(); let n = 0;
  for (const m of mats) { const z = zMat(m); if (!z || z === m) continue; tmp.add(new THREE.Mesh(sh.warmG, z)); n++; }
  if (sh.glow && !sh.warmGlow) { const s = new THREE.Sprite(sh.glow); s.scale.set(0.01, 0.01, 1); tmp.add(s); sh.warmGlow = 1; }
  if (tmp.children.length && renderer && camera) {
    try { renderer.compile(tmp, camera); } catch (e) { /* gl */ }
    for (const mesh of tmp.children) if (mesh.material && mesh.material.userData && mesh.material.userData.infZ) mesh.material.needsUpdate = false;
  }
  while (tmp.children.length) tmp.remove(tmp.children[0]);
  return n;
}
/** Compile a few zombie material clones (shared tiny plane, no avatar geometry). Call across frames so the first turn does not hitch and the lobby clock is not stalled. */
export function prewarmMaterials(mats, renderer, camera) { return warmScene(mats || [], renderer, camera); }
export function prewarmZombieMats(roots, renderer, camera) {
  const mats = []; const seen = new Set();
  for (const root of (roots || []).filter(Boolean)) root.traverse(o => {
    if (!o.isMesh || o.userData.infGlow) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) { if (!m || !m.isMaterial || seen.has(m) || (m.userData && m.userData.infZ)) continue; seen.add(m); mats.push(m); }
  });
  return warmScene(mats, renderer, camera);
}
/** put the zombie skin on (or take it off) an avatar root; also a green glow sprite */
export function zombify(root, on) {
  if (!root) return; const ud = root.userData; if (!!ud.infZ === !!on) return; ud.infZ = on ? 1 : 0;
  root.traverse(o => { if (!o.isMesh || o.userData.infGlow) return; if (on) { if (!o.userData.infOrig) o.userData.infOrig = o.material; o.material = Array.isArray(o.material) ? o.material.map(zMat) : zMat(o.material); } else if (o.userData.infOrig) { o.material = o.userData.infOrig; delete o.userData.infOrig; } });
  if (on) { if (!ud.infGlowS) { const s = new THREE.Sprite(infShared().glow); s.userData.infGlow = 1; s.scale.set(2.3, 2.6, 1); s.position.y = 1.0; s.renderOrder = 6; ud.infGlowS = s; } root.add(ud.infGlowS); }
  else if (ud.infGlowS) { root.remove(ud.infGlowS); ud.infGlowS = null; }
}
/** green burst at a turning victim (pooled sprites, shared material per burst) */
export function makeBursts(scene) {
  const live = []; const pool = [];
  return {
    at(x, y, z) { const sh = infShared(); for (let i = 0; i < 9; i++) { let s = pool.pop(); if (!s) { s = new THREE.Sprite(sh.burst.clone()); s.renderOrder = 7; } s.material.opacity = 1; scene.add(s); const a = i / 9 * 6.283; live.push({ s, vx: Math.cos(a) * 2.6, vz: Math.sin(a) * 2.6, vy: 1.4 + (i % 3) * .6, t: 0, x, y: y + 1, z }); } },
    update(dt) { for (let i = live.length - 1; i >= 0; i--) { const p = live[i]; p.t += dt; const u = p.t / .8; if (u >= 1) { p.s.parent && p.s.parent.remove(p.s); pool.push(p.s); live.splice(i, 1); continue; } p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 3 * dt; p.s.position.set(p.x, p.y, p.z); p.s.scale.setScalar(.4 + u * 1.3); p.s.material.opacity = 1 - u; } },
    dispose() { for (const p of live) { p.s.parent && p.s.parent.remove(p.s); pool.push(p.s); } live.length = 0; for (const s of pool) try { s.material.dispose(); } catch (e) { /* gl */ } pool.length = 0; },
    count: () => live.length,
  };
}
// ---------- sounds ----------
const REUSE = { growl: ['sfx/z_growl0.mp3', 'sfx/z_growl1.mp3', 'sfx/z_growl2.mp3', 'sfx/z_growl3.mp3'], scream: ['sfx/scream0.mp3', 'sfx/scream1.mp3', 'sfx/scream2.mp3'], roar: ['sfx/boss_roar.mp3'], coins: ['sfx/coins.mp3'] };
export function createInfSfx(getCtx) {
  const buf = new Map(), loading = new Set(); const base = (() => { try { return import.meta.env.BASE_URL || '/'; } catch (e) { return '/'; } })();
  function load(ac, u) { if (buf.has(u) || loading.has(u)) return; loading.add(u); fetch(base + u).then(r => r.ok ? r.arrayBuffer() : null).then(a => a ? ac.decodeAudioData(a) : null).then(b => { if (b) buf.set(u, b); }).catch(() => {}).finally(() => loading.delete(u)); }
  const out = (ac, v) => { const g = ac.createGain(); g.gain.value = v; g.connect(ac.destination); setTimeout(() => { try { g.disconnect(); } catch (e) { /* audio */ } }, 4000); return g; };
  function tone(ac, d, type, t0, dur, f0, f1, v) { const o = ac.createOscillator(); o.type = type; const g = ac.createGain(); o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .01); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur); o.connect(g); g.connect(d); o.start(t0); o.stop(t0 + dur + .05); o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (e) { /* audio */ } }; }
  function noise(ac, d, t0, dur, v, f) { const n = Math.floor(ac.sampleRate * dur); const b = ac.createBuffer(1, n, ac.sampleRate); const c = b.getChannelData(0); for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(); s.buffer = b; const fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; const g = ac.createGain(); g.gain.value = v; s.connect(fl); fl.connect(g); g.connect(d); s.start(t0); s.onended = () => { try { s.disconnect(); fl.disconnect(); g.disconnect(); } catch (e) { /* audio */ } }; }
  const SYN = {
    tick: (ac, d, t) => tone(ac, d, 'square', t, .07, 1200, 1200, .2),
    go: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .9, 90, 55, .35); tone(ac, d, 'square', t, .9, 180, 110, .12); noise(ac, d, t, .5, .4, 300); },
    sting: (ac, d, t) => { [220, 207, 196].forEach((f, i) => tone(ac, d, 'sawtooth', t + i * .16, .5, f, f * .98, .16)); tone(ac, d, 'sine', t, 1.2, 55, 40, .45); },
    infect: (ac, d, t) => { tone(ac, d, 'sawtooth', t, .5, 400, 70, .3); noise(ac, d, t, .35, .5, 900); tone(ac, d, 'sine', t + .05, .8, 70, 35, .5); },
    claw: (ac, d, t) => { noise(ac, d, t, .14, .6, 2600); tone(ac, d, 'square', t, .08, 300, 120, .12); },
    lunge: (ac, d, t) => { noise(ac, d, t, .3, .35, 700); tone(ac, d, 'sawtooth', t, .28, 160, 320, .1); },
    hit: (ac, d, t) => tone(ac, d, 'triangle', t, .06, 1600, 900, .25),
    shot: (ac, d, t) => { noise(ac, d, t, .12, .5, 1400); tone(ac, d, 'square', t, .05, 220, 90, .15); },
    win: (ac, d, t) => [523, 659, 784, 1047].forEach((f, i) => tone(ac, d, 'triangle', t + i * .13, i === 3 ? .5 : .14, f, f, .35)),
    lose: (ac, d, t) => [392, 349, 311, 196].forEach((f, i) => tone(ac, d, 'triangle', t + i * .2, i === 3 ? .7 : .18, f, f, .32)),
    last: (ac, d, t) => { tone(ac, d, 'sine', t, 1.4, 880, 440, .25); tone(ac, d, 'sine', t + .3, 1.2, 660, 330, .2); },
  };
  function play(name, vol = 1) { try { const ac = getCtx(); if (!ac || ac.state === 'closed' || vol <= .02) return false; const L = REUSE[name]; const d = out(ac, Math.min(1, vol) * .7);
      if (L) { const u = L[Math.floor(Math.random() * L.length)]; load(ac, u); const b = buf.get(u); if (b) { const s = ac.createBufferSource(); s.buffer = b; s.connect(d); s.start(); s.onended = () => { try { s.disconnect(); } catch (e) { /* audio */ } }; return true; } if (name === 'growl' || name === 'roar') { tone(ac, d, 'sawtooth', ac.currentTime, .6, 110, 70, .2); return true; } return false; }
      const f = SYN[name]; if (!f) return false; f(ac, d, ac.currentTime + .01); return true; } catch (e) { return false; } }
  function preload() { try { const ac = getCtx(); if (ac) for (const L of Object.values(REUSE)) for (const u of L) load(ac, u); } catch (e) { /* audio */ } }
  return { play, preload };
}
