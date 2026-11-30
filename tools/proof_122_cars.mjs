import { chromium, devices } from 'playwright';
import fs from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4184/';
const OUT = '/workspace/atq-car-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (name, pass, extra) => { if (!pass) fails.push(name); console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : ''); };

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
    const ready = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ready) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function enterTown(page, look) {
  await page.evaluate(async (look) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look, solo: true, local: true, room: 'test-cars-122-' + Date.now().toString(36), onExit: () => {} });
  }, look);
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(600);
}

async function shotCar(page, kind, file, { night = false, close = false } = {}) {
  const found = await page.evaluate(async ({ kind, night, close }) => {
    const T = window.__mpTown;
    const list = (T.cars && T.cars()) || [];
    const c = list.find(x => x.kind === kind) || list[0];
    if (!c) return null;
    c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.sync && c.sync();
    if (night) {
      T.setDay(0.92);
      try { const { setCarNight } = await import('/src/mp/town/cars.js'); setCarNight(1); } catch (e) {}
      for (const car of list) { car.engine = true; car.hp = 100; try { car.lights(0.016); } catch (e) {} }
    } else {
      T.setDay(0.45);
      try { const { setCarNight } = await import('/src/mp/town/cars.js'); setCarNight(0); } catch (e) {}
      for (const car of list) { car.engine = false; try { car.lights(0.016); } catch (e) {} }
    }
    const fwd = close ? 0.4 : 4.0, side = close ? 2.4 : 2.8;
    const dx = Math.sin(c.ry) * fwd + Math.cos(c.ry) * side;
    const dz = Math.cos(c.ry) * fwd - Math.sin(c.ry) * side;
    const yaw = Math.atan2(dx, dz);
    T.setPos(c.x - dx * 2.2, c.z - dz * 2.2);
    T.scene.traverse(o => { if (o.isSprite) o.visible = false; });
    document.querySelectorAll('.toast, #toast, .tmsg').forEach(e => e.style.display = 'none');
    window.__atqPhoto = { x: c.x, z: c.z, yaw, dist: Math.hypot(dx, dz), fov: close ? 36 : 40, y: close ? 1.2 : 1.15, lookY: close ? 1.05 : 0.72 };
    return { kind: c.kind, x: c.x, z: c.z, L: c.L, proc: !!(c.m && c.m.userData && c.m.userData.proc) };
  }, { kind, night, close });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/${file}`, timeout: 120000 });
  return found;
}

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });

// ---- iPhone landscape ----
const iphone = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await iphone.addInitScript(INIT);
const p = await iphone.newPage();
const errs = [], notFounds = [];
p.on('pageerror', e => errs.push(String(e.message || e)));
p.on('response', r => { if (r.status() === 404 && /\/src\/|\/tex\/|\/models\//.test(r.url())) notFounds.push(r.url()); });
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
await enterTown(p, look);

const inventory = await p.evaluate(() => {
  const list = (window.__mpTown.cars && window.__mpTown.cars()) || [];
  return list.map(c => c.kind);
});
const kinds = [...new Set(inventory)];
ok('procedural cars spawned', kinds.includes('sedan') && kinds.includes('boxtruck') && kinds.includes('semi') && kinds.includes('military'), kinds);

const dayShots = [
  ['sedan', '122-iphone-sedan-day.png'],
  ['suv', '122-iphone-suv-day.png'],
  ['hatchback-sports', '122-iphone-hatch-day.png'],
  ['truck', '122-iphone-pickup-day.png'],
  ['boxtruck', '122-iphone-boxtruck-day.png'],
  ['semi', '122-iphone-semi-day.png'],
  ['military', '122-iphone-military-day.png'],
  ['police', '122-iphone-police-day.png'],
  ['van', '122-iphone-van-day.png'],
];
for (const [k, f] of dayShots) {
  const r = await shotCar(p, k, f, { night: false });
  ok(`day shot ${k}`, !!(r && r.proc && r.kind === k), r);
}

const win = await shotCar(p, 'sedan', '122-iphone-sedan-interior.png', { night: false, close: true });
ok('interior close-up framed', !!(win && win.proc), win);

const night = await shotCar(p, 'sedan', '122-iphone-sedan-night.png', { night: true });
ok('night sedan', !!(night && night.proc), night);
await shotCar(p, 'truck', '122-iphone-pickup-night.png', { night: true });
await shotCar(p, 'boxtruck', '122-iphone-boxtruck-night.png', { night: true });

// Name tag lift: photograph the local player (beanie) close up
await p.evaluate(() => {
  const T = window.__mpTown;
  T.setDay(0.45);
  T.setPos(-6, 21.5);
  T.me.ry = Math.PI / 2;
  if (T.me.av && T.me.av.root) T.me.av.root.rotation.y = Math.PI / 2;
  window.__atqPhoto = { x: T.me.x, z: T.me.z, yaw: Math.PI / 2, dist: 1.45, fov: 32, y: 1.55, lookY: 1.4 };
});
await p.waitForTimeout(400);
await p.screenshot({ path: `${OUT}/122-iphone-nametag-hat.png`, timeout: 120000 });
const tagY = await p.evaluate(() => {
  const T = window.__mpTown;
  const av = T.me.av;
  return { tagY: av && av._tagY, y: T.me.y };
});
ok('name tag height cached above 1.7', !!(tagY && tagY.tagY >= 1.7), tagY);

// Frame times on Medium, ~4s
await p.evaluate(() => {
  const T = window.__mpTown;
  T.setDay(0.45);
  T.setPos(-6, 21.5);
  window.__atqPhoto = null;
  T.FT && (T.FT.samples = []);
});
await p.waitForTimeout(4500);
const ft = await p.evaluate(() => {
  const s = (window.__mpTown.frameTimes && window.__mpTown.frameTimes()) || [];
  const a = s.filter(x => x > 0 && x < 200).sort((x, y) => x - y);
  const pct = p => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;
  return { n: a.length, p50: +pct(.5).toFixed(1), p95: +pct(.95).toFixed(1), calls: window.__mpTown.stats && window.__mpTown.stats().calls, tris: window.__mpTown.stats && window.__mpTown.stats().tris };
});
ok('Medium frame p50 under 33ms', ft.p50 > 0 && ft.p50 < 33, ft);
console.log('FRAME', JSON.stringify(ft));

ok('0 page errors so far', errs.length === 0, errs.slice(0, 5));
ok('0 src 404s', notFounds.length === 0, notFounds.slice(0, 5));

await p.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await iphone.close();

// ---- Pixel 7 a couple of types ----
const pixel = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent });
await pixel.addInitScript(INIT);
const pp = await pixel.newPage();
await pp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(pp);
await enterTown(pp, look);
await shotCar(pp, 'suv-luxury', '122-pixel-luxury-day.png', { night: false });
await shotCar(pp, 'military', '122-pixel-military-day.png', { night: false });
await shotCar(pp, 'sedan', '122-pixel-sedan-night.png', { night: true });
await pp.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await pixel.close();

await b.close();
console.log(fails.length ? 'RESULT FAIL ' + fails.join(' | ') : 'RESULT PASS');
process.exit(fails.length ? 1 : 0);
