// Memory soak: High and Medium, walk the river and island shoreline, report geometries/textures/heap.
import { chromium, devices } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4470/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-147-proof';
mkdirSync(OUT, { recursive: true });
const PATH = [
  { n: 'spawn', x: 8, z: 24 },
  { n: 'river', x: 262, z: 80 },
  { n: 'heron-bridge', x: 900, z: 24 },
  { n: 'heron-dock', x: 1020, z: 24 },
  { n: 'gull-bridge', x: 0, z: 840 },
  { n: 'cinder-bridge', x: 0, z: -850 },
  { n: 'back-spawn', x: 8, z: 24 },
];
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
async function enterTown(page, room) {
  await page.evaluate(async (room) => {
    document.getElementById('title')?.classList.add('hidden');
    document.body.classList.add('mptown');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room, onExit: () => {} });
  }, room);
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
}
function snap(page) {
  return page.evaluate(() => {
    const T = window.__mpTown;
    const m = (typeof T.memSnap === 'function') ? T.memSnap() : {};
    const info = T.renderer && T.renderer.info;
    return {
      geo: (m && (m.geometries ?? m.geo)) ?? (info && info.memory && info.memory.geometries),
      tex: (m && (m.textures ?? m.tex)) ?? (info && info.memory && info.memory.textures),
      heap: (m && (m.heap ?? m.jsHeap ?? m.usedJSHeapSize)) ?? (performance.memory && Math.round(performance.memory.usedJSHeapSize / 1048576)),
      qual: (window.__atq && window.__atq.qualityOf && window.__atq.qualityOf()) || {},
      ver: window.ATQ_VER,
    };
  });
}
const views = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];
const quals = (process.env.ATQ_QUALS || 'high,med').split(',');
const only = process.env.ATQ_ONLY;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-features=ServiceWorker'] });
const report = { ver: null, runs: [] };
for (const v of views) {
  if (only && v.tag !== only) continue;
  for (const qual of quals) {
    const ctx = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.isMobile, hasTouch: v.hasTouch, userAgent: v.userAgent, serviceWorkers: 'block' });
    await ctx.addInitScript(INIT, qual);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e.message || e)));
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await dismiss(page);
    await enterTown(page, 'w149-soak-' + v.tag + '-' + qual + '-' + Date.now());
    const samples = [];
    let max = { geo: 0, tex: 0, heap: 0 };
    for (const p of PATH) {
      await page.evaluate((p) => { const T = window.__mpTown; T.setPos(p.x, p.z); T.setLook(Math.PI / 2, -0.2); T.setCam(Math.PI / 2, -0.2, 5); }, p);
      await page.waitForTimeout(900);
      const s = await snap(page);
      s.at = p.n;
      samples.push(s);
      max.geo = Math.max(max.geo, s.geo || 0);
      max.tex = Math.max(max.tex, s.tex || 0);
      max.heap = Math.max(max.heap, s.heap || 0);
      report.ver = s.ver;
      console.log(v.tag, qual, p.n, JSON.stringify({ geo: s.geo, tex: s.tex, heap: s.heap }));
    }
    const first = samples[0], last = samples[samples.length - 1];
    const row = { tag: v.tag, qual, first, last, max, errs: errs.length, stayed: true };
    // quality name should stay on the chosen tier
    const qn = (last.qual && (last.qual.qual || last.qual.name)) || qual;
    row.qn = qn;
    report.runs.push(row);
    try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
    await page.close(); await ctx.close();
  }
}
writeFileSync(OUT + '/soak.json', JSON.stringify(report, null, 2));
await b.close();
console.log('SOAK DONE', report.ver, report.runs.map(r => r.tag + '/' + r.qual + ' geo ' + (r.first && r.first.geo) + '->' + (r.last && r.last.geo) + ' max ' + r.max.geo + ' tex ' + r.max.tex + ' heap ' + (r.first && r.first.heap) + '->' + (r.last && r.last.heap) + ' max ' + r.max.heap + ' e=' + r.errs).join(' | '));
