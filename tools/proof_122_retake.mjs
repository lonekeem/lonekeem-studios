import { chromium, devices } from 'playwright';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4184/';
const OUT = '/workspace/atq-car-proof';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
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
async function enter(page, look) {
  await page.evaluate(async (look) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look, solo: true, local: true, room: 'test-cars-122r-' + Date.now().toString(36), onExit: () => {} });
  }, look);
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(400);
}
async function photo(page, kind, file, { night = false, close = false } = {}) {
  await page.evaluate(async ({ kind, night, close }) => {
    const T = window.__mpTown;
    const list = T.cars() || [];
    for (const o of list) { if (o.g) o.g.visible = o.kind === kind; }
    const c = list.find(x => x.kind === kind);
    if (!c) return;
    c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.sync();
    if (night) {
      T.setDay(0.92);
      const { setCarNight } = await import('/src/mp/town/cars.js');
      setCarNight(1);
      c.engine = true; c.hp = 100; try { c.lights(0.016); } catch (e) {}
    } else {
      T.setDay(0.45);
      const { setCarNight } = await import('/src/mp/town/cars.js');
      setCarNight(0);
      c.engine = false;
    }
    T.setPos(-20, 24);
    T.scene.traverse(o => { if (o.isSprite) o.visible = false; });
    document.querySelectorAll('.toast, #toast, .tmsg').forEach(e => e.style.display = 'none');
    if (close) {
      window.__atqPhoto = { x: c.x, z: c.z + 0.15, yaw: 0, dist: 2.6, fov: 34, y: 1.22, lookY: 1.05 };
    } else {
      const fwd = 4.2, side = 2.9;
      const dx = Math.sin(c.ry) * fwd + Math.cos(c.ry) * side;
      const dz = Math.cos(c.ry) * fwd - Math.sin(c.ry) * side;
      window.__atqPhoto = { x: c.x, z: c.z, yaw: Math.atan2(dx, dz), dist: Math.hypot(dx, dz), fov: 38, y: 1.2, lookY: 0.78 };
    }
  }, { kind, night, close });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${file}`, timeout: 120000 });
  console.log('shot', file);
}
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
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
await enter(p, look);
for (const [k, f, o] of [
  ['sedan', '122-iphone-sedan-day.png', {}],
  ['sedan', '122-iphone-sedan-interior.png', { close: true }],
  ['sedan', '122-iphone-sedan-night.png', { night: true }],
  ['suv', '122-iphone-suv-day.png', {}],
  ['hatchback-sports', '122-iphone-hatch-day.png', {}],
  ['truck', '122-iphone-pickup-day.png', {}],
  ['truck', '122-iphone-pickup-night.png', { night: true }],
  ['boxtruck', '122-iphone-boxtruck-day.png', {}],
  ['semi', '122-iphone-semi-day.png', {}],
  ['military', '122-iphone-military-day.png', {}],
  ['police', '122-iphone-police-day.png', {}],
  ['van', '122-iphone-van-day.png', {}],
]) await photo(p, k, f, o);

// nametag, no toasts, sprites on
await p.evaluate(() => {
  const T = window.__mpTown;
  for (const o of T.cars() || []) { if (o.g) o.g.visible = true; o.x = o.spec.x; o.z = o.spec.z; o.ry = o.spec.ry; o.sync && o.sync(); }
  T.setDay(0.45);
  T.setPos(-6, 21.5);
  T.me.ry = Math.PI / 2;
  if (T.me.av && T.me.av.root) T.me.av.root.rotation.y = Math.PI / 2;
  T.scene.traverse(o => { if (o.isSprite) o.visible = true; });
  document.querySelectorAll('.toast, #toast, .tmsg').forEach(e => e.style.display = 'none');
  window.__atqPhoto = { x: T.me.x, z: T.me.z, yaw: Math.PI / 2, dist: 1.7, fov: 32, y: 1.5, lookY: 1.35 };
});
await p.waitForTimeout(400);
await p.screenshot({ path: `${OUT}/122-iphone-nametag-hat.png`, timeout: 120000 });
console.log('shot nametag');
await p.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await ctx.close();

const px = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent });
await px.addInitScript(INIT);
const pp = await px.newPage();
await pp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(pp);
await enter(pp, look);
await photo(pp, 'suv-luxury', '122-pixel-luxury-day.png', {});
await photo(pp, 'military', '122-pixel-military-day.png', {});
await photo(pp, 'sedan', '122-pixel-sedan-night.png', { night: true });
await pp.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await b.close();
console.log('RETAKE DONE');
