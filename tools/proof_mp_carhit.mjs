// MP car-vs-zombie hits: story-like boom ragdoll + audible thud/crunch.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4430/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-mpcarhit-proof';
mkdirSync(OUT, { recursive: true });

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', voices: false, music: 0, sfxVol: 1, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists', 'pistol'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};

async function dismiss(page) {
  for (let i = 0; i < 50; i++) {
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
    await page.waitForTimeout(200);
  }
  return false;
}

async function enterTown(page, room) {
  await page.evaluate(async (room) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    const look = { v: 1, name: 'Driver', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c', c2: '#3d2a1a', hl: .2 }, worn: { top: { id: 'tee', c: '#ecebe6', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };
    await tw.enterTown({ look, solo: false, local: true, room, onExit: () => {} });
  }, room);
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.Z), null, { timeout: 180000 });
  await page.waitForTimeout(800);
}

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const label = process.env.ATQ_VIEW || 'iphone';
const views = {
  iphone: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  wide: { viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
const ctx = await b.newContext(views[label] || views.iphone);
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(page);
const room = 'test-carhit-' + Date.now().toString(36);
await enterTown(page, room);

const setup = await page.evaluate(() => {
  const T = window.__mpTown;
  window.__MP_DTCAP = .15;
  window.__atqAudLog = [];
  try { T.aud && T.aud.resumeAll && T.aud.resumeAll(); } catch (e) {}
  try {
    const a = T.aud;
    if (a && a.play && !a._logWrapped) {
      const orig = a.play.bind(a);
      a.play = function (n, o) { try { window.__atqAudLog.push({ t: performance.now(), n, vol: o && o.vol }); } catch (e) {} return orig(n, o); };
      a._logWrapped = 1;
    }
  } catch (e) {}
  // Clear roamers so the shot is readable, then plant a line of zeds on the road ahead of c1.
  try { T.Z.killNear(0, 0, 800, 9999); } catch (e) {}
  const c = T.cars().find(k => k.id === 'c1') || T.cars()[0];
  c.x = -12; c.z = 26.1; c.ry = Math.PI / 2; c.fuel = 55; c.hp = 100; c.v = 0; c.sync && c.sync();
  T.setPos(-12, 26.1);
  const zs = [];
  for (const x of [0, 3.5, 7]) {
    const q = T.Z.spawnAt(x, 26.1, { force: true, chase: false });
    if (q) { q.st = 'idle'; q.speed = 0; q.node = -1; zs.push({ sid: q.sid, x, z: 26.1 }); }
  }
  window.__hitZs = (T.Z.zombies || []).filter(z => zs.some(s => s.sid === z.sid));
  T.enter(c);
  T.setDrive({ gas: 1, brake: 0, l: 0, r: 0 });
  T.setDriveFp(false);
  return { car: c.id, planted: zs.length, auth: !!(T.Z && T.Z.authority) };
});
console.log('setup', JSON.stringify(setup));

let hit = null;
for (let i = 0; i < 50; i++) {
  await page.waitForTimeout(200);
  hit = await page.evaluate(() => {
    const T = window.__mpTown;
    const c = T.me.drv || (T.cars() || [])[0];
    const zs = window.__hitZs || [];
    const dead = zs.filter(z => z && z.dead).length;
    const air = zs.filter(z => z && z.air).length;
    const log = (window.__atqAudLog || []).filter(e => /car_hit|carHit|plank|zed_thud|flesh|thud|splat|car_glass/.test(String(e.n)));
    return {
      x: c && +c.x.toFixed(2), v: c && +((c.v) || 0).toFixed(2),
      dead, air, planted: zs.length,
      aud: log.slice(-8), audN: log.length,
      carHit: (window.__atqAudLog || []).filter(e => e.n === 'carHit' || /^car_hit_/.test(String(e.n))),
    };
  });
  if (hit.dead >= 1 && (hit.audN > 0 || hit.carHit.length)) break;
}
console.log('hit', JSON.stringify(hit));

const shot = `${OUT}/carhit-${label}.png`;
await page.screenshot({ path: shot });
writeFileSync(`${OUT}/carhit-${label}.json`, JSON.stringify({ setup, hit }, null, 2));
const ok = !!(hit && hit.dead >= 1 && (hit.audN > 0 || (hit.carHit && hit.carHit.length)));
console.log(ok ? 'PASS' : 'FAIL', 'shot', shot);
await b.close();
process.exit(ok ? 0 : 1);
