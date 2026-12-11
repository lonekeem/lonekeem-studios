// "KL Fuel" gas station: canopy, 4 pumps on 2 islands, small shop (the kiosk building) and a pole sign. Original look, no real brand marks.
//   town:  buildTown(scene, { hooks: [addGas] })           // before statics are merged
//   game:  pumpNear(W,x,z) / refuelCar(pump,car,dt) / fillCan(pump,bag) / pourCan(bag,car)
import * as THREE from 'three';
import { signTex, klTex } from './kit.js';
import { makeBuilding } from './building.js';
import { addStorefront } from './storefront.js';
import { registerShell } from './shells.js';
import { patchMat } from './indoor.js';
import { cullTreesRect } from './treeclear.js';


export const PRICE = 0;        // $ per litre: 0 = free fill-ups for now (pass `pay(cost)->bool` / set PRICE to charge)
export const GAS_CAN_L = 5;    // litres in a full gas can
export const PUMP_RATE = 7;    // litres per second while fuelling
const GAS_LOT = { x0: 31, x1: 62, z0: -20, z1: -1, roadZ: -24, pumpZ: -13.5, kioskCX: 46, kioskCZ: -5.5 };
const CX = 46, CZ = -13.5;     // station centre (pumps line, matches GAS_LOT.pumpZ)

// pole-sign face: text is measured so it always fits (the shared signTex sizes by height only and clipped 'GAS · SNACKS')
function poleSignTex() { const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#1f6f45'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#fff6d6'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 300); g.fillStyle = '#fff6d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t, y, px) => { g.font = `bold ${px}px system-ui,sans-serif`; while (g.measureText(t).width > 440 && px > 20) { px -= 4; g.font = `bold ${px}px system-ui,sans-serif`; } g.fillText(t, 256, y); }; fit('KL FUEL', 118, 130); fit('GAS · SNACKS', 238, 76);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function addGas(W) {
  const { B, col, root, M } = W; const box = (m, x0, x1, y0, y1, z0, z1, c, s) => B.bounds(m, x0, x1, y0, y1, z0, z1, c, s);
  W.pumps = W.pumps || [];
  // shop (kiosk building from building.js), door faces the pumps
  const bd = makeBuilding(W, { id: 'kiosk', kind: 'kiosk', cx: GAS_LOT.kioskCX, cz: GAS_LOT.kioskCZ, w: 9, d: 7, face: 'N', ci: 5, locked: 0 }); W.enterable.push(bd); W.kiosk = bd; addStorefront(W, bd);
  // forecourt slab + canopy
  box('concrete', CX - 14, CX + 14, 0, .07, CZ - 7.5, CZ + 4, '#c9c6bb');
  box('paint', CX - 13, CX + 13, 4.55, 4.95, CZ - 4.4, CZ + 4.4, '#f1efe6');           // canopy roof
  box('paint', CX - 13.05, CX + 13.05, 4.55, 4.95, CZ - 4.45, CZ - 4.3, '#2e8b57');   // green fascia stripes
  box('paint', CX - 13.05, CX + 13.05, 4.55, 4.95, CZ + 4.3, CZ + 4.45, '#2e8b57');
  box('paint', CX - 13.1, CX + 13.1, 4.15, 4.55, CZ - 4.5, CZ - 4.35, '#f2c230');     // yellow band
  box('paint', CX - 13.1, CX + 13.1, 4.15, 4.55, CZ + 4.35, CZ + 4.5, '#f2c230');
  for (const ix of [40, 52]) {
    box('concrete', ix - 3, ix + 3, 0, .22, CZ - .7, CZ + .7, '#d8d5ca');             // island
    box('paint', ix - 3, ix + 3, .22, .26, CZ - .15, CZ + .15, '#f2c230');
    for (const cx of [ix - 2.8, ix + 2.8]) { box('paint', cx - .22, cx + .22, 0.22, 4.55, CZ - .22, CZ + .22, '#e9e6dc'); col.add(cx - .3, cx + .3, CZ - .3, CZ + .3, 'prop'); }
    for (const dx of [-1.25, 1.25]) { const px = ix + dx;
      box('paint', px - .38, px + .38, .26, 1.5, CZ - .27, CZ + .27, '#d8392f');       // body
      box('paint', px - .42, px + .42, 1.5, 1.66, CZ - .31, CZ + .31, '#f4f1e8');      // cap
      box('dark', px - .27, px + .27, 1.05, 1.38, CZ - .285, CZ + .285, '#1a1d22');    // display band (both sides)
      box('paint', px - .1, px + .1, 1.12, 1.3, CZ - .29, CZ + .29, '#6df08a');        // green digits glow
      box('paint', px - .38, px + .38, .26, .4, CZ - .29, CZ + .29, '#f2c230');        // yellow kick
      for (const s of [-1, 1]) { box('dark', px - .09, px + .09, .72, 1.0, CZ + s * .27, CZ + s * .38, '#23262b'); box('dark', px + .09, px + .13, .5, .98, CZ + s * .31, CZ + s * .36, '#23262b'); } // nozzle holsters
      col.add(px - .45, px + .45, CZ - .35, CZ + .35, 'prop');
      W.pumps.push({ id: 'pump' + W.pumps.length, x: px, z: CZ, island: ix, fuel: 240, max: 240, reach: 3.2 });
    }
  }
  // pole sign by the road
  box('metal', CX - 17 - .15, CX - 17 + .15, 0, 7.4, -20.2 - .15, -20.2 + .15, '#8d9296'); col.add(CX - 17.2, CX - 16.8, -20.4, -20, 'prop');
  // double-sided sign: two single-sided panels back to back (a DoubleSide plane shows mirrored text from behind), each facing outward and reading correctly
  { const SX = CX - 17, SZ = -20.2, tex = poleSignTex(), bm = klTex(), slab = new THREE.MeshStandardMaterial({ color: '#1b5a39', roughness: .8 });
    { const m = new THREE.Mesh(new THREE.BoxGeometry(4.36, 2.76, .2), slab); m.position.set(SX, 8.1, SZ); root.add(m); } // slab the faces sit on
    for (const f of [1, -1]) { // f=+1 faces +z (into the lot), f=-1 faces -z (the road)
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, emissive: '#2f9a63', emissiveMap: tex, emissiveIntensity: .55 })); sg.rotation.y = f > 0 ? 0 : Math.PI; sg.position.set(SX, 8.1, SZ + f * .105); root.add(sg);
      const badge = new THREE.Mesh(new THREE.CircleGeometry(.7, 24), new THREE.MeshBasicMaterial({ map: bm })); badge.rotation.y = f > 0 ? 0 : Math.PI; badge.position.set(SX, 10.1, SZ + f * .06); root.add(badge); }
    { const m = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, .1, 28).rotateX(Math.PI / 2), slab); m.position.set(SX, 10.1, SZ); root.add(m); } }
  // canopy underside light panels (cheap emissive look) + fuel-pump KL badges
  const lm = new THREE.MeshBasicMaterial({ color: '#fff4cf' }); for (const x of [-9, -3, 3, 9]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .5), lm); l.rotation.x = Math.PI / 2; l.position.set(CX + x, 4.52, CZ); root.add(l); }
  // small cartoon props: tyre stack + oil drums by the shop (no collision needed beyond a rect)
  const tyre = (x, z, y) => { const g = new THREE.CylinderGeometry(.42, .42, .26, 14); g.rotateZ(0); g.translate(x, y, z); B.addGeo('dark', g, null, '#202226'); };
  for (let k = 0; k < 4; k++) tyre(GAS_LOT.x1 - 2, -4, .13 + k * .26); col.add(GAS_LOT.x1 - 2.5, GAS_LOT.x1 - 1.5, -4.5, -3.5, 'prop', true, 1.05);
  for (const [x, z, c] of [[GAS_LOT.x0 + 2, -2.8, '#c8402c'], [GAS_LOT.x0 + 3.1, -2.6, '#2f6fb0']]) { const g = new THREE.CylinderGeometry(.34, .34, .9, 12); g.translate(x, .45, z); B.addGeo('metal', g, null, c); col.add(x - .36, x + .36, z - .36, z + .36, 'prop', true, .9); }
}

// ---------------- gameplay helpers (no rendering) ----------------
export function pumpNear(W, x, z, r = 3.4) { let best = null, bd = r; for (const p of W.pumps || []) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } } return best; }
/** Fill a car from a pump (call every frame while the player holds "refuel"). Returns litres added this call. pay(cost)->bool is optional. */
export function refuelCar(pump, car, dt, { pay, rate = PUMP_RATE, cap = car.cap || 55 } = {}) {
  if (!pump || !car || pump.fuel <= 0 || Math.abs(car.v) > .8) return 0; const want = Math.min(rate * dt, cap - car.fuel, pump.fuel); if (want <= 0) return 0;
  if (PRICE && pay && !pay(want * PRICE)) return 0; car.fuel += want; pump.fuel -= want; if (car.fuel > 0) car.stalled = false; return want; }
/** Fill an empty gas can in the bag (5 L). Returns true when it worked. */
export function fillCan(pump, bag, { pay } = {}) {
  if (!pump || pump.fuel < GAS_CAN_L || !bag.count('emptycan')) return false; if (PRICE && pay && !pay(GAS_CAN_L * PRICE)) return false; if (!bag.can('gascan')) return false; bag.remove('emptycan', 1); bag.add('gascan', 1); pump.fuel -= GAS_CAN_L; return true; }
/** Pour a full gas can into a car (+5 L, you get the empty can back). */
export function pourCan(bag, car, cap = car.cap || 55) { if (!bag.count('gascan') || car.fuel >= cap - .1) return false; bag.remove('gascan', 1); bag.add('emptycan', 1); car.fuel = Math.min(cap, car.fuel + GAS_CAN_L); car.stalled = false; return true; }
/**
 * Prompt entries in the town's gather() format ({label,d,alt,dur,run}) for the pumps. Works on foot (car parked at the pump) or while sitting in the car.
 *   L.push(...gasActions(W, { me, bag, cars, toast }))   // cars = the town's car array (or W.cars)
 */
export function gasActions(W, { me, bag, cars = W.cars || [], toast = () => {}, cap = 55 } = {}) {
  const L = []; const p = pumpNear(W, me.x, me.z, 3.6); if (!p) return L;
  let car = me.drv || null; if (!car) { let bd = 4.6; for (const c of cars) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd && c.broken !== undefined) { bd = d; car = c; } } }
  if (car && Math.abs(car.v) < .8 && car.fuel < cap - 1 && p.fuel > 0 && (!car.driver || car.driver === 'me')) {
    const want = Math.min(cap - car.fuel, p.fuel); L.push({ label: 'Refuel ' + (car.kind || 'car') + ' (' + Math.round(car.fuel) + '/' + cap + ' L)', d: .3, dur: Math.max(.8, Math.min(8, want / PUMP_RATE)), run: () => { const n = Math.min(cap - car.fuel, p.fuel); car.fuel += n; p.fuel -= n; car.stalled = false; toast('+' + Math.round(n) + ' L'); if (car.driver === 'me' && !car.engine && car.fuel > 0) { car.engine = true; toast('Engine started'); } } }); }
  return L;
}


// Outpost stations on the country roads and islands (v1.9.144). Same refuel rules as the town KL Fuel lot
// (pumpNear / gasActions / fillCan). Visuals are original cartoon pumps under a green-and-yellow canopy — no brand logos.
export const GAS_STATIONS = [
  { id: 'town', name: 'KL Fuel', x: 46, z: -13.5, zone: 'town' },
  { truck: true, id: 'rivergas', name: 'River Gas', x: 650, z: 14, ry: 0, zone: 'eext' },
  { truck: true, id: 'pinegas', name: 'Pine Gas', x: -580, z: 40, ry: Math.PI, zone: 'wext' },
  { id: 'southgas', name: 'South Gas', x: 40, z: -436, ry: 0, zone: 'sext' },
  { truck: true, id: 'ridgegas', name: 'Ridge Gas', x: 120, z: 436, ry: Math.PI, zone: 'next' },
  { id: 'quarrygas', name: 'Quarry Gas', x: -460, z: -436, ry: 0, zone: 'sw' },
  { id: 'woodsgas', name: 'Woods Gas', x: -480, z: 436, ry: Math.PI, zone: 'nw' },
  { id: 'herongas', name: 'Heron Gas', x: 1100, z: 40, ry: Math.PI, zone: 'heron' },
  { id: 'ottergas', name: 'Otter Gas', x: -1100, z: 40, ry: Math.PI, zone: 'otter' },
  { id: 'gullgas', name: 'Gull Gas', x: 24, z: 980, ry: -Math.PI / 2, zone: 'gull' },
  { id: 'cindergas', name: 'Cinder Gas', x: 24, z: -1000, ry: -Math.PI / 2, zone: 'cinder' },
];

function stdMat(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .9, metalness: extra.metalness ?? 0, ...extra });
}

function outpostSignTex(name) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d');
  g.fillStyle = '#1f6f45'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#fff6d6'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 300);
  g.fillStyle = '#fff6d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t, y, px) => { g.font = `bold ${px}px system-ui,sans-serif`; while (g.measureText(t).width > 440 && px > 18) { px -= 4; g.font = `bold ${px}px system-ui,sans-serif`; } g.fillText(t, 256, y); };
  fit(String(name || 'KL FUEL').toUpperCase(), 118, 86); fit('KL FUEL', 238, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Compact 2-pump station for streamed country / island zones. Pumps face local +Z (toward the road). */
export function addOutpostGas(group, col, W, st, first = true) {
  if (!st || !group) return;
  const cx = st.x, cz = st.z, ry = st.ry || 0;
  const c = Math.cos(ry), s = Math.sin(ry);
  const wx = (lx, lz) => cx + lx * c - lz * s;
  const wz = (lx, lz) => cz + lx * s + lz * c;
  const box = (w, h, d, lx, y, lz, color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stdMat(color));
    m.position.set(wx(lx, lz), y, wz(lx, lz)); m.rotation.y = ry; m.castShadow = false; m.receiveShadow = true; group.add(m); return m;
  };
  const addCol = (lx0, lx1, lz0, lz1, tag) => {
    if (!first || !col) return;
    const pts = [[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1]].map(([lx, lz]) => [wx(lx, lz), wz(lx, lz)]);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    col.add(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), tag, true);
  };
  // slab + canopy
  box(14, 0.08, 9, 0, 0.04, 0.4, '#c9c6bb');
  box(13, 0.38, 8.2, 0, 4.7, 0.2, '#f1efe6');
  box(13.1, 0.18, 0.18, 0, 4.72, 4.25, '#2e8b57');
  box(13.1, 0.18, 0.18, 0, 4.72, -3.85, '#2e8b57');
  box(13.2, 0.16, 0.16, 0, 4.42, 4.35, '#f2c230');
  box(13.2, 0.16, 0.16, 0, 4.42, -3.95, '#f2c230');
  for (const lx of [-5.8, 5.8]) { box(0.28, 4.4, 0.28, lx, 2.2, 3.4, '#e9e6dc'); box(0.28, 4.4, 0.28, lx, 2.2, -3.0, '#e9e6dc'); addCol(lx - 0.25, lx + 0.25, 3.15, 3.65, 'prop'); addCol(lx - 0.25, lx + 0.25, -3.25, -2.75, 'prop'); }
  const lm = new THREE.MeshBasicMaterial({ color: '#fff4cf' });
  for (const lx of [-4, 0, 4]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.45), lm); l.rotation.x = Math.PI / 2; l.position.set(wx(lx, 0.2), 4.5, wz(lx, 0.2)); group.add(l); }
  // two pumps on one island
  box(7.2, 0.22, 1.4, 0, 0.14, 0, '#d8d5ca');
  box(7.2, 0.05, 0.28, 0, 0.26, 0, '#f2c230');
  W.pumps = W.pumps || [];
  for (const lx of [-1.7, 1.7]) {
    box(0.76, 1.24, 0.54, lx, 0.88, 0, '#d8392f');
    box(0.84, 0.16, 0.62, lx, 1.58, 0, '#f4f1e8');
    box(0.54, 0.32, 0.58, lx, 1.22, 0, '#1a1d22');
    box(0.2, 0.16, 0.6, lx, 1.22, 0, '#6df08a');
    box(0.76, 0.14, 0.58, lx, 0.33, 0, '#f2c230');
    addCol(lx - 0.5, lx + 0.5, -0.4, 0.4, 'prop');
    if (first) W.pumps.push({ id: 'pump' + W.pumps.length, x: wx(lx, 0), z: wz(lx, 0), station: st.id, fuel: 240, max: 240, reach: 3.2 });
  }
  // kiosk behind the pumps
  { const kb = box(6.2, 3.1, 4.4, 0, 1.55, -5.6, '#c4b89a'); patchMat(kb.material); patchMat(box(1.2, 1.8, 0.08, 0, 1.1, -3.38, '#5b4632').material); } /* AQG-93: enterable kiosk (doorway hole) */
  box(6.6, 0.28, 4.8, 0, 3.2, -5.6, '#5a2a1c');
  addCol(-3.2, 3.2, -7.9, -3.3, 'kiosk');
  if (first && W) registerShell(W, { id: 'sh-kiosk-' + st.id, kind: 'kiosk', cx: wx(0, -5.6), cz: wz(0, -5.6), w: 6.2, d: 4.4, th: -ry, h: 2.8, door: { x: 0, w: 1.1 }, solid: (() => { const pts = [[-3.2, -7.9], [3.2, -7.9], [3.2, -3.3], [-3.2, -3.3]].map(([a, b]) => [wx(a, b), wz(a, b)]); const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; })(), wall: '#e0d6bf', winSpots: [] });
  // AQG-99 truck lot beside the station: asphalt pad with painted bays for the big rigs, a sign on a post
  if (st.truck) {
    box(37, 0.07, 9.2, -27.5, 0.035, -3, '#3b3e42');
    box(37, 0.02, 0.16, -27.5, 0.08, 1.45, '#e8e6d8'); box(37, 0.02, 0.16, -27.5, 0.08, -7.45, '#e8e6d8'); box(37, 0.02, 0.12, -27.5, 0.08, -3.2, '#f2c230');
    for (let i = 0; i <= 7; i++) { box(0.14, 0.02, 3.4, -44.5 + i * 5.1, 0.08, -0.8, '#e8e6d8'); box(0.14, 0.02, 3.4, -44.5 + i * 5.1, 0.08, -5.6, '#e8e6d8'); }
    box(0.16, 3.6, 0.16, -10.2, 1.8, 2.6, '#8d9296'); addCol(-10.4, -10.0, 2.4, 2.8, 'prop');
    const tp = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), new THREE.MeshStandardMaterial({ map: signTex(['TRUCK', 'PARKING'], '#1d4a2a', '#f0efe0', 256, 100), roughness: .7 }));
    for (const f of [1, -1]) { const m = tp.clone(); m.rotation.y = ry + (f > 0 ? 0 : Math.PI); m.position.set(wx(-10.2, 2.6 + f * .1), 3.2, wz(-10.2, 2.6 + f * .1)); group.add(m); }
  }
  // AQG-98: no trees on the forecourt or the truck lot (a pine used to stand on the asphalt between parked rigs)
  if (W) { const xs = [], zs = []; for (const [a, b] of [[st.truck ? -47 : -11, -9], [11, -9], [st.truck ? -47 : -11, 6], [11, 6]]) { xs.push(wx(a, b)); zs.push(wz(a, b)); }
    const r = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), pad: 1.5, gas: st.id };
    if (!(W.keepOut || (W.keepOut = [])).some(k => k.gas === st.id)) W.keepOut.push(r); try { cullTreesRect(W, { x0: r.x0 - 1.5, x1: r.x1 + 1.5, z0: r.z0 - 1.5, z1: r.z1 + 1.5 }); } catch (e) { /* trees */ } }
  // pole sign toward the road
  box(0.16, 5.6, 0.16, -7.2, 2.8, 4.6, '#8d9296');
  addCol(-7.4, -7.0, 4.4, 4.8, 'prop');
  const tex = outpostSignTex(st.name);
  const SX = wx(-7.2, 4.6), SZ = wz(-7.2, 4.6);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 0.18), stdMat('#1b5a39'));
  slab.position.set(SX, 6.4, SZ); slab.rotation.y = ry; group.add(slab);
  for (const f of [1, -1]) {
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.95), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, emissive: '#2f9a63', emissiveMap: tex, emissiveIntensity: .45 }));
    sg.rotation.y = ry + (f > 0 ? 0 : Math.PI); sg.position.set(wx(-7.2, 4.6 + f * 0.12), 6.4, wz(-7.2, 4.6 + f * 0.12)); group.add(sg);
  }
  if (first) (W.wildMarks || (W.wildMarks = [])).push({ kind: 'gas', x: cx, z: cz, label: st.name });
}

export function stationsForZone(id) { return GAS_STATIONS.filter(s => s.zone === id); }
