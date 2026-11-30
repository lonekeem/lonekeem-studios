// Mid-session memory guard: if the heap or GPU object counts climb toward a crash,
// drop quality (pixel ratio, shadows) and cap zombies before iOS/Android kills the tab.
import { resolveQuality, pixelRatioFor, stepDown, readSettings, persistQual, deviceCaps } from './quality.js';

let installed = false, last = 0, dropped = 0;

function heapRatio() {
  const m = (typeof performance !== 'undefined' && performance.memory) || null;
  if (!m || !m.jsHeapSizeLimit || !m.usedJSHeapSize) return 0;
  return m.usedJSHeapSize / m.jsHeapSizeLimit;
}

export function installMemPressure(hooks) {
  if (installed) return;
  installed = true;
  const tick = () => {
    const n = Date.now();
    if (n - last < 4000) return;
    last = n;
    try {
      const r = heapRatio();
      const info = hooks && hooks.renderer && hooks.renderer();
      const mem = info && info.info && info.info.memory;
      const geo = mem && mem.geometries || 0;
      const highHeap = r >= 0.82;
      const highGeo = geo >= 2800;
      if (!highHeap && !highGeo) return;
      if (dropped >= 2) return;
      dropped++;
      console.warn('[mem] pressure heap=' + r.toFixed(2) + ' geo=' + geo + ' drop=' + dropped);
      if (hooks && hooks.dropQuality) hooks.dropQuality(dropped);
      try {
        const S = readSettings();
        const cur = (S && S.qual) || 'auto';
        if (cur !== 'low') {
          const next = stepDown(cur, deviceCaps());
          persistQual(next);
          if (hooks && hooks.setQual) hooks.setQual(next);
        }
      } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  };
  const ev = () => tick();
  document.addEventListener('visibilitychange', ev);
  setInterval(tick, 5000);
  try {
    if (typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.includes('memory')) {
      const o = new PerformanceObserver(() => tick());
      o.observe({ type: 'memory', buffered: true });
    }
  } catch (e) { /* ignore */ }
}

export function applyPressureToRenderer(renderer, Q) {
  if (!renderer) return;
  try { renderer.setPixelRatio(Math.min(pixelRatioFor(Q || resolveQuality().Q), 1.25)); } catch (e) { /* ignore */ }
}
