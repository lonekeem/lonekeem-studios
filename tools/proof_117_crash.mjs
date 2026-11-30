// v1.9.117: car-vs-car overlap must not stall the frame loop; zombie hits stay shake-free.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 700) : ''); };

function stats(ms) {
  if (!ms || !ms.length) return { n: 0 };
  const a = ms.slice().sort((x, y) => x - y);
  const at = (p) => a[Math.min(a.length - 1, Math.floor((a.length - 1) * p))];
  return { n: a.length, med: +at(0.5).toFixed(1), p95: +at(0.95).toFixed(1), max: +a[a.length - 1].toFixed(1) };
}

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await b.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx.addInitScript(() => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String((e && e.stack) || e.message || e).slice(0, 400)));
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 50; i++) {
  const titled = await p.evaluate(() => {
    const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
    if (skip) skip.click();
    const warn = document.getElementById('btnWarn');
    if (warn && !warn.closest('.hidden')) warn.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden'));
  }).catch(() => false);
  if (titled) break;
  await p.waitForTimeout(400);
}
await p.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  document.getElementById('online')?.classList.add('hidden');
  const chars = await import('/src/mp/chars.js');
  chars.setActiveId(chars.KEEM_ID);
  const tw = await import('/src/mp/town/town.js');
  const look = chars.getPlayLook(chars.KEEM_ID);
  await tw.enterTown({ look: Object.assign({}, look, { name: 'Keem' }), solo: true, onExit: () => {} });
});
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length >= 2), null, { timeout: 180000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click();
  document.getElementById('online')?.classList.add('hidden');
});

await p.waitForTimeout(2500);
const mark = await p.evaluate(() => (window.__mpTown.frameTimes() || []).length);
await p.waitForTimeout(3000);
const base = stats(await p.evaluate((n) => (window.__mpTown.frameTimes() || []).slice(n), mark));
ok('baseline town frames collected', base.n >= 3, base);

const setup = await p.evaluate(() => {
  const T = window.__mpTown;
  const suv = (T.cars || []).find(c => c.kind === 'suv') || T.cars[1];
  const other = (T.cars || []).find(c => c !== suv && (c.kind === 'sedan' || c.kind === 'taxi')) || (T.cars || []).find(c => c !== suv);
  if (!suv || !other) return { ok: false };
  try { if (T.me && T.me.drv && T.exitCar) T.exitCar(); } catch (e) {}
  suv.x = 8; suv.z = 8; suv.ry = 0; suv.v = 0; suv.fuel = Math.max(suv.fuel, 20); suv.hp = 100; suv.engine = true; suv.sync();
  other.x = 8; other.z = 13.2; other.ry = 0; other.v = 0; other.sync();
  T.enter(suv);
  T.setCam(0, 0.18, 8); T.setLook(0, 0.1);
  return { ok: true, suv: suv.kind, other: other.kind, crash0: T.getCrashN() };
});
ok('set up SUV vs parked car', !!(setup && setup.ok), setup);

const midMark = await p.evaluate(() => (window.__mpTown.frameTimes() || []).length);
await p.evaluate(() => { window.__mpTown.setDrive({ gas: 1, brake: 0 }); const c = window.__mpTown.me && window.__mpTown.me.drv; if (c) c.v = 12; });
await p.waitForTimeout(4000);
await p.evaluate(() => window.__mpTown.setDrive({ gas: 0, brake: 1 }));
await p.waitForTimeout(200);
const after = await p.evaluate((n) => {
  const T = window.__mpTown;
  const c = T.me && T.me.drv;
  const cars = T.cars || [];
  const a = cars.find(x => x.driver === 'me') || cars[0];
  const b = cars.find(x => x !== a);
  let minD = 99;
  if (a && b) {
    for (const [ax, az] of a.circles()) for (const [bx, bz] of b.circles()) minD = Math.min(minD, Math.hypot(ax - bx, az - bz));
  }
  const toast = (document.getElementById('toast') || {}).textContent || '';
  return {
    crashN: T.getCrashN(),
    shake: T.getShake ? T.getShake() : -1,
    times: (T.frameTimes() || []).slice(n),
    minD: +minD.toFixed(2),
    rad: a && a.rad, toast,
    overlapping: minD < ((a && a.rad) + (b && b.rad) - 0.05),
  };
}, midMark);
await p.screenshot({ path: `${OUT}/117-car-vs-car.png`, timeout: 120000 }).catch(() => {});
const dur = stats(after.times);
ok('car-vs-car crash fires at most twice (debounced)', after.crashN <= 2 && after.crashN >= 1, { crashN: after.crashN, toast: after.toast, dur });
ok('overlap hold does not stall frames vs baseline', dur.n >= 5 && dur.p95 < Math.max(250, base.p95 * 3) && dur.max < Math.max(500, base.max * 4), { base, dur });
ok('cars are not left deeply clipped', after.minD >= (after.rad || 0.95) * 1.5, after);
ok('no camera shake on car crash', after.shake === 0, after);
ok('car-vs-car 0 page errors', errs.length === 0, errs);

// zombie hit + short hold
const zhit = await p.evaluate(() => {
  const T = window.__mpTown;
  const car = (T.me && T.me.drv) || (T.cars || []).find(c => c.kind === 'suv') || T.cars[0];
  try { if (!(T.me && T.me.drv)) T.enter(car); } catch (e) {}
  const c0 = car.circles()[0];
  const z = T.Z.spawnAt(c0[0], c0[1], { chase: false, home: true });
  if (z && z.root) z.root.position.set(c0[0], 0, c0[1]);
  car.v = 12;
  const n = T.Z.runOver(car);
  car.v = 0;
  return { ok: n > 0, n, hit: T.Z.lastHit, air: !!(z && z.air), vy: z && z.vy, shake: T.getShake() };
});
const zMark = await p.evaluate(() => (window.__mpTown.frameTimes() || []).length);
await p.waitForTimeout(2000);
const zdur = stats(await p.evaluate((n) => (window.__mpTown.frameTimes() || []).slice(n), zMark));
await p.screenshot({ path: `${OUT}/117-car-vs-zombie.png`, timeout: 120000 }).catch(() => {});
ok('car-vs-zombie still knocks', !!(zhit && zhit.ok && zhit.hit), zhit);
ok('car-vs-zombie no shake', zhit && zhit.shake === 0, zhit);
ok('after zombie hit frames stay normal', zdur.n >= 3 && zdur.p95 < Math.max(250, base.p95 * 3), { base, zdur });
ok('zombie path 0 page errors', errs.length === 0, errs);

await b.close();
console.log('==== CRASH PROOF', fails.length, 'fails ====');
if (fails.length) { console.log(fails.map(f => f.n).join('\n')); process.exit(1); }
