// Higher-quality procedural weapons (original, no brand logos).
// Shared materials, geometries merged per material, 12–16 segment rounds.
// Frame: grip at origin, barrel/blade along +Z. © Lone Keem Studios.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MATS = {};
function texMetal() {
  if (MATS._metalTex) return MATS._metalTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#888'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 80; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * .12})`;
    g.fillRect(0, Math.random() * 64, 64, 1);
  }
  for (let i = 0; i < 200; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * .15})`;
    g.fillRect(Math.random() * 64, Math.random() * 64, 2, 1);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  MATS._metalTex = t; return t;
}
function texWood() {
  if (MATS._woodTex) return MATS._woodTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6b4527'; g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y++) {
    g.fillStyle = `rgba(40,20,8,${0.08 + Math.sin(y * .3) * .08})`;
    g.fillRect(0, y, 64, 1);
  }
  for (let i = 0; i < 18; i++) {
    g.strokeStyle = `rgba(30,14,6,${0.15 + Math.random() * .2})`;
    g.beginPath(); g.moveTo(Math.random() * 64, 0); g.quadraticCurveTo(32, 64, Math.random() * 64, 128); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  MATS._woodTex = t; return t;
}
const mat = (k, c, m = .1, r = .6, extra = {}) => MATS[k] || (MATS[k] = new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...extra }));
const M = () => ({
  gun: mat('gun', '#3a3e44', .62, .36, { roughnessMap: texMetal() }),
  poly: mat('poly', '#16171a', .08, .62),
  steel: mat('steel', '#c4c8cc', .72, .32, { roughnessMap: texMetal() }),
  wood: mat('wood', '#7a5130', .04, .62, { map: texWood(), roughnessMap: texWood() }),
  olive: mat('olive', '#4b5236', .35, .58),
  brass: mat('brass', '#b8923a', .82, .28),
  rust: mat('rust', '#6e3f26', .55, .78),
  red: mat('red', '#8c1a14', .3, .55),
  orange: mat('orange', '#d0691a', .2, .55),
  tape: mat('tape', '#2c2a26', 0, .95),
  lens: mat('lens', '#3a5a78', .2, .05, { emissive: '#101e2c' }),
  white: mat('white', '#d8d6cc', 0, .8),
  blood: mat('blood', '#4a0c0c', .1, .35),
  canvas: mat('canvas', '#6b6a4a', 0, .95),
  chrome: mat('chrome', '#d4d8dc', .85, .18),
  glass: mat('glass', '#8fb0a0', .1, .1, { transparent: true, opacity: .55 }),
  green: mat('green', '#2f5a34', .2, .5),
  bone: mat('bone', '#cfc6a8', 0, .8),
});

class B {
  constructor() { this.p = {}; this.m = M(); }
  put(k, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.toNonIndexed(); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); g.deleteAttribute('uv');
    (this.p[k] = this.p[k] || []).push(g); return this;
  }
  box(k, w, h, d, x, y, z, rx, ry, rz) { return this.put(k, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  cz(k, r, len, x, y, z, rt = r, seg = 14) { const g = new THREE.CylinderGeometry(rt, r, len, seg); g.rotateX(Math.PI / 2); return this.put(k, g, x, y, z); }
  cy(k, r, len, x, y, z, rt = r, seg = 14) { return this.put(k, new THREE.CylinderGeometry(rt, r, len, seg), x, y, z); }
  cx(k, r, len, x, y, z, seg = 14) { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); return this.put(k, g, x, y, z); }
  sph(k, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) { const g = new THREE.SphereGeometry(r, seg, 8); g.scale(sx, sy, sz); return this.put(k, g, x, y, z); }
  cap(k, r, len, x, y, z, rx = 0) { const g = new THREE.CapsuleGeometry(r, len, 4, 10); return this.put(k, g, x, y, z, rx); }
  torus(k, r, tube, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16) { return this.put(k, new THREE.TorusGeometry(r, tube, 8, seg), x, y, z, rx, ry, rz); }
  build(L, muzzleY = .022) {
    const g = new THREE.Group();
    for (const k in this.p) {
      const mesh = new THREE.Mesh(mergeGeometries(this.p[k]), this.m[k]);
      mesh.castShadow = true; g.add(mesh);
    }
    if (L != null) { const mz = new THREE.Object3D(); mz.position.set(0, muzzleY, L - .03); mz.name = 'muzzle'; g.add(mz); }
    return g;
  }
}

function grip(b, x = 0, z = -.02, tilt = .22, k = 'poly') {
  b.box(k, .036, .13, .052, x, -.075, z, tilt);
  b.box(k, .038, .018, .054, x, -.02, z + .006, tilt * .4);
  // finger grooves
  for (let i = 0; i < 3; i++) b.box('gun', .038, .006, .054, x, -.05 - i * .022, z - .002, tilt);
  b.box('gun', .038, .007, .054, x, -.145, z - .032, tilt);
}
function guard(b, z = .035, y = -.04) {
  b.box('gun', .008, .032, .007, 0, y, z + .038);
  b.box('gun', .008, .007, .082, 0, y - .016, z);
  b.box('gun', .008, .032, .007, 0, y, z - .038);
  b.box('gun', .006, .018, .006, 0, y + .006, z + .006, -.35);
  // trigger
  b.box('gun', .006, .02, .01, 0, y - .002, z + .004, -.4);
}
function sights(b, y, zFront, zRear) {
  b.box('gun', .006, .016, .012, 0, y, zFront);
  b.box('gun', .004, .01, .006, -.01, y - .002, zRear);
  b.box('gun', .004, .01, .006, .01, y - .002, zRear);
  b.box('gun', .028, .004, .01, 0, y - .008, zRear);
}
function mag(b, x, y, z, h = .12, d = .035, curve = 0, k = 'gun') {
  b.box(k, .03, h, d, x, y, z, curve);
  b.box('poly', .032, .01, d + .004, x, y - h / 2, z);
  for (let i = 0; i < 4; i++) b.box('poly', .031, .003, d + .002, x, y - h * .3 + i * (h * .15), z);
}
function stock(b, k, z0, len, h0 = .075, h1 = .1, y = .0) {
  b.box(k, .042, h0, len, 0, y, z0 - len / 2, .05);
  b.box(k, .044, h0 * .7, len * .55, 0, y - .01, z0 - len * .35, .12);
  b.box('poly', .046, h1, .024, 0, y - .01, z0 - len - .01);
}
function rail(b, z, y, len) {
  b.box('gun', .028, .008, len, 0, y, z);
  for (let i = 0; i < 8; i++) b.box('poly', .03, .004, .012, 0, y + .006, z - len / 2 + .02 + i * (len / 8));
}
function muzzleBrake(b, z, y, r = .012) {
  b.cz('steel', r * 1.15, .03, 0, y, z, r * 1.15, 12);
  b.cz('gun', r * .85, .01, 0, y, z + .02, r * .85, 12);
  b.box('gun', r * 2.4, r * .5, .008, 0, y, z);
}
function scope(b, z, y, len = .2, r = .022) {
  b.cz('gun', r, len, 0, y, z);
  b.cz('gun', r * 1.35, .04, 0, y, z + len / 2 - .01);
  b.cz('gun', r * 1.25, .035, 0, y, z - len / 2 + .01);
  b.cz('lens', r * 1.05, .003, 0, y, z + len / 2 + .012);
  b.cz('lens', r * .9, .002, 0, y, z - len / 2 - .01);
  b.cy('gun', .011, .04, 0, y - .035, z + .02);
  b.cy('gun', .011, .04, 0, y - .035, z - .05);
  b.box('gun', .008, .015, .1, 0, y - .052, z - .015);
}

const GUNS = {
  pistol(b) {
    b.box('gun', .034, .036, .16, 0, .038, .07); // slide
    for (let i = 0; i < 6; i++) b.box('poly', .036, .01, .006, 0, .04, .01 + i * .012); // serrations
    b.box('poly', .036, .04, .15, 0, .01, .05); // frame
    b.cz('steel', .0075, .028, 0, .038, .165, .007, 12);
    grip(b); guard(b, .045); sights(b, .062, .15, -.01);
    mag(b, 0, -.15, -.02, .022, .04);
    b.box('poly', .02, .008, .04, 0, .02, .1);
    return .2;
  },
  revolver(b) {
    b.cz('gun', .013, .16, 0, .04, .175, .013, 14);
    b.cz('steel', .014, .022, 0, .04, .26, .011, 12);
    b.cz('gun', .034, .058, 0, .034, .05, .034, 16); // cylinder
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      b.cz('brass', .0065, .056, Math.sin(a) * .022, .034 + Math.cos(a) * .022, .05);
    }
    b.box('gun', .032, .05, .11, 0, .004, -.01);
    b.box('wood', .042, .125, .056, 0, -.075, -.045, .28);
    b.box('gun', .01, .032, .02, 0, .07, -.05, -.4);
    guard(b, .02, -.04); sights(b, .066, .255, -.04);
    return .26;
  },
  smg(b) {
    b.box('gun', .044, .055, .26, 0, .024, .12);
    b.box('poly', .048, .032, .18, 0, -.016, .1);
    b.cz('steel', .011, .12, 0, .028, .32);
    b.cz('gun', .016, .04, 0, .028, .38);
    muzzleBrake(b, .4, .028, .011);
    grip(b, 0, -.03, .2); guard(b, .06);
    mag(b, 0, -.15, .1, .22, .028, -.12);
    b.box('poly', .032, .05, .1, 0, -.04, .22);
    rail(b, .12, .058, .2);
    b.cz('gun', .004, .18, 0, .028, -.16, .004, 8); // folding stock tube
    b.box('gun', .014, .05, .008, 0, .02, -.24);
    b.box('poly', .032, .07, .02, 0, 0, -.3);
    return .36;
  },
  shotgun(b) {
    b.cz('gun', .013, .64, 0, .034, .4, .013, 14);
    b.cz('gun', .012, .52, 0, -.004, .34, .012, 14); // tube
    b.cz('steel', .014, .02, 0, -.004, .61, .012);
    b.cz('steel', .012, .014, 0, .034, .725);
    b.box('wood', .05, .052, .24, 0, -.008, .32);
    b.box('gun', .052, .068, .2, 0, .018, .07);
    stock(b, 'wood', -.06, .32, .065, .11, .016);
    b.box('poly', .042, .1, .024, 0, -.002, -.39);
    b.cy('wood', .012, .04, 0, -.06, -.03);
    guard(b, .01);
    b.box('gun', .008, .014, .1, 0, .066, .16);
    b.sph('gun', .009, 0, .062, .73);
    return .75;
  },
  rifle(b) {
    b.box('gun', .046, .07, .3, 0, .022, .08);
    b.box('poly', .05, .048, .36, 0, .016, .38); // handguard, meets the receiver
    for (let i = 0; i < 5; i++) b.box('gun', .052, .006, .03, 0, .016, .34 + i * .05);
    b.cz('gun', .01, .32, 0, .022, .58);
    b.cz('gun', .016, .05, 0, .022, .7);
    muzzleBrake(b, .74, .022, .01);
    rail(b, .22, .068, .5);
    b.box('gun', .008, .028, .008, 0, .09, .14);
    b.box('gun', .008, .026, .008, 0, .086, .66);
    grip(b, 0, -.04, .25); guard(b, .04);
    mag(b, 0, -.12, .12, .18, .04, -.18);
    b.box('poly', .042, .09, .03, 0, -.035, .38);
    stock(b, 'poly', -.07, .28, .07, .1, 0);
    return .7;
  },
  sniper(b) {
    b.box('gun', .042, .068, .26, 0, .022, .05);
    b.cz('gun', .012, .66, 0, .026, .62, .012, 14);
    b.cz('gun', .018, .07, 0, .026, .96);
    muzzleBrake(b, 1.0, .026, .012);
    b.box('wood', .046, .058, .42, 0, -.008, .32);
    stock(b, 'wood', -.08, .32, .078, .12, 0);
    b.box('wood', .042, .11, .06, 0, -.07, -.05, .3);
    scope(b, .14, .108, .28, .026);
    b.cx('steel', .009, .05, .05, .048, -.07);
    b.sph('steel', .014, .075, .048, -.07);
    b.box('gun', .01, .1, .01, .03, -.04, .82, .25);
    b.box('gun', .01, .1, .01, -.03, -.04, .82, -.25);
    mag(b, 0, -.06, .02, .036, .08);
    return .95;
  },
  saw(b) {
    b.box('olive', .1, .1, .3, 0, 0, .1);
    b.cz('gun', .013, .38, 0, .032, .52);
    b.cz('gun', .02, .08, 0, .032, .7);
    muzzleBrake(b, .76, .032, .013);
    rail(b, .16, .072, .48);
    b.box('olive', .1, .12, .1, .08, -.07, .1);
    for (let i = 0; i < 5; i++) b.cx('brass', .007, .04, .09, -.01, i * .01);
    b.cy('gun', .008, .14, .03, -.13, .64, .008, 8);
    b.cy('gun', .008, .14, -.03, -.13, .64, .008, 8);
    b.box('poly', .04, .1, .03, 0, -.05, -.22);
    stock(b, 'poly', -.14, .2, .08, .12, 0);
    grip(b, 0, -.05, .25); guard(b, .03, -.05);
    return .85;
  },
  lever(b) {
    b.cz('gun', .0125, .56, 0, .03, .34, .0125, 14);
    b.cz('gun', .01, .48, 0, -.004, .31, .01, 14);
    b.box('gun', .036, .058, .16, 0, .016, .02);
    b.box('brass', .038, .04, .1, 0, .002, .03);
    b.box('wood', .042, .046, .2, 0, -.01, .38);
    stock(b, 'wood', -.06, .32, .068, .11, 0);
    // lever loop
    b.torus('brass', .055, .007, 0, -.07, -.02, Math.PI / 2, 0, 0, 18);
    b.box('gun', .008, .012, .006, 0, .062, .6);
    b.box('gun', .028, .014, .01, 0, .06, .1);
    return .8;
  },
  auto12(b) {
    b.box('gun', .05, .068, .36, 0, .022, .1);
    b.cz('gun', .014, .32, 0, .032, .46);
    b.cz('gun', .02, .07, 0, .032, .62);
    muzzleBrake(b, .66, .032, .014);
    b.box('poly', .055, .055, .22, 0, -.004, .36);
    b.cy('poly', .06, .06, 0, -.06, .16, .06, 16); // drum
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      b.cy('gun', .008, .062, Math.sin(a) * .04, -.06 + Math.cos(a) * .04, .16, .008, 8);
    }
    b.box('poly', .04, .08, .03, 0, -.04, .38);
    grip(b, 0, -.03, .2); guard(b, .03);
    stock(b, 'poly', -.07, .26, .06, .09, 0);
    rail(b, .22, .066, .28);
    return .6;
  },
  handcannon(b) {
    b.box('chrome', .042, .05, .28, 0, .042, .12);
    b.box('chrome', .046, .03, .26, 0, .006, .12);
    for (let i = 0; i < 5; i++) b.box('gun', .048, .01, .008, 0, .044, .02 + i * .016);
    b.cz('chrome', .013, .06, 0, .042, .28);
    b.cz('gun', .008, .02, 0, .042, .3);
    grip(b, 0, -.03, .22, 'poly'); guard(b, .02, -.045);
    sights(b, .078, .24, 0);
    mag(b, 0, -.15, -.03, .022, .042);
    return .3;
  },
  harpoon(b) {
    b.cz('steel', .007, .74, 0, .032, .48);
    b.cz('gun', .018, .52, 0, .032, .26);
    b.cz('steel', .011, .16, 0, .032, .9, 0, 8);
    b.box('wood', .042, .05, .32, 0, -.01, 0);
    b.box('wood', .036, .07, .06, 0, -.07, -.07, .25);
    b.cz('gun', .0028, .5, 0, .026, .22, .0028, 6);
    b.cx('gun', .01, .04, 0, .06, .45);
    b.box('rust', .03, .05, .03, 0, .05, .02);
    b.box('gun', .014, .06, .006, 0, .055, .97);
    return .9;
  },
  minigun(b) {
    b.cz('gun', .06, .3, 0, 0, .1, .06, 16);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      b.cz('steel', .007, .55, Math.sin(a) * .036, Math.cos(a) * .036 + .03, .5);
    }
    b.cz('gun', .044, .024, 0, .03, .74, .044, 16);
    b.cz('gun', .044, .024, 0, .03, .4, .044, 16);
    b.box('olive', .12, .15, .22, 0, -.02, -.05);
    b.box('poly', .036, .16, .036, 0, .13, .05);
    grip(b, 0, -.02);
    b.cx('gun', .014, .16, 0, .05, -.12);
    b.box('olive', .08, .09, .1, .1, -.1, 0);
    for (let i = 0; i < 6; i++) b.cx('brass', .008, .03, .1, -.065 + i * .01, 0);
    return .8;
  },
  crossbow(b) {
    b.box('wood', .046, .058, .55, 0, 0, .22);
    b.box('gun', .042, .04, .2, 0, .022, .1);
    stock(b, 'wood', -.06, .22, .07, .1, 0);
    // limbs
    b.box('gun', .64, .016, .028, 0, .032, .58);
    b.box('gun', .016, .016, .05, .32, .032, .55);
    b.box('gun', .016, .016, .05, -.32, .032, .55);
    b.box('white', .004, .004, .62, 0, .026, .56); // string
    b.cz('steel', .004, .5, 0, .044, .35);
    b.cz('red', .006, .03, 0, .044, 0);
    b.box('poly', .03, .06, .03, 0, -.05, .05);
    return .6;
  },
  flamer(b) {
    b.cz('steel', .012, .6, 0, .022, .46, .012, 14);
    b.cz('gun', .02, .1, 0, .022, .76, .014);
    b.cz('red', .062, .36, 0, -.06, .12, .062, 16);
    b.cz('chrome', .022, .024, 0, -.06, .32, .022);
    b.cy('gun', .025, .02, 0, 0, .15, .02);
    b.box('poly', .05, .08, .18, 0, 0, .05);
    grip(b, 0, -.04, .22);
    b.box('wood', .046, .05, .16, 0, -.01, .4);
    b.cz('gun', .004, .22, .04, -.02, .22, .004, 6);
    b.sph('orange', .012, 0, .05, .8);
    b.box('gun', .006, .04, .006, 0, .07, .81);
    return .75;
  },
  launcher(b) {
    b.cz('olive', .052, .56, 0, .042, .22, .052, 16);
    b.cz('gun', .064, .05, 0, .042, .52, .064, 16);
    b.cz('gun', .062, .05, 0, .042, -.04, .06, 16);
    b.box('gun', .042, .06, .08, 0, .108, .35);
    b.box('lens', .022, .022, .006, 0, .124, .39);
    b.cy('poly', .018, .1, 0, -.05, .1, .018);
    grip(b, 0, -.02);
    b.box('poly', .03, .08, .03, 0, -.05, .3);
    b.box('red', .054, .03, .05, 0, .042, .54);
    return .55;
  },
};

const MELEE = {
  bat(b) {
    b.sph('wood', .022, 0, 0, -.03, 1, 1, .7);
    b.cz('wood', .018, .28, 0, 0, .11, .017, 12);
    b.cz('wood', .034, .58, 0, 0, .50, .018, 12);
    b.sph('wood', .034, 0, 0, .79, 1, 1, 1.1);
    b.cz('tape', .02, .2, 0, 0, .05, .02, 12);
    b.box('blood', .05, .025, .06, 0, .02, .74, 0, .4, 0);
  },
  pan(b) {
    b.cz('gun', .014, .28, 0, 0, .14);
    b.cz('gun', .018, .02, 0, 0, .29, .014, 10);
    b.cy('gun', .16, .032, 0, 0, .46, .13, 24);
    b.cy('gun', .155, .01, 0, .02, .46, .155, 24); // rim
    b.cy('rust', .1, .006, 0, .02, .46, .1, 18);
  },
  machete(b) {
    b.box('poly', .03, .032, .14, 0, 0, 0);
    b.box('gun', .032, .036, .01, 0, 0, .075);
    b.cy('steel', .005, .036, 0, 0, 0);
    // tapered blade
    b.box('steel', .07, .005, .42, 0, 0, .31);
    b.box('steel', .05, .005, .12, 0, 0, .56, 0, 0, .15);
    b.box('steel', .09, .005, .1, 0, 0, .64);
    b.box('blood', .04, .007, .1, 0, 0, .5);
  },
  axe(b) {
    b.cz('wood', .02, .86, 0, 0, .32, .017, 10);
    b.cz('tape', .023, .18, 0, 0, 0);
    b.box('red', .12, .034, .15, .06, 0, .66);
    b.box('steel', .11, .01, .15, .14, 0, .68);
    b.box('steel', .04, .028, .04, 0, 0, .55);
    b.box('blood', .05, .012, .06, .15, 0, .7);
  },
  chainsaw(b) {
    b.box('orange', .1, .14, .28, 0, 0, .12);
    b.box('poly', .09, .05, .2, 0, .09, .1);
    b.box('gun', .028, .09, .52, 0, 0, .5);
    b.cx('gun', .04, .03, 0, 0, .76, 14);
    for (let i = 0; i < 16; i++) b.box('steel', .034, .007, .012, 0, .047, .26 + i * .032);
    b.cx('steel', .02, .03, 0, 0, .27, 10);
    b.box('poly', .02, .02, .22, 0, .11, -.1);
    b.cy('poly', .018, .12, 0, .07, -.12);
    b.box('red', .03, .06, .05, .06, 0, 0);
  },
  katana(b) {
    b.cz('white', .017, .22, 0, 0, .06, .017, 10);
    for (let i = 0; i < 8; i++) b.box('poly', .036, .007, .007, 0, 0, -.04 + i * .028, 0, 0, .6);
    b.cz('gun', .016, .02, 0, 0, -.06, .018, 10);
    b.box('brass', .07, .06, .012, 0, 0, .18);
    b.box('steel', .026, .005, .72, 0, 0, .56);
    b.box('white', .012, .003, .72, 0, -.005, .56);
    b.box('steel', .026, .005, .03, 0, 0, .93);
  },
  tomahawk(b) {
    b.cz('wood', .017, .5, 0, 0, .2, .014, 10);
    b.cz('tape', .02, .16, 0, 0, .02);
    b.box('steel', .05, .018, .08, .03, 0, .45);
    b.box('steel', .13, .01, .09, .09, 0, .48);
    b.box('gun', .02, .02, .08, 0, 0, .41);
  },
  longsword(b) {
    b.cz('tape', .016, .24, 0, 0, .05, .016, 10);
    b.sph('steel', .024, 0, 0, -.08);
    b.box('steel', .26, .024, .028, 0, 0, .2);
    b.box('steel', .048, .006, 1.0, 0, 0, .73);
    b.box('gun', .01, .008, .9, 0, .005, .73);
    b.box('steel', .04, .006, .04, 0, 0, 1.24);
  },
  crowbar(b) {
    b.cz('steel', .012, .7, 0, 0, .3, .012, 12);
    b.cz('gun', .015, .18, 0, 0, .04, .015, 10);
    b.box('steel', .014, .014, .16, 0, .05, .72, .85);
    b.box('steel', .03, .01, .07, 0, .09, .82, .3);
    b.box('steel', .022, .008, .05, 0, 0, -.08);
    b.box('rust', .016, .01, .08, 0, .01, .5);
  },
  hammer(b) {
    b.cz('wood', .015, .26, 0, 0, .12, .013, 10);
    b.cz('tape', .017, .08, 0, 0, .03, .017, 10);
    b.box('steel', .05, .05, .12, 0, 0, .3);
    b.box('steel', .08, .045, .045, .05, 0, .3);
    b.box('steel', .07, .018, .04, -.05, 0, .31, 0, 0, .5);
  },
  flashlight(b) {
    b.cz('poly', .018, .12, 0, 0, .07, .018, 12);
    b.cz('gun', .026, .05, 0, 0, .155, .022, 12);
    b.cz('lens', .02, .012, 0, 0, .185, .02, 12);
  },
};

export function buildWeaponHQ(id) {
  if (typeof document === 'undefined') return null; // Node / tests without canvas
  if (MELEE[id]) { const b = new B(); MELEE[id](b); return b.build(null); }
  if (GUNS[id]) { const b = new B(); const L = GUNS[id](b); return b.build(L); }
  return null;
}
