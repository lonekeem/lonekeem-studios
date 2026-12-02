// AQG-92: shared cartoon lighthouse (red/white bands, lantern, gallery) plus a cheap rotating night beam.
// The beam is a transparent cone mesh (no shadow-casting lights). One optional non-shadow PointLight
// sits on the nearest tower when the player is close. Used by the island and mainland coastal lights.
import * as THREE from 'three';
import { heightAt } from './ring3.js';

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .92, metalness: extra.metalness ?? 0, ...extra });
}

// Horizontal red / white bands for a cartoon lighthouse shaft. Shared so zone rebuilds reuse the texture.
let _lhStripe;
export function lighthouseStripeTex() {
  if (_lhStripe) return _lhStripe;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const bands = 7, h = c.height / bands;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? '#c43b2e' : '#f3efe6';
    g.fillRect(0, Math.floor(i * h), c.width, Math.ceil(h) + 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  _lhStripe = t;
  return t;
}

// Shared beam / glow so 4 towers stay 1 extra material + 1 geometry.
let _beamGeo, _beamMat, _glowMat, _glowGeo;
function beamAssets() {
  if (!_beamGeo) {
    _beamGeo = new THREE.ConeGeometry(7.5, 96, 12, 1, true);
    _beamGeo.translate(0, -48, 0);
    _beamMat = new THREE.MeshBasicMaterial({
      color: '#fff4c8', transparent: true, opacity: .11, depthWrite: false,
      side: THREE.DoubleSide, fog: true, toneMapped: false,
    });
    _glowGeo = new THREE.SphereGeometry(1.15, 10, 8);
    _glowMat = new THREE.MeshBasicMaterial({
      color: '#ffe9a0', transparent: true, opacity: .42, depthWrite: false,
      fog: true, toneMapped: false,
    });
  }
  return { geo: _beamGeo, mat: _beamMat, glowGeo: _glowGeo, glowMat: _glowMat };
}

function scatterRocks(g, r0) {
  const dark = std('#5a554c', { roughness: .96 });
  const mid = std('#6a6560', { roughness: .95 });
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2;
    const dist = r0 + 1.15 + (i % 3) * 0.7;
    const s = 0.55 + (i % 3) * 0.28;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), i % 2 ? dark : mid);
    rock.position.set(Math.cos(a) * dist, s * 0.35, Math.sin(a) * dist);
    rock.rotation.set(a * .4, a, a * .2);
    rock.userData.noGrass = 1;
    rock.castShadow = false;
    rock.receiveShadow = true;
    g.add(rock);
  }
}

// Smooth cartoon lighthouse: tapered striped shaft, door, lantern room with glass + lamp, railing gallery.
// face is a yaw (door sits on the +z side of the unrotated tower).
export function lighthouse(group, col, x, z, first, W, look = {}) {
  const y = look.y != null ? look.y : heightAt(W, x, z);
  const h = look.h || 11.4;
  const r0 = look.r0 || 1.85;
  const r1 = look.r1 || 1.12;
  const face = look.face || 0;
  const tag = look.tag || 'lighthouse';
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = face; g.name = 'lh-' + tag; group.add(g);
  const white = std(look.white || '#efe8dc');
  const red = std(look.red || '#c43b2e');
  const dark = std('#3a2a22');
  const metal = std('#c5cdd2', { metalness: .35, roughness: .4 });
  const glass = new THREE.MeshStandardMaterial({ color: '#9ad6ea', emissive: '#000000', emissiveIntensity: 0, roughness: .18, metalness: .15, transparent: true, opacity: .42, side: THREE.DoubleSide });
  // plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.4, r0 + 0.52, 0.42, 14), white);
  plinth.position.y = 0.21; g.add(plinth);
  // tapered striped shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 16), new THREE.MeshStandardMaterial({ map: lighthouseStripeTex(), roughness: .86, metalness: 0 }));
  shaft.position.y = 0.42 + h / 2; g.add(shaft);
  // door + frame on the +z face
  const doorZ = r0 - 0.08;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.72, 0.1), dark);
  frame.position.set(0, 0.95, doorZ); g.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.48, 0.08), std('#5a3a28'));
  door.position.set(0, 0.88, doorZ + 0.05); g.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), metal);
  knob.position.set(0.2, 0.85, doorZ + 0.1); g.add(knob);
  // gallery deck
  const deckY = 0.42 + h;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.62, r1 + 0.62, 0.12, 16), white);
  deck.position.y = deckY; g.add(deck);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.66, r1 + 0.58, 0.08, 16), red);
  lip.position.y = deckY + 0.08; g.add(lip);
  // railing: posts + hoop
  const railR = r1 + 0.55;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(railR, 0.045, 6, 18), metal);
  hoop.rotation.x = Math.PI / 2; hoop.position.y = deckY + 0.72; g.add(hoop);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 5), metal);
    post.position.set(Math.cos(a) * railR, deckY + 0.4, Math.sin(a) * railR);
    g.add(post);
  }
  // lantern room
  const lanH = 1.35, lanY = deckY + 0.12 + lanH / 2, lanR = r1 * 0.72;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(lanR, lanR, lanH, 12, 1, true), glass);
  lantern.position.y = lanY; g.add(lantern);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, lanH, 0.06), white);
    bar.position.set(Math.cos(a) * lanR, lanY, Math.sin(a) * lanR);
    g.add(bar);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe6a0', toneMapped: false }));
  lamp.position.y = lanY; g.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(lanR + 0.18, 0.85, 12), red);
  cap.position.y = deckY + 0.12 + lanH + 0.42; g.add(cap);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), std('#f4e08a', { metalness: .45, roughness: .35 }));
  ball.position.y = deckY + 0.12 + lanH + 0.9; g.add(ball);
  if (look.rocks) scatterRocks(g, r0);

  // Night beam + halo: cheap meshes, no extra shadow lights. Hidden in daylight by tickLighthouses.
  const { geo, mat, glowGeo, glowMat } = beamAssets();
  const piv = new THREE.Group(); piv.position.y = lanY; piv.rotation.y = look.phase || 0; piv.visible = false; piv.name = 'lh-beam';
  const beam = new THREE.Mesh(geo, mat); beam.rotation.z = Math.PI / 2; beam.frustumCulled = false; beam.userData.noGrass = 1; beam.renderOrder = 4;
  piv.add(beam); g.add(piv);
  const glow = new THREE.Mesh(glowGeo, glowMat); glow.position.y = lanY; glow.visible = false; glow.userData.noGrass = 1; glow.renderOrder = 3; g.add(glow);

  const pad = r0 + 0.6;
  if (first) col.add(x - pad, x + pad, z - pad, z + pad, tag, true);

  const rec = { group: g, piv, lamp, glow, glass, x, z, y, lanY: y + lanY, tag, spin: look.spin || 0.42 };
  const list = (W.lighthouses || (W.lighthouses = []));
  const idx = list.findIndex(L => Math.hypot(L.x - x, L.z - z) < 1);
  if (idx >= 0) list[idx] = rec; else list.push(rec);
  return rec;
}

// Rotate beams and fade them with the town night clock (lampK). One non-shadow PointLight on the nearest tower.
export function tickLighthouses(W, dt, lampK, me) {
  const list = W && W.lighthouses;
  if (!list) return;
  const on = lampK > 0.02;
  if (_beamMat) _beamMat.opacity = 0.07 + 0.08 * Math.min(1, lampK);
  if (_glowMat) _glowMat.opacity = 0.22 + 0.28 * Math.min(1, lampK);
  let near = null, nearD = 55;
  for (let i = list.length - 1; i >= 0; i--) {
    const L = list[i];
    if (!L || !L.group || !L.group.parent) { list.splice(i, 1); continue; }
    if (L.piv) {
      L.piv.visible = on;
      if (on) L.piv.rotation.y += dt * (L.spin || 0.42);
    }
    if (L.glow) L.glow.visible = on;
    if (L.lamp && L.lamp.material && L.lamp.material.color) L.lamp.material.color.set(on ? '#fff6c4' : '#ffe6a0');
    if (L.glass) { L.glass.emissive.set(on ? '#fff0c0' : '#000000'); L.glass.emissiveIntensity = on ? 0.85 * lampK : 0; }
    if (me && on) {
      const d = Math.hypot((me.x || 0) - L.x, (me.z || 0) - L.z);
      if (d < nearD) { nearD = d; near = L; }
    }
  }
  if (!W._lhLight) {
    const L = new THREE.PointLight('#fff1c2', 0, 28, 1.7);
    L.castShadow = false;
    L.name = 'lh-near';
    (W.root || (W.scene) || null) && (W.root || W.scene).add(L);
    W._lhLight = L;
  }
  const pl = W._lhLight;
  if (!pl) return;
  if (near && on) {
    pl.position.set(near.x, (near.lanY || near.y + 14), near.z);
    pl.intensity = 10 * lampK;
    pl.visible = true;
  } else {
    pl.intensity = 0;
    pl.visible = false;
  }
}

export const LIGHT_PLACES = [
  { id: 'easthead', name: 'East Head Light', x: 750, z: -720, group: 'mainland' },
  { id: 'cinderlight', name: 'Cinder Light', x: 270, z: -1150, group: 'cinder' },
];
