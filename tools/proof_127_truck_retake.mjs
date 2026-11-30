import { chromium, devices } from 'playwright';
import { mkdirSync } from 'fs';
const URL = 'http://127.0.0.1:4188/';
const OUT = '/workspace/atq-127-proof';
mkdirSync(OUT, { recursive: true });
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists','pistol'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24, mags: { pistol: 12 }, ammo: { light: 80 } }));
};
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
const ctx = await b.newContext({ ...devices['iPhone 14'], defaultBrowserType: 'chromium', viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 40; i++) {
  const ok = await page.evaluate(() => {
    document.getElementById('gateSkip')?.click();
    const warn = document.getElementById('btnWarn');
    if (warn && !warn.closest('.hidden')) warn.click();
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
  }).catch(() => false);
  if (ok) break;
  await page.waitForTimeout(250);
}
await page.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
  const tw = await import('/src/mp/town/town.js');
  await tw.enterTown({ look: L, solo: true, local: true, room: 'c127t-' + Date.now(), onExit: () => {} });
});
await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
// warmup on the sedan first so the boxtruck shot isn't the first enter
await page.evaluate(() => {
  const T = window.__mpTown;
  const list = T.cars() || [];
  const sedan = list.find(x => x.kind === 'sedan');
  T.setFp(true);
  if (sedan) { sedan.x = -8; sedan.z = 24; sedan.ry = Math.PI / 2; sedan.sync(); T.enter(sedan); T.setLook(sedan.ry, 0); }
});
await page.waitForTimeout(800);
await page.evaluate(() => {
  const T = window.__mpTown;
  if (T.me && T.me.drv) { try { T.exitCar && T.exitCar(true); } catch (e) {} if (T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; } }
  const list = T.cars() || [];
  const c = list.find(x => x.id === 'c29') || list.find(x => x.kind === 'boxtruck');
  for (const o of list) {
    if (o === c) continue;
    o.driver = null; o.engine = false;
    o.x = (o.spec && o.spec.x) || 0; o.z = (o.spec && o.spec.z) || 200;
    o.ry = (o.spec && o.spec.ry) || 0; o.v = 0; o.sync && o.sync();
  }
  T.setFp(true);
  c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.v = 0; c.steer = 0.32; c.fuel = Math.max(c.fuel, 30); c.engine = true;
  c.sync(); T.enter(c); T.setLook(c.ry, 0);
  document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
});
await page.waitForFunction(() => {
  const T = window.__mpTown;
  const c = T.me && T.me.drv;
  const cam = T.getCamera && T.getCamera();
  const ck = c && c.g && c.g.getObjectByName('cockpit');
  return !!(c && T.getFp && T.getFp() && ck && ck.visible && cam && cam.fov > 60 && cam.near < 0.1);
}, null, { timeout: 15000 });
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/127-iphone-truck-cockpit.png`, timeout: 120000 });
const d = await page.evaluate(() => {
  const T = window.__mpTown; const c = T.me.drv; const cam = T.getCamera();
  const ck = c.g.getObjectByName('cockpit');
  return { kind: c.kind, fov: cam.fov, near: cam.near, y: cam.position.y, hasCk: !!(ck && ck.visible) };
});
console.log('retake', d);
await b.close();
