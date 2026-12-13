// Shared graphics-quality presets for Story and online town (website, Chrome, iOS, Android, Capacitor APK).
// Cloud settings sync must never overwrite the device's `qual` choice (see reloadSettings in main.js).
// AQG-145: Graphics quality is Auto / Low / High. The new High runs the old stable Medium preset under the hood
// (same DPR, shadows, draw distance, detail); the old heavy High / Ultra presets are gone.
// Auto (default for new players) picks Low or High for the device — never the old heavy presets.
// Saved values are 'auto' | 'low' | 'high'. Internally the High preset keeps name 'med' so every
// "med"-level branch (pixel ratio, phone caps, post, car detail, zombie caps) behaves exactly like old Medium.
export const QUAL_IDS = ['auto', 'low', 'high'];
export const QUAL_LABELS = { auto: 'Auto', low: 'Low', high: 'High', med: 'High', medium: 'High', ultra: 'High' };
export const DEFAULT_QUAL = 'auto';
export const BOOT_KEY = 'atq_boot_pending';

// Old saves: 'auto' stays 'auto', 'low' stays 'low'; 'med' / 'medium' / 'high' / 'ultra' / anything else -> 'high'.
// Missing / empty -> default Auto.
export function normalizeQual(raw) {
  if (raw == null || raw === '') return DEFAULT_QUAL;
  const q = String(raw).toLowerCase().trim();
  if (q === 'low') return 'low';
  if (q === 'auto') return 'auto';
  return 'high';
}

export const PRESETS = {
  low:   { name: 'low',   pr: 0.75, prCap: 1,    aa: false, shadows: false, shadowMap: 512,  trees: 160, grass: 1800,  rain: 900,  lamps: 3,  maxZ: 9,  post: false, ao: false, samples: 0, normals: false, aniso: 1,  fog: 0.042, camFar: 200, grassR: 17, blades: 900, bladeR: 9, motes: 70,  fogFarTown: 80 },
  med:   { name: 'med',   pr: 1.0,  prCap: 1.5,  aa: true,  shadows: true,  shadowMap: 1024, trees: 300, grass: 6000,  rain: 2200, lamps: 5,  maxZ: 14, post: false, ao: false, samples: 0, normals: true,  aniso: 4,  fog: 0.036, camFar: 260, grassR: 24, blades: 3400, bladeR: 15, motes: 140, fogFarTown: 105 },
}
// The new High = the old Medium, exactly.
PRESETS.high = Object.assign({}, PRESETS.med);

export function parseQualParam(raw) {
  if (raw == null) return null;
  const q = String(raw).toLowerCase().trim();
  if (!q) return null;
  if (q === 'low') return 'low';
  if (q === 'auto') return 'auto';
  return ['high', 'med', 'medium', 'ultra'].includes(q) ? 'high' : null;
}

export function deviceCaps(info) {
  const nav = (info && info.nav) || (typeof navigator !== 'undefined' ? navigator : {});
  const win = (info && info.win) || (typeof window !== 'undefined' ? window : {});
  const scr = (info && info.screen) || (typeof screen !== 'undefined' ? screen : {});
  const mm = (info && info.matchMedia) || (typeof matchMedia === 'function' ? matchMedia : null);
  const ua = nav.userAgent || '';
  const ios = !!(info && info.ios != null ? info.ios : (/iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1)));
  const android = !!(info && info.android != null ? info.android : (/Android/i.test(ua) || (typeof win.Capacitor !== 'undefined' && /android/i.test((win.Capacitor.getPlatform && win.Capacitor.getPlatform()) || ''))));
  const native = !!(info && info.native != null ? info.native : (typeof win.Capacitor !== 'undefined' || /\bwv\b/i.test(ua) || /; wv\)/i.test(ua)));
  const coarse = !!(info && info.coarse != null ? info.coarse : (mm && mm('(pointer:coarse)').matches));
  const touch = (nav.maxTouchPoints || 0) > 0 || ('ontouchstart' in win);
  const dpr = (info && info.dpr) || win.devicePixelRatio || 1;
  const cssW = Math.max(1, (info && info.cssW) || win.innerWidth || scr.width || 1280);
  const cssH = Math.max(1, (info && info.cssH) || win.innerHeight || scr.height || 720);
  // Prefer the larger landscape box so a portrait-first open isn't under-budgeted, then over-allocated after rotate.
  const a = Math.max(cssW, cssH), b = Math.min(cssW, cssH);
  const memKnown = typeof (info && info.mem != null ? info.mem : nav.deviceMemory) === 'number';
  const mem = memKnown ? (info && info.mem != null ? info.mem : nav.deviceMemory) : null;
  const cores = (info && info.cores) || nav.hardwareConcurrency || 4;
  // Phones, tablets, Android WebView / Chrome, Capacitor APK — budget by memory and pixels, not iOS alone.
  const phone = !!(info && info.phone != null ? info.phone : (ios || android || coarse || (touch && a <= 1366)));
  return { ios, android, native, coarse, touch, phone, dpr, cssW: a, cssH: b, mem, memKnown, cores };
}

export function pixelBudget(caps) {
  const c = caps || deviceCaps();
  if (!c.phone) return { maxPx: 8e6, prCap: 3 };
  const mem = c.mem;
  // iOS hides deviceMemory; treat unknown phone memory conservatively (Safari/WebView kill ~ hundreds of MB).
  if (mem != null && mem <= 2) return { maxPx: 1.6e6, prCap: 1.5 };
  if (mem != null && mem <= 3) return { maxPx: 2.2e6, prCap: 1.85 };
  if (c.ios) return { maxPx: 2.6e6, prCap: 2.15 }; // Ultra High+: a bit above High's 2.0, under ~2.6–3M px
  if (mem != null && mem >= 8) return { maxPx: 3.0e6, prCap: 2.35 };
  if (mem != null && mem >= 6) return { maxPx: 2.8e6, prCap: 2.25 };
  return { maxPx: 2.6e6, prCap: 2 }; // typical Android / unknown
}

function rawPixelRatio(Q, dpr, cap) {
  const c = cap != null ? cap : (Q.prCap != null ? Q.prCap : 2);
  if (Q.name === 'ultra' || !Q.pr) return Math.min(dpr, c);
  if (Q.name === 'high') return Math.min(dpr, Q.pr * (dpr > 1 ? 1.34 : 1), c);
  if (Q.name === 'med') return Math.min(dpr, Q.pr * (dpr > 1 ? 1.15 : 1), c);
  return Math.min(dpr, Q.pr, c);
}

export function budgetQuality(Q, caps) {
  const c = caps || deviceCaps();
  const out = Object.assign({}, Q);
  const bud = pixelBudget(c);
  const css = Math.max(1, c.cssW * c.cssH);
  // v1.9.140: High/Ultra on any phone quietly uses Medium-level resolution and
  // shadow maps. iOS and the Android APK were both dying at Survival load on High.
  // The setting still says High.
  const PHONE_PR = { low: 1, med: 1.25, high: 1.25, ultra: 1.25 };
  const PHONE_SM = { low: 512, med: 512, high: 512, ultra: 512 };
  let cap = c.phone ? Math.min(out.prCap || 3, bud.prCap, PHONE_PR[out.name] || 1.25) : (out.prCap || 3);
  if (c.phone && c.mem != null && c.mem <= 2) cap = Math.min(cap, 1);
  let pr = rawPixelRatio(out, c.dpr, cap);
  if (c.phone) pr = Math.min(pr, cap);
  if (c.phone && css * pr * pr > bud.maxPx) pr = Math.sqrt(bud.maxPx / css);
  pr = Math.max(0.7, Math.round(pr * 100) / 100);
  out._pr = pr;
  out.prCap = pr;
  out.postMaxPx = c.phone ? bud.maxPx : (bud.maxPx || 8e6);
  out._budgetPx = Math.round(css * pr * pr);
  out._maxPx = bud.maxPx;
  if (!c.phone) return out;
  // Phones / tablets / APK / WebView: no desktop post/MSAA/AO, keep shadow maps small.
  // Higher settings must stay inside a WebView memory budget so they do not kick the player out.
  const tight = true; // every phone uses the tighter tree/grass/zombie caps
  out.samples = 0;
  out.aa = false;
  out.post = false;
  out.ao = false;
  out.shadowMap = Math.min(out.shadowMap || 1024, (c.mem != null && c.mem <= 2) ? 512 : (PHONE_SM[out.name] || 1024));
  out.aniso = Math.min(out.aniso || 1, 4);
  if (out.name === 'ultra' || out.name === 'high') {
    out.trees = Math.min(out.trees || 0, tight ? 300 : 400);
    out.grass = Math.min(out.grass || 0, tight ? 6000 : 8000);
    out.blades = Math.min(out.blades || 0, 4200); out.bladeR = Math.min(out.bladeR || 0, 17); // AQG-90: phones keep the blade field small (one draw call, ~90k triangles at most)
    out.rain = Math.min(out.rain || 0, tight ? 1800 : 2200);
    out.motes = Math.min(out.motes || 0, 140);
    out.lamps = Math.min(out.lamps || 0, 5);
    out.maxZ = Math.min(out.maxZ || 0, tight ? 10 : 14);
  }
  out._ios = !!c.ios;
  out._phone = !!c.phone;
  return out;
}

export function autoQuality(info) {
  const c = deviceCaps(info);
  const memKnown = c.memKnown, mem = c.mem != null ? c.mem : 4, cores = c.cores, dpr = c.dpr, coarse = c.phone;
  if (!c.phone) {
    return 'high';
  }
  const weak = (memKnown && mem <= 2) || cores <= 2;
  const flagship = (memKnown && mem >= 8 && cores >= 6);
  if (weak) return 'low';
  // iOS hides deviceMemory. Do not treat a typical iPhone as High — that OOMs the
  // standalone web app / WebView after the bigger wilds map.
  void flagship;
  return 'high';
}

export function readSettings(settings) {
  if (settings && typeof settings === 'object') return settings;
  try { return JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem('atq3.settings')) || '{}') || {}; } catch (e) { return {}; }
}
export function persistQual(name) {
  if (!name) return;
  try {
    const s = readSettings();
    s.qual = normalizeQual(name);
    if (typeof localStorage !== 'undefined') localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
}

// v1.9.230 MP crash recovery: a one-visit cap (one tier lower + optional pixel-ratio ceiling) for the online town after the
// last MP session on this device was killed. Lives in memory only (never written to settings); the town clears it on exit.
let SESSION_CAP = null;
export function setSessionQualCap(cap) { SESSION_CAP = cap || null; }
export function getSessionQualCap() { return SESSION_CAP; }

export function resolveQuality(settings, caps) {
  const s = readSettings(settings);
  // AQG-145: Auto resolves to Low or High only (autoQuality never returns the old heavy presets).
  const saved = normalizeQual(s.qual);
  const auto = saved === 'auto';
  let id = auto ? autoQuality({ ...(caps || {}), nav: (caps && caps.nav), win: (caps && caps.win) }) : saved;
  if (id !== 'low') id = 'high';
  const raw = id === 'low' ? PRESETS.low : PRESETS.high;
  const c = caps && (caps.cssW || caps.phone != null) ? caps : deviceCaps(caps);
  const Q = budgetQuality(raw, c);
  if (SESSION_CAP && SESSION_CAP.gentle) {
    // v1.9.233 gentle crash recovery: same tier and look (shadows, trees, fog, textures); only the pixel ratio is capped a little.
    const Q2 = Object.assign({}, Q);
    if (SESSION_CAP.prMax > 0) Q2._pr = Math.min(pixelRatioFor(Q2), SESSION_CAP.prMax);
    Q2._lowMem = 1;
    return { id: raw.name, auto, Q: Q2, caps: c, setting: saved, picked: id, lowMem: true };
  }
  if (SESSION_CAP) {
    const Q2 = Object.assign({}, id === 'low' ? Q : budgetQuality(PRESETS.low, c));
    if (SESSION_CAP.prMax > 0) Q2._pr = Math.min(pixelRatioFor(Q2), SESSION_CAP.prMax);
    Q2._lowMem = 1;
    return { id: 'low', auto, Q: Q2, caps: c, setting: saved, picked: id, lowMem: true };
  }
  return { id: raw.name, auto, Q, caps: c, setting: saved, picked: id };
}

export function pixelRatioFor(Q) {
  if (Q && Q._pr) return Q._pr;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  return rawPixelRatio(Q || PRESETS.med, dpr, Q && Q.prCap);
}

export function shadowMapFor(Q) {
  return (Q && Q.shadowMap) || 1024;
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
  const { id, auto, caps, setting } = resolveQuality(settings);
  if (auto || setting === 'auto') {
    const picked = id === 'low' ? 'Low' : 'High';
    return 'Auto picked ' + picked + ' for this device. It lowers detail by itself if the game slows down or the phone heats up.' + (caps && caps.phone ? ' Phones stay at 60 fps or less.' : '');
  }
  if (id === 'low') return 'Low runs at 30 fps with no shadows and a shorter view, so phones stay cooler and the battery lasts longer.';
  return 'High is the smooth, stable setting' + (caps && caps.phone ? ' (capped at 60 fps on phones)' : '') + '. Resolution, shadows and effects update now. Vegetation density applies after you reload the app.';
}

export const STABLE_MS = 20000;
export const LOST_KEY = 'atq_gl_lost';

export function readBootPending() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(BOOT_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return o && typeof o === 'object' ? o : null;
  } catch (e) { return null; }
}

export const OK_KEY = 'atq_qual_ok';
export const PREV_KEY = 'atq_qual_prev';
export const FAILED_KEY = 'atq_qual_failed';
export const RESTORE137_KEY = 'atq137_qual_restore';

export function readQualOk() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(OK_KEY);
    const o = raw ? JSON.parse(raw) : {};
    return o && typeof o === 'object' ? o : {};
  } catch (e) { return {}; }
}

export function markQualOk(qual) {
  if (!qual) return;
  try {
    const o = readQualOk();
    o[qual] = Date.now();
    localStorage.setItem(OK_KEY, JSON.stringify(o));
  } catch (e) { /* ignore */ }
}

export function markQualFailed(qual) {
  if (!qual) return;
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(FAILED_KEY);
    const o = raw ? JSON.parse(raw) : {};
    if (!o || typeof o !== 'object') return;
    o[qual] = Date.now();
    localStorage.setItem(FAILED_KEY, JSON.stringify(o));
  } catch (e) { /* ignore */ }
}

export function markRendererBoot(qual, extra = {}) {
  // renderer:1 marks a real WebGL start. Closing during the logo ident must not look like a crash.
  try { localStorage.setItem(BOOT_KEY, JSON.stringify({ qual: qual ? normalizeQual(qual) : DEFAULT_QUAL, t: Date.now(), renderer: 1, ...extra })); } catch (e) { /* ignore */ }
}

export function clearRendererBoot(opts) {
  try {
    const ok = !opts || opts.ok !== false;
    const p = readBootPending();
    if (ok && p && p.qual) markQualOk(p.qual);
    localStorage.removeItem(BOOT_KEY);
  } catch (e) { /* ignore */ }
}

export function markContextLost(qual) {
  const q0 = qual || (readBootPending() && readBootPending().qual) || DEFAULT_QUAL;
  const q = normalizeQual(q0);
  try { localStorage.setItem(LOST_KEY, JSON.stringify({ qual: q, t: Date.now() })); } catch (e) { /* ignore */ }
  markRendererBoot(q, { lost: 1 });
}

export function readContextLost() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(LOST_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return o && typeof o === 'object' ? o : null;
  } catch (e) { return null; }
}

export function clearContextLost() {
  try { localStorage.removeItem(LOST_KEY); } catch (e) { /* ignore */ }
}

export function bootIsStable(now = Date.now()) {
  const p = readBootPending();
  if (!p || !p.t) return false;
  return (now - p.t) >= STABLE_MS;
}

let _clearT = 0;
export function armBootClear(ms = STABLE_MS) {
  if (_clearT) clearTimeout(_clearT);
  _clearT = setTimeout(() => { _clearT = 0; if (bootIsStable()) { clearRendererBoot(); clearContextLost(); } }, ms);
  if (_clearT && typeof _clearT.unref === 'function') _clearT.unref();
}

export function stepDown(id, caps) {
  // AQG-145: after a failed boot, High → Low. Low stays Low. Auto steps to the tier below what it picked.
  // Legacy ids count as what they migrate to.
  const q = normalizeQual(id);
  return 'low';
}

export function phoneHidesUltra(caps) {
  return !!(caps || deviceCaps()).phone;
}

// Apply ?q=, crash-loop recovery, and the AQG-145 Auto/Low/High migration. Safe to call once at boot,
// before any WebGL renderer is created. Cloud sync cannot overwrite S.qual afterwards.
export function applyQualBoot(S, saveS, search, caps) {
  const c = caps && (caps.phone != null || caps.cssW) ? caps : deviceCaps(caps);
  const qs = new URLSearchParams(search != null ? search : (typeof location !== 'undefined' ? location.search : ''));
  const urlQ = parseQualParam(qs.get('q'));
  let toast = null, fromCrash = null, source = 'saved';
  // AQG-145: migrate any legacy saved value (med / medium / high / ultra) to the new ids.
  const migrateSaved = () => {
    const before = S.qual;
    const after = normalizeQual(before);
    // Also write it out when nothing is stored yet (fresh install), so the saved setting is explicit.
    let stored = null;
    try { stored = (JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {}).qual; } catch (e) { /* ignore */ }
    if (before !== after || stored !== after) { S.qual = after; try { saveS && saveS(); } catch (e) { /* ignore */ } return before !== after; }
    return false;
  };
  if (urlQ) {
    S.qual = urlQ;
    try { saveS && saveS(); } catch (e) { /* ignore */ }
    clearContextLost();
    // Do not set the launch flag until a WebGL renderer actually starts.
    source = 'url';
    return { toast, fromCrash, qual: S.qual, source };
  }
  const pending = readBootPending();
  const lost = readContextLost();
  const realCrash = !!(lost || (pending && pending.renderer));
  if (realCrash) {
    // Boot flags store the preset that was running ('low' or internal 'med' = High).
    const crashed = normalizeQual((pending && pending.qual) || (lost && lost.qual) || S.qual || DEFAULT_QUAL);
    const next = stepDown(crashed, c);
    try { localStorage.setItem(PREV_KEY, JSON.stringify({ from: crashed, to: next, t: Date.now() })); } catch (e) { /* ignore */ }
    markQualFailed(crashed);
    S.qual = next;
    try { saveS && saveS(); } catch (e) { /* ignore */ }
    fromCrash = crashed;
    source = 'crash';
    const b = QUAL_LABELS[normalizeQual(next)] || next;
    toast = next === crashed
      ? ('The game did not finish opening last time. Using ' + b + '.')
      : ('The game did not finish opening last time, so graphics is now ' + b + '.');
    clearContextLost();
    clearRendererBoot({ ok: false });
  } else if (pending) {
    // v1.9.136 could leave a boot flag after the logo ident or an early close, with no renderer start.
    // That is not a graphics crash — clear it and do not step down.
    clearRendererBoot({ ok: false });
    source = 'ident';
  }

  // One-time: if the ident false-trip (or a pre-renderer close) already saved Low, put them back.
  try {
    if (typeof localStorage !== 'undefined' && !localStorage.getItem(RESTORE137_KEY)) {
      localStorage.setItem(RESTORE137_KEY, '1');
      const ok = readQualOk();
      if (S.qual === 'low' && !ok.low && !ok.med && !ok.high && !toast) {
        const back = 'auto';
        S.qual = back;
        try { saveS && saveS(); } catch (e) { /* ignore */ }
        source = 'restore';
        toast = 'Graphics is back to ' + (QUAL_LABELS[back] || back) + '.';
      }
    }
  } catch (e) { /* ignore */ }

  if (migrateSaved() && !toast) source = source === 'saved' ? 'migrate' : source;
  return { toast, fromCrash, qual: S.qual, source };
}
