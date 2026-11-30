import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = 'http://127.0.0.1:4188/';
const OUT = '/workspace/atq-129-proof';
mkdirSync(OUT, { recursive: true });

function seedStorage(opts) {
  const played = opts.played, step = opts.step, ck = opts.ck, extra = opts.extra || {};
  if (opts.preserveSave && localStorage.getItem('atq3_save')) return;
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  const save = Object.assign({
    v: 3, step: step, cash: 400, xp: 0, level: 1, owned: ['fists', 'pistol'], outfits: ['classic'],
    cosmetics: [], up: {}, ammo: { light: 24, shell: 0, rifle: 0, bolt: 0, fuel: 0, gl: 0 },
    mags: { pistol: 12 }, grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [],
    loot: [], cur: 'pistol', kills: 0, bites: 0, done: false, ch: 1, done2: false, played: played,
  }, extra);
  if (ck) save.ck = ck;
  localStorage.setItem('atq3_save', JSON.stringify(save));
}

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

const PHONES = [
  { tag: 'iphone', d: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' }, viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { tag: 'pixel', d: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' }, viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.5, userAgent: devices['Pixel 7'].userAgent },
];

const results = [];
let fail = 0;
const ok = (n, p, x) => { if (!p) fail++; results.push({ n, p: !!p, x: x ?? null }); console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };

async function ctxFor(phone, init) {
  const ctx = await b.newContext({
    ...phone.d,
    viewport: phone.viewport,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: phone.deviceScaleFactor,
    userAgent: phone.userAgent || phone.d.userAgent,
  });
  await ctx.addInitScript(seedStorage, init);
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  const errors = [], notFound = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('response', r => { if (r.status() === 404 && /4188|lonekeem/.test(r.url())) notFound.push(r.url()); });
  return { ctx, page, errors, notFound };
}

function menuInfo() {
  const ids = ['btnContinue', 'btnOnline', 'btnStory', 'btnSurvival', 'btnLeaderboard', 'btnSettings', 'btnLobby', 'btnBoard'];
  const buttons = {};
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) { buttons[id] = null; continue; }
    const r = el.getBoundingClientRect();
    buttons[id] = { text: (el.textContent || '').replace(/\s+/g, ' ').trim(), hidden: el.classList.contains('hidden') || getComputedStyle(el).display === 'none', y: +r.top.toFixed(1), b: +r.bottom.toFixed(1), x: +r.left.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  }
  const board = document.getElementById('titleBoard');
  const foot = document.getElementById('foot');
  const fr = foot && foot.getBoundingClientRect();
  const menu = document.querySelector('#title .menu.mm');
  const mr = menu && menu.getBoundingClientRect();
  const html = document.documentElement.innerHTML;
  const mains = [...document.querySelectorAll('#title .menu.mm > button')].filter(b => !b.classList.contains('hidden') && b.id !== 'btnPlay').map(b => b.id);
  return {
    buttons, mains,
    boardPresent: !!board,
    boardVisible: !!(board && getComputedStyle(board).display !== 'none' && !board.classList.contains('hidden')),
    foot: foot && foot.textContent,
    footTop: fr && +fr.top.toFixed(1),
    menuBottom: mr && +mr.bottom.toFixed(1),
    overlapFooter: !!(mr && fr && mr.bottom > fr.top + 2 && mr.top < fr.bottom),
    lobby: !!document.getElementById('btnLobby'),
    playKeem: /Play as Keem/.test(html),
  };
}

async function menuPass(phone) {
  const ck = { step: 0, x: 18, z: -40, yaw: 0, at: Date.now() };
  const { ctx, page, errors, notFound } = await ctxFor(phone, { played: true, step: 0, ck });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const title = await dismiss(page);
  await page.waitForTimeout(600);
  const info = await page.evaluate(menuInfo);
  await page.screenshot({ path: `${OUT}/${phone.tag}-menu.png`, timeout: 60000 });
  const t = phone.tag + '-menu';
  ok(t + ' title', title);
  ok(t + ' footer is v1.9.129', !!(info.foot && /v1\.9\.129/.test(info.foot)), info.foot);
  ok(t + ' Top Survivors panel gone', !info.boardPresent || !info.boardVisible, { present: info.boardPresent, visible: info.boardVisible });
  ok(t + ' Continue visible', info.buttons.btnContinue && !info.buttons.btnContinue.hidden && /Continue/.test(info.buttons.btnContinue.text), info.buttons.btnContinue);
  ok(t + ' LEADERBOARD under Survival', !!(info.buttons.btnSurvival && info.buttons.btnLeaderboard && !info.buttons.btnLeaderboard.hidden && info.buttons.btnLeaderboard.y > info.buttons.btnSurvival.y - 1 && /Leaderboard/i.test(info.buttons.btnLeaderboard.text)), { surv: info.buttons.btnSurvival, lb: info.buttons.btnLeaderboard, mains: info.mains });
  ok(t + ' Settings under Leaderboard', !!(info.buttons.btnSettings && info.buttons.btnLeaderboard && info.buttons.btnSettings.y > info.buttons.btnLeaderboard.y - 1), { lb: info.buttons.btnLeaderboard && info.buttons.btnLeaderboard.y, set: info.buttons.btnSettings && info.buttons.btnSettings.y });
  ok(t + ' menu clears footer', !info.overlapFooter, { menuBottom: info.menuBottom, footTop: info.footTop });
  ok(t + ' #btnLobby present', info.lobby);
  ok(t + ' Play as Keem present', info.playKeem);
  ok(t + ' 0 page errors', errors.length === 0, errors);
  ok(t + ' 0 404s', notFound.length === 0, notFound);
  await ctx.close();
  return info;
}

async function continuePass(phone) {
  const { ctx, page, errors, notFound } = await ctxFor(phone, { played: false, step: 0, ck: null, preserveSave: true });
  await page.goto(URL + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  const startPos = await page.evaluate(() => {
    const g = window.__atq.game;
    g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
    document.querySelectorAll('#dlg, #prompt, #toast').forEach(e => { if (e) e.style.display = 'none'; });
    const p = g.player.root.position;
    const spawn = { x: +p.x.toFixed(3), z: +p.z.toFixed(3), step: g.step };
    // Walk well away from the beat start so a chapter-start resume would miss this point
    p.x += 14; p.z += 18;
    g.player.root.rotation.y = 0.7;
    g.checkpoint();
    const ck = g.save && g.save.ck;
    return { spawn, after: { x: +p.x.toFixed(3), z: +p.z.toFixed(3) }, ck, played: !!(g.save && g.save.played), step: g.step };
  });
  // Quit to the title the same way the pause menu does
  await page.evaluate(() => { document.getElementById('btnQuit')?.click(); });
  await page.waitForTimeout(800);
  const onTitle = await page.evaluate(() => {
    const t = document.getElementById('title');
    const c = document.getElementById('btnContinue');
    return {
      title: !!(t && !t.classList.contains('hidden')),
      continueText: c && (c.textContent || '').trim(),
      hidden: !c || c.classList.contains('hidden') || getComputedStyle(c).display === 'none',
    };
  });
  await page.screenshot({ path: `${OUT}/${phone.tag}-continue-menu.png`, timeout: 60000 });
  ok(phone.tag + '-quit saved mid-chapter pose', !!(startPos.ck && Math.abs(startPos.ck.x - startPos.after.x) < 0.2 && startPos.played), startPos);
  ok(phone.tag + '-quit Continue visible after quit', onTitle.title && !onTitle.hidden && /Continue/.test(onTitle.continueText || ''), onTitle);

  // Full reload, like closing and reopening the app
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await dismiss(page);
  await page.waitForTimeout(500);
  const afterReload = await page.evaluate(() => {
    const c = document.getElementById('btnContinue');
    return { hidden: !c || c.classList.contains('hidden'), text: c && (c.textContent || '').trim(), save: window.__atq && window.__atq.save };
  });
  await page.screenshot({ path: `${OUT}/${phone.tag}-continue-reload.png`, timeout: 60000 });
  ok(phone.tag + '-reload Continue still there', !afterReload.hidden && /Continue/.test(afterReload.text || ''), { text: afterReload.text, ck: afterReload.save && afterReload.save.ck });

  await page.evaluate(() => { document.getElementById('btnContinue')?.click(); });
  await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running && !document.getElementById('title')?.classList.contains('hidden') === false, null, { timeout: 180000 }).catch(() => {});
  await page.waitForFunction(() => {
    const g = window.__atq && window.__atq.game;
    return !!(g && g.running && g.player && g.player.root && !g.paused);
  }, null, { timeout: 180000 });
  await page.waitForTimeout(700);
  const resumed = await page.evaluate(() => {
    const g = window.__atq.game;
    g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
    document.querySelectorAll('#dlg, #prompt, #toast, #loading').forEach(e => { if (e) e.style.display = 'none'; });
    const p = g.player.root.position;
    const st = window.__atq.story || (g.constructor && null);
    // story cp for this step
    let beat = null;
    try { const S = (window.__atq && window.__atq.game && window.__atq.game.step != null) ? null : null; } catch (e) {}
    return { x: +p.x.toFixed(3), z: +p.z.toFixed(3), step: g.step, ck: g.save && g.save.ck };
  });
  await page.screenshot({ path: `${OUT}/${phone.tag}-continue-resume.png`, timeout: 60000 });
  const dx = Math.abs(resumed.x - startPos.after.x), dz = Math.abs(resumed.z - startPos.after.z);
  const awaySpawn = Math.hypot(resumed.x - startPos.spawn.x, resumed.z - startPos.spawn.z);
  ok(phone.tag + '-resume at mid-chapter checkpoint, not beat start', dx < 2 && dz < 2 && awaySpawn > 8, { startPos, resumed, dx, dz, awaySpawn });
  ok(phone.tag + '-continue 0 page errors', errors.length === 0, errors);
  ok(phone.tag + '-continue 0 404s', notFound.length === 0, notFound);
  await ctx.close();
  return { startPos, resumed };
}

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
  const ck = c && c.g && c.g.getObjectByName('cockpit');
  return {
    kind: c && c.kind, id: c && c.id, fp: T.getFp && T.getFp(),
    wheel: mw(ck && ck.getObjectByName('steerWheel')),
    eye: mw(ck && ck.userData && ck.userData.eye),
    fov: cam && cam.fov,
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
    await tw.enterTown({ look: L, solo: true, local: true, room: 'c129-' + Date.now(), onExit: () => {} });
  });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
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
    await page.evaluate((s) => {
      const T = window.__mpTown;
      if (T.me && T.me.drv) {
        try { T.exitCar && T.exitCar(true); } catch (e) {}
        if (T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; }
      }
      const list = T.cars() || [];
      const c = list.find(x => x.id === s.id) || list.find(x => x.kind === s.kind);
      if (!c) return { ok: false };
      T.setFp(true);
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
      T.setLook(c.ry, 0);
      document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
      return { ok: true, kind: c.kind, id: c.id };
    }, s);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const T = window.__mpTown;
      const c = T.me && T.me.drv;
      if (!c) return;
      c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.v = 0; c.steer = 0.32;
      c.sync && c.sync();
      T.setFp(true); T.setLook(c.ry, 0);
    });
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
    console.log(tag, s.name, JSON.stringify(d));
  }
  await page.evaluate(() => {
    const T = window.__mpTown;
    try { T.exitCar && T.exitCar(true); } catch (e) {}
    if (T.me && T.me.drv) { T.me.drv.driver = null; T.me.drv.engine = false; T.me.drv = null; }
  });
}

async function cockpitPass(phone) {
  const { ctx, page, errors, notFound } = await ctxFor(phone, { played: true, step: 0, extra: { cash: 2000, done: true, ch: 24, maxCh: 24 } });
  const tag = '129-' + phone.tag;
  try {
    await storyCockpit(page, tag);
    await townCockpits(page, tag);
  } catch (e) {
    ok(tag + ' cockpit run', false, String(e && e.message || e));
    try { await page.screenshot({ path: `${OUT}/${tag}-FAIL.png`, timeout: 30000 }); } catch (e2) {}
  }
  ok(tag + ' cockpit 0 page errors', errors.length === 0, errors);
  ok(tag + ' cockpit 0 404s', notFound.length === 0, notFound);
  await ctx.close();
}

for (const phone of PHONES) {
  await menuPass(phone);
}
// Continue quit/reload/resume is the heavy path; run iPhone (Keem's device) and Pixel
for (const phone of PHONES) {
  await continuePass(phone);
}
for (const phone of PHONES) {
  await cockpitPass(phone);
}

await b.close();
writeFileSync(`${OUT}/results.json`, JSON.stringify({ fail, results }, null, 2));
if (fail) { console.error('FAILED', fail); process.exit(1); }
console.log('PROOF OK', OUT);
