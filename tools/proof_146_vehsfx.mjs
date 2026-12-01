// Proof: each vehicle class plays its own idle/drive/start/horn/door/brake/skid
// clips (logged). Local town only for the drive check — never joins the real lobby.
// Title-screen preview is used for class clips so the 3 viewports stay memory-safe.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_OUT || '/tmp/atq-vehsfx-proof';
mkdirSync(OUT, { recursive: true });

const CLIPS = ['idle', 'drive', 'start', 'horn', 'door_open', 'door_close', 'brake', 'skid'];
const KINDS = ['sedan', 'suv', 'suv-luxury', 'hatchback-sports', 'van', 'truck', 'police', 'taxi', 'ambulance', 'boxtruck', 'semi', 'military'];

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, music: 0, sfxVol: 1, hudv2: false, ctlRev: 3 }));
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

const views = {
  iphone: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  wide: { viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
};

async function previewOnTitle(page) {
  return page.evaluate(async ({ kinds }) => {
    const atq = window.__atq;
    const aud = atq && atq.audio;
    if (!aud) return { error: 'no audio' };
    try { aud.init && aud.init(); aud.resumeAll && aud.resumeAll(); aud.unlock && aud.unlock(true); } catch (e) {}
    try { if (aud.ctx && aud.ctx.state !== 'running') await aud.ctx.resume(); } catch (e) {}
    window.__atqAudLog = [];
    if (aud.play && !aud._logWrapped) {
      const orig = aud.play.bind(aud);
      aud.play = function (n, o) {
        try { window.__atqAudLog.push({ t: performance.now(), n, kind: o && o._kind, clip: o && o._clip }); } catch (e) {}
        return orig(n, o);
      };
      aud._logWrapped = 1;
    }
    const perClass = {};
    for (const kind of kinds) {
      const played = await (atq.vehPreview ? atq.vehPreview(kind) : aud.vehPreview(kind));
      perClass[kind] = { played: played || [] };
    }
    return {
      kinds: (atq.vehKinds && atq.vehKinds()) || aud.VEH_KINDS || kinds,
      perClass,
      btnLobby: !!document.getElementById('btnLobby'),
      playAsKeem: (() => { const b = document.getElementById('btnSurvKeem'); return !!(b && /Play as Keem/i.test(b.textContent || '')); })(),
      touch: !!document.getElementById('touch'),
    };
  }, { kinds: KINDS });
}

async function driveInTown(page, label) {
  const room = 'test-vehsfx-' + label + '-' + Date.now().toString(36);
  await page.evaluate(async (room) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    const look = { v: 1, name: 'Driver', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c', c2: '#3d2a1a', hl: .2 }, worn: { top: { id: 'tee', c: '#ecebe6', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };
    await tw.enterTown({ look, solo: true, local: true, room, onExit: () => {} });
  }, room);
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  await page.waitForTimeout(400);
  return page.evaluate(async () => {
    const T = window.__mpTown;
    const car = (T.cars() || []).find(c => c.kind === 'sedan') || (T.cars() || [])[0];
    if (!car) return { ok: false };
    try { T.setPos && T.setPos(car.x + 2.4, car.z); } catch (e) {}
    await new Promise(r => setTimeout(r, 80));
    try { T.enter(car); } catch (e) {}
    await new Promise(r => setTimeout(r, 500));
    try { T.setDrive({ gas: 1 }); } catch (e) {}
    await new Promise(r => setTimeout(r, 800));
    try { T.setDrive({ gas: 0, brake: 1, horn: 1 }); } catch (e) {}
    await new Promise(r => setTimeout(r, 600));
    try { T.setDrive({ brake: 0 }); } catch (e) {}
    const log = (window.__atqAudLog || []).filter(e => /veh\/|car_horn|car_engine|tire_/.test(String(e.n)) || e.clip);
    try { T.exitCar && T.exitCar(true); } catch (e) {}
    try { T.exit && T.exit(); } catch (e) {}
    return { ok: true, kind: car.kind, id: car.id, engine: !!car.engine, log: log.slice(-24) };
  });
}

async function runView(label, view, doDrive) {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'],
  });
  const ctx = await browser.newContext(view);
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  await page.waitForFunction(() => !!window.__atqBooted && window.__atq && window.__atq.audio, null, { timeout: 120000 });
  const result = await previewOnTitle(page);
  let drive = { ok: false, skipped: !doDrive };
  if (doDrive) {
    try { drive = await driveInTown(page, label); }
    catch (e) { drive = { ok: false, error: String(e && e.message || e) }; }
  }
  result.drive = drive;
  await page.screenshot({ path: `${OUT}/${label}-title.png` }).catch(() => {});
  await ctx.close();
  await browser.close();
  return { label, errors, result };
}

const labels = (process.env.ATQ_VIEW || 'iphone,pixel,wide').split(',').map(s => s.trim()).filter(Boolean);
const driveView = process.env.ATQ_DRIVE_VIEW || 'iphone';
const reports = [];
let fails = 0;
for (const label of labels) {
  const r = await runView(label, views[label] || views.iphone, label === driveView);
  reports.push(r);
  const pc = r.result && r.result.perClass || {};
  console.log('VIEW', label, 'errors', r.errors.length, 'btnLobby', !!(r.result && r.result.btnLobby), 'Play as Keem', !!(r.result && r.result.playAsKeem));
  for (const kind of KINDS) {
    const row = pc[kind] || { played: [] };
    const got = new Set((row.played || []).map(p => p.clip));
    const names = (row.played || []).map(p => p.name);
    const missing = CLIPS.filter(c => !got.has(c));
    const allSelf = (row.played || []).every(p => p.name === 'veh/' + kind + '/' + p.clip);
    console.log('  ', kind, 'played', [...got].join(',') || '(none)', missing.length ? 'MISSING ' + missing.join(',') : 'ok', allSelf ? 'self' : 'FALLBACK ' + names.join(','));
    if (missing.length || !allSelf) fails++;
  }
  const d = r.result && r.result.drive;
  console.log('  drive', d && d.ok ? d.kind : (d && d.skipped ? 'skipped' : 'no'), d && d.log && d.log.map(e => e.n || e.clip).join(','));
}

writeFileSync(OUT + '/report.json', JSON.stringify(reports, null, 2));
if (fails) {
  console.log('FAIL classes missing clips or falling back:', fails);
  process.exit(1);
}
console.log('OK all classes played their own clips on', labels.join(', '));
