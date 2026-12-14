// Shared graphics-quality presets for Story and online town (website, Chrome, iOS, Android, Capacitor APK).
// Cloud settings sync must never overwrite the device's `qual` choice (see reloadSettings in main.js).
// AQG-145: Graphics quality is Auto / Low / High. The new High runs the old stable Medium preset under the hood
// (same DPR, shadows, draw distance, detail); the old heavy High / Ultra presets are gone.
// Auto (default for new players) picks Low or High for the device — never the old heavy presets.
// Saved values are 'auto' | 'low' | 'high'. Internally the High preset keeps name 'med' so every
// "med"-level branch (pixel ratio, phone caps, post, car detail, zombie caps) behaves exactly like old Medium.
// v1.9.240 (feat/qual-auto): the SAVED setting only changes when the player picks something in Settings (flag qualUser:true), or via ?q=.
// Every automatic safety fallback (boot-crash recovery, lost WebGL context, memory pressure, the MP-town low-memory cap, the perf governor) is
// SESSION-ONLY: it lowers what this page runs, never what is saved. A reload (or picking a quality in Settings) lifts it.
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
  // A touchscreen laptop / 2-in-1 (e.g. HP Envy x360) has touch but its PRIMARY pointer is a mouse/trackpad (pointer:fine). It is not a phone.
  const fine = !!(info && info.fine != null ? info.fine : (mm && mm('(pointer:fine)').matches));
  const dpr = (info && info.dpr) || win.devicePixelRatio || 1;
  const cssW = Math.max(1, (info && info.cssW) || win.innerWidth || scr.width || 1280);
  const cssH = Math.max(1, (info && info.cssH) || win.innerHeight || scr.height || 720);
  // Prefer the larger landscape box so a portrait-first open isn't under-budgeted, then over-allocated after rotate.
  const a = Math.max(cssW, cssH), b = Math.min(cssW, cssH);
  const memKnown = typeof (info && info.mem != null ? info.mem : nav.deviceMemory) === 'number';
  const mem = memKnown ? (info && info.mem != null ? info.mem : nav.deviceMemory) : null;
  const cores = (info && info.cores) || nav.hardwareConcurrency || 4;
  // Phones, tablets, Android WebView / Chrome, Capacitor APK — budget by memory and pixels, not iOS alone.
  const phone = !!(info && info.phone != null ? info.phone : (ios || android || coarse || (touch && a <= 1366 && !fine)));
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
  // Auto = the best tier this device can run: High everywhere except genuinely weak phones (those stay Low).
  // The High preset is already phone-budgeted by budgetQuality (pixel ratio <= 1.25, 512 px shadows, capped vegetation), which is what
  // keeps iPhone / Android WebView inside their memory limits, so High is safe on every modern phone.
  const c = deviceCaps(info);
  if (!c.phone) return 'high';
  // Android / Chrome report deviceMemory (rounded: a 2-3 GB phone says 2). That class dies at Survival load on High, so it stays Low.
  if (c.memKnown && c.mem <= 2) return 'low';
  // iOS hides deviceMemory, and some WebKit builds report only 2 cores. Cores alone must never demote an iPhone 12-16 class phone
  // (390+ px portrait / Dynamic Island). Only the old small-screen iPhones (6/7/8/SE class, long edge <= 736 CSS px) with <= 2 cores are Low.
  if (c.ios) return (c.cores <= 2 && c.cssW <= 736) ? 'low' : 'high';
  return c.cores <= 2 ? 'low' : 'high';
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

// Session-only caps (memory only, never written to settings; a reload or picking a quality in Settings lifts them):
//  - TOWN cap: v1.9.230 MP crash recovery. The last MP session on this device was killed, so the online town runs lighter this visit.
//  - BOOT cap: the previous page start ended in a crash / lost context, so this page session runs lighter (applyQualBoot sets it).
// Shape: { prMax, gentle, why }. gentle = same tier and look (only the pixel ratio is capped); not gentle = Low tier.
let TOWN_CAP = null, BOOT_CAP = null;
export function setSessionQualCap(cap) { TOWN_CAP = cap || null; }
export function setBootQualCap(cap) { BOOT_CAP = cap || null; }
export function clearSessionQualCaps() { TOWN_CAP = null; BOOT_CAP = null; }
export function getSessionQualCap() {
  const a = TOWN_CAP, b = BOOT_CAP;
  if (!a) return b; if (!b) return a;
  const pr = [a.prMax, b.prMax].filter(x => x > 0);
  return { prMax: pr.length ? Math.min(...pr) : 0, gentle: !!(a.gentle && b.gentle), why: a.why || b.why };
}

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
  const SESSION_CAP = getSessionQualCap();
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
    const R = resolveQuality(settings); const picked = R.picked === 'low' ? 'Low' : 'High'; const temp = R.lowMem ? ' Graphics are a little lighter for this visit only because the game closed unexpectedly last time; your setting did not change.' : '';
    return 'Auto picked ' + picked + ' for this device.' + temp + ' It lowers detail by itself if the game slows down or the phone heats up.' + (caps && caps.phone ? ' Phones stay at 60 fps or less.' : '');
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
export const AUTO_MIG_KEY = 'atq_qual_auto_mig1';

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
    S.qual = urlQ; S.qualUser = urlQ !== 'auto'; // a ?q= link is a deliberate choice
    try { saveS && saveS(); } catch (e) { /* ignore */ }
    clearContextLost();
    // Do not set the launch flag until a WebGL renderer actually starts.
    source = 'url';
    return { toast, fromCrash, qual: S.qual, source };
  }
  const pending = readBootPending();
  const lost = readContextLost();
  // Desktop browsers do not OOM-kill a page the way iOS / Android WebViews do, so a boot flag left over from closing a desktop tab inside the first 20 s is NOT a crash. A lost WebGL context always counts.
  const realCrash = !!(lost || (pending && pending.renderer && c.phone));
  if (realCrash) {
    // v1.9.240: a crash / lost context NEVER rewrites the saved setting any more. It only caps THIS page session (see setBootQualCap).
    // First crash: gentle (same tier and look, phone pixel ratio capped a little). A repeat inside 30 min (or a crash that already ran Low): Low for this visit.
    // Boot flags store the preset that was running ('low' or internal 'med' = High).
    const crashed = normalizeQual((pending && pending.qual) || (lost && lost.qual) || S.qual || DEFAULT_QUAL);
    let prev = null; try { prev = JSON.parse(localStorage.getItem(PREV_KEY) || 'null'); } catch (e) { /* ignore */ }
    const repeat = crashed === 'low' || !!(prev && prev.t && Date.now() - prev.t >= 0 && Date.now() - prev.t < 30 * 60e3);
    try { localStorage.setItem(PREV_KEY, JSON.stringify({ from: crashed, to: repeat ? 'low' : crashed, t: Date.now(), session: 1 })); } catch (e) { /* ignore */ }
    markQualFailed(crashed);
    setBootQualCap({ prMax: c.phone ? (repeat ? 1.25 : 1.1) : 0, gentle: !repeat, why: lost ? 'gl-lost' : 'boot-crash' });
    fromCrash = crashed;
    source = 'crash';
    toast = repeat
      ? 'The game closed unexpectedly again, so graphics are lighter for this visit only. Your Graphics setting did not change.'
      : 'The game closed unexpectedly last time, so this visit uses slightly lighter graphics. Your Graphics setting did not change.';
    clearContextLost();
    clearRendererBoot({ ok: false });
  } else if (pending) {
    // v1.9.136 could leave a boot flag after the logo ident or an early close, with no renderer start.
    // That is not a graphics crash — clear it and do not step down.
    clearRendererBoot({ ok: false });
    source = 'ident';
  }

  // One-time (v1.9.240): older builds saved 'low' automatically after a crash / false boot trip, and nothing marked who chose it. A saved 'low'
  // without qualUser:true (set only when the player picks in Settings or via ?q=) goes back to Auto. A deliberate Low from an old build has to be
  // picked once more; that is the tradeoff of not being able to tell the two apart.
  let migratedAuto = false;
  try {
    if (typeof localStorage !== 'undefined' && !localStorage.getItem(AUTO_MIG_KEY)) {
      localStorage.setItem(AUTO_MIG_KEY, '1');
      if (normalizeQual(S.qual) === 'low' && !S.qualUser) {
        S.qual = 'auto'; migratedAuto = true;
        try { saveS && saveS(); } catch (e) { /* ignore */ }
        if (source === 'saved') source = 'migrate-auto';
      }
    }
  } catch (e) { /* ignore */ }

  if (migrateSaved() && !toast) source = source === 'saved' ? 'migrate' : source;
  return { toast, fromCrash, qual: S.qual, source, migratedAuto };
}
