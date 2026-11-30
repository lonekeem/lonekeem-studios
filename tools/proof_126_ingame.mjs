import { chromium, devices } from 'playwright';
import { mkdirSync } from 'fs';
const URL = 'http://127.0.0.1:4188/';
const OUT = '/workspace/atq-map71-proof';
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

async function storyCockpit(page, tag) {
  await page.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const g = window.__atq.game;
    g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
    document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
    if (!g.truck) g.setTruck(0);
    const T = g.truck;
    T.g.position.set(2, 0, 22); T.head = 0; T.ch = 0; T.g.rotation.y = 0; T.st = 0.5; T.v = 10;
    g.updateTruckCol && g.updateTruckCol();
    g.enterTruck();
    g.cam.fp = true; g.settings.fp = true; g.cam.pitch = 0.12;
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${tag}-story-cockpit.png`, timeout: 120000 });
  console.log(tag, 'story cockpit');
  await page.evaluate(() => { try { window.__atq.game.leave(); } catch (e) {} });
}

async function town(page, tag) {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  const enteredTown = await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'map71-' + Date.now(), onExit: () => {} });
    return { ok: true };
  });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  console.log(tag, 'town entered', enteredTown);

  const hide = () => { document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none'); };

  // Town first-person walk (regression)
  await page.evaluate(() => {
    const T = window.__mpTown;
    T.setFp(true); T.setPos(-8, 24); T.setLook(0, -0.08);
    try { T.equipWeapon && T.equipWeapon('pistol'); } catch (e) {}
    document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${tag}-town-fp-walk.png`, timeout: 120000 });
  console.log(tag, 'town walk');

  // Town sedan cockpit (the v1.9.125 issue)
  const entered = await page.evaluate(() => {
    const T = window.__mpTown;
    const list = T.cars() || [];
    const c = list.find(x => x.id === 'c1') || list.find(x => x.kind === 'sedan') || list[0];
    if (!c) return { ok: false };
    T.setFp(true);
    // place the car on the open street looking down the road
    c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.v = 8; c.steer = 0.35; c.sync && c.sync();
    T.enter(c);
    T.setLook(Math.PI / 2, 0.1);
    return { ok: true, kind: c.kind, id: c.id };
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${tag}-town-cockpit.png`, timeout: 120000 });
  console.log(tag, 'town cockpit', entered);

  // Drive the sedan onto the Cedar River bridge for a cockpit-on-the-bridge shot
  const onBridge = await page.evaluate(() => {
    const T = window.__mpTown;
    const c = (T.me && T.me.drv) || (T.cars() || []).find(x => x.id === 'c1');
    if (!c) return { ok: false };
    if (!T.me.drv) T.enter(c);
    T.setFp(true);
    c.x = 268; c.z = 24; c.ry = Math.PI / 2; c.v = 7; c.steer = 0.2; c.sync && c.sync();
    T.setPos(268, 24); T.setLook(Math.PI / 2, 0.06);
    return { ok: true, kind: c.kind };
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${tag}-bridge-cockpit.png`, timeout: 120000 });
  console.log(tag, 'bridge cockpit', onBridge);

  // Leave the car, then walk the wild landmarks in first person
  await page.evaluate(() => {
    const T = window.__mpTown;
    try {
      const c = T.me && T.me.drv;
      if (c && T.api && T.api.exit) T.api.exit(c);
    } catch (e) {}
    // fallback: drop driver flag and restore cabin if the API is not exposed
    try {
      const c = T.me && T.me.drv;
      if (c) { c.driver = null; c.engine = false; T.me.drv = null; }
    } catch (e) {}
    T.setFp(true);
  });
  const shots = [
    { name: 'bridge', x: 248, z: 24, yaw: Math.PI / 2, pitch: 0.04 },
    { name: 'bridge-on', x: 280, z: 24, yaw: Math.PI / 2, pitch: 0.02 },
    { name: 'ridge', x: 0, z: 220, yaw: 0, pitch: 0.16 },
    { name: 'cabins', x: -268, z: 24, yaw: -0.4, pitch: 0.06 },
    { name: 'southwoods', x: 0, z: -270, yaw: Math.PI, pitch: 0.06 },
  ];
  for (const s of shots) {
    const pos = await page.evaluate((s) => {
      const T = window.__mpTown;
      T.setFp(true);
      if (T.me && T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; }
      T.me.ry = s.yaw;
      if (T.me.av && T.me.av.root) T.me.av.root.rotation.y = s.yaw;
      T.setPos(s.x, s.z);
      T.setLook(s.yaw, s.pitch);
      if (typeof T.camYaw === 'function') T.camYaw(s.yaw);
      document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
      return { x: T.me.x, z: T.me.z, drv: !!(T.me && T.me.drv) };
    }, s);
    await page.waitForTimeout(200);
    const aim = await page.evaluate((s) => {
      const T = window.__mpTown;
      const cam = T.renderer && T.renderer.camera;
      // renderer may not expose camera; fall back to a second setLook
      T.setLook(s.yaw, s.pitch);
      if (typeof T.camYaw === 'function') T.camYaw(s.yaw);
      return { yaw: s.yaw };
    }, s);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${tag}-${s.name}.png`, timeout: 120000 });
    console.log(tag, s.name, pos);
  }

  await page.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
}

const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
p.on('pageerror', e => console.log('PAGEERROR', String(e)));
await storyCockpit(p, '126-iphone');
await town(p, '126-iphone');
await p.close(); await ctx.close();

const ctx2 = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx2.addInitScript(INIT);
const p2 = await ctx2.newPage();
p2.on('pageerror', e => console.log('PAGEERROR', String(e)));
await storyCockpit(p2, '126-pixel');
await town(p2, '126-pixel');
await p2.close(); await ctx2.close();
await b.close();
console.log('PROOF 126 DONE');
