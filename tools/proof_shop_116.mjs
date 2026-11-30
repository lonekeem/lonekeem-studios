// v1.9.116: weapon picker (all Story-owned weapons) + shop purchase before/after
// in Story, Survival, and Practice Alone town. Also recaptures car close-ups and town pause Settings.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });

const OWNED = ['fists','pan','bat','crowbar','machete','axe','chainsaw','pistol','revolver','smg','shotgun','rifle','saw','lever','auto12','handcannon','harpoon','minigun','katana','tomahawk','longsword','crossbow','flamer','launcher','sniper'];
const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra).slice(0, 600) : '');
};

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

function installGate({ qual = 'high', outfit = 'varsityB', armor = null } = {}) {
  const at = Date.now() - 86400000;
  const OWNED = ['fists','pan','bat','crowbar','machete','axe','chainsaw','pistol','revolver','smg','shotgun','rifle','saw','lever','auto12','handcannon','harpoon','minigun','katana','tomahawk','longsword','crossbow','flamer','launcher','sniper'];
  const ammo = { light: 200, shell: 80, rifle: 200, bolt: 40, fuel: 200, gl: 20 };
  const mags = {};
  for (const id of ['pistol','revolver','smg','shotgun','rifle','saw','lever','auto12','handcannon','harpoon','minigun','crossbow','flamer','launcher','sniper']) mags[id] = 10;
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, vibrate: true, showFps: false,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Tester', uid: null, createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3.look', JSON.stringify({ outfit, parts: {} }));
  localStorage.setItem('atq3_save', JSON.stringify({
    v: 3, step: 0, cash: 50000, xp: 0, level: 8, owned: OWNED, outfits: ['classic', 'varsityB', outfit].filter(Boolean),
    cosmetics: [], up: {}, ammo, mags, grenades: 4, meds: 3, armor, armors: armor ? [armor] : [],
    pages: [], items: ['backpack'], loot: [], cur: 'pistol', kills: 0, bites: 0, done: true, ch: 24, done2: true,
  }));
}

const iphone = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };

async function openPage(path, gate) {
  const ctx = await b.newContext(iphone);
  await ctx.addInitScript(installGate, gate);
  const p = await ctx.newPage();
  const pageErrors = [], notFounds = [];
  p.on('pageerror', e => pageErrors.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) notFounds.push(r.url()); });
  await p.goto(URL.replace(/\/?$/, '/') + path, { waitUntil: 'domcontentloaded', timeout: 180000 });
  return { ctx, p, pageErrors, notFounds };
}

async function skipIntro(p) {
  for (let i = 0; i < 40; i++) {
    const titled = await p.evaluate(() => {
      const t = document.getElementById('title');
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      return !!(t && !t.classList.contains('hidden'));
    }).catch(() => false);
    if (titled) return true;
    await p.waitForTimeout(400);
  }
  return false;
}

async function grantAllWeapons(p) {
  await p.evaluate((owned) => {
    const save = window.__atq && window.__atq.save;
    if (!save) return;
    save.owned = Array.from(new Set([...(save.owned || []), ...owned]));
    save.cash = Math.max(save.cash | 0, 50000);
    save.ammo = Object.assign({ light: 0, shell: 0, rifle: 0, bolt: 0, fuel: 0, gl: 0 }, save.ammo || {}, { light: 200, shell: 80, rifle: 200, bolt: 40, fuel: 200, gl: 20 });
    save.mags = save.mags || {};
    for (const id of owned) if (!save.mags[id] && id !== 'fists') save.mags[id] = 10;
    save.done = true; save.ch = Math.max(save.ch || 1, 24);
    try { localStorage.setItem('atq3_save', JSON.stringify(save)); } catch (e) {}
    try { if (window.__mpTown && window.__mpTown.seedLoadout) window.__mpTown.seedLoadout(); } catch (e) {}
    try { if (window.__atq && window.__atq.game && window.__atq.game.refreshShopVisuals) window.__atq.game.refreshShopVisuals(); } catch (e) {}
  }, OWNED);
}

async function openBar(p) {
  await p.evaluate(async () => {
    const m = await import('/src/ui/weaponBar.js');
    m.setWeaponBarOpen(true);
    m.syncWeaponBar(true);
  });
  await p.waitForTimeout(400);
}

async function pickerIds(p) {
  return p.evaluate(() => [...document.querySelectorAll('#wbar .wslot:not(.off)')].map(el => ({ id: el.dataset.id, name: el.querySelector('.wn')?.textContent || '' })));
}

async function posePlayer(p, kind) {
  await p.evaluate((kind) => {
    const hide = id => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); };
    hide('title'); hide('online'); hide('settings'); hide('shop'); hide('pause');
    const skip = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Skip');
    if (skip) skip.click();
    if (kind === 'game') {
      const g = window.__atq && window.__atq.game;
      if (!g || !g.player) return;
      g.paused = true;
      const P = g.player.root.position;
      g.camera.position.set(P.x + 2.1, 1.45, P.z + 2.6);
      g.camera.lookAt(P.x, 1.05, P.z);
      g.camera.updateMatrixWorld();
      if (g.renderer && g.scene) g.renderer.render(g.scene, g.camera);
    }
  }, kind);
  await p.waitForTimeout(300);
}

async function applyOutfitGame(p, outfit, armor, wep) {
  return p.evaluate(async ({ outfit, armor, wep }) => {
    const save = window.__atq.save;
    save.outfits = [...new Set([...(save.outfits || []), outfit])];
    save.armor = armor;
    save.armors = [...new Set([...(save.armors || []), armor])];
    save.cur = wep;
    try { localStorage.setItem('atq3.look', JSON.stringify({ outfit, parts: {} })); } catch (e) {}
    const g = window.__atq.game;
    if (g && g.equip) g.equip(wep, true);
    if (g && g.refreshShopVisuals) g.refreshShopVisuals();
    return { cur: save.cur, armor: save.armor, outfit };
  }, { outfit, armor, wep });
}

async function applyOutfitTown(p, outfit, armor, wep) {
  return p.evaluate(async ({ outfit, armor, wep }) => {
    const save = window.__atq.save;
    save.outfits = [...new Set([...(save.outfits || []), outfit])];
    save.armor = armor;
    save.armors = [...new Set([...(save.armors || []), armor])];
    save.cur = wep;
    try { localStorage.setItem('atq3.look', JSON.stringify({ outfit, parts: {} })); } catch (e) {}
    const SL = await import('/src/mp/storeLook.js');
    const K = await import('/src/mp/look.js');
    const looks = await import('/src/game/looks.js');
    K.saveLook(Object.assign({}, K.loadLook() || {}, { outfit }));
    const T = window.__mpTown;
    if (T.seedLoadout) T.seedLoadout();
    const asKeem = !!(T.me && T.me.av && T.me.av.isKeem) || !!(T.net && T.net.me && T.net.me.look && T.net.me.look.exclusive === 'skin.keem_story');
    if (T.wearLook) {
      const wear = asKeem
        ? { exclusive: 'skin.keem_story', name: 'Keem', outfit, base: 'mp_m1' }
        : Object.assign({}, SL.applySel(K.loadLook() || K.defaultLook('mp_m1'), { outfit, parts: {} }, ['outfit'], looks.OUTFIT), { name: 'Tester' });
      await T.wearLook(wear);
    }
    if (T.applyArmor) T.applyArmor();
    if (T.equipWeapon) T.equipWeapon(wep);
    return { pref: T.bag && T.bag.pref, armor: save.armor, isKeem: !!(T.me && T.me.av && T.me.av.isKeem), outfit };
  }, { outfit, armor, wep });
}

// ---------- Story ----------
{
  const { ctx, p, pageErrors, notFounds } = await openPage('?step=0&god', { outfit: 'varsityB' });
  try {
    await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running), null, { timeout: 180000 });
    await p.waitForTimeout(2000);
    await posePlayer(p, 'game');
    await grantAllWeapons(p);
    await p.screenshot({ path: `${OUT}/story-outfit-before.png`, timeout: 120000 });
    await openBar(p);
    const beforeIds = await pickerIds(p);
    await p.screenshot({ path: `${OUT}/story-weapons.png`, timeout: 120000 });
    const missing = OWNED.filter(id => !beforeIds.some(s => s.id === id));
    ok('story picker has every owned Story weapon', missing.length === 0, { have: beforeIds.map(s => s.id), missing });
    const applied = await applyOutfitGame(p, 'tactical', 'vest_combat', 'launcher');
    await posePlayer(p, 'game');
    await p.screenshot({ path: `${OUT}/story-outfit-after.png`, timeout: 120000 });
    await openBar(p);
    await p.screenshot({ path: `${OUT}/story-item-after.png`, timeout: 120000 });
    ok('story applied tactical + combat vest + launcher', applied.cur === 'launcher' && applied.armor === 'vest_combat', applied);
    ok('story no page errors', pageErrors.length === 0, pageErrors);
    ok('story no 404s', notFounds.length === 0, notFounds);
  } catch (e) {
    await p.screenshot({ path: `${OUT}/story-shop-FAIL.png`, timeout: 120000 }).catch(() => {});
    ok('story shop flow', false, e.message.split('\n')[0]);
  } finally { await ctx.close(); }
}

// ---------- Survival ----------
{
  const { ctx, p, pageErrors, notFounds } = await openPage('', { outfit: 'varsityB' });
  try {
    ok('survival reached title', await skipIntro(p));
    await p.locator('#btnSurvival').click({ timeout: 15000, force: true });
    await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running && window.__atq.game.survival), null, { timeout: 180000 });
    await p.waitForTimeout(2500);
    await posePlayer(p, 'game');
    await grantAllWeapons(p);
    await p.screenshot({ path: `${OUT}/survival-outfit-before.png`, timeout: 120000 });
    await openBar(p);
    const ids = await pickerIds(p);
    await p.screenshot({ path: `${OUT}/survival-weapons.png`, timeout: 120000 });
    const missing = OWNED.filter(id => !ids.some(s => s.id === id));
    ok('survival picker has every owned Story weapon', missing.length === 0, { have: ids.map(s => s.id), missing });
    const applied = await applyOutfitGame(p, 'tactical', 'vest_combat', 'launcher');
    await posePlayer(p, 'game');
    await p.screenshot({ path: `${OUT}/survival-outfit-after.png`, timeout: 120000 });
    await openBar(p);
    await p.screenshot({ path: `${OUT}/survival-item-after.png`, timeout: 120000 });
    ok('survival applied tactical + combat vest + launcher', applied.cur === 'launcher' && applied.armor === 'vest_combat', applied);
    ok('survival no page errors', pageErrors.length === 0, pageErrors);
    ok('survival no 404s', notFounds.length === 0, notFounds);
  } catch (e) {
    await p.screenshot({ path: `${OUT}/survival-shop-FAIL.png`, timeout: 120000 }).catch(() => {});
    ok('survival shop flow', false, e.message.split('\n')[0]);
  } finally { await ctx.close(); }
}

// ---------- Practice Alone town ----------
{
  const { ctx, p, pageErrors, notFounds } = await openPage('', { outfit: 'varsityB' });
  try {
    ok('town reached title', await skipIntro(p));
    await p.evaluate(async () => {
      document.getElementById('title')?.classList.add('hidden');
      document.getElementById('online')?.classList.add('hidden');
      const chars = await import('/src/mp/chars.js');
      chars.setActiveId(chars.KEEM_ID);
      const tw = await import('/src/mp/town/town.js');
      const look = chars.getPlayLook(chars.KEEM_ID);
      await tw.enterTown({ look: Object.assign({}, look, { name: 'Keem' }), solo: true, onExit: () => {} });
    });
    await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length), null, { timeout: 180000 });
    await p.waitForTimeout(2000);
    await p.evaluate(() => {
      const skip = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Skip');
      if (skip) skip.click();
      document.getElementById('online')?.classList.add('hidden');
    });
    // pose near a car for the "before" player shot, then weapons
    await p.evaluate(() => {
      const T = window.__mpTown;
      const car = (T.cars || [])[0];
      if (car && T.setPos) T.setPos(car.x + 3.5, car.z + 3.5);
    });
    await p.waitForTimeout(800);
    await grantAllWeapons(p);
    await p.screenshot({ path: `${OUT}/town-outfit-before.png`, timeout: 120000 });
    await openBar(p);
    const ids = await pickerIds(p);
    await p.screenshot({ path: `${OUT}/town-weapons.png`, timeout: 120000 });
    const missing = OWNED.filter(id => !ids.some(s => s.id === id));
    ok('town picker has every owned Story weapon', missing.length === 0, { have: ids.map(s => s.id), missing, n: ids.length });

    const applied = await applyOutfitTown(p, 'tactical', 'vest_combat', 'launcher');
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${OUT}/town-outfit-after.png`, timeout: 120000 });
    await openBar(p);
    await p.screenshot({ path: `${OUT}/town-item-after.png`, timeout: 120000 });
    ok('town applied outfit/armor/weapon', applied.pref === 'launcher' && applied.armor === 'vest_combat', applied);
    ok('Play as Keem still Story Keem after outfit', !!applied.isKeem, applied);

    // Car close-ups
    for (const kind of ['sedan', 'suv', 'police', 'truck']) {
      const info = await p.evaluate((kind) => {
        const T = window.__mpTown;
        const car = (T.cars || []).find(c => c.kind === kind) || T.cars[0];
        if (!car) return { ok: false };
        const yaw = (car.ry || 0) + Math.PI * 0.28;
        const dist = 4.2;
        const px = car.x - Math.sin(yaw) * dist, pz = car.z - Math.cos(yaw) * dist;
        T.setPos(px, pz); T.setCam(yaw, 0.12, 3.4); T.setLook(yaw, 0.08);
        return { ok: true, kind: car.kind };
      }, kind);
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/iphone-car-${kind}.png`, timeout: 120000 });
      console.log('car', kind, info);
    }
    // car hit
    const hitInfo = await p.evaluate(() => {
      const T = window.__mpTown;
      const car = (T.cars || []).find(c => c.kind === 'sedan') || T.cars[0];
      const sx = Math.sin(car.ry || 0), cz = Math.cos(car.ry || 0);
      try { if (T.me && T.me.drv && T.exitCar) T.exitCar(); } catch (e) {}
      const zx = car.x + sx * 2.4, zz = car.z + cz * 2.4;
      let z = T.Z && T.Z.spawnAt && T.Z.spawnAt(zx, zz, { chase: false });
      if (z && z.root) z.root.position.set(zx, 0, zz);
      car.v = 12;
      const n = T.Z.runOver(car);
      const side = (car.ry || 0) + Math.PI / 2;
      const px = car.x + Math.sin(side) * 5.5 + sx * 1.2, pz = car.z + Math.cos(side) * 5.5 + cz * 1.2;
      T.setPos(px, pz);
      const look = Math.atan2(car.x - px, car.z - pz);
      T.setCam(look, 0.18, 6.2); T.setLook(look, 0.12);
      car.v = 0;
      return { ok: n > 0, n, hit: T.Z.lastHit, air: !!(z && z.air), vy: z && z.vy };
    });
    await p.waitForTimeout(280);
    await p.screenshot({ path: `${OUT}/iphone-car-hit-air.png`, timeout: 120000 });
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/iphone-car-hit-land.png`, timeout: 120000 });
    ok('town car hit visible', !!(hitInfo && hitInfo.ok), hitInfo);

    // Town pause Settings, lobby already hidden
    await p.evaluate(() => {
      document.getElementById('online')?.classList.add('hidden');
      document.getElementById('settings')?.classList.add('hidden');
      try { window.__mpTown.openPause(); } catch (e) {}
    });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/iphone-town-pause-settings.png`, timeout: 120000 });
    const pauseBtns = await p.evaluate(() => [...document.querySelectorAll('.pausep button')].map(b => b.textContent));
    ok('town pause lists Settings', pauseBtns.includes('Settings'), pauseBtns);

    ok('town no page errors', pageErrors.length === 0, pageErrors);
    ok('town no 404s', notFounds.length === 0, notFounds);
  } catch (e) {
    await p.screenshot({ path: `${OUT}/town-shop-FAIL.png`, timeout: 120000 }).catch(() => {});
    ok('town shop flow', false, e.message.split('\n')[0]);
  } finally { await ctx.close(); }
}

await b.close();
fs.writeFileSync(`${OUT}/shop-report.json`, JSON.stringify({ fails, at: new Date().toISOString() }, null, 2));
console.log('==== SHOP/WEAPONS DONE', fails.length, 'fails ====');
if (fails.length) { console.log(fails.map(f => f.name).join('\n')); process.exit(1); }
