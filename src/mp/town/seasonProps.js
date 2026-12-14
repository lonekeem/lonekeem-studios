// Seasonal Prop Hunt hooks (the Prop Hunt worker calls these; nothing here edits propHunt.js / propHuntArena.js). Lone Keem Studios.
//
//   getSeasonalPropDefs(season) -> [ def ]    extra hider props for the event, in the SAME format as the KINDS table in propHuntArena.js plus the PROPS fields of propHunt.js:
//     def = { kind, n, r, h,        kind id (unique, prefixed 'sx_'), display name, hit radius (m), height (m)       <- propHunt.js PROPS[kind] = { n, r, h }
//             f: [w, d, h],         unscaled footprint, exactly like KINDS[kind].f
//             climb, rect,          like KINDS[kind].climb / membership of RECT_KINDS
//             tints: ['#rrggbb'],   instance tints the arena may pick from (white = the model's own colours)
//             count,                how many the arena should scatter at 'high' (use ~65 % at 'low')
//             geo() }               builds the merged vertex-coloured BufferGeometry (base on y = 0) exactly like KINDS[kind].geo(); caller owns / disposes it
//   Merge:  for (const d of getSeasonalPropDefs(season)) { KINDS[d.kind] = d; PROPS[d.kind] = { n: d.n, r: d.r, h: d.h }; }  then place(d.kind, ...) as for any prop.
//
//   decorateArena(A, season, { quality }) -> { dispose() }    seasonal decorations for ANY arena result of buildPropHuntArena (or a later stage): string lights along the fence,
//     corner trees / flags, a few scenery pieces on free floor. Solid scenery gets a collider in A.colliders (never a propSpot, nothing in the hunter cage, nothing on a spawn). Added to A.group,
//     and A.dispose() is wrapped so it frees them too. Uses A.colliders to stay off props/walls.
import * as THREE from 'three';
import { seasonBudget } from '../../game/seasons.js';
import * as G from '../../game/seasonGeo.js';

const merge2 = (a, b) => G.merge([a, b]);
const def = (kind, n, r, h, f, geo, extra = {}) => Object.assign({ kind, n, r, h, f, climb: false, rect: false, tints: ['#ffffff'], count: 3, geo }, extra);
const T = {
  gift: () => def('sx_gift', 'Gift Box', .42, .85, [.8, .8, .8], () => G.giftBox('#d32f2f', '#ffd54a', 1.1), { rect: true, climb: true, tints: ['#ffffff', '#ffd9d9', '#d9ffe3', '#d9e6ff'], count: 5 }),
  snowman: () => def('sx_snowman', 'Snowman', .45, 1.9, [.9, .9, 1.9], () => G.snowman(1), { count: 3 }),
  tree: () => def('sx_tree', 'Small Tree', .5, 1.8, [1, 1, 1.8], () => merge2(G.xmasTree(1.8), G.treeGlow(1.8)), { count: 3 }),
  cane: () => def('sx_cane', 'Candy Cane', .22, 1.4, [.5, .5, 1.4], () => G.candyCane(1.5), { count: 4 }),
  nygift: () => def('sx_gift_gold', 'Gold Gift', .42, .85, [.8, .8, .8], () => G.giftBox('#ffd54a', '#ffffff', 1.1), { rect: true, climb: true, count: 4 }),
  mound: () => def('sx_snowpile', 'Snow Pile', .6, .4, [1.2, 1.2, .4], () => G.snowMound(1.1), { climb: true, count: 5 }),
  balloon: () => def('sx_heartballoon', 'Heart Balloon', .4, 1.9, [.8, .5, 1.9], () => G.heartBalloon('#ff4d79', 1.2), { count: 4 }),
  rose: () => def('sx_rosebush', 'Rose Bush', .6, .9, [1.1, 1.1, .9], () => G.roseBush(1), { count: 4 }),
  egg: () => def('sx_egg', 'Giant Egg', .38, 1.0, [.7, .7, 1.0], () => G.egg('#c9a7ff', '#ffe36e', 1.15), { tints: ['#ffffff', '#ffd6e8', '#d6f5ff', '#e6ffd6'], count: 5 }),
  flowers: () => def('sx_flowers', 'Flower Patch', .6, .5, [1.1, 1.1, .5], () => G.flowerPatch('#ffb3d1', 1.2), { tints: ['#ffffff', '#ffe6f0', '#efe6ff'], count: 4 }),
  ball: () => def('sx_beachball', 'Beach Ball', .34, .65, [.65, .65, .65], () => G.beachBall(.33), { count: 4 }),
  cooler: () => def('sx_cooler', 'Cooler', .5, .6, [.85, .55, .6], () => G.cooler(1), { rect: true, climb: true, tints: ['#ffffff', '#d9e6ff', '#d9ffe3'], count: 3 }),
  umbrella: () => def('sx_umbrella', 'Beach Umbrella', .9, 2.3, [2.1, 2.1, 2.3], () => G.umbrella(1), { count: 2 }),
  sunflower: () => def('sx_sunflower', 'Sunflower', .3, 1.4, [.5, .5, 1.4], () => G.sunflower(1.2), { count: 4 }),
  flag: () => def('sx_flag', 'Flag Pole', .22, 3.0, [.6, 1.1, 3.0], () => G.flagPole(), { count: 2 }),
  pumpkin: () => def('sx_pumpkin', 'Pumpkin', .42, .75, [.9, .9, .75], () => G.pumpkin('#e8731a', .75, 3), { climb: true, tints: ['#ffffff', '#ffe0b8', '#ffd0a0'], count: 6 }),
  jack: () => def('sx_jack', 'Jack-o-Lantern', .42, .75, [.9, .9, .75], () => merge2(G.pumpkin('#f08a24', .75, 4), G.jackFace(.75)), { climb: true, count: 4 }),
  tomb: () => def('sx_tombstone', 'Tombstone', .45, 1.1, [.9, .35, 1.1], () => G.tombstone(.8, 1.05, 2), { rect: true, count: 4 }),
  cauldron: () => def('sx_cauldron', 'Witch Cauldron', .6, .95, [1.2, 1.2, .95], () => G.cauldron(1), { count: 2 }),
  hay: () => def('sx_haybale', 'Hay Bale', .7, .65, [1.1, .65, .65], () => G.hayBale(1), { rect: true, climb: true, count: 4 }),
  corn: () => def('sx_corn', 'Corn Stalk', .3, 1.9, [.6, .6, 1.9], () => G.cornStalk(1), { count: 4 }),
  leaves: () => def('sx_leafpile', 'Leaf Pile', .6, .35, [1.1, 1.1, .35], () => G.leafPile(1.2), { climb: true, count: 5 }),
  fpumpkin: () => def('sx_pumpkin', 'Harvest Pumpkin', .42, .7, [.9, .9, .7], () => G.pumpkin('#e8731a', .7, 5), { climb: true, tints: ['#ffffff', '#fff1c8', '#ffe0a8'], count: 6 }),
};
const BY = { christmas: ['gift', 'snowman', 'tree', 'cane'], newyear: ['nygift', 'tree', 'mound'], winter: ['snowman', 'mound', 'tree'], valentine: ['balloon', 'rose', 'gift'], easter: ['egg', 'flowers', 'gift'], july4: ['ball', 'cooler', 'flag'], summer: ['ball', 'umbrella', 'cooler', 'sunflower'], halloween: ['pumpkin', 'jack', 'tomb', 'cauldron'], thanksgiving: ['fpumpkin', 'hay', 'corn', 'leaves'] };

/** Extra hider props for an event. season = event record from getActiveSeason() (an id string also works). [] when no event. */
export function getSeasonalPropDefs(season) {
  const id = typeof season === 'string' ? season : (season && season.active ? season.id : null); const ids = id ? BY[id] : null; if (!ids) return [];
  const seen = new Set(), out = []; for (const k of ids) { const d = T[k](); if (seen.has(d.kind)) continue; seen.add(d.kind); out.push(d); } return out;
}

/** Add seasonal decorations to any arena result of buildPropHuntArena. Returns { dispose(), group }. A.dispose() is wrapped to free them too. */
export function decorateArena(A, season, { quality = 'high' } = {}) {
  const none = { dispose() {} }; if (!A || !A.group || !season || !season.active) return none;
  const B = seasonBudget(quality), R = G.rng(4242 + season.id.length), ox = A.center ? A.center.x : 0, oz = A.center ? A.center.z : 0, HALF = A.bounds ? Math.max(4, Math.min(A.center ? A.center.x - A.bounds.min.x : 30, A.center ? A.bounds.max.x - A.center.x : 30, A.center ? A.center.z - A.bounds.min.z : 30, A.center ? A.bounds.max.z - A.center.z : 30)) : 30, local = []; // the stage's own size (56 m stages are +-28)
  for (const c of A.colliders || []) local.push([c.x0 - ox, c.x1 - ox, c.z0 - oz, c.z1 - oz]);
  const free = (x, z, r) => { for (const sp of spawns) if (Math.hypot(x + ox - sp.x, z + oz - sp.z) < 2.2 + r) return false; if (Math.abs(x) > HALF - r - .2 || Math.abs(z) > HALF - r - .2) return false; if (x > -6.6 - r && x < 6.6 + r && z < -21 + r) return false; for (const b of local) if (x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r) return false; return true; };
  const mSolid = new THREE.MeshLambertMaterial({ vertexColors: true }), mGlow = new THREE.MeshBasicMaterial({ vertexColors: true }), mBulb = new THREE.MeshBasicMaterial({ color: 0xffffff }); const geos = [], meshes = [];
  const grp = new THREE.Group(); grp.name = 'arena-season'; const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const mat4 = (x, y, z, ry = 0, s = 1) => _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, ry), _s.set(s, s, s)).clone();
  // solid scenery gets an arena collider (same record format as the arena's own colliders; low things get h = top so they can be climbed, never walked through).
  // Bulbs (string lights) and the glow / jack-face overlays get none. If the arena colliders were already registered in the town grid, the new ones are added there too.
  const oy = A.center ? A.center.y : 0, added = [], handles = [];
  const spawns = [...(A.hiderSpawns || []), A.hunterSpawn].filter(Boolean);
  const addCol = (geo, m) => { if (!geo.boundingBox) geo.computeBoundingBox(); const bb = geo.boundingBox, el = m.elements; const sx = Math.hypot(el[0], el[1], el[2]), sy = Math.hypot(el[4], el[5], el[6]), sz = Math.hypot(el[8], el[9], el[10]);
    const x = el[12] + ox, z = el[14] + oz; let rx = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)) * sx, rz = Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z)) * sz; if (Math.abs(el[2]) > 1e-4 || Math.abs(el[8]) > 1e-4) rx = rz = Math.max(rx, rz);
    const hx = Math.max(.12, rx * .9), hz = Math.max(.12, rz * .9), top = Math.max(.3, bb.max.y * sy);
    const c = { min: new THREE.Vector3(x - hx, oy, z - hz), max: new THREE.Vector3(x + hx, oy + top, z + hz), x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top, tag: 'season', active: true }; if (top <= 1.05) c.h = top;
    A.colliders.push(c); added.push(c); if (A.col && A.col.add) { try { handles.push(A.col.add(c.x0, c.x1, c.z0, c.z1, c.tag, true, c.h)); } catch (e) { /* grid */ } } };
  const inst = (geo, mat, list, colors, solid = mat !== mGlow && mat !== mBulb) => { if (!list.length) return; if (solid) for (const m of list) addCol(geo, m); geos.push(geo); const im = new THREE.InstancedMesh(geo, mat, list.length); for (let i = 0; i < list.length; i++) { im.setMatrixAt(i, list[i]); if (colors) im.setColorAt(i, colors[i]); } im.frustumCulled = false; grp.add(im); meshes.push(im); };
  const spots = (n, r) => { const out = []; for (let t = 0; t < n * 30 && out.length < n; t++) { const x = (R() - .5) * 2 * (HALF - 1.5), z = (R() - .5) * 2 * (HALF - 1.5); if (free(x, z, r)) { local.push([x - r, x + r, z - r, z + r]); out.push([x, z]); } } return out; };
  // string lights along the inside of the fence (y = 5.4, gently sagging between posts every 3 m)
  { const pal = season.id === 'winter' ? ['#e8f3ff', '#bfe3ff'] : season.pal, step = B.low ? 3 : 1.5, bm = [], bc = [], c = new THREE.Color(); let k = 0; const H = HALF - .35;
    for (const side of [0, 1, 2, 3]) for (let u = -H; u <= H; u += step) { const sag = Math.sin(((u + H) % 3) / 3 * Math.PI) * .25, y = 5.35 - sag; const x = side < 2 ? u : (side === 2 ? -H : H), z = side < 2 ? (side === 0 ? -H : H) : u; if (side === 0 && Math.abs(u) < 5.5) continue; bm.push(mat4(x, y, z, 0, 1)); bc.push(c.clone().set(pal[(k++) % pal.length])); }
    inst(G.bulbGeo(.1), mBulb, bm, bc); }
  const sc = B.scatter, S = (g, n, r, sMin, sMax, glowGeo) => { const list = spots(Math.max(1, Math.round(n * sc)), r).map(([x, z]) => mat4(x, 0, z, R() * 6.28, sMin + R() * (sMax - sMin))); inst(g, mSolid, list); if (glowGeo) inst(glowGeo, mGlow, list); };
  const CX = HALF - 2.5, CZ0 = -HALF + 12.5, CZ1 = HALF - 2.5; const corners = [[-CX, CZ0], [CX, CZ0], [-CX, CZ1], [CX, CZ1]]; const cornerList = (s = 1) => corners.filter(([x, z]) => free(x, z, 1.2)).map(([x, z]) => mat4(x, 0, z, R() * 6.28, s));
  const id = season.id;
  if (id === 'christmas' || id === 'newyear') { const cl = cornerList(1); inst(G.xmasTree(3.2), mSolid, cl); inst(G.treeGlow(3.2), mGlow, cl); S(G.giftBox('#d32f2f', '#ffd54a', 1), 4, .7, .9, 1.4); S(G.giftBox('#1f8a4c', '#d32f2f', 1), 3, .7, .9, 1.3); if (id === 'christmas') S(G.snowman(1), 2, .8, .9, 1.2); }
  else if (id === 'winter') { S(G.snowman(1), 3, .8, .9, 1.3); S(G.snowMound(1), 8, .9, .8, 1.6); }
  else if (id === 'valentine') { for (const c of ['#ff4d79', '#ff9ec0']) S(G.heartBalloon(c, 1.2), 3, .5, .9, 1.3); S(G.roseBush(1), 4, .9, .8, 1.2); }
  else if (id === 'easter') { S(G.egg('#c9a7ff', '#ffe36e', 1.2), 4, .45, .9, 1.4); S(G.egg('#ffb3d1', '#9be7a8', 1.2), 4, .45, .9, 1.4); S(G.flowerPatch('#ffb3d1', 1.2), 6, .8, .9, 1.3); }
  else if (id === 'july4') { const cl = cornerList(1); inst(G.flagPole(), mSolid, cl); S(G.beachBall(.32), 3, .4, 1, 1.4); }
  else if (id === 'summer') { S(G.umbrella(1), 2, 1.2, .9, 1.1); S(G.sunflower(1), 8, .4, .9, 1.4); S(G.beachBall(.32), 3, .4, 1, 1.4); }
  else if (id === 'halloween') { S(G.pumpkin('#e8731a', .7, 3), 6, .6, .8, 1.5); const jl = spots(Math.max(1, Math.round(4 * sc)), .6).map(([x, z]) => mat4(x, 0, z, R() * 6.28, 1)); inst(G.pumpkin('#f08a24', .7, 4), mSolid, jl); inst(G.jackFace(.7), mGlow, jl); S(G.tombstone(.8, 1.05, 2), 5, .6, .8, 1.3); S(G.cauldron(1), 1, .7, 1, 1); }
  else if (id === 'thanksgiving') { S(G.pumpkin('#e8731a', .6, 5), 6, .6, .8, 1.5); S(G.hayBale(1), 3, .9, 1, 1); S(G.cornStalk(1), 6, .4, .9, 1.3); S(G.leafPile(1.3), 6, .8, 1, 1); }
  A.group.add(grp); let dead = false; const prev = A.dispose;
  function dispose() { if (dead) return; dead = true; for (const c of added) { c.active = false; const i = A.colliders.indexOf(c); if (i >= 0) A.colliders.splice(i, 1); } for (const h of handles) { try { A.col.set(h, false); } catch (e) { /* grid */ } } try { if (grp.parent) grp.parent.remove(grp); } catch (e) { /* gl */ } for (const m of meshes) { try { m.dispose(); } catch (e) { /* gl */ } } for (const g of geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of [mSolid, mGlow, mBulb]) { try { m.dispose(); } catch (e) { /* gl */ } } grp.clear(); }
  A.dispose = function () { dispose(); return prev && prev.apply(A, arguments); };
  return { dispose, group: grp, colliders: added };
}

export { getSeasonalCosmetics } from '../../game/seasons.js';
