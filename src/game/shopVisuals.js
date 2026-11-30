// Visible shop purchases: armor vests and bought-outfit overlays on the
// already-built character. Story/Survival keep the v1.9.70 Keem (or other
// story) mesh and only add the items the player bought. Safe to call again.
import * as THREE from 'three';
import { OUTFIT } from './looks.js';
import { applyStoryTints } from '../mp/keemStory.js';

const CHEST = ['Spine02', 'spine002', 'DEF-spine002', 'DEF-spine.002', 'mixamorigSpine2', 'Spine1', 'Spine'];
const HEAD = ['Head', 'DEF-head', 'mixamorigHead', 'head'];

function visBone(av, names) {
  if (!av) return null;
  const found = [];
  const consider = (b) => { if (b && b.isBone) found.push(b); };
  if (av.bone) for (const n of names) { try { consider(av.bone(n)); } catch (e) { /* ignore */ } }
  if (av.bones) for (const n of names) consider(av.bones[n] || av.bones[n.replace(/[.]/g, '')]);
  if (av.skin && av.skin.skeleton) {
    const bs = av.skin.skeleton.bones || [];
    for (const n of names) {
      const b = bs.find(x => x.name === n || x.name.replace(/[.]/g, '') === n.replace(/[.]/g, ''));
      if (b) return b;
    }
  }
  const roots = [av.skinRoot, av.root, av.obj, av.model].filter(Boolean);
  for (const r of roots) {
    let hit = null;
    r.traverse(o => {
      if (hit || !o.isBone) return;
      if (names.some(n => o.name === n || o.name.replace(/[.]/g, '') === n.replace(/[.]/g, ''))) hit = o;
    });
    if (hit) return hit;
  }
  if (found[0]) return found[0];
  return null;
}

function clearGroup(av, key) {
  const g = av && av[key];
  if (!g) return;
  try { if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); }); } catch (e) { /* ignore */ }
  av[key] = null;
}

function box(mat, w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function armorGroup(id) {
  const g = new THREE.Group();
  g.name = 'shopArmor';
  const dark = new THREE.MeshStandardMaterial({ color: id === 'vest_riot' ? '#2a2e32' : id === 'vest_combat' ? '#3a3e34' : '#4a5040', roughness: .8, metalness: id === 'vest_riot' ? .35 : .12 });
  const plate = new THREE.MeshStandardMaterial({ color: id === 'vest_riot' ? '#5a6168' : '#2e3228', roughness: .45, metalness: .4 });
  // Sit on the visible chest (Spine02 / DEF-spine002 bind space is near the mid-torso)
  g.add(box(dark, .28, .32, .12, 0, .08, .1));
  if (id === 'vest_combat' || id === 'vest_riot') {
    [-1, 0, 1].forEach(i => g.add(box(plate, .07, .09, .04, i * .08, .1, .16)));
  }
  if (id === 'vest_riot') {
    [-1, 1].forEach(s => g.add(box(dark, .1, .1, .08, s * .16, .2, .04)));
    g.add(box(plate, .22, .06, .08, 0, -.08, .12));
  }
  return g;
}

export function attachArmorVisual(av, armorId) {
  if (!av) return;
  clearGroup(av, '_shopArmor');
  if (!armorId) return;
  const bone = visBone(av, CHEST);
  if (!bone) return;
  const g = armorGroup(armorId);
  bone.add(g);
  av._shopArmor = g;
}

function outfitAccGroup(outfitId) {
  const o = OUTFIT[outfitId];
  if (!o || outfitId === 'varsityB' || outfitId === 'classic') return null;
  const acc = (o.acc || []).filter(a => a && a !== 'hijab' && a !== 'hood'); // hijab stays hidden; hood can clip the story cap
  const g = new THREE.Group();
  g.name = 'shopOutfitAcc';
  const vest = new THREE.MeshStandardMaterial({ color: '#3a3e30', roughness: .8 });
  const pad = new THREE.MeshStandardMaterial({ color: '#1e1e1c', roughness: .75 });
  const metal = new THREE.MeshStandardMaterial({ color: '#c9a227', roughness: .35, metalness: .6 });
  for (const a of acc) {
    if (a === 'vest') {
      g.add(box(vest, .26, .28, .1, 0, .08, .14));
      [-1, 0, 1].forEach(i => g.add(box(pad, .055, .07, .03, i * .07, .02, .2)));
    }
    if (a === 'belt') g.add(box(pad, .22, .03, .12, 0, -.12, .08));
    if (a === 'pack') {
      const pack = box(new THREE.MeshStandardMaterial({ color: '#3a4632', roughness: .9 }), .2, .24, .1, 0, .06, -.16);
      g.add(pack);
    }
    if (a === 'chain' || a === 'dogtags' || a === 'badge') g.add(box(metal, .04, .04, .02, .06, .16, .16));
  }
  return g.children.length ? g : null;
}

function tintFromOutfit(outfitId) {
  const o = OUTFIT[outfitId];
  if (!o || outfitId === 'varsityB' || outfitId === 'classic') return null;
  const sk = {};
  if (o.jacket) sk.jacket = o.jacket;
  if (o.jsleeve || o.shirt) sk.sleeves = o.jsleeve || o.shirt;
  if (o.pants) sk.pants = o.pants;
  if (o.shoes) sk.shoes = o.shoes;
  return Object.keys(sk).length ? sk : null;
}

export function isDefaultKeemOutfit(id) { return !id || id === 'varsityB' || id === 'classic'; }

export function applyStoryShopLook(char, { outfitId, armorId, baseLook } = {}) {
  if (!char) return;
  try {
    const sk = tintFromOutfit(outfitId);
    if (char.skin) applyStoryTints(char, sk ? { sk } : (baseLook || {}));
  } catch (e) { /* tint only works on Story Keem */ }
  clearGroup(char, '_shopOutfitAcc');
  try {
    const g = outfitAccGroup(outfitId);
    if (g) {
      const bone = visBone(char, CHEST);
      if (bone) { bone.add(g); char._shopOutfitAcc = g; }
    }
  } catch (e) { /* overlay */ }
  try { attachArmorVisual(char, armorId); } catch (e) { /* armor */ }
}

export function currentStoreOutfitId() {
  try {
    const sel = JSON.parse(localStorage.getItem('atq3.look') || 'null');
    if (sel && sel.outfit) return sel.outfit;
  } catch (e) { /* ignore */ }
  return null;
}
