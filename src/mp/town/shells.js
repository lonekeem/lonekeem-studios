// AQG-93: every closed building in the open world can be entered.
// A "shell" keeps the building's existing outside look (instanced houses, merged facades, zone meshes) and adds:
//   - wall colliders with a doorway gap (the old solid block collider is switched off), a hinged door on the Doors hand prompt,
//   - furniture colliders, sittable chairs / couches / benches, sleepable beds and lootable containers (cheap data, built once),
//   - a simple furnished interior (floor, inner walls, ceiling, lamps, furniture) that is only BUILT when you come near and only
//     DRAWN while you are inside or standing at its doorway. Far interiors are disposed so long sessions stay light on phones.
//   - a doorway hole: the outside wall is discarded in an oriented box at the door (indoor.js uHole*) so you can see / walk in.
import * as THREE from 'three';
import { cullTreesRect } from './treeclear.js';
import { Builder, boxGeo, mulberry } from './kit.js';
import { addSeat } from './rest.js';
import { setHoles } from './indoor.js';

const H_DOOR = 2.15;
const FURN = { // [w, h, d, material, colour]
  fridge: [.8, 1.8, .75, 'metal', '#d7d9d2'], counter: [1.7, .9, .6, 'plank', '#8d7a5e'], wardrobe: [1.3, 2.0, .6, 'plank', '#7b6247'], nightstand: [.5, .55, .45, 'plank', '#6e5a43'], cabinet: [1.4, .95, .5, 'plank', '#85705a'],
  shelf: [1.8, 1.9, .45, 'metal', '#8c9298'], crate: [.9, .7, .9, 'plank', '#9b8460'], toolbox: [.75, .55, .42, 'rust', '#b0553a'], register: [1.8, 1.0, .7, 'plank', '#6c5a49'], washer: [.8, .95, .7, 'metal', '#e4e6e2'],
  bed: [1.6, .5, 2.0, 'fabric', '#8a7468'], couch: [2.0, .5, .9, 'fabric', '#6d5f55'], chair: [.42, .46, .42, 'plank', '#7a6550'], table: [1.3, .75, .85, 'plank', '#8b7458'], tv: [1.2, .55, .35, 'dark', '#2a2c30'], desk: [1.2, .75, .6, 'plank', '#7d6a50'],
  hay: [1.2, .8, .8, 'fabric', '#cfae5a'], bench: [1.6, .45, .45, 'plank', '#7a6248'], cot: [.9, .55, 2.0, 'fabric', '#dfe6e8'], bin: [.6, .9, .6, 'metal', '#5a7a6a'],
};
const LABEL = { fridge: 'Fridge', counter: 'Kitchen cupboard', wardrobe: 'Wardrobe', nightstand: 'Nightstand', cabinet: 'Cabinet', shelf: 'Shelves', crate: 'Crate', toolbox: 'Toolbox', register: 'Counter', desk: 'Desk', bin: 'Bin', washer: 'Washer' };
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// shared, NOT cut-away materials (door leaves, frames, lamps, window panes)
let SM = null;
function sharedMats() {
  if (SM) return SM;
  SM = {
    trim: new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: .9 }),
    door: new THREE.MeshStandardMaterial({ color: '#7c6446', roughness: .85 }),
    knob: new THREE.MeshStandardMaterial({ color: '#c9b05a', roughness: .35, metalness: .7 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#f3e2bf', emissive: '#ffd19a', emissiveIntensity: 2.4, roughness: .4 }),
    shade: new THREE.MeshStandardMaterial({ color: '#cbb898', roughness: .7 }),
    win: new THREE.MeshStandardMaterial({ color: '#a9c8d8', emissive: '#bcdcf0', emissiveIntensity: .55, roughness: .2, metalness: .1 }),
    lid: new THREE.MeshStandardMaterial({ color: '#6a5640', roughness: .9 }),
    lidM: new THREE.MeshStandardMaterial({ color: '#bfc1ba', roughness: .5, metalness: .4 }),
    wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0 }), // smooth painted plaster (no streaky dirt map indoors)
  };
  for (const k in SM) SM[k].userData.shared = true;
  return SM;
}
const _gc = new Map();
function sharedBox(w, h, d) { const k = w.toFixed(2) + 'x' + h.toFixed(2) + 'x' + d.toFixed(2); let g = _gc.get(k); if (!g) { g = new THREE.BoxGeometry(w, h, d); _gc.set(k, g); } return g; }

function mkFrame(s) {
  const th = s.th, cs = Math.cos(th), sn = Math.sin(th);
  s.toW = (lx, lz) => [s.cx + lx * cs + lz * sn, s.cz - lx * sn + lz * cs];
  s.m4 = new THREE.Matrix4().compose(new THREE.Vector3(s.cx, s.y, s.cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), th), new THREE.Vector3(1, 1, 1));
  s.axis = Math.abs(Math.sin(2 * th)) < .02;
}
function wrect(s, x0, x1, z0, z1) { const a = s.toW(x0, z0), b = s.toW(x1, z1), c = s.toW(x0, z1), d = s.toW(x1, z0); const xs = [a[0], b[0], c[0], d[0]], zs = [a[1], b[1], c[1], d[1]]; return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; }
function addColL(W, s, x0, x1, z0, z1, tag) {
  if (x1 - x0 < .02 || z1 - z0 < .02) return;
  if (s.axis) { const r = wrect(s, x0, x1, z0, z1); s.cols.push(W.col.add(r[0], r[1], r[2], r[3], tag, true)); return; }
  // rotated shells: a chain of small squares along the long side (AABB colliders only)
  const along = (x1 - x0) > (z1 - z0); const L = along ? x1 - x0 : z1 - z0, t = along ? z1 - z0 : x1 - x0; const n = Math.max(1, Math.ceil(L / Math.max(.3, t)));
  for (let i = 0; i < n; i++) { const u0 = (along ? x0 : z0) + L * i / n, u1 = (along ? x0 : z0) + L * (i + 1) / n; const r = along ? wrect(s, u0, u1, z0, z1) : wrect(s, x0, x1, u0, u1); const cx = (r[0] + r[1]) / 2, cz = (r[2] + r[3]) / 2, hh = Math.max(t, (u1 - u0)) * .5; s.cols.push(W.col.add(cx - hh, cx + hh, cz - hh, cz + hh, tag, true)); }
}

// ---------- registration ----------
/** o: { id, kind, cx, cz, w, d, th (yaw, local +z = front/door), y, h (ceiling), door: { x, w }, name, wins: [{ f: 'f'|'b'|'l'|'r', u, y0, y1, w }], solid: [x0,x1,z0,z1] (old block collider rect), noFurn } */
export function registerShell(W, o) {
  if (!W) return null;
  W.shells = W.shells || []; W._shellIds = W._shellIds || new Set();
  if (W._shellIds.has(o.id)) return W.shells.find(s => s.id === o.id) || null;
  W._shellIds.add(o.id);
  const s = Object.assign({ y: 0, h: 2.8, door: { x: 0, w: 1.05 }, kind: 'house' }, o);
  s.door = Object.assign({ x: 0, w: 1.05 }, o.door || {}); s.hw = s.w / 2; s.hd = s.d / 2; s.h = Math.max(2.0, Math.min(s.h, 4.6));
  mkFrame(s);
  const r = wrect(s, -s.hw, s.hw, -s.hd, s.hd); s.rect = { x0: r[0], x1: r[1], z0: r[2], z1: r[3] };
  s.cols = []; s.doors = []; s.containers = []; s.Hh = s.h; s.built = false; s.grp = null; s.shell = true;
  s.cfg = { id: s.id, cx: s.cx, cz: s.cz, w: s.w, d: s.d };
  if (!s.label) s.label = ({ house: 'House', shop: 'Shop', store: 'General Store', diner: 'Diner', laundry: 'Laundromat', barber: 'Barber Shop', office: 'Office', police: 'Police Station', hall: 'Town Hall', hospital: 'Quiet Falls General', warehouse: 'Freight Warehouse', works: 'Cinder Works', fire: 'Fire Station 1', barn: 'Barn', kiosk: 'Gas Kiosk', shed: 'Shed', guest: 'Guest House', shack: 'Sugar Shack' })[s.kind] || 'Building';
  W.shells.push(s);
  if (W._shellsReady) finalizeOne(W, s); else (W._shellQ || (W._shellQ = [])).push(s);
  return s;
}

function killSolid(W, s) {
  const R = s.solid || [s.rect.x0, s.rect.x1, s.rect.z0, s.rect.z1]; const col = W.col; const C = col.cell; const tol = .45; const seen = new Set();
  for (let i = Math.floor((R[0] - 1) / C); i <= Math.floor((R[1] + 1) / C); i++) for (let j = Math.floor((R[2] - 1) / C); j <= Math.floor((R[3] + 1) / C); j++) {
    const L = col.g.get(col.key(i, j)); if (!L) continue;
    for (const c of L) { if (seen.has(c) || !c.active) continue; seen.add(c); if (s.cols.includes(c)) continue;
      const within = c.x0 > R[0] - tol && c.x1 < R[1] + tol && c.z0 > R[2] - tol && c.z1 < R[3] + tol; const big = (c.x1 - c.x0) * (c.z1 - c.z0) > (R[1] - R[0]) * (R[3] - R[2]) * .55;
      if (within && big) col.set(c, false); }
  }
}

function finalizeOne(W, s) {
  killSolid(W, s);
  const { hw, hd } = s, T = .3, dx = s.door.x, dw = s.door.w;
  // perimeter walls (inside the old footprint) with a doorway gap in the front wall
  addColL(W, s, -hw, hw, -hd, -hd + T, 'wall'); addColL(W, s, -hw, -hw + T, -hd, hd, 'wall'); addColL(W, s, hw - T, hw, -hd, hd, 'wall');
  addColL(W, s, -hw, dx - dw / 2, hd - T, hd, 'wall'); addColL(W, s, dx + dw / 2, hw, hd - T, hd, 'wall');
  // hinged door (closed, unlocked) on the Doors hand prompt
  const SMM = sharedMats(); const dyn = new THREE.Group(); dyn.position.set(s.cx, s.y, s.cz); dyn.rotation.y = s.th; s.dyn = dyn;
  { const id = s.id + ':front'; const pivot = new THREE.Group(); pivot.position.set(dx - dw / 2, 0, hd - .14); dyn.add(pivot);
    const panel = new THREE.Mesh(sharedBox(dw - .05, 2.08, .06), SMM.door); panel.position.set(dw / 2, 1.06, 0); panel.castShadow = true; pivot.add(panel);
    const knob = new THREE.Mesh(sharedBox(.07, .07, .1), SMM.knob); knob.position.set(dw - .16, 1.0, 0); pivot.add(knob);
    const r = wrect(s, dx - dw / 2, dx + dw / 2, hd - .22, hd - .06); const cc = W.col.add(r[0], r[1], r[2], r[3], 'door:' + id, true); const wp = s.toW(dx, hd - .14);
    const D = { id, bid: s.id, name: 'front', pivot, swing: 1, ww: dw, locked: false, open: 0, target: 0, state: 'closed', installed: true, col: cc, x: wp[0], z: wp[1], ang: s.th, hp: 3, panel, side: 1, shell: s, interior: () => 0 };
    W.doors.push(D); s.doors.push(D); }
  // doorway hole (world-space oriented box) + outward normal
  { const c = s.toW(dx, hd); s.hole = { x: c[0], y: s.y + (.21 + H_DOOR) / 2, z: c[1], th: s.th, hx: dw / 2 - .005, hy: (H_DOOR - .21) / 2, hz: .34 }; s.doorP = c; s.doorN = [Math.sin(s.th), Math.cos(s.th)]; }
  // window spots (safehouse boards use bd.wins)
  s.wins = []; for (const w of s.winSpots || []) { const p = winWorld(s, w); if (p) s.wins.push(Object.assign({ k: 'w' + s.wins.length }, p)); }
  // furniture plan (colliders, seats, containers now; meshes later)
  s.plan = s.noFurn ? [] : planFurniture(s);
  for (const it of s.plan) registerItem(W, s, it);
  s.lampPos = lampSpots(s).map(([lx, lz]) => { const p = s.toW(lx, lz); return [p[0], s.y + s.h - .25, p[1]]; });
  W.buildings.push(s);
  // spatial grid
  const G = W._shellGrid || (W._shellGrid = new Map()); const C = 32; for (let i = Math.floor(s.rect.x0 / C); i <= Math.floor(s.rect.x1 / C); i++) for (let j = Math.floor(s.rect.z0 / C); j <= Math.floor(s.rect.z1 / C); j++) { const k = i * 4096 + j; (G.get(k) || G.set(k, []).get(k)).push(s); }
  try { cullTreesRect(W, s.rect); } catch (e) { /* AQG-98 tree clear */ }
}

function winWorld(s, w) { const { hw, hd } = s; let lx, lz, nx, nz; if (w.f === 'f') { lx = w.u; lz = hd - .11; nx = 0; nz = 1; } else if (w.f === 'b') { lx = w.u; lz = -hd + .11; nx = 0; nz = -1; } else if (w.f === 'l') { lx = -hw + .11; lz = w.u; nx = -1; nz = 0; } else { lx = hw - .11; lz = w.u; nx = 1; nz = 0; }
  const p = s.toW(lx, lz), q = s.toW(lx + nx, lz + nz); return { x: p[0], z: p[1], nx: q[0] - p[0], nz: q[1] - p[1], w: w.w || 1.2, y0: w.y0 != null ? w.y0 : .95, y1: w.y1 != null ? w.y1 : 2.1, T: .22 }; }

/** Call once after the town statics are placed (map hooks, loot). Shells registered later (streamed zones) finalize right away. */
export function finalizeShells(W) { W._shellsReady = true; const Q = W._shellQ || []; W._shellQ = []; for (const s of Q) finalizeOne(W, s);
  W.shellAt = (x, z, pad = 0) => { const G = W._shellGrid; if (!G) return null; const C = 32; const L = G.get(Math.floor(x / C) * 4096 + Math.floor(z / C)); if (!L) return null; for (const s of L) { const r = s.rect; if (x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad) return s; } return null; };
  return (W.shells || []).length; }

// ---------- furniture planning ----------
function planFurniture(s) {
  const { hw, hd } = s, dx = s.door.x, k = s.kind, rr = mulberry(hashS(s.id)), L = [], side = dx >= 0 ? -1 : 1; // `side`: the half away from the door
  const add = (kind, lx, lz, fa = 0, table = null, label = null) => L.push({ kind, lx, lz, fa, table, label });
  const area = s.w * s.d;
  if (k === 'house') {
    add('bed', hw - 1.15, -hd + 1.35, 0); add('fridge', -hw + .78, -hd + .75, 0, 'kitchen'); add('counter', -hw + 2.3, -hd + .66, 0, 'kitchen');
    add('couch', side * (hw - 1.5), hd - .8, 2); add('table', -hw * .45, -.55, 0); add('chair', -hw * .45 - 1.0, -.55, 1); add('chair', -hw * .45 + 1.0, -.55, 3);
    add('tv', side * (hw - 1.5), hd - 2.75, 0); add('nightstand', hw - 2.4, -hd + .6, 0, 'bedroom'); add('wardrobe', hw - 3.6, -hd + .68, 0, 'bedroom');
    add('cabinet', side * (hw - .6), .2, side > 0 ? 3 : 1, 'living'); add('cabinet', -side * (hw - .6), .9, side > 0 ? 1 : 3, 'living');
    if (rr() < .5) add('toolbox', -side * (hw - .6), -.4, side > 0 ? 1 : 3, 'garage');
  } else if (k === 'diner') {
    add('register', 0, -hd + 1.0, 0, 'store', 'Counter'); add('fridge', hw - .8, -hd + .75, 0, 'kitchen'); add('counter', -hw + 1.2, -hd + .66, 0, 'kitchen');
    for (let x = -hw + 1.6; x < hw - 1.2; x += 2.6) for (const z of [-hd * .05, hd * .45]) { add('table', x, z, 0); add('chair', x, z - .8, 0); add('chair', x, z + .8, 2); }
  } else if (k === 'laundry') {
    for (let x = -hw + .8; x < hw - .6; x += .95) add('washer', x, -hd + .7, 0, x < 0 ? 'living' : null, 'Washer');
    add('bench', side * (hw - .55), hd * .1, side > 0 ? 3 : 1); add('table', -side * (hw - 1.1), 0, 1); add('register', side * (hw - 1.3), hd - 1.7, side > 0 ? 3 : 1, 'store', 'Counter');
  } else if (k === 'barber') {
    for (let x = -hw + 1.3; x < hw - 1; x += 1.8) add('chair', x, -hd + 1.3, 2); add('bench', side * (hw - .55), hd * .2, side > 0 ? 3 : 1); add('cabinet', 0, -hd + .6, 0, 'bedroom', 'Cabinet'); add('register', side * (hw - 1.3), hd - 1.8, side > 0 ? 3 : 1, 'store', 'Counter');
  } else if (k === 'office' || k === 'police' || k === 'hall') {
    const n = Math.max(1, Math.floor((s.w - 2) / 3)); for (let i = 0; i < n; i++) { const x = -hw + 1.6 + i * ((s.w - 3.2) / Math.max(1, n - 1 || 1)); if (Math.abs(x - dx) < 1.2) continue; add('desk', x, -hd * .25, 0, i % 2 ? 'living' : null, 'Desk'); add('chair', x, -hd * .25 - .7, 0); }
    add('cabinet', -hw + 1.0, -hd + .6, 0, 'bedroom', 'File cabinet'); add('cabinet', hw - 1.0, -hd + .6, 0, 'living', 'File cabinet');
    if (s.d > 7) { add('couch', side * (hw - 1.5), hd - .75, 2); add('table', side * (hw - 1.5), hd - 2.1, 0); }
    if (k === 'hall') for (let x = -hw + 2; x < hw - 2; x += 3) { if (Math.abs(x - dx) < 1.6) continue; add('bench', x, hd * .35, 2); }
  } else if (k === 'hospital') {
    for (let x = -hw + 1.2; x < hw - 1; x += 2.3) { add('cot', x, -hd + 1.35, 0); }
    add('cabinet', -hw + 1, hd - 1.2, 1, 'supply', 'Supply cabinet'); add('cabinet', hw - 1, hd - 1.2, 3, 'supply', 'Supply cabinet'); add('desk', side * 3, hd - 2.4, 0, 'living', 'Desk'); add('chair', side * 3, hd - 3.1, 0);
    for (let x = -hw + 4; x < hw - 4; x += 3) { if (Math.abs(x - dx) < 1.6 || Math.abs(x - side * 3) < 1.6) continue; add('bench', x, hd * .05, 2); }
  } else if (k === 'warehouse' || k === 'barn' || k === 'works' || k === 'fire') {
    const barn = k === 'barn';
    for (let x = -hw + 1.4; x < hw - 1.2; x += 2.6) { if (Math.abs(x - dx) < 1.8) continue; add(barn ? 'hay' : 'shelf', x, -hd + (barn ? .75 : .6), 0, barn ? null : (rr() < .5 ? 'stockroom' : null), 'Shelves'); }
    for (let i = 0; i < Math.min(6, Math.floor(area / 25)); i++) { const x = -hw + 1.2 + rr() * (s.w - 2.4), z = -hd + 2 + rr() * Math.max(.5, s.d - 4.5); add(barn ? 'hay' : 'crate', x, z, 0, !barn && i % 2 === 0 ? 'stockroom' : (barn && i === 0 ? 'shed' : null), 'Crate'); }
    add('toolbox', side * (hw - .55), hd * .2, side > 0 ? 3 : 1, 'garage'); add('table', -side * (hw - 1.2), hd * .25, 1); add('chair', -side * (hw - 2.05), hd * .25, side > 0 ? 3 : 1);
    if (k === 'fire') add('couch', side * (hw - 1.5), hd - .8, 2);
  } else if (k === 'kiosk') {
    add('register', side * (hw - 1.3), hd - 1.4, side > 0 ? 3 : 1, 'station', 'Counter'); add('shelf', -hw + .6, -hd * .2, 1, 'station', 'Shelves'); add('fridge', hw - .75, -hd + .75, 0, 'store', 'Cooler'); add('crate', -hw + .8, -hd + .8, 0, 'stockroom');
  } else if (k === 'shop' || k === 'store') {
    add('register', side * (hw - 1.4), hd - 1.7, side > 0 ? 3 : 1, 'store', 'Checkout counter');
    const xs = []; for (let x = -hw + 1.6; x < hw - 1.4; x += 2.4) xs.push(x);
    xs.forEach((x, i) => { add('shelf', x, -hd * .12, 0, i % 2 ? 'store' : null, 'Shelves'); });
    for (let x = -hw + 1.3; x < hw - 1; x += 2.3) add('shelf', x, -hd + .55, 0, rr() < .3 ? 'stockroom' : null, 'Shelves');
    add('crate', -side * (hw - .8), hd - 1.0, 0, 'stockroom');
  } else if (k === 'guest') { // AQG-98 farm guest house: four free beds along the back, couch, table (no loot: the farm shares, it is not looted)
    for (const x of [-hw + 1.15, -hw + 3.05, hw - 3.05, hw - 1.15]) add('bed', x, -hd + 1.36, 0);
    add('couch', side * (hw - 1.5), hd - .8, 2); add('table', -side * (hw - 1.6), .55, 0); add('chair', -side * (hw - 1.6) - .95, .55, 1); add('chair', -side * (hw - 1.6) + .95, .55, 3); add('nightstand', 0, -hd + .6, 0);
  } else if (k === 'shack') { // AQG-98 maple sugar shack: evaporator (counter), syrup shelves, wood crate, bench
    add('counter', 0, -hd + 1.1, 0, null, 'Evaporator'); add('shelf', -hw + .6, 0, 1, null, 'Syrup shelves'); add('crate', hw - .8, -hd + .8, 0, null, 'Firewood'); add('bench', hw - .55, hd * .2, 3);
  } else { // shed / shack / hut / office bump
    add('crate', -hw + .8, -hd + .8, 0, 'shed', 'Crate'); add('toolbox', hw - .7, -hd + .6, 0, 'shed');
    if (s.w > 3.6 && s.d > 3) { add('table', hw * .35, hd * .05 - .2, 0); add('chair', hw * .35, hd * .05 - .95 , 0); }
    if (area > 20) add('shelf', -hw + .6, hd * .15, 1, 'shed', 'Shelves');
  }
  // keep a clear path from the door, inside the walls, and no overlaps
  const out = []; const boxes = []; const inX = hw - .32, inZ = hd - .32;
  for (const it of L) { const f = FURN[it.kind]; if (!f) continue; const rot = ((it.fa | 0) % 2 + 2) % 2 === 1; const sw = (rot ? f[2] : f[0]) / 2, sd = (rot ? f[0] : f[2]) / 2;
    const b = [it.lx - sw, it.lx + sw, it.lz - sd, it.lz + sd];
    if (b[0] < -inX || b[1] > inX || b[2] < -inZ || b[3] > inZ) continue;
    if (b[1] > dx - .85 && b[0] < dx + .85 && b[3] > hd - 2.4) continue; // door corridor
    if (boxes.some(o => b[0] < o[1] + .12 && b[1] > o[0] - .12 && b[2] < o[3] + .12 && b[3] > o[2] - .12)) continue;
    boxes.push(b); it.sw = sw; it.sd = sd; out.push(it); }
  return out;
}

function lampSpots(s) { const n = s.w * s.d > 140 ? 3 : s.w * s.d > 30 ? 2 : 1; if (n === 1) return [[0, 0]]; if (n === 2) return [[-s.w * .22, 0], [s.w * .22, 0]]; return [[-s.w * .3, 0], [0, 0], [s.w * .3, 0]]; }

function registerItem(W, s, it) {
  const f = FURN[it.kind]; const [fw, fh, fd] = f; const wp = s.toW(it.lx, it.lz); const ry = s.th + (it.fa || 0) * Math.PI / 2;
  const low = it.kind === 'chair' || it.kind === 'bench';
  if (!low) addColL(W, s, it.lx - it.sw, it.lx + it.sw, it.lz - it.sd, it.lz + it.sd, 'furn');
  const sid = s.id + ':' + it.kind + ':' + it.lx.toFixed(2) + ',' + it.lz.toFixed(2);
  if (it.kind === 'chair') addSeat(W, { id: sid, kind: 'chair', x: wp[0], z: wp[1], ry, slots: 1, back: -.16, sitY: s.y, hipY: s.y + fh + .04, reach: 1.4, b: s.id });
  else if (it.kind === 'couch' || it.kind === 'bench') addSeat(W, { id: sid, kind: it.kind === 'bench' ? 'bench' : 'couch', x: wp[0], z: wp[1], ry, slots: 2, slotGap: .55, back: it.kind === 'couch' ? -.12 : -.04, sitY: s.y, hipY: s.y + fh + .04, reach: 1.5, b: s.id });
  else if (it.kind === 'bed' || it.kind === 'cot') { const fa4 = ((it.fa | 0) % 4 + 4) % 4; const pl = fa4 === 0 ? s.toW(it.lx, it.lz - it.sd + .26) : fa4 === 2 ? s.toW(it.lx, it.lz + it.sd - .26) : fa4 === 1 ? s.toW(it.lx - it.sw + .26, it.lz) : s.toW(it.lx + it.sw - .26, it.lz);
    addSeat(W, { id: s.id + ':bed:' + it.lx.toFixed(2) + ',' + it.lz.toFixed(2), kind: 'bed', x: wp[0], z: wp[1], ry, slots: 1, back: 0, sitY: s.y, hipY: s.y + fh + .04, lieY: s.y + fh + .06, sleepRy: ry, pillow: { x: pl[0], z: pl[1] }, reach: 1.75, b: s.id }); }
  if (it.table) {
    const SMM = sharedMats(); const id = s.id + ':' + it.kind + ':' + s.containers.length; const g = new THREE.Group(); g.position.set(it.lx, 0, it.lz); g.rotation.y = (it.fa || 0) * Math.PI / 2; s.dyn.add(g);
    const lid = new THREE.Group(); lid.position.set(-fw / 2, 0, fd / 2 + .01); g.add(lid); const pm = new THREE.Mesh(sharedBox(fw - .04, fh * .86, .04), it.kind === 'fridge' || it.kind === 'washer' ? SMM.lidM : SMM.lid); pm.position.set(fw / 2, fh * .5, .02); lid.add(pm);
    const fx = Math.sin(ry), fz = Math.cos(ry); const Cn = { id, table: it.table, label: it.label || LABEL[it.kind] || 'Container', x: wp[0], z: wp[1], fx, fz, reach: Math.max(fw, fd) / 2 + 1.0, looted: false, lid, open: 0, bid: s.id, kind: it.kind };
    W.containers.push(Cn); s.containers.push(Cn);
  }
}

// ---------- lazy interior mesh ----------
function buildInterior(W, s) {
  const B = new Builder(), BU = new Builder(); const { hw, hd, h } = s, dx = s.door.x, dw = s.door.w, Ti = .14, e = .04; // inner walls sit just inside the outer shell
  const lbox = (BB, mat, x0, x1, y0, y1, z0, z1, color, scale = 2) => { if (x1 - x0 < .004 || y1 - y0 < .004 || z1 - z0 < .004) return; const g = boxGeo(x1 - x0, y1 - y0, z1 - z0, scale); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); BB.addGeo(mat, g, s.m4, color); };
  const P = (x0, x1, y0, y1, z0, z1, c) => lbox(B, 'plaster', x0, x1, y0, y1, z0, z1, c || s.wall || '#d8cfb8');
  const floorC = s.floor || ({ house: '#a08c70', shop: '#8a8578', store: '#8a8578', diner: '#8f6f58', laundry: '#9aa2a6', barber: '#7a7068', office: '#8c8274', police: '#7d8288', hall: '#94826c', hospital: '#b9bdb8', warehouse: '#8d8a82', works: '#7d7a72', fire: '#8a8780', barn: '#7a6448', kiosk: '#8a8578' }[s.kind] || '#8d7a5e');
  lbox(B, 'floor', -hw + e, hw - e, 0, .06, -hd + e, hd - e, floorC, 2);
  // inner walls (front has the doorway), ceiling
  P(-hw + e, hw - e, 0, h, -hd + e, -hd + e + Ti); P(-hw + e, -hw + e + Ti, 0, h, -hd + e, hd - e); P(hw - e - Ti, hw - e, 0, h, -hd + e, hd - e);
  P(-hw + e, dx - dw / 2, 0, h, hd - e - Ti, hd - e); P(dx + dw / 2, hw - e, 0, h, hd - e - Ti, hd - e); P(dx - dw / 2, dx + dw / 2, H_DOOR + .1, h, hd - e - Ti, hd - e);
  lbox(B, 'plaster', -hw + e, hw - e, h - .02, h + .06, -hd + e, hd - e, s.ceil || '#efe6d6');
  // skirting so walls meet the floor
  lbox(B, 'trim', -hw + e + Ti, hw - e - Ti, .06, .16, -hd + e + Ti, -hd + e + Ti + .03, '#5a4a3a', 1);
  // doorway frame + reveal (not cut by the hole), plus a threshold
  const fr = (x0, x1, y0, y1, z0, z1) => lbox(BU, 'trim', x0, x1, y0, y1, z0, z1, '#ffffff', 1);
  fr(dx - dw / 2 - .08, dx - dw / 2, 0, H_DOOR + .08, hd - e - Ti - .02, hd + .07); fr(dx + dw / 2, dx + dw / 2 + .08, 0, H_DOOR + .08, hd - e - Ti - .02, hd + .07); fr(dx - dw / 2 - .08, dx + dw / 2 + .08, H_DOOR, H_DOOR + .1, hd - e - Ti - .02, hd + .07);
  lbox(B, 'concrete', dx - dw / 2, dx + dw / 2, 0, .07, hd - e - Ti, hd + .05, '#9a968c', 1);
  // window panes on the inner walls (match the outside windows), lamps
  for (const w of s.winSpots || []) { const ww = (w.w || 1.2) / 2, y0 = w.y0 != null ? w.y0 : .95, y1 = Math.min(h - .2, w.y1 != null ? w.y1 : 2.1); if (y1 - y0 < .3) continue;
    if (w.f === 'f') lbox(BU, 'win', w.u - ww, w.u + ww, y0, y1, hd - e - Ti - .02, hd - e - Ti - .005, '#ffffff', 1); else if (w.f === 'b') lbox(BU, 'win', w.u - ww, w.u + ww, y0, y1, -hd + e + Ti + .005, -hd + e + Ti + .02, '#ffffff', 1);
    else if (w.f === 'l') lbox(BU, 'win', -hw + e + Ti + .005, -hw + e + Ti + .02, y0, y1, w.u - ww, w.u + ww, '#ffffff', 1); else lbox(BU, 'win', hw - e - Ti - .02, hw - e - Ti - .005, y0, y1, w.u - ww, w.u + ww, '#ffffff', 1);
    const fa = w.f; const tb = (x0, x1, y0b, y1b, z0, z1) => lbox(BU, 'trim', x0, x1, y0b, y1b, z0, z1, '#ffffff', 1);
    if (fa === 'f' || fa === 'b') { const z = fa === 'f' ? hd - e - Ti - .05 : -hd + e + Ti + .05; tb(w.u - ww - .05, w.u + ww + .05, y0 - .08, y0, z - .04, z + .04); tb(w.u - ww - .05, w.u + ww + .05, y1, y1 + .06, z - .03, z + .03); }
    else { const x = fa === 'l' ? -hw + e + Ti + .05 : hw - e - Ti - .05; tb(x - .04, x + .04, y0 - .08, y0, w.u - ww - .05, w.u + ww + .05); tb(x - .03, x + .03, y1, y1 + .06, w.u - ww - .05, w.u + ww + .05); } }
  for (const [lx, lz] of lampSpots(s)) { lbox(BU, 'shade', lx - .22, lx + .22, h - .14, h - .06, lz - .22, lz + .22, '#ffffff', 1); lbox(BU, 'lamp', lx - .16, lx + .16, h - .18, h - .14, lz - .16, lz + .16, '#ffffff', 1); }
  // furniture
  for (const it of s.plan) furnMesh(lbox, B, it);
  const grp = new THREE.Group(); grp.name = 'shell-' + s.id; grp.userData.noGrass = 1;
  const SMM = sharedMats(); B.build(grp, Object.assign({}, W.M, { plaster: SMM.wall }), 1e6); BU.build(grp, { trim: SMM.trim, win: SMM.win, shade: SMM.shade, lamp: SMM.lamp }, 1e6);
  grp.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.userData.noGrass = 1; } });
  grp.add(s.dyn); s.grp = grp; s.built = true; grp.visible = false; W.root.add(grp);
}
function furnMesh(lbox, B, it) {
  const [fw, fh, fd, mat, c] = FURN[it.kind]; const { lx, lz } = it; const sw = it.sw, sd = it.sd; const fa4 = ((it.fa | 0) % 4 + 4) % 4; const k = it.kind;
  const back = (thk, y0, y1, m = mat, col = c) => { if (fa4 === 0) lbox(B, m, lx - sw, lx + sw, y0, y1, lz - sd, lz - sd + thk, col, 1.5); else if (fa4 === 2) lbox(B, m, lx - sw, lx + sw, y0, y1, lz + sd - thk, lz + sd, col, 1.5); else if (fa4 === 1) lbox(B, m, lx - sw, lx - sw + thk, y0, y1, lz - sd, lz + sd, col, 1.5); else lbox(B, m, lx + sw - thk, lx + sw, y0, y1, lz - sd, lz + sd, col, 1.5); };
  if (k === 'table' || k === 'desk') { lbox(B, mat, lx - sw, lx + sw, fh - .06, fh, lz - sd, lz + sd, c, 1.5); for (const sx of [-1, 1]) for (const sz of [-1, 1]) lbox(B, mat, lx + sx * (sw - .08) - .04, lx + sx * (sw - .08) + .04, 0, fh - .06, lz + sz * (sd - .08) - .04, lz + sz * (sd - .08) + .04, c, 1.5); if (k === 'desk') lbox(B, 'dark', lx - .2, lx + .2, fh, fh + .3, lz - .05, lz + .05, '#2a2c30', 1); return; }
  if (k === 'chair' || k === 'bench') { lbox(B, mat, lx - sw, lx + sw, fh - .06, fh, lz - sd, lz + sd, c, 1.5); for (const sx of [-1, 1]) for (const sz of [-1, 1]) lbox(B, mat, lx + sx * (sw - .04) - .025, lx + sx * (sw - .04) + .025, 0, fh - .06, lz + sz * (sd - .04) - .025, lz + sz * (sd - .04) + .025, c, 1.5); back(.06, fh, fh + (k === 'bench' ? .38 : .42)); return; }
  lbox(B, mat, lx - sw, lx + sw, 0, fh, lz - sd, lz + sd, c, 1.5);
  if (k === 'couch') back(.18, fh, fh + .48, 'fabric', c);
  if (k === 'bed' || k === 'cot') { lbox(B, 'fabric', lx - sw + .06, lx + sw - .06, fh, fh + .1, lz - sd + .06, lz + sd - .06, k === 'cot' ? '#f2f2ee' : '#b9b0a2', 1.5); const pl = .34; if (fa4 === 0) lbox(B, 'fabric', lx - .3, lx + .3, fh + .1, fh + .2, lz - sd + .06, lz - sd + .06 + pl, '#e4ddd0', 1); else if (fa4 === 2) lbox(B, 'fabric', lx - .3, lx + .3, fh + .1, fh + .2, lz + sd - .06 - pl, lz + sd - .06, '#e4ddd0', 1); if (k === 'bed') lbox(B, 'fabric', lx - sw + .05, lx + sw - .05, fh + .1, fh + .14, lz + (fa4 === 0 ? .1 : -sd + .1), lz + (fa4 === 0 ? sd - .1 : -.1), '#5a6f8a', 1); }
  if (k === 'shelf') for (const y of [.45, .95, 1.45]) lbox(B, 'plank', lx - sw + .03, lx + sw - .03, y, y + .3, lz - sd + .05, lz + sd - .05, ['#b8863a', '#4a7a5a', '#8a3a3a', '#3a5a8a'][Math.floor((lx * 7 + y * 3) % 4 + 4) % 4], 1);
  if (k === 'tv') lbox(B, 'plank', lx - sw - .1, lx + sw + .1, 0, .5, lz - sd, lz + sd, '#6e5a43', 1.5);
  if (k === 'washer') { const z = fa4 === 0 ? lz + sd + .005 : lz - sd - .005; lbox(B, 'dark', lx - .22, lx + .22, .3, .74, z - .01, z + .01, '#34383c', 1); }
  if (k === 'hay') lbox(B, 'fabric', lx - sw - .01, lx + sw + .01, fh * .45, fh * .55, lz - sd - .01, lz + sd + .01, '#a8883a', 1);
}
function disposeInterior(W, s) {
  if (!s.grp) return; try { s.grp.remove(s.dyn); } catch (e) { /* dyn */ }
  s.grp.traverse(o => { if (o.isMesh && o.geometry && o.parent !== s.dyn && !o.geometry.parameters) try { o.geometry.dispose(); } catch (e) { /* ignore */ } });
  try { s.grp.parent && s.grp.parent.remove(s.grp); } catch (e) { /* ignore */ }
  s.grp = null; s.built = false;
}

// ---------- per frame ----------
const ST = { t: 0, near: [], inside: null, built: 0, shown: 0 };
export function shellStats() { return Object.assign({}, ST, { near: ST.near.length, inside: ST.inside ? ST.inside.id : null }); }
export function updateShells(W, me, dt, o = {}) {
  const list = W.shells; if (!list || !list.length || !me) return;
  const px = me.x, pz = me.z;
  if ((ST.t -= dt) <= 0) { ST.t = .22; ST.near = []; let builtNow = 0, dropped = 0, built = 0;
    for (const s of list) { if (!s.doors.length) continue; const cx = (s.rect.x0 + s.rect.x1) / 2, cz = (s.rect.z0 + s.rect.z1) / 2; const d = Math.hypot(cx - px, cz - pz) - Math.max(s.hw, s.hd);
      if (d < 26) { ST.near.push(s); if (!s.built && builtNow < 1) { try { buildInterior(W, s); builtNow++; } catch (e) { console.warn('[shell]', s.id, e && e.message); s.doors.length && (s.built = false); } } }
      else if (s.built && d > 70 && dropped < 2) { disposeInterior(W, s); dropped++; }
      if (s.built) built++; }
    ST.built = built; }
  // which interiors to draw + which doorway holes to open (nearest 3 doors in front of / inside)
  const inb = o.inside && o.inside.shell ? o.inside : null; ST.inside = inb; let shown = 0;
  const cand = [];
  for (const s of ST.near) { if (!s.built) continue; const dxp = px - s.doorP[0], dzp = pz - s.doorP[1]; const dd = Math.hypot(dxp, dzp); const front = dxp * s.doorN[0] + dzp * s.doorN[1];
    if (s === inb || (dd < 15 && front > -.6)) cand.push([s === inb ? -1 : dd, s]); }
  cand.sort((a, b) => a[0] - b[0]); const holes = [];
  for (const s of ST.near) s._show = false;
  for (const [, s] of cand.slice(0, 3)) { s._show = true; holes.push(s.hole); }
  // remote players standing in a doorway also get their hole (so you see friends walk in), when there is room
  if (o.remotes && holes.length < 3) for (const r of o.remotes) { const s = W.shellAt && W.shellAt(r.x, r.z, .6); if (s && s.built && !holes.includes(s.hole) && holes.length < 3) { holes.push(s.hole); s._show = true; } }
  for (const s of ST.near) if (s.grp) { s.grp.visible = !!s._show; if (s._show) shown++; }
  ST.shown = shown;
  setHoles(holes);
  const SMM = sharedMats(); const nk = Math.max(0, Math.min(1, o.nightK || 0)); SMM.win.emissiveIntensity = .55 * (1 - nk) + .02; SMM.win.color.setRGB(.66 - .58 * nk, .78 - .68 * nk, .85 - .7 * nk); SMM.win.roughness = .2 + .6 * nk; SMM.lamp.emissiveIntensity = 1.4 + 1.6 * nk;
}
/** Window spots for the instanced closed house variants (map.js variantGeos), in the shell's local frame. */
export function houseVariantWins(v, w, d) { const hw = w / 2, hd = d / 2; const L = [];
  for (const x of (v === 2 ? [hw * .5, -hw * .05] : [-hw / 2, -hw / 3])) L.push({ f: 'f', u: x, w: 1.3, y0: .9, y1: 2.1 });
  for (const x of [-hw / 2, hw / 2]) L.push({ f: 'b', u: x, w: 1.3, y0: .9, y1: 2.1 });
  for (const z of [-hd / 2, hd / 2]) { L.push({ f: 'l', u: z, w: 1.1, y0: 1.0, y1: 2.0 }); L.push({ f: 'r', u: z, w: 1.1, y0: 1.0, y1: 2.0 }); }
  // the two front windows of variant 0/1/3 overlap (-hw/2 and -hw/3): keep one
  return L.filter((q, i) => !(q.f === 'f' && i === 1 && v !== 2)); }

/** Closed instanced house lots (map.js core, districts.js outer, ring2.js rows): v = variant, dims = [w, d]. */
export function registerClosedHouse(W, l, v, dims) {
  const FR = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };
  const [w, d] = dims; const swap = l.face === 'E' || l.face === 'W'; const hx = (swap ? d : w) / 2, hz = (swap ? w : d) / 2;
  return registerShell(W, { id: 'sh-' + l.id, kind: 'house', cx: l.cx, cz: l.cz, w, d, th: FR[l.face] || 0, y: 0, h: 2.75, door: { x: v === 2 ? -w / 6 : w / 6, w: 1.0 }, winSpots: houseVariantWins(v, w, d), solid: [l.cx - hx, l.cx + hx, l.cz - hz, l.cz + hz], wall: ['#d9cfb8', '#cfd6cf', '#dcd2c2', '#d4d0da'][v] });
}
/** Shop names -> interior kind */
export function shopKind(name) { const n = (Array.isArray(name) ? name.join(' ') : String(name || '')).toUpperCase();
  if (/DINER|PIZZA|COFFEE|BEANS|BREW/.test(n)) return 'diner'; if (/LAUNDR/.test(n)) return 'laundry'; if (/BARBER/.test(n)) return 'barber'; if (/POLICE/.test(n)) return 'police'; return 'shop'; }
