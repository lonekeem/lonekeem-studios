// Loyal Survivor Dogs: real 3D pictures of each guard dog for the Cosmetics Shop's Guard Dogs cards.
// Same short-lived WebGL context trick as gunPreview.js: render every breed once (3/4 view), keep the PNG, release the context.
import * as THREE from 'three';
import { previewRendererOpts, guardPreviewCanvas, disposeRenderer, acquireOverlayGL, releaseOverlayGL } from '../game/glRecover.js';
import { makeDog, breedOf } from '../game/guardDog.js';

const W = 320, H = 170;
const cache = new Map(); let queue = Promise.resolve();
export const dogCached = id => cache.get(id) || null;

export function renderDogPreviews(ids) {
  const need = ids.filter(id => !cache.has(id) && breedOf(id));
  const run = async () => {
    if (need.length && typeof document !== 'undefined') {
      let renderer = null, canvas = null;
      acquireOverlayGL();
      try {
        canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
        renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas, alpha: true, preserveDrawingBuffer: true }));
        guardPreviewCanvas(canvas);
        renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight('#fff8ee', '#4a5040', 1.6)); const key = new THREE.DirectionalLight('#fff1dc', 2.2); key.position.set(2.5, 3, 3); scene.add(key);
        const rim = new THREE.DirectionalLight('#cfe2ff', .9); rim.position.set(-2, 1.5, -3); scene.add(rim);
        const cam = new THREE.PerspectiveCamera(24, W / H, .05, 50); cam.position.set(2.0, 1.0, 2.3); cam.lookAt(0, .42, .05);
        for (const id of need) {
          const it = breedOf(id); const M = makeDog(it.breed);
          M.root.rotation.y = .35; M.head.rotation.y = .35; M.tail.rotation.y = .35; M.jaw.rotation.x = .16; // happy 3/4 pose, looking at you
          M.legs[0].rotation.x = .25; M.legs[3].rotation.x = .2; M.legs[1].rotation.x = -.15; M.legs[2].rotation.x = -.2;
          scene.add(M.root); renderer.render(scene, cam); cache.set(id, canvas.toDataURL('image/png')); scene.remove(M.root);
          await new Promise(r => setTimeout(r, 0));
        }
      } catch (e) { console.warn('dog preview', e); for (const id of need) if (!cache.has(id)) cache.set(id, null); }
      finally { try { if (renderer) disposeRenderer(renderer, canvas); } catch (e) { /* gl */ } releaseOverlayGL(); }
    }
    const out = {}; for (const id of ids) out[id] = cache.get(id) || null; return out;
  };
  const p = queue.then(run, run); queue = p.catch(() => {}); return p;
}
