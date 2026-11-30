import { chromium, devices } from 'playwright';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4186/';
const OUT = '/workspace/atq-car-proof';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};
async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip'); if (skip) skip.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(250);
  }
}
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await p.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
await p.waitForTimeout(1000);

const storyInfo = await p.evaluate(() => {
  const g = window.__atq.game;
  g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false;
  const cars = (g.world && g.world.cars) || [];
  const c = cars.find(x => x.kind === 'sedan') || cars[0];
  if (!c) return { ok: false, n: cars.length, kinds: cars.map(x => x.kind) };
  const V = g.camera.position.constructor;
  const x = c.x, z = c.z, rot = c.rot || 0;
  const fwd = 4.4, side = 3.0;
  const dx = Math.sin(rot) * fwd + Math.cos(rot) * side;
  const dz = Math.cos(rot) * fwd - Math.sin(rot) * side;
  g.cut = { cam: new V(x + dx, 1.35, z + dz), look: new V(x, 0.8, z), snap: true, fov: 40, noFace: true, anim: 'Idle_Loop' };
  if (g.player && g.player.root) g.player.root.visible = false;
  document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
  return { ok: true, kind: c.kind, x, z, n: cars.length, kinds: [...new Set(cars.map(x => x.kind))] };
});
await p.waitForTimeout(600);
await p.screenshot({ path: `${OUT}/124-iphone-story-car.png`, timeout: 120000 });
console.log('shot story', JSON.stringify(storyInfo));

const survInfo = await p.evaluate(async () => {
  const g = window.__atq.game;
  const mod = await import('/src/game/story.js');
  await g.start(mod.SURVIVAL_STEP, { overlay: false, survPick: 'keem' });
  g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false;
  const cars = (g.world && g.world.cars) || [];
  const c = cars.find(x => x.kind === 'truck') || cars.find(x => x.kind === 'sedan') || cars[0];
  if (!c) return { ok: false, n: cars.length, kinds: cars.map(x => x.kind) };
  const V = g.camera.position.constructor;
  const x = c.x, z = c.z, rot = c.rot || 0;
  const fwd = 4.6, side = 3.1;
  const dx = Math.sin(rot) * fwd + Math.cos(rot) * side;
  const dz = Math.cos(rot) * fwd - Math.sin(rot) * side;
  g.cut = { cam: new V(x + dx, 1.4, z + dz), look: new V(x, 0.85, z), snap: true, fov: 40, noFace: true, anim: 'Idle_Loop' };
  if (g.player && g.player.root) g.player.root.visible = false;
  return { ok: true, kind: c.kind, x, z, n: cars.length, surv: !!g.survival };
});
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/124-iphone-survival-car.png`, timeout: 120000 });
console.log('shot survival', JSON.stringify(survInfo));
await p.evaluate(() => { try { window.__atq.game.leave(); } catch (e) {} });
await b.close();

// Town frames + military retake + pixel
const b2 = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
const ctx2 = await b2.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx2.addInitScript(INIT);
const p2 = await ctx2.newPage();
await p2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(p2);
await p2.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  const tw = await import('/src/mp/town/town.js');
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  await tw.enterTown({ look: L, solo: true, local: true, room: 'test-cars-123f', onExit: () => {} });
});
await p2.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
await p2.waitForTimeout(800);

// military only
await p2.evaluate(async () => {
  const T = window.__mpTown;
  const list = T.cars() || [];
  for (const o of list) if (o.g) o.g.visible = o.kind === 'military';
  const c = list.find(x => x.kind === 'military');
  c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.sync();
  T.setDay(0.45); T.setPos(-22, 24);
  const fwd = 7.2, side = 4.4;
  const dx = Math.sin(c.ry) * fwd + Math.cos(c.ry) * side;
  const dz = Math.cos(c.ry) * fwd - Math.sin(c.ry) * side;
  window.__atqPhoto = { x: c.x, z: c.z, yaw: Math.atan2(dx, dz), dist: Math.hypot(dx, dz), fov: 40, y: 1.85, lookY: 1.15 };
  return { kind: c.kind, L: c.L, visible: list.filter(o => o.g && o.g.visible).map(o => o.kind) };
}).then(r => console.log('military setup', JSON.stringify(r)));
await p2.waitForTimeout(500);
await p2.screenshot({ path: `${OUT}/124-iphone-military-day.png`, timeout: 120000 });
console.log('shot military');

// frames: rAF deltas while town is running, no photo cam, all cars on, after warmup
const frames = await p2.evaluate(async () => {
  const T = window.__mpTown;
  window.__atqPhoto = null;
  for (const o of T.cars() || []) { if (o.g) o.g.visible = true; o.x = o.spec.x; o.z = o.spec.z; o.ry = o.spec.ry; o.sync && o.sync(); }
  T.setDay(0.45); T.setPos(2, 4);
  const samples = [];
  await new Promise(r => setTimeout(r, 1500)); // warmup
  await new Promise(r => {
    let last = performance.now(), n = 0;
    const tick = (t) => { samples.push(t - last); last = t; n++; if (n >= 45) r(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const st = T.stats ? T.stats() : {};
  const sorted = samples.slice(5).filter(x => x > 0 && x < 200).sort((a, b) => a - b);
  const pct = (p) => sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))].toFixed(1) : 0;
  return { n: sorted.length, p50: pct(.5), p95: pct(.95), mean: sorted.length ? +(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1) : 0, calls: st.calls, tris: st.tris, rawMax: Math.max(...samples) };
});
console.log('FRAMES', JSON.stringify(frames));
await b2.close();
console.log('MODES DONE');
