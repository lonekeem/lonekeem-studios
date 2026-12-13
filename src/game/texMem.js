// After a texture is on the GPU, drop the CPU-side image / canvas so the JS heap
// does not keep a second copy (typical 256–2048 canvases and decoded JPEGs).
// On context restore, file textures can be reloaded from userData.src; procedural
// canvases stay stubbed until the player reloads the app.

export function dropCpuTextures(renderer, root) {
  if (!renderer || !root) return { n: 0 };
  const seen = new Set();
  let n = 0;
  const isCanvas = (img) => {
    if (!img) return false;
    if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) return true;
    if (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas) return true;
    return !!(img.width && img.height && typeof img.getContext === 'function');
  };
  const dropTex = (tex) => {
    if (!tex || !tex.isTexture || seen.has(tex) || tex.userData.cpuDropped || tex.userData.keepCpu) return; // keepCpu: live canvases redrawn during play (e.g. vault status tags)
    seen.add(tex);
    const img = tex.image || (tex.source && tex.source.data);
    if (!img) return;
    try {
      if (img.src && !tex.userData.src) tex.userData.src = String(img.src);
    } catch (e) { /* ignore */ }
    if (renderer.initTexture) {
      try { renderer.initTexture(tex); } catch (e) { /* still drop CPU if already uploaded */ }
    }
    const w = img.width || tex.image?.width || 1;
    const h = img.height || tex.image?.height || 1;
    tex.userData.cpuDropped = 1;
    tex.userData.texW = w;
    tex.userData.texH = h;
    try {
      if (isCanvas(img)) {
        try { img.width = 1; img.height = 1; } catch (e) { /* ignore */ }
      } else if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap && img.close) {
        try { img.close(); } catch (e) { /* ignore */ }
      } else if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
        try { img.removeAttribute('src'); img.src = ''; } catch (e) { /* ignore */ }
      } else if (img.data) {
        img.data = null;
      }
    } catch (e) { /* ignore */ }
    // Point Three at a stub so the old canvas/bitmap can be GC'd. Do not bump version.
    const stub = { width: w, height: h };
    try { tex.image = stub; } catch (e) { /* ignore */ }
    try { if (tex.source) tex.source.data = stub; } catch (e) { /* ignore */ }
    n++;
  };
  if (root.traverse) {
    root.traverse(o => {
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of ms) {
        if (!m) continue;
        for (const k in m) if (m[k] && m[k].isTexture) dropTex(m[k]);
      }
    });
  }
  if (root.environment && root.environment.isTexture) dropTex(root.environment);
  if (root.background && root.background.isTexture) dropTex(root.background);
  return { n };
}
