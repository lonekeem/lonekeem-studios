// Proofs for the HUD stack and island landmark rebuilds.
// One viewport per run. Local/test room only — never joins the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = process.env.ATQ_PROOF || '/workspace/atq-155-proof';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4414/?noprologue=1&noload=1';
const ONLY = process.env.ATQ_ONLY || 'iphone';
const QUAL = process.env.ATQ_QUAL || 'low';
mkdirSync(OUT, { recursive: true });

const VIEWS = {
  iphone: { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel7: { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  wide471: { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
};

const LANDS = [
  { id: 'beacon', label: 'Beacon Tower', cam: [94, 1062], yaw: Math.atan2(80 - 94, 1080 - 1062), pitch: 0.16, dist: 15 },
  { id: 'salt', label: 'Salt Market', cam: [1180, 30], yaw: Math.PI, pitch: 0.10, dist: 11 },
  { id: 'camp', label: 'Fish Camp', cam: [-1158, 58], yaw: Math.atan2(-1172 - -1158, 82 - 58), pitch: 0.12, dist: 14 },
  { id: 'works', label: 'Cinder Works', cam: [68, -1106], yaw: Math.atan2(80 - 68, -1080 - -1106), pitch: 0.18, dist: 18 },
];

function hideShell(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'gateAge', 'gateAgree', 'gateKids']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo', 'atq-gating', 'coopcard', 'mpdlg', 'atq-pause');
    const e = document.getElementById('toast');
    if (e) { e.classList.remove('on'); e.style.display = 'none'; e.textContent = ''; }
  });
}

async function boot(page) {
  await page.addInitScript((qual) => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = qual || 'low'; s.voices = false; s.voiceVol = 0; s.playSubs = true;
      s.music = 0; s.sfxVol = 0.1; s.ctlRev = 3;
      localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq_prologue_seen', '1');
      localStorage.setItem('atq.tut.seen', '1');
      localStorage.setItem('atq.town.tut', '1');
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
    } catch (e) { /* ignore */ }
  }, QUAL === 'medium' ? 'med' : QUAL);
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) break;
    await page.waitForTimeout(250);
  }
  const info = await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({
      look: L, solo: true, local: true,
      room: 'proof155-' + Date.now(),
      mission: 'beacon',
      x: 78, z: 1090,
      onExit: () => {},
    });
    return { town: !!window.__mpTown, coop: !!window.__coop };
  });
  await hideShell(page);
  return info;
}

async function waitCoop(page) {
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => !!(window.__mpTown && window.__coop && window.__coop.S && window.__coop.M));
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function startGo(page) {
  await page.evaluate(() => {
    const C = window.__coop;
    const start = document.querySelector('#coopUI button[data-a="start"]');
    if (start) start.click();
    if (C.S && C.S.ph === 'brief') C.S.bt = 0;
  });
  for (let i = 0; i < 50; i++) {
    const ph = await page.evaluate(() => window.__coop && window.__coop.S && window.__coop.S.ph);
    if (ph === 'go') return true;
    await page.waitForTimeout(100);
  }
  return false;
}

async function setupHud(page) {
  return page.evaluate(() => {
    const C = window.__coop, T = window.__mpTown;
    try { C.dlg && C.dlg.hide && C.dlg.hide(); } catch (e) {}
    document.body.classList.remove('coopcard', 'mpdlg', 'atq-pause');
    const toast = document.getElementById('toast');
    if (toast) { toast.classList.remove('on'); toast.style.display = 'none'; toast.textContent = ''; }
    C.enter('hold_tower');
    const tx = 80, tz = 1080;
    if (C.S.sv) { C.S.sv.st = 'follow'; C.S.sv.fight = 1; C.S.sv.x = tx; C.S.sv.z = tz; C.S.sv.hp = 100; }
    const px = tx - 2, pz = tz + 10;
    const yaw = Math.atan2(tx - px, tz - pz);
    T.setPos(px, pz); T.setFp(false); T.setCam(yaw, 0.16, 6.2); T.setLook(yaw, 0.16);
    return { stage: C.M.stages[C.S.st] && C.M.stages[C.S.st].id };
  });
}

function inspectHud() {
  const vis = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return { id: el.id || el.className, x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), l: r.left, t: r.top, r: r.right, b: r.bottom, text: (el.textContent || '').trim().slice(0, 80) };
  };
  const overlap = (a, b) => a && b && !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
  const pin = vis(document.querySelector('#coopUI .cpin'));
  const wbar = vis(document.getElementById('wbar'));
  const sub = vis(document.getElementById('dlg')) || vis(document.getElementById('subs'));
  const hits = [];
  if (overlap(pin, wbar)) hits.push('pin-wbar');
  if (overlap(pin, sub)) hits.push('pin-sub');
  if (overlap(wbar, sub)) hits.push('wbar-sub');
  return {
    vw: innerWidth, vh: innerHeight,
    pin, wbar, sub, leaked: !!sub,
    hits,
    pinText: pin && pin.text,
    dlgOn: !!(sub && document.getElementById('dlg') && document.getElementById('dlg').classList.contains('on')),
  };
}

async function goLand(page, land) {
  return page.evaluate(async (land) => {
    const T = window.__mpTown;
    document.body.classList.remove('coopcard', 'mpdlg', 'atq-pause');
    const dlg = document.getElementById('dlg');
    if (dlg) { dlg.classList.remove('on'); dlg.style.display = 'none'; }
    const toast = document.getElementById('toast');
    if (toast) { toast.classList.remove('on'); toast.style.display = 'none'; toast.textContent = ''; }
    const [cx, cz] = land.cam;
    T.setPos(cx, cz); T.setFp(false); T.setCam(land.yaw, land.pitch, land.dist); T.setLook(land.yaw, land.pitch);
    await new Promise(r => setTimeout(r, 1600));
    T.setPos(cx, cz); T.setCam(land.yaw, land.pitch, land.dist); T.setLook(land.yaw, land.pitch);
    return { at: [cx, cz] };
  }, land);
}

async function shot(page, name) {
  const path = join(OUT, name);
  await page.screenshot({ path, fullPage: false });
  return path;
}

const v = VIEWS[ONLY];
if (!v) { console.error('unknown ATQ_ONLY', ONLY); process.exit(2); }

const report = { view: v.tag, qual: QUAL, ok: false };
let browser;
try {
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker', '--disable-dev-shm-usage'],
  });
  const ctx = await browser.newContext({ ...v, locale: 'en-US' });
  const page = await ctx.newPage();
  await page.setViewportSize(v.viewport);
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  console.log('boot', v.tag, QUAL);
  const info = await boot(page);
  const ready = await waitCoop(page);
  const started = await startGo(page);
  report.boot = { info, ready, started };
  console.log('booted', JSON.stringify(report.boot));

  const hudSetup = await setupHud(page);
  await hideShell(page);
  await page.waitForTimeout(1400);
  const hudClean = await page.evaluate(inspectHud);
  const hudCleanPath = await shot(page, `${v.tag}-hud-clean.png`);
  console.log('hud-clean', JSON.stringify(hudClean));

  await page.evaluate(() => {
    const d = document.getElementById('dlg');
    if (!d) return;
    const who = document.getElementById('who'); const line = document.getElementById('line');
    if (who) who.textContent = 'Keem';
    if (line) line.textContent = 'Hold up… is that screaming?';
    d.classList.add('on');
    d.style.setProperty('display', 'flex', 'important');
    d.style.opacity = '1';
  });
  await page.waitForTimeout(200);
  const hud = await page.evaluate(inspectHud);
  const hudPath = await shot(page, `${v.tag}-hud-stack.png`);
  report.hud = { setup: hudSetup, clean: hudClean, cleanFile: hudCleanPath, insp: hud, file: hudPath };
  console.log('hud-stack', JSON.stringify(hud));

  report.lands = [];
  for (const land of LANDS) {
    await goLand(page, land);
    await hideShell(page);
    await page.waitForTimeout(400);
    const file = await shot(page, `${v.tag}-${land.id}.png`);
    report.lands.push({ id: land.id, file });
    console.log('land', land.id, file);
  }

  report.errs = errs.slice(0, 8);
  const stackOk = hud && hud.pin && hud.wbar && hud.sub && (hud.hits || []).length === 0;
  const cleanOk = hudClean && hudClean.pin && hudClean.wbar && !hudClean.leaked && (hudClean.hits || []).length === 0;
  report.ok = !!(ready && started && stackOk && cleanOk && !report.errs.length);
  await ctx.close().catch(() => {});
} catch (e) {
  report.ok = false;
  report.error = String(e);
  console.log('FAIL', v.tag, String(e));
} finally {
  if (browser) await browser.close().catch(() => {});
}

const out = join(OUT, `report-${ONLY}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log('SUMMARY', JSON.stringify({ ok: report.ok, cleanHits: report.hud && report.hud.clean && report.hud.clean.hits, stackHits: report.hud && report.hud.insp && report.hud.insp.hits, leaked: report.hud && report.hud.clean && report.hud.clean.leaked, error: report.error, out }));
process.exit(report.ok ? 0 : 1);
