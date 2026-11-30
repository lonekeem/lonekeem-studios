import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4185/';
const OUT = '/workspace/atq-car-proof';
mkdirSync(OUT, { recursive: true });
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
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}
const chromeArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: chromeArgs });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
const pageErrs = [], notfound = [];
p.on('pageerror', e => pageErrs.push(String(e.message || e).slice(0, 200)));
p.on('response', r => { if (r.status() === 404) notfound.push(r.url()); });
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(p);
const look = await p.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.keemCustom = true;
  L.hair = { id: 'messy', c: '#3d2a1a', c2: '#1a1410', hl: .3 };
  L.acc.hat = { id: 'beanie', m: 3, g: 0, c: '#8a1a22', c2: '#efe6cf', p: 0 };
  Kc.saveKeemCustom(L);
  return L;
});
await p.evaluate(async (look) => {
  document.getElementById('title')?.classList.add('hidden');
  const tw = await import('/src/mp/town/town.js');
  await tw.enterTown({ look, solo: true, local: true, room: 'test-cars-123-' + Date.now().toString(36), onExit: () => {} });
}, look);
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
await p.waitForTimeout(500);

async function photo(page, kind, file, { night = false, close = false, wide = false } = {}) {
  const info = await page.evaluate(async ({ kind, night, close, wide }) => {
    const T = window.__mpTown;
    const list = T.cars() || [];
    for (const o of list) { if (o.g) o.g.visible = o.kind === kind; }
    const c = list.find(x => x.kind === kind);
    if (!c) return { ok: false, kinds: list.map(x => x.kind) };
    c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.sync();
    const { setCarNight } = await import('/src/mp/town/cars.js');
    if (night) {
      T.setDay(0.92); setCarNight(1);
      c.engine = true; c.fuel = 40; c.hp = 100; try { c.lights(0.016); } catch (e) {}
    } else {
      T.setDay(0.45); setCarNight(0); c.engine = false;
    }
    T.setPos(-22, 24);
    document.querySelectorAll('.toast, #toast, .tmsg').forEach(e => e.style.display = 'none');
    if (close) {
      window.__atqPhoto = { x: c.x, z: c.z + 0.2, yaw: 1.05, dist: 2.8, fov: 36, y: 1.15, lookY: 1.0 };
    } else if (wide) {
      const fwd = 7.2, side = 4.4;
      const dx = Math.sin(c.ry) * fwd + Math.cos(c.ry) * side;
      const dz = Math.cos(c.ry) * fwd - Math.sin(c.ry) * side;
      window.__atqPhoto = { x: c.x, z: c.z, yaw: Math.atan2(dx, dz), dist: Math.hypot(dx, dz), fov: 40, y: 1.85, lookY: 1.15 };
    } else {
      const fwd = 4.2, side = 2.9;
      const dx = Math.sin(c.ry) * fwd + Math.cos(c.ry) * side;
      const dz = Math.cos(c.ry) * fwd - Math.sin(c.ry) * side;
      window.__atqPhoto = { x: c.x, z: c.z, yaw: Math.atan2(dx, dz), dist: Math.hypot(dx, dz), fov: 38, y: 1.2, lookY: 0.78 };
    }
    const el = document.getElementById('mini');
    const cs = el ? getComputedStyle(el) : null;
    return {
      ok: true, kind: c.kind, L: c.L,
      mini: el ? { w: el.width, h: el.height, cw: el.clientWidth, ch: el.clientHeight, display: cs.display, vis: cs.visibility, op: cs.opacity, hid: el.classList.contains('hidden'), parentHid: !!(el.closest('#hud') && el.closest('#hud').classList.contains('hidden')) } : null,
    };
  }, { kind, night, close, wide });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${file}`, timeout: 120000 });
  console.log('shot', file, JSON.stringify(info));
  return info;
}

const shots = [
  ['sedan', '123-iphone-sedan-day.png', {}],
  ['sedan', '123-iphone-sedan-interior.png', { close: true }],
  ['sedan', '123-iphone-sedan-night.png', { night: true }],
  ['suv', '123-iphone-suv-day.png', {}],
  ['hatchback-sports', '123-iphone-hatch-day.png', {}],
  ['truck', '123-iphone-pickup-day.png', {}],
  ['truck', '123-iphone-pickup-night.png', { night: true }],
  ['boxtruck', '123-iphone-boxtruck-day.png', { wide: true }],
  ['boxtruck', '123-iphone-boxtruck-night.png', { night: true, wide: true }],
  ['semi', '123-iphone-semi-day.png', { wide: true }],
  ['military', '123-iphone-military-day.png', { wide: true }],
  ['police', '123-iphone-police-day.png', {}],
  ['van', '123-iphone-van-day.png', {}],
];
let miniInfo = null;
for (const [k, f, o] of shots) {
  const info = await photo(p, k, f, o);
  if (!miniInfo && info && info.mini) miniInfo = info.mini;
}

// Frame times on Medium, all cars visible, no photo cam
const frames = await p.evaluate(async () => {
  const T = window.__mpTown;
  window.__atqPhoto = null;
  for (const o of T.cars() || []) { if (o.g) o.g.visible = true; o.x = o.spec.x; o.z = o.spec.z; o.ry = o.spec.ry; o.sync && o.sync(); }
  T.setDay(0.45);
  T.setPos(0, 0);
  const samples = [];
  await new Promise(r => {
    let n = 0;
    const tick = () => {
      const ft = (T.frameTimes && T.frameTimes()) || [];
      n++;
      if (n > 90) { samples.push(...ft.slice(-40)); r(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const st = T.stats ? T.stats() : {};
  const sorted = samples.filter(x => x > 0).sort((a, b) => a - b);
  const pct = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
  return { n: sorted.length, p50: pct(.5), p95: pct(.95), calls: st.calls, tris: st.tris, mini: miniOf() };
  function miniOf() {
    const el = document.getElementById('mini');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const g = el.getContext('2d');
    let filled = 0;
    try { const d = g.getImageData(el.width / 2, el.height / 2, 1, 1).data; filled = d[0] + d[1] + d[2] + d[3]; } catch (e) {}
    return { w: el.width, cw: el.clientWidth, display: cs.display, vis: cs.visibility, hid: el.classList.contains('hidden'), hudHid: document.getElementById('hud')?.classList.contains('hidden'), filled, z: cs.zIndex };
  }
});
console.log('FRAMES', JSON.stringify(frames));
writeFileSync(OUT + '/123-frames.json', JSON.stringify({ frames, miniInfo, pageErrs, notfound }, null, 2));
await p.screenshot({ path: `${OUT}/123-iphone-town-overview.png`, timeout: 120000 });
console.log('shot overview');

// Exit town, start Story chapter 1, photo a car
await p.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await p.waitForTimeout(400);
await p.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
await p.waitForTimeout(800);
const storyInfo = await p.evaluate(async () => {
  const g = window.__atq.game;
  g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false;
  const cars = (g.world && g.world.cars) || [];
  const c = cars.find(x => x.kind === 'sedan') || cars[0];
  if (!c) return { ok: false, n: cars.length, kinds: cars.map(x => x.kind) };
  const THREE = await import('three');
  const V = THREE.Vector3;
  const x = c.x, z = c.z, rot = c.rot || 0;
  const fwd = 4.4, side = 3.0;
  const dx = Math.sin(rot) * fwd + Math.cos(rot) * side;
  const dz = Math.cos(rot) * fwd - Math.sin(rot) * side;
  g.cut = { cam: new V(x + dx, 1.35, z + dz), look: new V(x, 0.8, z), snap: true, fov: 40, noFace: true, anim: 'Idle_Loop' };
  if (g.player && g.player.root) g.player.root.visible = false;
  document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
  return { ok: true, kind: c.kind, x, z, n: cars.length };
});
await p.waitForTimeout(500);
await p.screenshot({ path: `${OUT}/123-iphone-story-car.png`, timeout: 120000 });
console.log('shot story', JSON.stringify(storyInfo));

// Survival
const survInfo = await p.evaluate(async () => {
  const g = window.__atq.game;
  const mod = await import('/src/game/story.js');
  await g.start(mod.SURVIVAL_STEP, { overlay: false, survPick: 'keem' });
  g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false;
  const cars = (g.world && g.world.cars) || [];
  const c = cars.find(x => x.kind === 'truck' || x.kind === 'sedan') || cars[0];
  if (!c) return { ok: false, n: cars.length };
  const THREE = await import('three');
  const V = THREE.Vector3;
  const x = c.x, z = c.z, rot = c.rot || 0;
  const fwd = 4.6, side = 3.1;
  const dx = Math.sin(rot) * fwd + Math.cos(rot) * side;
  const dz = Math.cos(rot) * fwd - Math.sin(rot) * side;
  g.cut = { cam: new V(x + dx, 1.4, z + dz), look: new V(x, 0.85, z), snap: true, fov: 40, noFace: true, anim: 'Idle_Loop' };
  if (g.player && g.player.root) g.player.root.visible = false;
  return { ok: true, kind: c.kind, x, z, n: cars.length, surv: !!g.survival };
});
await p.waitForTimeout(700);
await p.screenshot({ path: `${OUT}/123-iphone-survival-car.png`, timeout: 120000 });
console.log('shot survival', JSON.stringify(survInfo));

await p.evaluate(() => { try { window.__atq.game.leave(); } catch (e) {} });
await b.close();

// Pixel 7 a couple of key shots
const b2 = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: chromeArgs });
const ctx2 = await b2.newContext({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx2.addInitScript(INIT);
const p2 = await ctx2.newPage();
await p2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(p2);
await p2.evaluate(async (look) => {
  document.getElementById('title')?.classList.add('hidden');
  const tw = await import('/src/mp/town/town.js');
  await tw.enterTown({ look, solo: true, local: true, room: 'test-cars-123p-' + Date.now().toString(36), onExit: () => {} });
}, look);
await p2.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
await photo(p2, 'sedan', '123-pixel-sedan-day.png', {});
await photo(p2, 'sedan', '123-pixel-sedan-night.png', { night: true });
await photo(p2, 'military', '123-pixel-military-day.png', { wide: true });
await p2.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await b2.close();
console.log('INGAME DONE', 'errs', pageErrs.length, '404s', notfound.length);
