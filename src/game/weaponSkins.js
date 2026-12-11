// AQG-121 weapon skins: re-skins a held gun (third-person mesh, first-person viewmodel clone, other players' guns).
// The procedural guns have no UVs (weaponsHQ deletes them), so the camo / carbon / gold is drawn in the shader from the
// gun's own model-space position: the pattern sticks to the gun as it moves. Original materials are never edited
// (each mesh gets its own clone, cached per skin), so the Story weapons and every other gun keep the factory look.
import * as THREE from 'three';
import { itemOf } from './cosItems.js';

// small accent parts keep their own look: scope lens, glass, brass, chrome, bone, white sights, blood
const KEEP = new Set(['#3a5a78', '#8fb0a0', '#b8923a', '#d4d8dc', '#4a0c0c', '#d8d6cc', '#cfc6a8']);
const hexOf = c => '#' + c.getHexString();
const isGun = root => { let g = false; root.traverse(o => { if (o.name === 'muzzle') g = true; }); return g; };

function skinMaterial(orig, it) {
  const m = orig.clone();
  const cols = (it.cols || []).map(h => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); });
  const U = { uCsC: { value: cols }, uCsP: { value: new THREE.Vector4(it.f || 12, it.mode || 0, 0, 0) } };
  m.userData = Object.assign({}, m.userData, { csSkin: it.id });
  m.color.set('#ffffff'); m.map = null; m.metalness = it.mt != null ? it.mt : m.metalness; m.roughness = it.ro != null ? it.ro : m.roughness;
  if (m.emissive) m.emissive.set(it.em || '#000000');
  const prev = orig.onBeforeCompile; const key0 = orig.customProgramCacheKey ? orig.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(orig, sh, r);
    sh.uniforms.uCsC = U.uCsC; sh.uniforms.uCsP = U.uCsP;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCsP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCsP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCsP; uniform vec3 uCsC[4]; uniform vec4 uCsP;
float csH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float csN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(csH(i), csH(i + vec3(1,0,0)), f.x), mix(csH(i + vec3(0,1,0)), csH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(csH(i + vec3(0,0,1)), csH(i + vec3(1,0,1)), f.x), mix(csH(i + vec3(0,1,1)), csH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float csF(vec3 p){ return csN(p) * .55 + csN(p * 2.03 + 7.1) * .3 + csN(p * 4.1 + 3.3) * .15; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
 { vec3 p = vCsP * uCsP.x; vec3 c;
   if (uCsP.y < .5) { float a = csF(p), b = csF(p * 1.3 + 11.0), d = csF(p * 1.7 - 5.0);
     c = uCsC[0]; c = mix(c, uCsC[1], smoothstep(.47, .5, a)); c = mix(c, uCsC[2], smoothstep(.55, .58, b)); c = mix(c, uCsC[3], smoothstep(.6, .63, d)); }
   else if (uCsP.y < 1.5) { float w = csF(p * 3.0); c = mix(uCsC[0], uCsC[2], smoothstep(.55, .8, w)); c = mix(c, uCsC[1], smoothstep(.62, .75, csF(p * .7 + 4.0)) * .55); }
   else { vec2 q = fract(vec2(p.x + p.y, p.z + p.y)); float wv = step(.5, q.x) == step(.5, q.y) ? q.x : q.y; float s = .5 + .5 * sin(wv * 6.2831);
     c = mix(uCsC[0], uCsC[1], s); c = mix(c, uCsC[2], smoothstep(.62, .78, csF(vCsP * 6.0)) * .35); }
   diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => key0 + '|csk' + (it.mode || 0); m.needsUpdate = true;
  return m;
}

const ORIG = new WeakMap(); // skin material -> the material it was made from
const CACHE = new WeakMap(); // base material -> { skinId: skin material } (shared by every mesh / clone using that base)
const baseOf = m => (m && m.userData && m.userData.csSkin && ORIG.get(m)) || m;
/** Put a skin on a weapon mesh (or take it off with null / 'ws_std'). Safe to call again; guns only. */
export function applyWeaponSkin(root, skinId) {
  if (!root || !root.traverse) return;
  const it = itemOf(skinId); const want = it && it.cols ? it : null;
  const gun = want ? isGun(root) : false;
  root.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const orig = baseOf(o.material); // whatever was set last by someone else (factory mat, a Rewards finish clone) is the base
    if (!want || !gun) { if (o.material !== orig) o.material = orig; return; }
    if (orig.transparent || !orig.color) return;
    const rb = o.userData && o.userData._rwBase && o.userData._rwBase[0];
    const base = (rb && rb.color && rb.color.getHexString) ? rb.color : orig.color;
    if (KEEP.has(hexOf(base)) || (!rb && orig.emissive && orig.emissive.getHex() > 0)) { if (o.material !== orig) o.material = orig; return; }
    let c = CACHE.get(orig); if (!c) { c = {}; CACHE.set(orig, c); }
    if (!c[want.id]) { c[want.id] = skinMaterial(orig, want); ORIG.set(c[want.id], orig); }
    o.material = c[want.id];
  });
}
/** Skin id currently on a weapon mesh ('ws_std' when none). */
export function weaponSkinOn(root) { let id = 'ws_std'; if (root && root.traverse) root.traverse(o => { if (o.isMesh && o.material && o.material.userData && o.material.userData.csSkin) id = o.material.userData.csSkin; }); return id; }
