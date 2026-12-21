// Recover a lost WebGL context in place (no page reload, no bounce to the title).
// iOS Safari may still kill the tab under memory pressure; that path is a real reload
// we cannot intercept. This handles context lost/restored and shared secondary-renderer hygiene.
import { clearRendererBoot, armBootClear, markContextLost, bootIsStable, clearContextLost, deviceCaps } from './quality.js';

// Track active overlay WebGL screens (Character Editor, Player Card, Pets/Shop previews)
// so main game/town canvases pause GPU submissions while an overlay context is rendering.
let _overlayGL = 0;
export function acquireOverlayGL() {
  _overlayGL++;
  try { window.__atqOverlayGL = _overlayGL; } catch (e) { /* ignore */ }
  return _overlayGL;
}
export function releaseOverlayGL() {
  _overlayGL = Math.max(0, _overlayGL - 1);
  try { window.__atqOverlayGL = _overlayGL; } catch (e) { /* ignore */ }
  return _overlayGL;
}
export function hasOverlayGL() {
  return _overlayGL > 0 || (typeof window !== 'undefined' && (window.__atqOverlayGL || 0) > 0);
}

// Conservative pixel ratio and MSAA settings for secondary UI/preview WebGLRenderers on phones.
// Cuts secondary framebuffer + MSAA resolve VRAM by ~60-75% on iPhone (dpr=3).
export function previewRendererOpts(extra = {}) {
  const c = deviceCaps();
  const phone = !!c.phone;
  return Object.assign({
    antialias: !phone,
    powerPreference: 'low-power',
  }, extra, phone ? { antialias: false } : {});
}

export function previewPixelRatio(maxDesktop = 2) {
  const c = deviceCaps();
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  if (c.phone) return Math.min(1.25, dpr);
  return Math.min(maxDesktop, dpr);
}

// Attach minimal webglcontextlost / webglcontextrestored guards to secondary preview canvases.
export function guardPreviewCanvas(canvas, onLost, onRestored) {
  if (!canvas || canvas.__atqPrevGlGuard) return;
  canvas.__atqPrevGlGuard = true;
  canvas.addEventListener('webglcontextlost', (e) => {
    try { e.preventDefault(); } catch (x) { /* ignore */ }
    try { onLost && onLost(e); } catch (x) { /* ignore */ }
  }, false);
  canvas.addEventListener('webglcontextrestored', (e) => {
    try { onRestored && onRestored(e); } catch (x) { /* ignore */ }
  }, false);
}

// Fully release a WebGLRenderer and shrink its canvas backing store to 1x1 so iOS WebKit
// reclaims the IOSurface immediately instead of holding VRAM until GC.
export function disposeRenderer(renderer, canvas, scene) {
  if (scene && scene.traverse) {
    try {
      const seenG = new Set(), seenM = new Set(), seenT = new Set(), seenSk = new Set();
      scene.traverse(o => {
        if (o.isSkinnedMesh && o.skeleton && !seenSk.has(o.skeleton)) {
          seenSk.add(o.skeleton);
          try { o.skeleton.dispose(); } catch (e) { /* sk */ }
        }
        const g = o.geometry;
        const gShared = !!(o.userData && (o.userData.shared || o.userData.sharedGeo)) || !!(g && g.userData && (g.userData.shared || g.userData.sharedGeo));
        if (g && g.dispose && !gShared && !seenG.has(g)) {
          seenG.add(g);
          try { g.dispose(); } catch (e) { /* geo */ }
        }
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of ms) {
          if (!m || seenM.has(m)) continue;
          const mShared = !!(m.userData && m.userData.shared);
          if (mShared) continue;
          seenM.add(m);
          for (const k in m) {
            const v = m[k];
            if (v && v.isTexture && !seenT.has(v) && !(v.userData && v.userData.shared)) {
              seenT.add(v);
              try { v.dispose(); } catch (e) { /* tex */ }
            }
          }
          try { m.dispose && m.dispose(); } catch (e) { /* mat */ }
        }
      });
      scene.clear();
    } catch (e) { /* scene */ }
  }
  try {
    if (renderer) {
      if (renderer.renderLists && renderer.renderLists.dispose) renderer.renderLists.dispose();
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
    }
  } catch (e) { /* gl */ }
  const c = canvas || (renderer && renderer.domElement);
  if (c) {
    try { c.width = 1; c.height = 1; } catch (e) { /* canvas */ }
  }
}

let _stubCanvas = null;
function fallbackStubCanvas() {
  if (_stubCanvas) return _stubCanvas;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 2; c.height = 2;
  const g = c.getContext('2d');
  if (g) { g.fillStyle = '#cccccc'; g.fillRect(0, 0, 2, 2); }
  _stubCanvas = c;
  return c;
}

export function recoverTextures(renderer, root) {
  if (!renderer || !renderer.initTexture || !root) return 0;
  const seen = new Set();
  const one = (t) => {
    if (!t || !t.isTexture || seen.has(t)) return;
    if (t.isRenderTargetTexture || t.isFramebufferTexture) return;
    seen.add(t);
    if (t.userData && t.userData.cpuDropped) {
      // Replace the plain { width, height } CPU-drop stub with a valid 2x2 canvas so WebGL2
      // texImage2D never throws TypeError while userData.src reloads or for procedural textures.
      const fb = fallbackStubCanvas();
      if (fb) {
        try {
          t.image = fb;
          if (t.source) t.source.data = fb;
          t.needsUpdate = true;
          renderer.initTexture(t);
        } catch (e) { /* ignore */ }
      }
      if (t.userData.src) {
        const img = new Image();
        img.onload = () => {
          try {
            t.image = img;
            if (t.source) t.source.data = img;
            t.userData.cpuDropped = 0;
            t.needsUpdate = true;
            renderer.initTexture(t);
          } catch (e) { /* ignore */ }
        };
        img.src = t.userData.src;
      }
      return;
    }
    try { renderer.initTexture(t); } catch (e) { /* ignore */ }
  };
  root.traverse(o => {
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of ms) {
      if (!m) continue;
      for (const k in m) one(m[k]);
      const u = m.userData && m.userData.u;
      if (u) for (const k in u) { const v = u[k] && (u[k].value !== undefined ? u[k].value : u[k]); one(v); }
    }
  });
  if (root.environment) one(root.environment);
  if (root.background && root.background.isTexture) one(root.background);
  return seen.size;
}

export function memSnap(renderer) {
  const info = renderer && renderer.info;
  const mem = (typeof performance !== 'undefined' && performance.memory) || {};
  return {
    t: Date.now(),
    geo: info && info.memory ? info.memory.geometries : null,
    tex: info && info.memory ? info.memory.textures : null,
    prog: info && info.programs ? info.programs.length : null,
    calls: info && info.render ? info.render.calls : null,
    tris: info && info.render ? info.render.triangles : null,
    heap: mem.usedJSHeapSize || null,
    heapTotal: mem.totalJSHeapSize || null,
  };
}

function hideGlPrompt() {
  const d = document.getElementById('atqGlRecover');
  if (d) d.remove();
}

function showGlPrompt(hooks) {
  hideGlPrompt();
  const d = document.createElement('div');
  d.id = 'atqGlRecover';
  d.style.cssText = 'position:fixed;inset:0;z-index:98;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(5,11,8,.92);color:#bfe9cc;font:16px Georgia,serif;text-align:center;padding:24px;pointer-events:auto';
  d.innerHTML = '<b style="font-size:20px;color:#7fd49a">Graphics paused</b><div>Your device reset graphics to save memory. Tap Restore or wait a moment for it to come back.</div>';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:4px';
  const btnCss = 'font:inherit;padding:10px 18px;background:#0d2a18;color:#dfe;border:1px solid #7fd49a;border-radius:8px;cursor:pointer';
  if (hooks && hooks.rebuild) {
    const rb = document.createElement('button');
    rb.textContent = 'Restore graphics';
    rb.style.cssText = btnCss + ';background:#164a2a;font-weight:700';
    rb.onclick = () => {
      hideGlPrompt();
      try { hooks.rebuild(); } catch (e) { console.warn('[gl] manual rebuild failed', e); }
    };
    row.appendChild(rb);
  }
  const ok = document.createElement('button');
  ok.textContent = 'Wait here';
  ok.style.cssText = btnCss;
  ok.onclick = () => hideGlPrompt();
  row.appendChild(ok);
  const rel = document.createElement('button');
  rel.textContent = 'Reload game';
  rel.style.cssText = 'font:inherit;padding:10px 16px;background:rgba(255,255,255,.08);color:#cfe;border:1px solid rgba(191,233,204,.4);border-radius:8px;cursor:pointer';
  rel.onclick = () => { try { location.reload(); } catch (e) { /* ignore */ } };
  row.appendChild(rel);
  d.appendChild(row);
  document.body.appendChild(d);
  try { hooks && hooks.onPrompt && hooks.onPrompt(); } catch (e) { /* ignore */ }
}

// Call from a running frame once every couple of seconds so a mid-session
// iOS kill is not treated as a failed boot (which used to step quality down).
let _hb = 0;
export function heartbeatBootClear() {
  const n = Date.now();
  if (n - _hb < 2000) return;
  _hb = n;
  // Only clear after a stable ~20s run. Clearing on the first frames is what
  // left Ultra saved after an iOS memory kill, then kicked the player out on reopen.
  try { if (bootIsStable(n)) { clearRendererBoot(); clearContextLost(); } } catch (e) { /* ignore */ }
}

export function installContextRecovery(canvas, hooks) {
  if (!canvas || canvas.__atqGlRec) return;
  canvas.__atqGlRec = true;
  try { if (!canvas.style.background) canvas.style.background = '#050b08'; } catch (e) { /* ignore */ }
  let lostT = 0, rebuildT = 0, lost = false, autoRebuilt = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    const hold = !(hooks && hooks.shouldHold) || !!hooks.shouldHold();
    if (hold) try { e.preventDefault(); } catch (x) { /* ignore */ }
    lost = true;
    console.warn('[gl] context lost (%s) hold=%s', (hooks && hooks.name) || 'game', hold);
    try { markContextLost(hooks && hooks.qual && hooks.qual()); } catch (x) { /* ignore */ }
    try { hooks && hooks.onLost && hooks.onLost(); } catch (x) { /* ignore */ }
    clearTimeout(lostT);
    clearTimeout(rebuildT);
    if (hold && hooks && hooks.rebuild && !autoRebuilt) {
      rebuildT = setTimeout(() => {
        if (!lost) return;
        const alive = !(hooks && hooks.isAlive) || hooks.isAlive();
        if (!alive) return;
        autoRebuilt = true;
        console.warn('[gl] auto-rebuilding lost context (%s)', (hooks && hooks.name) || 'game');
        try {
          hooks.rebuild();
          lost = false;
          hideGlPrompt();
        } catch (x) {
          console.warn('[gl] auto-rebuild failed', x);
          showGlPrompt(hooks);
        }
      }, 2500);
    }
    lostT = setTimeout(() => {
      if (!lost) return;
      if (!hold) return; // parked / unused context was allowed to die so iOS can reclaim memory
      const alive = !(hooks && hooks.isAlive) || hooks.isAlive();
      if (alive) showGlPrompt(hooks);
    }, 3500);
  }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(lostT);
    clearTimeout(rebuildT);
    lost = false;
    autoRebuilt = false;
    hideGlPrompt();
    console.warn('[gl] context restored (%s) — recovering in place', (hooks && hooks.name) || 'game');
    try { hooks && hooks.recover && hooks.recover(); } catch (x) { console.warn('[gl] recover failed', x); }
    try { armBootClear(); } catch (x) { /* ignore */ }
    try { hooks && hooks.onRestored && hooks.onRestored(); } catch (x) { /* ignore */ }
  }, false);
}
