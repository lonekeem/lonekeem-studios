// Team Deathmatch map registry. Lone Keem Studios — original code.
// Every map is one entry: registerTdmMap({ id, name, desc, build(ctx) }) where build returns
//   { center: {x, z}, hw, hd, spawns: { R: [{x, z}], B: [{x, z}] }, zspawns: [{x, z}], podium: {x, y, z}, stats, dispose() }
// and registers colliders for everything solid (Keem: nobody walks through walls / steps). Other stage builders (the Prop Hunt stages
// other workers are adding) plug in with arenaMap(id, name, builder) when they follow buildPropHuntArena's shape
// ({ group, colliders, hiderSpawns, hunterSpawn, openGate, dispose }) and register their colliders the same way.
import * as THREE from 'three';
import { buildPropHuntArena, registerArenaColliders, ARENA_HALF } from './propHuntArena.js';
import { registerTdmColliders } from '../tdm/maps/kit.js';
import { registerAllTdmMaps } from '../tdm/maps/index.js';

export const TDM_MAPS = [];
export function registerTdmMap(def) { if (!def || !def.id || typeof def.build !== 'function') return false; const i = TDM_MAPS.findIndex(m => m.id === def.id); if (i >= 0) TDM_MAPS[i] = def; else TDM_MAPS.push(def); return true; }
export const tdmMap = id => TDM_MAPS.find(m => m.id === id) || TDM_MAPS[0];

/** hide the small town pieces (crops, fences, props) standing inside a rect while an arena covers it; returns restore() */
export function hideTownIn(scene, col, cx, cz, hw, hd, skip) {
  const hidden = [], inst = [], offCols = []; const _s = new THREE.Sphere(), _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const inA = (x, z, pad = .6) => Math.abs(x - cx) < hw + pad && Math.abs(z - cz) < hd + pad; const sk = new Set(skip || []);
  scene.updateMatrixWorld(true);
  const walk = o => { if (sk.has(o) || o.isCamera || o.isLight) return; if ((o.isMesh || o.isInstancedMesh) && o.visible && o.geometry && !o.isSkinnedMesh) { const g = o.geometry; if (!g.boundingSphere) try { g.computeBoundingSphere(); } catch (e) { /* geo */ }
      if (o.isInstancedMesh) { let n = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m4); _p.setFromMatrixPosition(_m4).applyMatrix4(o.matrixWorld); if (_p.y < 7 && inA(_p.x, _p.z)) { inst.push([o, i, _m4.clone()]); o.setMatrixAt(i, ZERO); n++; } } if (n) o.instanceMatrix.needsUpdate = true; }
      else if (g.boundingSphere) { _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (_s.radius < 24 && _s.center.y < 7 && inA(_s.center.x, _s.center.z)) { o.visible = false; hidden.push(o); } } }
    for (const c of o.children) walk(c); };
  for (const c of scene.children) walk(c);
  try { for (const c of col.list) { if (!c.active || c.tag === 'ph' || c.tag === 'tdm') continue; const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2; if (inA(x, z, -.2) && (c.x1 - c.x0) < 30 && (c.z1 - c.z0) < 30) { col.set(c, false); offCols.push(c); } } } catch (e) { /* col */ }
  const n = hidden.length + inst.length;
  return { n, cols: offCols.length, restore() { for (const o of hidden) o.visible = true; const t = new Set(); for (const [o, i, m] of inst) { o.setMatrixAt(i, m); t.add(o); } for (const o of t) o.instanceMatrix.needsUpdate = true; for (const c of offCols) try { col.set(c, true); } catch (e) { /* col */ } hidden.length = inst.length = offCols.length = 0; } };
}
/** free spots on a grid inside a rect (world coords), at least pad from anything solid */
export function freeSpots(col, x0, x1, z0, z1, step = 2, pad = .7) { const L = []; for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) { try { if (!col.hit(x, z, pad)) L.push({ x: +x.toFixed(2), z: +z.toFixed(2) }); } catch (e) { /* col */ } } return L; }

/** adapter: any Prop Hunt style arena builder becomes a TDM map (Red spawns on the west side, Blue on the east, zombies at the north / south edges) */
export function arenaMap(id, name, builder, o = {}) {
  return { id, name, desc: o.desc || '', build(ctx) {
    const { scene, col } = ctx; const ox = o.x != null ? o.x : -138, oz = o.z != null ? o.z : -104, half = o.half || ARENA_HALF;
    const A = builder(scene, { origin: new THREE.Vector3(ox, .086, oz), quality: ctx.quality || 'low' });
    const skip = [A.group]; try { if (ctx.me && ctx.me.av && ctx.me.av.root) skip.push(ctx.me.av.root); for (const r of (ctx.remotes || new Map()).values()) if (r.av && r.av.root) skip.push(r.av.root); } catch (e) { /* avatars */ }
    const town = hideTownIn(scene, col, ox, oz, half, half, skip);
    const hs = registerArenaColliders(col, A); try { A.openGate && A.openGate(); } catch (e) { /* gate */ } /* no hunter cage in TDM */
    const m = half - 2; let R = freeSpots(col, ox - m, ox - m + 7, oz - m + 2, oz + m - 2, 2, .8), B = freeSpots(col, ox + m - 7, ox + m, oz - m + 2, oz + m - 2, 2, .8);
    const hsp = (A.hiderSpawns || []).map(v => ({ x: v.x, z: v.z })); if (R.length < 4) R = R.concat(hsp.filter(p => p.x < ox)); if (B.length < 4) B = B.concat(hsp.filter(p => p.x >= ox));
    const zs = freeSpots(col, ox - m + 4, ox + m - 4, oz - m, oz - m + 3, 3, .8).concat(freeSpots(col, ox - m + 4, ox + m - 4, oz + m - 3, oz + m, 3, .8)).concat(freeSpots(col, ox - 6, ox + 6, oz - 6, oz + 6, 3, .8));
    return { id, name, center: { x: ox, z: oz }, hw: half - .5, hd: half - .5, spawns: { R, B }, zspawns: zs.length ? zs : hsp, podium: { x: ox, y: 40, z: oz },
      stats: Object.assign({ townHidden: town.n, townCols: town.cols, colliders: hs.length, spawnsR: R.length, spawnsB: B.length, zspawns: zs.length }, A.stats || {}),
      dispose() { for (const h of hs) try { col.set(h, false); } catch (e) { /* col */ } try { A.dispose(); } catch (e) { /* gl */ } town.restore(); } };
  } };
}
registerTdmMap(arenaMap('studio', 'Film Studio', buildPropHuntArena, { desc: 'Sound stages, sets and props · close quarters' }));
/** Quiet Falls streets around the four central crossroads: no new meshes, the town's own colliders */
registerTdmMap({ id: 'streets', name: 'Quiet Falls Streets', desc: 'Main roads, storefronts and parked cars · mid range', build(ctx) {
  const { col } = ctx; const cx = 0, cz = 0, hw = 40, hd = 40;
  const R = freeSpots(col, -30, 30, -38, -32, 2.5, .8), B = freeSpots(col, -30, 30, 32, 38, 2.5, .8);
  const zs = freeSpots(col, -38, -33, -30, 30, 4, .8).concat(freeSpots(col, 33, 38, -30, 30, 4, .8));
  return { id: 'streets', name: 'Quiet Falls Streets', center: { x: cx, z: cz }, hw, hd, spawns: { R, B }, zspawns: zs, podium: { x: cx, y: 46, z: cz }, stats: { spawnsR: R.length, spawnsB: B.length, zspawns: zs.length, colliders: 0 }, dispose() { /* nothing built */ } };
} });

/** adapter: one of the four original kit maps (src/mp/tdm/maps/) becomes a TDM map. Same spot as the studio arena; Red spawns on the south side, Blue on the north. */
function kitMap(d) {
  return { id: d.id, name: d.name, desc: d.blurb || '', tip: d.tip || '', build(ctx) {
    const { scene, col } = ctx; const ox = -138, oz = -104;
    const A = d.build(scene, { origin: new THREE.Vector3(ox, .086, oz), quality: ctx.quality || 'low' });
    const skip = [A.group]; try { if (ctx.me && ctx.me.av && ctx.me.av.root) skip.push(ctx.me.av.root); for (const r of (ctx.remotes || new Map()).values()) if (r.av && r.av.root) skip.push(r.av.root); } catch (e) { /* avatars */ }
    const half = A.half || 32; const town = hideTownIn(scene, col, ox, oz, half, half, skip);
    const hs = registerTdmColliders(col, A);
    const P = v => ({ x: v.x, z: v.z });
    const R = (A.spawnsRed || []).map(P), B = (A.spawnsBlue || []).map(P), zs = (A.zombieSpawns || []).map(P);
    return { id: d.id, name: d.name, center: { x: ox, z: oz }, hw: half - .5, hd: half - .5, spawns: { R, B }, zspawns: zs, yaw: { R: A.spawnYawRed || 0, B: A.spawnYawBlue == null ? Math.PI : A.spawnYawBlue }, podium: { x: ox, y: 40, z: oz },
      updateRoofs: A.updateRoofs, stats: Object.assign({ townHidden: town.n, townCols: town.cols, colliders: hs.length, spawnsR: R.length, spawnsB: B.length, zspawns: zs.length }, A.stats || {}),
      dispose() { for (const h of hs) try { col.set(h, false); } catch (e) { /* col */ } try { A.dispose(); } catch (e) { /* gl */ } town.restore(); } };
  } };
}
registerAllTdmMaps(d => registerTdmMap(kitMap(d))); /* Ghost Block, Crossfire Mall, Dockyard, Overgrown Station */
/** the maps a match can be played on: the studio arena plus the four originals (the host picks one per match) */
export const TDM_ROTATION = ['studio', 'ghostblock', 'mall', 'dockyard', 'station'];
