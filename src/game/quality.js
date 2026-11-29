// Shared graphics-quality presets for Story and online town.
// Cloud settings sync must never overwrite the device's `qual` choice (see reloadSettings in main.js).
export const QUAL_IDS = ['auto', 'low', 'med', 'high', 'ultra'];
export const QUAL_LABELS = { auto: 'Auto', low: 'Low', med: 'Medium', high: 'High', ultra: 'Ultra' };

export const PRESETS = {
  low:   { name: 'low',   pr: 0.75, prCap: 1,    aa: false, shadows: false, shadowMap: 512,  trees: 160, grass: 1800,  rain: 900,  lamps: 3,  maxZ: 9,  post: false, ao: false, samples: 0, normals: false, aniso: 1,  fog: 0.042, camFar: 200, grassR: 17, motes: 70,  fogFarTown: 80 },
  med:   { name: 'med',   pr: 1.0,  prCap: 1.5,  aa: true,  shadows: true,  shadowMap: 1024, trees: 300, grass: 6000,  rain: 2200, lamps: 5,  maxZ: 14, post: false, ao: false, samples: 0, normals: true,  aniso: 4,  fog: 0.036, camFar: 260, grassR: 24, motes: 140, fogFarTown: 105 },
  high:  { name: 'high',  pr: 1.5,  prCap: 2,    aa: true,  shadows: true,  shadowMap: 2048, trees: 520, grass: 16000, rain: 4000, lamps: 7,  maxZ: 22, post: true,  ao: true,  samples: 4, normals: true,  aniso: 8,  fog: 0.032, camFar: 320, grassR: 30, motes: 220, fogFarTown: 130 },
  ultra: { name: 'ultra', pr: 0,    prCap: 3,    aa: true,  shadows: true,  shadowMap: 4096, trees: 720, grass: 24000, rain: 6000, lamps: 10, maxZ: 28, post: true,  ao: true,  samples: 8, normals: true,  aniso: 16, fog: 0.024, camFar: 420, grassR: 38, motes: 320, fogFarTown: 160 },
};

// Auto: desktops get High/Ultra; strong phones get High (or Ultra when memory is clearly high);
// typical phones get Medium; only clearly weak devices get Low.
// iOS often hides deviceMemory — use cores + devicePixelRatio as a stand-in.
export function autoQuality(info) {
  const nav = (info && info.nav) || (typeof navigator !== 'undefined' ? navigator : {});
  const win = (info && info.win) || (typeof window !== 'undefined' ? window : {});
  const mm = (info && info.matchMedia) || (typeof matchMedia === 'function' ? matchMedia : null);
  const coarse = !!(mm && mm('(pointer:coarse)').matches);
  const memKnown = typeof nav.deviceMemory === 'number';
  const mem = memKnown ? nav.deviceMemory : 4;
  const cores = nav.hardwareConcurrency || 4;
  const dpr = win.devicePixelRatio || 1;
  if (!coarse) {
    if ((memKnown ? mem >= 8 : cores >= 8) && cores >= 8) return 'ultra';
    if (cores >= 6) return 'high';
    return 'med';
  }
  const weak = (memKnown && mem <= 2) || cores <= 2;
  const flagship = (memKnown && mem >= 8 && cores >= 6) || (!memKnown && dpr >= 3 && cores >= 8);
  const strong = (memKnown && mem >= 6 && cores >= 6) || (!memKnown && dpr >= 2 && cores >= 6);
  if (weak) return 'low';
  if (flagship) return 'ultra';
  if (strong) return 'high';
  return 'med';
}

export function readSettings(settings) {
  if (settings && typeof settings === 'object') return settings;
  try { return JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem('atq3.settings')) || '{}') || {}; } catch (e) { return {}; }
}

export function resolveQuality(settings) {
  const s = readSettings(settings);
  const auto = !s.qual || s.qual === 'auto';
  const id = auto ? autoQuality() : s.qual;
  const Q = PRESETS[id] || PRESETS.med;
  return { id: Q.name, auto, Q };
}

export function pixelRatioFor(Q) {
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const cap = Q.prCap != null ? Q.prCap : 2;
  if (Q.name === 'ultra' || !Q.pr) return Math.min(dpr, cap);
  if (Q.name === 'high') return Math.min(dpr, Q.pr * (dpr > 1 ? 1.34 : 1), cap);
  if (Q.name === 'med') return Math.min(dpr, Q.pr * (dpr > 1 ? 1.15 : 1), cap);
  return Math.min(dpr, Q.pr, cap);
}

// 4096 shadow maps are large; keep them on desktop / high-memory devices only.
export function shadowMapFor(Q) {
  let s = (Q && Q.shadowMap) || 1024;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  // Phones: 4096 shadow maps can lose the GL context. Host deviceMemory is not trustworthy in browsers.
  if (s > 2048 && coarse) s = 2048;
  return s;
}

export function isHighLook(Q) { return !!Q && (Q.name === 'high' || Q.name === 'ultra'); }

export function applyAnisotropy(root, aniso, maxAniso) {
  if (!root || !root.traverse) return;
  const a = Math.min(aniso || 1, maxAniso || 16);
  const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap', 'envMap'];
  root.traverse(o => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      if (!m) continue;
      for (const k of keys) { const t = m[k]; if (t && t.isTexture) t.anisotropy = a; }
    }
  });
}

export function qualHintText(settings) {
  const { id, auto } = resolveQuality(settings);
  const label = QUAL_LABELS[id] || id;
  if (auto) return 'Auto is ' + label + ' on this device. Ultra looks best on strong phones and computers.';
  return 'Resolution, shadows and effects update now. Vegetation density applies after you reload the app.';
}
