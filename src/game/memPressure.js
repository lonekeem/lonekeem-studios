// Mid-session and mid-load memory guard. Keeps Survival (and story) under the
// phone's kill limit without changing the player's chosen graphics tier.
// Hidden cuts only: unload far chapter maps, trim rain/motes, a small pixel-ratio
// nudge. iOS Safari has no performance.memory — use renderer.info and frame time.
import { resolveQuality, pixelRatioFor } from './quality.js';

let installed = false, last = 0, dropped = 0, hooksRef = null, slowFrames = 0;

function heapInfo() {
  const m = (typeof performance !== 'undefined' && performance.memory) || null;
  if (!m || !m.usedJSHeapSize) return { used: 0, limit: 0, ratio: 0 };
  const used = m.usedJSHeapSize || 0;
  const limit = m.jsHeapSizeLimit || 0;
  return { used, limit, ratio: limit ? used / limit : 0 };
}

function snap(hooks) {
  const h = heapInfo();
  const info = hooks && hooks.renderer && hooks.renderer();
  const mem = info && info.info && info.info.memory;
  const geo = (mem && mem.geometries) || 0;
  const tex = (mem && mem.textures) || 0;
  const prog = (info && info.info && info.info.programs && info.info.programs.length) || 0;
  const frameMs = hooks && hooks.frameMs ? (hooks.frameMs() || 0) : 0;
  return { r: h.ratio, used: h.used, limit: h.limit, geo, tex, prog, frameMs };
}

function heapPressure(s) {
  if (!s.used) return false;
  if (s.used >= 600 * 1048576) return true;
  if (s.limit >= 700 * 1048576 && s.r >= 0.82) return true;
  return false;
}

function shouldCut(s) {
  if (s.geo >= 2200) return 'geo';
  if (s.tex >= 520) return 'tex';
  if (s.prog >= ((hooksRef && hooksRef.progCut) || 200)) return 'prog'; // v1.9.233: the MP town passes its own (higher) limit
  if (heapPressure(s)) return 'heap';
  if (s.frameMs >= 90) { slowFrames++; if (slowFrames >= 3) return 'frame'; }
  else slowFrames = Math.max(0, slowFrames - 1);
  return null;
}

export function memPressureTick(force = false) {
  if (!hooksRef) return false;
  const n = Date.now();
  if (!force && n - last < 1200) return false;
  last = n;
  try {
    const s = snap(hooksRef);
    const why = shouldCut(s);
    if (!why) return false;
    if (why === 'frame') {
      let age = 0;
      try { age = hooksRef.runningFor ? (hooksRef.runningFor() || 0) : 0; } catch (e) { /* ignore */ }
      if (age < 20000) return false;
    }
    try { if (hooksRef.dropFar) hooksRef.dropFar(); } catch (e) { /* ignore */ }
    if (dropped < 3) {
      dropped++;
      try { if (hooksRef.dropQuality) hooksRef.dropQuality(dropped); } catch (e) { /* ignore */ }
    }
    try { console.warn('[mem] cut', why, 'geo=' + s.geo, 'tex=' + s.tex, 'frame=' + Math.round(s.frameMs), 'n=' + dropped); } catch (e) { /* ignore */ }
    return true;
  } catch (e) { return false; }
}

export function installMemPressure(hooks) {
  hooksRef = hooks || hooksRef;
  if (installed) return;
  installed = true;
  document.addEventListener('visibilitychange', () => memPressureTick(true));
  setInterval(() => memPressureTick(false), 2000);
}

export function applyPressureToRenderer(renderer, Q) {
  if (!renderer) return;
  try { renderer.setPixelRatio(Math.min(pixelRatioFor(Q || resolveQuality().Q), 1.25)); } catch (e) { /* ignore */ }
}
