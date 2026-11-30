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
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists','pistol','rifle','shotgun','smg','bat'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24, mags: { pistol: 12, rifle: 30, shotgun: 6, smg: 25 }, ammo: { light: 80, rifle: 80, shell: 24 } }));
};
async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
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
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });

function diag() {
  const T = window.__mpTown;
  const cam = T.getCamera && T.getCamera();
  const c = T.me && T.me.drv;
  const mw = (o) => {
    if (!o) return null;
    o.updateWorldMatrix(true, false);
    const e = o.matrixWorld.elements;
    return { x: +e[12].toFixed(3), y: +e[13].toFixed(3), z: +e[14].toFixed(3) };
  };
  const dir = (() => {
    if (!cam) return null;
    cam.updateWorldMatrix(true, false);
    const e = cam.matrixWorld.elements;
    return { x: +(-e[8]).toFixed(3), y: +(-e[9]).toFixed(3), z: +(-e[10]).toFixed(3) };
  })();
  const ck = c && c.g && c.g.getObjectByName('cockpit');
  return {
    kind: c && c.kind, id: c && c.id, fp: T.getFp && T.getFp(),
    car: c && { x: +c.x.toFixed(2), z: +c.z.toFixed(2), ry: +c.ry.toFixed(3), v: +c.v.toFixed(2) },
    eye: mw(ck && ck.userData && ck.userData.eye),
    cam: cam && { x: +cam.position.x.toFixed(3), y: +cam.position.y.toFixed(3), z: +cam.position.z.toFixed(3), fov: cam.fov, near: cam.near },
    dir,
    wheel: mw(ck && ck.getObjectByName('steerWheel')),
  };
}

async function storyCockpit(page, tag) {
  await page.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => {
    const g = window.__atq.game;
    g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
    document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
    if (!g.truck) g.setTruck(0);
    const T = g.truck;
    T.g.position.set(2, 0, 22); T.head = 0; T.ch = 0; T.g.rotation.y = 0; T.st = 0.4; T.v = 10;
    g.updateTruckCol && g.updateTruckCol();
    g.enterTruck();
    g.cam.fp = true; g.settings.fp = true; g.cam.pitch = 0;
    return { kind: (T.g.userData && T.g.userData.kind) || 'truck' };
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${tag}-story-cockpit.png`, timeout: 120000 });
  console.log(tag, 'story cockpit', info);
  await page.evaluate(() => { try { window.__atq.game.leave(); } catch (e) {} });
}

async function townCockpits(page, tag) {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'c127-' + Date.now(), onExit: () => {} });
  });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });

  // warmup so the first car shot is not stuck at spawn
  await page.evaluate(() => {
    const T = window.__mpTown;
    if (window.__atqPhoto && window.__atqPhoto.dist != null) window.__atqPhoto = { FILTERS: window.__atqPhoto.FILTERS, bake: window.__atqPhoto.bake };
    T.setFp(true); T.setPos(-8, 24); T.setLook(Math.PI / 2, 0);
  });
  await page.waitForTimeout(500);

  const shots = [
    { name: 'sedan', id: 'c1', kind: 'sedan' },
    { name: 'pickup', id: 'c20', kind: 'truck' },
    { name: 'truck', id: 'c29', kind: 'boxtruck' },
  ];
  for (const s of shots) {
    const entered = await page.evaluate((s) => {
      const T = window.__mpTown;
      if (T.me && T.me.drv) {
        try { T.exitCar && T.exitCar(true); } catch (e) {}
        if (T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; }
      }
      const list = T.cars() || [];
      const c = list.find(x => x.id === s.id) || list.find(x => x.kind === s.kind);
      if (!c) return { ok: false, have: list.map(x => x.id + ':' + x.kind) };
      T.setFp(true);
      // Keep other cars off this street so we are not sitting inside a pile of bodies
      for (const o of list) {
        if (o === c) continue;
        o.driver = null; o.engine = false;
        o.x = (o.spec && o.spec.x) || 0; o.z = (o.spec && o.spec.z) || 200;
        o.ry = (o.spec && o.spec.ry) || 0; o.v = 0;
        o.sync && o.sync();
      }
      c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.v = 0; c.steer = 0.32; c.fuel = Math.max(c.fuel, 30); c.engine = true; c.stalled = false;
      c.sync && c.sync();
      T.enter(c);
      // level look; driving camera uses me.ry, not camYaw
      T.setLook(c.ry, 0);
      document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
      return { ok: true, kind: c.kind, id: c.id };
    }, s);
    await page.waitForTimeout(400);
    await page.evaluate((s) => {
      const T = window.__mpTown;
      const c = T.me && T.me.drv;
      if (!c) return;
      c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.v = 0; c.steer = 0.32;
      c.sync && c.sync();
      T.setFp(true); T.setLook(c.ry, 0);
    }, s);
    await page.waitForFunction(() => {
      const T = window.__mpTown;
      const c = T.me && T.me.drv;
      const cam = T.getCamera && T.getCamera();
      const ck = c && c.g && c.g.getObjectByName('cockpit');
      return !!(c && T.getFp && T.getFp() && ck && ck.visible && cam && cam.fov > 60 && cam.near < 0.1);
    }, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    const d = await page.evaluate(diag);
    await page.screenshot({ path: `${OUT}/${tag}-${s.name}-cockpit.png`, timeout: 120000 });
    console.log(tag, s.name, entered, JSON.stringify(d));
  }

  await page.evaluate(() => {
    const T = window.__mpTown;
    try { T.exitCar && T.exitCar(true); } catch (e) {}
    if (T.me && T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; }
  });
}

const jobs = [
  { tag: '127-iphone', d: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' }, viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { tag: '127-pixel', d: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' }, viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];
for (const j of jobs) {
  const ctx = await b.newContext({ ...j.d, viewport: j.viewport, deviceScaleFactor: j.deviceScaleFactor, isMobile: j.isMobile, hasTouch: j.hasTouch });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  try {
    await storyCockpit(page, j.tag);
    await townCockpits(page, j.tag);
  } catch (e) {
    console.error(j.tag, 'FAIL', e);
    try { await page.screenshot({ path: `${OUT}/${j.tag}-FAIL.png`, timeout: 30000 }); } catch (e2) {}
  }
  await ctx.close();
}
await b.close();
console.log('done');
