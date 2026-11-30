// Recapture: skip tutorial, hide lobby, close-up cars, visible car-hit, town pause Settings.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await b.newContext({
  viewport: { width: 852, height: 393 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx.addInitScript(() => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual: 'high', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, vibrate: true, showFps: false,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Tester', uid: null, createdAt: at, updatedAt: at }));
});
const p = await ctx.newPage();
const pageErrors = [], notFounds = [];
p.on('pageerror', e => pageErrors.push(String(e.message || e)));
p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) notFounds.push(r.url()); });
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });

for (let i = 0; i < 40; i++) {
  const titled = await p.evaluate(() => {
    const t = document.getElementById('title');
    const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
    if (skip) skip.click();
    const warn = document.getElementById('btnWarn');
    if (warn && !warn.closest('.hidden')) warn.click();
    return !!(t && !t.classList.contains('hidden'));
  }).catch(() => false);
  if (titled) break;
  await p.waitForTimeout(400);
}

await p.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  document.getElementById('online')?.classList.add('hidden');
  const chars = await import('/src/mp/chars.js');
  const tw = await import('/src/mp/town/town.js');
  const look = Object.assign({}, chars.getPlayLook(), { name: 'Tester' });
  await tw.enterTown({ look, solo: true, onExit: () => {} });
});
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length), null, { timeout: 180000 });
await p.waitForTimeout(1500);

await p.evaluate(() => {
  const skip = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Skip');
  if (skip) skip.click();
  document.getElementById('online')?.classList.add('hidden');
  document.getElementById('title')?.classList.add('hidden');
});
await p.waitForTimeout(400);

async function poseAtCar(kind) {
  return p.evaluate((kind) => {
    const T = window.__mpTown;
    const car = (T.cars || []).find(c => c.kind === kind && c.g && c.g.visible !== false) || T.cars[0];
    if (!car) return { ok: false };
    const yaw = (car.ry || 0) + Math.PI * 0.28;
    const dist = 4.2;
    const px = car.x - Math.sin(yaw) * dist;
    const pz = car.z - Math.cos(yaw) * dist;
    T.setPos(px, pz);
    T.setCam(yaw, 0.12, 3.4);
    T.setLook(yaw, 0.08);
    if (T.me) { T.me.x = px; T.me.z = pz; T.me.ry = yaw; }
    return { ok: true, kind: car.kind, x: car.x, z: car.z, px, pz };
  }, kind);
}

for (const kind of ['sedan', 'suv', 'police', 'truck', 'taxi']) {
  const info = await poseAtCar(kind);
  await p.waitForTimeout(900);
  const file = `${OUT}/iphone-car-${kind}.png`;
  await p.screenshot({ path: file, timeout: 120000 });
  console.log('car', kind, info, file);
}

// Visible hard hit: enter a sedan, put a zombie in front, run over, shoot from a side angle
const hitInfo = await p.evaluate(() => {
  const T = window.__mpTown;
  const car = (T.cars || []).find(c => c.kind === 'sedan') || T.cars[0];
  if (!car) return { ok: false, reason: 'no car' };
  const sx = Math.sin(car.ry || 0), cz = Math.cos(car.ry || 0);
  try { if (T.me && T.me.drv && T.exitCar) T.exitCar(); } catch (e) {}
  T.enter(car);
  car.v = 12;
  const zx = car.x + sx * 2.4, zz = car.z + cz * 2.4;
  let z = T.Z && T.Z.spawnAt && T.Z.spawnAt(zx, zz, { chase: false });
  if (z && z.root) z.root.position.set(zx, 0, zz);
  const n = T.Z.runOver(car);
  const H = T.Z.lastHit;
  // side view: stand the follow cam to the side of the impact
  const side = car.ry + Math.PI / 2;
  const px = car.x + Math.sin(side) * 5.5 + sx * 1.2;
  const pz = car.z + Math.cos(side) * 5.5 + cz * 1.2;
  T.setPos(px, pz);
  const look = Math.atan2(car.x - px, car.z - pz);
  T.setCam(look, 0.18, 6.2);
  T.setLook(look, 0.12);
  // stay out of the car so follow cam is the posed one (driving cam overwrites)
  try { if (T.exitCar) T.exitCar(); } catch (e) {}
  car.v = 0;
  return { ok: n > 0, n, hit: H, air: !!(z && z.air), vy: z && z.vy, y: z && z.root && z.root.position.y, kind: car.kind };
});
console.log('hit setup', hitInfo);
await p.waitForTimeout(280);
await p.screenshot({ path: `${OUT}/iphone-car-hit-air.png`, timeout: 120000 });
await p.waitForTimeout(700);
await p.screenshot({ path: `${OUT}/iphone-car-hit-land.png`, timeout: 120000 });

// Town pause with Settings (lobby hidden)
await p.evaluate(() => {
  document.getElementById('online')?.classList.add('hidden');
  document.getElementById('settings')?.classList.add('hidden');
  try { window.__mpTown.openPause(); } catch (e) {}
});
await p.waitForTimeout(400);
await p.screenshot({ path: `${OUT}/iphone-town-pause-settings.png`, timeout: 120000 });
const pauseBtns = await p.evaluate(() => [...document.querySelectorAll('.pausep button')].map(b => b.textContent));
console.log('pause buttons', pauseBtns);

// Open Settings from pause, scroll to show FPS + vibrate
await p.evaluate(() => {
  const b = [...document.querySelectorAll('.pausep button')].find(x => (x.textContent || '') === 'Settings');
  if (b) b.click();
});
await p.waitForTimeout(400);
await p.evaluate(() => {
  const fps = document.getElementById('sFps');
  if (fps) fps.scrollIntoView({ block: 'center' });
});
await p.waitForTimeout(300);
await p.screenshot({ path: `${OUT}/iphone-settings-toggles.png`, timeout: 120000 });

await b.close();
console.log('errors', pageErrors);
console.log('404s', notFounds);
if (pageErrors.length || notFounds.length) process.exit(1);
console.log('OK recapture');
