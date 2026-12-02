// Unit check: road wheels use Euler YXZ so spin+steer keep the axle horizontal.
import * as THREE from 'three';
import { carWheel, carMats, buildCarModel, prepWheel } from '../src/mp/town/carKit.js';
import { makeSpokeWheel } from '../src/mp/town/kenneyCars.js';
import { buildSportsCar } from '../src/mp/town/sportsCar.js';

const axle = new THREE.Vector3();
let fails = 0;
function ok(cond, msg) { if (cond) console.log('ok', msg); else { console.error('FAIL', msg); fails++; } }

function axleY(w, spin, steer) {
  w.rotation.order = w.rotation.order;
  w.rotation.x = spin;
  w.rotation.y = steer;
  w.rotation.z = 0;
  w.updateMatrixWorld(true);
  axle.set(1, 0, 0).applyQuaternion(w.quaternion);
  return axle.y;
}

function checkWheel(w, label, rExpect) {
  ok(w.rotation.order === 'YXZ', `${label} order YXZ (got ${w.rotation.order})`);
  if (rExpect) ok(Math.abs((w.userData.tireR || 0) - rExpect) < 1e-6, `${label} tireR ${w.userData.tireR} ~= ${rExpect}`);
  for (const st of [0, 0.3, 0.8, -0.5]) {
    for (const sp of [0, 0.4, Math.PI / 2, Math.PI, 2.2, 5.5]) {
      const y = axleY(w, sp, st);
      if (Math.abs(y) > 1e-6) { ok(false, `${label} axleY=${y} at spin=${sp} steer=${st}`); return; }
    }
  }
  ok(true, `${label} axle stays horizontal through spin+steer`);
}

const Q = { name: 'high' };
const M = carMats(Q);
const S = { tireR: .36, tireW: .25 };

checkWheel(carWheel(S, 2, M), 'carKit wheel', .36);
checkWheel(makeSpokeWheel(.4, .24, 2, M), 'spoke wheel', .4);

const suv = buildCarModel('suv', Q, { tint: '#556644' });
const wheels = [];
suv.traverse(o => {
  const n = o.name || '';
  if (!/^wheel-/.test(n) || n === 'wheel-back' || /spare/i.test(n)) return;
  if (o.parent && /^wheel-/.test(o.parent.name || '')) return;
  wheels.push(o);
});
ok(wheels.length === 4, `proc SUV has 4 road wheels (got ${wheels.length}: ${wheels.map(w => w.name)})`);
for (const w of wheels) checkWheel(w, 'proc SUV ' + w.name, .36);

const sport = buildSportsCar(Q);
const sw = [];
sport.traverse(o => { if (/^wheel-/.test(o.name || '') && !(o.parent && /^wheel-/.test(o.parent.name || ''))) sw.push(o); });
ok(sw.length === 4, `sports car has 4 wheels (got ${sw.length})`);
for (const w of sw) checkWheel(w, 'sports ' + w.name);

// The old XYZ composition must still be demonstrably wrong (so we don't "fix" a non-issue).
const bad = new THREE.Group();
bad.rotation.order = 'XYZ';
bad.rotation.set(Math.PI / 2, 0.3, 0);
axle.set(1, 0, 0).applyQuaternion(bad.quaternion);
ok(Math.abs(axle.y) > 0.2, `XYZ still tilts the axle (axleY=${axle.y.toFixed(3)})`);

if (fails) { console.error('FAILED', fails); process.exit(1); }
console.log('ALL OK');
