// Push each wheel out (or in) so the outer tire face sits flush with the fender
// or body edge at that arch. Axle y/z stay put so spin, steer and arch centering
// keep working. Shared by Kenney dress and the procedural carKit fallback.
// All X measurements are in the car root's local space so this is safe on a
// parked or rotated vehicle, not just a prototype at the origin.
import * as THREE from 'three';

const _bb = new THREE.Box3();
const _c = new THREE.Vector3();
const _size = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _world = new THREE.Vector3();
const _local = new THREE.Vector3();
const _inv = new THREE.Matrix4();

function isWheelNode(o) {
  const n = o.name || '';
  return /^wheel-/.test(n) || n === 'spare' || /^(tire|rim)$/i.test(n);
}

function toRoot(root, v) {
  return v.applyMatrix4(_inv);
}

function bboxInRoot(root, obj, bb) {
  bb.makeEmpty();
  obj.updateWorldMatrix(true, true);
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      _a.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      toRoot(root, _a);
      bb.expandByPoint(_a);
    }
  });
  return bb;
}

function fenderOuter(root, wheel) {
  bboxInRoot(root, wheel, _bb);
  _bb.getCenter(_c);
  _bb.getSize(_size);
  const r = Math.max(_size.y, _size.z) / 2;
  const side = _c.x >= 0 ? 1 : -1;
  const zPad = r * 1.6;
  const y0 = _c.y - 0.05;
  const y1 = _c.y + r * 2.2;
  let maxAbs = 0;
  const consider = (x, y, z) => {
    if (Math.abs(z - _c.z) > zPad) return;
    if (y < y0 || y > y1) return;
    if (x * side < 0) return;
    if (Math.abs(x) > maxAbs) maxAbs = Math.abs(x);
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (isWheelNode(o) || o.name === 'interior' || o.name === 'seats') return;
    let p = o.parent;
    while (p) { if (p === wheel) return; p = p.parent; }
    const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pos) return;
    const idx = o.geometry.index;
    const count = idx ? idx.count : pos.count;
    o.updateWorldMatrix(true, false);
    const get = (i, t) => {
      const j = idx ? idx.getX(i) : i;
      t.fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld);
      toRoot(root, t);
    };
    for (let i = 0; i < count; i += 3) {
      get(i, _a); get(i + 1, _b); get(i + 2, _d);
      const zmin = Math.min(_a.z, _b.z, _d.z), zmax = Math.max(_a.z, _b.z, _d.z);
      const ymin = Math.min(_a.y, _b.y, _d.y), ymax = Math.max(_a.y, _b.y, _d.y);
      if (zmax < _c.z - zPad || zmin > _c.z + zPad) continue;
      if (ymax < y0 || ymin > y1) continue;
      consider(_a.x, _a.y, _a.z);
      consider(_b.x, _b.y, _b.z);
      consider(_d.x, _d.y, _d.z);
      consider((_a.x + _b.x) * 0.5, (_a.y + _b.y) * 0.5, (_a.z + _b.z) * 0.5);
      consider((_b.x + _d.x) * 0.5, (_b.y + _d.y) * 0.5, (_b.z + _d.z) * 0.5);
      consider((_d.x + _a.x) * 0.5, (_d.y + _a.y) * 0.5, (_d.z + _a.z) * 0.5);
      consider((_a.x + _b.x + _d.x) / 3, (_a.y + _b.y + _d.y) / 3, (_a.z + _b.z + _d.z) / 3);
    }
  });
  return maxAbs;
}

function prepRoot(root) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
}

// lip: leave a hair of fender over the tire so it sits in the well, not proud of it.
export function flushWheelsToFenders(root, opt = {}) {
  if (!root) return { moved: 0 };
  prepRoot(root);
  const wheels = [];
  root.traverse((o) => {
    const n = o.name || '';
    if (!/^wheel-/.test(n) || n === 'wheel-back' || /spare/i.test(n)) return;
    if (o.parent && /^wheel-/.test(o.parent.name || '')) return;
    wheels.push(o);
  });
  const lip = opt.lip != null ? opt.lip : 0.012;
  let moved = 0;
  const deltas = [];
  for (const w of wheels) {
    prepRoot(root);
    bboxInRoot(root, w, _bb);
    if (_bb.isEmpty()) continue;
    _bb.getCenter(_c);
    _bb.getSize(_size);
    const halfW = _size.x / 2;
    if (halfW < 0.04) continue;
    const side = _c.x >= 0 ? 1 : -1;
    const fender = fenderOuter(root, w);
    if (!(fender > halfW + 0.02)) continue;
    const desiredOuter = fender - lip;
    const currentOuter = Math.abs(_c.x) + halfW;
    const dLocalX = side * (desiredOuter - currentOuter);
    if (Math.abs(dLocalX) < 0.004) continue;
    w.getWorldPosition(_world);
    _local.copy(_world);
    root.worldToLocal(_local);
    _local.x += dLocalX;
    root.localToWorld(_local);
    if (w.parent) {
      w.parent.worldToLocal(_local);
      w.position.copy(_local);
    } else {
      w.position.x += dLocalX;
    }
    moved++;
    deltas.push({ name: w.name, dLocalX: +dLocalX.toFixed(4), fender: +fender.toFixed(4), halfW: +halfW.toFixed(4) });
  }
  root.updateMatrixWorld(true);
  return { moved, deltas };
}

export function measureWheelFit(root) {
  prepRoot(root);
  const out = [];
  root.traverse((o) => {
    const n = o.name || '';
    if (!/^wheel-/.test(n) || n === 'wheel-back' || /spare/i.test(n)) return;
    if (o.parent && /^wheel-/.test(o.parent.name || '')) return;
    prepRoot(root);
    bboxInRoot(root, o, _bb);
    if (_bb.isEmpty()) return;
    _bb.getCenter(_c);
    _bb.getSize(_size);
    const halfW = _size.x / 2;
    const outer = Math.abs(_c.x) + halfW;
    const fender = fenderOuter(root, o);
    out.push({
      name: n,
      centerX: +_c.x.toFixed(4),
      outer: +outer.toFixed(4),
      fender: +fender.toFixed(4),
      inset: +(fender - outer).toFixed(4),
    });
  });
  return out;
}
