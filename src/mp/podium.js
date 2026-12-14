// Call of Duty style WINNER PODIUM (reusable: Team Deathmatch now, Prop Hunt / Infection later). Lone Keem Studios — original code.
//   const P = showPodium(scene, players, { at: {x, y, z}, color: '#e53935', title: 'RED WINS', mount, audioCtx: () => ctx, onDone });
//   each frame (after the game moved its avatars):  P.update(dt, camera)   ·   P.camPose(camera) points the camera at the podium   ·   P.dispose()
// players: up to 3, best first: { name, k, d, zk, mvp, team, obj (Object3D to stand on the step: the player's own character / a bot), P (Char for the emote) }.
// Phone budget: 3 shared box geometries + 5 materials, one THREE.Points confetti cloud (pooled particles that loop, one draw call), no lights,
// DOM labels (no canvas textures). Everything is freed by dispose().
import * as THREE from 'three';
import { startEmote, stopEmote, itemById, playNameOf } from './town/emotes.js';

const CSS = `
#podBanner{position:fixed;left:0;right:0;top:34%;z-index:330;text-align:center;pointer-events:none;font:900 64px/1 system-ui,sans-serif;letter-spacing:4px;color:#fff;text-shadow:0 4px 0 #0006,0 0 30px var(--pc,#e53935);opacity:0;transform:scale(1.6);transition:opacity .35s,transform .45s cubic-bezier(.2,1.4,.4,1)}
#podBanner.on{opacity:1;transform:scale(1)}#podBanner small{display:block;font:800 16px system-ui;letter-spacing:3px;margin-top:8px;color:#ffe7a0}
#podBanner.top{top:6px;font-size:34px}#podBanner.top small{font-size:12px;margin-top:2px}
.podLbl{position:fixed;z-index:329;transform:translate(-50%,-100%);text-align:center;pointer-events:none;font:800 13px/1.15 system-ui,sans-serif;color:#fff;text-shadow:0 2px 3px #000;white-space:nowrap;opacity:0;transition:opacity .4s}
.podLbl.on{opacity:1}.podLbl .rk{display:inline-block;min-width:22px;padding:1px 6px;border-radius:8px;background:#000a;font:900 12px system-ui;margin-bottom:2px}
.podLbl .nm{font:900 15px system-ui}.podLbl .kd{font:700 11px system-ui;opacity:.92}.podLbl .mvp{display:inline-block;margin-top:2px;padding:1px 8px;border-radius:8px;background:linear-gradient(#ffe27a,#d39a12);color:#2a1800;font:900 11px system-ui;letter-spacing:1px}
`;
const SLOTS = [{ x: 0, h: 1.25, rk: '1ST', em: 'madeit', mat: 'gold' }, { x: -1.9, h: .85, rk: '2ND', em: 'canclap', mat: 'silver' }, { x: 1.9, h: .55, rk: '3RD', em: 'skywave', mat: 'bronze' }];
function sting(ac) { try { if (!ac || ac.state === 'closed') return; const t0 = ac.currentTime + .02, g = ac.createGain(); g.gain.value = .5; g.connect(ac.destination);
  const tone = (type, t, dur, f, v) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(v, t + .015); e.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(e); e.connect(g); o.start(t); o.stop(t + dur + .05); };
  [392, 523, 659, 784].forEach((f, i) => tone('square', t0 + i * .11, .12, f, .12)); [1047, 1319, 1568].forEach(f => tone('triangle', t0 + .5, 1.1, f, .22)); tone('sawtooth', t0 + .5, 1.1, 262, .08);
  setTimeout(() => { try { g.disconnect(); } catch (e) { /* audio */ } }, 2500); } catch (e) { /* audio */ } }

export function showPodium(scene, players, opts = {}) {
  const at = opts.at || { x: 0, y: 0, z: 0 }; const color = new THREE.Color(opts.color || '#e53935'); const mount = opts.mount || document.body; const dur = opts.dur != null ? opts.dur : 7; const bannerS = opts.bannerS != null ? opts.bannerS : 1.6;
  if (!document.getElementById('pod-css')) { const s = document.createElement('style'); s.id = 'pod-css'; s.textContent = CSS; document.head.append(s); }
  const g = new THREE.Group(); g.name = 'podium'; g.position.set(at.x, at.y, at.z); scene.add(g);
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .45, metalness: .35 }, o));
  const mats = { gold: M('#e8b730', { metalness: .7, roughness: .3 }), silver: M('#c9ced6', { metalness: .7, roughness: .3 }), bronze: M('#b8733a', { metalness: .6, roughness: .35 }), base: M('#1b1d22', { roughness: .8, metalness: .1 }), team: new THREE.MeshBasicMaterial({ color }) };
  const geos = { box: new THREE.BoxGeometry(1, 1, 1), disc: new THREE.CylinderGeometry(1, 1, 1, 40), wall: new THREE.PlaneGeometry(1, 1) };
  const add = (geo, mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = false; g.add(m); return m; };
  add(geos.disc, mats.base, 4.6, .2, 4.6, 0, -.1, 0); add(geos.disc, mats.team, 4.75, .06, 4.75, 0, -.17, 0);
  for (const s of SLOTS) { add(geos.box, mats[s.mat], 1.6, s.h, 1.4, s.x, s.h / 2, 0); add(geos.box, mats.team, 1.64, .08, 1.44, s.x, s.h - .02, 0); }
  add(geos.wall, mats.team, 12, 6, 1, 0, 3, -2.6).material = mats.team; add(geos.wall, mats.base, 11.4, 5.4, 1, 0, 3, -2.55);
  // confetti: one Points cloud, particles loop from the top (pooled), team colours + white + gold
  const N = opts.confetti != null ? opts.confetti : 240; const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3); const c2 = new THREE.Color();
  const seed = i => { pos[i * 3] = (Math.random() - .5) * 8; pos[i * 3 + 1] = 4 + Math.random() * 5; pos[i * 3 + 2] = (Math.random() - .5) * 3 + .6; vel[i * 3] = (Math.random() - .5) * .6; vel[i * 3 + 1] = -(.9 + Math.random() * 1.1); vel[i * 3 + 2] = (Math.random() - .5) * .4; };
  for (let i = 0; i < N; i++) { seed(i); pos[i * 3 + 1] = Math.random() * 9; const r = Math.random(); c2.copy(r < .55 ? color : r < .8 ? new THREE.Color('#ffffff') : new THREE.Color('#ffd34a')); if (r < .55) c2.offsetHSL(0, 0, (Math.random() - .5) * .25); col[i * 3] = c2.r; col[i * 3 + 1] = c2.g; col[i * 3 + 2] = c2.b; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pm = new THREE.PointsMaterial({ size: .16, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, fog: false }); const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; g.add(pts);
  // DOM: banner + one label per podium spot
  const ban = document.createElement('div'); ban.id = 'podBanner'; ban.style.setProperty('--pc', '#' + color.getHexString()); ban.innerHTML = (opts.title || 'VICTORY') + (opts.sub ? '<small>' + opts.sub + '</small>' : ''); mount.append(ban); requestAnimationFrame(() => ban.classList.add('on'));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const list = (players || []).slice(0, 3); const labels = list.map((p, i) => { const d = document.createElement('div'); d.className = 'podLbl'; d.innerHTML = '<span class="rk">' + SLOTS[i].rk + '</span><div class="nm">' + esc(p.name) + '</div><div class="kd">' + (p.k | 0) + ' kills · ' + (p.d | 0) + ' deaths' + (p.zk ? ' · ' + (p.zk | 0) + ' 🧟' : '') + '</div>' + (p.mvp ? '<span class="mvp">MVP</span>' : ''); mount.append(d); return d; });
  try { sting(opts.audioCtx && opts.audioCtx()); } catch (e) { /* audio */ }
  let t = 0, done = false, emT = 0; const v3 = new THREE.Vector3();
  function place() { list.forEach((p, i) => { const o = p.obj; if (!o) return; const s = SLOTS[i]; o.position.set(at.x + s.x, at.y + s.h, at.z); o.rotation.set(0, 0, 0); o.visible = true; }); }
  function emote() { list.forEach((p, i) => { const P = p.P; if (!P) return; try { const it = itemById(SLOTS[i].em); const nm = it && playNameOf(it); if (nm && P.curName !== nm) startEmote(P, SLOTS[i].em); } catch (e) { /* emote */ } }); }
  function camPose(cam) { const k = Math.min(1, t / dur); cam.position.set(at.x + Math.sin(k * .5 - .25) * 1.2, at.y + 2.1 - k * .2, at.z + 7.6 - k * 1.2); cam.lookAt(at.x, at.y + 1.6, at.z); cam.updateMatrixWorld(); }
  function update(dt, cam) {
    if (done) return; t += dt; place(); emT -= dt; if (emT <= 0) { emT = .5; emote(); }
    for (let i = 0; i < N; i++) { vel[i * 3] += (Math.random() - .5) * dt * 1.2; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; if (pos[i * 3 + 1] < -.1) seed(i); } pg.attributes.position.needsUpdate = true;
    if (t > bannerS && !ban.classList.contains('top')) ban.classList.add('top');
    if (cam) list.forEach((p, i) => { const L = labels[i]; const s = SLOTS[i]; v3.set(at.x + s.x, at.y + s.h + 2.15, at.z).project(cam); const vis = v3.z < 1 && t > bannerS; L.classList.toggle('on', vis); L.style.left = ((v3.x * .5 + .5) * innerWidth).toFixed(1) + 'px'; L.style.top = ((-v3.y * .5 + .5) * innerHeight).toFixed(1) + 'px'; });
    if (t >= dur) { done = true; try { opts.onDone && opts.onDone(); } catch (e) { console.warn('[podium] done', e); } }
  }
  function dispose() { done = true; list.forEach(p => { try { p.P && stopEmote(p.P, 'podium'); } catch (e) { /* emote */ } }); try { scene.remove(g); } catch (e) { /* gl */ } for (const m of Object.values(mats)) m.dispose(); for (const q of Object.values(geos)) q.dispose(); pg.dispose(); pm.dispose(); try { ban.remove(); labels.forEach(l => l.remove()); } catch (e) { /* dom */ } }
  place(); emote();
  return { update, camPose, dispose, get t() { return t; }, get done() { return done; }, group: g, slots: SLOTS, stats: { confetti: N, players: list.length } };
}
