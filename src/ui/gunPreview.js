// v1.9.233 Cosmetics Shop: real 3D gun previews for the Weapon Skins cards.
// Builds the same procedural gun the game holds (game/gear.js buildWeapon), puts the skin on it with the in-game skin shader
// (game/weaponSkins.js applyWeaponSkin), renders a small side view once and keeps it as an image. One short-lived WebGL context
// renders every card, then it is released straight away (no extra GPU memory stays alive on phones while the shop is open).
import * as THREE from 'three';
import { previewRendererOpts, guardPreviewCanvas, disposeRenderer, acquireOverlayGL, releaseOverlayGL } from '../game/glRecover.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildWeapon } from '../game/gear.js';
import { applyWeaponSkin } from '../game/weaponSkins.js';

export const PREVIEW_GUNS = [
  { id: 'rifle', name: 'Rifle' },
  { id: 'pistol', name: 'Pistol' },
  { id: 'shotgun', name: 'Shotgun' },
  { id: 'smg', name: 'SMG' },
];
const W = 360, H = 150;
const cache = new Map(); // 'gun|skin' -> data URL
let queue = Promise.resolve();
export const previewCached = (gun, skin) => cache.get(gun + '|' + skin) || null;

function frame(cam, obj) {
  const box = new THREE.Box3().setFromObject(obj); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  obj.position.sub(c); // centre the gun on the origin
  const vf = THREE.MathUtils.degToRad(cam.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
  const dist = Math.max((Math.max(size.z, .2) / 2) / Math.tan(hf / 2), (Math.max(size.y, .05) / 2) / Math.tan(vf / 2)) * 1.1 + size.x / 2;
  // barrel (+Z) points to the right: look from -X, a little above and in front, like a store photo
  cam.position.set(-dist, dist * .1, dist * .12); cam.lookAt(0, 0, 0);
}

/** Data URLs { skinId: url } for this gun with each skin (cached; null entries when WebGL is unavailable). */
export function renderSkinPreviews(gunId, skinIds) {
  const need = skinIds.filter(s => !cache.has(gunId + '|' + s));
  const run = async () => {
    if (need.length && typeof document !== 'undefined') {
      let renderer = null, canvas = null, pm = null, envRT = null;
      acquireOverlayGL();
      try {
        canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
        renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas, alpha: true, preserveDrawingBuffer: true }));
        guardPreviewCanvas(canvas);
        renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.setClearColor(0x000000, 0);
        const scene = new THREE.Scene(); pm = new THREE.PMREMGenerator(renderer); const roomEnv = new RoomEnvironment(); envRT = pm.fromScene(roomEnv, .04); roomEnv.dispose(); scene.environment = envRT.texture;
        scene.add(new THREE.HemisphereLight('#f2f6ff', '#3a4038', 1.1)); const key = new THREE.DirectionalLight('#fff4e6', 2.4); key.position.set(-2, 3, 2.5); scene.add(key);
        const rim = new THREE.DirectionalLight('#cfe2ff', 1.2); rim.position.set(2, 1.5, -3); scene.add(rim);
        const cam = new THREE.PerspectiveCamera(16, W / H, .01, 80);
        for (const s of need) {
          const gun = buildWeapon(gunId); if (!gun) { cache.set(gunId + '|' + s, null); continue; }
          const holder = new THREE.Group(); holder.add(gun); applyWeaponSkin(gun, s === 'ws_std' ? null : s);
          scene.add(holder); frame(cam, gun); renderer.render(scene, cam);
          cache.set(gunId + '|' + s, canvas.toDataURL('image/png'));
          scene.remove(holder); gun.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); // materials are the game's shared ones: keep them
          await new Promise(r => setTimeout(r, 0)); // let the UI breathe between cards
        }
      } catch (e) { console.warn('gun preview', e); for (const s of need) if (!cache.has(gunId + '|' + s)) cache.set(gunId + '|' + s, null); }
      finally { try { envRT && envRT.dispose(); } catch (e) { /* gl */ } try { pm && pm.dispose(); } catch (e) { /* gl */ } try { if (renderer) disposeRenderer(renderer, canvas); } catch (e) { /* gl */ } releaseOverlayGL(); }
    }
    const out = {}; for (const s of skinIds) out[s] = cache.get(gunId + '|' + s) || null; return out;
  };
  const p = queue.then(run, run); queue = p.catch(() => {}); return p;
}
