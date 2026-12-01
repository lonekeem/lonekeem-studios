import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4414/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-144-proof';
mkdirSync(OUT, { recursive: true });

const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists', 'pistol'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24, mags: { pistol: 12 }, ammo: { light: 80 } }));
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

function hideShell(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) {
      const e = document.getElementById(id);
      if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage');
    if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud');
    if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    const mini = document.getElementById('mini');
    if (mini) { mini.classList.remove('hidden'); mini.style.display = ''; }
    document.body.classList.add('mptown');
    document.body.classList.remove('cine', 'photo');
    const mpt = document.getElementById('mpt');
    const c = mpt && mpt.querySelector('canvas');
    return { mpt: !!mpt, cw: c && c.width, ch: c && c.height, mini: mini && mini.getBoundingClientRect().toJSON() };
  });
}

async function enterTown(page, room) {
  const boot = await page.evaluate(async (room) => {
    document.getElementById('title')?.classList.add('hidden');
    document.body.classList.add('mptown');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room, onExit: () => {} });
    const T = window.__mpTown;
    return { ver: window.ATQ_VER, bounds: T && T.W && T.W.bounds };
  }, room);
  if (!boot || !boot.bounds || boot.bounds.x < 1400) throw new Error('town boot failed ' + JSON.stringify(boot));
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  await hideShell(page);
  return boot;
}

function overlap(a, b) {
  return !!(a && b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom));
}

async function uiBoxes(page) {
  return page.evaluate(() => {
    const box = (el) => el && getComputedStyle(el).display !== 'none' ? el.getBoundingClientRect().toJSON() : null;
    const ids = ['mini', 'hudr', 'hudr2', 'tUse', 'tJump', 'tAtk', 'dBrake', 'dGas', 'btnView', 'btnPause'];
    const o = {};
    for (const id of ids) o[id] = box(document.getElementById(id));
    o.chat = box(document.querySelector('#mpt .chatui'));
    o.jobs = null;
    const hudr2 = document.getElementById('hudr2');
    if (hudr2) for (const b of hudr2.querySelectorAll('button')) o[b.textContent.trim().toLowerCase()] = b.getBoundingClientRect().toJSON();
    return o;
  });
}

async function snapAt(page, tag, name, s) {
  const info = await page.evaluate((s) => {
    const T = window.__mpTown;
    if (T.closeMap) T.closeMap();
    T.setFp(s.fp !== false);
    if (!s.drive && T.me.drv) { try { T.exitCar(); } catch (e) {} }
    document.body.classList.add('mptown');
    T.me.ry = s.yaw;
    T.setPos(s.x, s.z);
    if (T.W && T.W.streamWilds) T.W.streamWilds(s.x, s.z, s.stream || 360);
    T.setLook(s.yaw, s.pitch || 0.06);
    T.camYaw(s.yaw);
    if (s.dist != null) T.setCam(s.yaw, s.pitch || 0.06, s.dist);
    if (s.drive) {
      const c = (s.carId && T.cars().find(k => k.id === s.carId)) || T.cars()[0];
      if (c) { c.x = s.x; c.z = s.z; c.ry = s.yaw; c.engine = true; c.fuel = Math.max(c.fuel, 0.6); c.sync(); try { T.enter(c); } catch (e) {} T.setDriveFp(false); }
    }
    if (s.wp) T.setWaypoint(s.wp);
    else if (s.clearWp) T.clearWaypoint();
    if (s.peers) window.__atqMapPreviewPeers = s.peers;
    if (s.openMap) T.openMap();
    return { me: { x: T.me.x, z: T.me.z, drv: !!T.me.drv }, pumps: (T.W.pumps || []).length };
  }, s);
  await page.waitForTimeout(name.includes('map') ? 900 : 1100);
  await hideShell(page);
  if (s.openMap) {
    await page.evaluate(() => { const T = window.__mpTown; T.openMap(); });
    await page.waitForTimeout(200);
  } else {
    await page.evaluate(() => { const T = window.__mpTown; try { T.renderer.render(T.scene, T.getCamera()); } catch (e) {} });
  }
  const extra = await page.evaluate(() => {
    const T = window.__mpTown;
    const mem = (typeof T.memSnap === 'function') ? T.memSnap() : null;
    const q = (window.__atq && window.__atq.qualityOf && window.__atq.qualityOf()) || {};
    const mini = document.getElementById('mini');
    const wm = document.getElementById('worldmap');
    const box = (el) => el ? el.getBoundingClientRect().toJSON() : null;
    return {
      me: { x: +T.me.x.toFixed(1), y: +(T.me.y || 0).toFixed(2), z: +T.me.z.toFixed(1), drv: !!T.me.drv },
      mem, qual: q.qual || q.name,
      mapOpen: !!(wm && wm.classList.contains('on')),
      wp: T.getWaypoint && T.getWaypoint() && { name: T.getWaypoint().name, dist: T.getWaypoint().dist },
      mini: box(mini),
      built: (T.W.wilds || []).filter(w => w.built).map(w => w.id),
      gas: (T.W.wildMarks || []).filter(m => m.kind === 'gas').map(m => m.label),
    };
  });
  extra.ui = await uiBoxes(page);
  const hits = [];
  const mini = extra.ui.mini;
  for (const [k, b] of Object.entries(extra.ui)) {
    if (k === 'mini' || !b || !mini) continue;
    if (overlap(mini, b)) hits.push(k);
  }
  extra.miniHits = hits;
  await page.screenshot({ path: `${OUT}/${tag}-${name}.png`, timeout: 120000 });
  console.log(tag, name, JSON.stringify({ me: extra.me, mapOpen: extra.mapOpen, wp: extra.wp, hits, built: extra.built, gas: extra.gas && extra.gas.length, y: extra.me.y }));
  return extra;
}

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=ServiceWorker'],
});

const views = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent, qual: 'high' },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, qual: 'high' },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, qual: 'med' },
];

const shots = [
  { name: 'island-heron', x: 1180, z: 24, yaw: Math.PI / 2, pitch: 0.06, fp: true },
  { name: 'bridge-drive', x: 900, z: 24, yaw: Math.PI / 2, pitch: 0.05, fp: true, drive: true, carId: 'i1' },
  { name: 'gull-rock', x: 0, z: 940, yaw: 0, pitch: 0.08, fp: true },
  { name: 'cinder-key', x: 0, z: -960, yaw: Math.PI, pitch: 0.08, fp: true },
  { name: 'gas-heron', x: 1100, z: 22, yaw: 0, pitch: 0.04, fp: true },
  { name: 'full-map', x: -6, z: 21.5, yaw: Math.PI / 2, pitch: 0, fp: true, openMap: true, clearWp: false,
    wp: { x: 1020, z: 24, name: 'Heron Dock' },
    peers: [{ x: 496, z: 430, name: 'Nia' }, { x: 0, z: 940, name: 'Boone' }] },
  { name: 'mini-clear', x: 8, z: 24, yaw: Math.PI, pitch: -0.05, fp: true, clearWp: true },
];

const only = process.env.ATQ_ONLY;
const report = {};
for (const v of views) {
  if (only && v.tag !== only) continue;
  const ctx = await b.newContext({
    viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.isMobile, hasTouch: v.hasTouch,
    userAgent: v.userAgent || devices['Pixel 7'].userAgent, serviceWorkers: 'block',
  });
  await ctx.addInitScript(INIT, v.qual);
  const page = await ctx.newPage();
  const errs = [], notFounds = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  page.on('response', r => { if (r.status() === 404) notFounds.push(r.url()); });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  await enterTown(page, 'w144-' + v.tag + '-' + Date.now());
  const rows = {};
  const shotFilter = (process.env.ATQ_SHOTS || '').split(',').filter(Boolean);
  for (const s of shots) {
    if (shotFilter.length && !shotFilter.includes(s.name)) continue;
    rows[s.name] = await snapAt(page, v.tag, s.name, s);
  }
  report[v.tag] = { errs, notFounds, rows, ver: await page.evaluate(() => window.ATQ_VER) };
  try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
  await page.close(); await ctx.close();
}
writeFileSync(`${OUT}/shots.json`, JSON.stringify(report, null, 2));
await b.close();
console.log('PROOF SHOTS DONE', Object.keys(report).map(k => k + ':' + report[k].ver + ' e=' + report[k].errs.length + ' 404=' + report[k].notFounds.length).join(' | '));
