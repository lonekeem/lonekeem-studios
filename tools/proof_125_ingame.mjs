import { chromium, devices } from 'playwright';
import { mkdirSync } from 'fs';
const URL = 'http://127.0.0.1:4187/';
const OUT = '/workspace/atq-fp-proof';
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

async function storyAndTown(page, tag) {
  // Story walking + weapons + cockpit
  await page.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => {
    const g = window.__atq.game;
    g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
    document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
    g.player.root.position.set(2, 0, 18);
    g.cam.fp = true; g.settings.fp = true;
    if (!g.save.owned.includes('pistol')) g.save.owned.push('pistol');
    g.equip('pistol', true);
    return { ok: true, fp: g.cam.fp, cur: g.save.cur, hasTruck: !!g.truck };
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${tag}-story-fp-pistol.png`, timeout: 120000 });
  console.log('story pistol', info);

  for (const id of ['rifle', 'shotgun', 'fists']) {
    await page.evaluate((id) => {
      const g = window.__atq.game;
      g.cut = null; g.paused = false; g.cam.fp = true;
      if (id !== 'fists' && !g.save.owned.includes(id)) g.save.owned.push(id);
      g.equip(id, true);
    }, id);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${tag}-story-fp-${id}.png`, timeout: 120000 });
    console.log('story', id);
  }

  const drive = await page.evaluate(() => {
    const g = window.__atq.game;
    g.cut = null; g.paused = false;
    if (!g.truck) g.setTruck(0);
    g.enterTruck();
    g.cam.fp = true; g.settings.fp = true;
    g.truck.st = 0.45; g.truck.v = 8;
    return { driving: !!(g.truck && g.truck.driving), kind: g.truck.g.userData && g.truck.g.userData.kind, fp: g.cam.fp };
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${tag}-story-cockpit.png`, timeout: 120000 });
  console.log('story cockpit', drive);

  // Survival walking
  const surv = await page.evaluate(async () => {
    const g = window.__atq.game;
    const mod = await import('/src/game/story.js');
    await g.start(mod.SURVIVAL_STEP, { overlay: false, survPick: 'keem' });
    g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
    g.cam.fp = true; g.settings.fp = true;
    g.equip('rifle', true);
    const P = g.player.root.position;
    // keep wherever survival put us
    return { ok: true, surv: !!g.survival, x: P.x, z: P.z, fp: g.cam.fp };
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${tag}-survival-fp.png`, timeout: 120000 });
  console.log('survival', surv);
  await page.evaluate(() => { try { window.__atq.game.leave(); } catch (e) {} });
}

async function town(page, tag) {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'fp125-' + Date.now(), onExit: () => {} });
  });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  await page.evaluate(() => {
    const T = window.__mpTown;
    T.setFp(true);
    T.setPos(-8, 24);
    T.setLook(0, -0.08);
    try { T.equipWeapon && T.equipWeapon('pistol'); } catch (e) {}
    document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${tag}-town-fp-walk.png`, timeout: 120000 });
  console.log('town walk');

  const entered = await page.evaluate(() => {
    const T = window.__mpTown;
    const list = T.cars() || [];
    const c = list.find(x => x.kind === 'sedan') || list[0];
    if (!c) return { ok: false };
    T.setFp(true);
    T.enter(c);
    c.steer = 0.5; c.v = 6;
    return { ok: true, kind: c.kind };
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${tag}-town-cockpit.png`, timeout: 120000 });
  console.log('town cockpit', entered);
  await page.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
}

// iPhone landscape
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await storyAndTown(p, '125-iphone');
await town(p, '125-iphone');
await ctx.close();

// Pixel 7
const ctx2 = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx2.addInitScript(INIT);
const p2 = await ctx2.newPage();
await storyAndTown(p2, '125-pixel');
await town(p2, '125-pixel');
await ctx2.close();
await b.close();
console.log('INGAME DONE');
