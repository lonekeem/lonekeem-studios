// Recover a lost WebGL context in place (no page reload, no bounce to the title).
// iOS Safari may still kill the tab under memory pressure; that path is a real reload
// we cannot intercept. This only handles context lost/restored on the same page.
import { clearRendererBoot, armBootClear, markContextLost, bootIsStable, clearContextLost } from './quality.js';

export function recoverTextures(renderer, root) {
  if (!renderer || !renderer.initTexture || !root) return 0;
  const seen = new Set();
  const one = (t) => {
    if (!t || !t.isTexture || seen.has(t)) return;
    seen.add(t);
    if (t.userData && t.userData.cpuDropped) {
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
  d.style.cssText = 'position:fixed;inset:0;z-index:98;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(5,11,8,.88);color:#bfe9cc;font:16px Georgia,serif;text-align:center;padding:24px;pointer-events:auto';
  d.innerHTML = '<b style="font-size:20px;color:#7fd49a">Graphics paused</b><div>The phone reset graphics to save memory. Stay here — the game will resume if it comes back. You do not have to start over.</div>';
  const ok = document.createElement('button');
  ok.textContent = 'OK, wait here';
  ok.style.cssText = 'font:inherit;padding:10px 18px;background:#0d2a18;color:#dfe;border:1px solid #7fd49a;border-radius:8px';
  ok.onclick = () => hideGlPrompt();
  d.appendChild(ok);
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
  let lostT = 0, lost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    const hold = !(hooks && hooks.shouldHold) || !!hooks.shouldHold();
    if (hold) try { e.preventDefault(); } catch (x) { /* ignore */ }
    lost = true;
    console.warn('[gl] context lost (%s) hold=%s', (hooks && hooks.name) || 'game', hold);
    try { markContextLost(hooks && hooks.qual && hooks.qual()); } catch (x) { /* ignore */ }
    try { hooks && hooks.onLost && hooks.onLost(); } catch (x) { /* ignore */ }
    clearTimeout(lostT);
    lostT = setTimeout(() => {
      if (!lost) return;
      if (!hold) return; // parked / unused context was allowed to die so iOS can reclaim memory
      const alive = !(hooks && hooks.isAlive) || hooks.isAlive();
      if (alive) showGlPrompt(hooks);
    }, 6000);
  }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(lostT);
    lost = false;
    hideGlPrompt();
    console.warn('[gl] context restored (%s) — recovering in place', (hooks && hooks.name) || 'game');
    try { hooks && hooks.recover && hooks.recover(); } catch (x) { console.warn('[gl] recover failed', x); }
    try { armBootClear(); } catch (x) { /* ignore */ }
    try { hooks && hooks.onRestored && hooks.onRestored(); } catch (x) { /* ignore */ }
  }, false);
}
