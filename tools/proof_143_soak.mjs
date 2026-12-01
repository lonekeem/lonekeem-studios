// Short High/Medium soak for v1.9.143 in a local town room. Never joins the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'proofs', '143');
const URL = process.env.ATQ_URL || 'http://127.0.0.1:5173/';
mkdirSync(OUT, { recursive: true });

const PATH = [
  { n: 'spawn', x: 80, z: 80, yaw: 0 },
  { n: 'farm', x: 496, z: 430, yaw: 0.4 },
  { n: 'gas', x: 260, z: 620, yaw: 1.2 },
  { n: 'camp', x: 720, z: 280, yaw: 2.1 },
  { n: 'quarry', x: 980, z: 700, yaw: 3.4 },
  { n: 'ridge', x: 1100, z: 200, yaw: 4.5 },
];

async function run(tag, ctxOpts, qual) {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-features=ServiceWorker'] });
  const ctx = await b.newContext({ ...ctxOpts, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript((qual) => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = qual; localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
    } catch (e) {}
  }, qual);
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 50; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) break; await page.waitForTimeout(200);
  }
  await page.evaluate(async (qual) => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'soak143-' + qual + '-' + Date.now(), onExit: () => {} });
  }, qual);
  const rows = [];
  for (const s of PATH) {
    await page.evaluate((s) => {
      const T = window.__mpTown;
      T.setFp(false);
      T.setPos(s.x, s.z); T.setLook(s.yaw, 0.08);
      if (T.W && T.W.streamWilds) T.W.streamWilds(s.x, s.z, 220);
    }, s);
    await page.waitForTimeout(2200);
    const snap = await page.evaluate((s) => {
      const T = window.__mpTown;
      const mem = T.memSnap ? T.memSnap() : {};
      const settings = JSON.parse(localStorage.getItem('atq3.settings') || '{}');
      const q = (window.__atq && window.__atq.qualityOf && window.__atq.qualityOf()) || {};
      return { n: s.n, geo: mem.geo, tex: mem.tex, heap: mem.heap, calls: mem.calls,
        qual: q.name || q.qual || settings.qual, persisted: settings.qual };
    }, s);
    rows.push(snap);
    console.log(tag, qual, snap.n, 'geo', snap.geo, 'tex', snap.tex, 'heapMB', snap.heap && Math.round(snap.heap / 1048576), 'qual', snap.qual);
  }
  await page.screenshot({ path: join(OUT, `soak-${tag}-${qual}.png`) });
  await b.close();
  const quals = rows.map(r => r.qual);
  return { tag, want: qual, rows, errs, dropped: quals.some(q => q && String(q).toLowerCase() !== String(qual).toLowerCase() && !String(q).toLowerCase().includes(qual)) };
}

const ctx = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };
const out = {
  high: await run('iphone', ctx, 'high'),
  medium: await run('iphone', ctx, 'medium'),
};
writeFileSync(join(OUT, 'soak.json'), JSON.stringify(out, null, 2));
console.log('SOAK DONE', JSON.stringify({
  highQuals: out.high.rows.map(r => r.qual),
  medQuals: out.medium.rows.map(r => r.qual),
  highErrs: out.high.errs.length,
  medErrs: out.medium.errs.length,
  highDropped: out.high.dropped,
  medDropped: out.medium.dropped,
}));
