// Roaming zombies for the multiplayer town. Reuses the story game's Char / CharLib / zombie2 rig + zombie looks (src/game), same walk/jog/punch/death clips.
//   const Z = await createZombies({ scene, W, camera, getPlayers, onHitPlayer, bodies: BODIES });   // W = buildTown() result (loads its own models unless `models` has `.lib`)
//   each frame:  Z.update(dt);   melee: Z.killNear(x,z,r,dmg,dir);   car:  Z.runOver(car);   also Z.near / Z.noise / Z.list / Z.stats()
// Behaviour: wander the road graph -> notice a player (14 m, 7 m if crouched) -> chase (nav flow field) -> punch. Edge spawns keep the count up (off-camera). Bodies stay.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CharLib, Char, collectGeomKeep, disposeChar } from '../../game/chars.js';
import { loadRigs } from '../../game/avatar.js';
import { loadMeshyZeds, pickMeshy, applyMeshy, poseMeshy } from '../../game/meshyZeds.js';
import { randomLook, zVoiceAssign } from '../../game/looks.js';
import { mixTownKind, applyKindLook, kindStats, dressKind, tickSpecialZed, tickKindFx, poseKindBones, BRUTE, NRUNNER, MEGA, LOS_STATS } from '../../game/zedKinds.js';
import { addWound, bloodyMouth, setHandBlood } from '../../game/gore.js'; // the story's wound / blood shader marks (rigged zombies)
import { BASE, mulberry, bloodTex, angDiff } from './kit.js';
import { CFG, BOUNDS, TOWN } from './map.js';
import { towerMove, towerSteer, insideTower, levelAt } from './stairs.js';
import { noteKill } from '../lifetime.js';
import { tnKill } from '../tournament.js'; // Weekend Survival Tournament kills + streak
import { hullDist, drivenCarOf, wearCar } from './carHp.js';

let _models = null;
export function loadZombieModels(base = BASE) { return _models || (_models = (async () => { const gltf = await new GLTFLoader().loadAsync(base + 'models/AnimationLibrary_Godot_Standard.gltf');
  const lib = new CharLib(gltf); lib.rigs = await loadRigs(base, ['zombie2', 'genm', 'genf', 'zombie_male', 'zombie_office', 'zombie_elder', 'zombie_big', 'zombie_cop', 'zombie_worker']); /* the full story zombie set (was only zombie2 -> every other zombie fell back to the headless procedural body) */ try { loadMeshyZeds(base); } catch (e) { /* meshy zombies */ } return { lib }; })()); }

// road graph: nodes at the road ends, intersections and two spurs (store door, gas station) -> zombies drift along the streets
function roadGraph() {
  const nodes = [], edges = []; const add = (x, z) => nodes.push({ x, z, n: [] }) - 1; const link = (a, b) => { nodes[a].n.push(b); nodes[b].n.push(a); };
  const BX = TOWN.x - 6, BZ = TOWN.z - 6; const grid = {};
  for (const zr of CFG.ZR) for (const xr of CFG.XR) grid[xr + ',' + zr] = add(xr, zr);
  for (const zr of CFG.ZR) { const row = CFG.XR.map(xr => grid[xr + ',' + zr]); const a = add(-BX, zr), b = add(BX, zr);
    const spurs = []; if (zr === -24) { spurs.push([0, -18.6], [46, -15]); } if (zr === 72) { spurs.push([0, 56]); } if (zr === -72) { spurs.push([0, -54]); } if (zr === 24) { /* mall is on the west road, linked below */ }
    const pts = [{ x: -BX, i: a }, ...CFG.XR.map(xr => ({ x: xr, i: grid[xr + ',' + zr] })), { x: BX, i: b }];
    for (const [sx, sz] of spurs) { const s = add(sx, sz); const r = add(sx, zr); pts.push({ x: sx, i: r }); link(r, s); } pts.sort((p, q) => p.x - q.x); for (let k = 0; k < pts.length - 1; k++) link(pts[k].i, pts[k + 1].i); }
  for (const xr of CFG.XR) { const a = add(xr, -BZ), b = add(xr, BZ); const col = CFG.ZR.map(zr => grid[xr + ',' + zr]);
    const mid = []; if (xr === -104) { const s = add(-116, 0), r = add(-104, 0); link(r, s); mid.push({ z: 0, i: r }); }
    const pts = [{ z: -BZ, i: a }, ...CFG.ZR.map((zr, k) => ({ z: zr, i: col[k] })), ...mid, { z: BZ, i: b }];
    pts.sort((p, q) => p.z - q.z); for (let k = 0; k < pts.length - 1; k++) link(pts[k].i, pts[k + 1].i); }
  return nodes;
}

/** AQG-124 MULTIPLAYER FREE-ROAM TUNING (town.js switches it on with Z.setTune(true) only when there is no story mission, so the Story balance is untouched).
 *  hp / dmg: every ordinary zombie has 2.1x the health (night runners 1.8x, Brute 1.5x) and bites for 14 (was 11); night runners 17 (13), Brute 28 (24). cd / wind: the next punch comes 1.0-1.5 s (was 1.2-1.8) after a .28 s wind-up (.35).
 *  det: notice radius 18 m / 9 m crouched (14 / 7). chase: +12% chase speed (+6% for runners). Packs of 4-7 roam together; one pack member noticing / being hit / hearing a shot wakes the rest. */
export const MP_TUNE = { hp: 2.1, nhp: 1.8, dmg: 14, ndmg: 17, bdmg: 28, cdLo: 1.0, cdHi: 1.5, wind: .28, det: 18, detCrouch: 9, loseK: 2.6, chase: 1.12, runChase: 1.06, packMin: 4, packMax: 7, alertR: 18, packLo: 52, packHi: 100, mixDay: [.05, .06, .30], mixNight: [.07, .06, .38] };
/** town zombie kind roll for tuned multiplayer: [tank, spitter, runner] shares (walkers are the rest). Day 30% runners (was 15%), night 38%.
 *  v1.9.231: Online Multiplayer has no throwing / spitting zombies, so the old Spitter share now rolls a plain walker. */
export function mixPackKind(r, night) { const m = night ? MP_TUNE.mixNight : MP_TUNE.mixDay; if (r < m[0]) return 'tank'; if (r < m[0] + m[1]) return 'walker'; if (r < m[0] + m[1] + m[2]) return 'runner'; return 'walker'; }
/** v1.9.231: kinds that throw / spit projectiles are never allowed in the multiplayer town (free roam, solo practice, co-op story missions in town). Story Mode and Survival keep their Spitters (src/game). */
export const MP_NO_THROW = new Set(['spitter']);
export const mpSafeKind = (k) => (MP_NO_THROW.has(k) ? 'walker' : k);
let blood = null; const BLOOD_MAX = 14; /* AQG-149: tight blood-pool recycle (70 -> 28 -> 14); map-corpse pools are permanent and never counted */
// lying bodies must rest ON the road: measure the lowest skinned vertex once the fall animation is over and lift the root by what sank in (+3.5 cm)
const _sv = new THREE.Vector3();
function settleCorpse(z) { try { z.root.updateMatrixWorld(true); const ys = []; let done = 0; z.root.traverse(o => { if (!o.isSkinnedMesh || done) return; done = 1; o.skeleton.update(); const p = o.geometry.attributes.position; const st = Math.max(1, Math.floor(p.count / 1500)); for (let i = 0; i < p.count; i += st) { _sv.fromBufferAttribute(p, i); if (o.applyBoneTransform) o.applyBoneTransform(i, _sv); _sv.applyMatrix4(o.matrixWorld); ys.push(_sv.y); } });
  ys.sort((a, b) => a - b); const minY = ys.length ? ys[Math.floor(ys.length * .015)] : 1e9; // 4th percentile: ignore a stray toe / finger
  if (minY < 1e8) { z.root.position.y = Math.max(-.05, Math.min(.35, z.root.position.y + (.02 - minY))); z.root.updateMatrixWorld(true); } } catch (e) { /* ignore */ } }
const nd0 = z => { const g = window.__mpTown; return g && g.me ? Math.hypot(z.root.position.x - g.me.x, z.root.position.z - g.me.z) : 0; };
/** AQG-93: zombies on lighthouse stairs ride their level (z.ly); _by keeps the spawn foot offset */
function lyApply(z) { const pp = z.root.position; if (z.ly != null) { if (z._by == null) z._by = pp.y; pp.y = z.ly + z._by; } else if (z._by != null) { pp.y = z._by; z._by = null; } }
/** AQG-93: a target inside an enterable shell (or a zombie inside one chasing someone out): use its doorway */
function shellSteer(W, pp, near) {
  const sT = W.shellAt(near.x, near.z), sZ = W.shellAt(pp.x, pp.z); const S = sZ && sZ !== sT ? sZ : sT;
  if (!S || !S.doorP || Math.hypot(S.doorP[0] - pp.x, S.doorP[1] - pp.z) > 16) return null;
  const nx = S.doorN[0], nz = S.doorN[1], px = S.doorP[0], pz = S.doorP[1], tIn = sT === S;
  const along = (pp.x - px) * nx + (pp.z - pz) * nz, lat = Math.abs((pp.x - px) * nz - (pp.z - pz) * nx);
  let k;
  if (lat < .55 && along > -1.4 && along < 1.3) k = tIn ? -1.7 : 1.7; // in the doorway: carry on through
  else if (sZ === S && tIn) return null; // both inside: straight at them
  else k = sZ === S ? -.9 : 1.1; // line up with the door first
  const gx = px + nx * k, gz = pz + nz * k; const dx = gx - pp.x, dz = gz - pp.z, d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d];
}
export async function createZombies({ scene, W, camera, getPlayers, onHitPlayer, onHitCar, onNoise, models, bodies = [], fogFar = 105, target = 14, seed = 7, deadVisible = 120, onEvent, deferSeed = false }) {
  let tuned = false; const TU = MP_TUNE; let packId = 1; /* AQG-124 multiplayer tuning + pack ids */
  let hordeOn = false; /* AQG-96 horde night: safe spots no longer cut spawns, the normal ring spawner pauses */
  let nightMul = 1; // v1.9.52: set by the day/night cycle (1 by day, up to 1.35 at night)
  if (!models || !models.lib) models = await loadZombieModels();
  const lib = models.lib, col = W.col, nav = W.nav, rnd = mulberry(seed * 7919 + 1), graph = roadGraph();
  const keep = collectGeomKeep(lib && lib.gltf && lib.gltf.scene); collectGeomKeep(lib && lib.rigs, keep); const DEAD_KEEP = 6; /* AQG-149: HARD cap of killed bodies on the ground at once (20 -> 12 -> 6); the 7th kill frees the oldest body at once */ const BODY_HOLD = 6.5, BODY_FADE = 1.5; /* AQG-149: a body lies 6.5 s, sinks into the ground over 1.5 s (smoothstep, 1.2 m) and is gone + freed at 8 s (was 25 s) */ /* v1.9.211: seconds a body lies there, then sinks out over BODY_FADE and is fully freed */
  const zs = []; const pools = []; const S = { alive: 0, dead: 0, spawned: 0, killed: 0, rendered: 0 }; const out = { zombies: zs, stats: () => S, target };
  let t = 0, navT = 0, spawnT = 2, zseed = 1, deadT = 0, authority = true, nextSid = 1; const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), tmpV = new THREE.Vector3();
  const ANIM_N = { Walk_Loop: 0, Jog_Fwd_Loop: 1, Idle_Loop: 2, Death01: 3, Hit_Chest: 4, Hit_Head: 5, Punch_Jab: 6, Fixing_Kneeling: 7 };
  const ANIM_S = ['Walk_Loop', 'Jog_Fwd_Loop', 'Idle_Loop', 'Death01', 'Hit_Chest', 'Hit_Head', 'Punch_Jab', 'Fixing_Kneeling'];
  const KIND_N = { walker: 0, runner: 1, tank: 2, spitter: 3, nrunner: 4, brute: 5, mega: 6 }; /* AQG-142 mega = World Boss */
  const KIND_S = ['walker', 'runner', 'tank', 'spitter', 'nrunner', 'brute', 'mega'];
  const R = (a, b) => a + rnd() * (b - a);
  /* AQG-153: zombies claw / slam the car a player sits in. Damage in car max-HP units: walker / runner 5-7, tank 12-15, brute / World Boss 22-30 (spit 8-10 lives in tickKindFx) */
  const carDmgOf = (z) => (z.mega || z.brute) ? R(22, 30) : z.tank ? R(12, 15) : R(5, 7);
  const carFor = (p) => (onHitCar && p && p.drv) ? drivenCarOf(W.cars, p) : null;
  const poolMesh = (x, z, s, owner, perm) => { if (!blood) { const mt = new THREE.MeshBasicMaterial({ map: bloodTex(3), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); blood = { g: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mt }; }
    let m; if (!perm && pools.length >= BLOOD_MAX) { m = pools.shift(); const o = m.userData.owner; if (o && o.pool === m) o.pool = null; /* AQG-149: the old body no longer points at a mesh a newer body now owns (its drop used to pull the NEW pool out of the scene for good) */ if (!m.parent) scene.add(m); m.visible = true; } else { m = new THREE.Mesh(blood.g, blood.mt); m.renderOrder = 2; scene.add(m); } m.userData.owner = owner || null; m.position.set(x, .045, z); m.rotation.y = R(0, 6.28); m.scale.setScalar(s); if (!perm) pools.push(m); return m; };

  function make(x, z, o = {}) {
    if (out.noSpawn && o.sid == null) { const q = out.noSpawn(x, z); if (q) { x = q[0]; z = q[1]; } } // AQG-98: never inside the family farm
    const lseed = o.lseed != null ? (o.lseed | 0) : ((zseed++ * 7919 + (seed * 104729)) | 0);
    const look = Object.assign(randomLook(lseed, true), { grime: 1, blood: R(.5, 1) }); if (o.rig !== undefined) look.rig = o.rig; /* same override as story spawnZ */
    const kind = mpSafeKind(o.kind || (o.runner === true ? 'runner' : o.runner === false ? 'walker' : tuned ? mixPackKind(rnd(), nightMul > 1.2) : mixTownKind(rnd()))); /* v1.9.231: every town spawn (ambient, packs, horde, night, missions, activities, infestations, synced rows from older clients) goes through make(): a Spitter becomes a plain walker */
    applyKindLook(look, kind);
    const ks = kindStats(kind, o, 0, look); const hpm = ks.brute ? 1 : kind === 'nrunner' ? (tuned ? TU.nhp : 1) : nightMul * (tuned ? TU.hp : 1); /* AQG-116: night packs keep their own fixed hp */
    const c = new Char(lib, look, ks.scale); c.root.position.set(x, 0, z); c.root.rotation.y = R(0, 6.28); scene.add(c.root);
    const runner = !!ks.runner;
    c.zvo = zVoiceAssign(look, { kind });
    let sid = o.sid | 0; if (!sid) sid = nextSid++; if (sid >= nextSid) nextSid = sid + 1;
    Object.assign(c, { z: true, sid, lseed, kind: ks.kind, hp: Math.round(ks.hp * hpm), maxHp: Math.round(ks.maxHp * hpm), brute: !!ks.brute, mega: !!ks.mega, nrunner: kind === 'nrunner', nite: !!o.nite, runner, tank: !!ks.tank, spitter: !!ks.spitter, armor: ks.armor, speed: ks.speed, st: 'wander', cd: R(0, 1), dead: false, deadT: 0, id: R(0, 10), vel: new THREE.Vector3(), off: [R(-2.6, 2.6), R(-2.6, 2.6)], node: -1, prev: -1, tgt: null, hitAt: 0, hitCd: 0, tgT: 0, hurtT: 0, noHead: false, hp0: Math.round(ks.hp * hpm) });
    if (o.hp != null) { c.hp = o.hp; c.hp0 = o.hp; if (tuned) c.maxHp = o.maxHp != null ? o.maxHp : o.hp; }
    dressKind(c, kind);
    c.play(runner ? 'Jog_Fwd_Loop' : 'Walk_Loop', { speed: runner ? 1.2 : (c.tank ? .48 : .62) }); const a = c.act(runner ? 'Jog_Fwd_Loop' : 'Walk_Loop') || c.act('Walk_Loop'); if (a) a.time = R(0, a.getClip().duration);
    try { c.mixer.update(0); zBones(c); } catch (e) { /* first pose */ }
    try { const mt = pickMeshy(lseed, c.kind, o); if (mt) { applyMeshy(c, mt, zs); if (o.hp != null && c.meshy) { c.hp = o.hp; } } } catch (e) { /* meshy variant */ } // Meshy Runner / Tank / Crawler (variant from the synced lseed)
    pickNode(c); zs.push(c); S.spawned++; return c;
  }
  function nearestNode(x, z) { let b = 0, bd = 1e9; graph.forEach((n, i) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; }
  function pickNode(c) { const p = c.root.position; if (c.node < 0) { c.node = nearestNode(p.x, p.z); return; } const n = graph[c.node]; let opts = n.n.filter(i => i !== c.prev); if (!opts.length) opts = n.n; let nx = opts[Math.floor(rnd() * opts.length)];
    if (tuned && c.pkO && rnd() < .55) { /* AQG-124: roaming packs drift toward the nearest player outside the farm (they still wander, they are not magnets) */ let bp = null, bd = 1e9; for (const q of getPlayers()) { if (out.inSafe && out.inSafe(q.x, q.z)) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; bp = q; } } if (bp && bd < 150) { let best = nx, bb = 1e9; for (const i of opts) { const d = Math.hypot(graph[i].x - bp.x, graph[i].z - bp.z); if (d < bb) { bb = d; best = i; } } nx = best; } } c.prev = c.node; c.node = nx; }

  // -------- spawns: scattered at start (loading time), then only at the road ends outside the camera / beyond the fog --------
  function inView(x, z) { if (!camera) return false; camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); return fr.containsPoint(tmpV.set(x, 1, z)); }
  function farFromPlayers(x, z, d) { for (const p of getPlayers()) if (Math.hypot(p.x - x, p.z - z) < d) return false; return true; }
  function seedScatter() { if (tuned) { seedPacks(); return; } let n = 0, tries = 0; while (n < target && tries++ < 200) { const e = graph[Math.floor(rnd() * graph.length)]; const f = rnd(); const nb = graph[e.n[Math.floor(rnd() * e.n.length)]]; const x = e.x + (nb.x - e.x) * f + R(-2, 2), z = e.z + (nb.z - e.z) * f + R(-2, 2); if (Math.abs(x) > 100 || Math.abs(z) > 70 || !farFromPlayers(x, z, 30) || col.hit(x, z, .4)) continue; const c = make(x, z); c.node = -1; pickNode(c); n++; } }
  // v1.9.64 big map: spawn on road nodes 62-120 m from a player (out of sight), not only at the far map edge; far wanderers get moved back in
  const minPD = (x, z) => { let m = 1e9; for (const p of getPlayers()) m = Math.min(m, Math.hypot(p.x - x, p.z - z)); return m; };
  function ringNode(lo = 62, hi = 120) { const c = []; for (const n of graph) { const d = minPD(n.x, n.z); if (d > lo && d < hi) c.push(n); } for (let k = 0; k < 8 && c.length; k++) { const e = c[Math.floor(rnd() * c.length)]; const x = e.x + R(-2.5, 2.5), z = e.z + R(-2.5, 2.5); if (inView(x, z) && minPD(x, z) < 98) continue; if (out.safeNear && !hordeOn && rnd() < .8 && out.safeNear(x, z)) { S.safeSkip = (S.safeSkip || 0) + 1; continue; } /* AQG-89: fewer spawns around a player at a lit campfire or in their safehouse */ return [x, z]; } return null; }
  function ringSpawn() { const p = ringNode(); if (!p) return edgeSpawn(); const c = make(p[0], p[1]); c.node = -1; pickNode(c); return c; }
  let relT = 4; function relocate(dt) { if ((relT -= dt) > 0) return; relT = 2; let moved = 0; if (tuned) { let gone = 0; for (const z of zs.slice()) { if (gone >= 3) break; if (!z.pkO || z.dead || z.st === 'chase' || z.horde || z.nite || z.mission || z.boss) continue; const q = z.root.position; if (minPD(q.x, q.z) > 175 && !inView(q.x, q.z)) { dropZ(z); gone++; } } } /* AQG-124: a pack that wandered far beyond the fog is recycled (a fresh one spawns near the players) */ for (const z of zs) { if (z.dead || z.st === 'chase' || z.mission || z.boss || z.horde || z.nite || z.pkO || moved >= 2) continue; const q = z.root.position; if (minPD(q.x, q.z) < 150) continue; /* beyond the fog wall: nobody can see the hop */ const p = ringNode(); if (!p) return; q.x = p[0]; q.z = p[1]; z.node = -1; pickNode(z); moved++; } }
  out.ringSpawn = ringSpawn; out._relocate = relocate;
  function edgeSpawn() { const ends = graph.filter(n => (Math.abs(n.x) >= TOWN.x - 7 || Math.abs(n.z) >= TOWN.z - 7)); for (let k = 0; k < 6; k++) { const e = ends[Math.floor(rnd() * ends.length)]; const x = e.x + R(-2.5, 2.5), z = e.z + R(-2.5, 2.5); if (!farFromPlayers(x, z, 60)) continue; if (inView(x, z) && !farFromPlayers(x, z, 98)) continue; if (out.safeNear && !hordeOn && rnd() < .8 && out.safeNear(x, z)) continue; /* never appear inside the visible, un-fogged area */ const c = make(x, z); c.node = -1; pickNode(c); return c; } return null; }
  // -------- AQG-124 packs: 4-7 zombies spawn tight together, share a leader and wander the streets as one group --------
  const capNow = () => (tuned && out.mpCap) ? out.mpCap(nightMul) : Math.round(target * nightMul);
  const pkLead = (pk) => { for (const m of pk.m) if (!m.dead && m.root && m.root.parent && !m.air) return m; return null; };
  function packAt(x, z, n, kind) { const pk = { id: packId++, m: [] };
    for (let k = 0; k < n; k++) { let px = x, pz = z, ok = false; for (let a = 0; a < 8 && !ok; a++) { const r = k ? R(.8, 3.2) : 0, an = R(0, 6.283); px = x + Math.cos(an) * r; pz = z + Math.sin(an) * r; ok = !col.hit(px, pz, .4) && !(out.noSpawn && out.noSpawn(px, pz)); } if (!ok) continue; /* never inside / next to the Keem Family Farm (Safe Haven) */
      const c = make(px, pz, kind && !k ? { kind } : {}); if (!c) continue; c.node = -1; pickNode(c); c.pkO = pk; c.off = [R(-1.7, 1.7), R(-1.7, 1.7)]; pk.m.push(c); }
    S.packs = (S.packs || 0) + (pk.m.length ? 1 : 0); S.packSizes = (S.packSizes || []).concat(pk.m.length).slice(-12); return pk.m; }
  function seedPacks() { const cap = capNow(); let n = 0, tries = 0; while (n < cap && tries++ < 400) { const e = graph[Math.floor(rnd() * graph.length)]; const f = rnd(); const nb = graph[e.n[Math.floor(rnd() * e.n.length)]]; const x = e.x + (nb.x - e.x) * f + R(-2, 2), z = e.z + (nb.z - e.z) * f + R(-2, 2); if (Math.abs(x) > 100 || Math.abs(z) > 70 || !farFromPlayers(x, z, 30) || col.hit(x, z, .4)) continue; const k = Math.min(cap - n, Math.round(R(TU.packMin, TU.packMax))); if (k < 3 && n) break; n += packAt(x, z, k).length; } }
  /** keep-up spawner: a whole pack out of sight (52-100 m from every player, never inside the view, never within 6 m of the farm) instead of single zombies */
  function packSpawn(deficit) { const night = nightMul > 1.2; const n = Math.min(deficit, Math.round(R(TU.packMin, TU.packMax) + (night ? .6 : 0)), TU.packMax); if (n < 3) return null;
    for (let k = 0; k < 6; k++) { const p = ringNode(TU.packLo, TU.packHi); if (!p) break; if (out.inSafe && out.inSafe(p[0], p[1])) continue; const m = packAt(p[0], p[1], n); if (m.length) return m; } return null; }
  /** host: wake the pack (and loose zombies within alertR) when one of them notices a player, is hit or hears a shot */
  function alertPack(z, why) { if (!tuned || !authority || !z || !z.root) return 0; const p = z.root.position, R2 = TU.alertR * TU.alertR; let n = 0;
    for (const q of zs) { if (q === z || q.dead || q.air || !q.sid || q._keepBody || q.victim || q.home || q.st === 'chase' || q.st === 'prey' || q.st === 'feed') continue; const same = !!(z.pkO && q.pkO === z.pkO); if (!same) { const dx = q.root.position.x - p.x, dz = q.root.position.z - p.z; if (dx * dx + dz * dz > R2) continue; } q.st = 'chase'; q.lose = 0; n++; }
    if (n) { S.alerts = (S.alerts || 0) + 1; S.alerted = (S.alerted || 0) + n; } return n; }
  out.packAt = packAt; out.alertPack = alertPack; out.packs = () => { const m = new Map(); for (const z of zs) if (z.pkO && !z.dead) m.set(z.pkO, (m.get(z.pkO) || 0) + 1); return [...m.values()]; };
  out.setTune = (on) => { on = !!on; if (tuned === on) return; tuned = on; out.tuned = on; out.snapCap = on ? (hordeOn ? 64 : 56) : (hordeOn ? 40 : 36); };
  out.capNow = capNow;
  /** the most zombies this town may hold at once (mission / night-wave spawns respect it too) */
  out.hardCap = () => hordeOn && out.localCap ? out.localCap() : capNow() + 4;
  if (!deferSeed) seedScatter();

  // -------- damage / death --------
  function creditKill(z, o, hs) {
    if (!(o && o.player) || o.remote || o.npc || !z || z._lifeCred) return;
    z._lifeCred = true;
    try { noteKill({ hs: !!hs }); } catch (e) { /* ignore */ }
    try { tnKill('town', { hs: !!hs }); } catch (e) { /* tournament */ }
    try { dispatchEvent(new CustomEvent('atq:clanpts', { detail: { kind: 'kill', n: 1 } })); } catch (e) { /* clan points */ }
    try { out.onMyKill && out.onMyKill(z, { head: !!hs }); } catch (e) { /* AQG-116 night-pack drops */ }
  }
  function creditIfFatal(z, dmg, o) {
    if (!z || z.dead || z._lifeCred) return;
    let d = dmg;
    if (z.armor) d *= z.armor(o || {});
    if (headPop(z, o)) d = z.hp + 1;
    if ((z.hp - d) <= 0) creditKill(z, o, !!(o && o.head));
  }
  function kill(z, dir, o = {}) { if (z.dead) return; creditKill(z, o, !!(o && o.head)); z.dead = true; z.st = 'dead'; z.deadT = 0; S.killed++; if (z.horde) S.hordeKilled = (S.hordeKilled || 0) + 1;
    const boom = !!(o && (o.boom || o.car));
    if (boom) { try { z.play('Death01', { once: true, force: true, speed: 1.6, fade: .12 }); } catch (e) { /* pose */ } if (dir) { z.vel.set(dir.x * 9, 0, dir.z * 9); z.air = true; z.vy = 6; z.spinX = (Math.random() - .5) * 8; z.spinZ = (Math.random() - .5) * 8; } }
    else if (o && o.fly) { try { z.play('Hit_Chest', { once: true, force: true, speed: .35, fade: .05 }); } catch (e) { /* pose */ } }
    else { if (!(z._pk && performance.now() - z._pk < 1500)) z.play('Death01', { once: true, force: true, speed: 1.05, fade: .1 }); if (dir) z.vel.set(dir.x * 2.2, 0, dir.z * 2.2); }
    if (o && o.head && o.gun && lowerEnd(z)) z.noHead = true; /* Keem: gun headshots pop the head off lower-end zombies (they die instantly from it, see headPop) */
    z.pool = poolMesh(z.root.position.x, z.root.position.z, .5, z); z.poolGrow = 1; onEvent && onEvent('kill', z); capBodies(z); }
  // v1.9.196 combat feel: knockback scales with the hit (fist / pistol light, shotgun / bat / axe heavy), headshots snap the head back and stagger longer, and every hit tells the local FX layer (blood burst at the contact point, sparks, sounds)
  const kbOf = (z, dmg, o) => { let k = (o && o.kb != null) ? o.kb : Math.max(1.3, Math.min(4.6, 1.3 + dmg / 38)); if (o && o.head) k *= 1.25; return z.tank ? k * .4 : k; };
  function flinch(z, dir, dmg, o, local) { const head = !!(o && o.head); const k = kbOf(z, dmg, o); const dl = Math.hypot(dir.x, dir.z) || 1; const dx = dir.x / dl, dz = dir.z / dl;
    const again = (z.hurtT > .12 || z._rx > .12) && /^Hit_/.test(z.curName || '') && dmg < 25; /* rapid light fire (SMG / rifle) keeps the stagger going without restarting the clip every shot */
    z.hurtT = z.tank ? .12 : head ? .52 : dmg >= 25 ? .4 : .26; z.vel.set(dx * k, 0, dz * k); if (again) return k;
    try { z.play(head ? 'Hit_Head' : 'Hit_Chest', { once: true, force: true, speed: head ? 1.25 : 1.4, fade: .06, cb: () => { z.curName = ''; } }); } catch (e) { /* pose */ } return k; }
  /* Keem: "you can shoot the heads off and that will instantly kill them only on the lower end zombies" (Online Multiplayer).
     Lower-end = plain walkers, runners and night runners. Tanks, spitters, Brutes / mini-bosses and the World Boss (mega) keep the normal headshot bonus damage and keep their heads. */
  const lowerEnd = (z) => !!z && !z.boss && !z.brute && !z.mega && !z.tank && !z.spitter && !z.armor && (z.kind === 'walker' || z.kind === 'runner' || z.kind === 'nrunner' || !z.kind);
  const headPop = (z, o) => !!(o && o.head && o.gun && !o.fly && !o.car && !o.boom && lowerEnd(z));
  out.lowerEnd = lowerEnd;
  function hurt(z, dmg, dir, o) { if (z.dead) return false; if (headPop(z, o)) { dmg = Math.max(dmg, z.hp + 1); z.noHead = true; } if (z.armor) dmg *= z.armor(o || {}); if (z.brute) { const key = (o && o.by) || (o && o.player && !o.remote ? 'me' : null); if (key && dmg > 0) { const m = z.dmgBy || (z.dmgBy = {}); m[key] = (m[key] || 0) + Math.min(dmg, Math.max(0, z.hp)); } } z.hp -= dmg; const lethal = z.hp <= 0; try { out.onHitFx && out.onHitFx(z, dmg, dir, o || {}, lethal); } catch (e) { /* fx */ } if (z.tank && !(o && o.head) && dmg < 20 && !(o && o.fly)) { z.st = 'chase'; z.lose = 0; if (z.hp <= 0) { kill(z, dir, o); return true; } onEvent && onEvent('hurt', z); return false; } if (z.hp <= 0) { kill(z, dir, o); return true; } z.st = 'chase'; z.lose = 0; if (tuned) alertPack(z, 'hit'); if (o && o.fly) { onEvent && onEvent('hurt', z); return false; } flinch(z, dir, dmg, o, false); onEvent && onEvent('hurt', z); return false; }
  function reportHit(z, dmg, dir, o) {
    if (!z) return false;
    if (o && o.predictOnly) { creditIfFatal(z, dmg, o); return false; }
    if (authority) return hurt(z, dmg, dir, o);
    creditIfFatal(z, dmg, o);
    if (!z.dead && !(z._pk && performance.now() - z._pk < 1500)) { /* v1.9.196: the hitter sees the hit at once (host echo comes ~0.2 s later through the 8 Hz snapshot) */
      let ar = dmg; if (z.armor) ar *= z.armor(o || {}); if (headPop(z, o)) { ar = z.hp + 1; z.noHead = true; } const lethal = (z.hp - ar) <= 0; try { out.onHitFx && out.onHitFx(z, ar, dir || { x: 0, z: 1 }, o || {}, lethal); } catch (e) { /* fx */ }
      if (!(o && (o.fly || o.car || o.boom))) { const k = kbOf(z, dmg, o); const dl = Math.hypot(dir.x, dir.z) || 1;
        if (lethal) { z._pk = performance.now(); try { z.play('Death01', { once: true, force: true, speed: 1.05, fade: .08 }); } catch (e) { /* pose */ } z._kv = { x: dir.x / dl * k * .8, z: dir.z / dl * k * .8 }; z._kd = z._kd || { x: 0, z: 0 }; }
        else if (!z.tank || (o && o.head) || dmg >= 20) { flinch(z, dir, dmg, o, true); z._rx = z.hurtT; z.hurtT = 0; z._kv = { x: dir.x / dl * k * .8, z: dir.z / dl * k * .8 }; z._kd = z._kd || { x: 0, z: 0 }; } } }
    if (z.sid && out.onClientHit) out.onClientHit({ i: z.sid, d: dmg, x: (dir && dir.x) || 0, z: (dir && dir.z) || 0, h: !!(o && o.head), f: !!(o && o.fly), c: !!(o && o.car) });
    return false;
  }
  out.hurt = (z, dmg, dir, o) => reportHit(z, dmg, dir, o);
  out.alive = () => { const n = performance.now(); return zs.filter(z => !z.dead && !(z._pk && n - z._pk < 1500)); }; // a zombie the local player just killed (host echo still on its way) no longer soaks up shots
  out.killNear = (x, z, r, dmg, dir0, o = {}) => { const opts = Object.assign({}, o); if (dir0) { if (dir0.player) opts.player = true; if (dir0.remote) opts.remote = true; if (dir0.npc) opts.npc = true; if (dir0.head) opts.head = true; if (dir0.boom) opts.boom = true; if (dir0.predictOnly) opts.predictOnly = true; if (dir0.sever) opts.sever = true; if (dir0.blade) opts.blade = true; } let n = 0; for (const q of zs) { if (q.dead) continue; const p = q.root.position, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r) { const l = d || 1; reportHit(q, dmg, dir0 || { x: dx / l, z: dz / l }, opts); n++; } } return n; };
  /** v1.9.196 melee arc (same geometry as the story's meleeHit): everything within `reach` of the attacker's root (+ a little for fat zombies) and in front of the swing (dot >= .5) gets hit.
   *  Returns the zombies that were struck, nearest first; `pick` lets the caller soft-lock without damaging (dmg = 0). */
  out.meleeArc = (x, z, fx, fz, reach, dmg, o = {}, pick = false) => { const L = []; for (const q of zs) { if (q.dead || q.air || q._keepBody || q.victim || (q._pk && performance.now() - q._pk < 1500)) continue; const p = q.root.position; let dx = p.x - x, dz = p.z - z; const d = Math.hypot(dx, dz); const lim = reach + Math.max(0, (q.scale || 1) - 1) * .5 + (q.boss ? .5 : 0); if (d > lim) continue; if (d > .01) { dx /= d; dz /= d; } if (d > .45 && (dx * fx + dz * fz) < .5) continue; L.push({ q, d, dx, dz }); }
    L.sort((a, b) => a.d - b.d); if (pick) return L.map(e => e.q); const hit = []; for (const e of L) { reportHit(e.q, dmg, { x: e.dx || fx, z: e.dz || fz }, Object.assign({ player: true }, o)); hit.push(e.q); } return hit; };
  // hitscan: nearest living zombie within .45 m of the ray (origin ox,oz heading dx,dz unit) inside `range`; returns {t,dead} or null
  out.shoot = (ox, oz, dx, dz, range, dmg) => { let best = null, bt = range; for (const q of zs) { if (q.dead) continue; const p = q.root.position, rx = p.x - ox, rz = p.z - oz, t = rx * dx + rz * dz; if (t < .2 || t >= bt) continue; if (Math.abs(rx * dz - rz * dx) < .45) { best = q; bt = t; } } if (!best) return null; const dead = reportHit(best, dmg, { x: dx, z: dz }); return { t: bt, dead }; };
  out.lastHit = null;
  // Story updateTruck + killZ({ boom: true }): radius 2.1, speed > 3.5 deals 200 and launches (vel * 9, vy = 6, Death01 @ 1.6).
  function launchCar(q, dir, big) {
    if (!q || !q.root) return;
    q.air = true; q.vy = big ? 8.2 : 6; // AQG-99: a semi throws them further and higher
    if (q.vel) q.vel.set((dir && dir.x) || 0, 0, (dir && dir.z) || 0);
    if (q.vel) q.vel.set(q.vel.x * (big ? 14 : 9), 0, q.vel.z * (big ? 14 : 9));
    q.spinX = (Math.random() - .5) * 8; q.spinZ = (Math.random() - .5) * 8;
    try { if (!q.dead) q.play('Death01', { once: true, force: true, speed: 1.6, fade: .12 }); } catch (e) { /* pose */ }
  }
  function applyCarBoom(q, dir, o = {}) {
    if (!q) return false;
    if (q.hitCar > t) { if (!q.air && dir) launchCar(q, dir, o.big); return !!q.dead; }
    q.hitCar = t + .55;
    const d = dir || { x: 0, z: 1 };
    launchCar(q, d, o.big);
    const hitO = { boom: true, car: true, fly: true, player: !!o.player, remote: !!o.remote, npc: !!o.npc };
    if (authority) { if (!q.dead) hurt(q, 200, d, hitO); }
    else if (o.report !== false) reportHit(q, 200, d, hitO);
    return !!q.dead;
  }
  out.applyCarBoom = applyCarBoom;
  out.runOver = (car) => {
    out.lastHit = null; if (!car) return 0; const sp = Math.abs(car.v); if (sp < 1.25) return 0;
    let n = 0, killed = 0, kind = 'bump'; const hits = [];
    const heavy = !!car.heavy; // AQG-99: semis plough through (wider sweep, trailer included, hardly slowed)
    const cabPts = (car.cabCircles ? car.cabCircles() : (car.circles && car.circles()) || []);
    const pts = [[car.x, car.z, heavy ? 2.5 : 2.1], ...cabPts.map(c => [c[0], c[1], heavy ? 2.5 : 2.1]), ...((car.trailer && car.trailer.circles()) || []).map(c => [c[0], c[1], 2.0])];
    for (const q of zs) {
      if (q.dead || (q.hitCar > t)) continue; const p = q.root.position;
      let hit = false, hx = car.x, hz = car.z;
      for (const [cx, cz, rr] of pts) { const dx = p.x - cx, dz = p.z - cz; if (dx * dx + dz * dz < rr * rr) { hit = true; hx = cx; hz = cz; break; } }
      if (!hit) continue;
      const len = Math.hypot(p.x - hx, p.z - hz) || 1;
      const dir = { x: (p.x - hx) / len, z: (p.z - hz) / len };
      if (sp <= 3.5) {
        q.hitCar = t + .25;
        if (authority) { q.st = 'chase'; q.lose = 0; }
        n++; continue;
      }
      kind = sp > 8 ? 'hard' : 'mid';
      const dead = applyCarBoom(q, dir, { player: true, big: heavy });
      if (dead) killed++;
      wearCar(car, heavy ? .5 : (q.mega ? 8 : q.brute ? 6.5 : q.tank ? 4.5 : 2)); /* AQG-153: ramming is not free: crowd 2 each, Tank ~4.5, Brute ~6.5, World Boss 8 (semi barely scratched) */
      if (q.sid) hits.push({ i: q.sid, x: dir.x, z: dir.z, k: kind });
      n++;
    }
    if (n && kind !== 'bump') { car.v *= heavy ? .992 : .95; out.lastHit = { n, killed, kind, sp, hits }; }
    else if (n) out.lastHit = { n, killed: 0, kind: 'bump', sp, hits: [] };
    return n;
  };
  out.spawnAt = (x, z, o) => make(x, z, o);
  out.near = (x, z, r) => { for (const q of zs) { if (q.dead) continue; const p = q.root.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true; } return false; };
  out.list = () => zs.filter(q => q.sid).map(q => ({ id: q.sid, x: q.root.position.x, z: q.root.position.z, ry: q.root.rotation.y, hp: q.hp, dead: !!q.dead, kind: q.kind, anim: q.curName || '' }));
  // noise (door breaking, swings, smashed windows): wanderers within `r` walk over to look
  out.noise = (x, z, r) => { const pk = tuned ? new Set() : null; for (const q of zs) { if (q.dead || q.st === 'chase') continue; const p = q.root.position, d = Math.hypot(p.x - x, p.z - z); if (d < r) { q.st = 'look'; q.look = [x, z]; q.lookT = 8; if (pk && q.pkO) pk.add(q.pkO); } }
    if (pk && pk.size) for (const q of zs) { if (q.dead || q.st === 'chase' || !q.pkO || !pk.has(q.pkO)) continue; q.st = 'look'; q.look = [x, z]; q.lookT = 10; S.packHeard = (S.packHeard || 0) + 1; } /* AQG-124: the whole pack heads for the sound */ onNoise && onNoise(x, z, r); };
  // persistent corpses from the map (k:'h' human victim, k:'z' dead zombie)
  for (const [bi, b] of bodies.entries()) { const hum = b.k === 'h'; // human victims always wear the story NPC human rigs (genm / genf, never the zombie rig or zombie skin); fixed seed per body so they look the same every run
    const look = Object.assign(randomLook(5000 + bi * 131, !hum), hum ? { grime: .35, blood: .75, zed: false, lo: true } : { grime: 1, blood: 1 }); /* lo: lighter head mesh for map corpses (v1.9.172 perf) */ if (hum) { if (!look.rig || !/^gen[mf]$/.test(look.rig) || !lib.rigs[look.rig]) look.rig = lib.rigs.genm ? 'genm' : null; look.zed = false; } const c = new Char(lib, look, 1); c.root.position.set(b.x, 0, b.z); c.root.rotation.y = b.ry || 0; scene.add(c.root);
    c.z = !hum; c.victim = hum; c.dead = true; c.deadT = 99; c._keepBody = true; c.play('Death01', { once: true, force: true }); c.mixer.update(5); c.vel = new THREE.Vector3(); c.pool = poolMesh(b.x, b.z, hum ? 1.1 : .8, c, true); zs.push(c); }

  // -------- host-authoritative sync (AQG-56) --------
  /** v1.9.211 (online town only): the Survival sink-into-the-ground: smoothstep down 1.2 m while the body fades; returns true once finished (then dropZ frees it). */
  function sinkStep(z, dt) {
    if (z._fy == null) { z._fy = z.root.position.y; z._fa = 0; z._fp = z.pool ? z.pool.scale.x : 0; }
    z._fa += dt; const t = Math.min(1, z._fa / BODY_FADE), k = t * t * (3 - 2 * t);
    z.root.position.y = z._fy - k * 1.2; if (z.pool) z.pool.scale.setScalar(Math.max(.01, z._fp * (1 - k)));
    const op = 1 - k; z.root.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { if (!m || (m.userData && m.userData.shared)) continue; if (!m.transparent) m.transparent = true; m.opacity = op; } });
    return t >= 1;
  }
  /** AQG-149: STRICT body cap. Called on every kill / synced death: when more than DEAD_KEEP killed bodies exist, the oldest are removed and fully freed at once (never waits for a timer). */
  function capBodies(keepZ) {
    if (looping) { capPending = true; return; } /* never splice the zombie list while a frame is walking it */
    let n = 0; for (const q of zs) if (q.dead && !(q._keepBody || q.victim)) n++;
    if (n <= DEAD_KEEP) return;
    const dn = zs.filter(q => q.dead && !(q._keepBody || q.victim) && q !== keepZ).sort((a, b) => (b.deadT || 0) - (a.deadT || 0)); /* oldest first */
    for (const q of dn) { if (n <= DEAD_KEEP) break; dropZ(q); n--; }
  }
  function dropZ(z) {
    if (!z || z._keepBody || z.victim) return;
    try { if (z.pool) { const pi = pools.indexOf(z.pool); if (pi >= 0) pools.splice(pi, 1); if (z.pool.parent) z.pool.parent.remove(z.pool); z.pool.userData.owner = null; z.pool = null; } } catch (e) { /* pool */ }
    try { disposeChar(z, scene, keep); } catch (e) { /* ignore */ }
    const ix = zs.indexOf(z); if (ix >= 0) zs.splice(ix, 1);
  }
  function animOf(z) {
    const n = z.curName || (z.dead ? 'Death01' : z.st === 'chase' ? (z.runner ? 'Jog_Fwd_Loop' : 'Walk_Loop') : 'Walk_Loop');
    return ANIM_N[n] != null ? ANIM_N[n] : 0;
  }
  let snapSeq = 0;
  function snapshot(seq) {
    const rows = []; const sq = seq != null ? seq | 0 : -1; const compact = tuned && sq >= 0;
    for (const z of zs) {
      if (!z.sid || !z.root || z._keepBody || z.victim) continue;
      if (z.dead && z.deadT > (z.brute ? 9 : 1.35)) continue;
      const p = z.root.position;
      const row = [z.sid, Math.round(p.x * 10), Math.round(p.z * 10), Math.round(z.root.rotation.y * 100), animOf(z), Math.max(0, Math.round(z.hp)), (z.dead ? 1 : 0) | (z.air ? 2 : 0) | (z.st === 'chase' ? 4 : 0) | (z.noHead ? 8 : 0)];
      /* AQG-124: the static part (kind, look seed, building / pack ids) only rides with every 3rd snapshot of a zombie (7 numbers instead of 11 the rest of the time) */
      if (!compact || ((z.sid + sq) % 3 === 0) || z.bid) row.push(KIND_N[z.kind] || 0, z.lseed | 0, z.bid || 0, z.packI == null ? -1 : z.packI);
      rows.push(row);
    }
    const snapCap = out.snapCap || 36; S.snapRows = rows.length; if (rows.length > snapCap) {
      const ps = (getPlayers && getPlayers()) || [];
      rows.sort((a, b) => {
        if (a[7] === 6 || b[7] === 6) return (b[7] === 6) - (a[7] === 6); /* AQG-142: the World Boss row is always sent */
        const da = ps.reduce((m, p) => Math.min(m, Math.hypot(p.x - a[1] / 10, p.z - a[2] / 10)), 1e9);
        const db = ps.reduce((m, p) => Math.min(m, Math.hypot(p.x - b[1] / 10, p.z - b[2] / 10)), 1e9);
        return da - db;
      });
      rows.length = snapCap;
    }
    return rows;
  }
  function applySnap(rows) {
    if (!Array.isArray(rows)) return;
    const now = performance.now();
    const seen = new Set();
    for (const r of rows) {
      if (!r || r[0] == null) continue;
      const sid = r[0] | 0, x = r[1] / 10, z = r[2] / 10, ry = r[3] / 100, anim = r[4] | 0, hp = r[5] | 0, flags = r[6] | 0, full = r.length > 7, kind = KIND_S[r[7] | 0] || 'walker', lseed = r[8] | 0, bid = r[9] || 0, packI = r[10];
      const dead = !!(flags & 1);
      seen.add(sid);
      let q = zs.find(w => w.sid === sid);
      if (!q && !full) continue; /* AQG-124: a short row for a zombie we have not seen yet: its full row follows within 3 snapshots */
      if (!q && out.localCap && !dead && kind !== 'mega') { /* AQG-142: the World Boss always shows */ let live = 0; for (const w of zs) if (w.sid && !w.dead && !w._keepBody && !w.victim) live++; if (live >= out.localCap()) continue; /* AQG-96: this phone's own zombie cap */ }
      if (!q) {
        q = make(x, z, { sid, kind, lseed, hp, maxHp: kind === 'brute' && out.bruteMax ? out.bruteMax() : kind === 'mega' && out.megaMax ? out.megaMax() : undefined, chase: !!(flags & 4), home: false, nite: kind === 'brute' || kind === 'nrunner' || kind === 'mega' });
        if (!q) continue;
        q.root.position.set(x, 0, z); q.root.rotation.y = ry;
        if (bid) { q.bid = bid; if (packI != null && packI >= 0) q.packI = packI; }
        q.st = (flags & 4) ? 'chase' : 'wander';
        if (dead) { q.hp = 0; kill(q, null, { fade: true }); }
      }
      q._from = { x: q.root.position.x, z: q.root.position.z, ry: q.root.rotation.y, t: now };
      q._to = { x, z, ry, t: now };
      if (bid) { q.bid = bid; if (packI != null && packI >= 0) q.packI = packI; }
      q.hp = hp;
      if (flags & 8) q.noHead = true; /* headshot decapitation synced from the host */
      const air = !!(flags & 2);
      if (dead && !q.dead) kill(q, { x: Math.sin(ry), z: Math.cos(ry) }, air ? { boom: true, car: true } : {});
      else if (!dead && q.dead) { q._pk = 0; q.dead = false; q.deadT = 0; q._deadHeld = false; q.air = false; }
      if (air && !q.air && q.dead) { q.air = true; q.vy = q.vy || 6; }
      if (!dead) {
        const name = ANIM_S[anim] || 'Walk_Loop';
        if (name !== 'Death01' && q.curName !== name && !q.hurtT && !(q._rx > 0) && !(q._pk && now - q._pk < 1400)) {
          try { q.play(name, { fade: .15, speed: name === 'Jog_Fwd_Loop' ? 1.2 : name === 'Fixing_Kneeling' ? 1.4 : (name === 'Hit_Chest' || name === 'Hit_Head') ? 1.4 : .62 }); } catch (e) { /* anim */ }
        }
        q.st = (flags & 4) ? 'chase' : (q.st === 'chase' ? 'wander' : q.st);
      }
    }
    for (const z of zs.slice()) {
      if (!z.sid || z._keepBody || z.victim) continue;
      if (seen.has(z.sid)) { z._missAt = 0; continue; }
      if (!z._missAt) z._missAt = now;
      if (!z.dead && now - z._missAt > 500) dropZ(z); /* v1.9.211: a dead body is no longer in the snapshot after ~1.4 s; its own 25 s timer frees it */
    }
  }
  function stepAir(z, dt) {
    if (!z || !z.air || !z.root) return false;
    const pp = z.root.position;
    z.vy = (z.vy || 0) - 22 * dt; pp.y += z.vy * dt; if ((z._airT = (z._airT || 0) + dt) > 4) { pp.y = 0; z.vy = -1; } /* AQG-149: never stay airborne (a stuck flier never started its body timer) */
    if (z.vel) { const [nx, nz] = col.push(pp.x + z.vel.x * dt, pp.z + z.vel.z * dt, .35); pp.x = nx; pp.z = nz; z.vel.multiplyScalar(Math.max(0, 1 - dt * .7)); }
    z.root.rotation.x += (z.spinX || 0) * dt; z.root.rotation.z += (z.spinZ || 0) * dt;
    if (z.root.visible !== false) { try { z.mixer.update(dt * .25); zBones(z); } catch (e) { /* ignore */ } }
    if (pp.y <= 0) {
      z._airT = 0; pp.y = 0; z.air = false; z.vy = 0; z.spinX = 0; z.spinZ = 0; z.root.rotation.x = 0; z.root.rotation.z = 0;
      if (z.dead) { try { z.play('Death01', { once: true, force: true, speed: 1.3, fade: .05 }); } catch (e) { /* ignore */ } z.deadT = 0; }
      else { z.hurtT = Math.max(z.hurtT || 0, .2); try { z.play(Math.random() < .5 ? 'Hit_Chest' : 'Hit_Head', { once: true, force: true, speed: 1.5, fade: .08, cb: () => { z.curName = ''; } }); } catch (e) { /* ignore */ } }
      onEvent && onEvent(z.dead ? 'thud' : 'hurt', z);
    }
    return true;
  }
  /** AQG-96 horde night: only the nearest N zombies are drawn (each skinned zombie is ~40 draw calls); the rest keep simulating but are not rendered */
  function drawBudget() { if (!(hordeOn || tuned) || !out.drawCap) return; const cap = out.drawCap(); const vz = []; for (const z of zs) if (z.sid && !z.dead && !z._keepBody && !z.victim && !z.air && z._nd != null && z._nd < fogFar - 1) vz.push(z);
    if (vz.length <= cap) { S.drawCulled = 0; for (const z of vz) z._cull = false; return; }
    /* AQG-124: the nearest N stay drawn and animated (a culled zombie is hidden before the next frame's mixer tick); 4 m hysteresis stops flicker */
    vz.sort((a, b) => ((b.mega ? 1 : 0) - (a.mega ? 1 : 0)) || ((a._nd - (a._cull ? 0 : 4)) - (b._nd - (b._cull ? 0 : 4)))); /* AQG-142: the World Boss is never culled */ for (let i = 0; i < vz.length; i++) { const cull = i >= cap; vz[i]._cull = cull; if (cull) vz[i].root.visible = false; } S.drawCulled = vz.length - cap; }
  let cDeadT = 0;
  function updateClient(dt) {
    const P = (getPlayers && getPlayers()) || [];
    const p0 = P[0] || { x: 0, z: 0 };
    const now = performance.now();
    let alive = 0, dead = 0; const fin = [];
    for (const z of zs) {
      if (!z.root) continue;
      if (z._keepBody || z.victim) { if (z.mixer) try { /* settled map bodies */ } catch (e) {} continue; }
      const pp = z.root.position;
      if (z.air) { stepAir(z, dt); hideHead(z); if (z.dead) dead++; else alive++; continue; }
      if (z._rx > 0) z._rx -= dt;
      if (z._from && z._to && !(z._pk && now - z._pk < 1200)) {
        const span = 140; // one snapshot interval, phone-safe
        const u = Math.max(0, Math.min(1, (now - z._to.t) / span));
        pp.x = z._from.x + (z._to.x - z._from.x) * u;
        pp.z = z._from.z + (z._to.z - z._from.z) * u;
        { const tw = W.towerAt && W.towerAt(pp.x, pp.z); const s = tw ? levelAt(tw, pp.x, pp.z, z.ly != null ? z.ly : tw.y0) : null; z.ly = s ? s.y : null; lyApply(z); } /* AQG-93: guests see zombies on the lighthouse stairs */
        z.root.rotation.y += angDiff(z.root.rotation.y, z._from.ry + angDiff(z._from.ry, z._to.ry) * u) * Math.min(1, dt * 14);
      }
      if (z._kv) { const dk = Math.pow(.85, dt * 60); z._kv.x *= dk; z._kv.z *= dk; z._kd.x += z._kv.x * dt; z._kd.z += z._kv.z * dt; pp.x += z._kd.x; pp.z += z._kd.z; const dm = Math.exp(-dt * 2.6); z._kd.x *= dm; z._kd.z *= dm; if (Math.abs(z._kv.x) + Math.abs(z._kv.z) + Math.abs(z._kd.x) + Math.abs(z._kd.z) < .004) { z._kv = null; z._kd = null; } }
      const nd = P.length ? Math.min(...P.map(p => Math.hypot(p.x - pp.x, p.z - pp.z))) : 0; z._nd = nd;
      z.root.visible = nd < fogFar - (z.root.visible ? 1 : 5) && !(tuned && z._cull);
      if (z.dead) {
        dead++; z.deadT = (z.deadT || 0) + dt;
        if (z.mixer && z.root.visible) try { z.mixer.update(dt); } catch (e) { /* mix */ }
        hideHead(z);
        if (!(z._keepBody || z.victim) && z.deadT > BODY_HOLD && sinkStep(z, dt)) fin.push(z); /* v1.9.211 */
      } else {
        alive++; const frz = z.fz > 0; if (frz) z.fz -= dt;
        if (z.mixer && z.root.visible && !frz) try { if (z.curName === 'Fixing_Kneeling' && z.cur && z.cur.time >= 2.5 && !z.cur.paused) { z.cur.time = 2.5; z.cur.clampWhenFinished = true; z.cur.paused = true; } if (hordeOn && nd > 45 && (z._mk = !z._mk)) { z._md = (z._md || 0) + dt; } else { z.mixer.update(dt + (z._md || 0)); z._md = 0; zBones(z); } if (z.curName === 'Fixing_Kneeling' && out.prey) out.prey.feedPose(z, dt); } catch (e) { /* mix */ }
      }
    }
    for (const z of fin) dropZ(z);
    capBodies(null); /* v1.9.211: guests cap piles too, oldest first */
    drawBudget(); S.alive = alive; S.dead = zs.filter(z => z.dead).length; S.rendered = zs.filter(z => z.root && z.root.visible).length;
  }
  function setAuthority(v) {
    v = !!v; if (authority === v) return authority;
    authority = v;
    if (v) {
      for (const z of zs) {
        if (!z.sid || z.dead || z._keepBody || z.victim) continue;
        z._from = z._to = null; z.node = -1; pickNode(z);
      }
      if (!zs.some(z => z.sid && !z.dead && !z._keepBody && !z.victim)) seedScatter();
    }
    return authority;
  }
  out.authority = true;
  Object.defineProperty(out, 'authority', { get: () => authority, enumerable: true });
  out.setAuthority = setAuthority;
  out.seedWorld = () => { if (authority && !zs.some(z => z.sid && !z.dead && !z._keepBody && !z.victim)) seedScatter(); };
  out.snapshot = snapshot;
  out.applySnap = applySnap;
  out.bySid = (sid) => zs.find(z => z.sid === (sid | 0));
  out.byBid = (bid) => zs.filter(z => z.bid === bid && !z._gone);
  out.dropZ = dropZ;
  out.onClientHit = null;
  out.onHitFx = null; // (z, dmg, dir, o, lethal) local blood / sparks / sound hook, set by town.js
  out.syncOn = false;
  out.hurtSid = (sid, dmg, dir, o) => { const z = zs.find(q => q.sid === (sid | 0)); if (!z) return false; return hurt(z, dmg, dir, o); };

  // -------- AQG-142 World Boss ground slam (host only): every ~6.5 s when a target is 1-4.6 m away, a 0.9 s wind-up (slow jab + red ring on the
  // ground via out.onSlamWind), then everyone outside a car within 5.2 m takes MEGA.slam. Remote players get the same 'zhp' punch event as a bite. --------
  function megaSlam(z, dt, P, near, nd, pp) {
    if (z._slW > 0) { z._slW -= dt; if (z._slW <= 0) { let n = 0; const hitC = new Set(); P.forEach((p, k) => { if (p && p.drv && onHitCar && p.id !== 'npc' && !(out.inSafe && out.inSafe(p.x, p.z))) { const kc = carFor(p); if (kc && !hitC.has(kc) && hullDist(kc, pp.x, pp.z) < MEGA.slamR && col.los(pp.x, pp.z, p.x, p.z)) { hitC.add(kc); n++; onHitCar(R(22, 30), { x: pp.x, z: pp.z, id: p.id, car: kc.id, kind: 'mega' }); } } if (!p || p.drv || p.id === 'npc' || (out.inSafe && out.inSafe(p.x, p.z))) return; if (Math.hypot(p.x - pp.x, p.z - pp.z) < MEGA.slamR) { if (!col.los(pp.x, pp.z, p.x, p.z)) { S.slamBlocked = (S.slamBlocked || 0) + 1; return; } n++; onHitPlayer && onHitPlayer(MEGA.slam, { x: pp.x, z: pp.z, idx: k, id: p.id }); } }); z.slams = (z.slams || 0) + 1; try { out.onSlam && out.onSlam(z, n); } catch (e) { /* fx */ } try { const aud = window.__atq && window.__atq.audio; if (aud && aud.at) { const k = aud.at(pp); k.tankStomp && k.tankStomp(1); } } catch (e) { /* sfx */ } } return true; }
    z._slCd = (z._slCd == null ? 3 : z._slCd) - dt;
    const sc = near && near.drv ? carFor(near) : null; if (z._slCd <= 0 && near && (!near.drv || sc) && nd > 1 && (sc ? hullDist(sc, pp.x, pp.z) : nd) < MEGA.slamR - .6) { z._slCd = MEGA.slamCd; z._slW = .9; try { z.play('Punch_Jab', { once: true, force: true, speed: .42, cb: () => { z.curName = ''; } }); } catch (e) { /* anim */ } try { out.onSlamWind && out.onSlamWind(z); } catch (e) { /* fx */ } return true; }
    return false;
  }
  // -------- AQG-141 walls, noise and crouch stealth --------
  /** noise a player makes just by moving: crouched = silent, walking = 5 m, sprinting = 13 m (guns / explosions / smashing still go through Z.noise) */
  const NOISE = { walk: 5, run: 13, runSpd: 4.4, walkSpd: .45, wallMuffle: .55 };
  out.NOISE = NOISE;
  function noiseR(p) { if (!p || p.drv || p.id === 'npc') return 0; if (p.crouch) return 0; const v = p.spd || 0; return v > NOISE.runSpd ? NOISE.run : v > NOISE.walkSpd ? NOISE.walk : 0; }
  out.noiseR = noiseR;
  /** heard the footsteps? walls muffle (a wall in between cuts the radius to 55%) */
  function hears(pp, p, nd) { const r = noiseR(p); if (!r || nd >= r) return false; return nd < r * NOISE.wallMuffle || col.los(pp.x, pp.z, p.x, p.z); }
  /** the enterable building (AQG-93 shell or a building.js house / store / kiosk) around a point, with its doorway points */
  function houseAt(x, z) { const sh = W.shellAt ? W.shellAt(x, z) : null; if (sh) return { k: sh, doors: sh.doorP ? [sh.doorP] : [] };
    const E = W.enterable; if (E) for (const bd of E) { const r = bd.rect; if (r && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return { k: bd, doors: (bd.doors || []).map(D => [D.x, D.z]) }; } return null; }
  out.houseAt = houseAt;
  /** can this zombie actually land a hit on that player? clear line (no wall / closed door / building) AND, when the player is inside a house the zombie
   *  is not in, the zombie must be standing in one of its doorways (it has to come in through the door, never claw through the siding) */
  function canReach(pp, p) { if (!col.los(pp.x, pp.z, p.x, p.z)) return false; const hP = houseAt(p.x, p.z); if (!hP) return true; const hZ = houseAt(pp.x, pp.z); if (hZ && hZ.k === hP.k) return true;
    for (const d of hP.doors) if (Math.hypot(d[0] - pp.x, d[1] - pp.z) < 1.9) return true; return false; }
  out.canReach = canReach;
  out.losStats = () => Object.assign({ meleeBlocked: S.meleeBlocked || 0, heard: S.heard || 0, seen: S.seen || 0, slamBlocked: S.slamBlocked || 0 }, LOS_STATS);
  /** path step toward a player: nav flow field (local player), lighthouse stairs, shell doorways */
  function chaseDir(z, pp, near, ni, nd, d) { const tx = near.x - pp.x, tz = near.z - pp.z; let dir = null, dx, dz; if (ni === 0 && nav && (d > 2.5 || !col.los(pp.x, pp.z, near.x, near.z))) dir = nav.dir(pp.x, pp.z); if (dir && (dir[0] || dir[1])) { dx = dir[0]; dz = dir[1]; } else { dx = tx / (nd || 1); dz = tz / (nd || 1); }
    const twz = W.towerAt ? (W.towerAt(pp.x, pp.z) || W.towerAt(near.x, near.z)) : null; const twk = twz && Math.hypot(twz.x - pp.x, twz.z - pp.z) < twz.R0 + 14 ? twz : null;
    if (twk) { const st = towerSteer(twk, pp.x, pp.z, z.ly, near.x, near.z, near.ly); if (st) { dx = st[0]; dz = st[1]; } } else if (W.shellAt) { const st = shellSteer(W, pp, near); if (st) { dx = st[0]; dz = st[1]; } } return [dx, dz]; }
  // -------- per-frame AI --------
  let looping = false, capPending = false;
  function update(dtIn) { looping = true; try { updateInner(dtIn); } finally { looping = false; if (capPending) { capPending = false; capBodies(null); } } }
  function updateInner(dtIn) {
    const dtAll = Math.min(dtIn, .1); let dt = dtAll; t += dt; /* AQG-96: dt is per zombie (far horde zombies tick at 1/3 rate with the time they skipped) */
    if (!authority) { updateClient(dt); return; }
    const P = getPlayers(); if (!P.length) return; const p0 = P[0];
    if ((navT -= dt) <= 0) { navT = .5; nav && nav.field(p0.x, p0.z); }
    const aud = (typeof window !== 'undefined' && window.__atq && window.__atq.audio) || null;
    tickKindFx(scene, dt, { x: p0.x, y: 0, z: p0.z }, (n, from) => { onHitPlayer && onHitPlayer(n, { x: from.x, z: from.z, id: 'me' }); }, aud, !!p0.drv, (x0, z0, x1, z1) => col.segHit(x0, z0, x1, z1, 0, true), (onHitCar && p0.drv) ? { test: (x, z) => { const kc = carFor(p0); return !!kc && hullDist(kc, x, z) < .3; }, hit: (from) => { const kc = carFor(p0); if (kc) onHitCar(R(8, 10), { x: from.x, z: from.z, id: p0.id, car: kc.id, kind: 'spit' }); } } : null); /* AQG-153: acid that lands on the hull */ /* AQG-141: acid splats on walls */
    let alive = 0, dead = 0; const fin = []; /* bodies that finished sinking this frame (dropped after the loop so zs is not spliced mid-iteration) */
    for (let i = 0; i < zs.length; i++) { dt = dtAll; const z = zs[i], pp = z.root.position; if (z.hp < z.hp0) { { const vl = Math.hypot(z.vel.x, z.vel.z); if (vl > .05) wound(z, { x: z.vel.x / vl, z: z.vel.z / vl }, false); } z.hp0 = z.hp; if (z.hp > 0) z.mat.userData.u.uBlood.value = Math.min(1.3, z.mat.userData.u.uBlood.value + .15); }
      if (z.air) { stepAir(z, dt); hideHead(z); if (z.dead) dead++; else alive++; continue; }
      if (z.dead) { dead++; z.deadT += dt;
        if (!z._deadHeld) {
          z.mixer.update(dt);
          const a = z.cur; const dur = a && a.getClip ? a.getClip().duration : 2;
          const done = !a || a.paused || (a.timeScale === 0 && a.time >= dur * .96) || z.deadT > Math.max(2.4, dur + .4);
          if (done && z.holdDead) z.holdDead();
        } else if (z.restoreDeadPose) z.restoreDeadPose();
        if (z._deadHeld && !z.settled && z.root.visible && nd0(z) < 60) { z.settled = 1; settleCorpse(z); }
        if (z.deadT < 3.2) { if (z.vel.lengthSq() > .01) { const [nx, nz] = col.push(pp.x + z.vel.x * dt, pp.z + z.vel.z * dt, .3); pp.x = nx; pp.z = nz; z.vel.multiplyScalar(.9); } if (z.pool && z.poolGrow && z.pool.scale.x < 1.5) z.pool.scale.setScalar(z.pool.scale.x + dt * .5); }
        hideHead(z); /* after the death clip / held corpse pose, so the popped head stays gone */
        if (!(z._keepBody || z.victim) && z.deadT > BODY_HOLD) { if (sinkStep(z, dt)) fin.push(z); } /* v1.9.211: lie ~23 s, sink 2 s, then every mesh / material / texture / mixer is freed */
        continue; }
      alive++; let near = null, nd = 1e9, ni = 0; P.forEach((p, k) => { const d = Math.hypot(p.x - pp.x, p.z - pp.z); if (d < nd) { nd = d; near = p; ni = k; } });
      let calm = false; if (z.nite && out.inSafe && near) { /* AQG-116: night packs go for players OUTSIDE the family farm; when everyone is inside they lose interest and drift off (never camp the fence) */ let bn = null, bd = 1e9, bi = 0; P.forEach((p, k) => { if (out.inSafe(p.x, p.z)) return; const d = Math.hypot(p.x - pp.x, p.z - pp.z); if (d < bd) { bd = d; bn = p; bi = k; } }); if (bn) { near = bn; nd = bd; ni = bi; } else calm = true; }
      const wasVis = z.root.visible; z._nd = nd;
      z.root.visible = nd < fogFar - (z.root.visible ? 1 : 5) && !(tuned && z._cull); // hysteresis, and only vanish once ~90% fogged (no pop in view)
      const far = nd > fogFar * .7; // far from everyone: cheap AI (no neighbor push / LOS cars)
      const vis = z.root.visible; // still tick walk clips while on-screen, or mid-fog zombies stay in the bind T-pose
      const appeared = vis && !wasVis;
      if (((hordeOn && z.horde) || tuned) && far && !vis && !z.boss && !z.nite) { /* AQG-96: beyond the fog nobody can see them: cheap AI, one real step every 3rd frame */ z._ad = (z._ad || 0) + dtAll; z._fk = ((z._fk | 0) + 1) % 3; if (z._fk) continue; dt = z._ad; z._ad = 0; }
      if (z.hurtT > 0) { z.hurtT -= dt; if (z.oneShot || z.hurtT > 0) { const [nx, nz] = z.ly != null ? [pp.x, pp.z] : col.push(pp.x + z.vel.x * dt, pp.z + z.vel.z * dt, .3); pp.x = nx; pp.z = nz; z.vel.multiplyScalar(Math.pow(.85, dt * 60)); if (vis) { if (z.fz > 0) z.fz -= dt; else { z.mixer.update(dt); zBones(z); } } continue; } }
      // state: notice / lose
      if (!near) continue; const det = calm ? 0 : z.nite ? (z.mega ? 400 : z.brute ? 62 : 80) : (tuned ? (near.crouch ? TU.detCrouch : TU.det) : (near.crouch ? 7 : 14)) * (z.meshyQuiet || 1); if (calm && z.st === 'chase') { z.st = 'wander'; z.node = -1; pickNode(z); z.lose = 0; }
      // AQG-84 wildlife (Z.prey from wildlife.js): a nearby player always wins over a deer; getting hurt also breaks off the hunt
      const PY = out.prey;
      /* AQG-141: sight needs a real clear line (exact wall test; the old "< 5 m always notices" let zombies sense you through a house wall) and hearing
         replaces it: footsteps carry 5 m walking / 13 m sprinting (muffled by walls), a crouched player is silent. Night packs still hunt by scent unless you crouch. */
      let _sees = null; const sees = () => (_sees == null ? (_sees = nd < det && col.los(pp.x, pp.z, near.x, near.z)) : _sees);
      if (PY && (z.st === 'prey' || z.st === 'feed')) { if (sees() || (z._preyHp != null && z.hp < z._preyHp)) { PY.release(z); z._preyHp = null; z.st = 'chase'; z.lose = 0; onEvent && onEvent('notice', z); } }
      else if (PY && !z.mission && !z.boss && !z.home && !z.bid && (z.st === 'wander' || z.st === 'look') && ((z.preyT = (z.preyT || 0) - dt) <= 0)) { z.preyT = .5 + rnd() * .4; if (!(nd < det)) { const o = PY.find(pp.x, pp.z, 18, z); if (o) { z.st = 'prey'; z.prey = o; z._preyHp = z.hp; } } }
      if (z.st === 'look' && !calm && !sees() && hears(pp, near, nd)) { z.look = [near.x, near.z]; z.lookT = Math.max(z.lookT || 0, 6); }
      if (z.st === 'look') { if (near && sees()) { S.seen = (S.seen || 0) + 1; z.st = 'chase'; z.lose = 0; onEvent && onEvent('notice', z); if (tuned) alertPack(z, 'notice'); } else if ((z.lookT -= dt) <= 0 || Math.hypot(z.look[0] - pp.x, z.look[1] - pp.z) < 1.5) { z.st = 'wander'; z.node = -1; } }
      if (z.st === 'wander') { if (near && (sees() || (z.nite && !near.crouch && nd < det))) { S.seen = (S.seen || 0) + 1; z.st = 'chase'; z.lose = 0; onEvent && onEvent('notice', z); if (tuned) alertPack(z, 'notice'); }
        else if (near && !calm && !z.home && hears(pp, near, nd)) { S.heard = (S.heard || 0) + 1; z.st = 'look'; z.look = [near.x, near.z]; z.lookT = 6; } }
      else if (z.st === 'chase') { if (nd > det * (z.mission ? 6 : tuned ? TU.loseK : 2.2) && !z.horde && !z.nite) { z.lose += dt; if (z.lose > 3) { z.st = 'wander'; z.node = -1; pickNode(z); } } else z.lose = 0; }
      let dx, dz, sp = z.speed * (z.boss ? 1 : 1 + (nightMul - 1) * .45) * ((tuned && z.st === 'chase' && !z.boss) ? (z.nrunner ? 1 : z.runner ? TU.runChase : TU.chase) : 1), move = true; /* AQG-89: night speed applies live (also to zombies that spawned by day) */
      if (z.st === 'chase' && (z.tank || z.spitter)) {
        const toP = new THREE.Vector3(near.x - pp.x, 0, near.z - pp.z);
        const handled = tickSpecialZed(z, dt, { d: nd, toP, zp: pp, pp: { x: near.x, y: 0, z: near.z }, driving: !!near.drv, carD: (near.drv && carFor(near)) ? hullDist(carFor(near), pp.x, pp.z) : null, hurtCar: onHitCar ? (n) => { const kc = carFor(near); if (kc && canReach(pp, near)) onHitCar(n, { x: pp.x, z: pp.z, id: near.id, car: kc.id, kind: z.kind }); } : null, scene, audio: aud,
          moveCollide: (dx, dz, r) => { const q = col.push(pp.x + dx, pp.z + dz, r || .4); const hit = Math.abs(q[0] - (pp.x + dx)) + Math.abs(q[1] - (pp.z + dz)) > 1e-4; pp.x = q[0]; pp.z = q[1]; return hit; },
          hurtPlayer: (n) => { if (!canReach(pp, near)) { S.meleeBlocked = (S.meleeBlocked || 0) + 1; return; } onHitPlayer && onHitPlayer(n, { x: pp.x, z: pp.z, id: near.id }); },
          los: (ax, az, bx, bz) => col.los(ax, az, bx, bz), /* AQG-141: no spitting / charging / swinging through walls */
          seek: (sdt, spd) => { const [dx, dz] = chaseDir(z, pp, near, ni, nd, nd); const q = col.push(pp.x + dx * spd * sdt, pp.z + dz * spd * sdt, .4); pp.x = q[0]; pp.z = q[1]; return true; },
          knock: () => {}, toast: null, shake: null });
        if (handled) { if (vis) { z.mixer.update(dt); zBones(z); } continue; }
      }
      if (z.st === 'prey' || z.st === 'feed') { const r = PY ? PY.step(z, dt) : null; if (!r) { z.st = 'wander'; z.node = -1; z._preyHp = null; move = false; } else if (r.feed) { move = false; } else { dx = r.dx; dz = r.dz; sp *= r.sp || 1; } }
      else if (z.st === 'chase') {
        const tx = near.x - pp.x, tz = near.z - pp.z; let d = nd;
        const twz = W.towerAt ? (W.towerAt(pp.x, pp.z) || W.towerAt(near.x, near.z)) : null; const twk = twz && Math.hypot(twz.x - pp.x, twz.z - pp.z) < twz.R0 + 14 ? twz : null; /* AQG-93: lighthouse stairs */
        if (twk && Math.abs((z.ly != null ? z.ly : twk.y0) - (near.ly != null ? near.ly : twk.y0)) > 1.1) d = 99;
        const zc = carFor(near), reachB = z.mega ? MEGA.reach : z.brute ? 1.9 : 1.05; /* AQG-153: against a car the reach is measured from the hull (doors / hood), not the driver's seat */
        if ((zc ? hullDist(zc, pp.x, pp.z) < reachB + .3 : d < reachB) && !(out.siege && out.siege(z, near, pp.x, pp.z)) && canReach(pp, near)) { move = false; if ((z.cd -= dt) <= 0 && (!near.drv || zc)) { z.cd = z.brute ? R(1.9, 2.5) : tuned ? R(TU.cdLo, TU.cdHi) : R(1.2, 1.8); z.play('Punch_Jab', { once: true, force: true, speed: z.brute ? .6 : tuned ? 1.0 : .9, cb: () => { z.curName = ''; } }); z.hitAt = z.brute ? .6 : tuned ? TU.wind : .35; } z.root.rotation.y += angDiff(z.root.rotation.y, Math.atan2(tx, tz)) * Math.min(1, dt * 8); if (!z.oneShot) z.play('Idle_Loop'); }
        else { const sg = out.siege ? out.siege(z, near, pp.x, pp.z) : null; /* AQG-89: the target is hiding in a safehouse: go for a doorway, or the boards */
          if (sg) { const ex = sg[0] - pp.x, ez = sg[1] - pp.z, dd = Math.hypot(ex, ez) || 1e-3; if (sg[2] && dd < .8) { move = false; z.root.rotation.y += angDiff(z.root.rotation.y, Math.atan2(tx, tz)) * Math.min(1, dt * 6); if ((z.cd -= dt) <= 0) { z.cd = R(1.1, 1.7); z.play('Punch_Jab', { once: true, force: true, speed: .9, cb: () => { z.curName = ''; } }); } if (!z.oneShot) z.play('Idle_Loop'); } else { dx = ex / dd; dz = ez / dd; } }
          else { [dx, dz] = chaseDir(z, pp, near, ni, nd, d); } } /* AQG-141: blocked by a wall -> nav path / doorway steering */
      } else if (z.st === 'look') { const ex = z.look[0] - pp.x, ez = z.look[1] - pp.z, d = Math.hypot(ex, ez) || 1; dx = ex / d; dz = ez / d; sp *= .8;
      } else if (z.home) { // stay inside an infested building until they notice a player
        const r = z.home;
        if (!z.hx || z.homeT <= 0 || Math.hypot(z.hx - pp.x, z.hz - pp.z) < .7) {
          z.hx = r.x0 + .7 + Math.random() * Math.max(.2, r.x1 - r.x0 - 1.4);
          z.hz = r.z0 + .7 + Math.random() * Math.max(.2, r.z1 - r.z0 - 1.4);
          z.homeT = 1.6 + Math.random() * 2.4;
        }
        z.homeT -= dt; const ex = z.hx - pp.x, ez = z.hz - pp.z, d = Math.hypot(ex, ez) || 1; dx = ex / d; dz = ez / d; sp *= z.tank ? .7 : .55; if (z.runner) sp *= .45;
      } else { // wander along the road graph
        let pkK = 1; if (tuned && z.pkO) { const L = pkLead(z.pkO); if (L && L !== z) { z.node = L.node; z.prev = L.prev; const ld = Math.hypot(L.root.position.x - pp.x, L.root.position.z - pp.z); pkK = ld > 3.2 ? Math.min(2.4, 1 + (ld - 3.2) * .3) : ld < 1.6 ? .8 : 1; } } /* AQG-124: followers walk the leader's route and keep the pack tight */
        if (z.node < 0) pickNode(z); const n = graph[z.node]; const wx = n.x + z.off[0], wz = n.z + z.off[1]; const ex = wx - pp.x, ez = wz - pp.z, d = Math.hypot(ex, ez); if (d < 2 && !(tuned && z.pkO && pkLead(z.pkO) !== z)) { pickNode(z); } dx = ex / (d || 1); dz = ez / (d || 1); sp *= z.tank ? .85 : (tuned ? .9 : .7); if (z.runner) sp *= tuned ? .5 : .4; sp *= pkK; /* AQG-124: livelier patrols (+28% walk pace) */
      }
      if (z.mega && z.st === 'chase' && megaSlam(z, dt, P, near, nd, pp)) move = false; /* AQG-142 World Boss ground slam */
      if (z.hitAt > 0) { z.hitAt -= dt; if (z.hitAt <= 0 && near.drv && onHitCar) { const kc = carFor(near); if (kc && hullDist(kc, pp.x, pp.z) < (z.mega ? MEGA.reach + .8 : z.brute ? 2.5 : 1.5) && canReach(pp, near)) { onHitCar(carDmgOf(z), { x: pp.x, z: pp.z, id: near.id, car: kc.id, kind: z.kind }); if (z.brute) { try { if (aud && aud.at) aud.at(pp).tankStomp && aud.at(pp).tankStomp(.8); } catch (e) { /* sfx */ } } } } else if (z.hitAt <= 0 && nd < (z.mega ? MEGA.reach + .8 : z.brute ? 2.5 : 1.5) && !near.drv && !canReach(pp, near)) { S.meleeBlocked = (S.meleeBlocked || 0) + 1; } else if (z.hitAt <= 0 && nd < (z.mega ? MEGA.reach + .8 : z.brute ? 2.5 : 1.5) && !near.drv && !(z.ly != null && near.ly != null && Math.abs(z.ly - near.ly) > 1.2) && !((z.ly != null) !== (near.ly != null) && Math.abs((z.ly != null ? z.ly : 0) - (near.ly != null ? near.ly : 0)) > 1.6)) { onHitPlayer && onHitPlayer(z.mega ? MEGA.hit : tuned ? (z.brute ? TU.bdmg : z.nrunner ? TU.ndmg : TU.dmg) : (z.brute ? BRUTE.hit : z.nrunner ? NRUNNER.hit : 11) * (z.meshyDmg || 1), { x: pp.x, z: pp.z, idx: ni, id: near.id }); if (z.brute) { try { if (aud && aud.at) aud.at(pp).tankStomp && aud.at(pp).tankStomp(.8); } catch (e) { /* sfx */ } } } }
      if (move && !z.oneShot) {
        // separate from neighbours
        let sx = dx * sp * dt, sz = dz * sp * dt; if (!far) for (let j = 0; j < zs.length; j++) { if (j === i) continue; const o = zs[j]; if (o.dead) continue; const q = o.root.position; const ex = pp.x - q.x, ez = pp.z - q.z, e2 = ex * ex + ez * ez; if (e2 < .5 && e2 > 1e-4) { sx += ex / e2 * dt * .25; sz += ez / e2 * dt * .25; } }
        let nx = pp.x + sx, nz = pp.z + sz; { const tw = W.towerAt && W.towerAt(pp.x, pp.z); if (!(tw && insideTower(tw, pp.x, pp.z))) { const r = col.push(nx, nz, .3); nx = r[0]; nz = r[1]; } const tw2 = tw || (W.towerAt && W.towerAt(nx, nz)); const tm = tw2 ? towerMove(tw2, pp.x, pp.z, nx, nz, z.ly, dt) : null; if (tm) { nx = tm.x; nz = tm.z; z.ly = tm.ly; } else z.ly = null; lyApply(z); } /* walls always (a far zombie still shows inside the fog and used to walk straight through houses); cars only near */ if (!far) { if (W.cars) for (const k of W.cars) { if (Math.abs(k.x - nx) > 4 || Math.abs(k.z - nz) > 4) continue; for (const [cx, cz] of k.circles()) { const ddx = nx - cx, ddz = nz - cz, rr = k.rad + .35, d2 = ddx * ddx + ddz * ddz; if (d2 < rr * rr) { const d = Math.sqrt(d2) || .01; nx = cx + ddx / d * rr; nz = cz + ddz / d * rr; } } } } if (out.keepOut) { const k = out.keepOut(z, pp.x, pp.z, nx, nz); if (k) { nx = k[0]; nz = k[1]; } } /* AQG-98 farm fence */ pp.x = nx; pp.z = nz;
        const want = Math.atan2(dx, dz); z.root.rotation.y += angDiff(z.root.rotation.y, want) * Math.min(1, dt * 6);
        if (z.brute && nd < 42 && ((z._stT = (z._stT || 0) - dt) <= 0)) { z._stT = .66; try { if (aud && aud.at) { const k = aud.at(pp); k.tankStomp && k.tankStomp(Math.max(.18, .75 * (1 - nd / 46))); } } catch (e) { /* AQG-116 heavy footsteps */ } }
        { const hunt = z.st === 'chase' || z.st === 'prey'; z.play(hunt ? (z.runner ? 'Jog_Fwd_Loop' : 'Walk_Loop') : 'Walk_Loop', { speed: hunt ? (z.runner ? 1.2 : (z.tank ? .48 : .62)) : (z.runner ? .5 : (z.tank ? .4 : .45)), fade: appeared ? 0 : 0.18 }); }
      }
      if (vis) { if (appeared) { try { z.mixer.update(0); } catch (e) { /* seed */ } } if (hordeOn && nd > 45 && (z._mk = !z._mk)) { z._md = (z._md || 0) + dt; /* AQG-96: animate beyond 45 m at half rate */ } else { z.mixer.update(dt + (z._md || 0)); z._md = 0; zBones(z); } if (z.st === 'feed' && PY) PY.feedPose(z, dt); }
    }
    for (const z of fin) dropZ(z);
    dt = dtAll; S.alive = alive; S.dead = dead; drawBudget();
    // keep the count up: spawn at a road end when nobody can see it
    if (tuned) { if (!hordeOn && alive < capNow() && (spawnT -= dt) <= 0) { const df = capNow() - alive; spawnT = df > 12 ? .9 : 1.4; packSpawn(df); } /* AQG-124: brisk respawns, a new pack every 0.9-1.4 s while the town is under its cap */ } else if (!hordeOn && alive < Math.round(target * nightMul) && (spawnT -= dt) <= 0) { spawnT = 3; ringSpawn(); } relocate(dt);
    // bodies stay a little while, then the farthest are disposed so long sessions cannot fill iPhone memory
    if ((deadT -= dt) <= 0) { deadT = 1; const ds = zs.filter(z => z.dead);
      ds.forEach(z => { z._d = Math.hypot(z.root.position.x - p0.x, z.root.position.z - p0.z); });
      ds.sort((a, b) => (a._keepBody || a.victim ? -1 : 0) - (b._keepBody || b.victim ? -1 : 0) || a._d - b._d);
      const kept = ds.filter(z => z._keepBody || z.victim);
      const drop = ds.filter(z => !(z._keepBody || z.victim));
      /* v1.9.211: synced rooms no longer drop bodies at 1.35 s: every phone (host and guests) owns the same 23 s + 2 s sink timer for its own copy of the body */
      capBodies(null); /* AQG-149 */
      const show = kept.concat(zs.filter(z => z.dead && !(z._keepBody || z.victim)));
      show.forEach((z, k) => { if (!z.root) return; z.root.visible = k < deadVisible; if (z.pool) z.pool.visible = k < deadVisible; });
      S.rendered = Math.min(show.length, deadVisible); S.dead = (zs.filter(z => z.dead).length); }
  }
  const hideHead = (z) => { if (!z.noHead) return; const hd = z.bone && z.bone('DEF-head'); if (hd && hd.scale.x !== .001) hd.scale.setScalar(.001); };
  function zBones(z) { if (!z.dead) poseKindBones(z, t); if (z.meshy === 'crawler') { try { poseMeshy(z); } catch (e) { /* crouch */ } } hideHead(z); }
  // head hitbox, identical to story's shot test (game.js: z.worldOf('DEF-head') + .08*scale, radius .17 m; skip when z.noHead)
  const _hp = new THREE.Vector3(); out.HEAD_R = .17; out.headPos = (z, v = _hp) => { z.worldOf('DEF-head', v); v.y += .08 * z.scale; return v; };
  // story wound marks (gore.js addWound, same part picking as Game.woundFrom): a mark where a zombie was hit, on the rigged (skinned) zombie models
  function wound(z, dir, head) { if (!z.skin || !dir) return; const a = z.root.rotation.y; let wx = -dir.x, wz = -dir.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; const c = Math.cos(-a), sn = Math.sin(-a), lx = wx * c + wz * sn, lz = -wx * sn + wz * c; const side = lx > 0 ? 'L' : 'R', r = Math.random();
    const part = head ? 'head' : r < .3 ? 'chest' : r < .45 ? 'belly' : r < .7 ? (Math.random() < .5 ? 'uarm' : 'farm') + side : r < .85 ? 'thigh' + side : r < .95 ? 'shin' + side : 'neck'; addWound(z, { kind: 'bullet', part, nx: lx * .9, nz: lz * .9 || .1, size: .045 * R(.9, 1.2), run: R(.12, .3) }); }
  out.wound = wound;
  // co-op missions: spawn a zombie at a spot (already chasing) and change how many roam the town
  out.spawnAt = (x, z, o = {}) => { if (!authority && !(o && o.force)) return null; if (col.hit(x, z, .4) && !o.home) return null; const c = make(x, z, o); c.node = -1; pickNode(c); if (o.home) c.home = o.home; if (o.bid) c.bid = o.bid; if (o.packI != null) c.packI = o.packI; if (o.chase !== false) { c.st = 'chase'; c.lose = 0; } else { c.st = 'wander'; c.lose = 0; } c.mission = o.mission || null; return c; };
  out.setNight = k => { nightMul = k; };
  // ---------- AQG-96 horde night ----------
  out.setHorde = (on) => { on = !!on; if (hordeOn === on) return; hordeOn = on; out.hordeOn = on; if (!on) { for (const q of zs) if (q.horde) { q.horde = false; } } out.snapCap = tuned ? (on ? 64 : 56) : (on ? 40 : 36); };
  out.hordeOn = false;
  out.hordeAlive = () => { let n = 0; for (const q of zs) if (q.horde && !q.dead) n++; return n; };
  function hordeNode(tp) { const c = []; for (const n of graph) { const d = Math.hypot(n.x - tp.x, n.z - tp.z); if (d > 58 && d < 112) c.push(n); }
    for (let k = 0; k < 10 && c.length; k++) { const e = c[Math.floor(rnd() * c.length)]; const x = e.x + R(-2.5, 2.5), z = e.z + R(-2.5, 2.5); const m = minPD(x, z); if (m < 50) continue; if (inView(x, z) && m < 98) continue; if (col.hit(x, z, .4)) continue; return [x, z]; } return null; }
  /** one horde zombie out of sight 58-112 m from a random player, already hunting. Recycles a lost straggler (>125 m from everyone) before making a new one. */
  out.hordeSpawn = (kind) => { if (!authority) return null; const P = getPlayers(); if (!P.length) return null; const tp = P[Math.floor(rnd() * P.length)]; const p = hordeNode(tp) || ringNode(); if (!p) return null;
    for (const q of zs) { /* AQG-96 pool: an ambient wanderer that is out of sight (25 m+) joins the horde instead of a new body being built, so the normal night population does not eat the phone's cap */
      if (!q.sid || q.horde || q.dead || q.air || q.oneShot || q.boss || q.nite || q.mission || q.home || q.bid || q._keepBody || q.victim || q.st !== 'wander') continue; const qp = q.root.position;
      if (minPD(qp.x, qp.z) > 25 && !inView(qp.x, qp.z)) { q.horde = true; q.st = 'chase'; q.lose = 0; S.joined = (S.joined || 0) + 1; return q; } }
    for (const q of zs) { if (q.horde && !q.dead && !q.air && !q.oneShot && minPD(q.root.position.x, q.root.position.z) > 125) { q.root.position.set(p[0], 0, p[1]); q.hp = q.maxHp; q.hp0 = q.hp; q.st = 'chase'; q.lose = 0; q.node = -1; q.ly = null; pickNode(q); q.recycled = (q.recycled || 0) + 1; S.recycled = (S.recycled || 0) + 1; return q; } }
    const c = make(p[0], p[1], { kind }); c.node = -1; pickNode(c); c.horde = true; c.st = 'chase'; c.lose = 0; return c; };
  /** AQG-116 night pack zombie (host only): out of sight 58-112 m from a player who is NOT inside the family farm, already hunting, never inside the farm. o.at = [x, z] places it (tests). */
  out.nightSpawn = (kind, o = {}) => { if (!authority) return null; const safe = (x, z) => !!(out.inSafe && out.inSafe(x, z)); const P = getPlayers().filter(p => !safe(p.x, p.z)); if (!P.length && !o.at) return null;
    let p = o.at || null; for (let k = 0; k < 8 && !p; k++) { const tp = P[Math.floor(rnd() * P.length)]; const c = hordeNode(tp) || ringNode(); if (c && !safe(c[0], c[1])) p = c; } if (!p) return null;
    const c = make(p[0], p[1], Object.assign({ kind, nite: true }, o.opts || {})); c.node = -1; pickNode(c); c.nite = true; c.st = 'chase'; c.lose = 0; return c; };
  out.setTarget = n => { target = n; out.target = n; };
  out.update = update; return out;
}
