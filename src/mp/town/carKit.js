// Procedural car and truck bodies for Story, Survival, and multiplayer.
// Rounded extruded silhouettes, interiors, rims, lights, bumpers — original
// cartoon style, no brand marks. Shared materials, merged meshes, LODs, try/catch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { preloadCarTex } from './carLook.js';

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
    paint: (tint) => shared('kitP|' + (tint || '#888') + '|' + d, () => {
      const usePhys = d >= 3 && typeof THREE.MeshPhysicalMaterial === 'function';
      const mm = usePhys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial();
      mm.color = new THREE.Color(tint || '#8a8a8a').lerp(new THREE.Color('#ffffff'), .16).multiplyScalar(1.08);
      mm.metalness = d >= 2 ? .32 : .2;
      mm.roughness = d >= 2 ? .34 : .48;
      mm.envMapIntensity = d >= 2 ? 1.2 : .9;
      if (usePhys) { try { mm.clearcoat = .6; mm.clearcoatRoughness = .22; } catch (e) { /* ignore */ } }
      return mm;
    }),
    glass: shared('kitG|' + d, () => new THREE.MeshStandardMaterial({
      color: '#93b8cc', metalness: .25, roughness: .07, transparent: true,
      opacity: d >= 1 ? .38 : .55, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide,
    })),
    chrome: shared('kitC|' + d, () => new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: .88, roughness: .2, envMapIntensity: 1.25 })),
    dark: shared('kitD', () => new THREE.MeshStandardMaterial({ color: '#16181c', metalness: .2, roughness: .62 })),
    rubber: shared('kitR|' + d, () => new THREE.MeshStandardMaterial({ color: '#1a1a1a', metalness: .06, roughness: .86 })),
    rim: shared('kitRim|' + d, () => new THREE.MeshStandardMaterial({ color: '#c5c8ce', metalness: .82, roughness: .28, envMapIntensity: 1.15 })),
    interior: shared('kitI', () => new THREE.MeshStandardMaterial({ color: '#2a2724', metalness: .08, roughness: .78 })),
    seat: shared('kitS', () => new THREE.MeshStandardMaterial({ color: '#3a3530', metalness: .05, roughness: .82 })),
    head: shared('kitH', () => new THREE.MeshStandardMaterial({ color: '#e8e6d8', emissive: '#c8c4a8', emissiveIntensity: .35, roughness: .2, metalness: .3, transparent: true, opacity: .92 })),
    tail: shared('kitT', () => new THREE.MeshStandardMaterial({ color: '#5a1010', emissive: '#3a0000', emissiveIntensity: .4, roughness: .35, metalness: .2 })),
    plastic: shared('kitPl', () => new THREE.MeshStandardMaterial({ color: '#1c1c1e', metalness: .15, roughness: .55 })),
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
  truck: 5.35, police: 4.62, taxi: 4.55, ambulance: 5.85, boxtruck: 6.7, semi: 7.6, military: 5.75,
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
  let W = 1.82, ride = .17, tireR = .32, tireW = .22, wb = 2.70, hood = .74, belt = .86, roof = 1.46;
  if (isSUV) { W = isLux ? 1.94 : 1.90; ride = .22; tireR = .35; tireW = .24; wb = isLux ? 2.88 : 2.80; hood = .86; belt = 1.02; roof = isLux ? 1.72 : 1.74; }
  if (isHatch) { W = 1.78; ride = .15; tireR = .31; tireW = .21; wb = 2.52; hood = .70; belt = .82; roof = 1.38; }
  if (isVan) { W = kind === 'ambulance' ? 2.05 : 1.96; ride = .20; tireR = .34; tireW = .23; wb = kind === 'ambulance' ? 3.35 : 3.15; hood = .92; belt = 1.15; roof = kind === 'ambulance' ? 2.28 : 1.98; }
  if (isPickup) { W = 1.92; ride = .24; tireR = .38; tireW = .25; wb = 3.15; hood = .88; belt = 1.05; roof = 1.82; }
  if (isBox) { W = 2.22; ride = .28; tireR = .40; tireW = .26; wb = 3.85; hood = 1.05; belt = 1.35; roof = 1.95; }
  if (isSemi) { W = 2.35; ride = .32; tireR = .48; tireW = .28; wb = 4.2; hood = 1.22; belt = 1.45; roof = 2.15; }
  if (isMil) { W = 2.18; ride = .38; tireR = .46; tireW = .30; wb = 3.40; hood = 1.08; belt = 1.25; roof = 2.05; }
  if (isPolice) { W = 1.86; ride = .17; tireR = .33; tireW = .22; wb = 2.78; hood = .76; belt = .88; roof = 1.48; }
  const wheelZ = [wb / 2, -wb / 2];
  if (isBox || isSemi) wheelZ.push(-wb / 2 - .7);
  return { kind, L, W, hw: W / 2, y0: ride, ride, tireR, tireW, wb, hood, belt, roof, wheelZ, isSUV, isLux, isHatch, isVan, isPickup, isBox, isSemi, isMil, isPolice, isTaxi };
}

function wellAngles(S) {
  const R = S.tireR + .06, cy = S.tireR, y0 = S.ride;
  const dy = y0 - cy;
  const span = Math.sqrt(Math.max(1e-4, R * R - dy * dy));
  const a0 = Math.atan2(dy, -span); // rear of well
  const a1 = Math.atan2(dy, span);  // front of well
  return { R, cy, span, a0, a1 };
}

function addWell(sh, wz, S) {
  const w = wellAngles(S);
  sh.lineTo(wz - w.span, S.ride);
  sh.absarc(wz, w.cy, w.R, w.a0, w.a1, false);
}

// Side-view shape in (z, y). Top path front→back, underside back→front with wheel wells.
function hullShape(S) {
  const sh = new THREE.Shape();
  const hz = S.L / 2, y0 = S.ride, hood = S.hood, belt = S.belt;
  const zF = hz, zR = -hz;
  const cabA = S.isBox || S.isSemi ? zF - 1.35 : (S.isVan ? zF - 1.05 : zF - 1.35);
  const cabC = S.isPickup || S.isMil ? -.2 : (S.isBox || S.isSemi ? zF - 2.55 : (S.isHatch ? zR + .55 : -1.15));
  const trunkH = S.isHatch || S.isVan || S.isPickup || S.isMil || S.isBox || S.isSemi ? belt : hood;

  sh.moveTo(zF - .02, y0 + .05);
  sh.lineTo(zF, y0 + .16);
  sh.lineTo(zF, hood * .62);
  sh.quadraticCurveTo(zF - .08, hood, zF - .28, hood);
  sh.lineTo(cabA + .15, hood);
  sh.lineTo(cabA, belt);
  sh.lineTo(cabC, belt);
  if (!(S.isBox || S.isSemi)) {
    sh.lineTo(cabC - .12, trunkH);
    sh.lineTo(zR + .28, trunkH);
  }
  sh.lineTo(zR + .1, Math.min(trunkH, belt) * .7);
  sh.lineTo(zR, y0 + .16);
  sh.lineTo(zR + .02, y0 + .05);
  // Underside sits above the wheel mid so tires stay visible in the wells; no through-cut.
  const floorY = Math.max(y0, S.tireR * .52);
  sh.lineTo(zR + .02, floorY);
  sh.lineTo(zF - .02, floorY);
  sh.lineTo(zF - .02, y0 + .05);
  return sh;
}

function roofShape(S) {
  if (S.isBox || S.isSemi) return null;
  const sh = new THREE.Shape();
  const zF = S.L / 2;
  const cabA = S.isBox || S.isSemi ? zF - 1.35 : (S.isVan ? zF - 1.05 : zF - 1.35);
  const cabC = S.isPickup || S.isMil ? -.2 : (S.isBox || S.isSemi ? zF - 2.55 : (S.isHatch ? -S.L / 2 + .55 : -1.15));
  const y0 = S.belt - .01, y1 = S.roof;
  const zA = cabA - .02, zC = cabC + .02;
  sh.moveTo(zA + .2, y0);
  sh.lineTo(zA - .05, y1 - .04);
  sh.quadraticCurveTo((zA + zC) / 2, y1 + .03, zC + .08, y1 - .04);
  if (S.isHatch || S.isVan) sh.lineTo(zC - .2, y0 + (y1 - y0) * .35);
  sh.lineTo(zC, y0);
  sh.lineTo(zA + .2, y0);
  return sh;
}

function extrudeZY(shape, width, bevel, segs) {
  if (!shape) return null;
  const depth = Math.max(.2, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: Math.max(1, segs),
    curveSegments: 16,
    steps: 1,
  });
  // shape x=z, y=y, extrude +Z = width. Map to x=width, y=y, z=length.
  g.rotateY(Math.PI / 2);
  g.translate(depth / 2 + (bevel || 0), 0, 0);
  // After rotateY(90): (x,y,z) -> (-z, y, x). Old x (length) -> z. Old z (0..depth) -> -x.
  // Then translate X by depth/2+bevel to center. Verify in tests.
  g.computeVertexNormals();
  return g;
}

function recenterX(geo) {
  if (!geo) return geo;
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const mid = (b.min.x + b.max.x) / 2;
  if (Math.abs(mid) > 1e-4) geo.translate(-mid, 0, 0);
  return geo;
}

function addPillars(buckets, S) {
  const zF = S.L / 2;
  const cabA = S.isBox || S.isSemi ? zF - 1.35 : (S.isVan ? zF - 1.05 : zF - 1.35);
  const cabC = S.isPickup || S.isMil ? -.2 : (S.isBox || S.isSemi ? zF - 2.55 : (S.isHatch ? -S.L / 2 + .55 : -1.15));
  const y0 = S.belt, y1 = S.roof - .03, h = y1 - y0;
  if (h < .15) return;
  const t = .07, x = S.hw - .06;
  const zs = S.isHatch || S.isVan || S.isPickup || S.isBox || S.isSemi ? [cabA - .05, cabC + .05] : [cabA - .05, (cabA + cabC) / 2, cabC + .05];
  for (const z of zs) for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(t, h, t * 1.2);
    g.translate(s * x, (y0 + y1) / 2, z);
    buckets.paint.push(g);
  }
}

function addWindows(buckets, S, segs) {
  const zF = S.L / 2;
  const cabA = S.isBox || S.isSemi ? zF - 1.35 : (S.isVan ? zF - 1.05 : zF - 1.35);
  const cabC = S.isPickup || S.isMil ? -.2 : (S.isBox || S.isSemi ? zF - 2.55 : (S.isHatch ? -S.L / 2 + .55 : -1.15));
  const y0 = S.belt + .04, y1 = S.roof - .07, h = y1 - y0;
  if (h < .15) return;
  const hw = S.hw - .02;
  const zA = cabA - .02, zC = cabC + .02, mid = (zA + zC) / 2, sideL = Math.abs(zA - zC) - .16;
  if (sideL > .35) {
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(sideL, h, segs, 1);
      g.rotateY(s * Math.PI / 2);
      g.translate(s * (hw + .012), (y0 + y1) / 2, mid);
      buckets.glass.push(g);
    }
  }
  // windshield
  const wW = S.W * .78, wH = Math.hypot(cabA - (cabA - .4), S.roof - S.hood) * .9;
  const wind = new THREE.PlaneGeometry(wW, wH, segs, 2);
  const pos = wind.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const t = y / wH + .5;
    pos.setXYZ(i, x, S.hood + .06 + (S.roof - .08 - S.hood) * t, cabA + .08 - t * .42);
  }
  wind.computeVertexNormals();
  buckets.glass.push(wind);
  // rear window
  if (!(S.isBox || S.isSemi || S.isPickup || S.isMil)) {
    const rW = S.W * .7, rH = h * (S.isHatch ? 1.05 : .85);
    const rear = new THREE.PlaneGeometry(rW, rH, Math.max(1, segs - 1), 1);
    const rp = rear.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i);
      const t = y / rH + .5;
      rp.setXYZ(i, x, y0 + h * t, zC - .04 - t * (S.isHatch ? .22 : .12));
    }
    rear.computeVertexNormals();
    buckets.glass.push(rear);
  }
}

function addInterior(buckets, S, Qd) {
  const zF = S.L / 2;
  const cabA = S.isBox || S.isSemi ? zF - 1.35 : (S.isVan ? zF - 1.05 : zF - 1.35);
  const cabC = S.isPickup || S.isMil ? -.2 : (S.isBox || S.isSemi ? zF - 2.55 : (S.isHatch ? -S.L / 2 + .55 : -1.15));
  const cabL = Math.abs(cabA - cabC);
  if (cabL < .6) return;
  const mid = (cabA + cabC) / 2;
  const floor = new THREE.BoxGeometry(S.W * .78, .04, cabL * .88);
  floor.translate(0, S.belt - .32, mid);
  buckets.interior.push(floor);
  const dashZ = cabA - .28;
  const dash = new THREE.BoxGeometry(S.W * .78, .18, .3);
  dash.translate(0, S.belt - .04, dashZ);
  buckets.interior.push(dash);
  const cluster = new THREE.BoxGeometry(.36, .1, .04);
  cluster.translate(-.32, S.belt + .08, dashZ + .12);
  buckets.dark.push(cluster);
  const seat = (x, z) => {
    const base = new THREE.BoxGeometry(.4, .1, .4);
    base.translate(x, S.belt - .2, z);
    buckets.seat.push(base);
    const back = new THREE.BoxGeometry(.4, .4, .08);
    back.translate(x, S.belt + .02, z - .18);
    buckets.seat.push(back);
  };
  seat(-.36, dashZ - .65);
  seat(.36, dashZ - .65);
  if (cabL > 1.55 && !S.isPickup && !S.isBox && !S.isSemi && !S.isMil) {
    const bench = new THREE.BoxGeometry(S.W * .7, .1, .36);
    bench.translate(0, S.belt - .2, cabC + .45);
    buckets.seat.push(bench);
    const back = new THREE.BoxGeometry(S.W * .7, .38, .08);
    back.translate(0, S.belt + .02, cabC + .28);
    buckets.seat.push(back);
  }
  if (Qd >= 1) {
    const wheel = new THREE.TorusGeometry(.15, .018, 6, 14);
    wheel.rotateY(Math.PI / 2);
    wheel.rotateZ(.4);
    wheel.translate(-.36, S.belt + .12, dashZ + .02);
    buckets.dark.push(wheel);
    const col = new THREE.CylinderGeometry(.02, .02, .22, 6);
    col.rotateX(.85);
    col.translate(-.36, S.belt + .02, dashZ - .08);
    buckets.dark.push(col);
  }
}

function addTrim(buckets, S, Qd) {
  const hz = S.L / 2, hw = S.hw;
  const fb = new THREE.BoxGeometry(S.W * .86, .14, .16);
  fb.translate(0, S.ride + .16, hz - .02);
  buckets.chrome.push(fb);
  const rb = new THREE.BoxGeometry(S.W * .86, .14, .16);
  rb.translate(0, S.ride + .16, -hz + .02);
  buckets.chrome.push(rb);
  const grille = new THREE.BoxGeometry(S.W * .4, .2, .04);
  grille.translate(0, S.hood * .6, hz + .01);
  buckets.dark.push(grille);
  if (Qd >= 2) {
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.BoxGeometry(.014, .16, .025);
      bar.translate(i * .055, S.hood * .6, hz + .03);
      buckets.chrome.push(bar);
    }
  }
  for (const s of [-1, 1]) {
    const arm = new THREE.BoxGeometry(.08, .03, .04);
    arm.translate(s * (hw + .05), S.belt + .1, S.wb / 2 - .2);
    buckets.chrome.push(arm);
    const cap = new THREE.BoxGeometry(.1, .09, .14);
    cap.translate(s * (hw + .14), S.belt + .12, S.wb / 2 - .2);
    buckets.dark.push(cap);
  }
  if (Qd >= 2) {
    for (const s of [-1, 1]) {
      const h1 = new THREE.BoxGeometry(.035, .03, .13);
      h1.translate(s * (hw + .02), S.belt + .02, .12);
      buckets.chrome.push(h1);
    }
  }
  // compact lenses (cars.js will drive emissive on these for proc cars)
  for (const s of [-1, 1]) {
    const head = new THREE.BoxGeometry(.26, .11, .06);
    head.translate(s * (hw - .3), S.hood * .58, hz + .01);
    buckets.head.push(head);
    const tail = new THREE.BoxGeometry(.28, .1, .06);
    tail.translate(s * (hw - .32), S.belt * .65, -hz - .01);
    buckets.tail.push(tail);
  }
}

function addExtras(buckets, S) {
  if (S.isPickup || S.isMil) {
    const bedL = S.L * (S.isMil ? .46 : .4);
    const bedZ = -S.L / 2 + bedL / 2 + .12;
    const floor = new THREE.BoxGeometry(S.W * .88, .06, bedL);
    floor.translate(0, S.belt - .1, bedZ);
    buckets.paint.push(floor);
    for (const s of [-1, 1]) {
      const rail = new THREE.BoxGeometry(.05, .4, bedL);
      rail.translate(s * (S.hw - .05), S.belt + .12, bedZ);
      buckets.paint.push(rail);
    }
    const gate = new THREE.BoxGeometry(S.W * .88, .4, .06);
    gate.translate(0, S.belt + .12, -S.L / 2 + .1);
    buckets.paint.push(gate);
    if (S.isMil) {
      const cover = new THREE.BoxGeometry(S.W * .84, .08, bedL * .9);
      cover.translate(0, S.roof - .12, bedZ);
      buckets.dark.push(cover);
    }
  }
  if (S.isBox) {
    const boxL = S.L * .6, boxH = 2.1, boxZ = -S.L / 2 + boxL / 2 + .2;
    const box = new THREE.BoxGeometry(S.W * .96, boxH, boxL);
    box.translate(0, S.ride + .15 + boxH / 2, boxZ);
    buckets.paint.push(box);
  }
  if (S.isSemi) {
    const boxL = 3.5, boxH = 2.25, boxZ = -S.L / 2 + boxL / 2 + .25;
    const box = new THREE.BoxGeometry(S.W * .94, boxH, boxL);
    box.translate(0, S.ride + .2 + boxH / 2, boxZ);
    buckets.paint.push(box);
  }
  if (S.isPolice) {
    const stripe = new THREE.BoxGeometry(.025, .12, S.L * .68);
    for (const s of [-1, 1]) {
      const g = stripe.clone();
      g.translate(s * (S.hw + .01), S.belt - .06, 0);
      buckets.dark.push(g);
    }
  }
  if (S.isTaxi) {
    const sign = new THREE.BoxGeometry(.48, .14, .2);
    sign.translate(0, S.roof + .1, -.05);
    buckets.paint.push(sign);
  }
}

function makeWheel(S, Qd, M) {
  const r = S.tireR, w = S.tireW, segs = Qd >= 2 ? 16 : Qd >= 1 ? 12 : 8;
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, segs), M.rubber);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = tire.receiveShadow = true;
  tire.name = 'tire';
  g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * .62, r * .62, w * .55, segs), M.rim);
  rim.rotation.z = Math.PI / 2;
  rim.name = 'rim';
  g.add(rim);
  if (Qd >= 2) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .16, r * .16, w * .62, 8), M.chrome);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
    const spokeG = new THREE.BoxGeometry(r * .08, w * .2, r * .55);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(spokeG, M.rim);
      sp.rotation.x = i * Math.PI * 2 / 5;
      g.add(sp);
    }
  }
  g.userData.proc = 1;
  return g;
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

    const buckets = { paint: [], glass: [], chrome: [], dark: [], interior: [], seat: [], head: [], tail: [] };
    const bevel = Qd >= 2 ? .1 : .08;
    const bseg = Qd >= 2 ? 4 : 3;
    const hull = recenterX(extrudeZY(hullShape(S), S.W, bevel, bseg));
    if (hull) buckets.paint.push(hull);
    const roof = roofShape(S);
    if (roof) {
      const rg = recenterX(extrudeZY(roof, S.W * .9, Math.max(.04, bevel * .7), bseg));
      if (rg) buckets.paint.push(rg);
    }
    addPillars(buckets, S);
    addWindows(buckets, S, Qd >= 2 ? 3 : 1);
    addTrim(buckets, S, Qd);
    addExtras(buckets, S);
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

    const xw = S.hw - S.tireW * .35;
    const names = [
      ['wheel-front-left', xw, S.wheelZ[0]],
      ['wheel-front-right', -xw, S.wheelZ[0]],
      ['wheel-back-left', xw, S.wheelZ[1]],
      ['wheel-back-right', -xw, S.wheelZ[1]],
    ];
    if (S.wheelZ[2] != null) names.push(['wheel-tag-left', xw, S.wheelZ[2]], ['wheel-tag-right', -xw, S.wheelZ[2]]);
    for (const [name, x, z] of names) {
      const w = makeWheel(S, Qd, M);
      w.name = name;
      w.position.set(x, S.tireR, z);
      root.add(w);
    }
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

export { detailOf };
