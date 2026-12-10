// AQG-98 (v1.9.186): FARM DELIVERY — Dad hands you a job: load the farm's crates onto the family pickup and drive them to the town store, River Gas,
// the Logging Camp or the hospital. The drop-off is marked on the map and the GPS routes you there on roads. Zombie packs ambush the road, bandit
// roadblocks shoot at the truck, and the cargo has its own health: crashes, claws and bullets chip it, lost crates cost cash. Pay is cash on delivery.
// Co-op: the starter's client is the referee (cargo, truck hp, waves, arrival); lobby mates get an invite, ride along, load, shoot and are paid too.
// Never starts during a horde night, and a delivery running at dusk holds the next horde off (like the story missions).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAR_SPAWNS } from './map.js';
import { CAP } from './cars.js';
import { allRoads, buildRoadGraph, routeOnRoads, cumOf } from './roads.js';
import { loadZombieModels } from './zombies.js';
import { Char, weaponMesh } from '../../game/chars.js';
import { raiderLook } from '../../game/looks.js';
import { loadMoreRigs } from '../../game/avatar.js';
import { mountHeld } from '../../game/hands.js';
import { BASE } from './kit.js';
import { fmtDist } from '../../game/units.js';

export const TRUCK_HOME = { x: 590, z: -454, ry: 0 };
export const PILE = { x: 585.6, z: -459.2 };
// the family pickup is a real drivable car (same model + physics as every other pickup), parked in the yard
if (!CAR_SPAWNS.some(c => c.id === 'farmtruck')) CAR_SPAWNS.push({ id: 'farmtruck', m: 'truck', x: TRUCK_HOME.x, z: TRUCK_HOME.z, ry: TRUCK_HOME.ry, fuel: 1, lock: 0, tint: '#2f6fb0' });

const DESTS = [
  { id: 'rivergas', name: 'River Gas', x: 650, z: 14, pid: 'rivergas', sub: 'closest' },
  { id: 'logging', name: 'Logging Camp', x: 0, z: -500, pid: 'logging', sub: 'north road' },
  { id: 'store', name: 'Town General Store', x: 0, z: -26, sub: 'Quiet Falls' },
  { id: 'hospital', name: 'Quiet Falls Hospital', x: -136, z: -64, sub: 'ER bay · longest' },
];
const NCR = 6, DROP_R = 15, TIMEOUT = 16 * 60, BLK_R = 150;
const CRATE_KINDS = [['apples', '#c0392b'], ['corn', '#e6c23a'], ['pumpkins', '#e07a1f'], ['syrup', '#b8741a'], ['apples', '#c0392b'], ['corn', '#e6c23a']];
const CSS = `#fdHud{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 86px);transform:translateX(-50%);z-index:30;display:none;align-items:center;gap:8px;max-width:min(94vw,520px);background:linear-gradient(#2b2219f2,#1a140ef2);border:1px solid #f0c27acc;border-radius:14px;padding:5px 8px 5px 12px;box-shadow:0 5px 18px #0009;color:#fff;font-family:system-ui,sans-serif;pointer-events:none;box-sizing:border-box}
#fdHud.on{display:flex}#fdHud .tx{font:700 12px/1.25 system-ui}#fdHud .tx b{color:#ffcf7a}#fdHud .bars{display:flex;gap:6px;margin-top:3px}#fdHud .bar{position:relative;width:74px;height:9px;border-radius:5px;background:#0007;border:1px solid #fff3;overflow:hidden}
#fdHud .bar i{position:absolute;left:0;top:0;bottom:0;border-radius:5px}#fdHud .bar.c i{background:linear-gradient(#ffd95a,#e0a020)}#fdHud .bar.t i{background:linear-gradient(#7fe08a,#35a04a)}#fdHud .bar span{position:absolute;inset:0;font:800 7px/9px system-ui;text-align:center;color:#fff;text-shadow:0 0 2px #000}
#fdHud button{pointer-events:auto;flex:none;width:30px;height:30px;border-radius:50%;border:1px solid #fff4;background:#ffffff1c;color:#fff;font:700 13px system-ui;padding:0}
#fdInv{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 54px);transform:translateX(-50%);z-index:41;display:none;align-items:center;gap:10px;max-width:min(92vw,520px);background:linear-gradient(#2b2219f5,#1a140ef5);border:1px solid #f0c27acc;border-radius:16px;padding:7px 10px 7px 14px;color:#fff;font-family:system-ui,sans-serif;pointer-events:auto;box-shadow:0 6px 22px #000a}
#fdInv.on{display:flex}#fdInv .tx{font:600 13px/1.25 system-ui}#fdInv .tx b{color:#ffcf7a}#fdInv button{font:700 13px system-ui;color:#fff;background:#d9822b;border:1px solid #ffd9a0;border-radius:12px;min-height:40px;padding:6px 14px;flex:none}
#fdRes{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:42;display:none;width:min(420px,86vw);text-align:center;background:linear-gradient(#2b2219f7,#1a140ef7);border:1px solid #f0c27acc;border-radius:18px;padding:14px 18px;color:#fff;font-family:system-ui,sans-serif;box-shadow:0 8px 30px #000a;pointer-events:auto}
#fdRes.on{display:block}#fdRes h3{margin:2px 0 6px;font:800 20px system-ui}#fdRes p{margin:4px 0;font:600 13px/1.35 system-ui;opacity:.95}#fdRes .big{font:900 28px system-ui;color:#7fe08a}#fdRes button{margin-top:8px;font:700 14px system-ui;color:#fff;background:#d9822b;border:1px solid #ffd9a0;border-radius:12px;min-height:42px;padding:8px 22px}
@media (max-height:420px){#fdHud{top:calc(max(4px,env(safe-area-inset-top)) + 78px)}#fdRes{padding:10px 14px}#fdRes .big{font-size:22px}}`;
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => Math.random().toString(36).slice(2, 8);
const r2 = v => Math.round(v * 100) / 100;

export function createDelivery(o) {
  const { scene, W, col, net, toast, heightAt, me, bag } = o; const myId = () => net.id || 'me';
  const send = e => { try { net.evt(e); } catch (err) { /* offline */ } };
  const now = () => performance.now();
  if (!document.getElementById('fdHud-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'fdHud-css', textContent: CSS }));
  const host = document.getElementById('stage') || document.getElementById('mpt') || document.body;
  const hud = document.createElement('div'); hud.id = 'fdHud'; host.append(hud);
  const inv = document.createElement('div'); inv.id = 'fdInv'; host.append(inv);
  const res = document.createElement('div'); res.id = 'fdRes'; host.append(res);
  const root = new THREE.Group(); root.name = 'farm-delivery'; scene.add(root);
  const tru = () => (o.cars || []).find(c => c.id === 'farmtruck') || null;
  const hordeOn = () => { try { return !!(o.HD && o.HD.active && o.HD.active()) || !!(o.DN && o.DN.hordeLock && o.DN.hordeLock()); } catch (e) { return false; } };
  const placeOf = id => { try { return (o.MAP && o.MAP.places && o.MAP.places() || []).find(p => p.id === id); } catch (e) { return null; } };
  // ---------- state ----------
  const idle = () => ({ ph: 'idle', run: null, host: null, mem: [], dest: null, ld: 0, cg: 100, th: 100, wv: 0, route: null, blocks: [], dead: {}, t0: 0, last: 0 });
  let S = idle(); let invInfo = null, invT = 0, wvDone = 0, prevHp = null, mulT = 0, lastSend = 0, lastCg = 100, msgT = 0, resT = 0, endT = 0, mini = { icon: null };
  const mine = () => S.ph !== 'idle' && S.mem.includes(myId());
  const isHost = () => S.host === myId();
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // ---------- route (own road graph, same roads as the GPS) ----------
  let graph = null, gKey = -1;
  const ensureGraph = () => { const n = W.wildRoads ? W.wildRoads.length : 0; if (!graph || n !== gKey) { graph = buildRoadGraph(allRoads(W)); gKey = n; } return graph; };
  const destInfo = id => { const d = DESTS.find(q => q.id === id); if (!d) return null; const p = d.pid ? placeOf(d.pid) : null; return { id: d.id, name: d.name, x: p ? p.x : d.x, z: p ? p.z : d.z, sub: d.sub }; };
  const routeFor = (d) => { const R = routeOnRoads(ensureGraph(), { x: 590, z: -439 }, { x: d.x, z: d.z }); return R; };
  function dests() { return DESTS.map(q => { const d = destInfo(q.id); const R = routeFor(d); const len = Math.round(R.len); return { id: q.id, name: q.name, sub: q.sub, len, dist: fmtDist(len), pay: Math.round((90 + len * .38) / 10) * 10, onRoad: R.onRoad }; }); }
  const pointAt = (rt, d) => { const Q = rt.pts, C = rt.cum; d = Math.max(0, Math.min(C[C.length - 1], d)); let i = 1; while (i < Q.length - 1 && C[i] < d) i++; const a = Q[i - 1], b = Q[i], L = C[i] - C[i - 1] || 1, t = Math.max(0, Math.min(1, (d - C[i - 1]) / L)); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; };
  const alongOf = (rt, x, z) => { const Q = rt.pts, C = rt.cum; let best = 1e9, al = 0, off = 0; for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], b = Q[i], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)); const px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz); if (d < best) { best = d; al = C[i - 1] + Math.sqrt(L2) * t; off = d; } } return { al, off }; };
  function planBlocks(rt) { const len = rt.cum[rt.cum.length - 1], fr = len > 850 ? [.28, .52, .78] : [.36, .68]; const out = []; for (const f of fr) { const d = Math.max(70, Math.min(len - 70, len * f)); const p = pointAt(rt, d); out.push([r2(p.x), r2(p.z), r2(p.yaw), r2(d)]); } return out; }

  // ---------- crates (pile by the barn + on the truck bed) ----------
  const crates = [];
  const paintG = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
  const crateMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
  function crateGeo(topC) { const P = [paintG(new THREE.BoxGeometry(.66, .5, .66).translate(0, .25, 0), '#a8794a')]; for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(paintG(new THREE.BoxGeometry(.08, .54, .08).translate(sx * .3, .27, sz * .3), '#7a5634')); P.push(paintG(new THREE.BoxGeometry(.58, .04, .58).translate(0, .52, 0), topC)); for (const h of [.14, .36]) P.push(paintG(new THREE.BoxGeometry(.68, .05, .68).translate(0, h, 0), '#8a6440')); const g = mergeGeometries(P); g.computeBoundingSphere(); return g; }
  const geoCache = {};
  function ensureCrates() {
    if (crates.length) return; 
    CRATE_KINDS.forEach(([k, c], i) => { const g = geoCache[c] || (geoCache[c] = crateGeo(c)); const m = new THREE.Mesh(g, crateMat); m.castShadow = true; m.userData.kind = k; root.add(m); crates.push({ m, i, st: 'pile', t: 0, fly: 0 }); });
  }
  const pileSlot = i => { const col2 = i % 2, row = (i / 2 | 0) % 2, lv = i >= 4 ? 1 : 0; const x = PILE.x + (col2 - .5) * .75, z = PILE.z + (row - .5) * .75; return [x, heightAt(W, x, z) + .1 + lv * .5, z]; };
  const BED = { z0: -1.55, dz: .72, y: .8, x: .4 }; // local to the pickup (tuned against the model)
  const bedSlot = i => { const lv = i >= 4 ? 1 : 0, k = lv ? i - 4 : i; const row = lv ? k : (k / 2 | 0), cx = lv ? 0 : (k % 2 ? 1 : -1) * BED.x; return [cx, BED.y + lv * .5, BED.z0 - row * BED.dz + (lv ? -.0 : 0)]; };
  function layCrates(dt) {
    const car = tru(); const sc = Math.sin(car ? car.ry : 0), cc = Math.cos(car ? car.ry : 0); const keep = Math.ceil(S.cg / 100 * NCR - 1e-6);
    for (const c of crates) {
      if (S.ph === 'idle') { c.m.visible = false; continue; }
      const lostNow = c.st === 'truck' && c.i >= keep; if (lostNow && S.ph !== 'done') { c.st = 'lost'; c.t = 0; } // a ruined crate tumbles off
      if (c.st === 'pile') { const p = pileSlot(c.i); c.m.position.set(p[0], p[1], p[2]); c.m.rotation.set(0, c.i * .5, 0); c.m.visible = true; }
      else if (c.st === 'fly' && car) { c.fly += dt * 2.2; const b = bedSlot(c.i), wx = car.x + cc * b[0] + sc * b[2], wz = car.z - sc * b[0] + cc * b[2], wy = (car.y || 0) + b[1]; const a = pileSlot(c.i), u = Math.min(1, c.fly); c.m.position.set(a[0] + (wx - a[0]) * u, a[1] + (wy - a[1]) * u + Math.sin(u * Math.PI) * 1.1, a[2] + (wz - a[2]) * u); c.m.rotation.y = c.i * .5 * (1 - u) + car.ry * u; if (u >= 1) c.st = 'truck'; c.m.visible = true; }
      else if (c.st === 'truck' && car) { const b = bedSlot(c.i); c.m.position.set(car.x + cc * b[0] + sc * b[2], (car.y || 0) + b[1] + Math.sin(now() / 160 + c.i) * Math.min(.03, Math.abs(car.v || 0) * .002), car.z - sc * b[0] + cc * b[2]); c.m.rotation.set(0, car.ry, 0); c.m.visible = !!(car.g && car.g.visible); }
      else if (c.st === 'lost') { c.t += dt; const p = c.m.position; p.y = Math.max(heightAt(W, p.x, p.z) + .05, p.y - dt * 4); p.x += Math.sin(c.i * 2.1) * dt * 2; p.z += Math.cos(c.i * 2.1) * dt * 2; c.m.rotation.z += dt * 3; c.m.rotation.x += dt * 2; if (c.t > 6) c.m.visible = false; }
      else if (c.st === 'sold') c.m.visible = false;
    }
  }

  // ---------- GPS / map marker ----------
  const MARK = { id: 'fd-drop', name: 'Delivery drop-off', x: 0, z: 0, group: 'mainland', delivery: true };
  const BMARK = [];
  function setMarks(on) {
    try { const P = o.places; if (!P) return; for (let i = P.length - 1; i >= 0; i--) if (P[i].id === 'fd-drop' || /^fd-blk/.test(P[i].id)) P.splice(i, 1); if (!on || !S.dest) return; Object.assign(MARK, { x: S.dest.x, z: S.dest.z, name: 'Delivery drop-off · ' + S.dest.name }); P.push(MARK); S.blocks.forEach((b, i) => P.push({ id: 'fd-blk' + i, name: 'Bandit roadblock', x: b[0], z: b[1], group: 'mainland', block: true })); } catch (e) { /* marks */ }
  }
  const gps = (x, z, name) => { try { o.MAP && o.MAP.setWaypoint && o.MAP.setWaypoint({ x, z, name }); } catch (e) { /* gps */ } };

  // ---------- bandits + roadblocks ----------
  const BL = []; // built roadblocks { i, g, bandits[], built, cols[] }
  let banLib = null, banP = null; const banAlive = []; // bandits that can be shot
  async function lib() { if (banLib) return banLib; if (!banP) banP = loadZombieModels().then(async r => { try { await loadMoreRigs(r.lib.rigs, BASE, ['raider']); } catch (e) { /* raider optional */ } return (banLib = r.lib); }); return banP; }
  const tracers = [];
  function tracer(ax, ay, az, bx, by, bz) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ff9a50', transparent: true, opacity: .95 })); root.add(l); const f = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ffb060', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.position.set(ax, ay, az); f.scale.setScalar(.5); root.add(f); tracers.push({ l, f, t: .1 }); }
  function buildBlock(i) {
    const b = S.blocks[i]; if (!b) return; const [bx, bz, yaw] = b; const g = new THREE.Group(); g.position.set(bx, heightAt(W, bx, bz), bz); g.rotation.y = yaw; root.add(g);
    const P = []; const box = (x0, x1, y0, y1, z0, z1, c, ry = 0, cx = 0, cz = 0) => { const q = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); q.translate((x0 + x1) / 2 - cx, (y0 + y1) / 2, (z0 + z1) / 2 - cz); if (ry) q.rotateY(ry); q.translate(cx, 0, cz); P.push(paintG(q, c)); };
    const cols = []; const acol = (cx, cz, w, d, ry) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); const hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2; const sy = Math.sin(yaw), cy = Math.cos(yaw); const wx = bx + cx * cy + cz * sy, wz = bz - cx * sy + cz * cy; const ex = Math.abs(hx * cy) + Math.abs(hz * sy), ez = Math.abs(hx * sy) + Math.abs(hz * cy); const cc = col.add(wx - ex, wx + ex, wz - ez, wz + ez, 'fdblock', true); cols.push(cc); };
    // two wrecked cars angled across the lanes, a gap in the middle for a truck, barrels, sandbags, plank barricade, a red flag
    for (const [sx, ry, c1] of [[-3.7, .35, '#7a2d28'], [3.6, -.3, '#3a5a7a']]) { box(sx - .95, sx + .95, .25, .75, -2.1, 2.1, c1, ry, sx, 0); box(sx - .8, sx + .8, .75, 1.3, -1.0, 1.1, c1, ry, sx, 0); box(sx - .74, sx + .74, .82, 1.22, -.3, .98, '#2a3a44', ry, sx, 0); for (const wz of [-1.4, 1.4]) for (const wx of [-1, 1]) box(sx + wx * .92 - .12, sx + wx * .92 + .12, 0, .55, wz - .35, wz + .35, '#1c1c1c', ry, sx, 0); acol(sx, 0, 2.0, 4.2, ry); }
    for (const [x, z] of [[-1.9, -1.2], [2.0, 1.4], [-2.1, 2.6], [1.2, -2.6]]) { box(x - .3, x + .3, 0, .95, z - .3, z + .3, '#b8472a'); box(x - .31, x + .31, .3, .38, z - .31, z + .31, '#6a2a1a'); box(x - .31, x + .31, .66, .74, z - .31, z + .31, '#6a2a1a'); }
    for (const [x0, x1, z] of [[-3, -1.3, -3.4], [1.3, 3, 3.2]]) { for (let k = 0; k < 3; k++) box(x0 + k * .1, x1 - k * .1, k * .3, k * .3 + .3, z - .4, z + .4, ['#a89870', '#9a8a62', '#b0a07a'][k]); }
    box(-1.3, 1.3, .55, .75, -4.0, -3.85, '#8a6440', .0); box(-1.3, 1.3, 1.0, 1.2, -4.0, -3.85, '#8a6440'); box(-1.32, -1.2, 0, 1.4, -4.04, -3.8, '#5e4129'); box(1.2, 1.32, 0, 1.4, -4.04, -3.8, '#5e4129');
    box(-.04, .04, 0, 3.6, 2.9, 2.98, '#5a4430'); box(.04, 1.2, 2.6, 3.5, 2.9, 2.94, '#c0291f');
    const mesh = new THREE.Mesh(mergeGeometries(P), crateMat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ff8a30', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); glow.position.set(-1.9, 1.15, -1.2); glow.scale.set(1.3, 1.3, 1); g.add(glow);
    const blk = { i, g, cols, bandits: [], built: true, x: bx, z: bz, yaw, mesh, glow };
    BL[i] = blk;
    const spots = [[-3.1, 3.0], [3.0, 2.8], [0.2, 3.6], [-1.0, 4.4]].slice(0, S.blocks.length > 2 && i === S.blocks.length - 1 ? 4 : 3);
    lib().then(L => { if (BL[i] !== blk || S.ph === 'idle') return; spots.forEach(([lx, lz], k) => { const sy = Math.sin(yaw), cy = Math.cos(yaw); const wx = bx + lx * cy + lz * sy, wz = bz - lx * sy + lz * cy; const seed = (S.run + i + k).split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) | 0; const look = raiderLook(Math.abs(seed) % 9000 + 1); const c = new Char(L, look, 1); c.root.position.set(wx, heightAt(W, wx, wz), wz); const wid = k === 2 ? 'shotgun' : 'pistol'; try { const hand = new THREE.Group(); const w = weaponMesh(wid); if (w) { hand.add(w); mountHeld(c, hand, wid); } } catch (e) { /* weapon */ } c.root.traverse(q => { if (q.isMesh) { q.castShadow = true; q.frustumCulled = true; } }); c.play('Idle_Loop', { fade: 0 }); scene.add(c.root);
      const bn = { c, root: c.root, model: c.model, skin: c.skin, look: c.look, bandit: true, scale: 1, noHead: false, dead: false, hp: 55, maxHp: 55, x: wx, z: wz, ry: yaw + Math.PI, cd: 1 + k * .5 + Math.random(), blk: i, k, id: 'b' + i + '_' + k, anim: 'Idle_Loop', flash: 0, wid };
      if (S.dead[bn.id]) { bn.hp = 0; killBandit(bn, true); } else { blk.bandits.push(bn); banAlive.push(bn); } }); });
  }
  function killBandit(b, quiet) { b.dead = true; b.hp = 0; const i = banAlive.indexOf(b); if (i >= 0) banAlive.splice(i, 1); try { b.c.play('Death01', { once: true, force: true, speed: quiet ? 40 : 1.1 }); } catch (e) { /* clip */ } S.dead[b.id] = 1; try { const blk = BL[b.blk]; if (blk && !blk.bandits.includes(b)) blk.bandits.push(b); } catch (e) { /* b */ } }
  function disposeBlock(i) { const b = BL[i]; if (!b) return; for (const c of b.cols) { try { col.set(c, false); } catch (e) { /* col */ } } for (const bn of b.bandits) { const k = banAlive.indexOf(bn); if (k >= 0) banAlive.splice(k, 1); try { const cc = bn.c; if (cc.mixer) { cc.mixer.stopAllAction(); if (cc.model) cc.mixer.uncacheRoot(cc.model); } scene.remove(cc.root); const sk = new Set(); cc.root.traverse(q => { if (q.isSkinnedMesh && q.skeleton && !sk.has(q.skeleton)) { sk.add(q.skeleton); try { q.skeleton.dispose(); } catch (e) { /* sk */ } } }); } catch (e) { /* dispose */ } } root.remove(b.g); try { b.mesh.geometry.dispose(); b.glow.material.dispose(); } catch (e) { /* geo */ } BL[i] = null; }
  // shots at the player's side: bandits only fire at the truck (host applies the damage) and at players on foot / driving
  function banShoot(b, tx, tz, ty, atTruck) {
    const sy = Math.sin(b.ry), cy = Math.cos(b.ry); const my = heightAt(W, b.x, b.z) + 1.3; tracer(b.x + sy * .6, my, b.z + cy * .6, tx + (Math.random() - .5) * .8, ty, tz + (Math.random() - .5) * .8);
    try { o.aud.at && o.aud.at({ x: b.x, y: my, z: b.z }); o.aud.shot && o.aud.shot(b.wid === 'shotgun' ? 'shotgun' : 'pistol'); } catch (e) { /* aud */ }
    try { b.c.play('Pistol_Shoot', { once: true, force: true, speed: 1.5, fade: .05, cb: () => { b.c.curName = ''; b.anim = ''; } }); b.anim = 'Pistol_Shoot'; } catch (e) { /* clip */ }
    if (atTruck) { if (isHost() && Math.random() < .38) damage(b.wid === 'shotgun' ? 4 : 2.2, 'bandits'); } else if (Math.random() < .4 && !(o.farm && o.farm.safeAt(me.x, me.z))) { try { o.hurtMe && o.hurtMe(b.wid === 'shotgun' ? 11 : 6); } catch (e) { /* hurt */ } }
  }
  function updateBandits(dt) {
    for (let i = tracers.length - 1; i >= 0; i--) { const q = tracers[i]; q.t -= dt; if (q.t <= 0) { root.remove(q.l); root.remove(q.f); q.l.geometry.dispose(); q.l.material.dispose(); q.f.material.dispose(); tracers.splice(i, 1); } }
    const car = tru(); const active = S.ph === 'drive';
    // build near / free far
    S.blocks.forEach((b, i) => { const dm = Math.hypot(b[0] - me.x, b[1] - me.z), dt2 = car ? Math.hypot(b[0] - car.x, b[1] - car.z) : 1e9; const near = Math.min(dm, dt2); if (!BL[i] && near < BLK_R && S.ph !== 'idle' && S.ph !== 'done') buildBlock(i); else if (BL[i] && near > BLK_R * 2.2) disposeBlock(i); });
    for (const blk of BL) { if (!blk) continue; if (blk.glow) blk.glow.material.opacity = .65 + Math.sin(now() / 130 + blk.i) * .18;
      for (const b of blk.bandits) { if (!b.c) continue; if (Math.hypot(b.x - me.x, b.z - me.z) > 150 && !b.dead) continue; try { b.c.mixer.update(dt); } catch (e) { /* mx */ } b.root.position.y = heightAt(W, b.x, b.z); if (b.dead) continue; b.cd -= dt;
        let tx = null, tz = null, ty = 1, atTruck = false, td = 1e9;
        if (active && car) { const d = Math.hypot(car.x - b.x, car.z - b.z); if (d < 56 && (S.ph === 'drive')) { tx = car.x; tz = car.z; ty = (car.y || 0) + 1.1; atTruck = true; td = d; } }
        const dp = Math.hypot(me.x - b.x, me.z - b.z); if (dp < 38 && dp < td && !me.drv && !(o.farm && o.farm.safeAt(me.x, me.z)) && S.ph !== 'idle') { tx = me.x; tz = me.z; ty = (me.y || 0) + 1.1; atTruck = false; }
        if (tx != null) { const want = Math.atan2(tx - b.x, tz - b.z); let df = want - b.ry; while (df > Math.PI) df -= 6.2832; while (df < -Math.PI) df += 6.2832; b.ry += Math.max(-dt * 6, Math.min(dt * 6, df)); b.root.rotation.y = b.ry; if (b.anim !== 'Pistol_Aim_Neutral' && b.anim !== 'Pistol_Shoot') { b.anim = 'Pistol_Aim_Neutral'; try { b.c.play('Pistol_Aim_Neutral', { fade: .15 }); } catch (e) { /* clip */ } }
          if (b.cd <= 0 && Math.abs(df) < .35) { b.cd = (b.wid === 'shotgun' ? 2.0 : 1.25) * (.8 + Math.random() * .5); banShoot(b, tx, tz, ty, atTruck); } }
        else if (b.anim !== 'Idle_Loop' && b.anim !== 'Pistol_Shoot') { b.anim = 'Idle_Loop'; try { b.c.play('Idle_Loop', { fade: .2 }); } catch (e) { /* clip */ } } } }
  }
  function hurtBandit(b, dmg, op) {
    if (!b || b.dead) return false; b.hp -= dmg; const first = b.hp <= 0;
    if (op && (op.player || op.npc)) send({ t: 'fdB', run: S.run, i: b.id, hp: Math.round(b.hp) });
    if (first) { killBandit(b); if (op && op.player) { const n = 10 + (Math.random() * 20 | 0); try { bag.add('cash', n); o.save && o.save(); toast('Bandit down · +$' + n); } catch (e) { /* cash */ } } return true; }
    return false;
  }
  // make bandits part of the normal shooting / melee code (they look like any other character to the aim and hit tests)
  const Z = o.Z; let zAlive0 = null, zHurt0 = null, zKill0 = null, zWound0 = null;
  if (Z) { zAlive0 = Z.alive; zHurt0 = Z.hurt; zKill0 = Z.killNear; zWound0 = Z.wound;
    if (zAlive0) Z.alive = () => { const a = zAlive0(); return banAlive.length ? a.concat(banAlive) : a; };
    if (zHurt0) Z.hurt = (z, dmg, dir, op) => (z && z.bandit ? hurtBandit(z, dmg, op) : zHurt0(z, dmg, dir, op));
    if (zWound0) Z.wound = (z, dir, head) => (z && z.bandit ? undefined : zWound0(z, dir, head));
    // AQG-106: grenade / launcher blasts hurt bandits too, with falloff (centre 160, falls to ~20% at the edge; bandits have 55 hp). Only the thrower applies it; hp is synced by hurtBandit's fdB message.
    Z.blastBandits = (x, z, R, op) => { let n = 0; if (!banAlive.length || !(op && op.player)) return 0; for (const b of banAlive.slice()) { const d = Math.hypot(b.x - x, b.z - z); if (d >= R) continue; hurtBandit(b, Math.round(160 * (1 - .8 * d / R)), op); n++; } return n; };
    if (zKill0) Z.killNear = (x, z, r, dmg, dir, op) => { let n = 0; if (banAlive.length && dir && op && op.player) for (const b of banAlive.slice()) { if (Math.hypot(b.x - x, b.z - z) < r + .5) { hurtBandit(b, dmg * .6, op); n++; } } return n + (zKill0(x, z, r, dmg, dir, op) || 0); }; }

  // ---------- damage / waves ----------
  function damage(amount, why) { if (S.ph !== 'drive' || amount <= 0) return; if (!isHost()) { send({ t: 'fdD', run: S.run, d: r2(amount), why }); return; } S.cg = Math.max(0, S.cg - amount * .6); S.th = Math.max(0, S.th - amount); }
  function spawnWave(k) {
    const Zs = o.Z; if (!Zs || !Zs.spawnAt || !Zs.authority) return; const car = tru(); if (!car || !S.route) return; const n = 6 + k * 3; const { al } = alongOf(S.route, car.x, car.z); let made = 0;
    for (let j = 0; j < n * 3 && made < n; j++) { const ahead = Math.random() < .72; const p = pointAt(S.route, al + (ahead ? 60 + Math.random() * 50 : -(35 + Math.random() * 25))); const x = p.x + (Math.random() - .5) * 24, z = p.z + (Math.random() - .5) * 24; if (x > 500 && x < 680 && z > -605 && z < -435) continue; if (col.hit(x, z, .5)) continue; try { const q = Zs.spawnAt(x, z, { runner: Math.random() < .6, force: true }); if (q) { q.st = 'chase'; q.lose = 0; made++; } } catch (e) { /* spawn */ } }
    if (made) toast('Zombies on the road!', 1.8);
  }
  function maul(dt) { const car = tru(); if (!car || !o.Z) return; let n = 0; const cs = car.cabCircles ? car.cabCircles() : [[car.x, car.z]]; for (const zz of o.Z.zombies) { if (zz.dead || zz.air) continue; const p = zz.root.position; for (const [cx, cz] of cs) if ((p.x - cx) ** 2 + (p.z - cz) ** 2 < 6.2) { n++; break; } } if (n && Math.abs(car.v || 0) < 6) { const a = Math.min(4, n) * dt * .8; S.cg = Math.max(0, S.cg - a * .7); S.th = Math.max(0, S.th - a * .5); } }

  // ---------- lifecycle ----------
  function resetTruck(force) { const c = tru(); if (!c) return false; if (c.driver && !force) return false; c.x = TRUCK_HOME.x; c.z = TRUCK_HOME.z; c.ry = TRUCK_HOME.ry; c.v = 0; c.steer = 0; c.hp = 100; c.fuel = CAP; c.crashed = false; c.engine = false; try { c.sync(); } catch (e) { /* sync */ } prevHp = 100; return true; }
  function applyStart(info, fromNet) {
    S = idle(); Object.assign(S, { ph: 'load', run: info.run, host: info.host, mem: [info.host], dest: info.dest, ld: 0, cg: 100, th: 100, blocks: info.blocks || [], t0: now(), last: now(), len: info.len, pay: info.pay, name: info.name });
    S.route = info.route || null; if (S.route) S.route.cum = cumOf(S.route.pts); wvDone = 0; ensureCrates(); for (const c of crates) { c.st = 'pile'; c.fly = 0; c.t = 0; c.m.visible = true; } if (fromNet) resetTruck(false); prevHp = 100; lastCg = 100; res.classList.remove('on'); setMarks(true);
  }
  function offer(id) {
    if (S.ph !== 'idle' && S.ph !== 'done') return S.mem.includes(myId()) ? 'You\'re already on a run, son. Load the pickup!' : 'The pickup\'s already out on a run. Join the others!';
    if (hordeOn()) return 'Not tonight. Horde night. Nobody leaves the fence until the last wave is down.';
    const d = destInfo(id); if (!d) return 'Which way am I sending you?'; const c = tru(); if (!c) return 'The pickup\'s in the shop. Give it a minute.';
    if (c.driver && c.driver !== 'me') return 'Somebody\'s got the pickup out. Wait till they\'re back.';
    if (!resetTruck(true)) return 'Park the pickup in the yard first.';
    const R = routeFor(d); const rt = { pts: R.pts.map(p => ({ x: r2(p.x), z: r2(p.z) })) }; rt.cum = cumOf(rt.pts); const len = Math.round(R.len); const pay = Math.round((90 + len * .38) / 10) * 10;
    const info = { run: rid(), host: myId(), dest: d, blocks: [], len, pay, name: d.name, route: rt }; S = idle(); S.route = rt; info.blocks = planBlocks(rt);
    applyStart(info, false); send({ t: 'fdI', run: info.run, host: info.host, dest: d, blocks: info.blocks, len, pay, name: d.name, route: rt.pts.map(p => [p.x, p.z]), who: (o.myName && o.myName()) || 'A survivor' });
    send({ t: 'fdR', x: TRUCK_HOME.x, z: TRUCK_HOME.z, ry: TRUCK_HOME.ry }); broadcast(true);
    return `Six crates by the barn: apples, corn, pumpkins and syrup. Load the pickup, then drive to ${d.name}. Watch for roadblocks.`;
  }
  function broadcast(force) { if (!isHost() || S.ph === 'idle') return; const t = now(); if (!force && t - lastSend < 500) return; lastSend = t; send({ t: 'fdS', run: S.run, ph: S.ph, ld: S.ld, cg: Math.round(S.cg * 10) / 10, th: Math.round(S.th * 10) / 10, wv: S.wv, mem: S.mem, dead: Object.keys(S.dead).join(',') }); }
  function startDrive() { S.ph = 'drive'; S.t0 = now(); try { const d = S.dest; gps(d.x, d.z, 'Delivery · ' + d.name); toast('Loaded up! GPS set to ' + d.name + '. Watch for roadblocks.', 3); const dad = o.family && o.family(); dad && dad.say && dad.say(dad.members[0], 'Drive safe out there.', { cd: 3 }); } catch (e) { /* gps */ } broadcast(true); }
  function loadOne(i) { const c = crates.find(q => q.st === 'pile'); if (!c) return false; c.st = 'fly'; c.fly = 0; S.ld++; try { o.aud.play && o.aud.play('crate', { vol: .5 }); } catch (e) { /* aud */ } return true; }
  function finish(res0, why) {
    if (S.ph === 'idle' || S.ph === 'done') return; const info = { t: 'fdE', run: S.run, res: res0, why, cg: Math.round(S.cg), mem: S.mem.slice(), pay: S.pay || 0, name: S.name, n: S.mem.length };
    if (isHost()) send(info); endLocal(info);
  }
  function endLocal(info) {
    if (S.ph === 'idle' || S.run !== info.run) return; const was = mine(); const won = info.res === 'won'; S.ph = 'done'; endT = now();
    let pay = 0; if (won && was) { const f = .35 + .65 * Math.max(0, Math.min(1, info.cg / 100)); pay = Math.round((info.pay || 0) * f * (1 + Math.min(3, (info.n || 1) - 1) * .1) * (info.cg >= 95 ? 1.15 : 1)); if (pay > 0) { try { bag.add('cash', pay); o.save && o.save(); } catch (e) { /* cash */ } } }
    for (const c of crates) { if (won || c.st === 'pile') c.st = 'sold'; else if (c.st !== 'lost') { c.st = 'lost'; c.t = 0; } }
    const lostN = Math.max(0, NCR - Math.ceil(info.cg / 100 * NCR - 1e-6));
    if (was) { const why = { truck: 'The pickup is wrecked.', cargo: 'The whole load is ruined.', time: 'You took too long. The buyer left.', abandon: 'Delivery abandoned.', host: 'The driver left the run.' }[info.why] || '';
      res.innerHTML = won ? `<h3>Delivered to ${esc(info.name)}</h3><div class="big">+$${pay}</div><p>Cash on delivery · cargo ${info.cg}% intact${lostN ? ` (${lostN} crate${lostN > 1 ? 's' : ''} lost)` : info.cg >= 95 ? ' · perfect load' : ' · a few bruises'}${(info.n || 1) > 1 ? ` · co-op bonus ×${info.n}` : ''}</p><p>The GPS now points home. Dad says thanks.</p><button>OK</button>` : `<h3>${info.why === 'abandon' ? 'Delivery cancelled' : 'Delivery failed'}</h3><p>${esc(why)}</p><p>The pickup goes back to the barn. Dad will load another run any time.</p><button>OK</button>`; res.classList.add('on'); resT = now() + 9000; res.querySelector('button').onclick = () => res.classList.remove('on');
      if (won) { try { const p = o.farmPlace; if (p) gps(p.x, p.z, p.name); } catch (e) { /* gps */ } } }
    setMarks(false); hud.classList.remove('on');
    setTimeout(() => { if (S.ph === 'done' && S.run === info.run) { for (let i = 0; i < BL.length; i++) disposeBlock(i); S = idle(); for (const c of crates) c.m.visible = false; resetTruck(false); } }, won ? 20000 : 12000);
  }
  const abandon = () => { if (S.ph === 'idle' || S.ph === 'done' || !mine()) return false; if (S.mem.length > 1 && !isHost()) { S.mem = S.mem.filter(x => x !== myId()); send({ t: 'fdA', run: S.run, id: myId() }); S = idle(); hud.classList.remove('on'); setMarks(false); toast('You left the delivery'); return true; } finish('fail', 'abandon'); return true; };
  function join(info) { if (S.ph !== 'idle' && S.ph !== 'done') return; hideInv(); S = idle(); applyStart(info, true); S.mem = [info.host, myId()]; send({ t: 'fdJ', run: info.run, id: myId() }); try { const d = info.dest; gps(d.x, d.z, 'Delivery · ' + d.name); if (Math.hypot(me.x - PILE.x, me.z - PILE.z) > 40) toast('Joined the delivery · head to the farm to help load (GPS set to the drop-off)', 3.4); else toast('Joined the delivery', 2.2); } catch (e) { /* join */ } }
  function showInv(info) { invInfo = info; invT = now() + 20000; inv.innerHTML = `<div class="tx"><b>${esc(info.who)}</b> started a Farm Delivery to <b>${esc(info.name)}</b><br><small>Cash on delivery · help load, escort and shoot</small></div><button>Join</button>`; inv.classList.add('on'); inv.querySelector('button').onclick = () => join(invInfo); }
  function hideInv() { inv.classList.remove('on'); invInfo = null; }

  // ---------- network ----------
  function onEvt(e, id) {
    if (!e || typeof e.t !== 'string' || e.t.slice(0, 2) !== 'fd') return false;
    if (e.t === 'fdI') { if (S.ph === 'idle' || S.ph === 'done') { const rt = e.route ? { pts: e.route.map(p => ({ x: p[0], z: p[1] })) } : null; if (rt) rt.cum = cumOf(rt.pts); showInv({ run: e.run, host: e.host, dest: e.dest, blocks: e.blocks, len: e.len, pay: e.pay, name: e.name, route: rt, who: e.who }); } return true; }
    if (e.t === 'fdR') { if (!(tru() && tru().driver === 'me')) { const c = tru(); if (c) { c.x = e.x; c.z = e.z; c.ry = e.ry; c.v = 0; c.hp = 100; c.fuel = CAP; c.crashed = false; try { c.sync(); } catch (er) { /* sync */ } prevHp = 100; } } return true; }
    if (e.run !== S.run) return true;
    if (e.t === 'fdJ') { if (isHost() && !S.mem.includes(e.id)) { S.mem.push(e.id); broadcast(true); } return true; }
    if (e.t === 'fdA') { if (isHost()) { S.mem = S.mem.filter(x => x !== e.id); broadcast(true); } return true; }
    if (e.t === 'fdL') { if (isHost()) { if (S.ph === 'load' && S.ld < NCR && loadOne()) { if (S.ld >= NCR) startDrive(); else broadcast(true); } } return true; }
    if (e.t === 'fdD') { if (isHost()) damage(+e.d || 0, e.why); return true; }
    if (e.t === 'fdB') { const b = banAlive.find(q => q.id === e.i) || BL.flatMap(q => (q ? q.bandits : [])).find(q => q.id === e.i); if (b && !b.dead) { b.hp = Math.min(b.hp, e.hp); if (b.hp <= 0) killBandit(b); } else if (!b) S.dead[e.i] = e.hp <= 0 ? 1 : S.dead[e.i]; return true; }
    if (e.t === 'fdS') { if (isHost()) return true; S.last = now(); const target = e.ld | 0; const wasPh = S.ph; S.ph = e.ph === 'done' ? S.ph : e.ph; while (S.ld < target) { if (!loadOne()) { S.ld = target; break; } } S.cg = e.cg; S.th = e.th; S.mem = e.mem || S.mem; for (const k of String(e.dead || '').split(',')) if (k) S.dead[k] = 1; if ((e.wv | 0) > S.wv) S.wv = e.wv | 0; if (wasPh === 'load' && S.ph === 'drive') toast('Loaded up! Escort the pickup to ' + S.dest.name, 2.6); return true; }
    if (e.t === 'fdE') { endLocal(e); return true; }
    return true;
  }

  // ---------- per frame ----------
  function update(dt) {
    if (resT && now() > resT) { res.classList.remove('on'); resT = 0; } if (invInfo && now() > invT) hideInv();
    layCrates(dt); updateBandits(dt);
    if (S.ph === 'idle') { hud.classList.remove('on'); return; } if (S.ph === 'done') return;
    const car = tru(); const host2 = isHost();
    // truck hp mirror: the driver's own car hp is the truth for crashes; everyone shows the referee's number
    if (car && S.ph === 'drive') { if (car.driver === 'me' && prevHp != null && car.hp < prevHp - .05) damage(prevHp - car.hp, 'crash'); if (car.hp > S.th) car.hp = Math.max(0, S.th); prevHp = car.hp; }
    if (host2) {
      if (car && S.ph === 'drive') { maul(dt);
        if (S.route) { const { al } = alongOf(S.route, car.x, car.z); const len = S.route.cum[S.route.cum.length - 1]; const p = len ? al / len : 0; const marks = [.12, .4, .66, .88]; while (S.wv < marks.length && p > marks[S.wv]) S.wv++; }
        const dd = Math.hypot(car.x - S.dest.x, car.z - S.dest.z); if (dd < DROP_R && Math.abs(car.v || 0) < 9) { finish('won'); return; }
        if (S.th <= 0) { finish('fail', 'truck'); return; } if (S.cg <= 0) { finish('fail', 'cargo'); return; }
        if ((now() - S.t0) / 1000 > TIMEOUT) { finish('fail', 'time'); return; }
      } else if (S.ph === 'load' && (now() - S.t0) / 1000 > TIMEOUT) { finish('fail', 'time'); return; }
      broadcast(false);
    } else if (now() - S.last > 15000 && S.ph !== 'load') { finish('fail', 'host'); return; }
    if (wvDone < S.wv && S.ph === 'drive') { wvDone++; spawnWave(wvDone); }
    if (Math.floor(S.cg / 25) < Math.floor(lastCg / 25)) { toast(S.cg > 0 ? 'Cargo damaged! ' + Math.round(S.cg) + '% left' : 'The cargo is ruined', 1.8); } lastCg = S.cg;
    hudDraw();
  }
  let hudKey = '';
  function hudDraw() {
    if (!mine()) { hud.classList.remove('on'); return; } const car = tru(); let left = 0; if (S.dest) left = car ? Math.hypot(car.x - S.dest.x, car.z - S.dest.z) : 0; if (S.route && car && S.ph === 'drive') { const a = alongOf(S.route, car.x, car.z); if (a.off < 40) left = S.route.cum[S.route.cum.length - 1] - a.al; }
    const k = [S.ph, S.ld, Math.round(S.cg), Math.round(S.th), Math.round(left / 5), S.mem.length].join('|'); if (k === hudKey && hud.classList.contains('on')) return; hudKey = k;
    const head = S.ph === 'load' ? `Load the crates <b>${S.ld}/${NCR}</b> · then drive to <b>${esc(S.dest.name)}</b>` : `Delivery to <b>${esc(S.dest.name)}</b> · ${fmtDist(left)}${S.mem.length > 1 ? ' · co-op ' + S.mem.length : ''}`;
    hud.innerHTML = `<div class="tx">🚚 ${head}<div class="bars"><div class="bar c"><i style="width:${Math.max(0, S.cg)}%"></i><span>CARGO ${Math.round(S.cg)}%</span></div><div class="bar t"><i style="width:${Math.max(0, S.th)}%"></i><span>TRUCK ${Math.round(S.th)}%</span></div></div></div><button title="Abandon delivery" aria-label="Abandon delivery">✕</button>`; hud.classList.add('on'); const ab = hud.querySelector('button'); ab.onclick = () => { if (ab.dataset.arm && now() - +ab.dataset.arm < 3500) { abandon(); return; } ab.dataset.arm = String(now()); ab.textContent = '?'; ab.title = 'Tap again to abandon'; setTimeout(() => { try { ab.textContent = '✕'; delete ab.dataset.arm; } catch (e) { /* gone */ } }, 3500); };
  }
  function acts(px, pz) {
    const L = []; if (S.ph !== 'load' || !mine()) return L; if (me.drv) return L; const left = NCR - S.ld; const d = Math.hypot(PILE.x - px, PILE.z - pz); if (left > 0 && d < 3.6 && crates.some(c => c.st === 'pile')) L.push({ label: `Load crate (${S.ld + 1}/${NCR})`, d: d - 1.2, dur: .5, run: () => { if (S.ph !== 'load') return; if (isHost()) { if (loadOne()) { if (S.ld >= NCR) startDrive(); else broadcast(true); } } else { send({ t: 'fdL', run: S.run, id: myId() }); const c = crates.find(q => q.st === 'pile'); if (c) { c.st = 'fly'; c.fly = 0; S.ld++; } } } });
    return L;
  }
  function miniDraw(g, X, Z2) {
    if (S.ph === 'idle' || S.ph === 'done' || !S.dest) return; try { const R = g.canvas.width / 2 - 8; const rot = (() => { try { const t = g.getTransform(); return -Math.atan2(t.b, t.a); } catch (e) { return 0; } })();
      const mark = (wx, wz, fn, clamp) => { let px = X(wx), pz = Z2(wz); const dd = Math.hypot(px, pz); if (dd > R) { if (!clamp) return; px = px / dd * R; pz = pz / dd * R; } g.save(); g.translate(px, pz); g.rotate(rot); fn(); g.restore(); };
      mark(S.dest.x, S.dest.z, () => { g.fillStyle = '#d9822b'; g.fillRect(-6, -5, 12, 10); g.strokeStyle = '#3a2210'; g.lineWidth = 1.2; g.strokeRect(-6, -5, 12, 10); g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.moveTo(0, -5); g.lineTo(0, 5); g.stroke(); }, true);
      for (const b of S.blocks) mark(b[0], b[1], () => { g.strokeStyle = '#ff3b30'; g.lineWidth = 2.2; g.beginPath(); g.arc(0, 0, 5.5, 0, 6.3); g.moveTo(-3.4, -3.4); g.lineTo(3.4, 3.4); g.moveTo(3.4, -3.4); g.lineTo(-3.4, 3.4); g.stroke(); }, false);
      const car = tru(); if (car && S.ph === 'drive') mark(car.x, car.z, () => { g.fillStyle = '#2f6fb0'; g.fillRect(-4, -3, 8, 6); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(-4, -3, 8, 6); }, false); } catch (e) { /* mini */ }
  }
  function dispose() { try { for (let i = 0; i < BL.length; i++) disposeBlock(i); } catch (e) { /* b */ } try { scene.remove(root); hud.remove(); inv.remove(); res.remove(); } catch (e) { /* dom */ } if (Z) { if (zAlive0) Z.alive = zAlive0; if (zHurt0) Z.hurt = zHurt0; if (zKill0) Z.killNear = zKill0; if (zWound0) Z.wound = zWound0; } setMarks(false); }
  const status = () => (S.ph === 'idle' ? null : { ph: S.ph, dest: S.dest && S.dest.name, ld: S.ld, cg: Math.round(S.cg), th: Math.round(S.th), mine: mine(), mem: S.mem.length, wv: S.wv });
  return { update, acts, onEvt, mini: miniDraw, abandon, dests, offer, status, dispose, busy: () => S.ph === 'load' || S.ph === 'drive', active: () => mine() && (S.ph === 'load' || S.ph === 'drive'),
    debug: { get S() { return S; }, crates, BL, banAlive, spawnWave, damage, finish, loadOne, resetTruck, tru, alongOf, pointAt, hurtBandit, planBlocks, routeFor } };
}
