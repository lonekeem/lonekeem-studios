// Lone Keem Studios — multiplayer combat feel (original code). Local-only juice for the multiplayer town: nothing here is sent over the network.
//   blood(at, dir, n, speed)   directional blood burst at the contact point      sparks(at, dir, metal)   impact sparks + dust where a bullet lands
//   decal(x, z, s)             small floor splat                                  kick(a) / tick(dt) / applyCam(cam)   camera punch (trauma shake)
//   stop(sec) / frozen         subtle hit-stop (a few frames of freeze on heavy melee) for the local player and the zombie that was hit
// Pooled: one Points cloud per kind, no per-hit allocations, nothing is drawn while idle. Honors the "Still camera" (reduced motion) and gore settings.
import * as THREE from 'three';
import { bloodTex } from './kit.js';

/** weapon feel table: melee windup -> contact. `cut` = contact as a share of the swing (clip peak / rate); w = weight 0..1 (knockback, shake, hit-stop). */
export function weaponFeel(id, ws) {
  const rate = (ws && ws.rate) || .55, dmg = (ws && ws.dmg) || 18, isGun = !!(ws && ws.type === 'gun');
  const w = Math.max(0, Math.min(1, (dmg - 14) / 120)) * (isGun ? .55 : 1) + (isGun ? (ws && ws.pellets > 1 ? .35 : id === 'sniper' || id === 'lever' || id === 'handcannon' || id === 'revolver' ? .3 : .08) : 0);
  const blade = !!(ws && (ws.blade || ws.sever)), blunt = !isGun && !blade && id !== 'fists';
  return { rate, w, blade, blunt, fists: id === 'fists', heavy: !isGun && (w > .3 || rate >= .65) };
}

export function createCombatFx({ scene, settings }) {
  const set = () => (settings && settings()) || {};
  const NB = 110, NS = 40, ND = 14;
  let dot = null; const dotTex = () => { if (dot) return dot; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.6, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return dot = new THREE.CanvasTexture(c); };
  const mkPoints = (n, color, size, additive) => { const g = new THREE.BufferGeometry(); const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a[i * 3 + 1] = -200; g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const m = new THREE.PointsMaterial({ color, size, map: dotTex(), alphaTest: .02, sizeAttenuation: true, transparent: true, opacity: .95, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true }); const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; scene.add(p);
    return { p, a, v: new Float32Array(n * 3), life: new Float32Array(n), n, i: 0, live: 0 }; };
  let B = null, SP = null, DU = null, dec = null, decI = 0;
  const ensure = () => { if (B) return; B = mkPoints(NB, '#7a0b0b', .12, false); SP = mkPoints(NS, '#ffd58a', .075, true); DU = mkPoints(NS, '#b9b3a2', .14, false); };
  const emit = (S, at, vx, vy, vz, life) => { const i = S.i = (S.i + 1) % S.n, j = i * 3; S.a[j] = at.x; S.a[j + 1] = at.y; S.a[j + 2] = at.z; S.v[j] = vx; S.v[j + 1] = vy; S.v[j + 2] = vz; S.life[i] = life; S.live++; };
  const R = (a, b) => a + Math.random() * (b - a);
  const out = { trauma: 0, fz: 0, kickP: 0, bloodN: 0, sparkN: 0 };
  /** directional blood burst: `dir` is the way the hit travels (blood sprays on along it and up) */
  out.blood = (at, dir, n = 10, speed = 3) => { ensure(); const gore = set().gore !== false; if (!gore) n = Math.ceil(n / 3); out.bloodN += n; B.p.material.color.set(gore ? '#6a0808' : '#3a3a34');
    const l = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / l, dz = dir.z / l; for (let k = 0; k < n; k++) emit(B, at, dx * speed * R(.5, 1.2) + R(-1.4, 1.4), R(.6, 3) + (dir.y || 0) * speed, dz * speed * R(.5, 1.2) + R(-1.4, 1.4), R(.3, .65)); };
  /** sparks (metal / hard) or a dust puff (everything else) where a bullet lands; dir = the bullet's travel direction */
  out.sparks = (at, dir, metal) => { ensure(); const n = metal ? 8 : 4; out.sparkN += n; const S = metal ? SP : DU; for (let k = 0; k < n; k++) emit(S, at, -dir.x * 2 + R(-2.5, 2.5), R(.5, 3), -dir.z * 2 + R(-2.5, 2.5), metal ? R(.14, .3) : R(.25, .45)); };
  out.decal = (x, z, s = .6, y = 0) => { if (set().gore === false) return; if (!dec) { const mt = new THREE.MeshBasicMaterial({ map: bloodTex(5), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); dec = []; for (let i = 0; i < ND; i++) { const m = new THREE.Mesh(g, mt); m.visible = false; m.renderOrder = 3; scene.add(m); dec.push({ m, t: 0 }); } }
    const d = dec[decI++ % ND]; d.m.visible = true; d.t = 12; d.m.position.set(x, y + .05 + (decI % 7) * .0007, z); d.m.rotation.y = R(0, 6.28); d.m.scale.setScalar(s * R(.8, 1.3)); };
  out.kick = (a) => { const still = !!set().still; out.trauma = Math.min(1, out.trauma + (still ? a * .3 : a)); };
  out.stop = (sec) => { if (set().still) return; out.fz = Math.max(out.fz, Math.min(.06, sec)); };
  /** camera punch: a random offset that decays on its own (call after the camera is placed each frame) */
  out.applyCam = (cam) => { if (out.trauma <= .002) return; const k = out.trauma * out.trauma; cam.position.x += (Math.random() - .5) * .22 * k; cam.position.y += (Math.random() - .5) * .16 * k; cam.position.z += (Math.random() - .5) * .22 * k; };
  const step = (S, dt, g) => { if (!S || !S.live) return; let live = 0; for (let i = 0; i < S.n; i++) { if (S.life[i] <= 0) continue; S.life[i] -= dt; const j = i * 3; if (S.life[i] <= 0) { S.a[j + 1] = -200; continue; } live++; S.v[j + 1] -= g * dt; S.a[j] += S.v[j] * dt; S.a[j + 1] += S.v[j + 1] * dt; S.a[j + 2] += S.v[j + 2] * dt; if (S.a[j + 1] < .03) { S.a[j + 1] = .03; S.v[j] *= .3; S.v[j + 1] = 0; S.v[j + 2] *= .3; } } S.live = live; S.p.geometry.attributes.position.needsUpdate = true; };
  out.tick = (dt) => { if (out.trauma > 0) out.trauma = Math.max(0, out.trauma - dt * 2.4); if (out.fz > 0) out.fz = Math.max(0, out.fz - dt); step(B, dt, 9.8); step(SP, dt, 9.8); step(DU, dt, 3);
    if (dec) for (const d of dec) if (d.m.visible && (d.t -= dt) <= 0) d.m.visible = false; };
  out.frozen = () => out.fz > 0;
  out.dispose = () => { for (const S of [B, SP, DU]) if (S) { scene.remove(S.p); S.p.geometry.dispose(); S.p.material.dispose(); } if (dec) for (const d of dec) scene.remove(d.m); B = SP = DU = dec = null; };
  out.stats = () => ({ blood: out.bloodN, sparks: out.sparkN, live: (B ? B.live : 0) + (SP ? SP.live : 0) + (DU ? DU.live : 0), trauma: +out.trauma.toFixed(2) });
  return out;
}
