import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';
const URL = 'http://127.0.0.1:4420/';
const OUT = '/workspace/atq-142-proof';
mkdirSync(OUT, { recursive: true });
const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
};
function hideShell(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo');
  });
}
async function boot(page) {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) break; await page.waitForTimeout(200);
  }
  const info = await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'd142-' + Date.now(), onExit: () => {} });
    const T = window.__mpTown;
    return { ver: window.ATQ_VER, bounds: T && T.W && T.W.bounds, hasSetDriveFp: typeof T.setDriveFp === 'function' };
  });
  await hideShell(page);
  return info;
}
async function putOnRoad(page, cockpit) {
  return page.evaluate((cockpit) => {
    const T = window.__mpTown;
    T.setFp(false);
    const x = 480, z = 80, yaw = 0;
    let c = T.cars().find(k => k.id === 'r3b') || T.cars().find(k => (k.kind || '') === 'sedan') || T.cars()[0];
    if (T.me.drv && T.me.drv !== c) try { T.exitCar(); } catch (e) {}
    c.x = x; c.z = z; c.ry = yaw; c.engine = true; c.fuel = Math.max(c.fuel, 0.6); c.sync();
    if (T.W && T.W.streamWilds) T.W.streamWilds(x, z, 360);
    T.setPos(x, z);
    T.me.ry = yaw;
    T.setLook(yaw, 0.06);
    T.camYaw(yaw);
    try { if (T.me.drv !== c) T.enter(c); } catch (e) {}
    if (T.setDriveFp) T.setDriveFp(!!cockpit);
    T.setDrive({ gas: 1, brake: 0, l: 0, r: 0 });
    return { id: c.id, kind: c.kind, driveFp: T.getDriveFp && T.getDriveFp(), x: c.x, z: c.z };
  }, cockpit);
}
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=ServiceWorker'],
});
const views = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent, qual: 'high' },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, qual: 'high' },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, qual: 'high' },
];
const report = {};
for (const v of views) {
  const ctx = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.isMobile, hasTouch: v.hasTouch, userAgent: v.userAgent || devices['Pixel 7'].userAgent, serviceWorkers: 'block' });
  await ctx.addInitScript(INIT, v.qual);
  const page = await ctx.newPage();
  const errs = [], nf = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  page.on('response', r => { if (r.status() === 404) nf.push(r.url()); });
  const bootInfo = await boot(page);
  console.log('enter', v.tag, bootInfo);
  const rows = {};
  for (const [name, cockpit] of [['drive-chase', false], ['drive-cockpit', true]]) {
    const placed = await putOnRoad(page, cockpit);
    await page.waitForTimeout(3400);
    await hideShell(page);
    await page.evaluate(() => { const T = window.__mpTown; try { T.renderer.render(T.scene, T.getCamera()); } catch (e) {} });
    await page.waitForTimeout(80);
    const snap = await page.evaluate(() => {
      const T = window.__mpTown;
      const c = T.getCamera(); const e = c.matrixWorld.elements;
      const mem = T.memSnap ? T.memSnap() : null;
      return {
        ver: window.ATQ_VER, driveFp: T.getDriveFp && T.getDriveFp(), drv: !!(T.me && T.me.drv),
        me: { x: +T.me.x.toFixed(1), y: +(T.me.y || 0).toFixed(2), z: +T.me.z.toFixed(1) },
        cam: { x: +e[12].toFixed(1), y: +e[13].toFixed(2), z: +e[14].toFixed(1), fov: c.fov },
        mem, qual: ((window.__atq && window.__atq.qualityOf && window.__atq.qualityOf()) || {}).name,
      };
    });
    await page.screenshot({ path: `${OUT}/${v.tag}-${name}.png`, timeout: 120000 });
    rows[name] = { placed, snap };
    console.log(v.tag, name, JSON.stringify(snap));
  }
  report[v.tag] = { boot: bootInfo, rows, errs, nf };
  try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
  await page.close(); await ctx.close();
}
writeFileSync(`${OUT}/shots.json`, JSON.stringify(report, null, 2));
await b.close();
console.log('DRIVE PROOFS DONE', Object.keys(report).map(k => k + ' e=' + report[k].errs.length + ' 404=' + report[k].nf.length).join(' | '));
