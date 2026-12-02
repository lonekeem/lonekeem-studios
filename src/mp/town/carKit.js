// Procedural cartoon cars and trucks for Story, Survival, and multiplayer.
// Smooth rounded bodies, arched wheel wells with visible tires and spokes,
// tinted glass, glowing lights, chrome trim. Original style, no brand marks.
// Shared materials, merged meshes, LODs, try/catch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { preloadCarTex } from './carLook.js';
import { flushWheelsToFenders } from './wheelFit.js';

function detailOf(Q) {
  const n = (Q && Q.name) || 'med';
  return n === 'ultra' ? 3 : n === 'high' ? 2 : n === 'med' ? 1 : 0;
}

const _mat = {};
function shared(key, make) {
  if (_mat[key]) return _mat[key];
  try { return (_mat[key] = make()); } catch (e) { return new THREE.MeshStandardMaterial({ color: '#888' }); }
}

function mats(Q) {
  const d = detailOf(Q);
  return {
    paint: (tint) => shared('kitP2|' + (tint || '#888') + '|' + d, () => {
      const usePhys = d >= 1 && typeof THREE.MeshPhysicalMaterial === 'function';
      const mm = usePhys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial();
      mm.color = new THREE.Color(tint || '#8a8a8a').lerp(new THREE.Color('#ffffff'), .18).multiplyScalar(1.1);
      mm.metalness = d >= 2 ? .28 : .18;
      mm.roughness = d >= 2 ? .32 : .42;
      mm.envMapIntensity = d >= 1 ? 1.15 : .9;
      if (usePhys) { try { mm.clearcoat = .55; mm.clearcoatRoughness = .28; } catch (e) { /* ignore */ } }
      return mm;
    }),
    glass: shared('kitG2|' + d, () => {
      const usePhys = d >= 1 && typeof THREE.MeshPhysicalMaterial === 'function';
      const mm = usePhys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial();
      mm.color = new THREE.Color('#6a8ea8');
      mm.metalness = .55;
      mm.roughness = .06;
      mm.transparent = true;
      mm.opacity = d >= 1 ? .42 : .55;
      mm.envMapIntensity = 1.8;
      mm.depthWrite = false;
      mm.side = THREE.DoubleSide;
      if (usePhys) {
        try { mm.transmission = 0; mm.reflectivity = .7; mm.clearcoat = .4; mm.clearcoatRoughness = .1; } catch (e) { /* ignore */ }
      }
      return mm;
    }),
    chrome: shared('kitC2|' + d, () => new THREE.MeshStandardMaterial({ color: '#eef0f4', metalness: .95, roughness: .14, envMapIntensity: 1.4, emissive: '#2a2c30', emissiveIntensity: .2 })),
    dark: shared('kitD2', () => new THREE.MeshStandardMaterial({ color: '#16181c', metalness: .22, roughness: .58 })),
    rubber: shared('kitR2|' + d, () => new THREE.MeshStandardMaterial({ color: '#141414', metalness: .05, roughness: .9 })),
    rim: shared('kitRim2|' + d, () => new THREE.MeshStandardMaterial({ color: '#f0f2f6', metalness: .95, roughness: .16, envMapIntensity: 1.4, emissive: '#3a3c40', emissiveIntensity: .35 })),
    interior: shared('kitI2', () => new THREE.MeshStandardMaterial({ color: '#2a2724', metalness: .08, roughness: .78 })),
    seat: shared('kitS2', () => new THREE.MeshStandardMaterial({ color: '#3a3530', metalness: .05, roughness: .82 })),
    head: shared('kitH2', () => new THREE.MeshStandardMaterial({ color: '#f4f1de', emissive: '#fff4c8', emissiveIntensity: 1.2, roughness: .12, metalness: .4, transparent: true, opacity: .95 })),
    tail: shared('kitT2', () => new THREE.MeshStandardMaterial({ color: '#7a1212', emissive: '#ff1a12', emissiveIntensity: .85, roughness: .28, metalness: .25 })),
    plastic: shared('kitPl2', () => new THREE.MeshStandardMaterial({ color: '#1c1c1e', metalness: .15, roughness: .55 })),
    glassMirror: shared('kitGM2', () => new THREE.MeshStandardMaterial({ color: '#1a2830', metalness: .7, roughness: .08, envMapIntensity: 1.6 })),
  };
}

function ensureUV(g) {
  if (!g || g.attributes.uv) return g;
  try {
    const n = g.attributes.position.count, uv = new Float32Array(n * 2), pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      uv[i * 2] = pos.getX(i) * .25 + pos.getZ(i) * .25;
      uv[i * 2 + 1] = pos.getY(i) * .35;
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  } catch (e) { /* ignore */ }
  return g;
}

function mergeSafe(geos) {
  if (!geos || !geos.length) return null;
  const flat = [];
  for (const g of geos) {
    if (!g) continue;
    try { flat.push(ensureUV(g.index ? g.toNonIndexed() : g)); }
    catch (e) { try { flat.push(ensureUV(g)); } catch (err) { /* skip */ } }
  }
  if (!flat.length) return null;
  try {
    const g = mergeGeometries(flat, false);
    if (g) {
      flat.forEach(x => { try { x.dispose(); } catch (e) { /* ignore */ } });
      try { g.computeVertexNormals(); } catch (e) { /* ignore */ }
      return g;
    }
  } catch (e) { /* fall through */ }
  try { return flat[0]; } catch (e) { return null; }
}

function mesh(geo, mat, name, shadow = true) {
  if (!geo || !mat) return null;
  const m = new THREE.Mesh(geo, mat);
  m.name = name || '';
  m.castShadow = !!shadow;
  m.receiveShadow = !!shadow;
  m.userData.proc = 1;
  return m;
}

export const CAR_KINDS = ['sedan', 'suv', 'suv-luxury', 'hatchback-sports', 'van', 'truck', 'police', 'taxi', 'ambulance', 'boxtruck', 'semi', 'military'];

export const CAR_LEN = {
  sedan: 4.55, suv: 4.78, 'suv-luxury': 4.95, 'hatchback-sports': 4.18, van: 5.15,
  truck: 5.35, police: 4.62, taxi: 4.55, ambulance: 5.85, boxtruck: 6.9, semi: 8.4, military: 5.95,
};

function specOf(kind) {
  const L = CAR_LEN[kind] || 4.55;
  const isSUV = kind === 'suv' || kind === 'suv-luxury';
  const isLux = kind === 'suv-luxury';
  const isHatch = kind === 'hatchback-sports';
  const isVan = kind === 'van' || kind === 'ambulance';
  const isPickup = kind === 'truck';
  const isBox = kind === 'boxtruck';
  const isSemi = kind === 'semi';
  const isMil = kind === 'military';
  const isPolice = kind === 'police';
  const isTaxi = kind === 'taxi';
  let W = 1.86, ride = .16, tireR = .33, tireW = .23, wb = 2.72, hood = .78, belt = .92, roof = 1.48;
  if (isSUV) { W = isLux ? 1.96 : 1.92; ride = .22; tireR = .36; tireW = .25; wb = isLux ? 2.90 : 2.82; hood = .90; belt = 1.08; roof = isLux ? 1.76 : 1.78; }
  if (isHatch) { W = 1.80; ride = .15; tireR = .32; tireW = .22; wb = 2.52; hood = .72; belt = .88; roof = 1.42; }
  if (isVan) { W = kind === 'ambulance' ? 2.08 : 1.98; ride = .20; tireR = .35; tireW = .24; wb = kind === 'ambulance' ? 3.38 : 3.18; hood = .86; belt = 1.22; roof = kind === 'ambulance' ? 2.22 : 1.98; }
  if (isPickup) { W = 1.96; ride = .26; tireR = .40; tireW = .26; wb = 3.20; hood = .90; belt = 1.10; roof = 1.78; }
  if (isBox) { W = 2.20; ride = .30; tireR = .42; tireW = .27; wb = 3.95; hood = 1.12; belt = 1.42; roof = 2.05; }
  if (isSemi) { W = 2.40; ride = .36; tireR = .52; tireW = .30; wb = 4.55; hood = 1.28; belt = 1.55; roof = 2.35; }
  if (isMil) { W = 2.22; ride = .42; tireR = .50; tireW = .32; wb = 3.45; hood = 1.12; belt = 1.32; roof = 2.12; }
  if (isPolice) { W = 1.88; ride = .16; tireR = .33; tireW = .23; wb = 2.78; hood = .78; belt = .94; roof = 1.50; }
  const wheelZ = [wb / 2, -wb / 2];
  if (isBox || isSemi) wheelZ.push(-wb / 2 - (isSemi ? 1.15 : .72));
  if (isSemi) wheelZ.push(-wb / 2 - 1.85);
  return { kind, L, W, hw: W / 2, y0: ride, ride, tireR, tireW, wb, hood, belt, roof, wheelZ, isSUV, isLux, isHatch, isVan, isPickup, isBox, isSemi, isMil, isPolice, isTaxi };
}

function rrect(w, d, r) {
  const sh = new THREE.Shape();
  const hw = w * .5, hd = d * .5;
  const rr = Math.max(.001, Math.min(r, hw - .001, hd - .001));
  sh.moveTo(-hw + rr, -hd);
  sh.lineTo(hw - rr, -hd);
  sh.quadraticCurveTo(hw, -hd, hw, -hd + rr);
  sh.lineTo(hw, hd - rr);
  sh.quadraticCurveTo(hw, hd, hw - rr, hd);
  sh.lineTo(-hw + rr, hd);
  sh.quadraticCurveTo(-hw, hd, -hw, hd - rr);
  sh.lineTo(-hw, -hd + rr);
  sh.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
  return sh;
}

// Rounded box whose bottom sits at y=0, centered in x and z.
function rbox(w, h, d, r, segs) {
  const bev = Math.min(r * .55, h * .28, w * .14, d * .14);
  const depth = Math.max(.02, h - (bev > .004 ? bev * 2 : 0));
  const g = new THREE.ExtrudeGeometry(rrect(w, d, r), {
    depth,
    bevelEnabled: bev > .004,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: Math.max(1, segs),
    curveSegments: Math.max(8, segs * 2),
    steps: 1,
  });
  g.rotateX(-Math.PI / 2);
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.computeVertexNormals();
  return g;
}

function boxAt(w, h, d, r, segs, x, yBottom, z) {
  const g = rbox(w, h, d, r, segs);
  g.translate(x, yBottom, z);
  return g;
}

// Side-view shape in (z, y), extruded along X, then recentered.
function extrudeZY(shape, width, bevel, segs, curve = 20) {
  if (!shape) return null;
  const depth = Math.max(.12, width - (bevel > 0 ? bevel * 2 : 0));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > .004,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: Math.max(1, segs),
    curveSegments: curve,
    steps: 1,
  });
  g.rotateY(Math.PI / 2);
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

function cabZs(S) {
  const zF = S.L / 2;
  // cabA = windshield base (front of cabin), cabC = rear of cabin
  if (S.isSemi) return { cabA: zF - 1.85, cabC: zF - 3.35, zF, zR: -S.L / 2 };
  if (S.isBox) return { cabA: zF - 1.15, cabC: zF - 2.45, zF, zR: -S.L / 2 };
  if (S.isVan) return { cabA: zF - 1.00, cabC: -S.L / 2 + .55, zF, zR: -S.L / 2 };
  if (S.isPickup || S.isMil) return { cabA: zF - 1.28, cabC: zF - 2.55, zF, zR: -S.L / 2 };
  if (S.isHatch) return { cabA: zF - 1.22, cabC: -S.L / 2 + .42, zF, zR: -S.L / 2 };
  return { cabA: zF - 1.32, cabC: -1.05, zF, zR: -S.L / 2 };
}

// Main painted shell sits ABOVE the tires so wheels stay visible. Curved hood, not a wedge.
function hullShape(S) {
  const sh = new THREE.Shape();
  const { cabA, cabC, zF, zR } = cabZs(S);
  const yB = S.tireR + .10; // bottom of the wide body — above the tires
  const hood = S.hood, belt = S.belt;
  const nose = S.isSemi || S.isMil || S.isBox ? .22 : .18;
  // Front bumper up onto a rounded hood, into the cowl, along the belt, down the rear.
  sh.moveTo(zF - nose, yB);
  sh.quadraticCurveTo(zF, yB, zF, yB + .16);
  sh.quadraticCurveTo(zF + .02, hood * .55, zF - .12, hood * .78);
  sh.quadraticCurveTo(zF - .28, hood + .02, zF - .55, hood);
  if (!(S.isBox || S.isSemi)) {
    sh.lineTo(cabA + .22, hood);
    sh.quadraticCurveTo(cabA + .06, hood, cabA, belt);
  } else {
    sh.lineTo(cabA + .1, hood);
    sh.lineTo(cabA, belt);
  }
  if (S.isPickup || S.isMil) {
    sh.lineTo(cabC, belt);
    sh.lineTo(cabC, yB + .08);
    sh.lineTo(zF - nose, yB); // close early; bed is a separate piece
    return sh;
  }
  if (S.isBox || S.isSemi) {
    sh.lineTo(cabC, belt);
    sh.lineTo(cabC, yB);
    sh.lineTo(zF - nose, yB);
    return sh;
  }
  const trunkH = S.isHatch || S.isVan ? belt : hood * .92;
  sh.lineTo(cabC, belt);
  if (S.isHatch || S.isVan) {
    sh.quadraticCurveTo(zR + .15, belt * .85, zR + .08, yB + .2);
  } else {
    sh.quadraticCurveTo(cabC - .08, trunkH, cabC - .25, trunkH);
    sh.lineTo(zR + .45, trunkH);
    sh.quadraticCurveTo(zR + .12, trunkH, zR + .04, trunkH * .55);
    sh.quadraticCurveTo(zR, yB + .18, zR + .06, yB);
  }
  sh.lineTo(zF - nose, yB);
  return sh;
}

function roofShape(S) {
  if (S.isBox || S.isSemi) return null;
  const { cabA, cabC } = cabZs(S);
  const sh = new THREE.Shape();
  const y0 = S.belt - .02, y1 = S.roof;
  const zA = cabA - .02, zC = cabC + .02;
  sh.moveTo(zA + .18, y0);
  sh.quadraticCurveTo(zA - .02, y1 - .02, zA + .22, y1);
  sh.quadraticCurveTo((zA + zC) / 2, y1 + .05, zC - .08, y1);
  if (S.isHatch || S.isVan) sh.quadraticCurveTo(zC - .15, y0 + (y1 - y0) * .45, zC, y0);
  else sh.quadraticCurveTo(zC + .06, y1 - .04, zC, y0);
  sh.lineTo(zA + .18, y0);
  return sh;
}

function addCabFill(buckets, S, segs) {
  if (!(S.isPickup || S.isMil || S.isBox || S.isSemi || S.isVan)) return;
  const { cabA, cabC } = cabZs(S);
  const yB = S.tireR + .10;
  const h = Math.max(.2, S.belt - yB);
  const len = Math.max(.4, Math.abs(cabA - cabC) - .06);
  for (const s of [-1, 1]) {
    buckets.paint.push(boxAt(.07, h, len, .03, segs, s * (S.hw - .09), yB, (cabA + cabC) / 2));
  }
  buckets.paint.push(boxAt(S.W * .8, Math.max(.16, h * .65), .18, .04, segs, 0, yB + h * .15, cabA + .02));
}

function addHood(buckets, S, segs) {
  const { cabA, zF } = cabZs(S);
  const yB = S.tireR + .10;
  const zFront = zF - (S.isSemi || S.isBox || S.isMil ? .16 : .12);
  const zBack = cabA + .06;
  const len = zFront - zBack;
  if (len < .28) return;
  const h = Math.max(.22, S.hood - yB + .02);
  buckets.paint.push(boxAt(S.W * .86, h, len, .10, segs, 0, yB, (zFront + zBack) / 2));
}

function addFenders(buckets, S, segs) {
  const Rin = S.tireR + .035;
  const Rout = S.tireR + (S.isMil || S.isSemi ? .18 : .13);
  const yC = S.tireR;
  const a0 = Math.PI + .22; // just below the sides, arch over the top
  const a1 = -.22;
  const thick = S.isMil || S.isSemi ? .20 : .15;
  const wellZs = S.wheelZ;
  for (const wz of wellZs) {
    const sh = new THREE.Shape();
    // Clockwise outer arc from rear-down over the TOP to front-down, then inner arc back.
    sh.absarc(0, yC, Rout, a0, a1, true);
    sh.absarc(0, yC, Rin, a1, a0, false);
    const g0 = new THREE.ExtrudeGeometry(sh, {
      depth: thick,
      bevelEnabled: true,
      bevelThickness: .025,
      bevelSize: .02,
      bevelSegments: Math.max(1, segs - 1),
      curveSegments: 18,
      steps: 1,
    });
    // shape x=z, y=y, extrude +Z = thickness. Clone per side, then map into car space.
    for (const side of [-1, 1]) {
      const g = g0.clone();
      g.rotateY(Math.PI / 2);
      g.computeBoundingBox();
      const b = g.boundingBox;
      const targetOuter = side * S.hw;
      const outer = side > 0 ? b.max.x : b.min.x;
      g.translate(targetOuter - outer, 0, wz);
      buckets.paint.push(g);
    }
    try { g0.dispose(); } catch (e) { /* ignore */ }
  }
}

function addRocker(buckets, S, segs) {
  // Full-width panel only BETWEEN the front and rear wheel wells.
  const R = S.tireR + .16;
  const zFront = S.wheelZ[0] - R;
  const zRear = S.wheelZ[1] + R;
  const len = zFront - zRear;
  if (len < .35) return;
  const h = Math.max(.16, S.belt - (S.tireR + .10) - .04);
  const yB = S.tireR + .10;
  buckets.paint.push(boxAt(S.W * .96, h, len, .05, segs, 0, yB, (zFront + zRear) / 2));
}

function addChassis(buckets, S, segs) {
  const w = Math.max(.6, S.W - 2 * S.tireW - .22);
  const h = Math.max(.10, S.tireR * .45);
  const d = S.L * (S.isSemi ? .92 : .78);
  buckets.dark.push(boxAt(w, h, d, .04, Math.max(2, segs - 2), 0, .06, S.isSemi ? -.15 : 0));
}

function addWindows(buckets, S, segs) {
  const { cabA, cabC } = cabZs(S);
  const y0 = S.belt + .04, y1 = S.roof - .08, h = y1 - y0;
  if (h < .15) return;
  const hw = S.hw - .03;
  const zA = cabA - .02, zC = cabC + .02, mid = (zA + zC) / 2, sideL = Math.abs(zA - zC) - .18;
  if (sideL > .3) {
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(sideL, h, Math.max(1, segs), 1);
      g.rotateY(s * Math.PI / 2);
      g.translate(s * (hw + .01), (y0 + y1) / 2, mid);
      buckets.glass.push(g);
    }
  }
  const wW = S.W * .72, wH = Math.max(.28, (S.roof - S.hood) * .95);
  const wind = new THREE.PlaneGeometry(wW, wH, Math.max(2, segs), 3);
  const pos = wind.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const t = y / wH + .5;
    const xt = x * (1 - t * .08);
    pos.setXYZ(i, xt, S.hood + .05 + (S.roof - .1 - S.hood) * t, cabA + .1 - t * .45);
  }
  wind.computeVertexNormals();
  buckets.glass.push(wind);
  if (!(S.isBox || S.isSemi || S.isPickup || S.isMil)) {
    const rW = S.W * .66, rH = h * (S.isHatch ? 1.05 : .85);
    const rear = new THREE.PlaneGeometry(rW, rH, Math.max(1, segs), 1);
    const rp = rear.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i);
      const t = y / rH + .5;
      rp.setXYZ(i, x, y0 + h * t, zC - .05 - t * (S.isHatch ? .24 : .12));
    }
    rear.computeVertexNormals();
    buckets.glass.push(rear);
  }
}

function addPillars(buckets, S) {
  const { cabA, cabC } = cabZs(S);
  const y0 = S.belt, y1 = S.roof - .04, h = y1 - y0;
  if (h < .15) return;
  const t = .055, x = S.hw - .07;
  const zs = S.isHatch || S.isVan || S.isPickup || S.isBox || S.isSemi || S.isMil
    ? [cabA - .04, cabC + .04]
    : [cabA - .04, (cabA + cabC) / 2, cabC + .04];
  for (const z of zs) for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(t, h, t * 1.15);
    g.translate(s * x, (y0 + y1) / 2, z);
    buckets.paint.push(g);
  }
}

function addInterior(buckets, S, Qd) {
  const { cabA, cabC } = cabZs(S);
  const cabL = Math.abs(cabA - cabC);
  if (cabL < .55) return;
  const mid = (cabA + cabC) / 2;
  const floor = new THREE.BoxGeometry(S.W * .72, .04, cabL * .88);
  floor.translate(0, S.belt - .34, mid);
  buckets.interior.push(floor);
  const dashZ = cabA - .30;
  const dash = new THREE.BoxGeometry(S.W * .72, .16, .28);
  dash.translate(0, S.belt - .02, dashZ);
  buckets.interior.push(dash);
  const cluster = new THREE.BoxGeometry(.34, .09, .04);
  cluster.translate(-.30, S.belt + .09, dashZ + .12);
  buckets.dark.push(cluster);
  const seat = (x, z) => {
    const base = rbox(.42, .11, .42, .05, 3);
    base.translate(x, S.belt - .26, z);
    buckets.seat.push(base);
    const back = rbox(.42, .42, .09, .04, 3);
    back.translate(x, S.belt - .04, z - .18);
    buckets.seat.push(back);
  };
  seat(-.36, dashZ - .62);
  seat(.36, dashZ - .62);
  if (cabL > 1.55 && !S.isPickup && !S.isBox && !S.isSemi && !S.isMil) {
    const bench = rbox(S.W * .66, .1, .36, .04, 3);
    bench.translate(0, S.belt - .26, cabC + .45);
    buckets.seat.push(bench);
    const back = rbox(S.W * .66, .38, .08, .04, 3);
    back.translate(0, S.belt - .04, cabC + .28);
    buckets.seat.push(back);
  }
  if (Qd >= 1) {
    const wheel = new THREE.TorusGeometry(.15, .018, 8, 16);
    wheel.rotateY(Math.PI / 2);
    wheel.rotateZ(.4);
    wheel.translate(-.36, S.belt + .12, dashZ + .02);
    buckets.dark.push(wheel);
    const col = new THREE.CylinderGeometry(.02, .02, .22, 8);
    col.rotateX(.85);
    col.translate(-.36, S.belt + .02, dashZ - .08);
    buckets.dark.push(col);
  }
}

function addTrim(buckets, S, Qd, segs) {
  const { zF, zR, cabA, cabC } = cabZs(S);
  const hw = S.hw;
  // Bumpers
  const bW = S.W * .92, bH = .16, bD = .18;
  buckets.chrome.push(boxAt(bW, bH, bD, .06, segs, 0, S.tireR * .55, zF - .02));
  if (!(S.isPickup || S.isMil || S.isBox || S.isSemi)) {
    buckets.chrome.push(boxAt(bW, bH, bD, .06, segs, 0, S.tireR * .55, zR + .02));
  }
  // Grille
  const gW = S.W * (S.isSemi || S.isMil || S.isBox ? .5 : .38);
  const gH = S.isSemi || S.isMil ? .32 : .18;
  const grille = rbox(gW, gH, .05, .03, segs);
  grille.translate(0, S.hood * .52, zF + .01);
  buckets.dark.push(grille);
  if (Qd >= 1) {
    const bars = S.isSemi || S.isMil ? 6 : 5;
    for (let i = 0; i < bars; i++) {
      const bar = new THREE.BoxGeometry(.012, gH * .8, .02);
      bar.translate((i - (bars - 1) / 2) * (gW / (bars + .4)), S.hood * .52, zF + .03);
      buckets.chrome.push(bar);
    }
  }
  // Side mirrors
  for (const s of [-1, 1]) {
    const arm = rbox(.07, .03, .05, .01, 2);
    arm.translate(s * (hw + .04), S.belt + .14, cabA + .02);
    buckets.chrome.push(arm);
    const cap = rbox(.09, .1, .16, .03, segs);
    cap.translate(s * (hw + .14), S.belt + .14, cabA + .02);
    buckets.dark.push(cap);
    const glass = new THREE.PlaneGeometry(.07, .08);
    glass.rotateY(s * Math.PI / 2);
    glass.translate(s * (hw + .185), S.belt + .14, cabA + .02);
    buckets.glassMirror.push(glass);
  }
  // Door handles + door seams
  if (Qd >= 1) {
    for (const s of [-1, 1]) {
      const h1 = rbox(.03, .025, .12, .01, 2);
      h1.translate(s * (hw + .01), S.belt + .02, (cabA + cabC) * .5 + .12);
      buckets.chrome.push(h1);
      // vertical door seams
      const seam = new THREE.BoxGeometry(.012, Math.max(.28, S.belt - (S.tireR + .12)), .012);
      seam.translate(s * (hw + .005), (S.tireR + .12 + S.belt) / 2, cabA - .35);
      buckets.dark.push(seam);
      if (!S.isPickup && !S.isBox && !S.isSemi && !S.isMil) {
        const seam2 = seam.clone();
        seam2.translate(0, 0, cabC + .2 - (cabA - .35));
        buckets.dark.push(seam2);
      }
    }
  }
  // Headlights — distinctive rounded capsules with a chrome bezel
  const ly = S.hood * .52;
  const hx = hw - (S.isSemi || S.isBox || S.isMil ? .42 : .34);
  for (const s of [-1, 1]) {
    const bezel = rbox(.30, .14, .08, .05, segs);
    bezel.translate(s * hx, ly - .07, zF - .01);
    buckets.chrome.push(bezel);
    const lens = rbox(.26, .11, .07, .05, segs);
    lens.translate(s * hx, ly - .055, zF + .02);
    buckets.head.push(lens);
  }
  // Taillights
  if (!(S.isBox || S.isSemi)) {
    const tz = (S.isPickup || S.isMil) ? zR + .06 : zR - .01;
    const ty = S.isPickup || S.isMil ? S.belt * .55 : S.hood * .55;
    for (const s of [-1, 1]) {
      const bezel = rbox(.28, .12, .07, .04, segs);
      bezel.translate(s * (hw - .32), ty - .06, tz);
      buckets.chrome.push(bezel);
      const lens = rbox(.24, .1, .06, .04, segs);
      lens.translate(s * (hw - .32), ty - .05, tz + (S.isPickup || S.isMil ? -.03 : -.02));
      buckets.tail.push(lens);
    }
  }
}

function addExtras(buckets, S, segs) {
  const { cabC, zR, zF } = cabZs(S);
  if (S.isPickup || S.isMil) {
    const bedL = Math.abs(cabC - zR) - .12;
    const bedZ = (cabC + zR) / 2;
    const floorY = S.belt - .08;
    const wallH = S.isMil ? .48 : .38;
    buckets.paint.push(boxAt(S.W * .9, .07, bedL, .03, segs, 0, floorY, bedZ));
    for (const s of [-1, 1]) {
      buckets.paint.push(boxAt(.06, wallH, bedL, .03, segs, s * (S.hw - .08), floorY, bedZ));
    }
    buckets.paint.push(boxAt(S.W * .9, wallH, .07, .03, segs, 0, floorY, zR + .06));
    if (S.isMil) {
      const coverL = bedL * .9;
      const tentH = .42;
      // Simple canvas tent over the bed
      const tent = rbox(S.W * .84, tentH, coverL, .08, segs);
      tent.translate(0, floorY + wallH, bedZ);
      buckets.dark.push(tent);
    }
  }
  if (S.isBox) {
    // Cargo box sits on the frame, well above the tires, with a visible cab/box seam
    const boxL = Math.abs(cabC - .08 - zR) - .1;
    const boxZ = (cabC - .08 + zR + .08) / 2;
    const boxBottom = Math.max(S.tireR + .55, 1.0);
    const boxH = 2.15;
    buckets.paint.push(boxAt(S.W * .98, boxH, boxL, .06, segs, 0, boxBottom, boxZ));
    // thin lip under the box
    buckets.dark.push(boxAt(S.W * .7, .08, boxL * .9, .02, 2, 0, boxBottom - .08, boxZ));
    // rear door seam + taillights on the box
    const rearZ = boxZ - boxL / 2 - .01;
    buckets.dark.push(boxAt(.02, boxH * .9, .02, .01, 2, 0, boxBottom + .05, rearZ));
    for (const s of [-1, 1]) {
      const lens = rbox(.22, .12, .06, .03, segs);
      lens.translate(s * (S.hw - .28), boxBottom + .18, rearZ - .02);
      buckets.tail.push(lens);
    }
  }
  if (S.isSemi) {
    // Tractor ends at cabC; a gap, then a distinct trailer on its own chassis
    const trailFront = cabC - .55;
    const trailL = Math.abs(trailFront - zR) - .08;
    const trailZ = (trailFront + zR) / 2;
    const trailBottom = Math.max(S.tireR + .7, 1.15);
    const trailH = 2.35;
    // Trailer chassis
    buckets.dark.push(boxAt(S.W * .7, .14, trailL * .95, .03, 2, 0, S.tireR + .12, trailZ));
    // Landing gear
    for (const s of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(.04, .04, trailBottom - .08, 8);
      leg.translate(s * .45, (trailBottom - .08) / 2 + .08, trailFront - .25);
      buckets.chrome.push(leg);
    }
    buckets.paint.push(boxAt(S.W * 1.0, trailH, trailL, .07, segs, 0, trailBottom, trailZ));
    const rearZ = trailZ - trailL / 2 - .01;
    buckets.dark.push(boxAt(.02, trailH * .9, .02, .01, 2, 0, trailBottom + .05, rearZ));
    for (const s of [-1, 1]) {
      const lens = rbox(.24, .14, .07, .03, segs);
      lens.translate(s * (S.hw - .3), trailBottom + .2, rearZ - .02);
      buckets.tail.push(lens);
    }
    // Exhaust stack on the tractor
    const stack = new THREE.CylinderGeometry(.05, .06, .9, 8);
    stack.translate(S.hw * .55, S.roof + .2, cabC + .15);
    buckets.chrome.push(stack);
  }
  if (S.isPolice) {
    // Light bar on the roof
    const bar = rbox(.7, .1, .28, .03, segs);
    bar.translate(0, S.roof + .02, (cabZs(S).cabA + cabZs(S).cabC) / 2);
    buckets.dark.push(bar);
    for (const s of [-1, 1]) {
      const stripe = new THREE.BoxGeometry(.02, .1, S.L * .62);
      stripe.translate(s * (S.hw + .005), S.belt - .04, 0);
      buckets.dark.push(stripe);
    }
  }
  if (S.isTaxi) {
    const sign = rbox(.5, .14, .22, .03, segs);
    sign.translate(0, S.roof + .02, -.05);
    buckets.paint.push(sign);
  }
  if (S.isVan && S.kind === 'ambulance') {
    const bar = rbox(.7, .1, .28, .03, segs);
    bar.translate(0, S.roof + .02, cabZs(S).cabA - .2);
    buckets.dark.push(bar);
  }
}

// v1.9.172 perf: a procedural wheel was ~20 meshes (tire, rings, lip, cap, 5-6 spokes per side) = ~80 draw calls per car on screen.
// Merge the wheel's child meshes by material (the 'tire' sidewall stays its own mesh: carLook gives it the tread texture by name).
// Spin (X) must come after steer (Y). Default Euler XYZ tilts the axle as the wheel rolls whenever the car is turning, so the tire face flares toward the camera.
export function prepWheel(g, r) {
  g.rotation.order = 'YXZ';
  if (r) g.userData.tireR = r;
  return g;
}

export function mergeWheelParts(g) {
  const by = new Map(), drop = [];
  g.updateMatrix(); for (const o of g.children) { if (!o.isMesh || o.name === 'tire' || o.children.length) continue; o.updateMatrix(); let e = by.get(o.material); if (!e) by.set(o.material, e = { list: [], cast: false, rim: false }); e.list.push(o); }
  for (const [mtl, e] of by) { if (e.list.length < 2) continue;
    const geos = e.list.map(o => { let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrix); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); return q; });
    let merged; try { merged = mergeGeometries(geos, false); } catch (err) { merged = null; } if (!merged) continue;
    try { merged.computeVertexNormals(); merged.computeBoundingBox(); merged.computeBoundingSphere(); } catch (err) { /* ignore */ }
    const m = new THREE.Mesh(merged, mtl); m.castShadow = e.list.some(o => o.castShadow); m.receiveShadow = e.list.some(o => o.receiveShadow); m.name = e.list.some(o => o.name === 'rim') ? 'rim' : '';
    for (const o of e.list) drop.push(o); g.add(m); }
  for (const o of drop) g.remove(o);
  return g;
}
function makeWheel(S, Qd, M) {
  const r = S.tireR, w = S.tireW;
  const segs = Qd >= 2 ? 20 : Qd >= 1 ? 16 : 12;
  const g = new THREE.Group();
  // Open sidewall so the rim is visible through the center
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, segs, 1, true), M.rubber);
  wall.rotation.z = Math.PI / 2;
  wall.castShadow = wall.receiveShadow = true;
  wall.name = 'tire';
  g.add(wall);
  const ringG = new THREE.RingGeometry(r * .70, r, segs);
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(ringG, M.rubber);
    ring.rotation.y = s * Math.PI / 2;
    ring.position.x = s * (w * .5);
    ring.castShadow = true;
    g.add(ring);
  }
  // Rim lip + spokes sit on the outer FACE of the wheel so they read from the side.
  const lipFace = new THREE.RingGeometry(r * .58, r * .72, segs);
  const nSpoke = Qd >= 2 ? 6 : 5;
  const spokeG = new THREE.BoxGeometry(w * .06, r * .11, r * .46);
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(lipFace, M.chrome);
    f.name = s === 1 ? 'rim' : '';
    f.rotation.y = s * Math.PI / 2;
    f.position.x = s * (w * .5 + .006);
    g.add(f);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * .17, 12), M.chrome);
    cap.rotation.y = s * Math.PI / 2;
    cap.position.x = s * (w * .5 + .008);
    g.add(cap);
    for (let i = 0; i < nSpoke; i++) {
      const sp = new THREE.Mesh(spokeG, M.rim);
      sp.rotation.x = i * Math.PI * 2 / nSpoke;
      sp.position.x = s * (w * .5 + .004);
      g.add(sp);
    }
  }
  g.userData.proc = 1;
  prepWheel(g, r);
  return mergeWheelParts(g);
}

function addMesh(root, geo, mat, name, shadow) {
  const m = mesh(geo, mat, name, shadow);
  if (m) root.add(m);
  return m;
}

export function buildCarModel(kind, Q = { name: 'med' }, opt = {}) {
  try {
    const S = specOf(kind);
    const Qd = detailOf(Q);
    const M = mats(Q);
    const tint = opt.tint || '#8a8f94';
    const root = new THREE.Group();
    root.name = 'car-' + S.kind;
    root.userData.proc = 1;
    root.userData.L = S.L;
    root.userData.kind = S.kind;

    const buckets = { paint: [], glass: [], chrome: [], dark: [], interior: [], seat: [], head: [], tail: [], glassMirror: [] };
    const bevel = Qd >= 2 ? .13 : Qd >= 1 ? .11 : .08;
    const bseg = Qd >= 2 ? 7 : Qd >= 1 ? 5 : 3;
    const curve = Qd >= 2 ? 28 : 20;

    addChassis(buckets, S, bseg);
    const hull = extrudeZY(hullShape(S), S.W, bevel, bseg, curve);
    if (hull) buckets.paint.push(hull);
    addHood(buckets, S, bseg);
    addCabFill(buckets, S, bseg);
    const roof = roofShape(S);
    if (roof) {
      const rg = extrudeZY(roof, S.W * .86, Math.max(.05, bevel * .7), bseg, curve);
      if (rg) buckets.paint.push(rg);
    }
    addFenders(buckets, S, bseg);
    addRocker(buckets, S, bseg);
    addPillars(buckets, S);
    addWindows(buckets, S, Qd >= 2 ? 4 : 2);
    addTrim(buckets, S, Qd, bseg);
    addExtras(buckets, S, bseg);
    if (Qd >= 1) addInterior(buckets, S, Qd);

    addMesh(root, mergeSafe(buckets.paint), M.paint(opt.noTint ? '#e8e8e8' : tint), 'body', true);
    const gl = addMesh(root, mergeSafe(buckets.glass), M.glass, 'glass', false);
    if (gl) gl.renderOrder = 2;
    addMesh(root, mergeSafe(buckets.chrome), M.chrome, 'chrome', false);
    addMesh(root, mergeSafe(buckets.dark), M.dark, 'trim', false);
    addMesh(root, mergeSafe(buckets.interior), M.interior, 'interior', false);
    addMesh(root, mergeSafe(buckets.seat), M.seat, 'seats', false);
    addMesh(root, mergeSafe(buckets.head), M.head, 'headLenses', false);
    addMesh(root, mergeSafe(buckets.tail), M.tail, 'tailLenses', false);
    addMesh(root, mergeSafe(buckets.glassMirror), M.glassMirror, 'mirrorGlass', false);

    // Wheels sit in the arches, slightly inset from the fender outer face so the rim is visible
    const xw = S.hw - S.tireW * .22;
    const names = [
      ['wheel-front-left', xw, S.wheelZ[0]],
      ['wheel-front-right', -xw, S.wheelZ[0]],
      ['wheel-back-left', xw, S.wheelZ[1]],
      ['wheel-back-right', -xw, S.wheelZ[1]],
    ];
    if (S.wheelZ[2] != null) names.push(['wheel-tag-left', xw, S.wheelZ[2]], ['wheel-tag-right', -xw, S.wheelZ[2]]);
    if (S.wheelZ[3] != null) names.push(['wheel-tag2-left', xw, S.wheelZ[3]], ['wheel-tag2-right', -xw, S.wheelZ[3]]);
    for (const [name, x, z] of names) {
      const w = makeWheel(S, Qd, M);
      w.name = name;
      w.position.set(x, S.tireR, z);
      root.add(w);
    }
    flushWheelsToFenders(root);
    return root;
  } catch (e) {
    try { console.warn('[carKit]', kind, e); } catch (err) { /* ignore */ }
    return null;
  }
}

export function buildCarModels(Q = { name: 'med' }) {
  const M = {};
  try { preloadCarTex && preloadCarTex(); } catch (e) { /* optional */ }
  for (const k of CAR_KINDS) {
    const m = buildCarModel(k, Q, { tint: '#8a8f94' });
    if (m) M[k] = m;
  }
  return M;
}

export { detailOf, mats as carMats, makeWheel as carWheel };
