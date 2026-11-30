import { chromium, devices } from 'playwright';
import { mkdirSync } from 'fs';
const URL = 'http://127.0.0.1:4188/';
const OUT = '/workspace/atq-map71-proof';
mkdirSync(OUT, { recursive: true });
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists','pistol'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24, mags: { pistol: 12 }, ammo: { light: 80 } }));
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
    await page.waitForTimeout(200);
  }
  return false;
}
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });

async function run(page, tag) {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'w126-' + Date.now(), onExit: () => {} });
  });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  // warmup at spawn in FP so the follow/fp rig is live
  await page.evaluate(() => { const T = window.__mpTown; T.setFp(true); T.setPos(-8, 24); T.setLook(0, -0.08); });
  await page.waitForTimeout(600);

  // First shot can miss the camera snap on a fresh enter; take a dummy then the heroes.
  const shots = [
    { name: '_warmup', x: -8, z: 24, yaw: Math.PI, pitch: -0.08 },
    { name: 'ridge', x: 0, z: 220, yaw: Math.PI, pitch: 0.18 },
    { name: 'river', x: 280, z: 48, yaw: Math.PI, pitch: 0.08 },
  ];
  for (const s of shots) {
    const info = await page.evaluate((s) => {
      const T = window.__mpTown;
      T.setFp(true);
      if (T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; }
      T.me.ry = s.yaw;
      T.setPos(s.x, s.z);
      T.setLook(s.yaw, s.pitch);
      if (typeof T.camYaw === 'function') T.camYaw(s.yaw);
      return { me: { x: T.me.x, z: T.me.z } };
    }, s);
    await page.waitForTimeout(700);
    const cam = await page.evaluate(() => {
      const T = window.__mpTown;
      const c = T.getCamera && T.getCamera();
      if (!c || !c.matrixWorld) return null;
      const e = c.matrixWorld.elements;
      return { fwd: { x: +(-e[8]).toFixed(3), y: +(-e[9]).toFixed(3), z: +(-e[10]).toFixed(3) }, pos: { x: +e[12].toFixed(1), y: +e[13].toFixed(2), z: +e[14].toFixed(1) }, fov: c.fov && +c.fov.toFixed(1), far: c.far };
    });
    await page.screenshot({ path: `${OUT}/${tag}-${s.name}.png`, timeout: 120000 });
    console.log(tag, s.name, info.me, cam);
  }
  await page.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
}

const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await run(p, '126-iphone');
await p.close(); await ctx.close();

const ctx2 = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx2.addInitScript(INIT);
const p2 = await ctx2.newPage();
await run(p2, '126-pixel');
await p2.close(); await ctx2.close();
await b.close();
console.log('WILDS RETAKE DONE');
