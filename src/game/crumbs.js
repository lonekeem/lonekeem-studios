// Lightweight anonymous crash breadcrumb. Last in-game snapshot is kept in
// localStorage and uploaded once on the next launch. No user id, name, or email.
import { memSnap } from './glRecover.js';

const KEY = 'atq.crumb';

export function devicePlat(ua) {
  const s = ua || (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '';
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  if (/iPad|iPhone|iPod/.test(s) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1)) return 'ios';
  if (/Android/i.test(s)) return 'android';
  return 'desktop';
}

export function crumbFromGame(game, reason) {
  const g = game;
  const snap = memSnap(g && g.renderer);
  const Z = (g && g.zombies) || [];
  let ver = (typeof window !== 'undefined' && (window.ATQ_VER || window.__ATQ_VER)) || '';
  if (!ver && typeof document !== 'undefined') {
    try { const f = document.getElementById('foot'); const m = f && (f.textContent || '').match(/v(\d+\.\d+\.\d+)/); if (m) ver = m[1]; } catch (e) { /* ignore */ }
  }
  return {
    ver: String(ver || '').slice(0, 24),
    reason: String(reason || 'play').slice(0, 24),
    mode: g && g.survival ? 'survival' : (g && g.running ? 'story' : 'menu'),
    wave: g && g.stepData && g.stepData.wave != null ? (parseInt(g.stepData.wave, 10) || 0) : null,
    qual: (g && g.Q && g.Q.name) || null,
    heap: snap.heap || null,
    heap_total: snap.heapTotal || null,
    geo: snap.geo,
    tex: snap.tex,
    prog: snap.prog,
    live_z: Z.filter(z => !z.dead).length,
    dead_z: Z.filter(z => z.dead).length,
    plat: devicePlat(),
    vw: typeof innerWidth === 'number' ? innerWidth | 0 : null,
    vh: typeof innerHeight === 'number' ? innerHeight | 0 : null,
    dpr: typeof devicePixelRatio === 'number' ? Math.round(devicePixelRatio * 100) / 100 : null,
    pr: snap && g && g.renderer && g.renderer.getPixelRatio ? Math.round(g.renderer.getPixelRatio() * 100) / 100 : null,
    sm: g && g.Q && g.Q.shadowMap || null,
  };
}

export function writeCrumb(game, reason) {
  const row = crumbFromGame(game, reason);
  try { localStorage.setItem(KEY, JSON.stringify({ ...row, t: Date.now() })); } catch (e) { /* ignore */ }
  return row;
}

// v1.9.230 MP stability: the online town writes its own crumb (mode 'mp') every 10 s and on its own context loss, so a phone
// killing an MP session finally shows up in atq_mp.crash_crumbs (the story-game crumb never covered the town).
export function writeMpCrumb(renderer, reason, extra = {}) {
  const snap = memSnap(renderer);
  const ver = (typeof window !== 'undefined' && (window.ATQ_VER || window.__ATQ_VER)) || '';
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const row = {
    ver: String(ver || '').slice(0, 24),
    reason: String(reason || 'play').slice(0, 24),
    mode: 'mp',
    wave: null,
    qual: extra.qual ? String(extra.qual).slice(0, 16) : null,
    heap: snap.heap || null,
    heap_total: snap.heapTotal || null,
    geo: snap.geo,
    tex: snap.tex,
    prog: snap.prog,
    live_z: num(extra.liveZ),
    dead_z: num(extra.deadZ),
    plat: devicePlat(),
    vw: typeof innerWidth === 'number' ? innerWidth | 0 : null,
    vh: typeof innerHeight === 'number' ? innerHeight | 0 : null,
    dpr: typeof devicePixelRatio === 'number' ? Math.round(devicePixelRatio * 100) / 100 : null,
    pr: renderer && renderer.getPixelRatio ? Math.round(renderer.getPixelRatio() * 100) / 100 : null,
    sm: num(extra.sm),
  };
  try { localStorage.setItem(KEY, JSON.stringify({ ...row, t: Date.now() })); } catch (e) { /* ignore */ }
  return row;
}

// "The last MP session on this device died" flag (live marker left behind, or the town lost its GL context). The next join runs
// a one-visit low-memory mode while it is fresh (30 min); a long clean session clears it.
const MP_CRASH_KEY = 'atq.mp.crashAt', MP_CRASH_MS = 30 * 60e3;
export function noteMpCrash(why) { try { const prev = mpCrashRecent(); /* v1.9.233: n = crashes in a row inside the window (recovery only steps down a tier on a repeat) */ localStorage.setItem(MP_CRASH_KEY, JSON.stringify({ t: Date.now(), why: String(why || 'crash').slice(0, 16), n: Math.min(9, ((prev && prev.n) || 1) + (prev ? 1 : 0)) })); } catch (e) { /* ignore */ } }
export function mpCrashRecent(now = Date.now()) {
  try { const o = JSON.parse(localStorage.getItem(MP_CRASH_KEY) || 'null'); return o && o.t && now - o.t >= 0 && now - o.t < MP_CRASH_MS ? o : null; } catch (e) { return null; }
}
export function clearMpCrash() { try { localStorage.removeItem(MP_CRASH_KEY); } catch (e) { /* ignore */ } }

export function readCrumb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return o && typeof o === 'object' ? o : null;
  } catch (e) { return null; }
}

export function clearCrumb() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

const INTERESTING = new Set(['play', 'contextlost', 'pagehide', 'pressure', 'boot']);

export async function uploadPendingCrumb() {
  const o = readCrumb();
  clearCrumb();
  if (o && o.mode === 'mp' && (o.reason === 'contextlost' || o.reason === 'pressure')) noteMpCrash('gl'); // v1.9.230: next join starts in low-memory mode
  if (!o || !INTERESTING.has(o.reason)) return false;
  if (o.t && Date.now() - o.t > 7 * 86400000) return false;
  try {
    const { sb } = await import('../mp/online.js');
    const c = await sb();
    const row = {
      ver: o.ver || null,
      reason: o.reason,
      mode: o.mode || null,
      wave: o.wave,
      qual: o.qual || null,
      heap: o.heap,
      heap_total: o.heap_total,
      geo: o.geo,
      tex: o.tex,
      prog: o.prog,
      live_z: o.live_z,
      dead_z: o.dead_z,
      plat: o.plat || null,
      vw: o.vw,
      vh: o.vh,
      dpr: o.dpr,
      pr: o.pr,
      sm: o.sm,
    };
    const { error } = await c.rpc('atq_crash_crumb', { p: row });
    if (error) { console.warn('[crumb] upload', error.message || error); return false; }
    return true;
  } catch (e) {
    console.warn('[crumb] upload failed', e && e.message);
    return false;
  }
}

export function installCrumbHooks(getGame) {
  if (typeof window === 'undefined' || window.__atqCrumbHooks) return;
  window.__atqCrumbHooks = true;
  const save = (reason) => {
    try {
      const g = getGame && getGame();
      if (g && g.running) writeCrumb(g, reason);
    } catch (e) { /* ignore */ }
  };
  addEventListener('pagehide', () => save('pagehide'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save('pagehide');
  });
}
