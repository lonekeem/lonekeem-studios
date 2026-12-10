// AQG-103: frame cap + automatic quality drop (Story and online town).
// Phones get hot when the GPU renders every display refresh (120 Hz on many Samsung phones)
// at full resolution. The governor:
//  1) caps frames per preset (Low 30, Medium/High 60 on phones; desktop Medium+ follows vsync),
//  2) renders menus/pause at 20 fps,
//  3) on Auto, steps down one level at a time when drawn frame times stay high
//     (resolution -> shadows -> draw distance + particles -> 30 fps cap), and creeps back up
//     only after a long smooth stretch.
// It only touches rendering. Network send rates, reconnect and game timing are untouched.

export const MENU_FPS = 20;
export const LEVELS = [
  { pr: 1,    shadows: true,  far: 1,    fx: 1,   cap: 0 },
  { pr: 0.85, shadows: true,  far: 1,    fx: 1,   cap: 0 },
  { pr: 0.85, shadows: false, far: 1,    fx: 0.8, cap: 0 },
  { pr: 0.72, shadows: false, far: 0.75, fx: 0.5, cap: 0 },
  { pr: 0.65, shadows: false, far: 0.7,  fx: 0.4, cap: 30 },
];
export const LEVEL_NAMES = ['full', 'sharp-', 'no shadows', 'near + fewer fx', '30 fps'];

export function fpsCapFor(Q) {
  const n = (Q && Q.name) || 'med';
  if (n === 'low') return 30;
  if (Q && Q._phone) return 60; // never chase a 90/120 Hz panel on a phone
  return 0;
}

const now0 = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// apply(level, L) is called whenever the level changes (and once after reset with level 0 if it was >0).
export function createGov(opts = {}) {
  const g = {
    level: 0, auto: !!opts.auto, baseCap: fpsCapFor(opts.Q), cap: fpsCapFor(opts.Q), apply: opts.apply || (() => {}),
    lastDraw: 0, winT: 0, winN: 0, winSum: 0, badWin: 0, goodT: 0, ups: 0, settleUntil: now0() + 8000, drops: 0,
    fps: 0, avgMs: 0, skipped: 0, drawn: 0, log: [],
  };
  g.L = () => LEVELS[g.level];
  g.effCap = (menu) => { let c = g.cap; const lc = LEVELS[g.level].cap; if (lc && (!c || lc < c)) c = lc; if (menu && (!c || c > MENU_FPS)) c = MENU_FPS; return c; };
  // Returns false when this rAF tick should be skipped (no update, no render).
  g.tick = (t, menu) => {
    const c = g.effCap(menu);
    if (c && g.lastDraw) { const iv = 1000 / c; if (t - g.lastDraw < iv - 2) { g.skipped++; return false; } }
    const dt = g.lastDraw ? t - g.lastDraw : 0; g.lastDraw = t; g.drawn++;
    if (!menu && dt > 0 && dt < 1000) g.sample(t, Math.min(dt, 250), c);
    else if (menu || dt >= 1000) { g.winT = 0; g.winN = 0; g.winSum = 0; }
    return true;
  };
  g.sample = (t, dt, c) => {
    if (!g.winT) g.winT = t;
    g.winN++; g.winSum += dt;
    if (t - g.winT < 3000) return;
    const avg = g.winSum / g.winN; g.avgMs = avg; g.fps = 1000 / avg; g.winT = 0; g.winN = 0; g.winSum = 0;
    if (!g.auto || t < g.settleUntil) return;
    const target = 1000 / (c || 60);
    if (avg > target * 1.35) { g.badWin++; g.goodT = 0; } else { g.badWin = 0; if (avg < target * 1.1) g.goodT += 3000; else g.goodT = 0; }
    if (g.badWin >= 2 && g.level < LEVELS.length - 1) { g.set(g.level + 1, 'slow ' + avg.toFixed(1) + 'ms'); g.badWin = 0; g.drops++; }
    else if (g.goodT >= 45000 * (1 + g.ups) && g.level > 0 && !LEVELS[g.level].cap) { /* the 30 fps level is sticky: a hot phone stays cool for the session */ g.set(g.level - 1, 'smooth ' + avg.toFixed(1) + 'ms'); g.goodT = 0; g.ups++; }
  };
  g.set = (lv, why) => {
    lv = Math.max(0, Math.min(LEVELS.length - 1, lv | 0)); if (lv === g.level) return;
    g.level = lv; g.settleUntil = now0() + 5000; g.badWin = 0; g.goodT = 0;
    g.log.push({ t: Math.round(now0()), lv, why: why || '' }); if (g.log.length > 20) g.log.shift();
    try { g.apply(lv, LEVELS[lv]); } catch (e) { /* ignore */ }
  };
  // New preset picked in Settings: back to level 0 with the preset's own cap.
  g.reset = (Q, auto) => { g.auto = !!auto; g.baseCap = g.cap = fpsCapFor(Q); g.ups = 0; g.drops = 0; const was = g.level; g.level = 0; g.settleUntil = now0() + 8000; g.badWin = 0; g.goodT = 0; if (was) { try { g.apply(0, LEVELS[0]); } catch (e) { /* ignore */ } } };
  g.stats = () => ({ level: g.level, levelName: LEVEL_NAMES[g.level], auto: g.auto, cap: g.effCap(false), fps: +g.fps.toFixed(1), avgMs: +g.avgMs.toFixed(1), drawn: g.drawn, skipped: g.skipped, drops: g.drops, log: g.log.slice(-6) });
  return g;
}
